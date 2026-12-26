// The private copy of an app that belongs to one folder. What is particular about the app is in one file of the project,
// .owlcrew/app.mjs (docs/app.md). Everything else is here, so it gets better in every project at once.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { APP_FILE, placeOf } from "../config.mjs";

const here = (file) => fileURLToPath(new URL(file, import.meta.url));
const KNOWN = ["services", "reserved", "env", "prepare", "remove", "check", "info", "people", "browser", "dark", "noise", "test", "share"];
// what a program needs to run at all; every other variable of the shell stays out of the copy
const INHERITED = ["PATH", "HOME", "USER", "LOGNAME", "SHELL", "LANG", "LC_ALL", "CLAUDE_CONFIG_DIR", "PLAYWRIGHT_BROWSERS_PATH"];

/** `node` is the one that runs us, whatever else is on the path. */
export const words = ([program, ...args]) => [program === "node" ? process.execPath : program, args];

export async function loadApp(root, config) {
  const file = path.join(root, placeOf(root, APP_FILE));
  if (!existsSync(file)) throw new Error(`This project has no ${APP_FILE} yet, so there is nothing to start. /owlcrew:setup writes it, docs/app.md in the plugin explains it.`);
  const own = (await import(pathToFileURL(file).href)).default;
  const unknown = Object.keys(own ?? {}).filter((k) => !KNOWN.includes(k));
  if (unknown.length) throw new Error(`${APP_FILE}: unknown setting ${unknown.join(", ")}`);
  if (!Object.keys(own?.services ?? {}).length) throw new Error(`${APP_FILE} names no services`);
  const id = createHash("sha256").update(root).digest("hex").slice(0, 8);
  const home = path.join(root, config.state, "app");
  return {
    own, root, config, id, home,
    /** The folder of app.mjs, with the map of features beside it. */
    about: path.dirname(file),
    // short on purpose: some programs put a socket in it, and those have a length limit
    tmp: `/tmp/owlcrew-${id}`,
    state: path.join(home, "state.json"),
    session: (person) => path.join(home, `session-${person}.json`),
    logs: path.join(home, "logs"),
    tries: path.join(root, config.proofs),
    // the service that people open
    front: own.services.web ? "web" : Object.keys(own.services).find((s) => own.services[s].ports),
  };
}

export function readState(app) {
  try {
    return JSON.parse(readFileSync(app.state, "utf8"));
  } catch {
    return null;
  }
}

/** What the functions in app.mjs get. */
export function context(app, state) {
  const c = {
    root: app.root,
    id: app.id,
    home: app.home,
    tmp: app.tmp,
    /** Random, new with every start, 32 bytes in base64: for encryption keys. */
    secret: state.secret,
    ports: state.ports,
    url: Object.fromEntries(Object.entries(state.ports).map(([name, port]) => [name, `http://127.0.0.1:${port}`])),
    /** The copies of other repositories this one uses, by name: { url, ...what they share }. Empty when it runs alone. */
    others: state.others ?? {},
    /** For NODE_OPTIONS: the program finds no .env file. */
    hideEnvFiles: `--import ${pathToFileURL(here("no-env-files.mjs")).href}`,
    /** For NODE_OPTIONS: loads a file of the project first, such as a stand-in for an outside service. */
    preload: (file) => `--import ${pathToFileURL(path.join(app.root, file)).href}`,
    /** A command that restarts one service, for a test that needs it. */
    restart: (service) => [process.execPath, here("../../bin/owlcrew"), "app", "restart", service].map((w) => JSON.stringify(w)).join(" "),
    /** Runs a program with the copy's settings and gives back the last line it printed. */
    run(...command) {
      const [program, args] = words(command);
      const done = spawnSync(program, args, { cwd: app.root, env: c.env, encoding: "utf8", maxBuffer: 1 << 26 });
      if (done.error || done.status !== 0) throw new Error(`${command.join(" ")} failed:\n${done.error?.message ?? (done.stderr || done.stdout)}`);
      return done.stdout.trim().split("\n").pop();
    },
    /** Every setting of the copy: a few of the shell's own variables, then what app.mjs says. */
    get env() {
      const base = Object.fromEntries(INHERITED.filter((k) => process.env[k] !== undefined).map((k) => [k, process.env[k]]));
      return { ...base, TMPDIR: app.tmp, ...(app.own.env?.(c) ?? {}) };
    },
  };
  return c;
}
