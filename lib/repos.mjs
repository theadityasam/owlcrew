// Several repositories that are one product. The folder they lie in has .owlcrew/repos.json:
//   { "api": { "path": "api" }, "web": { "path": "web", "uses": ["api"] } }
// They go live one after the other. So a change is not only tried as a whole, but also half released: the new api
// together with the web that is live today.
import { spawn } from "node:child_process";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { features } from "./app/features.mjs";
import { context, loadApp, readState } from "./app/load.mjs";
import { APP_FILE, git, load, OLD, placeOf, real, REPOS, SETTINGS, stateOf } from "./config.mjs";
import { doctor, elsewhere, hasGit } from "./doctor.mjs";
import { changedFiles, Proofs, riskOf } from "./proof.mjs";
import { treeHash } from "./tree.mjs";

const BIN = fileURLToPath(new URL("../bin/owlcrew", import.meta.url));
const HELP = `owlcrew repos, for a product in several repositories (${REPOS} in the folder they lie in):
  repos                          which there are, who uses whom, what is missing (exit 1 if anything is)
  repos new <name> <repo ...>    a branch and folder of this name in each of them
  repos up <name>                all copies together, each with the addresses of those it uses [--after <repo>: half released]
  repos run <name>               tries every step of the release with the features that depend on it, and files the proof
  repos status <name>            what is still missing before the pull requests, and their order (exit 1 if anything is)
  repos down <name>              stops all of it. The proof is kept`;

/** The product a folder belongs to, or null. */
export function productOf(dir) {
  for (let d = real(dir); ; d = path.dirname(d)) {
    if (existsSync(path.join(d, REPOS))) return read(d);
    if (d === path.dirname(d)) return null;
  }
}

function read(root) {
  const all = JSON.parse(readFileSync(path.join(root, REPOS), "utf8"));
  const wrong = (text) => new Error(`${path.join(root, REPOS)}: ${text}`);
  const repos = new Map();
  for (const [id, { path: folder = id, uses = [], ...rest }] of Object.entries(all)) {
    if (Object.keys(rest).length) throw wrong(`${id} has an unknown setting ${Object.keys(rest).join(", ")}`);
    const missing = uses.filter((u) => !Object.hasOwn(all, u));
    if (missing.length) throw wrong(`${id} uses ${missing.join(", ")}, which isn't listed`);
    repos.set(id, { id, uses, root: real(path.resolve(root, folder)) });
  }
  // whoever is used comes first: they start in this order, and go live in it
  const waves = [];
  for (const left = new Set(repos.keys()); left.size; ) {
    const wave = [...left].filter((id) => !repos.get(id).uses.some((u) => left.has(u)));
    if (!wave.length) throw wrong(`${[...left].join(" and ")} use each other, so there is no order to release them in. List only who can't work without whom`);
    for (const id of wave) left.delete(id);
    waves.push(wave);
  }
  return { root, repos, waves, order: waves.flat() };
}

/** Everyone who can't work without one of these, them included. */
export function reached({ order, repos }, ids) {
  const out = new Set(ids);
  for (const id of order) if (repos.get(id).uses.some((u) => out.has(u))) out.add(id);
  return out;
}

const folderOf = (repo, name) => path.join(repo.root, ".claude/worktrees", name);

/** What a change touches: the repositories with a branch of this name, and the steps in which they go live. */
export function planOf(product, name) {
  const { order, repos } = product;
  const changed = order.filter((id) => existsSync(folderOf(repos.get(id), name)));
  const needed = reached(product, changed);
  for (const id of [...order].reverse()) if (needed.has(id)) for (const u of repos.get(id).uses) needed.add(u);
  return {
    name, changed,
    involved: order.filter((id) => needed.has(id)),
    steps: changed.map((_, i) => changed.slice(0, i + 1)),
    // one repository that nobody else uses is proven by its own checks
    together: reached(product, changed).size > 1,
  };
}

function owlcrew(cwd, args, { env = {}, quiet = false } = {}) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [BIN, ...args], { cwd, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] });
    let text = "";
    for (const s of [child.stdout, child.stderr])
      s.on("data", (d) => {
        text += d;
        if (!quiet) process.stdout.write(d);
      });
    child.on("close", (code) => resolve({ ok: code === 0, text }));
  });
}
async function must(cwd, args, options) {
  const done = await owlcrew(cwd, args, { quiet: true, ...options });
  if (!done.ok) throw new Error(`owlcrew ${args.join(" ")} failed in ${cwd}:\n${done.text.trim()}`);
  return done.text;
}

