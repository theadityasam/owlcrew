// Takes owlcrew out of a project again. Claude Code tells a plugin nothing when it is uninstalled, so this has to run
// before. Without --yes it only shows what it would do. What people made (branches, specs, tests) is never touched.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { down } from "./app/copy.mjs";
import { loadApp, readState } from "./app/load.mjs";
import { git, load, OLD, REPOS } from "./config.mjs";

const PLUGIN = "owlcrew@owlcrew";
const POINTER = ".claude/skills/verify/SKILL.md";
const EXCLUDE = "/.claude/worktrees/";
const read = (file) => (existsSync(file) ? readFileSync(file, "utf8") : "");
const lines = (text) => text.split("\n").filter(Boolean);

/** .claude/settings.json without the two entries that switch owlcrew on, or null if they aren't there. */
export function settingsWithout(text) {
  const all = JSON.parse(text);
  const before = JSON.stringify(all);
  delete all.enabledPlugins?.[PLUGIN];
  delete all.extraKnownMarketplaces?.owlcrew;
  for (const key of ["enabledPlugins", "extraKnownMarketplaces"]) if (all[key] && !Object.keys(all[key]).length) delete all[key];
  return JSON.stringify(all) === before ? null : all;
}

/** Where Claude Code has it installed: for this project, and for others or for all. */
function installs(root) {
  const file = path.join(process.env.CLAUDE_CONFIG_DIR ?? path.join(os.homedir(), ".claude"), "plugins/installed_plugins.json");
  const all = existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")).plugins?.[PLUGIN] ?? []) : [];
  const here = all.filter((i) => i.projectPath && [root, mainOf(root)].includes(i.projectPath));
  return { here, elsewhere: all.filter((i) => !here.includes(i)) };
}
const commonOf = (root) => git(root, "rev-parse", "--path-format=absolute", "--git-common-dir");
const mainOf = (root) => path.dirname(commonOf(root));

export function look(root) {
  // the folder around several repositories often is none itself
  const folders = !commonOf(root) ? [root] : lines(git(root, "worktree", "list", "--porcelain")).filter((l) => l.startsWith("worktree ")).map((l) => l.slice(9)).filter((f) => existsSync(f));
  const throwaway = folders.filter((f) => /\/\.claude\/worktrees\/copy-[\w-]+$/.test(f));
  const states = [];
  const refused = [];
  for (const folder of folders) {
    const dir = path.resolve(folder, load(folder).state);
    if (!existsSync(dir)) continue;
    // somebody may have named a folder that holds more than ours
    if (!dir.startsWith(folder + path.sep) || git(folder, "ls-files", "--", dir)) refused.push(dir);
    else states.push({ folder, dir });
  }
  const files = [".owlcrew", ...Object.values(OLD), ".claude/skills/verify/features.json", ".claude/skills/verify/features"].filter((f) => existsSync(path.join(root, f)));
  // somebody else's skill may have the same name
  if (/owlcrew/i.test(read(path.join(root, POINTER)))) files.push(POINTER);
  else for (const f of files.splice(0)) if (!f.startsWith(".claude/skills/verify/features")) files.push(f);
  const settings = path.join(root, ".claude/settings.json");
  const kept = folders.filter((f) => f !== mainOf(root) && !throwaway.includes(f) && f.includes("/.claude/worktrees/"));
  return {
    running: states.filter(({ dir }) => existsSync(path.join(dir, "app/state.json"))).map((s) => s.folder),
    inside: existsSync(path.join(root, REPOS)) ? Object.entries(JSON.parse(readFileSync(path.join(root, REPOS), "utf8"))).map(([id, r]) => path.resolve(root, r.path ?? id)).filter((d) => existsSync(path.join(d, ".owlcrew"))) : [],
    throwaway, states, refused, files, kept,
    settings: existsSync(settings) && settingsWithout(readFileSync(settings, "utf8")) ? settings : null,
    exclude: !kept.length && read(path.join(commonOf(root), "info/exclude")).split("\n").includes(EXCLUDE),
    saves: lines(git(root, "for-each-ref", "--sort=creatordate", "--format=%(refname:lstrip=3) of %(creatordate:short)", "refs/owlcrew/saved")),
    mentions: lines(git(root, "grep", "-il", "owlcrew", "--", ".", ":!.owlcrew", ":!docs/work", ":!.claude/settings.json", ...files.map((f) => `:!${f}`))),
    installs: installs(root),
  };
}

const list = (title, items) => (items.length ? `${title}\n${items.map((i) => `  ${i}`).join("\n")}` : "");

