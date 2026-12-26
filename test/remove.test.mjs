import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { checkShell } from "../hooks/guard.mjs";
import { settingsWithout } from "../lib/remove.mjs";
import { git, project, put } from "./helpers.mjs";

const BIN = fileURLToPath(new URL("../bin/owlcrew", import.meta.url));
const none = mkdtempSync(path.join(os.tmpdir(), "owlcrew-claude-")); // Claude Code without any plugin
const crew = (dir, ...args) => {
  const done = spawnSync(process.execPath, [BIN, ...args], { cwd: dir, encoding: "utf8", env: { ...process.env, CLAUDE_CONFIG_DIR: none } });
  return { code: done.status, text: done.stdout + done.stderr };
};
const APP = 'export default { services: { web: { ports: [21000, 21999], run: () => ["node", "web.mjs"], env: (c) => ({ PORT: String(c.ports.web) }), ready: "/" } } };';
const FILES = {
  "web.mjs": 'import http from "node:http"; http.createServer((q, r) => r.end("hi")).listen(process.env.PORT, "127.0.0.1");',
  ".owlcrew/app.mjs": APP,
  ".claude/skills/verify/SKILL.md": "Read .owlcrew/README.md. It uses `owlcrew app`.\n",
  ".claude/settings.json": JSON.stringify({ enabledPlugins: { "owlcrew@owlcrew": true, "other@place": true }, extraKnownMarketplaces: { owlcrew: {} }, model: "opus" }),
  "docs/work/pause/spec.md": "made with owlcrew\n",
  "CLAUDE.md": "Use owlcrew.\n",
  "src/a.js": "1\n",
};

test("remove shows everything first, then takes out what is owlcrew's and keeps what is people's", async () => {
  const p = project({ check: { tests: "true" } }, FILES);
  assert.equal(crew(p.main, "app", "up").code, 0);
  const web = `http://127.0.0.1:${JSON.parse(readFileSync(path.join(p.main, ".owlcrew/state/app/state.json"), "utf8")).ports.web}`;
  crew(p.main, "copy", "scratch", "try");
  crew(p.main, "copy", "new", "pause");
  put(p.feature, "src/a.js", "unsaved\n");
  crew(p.feature, "save");
  const before = git(p.main, "status", "--porcelain");

  const shown = crew(p.main, "remove");
  assert.equal(shown.code, 0);
  for (const text of [/Nothing is changed yet/, /stop these private copies/, /copy-try/, /worktrees\/pause/, /owlcrew save/, /CLAUDE\.md/]) assert.match(shown.text, text);
  assert.doesNotMatch(shown.text, /docs\/work/);
  assert.equal(git(p.main, "status", "--porcelain"), before);
  assert.ok((await fetch(web, { headers: { connection: "close" } })).ok);

  const done = crew(p.main, "remove", "--yes");
  assert.equal(done.code, 0, done.text);
  await assert.rejects(fetch(web, { headers: { connection: "close" } }));
  for (const gone of [".owlcrew", ".claude/skills", ".claude/worktrees/copy-try"]) assert.equal(existsSync(path.join(p.main, gone)), false, gone);
  for (const kept of ["docs/work/pause/spec.md", "CLAUDE.md", ".claude/worktrees/pause/src/a.js", "src/a.js"]) assert.ok(existsSync(path.join(p.main, kept)), kept);
  assert.deepEqual(JSON.parse(readFileSync(path.join(p.main, ".claude/settings.json"), "utf8")), { enabledPlugins: { "other@place": true }, model: "opus" });
  assert.equal(readFileSync(path.join(p.feature, "src/a.js"), "utf8"), "unsaved\n");
  assert.equal(git(p.main, "for-each-ref", "refs/owlcrew").split("\n").length, 1);
  assert.match(done.text, /saved work/);
  assert.equal(git(p.main, "branch", "--list", "pause").replace(/\W/g, ""), "pause");

  assert.equal(crew(p.main, "remove", "--yes", "--saves").code, 0); // again, and the saves this time
  assert.equal(git(p.main, "for-each-ref", "refs/owlcrew"), "");
  git(p.main, "worktree", "remove", "--force", path.join(p.main, ".claude/worktrees/pause"));
  crew(p.main, "remove", "--yes");
  assert.doesNotMatch(readFileSync(path.join(p.main, ".git/info/exclude"), "utf8"), /worktrees/);
  p.end();
});

test("a state folder that holds more, or somebody else's verify skill, is left alone", () => {
  const p = project({ state: "src" }, { "src/a.js": "1\n", ".claude/skills/verify/SKILL.md": "my own\n", ".claude/skills/verify/features/x.md": "mine\n" });
  const done = crew(p.main, "remove", "--yes");
  assert.match(done.text, /holds more than proofs/);
  for (const f of ["src/a.js", ".claude/skills/verify/SKILL.md", ".claude/skills/verify/features/x.md"]) assert.ok(existsSync(path.join(p.main, f)), f);
  p.end();
});

test("a copy that can't be stopped stops the removal", () => {
  const p = project({}, FILES);
  assert.equal(crew(p.main, "app", "up").code, 0);
  put(p.main, ".owlcrew/app.mjs", "broken(");
  const done = crew(p.main, "remove", "--yes");
  assert.equal(done.code, 1);
  assert.match(done.text, /Nothing was removed/);
  assert.ok(existsSync(path.join(p.main, ".owlcrew/state/app/state.json")));
  put(p.main, ".owlcrew/app.mjs", APP);
  assert.equal(crew(p.main, "remove", "--yes").code, 0);
  p.end();
});

test("only the owner takes the guard away", () => {
  for (const line of ["owlcrew remove --yes", "node /x/bin/owlcrew remove --saves --yes", "claude plugin uninstall owlcrew@owlcrew", "claude plugin disable owlcrew"]) {
    assert.equal(checkShell(line, process.cwd())?.decision, "ask", line);
    assert.equal(checkShell(line, process.cwd(), "builder")?.decision, "deny", line);
  }
  assert.equal(checkShell("owlcrew remove", process.cwd()), null);
  assert.equal(checkShell("claude plugin uninstall other@place", process.cwd()), null);
});

test("settings keep everything else", () => {
  assert.equal(settingsWithout('{"model":"opus"}'), null);
  assert.deepEqual(settingsWithout('{"enabledPlugins":{"owlcrew@owlcrew":true}}'), {});
  rmSync(none, { recursive: true, force: true });
});
