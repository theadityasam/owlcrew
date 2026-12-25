import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { after, test } from "node:test";
import { isSaved, save } from "../lib/save.mjs";
import { git, project, put } from "./helpers.mjs";

const { main, feature, end } = project({}, { "a.txt": "committed\n", "b.txt": "committed\n" });
after(end);
const read = (f) => readFileSync(path.join(feature, f), "utf8");

test("save changes nothing, and everything unsaved comes back", () => {
  put(feature, "a.txt", "staged\n");
  git(feature, "add", "a.txt");
  put(feature, "a.txt", "changed again\n");
  put(feature, "note.txt", "only here\n");
  const before = git(feature, "status", "--porcelain");
  const head = git(feature, "rev-parse", "HEAD");
  assert.equal(isSaved(feature), false);

  const id = save(feature);
  assert.equal(git(feature, "status", "--porcelain"), before);
  assert.equal(git(feature, "rev-parse", "HEAD"), head);
  assert.equal(git(feature, "stash", "list"), "");
  assert.equal(isSaved(feature), true);

  git(feature, "reset", "--hard", "-q");
  git(feature, "clean", "-fdq");
  assert.equal(read("a.txt"), "committed\n");
  assert.equal(existsSync(path.join(feature, "note.txt")), false);
  git(feature, "gc", "-q", "--prune=now"); // a save outlives git's own cleaning

  git(feature, "restore", `--source=${id}`, "--", ".");
  assert.equal(read("a.txt"), "changed again\n");
  assert.equal(read("note.txt"), "only here\n");
  assert.equal(git(feature, "show", `${id}^2:a.txt`), "staged");
});

test("a save counts only for exactly what was saved, on the same commit", () => {
  assert.equal(isSaved(feature), true);
  put(feature, "b.txt", "one more\n");
  assert.equal(isSaved(feature), false);
  git(main, "commit", "--allow-empty", "-qm", "elsewhere");
  save(feature);
  assert.equal(isSaved(feature), true);
  git(feature, "commit", "--allow-empty", "-qm", "moved on");
  assert.equal(isSaved(feature), false);
});
