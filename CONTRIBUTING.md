# Contributing

The most useful things you can bring are **evidence**: a number, a missed bug, a false alarm, a new eval. We don't know yet whether a crew beats one careful agent on large changes. Help us find out, either way.

| You have | Do this |
| --- | --- |
| Claude Code and some usage to spare | [Run the evals](evals/README.md#run-them) and send your row, good or bad |
| A real bug the crew missed, or a problem it made up | Open a "Missed or made up" issue, or turn it into [an eval](evals/README.md#add-a-case) |
| A better prompt for a role or command | Change it, run the evals before and after, and show both |
| A command the guard should stop, or stops wrongly | Add the line to `test/guard.test.mjs` with what should happen, then fix `hooks/guard.mjs` |
| A project where it worked or failed | Tell us: size of the change, what was found, what slipped through, and the table from [`scripts/tokens.mjs`](docs/tokens.md) |

## Set up
Node 22 and git. There is nothing to install.

```bash
git clone https://github.com/theadityasam/owlcrew && cd owlcrew
npm test                        # seconds, no model, no cost
claude plugin validate .
claude --plugin-dir .           # try your copy in any project
```

Want to build something? [plans/](plans/README.md) has one page for each thing we'd like next.

## Where things are
| Folder | What it holds |
| --- | --- |
| `agents/` | The seven roles. One short page each |
| `skills/` | The commands people type, and `crew-rules`, which every role reads |
| `workflows/build.js` | The pipeline: build, land, prove, repair |
| `hooks/`, `lib/`, `bin/` | The guard, the proofs, the `owlcrew` command. Plain Node, no packages |
| `lib/app/` | `owlcrew app`: the private copy that agents use |
| `evals/` | Accuracy: example projects with known bugs, and [every result so far](evals/RESULTS.md) |
| `docs/why.md` | Why it is built this way, and what was left out |
| `docs/decisions.md` | What was decided since, and what would prove it wrong |
| `plans/` | What we'd like to build next |
| `docs/tokens.md` | What a real job cost, role by role |

## What we ask of a change
- **A prompt change needs numbers.** Same model, at least 3 runs, before and after, for the evals it could affect. Prompts that sound better often aren't. "No difference, but shorter" is a good reason too.
- **A code change needs a test** that fails without it.
- **Removing is welcome.** A role, rule or sentence that measures no gain can go.
- **Say who wrote it.** Work by agents is fine. You have read it and you stand behind it.
- **No version numbers.** Each commit is a version. A fixed number would keep updates from everybody.
- One change per pull request. No new packages without a very good reason.

## Open questions
Good places to start. Take one by saying so in an issue.
1. **Harder cases.** Claude without owlcrew passes nearly every check we have, so these evals can show harm but not gain. We need cases that it fails.
2. **Large changes.** An eval with several hundred changed lines across many files, where a single agent loses track. [Decision 4](docs/decisions.md#4-fewer-attackers-open) waits for it.
3. **The judge.** More cases like `sorts-real-from-false`: older faults, reports that are half right, two reports with one cause.
4. **The planner.** No eval yet. Which "done means" statements would have prevented a known bug?
5. **Other models.** All numbers so far are from Opus 5.6. Is a cheaper verifier or breaker as good?
6. **Cost.** Which seat can go without missing more? In [one job](docs/tokens.md#what-each-attacker-found) two of four attackers found everything. Does that hold in yours?
7. **Fair undo.** `keeps-others-work` is disturbed by the sandbox on macOS. Does it behave on Linux?
8. **Other languages.** Every example project is JavaScript.
9. **The shared brief.** Do attackers find as much when a script hands them the diff and its callers, and for less? [Decision 1](docs/decisions.md#1-agents-share-facts-never-opinions).

### Ideas for harder cases
Each of these got past a builder whose own tests were green. Rebuild one small, with made-up names:
- **The other door.** A rule is added to the main button, and a second button or a background job still does the old thing.
- **Two at once.** Each step is right alone. Together, two requests wait for each other and one of them fails.
- **Half finished.** The rule holds for finished records and misses the ones still being made, or that failed the first time.
- **A page that isn't true.** The change works, but another page still tells the customer the old state.
