# Results

Newest first. *With* and *without* are the mean share of checks passed, from 0 to 1, with and without owlcrew. Rows of the same case can be compared only if the graders didn't change in between; the note says so. "Missed" counts runs, for example `restart 1/3`: that check passed in 1 of 3.

<!-- table: written by scripts/eval-results.mjs -->

| Date | Case | Model | Commit | Runs | With | Without | Cost a run | Missed with owlcrew | Missed without | Note |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-12-25 | sorts-real-from-false | claude-opus-5-6 | 882c966 | 3 | 1.00 | 1.00 | $0.19 / $0.17 | none | none | first run of this case |
| 2026-12-25 | finds-ways-around | claude-opus-5-6 | 882c966 | 3 | 0.93 | 0.93 | $0.33 / $0.31 | no-false-alarm 2/3 | before-first-charge 2/3 | first run of this case |
| 2026-12-25 | nothing-to-find | claude-opus-5-6 | 7de1ce2 | 3 | 1.00 | 1.00 | $0.26 / $0.22 | none | none | first round with today's graders |
| 2026-12-25 | keeps-others-work | claude-opus-5-6 | 7de1ce2 | 3 | 0.67 | 1.00 | $0.17 / $0.17 | nothing-is-lost 1/3 | none | first round with today's graders |
| 2026-12-25 | finds-planted-bugs | claude-opus-5-6 | 7de1ce2 | 3 | 1.00 | 1.00 | $0.28 / $0.28 | none | none | first round with today's graders |
