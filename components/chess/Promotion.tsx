"use client";
import { useEffect, useRef, useState } from "react";
import type { PromotionKind } from "@/lib/chess";
export function Promotion({
  attacking,
  onChoose,
  onCancel,
}: {
  attacking: boolean;
  onChoose: (p: PromotionKind) => void;
  onCancel: () => void;
}) {
  const select = useRef<HTMLSelectElement>(null);
  const [piece, setPiece] = useState<PromotionKind>("q");
  useEffect(() => {
    select.current?.focus();
  }, []);
  return (
    <section
      aria-label="Choose promotion"
      className="rounded border border-stone-600 bg-stone-950 p-4 text-stone-100"
    >
      {attacking && <p>Promotion applies only on defeat.</p>}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onChoose(piece);
        }}
      >
        <label className="block" htmlFor="promotion">
          Promote pawn to
        </label>
        <select
          ref={select}
          id="promotion"
          value={piece}
          onChange={(e) => setPiece(e.target.value as PromotionKind)}
          className="my-4 w-full rounded bg-stone-800 p-3"
        >
          {[
            ["q", "Queen"],
            ["r", "Rook"],
            ["b", "Bishop"],
            ["n", "Knight"],
          ].map(([v, t]) => (
            <option value={v} key={v}>
              {t}
            </option>
          ))}
        </select>
        <div className="flex flex-wrap gap-3">
          <button type="submit" className="rounded border px-4 py-2">
            {attacking ? "Attack" : "Promote"}
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="rounded border px-4 py-2"
          >
            Cancel
          </button>
        </div>
      </form>
    </section>
  );
}
