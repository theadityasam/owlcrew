---
name: release
description: Opens the pull request with its evidence, follows the checks, merges after the owner's yes, watches the site afterwards and goes back if it is worse.
argument-hint: [branch or pull request]
disable-model-invocation: true
---
# Release

What: $ARGUMENTS (nothing named: the current branch)

## Before
`owlcrew status` must be clean. Bring the branch up to date with the base branch first. If that changed code, run `owlcrew check` again and use the part of the app it touched.

Is it one of several repositories (`owlcrew repos`)? Then `owlcrew repos status <name>` says which one goes live first. Merge none before those it needs are live and were looked at.

## Pull request
Push the branch and open the pull request, ready for review. The text, at most 40 lines:
- **Why** and **what people notice**, in words a customer would understand
- **Proof**: each promise with how it was tried; pictures for anything visible
- **Risk**: what `owlcrew risk` says, harm a revert won't undo, and how to go back
- **Later**: what was left open

Follow the checks until they end. Repair what fails at its cause. Run a check again only if you can say why it failed by accident, and note that test as unreliable.

## The owner's yes
Merging is theirs. Show: what changes for customers, the state of the checks, the risk in one line, how to go back. Ask one question: merge this? A yes covers this pull request at this commit. If the commit changes in substance, ask again.

Then merge exactly that commit (`gh pr merge <n> --squash --match-head-commit <sha>`).

## After
1. Follow the deployment to its end. "Merged" is not "live".
2. Ask the live site itself: its health address, then the changed page the way a visitor would. Never with a customer's data or login.
3. Watch errors for a few minutes and compare them with before.
4. Clean up: the feature's folder and copies, the merged branch.

## Going back
Worse than before, and the cause isn't plain within ten minutes? Propose going back right away: revert the merge on a branch, and give the owner that pull request to say yes to. First check whether the change altered the database in a way the old code can't live with. Say that first. Find the cause after people are safe.

**Tell the owner:** live or not, at which commit, what you saw on the live site, what is left.
