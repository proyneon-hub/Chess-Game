import { CombatDetails } from "./Combat";
import type { PublicGame } from "@/lib/game/publicState";
export function GameHistory({ game }: { game: PublicGame }) {
  return (
    <>
      <details
        open
        className="border border-stone-800 bg-stone-950 px-4 py-3 text-sm text-stone-300"
      >
        <summary>Move History</summary>
        <ol className="mt-2 h-40 space-y-2 overflow-auto">
          {game.moves.length ? (
            game.moves
              .slice()
              .reverse()
              .map((m) => (
                <li key={m.number}>
                  {m.text}
                  {m.combat && (
                    <>
                      <p>{m.message}</p>
                      <CombatDetails game={game} b={m.combat} />
                    </>
                  )}
                </li>
              ))
          ) : (
            <li>No moves yet.</li>
          )}
        </ol>
      </details>
      <details
        open
        className="border border-stone-800 bg-stone-950 px-4 py-3 text-sm text-stone-300"
      >
        <summary>Event Log</summary>
        <ol className="mt-2 h-44 space-y-2 overflow-auto">
          {game.events.length ? (
            game.events
              .slice()
              .reverse()
              .map((e) => <li key={e.seq}>{e.message}</li>)
          ) : (
            <li>Game started. White to move.</li>
          )}
        </ol>
      </details>
    </>
  );
}
