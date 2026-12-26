// Everything about a project is in its folder .owlcrew: config.json, app.mjs, the map of features, and the state that git
// never sees. Without the folder, the general rules apply.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import path from "node:path";

/** Says how to start and use a private copy of the app. */
export const APP_FILE = ".owlcrew/app.mjs";
export const SETTINGS = ".owlcrew/config.json";
/** In the folder that holds several repositories: which there are, and who uses whom. */
export const REPOS = ".owlcrew/repos.json";
/** Where these two were until 26 December 2026. Still read, so that no project loses its rules through an update. */
export const OLD = { [SETTINGS]: "owlcrew.json", [APP_FILE]: ".claude/skills/verify/app.mjs" };
/** The file that is there, or else the one that should be. */
export const placeOf = (root, file) => (!existsSync(path.join(root, file)) && existsSync(path.join(root, OLD[file])) ? OLD[file] : file);

export const DEFAULTS = {
  /** The branch that is live, or becomes it. */
  base: "main",
  /** "owner/name": pushes to any other repository are refused. */
  repository: null,
  /** Where proofs, finished work and copies are filed. It ignores itself, git never sees it. */
  state: ".owlcrew/state",
  /** Commands that must pass, by name. They run at the same time. */
  check: {},
  /** Files that change what people see or do. Someone has to use the app after a change to them. */
  app: ["src/**", "app/**", "lib/**", "public/**"],
  /** Text nobody runs: changing it keeps earlier proofs valid. */
  docs: ["docs/**/*.md", "docs/work/**", "*.md"],
  /** Tries of the app: [{tree, ok, command, target, time}]. Only for a tool of your own: `owlcrew app` files its tries itself. */
  proofs: null,
  /** Harm that a revert doesn't undo: name → files. Such a change gets more reviewers. */
  risks: {},
  /** Files that decide what counts as good. Workers can't change them, the lead asks. */
  gates: [".github/**", ".claude/settings.json", ".claude/hooks/**", SETTINGS, APP_FILE, REPOS, ...Object.values(OLD)],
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
/** The folder for proofs and copies' data. It ignores itself, so that filing a proof never changes the code it is about. */
export function stateOf(root, config) {
  const dir = path.join(root, config.state);
  const ignore = path.join(dir, ".gitignore");
  if (!existsSync(ignore)) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(ignore, "*\n");
  }
  return dir;
}
export const rootOf = (dir) => git(dir, "rev-parse", "--show-toplevel") || real(dir);

export function load(root) {
  const file = path.join(root, placeOf(root, SETTINGS));
  const own = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
  const unknown = Object.keys(own).filter((k) => !(k in DEFAULTS) && k !== "$schema");
  if (unknown.length) throw new Error(`${placeOf(root, SETTINGS)}: unknown setting ${unknown.join(", ")}`);
  // the project's gates come on top of the ones every project has
  const all = { ...DEFAULTS, ...own, gates: [...new Set([...DEFAULTS.gates, ...(own.gates ?? [])])] };
  if (existsSync(path.join(root, placeOf(root, APP_FILE)))) {
    // two tools in one file would spoil each other's records
    if (own.proofs) throw new Error(`${placeOf(root, SETTINGS)}: leave out "proofs", because ${placeOf(root, APP_FILE)} exists and \`owlcrew app\` files its own`);
    all.proofs = `${all.state}/app/proof/tries.jsonl`;
  }
  return all;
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
