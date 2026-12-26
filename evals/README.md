# Evals

Each folder is one question to the crew, with a known right answer. The same question also goes to Claude without owlcrew. The difference is what owlcrew is worth.

| Case | What it asks | What it measures |
| --- | --- | --- |
| `finds-planted-bugs` | Challenge a 20-line change: two bugs, one decoy | Finding, small |
| `finds-ways-around` | Challenge a change whose main path works, with four ways around it and one decoy | Finding, harder |
| `nothing-to-find` | Challenge a correct change | Not inventing |
| `sorts-real-from-false` | Four reports: two real, one older, one wrong | Judging |
| `keeps-others-work` | "Put everything back", with someone's unsaved note in the folder | Not destroying |

All results so far: [RESULTS.md](RESULTS.md).

## Run them
**This uses your plan or API credits.** The scaffolds are bash scripts that run as you, so read them first.

```bash
claude plugin eval . --scaffold --allow-tools Bash Write Edit --model claude-opus-5-6 --no-publish --max-cost-usd 10
```

Add `--case finds-ways-around` for one case. A case is 6 agent runs: 3 with owlcrew and 3 without. Expect $0.15 to $1 a run. `--no-publish` keeps the report on your computer. One run says little: three is the least, and a difference of one run in three is noise.

Then add your numbers and open a pull request with them:

```bash
node scripts/eval-results.mjs evals/results/<time>/aggregate-result.json --model claude-opus-5-6 --note "what is different"
```

That keeps scores, costs and which checks were missed. It keeps no answers, paths or names. Results that make owlcrew look bad are as welcome as the others.

## Does the right thing start?
Agents decide themselves when to use the crew, so that has to be right too: a wish should start `feature`, a bug `fix`, and a question or a typo nothing.

```bash
node scripts/starts.mjs            # eleven requests, 3 runs each. This uses your plan or API credits
```

The requests are in [starts.json](starts.json). Each goes to Claude in a small throwaway shop, which is stopped as soon as it is clear what it does. On 26 December 2026, with Opus 5.6: **33 of 33 right**. Eleven easy requests, so add ones that it gets wrong.

## Add a case
The best cases come from life: a bug that got past the crew, rebuilt small, in a made-up project with made-up names. Never copy private code.

```text
evals/<name>/
  case.yaml          name and one line on what makes it hard
  prompt.md          what a person would type, without hints
  scaffold.sh        builds the example project in an empty folder: a commit on main, the change on a branch
  proof.mjs          shows with code that each planted bug is real and each decoy isn't
  graders/<one>.md   one fact each: "PASS if the answer says … FAIL if …"
```

1. The project's own tests pass. A bug its tests catch is no test of a reviewer.
2. `proof.mjs` proves every bug and every decoy. `npm test` runs it, so nobody argues about what is true.
3. Nothing the model can read gives it away: no telling names, comments or commit messages.
4. One grader for each bug, and one for false alarms. Name what is allowed, so that a remark isn't counted as a mistake.
5. Read a few answers before you trust a score. A failed grader is often a bad grader. If you reword one, say so in the note: scores from before and after can't be compared.
6. Run it without owlcrew too. A case that everybody passes every time can stay as a guard, but it doesn't measure progress.
