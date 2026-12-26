import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { after, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { glob } from "../lib/config.mjs";
import { riskOf } from "../lib/proof.mjs";
import { treeHash } from "../lib/tree.mjs";
import { git, project, put } from "./helpers.mjs";

const bin = fileURLToPath(new URL("../bin/owlcrew", import.meta.url));
const config = { check: { tests: "test ! -f src/broken.ts" }, app: ["src/**"], docs: ["docs/**/*.md"], proofs: ".owlcrew/state/used.json", risks: { "database change": ["db/**"] } };
const { main, feature, end } = project(config, { "src/a.ts": "1\n", "docs/a.md": "a\n" });
after(end);
const crew = (...args) => {
  const r = spawnSync(process.execPath, [bin, ...args], { cwd: feature, encoding: "utf8" });
  return { ok: r.status === 0, text: (r.stdout + r.stderr).trim() };
};
const used = (...tries) => put(feature, ".owlcrew/state/used.json", JSON.stringify(tries.map((t) => ({ tree: treeHash(feature), time: "2026-01-01", command: "look", ...t }))));

test("globs", () => {
  for (const [p, yes, no] of [
    ["src/**", "src/a/b.ts", "lib/src/a"],
    ["*.md", "README.md", "docs/a.md"],
    ["docs/**/*.md", "docs/a.md", "docs/a.ts"],
    ["**/*.{key,pem}", "a/b.pem", "a/b.pub"],
    ["a.b", "a.b", "axb"],
  ]) {
    assert.match(yes, glob(p));
    assert.doesNotMatch(no, glob(p));
  }
});

test("the hash follows the content and leaves the index alone", () => {
  const before = treeHash(feature);
  assert.equal(before, git(feature, "rev-parse", "HEAD^{tree}"));
  put(feature, "src/new.ts");
  const changed = treeHash(feature);
  assert.notEqual(changed, before);
  assert.equal(git(feature, "diff", "--cached", "--name-only"), "");
  put(feature, ".owlcrew/state/x");
  assert.equal(treeHash(feature), changed);
});

test("risk comes from the files", () => {
  const c = { docs: ["docs/**"], gates: ["budgets.json"], risks: { "database change": ["db/**"] } };
  assert.equal(riskOf(["docs/a.md"], c).level, "none");
  assert.equal(riskOf(["src/a.ts", "db/x.test.ts"], c).level, "low");
  assert.deepEqual(riskOf(["db/1.sql", "budgets.json"], c), { level: "high", reasons: ["database change", "our own gates"] });
});

describe("one change from start to pull request", () => {
  test("owes everything at first", () => assert.match(crew("status").text, /has not passed[\s\S]*nobody has used[\s\S]*no review yet/));
  test("a failing check is no proof", () => {
    put(feature, "src/broken.ts");
    assert.equal(crew("check").ok, false);
    assert.equal(crew("checked").ok, false);
    spawnSync("rm", [path.join(feature, "src/broken.ts")]);
  });
  test("each proof takes its line away", () => {
    assert.equal(crew("check").ok, true);
    used({ target: "/", ok: false });
    assert.match(crew("status").text, /^the app failed when it was used: \//);
    used({ target: "/", ok: false }, { target: "/", ok: true });
    crew("review", "blocked", "--note", "loses the order");
    assert.match(crew("status").text, /^the review found a problem: loses the order$/);
    crew("review", "ready", "--note", "tried 4 ways to break it");
    assert.deepEqual(crew("status"), { ok: true, text: "Ready for a pull request. Risk: low." });
  });
  test("committing keeps them, a document keeps them, any other edit doesn't", () => {
    git(feature, "add", "-A");
    git(feature, "commit", "-qm", "change");
    assert.equal(crew("status").ok, true);
    put(feature, "docs/b.md");
    assert.equal(crew("status").ok, true);
    put(feature, "src/a.ts", "2\n");
    assert.match(crew("status").text, /has not passed[\s\S]*nobody has used[\s\S]*no review yet/);
  });
});

test("a lander can't stop before the checks passed", () => {
  const hook = fileURLToPath(new URL("../hooks/landed.mjs", import.meta.url));
  const stop = (extra) => spawnSync(process.execPath, [hook], { input: JSON.stringify({ cwd: main, last_assistant_message: `done\nfolder: ${feature}`, ...extra }), encoding: "utf8" }).stdout;
  assert.equal(JSON.parse(stop()).decision, "block");
  assert.equal(stop({ stop_hook_active: true }), "");
  assert.equal(crew("check").ok, true);
  assert.equal(stop(), "");
});

test("copies", () => {
  const folder = crew("copy", "scratch", "try-1").text;
  assert.match(folder, /\.claude\/worktrees\/copy-try-1$/);
  assert.ok(existsSync(path.join(folder, "src/a.ts")));
  crew("copy", "drop", "try-1");
  assert.equal(existsSync(folder), false);
  assert.match(crew("copy", "new", "dark-mode").text, /worktrees\/dark-mode$/);
  assert.equal(crew("copy", "new", "../x").ok, false);
});
