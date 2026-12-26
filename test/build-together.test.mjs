// Runs the pipeline for several repositories with stand-ins: who is asked what, and when it stops.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const source = readFileSync(new URL("../workflows/build-together.js", import.meta.url), "utf8").replace("export const meta", "const meta");
const AsyncFunction = (async () => {}).constructor;
const slice = [[{ id: "one", task: "t", files: ["a.js"] }]];
const REPOS = ["api", "web"].map((id) => ({ id, folder: `/p/${id}`, spec: `/p/${id}/spec.md`, base: "main", waves: slice }));

async function build(answers, input = {}) {
  const asked = [];
  const alone = [];
  const agent = async (prompt, { agentType, label }) => {
    const role = agentType.split(":")[1];
    asked.push({ role, prompt, label });
    const answer = answers[role];
    return typeof answer === "function" ? answer(asked.filter((a) => a.role === role).length) : answer;
  };
  const workflow = async (name, args) => {
    alone.push({ name, ...args });
    return answers.build?.(args.folder) ?? { ready: true, later: [] };
  };
  // a job that throws gives null, as in Claude Code
  const parallel = (jobs) => Promise.all(jobs.map((j) => j().catch(() => null)));
  const args = { name: "euro", product: "/p", spec: "/p/spec.md", repos: REPOS, ...input };
  const result = await new AsyncFunction("args", "agent", "parallel", "phase", "log", "workflow", source)(args, agent, parallel, () => {}, () => {}, workflow);
  return { result, asked, alone, count: (role) => asked.filter((a) => a.role === role).length };
}
const crew = {
  builder: { report: "", open: [] },
  lander: { checksPass: true, commit: "abc", report: "" },
  verifier: { runPassed: true, runOutput: "ok", promises: [], findings: [], tried: "" },
  breaker: { findings: [], tried: "" },
  judge: { fixNow: [], later: [], dropped: 0 },
};
const fix = (repo) => ({ repo, title: "breaks", file: "a.js", command: "x", mustBeTrue: "y" });
const found = { title: "breaks", file: "a.js", command: "x", output: "", expected: "" };

test("each repository is built with its own spec, then the whole is used and attacked", async () => {
  const { result, alone, asked } = await build(crew);
  assert.equal(result.ready, true);
  assert.deepEqual(alone.map((a) => [a.name, a.folder, a.spec]), [["owlcrew:build", "/p/api", "/p/api/spec.md"], ["owlcrew:build", "/p/web", "/p/web/spec.md"]]);
  assert.deepEqual(asked.map((a) => a.role), ["verifier", "breaker"]);
  assert.match(asked[0].prompt, /owlcrew repos run euro/);
});

test("one that isn't ready, or that broke off, stops it before the whole is tried", async () => {
  const no = await build({ ...crew, build: (f) => (f === "/p/web" ? { ready: false, why: "no luck" } : undefined) });
  assert.match(no.result.why, /^Not ready by themselves: web \(no luck\)$/);
  assert.equal(no.asked.length, 0);
  const off = await build({ ...crew, build: () => { throw new Error("x"); } });
  assert.match(off.result.why, /api \(The run did not finish\); web/);
  // the next run doesn't build the finished one again
  const rest = await build(crew, { repos: [{ ...REPOS[0], waves: undefined }, REPOS[1]] });
  assert.deepEqual(rest.alone.map((a) => a.folder), ["/p/web"]);
});

test("only the repository with the cause is repaired, then the whole is tried again", async () => {
  const { result, asked, count } = await build({ ...crew, breaker: (n) => ({ findings: n === 1 ? [found] : [], tried: "" }), judge: { ...crew.judge, fixNow: [fix("api")] } });
  assert.deepEqual([result.ready, result.rounds, count("verifier")], [true, 2, 2]);
  assert.deepEqual(asked.filter((a) => /repair|land/.test(a.label)).map((a) => a.label), ["repair api 1", "land api 1"]);
});

test("it stops, and says why", async () => {
  const breaker = { findings: [found], tried: "" };
  const why = async (answers) => (await build({ ...crew, breaker, ...answers })).result;
  assert.match((await why({ judge: { ...crew.judge, fixNow: [fix("mail")] } })).why, /also needs a change in: mail/);
  assert.match((await why({ judge: { ...crew.judge, fixNow: [fix("api")] } })).why, /after 2 rounds/);
  assert.match((await why({ judge: { ...crew.judge, fixNow: [fix("api")] }, builder: { report: "", open: [{ title: "agreement", file: "", why: "wrong" }] } })).why, /api \(agreement: wrong\)/);
  assert.match((await why({ judge: { ...crew.judge, fixNow: [fix("api")] }, lander: { checksPass: false } })).why, /checks do not pass/);
  assert.match((await why({ verifier: { ...crew.verifier, runPassed: false } })).why, /does not pass `owlcrew repos run`/);
  assert.match((await why({ breaker: null })).why, /Nobody could attack/);
});
