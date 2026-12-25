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
2. **The verify skill**, `.claude/skills/verify/SKILL.md`. This matters more than everything else here: a crew that can't use the app can only guess. It needs one command each to
   - start a private copy: own ports, own database with example data, stand-ins for outside services, no real keys
   - tell whether that copy is healthy
   - open a page signed in, take a picture and collect errors
   - run a script or an end-to-end test against it
   - stop exactly what it started
   Two copies must be able to run side by side. Each try is noted in the file named by `proofs`: `{tree, ok, command, target, time}`, with `tree` from `owlcrew tree`.
   Beside it, a map of features: for each, what it is, how a person gets there, how to drive it, what proves that it works, what trips you up.
3. **Prove it.** Run `owlcrew check`. Start the copy, use one feature, stop it, and see that nothing is left running. Put a bug in on purpose: does a check or the feature's test see it? Take it out.
4. Commit on a branch and show the owner the risks and gates you found. Those lists are theirs to correct.
