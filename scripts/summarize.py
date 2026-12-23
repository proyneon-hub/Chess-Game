"""Read complete seed blocks. Write nearest-rank tables with explicit censoring."""
import collections
import gzip
import json
import math
import sys
from pathlib import Path

src = Path(sys.argv[1])
out = src.parent
opener = gzip.open if src.suffix == ".gz" else open
with opener(src, "rt") as f:
    games = [json.loads(line) for line in f]

positions = ["opening", "queens", "exposed", "race", "corner", "escape"]
cohorts = ["baseline", "duel", "standard", "court"]
index = {(g["name"], g["seed"], g["swap"], g["mode"]): g for g in games}
assert len(index) == len(games) == 2400
# Divergent lines can have different battle counts. Every common prefix of
# dice pairs must nevertheless agree across assignments and positions.
streams = {}
for g in games:
    dice = [t[2] for t in g["trace"] if len(t) == 7 and t[2]]
    seen = streams.get(g["seed"], [])
    common = min(len(dice), len(seen))
    assert dice[:common] == seen[:common]
    if len(dice) > len(seen):
        streams[g["seed"]] = dice

for name in positions:
    for seed in range(7000, 7050):
        for swap in (False, True):
            for mode in cohorts:
                g = index[name, seed, swap, mode]
                assert g["plies"] == sum(len(t) == 7 for t in g["trace"])
                assert len(g["trace"]) == g["plies"] + g["offers"]
                assert g["winner"] != "cap" or g["plies"] == 120
                assert all(t[5] == 3 or t[4] == (255 if t[3] else 256)
                           for t in g["trace"] if len(t) == 7)


def rank(values, p):
    return sorted(values)[math.ceil(len(values)*p/100)-1] if values else None


def timing(moves):
    return dict(n=len(moves), medianUs=rank([m[-1] for m in moves], 50),
                p95Us=rank([m[-1] for m in moves], 95),
                depths=collections.Counter(m[5] for m in moves),
                interrupted=sum(m[5] < 3 for m in moves))


def summary(rows):
    moves = [t for g in rows for t in g["trace"] if len(t) == 7]
    choices = [t for g in rows for t in g["trace"] if len(t) == 3]
    complete = [g["plies"] for g in rows if g["winner"] != "cap"]
    observed = [g["plies"] for g in rows]
    counts = collections.Counter(g["winner"] for g in rows)
    options = collections.Counter(t[2].split("/")[0] for t in choices)
    result = dict(n=len(rows), results=counts,
                  reasons=collections.Counter(g["reason"] for g in rows),
                  finished=[rank(complete, p) for p in (50, 90)],
                  observed=[rank(observed, p) for p in (50, 90)],
                  # All censoring is at the common endpoint.
                  fullLength=[sorted(complete)[k-1] if k <= len(complete) else ">120"
                              for k in [math.ceil(len(rows)*p/100) for p in (50, 90)]],
                  timing=timing(moves),
                  engines={k: timing([m for m in moves if m[3] == i])
                           for i, k in enumerate(["old", "new"])},
                  options=options,
                  encounters=collections.Counter(t[1].split("/")[-1] for t in choices),
                  pending=sum(g["pending"] for g in rows),
                  passOptions=sum(options[k] for k in ["ready","hold","decline"]))
    for field in ("repeats","kings","promotions","offers"):
        result[field] = sum(g[field] for g in rows)
        result[field+"Games"] = sum(g[field] > 0 for g in rows)
    if rows[0]["mode"] == "duel":
        wins = {engine: {"white": 0, "black": 0} for engine in ("old", "new")}
        for g in rows:
            # Check every recorded engine flag against the assigned colors.
            for side, _, _, engine, *_ in g["trace"]:
                assert engine == int((side == "white") != g["swap"])
            winner = g["winner"]
            if winner in ("white", "black"):
                flag = next(t[3] for t in g["trace"] if t[0] == winner)
                wins[("old", "new")[flag]][winner] += 1
        for side in ("white", "black"):
            assert sum(w[side] for w in wins.values()) == counts[side]
        result["winsByEngineAndColor"] = wins
        for engine in wins:
            result[engine + "Wins"] = sum(wins[engine].values())
    return result


