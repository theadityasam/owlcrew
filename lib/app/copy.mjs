// Starts, checks and stops the copy: its own ports, settings and processes. It only ever stops what it started.
import { spawn, spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { treeHash } from "../tree.mjs";
import { context, readState, words } from "./load.mjs";

const LEADER = fileURLToPath(new URL("leader.mjs", import.meta.url));
// ports that browsers refuse to open
const UNSAFE = [3659, 4045, 4190, 5060, 5061, 6000, 6566, 6665, 6666, 6667, 6668, 6669, 6679, 6697];
const PATIENCE = 180_000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const writeState = (app, state) => writeFileSync(app.state, JSON.stringify(state, null, 2) + "\n", { mode: 0o600 });
const names = (app) => Object.keys(app.own.services);
const logOf = (app, service) => path.join(app.logs, `${service}.log`);

function start(app, state, service) {
  const c = context(app, state);
  const { run, env } = app.own.services[service];
  const [program, args] = words(run(c));
  const log = openSync(logOf(app, service), "a");
  const child = spawn(process.execPath, [LEADER, app.id, service, program, ...args], { cwd: app.root, env: { ...c.env, ...(env?.(c) ?? {}) }, detached: true, stdio: ["ignore", log, log] });
  closeSync(log);
  child.unref();
  state.pids[service] = child.pid;
  writeState(app, state);
}

// ---------- processes ----------

function processes() {
  const out = spawnSync("ps", ["-axww", "-o", "pid=,pgid=,command="], { encoding: "utf8", maxBuffer: 1 << 25 }).stdout ?? "";
  return out.split("\n").flatMap((line) => {
    const m = /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(line);
    return m ? [{ pid: Number(m[1]), pgid: Number(m[2]), command: m[3] }] : [];
  });
}

/** The processes of a saved group, only if the number still belongs to what we started. */
function group(app, pid, service) {
  const members = pid ? processes().filter((p) => p.pgid === pid) : [];
  const leader = members.find((p) => p.pid === pid);
  const ours = leader ? leader.command.includes(`leader.mjs ${app.id} ${service} `) : members.some((p) => p.command.includes(`${app.root}/`));
  return ours ? members : [];
}

function signal(target, name) {
  try {
    process.kill(target, name);
  } catch {
    // already gone
  }
}

async function stopService(app, state, service) {
  const pid = state.pids[service];
  if (!group(app, pid, service).length) return false;
  signal(-pid, "SIGTERM");
  for (let i = 0; i < 80 && group(app, pid, service).length; i++) await sleep(250);
  if (group(app, pid, service).length) signal(-pid, "SIGKILL");
  for (let i = 0; i < 20 && group(app, pid, service).length; i++) await sleep(250);
  return true;
}

async function stopAll(app, state) {
  const order = Object.keys(state.pids).reverse();
  const stopped = [];
  for (const service of order) if (await stopService(app, state, service)) stopped.push(service);
  // Playwright gives each browser a group of its own. One whose profile is in our own temp folder is ours.
  for (const p of processes()) if (p.command.includes(`${app.tmp}/playwright`)) signal(p.pid, "SIGKILL");
  return stopped;
}

export async function restart(app, service) {
  const state = readState(app);
  if (!state) throw new Error("Nothing is up. Run: owlcrew app up");
  if (!app.own.services[service]) throw new Error(`No such service: ${service}. There are: ${names(app).join(", ")}`);
  await stopService(app, state, service);
  start(app, state, service);
  if (!(await waitFor(() => answers(app, state, service), 60_000))) throw new Error(`${service} did not come back: see ${logOf(app, service)}`);
  return true;
}

// ---------- ports and health ----------

const listenable = (port, host) =>
  new Promise((resolve) => {
    const server = net.createServer();
    server.once("error", () => resolve(false));
    server.listen({ port, host, exclusive: true }, () => server.close(() => resolve(true)));
  });
const portFree = async (port) => (await listenable(port, "127.0.0.1")) && (await listenable(port, undefined));

/** The same start for the same folder, then the next one that is free. */
async function pickPort(app, name, [from, to], taken) {
  const size = to - from + 1;
  const first = createHash("sha256").update(`${app.root}:${name}`).digest().readUInt32BE(0) % size;
  const no = new Set([...UNSAFE, ...(app.own.reserved ?? []), ...taken]);
  for (let i = 0; i < size; i++) {
    const port = from + ((first + i) % size);
    if (!no.has(port) && (await portFree(port))) return port;
  }
  throw new Error(`No free port for ${name} between ${from} and ${to}`);
}

const fetchOk = (url) => fetch(url, { signal: AbortSignal.timeout(30_000) }).then((r) => r.ok, () => false);

/** `ready` is a path that must answer well, or a function. Without it, running is enough. */
async function answers(app, state, service) {
  const { ready } = app.own.services[service];
  const c = context(app, state);
  if (typeof ready === "string") return fetchOk(c.url[service] + ready);
  if (ready) return Boolean(await ready(c));
  return group(app, state.pids[service], service).length > 0;
}

async function waitFor(check, ms) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(300)) if (await check()) return true;
  return false;
}