/** The commit that stands for "as it is live". A setup that isn't merged yet is one commit on top of it. */
function liveOf(repo) {
  const { base } = load(repo.root);
  const has = git(repo.root, "ls-tree", "--name-only", base, "--", SETTINGS, OLD[SETTINGS]);
  const ref = has ? base : elsewhere(repo.root)?.commit;
  if (!ref) throw new Error(`${repo.id} isn't set up for owlcrew yet, so no copy of it can be started. The owlcrew:setup skill does it, in ${repo.root}`);
  return git(repo.root, "rev-parse", `${ref}^{commit}`);
}
const baseCopy = (repo, name) => folderOf(repo, `copy-${name}-live`);

async function folderFor(repo, name, isNew) {
  if (isNew) return folderOf(repo, name);
  const folder = baseCopy(repo, name);
  const live = liveOf(repo);
  if (existsSync(folder) && git(folder, "rev-parse", "HEAD") !== live) await drop(repo, name);
  if (!existsSync(folder)) await must(repo.root, ["copy", "scratch", `${name}-live`, "--from", live]);
  return folder;
}
async function drop(repo, name) {
  const folder = baseCopy(repo, name);
  if (!existsSync(folder)) return;
  await stop(folder);
  await must(repo.root, ["copy", "drop", `${name}-live`]);
}
async function stop(folder) {
  if (existsSync(path.join(folder, load(folder).state, "app/state.json"))) await must(folder, ["app", "down"]);
}

/** What the copies of others get to know: its addresses, and what its app.mjs shares. */
async function shared(folder) {
  const app = await loadApp(folder, load(folder));
  const c = context(app, readState(app));
  return { url: c.url, ...(app.own.share?.(c) ?? {}) };
}

/** Starts one step: the released repositories as they are on their branch, all others as they are live. */
async function start(product, plan, released) {
  const folders = {};
  const others = {};
  for (const id of plan.involved) folders[id] = await folderFor(product.repos.get(id), plan.name, released.includes(id));
  // the other version of the same repository isn't in this step
  for (const id of plan.changed) await stop(released.includes(id) ? baseCopy(product.repos.get(id), plan.name) : folderOf(product.repos.get(id), plan.name));
  for (const wave of product.waves) {
    const started = await Promise.allSettled(
      wave.filter((id) => folders[id]).map(async (id) => {
        const uses = Object.fromEntries(product.repos.get(id).uses.map((u) => [u, others[u]]));
        await must(folders[id], ["app", "up"], { env: { OWLCREW_OTHERS: JSON.stringify(uses) } });
        others[id] = await shared(folders[id]);
        console.log(`  ${id.padEnd(12)}${released.includes(id) ? "new " : "live"}  ${Object.values(others[id].url).join("  ")}  ${folders[id]}`);
      }),
    );
    const failed = started.find((s) => s.status === "rejected");
    if (failed) throw failed.reason;
  }
  return folders;
}

const say = (released) => `after ${released.join(", ")} ${released.length > 1 ? "are" : "is"} released`;

/** The features of one repository that depend on what is new, by the `uses` in its map. */
function dependent(product, folder, id, released) {
  const news = reached(product, released);
  const all = features(folder);
  const uses = product.repos.get(id).uses.filter((u) => news.has(u));
  return { ids: all.filter((f) => f.uses?.some((u) => news.has(u))).map((f) => f.id), unproven: uses.filter((u) => !all.some((f) => f.uses?.includes(u))) };
}

const fileOf = (product) => path.join(stateOf(product.root, { state: ".owlcrew/state" }), "together.jsonl");
const treesOf = (folders) => Object.fromEntries(Object.entries(folders).map(([id, folder]) => [id, treeHash(folder)]));

async function run(product, plan) {
  let allOk = true;
  for (const released of plan.steps) {
    console.log(`\n== ${say(released)}`);
    const folders = await start(product, plan, released);
    const trees = treesOf(folders);
    const ran = [];
    let ok = true;
    for (const id of plan.involved) {
      const { ids, unproven } = dependent(product, folders[id], id, released);
      for (const u of unproven) {
        console.log(`\n${id}: NOT OK: no feature says that it uses ${u}, so nothing shows that they work together. Add "uses": ["${u}"] to one in its features.json`);
        ok = false;
      }
      if (ids.length) {
        ok = (await owlcrew(folders[id], ["app", "run", ...ids])).ok && ok;
        ran.push(...ids.map((f) => `${id}: ${f}`));
      }
      // at the end also what the change touched in the repository itself
      if (released.length === plan.changed.length && released.includes(id)) ok = (await owlcrew(folders[id], ["app", "run", "--affected"])).ok && ok;
    }
    if (JSON.stringify(treesOf(folders)) !== JSON.stringify(trees)) {
      console.log("\nFiles changed while this ran, so it proves nothing. Run it again.");
      ok = false;
    } else appendFileSync(fileOf(product), JSON.stringify({ name: plan.name, released, trees, ran, ok, at: new Date().toISOString() }) + "\n");
    console.log(`\n${ok ? "ok" : "NOT OK"}: ${say(released)}`);
    allOk &&= ok;
  }
  return allOk;
}

