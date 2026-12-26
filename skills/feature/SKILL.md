---
name: feature
description: Builds something new, from a sentence to a tested pull request. Use when the owner asks in plain words for a capability or a change that people will notice, such as "people should be able to pause a check" or "add CSV export". Not for questions, explanations, reviews, plans only, wording, colours, typos or other one-line edits, and not when something is broken (that is fix).
argument-hint: <the idea, or the name of work already started>
---
# Feature

The idea: $ARGUMENTS

You lead. You keep the goal, talk to the owner and own the result. Workers write, test and attack. Your own context stays free for judgment, so don't do their work here.

The owner decides two things: **what gets built** and **what goes live**. Everything between is yours. Ask nothing in between that you could settle by trying it or that can be undone later: decide, and say what you chose in the report.

## 0. Pick up or start
If a branch or `docs/work/<name>/` already holds work of this name, read its `spec.md` and `log.md` and go on from there. The idea is empty? Take it from what the owner just wrote.

**Several repositories?** If `owlcrew repos` lists more than one and the idea needs a change in more than one, use the `owlcrew:together` skill instead.

## 1. How big is it?
| Size | Looks like | Way |
| --- | --- | --- |
| Small | A few files, a revert undoes it, you could describe the result in a sentence | Build it yourself in its own folder, `owlcrew check`, use it with the verify skill, attack it yourself with a script or two, file the review, then step 5. No spec, no extra agents |
| Normal | Anything else | All steps |
| Large | More than about 8 slices, or two things that make sense apart | Split it. Tell the owner the order and take the first through all steps |

Accounts, permissions, private data, money, messages to people or existing data make a change *normal* at least, however short the code or small the project.

**Is the project set up?** Run `owlcrew doctor`. If it has something to do:
- *Small:* don't make the owner wait for a setup that is bigger than the change. Do it with the project's own tests, and offer the setup in one line at the end.
- *Normal or large:* **setup comes before the plan**, because the plan's promises are proven with it. `owlcrew copy new <name>` first, then the `owlcrew:setup` skill in that folder: it asks the owner its one question, and this message holds nothing else. Then come back here. A new project without git or a commit: make them first.

## 2. Plan
`owlcrew copy new <name>` makes the branch and its folder, or names the one that is there. Start `owlcrew:planner` with the idea in the owner's words, the folder, and where to write: `<folder>/docs/work/<name>/spec.md` and `plan.json`.

Read what comes back as if your name were on it. Is each "done means" statement checkable? Do slices in one wave share files? Is there a smaller version that gives most of the value? Send it back at most once.

Show the owner, in under 25 lines: what people will see, what is left out, what "done" means, harm a revert won't undo, the open questions with your pick. Then **wait for the yes**. Note it in `log.md` with the date and their words.

## 3. Build and prove
Run the `owlcrew:build` workflow with `{"folder", "spec", "base", "waves"}`, waves from `plan.json`. It builds in parallel, joins, has others use, attack and judge the result, and repairs what is real, at most three rounds.

If it stops half way (a usage limit, a closed session), start the same run again: finished workers' results are kept. First look at what is committed and what still runs.

Without the Workflow tool, do the same by hand: builders for a wave at the same time, then `owlcrew:lander`, then `owlcrew:verifier` and `owlcrew:breaker` together (add `owlcrew:security` when `owlcrew risk` says high), then `owlcrew:judge` on what they report, then a builder for what must be fixed.

## 4. Look yourself
Don't pass on what you haven't checked. Read the diff once, whole. Open the screenshots. Try the one thing you doubt most. A promise that "could not be tried" is an open point, never a pass. If the crew returned `ready: false`, say why and what you suggest.

Then file it: `owlcrew review ready --note "<who tried what, what was found and repaired>"`, or `blocked`. `owlcrew status` must say it is ready. If it doesn't, it isn't.

## 5. Hand over
Follow `${CLAUDE_PLUGIN_ROOT}/skills/release/SKILL.md` up to the pull request and stop there for the owner's second yes.

Add to `log.md`: decisions you took, findings and what became of them, what is left for later. If a mistake appeared that could come back, offer the `owlcrew:correct` skill.

**Tell the owner:** what they can do now that they couldn't before, how to see it, what was proven and how, what you chose for them, what is not done. No play-by-play.
