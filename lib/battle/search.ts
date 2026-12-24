import {
  type Board,
  type ChessRights,
  type Side,
  applyMove,
  isWhite,
  squareName,
} from "@/lib/chess";
import { material, nextRights, positionKey } from "@/lib/chessRules";
import { evaluateBoard } from "@/lib/ai/evaluate";
import { type BattleMove, allBattleMoves, battleTarget } from "./moves";
import {
  BATTLE_RULES,
  type BattleRules,
  type BattleUnit,
  type UnitGrid,
  freshUnit,
  odds,
  strike,
} from "./stats";

export type BattleSearchInput = {
  board: Board;
  rights: ChessRights;
  side: Side;
  units: UnitGrid;
  depth: number;
  budgetMs: number;
  maxNodes?: number;
  /** Estimate the available strike at the horizon instead of extending it. */
  tacticalHorizon?: boolean;
  /** Recent quiet king moves, used only for choosing between similar defences. */
  recentRoutes?: string[];
  /** Live counts since the last irreversible move, including every HP change. */
  positions?: Record<string, number>;
  /** Play a random move among those within this many centipawns of the best. */
  spreadCp?: number;
  battle?: BattleRules;
};
export type BattleSearchResult = {
  moves: BattleMove[];
  completedDepth: number;
  nodes: number;
  elapsedMs: number;
};
type Node = { board: Board; units: UnitGrid; rights: ChessRights };
type Odds = ReturnType<typeof odds>;
/** Dice odds depend on four small integers; a search asks for them often. */
function oddsCache(rules: BattleRules) {
  const seen = new Map<number, Odds>();
  return (a: BattleUnit, d: BattleUnit): Odds => {
    const key =
      (d.guarded ? 10000000 : 0) +
      a.attack * 100000 +
      d.defence * 1000 +
      d.hp * 10 +
      (a.hp <= rules.repel ? 1 : 0);
    let o = seen.get(key);
    if (!o) seen.set(key, (o = odds(a, d, rules)));
    return o;
  };
}
const WIN = 1000000,
  KING_HP = 220,
  WOUND = 0.6;

/** White's advantage: chess evaluation, less what each side's wounds cost. */
export function evaluateBattle(board: Board, units: UnitGrid): number {
  let score = evaluateBoard(board);
  for (let r = 0; r < 8; r++)
    for (let c = 0; c < 8; c++) {
      const p = board[r][c],
        u = units[r][c];
      if (!p || !u) continue;
      const kind = p.toLowerCase(),
        lost = u.maxHp - u.hp,
        cost =
          kind === "k"
            ? KING_HP * lost
            : material[kind] * WOUND * (lost / u.maxHp);
      score += isWhite(p) ? -cost : cost;
      // Pawns one push away force a response even at the horizon.
      if (kind === "p" && r === (isWhite(p) ? 1 : 6))
        score += isWhite(p) ? 140 : -140;
    }
  return score;
}
// In a material advantage, bring the king into range to cut off retreats.
function endgamePressure(n: Node) {
  const kings = [null, null] as ([number, number] | null)[];
  const strength = [0, 0];
  for (let r = 0; r < 8; r++)
    for (let c = 0; c < 8; c++) {
      const p = n.board[r][c];
      if (!p) continue;
      const index = Number(!isWhite(p));
      if (p.toLowerCase() === "k") kings[index] = [r, c];
      else strength[index] += worth(p, n.units[r][c]!);
    }
  const lead = strength[0] - strength[1];
  if (Math.abs(lead) < 300) return 0;
  const [wr, wc] = kings[0]!,
    [br, bc] = kings[1]!;
  const [r, c] = lead > 0 ? [br, bc] : [wr, wc];
  const distance = Math.max(Math.abs(wr - br), Math.abs(wc - bc));
  const edge = Math.min(r, c, 7 - r, 7 - c);
  return Math.sign(lead) * (30 * (7 - distance) + 25 * (3 - edge));
}

