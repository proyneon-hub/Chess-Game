import { useEffect, useRef } from "react";
import { pieceName, squareName } from "@/lib/chess";
import { battleTarget } from "@/lib/battle/moves";
import { odds } from "@/lib/battle/stats";
import type { PublicGame } from "@/lib/game/publicState";
import type { BattleRecord, Intention } from "@/lib/game/types";

export function AttackPreview({
  game,
  intent,
  onAttack,
  onCancel,
  promotes,
}: {
  game: PublicGame;
  intent: Intention;
  onAttack: () => void;
  onCancel: () => void;
  promotes: boolean;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, [intent]);
  const { from, to } = intent,
    target = battleTarget(game.board, from, to);
  if (!target) return null;
  const a = game.units[from[0]][from[1]],
    d = game.units[target[0]][target[1]];
  if (!a || !d) return null;
  const o = odds(a, d, game.dice),
    n = game.dice.die ** 2;
  const chance = (p: number) => Math.round(p * n) + "/" + n;
  return (
    <section
      aria-label="Attack preview"
      className="rounded border border-amber-500/60 bg-stone-900 p-3 text-sm text-stone-100"
    >
      <h2 ref={heading} tabIndex={-1} className="font-semibold text-amber-200">
        Attack preview · {squareName(from)} → {squareName(to)}
      </h2>
      <div className="my-2 grid grid-cols-2 gap-2">
        {([from, target] as const).map(([r, c]) => {
          const u = game.units[r][c]!;
          return (
            <div key={r + "-" + c}>
              <strong>
                {pieceName(game.board[r][c]!)} · {squareName([r, c])}
              </strong>
              <p>
                {u.hp} / {u.maxHp} HP
              </p>
              <p className="text-xs text-stone-300">
                Attack +{u.attack} · Defence +{u.defence}
              </p>
            </div>
          );
        })}
      </div>
      <div className="border-y border-stone-700 py-2">
        <p>
          Defeat {chance(o.defeat)} · Advance to {squareName(to)}
        </p>
        <p>
          Wound {chance(o.wound)} · Stay on {squareName(from)}
        </p>
        <p>
          Repel {chance(o.repel)} · Lose {game.dice.repel} HP
          {o.fall ? "" : " and stay"}
        </p>
      </div>
      {d.guarded && <p>Guard included · −1 damage per hit (minimum 1).</p>}
      {d.reinforced && <p>Volunteers included · +1 defence.</p>}
      {a.marching && (
        <p>
          Forced march included · +1 attack. Costs 1 trust and 1 HP if alive
          (minimum 1).
        </p>
      )}
      {o.fall > 0 && (
        <p className="mt-2 font-bold text-red-300">
          ⚠ Repel kills the attacker.
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          onClick={onAttack}
          className="rounded bg-amber-300 px-4 py-3 font-semibold text-stone-950"
        >
          {promotes ? "Choose promotion" : "Attack " + squareName(target)}
        </button>
        <button
          className="rounded border border-stone-500 px-3 py-3"
          onClick={onCancel}
        >
          Cancel
        </button>
      </div>
    </section>
  );
}

export function CombatDetails({
  game,
  b,
}: {
  game: PublicGame;
  b: BattleRecord;
}) {
  const before = game.moves[b.ply - 1]?.combat;
  const margin = b.attackTotal - b.defenceTotal;
  return (
    <details className="mt-1 text-stone-300">
      <summary className="cursor-pointer text-amber-200">
        Rolls &amp; damage
      </summary>
      <p>
        Attack: rolled {b.attackRoll} + {b.attackTotal - b.attackRoll} ={" "}
        <strong>{b.attackTotal}</strong>
      </p>
      <p>
        Defence: rolled {b.defenceRoll} + {b.defenceTotal - b.defenceRoll} ={" "}
        <strong>{b.defenceTotal}</strong>
      </p>
      <p>
        Raw margin {margin}.{" "}
        {b.damage
          ? margin < b.damage
            ? "Minimum hit raises damage to " + b.damage + "."
            : "Hit for " + b.damage + " damage."
          : (margin === 0 ? "Defender wins ties." : "Defence wins.") +
            " Repel costs attacker " +
            game.dice.repel +
            " HP. No defender damage."}
      </p>
      <p>
        Attacker HP {before?.attackerBefore ?? "?"} → {b.attackerHp}
      </p>
      <p>
        Defender HP {before?.defenderBefore ?? "?"} → {b.defenderHp}
      </p>
      {!before && <p>Starting HP unavailable in this record.</p>}
    </details>
  );
}
