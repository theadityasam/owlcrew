# Plans

What owlcrew should become next, one page each. **None of these is built yet.** A plan can change until someone starts it. What was already decided, and on what evidence, is in [docs/decisions.md](../docs/decisions.md).

| Plan | In one sentence | Needs | State |
| --- | --- | --- | --- |
| [Automatic setup](automatic-setup.md) | You say what you want, and the agent does the rest | | Proposed, first |
| [New projects](new-projects.md) | From an empty folder to an app the crew can work on | Automatic setup | Proposed |
| [Codex](codex.md) | The same crew in OpenAI's coding agent | Automatic setup | Proposed |
| [Cheaper runs](cheaper-runs.md) | Less reading, less waiting, narrower roles | A large example, to measure with | Proposed |
| [Does it help?](does-it-help.md) | Evals that plain Claude fails, and one fair comparison | | Open to anyone |
| [Task queue](task-queue.md) | A list of small tasks, one agent on each | Cheaper runs | Later |

*Automatic setup* and *Does it help?* don't touch each other, so two people can work on them at once.

## Work on one
1. Say so in an issue, with the plan's name.
2. Disagree with it? Change the plan in a pull request first, and say why.
3. Build it in small pull requests. Set the state here to *Started*, then *Built*.
4. "Done means" decides when it is finished. If something there turned out wrong, change it openly instead of skipping it.

## Add one
Copy the parts of the others: *Why*, *What people see*, *Not in this*, *Steps*, *Done means*, *Could go wrong*, *Open questions*. One page. If it changes a prompt, say which eval will show that it is better.
