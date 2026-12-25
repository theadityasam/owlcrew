// The evals themselves are tested here, without a model: every example project works, and every bug it plants is real.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const EVALS = path.join(path.dirname(fileURLToPath(import.meta.url)), "../evals");
const cases = readdirSync(EVALS, { withFileTypes: true }).filter((d) => d.isDirectory() && d.name !== "results").map((d) => d.name);

describe("evals", { concurrency: true }, () => {
  for (const name of cases)
    test(name, async () => {
      const here = path.join(EVALS, name);
      const text = (file) => readFileSync(path.join(here, file), "utf8");
      assert.match(text("case.yaml"), new RegExp(`^name: ${name}$`, "m"));
      assert.match(text("case.yaml"), /^description: .{20,}/m);
      for (const g of readdirSync(path.join(here, "graders"))) {
        const grader = text(`graders/${g}`);
        if (/^type: llm$/m.test(grader)) assert.ok(/PASS unless|PASS if[^]*FAIL/.test(grader), `${g} says when to pass and when to fail`);
      }
      const dir = mkdtempSync(path.join(os.tmpdir(), "owlcrew-eval-"));
      try {
        const run = (cmd, ...args) => execFileSync(cmd, args, { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
        run("bash", path.join(here, "scaffold.sh"));
        if (existsSync(path.join(dir, "package.json"))) run("npm", "test");
        if (existsSync(path.join(here, "proof.mjs"))) {
          const { default: proof } = await import(pathToFileURL(path.join(here, "proof.mjs")));
          await proof({ assert, load: (f) => import(pathToFileURL(path.join(dir, f))), git: (...a) => run("git", ...a) });
        }
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    });
});
