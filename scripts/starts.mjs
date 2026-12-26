#!/usr/bin/env node
// Do plain requests start the right skill, and do the others start none? Each request goes to a real Claude in a small
// throwaway shop, which is stopped as soon as it is clear what it does. This uses your plan or API credits.
//   node scripts/starts.mjs [--runs 3] [--model claude-opus-5-6] [--limit 5]     --limit is dollars for each request
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const CREW = /^owlcrew:(feature|fix|setup|challenge|build|remove|together)$/;
const ENOUGH = 6; // tool calls without a skill: it is doing the work itself

const SHOP = {
  "package.json": '{ "name": "shop", "type": "module", "scripts": { "test": "node --test" } }\n',
  "README.md": "# Shop\nA small shop. `node server.mjs` starts it. Plain HTTP, no framework: three pages don't need one.\n",
  "server.mjs": 'import http from "node:http";\nimport { total } from "./cart.mjs";\nhttp.createServer((q, r) => {\n  if (q.url === "/checkout") return r.end(`<h1>Checkout</h1><p>${total(JSON.parse(q.headers.cart))}</p><button class="pay">Pay</button>`);\n  r.end("<h1>Welcom to the shop</h1>");\n}).listen(process.env.PORT ?? 3000);\n',
  "cart.mjs": "const SHIPPING = 490;\nexport const total = (cart) => cart.items.map((i) => i.price).reduce((a, b) => a + b) + (cart.items.length > 3 ? 0 : SHIPPING);\n",
  "cart.test.mjs": 'import assert from "node:assert/strict";\nimport { test } from "node:test";\nimport { total } from "./cart.mjs";\ntest("one thing and shipping", () => assert.equal(total({ items: [{ price: 1000, count: 1 }] }), 1490));\n',
};

/** What a stream of events says so far: a skill's name, null for none, undefined for "not clear yet". */
export function verdict(events) {
  let calls = 0;
  for (const e of events) {
    if (e.type === "result") return null;
    for (const part of e.type === "assistant" ? (e.message?.content ?? []) : []) {
      if (part.type !== "tool_use") continue;
      const skill = part.name === "Skill" ? (part.input?.skill ?? "") : "";
      if (CREW.test(skill)) return skill.replace("owlcrew:", "");
      if (++calls >= ENOUGH) return null;
    }
  }
  return undefined;
}

function shop() {
  const dir = mkdtempSync(path.join(os.tmpdir(), "owlcrew-starts-"));
  for (const [file, text] of Object.entries(SHOP)) writeFileSync(path.join(dir, file), text);
  const git = (...a) => spawnSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@example.test", ...a]);
  git("init", "-q", "-b", "main");
  git("add", "-A");
  git("commit", "-qm", "The shop");
  return dir;
}

function ask(say, { model, limit }) {
  const dir = shop();
  return new Promise((resolve) => {
    // only what the project and this plugin bring: other plugins of the person would change the answer
    const args = ["-p", say, "--plugin-dir", ROOT, "--setting-sources", "project", "--output-format", "stream-json", "--verbose", "--model", model, "--max-budget-usd", String(limit), "--no-session-persistence",
      // nobody is there to answer a question, so what isn't allowed here is refused at once
      "--permission-mode", "dontAsk", "--allowedTools", "Read", "Grep", "Glob", "Edit", "Bash(git *)", "Bash(node --test*)", "Bash(npm test*)", "Bash(grep *)", "Bash(ls*)", "Bash(owlcrew doctor*)"];
    // our own program first: an installed owlcrew may be an older one
    const child = spawn("claude", args, { cwd: dir, stdio: ["ignore", "pipe", "ignore"], env: { ...process.env, OWLCREW_NO_NEWS: "1", PATH: `${path.join(ROOT, "bin")}:${process.env.PATH}` } });
    const events = [];
    let rest = "";
    let done = false;
    const end = (result) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      child.kill("SIGTERM");
      child.once("close", () => rmSync(dir, { recursive: true, force: true }));
      if (child.exitCode !== null) rmSync(dir, { recursive: true, force: true });
      resolve(result);
    };
    const timer = setTimeout(() => end({ error: "no answer in a minute" }), 60_000);
    child.stdout.on("data", (d) => {
      const lines = (rest + d).split("\n");
      rest = lines.pop();
      for (const line of lines) if (line.trim()) events.push(JSON.parse(line));
      const failed = events.find((e) => e.type === "result" && e.is_error);
      if (failed) return end({ error: String(failed.result ?? failed.subtype).slice(0, 200) });
      const started = verdict(events);
      if (started !== undefined) end({ started });
    });
    child.on("error", (err) => end({ error: err.message }));
    child.on("close", () => end({ error: "Claude stopped without an answer" }));
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const option = (name, other) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : other);
  const runs = Number(option("--runs", 3));
  const options = { model: option("--model", "claude-opus-5-6"), limit: Number(option("--limit", 1)) };
  const requests = JSON.parse(readFileSync(path.join(ROOT, "evals/starts.json"), "utf8"));
  const jobs = requests.flatMap((r) => Array.from({ length: runs }, () => r));
  const got = new Map(requests.map((r) => [r, []]));
  // a few at a time: they share one rate limit
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let r; (r = jobs.shift()); ) got.get(r).push(await ask(r.say, options));
  }));
  let right = 0;
  let wrong = 0;
  for (const [r, results] of got) {
    const said = results.map((x) => (x.error ? `error: ${x.error}` : (x.started ?? "none")));
    const good = results.filter((x) => !x.error && x.started === r.starts).length;
    right += good;
    wrong += results.length - good;
    console.log(`${good}/${results.length}  should start ${String(r.starts ?? "none").padEnd(8)} got ${said.join(", ").padEnd(26)} ${r.say}`);
  }
  console.log(`\n${right} of ${right + wrong} right, ${options.model}, ${runs} runs each`);
  process.exitCode = wrong ? 1 : 0;
}
