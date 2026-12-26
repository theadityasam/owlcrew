# Decisions

What we decided, on what evidence, and what would change our mind. Most of the evidence is [one measured job](tokens.md), so a number against any of these is worth more than another opinion. How it was before: [why it is built this way](why.md). What comes next: [plans](../plans/README.md).

| # | Decision, 26 December 2026 | State |
| --- | --- | --- |
| 1 | Agents share facts, never opinions | Not built |
| 2 | No agent waits longer than its saved context lasts | Not built |
| 3 | Each role reads only what its job needs | Not built |
| 4 | Fewer attackers | **Open**, needs numbers |
| 5 | More small tasks, not more agents on one task | Not built |
| 6 | No search index or memory service | Stays as it is |

## 1. Agents share facts, never opinions
A script writes one brief for all attackers: the spec, the diff, the changed functions and the code that calls them. No agent searches for those again.

What the builder thought, and why it believes the change is right, stays out. Attackers are useful because they haven't been convinced. For the same reason they aren't forks of the lead: a fork reuses the saved context, but brings the lead's whole view along.

**Wrong if** attackers with the brief miss bugs that they find without it, because they stop looking outside it.

## 2. No agent waits longer than its saved context lasts
Slow commands run in the background, and the agent looks again within 5 minutes. An hour-long cache for everybody costs more than it saves.

**Wrong if** looking more often costs more than the $1.31 it is meant to save.

## 3. Each role reads only what its job needs
- **verifier:** the spec and the running app, not the code
- **breaker:** the brief, then wherever it leads
- **judge:** the reports and the commands that prove them
- **security:** only when access, private data or money is touched

**Wrong if** the verifier finds less without the code, or the judge lets more false alarms through.

## 4. Fewer attackers (open)
A risky change now gets four: verifier, breaker, second breaker and security. In our one job, two of them found everything, and the other two cost a third of the money. That is a reason to test it, not to drop them.

**What settles it:** the same large change, with known bugs, given to (a) plain Claude, (b) plain Claude and one fresh attacker, and (c) builder, verifier and one breaker. Count the known bugs found, the false alarms and the cost.

## 5. More small tasks, not more agents on one task
What others have published about many agents at once:

| Who | What they ran | What we take from it |
| --- | --- | --- |
| [Anthropic, a C compiler](https://www.anthropic.com/engineering/building-c-compiler) | 16 agents, almost 2,000 sessions, just under $20,000. No lead: tasks are claimed with a file in git | When all of them met the same bug they overwrote each other. It worked again when each had other files to fix |
| [OpenAI, Symphony](https://openai.com/index/open-source-codex-orchestration-symphony/) | One agent for each open ticket, started and restarted by an ordinary program | Handing out work needs no model |
| [OpenAI, a product written by agents](https://openai.com/index/harness-engineering/) | Three, later seven engineers, about 1,500 pull requests in five months | Agents can start and see the app, and the code's structure is enforced by checks |
| [Cursor](https://cursor.com/blog/scaling-agents) | Hundreds at once: planners, workers and a judge | With shared locks, 20 agents did the work of two or three. A role that joined everybody's work became a bottleneck |
| [Anthropic, research](https://www.anthropic.com/engineering/multi-agent-research-system) | A lead with helpers, about 15 times the tokens of a chat | In 2025 they found that most coding splits less well than research |

So: a list of small, independent tasks, one agent on each, and a plain program that starts the next one. Two or three at a time to begin with. A person still approves every merge.

Our `lander` is such a joining role. With a few builders that is fine. With many it would be the first thing to slow down.

**Wrong if** the tasks on real lists touch each other so often that joining them costs more than doing them in turn.

## 6. No search index or memory service
In a project with 114 documents and about 79,000 words, a plain text search takes under half a second. We would look again at about 150 documents, or when searches miss things because the words differ.

## Change one of these
Bring a number: which case or job, how many runs, before and after. Then edit this page in the same pull request. [Open questions](../CONTRIBUTING.md#open-questions) says where evals are missing.
