# One product in several repositories

An API here, a website there, a worker somewhere else. Each repository keeps its own `.owlcrew/`, with its rules, checks and way to start. The folder they lie in gets one small file that says how they belong together, `.owlcrew/repos.json`:

```json
{
  "api": { "path": "api" },
  "web": { "path": "web", "uses": ["api"] },
  "admin": { "path": "admin", "uses": ["api"] }
}
```

`uses` means: can't work without it. From that owlcrew knows who starts first, who has to be tried again when one of them changes, and in which order a change goes live. The folder needs no git of its own.

**You say what you want in that folder, or in one of the repositories.** The lead owl agrees with you on what will be built and writes down what the repositories send each other. Then each one gets its own crew at the same time. In the end the whole is used, attacked and judged.

## Why it isn't enough that the whole works
Repositories never go live in the same second. After the API is released, its new version answers the website of yesterday. If a field was renamed, the shop is down until the website follows, although every test of the finished whole was fine. So `owlcrew repos run` tries every step of the release:

```console
$ owlcrew repos run euro
== after api is released
  api         new   http://127.0.0.1:21100
  web         live  http://127.0.0.1:21934
price: running e2e/price.mjs ...
  NOT OK: 0 passed, 1 failed
NOT OK: after api is released

== after api, web are released
ok: after api, web are released
```

"Live" is a throwaway copy of the base branch as you have it on this computer, so pull first.

## Commands

| Command | What it does |
| --- | --- |
| `owlcrew repos` | Which there are, who uses whom, and what is missing |
| `owlcrew repos new <name> <repo ...>` | A branch and a folder of the same name in each of them |
| `owlcrew repos up <name>` | Starts all copies together. `--after api` starts them half released |
| `owlcrew repos run <name>` | Tries every step of the release, and files the proof under the exact code of all of them |
| `owlcrew repos status <name>` | What is still missing before the pull requests, or the order to release in |
| `owlcrew repos down <name>` | Stops everything. The proof is kept |

`owlcrew status` in one repository knows about it too: if others use what you changed, it asks for a try together, and the guard refuses the pull request without one.

## What each repository says for this
In `app.mjs`, `c.others` holds the copies it uses. It is empty when the repository is tried alone, so give it a stand-in then:

```js
// web/.owlcrew/app.mjs
env: (c) => ({ API_URL: c.others.api?.url.web ?? c.url.fakeApi, API_KEY: c.others.api?.key ?? "none" }),

// api/.owlcrew/app.mjs: what others need besides the address
share: (c) => ({ key: c.secret }),
```

In `features.json`, a feature that needs another repository names it. Its end-to-end tests then run whenever that one changes. If nobody names it, `repos run` fails, because nothing would show that the two work together:

```json
{ "id": "price", "name": "The price", "uses": ["api"], "paths": ["src/price/**"], "e2e": ["e2e/price.test.ts"], "doc": "features/price.md" }
```

## What it can't do
- Two repositories that use each other have no order to be released in, and are refused. List only who can't work without whom.
- It starts everything on one computer. Three services are fine, thirty aren't.
- Services in other hands get a stand-in, as in [app.md](app.md).
- A database that two repositories share belongs to one of them. That one makes it, and hands the address on with `share`.
