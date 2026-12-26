import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { mapProblems } from "./app/features.mjs";
import { loadApp } from "./app/load.mjs";
import { app } from "./app/main.mjs";
import { APP_FILE, load, placeOf, REPOS, rootOf, stateOf } from "./config.mjs";
import { copy } from "./copy.mjs";
import { doctor, hasCommit, hasGit } from "./doctor.mjs";
import { changedFiles, Proofs, riskOf } from "./proof.mjs";
import { remove } from "./remove.mjs";
import { missingTogether, repos } from "./repos.mjs";
import { save } from "./save.mjs";
import { treeHash } from "./tree.mjs";

const HELP = `owlcrew, run inside a repository:
  doctor                       is the project set up, and what is missing? (exit 1 if setup has something to do)
  check                        runs the project's checks at the same time and files the proof
  app up|look|drive|run|down   a private copy of the app, to use like a customer (\`owlcrew app\` lists all)
  repos new|up|run|status|down  the same for a product in several repositories (\`owlcrew repos help\`)
  risk                         how careful to be with this change, from the files it touches
  review ready|blocked --note  files the judge's verdict on this exact code
  status                       what is still missing before a pull request (exit 1 if anything is)
  checked                      exit 1 unless \`check\` passed on this exact code
  copy new <name> [--from b]   a branch and folder for a feature
  copy scratch|drop <name>     a throwaway copy of the last commit [--from b], and its removal
  save                         keeps all unsaved work, so that it can be undone without loss
  tree                         the hash that proofs are filed under
  config                       the settings in force
  remove                       shows what owlcrew would take out of this project. --yes does it`;

const FILES = ["check", "risk", "review", "status", "checked", "copy", "save", "tree", "app"];
const NEEDS_GIT = [...FILES, "remove"];

function run(name, command, cwd) {
  const started = Date.now();
  return new Promise((resolve) => {
    const child = spawn(command, { cwd, shell: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, FORCE_COLOR: "0", PATH: `${path.join(cwd, "node_modules/.bin")}:${process.env.PATH}` } });
    let text = "";
    for (const s of [child.stdout, child.stderr]) s.on("data", (d) => (text = (text + d).slice(-60_000)));
    child.on("close", (code) => resolve({ name, ok: code === 0, seconds: Math.round((Date.now() - started) / 1000), text }));
  });
}

/** The map of features leads agents to the right place, so it has to stay true. */
async function map(root, config) {
  const problems = await loadApp(root, config).then(mapProblems).catch((err) => [err.message]);
  return { name: "map of features", ok: !problems.length, seconds: 0, text: problems.join("\n") };
}

async function check(root, config, proofs) {
  const names = Object.entries(config.check);
  if (!names.length) return fail('.owlcrew/config.json names no checks. Add "check": {"types": "…", "tests": "…"}.');
  const tree = treeHash(root);
  const parts = await Promise.all([...names.map(([name, command]) => run(name, command, root)), ...(existsSync(path.join(root, placeOf(root, APP_FILE))) ? [map(root, config)] : [])]);
  for (const p of parts) console.log(`${p.ok ? "ok    " : "FAILED"} ${p.name} (${p.seconds}s)`);
  for (const p of parts.filter((x) => !x.ok)) console.log(`\n== ${p.name}\n${p.text.slice(-12_000)}`);
  if (treeHash(root) !== tree) return fail("\nFiles changed while this ran, so it proves nothing about the code as it is now. Run it again.");
  const ok = parts.every((p) => p.ok);
  proofs.save("check", tree, { ok, parts: parts.map(({ name, ok, seconds }) => ({ name, ok, seconds })) });
  process.exitCode = ok ? 0 : 1;
}

function fail(message) {
  console.log(message);
  process.exitCode = 1;
}

export async function main([command, ...rest]) {
  const root = rootOf(process.cwd());
  const config = load(root);
  const proofs = new Proofs(root, config);
  const option = (name) => (rest.includes(name) ? rest[rest.indexOf(name) + 1] : undefined);
  const base = option("--base") ?? config.base;
  // the folder around several repositories often is none itself
  const around = existsSync(path.join(root, REPOS));
  if (NEEDS_GIT.includes(command) && !hasGit(root) && !(command === "remove" && around)) return fail("This folder has no git repository, and owlcrew files everything under the exact state of the code. Run `owlcrew doctor`.");
  if (FILES.includes(command)) stateOf(root, config);
  if (command === "copy" && rest[0] !== "drop" && !hasCommit(root)) return fail("There is no commit yet, so there is nothing to copy. Run `owlcrew doctor`.");
  switch (command) {
    case "repos":
      try {
        if (!(await repos(process.cwd(), rest))) process.exitCode = 1;
      } catch (err) {
        fail(err.message);
      }
      return;
    case "doctor": {
      if (around && !hasGit(root)) return main(["repos"]);
      const { todo, notes } = doctor(root, config);
      console.log([...todo.map((t) => `todo  ${t}`), ...notes.map((n) => `note  ${n}`)].join("\n") || "Set up, and nothing is missing.");
      process.exitCode = todo.length ? 1 : 0;
      return;
    }
    case "check":
      return check(root, config, proofs);
    case "app":
      try {
        if ((await app(root, config, rest)) === false) process.exitCode = 1;
      } catch (err) {
        fail(err.message);
      }
      return;
    case "risk": {
      const files = changedFiles(root, base);
      return console.log(JSON.stringify({ ...riskOf(files, config), files: files.length }));
    }
    case "review": {
      const note = option("--note");
      if (!["ready", "blocked"].includes(rest[0]) || !note) return fail('usage: owlcrew review ready|blocked --note "what was checked or found"');
      proofs.save("review", treeHash(root), { ok: rest[0] === "ready", note });
      return console.log(`filed: ${rest[0]}`);
    }
    case "checked":
      return proofs.find("check", treeHash(root))?.ok ? undefined : fail("`owlcrew check` has not passed on this exact code.");
    case "status": {
      const files = changedFiles(root, base);
      const left = proofs.missing(treeHash(root), files);
      // documents alone can't break another repository
      if (riskOf(files, config).level !== "none") left.push(...missingTogether(root));
      if (left.length) return fail(left.join("\n"));
      if (!rest.includes("--quiet")) console.log(`Ready for a pull request. Risk: ${riskOf(files, config).level}.`);
      return;
    }
    case "copy":
      return copy(root, config, rest);
    case "save": {
      const id = save(root);
      return console.log(`Saved as ${id}. Your files are unchanged.\nBring everything back:  git restore --source=${id} -- .\nOne file:               git restore --source=${id} -- <file>`);
    }
    case "remove":
      try {
        if (!(await remove(root, { yes: rest.includes("--yes"), saves: rest.includes("--saves") }))) process.exitCode = 1;
      } catch (err) {
        fail(err.message);
      }
      return;
    case "tree":
      return console.log(treeHash(root));
    case "config":
      return console.log(JSON.stringify(config, null, 2));
    default:
      console.log(HELP);
      process.exitCode = command && command !== "help" ? 2 : 0;
  }
}