export async function remove(root, { yes = false, saves = false } = {}) {
  const found = look(root);
  const short = (f) => path.relative(root, f) || ".";
  if (!yes) {
    console.log(
      [
        list("Run `owlcrew remove` in these repositories first, they have an owlcrew of their own:", found.inside),
        "Nothing is changed yet. `owlcrew remove --yes` would",
        list("stop these private copies and remove their data:", found.running),
        list("delete these throwaway copies of the code:", found.throwaway),
        list("delete proofs and logs:", found.states.map((s) => s.dir)),
        list(`delete from the project (${commonOf(root) ? "git keeps what was committed" : "there is no git here, so for good"}):`, found.files),
        list("take owlcrew out of:", [found.settings && short(found.settings), found.exclude && ".git/info/exclude"].filter(Boolean)),
        list("uninstall the plugin:", found.installs.here.map((i) => `${i.scope}, for this project`)),
        [found.kept, found.saves, found.mentions, found.refused, found.installs.elsewhere].some((l) => l.length) && "It leaves alone",
        list("folders with branches of yours:", found.kept),
        list("work kept by `owlcrew save` (add --saves to delete it for good):", found.saves),
        list("files that mention owlcrew, to change by hand:", found.mentions),
        list("not deleted, because it holds more than proofs:", found.refused),
        list("the plugin where it is installed for other projects, or for all:", found.installs.elsewhere.map((i) => [i.scope, i.projectPath].filter(Boolean).join(", "))),
      ].filter(Boolean).join("\n"),
    );
    return true;
  }

  if (found.inside.length) throw new Error(list("Nothing was removed. Take owlcrew out of these repositories first:", found.inside));
  // 1. Stop what runs. Its description is needed for that, so it comes before everything else.
  for (const folder of found.running) {
    try {
      const app = await loadApp(folder, load(folder));
      if (readState(app)) await down(app);
    } catch (err) {
      throw new Error(`Nothing was removed: the private copy in ${folder} can't be stopped.\n${err.message}`);
    }
  }
  // 2. Copies and what they left behind
  for (const folder of found.throwaway) execFileSync("git", ["-C", mainOf(root), "worktree", "remove", "--force", folder], { stdio: "ignore" });
  for (const { dir } of found.states) rmSync(dir, { recursive: true, force: true });
  const exclude = path.join(commonOf(root), "info/exclude");
  if (found.exclude) writeFileSync(exclude, readFileSync(exclude, "utf8").split("\n").filter((l) => l !== EXCLUDE).join("\n").replace(/\n+$/, "\n"));
  if (saves) for (const s of found.saves) git(root, "update-ref", "-d", `refs/owlcrew/saved/${s.split(" ")[0]}`);
  // 3. The project's files
  for (const f of found.files) rmSync(path.join(root, f), { recursive: true, force: true });
  if (found.settings) {
    const left = settingsWithout(readFileSync(found.settings, "utf8"));
    if (Object.keys(left).some((k) => k !== "$schema")) writeFileSync(found.settings, JSON.stringify(left, null, 2) + "\n");
    else rmSync(found.settings);
  }
  for (const dir of [".claude/skills/verify", ".claude/skills", ".claude/worktrees", ".claude"]) {
    const full = path.join(root, dir);
    if (existsSync(full) && !readdirSync(full).length) rmSync(full, { recursive: true });
  }
  // 4. The plugin itself. The settings had to go first: Claude Code refuses while they still switch it on.
  const problems = [];
  const claude = (cwd, ...args) => {
    const done = spawnSync("claude", ["plugin", ...args], { cwd, encoding: "utf8" });
    if (done.status !== 0) problems.push(`claude plugin ${args.join(" ")}: ${(done.stderr || done.stdout || done.error?.message || "").trim().split("\n")[0]}`);
  };
  for (const i of found.installs.here) claude(i.projectPath, "uninstall", PLUGIN, "--scope", i.scope);
  if (found.installs.here.length && !found.installs.elsewhere.length && !problems.length) claude(root, "marketplace", "remove", "owlcrew");

  console.log(
    [
      "owlcrew is out of this project. The changed files aren't committed yet.",
      list("Still there, because it is yours:", [...found.kept, ...(saves ? [] : found.saves.map((s) => `saved work ${s}`))]),
      list("Still mention owlcrew:", found.mentions),
      list("Not deleted, because it holds more than proofs:", found.refused),
      list("Did not work, do it by hand:", problems),
    ].filter(Boolean).join("\n"),
  );
  return !problems.length;
}
