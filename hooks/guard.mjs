// Runs before every shell command and file edit in a project that uses owlcrew. It stops the mistakes that can't be
// taken back. It reads text, so it is a seat belt, not a wall: branch protection, CI and narrow keys are the walls.
//   deny  never right, or not for a worker; the message says what to do instead
//   ask   a person decides. With nobody there to answer, Claude Code refuses it
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { APP_FILE, REPOS, SETTINGS, git, load, matches, real, rootOf } from "../lib/config.mjs";
import { isSaved } from "../lib/save.mjs";
import { commands } from "../lib/shell.mjs";

const deny = (reason) => ({ decision: "deny", reason });
const ask = (reason) => ({ decision: "ask", reason });

/** These judge other agents' work, so they never touch it. */
const READERS = new Set(["verifier", "breaker", "security", "judge"]);

export function isSecretPath(p) {
  const base = path.basename(p);
  if (/^\.?env\.(example|sample|template)$/.test(base)) return false;
  return (
    /^\.env(\.|$)/.test(base) ||
    /\.(pem|key|p12|pfx)$/.test(base) ||
    /^id_(rsa|ed25519|ecdsa)$/.test(base) ||
    /(^|\/)\.(ssh|aws|gnupg)(\/|$)/.test(p) ||
    /(^|\/)\.config\/(gh|anthropic|gcloud)(\/|$)/.test(p) ||
    /^\.?credentials(\.json)?$/.test(base) ||
    base === ".netrc"
  );
}

const expand = (p, cwd) => path.resolve(cwd, p.replace(/^~(?=\/|$)/, os.homedir()).replace(/^\$\{?HOME\}?/, os.homedir()));
const under = (p, dir) => p === dir || p.startsWith(dir.endsWith("/") ? dir : dir + "/");
const inTemp = (p) => ["/tmp", "/private/tmp", os.tmpdir(), real(os.tmpdir())].some((t) => p !== t && under(p, t));
/** A throwaway copy made by `owlcrew copy`. */
const isCopy = (root) => /\/\.claude\/worktrees\/copy-[\w-]+$/.test(root);
const nearest = (p) => {
  let d = p;
  while (!existsSync(d) && path.dirname(d) !== d) d = path.dirname(d);
  return d;
};
/** Files that agents may write or delete without anybody minding. */
const scratch = (config, rel) => matches(rel, [`${config.state}/**`, ...config.scratch]) || matches(`${rel}/x`, config.scratch);

/** The first problem in a shell command, or null. `who` is the worker's role, undefined for the lead. */
export function checkShell(line, cwd, who, unproven = askForProofs) {
  let worst = null;
  const note = (r) => {
    if (r && (!worst || (worst.decision === "ask" && r.decision === "deny"))) worst = r;
  };
  const person = (what) => (who ? deny(`${what}, so it is for the lead after the owner's yes. Report that it is needed.`) : ask(`${what}: the owner decides.`));
  let dir = cwd;
  const known = {};
  for (const raw of commands(line)) {
    const words = Object.assign(raw.map((w) => w.replace(/\$(?:\{(\w+)\}|(\w+))/g, (all, a, b) => known[a ?? b] ?? all)), { env: raw.env });
    if (!words.length) {
      Object.assign(known, words.env);
      continue;
    }
    const [name, ...args] = words;
    const cmd = path.basename(name);
    if (cmd === "cd" && args[0]) {
      dir = expand(args[0], dir);
      continue;
    }
    const config = load(rootOf(dir));
    for (const rule of config.commands)
      if (new RegExp(rule.match).test([...Object.entries(words.env ?? {}).map(([k, v]) => `${k}=${v}`), ...words].join(" "))) note(rule.decision === "deny" ? deny(rule.reason) : person(rule.reason));
    note(secretsIn(cmd, words, dir));
    note(writesIn(cmd, args, dir, who));
    if (cmd === "git") note(checkGit(args, dir, who, person, config));
    if (cmd === "gh") note(checkGh(args, dir, person, unproven));
    if ((cmd === "owlcrew" || path.basename(args[0] ?? "") === "owlcrew") && args.includes("remove") && args.includes("--yes")) note(person("This takes owlcrew, and with it this guard, out of the project"));
    if (cmd === "claude" && args[0] === "plugin" && /^(uninstall|remove|disable)$/.test(args[1]) && args.some((a) => a.startsWith("owlcrew"))) note(person("This switches off owlcrew's guard. To take owlcrew out cleanly, run `owlcrew remove` instead"));
    if (cmd === "rm") note(checkRm(args, dir, who));
    if (cmd === "pkill" || cmd === "killall") note(deny("Stop programs by the process id you started, never by name: the owner's own programs may have the same name."));
    if (/^(psql|dropdb|mysql|sqlite3)$/.test(cmd)) note(checkSql(cmd, words, line, who, config));
    if (/^(npm|pnpm|yarn|cargo|gem)$/.test(cmd) && /^(publish|push)$/.test(args[0] ?? "")) note(person("This publishes a package"));
    if (/^(terraform|tofu|pulumi)$/.test(cmd) && args.some((a) => /^(apply|destroy|import|state|up)$/.test(a))) note(person("This changes real infrastructure"));
    if (cmd === "kubectl" && args.some((a) => /^(apply|delete|scale|patch|replace|drain)$/.test(a))) note(person("This changes the cluster"));
    if (/^(ssh|scp|rsync)$/.test(cmd) && config.production.some((host) => args.some((a) => a.includes(host)))) note(person("This touches the live server"));
    if (/^(curl|wget)$/.test(cmd) && /\|\s*(sudo\s+)?(ba|z)?sh\b/.test(line)) note(deny("Never pipe a download into a shell. Download it, read it, then ask the owner."));
  }
  return worst;
}

