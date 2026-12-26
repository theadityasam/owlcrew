import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { verdict } from "../scripts/starts.mjs";

const uses = (name, input = {}) => ({ type: "assistant", message: { content: [{ type: "tool_use", name, input }] } });
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("a skill of ours counts, somebody else's doesn't, and work without one is none", () => {
  assert.equal(verdict([uses("Read"), uses("Skill", { skill: "owlcrew:feature" })]), "feature");
  assert.equal(verdict([uses("Skill", { skill: "other:feature" })]), undefined);
  assert.equal(verdict([uses("Read")]), undefined);
  assert.equal(verdict([uses("Read"), { type: "result" }]), null);
  assert.equal(verdict(Array.from({ length: 6 }, () => uses("Bash"))), null);
});

test("agents may start what plain words ask for, and a person starts what goes live or runs for hours", () => {
  const typed = readdirSync(new URL("../skills", import.meta.url)).filter((s) => read(`skills/${s}/SKILL.md`).includes("\ndisable-model-invocation: true\n"));
  assert.deepEqual(typed.sort(), ["optimize", "release", "upkeep"]);
  // the Skill tool refuses those three, so another skill has to point at the file
  for (const s of ["feature", "fix", "setup", "correct", "challenge", "optimize", "remove", "together"]) {
    const text = read(`skills/${s}/SKILL.md`);
    assert.doesNotMatch(text, /`\/owlcrew:(release|optimize|upkeep)`/, s);
    for (const [, file] of text.matchAll(/\$\{CLAUDE_PLUGIN_ROOT\}\/([\w./-]+\w)/g)) assert.ok(existsSync(new URL(`../${file}`, import.meta.url)), `${s}: ${file}`);
  }
});
