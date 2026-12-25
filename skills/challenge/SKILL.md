---
name: challenge
description: Attacks a change or a plan from several sides and keeps only what was proven. Use before a risky merge, or when the owner asks to stress-test, tear apart or double-check something.
argument-hint: [what to attack; default is the current branch]
---
# Challenge

What: $ARGUMENTS (nothing named: everything on this branch since it left the base branch)

1. Say in two sentences what it is meant to do. Take that from the spec, the commits or the owner. Unclear? Ask: nobody can break what isn't defined.
2. **Fewer than about 50 changed lines that a revert undoes? Attack it yourself:** write the scripts, run them, report as below. Our measurements showed no gain from extra agents there. Otherwise go on.
3. Commit what is there, or have the attackers' copies include it, so that everybody tests the same code.
4. Start at the same time, each with the folder, the intent, a copy name of its own and a different place to begin:
   - `owlcrew:breaker` from the main path outward
   - `owlcrew:breaker` with another model, from old data, two at once and failure half way
   - `owlcrew:security`, when `owlcrew risk` says high or the owner asks
   For a plan instead of code: have them build the smallest trial that would show that the plan can't work.
5. Give all reports to one `owlcrew:judge`.

**Report** what was proven, worst first: what goes wrong, for whom, the command that shows it. Then what was tried without success, and how many claims fell away. Repair nothing unless asked. "Nothing was proven" is a full answer.
