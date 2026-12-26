import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

test("no version number, because Claude Code takes the same number for the same content and skips the update", () => {
  const read = (f) => JSON.parse(readFileSync(new URL(`../.claude-plugin/${f}`, import.meta.url), "utf8"));
  assert.equal(read("plugin.json").version, undefined);
  assert.equal(read("marketplace.json").plugins[0].version, undefined);
});
