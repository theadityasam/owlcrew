// `look` and `drive`: a browser without a window on the copy, signed in, that writes down what it saw.
import { existsSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { healthy } from "./copy.mjs";
import { context as contextOf } from "./load.mjs";
import { newProof, record } from "./proof.mjs";

/** The project's own Playwright: this plugin installs nothing. */
function playwright(app) {
  const require = createRequire(path.join(app.root, "package.json"));
  for (const name of ["playwright", "@playwright/test", "playwright-core"]) {
    try {
      return require(name);
    } catch (err) {
      if (err.code !== "MODULE_NOT_FOUND") throw err;
    }
  }
  throw new Error("Playwright is not installed in this project. `look` and `drive` need it.");
}

/** Who looks: someone from app.mjs, the first one if nobody is named, or a visitor who isn't signed in. */
export function personOf(app, name) {
  const people = Object.keys(app.own.people ?? {});
  const who = name ?? people[0] ?? "visitor";
  if (who !== "visitor" && !people.includes(who)) throw new Error(`--as is ${[...people, "visitor"].join(" or ")}`);
  return who;
}

/** Signs in through the real page, and keeps the session for the next command. */
async function session(app, browser, web, who) {
  const file = app.session(who);
  const person = app.own.people[who];
  if (existsSync(file) && person.signedIn) {
    const context = await browser.newContext({ storageState: file, baseURL: web });
    const still = await person.signedIn({ request: context.request, web });
    await context.close();
    if (still) return file;
  }
  const context = await browser.newContext({ baseURL: web });
  await person.signIn({ page: await context.newPage(), web });
  await context.storageState({ path: file });
  await context.close();
  return file;
}

/** Playwright's own Chromium, or the Chrome that is on the computer anyway: nothing has to be downloaded for a look. */
export async function launch(chromium, options) {
  try {
    return await chromium.launch(options);
  } catch (err) {
    if (options || !/Executable doesn't exist/.test(err.message)) throw err;
    return chromium.launch({ channel: "chrome" }).catch(() => {
      throw new Error("There is no browser to look with: neither Playwright's Chromium (npx playwright install chromium) nor Google Chrome.");
    });
  }
}

async function open(app, web, { who, mobile, dark }) {
  const { chromium, devices } = playwright(app);
  const browser = await launch(chromium, app.own.browser);
  try {
    const context = await browser.newContext({
      // the iPhone preset names WebKit, this is Chromium
      ...(mobile ? { ...devices["iPhone 13"], defaultBrowserType: undefined } : { viewport: { width: 1440, height: 900 } }),
      colorScheme: dark ? "dark" : "light",
      baseURL: web,
      ...(who === "visitor" ? {} : { storageState: await session(app, browser, web, who) }),
    });
    if (dark) await app.own.dark?.(context);
    return { browser, context };
  } catch (err) {
    await browser.close();
    throw err;
  }
}

/** Collects console errors and failed requests of every page. */
function watch(app, context) {
  const errors = [];
  const failed = [];
  const add = (list, text) => {
    if (!(app.own.noise ?? []).some((n) => n.match.test(text))) list.push(text);
  };
  context.on("console", (m) => m.type() === "error" && add(errors, `${m.text()} (${m.location().url})`));
  context.on("weberror", (e) => add(errors, `uncaught: ${e.error().message}`));
  context.on("response", (r) => r.status() >= 400 && add(failed, `${r.status()} ${r.request().method()} ${r.url()}`));
  context.on("requestfailed", (r) => add(failed, `${r.failure()?.errorText} ${r.method()} ${r.url()}`));
  return { errors, failed };
}

const list = (items) => (items.length ? items.join("\n") : "none");

export async function look(app, address, options) {
  if (!address?.startsWith("/")) throw new Error("Give the address as a path, such as /cart");
  const web = contextOf(app, await healthy(app)).url[app.front];
  const who = personOf(app, options.as);
  const how = [who, options.mobile && "mobile", options.dark && "dark"].filter(Boolean);
  const proof = newProof(app, `look ${address} ${how.join(" ")}`);
  const problems = [];
  let browser;
  try {
    const opened = await open(app, web, { ...options, who });
    browser = opened.browser;
    const { errors, failed } = watch(app, opened.context);
    const page = await opened.context.newPage();
    const response = await page.goto(address, { timeout: 120_000 });
    await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
    const status = response?.status() ?? 0;
    const landed = new URL(page.url());
    const title = await page.title();
    const headings = await page.locator("h1, h2, h3").evaluateAll((all) => all.map((h) => `${h.tagName} ${h.innerText.replace(/\s+/g, " ").trim()}`));
    const aria = await page.locator("body").ariaSnapshot();
    await page.screenshot({ path: path.join(proof.folder, "screenshot.png"), fullPage: true, caret: "initial" });
    const login = app.own.people?.[who]?.loginPage;
    if (status >= 400) problems.push(`the page answered ${status}`);
    if (headings.some((h) => /Application error|Something went wrong|Unhandled Runtime Error/i.test(h))) problems.push("the page shows an error");
    if (login && landed.pathname === login && !address.startsWith(login)) problems.push("ended on the login page");
    problems.push(...errors.map((e) => `console: ${e}`), ...failed.map((f) => `request: ${f}`));
    writeFileSync(
      path.join(proof.folder, "page.txt"),
      `address: ${address} (ended on ${landed.pathname}${landed.search}), status ${status}, as ${how.join(", ")}\ntitle: ${title}\n\nheadings:\n${list(headings)}\n\nconsole errors:\n${list(errors)}\n\nfailed requests:\n${list(failed)}\n\naria snapshot:\n${aria}\n`,
    );
    console.log(`${status} ${landed.pathname} "${title}"`);
    if (landed.pathname !== new URL(address, web).pathname) console.log(`redirected from ${address}`);
  } catch (err) {
    problems.push(err.message.split("\n")[0]);
  } finally {
    await browser?.close();
    record(app, proof, "look", [address, ...how].join(" "), problems.length === 0);
  }
  for (const file of ["screenshot.png", "page.txt"]) if (existsSync(path.join(proof.folder, file))) console.log(path.join(proof.folder, file));
  console.log(problems.length ? `NOT OK\n  ${problems.join("\n  ")}` : "ok: no console errors, no failed requests");
  return problems.length === 0;
}

export async function drive(app, file, options) {
  if (!file) throw new Error("Give a script: owlcrew app drive <script.mjs>");
  const full = path.resolve(file);
  const script = (await import(pathToFileURL(full).href)).default;
  if (typeof script !== "function") throw new Error(`${file} has no default export function`);
  const { url } = contextOf(app, await healthy(app));
  const web = url[app.front];
  const proof = newProof(app, `drive ${path.basename(file, path.extname(file))}`);
  const notes = [];
  const log = (...parts) => {
    notes.push(parts.join(" "));
    console.log(...parts);
  };
  let thrown = "";
  let browser;
  let seen = { errors: [], failed: [] };
  try {
    const opened = await open(app, web, { ...options, who: personOf(app, options.as) });
    browser = opened.browser;
    seen = watch(app, opened.context);
    await opened.context.tracing.start({ screenshots: true, snapshots: true });
    const page = await opened.context.newPage();
    page.setDefaultTimeout(30_000);
    let shots = 0;
    const shot = async (name) => {
      const to = path.join(proof.folder, `${String(++shots).padStart(2, "0")}-${name.replace(/[^\w-]+/g, "-")}.png`);
      await page.screenshot({ path: to, fullPage: true, caret: "initial" });
      log(to);
    };
    try {
      await script({ page, web, url, shot, log });
    } catch (err) {
      thrown = err.stack ?? String(err);
      await shot("failed").catch(() => {});
    }
    await opened.context.tracing.stop({ path: path.join(proof.folder, "trace.zip") });
  } catch (err) {
    thrown ||= err.stack ?? String(err);
  } finally {
    await browser?.close();
    writeFileSync(path.join(proof.folder, "drive.txt"), `script: ${full}\n\n${notes.join("\n")}\n\nconsole errors:\n${list(seen.errors)}\n\nfailed requests:\n${list(seen.failed)}\n\n${thrown}\n`);
    record(app, proof, "drive", path.basename(file), !thrown);
  }
  console.log(proof.folder);
  for (const e of seen.errors) console.log(`console: ${e}`);
  for (const f of seen.failed) console.log(`request: ${f}`);
  console.log(thrown ? `NOT OK\n${thrown}` : "ok: the script finished");
  return !thrown;
}