def compare(rows, before):
    pairs = [(index[g["name"],g["seed"],g["swap"],before], g) for g in rows]
    return dict(changedResult=sum(a["winner"] != b["winner"] for a,b in pairs),
                bothFinished=sum("cap" not in (a["winner"], b["winner"]) for a,b in pairs),
                transitions=collections.Counter(a["winner"]+" to "+b["winner"] for a,b in pairs),
                **{field: collections.Counter("lower" if b[field] < a[field] else
                                             "higher" if b[field] > a[field] else "same"
                                             for a,b in pairs)
                   for field in ["plies","repeats","kings","promotions"]})


data = {}
lines = ["# Paired study tables", "",
         "Lengths are plies at p50 / p90. Finished excludes caps. All reports >120 when the corresponding rank remains unresolved. "
         "A dash means no eligible observations. Search is milliseconds at p50 / p95. "
         "Hits counts searches interrupted by the node limit. All other event columns are totals. "
         "W, B, D and C count White wins, Black wins, rules draws and unfinished games.", "",
         "| Position | Cohort | n | W/B/D/C | Finished | All | Repeats | King attacks | Promotions | Choices | Search | Hits / calls |",
         "|---|---|---:|---|---|---|---:|---:|---:|---:|---|---|"]
duels, court, paired = [], [], []
for name in ["all", *positions]:
    data[name] = {}
    for mode in cohorts:
        rows = [g for g in games if g["mode"] == mode and name in ("all", g["name"])]
        s = data[name][mode] = summary(rows)
        t = s["timing"]
        outcome = "/".join(str(s["results"][k]) for k in ("white","black","draw","cap"))
        def pair(key):
            return "/".join(str(x or "–") for x in s[key])
        lines.append(f'| {name} | {mode} | {len(rows)} | {outcome} | {pair("finished")} | {pair("fullLength")} | '
                     f'{s["repeats"]} | {s["kings"]} | {s["promotions"]} | {s["offers"]} | '
                     f'{t["medianUs"]/1000:.3f}/{t["p95Us"]/1000:.3f} | {t["interrupted"]}/{t["n"]} |')
        if mode == "duel":
            old, new = (s["winsByEngineAndColor"][key] for key in ("old", "new"))
            duels.append(f'| {name} | {s["results"]["white"]} | {s["results"]["black"]} | '
                         f'{s["oldWins"]} | {s["newWins"]} | {s["results"]["draw"]} | {s["results"]["cap"]} |')
            if name == "all":
                split = [f'| {label} | {wins["white"]} | {wins["black"]} | {sum(wins.values())} |'
                         for label, wins in (("Old (baseline)", old), ("New (Change 4)", new))]
        if mode == "court":
            options = ", ".join(f"{k} {v}" for k,v in sorted(s["options"].items())) or "–"
            court.append(f'| {name} | {s["offersGames"]}/{len(rows)} | {100*s["offers"]/t["n"]:.2f} | {options} | {s["pending"]} |')
        if mode in ("standard","court"):
            before = "standard" if mode == "court" else "baseline"
            delta = s["paired"] = compare(rows, before)
            values = [" / ".join(str(delta[f][k]) for k in ("lower","same","higher"))
                      for f in ("plies","repeats")]
            paired.append(f'| {name} | {before} → {mode} | {delta["changedResult"]} | {values[0]} | {values[1]} |')
lines += ["","## Direct matches with courts off","","Color and engine columns count the same wins two ways. The second table breaks down all decisive games by both dimensions.","",
          "| Position | White wins | Black wins | Old wins | New wins | Draws | Caps |",
          "|---|---:|---:|---:|---:|---:|---:|",*duels,"",
          "| Engine | Wins as White | Wins as Black | Total wins |",
          "|---|---:|---:|---:|",*split,"","## Pilot decisions","",
          "| Position | Games with choices | Choices per 100 plies | Options | Unanswered at cap |",
          "|---|---:|---:|---|---:|",*court,"","## Same position, seed and assignment","",
          "Each triple counts lower / same / higher in the second cohort. Caps count as a separate result.","",
          "| Position | Pair | Changed result | Observed length | Repeats |","|---|---|---:|---|---|",*paired]
(out/"tables.md").write_text("\n".join(lines)+"\n")
(out/"summary.json").write_text(json.dumps(data, indent=2)+"\n")
