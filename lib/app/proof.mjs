// What `look`, `drive` and `run` leave behind: a folder each, and one line about it that `owlcrew status` reads.
import { appendFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { treeHash } from "../tree.mjs";

export function newProof(app, name) {
  const time = new Date().toISOString();
  const slug = name.replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "root";
  const folder = path.join(path.dirname(app.tries), `${time.replace(/[:.]/g, "-")}-${slug}`);
  mkdirSync(folder, { recursive: true });
  return { folder, time, tree: treeHash(app.root) };
}

/** `tree` is what was there when the try started. `treeAfter` says that files changed while it ran. */
export function record(app, { folder, time, tree }, command, target, ok) {
  const after = treeHash(app.root);
  // one line, added at the end: two agents can do it at the same time
  appendFileSync(app.tries, JSON.stringify({ command, target, ok, folder, time, tree, ...(after === tree ? {} : { treeAfter: after }) }) + "\n");
}
