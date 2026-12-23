import { useEffect, useRef } from "react";
import type { Decision } from "@/lib/battle/court";
import type { LocalEngine } from "@/hooks/useLocalGame";
import { pieceName } from "@/lib/chess";
import type { GameState } from "@/lib/game/types";
const titles = {
  knight: "The wounded knight",
  protection: "A dispute over protection",
  crown: "The crown under pressure",
};
export function Court({
  game,
  engine: { decision, options, optionId, roster },
  choose,
}: {
  game: GameState;
  engine: LocalEngine;
  choose: (a: Decision) => void;
}) {
  const court = game.court!,
    pending = court.pending,
    heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (pending && game.sideToMove === "white") heading.current?.focus();
  }, [pending, game.sideToMove]);
  const pieces = [...roster(game, "white"), ...roster(game, "black")];
  return (
    <section
      aria-label="Court Decisions"
      className="space-y-2 rounded border border-amber-700 bg-stone-900 p-3 text-sm text-stone-200"
    >
      <div className="flex flex-wrap justify-between gap-1">
        <strong className="text-amber-200">Court Decisions</strong>
        <span>
          Trust · White {court.white.trust} / Black {court.black.trust}
        </span>
      </div>
      <div aria-live="polite">
        {game.status === "active" &&
          [court.white, court.black].map((c, i) => {
            const label = (id: string) =>
              pieces.find((p) => p.id === id)?.label;
            return (
              <div key={i}>
                {c.rest && (
                  <p>
                    {label(c.rest.id)} on leave · {c.rest.left} actions left.
                    Moving breaks leave and costs 1 trust.
                  </p>
                )}
                {c.guard && (
                  <p>
                    {label(c.guard)} · Guard reduces the next hit by 1 until its
                    side moves.
                  </p>
                )}
                {c.volunteer && (
                  <p>
                    {label(c.volunteer)} · Volunteers add 1 defence until the
                    next turn.
                  </p>
                )}
                {c.march && (
                  <p>
                    {label(c.march)} · +1 attack this turn. Attacking costs 1
                    trust and 1 HP if alive (minimum 1).
                  </p>
                )}
              </div>
            );
          })}
      </div>
      {pending && (
        <>
          <h2
            ref={heading}
            tabIndex={-1}
            className="text-lg font-semibold text-amber-100"
          >
            {titles[pending.kind]}
          </h2>
          {game.sideToMove === "black" ? (
            <p>Black is deciding…</p>
          ) : (
            <>
              <p>Choose before moving. You can still inspect the board.</p>
              {options(game).map((o) => (
                <button
                  key={optionId(o)}
                  disabled={o.disabled}
                  className="block w-full rounded border border-stone-500 p-3 text-left enabled:hover:bg-stone-800 disabled:border-dashed disabled:text-stone-400"
                  onClick={() => choose(decision(game, o))}
                >
                  <strong>
                    {o.label}
                    {o.disabled ? " · unavailable" : ""}
                  </strong>
                  <span className="block text-xs">{o.detail}</span>
                </button>
              ))}
            </>
          )}
        </>
      )}
      <details>
        <summary className="cursor-pointer py-2 text-amber-200">
          Piece histories
        </summary>
        <ul className="max-h-64 space-y-2 overflow-auto">
          {pieces.map(({ id, label, d }) => (
            <li key={id}>
              <strong>
                {label} {d.titles.join(" · ")}
              </strong>
              <p>
                {d.former && "Formerly " + pieceName(d.former) + " · "}
                {d.survived} survived · Defeated{" "}
                {d.defeated.map(pieceName).join(", ") || "none"} · {d.honored}/
                {d.promised} promises honored
                {d.supported !== undefined &&
                  " · Protected on ply " + d.supported}
              </p>
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
