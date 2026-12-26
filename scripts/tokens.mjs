#!/usr/bin/env node
// Where did the tokens of a job go? Reads Claude Code's own transcripts on your computer and sends nothing.
//   node scripts/tokens.mjs ~/.claude/projects/<project>/<session>.jsonl [--price model=input,cacheRead,output] [--json]
// It prints roles, models and numbers: no prompts, no code, no paths, no names of your tasks.
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

// List prices in dollars per million tokens, December 2026. Writing to the cache costs 1.25 times the input price
// when it is kept for 5 minutes, and twice when it is kept for an hour.
export const PRICES = {
  "claude-fable-5-2": { input: 8, read: 0.2, output: 40 },
  "claude-opus-5-6": { input: 4, read: 0.2, output: 20 },
  "claude-sonnet-5-6": { input: 2, read: 0.1, output: 10 },
};
const KEPT = 5 * 60; // seconds
const NOISE = 1000; // a cache that is a few tokens shorter isn't a lost one

const parse = (text) => text.split("\n").flatMap((l) => { try { return l.trim() ? [JSON.parse(l)] : []; } catch { return []; } }); // the last line may be cut off
const textOf = (content) => (typeof content === "string" ? content : (content ?? []).map((c) => c.text ?? "").join("\n"));

/** Numbers of one agent. `lines` are the longer lines its tools gave it, for comparing agents. */
export function agent(records, role, prices = PRICES) {
  const calls = new Map();
  const lines = new Set();
  for (const r of records) {
    const m = r.message;
    if (r.type === "assistant" && m?.usage && m.model !== "<synthetic>") {
      // one answer is written as several records; the last one has its final numbers
      const first = calls.get(m.id);
      calls.set(m.id, { at: first?.at ?? Date.parse(r.timestamp), model: m.model, use: m.usage });
    }
    if (Array.isArray(m?.content))
      for (const part of m.content)
        if (part.type === "tool_result")
          for (const line of textOf(part.content).split("\n")) {
            const clean = line.replace(/^\s*\d+[\t:|-]/, "").trim(); // without the line number of a file view
            if (clean.length > 25) lines.add(clean);
          }
  }
  const sum = { role, models: new Set(), calls: calls.size, fresh: 0, write: 0, read: 0, output: 0, cost: 0, lostTokens: 0, lostCost: 0, unpriced: false, lines };
  let before = null;
  for (const { at, model, use } of calls.values()) {
    const write = use.cache_creation_input_tokens ?? 0;
    const hour = use.cache_creation?.ephemeral_1h_input_tokens ?? 0;
    const read = use.cache_read_input_tokens ?? 0;
    const p = prices[model];
    sum.models.add(model);
    sum.fresh += use.input_tokens ?? 0;
    sum.write += write;
    sum.read += read;
    sum.output += use.output_tokens ?? 0;
    if (p) sum.cost += ((use.input_tokens ?? 0) * p.input + (write - hour) * p.input * 1.25 + hour * p.input * 2 + read * p.read + (use.output_tokens ?? 0) * p.output) / 1e6;
    else sum.unpriced = true;
    // saved context that was there before a long wait and had to be written again after it
    if (before && before.model === model && !hour && (at - before.at) / 1000 > KEPT) {
      const lost = Math.min(write, before.size - read);
      if (lost > NOISE) {
        sum.lostTokens += lost;
        if (p) sum.lostCost += (lost * (p.input * 1.25 - p.read)) / 1e6;
      }
    }
    before = { at, model, size: write + read };
  }
  return { ...sum, models: [...sum.models] };
}

/** How much of what the agents loaded had another agent loaded too? Counted in characters of distinct lines. */
export function repeated(agents) {
  const seen = new Map();
  for (const a of agents) for (const line of a.lines) seen.set(line, (seen.get(line) ?? 0) + 1);
  let loaded = 0;
  let distinct = 0;
  for (const [line, n] of seen) {
    loaded += line.length * n;
    distinct += line.length;
  }
  return loaded ? 1 - distinct / loaded : 0;
}

/** The lead and all its agents. */
export function job(file, prices = PRICES) {
  const folder = file.replace(/\.jsonl$/, "");
  const lead = `${folder}.jsonl`;
  const workers = path.join(folder, "subagents");
  const files = existsSync(workers) ? readdirSync(workers, { recursive: true }).filter((f) => /^agent-.*\.jsonl$/.test(path.basename(f))).map((f) => path.join(workers, f)) : [];
  const agents = files
    .map((f) => {
      const records = parse(readFileSync(f, "utf8"));
      const meta = f.replace(/\.jsonl$/, ".meta.json");
      // the type of the agent only: its description may name your task
      const role = existsSync(meta) ? (JSON.parse(readFileSync(meta, "utf8")).agentType ?? "agent") : "agent";
      return { start: Date.parse(records.find((r) => r.timestamp)?.timestamp ?? 0), ...agent(records, role.replace(/^owlcrew:/, ""), prices) };
    })
    .filter((a) => a.calls)
    .sort((a, b) => a.start - b.start);
  return { all: [...(existsSync(lead) ? [agent(parse(readFileSync(lead, "utf8")), "lead", prices)] : []), ...agents], repeated: repeated(agents) };
}

const total = (a) => a.fresh + a.write + a.read + a.output;
const add = (list, f) => list.reduce((n, a) => n + f(a), 0);
const k = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : `${Math.round(n / 1e3)}k`);
const usd = (n) => `$${n.toFixed(2)}`;
export function report({ all, repeated: share }) {
  const row = (name, models, list) =>
    `| ${[name, models, add(list, (a) => a.calls), k(add(list, total)), k(add(list, (a) => a.write)), k(add(list, (a) => a.read)), k(add(list, (a) => a.output)), usd(add(list, (a) => a.cost)) + (list.some((a) => a.unpriced) ? " + unknown" : ""), usd(add(list, (a) => a.lostCost))].join(" | ")} |`;
  return [
    "| Role | Model | Calls | Tokens | Written to cache | Read from cache | Output | Cost | Lost while waiting |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ...all.map((a) => row(a.role, a.models.join(", "), [a])),
    row("**All**", "", all),
    "",
    `Text that another agent had loaded too: ${Math.round(share * 100)}% of what the agents' tools gave them (without the lead).`,
    ...(all.some((a) => a.unpriced) ? ["Unknown price: add --price <model>=<input>,<cache read>,<output>, in dollars per million tokens."] : []),
  ].join("\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const rest = process.argv.slice(2);
  const prices = { ...PRICES };
  let file;
  let json = false;
  while (rest.length) {
    const word = rest.shift();
    if (word === "--json") json = true;
    else if (word === "--price") {
      const [, model, input, read, output] = /^([^=]+)=([\d.]+),([\d.]+),([\d.]+)$/.exec(rest.shift() ?? "") ?? [];
      if (!model) { console.error("--price looks like this: --price claude-opus-5-6=4,0.2,20"); process.exit(2); }
      prices[model] = { input: Number(input), read: Number(read), output: Number(output) };
    } else file = word;
  }
  if (!file || !existsSync(file) || !(file.endsWith(".jsonl") || statSync(file).isDirectory())) {
    console.error("usage: node scripts/tokens.mjs ~/.claude/projects/<project>/<session>.jsonl [--price model=input,cacheRead,output] [--json]");
    process.exit(2);
  }
  const result = job(path.resolve(file), prices);
  if (!result.all.length) { console.error("No answers from a model in there."); process.exit(1); }
  console.log(json ? JSON.stringify({ ...result, all: result.all.map(({ lines, start, ...a }) => a) }, null, 1) : report(result));
}
