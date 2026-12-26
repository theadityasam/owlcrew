import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, utimesSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { decide } from "../hooks/guard.mjs";
import { news } from "../hooks/news.mjs";
import { load } from "../lib/config.mjs";
import { doctor } from "../lib/doctor.mjs";
import { git, project, put } from "./helpers.mjs";

const BIN = fileURLToPath(new URL("../bin/owlcrew", import.meta.url));
const crew = (dir, ...args) => {
  const done = spawnSync(process.execPath, [BIN, ...args], { cwd: dir, encoding: "utf8" });
  return { code: done.status, text: done.stdout + done.stderr };
};
const see = (root) => doctor(root, load(root), () => true);
const temp = () => realpathSync(mkdtempSync(path.join(os.tmpdir(), "owlcrew-doctor-")));

test("without git, or without a commit, every command says so in a sentence", () => {
  const dir = temp();
  for (const c of [["check"], ["status"], ["risk"], ["tree"], ["save"], ["copy", "new", "shop"], ["app", "up"]]) {
    const r = crew(dir, ...c);
    assert.equal(r.code, 1, c.join(" "));
    assert.match(r.text, /^This folder has no git repository.*\n$/, c.join(" "));
  }
  assert.match(crew(dir, "doctor").text, /git init/);
  git(dir, "init", "-q", "-b", "main");
  assert.match(crew(dir, "copy", "new", "shop").text, /^There is no commit yet.*\n$/);
  assert.match(crew(dir, "doctor").text, /no commit yet[\s\S]*Not set up/);
  rmSync(dir, { recursive: true });
});

test("doctor says what setup has to do, and stops saying it when it is done", () => {
  const p = project(null, { "a.js": "" });
  assert.match(see(p.main).todo.join(), /Not set up/);
  assert.equal(crew(p.main, "doctor").code, 1);
  put(p.main, ".owlcrew/config.json", "{}");
  assert.match(see(p.main).todo.join("\n"), /names no checks/);
  put(p.main, ".owlcrew/config.json", JSON.stringify({ check: { tests: "true" } }));
  assert.deepEqual(see(p.main).todo, []);
  assert.match(see(p.main).notes.join(), /agents can't use the app/);
  assert.equal(crew(p.main, "doctor").code, 0);
  p.end();
});

test("in a project without setup, filing a proof or making a copy leaves nothing for git to see", () => {
  const dir = temp();
  git(dir, "init", "-q", "-b", "main");
  put(dir, "a.js");
  git(dir, "add", "-A");
  git(dir, "commit", "-qm", "first");
  const folder = crew(dir, "copy", "new", "pause").text.trim();
  assert.equal(git(dir, "status", "--porcelain"), "");
  put(folder, "a.js", "changed");
  assert.equal(crew(folder, "review", "ready", "--note", "tried it").code, 0);
  assert.equal(git(folder, "status", "--porcelain"), "M a.js");
  // it once said "no review yet", because the review itself had changed the folder
  assert.match(crew(folder, "status").text, /^Ready/);
  crew(dir, "copy", "scratch", "again");
  assert.equal(git(dir, "status", "--porcelain"), "");
  rmSync(dir, { recursive: true });
});

test("a setup that waits on another branch is found, not made twice", () => {
  const p = project(null, { "a.js": "" });
  put(p.feature, ".owlcrew/config.json", JSON.stringify({ check: { tests: "true" } }));
  git(p.feature, "add", "-A");
  git(p.feature, "commit", "-qm", "setup");
  put(p.feature, "a.js", "later work");
  git(p.feature, "commit", "-qam", "the feature itself");
  const [, commit] = /done on the branch feature.*git cherry-pick (\w+)/.exec(see(p.main).todo.join());
  git(p.main, "cherry-pick", commit);
  assert.deepEqual(see(p.main).todo, []);
  assert.equal(git(p.main, "show", "HEAD:a.js"), "");
  p.end();
});

test("what is missing on the computer is a note with its price, not a stop", () => {
  const p = project({ check: { tests: "true" } }, { ".owlcrew/app.mjs": "export default { services: { web: {} } }" });
  const found = doctor(p.main, load(p.main), () => false);
  assert.deepEqual(found.todo, []);
  assert.match(found.notes.join("\n"), /Playwright isn't installed[\s\S]*No GitHub CLI/);
  p.end();
});

test("setup may write its two files until they are committed, and workers never", () => {
  const p = project(null, { "budgets.json": "{}" });
  const write = (file, who) => decide({ tool_name: "Write", tool_input: { file_path: path.join(p.feature, file) }, cwd: p.feature, agent_type: who && `owlcrew:${who}` })?.decision ?? "fine";
  const APP = ".owlcrew/app.mjs";
  for (const f of [".owlcrew/config.json", APP]) {
    assert.equal(write(f), "fine", f);
    assert.equal(write(f, "builder"), "deny", f);
  }
  assert.equal(write(".github/workflows/ci.yml"), "ask");
  assert.equal(write(".claude/settings.json"), "ask");
  put(p.feature, ".owlcrew/config.json", "{}");
  put(p.feature, APP, "export default { services: { web: {} } }");
  assert.equal(write(".owlcrew/config.json"), "fine"); // still being written
  git(p.feature, "add", "-A");
  git(p.feature, "commit", "-qm", "setup");
  for (const f of [".owlcrew/config.json", APP]) assert.equal(write(f), "ask", f);
  // taking the file away first doesn't open the door again
  rmSync(path.join(p.feature, ".owlcrew/config.json"));
  assert.equal(write(".owlcrew/config.json"), "ask");
  p.end();
});

test("news come once a day, only to an installed copy, and never as an error", () => {
  const p = project({});
  const dir = temp();
  const newest = git(p.main, "rev-parse", "HEAD");
  const root = (name) => {
    mkdirSync(path.join(dir, name), { recursive: true });
    return path.join(dir, name);
  };
  const data = path.join(dir, "data");
  const ask = (version, more = {}) => news({ root: root(version), data, repository: p.main, ...more });
  assert.match(ask("0123456789ab"), /newer owlcrew/);
  assert.equal(ask("0123456789ab"), null); // asked a moment ago
  const yesterday = new Date(Date.now() - 25 * 60 * 60 * 1000);
  utimesSync(path.join(data, "asked"), yesterday, yesterday);
  assert.match(ask("0123456789ab"), /newer owlcrew/);
  const later = { now: Date.now() + 25 * 60 * 60 * 1000 };
  assert.equal(ask(newest.slice(0, 12), later), null);
  assert.equal(ask("owlcrew", later), null);
  assert.equal(ask("0123456789ab", { ...later, repository: path.join(dir, "nowhere") }), null);
  rmSync(dir, { recursive: true });
  p.end();
});
