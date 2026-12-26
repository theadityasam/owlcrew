// The map of features, .claude/skills/verify/features.json: what a change touches, and running those end-to-end tests.
//   [{"id": "cart", "name": "The cart", "paths": ["src/cart/**"], "e2e": ["e2e/cart.test.ts"], "doc": "features/cart.md"}]
import { spawn } from "node:child_process";
import { createWriteStream, existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { APP_FILE, git, matches } from "../config.mjs";
import { changedFiles, isTest } from "../proof.mjs";
import { healthy } from "./copy.mjs";
import { context, words } from "./load.mjs";
import { newProof, record } from "./proof.mjs";

const SKILL = path.dirname(APP_FILE);
export const HEADINGS = ["What it is", "How to get to it", "How to drive it", "What proves it works", "Gotchas"];

export function features(root) {
  const file = path.join(root, SKILL, "features.json");
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
}

/** What is wrong with the map. A map that nobody checks soon leads astray. */
export function mapProblems(app) {
  const { root, own } = app;
  const all = features(root);
  const files = git(root, "ls-files", "--cached", "--others", "--exclude-standard").split("\n").filter((f) => f && existsSync(path.join(root, f)));
  const out = [];
  for (const f of all) {
    for (const p of f.paths) if (!files.some((file) => matches(file, [p]))) out.push(`${f.id}: no file matches ${p}`);
    for (const e of f.e2e ?? []) if (!files.includes(e)) out.push(`${f.id}: there is no ${e}`);
    const doc = path.join(root, SKILL, f.doc ?? "");
    if (!f.doc || !existsSync(doc)) out.push(`${f.id}: its page ${f.doc ?? ""} is missing`);
    else {
      const missing = HEADINGS.filter((h) => !readFileSync(doc, "utf8").split("\n").includes(`## ${h}`));
      if (missing.length) out.push(`${f.id}: ${f.doc} has no part "${missing.join('", "')}"`);
    }
  }
  const twice = all.map((f) => f.id).filter((id, i, ids) => ids.indexOf(id) !== i);
  if (twice.length) out.push(`twice in the map: ${twice.join(", ")}`);
  if (all.length && own.test?.files) {
    const claimed = new Set(all.flatMap((f) => f.e2e ?? []));
    for (const file of files) if (matches(file, [own.test.files]) && !claimed.has(file)) out.push(`no feature claims ${file}`);
  }
  return out;
}

export function touched(app, files, all = features(app.root)) {
  const hit = all.filter((f) => files.some((file) => (f.e2e ?? []).includes(file) || matches(file, f.paths)));
  // a test, or a file that is gone, leaves no gap in the map
  const unmapped = files.filter((file) => matches(file, app.config.app) && !isTest(file) && existsSync(path.join(app.root, file)) && !all.some((f) => matches(file, f.paths)));
  return { features: hit, unmapped };
}

const blocked = (app, file) => app.own.test?.blocked?.(file, readFileSync(path.join(app.root, file), "utf8")) || "";

export function affected(app, base) {
  const files = changedFiles(app.root, base);
  const { features: hit, unmapped } = touched(app, files);
  const e2e = [...new Set(hit.flatMap((f) => f.e2e ?? []))];
  const part = (title, lines) => lines.length && console.log(`\n${title}:\n${lines.map((l) => `  ${l}`).join("\n")}`);
  console.log(`${files.length} changed file(s) since the branch left ${base}, uncommitted ones included`);
  if (!hit.length) console.log("\nno feature is touched");
  part("features", hit.map((f) => `${f.id}  ${f.name}${f.e2e?.length ? "" : "  (no end-to-end test: use look or drive)"}`));
  part("end-to-end tests", e2e.map((f) => `${f}${blocked(app, f) ? "  (blocked here)" : ""}`));
  part("not in the map", unmapped);
  return true;
}

/** The numbers in a JSON report by Vitest, Jest or Playwright. */
export function counts(report) {
  if (report?.stats?.expected !== undefined) return { passed: report.stats.expected + (report.stats.flaky ?? 0), failed: report.stats.unexpected, skipped: report.stats.skipped };
  if (report?.numPassedTests !== undefined) return { passed: report.numPassedTests, failed: report.numFailedTests, skipped: (report.numPendingTests ?? 0) + (report.numTodoTests ?? 0) };
  return null;
}

function runFile(app, state, file, folder) {
  const { test } = app.own;
  const c = context(app, state);
  const name = path.basename(file).replace(/\.\w+$/, "");
  const report = path.join(folder, `${name}.json`);
  const [program, args] = words(test.command(c, file, report));
  const log = createWriteStream(path.join(folder, `${name}.log`));
  return new Promise((resolve) => {
    const child = spawn(program, args, { cwd: app.root, env: { ...c.env, ...(test.env?.(c, folder) ?? {}) }, stdio: ["ignore", "pipe", "pipe"] });
    child.stdout.pipe(log, { end: false });
    child.stderr.pipe(log, { end: false });
    child.on("error", (err) => log.write(`${err.message}\n`));
    child.on("close", (code) => {
      log.end();
      const n = existsSync(report) ? counts(JSON.parse(readFileSync(report, "utf8"))) : null;
      // a file that skipped everything often counts as a success, and here it isn't one
      const ok = code === 0 && n !== null && n.passed > 0 && n.failed === 0;
      resolve({ ok, text: n ? `${n.passed} passed, ${n.failed} failed, ${n.skipped} skipped` : `ended with ${code} and left no report` });
    });
  });
}

export async function run(app, ids, { base, useAffected }) {
  if (!app.own.test) throw new Error(`${APP_FILE} doesn't say how to run an end-to-end test (test.command)`);
  const all = features(app.root);
  const unknown = ids.filter((id) => !all.some((f) => f.id === id));
  if (unknown.length) throw new Error(`Unknown feature: ${unknown.join(", ")}. There are: ${all.map((f) => f.id).join(", ")}`);
  const chosen = useAffected ? touched(app, changedFiles(app.root, base), all).features : all.filter((f) => ids.includes(f.id));
  if (!chosen.length) {
    if (!useAffected) throw new Error("Name a feature, or use --affected");
    console.log("no feature is touched by the changes: nothing to run");
    return true;
  }
  const state = await healthy(app);
  const done = new Map();
  let allOk = true;
  for (const feature of chosen) {
    if (!feature.e2e?.length) {
      console.log(`\n${feature.id}: no end-to-end test, nothing was checked (see ${feature.doc})`);
      if (!useAffected) allOk = false;
      continue;
    }
    const proof = newProof(app, `run ${feature.id}`);
    let ok = true;
    for (const file of feature.e2e) {
      const why = blocked(app, file);
      if (why) {
        console.log(`\n${feature.id}: ${file} NOT RUN: ${why}`);
        ok = false;
        continue;
      }
      if (!done.has(file)) {
        console.log(`\n${feature.id}: running ${file} ...`);
        const started = Date.now();
        done.set(file, { ...(await runFile(app, state, file, proof.folder)), seconds: Math.round((Date.now() - started) / 1000), folder: proof.folder });
      }
      const result = done.get(file);
      console.log(`  ${result.ok ? "ok" : "NOT OK"}: ${result.text}, ${result.seconds} s, ${result.folder}`);
      ok &&= result.ok;
    }
    record(app, proof, "run", feature.id, ok);
    allOk &&= ok;
  }
  return allOk;
}
