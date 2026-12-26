---
name: fix
description: Finds the cause of a bug, proves it, repairs it and makes sure it can't come back. Use when the owner says that something in the app is broken, wrong or failing for people and wants it repaired. Not for typos and wording, not for a question about why something is the way it is, and not for a mistake you made a moment ago.
argument-hint: <what goes wrong>
---
# Fix

The problem: $ARGUMENTS

**First** `owlcrew doctor`. If setup is missing and people aren't being hurt right now, run the `owlcrew:setup` skill in the fix's folder. If they are, or the repair is a few lines, repair first with the project's own tests and offer the setup at the end.

1. **See it.** In a folder of its own (`owlcrew copy new fix-<name>`), make it happen with the verify skill or a test. Can't? Collect what the reporter saw (logs, run, time) and say what is missing. Don't repair what you haven't seen.
2. **Is it hurting people now?** If the last release caused it, going back is usually faster than going forward: see "Going back" in `${CLAUDE_PLUGIN_ROOT}/skills/release/SKILL.md` and put that to the owner first.
3. **Find where it first goes wrong,** not where it shows. Follow the wrong value back. Write down one cause and the test that would disprove it, run it, and only then believe it. For a hard one, give two or three `owlcrew:breaker` agents different suspicions at the same time.
4. **Keep the failure as a test** that is red now.
5. **Repair the cause.** Then look for the same mistake elsewhere: `git grep` the pattern.
6. **Prove it.** `owlcrew check`, repeat step 1 in the app, one `owlcrew:breaker` on the repair, `owlcrew review`.
7. Follow the same page up to the pull request. If this kind of mistake has happened before, the `owlcrew:correct` skill.

**Tell the owner:** the cause in a sentence, who met it and since when, the proof that it is gone, other places that had it.
