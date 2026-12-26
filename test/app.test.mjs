import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { launch } from "../lib/app/browser.mjs";
import { counts } from "../lib/app/features.mjs";
import { parse } from "../lib/app/main.mjs";
import { git, project, put } from "./helpers.mjs";

const BIN = fileURLToPath(new URL("../bin/owlcrew", import.meta.url));
const crew = (dir, ...args) => {
  const done = spawnSync(process.execPath, [BIN, ...args], { cwd: dir, encoding: "utf8", env: { ...process.env, FROM_THE_SHELL: "leak" } });
  return { ok: done.status === 0, text: done.stdout + done.stderr };
};
const PAGE = "## What it is\n## How to get to it\n## How to drive it\n## What proves it works\n## Gotchas\n";

// a shop with a page and a worker without a port, that keeps its data in a folder
const APP = `
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
const data = (c) => path.join(c.home, "data");
export default {
  reserved: [3000],
  services: {
    web: { ports: [20100, 20999], run: () => ["node", "web.mjs"], env: (c) => ({ PORT: String(c.ports.web) }), ready: "/health" },
    worker: { run: () => ["node", "worker.mjs"], ready: (c) => existsSync(path.join(data(c), "alive")) },
  },
  env: (c) => ({ DATA: data(c), KEY: c.secret, NODE_OPTIONS: c.hideEnvFiles }),
  prepare(c) { mkdirSync(data(c), { recursive: true }); writeFileSync(path.join(data(c), "seed"), c.run("node", "seed.mjs")); },
  remove(c) { if (!existsSync(data(c))) return ""; rmSync(data(c), { recursive: true }); return "removed the data"; },
  check: (c) => [{ ok: existsSync(path.join(data(c), "seed")), text: "the data is there" }],
  info: () => ({ login: "someone" }),
  test: {
    files: "e2e/*.mjs",
    command: (c, file, report) => ["node", file, report],
    env: (c) => ({ WEB: c.url.web }),
    blocked: (file, source) => (source.includes("LIVE") ? "it talks to the live shop" : ""),
  },
};`;
const FILES = {
  ".owlcrew/app.mjs": APP,
  ".owlcrew/features.json": JSON.stringify([
    { id: "cart", name: "The cart", paths: ["src/(shop)/[id]/*"], e2e: ["e2e/cart.mjs"], doc: "features/cart.md" },
    { id: "empty", name: "Skips all", paths: ["src/empty.js"], e2e: ["e2e/skips.mjs"], doc: "features/cart.md" },
    { id: "live", name: "Blocked", paths: ["src/live.js"], e2e: ["e2e/live.mjs"], doc: "features/cart.md" },
  ]),
  ".owlcrew/features/cart.md": PAGE,
  "src/(shop)/[id]/page.js": "", "src/empty.js": "", "src/live.js": "",
  "seed.mjs": 'console.log("noise\\nseeded");',
  "web.mjs": 'import http from "node:http"; http.createServer((q, r) => r.end(JSON.stringify({ key: process.env.KEY, leak: process.env.FROM_THE_SHELL ?? null, pid: process.pid }))).listen(process.env.PORT, "127.0.0.1");',
  "worker.mjs": 'import { writeFileSync } from "node:fs"; writeFileSync(process.env.DATA + "/alive", ""); setInterval(() => {}, 1000);',
  "e2e/cart.mjs": 'import { writeFileSync } from "node:fs"; const r = await fetch(process.env.WEB); writeFileSync(process.argv[2], JSON.stringify({ numPassedTests: r.ok ? 1 : 0, numFailedTests: 0 }));',
  "e2e/skips.mjs": 'import { writeFileSync } from "node:fs"; writeFileSync(process.argv[2], JSON.stringify({ numPassedTests: 0, numFailedTests: 0, numPendingTests: 2 }));',
  "e2e/live.mjs": "// LIVE",
};
const tries = (dir) => readFileSync(path.join(dir, ".owlcrew/state/app/proof/tries.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
// a new connection each time: a kept one would end at a server that was restarted
const ask = (url) => fetch(url, { headers: { connection: "close" } });
const running = (dir) => execFileSync("ps", ["-axww", "-o", "command="], { encoding: "utf8", maxBuffer: 1 << 25 }).split("\n").filter((l) => l.includes(`leader.mjs ${createHash("sha256").update(dir).digest("hex").slice(0, 8)} `)).length;
const web = (dir) => `http://127.0.0.1:${JSON.parse(readFileSync(path.join(dir, ".owlcrew/state/app/state.json"), "utf8")).ports.web}`;

describe("a private copy of the app", () => {
  let p;
  before(() => { p = project({ check: { tests: "true" } }, FILES); });
  after(() => {
    for (const dir of [p.main, p.feature]) crew(dir, "app", "down");
    p.end();
  });

  test("two folders have a copy each, with settings of their own and nothing from the shell", async () => {
    assert.match(crew(p.main, "app", "doctor").text, /nothing is up/);
    for (const dir of [p.main, p.feature]) {
      const up = crew(dir, "app", "up");
      assert.ok(up.ok, up.text);
      assert.match(up.text, /login\s+someone/);
    }
    assert.notEqual(web(p.main), web(p.feature));
    const [a, b] = await Promise.all([p.main, p.feature].map((d) => ask(web(d)).then((r) => r.json())));
    assert.notEqual(a.key, b.key);
    assert.equal(a.leak, null);
    assert.ok(crew(p.main, "app", "doctor").ok);
    assert.deepEqual([running(p.main), running(p.feature)], [2, 2]);
  });

  test("up keeps a healthy copy, restart gives one service a new process", async () => {
    const pid = async () => (await (await ask(web(p.main))).json()).pid;
    const first = await pid();
    assert.match(crew(p.main, "app", "up").text, /Already up/);
    assert.equal(await pid(), first);
    assert.ok(crew(p.main, "app", "restart", "web").ok);
    assert.notEqual(await pid(), first);
    assert.match(crew(p.main, "app", "restart", "nobody").text, /No such service/);
  });

  test("a program that doesn't reload is started again before a try, one that does is left alone", async () => {
    const pid = async () => (await (await ask(web(p.main))).json()).pid;
    const first = await pid();
    put(p.main, "src/empty.js", "// edited\n");
    assert.match(crew(p.main, "app", "run", "cart").text, /the code has changed: started web, worker again/);
    const second = await pid();
    assert.notEqual(second, first);
    assert.doesNotMatch(crew(p.main, "app", "run", "cart").text, /has changed/);
    put(p.main, ".owlcrew/app.mjs", APP.replace("services: {\n    web: {", "services: {\n    web: { reloads: true,"));
    assert.match(crew(p.main, "app", "run", "cart").text, /started worker again/);
    assert.equal(await pid(), second);
  });

  test("a service that died is noticed", async () => {
    process.kill((await (await ask(web(p.main))).json()).pid, "SIGKILL");
    await new Promise((r) => setTimeout(r, 500));
    const found = crew(p.main, "app", "doctor");
    assert.equal(found.ok, false);
    assert.match(found.text, /FAIL web/);
    assert.match(crew(p.main, "app", "run", "cart").text, /not ready/);
    assert.match(crew(p.main, "app", "up").text, /Starting again/);
  });

  test("a run files a proof that `owlcrew status` accepts, until the code changes", () => {
    put(p.feature, "src/(shop)/[id]/page.js", "changed");
    assert.match(crew(p.feature, "status").text, /nobody has used/);
    assert.match(crew(p.feature, "app", "affected").text, /cart {2}The cart/);
    const ran = crew(p.feature, "app", "run", "--affected");
    assert.ok(ran.ok, ran.text);
    assert.doesNotMatch(crew(p.feature, "status").text, /nobody has used/);
    put(p.feature, "src/(shop)/[id]/page.js", "changed again");
    assert.match(crew(p.feature, "status").text, /nobody has used/);
  });

  test("all skipped, or blocked, is never a pass", () => {
    assert.match(crew(p.main, "app", "run", "empty").text, /NOT OK: 0 passed, 0 failed, 2 skipped/);
    const live = crew(p.main, "app", "run", "live");
    assert.equal(live.ok, false);
    assert.match(live.text, /NOT RUN: it talks to the live shop/);
    assert.deepEqual(tries(p.main).slice(-2).map((t) => t.ok), [false, false]);
  });

  test("down stops this copy and removes its data, and leaves the other one alone", async () => {
    const here = web(p.main);
    const down = crew(p.main, "app", "down");
    assert.match(down.text, /stopped worker, web[\s\S]*removed the data/);
    await assert.rejects(ask(here));
    assert.deepEqual([running(p.main), running(p.feature)], [0, 2]);
    assert.ok((await ask(web(p.feature))).ok);
    assert.ok(existsSync(path.join(p.main, ".owlcrew/state/app/proof/tries.jsonl")));
    assert.match(crew(p.main, "app", "down").text, /no processes of ours/);
  });
});

test("a start that fails says why, and leaves nothing running", () => {
  const p = project({}, { ...FILES, "worker.mjs": 'console.error("no database"); process.exit(1);' });
  const up = crew(p.main, "app", "up");
  assert.equal(up.ok, false);
  assert.match(up.text, /worker stopped while starting[\s\S]*no database/);
  assert.equal(existsSync(path.join(p.main, ".owlcrew/state/app/state.json")), false);
  assert.equal(running(p.main), 0);
  p.end();
});

test("a map that isn't true fails `owlcrew check`", () => {
  const p = project({ check: { tests: "true" } }, FILES);
  assert.ok(crew(p.main, "check").ok);
  put(p.main, "e2e/new.mjs");
  put(p.main, ".owlcrew/features/cart.md", "## What it is\n");
  git(p.main, "rm", "-q", "src/empty.js");
  const found = crew(p.main, "check");
  assert.equal(found.ok, false);
  for (const text of [/no feature claims e2e\/new\.mjs/, /no file matches src\/empty\.js/, /has no part "How to get to it"/]) assert.match(found.text, text);
  p.end();
});

test("a project without app.mjs, or with a word we don't know, is told so", () => {
  const p = project({}, { "a.js": "" });
  assert.match(crew(p.main, "app", "up").text, /has no \.owlcrew\/app\.mjs/);
  put(p.main, ".owlcrew/app.mjs", "export default { servces: {} }");
  assert.match(crew(p.main, "app", "up").text, /unknown setting servces/);
  // it once wrote its lines into the file of another tool
  put(p.main, ".owlcrew/config.json", JSON.stringify({ proofs: "mine/index.json" }));
  assert.match(crew(p.main, "app", "up").text, /leave out "proofs"/);
  p.end();
});

test("a program of the copy finds no .env file", () => {
  const dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), "owlcrew-env-")));
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, ".env.local"), "LEAK=yes\n");
  const code = 'try { process.loadEnvFile(".env.local") } catch {} let read = "none"; try { read = require("fs").readFileSync(".env.local", "utf8").trim() } catch {} console.log(process.env.LEAK ?? "none", read)';
  const run = (...args) => execFileSync(process.execPath, [...args, "-e", code], { cwd: dir, encoding: "utf8", env: { PATH: process.env.PATH } }).trim();
  assert.equal(run(), "yes LEAK=yes"); // without it the file is read, so this test can fail
  assert.equal(run("--import", fileURLToPath(new URL("../lib/app/no-env-files.mjs", import.meta.url))), "none none");
  rmSync(dir, { recursive: true });
});