/** The steps of the release that nobody has tried with exactly this code. */
export function untried(product, plan) {
  if (!plan.together) return [];
  const file = path.join(product.root, ".owlcrew/state/together.jsonl");
  const tries = existsSync(file) ? readFileSync(file, "utf8").trim().split("\n").map((l) => JSON.parse(l)).filter((t) => t.name === plan.name) : [];
  const treeOf = (id, isNew) => {
    const repo = product.repos.get(id);
    return isNew ? treeHash(folderOf(repo, plan.name)) : git(repo.root, "rev-parse", `${liveOf(repo)}^{tree}`);
  };
  return plan.steps.flatMap((released) => {
    const now = Object.fromEntries(plan.involved.map((id) => [id, treeOf(id, released.includes(id))]));
    const holds = (t) => String(t.released) === String(released) && plan.involved.every((id) => new Proofs(product.repos.get(id).root, load(product.repos.get(id).root)).holds(t.trees[id], now[id]));
    const last = tries.filter(holds).pop();
    if (last?.ok) return [];
    return [`${last ? "it failed" : "not tried with this code"}: all repositories together ${say(released)} (owlcrew repos run ${plan.name})`];
  });
}

/** For `owlcrew status` in the folder of one repository. */
export function missingTogether(folder) {
  try {
    const product = productOf(folder);
    const repo = product && [...product.repos.values()].find((r) => folder === folderOf(r, path.basename(folder)));
    return repo ? untried(product, planOf(product, path.basename(folder))) : [];
  } catch (err) {
    // whatever can't be found out isn't proven
    return [err.message];
  }
}

function status(product, plan) {
  const lines = [];
  for (const id of plan.changed) {
    const folder = folderOf(product.repos.get(id), plan.name);
    const config = load(folder);
    lines.push(...new Proofs(folder, config).missing(treeHash(folder), changedFiles(folder, config.base)).map((m) => `${id}: ${m}`));
  }
  lines.push(...untried(product, plan));
  if (lines.length) return console.log(lines.join("\n")), false;
  console.log(`Ready. Release in this order, each one live before the next: ${plan.changed.map((id) => `${id} (risk ${riskOf(changedFiles(folderOf(product.repos.get(id), plan.name), load(product.repos.get(id).root).base), load(folderOf(product.repos.get(id), plan.name))).level})`).join(", then ")}`);
  return true;
}

function list(product) {
  let ok = true;
  for (const id of product.order) {
    const { root, uses } = product.repos.get(id);
    const { todo } = hasGit(root) && git(root, "rev-parse", "--show-toplevel") === root ? doctor(root, load(root)) : { todo: [`${root} is not the folder of a repository`] };
    if (!todo.length && !existsSync(path.join(root, placeOf(root, APP_FILE)))) todo.push(`no ${APP_FILE}: it can't be started together with the others`);
    console.log(`${id}${uses.length ? `  uses ${uses.join(", ")}` : ""}  ${root}${todo.map((t) => `\n  todo  ${t}`).join("")}`);
    ok &&= !todo.length;
  }
  return ok;
}

/** true when all is well. */
export async function repos(cwd, [command, name, ...rest]) {
  if (command === "help") return console.log(HELP), true;
  const product = productOf(cwd);
  if (!product) throw new Error(`There is no ${REPOS} here or above.\n\n${HELP}`);
  if (!command) return list(product);
  if (!["new", "up", "run", "status", "down"].includes(command) || !name) return console.log(HELP), false;
  if (command === "new") {
    const unknown = rest.filter((id) => !product.repos.has(id));
    if (!rest.length || unknown.length) throw new Error(`${unknown.length ? `Unknown: ${unknown.join(", ")}. ` : ""}Name the repositories to change: ${product.order.join(", ")}`);
    for (const id of product.order) if (rest.includes(id)) console.log(`${id}: ${(await must(product.repos.get(id).root, ["copy", "new", name])).trim()}`);
    return true;
  }
  const plan = planOf(product, name);
  if (!plan.changed.length) throw new Error(`No repository has a folder for ${name}. Start with: owlcrew repos new ${name} <repo ...>`);
  if (command === "status") return status(product, plan);
  if (command === "run") return run(product, plan);
  if (command === "down") {
    for (const id of [...plan.involved].reverse()) {
      if (plan.changed.includes(id)) await stop(folderOf(product.repos.get(id), name));
      await drop(product.repos.get(id), name);
    }
    console.log("All stopped. The proof is kept.");
    return true;
  }
  const after = rest[0] === "--after" ? rest[1] : plan.changed.at(-1);
  if (!plan.changed.includes(after)) throw new Error(`--after needs one of: ${plan.changed.join(", ")}`);
  await start(product, plan, plan.steps[plan.changed.indexOf(after)]);
  return true;
}
