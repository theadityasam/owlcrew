// The lander may stop only when the project's checks passed on exactly the code that is there now.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { load, rootOf } from "../lib/config.mjs";

const input = JSON.parse(readFileSync(0, "utf8"));
// it says which folder it worked in; the session itself may be in another one
const dir = /^folder:\s*(\S+)/im.exec(input.last_assistant_message ?? "")?.[1] ?? input.cwd;
const bin = path.join(path.dirname(fileURLToPath(import.meta.url)), "../bin/owlcrew");
if (Object.keys(load(rootOf(dir)).check).length && !input.stop_hook_active) {
  const r = spawnSync(process.execPath, [bin, "checked"], { cwd: dir, encoding: "utf8" });
  if (r.status !== 0) process.stdout.write(JSON.stringify({ decision: "block", reason: `Not landed yet: ${(r.stdout + r.stderr).trim()} Run \`owlcrew check\` in ${dir}. If it can't pass, say so and why.` }));
}
