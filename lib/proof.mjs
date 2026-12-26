// Proof that belongs to one exact state of the code. It is filed under a hash of the content, so any later edit needs a
// new one. Only documents may change without that.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { git, matches, stateOf } from "./config.mjs";

export function changedFiles(root, base) {
  const from = git(root, "merge-base", "HEAD", `origin/${base}`) || git(root, "merge-base", "HEAD", base);
  const lines = [from && git(root, "diff", "--name-only", "--no-renames", from), git(root, "ls-files", "--others", "--exclude-standard")].join("\n");
  return [...new Set(lines.split("\n").filter(Boolean))];
}

export const isTest = (f) => /(\.|_)(test|spec)\.\w+$|(^|\/)(tests?|__tests__)\//.test(f);

/** none: only documents. low: a revert undoes it. high: it doesn't, and the names say what to look for. */
export function riskOf(files, config) {
  if (files.length && files.every((f) => matches(f, config.docs))) return { level: "none", reasons: [] };
  const code = files.filter((f) => !isTest(f));
  const reasons = Object.entries({ ...config.risks, "our own gates": config.gates })
    .filter(([, globs]) => code.some((f) => matches(f, globs)))
    .map(([name]) => name);
  return { level: reasons.length ? "high" : "low", reasons };
}

export class Proofs {
  constructor(root, config) {
    this.root = root;
    this.config = config;
    this.dir = path.join(root, config.state, "proofs");
  }
  save(kind, tree, data) {
    stateOf(this.root, this.config);
    mkdirSync(this.dir, { recursive: true });
    writeFileSync(path.join(this.dir, `${kind}-${tree}.json`), JSON.stringify({ kind, tree, at: new Date().toISOString(), ...data }, null, 1));
  }
  /** The same content, or nothing but documents changed since. */
  holds(from, to) {
    if (from === to) return true;
    if (!from || !git(this.root, "cat-file", "-t", from)) return false; // git has cleaned the old state up
    return git(this.root, "diff", "--name-only", from, to).split("\n").filter(Boolean).every((f) => matches(f, this.config.docs));
  }
  find(kind, tree) {
    if (!existsSync(this.dir)) return null;
    return (
      readdirSync(this.dir)
        .filter((f) => f.startsWith(`${kind}-`))
        .map((f) => JSON.parse(readFileSync(path.join(this.dir, f), "utf8")))
        .sort((a, b) => b.at.localeCompare(a.at))
        .find((p) => this.holds(p.tree, tree)) ?? null
    );
  }
  /** What the verify tool noted about this code: each page or feature by its last try. */
  tries(tree) {
    const file = this.config.proofs && path.join(this.root, this.config.proofs);
    if (!file || !existsSync(file)) return [];
    const raw = readFileSync(file, "utf8").trim();
    const all = raw.startsWith("[") ? JSON.parse(raw) : raw.split("\n").filter(Boolean).map((l) => JSON.parse(l));
    const last = new Map();
    // treeAfter: files changed while it was being used, so it says nothing about either state
    for (const p of all) if (!p.treeAfter && this.holds(p.tree, tree)) last.set(`${p.command} ${p.target}`, p);
    return [...last.values()];
  }
  /** What this change still owes before a person should look at it. */
  missing(tree, files) {
    const { config } = this;
    const risk = riskOf(files, config);
    if (risk.level === "none") return [];
    const out = [];
    if (Object.keys(config.check).length && !this.find("check", tree)?.ok) out.push("`owlcrew check` has not passed on this exact code");
    if (config.proofs && files.some((f) => matches(f, config.app) && !isTest(f))) {
      const tries = this.tries(tree);
      const bad = tries.filter((t) => !t.ok).map((t) => t.target);
      if (!tries.length) out.push("nobody has used this exact version of the app yet");
      else if (bad.length) out.push(`the app failed when it was used: ${bad.join(", ")}`);
    }
    const review = this.find("review", tree);
    if (!review) out.push(`no review yet${risk.reasons.length ? ` (look at: ${risk.reasons.join(", ")})` : ""}`);
    else if (!review.ok) out.push(`the review found a problem: ${review.note}`);
    return out;
  }
}
