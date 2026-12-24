"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  type Square,
  type PromotionKind,
  isWhite,
  squareName,
  sameSquare,
} from "@/lib/chess";
import { type Difficulty, type GameKind } from "@/lib/game";
import type { Intention } from "@/lib/game/types";
import type { PublicGame } from "@/lib/game/publicState";
import { useLocalGame } from "@/hooks/useLocalGame";
import { useOnlineMatch } from "@/hooks/useOnlineMatch";
import { useComputerTurn } from "@/hooks/useComputerTurn";
import { Court } from "./chess/Court";
import { Board } from "@/components/chess/Board";
import { Promotion } from "@/components/chess/Promotion";
import { GameHistory } from "@/components/chess/GameHistory";
import { clearLocalGame, readLocalSave } from "@/hooks/localSave";
import { statusText } from "@/components/chess/statusText";
import { BattlePanel } from "@/components/chess/BattlePanel";
import { AttackPreview } from "./chess/Combat";
import { useFeedback } from "./chess/Feedback";
import { battleMoves, battleTarget } from "@/lib/battle/moves";
const button =
  "rounded border border-stone-600 px-4 py-2 text-sm text-stone-200 hover:bg-stone-900 disabled:opacity-40";
export default function ChessBoard() {
  const [pilot, setPilot] = useState(false);
  const [kind, setKind] = useState<GameKind | null>(null),
    [difficulty, setDifficulty] = useState<Difficulty>("normal"),
    [selected, setSelected] = useState<Square | null>(null),
    [preview, setPreview] = useState<Intention | null>(null),
    [promotion, setPromotion] = useState<Intention | null>(null),
    [message, setMessage] = useState("Choose how you would like to play."),
    [notice, setNotice] = useState(""),
    [confirming, setConfirming] = useState<(() => void) | null>(null);
  const local = useLocalGame(),
    online = useOnlineMatch(),
    { open, leave } = online,
    { restoreSaved, save } = local;
  const onlineVersion = online.remote?.version,
    localRevision = local.game?.revision;
  const [selectionVersion, setSelectionVersion] = useState({
    onlineVersion,
    localRevision,
  });
  // Clear interactions from the previous board before rendering a new version.
  if (
    selectionVersion.onlineVersion !== onlineVersion ||
    selectionVersion.localRevision !== localRevision
  ) {
    setSelectionVersion({ onlineVersion, localRevision });
    setSelected(null);
    setPreview(null);
    setPromotion(null);
  }
  // Null while an online match opens or the local engine loads.
  const visible: PublicGame | null =
      kind === "online" ? (online.remote?.state ?? null) : local.view,
    side =
      kind === "online"
        ? online.remote?.playerSide
        : kind === "local"
          ? visible?.sideToMove
          : "white";
  const { thinking: computerThinking, failure: computerFailure } =
    useComputerTurn(
      local.game,
      local.engine,
      kind === "computer",
      difficulty,
      local.submit,
      setMessage,
    );
  const court = visible?.court;
  const myTurn =
    !!visible &&
    !!side &&
    side === visible.sideToMove &&
    visible.status === "active" &&
    !computerThinking &&
    !(
      kind === "online" &&
      (!online.remote ||
        online.remote.waitingForOpponent ||
        online.busy ||
        online.retryable)
    );
  const moves = useMemo(
    () =>
      selected && side && visible
        ? battleMoves(
            visible.board,
            ...selected,
            side === "white",
            visible.rights,
          )
        : [],
    [selected, side, visible],
  );
  useEffect(() => {
    const id = new URLSearchParams(location.search).get("match");
    if (id) {
      // Start the invite after mount. Cleanup cancels a discarded mount
      // before it can open a second request.
      const timer = window.setTimeout(() => {
        setKind("online");
        void open(id);
      }, 0);
      return () => window.clearTimeout(timer);
    }
    // Only a stored game pulls in the rules engine before a mode is chosen.
    if (readLocalSave())
      void restoreSaved().then((saved) => {
        if (!saved) return;
        setPilot(!!saved.game.court);
        setDifficulty(saved.difficulty);
        setKind(saved.mode);
        setMessage("Your game has been restored.");
      });
  }, [open, restoreSaved]);
  // Keep local and computer games across reloads in this browser.
  useEffect(() => {
    if (kind === "local" || kind === "computer") save(kind, difficulty);
  }, [kind, difficulty, local.game, save]);
  // Only local and computer games are lost on reset; online matches stay on
  // the server.
  const inProgress =
    (kind === "local" || kind === "computer") &&
    !!local.game &&
    local.game.revision > 0 &&
    local.game.status === "active";
  const confirmDiscard = (action: () => void) => () =>
    inProgress ? setConfirming(() => action) : action();
  const clearUrl = () => history.replaceState({}, "", location.pathname);
  const start = (mode: "local" | "computer") => {
    leave();
    clearUrl();
    setSelected(null);
    setPreview(null);
    setPromotion(null);
    setNotice("");
    // Switch modes only once the fresh game exists, so the previous game is
    // never shown (or saved) under the new mode.
    void local.reset(pilot).then(() => {
      setKind(mode);
      setMessage("White to move.");
    });
  };
  const send = (intent: Intention | { type: "claim-draw" }) => {
    if (!myTurn || !side || court?.pending) return;
    if (
      court?.[side].rest?.sq &&
      "from" in intent &&
      sameSquare(intent.from, court[side].rest.sq) &&
      !window.confirm(
        "Break the knight’s leave? This cancels healing and costs 1 trust.",
      )
    )
      return;
    setNotice("");
    setSelected(null);
    setPreview(null);
    setPromotion(null);
    if (kind === "online") void online.send(intent);
    else
      setMessage(
        local.submit({ ...intent, side, revision: local.game!.revision })
          .message,
      );
  };
  const feedback = useFeedback(visible);
  const focusSquare = (sq: Square) =>
    document
      .querySelector<HTMLButtonElement>(`[data-square="${squareName(sq)}"]`)
      ?.focus();
  const promotes = (intent: Intention) =>
    visible?.board[intent.from[0]][intent.from[1]]?.toLowerCase() === "p" &&
    [0, 7].includes(intent.to[0]);
  const commit = (intent: Intention) => {
    if (promotes(intent)) setPromotion(intent);
    else {
      focusSquare(intent.to);
      send(intent);
    }
  };
  const cancel = () => {
    if (promotion) {
      focusSquare(promotion.to);
      setPromotion(null);
    } else if (preview) {
      focusSquare(preview.to);
      setPreview(null);
    } else setSelected(null);
  };
  const square = (sq: Square) => {
    if (!myTurn || promotion) return;
    setPreview(null);
    if (!court?.pending && selected && moves.some((m) => sameSquare(m, sq))) {
      const intent = { from: selected, to: sq };
      if (battleTarget(visible.board, selected, sq)) setPreview(intent);
      else commit(intent);
      return;
    }
    const p = visible.board[sq[0]][sq[1]];
    setSelected(p && (isWhite(p) ? "white" : "black") === side ? sq : null);
  };
  // Board squares are memoized; give them one stable handler that always
  // runs the latest square logic.
  const latestSquare = useRef(square);
  useEffect(() => {
    latestSquare.current = square;
  });
  const onSquare = useCallback((sq: Square) => latestSquare.current(sq), []);
  const chooseOpponent = () => {
    setPilot(false);
    clearLocalGame();
    leave();
    clearUrl();
    setKind(null);
    setSelected(null);
    setPreview(null);
    setPromotion(null);
    setNotice("");
    setMessage("Choose how you would like to play.");
  };
  const reset = () =>
    kind === "online" ? chooseOpponent() : start(kind ?? "local");
  if (!kind)
    return (
      <div className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center px-5 text-center">
        <h1 className="text-4xl font-light uppercase tracking-[.35em] text-amber-600">
          Chess
        </h1>
        <p className="mt-5 text-sm text-stone-400">
          Choose your opponent and start a game.
        </p>
        <div className="mt-8 grid w-full gap-3">
          <label className="flex cursor-pointer items-center gap-3 px-4 py-3 text-sm text-stone-200">
            <input
              type="checkbox"
              className="h-5 w-5 accent-amber-300"
              checked={pilot}
              onChange={(e) => setPilot(e.target.checked)}
            />
            Court Decisions (pilot) · applies to your next game in any mode
          </label>
          <button
            className={button + " py-4 text-left"}
            onClick={() => start("local")}
          >
            Play here
            <span className="block text-xs text-stone-400">
              Two players on one board
            </span>
          </button>
          <div className="rounded border border-stone-600">
            <button
              className="w-full px-4 py-4 text-left text-stone-200"
              onClick={() => start("computer")}
            >
              Play computer
              <span className="block text-xs text-stone-400">
                You play White
              </span>
            </button>
            <label className="flex items-center gap-3 border-t border-stone-700 px-4 py-2 text-xs text-stone-300">
              Difficulty
              <select
                aria-label="Difficulty"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as Difficulty)}
                className="rounded bg-stone-900 p-2"
              >
                <option value="easy">Easy</option>
                <option value="normal">Normal</option>
                <option value="advanced">Advanced</option>
              </select>
            </label>
          </div>
          <button
            className={button + " py-4 text-left"}
            onClick={() => {
              setKind("online");
              void open(undefined, pilot);
            }}
          >
            Play online
            <span className="block text-xs text-stone-400">
              Create a private invite game
            </span>
          </button>
        </div>
        <p role="status" className="mt-5 text-sm text-stone-300">
          {message}
        </p>
      </div>
    );
  if (!visible)
    return (
      <div className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center px-5 text-center">
        <h1 className="text-3xl font-light uppercase tracking-widest text-amber-600">
          Chess
        </h1>
        <p role="status" className="mt-5 text-sm text-stone-300">
          {kind === "online"
            ? online.error || "Opening the match…"
            : "Loading the board…"}
        </p>
        <button className={button + " mt-6"} onClick={chooseOpponent}>
          Choose opponent
        </button>
      </div>
    );
  const status = statusText({
    game: visible,
    kind,
    online,
    computerThinking,
    message,
  });
  const currentBattle = visible.battle?.ply === visible.moves.length;
  const showStatus =
    !currentBattle ||
    (status !== visible.lastAction?.message && status !== visible.result);
  return (
    <div
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          if (confirming) setConfirming(null);
          else if (feedback.motion !== "reduced" && !selected) feedback.skip();
          else cancel();
        }
      }}
      data-motion={feedback.motion}
      className="mx-auto flex min-h-screen w-full max-w-7xl flex-col items-center px-3 py-6 sm:px-6"
    >
      <h1 className="text-3xl font-light uppercase tracking-widest text-amber-600">
        Chess
      </h1>
      <div className="mt-6 grid w-full max-w-[1080px] grid-cols-1 gap-5 lg:grid-cols-[minmax(0,580px)_minmax(280px,360px)] lg:gap-8">
        <Board
          game={visible}
          selected={selected}
          moves={moves}
          flipped={kind === "online" && side === "black"}
          onSquare={onSquare}
        />
        <aside className="flex min-w-0 flex-col gap-3">
          {promotion && (
            <Promotion
              attacking={!!preview}
              onChoose={(p: PromotionKind) => {
                focusSquare(promotion.to);
                send({ ...promotion, promotion: p });
              }}
              onCancel={cancel}
            />
          )}
          {preview && myTurn && !promotion && (
            <AttackPreview
              game={visible}
              intent={preview}
              promotes={promotes(preview)}
              onAttack={() => commit(preview)}
              onCancel={cancel}
            />
          )}

          <div role="status" aria-atomic="true" className="sr-only">
            {feedback.announcement}
          </div>
          <div className="w-fit rounded-full border border-white/15 bg-white/10 px-4 py-2 text-sm font-bold text-stone-200">
            {visible.status === "finished"
              ? "Game Over"
              : `${visible.sideToMove === "white" ? "White" : "Black"} to Move`}
          </div>
          {court && (
            <Court
              game={visible}
              canChoose={myTurn}
              choose={(index) => {
                if (!myTurn || !court.pending) return;
                if (kind === "online")
                  void online.send({
                    type: "court",
                    encounter: court.pending.id,
                    option: index,
                  });
                else {
                  const engine = local.engine!,
                    game = local.game!;
                  setMessage(
                    local.submit(
                      engine.decision(game, engine.options(game)[index]),
                    ).message,
                  );
                }
                focusSquare(selected ?? [6, 4]);
              }}
            />
          )}
          <BattlePanel
            game={visible}
            inspecting={!!preview || !!promotion}
            selected={preview || promotion ? null : selected}
            moves={moves}
          />
          {feedback.controls}
          {(showStatus ||
            notice ||
            (kind === "computer" && computerFailure)) && (
            <div className="rounded border border-amber-500/45 bg-slate-950/80 px-4 py-3 text-sm text-stone-200">
              {showStatus && (
                <span
                  role={kind === "online" && online.error ? "alert" : undefined}
                >
                  {status}
                </span>
              )}

              {notice && (
                <span role="alert" className="mt-2 block text-stone-300">
                  {notice}
                </span>
              )}
              {kind === "computer" && computerFailure && (
                <span className="mt-2 block text-stone-400">
                  {computerFailure}
                </span>
              )}
            </div>
          )}

          {kind === "online" &&
            online.remote?.playerSide === "white" &&
            online.remote.waitingForOpponent && (
              <button
                className={button}
                onClick={() =>
                  void navigator.clipboard.writeText(location.href).then(
                    () =>
                      setNotice(
                        "Invite link copied. Your opponent will play Black.",
                      ),
                    () =>
                      setNotice("Copy the invite address from your browser."),
                  )
                }
              >
                Copy invite link
              </button>
            )}
          {kind === "online" &&
            online.remote?.playerSide === null &&
            online.remote.waitingForOpponent && (
              <button
                disabled={online.busy}
                className={button}
                onClick={() => void online.join()}
              >
                Join as Black{court ? " with Court Decisions" : ""}
              </button>
            )}
          {kind === "online" && online.retryable && (
            <button
              className={button}
              disabled={online.busy}
              onClick={() => void online.send()}
            >
              Retry connection
            </button>
          )}
          {(visible.drawClaims.threefold || visible.drawClaims.fiftyMove) &&
            visible.status === "active" && (
              <button
                disabled={!myTurn || !!court?.pending || !!promotion}
                className={button}
                onClick={() => send({ type: "claim-draw" })}
              >
                Claim draw
              </button>
            )}
          <GameHistory game={visible} />
          <div className="flex gap-2">
            <button
              className={button + " flex-1"}
              onClick={confirmDiscard(reset)}
            >
              {kind === "online" ? "Leave" : "New Game"}
            </button>
            <button
              className={button + " flex-1"}
              disabled={
                (kind !== "local" && !(kind === "computer" && court)) ||
                !local.canUndo
              }
              onClick={() => {
                setMessage(local.undo(kind === "computer"));
                setSelected(null);
                setPreview(null);
                setPromotion(null);
              }}
            >
              Undo
            </button>
          </div>
          <button className={button} onClick={confirmDiscard(chooseOpponent)}>
            Choose opponent
          </button>
          {confirming && (
            <div
              role="group"
              aria-label="Discard this game?"
              className="rounded border border-amber-500/45 px-4 py-3 text-sm text-stone-200"
            >
              <p>Discard this game? It cannot be recovered.</p>
              <div className="mt-2 flex gap-2">
                <button
                  className={button + " flex-1"}
                  onClick={() => {
                    setConfirming(null);
                    confirming();
                  }}
                >
                  Discard game
                </button>
                <button
                  autoFocus
                  className={button + " flex-1"}
                  onClick={() => setConfirming(null)}
                >
                  Keep playing
                </button>
              </div>
            </div>
          )}
          <details className="text-sm text-stone-300">
            <summary>Controls</summary>
            <p className="mt-2">
              Select a piece, then a highlighted destination. Tab to the board,
              then use the arrow keys (Home and End along a rank) and Enter to
              select. Choose a piece when promoting a pawn. Games here are kept
              in this browser if you reload.
            </p>
            <p className="mt-2">
              Select an enemy destination to inspect it. Confirm with Attack or
              press Escape to cancel. Both pieces roll a six-sided die: the
              attacker adds its attack, the defender its defence.{" "}
              {visible.dice.defenderWinsTies
                ? "If the attack total beats the defence total,"
                : "If the attack total is at least the defence total,"}{" "}
              the defender loses the difference in HP (at least{" "}
              {visible.dice.minDamage}) and is defeated at 0. Otherwise the
              attack is repelled and the attacker loses {visible.dice.repel} HP.
              A piece only takes the square when it defeats the defender. There
              is no check: defeat the enemy king to win. Select a piece to see
              its chance against each target.
            </p>
          </details>
        </aside>
      </div>
    </div>
  );
}
