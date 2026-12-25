import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { entries, table } from "../scripts/eval-results.mjs";

const run = (score, a, b) => ({ score, costUsd: 0.2, error: null, tracePath: "/private/tmp/secret-path", graders: [{ name: "a", passed: a, evidence: "an answer" }, { name: "b", passed: b }] });
const result = { startedAt: "2026-01-31T10:00:00Z", claudeVersion: "2.1.0", partial: false, cases: [{ name: "one", arms: { with: [run(1, true, true), run(0.5, true, false)], without: [run(1, true, true), run(1, true, true)] } }] };

test("an entry holds scores and what was missed, and nothing else", () => {
  const [e] = entries(result, { model: "m", commit: "abc", system: "darwin arm64" });
  assert.deepEqual([e.with.score, e.without.score, e.with.passed], [0.75, 1, { a: 2, b: 1 }]);
  assert.doesNotMatch(JSON.stringify(e), /secret-path|an answer/);
  assert.match(table([e]), /\| 0\.75 \| 1\.00 \| \$0\.20 \/ \$0\.20 \| b 1\/2 \| none \|/);
});

test("a run that stopped early, or without a model's name, isn't filed", () => {
  assert.throws(() => entries({ ...result, partial: true }, { model: "m" }), /stopped early/);
  assert.throws(() => entries(result, {}), /which model/);
});

test("the published table is the one the history gives", () => {
  const file = (f) => new URL(`../evals/${f}`, import.meta.url);
  if (!existsSync(file("history.jsonl"))) return;
  const history = readFileSync(file("history.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  assert.ok(readFileSync(file("RESULTS.md"), "utf8").includes(table(history)), "run scripts/eval-results.mjs instead of editing the table");
});
