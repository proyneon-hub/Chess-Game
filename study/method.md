# Reproducing Change 5

## Sources and machine

Run from the root of proyneon-hub/Chess-Game with the Change 5 patch applied, both Git objects available and the locked dependencies installed. The Cloud workspace already contained node_modules. No production services are required.

- Baseline **26333ce4caef3b09805d529a3eefc36b4e0d8a5e**. Its diff against its first parent contains only docs/endgame-baseline.md and tests/unit/battle-endgame.test.ts. The runner extracts the exact baseline library and tsconfig into a temporary directory. esbuild bundles its reducer and search there with their own imports.
- Change 4 **089e6c0bb51f4f8835a0b42501210882bc313028**. The study uses this checkout's search, reducer, Court v1 and fixtures. Change 5 leaves those files unchanged. The harness and definitions are the versions included in this patch.
- Both use schema 7, battle-v1, config 2026-11-10.2. The config, RNG and fixture helper are identical in the two Git trees. The optional pilot effects apply only in Court games. Baseline opening uses the original initializer. Custom positions use shared full-strength units except for the two king endgames.
- Linux x86-64 Codex Cloud, Intel Xeon Platinum 8573C, two CPU quota (200000/100000), 8 GiB cgroup limit, Node 24.22.3. A single sequential tsx process ran the study. No parallel games. Load was variable, including builds, replay verification and browser checks on the same quota. Sampled one-minute load averages ranged from 0.17 before the run to at least 4.92 under load. No affinity, cold-start exclusion or GC controls. Timings describe this environment only.

## Commands

The branch preparation performed once in this task was

```bash
git fetch origin change-4:refs/remotes/origin/change-4
test "$(git rev-parse origin/change-4)" = 089e6c0bb51f4f8835a0b42501210882bc313028
git switch -c change-5 origin/change-4
git rev-parse 26333ce
git diff 26333ce^ 26333ce --stat
git diff 26333ce 089e6c0 -- lib/battle/config.ts lib/game/rng.ts tests/fixtures.ts
```

For a clean reproduction, use a fresh output directory. The runner appends one JSON line after each game and exits on a rejected move or choice. Each inclusive seed block contains 48 games. For recovery keep complete blocks only and resume from the next seed. A partial block must be rerun. The summarizer rejects duplicates, omissions, unexpected interruptions and inconsistent shared dice. The original run used study/raw.jsonl as the output path.

```bash
mkdir -p /tmp/chess-rerun
bash scripts/study.sh /tmp/chess-rerun/raw.jsonl 7000 7049
gzip -n /tmp/chess-rerun/raw.jsonl
python3 scripts/summarize.py /tmp/chess-rerun/raw.jsonl.gz
node_modules/.bin/tsx scripts/verifyStudy.ts /tmp/chess-rerun/raw.jsonl.gz
```

To inspect the supplied results without searching again, use

```bash
python3 scripts/summarize.py study/raw.jsonl.gz
node_modules/.bin/tsx scripts/verifyStudy.ts study/raw.jsonl.gz
node_modules/.bin/tsx scripts/verifyStudy.ts study/raw.jsonl.gz corner/7003/court/0
node_modules/.bin/tsx scripts/verifyStudy.ts study/raw.jsonl.gz opening/7007/court/1
node_modules/.bin/tsx scripts/verifyStudy.ts study/raw.jsonl.gz race/7007/standard/0
```

The optional filter is position/seed/cohort/swap. Those examples show a crown response in the corner, a forced march in an opening game and a capped promotion race. Verification resubmits actions to the current reducer with the original seed, checks every die pair, turn, option, promotion count, king-attack count and ending, validates the final save and replays every pilot journal from its initial state. It also tests whether the baseline lines remain playable with the same dice and outcomes. The original search rankings are not stored.

## Design

For every position, seeds 7000–7049 inclusive, two assignments and four cohorts give 400 games per position, 100 per cell and 600 per cohort. Assignments exchange the two AI streams and, in the duel, engines. The side to move and asymmetric board stay fixed. A swap does not create an independent new seed. The seeded gameplay stream supplies successive attacker/defender d6 pairs. After strategies diverge a pair may resolve a different attack. No dice are consumed by choices. Each side has a separate seeded tie-break stream, seed × 13 + 5 or + 6, exchanged on swap.

