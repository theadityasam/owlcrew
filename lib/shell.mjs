// Enough of a shell parser to know which programs a line starts. It reads text and runs nothing.
import path from "node:path";

// `D=$(mktemp -d)`: nobody knows the name yet, only that it is a new folder in the temp folder. A path of one's own
// (`mktemp -d ./x.XXXX`) is not that.
const MADE = "/tmp/made-by-mktemp";
const isTemp = (inner) => /^\s*mktemp(\s+(-[a-z]+|[\w.-]+))*\s*$/.test(inner) && !/\s-\w*[pu]|\.\./.test(inner);

/** A command line as a list of simple commands, each a list of words. Quotes are respected; `bash -c` is opened. */
export function commands(line) {
  const out = [];
  let words = [];
  let word = null;
  let quote = null;
  const endWord = () => {
    if (word !== null) words.push(word);
    word = null;
  };
  const endCommand = () => {
    endWord();
    if (words.length) out.push(words);
    words = [];
  };
  const text = line.replace(/<<-?\s*(['"]?)(\w+)\1[^\n]*\n[\s\S]*?\n\s*\2(?=\n|$)/g, " "); // here-documents are data
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      if (c === quote) quote = null;
      else if (c === "\\" && quote === '"' && i + 1 < text.length) word += text[++i];
      else word += c;
      if (quote === '"' && c === "$" && text[i + 1] === "(") out.push(...commands(inside(text, i + 2)));
    } else if (c === "'" || c === '"') {
      quote = c;
      word ??= "";
    } else if (c === "\\" && i + 1 < text.length) {
      const next = text[++i];
      if (next !== "\n") word = (word ?? "") + next;
    } else if (c === "#" && word === null) {
      while (i + 1 < text.length && text[i + 1] !== "\n") i++;
    } else if (c === " " || c === "\t") endWord();
    else if (c === ">" || c === "<") {
      if (word !== null && !/^\d$|^&$/.test(word)) endWord();
      else word = null;
      if (text[i + 1] === c) i++;
      if (text[i + 1] === "&") {
        i += 2; // 2>&1
        continue;
      }
      words.push(c === ">" ? ">" : "<");
    } else if (";|&\n()`{}".includes(c)) {
      if ((c === "{" || c === "}") && word !== null) word += c;
      else if (c === "(" && word !== null && word.endsWith("$")) {
        const inner = inside(text, i + 1);
        out.push(...commands(inner));
        i += inner.length + 1;
        if (/^\w+=\$$/.test(word) && isTemp(inner)) word = word.slice(0, -1) + MADE;
      } else endCommand();
    } else word = (word ?? "") + c;
  }
  endCommand();
  return out.flatMap(unwrap);
}

function inside(text, from) {
  let depth = 1;
  let i = from;
  for (; i < text.length && depth; i++) depth += text[i] === "(" ? 1 : text[i] === ")" ? -1 : 0;
  return text.slice(from, i - 1);
}

/** Drops `FOO=bar`, sudo, time, xargs and friends, and opens `bash -c "…"`. Keeps the settings as words.env. */
function unwrap(words) {
  const env = {};
  let w = [...words];
  for (;;) {
    const m = /^([A-Za-z_]\w*)=(.*)$/s.exec(w[0] ?? "");
    if (m) env[m[1]] = isTemp(/^\$\((.*)\)$/s.exec(m[2])?.[1] ?? "") ? MADE : m[2];
    else if (!/^(sudo|time|nohup|command|exec|nice|xargs|then|do|else|if|while|!)$/.test(w[0] ?? "")) break;
    else if (w[0] === "xargs") while (/^-/.test(w[1] ?? "")) w.splice(1, /^-[ILnPs]$/.test(w[1]) ? 2 : 1);
    w = w.slice(1);
  }
  if (w[0] === "env" && w.length > 1) return unwrap(w.slice(1));
  if (w[0] === "export" && /=/.test(w[1] ?? "") && w.length === 2) return unwrap(w.slice(1));
  if (/^(ba|z|da)?sh$/.test(path.basename(w[0] ?? ""))) {
    const c = w.findIndex((x) => /^-\w*c$/.test(x));
    if (c > 0 && w[c + 1]) return commands(w[c + 1]);
  }
  // only settings: `G=/usr/bin/git`. Kept, because a later `$G push` means that
  return w.length || Object.keys(env).length ? [Object.assign(w, { env })] : [];
}
