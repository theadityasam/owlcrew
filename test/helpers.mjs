import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Not in the temp folder: the guard lets anything be deleted there.
const HOME = path.join(path.dirname(fileURLToPath(import.meta.url)), "../.owlcrew/test");
export const git = (dir, ...a) => execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@example.test", ...a], { encoding: "utf8", stdio: "pipe" }).trim();
export const put = (root, file, text = "x\n") => {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), text);
};
/** A repository with a `main` commit and a feature branch in a folder of its own. */
export function project(config, files = {}) {
  mkdirSync(HOME, { recursive: true });
  const main = realpathSync(mkdtempSync(path.join(HOME, "p-")));
  git(main, "init", "-q", "-b", "main");
  git(main, "remote", "add", "origin", "https://github.com/someone/shop.git");
  git(main, "remote", "add", "old", "git@github.com:someone/shop-old.git");
  put(main, ".gitignore", ".owlcrew/state/\n.next/\nwt/\n.env*\n!.env.example\n");
  if (config) put(main, ".owlcrew/config.json", JSON.stringify(config));
  for (const [f, text] of Object.entries(files)) put(main, f, text);
  git(main, "add", "-A");
  git(main, "commit", "-qm", "first");
  const feature = path.join(main, "wt");
  git(main, "worktree", "add", "-q", "-b", "feature", feature);
  return { main, feature, end: () => rmSync(main, { recursive: true, force: true }) };
}
