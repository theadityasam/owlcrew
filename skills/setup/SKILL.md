---
name: setup
description: Prepares a repository for owlcrew - finds its checks, risks and gates, writes owlcrew.json and a verify skill, and proves both work.
disable-model-invocation: true
---
# Setup

Learn the repository first, ask only what it can't tell you. `docs/config.md` in the plugin (`${CLAUDE_PLUGIN_ROOT}/docs/config.md`) explains every setting.

1. **owlcrew.json** at the top of the repository.
   - `check`: the commands for types, lint and tests that CI runs. Run each once. They run at the same time, so they mustn't share a port, a folder or a database.
   - `app`: files whose change people can notice. `docs`: text that no test or build reads.
   - `risks`: harm that a revert doesn't undo. Go through the code for: migrations, sign-in, permissions, encryption, deletion, payments, messages to people, what is sent to other services, deployment.
   - `gates`: files that define "good": CI, lint and test settings, budgets, architecture tests.
   - `history`: migrations. `production`: the live hosts. `repository`: where it may be pushed.
   - Add the state folder to `.gitignore`.
2. **The private copy**, `.claude/skills/verify/`. This matters more than everything else here: a crew that can't use the app can only guess. `owlcrew app` does the work. Read `${CLAUDE_PLUGIN_ROOT}/docs/app.md`, then write
   - `app.mjs`: the services and how to know that they are ready, every setting, the data, how a person signs in, how to run one end-to-end test. No real key and no real outside service: give it made-up values and stand-ins. The database name must contain the copy's id and match `testDatabases`.
   - `features.json` and a page for each feature.
   - `SKILL.md`: short. Name and description, that `owlcrew app` is the way, what is special about this app, and what counts as proof here.
   If the project already has a tool that does this, keep it and name its file under `proofs` in owlcrew.json instead.
3. **Prove it.** Run `owlcrew check`. `owlcrew app up`, look at one page and open the picture, run one feature, `owlcrew app down`, and see that nothing is left running. Do it in two folders at once. Put a bug in on purpose: does a check or the feature's test see it? Take it out.
4. Commit on a branch and show the owner the risks and gates you found. Those lists are theirs to correct.
