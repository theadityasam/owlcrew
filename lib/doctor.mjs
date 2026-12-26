// What does owlcrew still need in this project, and what does a missing tool cost? An agent asks this before it starts,
// so that nobody has to know that there is a setup.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { APP_FILE, git } from "./config.mjs";

const SETTINGS = "owlcrew.json";

export const hasGit = (root) => Boolean(git(root, "rev-parse", "--git-dir"));
export const hasCommit = (root) => Boolean(git(root, "rev-parse", "--verify", "-q", "HEAD"));

/** A setup that waits on another branch must not be made a second time. */
function elsewhere(root) {
  const branches = git(root, "for-each-ref", "--sort=-committerdate", "--format=%(refname:short)", "refs/heads", "refs/remotes").split("\n").filter(Boolean);
  const branch = branches.find((b) => git(root, "ls-tree", "--name-only", b, "--", SETTINGS));
  // setup is one commit of its own, which also holds what it needed elsewhere, such as a test command in package.json
  return branch && { branch, commit: git(root, "log", "--diff-filter=A", "--format=%h", "-1", branch, "--", SETTINGS) };
}

function installed(program) {
  return spawnSync(program, ["--version"], { stdio: "ignore" }).status === 0;
}

function playwright(root) {
  const require = createRequire(path.join(root, "package.json"));
  return ["playwright", "@playwright/test", "playwright-core"].some((name) => {
    try {
      return Boolean(require.resolve(name));
    } catch {
      return false;
    }
  });
}

/** `todo` is what setup has to do. `notes` are things that work less well, and how. */
export function doctor(root, config, has = installed) {
  const todo = [];
  const notes = [];
  if (!hasGit(root)) return { todo: ["This folder has no git repository yet: git init -b main, then a first commit."], notes };
  if (!hasCommit(root)) todo.push("There is no commit yet. Branches and copies need a first one.");
  if (!existsSync(path.join(root, SETTINGS))) {
    const found = hasCommit(root) && elsewhere(root);
    todo.push(
      found
        ? `The setup is done on the branch ${found.branch}, but isn't here yet. Take it over, don't make it again: git cherry-pick ${found.commit}`
        : `Not set up: no ${SETTINGS}. The owlcrew:setup skill does it.`,
    );
  } else {
    if (!Object.keys(config.check).length) todo.push(`${SETTINGS} names no checks.`);
    if (!existsSync(path.join(root, APP_FILE))) {
      if (!config.proofs) notes.push(`No ${APP_FILE}: agents can't use the app, so nothing about it can be proven by using it.`);
    } else if (!playwright(root)) notes.push("Playwright isn't installed in this project: `owlcrew app look` and `drive` don't work, `up` and `run` do.");
  }
  if (!has("gh")) notes.push("No GitHub CLI (gh): push the branch and give the owner the link to open the pull request.");
  return { todo, notes };
}
