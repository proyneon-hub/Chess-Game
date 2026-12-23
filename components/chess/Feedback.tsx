import { useEffect, useRef, useState } from "react";
import type { PublicGame } from "@/lib/game/publicState";

// Only animate newly observed battles. Restoring a game or undoing a
// turn should leave the static marks in place.
export function useFeedback(game: PublicGame | null) {
  const [mode, setMode] = useState("standard"),
    [playing, setPlaying] = useState(false);
  const [reduced, setReduced] = useState(false);
  const ply = game?.moves.length,
    battle = game?.battle?.ply;
  const previous = useRef(ply);
  const [announcement, setAnnouncement] = useState("");
  const action = game?.lastAction?.message;
  const result = game?.result;
  // Let one persistent status node speak only new actions, including
  // terminal draw claims that do not add a move.
  useEffect(() => {
    const last = previous.current;
    if (last === undefined || ply === undefined) setAnnouncement("");
    else if (ply < last)
      setAnnouncement(
        ply
          ? "Last move undone. Turn " + ply + "."
          : "Back to the starting position.",
      );
    else if (action && (ply > last || result))
      setAnnouncement("Turn " + ply + ". " + action);
  }, [ply, action, result]);
  useEffect(() => {
    const query = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  useEffect(() => {
    const last = previous.current;
    previous.current = ply;
    const play =
      last !== undefined &&
      ply !== undefined &&
      ply > last &&
      battle === ply &&
      !reduced &&
      mode !== "reduced";
    setPlaying(play);
    if (!play) return;
    const timer = setTimeout(
      () => setPlaying(false),
      mode === "compact" ? 300 : 1300,
    );
    return () => clearTimeout(timer);
  }, [ply, battle, mode, reduced]);
  const skip = () => setPlaying(false);
  return {
    skip,
    announcement,
    motion: playing ? mode : "reduced",
    controls: (
      <div className="flex flex-wrap items-center gap-2 text-sm text-stone-200">
        <label>
          Feedback{" "}
          <select
            value={reduced ? "reduced" : mode}
            disabled={reduced}
            onChange={(e) => setMode(e.target.value)}
            className="rounded bg-stone-800 p-2"
          >
            <option value="standard">Standard</option>
            <option value="compact">Compact</option>
            <option value="reduced">Reduced motion</option>
          </select>
        </label>
        <button
          className="rounded border border-stone-600 p-2 disabled:opacity-50"
          disabled={!playing}
          onClick={(e) => {
            e.currentTarget.parentElement?.querySelector("select")?.focus();
            skip();
          }}
        >
          Skip animation
        </button>
      </div>
    ),
  };
}