| Fixture | Initial material and side to move |
|---|---|
| opening | Full initial board, White |
| queens | White Ke1 Qd4 Nc3, Black Ke8 Qd5 Nf6, White. Queens can immediately attack each other. |
| exposed | White Ke4 Bd3, Black Ke8 Ra4 pf5, Black |
| race | White Ke1 Pb7, Black Ke8 pg2, White |
| corner | White Ke5 (2 HP) Qc7, Black Ka8 (3 HP), Black. All three exits exposed. |
| escape | Same White, Black Kb8 (8 HP), Black. a8 is open and safe on the immediate reply. |

Custom boards start with fresh history, no castling or en passant. They are synthetic probes. No claim about their frequency in real matches follows. The corner and escape begin without prior route memory.

| Cohort | Policy |
|---|---|
| baseline | Old search vs old search, old reducer |
| duel | New vs old then old vs new, standard Change 4 reducer |
| standard | New vs new, encounters off |
| court | New vs new with Court Decisions, built-in computerDecision for both sides |

The duel measures relative strength at this setting. For pacing compare baseline and standard by position, seed and assignment. For the incremental pilot effect compare standard and court the same way. Each side uses the last 12 move records for its own quiet king route memory where supported. All searches request depth 3 and the balance harness's 15 centipawn spread. This differs from the interactive Normal preset. Each engine selects its first returned move. No draw claims, undo or human intervention.

The 255-node budget is fixed. The older engine increments before polling each 256th call and stops before evaluating call 256. The new engine checks before evaluating each node after guaranteeing one complete action. The time budget is Infinity. Nodes are engine-specific and exclude some work such as risk evaluation. Equal node limits do not imply equal compute or depth. Depth below three identifies interruptions. A completed depth at exactly the limit counts as complete. The runner measures synchronous search and selection with performance.now rounded to microseconds. It excludes input preparation, court option selection, reducer, animation, worker startup, message transit and UI delays. These data do not estimate user-perceived latency.

## Reading the data

- Each JSONL record includes the scenario, assignment, result and trace. A move array holds side, zero-based from-row/from-column/to-row/to-column digits (a8 is 00) with optional promotion letter, dice pair or null, engine (0 old, 1 new), reported nodes, completed depth and microseconds. A three-element array holds side, encounter ID and option with target where applicable. These are synthetic private study traces. The online projection never publishes the journal.
- Length counts accepted board actions including repels. Decisions advance revision only. The 120-ply limit bounds work and censors games still active then. A terminal on ply 120 counts. No deadline, exception or cap is a rules draw. Nearest-rank p50/p90 for all games use >120 for unobserved ranks. Completed-only quantiles can favor short games. Observed lengths in the JSON and paired comparisons stop at 120. Timing pools individual moves and thus weights long games more.
- Repeats count every further occurrence of exactly the same piece ID, origin and destination within a quiet interval. A battle, promotion or any HP change including healing resets the set. A reversal alone does not count. This is a route measure across all pieces, distinct from rules repetition or a complete board cycle. King attacks include repelled attempts against a king. Promotions count only actual advances. The JSON gives event totals and counts of games containing each event.
- Offers count answered prompts. Add the pending count for prompts reached exactly at the cap. A mandatory prompt cannot be bypassed. The verifier checks attempted moves for unresolved prompts. Ready, decline and hold are explicit no-effect choices, recorded separately as passOptions. Suppressed candidates during cooldown are not offers. A player declining to engage, reading time and subjective skips require observation.
- The summary includes results by reason, timings and depth distributions by engine, encounter kinds, option counts and paired transitions. The paired table reports directional counts, without treating the two assignments or identical lines as independent experiments. No significance tests or rollout criteria are inferred.

### Repeatability check

The 48 games for seed 7000 were regenerated in a separate process under different load and compared with the first 48 original records. Every field except elapsed time matched, including paths, dice, node counts, completed depths, choices and outcomes. The replicate is excluded from the results. For the same check with the supplied archive and a fresh output file run

```bash
bash scripts/study.sh /tmp/repeat.jsonl 7000 7000
python3 - <<'PY'
import gzip, json
def strip(line):
    row = json.loads(line)
    row["trace"] = [t[:-1] if len(t) == 7 else t for t in row["trace"]]
    return row
with gzip.open("study/raw.jsonl.gz", "rt") as original, open("/tmp/repeat.jsonl") as repeat:
    rows = list(repeat)
    assert len(rows) == 48
    for line in rows:
        assert strip(line) == strip(next(original))
PY
```
