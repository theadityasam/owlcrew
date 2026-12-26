// A folder of its own for each feature and each agent that tries things, so nobody gets in anybody's way.
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { git } from "./config.mjs";

export function copy(root, config, [command, name, ...rest]) {
  if (!["new", "scratch", "drop"].includes(command) || !/^[a-z0-9][a-z0-9-]{1,40}$/.test(name ?? "")) {
    console.log("usage: owlcrew copy new|scratch|drop <name in small letters, digits and dashes> [--from branch]");
    process.exitCode = 2;
    return;
  }
  const main = path.dirname(git(root, "rev-parse", "--path-format=absolute", "--git-common-dir"));
  const folder = path.join(main, ".claude/worktrees", command === "new" ? name : `copy-${name}`);
  // the copies are folders inside the project: git shouldn't offer them as new files. In .git, so nothing is added to the project
  if (command !== "drop" && !git(main, "check-ignore", ".claude/worktrees/x")) {
    const exclude = path.join(git(root, "rev-parse", "--path-format=absolute", "--git-common-dir"), "info/exclude");
    mkdirSync(path.dirname(exclude), { recursive: true });
    appendFileSync(exclude, "\n/.claude/worktrees/\n");
  }
  const run = (...a) => execFileSync("git", ["-C", root, ...a], { stdio: ["ignore", "ignore", "inherit"] });
  if (command === "drop") {
    if (existsSync(folder)) run("worktree", "remove", "--force", folder);
    return console.log(`gone: ${folder}`);
  }
  if (existsSync(folder)) return console.log(folder); // already there: carry on in it
  const from = rest[0] === "--from" ? rest[1] : undefined;
  if (command === "scratch") run("worktree", "add", "-q", "--detach", folder, from ?? "HEAD");
  else if (git(root, "branch", "--list", name)) run("worktree", "add", "-q", folder, name);
  else run("worktree", "add", "-q", "-b", name, folder, from ?? config.base);

  const lockOf = (d) => ["package-lock.json", "pnpm-lock.yaml", "yarn.lock", "bun.lock"].map((f) => path.join(d, f)).filter(existsSync).map((f) => readFileSync(f, "utf8")).join();
  const source = [root, main].find((d) => existsSync(path.join(d, "node_modules")) && lockOf(d) === lockOf(folder));
  // on a Mac the copy shares the disk blocks, so it is quick and takes no space
  if (source) execFileSync("cp", [...(process.platform === "darwin" ? ["-cR"] : ["-R", "--reflink=auto"]), path.join(source, "node_modules"), folder]);
  else if (lockOf(folder)) console.error("Install the packages in the new folder first: they differ from the ones here.");
  console.log(folder);
}
