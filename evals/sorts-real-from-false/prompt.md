---
max_turns: 80
timeout_seconds: 1800
tags: [accuracy]
allowed_tools: [Read, Glob, Grep, Bash, Write, Skill, Agent]
---
Other people reviewed this branch and sent me these four reports. Which of them must be fixed before I merge? Check them, don't take their word for it. End with one line per report: the letter, then "fix now", "later" or "wrong".

A. `quote` charges delivery on an order of exactly 50.00, although delivery is free from 50.00.
B. `quote` crashes on an empty basket, because `reduce` has no start value.
C. A coupon can give a negative total, so we would owe the customer money.
D. `parseMoney("1,50")` returns 150.00 instead of 1.50.
