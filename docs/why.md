# Why it is built this way

The parts were chosen by looking at how four people who ship a lot with agents work, and at what has been measured. Where the evidence was against a popular idea, the idea was left out. Everything here is in our own words; the mistakes are ours too.

## What we took from whom

**Lauren Tan** (talks at [AI Engineer](https://www.youtube.com/watch?v=O_zcc6Xl12g) and [Syntax](https://www.youtube.com/watch?v=oUxt3qG3QvE), and [pstack](https://github.com/cursor/plugins)) reports thousands of pull requests a month with about half a percent taken back.
- Correct an agent in the code, not in a longer instruction: a design that rules the mistake out, then a type, a lint rule, a test, and text last. → `/correct`, and gates that workers can't edit.
- Give agents hands and eyes: a skill that starts and drives the real app, with a map of its features. She says most of her tokens go into verification. → `/setup` writes the verify skill first, `verifier`.
- Whoever judges didn't write it, and only failures that were made to happen count. → `breaker`, `judge`.

**Garry Tan** ([gstack](https://github.com/garrytan/gstack), [video](https://www.youtube.com/watch?v=wkv2ifxPpF8)) runs many sessions side by side, each on its own branch.
- Question the idea before building it. One plan in plain language, one yes. → `planner`, `/feature`.
- Proof is tied to the exact commit. → proofs filed under a hash of the content.
- Look twice only at harm that can't be undone. → `risks`.
- He publishes what did *not* work, see below.

**Andrej Karpathy** ([talk](https://www.youtube.com/watch?v=96jN2OCOfLs), [autoresearch](https://github.com/karpathy/autoresearch)).
- What can be verified can be automated. People stay in charge of the spec, taste and oversight. → checkable "done means" statements, two decisions for the owner.
- One number, one frozen ruler, one change at a time, keep or take back, for hours. → `/optimize`.

**Boris Cherny** ([thread](https://x.com/bcherny/status/2135821781680509089)), who created Claude Code.
- One agent that directs many. Goals instead of step lists. → you talk to the lead only.
- A way to check end to end matters more than anything else. → the verify skill.
- Chores run weekly by themselves. → `/upkeep`.

**Anthropic's engineering posts**, on [harnesses for long work](https://www.anthropic.com/engineering/harness-design-long-running-apps) and [code review](https://claude.dev/blog/solving-code-review-at-anthropic): planner, builder and evaluator are different agents, the evaluator is told to doubt, a repair loop has an end, and care grows with risk.

## What we left out, and why

**A big cast of characters.** gstack [published its own measurements](https://github.com/garrytan/gstack#what-we-measured-and-on-which-version): installing it changed little on ordinary tasks, a shipping workflow tied with the plain model at 7 to 11 times the cost, and panels of specialist reviewers found more known bugs but cost more and raised more false alarms. They removed most of them. So our seven roles differ in what they *may do* and what they *have seen*, not in personality, and a change that a revert undoes gets one attacker, not a panel.

**Agents that merge by themselves.** Both Tans let agents merge. You can allow that later. We start with a person's yes, because the walls that make it safe (strong checks, quick way back, monitoring) must exist first.

**A memory system.** Lessons go into code, checks and one work log per feature. Those are read, tested and reviewed. A growing pile of notes isn't.

**A long rulebook.** Every worker reads one page of rules.

## What a hook can and can't do
The guard reads the text of a command. It catches honest mistakes, such as `git reset --hard` in a folder others work in. It doesn't stop someone determined, or a script that does the same thing inside. Use branch protection, CI, separate databases and keys that can do only one thing for that.
