import type {
  BattleRecord,
  GameState,
  PublicEvent,
  Side,
} from "@/lib/game/types";
import type { Square } from "@/lib/chess";
import { positionKey } from "@/lib/chessRules";
import { rulesFor } from "@/lib/battle/config";
import { options, roster } from "../battle/court";
import { unitGrid } from "@/lib/battle/resolve";
const square = (s: Square | null): Square | null => (s ? [s[0], s[1]] : null);
const publicBattle = (b: BattleRecord) => ({
  ply: b.ply,
  from: square(b.from)!,
  target: square(b.target)!,
  attacker: b.attacker,
  defender: b.defender,
  attackRoll: b.attackRoll,
  defenceRoll: b.defenceRoll,
  attackTotal: b.attackTotal,
  defenceTotal: b.defenceTotal,
  damage: b.damage,
  attackerHp: b.attackerHp,
  defenderHp: b.defenderHp,
  outcome: b.outcome,
});
// Link effects to current squares. Persistent identifiers, journal and RNG
// stay private. Option indices are scoped to the exact match version.
function publicCourt(s: GameState) {
  const court = s.court!;
  const team = (side: Side) => {
    const c = court[side],
      pieces = roster(s, side);
    const at = (id: string) => pieces.find((p) => p.id === id)?.sq ?? null;
    return {
      trust: c.trust,
      rest: c.rest ? { sq: at(c.rest.id), left: c.rest.left } : null,
      guard: at(c.guard),
      march: at(c.march),
      volunteer: at(c.volunteer),
      pieces: pieces.map(({ sq, label, d }) => ({
        sq,
        label,
        d: {
          survived: d.survived,
          defeated: [...d.defeated],
          titles: [...d.titles],
          promised: d.promised,
          honored: d.honored,
          former: d.former,
          supported: d.supported,
        },
      })),
    };
  };
  return {
    version: 1 as const,
    white: team("white"),
    black: team("black"),
    pending: court.pending
      ? { kind: court.pending.kind, id: court.pending.id }
      : null,
    options: options(s).map(({ label, detail, disabled }) => ({
      label,
      detail,
      disabled: !!disabled,
    })),
  };
}
/** What both players may see. Piece ids and the dice state stay private. */
export function publicState(s: GameState) {
  const rules = rulesFor(s).battle,
    b = s.battle.last;
  // Every nested record is allowlisted too. Future private fields stay private.
  return {
    ...(s.court ? { court: publicCourt(s) } : {}),
    board: s.board.map((r) => r.map((p) => p)),
    // The game's own dice rules, so the browser shows this game's odds.
    dice: {
      die: rules.die,
      repel: rules.repel,
      minDamage: rules.minDamage ?? 1,
      defenderWinsTies: rules.defenderWinsTies ?? false,
    },
    units: unitGrid(s),
    battle: b ? publicBattle(b) : null,
    sideToMove: s.sideToMove,
    status: s.status,
    result: s.result,
    terminal: s.terminal
      ? {
          reason: s.terminal.reason,
          winner: s.terminal.winner,
          terminalPly: s.terminal.terminalPly,
        }
      : null,
    rights: {
      castling: {
        white: {
          king: s.rights.castling.white.king,
          queen: s.rights.castling.white.queen,
        },
        black: {
          king: s.rights.castling.black.king,
          queen: s.rights.castling.black.queen,
        },
      },
      enPassant: square(s.rights.enPassant),
      halfmove: s.rights.halfmove,
      fullmove: s.rights.fullmove,
    },
    lastMove: s.lastMove
      ? ([square(s.lastMove[0])!, square(s.lastMove[1])!] as [Square, Square])
      : null,
    moves: s.moves.map((m) => ({
      number: m.number,
      ...(m.combat
        ? {
            combat: {
              ...publicBattle(m.combat),
              attackerBefore: m.combat.attackerBefore,
              defenderBefore: m.combat.defenderBefore,
            },
          }
        : {}),
      text: m.text,
      message: m.message,
    })),
    events: s.events.map((e, i): PublicEvent => ({
      seq: i + 1,
      ply: e.ply,
      message: e.message,
      square: square(e.square),
    })),
    lastAction: s.lastAction
      ? {
          requestAccepted: s.lastAction.requestAccepted,
          turnConsumed: s.lastAction.turnConsumed,
          boardChanged: s.lastAction.boardChanged,
          resolution: s.lastAction.resolution,
          message: s.lastAction.message,
        }
      : null,
    drawClaims: {
      threefold:
        (s.positions[positionKey(s.board, s.sideToMove, s.rights)] ?? 0) >= 3,
      fiftyMove: s.rights.halfmove >= 100,
    },
  };
}
export type PublicGame = ReturnType<typeof publicState>;
export type PublicMatch = {
  id: string;
  playerSide: Side | null;
  waitingForOpponent: boolean;
  version: number;
  state: PublicGame;
};