const worth = (p: string, u: BattleUnit) =>
  p.toLowerCase() === "k"
    ? KING_HP * u.maxHp
    : material[p.toLowerCase()] * (1 - WOUND + (WOUND * u.hp) / u.maxHp);
/** Expected material swing of one attack, for ordering only. */
function expectedGain(
  n: Node,
  m: BattleMove,
  rules: BattleRules,
  chances: (a: BattleUnit, d: BattleUnit) => Odds,
): number {
  const t = battleTarget(n.board, m.from, m.to);
  if (!t) return 0;
  const a = n.units[m.from[0]][m.from[1]]!,
    d = n.units[t[0]][t[1]]!,
    attacker = n.board[m.from[0]][m.from[1]]!,
    defender = n.board[t[0]][t[1]]!,
    o = chances(a, d),
    perHp = (p: string, u: BattleUnit) =>
      p.toLowerCase() === "k"
        ? KING_HP
        : (material[p.toLowerCase()] * WOUND) / u.maxHp;
  return (
    o.defeat * (defender.toLowerCase() === "k" ? WIN / 4 : worth(defender, d)) +
    o.wound * o.woundDamage * perHp(defender, d) -
    (o.repel - o.fall) * rules.repel * perHp(attacker, a) -
    o.fall * (attacker.toLowerCase() === "k" ? WIN / 4 : worth(attacker, a))
  );
}
const cloneUnits = (units: UnitGrid) => units.map((row) => [...row]);
/** The piece advances (after a defeat, or with no battle at all). */
function advance(n: Node, m: BattleMove, rules: BattleRules): Node {
  const t = battleTarget(n.board, m.from, m.to);
  let board = n.board;
  const units = cloneUnits(n.units);
  if (t) {
    board = board.map((row) => [...row]);
    board[t[0]][t[1]] = null;
    units[t[0]][t[1]] = null;
  }
  const castle =
    board[m.from[0]][m.from[1]]!.toLowerCase() === "k" &&
    Math.abs(m.to[1] - m.from[1]) === 2;
  board = applyMove(board, m.from, m.to, m.promotion, {
    ...n.rights,
    enPassant: null,
  });
  units[m.to[0]][m.to[1]] = m.promotion
    ? freshUnit(board[m.to[0]][m.to[1]]!, rules)
    : units[m.from[0]][m.from[1]];
  units[m.from[0]][m.from[1]] = null;
  if (castle) {
    const rookFrom = m.to[1] === 6 ? 7 : 0,
      rookTo = m.to[1] === 6 ? 5 : 3;
    units[m.from[0]][rookTo] = units[m.from[0]][rookFrom];
    units[m.from[0]][rookFrom] = null;
  }
  return { board, units, rights: nextRights(n.board, n.rights, m) };
}
// For a fixed move the surviving HP pair determines the entire next state.
// Overkill rolls coalesce, but distinct wounds and repels never do.
export function outcomes(
  n: Node,
  m: BattleMove,
  rules: BattleRules = BATTLE_RULES,
) {
  return moveOutcomes(n, m, rules, (a, d) => strikeDistribution(a, d, rules));
}

