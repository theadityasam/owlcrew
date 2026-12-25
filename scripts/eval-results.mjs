#!/usr/bin/env node
// Adds an eval run to evals/history.jsonl and writes the table in evals/RESULTS.md again.
//   node scripts/eval-results.mjs <aggregate-result.json> --model claude-opus-5-6 [--note "what changed"]
// It keeps scores and costs only: no answers, no paths, nothing about you.
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";

const round = (n, places = 2) => Math.round(n * 10 ** places) / 10 ** places;
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

/** One entry per case. */
export function entries(result, { model, note = "", commit, system }) {
  if (!model) throw new Error("Say which model ran: --model claude-opus-5-6");
  if (result.partial) throw new Error("This run stopped early, so its scores can't be compared.");
  return result.cases.map((c) => {
    const arm = (runs) =>
      runs?.length
        ? {
            score: round(mean(runs.map((r) => r.score))),
            cost: round(mean(runs.map((r) => r.costUsd))),
            errors: runs.filter((r) => r.error).length,
            passed: Object.fromEntries(runs[0].graders.map((g) => [g.name, runs.filter((r) => r.graders.find((x) => x.name === g.name)?.passed).length])),
          }
        : null;
    return { date: result.startedAt.slice(0, 10), case: c.name, runs: c.arms.with.length, model, claudeCode: result.claudeVersion, system, commit, note, with: arm(c.arms.with), without: arm(c.arms.without) };
  });
}

const cell = (text) => String(text).replace(/\|/g, "\\|");
export function table(history) {
  const weak = (e, a) => (a ? Object.entries(a.passed).filter(([, n]) => n < e.runs).map(([g, n]) => `${g} ${n}/${e.runs}`).join(", ") || "none" : "not run");
  return [
    "| Date | Case | Model | Commit | Runs | With | Without | Cost a run | Missed with owlcrew | Missed without | Note |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ...[...history].reverse().map((e) =>
      `| ${[e.date, e.case, e.model, e.commit, e.runs, e.with.score.toFixed(2), e.without?.score.toFixed(2) ?? "not run", `$${e.with.cost.toFixed(2)} / ${e.without ? `$${e.without.cost.toFixed(2)}` : "not run"}`, weak(e, e.with), weak(e, e.without), e.note].map(cell).join(" | ")} |`),
  ].join("\n");
}

const START = "<!-- table: written by scripts/eval-results.mjs -->";
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [file, ...rest] = process.argv.slice(2);
  const option = (name) => (rest.includes(name) ? rest[rest.indexOf(name) + 1] : undefined);
  const at = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
  const git = (...a) => execFileSync("git", a, { cwd: at("."), encoding: "utf8" }).trim();
  if (!file) {
    console.log("usage: node scripts/eval-results.mjs <aggregate-result.json> --model <id> [--note text]");
    process.exit(2);
  }
  // results count for the prompts that were tested, so say it when they weren't committed
  const changed = git("status", "--porcelain", "--", "agents", "skills", "hooks", "lib", "workflows", "evals", ":!evals/history.jsonl", ":!evals/RESULTS.md");
  const commit = option("--commit") ?? git("rev-parse", "--short", "HEAD") + (changed ? " + changes" : "");
  const added = entries(JSON.parse(readFileSync(file, "utf8")), { model: option("--model"), note: option("--note"), commit, system: `${os.platform()} ${os.arch()}` });
  appendFileSync(at("evals/history.jsonl"), added.map((e) => JSON.stringify(e) + "\n").join(""));
  const history = readFileSync(at("evals/history.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  const page = existsSync(at("evals/RESULTS.md")) ? readFileSync(at("evals/RESULTS.md"), "utf8").split(START)[0] : "# Results\n\n";
  writeFileSync(at("evals/RESULTS.md"), `${page}${START}\n\n${table(history)}\n`);
  for (const e of added) console.log(`${e.case}: ${e.with.score} with, ${e.without?.score ?? "not run"} without`);
}
