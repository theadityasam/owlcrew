# Where the tokens go

One real job, measured on 25 December 2026: a bug in a production Next.js app, one slice, about 500 changed lines, risk "high". **One job is a first look, not a rule.** Prices are list prices.

Measure your own, without a model and without sending anything:

```bash
node scripts/tokens.mjs ~/.claude/projects/<project>/<session>.jsonl
```

It prints roles, models and numbers, never prompts, code, paths or task names, so the table can go into an issue as it is.

## By role

| Role | Model | Tokens | Cost | Lost while waiting |
| --- | --- | --- | --- | --- |
| lead, with the planning | Opus 5.6 | 2.4M | $2.18 | |
| builder | Sonnet 5.6 | 1.8M | $0.89 | |
| lander, twice | Opus 5.6 | 0.9M | $1.15 | |
| verifier | Sonnet 5.6 | 5.4M | $1.92 | $0.49 |
| breaker | Opus 5.6 | 2.3M | $2.72 | $0.83 |
| second breaker | Opus 5.6 | 1.6M | $1.51 | |
| security | Opus 5.6 | 1.2M | $1.17 | |
| judge, cut off by a usage limit | Opus 5.6 | 0.1M | $0.26 | |
| **All** | | **15.7M** | **$11.80** | **$1.31** |

- **Checking cost about two thirds** ($7.58), building and joining a sixth ($2.04).
- **15.7M sounds worse than it is.** 89% are saved context read again, which is cheap. Writing context to the cache is over half of the cost.

## What each attacker found
Eleven different problems, reported 19 times.

| Attacker | Cost | Found | Found by nobody else |
| --- | --- | --- | --- |
| verifier | $1.92 | 7 | 3 |
| second breaker, told to start from old data and concurrency | $1.51 | 6 | 2 |
| breaker | $2.72 | 5 | 0 |
| security | $1.17 | 1 | 0 |

The verifier and the second breaker had all eleven between them. The other two cost $3.90. We know that only afterwards: in another change a different pair may win.

## Two kinds of waste
**Saved context that ran out: $1.31, 11% of the job.** An agent's saved context is kept for 5 minutes. Three commands took longer (326, 371 and 413 seconds), and each time the agent paid to write its context again. Keeping everything for an hour isn't the answer: writing it costs 2 times the input price instead of 1.25, and for all agents together that would have been about $1 more. It would have paid only for the two that waited (about $0.54 saved).

**Several agents read the same things: about $0.70, an estimate.** 54% of the text that the agents' tools gave them had been given to another agent too. It costs less than it sounds, because tool output is a small part of what is written to the cache.

Agents can't simply share a cache. It matches only when everything from the first word on is the same: the model, the tools and the role. Ours differ.

What we do about it: [decisions](decisions.md).
