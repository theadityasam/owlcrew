import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { agent, job, repeated, report } from "../scripts/tokens.mjs";

const at = (seconds) => new Date(Date.UTC(2026, 0, 1) + seconds * 1000).toISOString();
const said = (id, seconds, use, model = "claude-opus-5-6") => ({ type: "assistant", timestamp: at(seconds), message: { id, model, usage: { input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, ...use }, content: [] } });
const got = (text) => ({ type: "user", timestamp: at(1), message: { content: [{ type: "tool_result", content: [{ type: "text", text }] }] } });
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);

test("an answer written in several records counts once, with its last numbers", () => {
  const a = agent([said("m1", 0, { output_tokens: 1 }), said("m1", 1, { output_tokens: 1_000_000 })], "breaker");
  assert.equal(a.calls, 1);
  assert.equal(a.output, 1_000_000);
  near(a.cost, 20);
});

test("each kind of token has its own price", () => {
  const one = (use) => agent([said("m", 0, use)], "x").cost;
  near(one({ input_tokens: 1e6 }), 4);
  near(one({ cache_read_input_tokens: 1e6 }), 0.2);
  near(one({ cache_creation_input_tokens: 1e6 }), 5);
  near(one({ cache_creation_input_tokens: 1e6, cache_creation: { ephemeral_1h_input_tokens: 1e6 } }), 8);
});

test("saved context written again after a long wait is a loss, after a short one it isn't", () => {
  const wait = (seconds) => agent([said("a", 0, { cache_creation_input_tokens: 100_000 }), said("b", seconds, { cache_creation_input_tokens: 90_000, cache_read_input_tokens: 20_000 })], "x");
  assert.equal(wait(301).lostTokens, 80_000);
  near(wait(301).lostCost, (80_000 * 4.8) / 1e6);
  assert.equal(wait(299).lostTokens, 0);
});

test("a long wait that lost nothing costs nothing", () => {
  assert.equal(agent([said("a", 0, { cache_creation_input_tokens: 100_000 }), said("b", 900, { cache_creation_input_tokens: 5_000, cache_read_input_tokens: 100_000 })], "x").lostTokens, 0);
});

test("the same line in two agents is repeated, with or without a line number", () => {
  const line = "export function somethingLongEnough() {";
  const a = agent([got(`   12\t${line}`)], "a");
  near(repeated([a, agent([got(line)], "b")]), 0.5);
  near(repeated([a, agent([got("a completely different line of text")], "b")]), 0);
});

test("a model without a price is said, not counted as free", () => {
  assert.match(report({ all: [agent([said("a", 0, { output_tokens: 5 }, "other-model")], "x")], repeated: 0 }), /\+ unknown[\s\S]*--price/);
});

test("the printed table holds nothing private", () => {
  const folder = path.join(mkdtempSync(path.join(os.tmpdir(), "owlcrew-tokens-")), "session");
  mkdirSync(path.join(folder, "subagents/workflows/wf_1"), { recursive: true });
  const jsonl = (list) => list.map((r) => JSON.stringify(r)).join("\n") + '\n{"type":"assis'; // cut off
  writeFileSync(`${folder}.jsonl`, jsonl([said("a", 0, { output_tokens: 10 })]));
  const worker = path.join(folder, "subagents/workflows/wf_1/agent-1");
  writeFileSync(`${worker}.jsonl`, jsonl([said("b", 0, { output_tokens: 10 }), got("a line with a secret-customer-name in it")]));
  writeFileSync(`${worker}.meta.json`, JSON.stringify({ agentType: "owlcrew:builder", description: "secret-task" }));
  assert.deepEqual(job(`${folder}.jsonl`).all.map((a) => a.role), ["lead", "builder"]);
  const script = fileURLToPath(new URL("../scripts/tokens.mjs", import.meta.url));
  for (const more of [[], ["--json"]]) {
    const out = execFileSync(process.execPath, [script, `${folder}.jsonl`, ...more], { encoding: "utf8" });
    assert.match(out, /builder/);
    assert.doesNotMatch(out, /secret|session|owlcrew-tokens/);
  }
});
