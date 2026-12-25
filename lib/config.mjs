// owlcrew.json at the top of a repository says what is particular about it. Without the file, the general rules apply.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import path from "node:path";

export const DEFAULTS = {
  /** The branch that is live, or becomes it. */
  base: "main",
  /** "owner/name": pushes to any other repository are refused. */
  repository: null,
  /** Where proofs, finished work and copies are filed. Should be ignored by git. */
  state: ".owlcrew",
  /** Commands that must pass, by name. They run at the same time. */
  check: {},
  /** Files that change what people see or do. Someone has to use the app after a change to them. */
  app: ["src/**", "app/**", "lib/**", "public/**"],
  /** Text nobody runs: changing it keeps earlier proofs valid. */
  docs: ["docs/**/*.md", "docs/work/**", "*.md"],
  /** The file your verify tool writes: [{tree, ok, command, target, time}]. */
  proofs: null,
  /** Harm that a revert doesn't undo: name → files. Such a change gets more reviewers. */
  risks: {},
  /** Files that decide what counts as good. Workers can't change them, the lead asks. */
  gates: [".github/**", ".claude/settings.json", ".claude/hooks/**", "owlcrew.json"],
  /** Once on the base branch, these files are never edited again. */
  history: [],
  /** Folders in the repository that may be deleted at any time. */
  scratch: ["node_modules/**", ".next/**", "dist/**", "build/**", "out/**", "coverage/**", "tmp/**"],
  /** A pattern for databases agents may change. */
  testDatabases: "_(test|verify|eval)(_|$)",
  /** Names or addresses of live servers. */
  production: [],
  /** Your own rules: {match, decision: "ask" | "deny", reason}. */
  commands: [],
  /** Documents the crew reads before it works: name → file. */
  read: {},
};

export const git = (cwd, ...args) => {
  try {
    return execFileSync("git", ["-C", cwd, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return "";
  }
};
export const real = (p) => {
  try {
    return realpathSync(p);
  } catch {
    return p;
  }
};
export const rootOf = (dir) => git(dir, "rev-parse", "--show-toplevel") || real(dir);

export function load(root) {
  const file = path.join(root, "owlcrew.json");
  if (!existsSync(file)) return { ...DEFAULTS };
  const own = JSON.parse(readFileSync(file, "utf8"));
  const unknown = Object.keys(own).filter((k) => !(k in DEFAULTS) && k !== "$schema");
  if (unknown.length) throw new Error(`owlcrew.json: unknown setting ${unknown.join(", ")}`);
  // the project's gates come on top of the ones every project has
  return { ...DEFAULTS, ...own, gates: [...new Set([...DEFAULTS.gates, ...(own.gates ?? [])])] };
}

/** `**` any folders, `*` within a name, `{a,b}` either. */
export function glob(pattern) {
  let out = "";
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === "*" && pattern[i + 1] === "*") {
      out += pattern[i + 2] === "/" ? "(?:.*/)?" : ".*";
      i += pattern[i + 2] === "/" ? 2 : 1;
    } else if (c === "*") out += "[^/]*";
    else if (c === "{") out += "(?:";
    else if (c === "}") out += ")";
    else if (c === "," && pattern.lastIndexOf("{", i) > pattern.lastIndexOf("}", i)) out += "|";
    else out += c.replace(/[.+?^$()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${out}$`);
}
export const matches = (file, patterns) => patterns.some((p) => glob(p).test(file));
