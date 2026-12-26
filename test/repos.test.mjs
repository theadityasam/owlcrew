import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { decide } from "../hooks/guard.mjs";
import { planOf, productOf, reached } from "../lib/repos.mjs";
import { git, put } from "./helpers.mjs";

const BIN = fileURLToPath(new URL("../bin/owlcrew", import.meta.url));
const crew = (dir, ...args) => {
  const done = spawnSync(process.execPath, [BIN, ...args], { cwd: dir, encoding: "utf8" });
  return { ok: done.status === 0, text: done.stdout + done.stderr };
};
const PAGE = "## What it is\n## How to get to it\n## How to drive it\n## What proves it works\n## Gotchas\n";
const service = (ports, more) => `export default {
  services: { web: { ports: ${ports}, run: () => ["node", "server.mjs"], env: (c) => ({ PORT: String(c.ports.web) }), ready: "/health" } },
  ${more}
  test: { files: "e2e/*.mjs", command: (c, file, report) => ["node", file, report], env: (c) => ({ WEB: c.url.web }) },
};`;
const e2e = (expected) => `import { writeFileSync } from "node:fs"; const text = await (await fetch(process.env.WEB + "/price")).text(); const ok = ${expected}.test(text); if (!ok) console.log("got " + text); writeFileSync(process.argv[2], JSON.stringify({ numPassedTests: ok ? 1 : 0, numFailedTests: ok ? 0 : 1 }));`;
const map = (extra) => JSON.stringify([{ id: "price", name: "The price", paths: ["server.mjs"], e2e: ["e2e/price.mjs"], doc: "features/price.md", ...extra }]);
const API = (body) => `import http from "node:http"; http.createServer((q, r) => { if (q.url === "/health") return r.end("ok"); if (q.headers.key !== process.env.KEY) return r.writeHead(401).end("who are you?"); r.end(JSON.stringify(${body})); }).listen(process.env.PORT, "127.0.0.1");`;
const WEB = (read) => `import http from "node:http"; http.createServer(async (q, r) => { if (q.url === "/health") return r.end("ok"); if (!process.env.API) return r.end("costs 5"); const p = await (await fetch(process.env.API + "/price", { headers: { key: process.env.KEY, connection: "close" } })).json().catch(() => ({})); r.end("costs " + ${read}); }).listen(process.env.PORT, "127.0.0.1");`;

const REPOS = {
  api: {
    ".owlcrew/app.mjs": service("[21100, 21499]", "env: (c) => ({ KEY: c.secret }), share: (c) => ({ key: c.secret }),"),
    ".owlcrew/features.json": map(),
    "server.mjs": API("{ price: 5 }"),
    "e2e/price.mjs": "// the api's own test: it answers only who has the key\n" + e2e("/who are you/"),
  },
  web: {
    ".owlcrew/app.mjs": service("[21500, 21999]", 'env: (c) => ({ API: c.others.api?.url.web ?? "", KEY: c.others.api?.key ?? "" }),'),
    ".owlcrew/features.json": map({ uses: ["api"] }),
    "server.mjs": WEB("p.price"),
    "e2e/price.mjs": e2e("/^costs 5$/"),
  },
  docs: { ".owlcrew/app.mjs": service("[22000, 22499]", ""), ".owlcrew/features.json": map(), "server.mjs": API("1"), "e2e/price.mjs": e2e("/x/") },
};

/** A folder with three repositories. It has no git itself. */
function product() {
  // outside of our own repository, because this folder must have no git around it
  const root = realpathSync(mkdtempSync(path.join(os.tmpdir(), "owlcrew-r-")));
  for (const [id, files] of Object.entries(REPOS)) {
    const dir = path.join(root, id);
    mkdirSync(dir);
    git(dir, "init", "-q", "-b", "main");
    put(dir, ".owlcrew/config.json", JSON.stringify({ check: { tests: "true" }, app: ["server.mjs"] }));
    put(dir, ".owlcrew/features/price.md", PAGE);
    for (const [f, text] of Object.entries(files)) put(dir, f, text);
    git(dir, "add", "-A");
    git(dir, "commit", "-qm", "first");
  }
  put(root, ".owlcrew/repos.json", JSON.stringify({ web: { uses: ["api"] }, api: { path: "api" }, docs: {} }));
  return root;
}

