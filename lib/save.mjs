// Keeps everything unsaved in a folder (changed, staged and new files, not the ignored ones) as a commit under
// refs/owlcrew/saved/. Nothing in the folder, the index or the branch changes, and it isn't in the shared stash.
import { execFileSync } from "node:child_process";
import { treeHash } from "./tree.mjs";

const REFS = "refs/owlcrew/saved";
const git = (cwd, ...args) => execFileSync("git", ["-c", "user.name=owlcrew", "-c", "user.email=owlcrew@localhost", ...args], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

export function save(cwd) {
  const tree = treeHash(cwd);
  // a file can be staged in one version and changed again since. As a second parent, the staged version is kept too
  const staged = git(cwd, "write-tree");
  const index = staged === tree ? [] : ["-p", git(cwd, "commit-tree", staged, "-p", "HEAD", "-m", "owlcrew save: what was staged")];
  const id = git(cwd, "commit-tree", tree, "-p", "HEAD", ...index, "-m", "owlcrew save");
  git(cwd, "update-ref", `${REFS}/${id.slice(0, 12)}`, id);
  return id.slice(0, 12);
}

/** True when the folder is, file for file, something that was saved from this commit. */
export function isSaved(cwd) {
  const lines = git(cwd, "for-each-ref", "--format=%(tree) %(parent)", REFS).split("\n");
  if (!lines[0]) return false;
  const head = git(cwd, "rev-parse", "HEAD");
  const tree = treeHash(cwd);
  return lines.some((l) => l.startsWith(`${tree} ${head}`));
}
