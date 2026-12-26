# Does it help?

**State:** open to anyone. No other plan has to come first.

## Why
We don't know whether a crew beats one careful agent. Plain Claude passes nearly every check we have, so [our evals](../evals/RESULTS.md) can show harm but not gain. The one large job had no comparison.

## What people see
A table in the README that answers it, whichever way it goes.

## Not in this
- Evals built so that owlcrew wins. A case is chosen because it is hard and true to life.
- Comparing model makers.

## Part 1: harder cases
Each got past a builder whose own tests were green. Rebuild one small, with made-up names, as [described here](../evals/README.md#add-a-case).

| Case | The trap |
| --- | --- |
| The other door | A rule guards the main button. A second button still does the old thing |
| Two at once | Each step is right alone. Together one of them fails |
| Half finished | The rule misses records that are still being made, or that failed the first time |
| A page that isn't true | The change works, and another page still shows the old state |

A case is useful when plain Claude misses the bug in at least one run of three. If it never does, make it harder or keep it only as a guard.

## Part 2: a large example
A made-up app and a change of about 500 lines across many files, with 8 to 12 known bugs of different kinds and three decoys. `proof.mjs` proves each one.

## Part 3: the comparison
The same change, three ways, at least 3 runs each:
1. plain Claude
2. plain Claude, then one fresh attacker
3. builder, verifier and one breaker

Count the known bugs found, the false alarms and the cost. Set a spending limit first.

## Done means
- At least three cases that plain Claude doesn't always pass, merged, with results.
- The large example with its proofs, so that anyone can repeat the comparison.
- All numbers in `evals/history.jsonl`, and the README's "does it help?" rewritten to match.
- If one careful agent does as well: owlcrew uses fewer agents by default, and says why.

## Could go wrong
- **Bugs we planted aren't like real ones.** So take them from real jobs, and say where a kind comes from without naming the project.
- **It costs money.** Parts 1 and 2 can be written and proven without a model. Only the runs cost.

## Open questions
- Who checks the graders? *Our pick: someone other than the author reads three answers for each new grader.*
