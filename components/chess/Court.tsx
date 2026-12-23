import { useEffect, useRef } from "react";
import type { PublicGame } from "@/lib/game/publicState";
import { pieceName, sameSquare, type Square } from "@/lib/chess";
const titles = {
  knight: "The wounded knight",
  protection: "A dispute over protection",
  crown: "The crown under pressure",
};
export function Court({
  game,
  canChoose,
  choose,
}: {
  game: PublicGame;
  canChoose: boolean;
  choose: (index: number) => void;
}) {
  const court = game.court!,
    pending = court.pending,
    heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (pending && canChoose) heading.current?.focus();
  }, [pending, canChoose]);
  const pieces = [...court.white.pieces, ...court.black.pieces];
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
            const label = (sq: Square | null) =>
              sq && pieces.find((p) => sameSquare(p.sq, sq))?.label;
            return (
              <div key={i}>
                {c.rest && (
                  <p>
                    {label(c.rest.sq)} on leave · {c.rest.left} actions left.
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
          {!canChoose ? (
            <p>
              {game.sideToMove === "black" ? "Black" : "White"} is deciding…
            </p>
          ) : (
            <>
              <p>Choose before moving. You can still inspect the board.</p>
              {court.options.map((o, index) => (
                <button
                  key={index}
                  disabled={o.disabled}
                  className="block w-full rounded border border-stone-500 p-3 text-left enabled:hover:bg-stone-800 disabled:border-dashed disabled:text-stone-400"
                  onClick={() => choose(index)}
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
          {pieces.map(({ label, d }) => (
            <li key={label}>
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
