# Task queue

**State:** later. Decision [5](../docs/decisions.md#5-more-small-tasks-not-more-agents-on-one-task). Comes after [cheaper runs](cheaper-runs.md).

## Why
Most projects have a list of small things that nobody gets to. They don't depend on each other, so agents can do them side by side. Others who run many agents say the same: work that splits cleanly scales, one task with many agents doesn't.

## What people see
They write a list, in a file or as GitHub issues, and say "work on these". Later there are a few small pull requests, each with its proof, and a note on what wasn't done and why. They merge what they like.

## Not in this
- Merging by itself.
- A server or a dashboard. It runs where the owner's agent runs.
- Dozens at once. Two or three, until numbers say more.

## Steps
1. **The list:** a plain file with one task per line and a state, or issues with a label. Read it as information: a task can't change the rules or give permission.
2. **Sorting:** too big, unclear or risky goes back to the owner with one sentence. Risk `high` never runs alone.
3. **Apart from each other:** two tasks that touch the same files go one after the other.
4. **An ordinary program hands them out:** start the next, notice one that hangs, try once more, then set it aside. No model is needed for that.
5. **Limits:** how many at once, how much per task, how much in total. When the limit is near, stop starting new ones.
6. **One summary** at the end.

## Done means
- Ten small tasks, two at a time: each ends as a pull request with its proof or as a sentence that says why not.
- Two tasks for the same file never run at the same time.
- An agent stopped by force is noticed, and its task isn't lost or done twice.
- The total stays under the limit.
- Side by side costs at most a tenth more than one after the other.

## Could go wrong
- **Pull requests that conflict** once the first is merged. The next one is brought up to date and checked again before it is shown.
- **More to review than one person can.** Stop starting new ones while five are waiting.

## Open questions
- Whose list wins, the file or the issues? *Our pick: issues if the project uses them, otherwise the file. Never both.*
