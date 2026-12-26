# Cheaper runs

**State:** proposed. Decisions [1 to 4](../docs/decisions.md). Needs a large example from [Does it help?](does-it-help.md) to measure with.

## Why
One real job cost $11.80, two thirds of it for checking. [Where it went](../docs/tokens.md): $1.31 was lost while agents waited for slow commands, and about $0.70 went to reading what another agent had read. Two of the four attackers found nothing that the others hadn't.

## What people see
The same result for less, and a line at the end that says what the job cost.

## Not in this
- A longer cache for everybody. In that job it would have cost about $1 more.
- Attackers that share the builder's view. Not being convinced is what they are for.
- Fewer checks. Only fewer agents that find the same thing.

## Steps
Each one alone, measured before the next.
1. **No long waits.** Slow commands run in the background, and the agent looks again within 5 minutes. `owlcrew check` and `owlcrew app run` can do that by themselves: start, say where the log is, and answer when asked.
2. **A brief from a script:** `owlcrew brief` writes the spec, the diff, the changed functions and the code that calls them into one file. Facts only.
3. **Narrower roles.** The verifier gets the spec and the running app. The judge gets the reports and their commands. Security comes only for access, private data and money.
4. **Fewer attackers,** if the comparison in *Does it help?* allows it.
5. **The price at the end:** `scripts/tokens.mjs` becomes `owlcrew cost`.

## Done means
- On the same large example with known bugs, 3 runs before and 3 after: as many bugs found, no more false alarms, a lower price. All three, or the step is taken back.
- No agent loses its saved context while waiting. `owlcrew cost` shows it.
- The numbers are in `docs/tokens.md`, also for the steps that didn't work.

## Could go wrong
- **Attackers trust the brief** and stop looking beyond it. So one planted bug must sit in code that the brief leaves out.
- **Small numbers.** Three runs show large differences only. A step that saves 5% can't be proven like this, so it has to be simpler as well.

## Open questions
- How to find callers in every language? *Our pick: text search for the changed names. Good enough, and nothing to install.*
