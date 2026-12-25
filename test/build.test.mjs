// Runs the pipeline with stand-ins for the agents: who is asked what, and when it stops.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const source = readFileSync(new URL("../workflows/build.js", import.meta.url), "utf8").replace("export const meta", "const meta");
const AsyncFunction = (async () => {}).constructor;

async function build(answers, input = {}) {
  const asked = [];
  const agent = async (prompt, options) => {
    const role = options.agentType.split(":")[1];
    asked.push({ role, prompt, label: options.label });
    const answer = answers[role];
    return typeof answer === "function" ? answer(asked.filter((a) => a.role === role).length) : answer;
  };
  const parallel = (jobs) => Promise.all(jobs.map((j) => j()));
  const args = { folder: "/shop", spec: "/shop/spec.md", waves: [[{ id: "one", task: "t", files: ["a.js"] }]], ...input };
  const result = await new AsyncFunction("args", "agent", "parallel", "phase", "log", source)(args, agent, parallel, () => {}, () => {});
  return { result, asked, count: (role) => asked.filter((a) => a.role === role).length };
}
const landed = { checksPass: true, commit: "abc", risk: "low", riskReasons: [], report: "", open: [] };
const crew = {
  builder: { report: "done", open: [] },
  lander: landed,
  verifier: { promises: [{ statement: "p", kept: "yes", evidence: "" }], findings: [], tried: "" },
  breaker: { findings: [], tried: "" },
  security: { findings: [], tried: "" },
  judge: { fixNow: [], later: [], dropped: 0 },
};
const problem = { title: "breaks", file: "a.js", command: "x", mustBeTrue: "y" };

test("nothing reported: ready, and no judge is paid for", async () => {
  const { result, count } = await build(crew);
  assert.equal(result.ready, true);
  assert.deepEqual([count("breaker"), count("security"), count("judge")], [1, 0, 0]);
});

test("what a builder or the lander left open reaches the judge", async () => {
  const { asked, count } = await build({
    ...crew,
    builder: { report: "done", open: [{ title: "the run page still blames us", file: "run.js", why: "not my file" }] },
    lander: { ...landed, open: [{ title: "try again gets past it", file: "b.js", why: "needs a decision" }] },
  });
  assert.equal(count("judge"), 1);
  const { prompt } = asked.find((a) => a.role === "judge");
  assert.match(prompt, /the run page still blames us/);
  assert.match(prompt, /try again gets past it/);
  assert.ok(asked.filter((a) => a.role === "breaker").every((a) => !/still blames us/.test(a.prompt)), "the attackers look with fresh eyes");
});

test("harm that stays gets a security look and a second attacker", async () => {
  const { count } = await build({ ...crew, lander: { ...landed, risk: "high", riskReasons: ["money"] } });
  assert.deepEqual([count("breaker"), count("security")], [2, 1]);
});

test("a real problem is repaired and looked at again, and it doesn't go on for ever", async () => {
  const report = { ...problem, output: "", expected: "" };
  const once = await build({ ...crew, breaker: (n) => ({ findings: n === 1 ? [report] : [], tried: "" }), judge: { fixNow: [problem], later: [], dropped: 0 } });
  assert.deepEqual([once.result.ready, once.result.rounds, once.count("builder")], [true, 2, 2]);
  const never = await build({ ...crew, breaker: { findings: [report], tried: "" }, judge: { fixNow: [problem], later: [], dropped: 0 } }, { rounds: 2 });
  assert.deepEqual([never.result.ready, never.count("judge")], [false, 2]);
  assert.match(never.result.why, /after 2 rounds/);
});

test("nobody is silently missing", async () => {
  assert.match((await build({ ...crew, builder: null })).result.why, /stopped before finishing: one/);
  assert.match((await build({ ...crew, breaker: null })).result.why, /Nobody could attack/);
  assert.match((await build({ ...crew, lander: { ...landed, checksPass: false } })).result.why, /checks do not pass/);
});