test("whoever is used comes first, and a circle is refused", () => {
  const root = product();
  try {
    assert.deepEqual(productOf(path.join(root, "web")).order, ["api", "docs", "web"]);
    assert.deepEqual([...reached(productOf(root), ["api"])], ["api", "web"]);
    put(root, ".owlcrew/repos.json", JSON.stringify({ web: { uses: ["api"] }, api: { uses: ["web"] } }));
    assert.match(crew(root, "repos").text, /web and api use each other/);
    put(root, ".owlcrew/repos.json", JSON.stringify({ web: { uses: ["pay"] } }));
    assert.match(crew(root, "repos").text, /web uses pay, which isn't listed/);
    rmSync(path.join(root, ".owlcrew"), { recursive: true });
    assert.match(crew(root, "doctor").text, /several repositories: api, docs, web/);
    assert.match(crew(root, "repos").text, /There is no .owlcrew\/repos.json/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

describe("one change in two repositories", () => {
  let root, api, web;
  before(() => {
    root = product();
    api = path.join(root, "api/.claude/worktrees/euro");
    web = path.join(root, "web/.claude/worktrees/euro");
  });
  after(() => {
    crew(root, "repos", "down", "euro");
    rmSync(root, { recursive: true, force: true });
  });

  test("they get a folder of the same name each, and only who is concerned takes part", () => {
    assert.ok(crew(root, "repos").ok, crew(root, "repos").text);
    assert.ok(crew(root, "doctor").ok);
    assert.match(crew(root, "repos", "new", "euro", "shop").text, /Unknown: shop/);
    assert.ok(crew(root, "repos", "new", "euro", "web", "api").ok);
    assert.ok(existsSync(api) && existsSync(web));
    const plan = planOf(productOf(web), "euro");
    assert.deepEqual([plan.changed, plan.involved, plan.steps], [["api", "web"], ["api", "web"], [["api"], ["api", "web"]]]);
  });

  test("right as a whole, but broken for as long as only the first is live: that is found", () => {
    put(api, "server.mjs", API("{ amount: 5 }"));
    put(web, "server.mjs", WEB("p.amount"));
    const ran = crew(root, "repos", "run", "euro");
    assert.equal(ran.ok, false);
    assert.match(ran.text, /\nNOT OK: after api is released/);
    assert.match(ran.text, /\nok: after api, web are released/, ran.text);
    const status = crew(root, "repos", "status", "euro").text;
    assert.match(status, /it failed: all repositories together after api is released/);
    assert.match(crew(web, "status").text, /it failed: all repositories together/);
  });

  test("an api that answers both ways passes every step, and an edit asks for a new try", () => {
    put(api, "server.mjs", API("{ price: 5, amount: 5 }"));
    assert.match(crew(root, "repos", "status", "euro").text, /not tried with this code/);
    const ran = crew(root, "repos", "run", "euro");
    assert.ok(ran.ok, ran.text);
    for (const dir of [api, web]) {
      assert.ok(crew(dir, "check").ok);
      assert.ok(crew(dir, "review", "ready", "--note", "tried").ok);
      assert.ok(crew(dir, "status").ok, crew(dir, "status").text);
    }
    assert.match(crew(root, "repos", "status", "euro").text, /in this order.*api \(risk low\), then web/);
    put(web, "README.md", "only words\n");
    assert.ok(crew(root, "repos", "status", "euro").ok);
    put(web, "server.mjs", WEB("p.amount ?? p.price"));
    assert.match(crew(root, "repos", "status", "euro").text, /web: `owlcrew check`[^]*together after api, web are released/);
    assert.doesNotMatch(crew(root, "repos", "status", "euro").text, /after api is released/, "that step has the live web, which hasn't changed");
  });

  test("nobody says that it uses the other one: that is no proof", () => {
    put(web, ".owlcrew/features.json", map());
    assert.match(crew(root, "repos", "run", "euro").text, /web: NOT OK: no feature says that it uses api/);
  });

  test("half released by hand, a copy alone afterwards, and down leaves nothing running", async () => {
    const up = crew(root, "repos", "up", "euro", "--after", "api");
    assert.ok(up.ok, up.text);
    assert.match(up.text, /api\s+new .*\n\s+web\s+live/);
    assert.match(crew(path.join(root, "web/.claude/worktrees/copy-euro-live"), "app", "up").text, /healthy, together with api/);
    assert.ok(crew(root, "repos", "down", "euro").ok);
    assert.ok(!existsSync(path.join(root, "web/.claude/worktrees/copy-euro-live")));
    assert.ok(!existsSync(path.join(api, ".owlcrew/state/app/state.json")));
    assert.ok(readFileSync(path.join(root, ".owlcrew/state/together.jsonl"), "utf8").length);
  });

  test("a repository without a setup can't be tried, and that is said", () => {
    git(path.join(root, "web"), "rm", "-rqf", ".owlcrew");
    git(path.join(root, "web"), "commit", "-qm", "no setup");
    put(api, "server.mjs", API("{ price: 6 }"));
    // web's branch still has it, as when the setup isn't merged yet: then that commit is used
    assert.match(crew(root, "repos", "up", "euro", "--after", "api").text, /web\s+live/);
    git(path.join(root, "web"), "worktree", "remove", "--force", web);
    git(path.join(root, "web"), "branch", "-D", "euro");
    crew(root, "repos", "down", "euro");
    git(path.join(root, "web"), "update-ref", "refs/heads/main", git(path.join(root, "web"), "commit-tree", "-m", "never set up", "main^{tree}"));
    assert.match(crew(api, "status").text, /web isn't set up for owlcrew yet/);
  });

  test("a worker can't change who is tried together", () => {
    const edit = (agent_type) => decide({ tool_name: "Edit", tool_input: { file_path: path.join(root, ".owlcrew/repos.json") }, cwd: root, agent_type });
    assert.equal(edit("owlcrew:builder").decision, "deny");
    assert.equal(edit(undefined), null);
  });

  test("remove starts with the repositories, then the folder around them", () => {
    assert.match(crew(root, "remove").text, /in these repositories first[^]*\/api\n[^]*for good/);
    assert.match(crew(root, "remove", "--yes").text, /Nothing was removed/);
    for (const id of Object.keys(REPOS)) assert.ok(crew(path.join(root, id), "remove", "--yes").ok);
    assert.ok(crew(root, "remove", "--yes").ok);
    assert.ok(!existsSync(path.join(root, ".owlcrew")));
  });
});