/** Whether whatever listens on the port is in the group we started. Without `lsof` nobody can tell. */
function listenerIsOurs(port, pid) {
  const found = spawnSync("lsof", ["-nP", `-iTCP:${port}`, "-sTCP:LISTEN", "-t"], { encoding: "utf8" });
  if (found.error) return true;
  const listeners = found.stdout.split("\n").filter(Boolean).map(Number);
  const members = new Set(processes().filter((p) => p.pgid === pid).map((p) => p.pid));
  return listeners.length > 0 && listeners.every((l) => members.has(l));
}

/** Changes nothing. `problems` is empty when the copy is worth using. */
export async function examine(app) {
  const state = readState(app);
  const lines = [];
  const problems = [];
  const report = (ok, text) => {
    lines.push(`${ok ? "ok  " : "FAIL"} ${text}`);
    if (!ok) problems.push(text);
  };
  if (!state) {
    report(false, "nothing is up in this folder (run: owlcrew app up)");
    return { state, lines, problems };
  }
  const c = context(app, state);
  for (const service of names(app)) {
    const port = state.ports[service];
    const pid = state.pids[service];
    if (!group(app, pid, service).length) report(false, `${service}: its process ${pid ?? "(none)"} is gone, see ${logOf(app, service)}`);
    else if (port && !listenerIsOurs(port, pid)) report(false, `${service}: port ${port} is not held by our process ${pid}`);
    else report(await answers(app, state, service), `${service}${port ? ` on ${c.url[service]}` : ""} (process group ${pid})`);
  }
  try {
    for (const { ok, text } of (await app.own.check?.(c)) ?? []) report(ok, text);
  } catch (err) {
    report(false, err.message);
  }
  return { state, lines, problems };
}

/** A program keeps running the code it was started with. Without this, a try would prove something about old code. */
async function refresh(app, state) {
  const tree = treeHash(app.root);
  if (tree === state.tree) return state;
  const old = names(app).filter((s) => !app.own.services[s].reloads);
  for (const service of old) await restart(app, service);
  if (old.length) console.log(`the code has changed: started ${old.join(", ")} again`);
  const fresh = { ...readState(app), tree };
  writeState(app, fresh);
  return fresh;
}

/** For commands that need the copy: says why when it isn't worth using. */
export async function healthy(app) {
  const found = await examine(app);
  if (found.problems.length) throw new Error(`This copy is not ready:\n  ${found.problems.join("\n  ")}\nRun: owlcrew app up`);
  return refresh(app, found.state);
}

// ---------- up and down ----------

async function locked(app, work) {
  const lock = path.join(app.home, "lock");
  mkdirSync(app.home, { recursive: true });
  const holder = existsSync(lock) ? Number(readFileSync(lock, "utf8")) : 0;
  if (holder && holder !== process.pid && processes().some((p) => p.pid === holder && p.command.includes("owlcrew"))) throw new Error(`Another owlcrew (process ${holder}) is starting or stopping this copy. Wait for it.`);
  writeFileSync(lock, String(process.pid));
  try {
    return await work();
  } finally {
    rmSync(lock, { force: true });
  }
}