function moveOutcomes(
  n: Node,
  m: BattleMove,
  rules: BattleRules,
  distribution: ReturnType<typeof distributionCache>,
) {
  const results = rawOutcomes(n, m, rules, distribution);
  const actor = n.units[m.from[0]][m.from[1]]!;
  if (
    !n.units.some((row) =>
      row.some((u) => u?.guarded || u?.marching || u?.reinforced),
    )
  )
    return results;
  for (const { node } of results) {
    node.units = node.units.map((row, r) =>
      row.map((u, c) => {
        if (!u) return null;
        // Our own protection lasts through the reply.
        if (
          (u.guarded || u.reinforced) &&
          isWhite(node.board[r][c]!) === (m.side === "white")
        )
          return u;
        const { guarded, reinforced, marching, ...base } = u;
        if (reinforced) base.defence--;
        if (marching) base.attack--;
        return base;
      }),
    );
    if (
      actor.marching &&
      battleTarget(n.board, m.from, m.to) &&
      hasKing(node, m.side) &&
      hasKing(node, opposite(m.side))
    ) {
      const [r, c] = node.board[m.from[0]][m.from[1]] ? m.from : m.to;
      const unit = node.units[r][c];
      if (unit && isWhite(node.board[r][c]!) === (m.side === "white"))
        unit.hp = Math.max(1, unit.hp - 1);
    }
  }
  return results;
}
// Cache dice distributions, never boards, unit objects, or move outcomes.
function strikeDistribution(a: BattleUnit, d: BattleUnit, rules: BattleRules) {
  const groups = new Map<
    string,
    { attackerHp: number; defenderHp: number; count: number }
  >();
  for (let i = 1; i <= rules.die; i++)
    for (let j = 1; j <= rules.die; j++) {
      const { attackerHp, defenderHp } = strike(a, d, i, j, rules);
      const key = attackerHp + "," + defenderHp,
        group = groups.get(key);
      if (group) group.count++;
      else groups.set(key, { attackerHp, defenderHp, count: 1 });
    }
  return Array.from(groups.values(), ({ attackerHp, defenderHp, count }) => ({
    attackerHp,
    defenderHp,
    p: count / rules.die ** 2,
  }));
}

function distributionCache(rules: BattleRules) {
  const distributions = new Map<
    string,
    ReturnType<typeof strikeDistribution>
  >();
  return (a: BattleUnit, d: BattleUnit) => {
    const key = `${a.attack - d.defence},${a.hp},${d.hp},${Number(!!d.guarded)}`;
    let result = distributions.get(key);
    if (!result) {
      result = strikeDistribution(a, d, rules);
      distributions.set(key, result);
    }
    return result;
  };
}

function rawOutcomes(
  n: Node,
  m: BattleMove,
  rules: BattleRules,
  distribution: ReturnType<typeof distributionCache>,
) {
  const t = battleTarget(n.board, m.from, m.to);
  if (!t) return [{ p: 1, node: advance(n, m, rules) }];
  const [r, c] = m.from,
    a = n.units[r][c]!,
    d = n.units[t[0]][t[1]]!;
  return distribution(a, d).map(({ attackerHp, defenderHp, p }) => {
    if (!defenderHp) return { p, node: advance(n, m, rules) };
    const units = cloneUnits(n.units),
      rights = {
        ...n.rights,
        enPassant: null,
        halfmove: 0,
        fullmove: n.rights.fullmove + Number(m.side === "black"),
      };
    let board = n.board;
    units[t[0]][t[1]] = { ...d, hp: defenderHp };
    units[r][c] = attackerHp ? { ...a, hp: attackerHp } : null;
    if (!attackerHp) {
      board = n.board.map((row) => [...row]);
      board[r][c] = null;
      if (r === (m.side === "white" ? 7 : 0) && (c === 0 || c === 7))
        rights.castling = {
          ...rights.castling,
          [m.side]: {
            ...rights.castling[m.side],
            [c === 0 ? "queen" : "king"]: false,
          },
        };
    }
    return { p, node: { board, units, rights } };
  });
}

const opposite = (s: Side): Side => (s === "white" ? "black" : "white");
const hasKing = (n: Node, s: Side) =>
  n.board.some((row) => row.includes(s === "white" ? "K" : "k"));
const route = (m: BattleMove) => squareName(m.from) + " → " + squareName(m.to);

