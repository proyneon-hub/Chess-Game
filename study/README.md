# Change 5 validation

**Keep Court Decisions opt-in.** The synchronization gates passed for local hot seat and online invites. The balance study raises a pacing concern and provides no evidence for making the pilot the default. No participants were involved. All work stayed in the Cloud task on local branch change-5, based on verified origin/change-4 at 089e6c0bb51f4f8835a0b42501210882bc313028.

## What happened in 2,400 games

Six positions × 50 seeds (7000–7049) × two color assignments × four cohorts. Each cell contains 100 games. A cap means the game was still active after 120 plies. All 14 actual draws were automatic fivefold repetitions.

| Cohort | White wins | Black wins | Draws | Caps | Median / p90 plies, all games | Search median / p95 ms |
|---|---:|---:|---:|---:|---|---|
| Baseline self-play | 305 | 88 | 0 | 207 | 37 / >120 | 1.570 / 5.054 |
| Direct old vs new | 220 | 70 | 2 | 308 | >120 / >120 | 2.690 / 9.844 |
| Change 4 standard self-play | 136 | 8 | 6 | 450 | >120 / >120 | 3.509 / 11.670 |
| Change 4 Court self-play | 136 | 10 | 6 | 448 | >120 / >120 | 3.519 / 12.508 |

### Strength

Across 600 direct games with encounters off, **White won 220 and Black won 70**. The engine totals coincide with the color totals because the old engine as Black and the new engine as White each won 65 times. The 2 draws and 308 unfinished games are excluded from this breakdown.

| Engine | Wins as White | Wins as Black | Total wins |
|---|---:|---:|---:|
| Old (baseline) | 155 | 65 | 220 |
| New (Change 4) | 65 | 5 | 70 |
| Both engines | 220 | 70 | 290 |

In the opening alone the new engine won 6 and the old engine won 50, with 1 draw and 43 caps. The forced corner was close at 47 to 50, with 3 caps. The old engine won more often within the horizon. Over half the direct games were unresolved. Neither the eventual win rate nor performance at interactive Normal budgets follows from this result.

The 255-node budget interrupted 55,212 of 56,553 standard self-play searches and 28,060 of 34,201 baseline searches. In direct games the new engine completed only depth one on 7,298 calls versus 1,160 for the old one. Direct-match median / p95 search time was 3.553 / 13.190 ms for new and 1.471 / 4.822 ms for old. The engines do different work per node. A plausible follow-up is to test whether greater depth changes the result. This experiment did not isolate the cause.

### Pacing

Standard self-play repeated 14,646 exact quiet routes compared with 4,626 for baseline, about 25.9 versus 13.5 per 100 observed plies. Repeats increased in 437 paired games and decreased in 30. King attacks fell from 2,326 to 621. Successful promotions rose from 216 to 235. In the open escape, 66 standard games hit the cap compared with one baseline game. All 100 standard exposed-king games hit the cap. A safe immediate retreat does not establish long-term progress.

The completed-only standard median was two plies. The forced corner accounts for 98 of 150 finished games, so that median is a poor description of typical time to resolution. The [position tables](tables.md) give both completed-only and censoring-aware lengths, in addition to results, paired differences, timings, cap hits and event counts.

### Pilot and human experience

The pilot produced 227 resolved prompts across 167 games and one additional unanswered prompt at the cap. No move skipped a mandatory decision. Of 99 crown prompts the computer held formation 91 times and ordered a forced march 8 times. It chose Guard 72 times and leave 56 times. Ready, decline and volunteers were never chosen. No decisions appeared in the exposed-king or promotion-race cohorts.

Only two paired standard outcomes changed, both unfinished openings becoming Black wins. Pilot totals were 14,637 repeated routes, 624 king attacks and 235 promotions. The scripted policy and small set of encountered options limit inference. Neither win rates nor option use measure enjoyment, agency or comprehension. [The playtest protocol](playtest.md) documents the original one-game evidence and a counterbalanced follow-up. The [results sheet](results.csv) is blank.

## Review and reproduce

- [Method, exact revisions, limits, commands and data dictionary](method.md)
- [Per-position and overall tables](tables.md) · [machine-readable summary](summary.json) · [compressed raw traces](raw.jsonl.gz) · [three readable replays](replays.txt)
- [Mode gates and reruns](gates.md) · [validation output](validation.txt)
- [Batch runner](../scripts/study.sh) · [simulation](../scripts/study.ts) · [positions](../scripts/studyPositions.ts) · [analysis](../scripts/summarize.py) · [replay verifier](../scripts/verifyStudy.ts)

The final code passed 88 unit/integration tests, 41 Playwright tests, lint, type checking, formatting and the local production build. The isolated test service used a real MongoDB process and simulated clients. No live database, release or external playtest was used.
