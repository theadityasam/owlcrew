---
name: optimize
description: Improves one number (page weight, response time, cost, test time) by trying ideas one at a time and keeping only what measurably helps. Can run for hours alone.
argument-hint: <what should get better, the target, a limit on tries or time>
disable-model-invocation: true
---
# Optimize

Wanted: $ARGUMENTS

One change, one measurement, keep it or take it back.

**1. The number.** Pick one that a person would feel, measured by one command that prints it. Look for the project's own measure command first. Say which way is better, the target, and the fewest and the most tries. Not given? Propose them, and say so.

**2. The ruler.** Measure the start five times. A difference smaller than the usual spread is not a difference. Make sure the ruler moves when it should: slow the thing down on purpose and see it. Then it is frozen: from here on, the measuring script, its data and the checks are not edited. Improving the ruler means starting again.

**3. The log.** `docs/work/optimize-<name>/log.tsv`, not committed until the end: try, idea, why it should help, before, after, checks, kept or not. Read it before each try.

**4. The loop,** in a folder of its own (`owlcrew copy new optimize-<name>`):
- Find where the number comes from before guessing. Take the largest part first, and the order: don't do it, do it less, do it later, do it once, do it faster.
- Make one change. Measure. Run the project's checks.
- Better by more than the spread, and all checks pass: commit it. Otherwise take it back completely, and log it all the same.
- Same number with less code is a win. A small win with ugly code is not.
- Four misses in a row: stop polishing, look at the whole again, try something of another kind.

Several ideas that don't touch each other can go to `owlcrew:builder` agents in their own copies. But measure one after the other: two measurements at once disturb each other.

**5. Stop** when the target is met and the fewest tries are done, when the limit is reached, or when what is left isn't worth its cost. Never move the target.

Then `owlcrew:breaker` on the sum of the changes, and `${CLAUDE_PLUGIN_ROOT}/skills/release/SKILL.md`. If the project keeps budgets, propose lowering the limit so that the win stays.

**Tell the owner:** from what to what, what helped, what didn't, what you would try next.