export function searchBattle(
  input: BattleSearchInput,
  random: () => number = Math.random,
): BattleSearchResult {
  const start = performance.now(),
    deadline = start + input.budgetMs,
    rules = input.battle ?? BATTLE_RULES,
    chances = oddsCache(rules),
    distribution = distributionCache(rules),
    timeout = {};
  let nodes = 0,
    completedDepth = 0;
  const root: Node = input,
    side = input.side,
    tacticalHorizon = input.tacticalHorizon,
    sparse = root.board.flat().filter(Boolean).length <= 6;
  const ordered = (n: Node, s: Side) =>
    allBattleMoves(n.board, s, n.rights, true)
      .map((m) => ({ m, gain: expectedGain(n, m, rules, chances) }))
      .sort((a, b) => b.gain - a.gain)
      .map((x) => x.m);
  const legal =
    hasKing(root, side) && hasKing(root, opposite(side))
      ? ordered(root, side)
      : [];
  // The reducer clears its position counts on every HP change. Only a
  // reversible prefix can see those counts or earlier nodes on this path.
  const path: string[] = [];
  function visits(n: Node, s: Side, ply: number) {
    if (n.rights.halfmove < ply) return 0;
    const key = positionKey(n.board, s, n.rights);
    return (input.positions?.[key] ?? 0) + path.filter((k) => k === key).length;
  }
  // For each root outcome, bound the immediate danger independently of
  // deeper positional scores. The opponent can choose a different strike
  // after observing the HP left by this particular roll.
  function danger(n: Node) {
    const other = opposite(side);
    if (!hasKing(n, side)) return { loss: 1, hp: 0 };
    if (!hasKing(n, other)) return { loss: -1, hp: 0 };
    if (n.rights.halfmove >= 150 || visits(n, other, 1) >= 4)
      return { loss: 0, hp: 0 };
    let loss = 0,
      hp = 0;
    for (const m of allBattleMoves(n.board, other, n.rights)) {
      if (n.board[m.to[0]][m.to[1]]?.toLowerCase() !== "k") continue;
      const d = n.units[m.to[0]][m.to[1]]!,
        o = chances(n.units[m.from[0]][m.from[1]]!, d);
      loss = Math.max(loss, o.defeat);
      hp = Math.max(hp, o.defeat * d.hp + o.wound * o.woundDamage);
    }
    return { loss, hp };
  }
  let ensuringFallback = true;
  function value(
    n: Node,
    s: Side,
    depth: number,
    ply: number,
    alpha: number,
    beta: number,
    extend: boolean,
  ): number {
    if (
      !ensuringFallback &&
      (nodes >= (input.maxNodes ?? Infinity) || performance.now() >= deadline)
    )
      throw timeout;
    nodes++;
    const other = opposite(s);
    if (!hasKing(n, s)) return -WIN + ply;
    if (!hasKing(n, other)) return WIN - ply;
    if (n.rights.halfmove >= 150 || visits(n, s, ply) >= 4) return 0;
    const moves = depth
      ? ordered(n, s)
      : allBattleMoves(n.board, s, n.rights, true);
    if (!moves.length) return 0;
    let best = -Infinity;
    if (!depth) {
      const mobility =
        moves.length -
        allBattleMoves(n.board, other, { ...n.rights, enPassant: null }).length;
      best =
        (s === "white" ? 1 : -1) * evaluateBattle(n.board, n.units) +
        2 * mobility;
      if (tacticalHorizon) {
        // The side to move at the horizon can use an existing attack before
        // its opponent can retreat. Use the exact dice odds to value that
        // opportunity without adding a full ply of reply generation.
        let strikeValue = 0;
        for (const move of moves)
          strikeValue = Math.max(
            strikeValue,
            expectedGain(n, move, rules, chances),
          );
        return (
          best +
          strikeValue * 0.5 +
          (sparse ? (s === "white" ? 1 : -1) * endgamePressure(n) : 0)
        );
      }
      if (!extend) return best;
      // One optional tactical continuation at the sparse horizon.
      alpha = Math.max(alpha, best);
      if (alpha >= beta) return best;
    }
    path.push(positionKey(n.board, s, n.rights));
    for (const m of moves) {
      if (!depth && !m.promotion && !battleTarget(n.board, m.from, m.to))
        continue;
      const outs = moveOutcomes(n, m, rules, distribution);
      let score = 0;
      // Only deterministic edges can inherit the parent alpha-beta window.
      for (const { p, node } of outs)
        score -=
          p *
          value(
            node,
            other,
            Math.max(0, depth - 1),
            ply + 1,
            p === 1 ? -beta : -Infinity,
            p === 1 ? -alpha : Infinity,
            depth > 0 && extend,
          );
      best = Math.max(best, score);
      alpha = Math.max(alpha, best);
      if (alpha >= beta) break;
    }
    path.pop();
    return best;
  }
  type Candidate = {
    move: BattleMove;
    score: number;
    loss: number;
    hp: number;
    repeat: number;
    backtrack: boolean;
  };
  let ranked: Candidate[] = [];
  try {
    for (let depth = 1; depth <= input.depth; depth++) {
      const scored: Candidate[] = [];
      for (const move of legal) {
        let score = 0,
          loss = 0,
          hp = 0,
          repeat = 0;
        for (const { node, p } of moveOutcomes(
          root,
          move,
          rules,
          distribution,
        )) {
          score -=
            p *
            value(
              node,
              opposite(side),
              depth - 1,
              1,
              -Infinity,
              Infinity,
              sparse && depth === 3,
            );
          if (input.depth > 1 && depth === 1) {
            const risk = danger(node);
            loss += p * risk.loss;
            hp += p * risk.hp;
            const [r, c] = move.from;
            if (
              root.board[r][c]?.toLowerCase() === "k" &&
              node.board[r][c] === root.board[r][c]
            )
              hp += p * (root.units[r][c]!.hp - node.units[r][c]!.hp);
          }
          if (p === 1) repeat = visits(node, opposite(side), 1);
        }
        if (depth > 1) {
          loss = ranked[scored.length].loss;
          hp = ranked[scored.length].hp;
        }
        // The two-ply search already accounts for damage from the reply.
        // Preserve the independent defeat-odds ranking at every depth.
        if (!tacticalHorizon || depth === 1) score -= KING_HP * hp;
        if (tacticalHorizon && repeat < 4) score -= 40 * repeat;
        const backtrack =
          root.board[move.from[0]][move.from[1]]?.toLowerCase() === "k" &&
          !battleTarget(root.board, move.from, move.to) &&
          !!input.recentRoutes?.includes(
            route({ ...move, from: move.to, to: move.from }),
          );
        scored.push({ move, score, loss, hp, repeat, backtrack });
        ensuringFallback = false;
        // An interrupted first pass can use only fully resolved actions.
        if (depth === 1) ranked = scored;
      }
      ranked = scored;
      completedDepth = depth;
    }
  } catch (e) {
    if (e !== timeout) throw e;
  }
  ranked.sort(
    (a, b) =>
      a.loss - b.loss ||
      b.score - a.score ||
      a.repeat - b.repeat ||
      Number(a.backtrack) - Number(b.backtrack),
  );
  // Keep the score window anchored to the best move (no chained ties).
  // Route memory never changes draw counts or overrides a safer defence.
  const best = ranked[0];
  if (best?.backtrack && !best.move.promotion) {
    const alternate = ranked.find(
      (c) =>
        !c.backtrack &&
        root.board[c.move.from[0]][c.move.from[1]]?.toLowerCase() === "k" &&
        c.loss === best.loss &&
        c.hp <= best.hp &&
        c.repeat <= best.repeat &&
        c.score >= best.score - 20 &&
        !battleTarget(root.board, c.move.from, c.move.to),
    );
    if (alternate)
      ranked = [alternate, ...ranked.filter((c) => c !== alternate)];
  }
  if (input.spreadCp && ranked.length > 1) {
    const pool = ranked.filter(
      (c) =>
        c.loss === ranked[0].loss &&
        c.score >= ranked[0].score - input.spreadCp!,
    );
    const pick = pool[Math.floor(random() * pool.length)];
    ranked = [pick, ...ranked.filter((c) => c !== pick)];
  }
  const done = new Set(ranked.map((c) => c.move));
  return {
    moves: [...done, ...legal.filter((m) => !done.has(m))],
    completedDepth,
    nodes,
    elapsedMs: performance.now() - start,
  };
}