function show(app, state) {
  const c = context(app, state);
  const rows = [...Object.entries(c.url), ...Object.entries(app.own.info?.(c) ?? {}), ["logs", app.logs]];
  const width = Math.max(...rows.map(([name]) => name.length)) + 2;
  console.log(rows.map(([name, value]) => `  ${name.padEnd(width)}${value}`).join("\n"));
  return true;
}

/** Sessions belong to one start: the next one has other data. */
function forget(app) {
  for (const person of Object.keys(app.own.people ?? {})) rmSync(app.session(person), { force: true });
  rmSync(app.state, { force: true });
  rmSync(app.tmp, { recursive: true, force: true });
}

/** `others` are the addresses of the repositories it uses. Without them a healthy copy is kept as it is. */
export const up = (app, others) =>
  locked(app, async () => {
    const started = Date.now();
    const seconds = () => Math.round((Date.now() - started) / 1000);
    const found = await examine(app);
    if (found.state) {
      const same = !others || JSON.stringify(others) === JSON.stringify(found.state.others ?? {});
      if (!found.problems.length && same) {
        const names = Object.keys(found.state.others ?? {});
        console.log(`Already up and healthy${names.length ? `, together with ${names.join(", ")}` : ""}:`);
        return show(app, await refresh(app, found.state));
      }
      console.log(found.problems.length ? `Starting again, the copy was not healthy:\n  ${found.problems.join("\n  ")}` : "Starting again, because the repositories it uses have changed");
      await stopAll(app, found.state);
    }
    forget(app);
    rmSync(app.logs, { recursive: true, force: true });
    mkdirSync(app.tmp, { mode: 0o700 });
    mkdirSync(app.logs, { recursive: true });

    const ports = {};
    for (const service of names(app)) if (app.own.services[service].ports) ports[service] = await pickPort(app, service, app.own.services[service].ports, Object.values(ports));
    const state = { folder: app.root, ports, pids: {}, tree: treeHash(app.root), secret: randomBytes(32).toString("base64"), others: others ?? {}, startedAt: new Date().toISOString() };
    writeState(app, state);
    try {
      const c = context(app, state);
      // what an earlier start left behind can't be read with the new secret, so everything starts empty
      await app.own.remove?.(c);
      await app.own.prepare?.(c);
      for (const service of names(app)) start(app, state, service);
      const waiting = new Set(names(app));
      const ready = await waitFor(async () => {
        for (const service of waiting) {
          if (!group(app, state.pids[service], service).length) throw new Error(`${service} stopped while starting`);
          if (!(await answers(app, state, service))) continue;
          waiting.delete(service);
          console.log(`  ${service} is up (${seconds()} s)`);
        }
        return waiting.size === 0;
      }, PATIENCE);
      if (!ready) throw new Error(`no answer after ${PATIENCE / 1000} s from: ${[...waiting].join(", ")}`);
    } catch (err) {
      const tails = names(app).filter((s) => existsSync(logOf(app, s))).flatMap((s) => [`--- ${s}.log`, ...readFileSync(logOf(app, s), "utf8").trim().split("\n").slice(-12)]);
      await stopAll(app, state);
      forget(app);
      throw new Error(`${err.message}\n${tails.join("\n")}`);
    }
    console.log(`Up in ${seconds()} s:`);
    return show(app, state);
  });

export const down = (app) =>
  locked(app, async () => {
    const state = readState(app);
    const stopped = state ? await stopAll(app, state) : [];
    console.log(stopped.length ? `stopped ${stopped.join(", ")}` : "no processes of ours were running");
    const removed = await app.own.remove?.(context(app, state ?? { ports: {}, secret: "" }));
    if (removed) console.log(removed);
    forget(app);
    console.log(`kept the proof in ${path.dirname(app.tries)}`);
    return true;
  });
