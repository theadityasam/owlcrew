---
name: correct
description: Finds mistakes that agents keep making in this repository and makes each one impossible, or at least impossible to miss. Use after a correction from the owner, a revert, or a finding that has come up before.
argument-hint: [a mistake; default is to search recent history]
---
# Correct

The mistake: $ARGUMENTS

A rule that nothing enforces will be broken by the next agent, which has seen one file and copies its neighbour. So a correction ends in the code, not in a longer instruction.

1. **Collect.** Nothing named? Read the last weeks of commits (look for "fix", "revert", "again"), the logs in `docs/work/*/log.md`, review comments and the project's CLAUDE.md. Sort them into kinds. One case is an accident, two are a kind.
2. **For each kind, take the highest step that works:**
   1. *Can't be written.* One owner for each piece of state, one way to do each thing. Remove the old way and every example of it: the next agent copies what it finds.
   2. *Doesn't compile.* A type that has no room for the wrong value.
   3. *Is caught at once.* A lint rule whose message names the function or file to use instead. Existing cases are listed by name, so only new ones fail.
   4. *Is caught before release.* A test, a budget, a check in CI.
   5. *Is written down.* Only for judgment. One line in CLAUDE.md, and remove a line that a check has made useless.
3. **Prove it.** Put the real old mistake back: the new check must fail, with a message that would have helped you. Take it out again: all is well.
4. Checks are gates, so the owner agrees to them. Show each: the mistake, how often, the step chosen, the message it prints. Then `${CLAUDE_PLUGIN_ROOT}/skills/release/SKILL.md`.

A finding about owlcrew's own instructions goes the same way: change the smallest thing, run its evals before and after, and keep it only if they got better.
