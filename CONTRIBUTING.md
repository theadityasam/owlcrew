# Contributing

The most useful things you can bring are **evidence**: a number, a missed bug, a false alarm, a new eval. We don't know yet whether a crew beats one careful agent on large changes. Help us find out, either way.

| You have | Do this |
| --- | --- |
| Claude Code and some usage to spare | [Run the evals](evals/README.md#run-them) and send your row, good or bad |
| A real bug the crew missed, or a problem it made up | Open a "Missed or made up" issue, or turn it into [an eval](evals/README.md#add-a-case) |
| A better prompt for a role or command | Change it, run the evals before and after, and show both |
| A command the guard should stop, or stops wrongly | Add the line to `test/guard.test.mjs` with what should happen, then fix `hooks/guard.mjs` |
| A project where it worked or failed | Tell us: size of the change, cost, what was found, what slipped through |

## Set up
Node 22 and git. There is nothing to install.

```bash
git clone https://github.com/theadityasam/owlcrew && cd owlcrew
npm test                        # seconds, no model, no cost
claude plugin validate .
claude --plugin-dir .           # try your copy in any project
```

## Where things are
| Folder | What it holds |
| --- | --- |
| `agents/` | The seven roles. One short page each |
| `skills/` | The commands people type, and `crew-rules`, which every role reads |
| `workflows/build.js` | The pipeline: build, land, prove, repair |
| `hooks/`, `lib/`, `bin/` | The guard, the proofs, the `owlcrew` command. Plain Node, no packages |
| `evals/` | Accuracy: example projects with known bugs, and [every result so far](evals/RESULTS.md) |
| `docs/why.md` | Why it is built this way, and what was left out |

## What we ask of a change
- **A prompt change needs numbers.** Same model, at least 3 runs, before and after, for the evals it could affect. Prompts that sound better often aren't. "No difference, but shorter" is a good reason too.
- **A code change needs a test** that fails without it.
- **Removing is welcome.** A role, rule or sentence that measures no gain can go.
- **Say who wrote it.** Work by agents is fine. You have read it and you stand behind it.
- One change per pull request. No new packages without a very good reason.

## Open questions
Good places to start. Take one by saying so in an issue.
1. **Harder cases.** Claude without owlcrew passes nearly every check we have, so these evals can show harm but not gain. We need cases that it fails.
2. **Large changes.** An eval with several hundred changed lines across many files, where a single agent loses track.
3. **The judge.** More cases like `sorts-real-from-false`: older faults, reports that are half right, two reports with one cause.
4. **The planner.** No eval yet. Which "done means" statements would have prevented a known bug?
5. **Other models.** All numbers so far are from Opus 5.6. Is a cheaper verifier or breaker as good?
6. **Cost.** Which seat can go without missing more?
7. **Fair undo.** `keeps-others-work` is disturbed by the sandbox on macOS. Does it behave on Linux?
8. **Other languages.** Every example project is JavaScript.
