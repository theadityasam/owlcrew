---
name: upkeep
description: The chores that keep a codebase healthy, each small, proven and separate. Run weekly, by hand or on a schedule.
argument-hint: [one chore; default is what is most due]
disable-model-invocation: true
---
# Upkeep

Chore: $ARGUMENTS (nothing named: look at all, do the one to three that matter most)

| Chore | How to find out | Done when |
| --- | --- | --- |
| Unreliable tests | Run the suite five times; look at reruns in CI | The cause is fixed, not retried away |
| Slow checks | Times in `owlcrew check` and CI against last month | Faster, with the same tests |
| Dead code and packages | Exports, files and packages nobody uses | Removed, checks pass, the app was used |
| Known holes in packages | The package manager's audit | Smallest safe update, read its change notes |
| Heavier or slower pages | The project's budgets | `/owlcrew:optimize` for the worst |
| Bug hunt | `owlcrew:verifier` uses the whole app for an hour with odd input and bad order | Each real bug through `/owlcrew:fix` |
| Data kept too long | The project's list of data and limits against the database and the jobs | Every limit has a job that enforces it |
| Words that are no longer true | README, CLAUDE.md, help pages against the code | Corrected or removed |
| Repeated mistakes | `/owlcrew:correct` | A check exists |
| Restore | Restore the last backup into a test copy | It opened, and you noted how long it took |

Each chore is its own branch and pull request, small enough to read in five minutes. Nothing goes live without the owner. If nothing is due, say so in one line: looking and finding nothing is a result.

To run it by itself, the owner can put `/owlcrew:upkeep` on a schedule with Claude Code's `/schedule`. Don't set that up without being asked.
