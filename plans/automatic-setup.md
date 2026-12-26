# Automatic setup

**State:** proposed

## Why
owlcrew is for agents, but a person still has to know its commands and run its setup. Six of its nine skills can only be started by typing their name.

## What people see
They open their project and write "people should be able to pause a check". The agent notices that owlcrew knows nothing about the project, studies it, shows one short list (checks, files where a mistake can't be reverted, how it starts the app) and asks for one yes. Then it does the work. The next time there is no setup.

## Not in this
- The yes to *what gets built* and *what goes live*. Those stay with the owner.
- Installing the plugin without being asked. An agent can run the install, a person agrees to it.
- Silent updates. A new prompt must not arrive in the middle of a job.

## Steps
1. **Setup starts by itself.** `feature` and `fix` run it when `owlcrew.json` is missing, instead of offering it and stopping.
2. **One question instead of several.** `owlcrew.json` and `app.mjs` are gates, so the guard asks for each edit. Setup prepares both, shows them together and gets one yes.
3. **Plain requests start the right skill.** Allow the agent to start `feature` and `fix` itself, with descriptions that also say when *not* to. A question or a typo must not start a crew. `release` and `optimize` stay typed: one goes live, the other can run for hours.
4. **It says when it is out of date.** A note at the start of a session, at most once a day, with the offer to update.
5. **It works without extras.** No workflows switched on, no GitHub CLI, no Playwright: say what is missing, what that costs, and carry on.

## Done means
- In a project without owlcrew files, one plain sentence leads to a finished setup with exactly one question before the plan.
- `owlcrew check` and `owlcrew app up` work afterwards, and nothing is left running.
- Ten everyday requests, five for the crew and five not, start the right thing. An eval shows it, 3 runs each.
- A second session asks nothing about setup.
- Someone who says no to the setup still gets their work done.

## Could go wrong
- **It starts too often** and burns the owner's plan. The size table in `feature` has to hold: small work gets no extra agents.
- **It guesses the risky files wrong.** That is why the list is shown. An unsure entry goes in, not out.

## Open questions
- Should setup get a pull request of its own, or be the first commit of the feature? *Our pick: its own commit, same branch.*
