# `owlcrew app`: a private copy of your app

Agents that can't use the app can only guess. `owlcrew app` starts a copy for the folder it is called in, with ports, settings and data of its own, and lets an agent use it like a customer. Several folders can each have one at the same time, and yours is never touched.

| Command | What it does |
| --- | --- |
| `owlcrew app up` | Starts the copy, or keeps the healthy one |
| `owlcrew app doctor` | Says whether it is worth using. Changes nothing |
| `owlcrew app look /cart` | Opens a page, takes a picture, collects errors. `--as <person>`, `--as visitor`, `--mobile`, `--dark` |
| `owlcrew app drive <script.mjs>` | Does steps no test covers. Takes the same options |
| `owlcrew app affected` | Which features do my changes touch? |
| `owlcrew app run cart` | The end-to-end tests of a feature, or of all touched ones with `--affected` |
| `owlcrew app map` | Is the map of features still true? `owlcrew check` asks this too |
| `owlcrew app restart <service>` | Stops and starts one service |
| `owlcrew app down` | Stops what it started and removes its data. The proof is kept |

Every `look`, `drive` and `run` is filed under the exact code it tried, which is what `owlcrew status` asks for. `look` and `drive` use the Playwright that your project has installed.

A `drive` script:

```js
export default async ({ page, web, url, shot, log }) => {
  await page.goto(`${web}/cart`);
  await page.getByRole("button", { name: "Pay" }).click();
  await shot("after-paying");
};
```

## What your project says about itself
Everything above comes with the plugin. Your project has one file, `.owlcrew/app.mjs`. `/owlcrew:setup` writes it:

```js
export default {
  services: {
    web: { ports: [3100, 3999], run: (c) => ["node", "server.mjs"], env: (c) => ({ PORT: String(c.ports.web) }), ready: "/health" },
    worker: { run: () => ["node", "worker.mjs"] },
  },
  env: (c) => ({ DATABASE_URL: `postgresql:///shop_verify_${c.id}`, SECRET: c.secret, NODE_OPTIONS: c.hideEnvFiles, MAIL: "none" }),
  prepare: (c) => { c.run("createdb", `shop_verify_${c.id}`); c.run("node", "scripts/seed.mjs"); },
  remove: (c) => { c.run("dropdb", "--if-exists", `shop_verify_${c.id}`); return "dropped the database"; },
  people: {
    owner: {
      loginPage: "/login",
      async signIn({ page }) { /* what a person does on the login page */ },
      signedIn: async ({ request }) => (await request.get("/account", { maxRedirects: 0 })).status() === 200,
    },
  },
  test: { files: "e2e/*.test.ts", command: (c, file, report) => ["npx", "vitest", "run", file, "--reporter=json", `--outputFile=${report}`], env: (c) => ({ WEB: c.url.web }) },
};
```

| Setting | What it is |
| --- | --- |
| `services` | In the order they start. `run` gives the program and its arguments, in any language. `ports` is the range to pick a free one from, for a service that listens. `ready` is a path that must answer, or a function. Pages are opened on `web`, or else on the first service with a port. `reloads: true` says that it picks up edits by itself, as a dev server does. All others are started again when the code has changed, so that a try never proves old code |
| `env` | **Every** setting of the copy. From your shell it gets only basics such as `PATH`, so a real key can't slip in |
| `prepare`, `remove` | Make the data before a start, and remove it. `remove` also runs before each `up`, so it must accept that there is nothing |
| `share` | What copies of [other repositories](repos.md) get to know besides the addresses: `(c) => ({ key: c.secret })` |
| `check` | More for `doctor`: `[{ ok, text }]` |
| `reserved` | Ports that belong to you |
| `people` | Who can sign in. The first one is used unless `--as` says otherwise |
| `browser` | Options for Playwright's `launch`. Without it: Playwright's own Chromium, or the installed Google Chrome if that was never downloaded |
| `dark` | `async (context) => {}`, if dark mode needs more than the browser's preference |
| `noise` | `[{ match: /…/, why: "…" }]`: known console errors to leave out |
| `info` | More lines for `up` to print |
| `test` | How to run one end-to-end file so that it writes a JSON report (Vitest, Jest or Playwright). `files` is the pattern of all of them. `blocked(file, source)` gives a reason if a file must not run against a copy |

Functions get `c`: `id` (different for each folder), `root`, `home` (a folder for the copy's files), `tmp`, `ports`, `url`, `secret` (new with every start), `others` (the copies of other repositories, see [repos.md](repos.md)), `run(...)`, `restart(service)`, and for `NODE_OPTIONS` `hideEnvFiles` and `preload(file)`.

This file runs as you, like any script in your project. It decides what counts as proof, so workers can't edit it.

## The map of features
`features.json` beside it ties files to features:

```json
[{ "id": "cart", "name": "The cart", "paths": ["src/cart/**"], "e2e": ["e2e/cart.test.ts"], "doc": "features/cart.md" }]
```

Each has a page with five parts: *What it is*, *How to get to it*, *How to drive it*, *What proves it works*, *Gotchas*. `uses` names [other repositories](repos.md) it needs. A path without files, a missing page or a test that no feature claims fails `owlcrew check`.

## What it can't do
- It runs on macOS and Linux. It isn't a sandbox: your programs can still reach the internet, so give them stand-ins for outside services.
- It was made for one web app with a worker and a live service. If yours doesn't fit, please open an issue.
