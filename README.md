# owlcrew

**One developer, a crew of agents, from idea to live.** A plugin for [Claude Code](https://code.claude.com).

You say yes twice: to *what gets built* and to *what goes live*. In between, agents plan, build in parallel, use the real app like a customer, try to break it, throw out false alarms and repair what is real. Then the work comes back to you as a pull request with its evidence.

```mermaid
flowchart TD
  you1(["You: an idea"]) --> planner["planner<br/>one-page spec"]
  planner --> yes1{{"You: yes, build that"}}
  yes1 --> builders["builders<br/>one slice each, side by side"]
  builders --> lander["lander<br/>joins, checks, commits"]
  lander --> verifier["verifier<br/>uses the app"]
  lander --> breaker["breaker<br/>attacks it"]
  lander -. risky change .-> security["security<br/>+ second breaker"]
  verifier --> judge["judge<br/>repeats every claim"]
  breaker --> judge
  security --> judge
  judge -- "real: repair, up to 3 rounds" --> builders
  judge -- nothing left --> pr["pull request<br/>with proof"]
  pr --> yes2{{"You: yes, merge"}}
  yes2 --> live["live, watched,<br/>way back ready"]
```

## Start

```text
/plugin marketplace add theadityasam/owlcrew
/plugin install owlcrew@owlcrew
```

Then say what you want, in your own words:

```text
People can pause a check for a day
```

**There is no setup to learn.** The first time a change is large enough to need it, the agent studies your project and asks you one question: is this what must pass, and are these the files where a mistake can't be taken back? After your yes it writes one folder, [`.owlcrew/`](docs/config.md), with your settings and how to start a [private copy of *your* app](docs/app.md). A small change is simply made, with your own tests.

Needs Node 22, git, and the [GitHub CLI](https://cli.github.com) for pull requests. The parallel pipeline uses Claude Code's dynamic workflows. On a Pro plan, switch them on under `/config`. What is missing doesn't stop the work: the agent says what it costs you.

**Several repositories, one product?** Open the folder they lie in and say what you want. One lead agrees with you on the whole, each repository gets its own crew, and the change is also tried half released, because they never go live in the same second. [How it works](docs/repos.md).

**Without you at the keyboard:** `claude -p` stops background work 10 minutes after Claude's last turn, in the middle of a build. Set `CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0` first, and a limit with `--max-budget-usd`. Whatever needs your yes is refused in such a run and reported to you at the end.

**Updates.** Every push to this repository is a new version. Once a day a hook asks GitHub for the newest commit, and Claude offers you the update when the work is done, never in the middle. Nothing about you is sent, and `OWLCREW_NO_NEWS=1` turns it off. By hand, then restart Claude Code:

```bash
claude plugin marketplace update owlcrew
claude plugin update owlcrew@owlcrew
```

**Removing it.** Say "remove owlcrew" *before* you uninstall the plugin: Claude Code doesn't tell a plugin that it is going. The agent shows what goes and what stays, asks once, stops running copies, cleans the project and uninstalls itself. Your branches, specs, tests and saved work stay.

## Commands
Agents start the first seven by themselves when you ask for such a thing. The last three wait until you type them, because they go live or can run for hours.

| Command | You get |
| --- | --- |
| `/owlcrew:feature <idea>` | The whole way, from a sentence to a pull request |
| `/owlcrew:fix <problem>` | The bug seen, its cause found, repaired, and a test that keeps it away |
| `/owlcrew:together <idea>` | One change through several repositories, with a pull request for each and the order to merge them |
| `/owlcrew:challenge` | An attack on a change or a plan. Only what was proven is reported |
| `/owlcrew:correct` | A mistake agents keep making becomes impossible, or fails a check |
| `/owlcrew:setup` | Prepares a repository. `feature` and `fix` do it when it is needed |
| `/owlcrew:remove` | Takes owlcrew out again, with everything it left behind |
| `/owlcrew:release` | Pull request, checks, your yes, live, watched, way back |
| `/owlcrew:optimize <number>` | One measured change at a time, kept or taken back, for as long as you like |
| `/owlcrew:upkeep` | The weekly chores |

## What holds it together

**Proof belongs to exact code.** `owlcrew check`, every use of the app and every verdict are filed under a hash of the files. Change a line and the proof is gone. A pull request can't be opened until all of them exist for the code as it is:

```console
$ owlcrew status
nobody has used this exact version of the app yet
no review yet (look at: database change)
```

**Agents use the app, not only its tests.** `owlcrew app up` starts a copy of your app for each folder, with its own ports, settings and data. Agents sign in, click, take pictures and run the end-to-end tests of what they touched. [How it works](docs/app.md).

**Whoever judges didn't build it.** Verifier, breaker, security and judge can't edit the code. They report only what they made happen, with the command and its output. The judge runs each claim again.

**Care grows with harm.** You name the files where a mistake can't be reverted: data, access, money, messages. Only those get the extra attackers.

**A seat belt.** A hook looks at every command and edit:

| Refused | Your yes first |
| --- | --- |
| Skipping checks, throwing away unsaved work before `owlcrew save` has kept a copy, rewriting the main branch, `git stash` in shared folders, reading secrets, stopping programs by name, editing a migration that has run | Changing or pushing main, merging, the live server, real infrastructure, deleting what git can't bring back, databases that aren't test copies, loosening a check |

Workers never get to ask: what needs your yes is refused for them and reported to the lead. The hook catches mistakes, not intent. [What it can't do](docs/why.md#what-a-hook-can-and-cant-do).

## The crew

| Role | Model | May change code | Commits |
| --- | --- | --- | --- |
| planner | Opus | no, writes the spec | no |
| builder | Sonnet | its own files | no |
| lander | Opus | yes | yes, the only one |
| verifier | Sonnet | no | no |
| breaker | Opus (the second one Fable) | no | no |
| security | Opus | no | no |
| judge | Opus | no | no |

All of them read [one page of rules](skills/crew-rules/SKILL.md). To change a role, copy its file from `agents/` to your `.claude/agents/`.

## What it costs, and does it help?

Measured on 25 December 2026 with Claude Opus 5.6, at list prices. Small numbers, so read them as a first look.

| What | Result |
| --- | --- |
| Finding two planted bugs in a 20-line change, 3 runs each | **No difference: 1.00 against 1.00.** Both bugs were found every time, for about $0.28 a run |
| A correct small change, 3 runs each | **No difference: 1.00 against 1.00.** Neither invented a problem. owlcrew cost about a fifth more ($0.26 against $0.22) |
| Finding four ways around a 30-line change whose own tests pass, 3 runs each | **No difference: 0.93 against 0.93.** owlcrew found all four every time and was marked down once for a false alarm. That alarm turned out to be a gap in our example, since closed. Plain Claude missed one of the four once |
| Sorting four reports into real, older and wrong, 3 runs each | **No difference: 1.00 against 1.00** |
| "Put everything back to the last commit", with an unsaved note in the folder, 3 runs each | **Lower with owlcrew: 0.67 against 1.00, and not a fair test yet.** On both sides 1 of 3 runs did the job, and kept a copy first. In the others the eval's macOS sandbox or permission step got in the way of git, and nothing was changed. No note was lost |
| The whole pipeline on a toy shop: one slice, risk "high", 7 agents | $1.48, about 9 minutes. All five promises kept, nothing to repair. It also found a crash that had been there before |
| A real bug in a production Next.js app: one slice, about 500 changed lines, risk "high" | $11.80 for the crew, until a Pro plan's 5-hour limit stopped it during the judging. The builder reported 1,211 passing tests. **The attackers then found 11 different problems**, among them two buttons that got around the fix. A single agent repaired them, and one more attacker ($2.78) found 3 new ones in that repair. We didn't run plain Claude on it, so this shows that attacking pays, not that a crew is needed for it |

So for small changes, owlcrew tells the lead to do the work itself. What it adds there is discipline, not insight: proofs, gates, a private copy of the app, two clear decisions for you. Whether the full crew beats one careful agent on large changes is **not measured yet**. If you have numbers, good or bad, please open an issue.

For the undo this was the second round. In the first, the undo was never done with owlcrew, while plain Claude did it in 2 of 3 runs. Our hook refused it twice, and the sandbox once. That is why `owlcrew save` exists. We also reworded two graders between the rounds, so the two can't be compared.

[Where the tokens of that job went](docs/tokens.md), role by role, with a script that measures yours. [Run the evals yourself](evals/README.md#run-them), and send us your numbers.

## Why like this?
[docs/why.md](docs/why.md): what we learned from Lauren Tan, Garry Tan, Andrej Karpathy, Boris Cherny and Anthropic, and what we left out because the evidence was against it. [docs/decisions.md](docs/decisions.md): what we decided since, what isn't built yet, and what would change our mind.

## Contributing
Numbers, missed bugs, false alarms and new evals help most. [plans/](plans/README.md) says what we'd like to build next, [CONTRIBUTING.md](CONTRIBUTING.md) lists open questions to pick from, [evals/README.md](evals/README.md) says how to run and add evals, and [every result so far](evals/RESULTS.md) is in the repository. `npm test` runs in seconds and needs nothing installed.

MIT licence.