test("reports of Playwright count too, and options are read", () => {
  assert.deepEqual(counts({ stats: { expected: 3, unexpected: 1, flaky: 1, skipped: 2 } }), { passed: 4, failed: 1, skipped: 2 });
  assert.equal(counts({}), null);
  assert.deepEqual(parse(["/cart", "--as", "visitor", "--mobile"], "main"), { rest: ["/cart"], options: { as: "visitor", mobile: true, dark: false, affected: false, base: "main" } });
  assert.throws(() => parse(["--as"], "main"), /needs a value/);
  assert.throws(() => parse(["--dakr"], "main"), /Unknown option/);
});

test("without a downloaded browser the installed Chrome is used, and other errors stay what they are", async () => {
  const chromium = (error, chrome = true) => ({
    launch: async (o) => {
      if (o?.channel === "chrome" && chrome) return "chrome";
      throw new Error(error);
    },
  });
  assert.equal(await launch(chromium("Executable doesn't exist at /x")), "chrome");
  await assert.rejects(launch(chromium("Executable doesn't exist at /x", false)), /no browser to look with/);
  await assert.rejects(launch(chromium("crashed")), /crashed/);
  await assert.rejects(launch(chromium("Executable doesn't exist at /x"), { channel: "msedge" }), /Executable/); // the project's own choice
});
