// At the start of a session, at most once a day: is there a newer owlcrew? It only tells Claude, which offers the update
// when the work is done. A new prompt must not arrive in the middle of a job, so nothing is updated here.
// It asks the repository for its newest commit and sends nothing. OWLCREW_NO_NEWS=1 turns it off.
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const DAY = 24 * 60 * 60 * 1000;

export function news({ root, data, now = Date.now(), repository = JSON.parse(readFileSync(path.join(root, ".claude-plugin/plugin.json"), "utf8")).repository }) {
  // an installed copy sits in a folder with the name of its commit; anything else is somebody's working copy
  const version = path.basename(root);
  if (!/^[0-9a-f]{12}$/.test(version) || !data) return null;
  const stamp = path.join(data, "asked");
  try {
    if (now - statSync(stamp).mtimeMs < DAY) return null;
  } catch {
    // never asked
  }
  mkdirSync(data, { recursive: true });
  writeFileSync(stamp, "");
  const asked = spawnSync("git", ["ls-remote", repository, "HEAD"], { encoding: "utf8", timeout: 4000, env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } });
  const newest = /^[0-9a-f]{40}/.exec(asked.stdout ?? "")?.[0];
  if (!newest || newest.startsWith(version)) return null;
  return "A newer owlcrew is out. When the work the owner asked for is done, say so in one line and offer to run: claude plugin marketplace update owlcrew && claude plugin update owlcrew@owlcrew. It takes effect after a restart. Never update in the middle of a job, or without their yes.";
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && !process.env.OWLCREW_NO_NEWS) {
  try {
    const text = news({ root: path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), data: process.env.CLAUDE_PLUGIN_DATA });
    if (text) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: text } }));
  } catch {
    // no news is never worth an error
  }
}
