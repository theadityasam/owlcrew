// A hash of the files as they are now: committed, changed and new ones, without the ignored. It stages into a copy of
// the index, so the real one never changes. It equals the id git would give a commit of this content.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

export function treeHash(cwd) {
  const git = (args, env) => execFileSync("git", args, { cwd, env, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "pipe"] }).trim();
  const dir = mkdtempSync(path.join(os.tmpdir(), "owlcrew-"));
  try {
    const env = { ...process.env };
    delete env.GIT_INDEX_FILE;
    const index = path.resolve(cwd, git(["rev-parse", "--git-path", "index"], env));
    const copy = path.join(dir, "index");
    if (existsSync(index)) cpSync(index, copy, { preserveTimestamps: true });
    const own = { ...env, GIT_INDEX_FILE: copy };
    git(["add", "-A", ":/"], own);
    return git(["write-tree"], own);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