function secretsIn(cmd, words, dir) {
  if ((cmd === "env" && words.length === 1) || cmd === "printenv" || (cmd === "export" && words[1] === "-p"))
    return deny('This prints secrets into the conversation. Name the one harmless variable you need, such as echo "$NODE_ENV".');
  if (/^(ls|test|\[|stat|git|find|touch|mkdir|echo|printf|\[\[)$/.test(cmd)) return null;
  // starting a program with a settings file is fine, printing or copying the file is not
  const args = words.slice(1).filter((w) => !/^--env-file(-if-exists)?=/.test(w));
  const hit = args.find((w, i) => !(args[i - 1] === "-i" && /^(ssh|scp|rsync)$/.test(cmd)) && !(/^--env-file$/.test(args[i - 1] ?? "")) && isSecretPath(expand(w, dir)));
  return hit ? deny(`${hit} holds secrets, and they must not reach a prompt or a log. The names are in the example file. For a running app, let the verify tool make its own settings.`) : null;
}

/** Setup writes these. Until they are committed they protect nothing yet, and the owner has said yes to their content. */
function beingSetUp(root, rel, config) {
  if (![SETTINGS, APP_FILE, REPOS].includes(rel)) return false;
  return !["HEAD", config.base, `origin/${config.base}`].some((ref) => git(root, "ls-tree", "--name-only", ref, "--", rel));
}

function checkFile(file, who) {
  const at = nearest(file);
  const root = rootOf(existsSync(file) ? path.dirname(file) : at);
  const rel = path.relative(real(root), path.join(real(at), path.relative(at, file)));
  if (isSecretPath(file)) return who ? deny("Workers don't write files that hold secrets.") : ask("This file holds secrets.");
  if (isCopy(root)) return null;
  const config = load(root);
  const outside = rel.startsWith("..") || !git(root, "rev-parse", "--git-dir");
  if (READERS.has(who) && (outside ? !inTemp(real(at) + "/x") : !scratch(config, rel)))
    return deny(`Your role (${who}) judges the work and doesn't change it. Write in the temp folder, in ${config.state}/ or in your own copy (owlcrew copy scratch <name>).`);
  if (outside) return who && file.endsWith(`/${REPOS}`) ? deny(`${REPOS} decides what is tried together, so a worker can't change it. Report what is wrong with it.`) : null;
  if (matches(rel, config.gates) && (who || !beingSetUp(root, rel, config)))
    return who ? deny(`${rel} decides what counts as good, so a worker can't change it. Report what is wrong with it.`) : ask(`${rel} is one of the project's gates.`);
  if (matches(rel, config.history)) {
    const base = git(root, "rev-parse", "--verify", "-q", `origin/${config.base}`) || git(root, "rev-parse", "--verify", "-q", config.base);
    if (base && git(root, "ls-tree", "--name-only", base, "--", rel)) return deny(`${rel} is already on ${config.base}, so it has been used. Add a new file with the next number.`);
  }
  return null;
}

/** Edits made through the shell: redirects, tee, sed -i, mv and cp. */
function writesIn(cmd, args, dir, who) {
  const targets = args.filter((a, i) => args[i - 1] === ">" && a !== "/dev/null");
  if (cmd === "tee") targets.push(...args.filter((a) => !a.startsWith("-") && a !== ">"));
  if ((cmd === "sed" || cmd === "perl") && args.some((a) => /^-\w*i/.test(a))) targets.push(...args.filter((a) => a && !a.startsWith("-") && existsSync(expand(a, dir))));
  if (/^(mv|cp)$/.test(cmd)) targets.push(...args.filter((a) => !a.startsWith("-") && a !== ">").slice(-1));
  for (const t of targets) {
    const r = checkFile(expand(t, dir), who);
    if (r) return r;
  }
  return null;
}

function checkGit(all, cwd, who, person, config) {
  let args = [...all];
  let dir = cwd;
  while (args[0]?.startsWith("-")) {
    if (args[0] === "-C") dir = expand(args[1] ?? ".", dir);
    args = args.slice(/^(-C|-c)$/.test(args[0]) ? 2 : 1);
  }
  const [sub, ...rest] = args;
  const has = (...f) => rest.some((a) => f.includes(a));
  const short = (letter) => rest.some((a) => new RegExp(`^-[a-zA-Z]*${letter}`).test(a));
  const isBase = (name) => name === config.base || name === "main" || name === "master";
  if (["commit", "push", "merge"].includes(sub) && has("--no-verify")) return deny("Checks are not skipped here. Fix what they found.");
  if (sub === "commit" && rest.some((a, i) => /^-[a-z]*n[a-z]*$/.test(a) && !/^(-m|--message)$/.test(rest[i - 1] ?? ""))) return deny("Checks are not skipped here. Fix what they found.");
  const branch = git(dir, "symbolic-ref", "--short", "-q", "HEAD");
  if (["commit", "merge", "rebase", "cherry-pick", "revert", "am"].includes(sub) && isBase(branch) && !has("--abort", "--quit")) return person(`This changes ${branch} itself`);
  if (sub === "push") {
    const words = rest.filter((a) => !a.startsWith("-"));
    const url = words[0] && /[:/]/.test(words[0]) ? words[0] : git(dir, "remote", "get-url", words[0] ?? "origin");
    if (config.repository && url && !url.replace(/\.git$/, "").endsWith(`/${config.repository}`) && !url.replace(/\.git$/, "").endsWith(`:${config.repository}`))
      return deny(`This project lives at ${config.repository}, and ${words[0] ?? "origin"} points somewhere else.`);
    const refs = words.slice(1);
    const toBase = refs.some((r) => isBase(r.split(":").pop().replace(/^\+|^refs\/heads\//g, ""))) || (!refs.length && isBase(branch)) || has("--all", "--mirror");
    const force = has("--force") || short("f") || refs.some((r) => r.startsWith("+"));
    if (toBase && (force || has("--delete", "-d") || has("--mirror"))) return deny(`Never rewrite or delete ${config.base}. Undo a change with a new one that reverts it.`);
    if (toBase) return person(`This pushes straight to ${config.base}`);
    if (force) return deny("Use --force-with-lease, and only on your own branch.");
    if (has("--delete", "-d") || refs.some((r) => r.startsWith(":"))) return person("This deletes a branch on the server");
    return null;
  }
  if (sub === "stash" && !/^(list|show|apply)$/.test(rest[0] ?? "") && !(rest[0] === "push" && has("-m", "--message")) && !(rest[0] === "drop" && rest[1]))
    return deny("All folders of a repository share one stash, so this can take someone else's work. Commit to your branch instead.");
  const loses =
    (sub === "reset" && has("--hard")) ||
    (sub === "clean" && short("f")) ||
    (sub === "checkout" && (has("--", ".", "-f", "--force") || rest.some((a) => existsSync(path.join(dir, a)) && !git(dir, "rev-parse", "--verify", "-q", a)))) ||
    (sub === "restore" && !(has("--staged", "-S") && !has("--worktree", "-W")));
  if (loses && !isCopy(rootOf(dir))) {
    if (who) return deny("Others work in this folder too, and this throws their changes away. Undo your own edits by editing.");
    if (sub === "clean" && rest.some((a) => /^-[a-z]*x/i.test(a))) return ask("This also deletes files that git ignores, such as settings and local data. They can't be brought back.");
    if (git(dir, "status", "--porcelain") && !isSaved(dir))
      return deny("This throws away changes that are not committed. Run `owlcrew save` first: it keeps them where they can be brought back. Then run this again, and say in your answer what was undone and how to get it back.");
  }
  if (sub === "branch" && (has("-D") || (has("-d", "--delete") && has("--force", "-f")))) return person("This deletes a branch that may not be merged");
  if (sub === "worktree" && rest[0] === "remove" && has("--force", "-f") && !rest.some((a) => /\/copy-[\w-]+\/?$/.test(a))) return person("This removes a folder that may hold uncommitted work");
  if (["filter-branch", "filter-repo"].includes(sub) || (sub === "reflog" && rest[0] === "expire") || (sub === "update-ref" && has("-d"))) return person("This rewrites history");
  return null;
}

function checkGh(args, dir, person, unproven) {
  const [a, b] = args.filter((x) => !x.startsWith("-"));
  const what = `${a} ${b}`;
  if (what === "pr create" || what === "pr ready") {
    if (args.includes("--draft")) return null;
    const missing = unproven(dir);
    return missing.length ? deny(`Not ready for a pull request: ${missing.join("; ")}.`) : null;
  }
  if (what === "pr merge") return args.includes("--admin") ? deny("--admin goes past the checks. Wait for them.") : person("Merging makes it live");
  if (/^(repo (create|delete|edit|archive|rename)|secret (set|delete|remove)|variable (set|delete)|workflow (run|disable|enable)|release (create|delete)|ruleset \w+|ssh-key \w+|auth (login|logout|token|refresh))$/.test(what))
    return person(`gh ${what} changes something outside this folder`);
  if (a === "api" && args.some((x, i) => /^(-X|--method)$/.test(args[i - 1] ?? "") && !/^get$/i.test(x))) return person("This changes GitHub through its API");
  return null;
}

function checkRm(args, dir, who) {
  if (!args.some((a) => /^-[a-zA-Z]*[rR]/.test(a) || a === "--recursive")) return null;
  const root = rootOf(dir);
  for (const t of args.filter((a) => !a.startsWith("-") && a !== ">")) {
    const p = real(expand(t, dir));
    if (p === "/" || p === os.homedir() || under(root, p) || path.basename(p) === ".git") return deny(`Never delete ${t}.`);
    if (isCopy(p) || (under(p, root) && scratch(load(root), path.relative(root, p)))) continue;
    if (/[$*`]/.test(t)) return who ? deny(`Spell out what "${t}" is before deleting it.`) : ask(`This deletes ${t}, and what that is can't be told from here.`);
    if (!existsSync(p)) continue;
    if (under(p, root) && git(root, "rev-parse", "--git-dir")) {
      // committed files come back from git, everything else is gone
      if (git(root, "ls-files", "--", p) && !git(root, "status", "--porcelain", "--ignored", "--", p)) continue;
    } else if (inTemp(p)) continue;
    return who ? deny(`${t} isn't in git, so it can't come back. Report that it should go.`) : ask(`This deletes ${t}, which can't be brought back.`);
  }
  return null;
}

function checkSql(cmd, words, line, who, config) {
  const text = words.slice(1).join(" ");
  if (new RegExp(config.testDatabases).test(`${text} ${words.env?.PGDATABASE ?? ""}`)) return null;
  const changes = cmd === "dropdb" || /\b(drop|truncate|delete\s+from|update\s+\w|alter|insert\s+into)\b/i.test(text) || /<<|\s-f\s/.test(line);
  if (!changes) return null;
  return who ? deny("Only a test copy's database may be changed. Start your own copy with the verify tool.") : ask("This changes a database that isn't a test copy.");
}

/** What still has to be proven for the code as it is now. */
function askForProofs(dir) {
  const script = path.join(path.dirname(fileURLToPath(import.meta.url)), "../bin/owlcrew");
  try {
    execFileSync(process.execPath, [script, "status", "--quiet"], { cwd: rootOf(dir), encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    return [];
  } catch (e) {
    return String(e.stdout || e.message).trim().split("\n");
  }
}

export function decide(input) {
  const { tool_name: tool, tool_input: t = {}, cwd = process.cwd() } = input;
  const who = input.agent_type?.replace(/^owlcrew:/, "") || undefined;
  if (tool === "Bash" || tool === "PowerShell" || tool === "Monitor") return t.command ? checkShell(t.command, cwd, who) : null;
  if (tool === "Read" || tool === "Grep") {
    const p = t.file_path ?? t.path;
    return p && isSecretPath(expand(p, cwd)) ? deny(`${path.basename(p)} holds secrets, and they must not reach a prompt.`) : null;
  }
  if (tool === "Write" || tool === "Edit" || tool === "NotebookEdit") return checkFile(expand(t.file_path ?? t.notebook_path, cwd), who);
  return null;
}

if (process.argv[1] && real(process.argv[1]) === real(fileURLToPath(import.meta.url))) {
  let result;
  try {
    result = decide(JSON.parse(readFileSync(0, "utf8")));
  } catch (e) {
    result = ask(`owlcrew's guard could not judge this call (${e.message}).`);
  }
  if (result)
    process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: result.decision, permissionDecisionReason: `owlcrew: ${result.reason}` } }));
}
