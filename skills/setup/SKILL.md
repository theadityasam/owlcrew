---
name: setup
description: Prepares a repository for owlcrew - finds its checks and risks, writes the folder .owlcrew with its settings and the description of a private copy of the app, and proves both. Other owlcrew skills run it when `owlcrew doctor` says that setup is missing. Not for setting up anything else.
---
# Setup

The owner shouldn't have to know that this exists. They get one question, and everything else is yours to find out.

`owlcrew doctor` says what is missing. If the setup waits on another branch, take that commit over as it says and stop here.

## 1. Look, and write nothing yet
Read the README, CI, package files, migrations and the main folders of the code. Run each check once. Find out how the app starts and what it needs. `${CLAUDE_PLUGIN_ROOT}/docs/config.md` explains every setting, `${CLAUDE_PLUGIN_ROOT}/docs/app.md` the private copy.

## 2. Ask once
In under 20 lines, in plain words:
- what counts as passing: the checks you found
- **where a mistake can't be taken back**, with the files: migrations, sign-in, permissions, encryption, deletion, payments, messages to people, what goes to other services, deployment. Unsure about one? Put it in and say so
- how agents will start a private copy, and which outside services get a stand-in
- what is missing on this computer and what that costs, from the notes of `owlcrew doctor`
- what is added to the repository: the folder `.owlcrew/` and one small file in `.claude/skills/verify/`

End with one question: is this right, and shall I set it up? Then wait. Don't mix it with questions about the work itself.

**No?** Then do what they asked for without owlcrew's proofs, say that once, and don't ask again in this session.

## 3. Write
In the folder of the work it is for (`owlcrew copy new <name>`), or on a branch of its own if there is none. Everything goes into one folder, `.owlcrew/`:

**`config.json`**
- `check`: the commands for types, lint and tests that CI runs. They run at the same time, so they mustn't share a port, a folder or a database.
- `app`: files whose change people can notice. `docs`: text that no test or build reads.
- `risks`: the list the owner has seen.
- `gates`: files that define "good": CI, lint and test settings, budgets, architecture tests.
- `history`: migrations. `production`: the live hosts. `repository`: where it may be pushed.

**The private copy.** This matters more than everything else here: a crew that can't use the app can only guess.
- `app.mjs`: the services and how to know that they are ready, every setting, the data, how a person signs in, how to run one end-to-end test. No real key and no real outside service: made-up values and stand-ins. The database name must contain the copy's id and match `testDatabases`.
- Does it call another repository of the same product? Take the address from `c.others`, with a stand-in for when it is alone (`${CLAUDE_PLUGIN_ROOT}/docs/repos.md`).
- `features.json` and `features/<id>.md` for each feature people use. A few true ones are better than many guessed ones.

**`README.md`**, for agents and people, under 40 lines: what is special about using this app, what counts as proof here, and at the end this paragraph: "This folder belongs to [owlcrew](https://github.com/theadityasam/owlcrew), a crew of AI agents. `state/` holds proofs and private copies, git ignores it. To take owlcrew out of the project, ask your agent to remove it, *before* you uninstall the plugin. If it is uninstalled already: delete this folder, `.claude/skills/verify/`, and the owlcrew lines in `.claude/settings.json`."

**`.claude/skills/verify/SKILL.md`**, the only file outside, so that Claude Code finds the way: a name, a description, and "Read `.owlcrew/README.md` and follow it. `owlcrew app` starts and uses the private copy."

Is there a tool that does this already? Keep it and name its file under `proofs` in config.json instead of writing `app.mjs`. Nothing that can be started, such as a library? Leave out what is about the copy.

## 4. Prove it
`owlcrew doctor` has nothing left to do, and `owlcrew check` passes. `owlcrew app up`, look at one page and open the picture, run one feature, `owlcrew app down`, and see that nothing is left running. Put a bug in on purpose: does a check or the feature's test see it? Take it out.

A check that failed before you came is not yours to hide. Say so, and leave it in.

## 5. Keep it
Commit it alone, as the first commit: "Set up owlcrew". From then on the guard asks before anyone changes these files. Go straight back to the work that led here. In your next message to the owner, one line: it is set up, and anything that turned out different from what they said yes to.
