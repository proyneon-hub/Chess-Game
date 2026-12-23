import {
  isWhite,
  pieceName,
  squareName,
  type Square,
  type Side,
} from "@/lib/chess";
import type {
  Action,
  GameState,
  MoveResult,
  MoveAttempt,
} from "@/lib/game/types";
import { rulesFor } from "./config";
import { event } from "@/lib/game/core";
import { allBattleMoves, battleTarget } from "./moves";

type Deed = {
  survived: number;
  defeated: string[];
  former?: string;
  promised: number;
  honored: number;
  supported?: number;
  offered?: boolean;
  titles: string[];
};
const sideState = () => ({
  actions: 0,
  trust: 0,
  choices: 0,
  last: 0,
  broken: false,
  crown: "waiting" as "waiting" | "queued" | "done",
  rest: null as null | { id: string; left: number },
  guard: "",
  volunteer: "",
  march: "",
});
type Council = ReturnType<typeof sideState>;
type Kind = "knight" | "protection" | "crown";
export type Decision = {
  type: "court";
  side: Side;
  revision: number;
  encounter: string;
  choice: string;
};
export type Court = {
  version: 1;
  white: Council;
  black: Council;
  deeds: Record<string, Deed>;
  pending?: { kind: Kind; id: string };
  journal: {
    action: Action;
    dice: number[];
    gameplay: number;
    effects: string[];
    pending?: string;
  }[];
};
export function newCourt(s: GameState): Court {
  return {
    version: 1,
    white: sideState(),
    black: sideState(),
    journal: [],
    deeds: Object.fromEntries(
      Object.keys(s.battle.units).map((id) => [
        id,
        { survived: 0, defeated: [], promised: 0, honored: 0, titles: [] },
      ]),
    ),
  };
}
export function roster(s: GameState, side: Side) {
  return s.board.flatMap((row, r) =>
    row.flatMap((piece, c) => {
      if (!piece || isWhite(piece) !== (side === "white")) return [];
      const id = s.pieceIds[r][c]!,
        u = s.battle.units[id],
        sq: Square = [r, c];
      return [
        {
          id,
          piece,
          kind: piece.toLowerCase(),
          sq,
          u,
          d: s.court!.deeds[id],
          label: `${pieceName(piece)} ${squareName(sq)} · ${u.hp}/${u.maxHp} HP`,
        },
      ];
    }),
  );
}
type Option = {
  key: string;
  label: string;
  detail: string;
  target?: string;
  disabled?: boolean;
};
export function options(s: GameState, kind = s.court?.pending?.kind): Option[] {
  if (!kind) return [];
  const side = s.sideToMove,
    c = s.court![side],
    all = roster(s, side),
    allies = all.filter((p) => p.kind !== "k");
  if (kind === "knight") {
    const p = allies.find(
      (p) =>
        p.kind === "n" && p.u.hp === 1 && p.d.defeated.length && !p.d.offered,
    );
    return p
      ? [
          {
            key: "leave",
            label: "Grant leave",
            target: p.id,
            detail:
              p.label +
              " · Rest for two friendly actions to heal 1 HP and gain 1 trust. Moving early costs 1 trust.",
          },
          {
            key: "ready",
            label: "Keep the knight ready",
            target: p.id,
            detail: "No change to HP or trust.",
          },
        ]
      : [];
  }
  if (kind === "protection") {
    const minimum = Math.max(1, (rulesFor(s).battle.minDamage ?? 1) - 1);
    const wounded = allies
      .filter((p) => p.u.hp > minimum && p.u.hp < p.u.maxHp)
      .sort(
        (a, b) =>
          b.d.survived - a.d.survived ||
          b.d.defeated.length - a.d.defeated.length,
      );
    if (wounded.length < 2 || c.guard) return [];
    return [
      ...[wounded[0], wounded.at(-1)!].map((p, i) => ({
        key: "guard",
        target: p.id,
        label: i ? "Protect the other piece" : "Protect the veteran",
        detail:
          p.label +
          " · " +
          p.d.survived +
          " battles survived. Next enemy hit before your turn deals 1 less damage (minimum 1).",
      })),
      { key: "decline", label: "Decline", detail: "No guard." },
    ];
  }
  if (c.crown !== "queued" || !allies.length) return [];
  const helper = allies.find((p) => p.d.supported !== undefined);
  const march = allies.filter((p) => p.u.hp >= 2);
  if (!march.length && !(helper && c.trust > 0)) return [];
  return [
    {
      key: "volunteer",
      target: helper?.id,
      label: "Ask for volunteers",
      disabled: !helper || c.trust <= 0,
      detail:
        (helper
          ? helper.label +
            " received protection on ply " +
            helper.d.supported +
            ". "
          : "No living protected ally. ") +
        (c.trust <= 0
          ? (c.broken ? "A broken promise cost trust. " : "") +
            "Positive trust required. "
          : "") +
        "Spend 1 trust for +1 king defence against the next attack before your turn.",
    },
    ...march.map((p) => ({
      key: "march",
      target: p.id,
      label: "Order a forced march",
      detail:
        p.label +
        " · +1 attack this turn. Attacking costs 1 trust and 1 HP if alive (minimum 1).",
    })),
    ...(!march.length
      ? [
          {
            key: "march",
            disabled: true,
            label: "Order a forced march",
            detail: "Requires an ally with 2 HP or more.",
          },
        ]
      : []),
    { key: "hold", label: "Hold formation", detail: "No change." },
  ];
}
export const optionId = (o: Option) => o.key + (o.target ? "/" + o.target : "");
export function decision(s: GameState, o: Option): Decision {
  return {
    type: "court",
    side: s.sideToMove,
    revision: s.revision,
    encounter: s.court!.pending!.id,
    choice: optionId(o),
  };
}
export function computerDecision(s: GameState) {
  const moves = allBattleMoves(s.board, s.sideToMove, s.rights);
  const opts = options(s).filter((o) => !o.disabled);
  const pick = opts.find((o) => {
    const uses = (m: MoveAttempt) =>
      s.pieceIds[m.from[0]][m.from[1]] === o.target;
    if (o.key === "leave") return moves.some((m) => !uses(m));
    if (o.key === "march")
      return moves.some((m) => uses(m) && battleTarget(s.board, m.from, m.to));
    return true;
  });
  return decision(s, pick!);
}
function trust(c: Council, n: number) {
  c.trust = Math.max(-2, Math.min(2, c.trust + n));
}
export function choose(state: GameState, a: Decision): MoveResult | null {
  const pending = state.court?.pending;
  if (
    !pending ||
    pending.id !== a.encounter ||
    eligibleKind(state) !== pending.kind
  )
    return null;
  const opt = options(state).find(
    (o) => !o.disabled && optionId(o) === a.choice,
  );
  if (!opt) return null;
  const s = structuredClone(state),
    court = s.court!,
    c = court[a.side],
    id = opt.target!,
    d = court.deeds[id];
  delete court.pending;
  c.last = c.actions;
  c.choices++;
  if (pending.kind === "knight") d.offered = true;
  if (pending.kind === "crown") c.crown = "done";
  switch (opt.key) {
    case "leave":
      c.rest = { id, left: 2 };
      d.promised++;
      break;
    case "guard":
      c.guard = id;
      d.supported = s.ply;
      break;
    case "volunteer":
      c.volunteer = roster(s, a.side).find((p) => p.kind === "k")!.id;
      trust(c, -1);
      break;
    case "march":
      c.march = id;
      break;
  }
  s.revision++;
  const message =
    a.side +
    " court · " +
    opt.label +
    (id ? " — " + roster(s, a.side).find((p) => p.id === id)!.label : "");
  event(s, message);
  s.lastAction = {
    requestAccepted: true,
    turnConsumed: false,
    boardChanged: false,
    resolution: "executed",
    message,
  };
  return { ...s.lastAction, state: s };
}
export function eligibleKind(s: GameState): Kind | undefined {
  const side = s.sideToMove,
    c = s.court![side],
    n = c.actions;
  if (c.rest || c.choices >= 4 || !s.battle.count) return;
  const late = n >= 26 || roster(s, side).length <= 7;
  if (late || n >= 11) {
    if (c.choices && n - c.last < (late ? 5 : 4)) return;
  } else if (n < 4 || c.choices) return;
  for (const kind of ["crown", "knight", "protection"] as const) {
    if (options(s, kind).length) return kind;
  }
}
export function effectiveUnit(s: GameState, id: string) {
  const { hp, maxHp, attack, defence } = s.battle.units[id];
  const u = { hp, maxHp, attack, defence };
  if (!s.court || s.terminal) return u;
  const own = s.court[s.sideToMove],
    enemy = s.court[s.sideToMove === "white" ? "black" : "white"];
  return {
    ...u,
    ...(own.march === id ? { attack: attack + 1, marching: true } : {}),
    ...(own.guard === id || enemy.guard === id ? { guarded: true } : {}),
    ...(own.volunteer === id || enemy.volunteer === id
      ? { defence: defence + 1, reinforced: true }
      : {}),
  };
}
// Called on the accepted private copy after the normal terminal checks.
export function progress(before: GameState, s: GameState, a: MoveAttempt) {
  const court = s.court!,
    c = court[a.side],
    next = court[s.sideToMove],
    units = s.battle.units;
  const id = before.pieceIds[a.from[0]][a.from[1]]!,
    b = s.battle.last?.ply === s.ply ? s.battle.last : null;
  const target = b ? before.pieceIds[b.target[0]][b.target[1]] : null;
  if (s.terminal) return;
  c.actions++;
  if (b && target) {
    for (const [fighter, foe, piece] of [
      [id, target, b.defender],
      [target, id, b.attacker],
    ]) {
      if (!units[fighter]) continue;
      const d = court.deeds[fighter];
      d.survived++;
      if (!units[foe]) {
        d.defeated.push(piece);
        if (piece.toLowerCase() === "r" && !d.titles.includes("Rookbreaker"))
          d.titles.push("Rookbreaker");
      }
    }
  }
  if (a.promotion && s.pieceIds[a.to[0]][a.to[1]] === id)
    court.deeds[id].former = before.board[a.from[0]][a.from[1]]!;
  if (c.march === id && b) {
    trust(c, -1);
    if (units[id]) units[id].hp = Math.max(1, units[id].hp - 1);
    event(
      s,
      a.side +
        " forced march cost 1 trust" +
        (units[id] ? " · " + units[id].hp + " HP left." : "."),
    );
  } else if (c.march) event(s, "Forced march expired unused.");
  c.march = "";
  if (next.guard)
    event(
      s,
      next.guard === target && b?.damage
        ? "Guard absorbed 1 damage."
        : "Guard expired unused.",
    );
  if (next.volunteer)
    event(
      s,
      next.volunteer === target
        ? "Volunteers reinforced the king."
        : "Volunteers stood down unused.",
    );
  next.guard = next.volunteer = "";
  for (const side of ["white", "black"] as const) {
    const team = court[side],
      rest = team.rest,
      all = roster(s, side),
      king = all.find((p) => p.kind === "k")!;
    if (
      team.crown === "waiting" &&
      king.u.hp * 4 <= king.u.maxHp &&
      all.length > 1
    )
      team.crown = "queued";
    const pawns = all.filter((p) => p.kind === "p");
    if (pawns.length === 1 && !pawns[0].d.titles.includes("Last Standard"))
      pawns[0].d.titles.push("Last Standard");
    if (!rest) continue;
    if (team === c && rest.id === id) {
      // A confirmed early recall is the only consequential follow-up.
      team.choices++;
      trust(team, -1);
      team.broken = true;
      event(s, side + " broke leave · −1 trust.");
    } else if (!units[rest.id])
      event(s, side + " knight fell on leave. Promise closed without penalty.");
    else if (team === c && --rest.left === 0) {
      const u = units[rest.id];
      u.hp = Math.min(u.maxHp, u.hp + 1);
      trust(team, 1);
      court.deeds[rest.id].honored++;
      event(s, side + " honored leave · knight healed 1 HP, +1 trust.");
    } else continue;
    team.rest = null;
  }
  const kind = eligibleKind(s);
  if (kind)
    court.pending = { kind, id: [s.sideToMove, next.actions, kind].join("/") };
}
