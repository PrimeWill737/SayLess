"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ReportControl } from "@/features/rooms/report-control";
import { FancyLoader, PageSkeleton } from "@/components/loaders";
import { readJsonSafe } from "@/lib/http/read-json";
import {
  createTurnDeck,
  getNextDeckCard,
} from "@/features/game-engine/turn-deck";

type GameData = {
  game: {
    id: string;
    mode: string;
    playlistMode: string;
    status: string;
    currentRound: number;
    maxRounds: number;
  };
  turn: {
    id: string;
    teamId: string;
    teamName: string;
    activePlayerId: string;
    activePlayerName: string;
    startedAt: string;
    endsAt: string;
    status: string;
    isDescriber: boolean;
    currentCardIndex?: number;
    wordReadyAt?: string | null;
  } | null;
  card: {
    id: string;
    targetWord: string;
    forbiddenWords: string[];
    category: string;
  } | null;
  question: {
    id: string;
    mode: string;
    prompt: string;
    choices: string[] | null;
    clues?: unknown;
    forbiddenWords?: string[] | null;
    answer?: string;
    explanation?: string;
    hint?: { firstLetter: string; answerLength: number; label?: string };
  } | null;
  answers?: {
    id: string;
    mode: string;
    prompt: string;
    answer: string;
    explanation: string | null;
    clues: unknown;
  }[];
  preloaded: {
    id: string;
    targetWord?: string;
    forbiddenWords?: string[] | null;
    category?: string;
    mode?: string;
    prompt?: string;
    choices?: string[] | null;
    clues?: unknown;
    answer?: string;
    explanation?: string;
    hint?: { firstLetter: string; answerLength: number; label?: string };
  }[];
  scores: { id: string; name: string; score: number }[];
  players: { id: string; name: string; teamId: string }[];
  playerId: string;
  serverNow: number;
};
type PromptCard = {
  id: string;
  targetWord?: string;
  forbiddenWords?: string[] | null;
  category?: string;
  mode?: string;
  prompt?: string;
  choices?: string[] | null;
  clues?: unknown;
  answer?: string;
  explanation?: string;
  hint?: { firstLetter: string; answerLength: number; label?: string };
};

export function PlayRoom({
  roomCode,
  isHost,
  initialCountdownUntil = null,
}: {
  roomCode: string;
  isHost: boolean;
  initialCountdownUntil?: number | null;
}) {
  const router = useRouter();
  const [data, setData] = useState<GameData | null>(null);
  const [error, setError] = useState("");
  const [clock, setClock] = useState(() => Date.now());
  const [clockOffset, setClockOffset] = useState(0);
  const [busy, setBusy] = useState(false);
  const [answerInput, setAnswerInput] = useState("");
  const [hintShown, setHintShown] = useState(false);
  const [cardColorIndex, setCardColorIndex] = useState(0);
  const [servicePaused, setServicePaused] = useState(false);
  const [roomActionBusy, setRoomActionBusy] = useState<
    "leave" | "end_game" | null
  >(null);
  const timeoutSent = useRef(false);
  const timeoutRequestRef = useRef(false);
  const turnIdRef = useRef<string | null>(null);
  const turnDeckRef = useRef<PromptCard[]>([]);
  const currentCardIndexRef = useRef(0);
  const shownPromptId = useRef<string | null>(null);
  const refreshSequence = useRef(0);
  const inFlightPatchesRef = useRef(0);
  const actionInFlightRef = useRef(false);
  const hasDataRef = useRef(false);
  const hasPreloadedRef = useRef(false);
  const lastSyncAtRef = useRef(0);
  const lastPatchAtRef = useRef(0);
  const consecutiveErrorsRef = useRef(0);

  const refresh = useCallback(
    async (includePreloaded = !hasPreloadedRef.current) => {
      const sequence = ++refreshSequence.current;
      const url = includePreloaded
        ? `/api/rooms/${roomCode}/play`
        : `/api/rooms/${roomCode}/play?preloaded=0`;
      const response = await fetch(url, {
        cache: "no-store",
      });
      const next = await readJsonSafe<
        GameData & {
          error?: string;
          roomEnded?: boolean;
          roomLobby?: boolean;
          removed?: boolean;
        }
      >(response);
      if (!next)
        throw new Error(
          "Game service returned an empty response. Please retry.",
        );
      if (next.roomEnded || next.removed) {
        router.replace("/");
        return;
      }
      if (next.roomLobby) {
        router.replace(`/room/${roomCode}`);
        return;
      }
      if (!response.ok)
        throw new Error(next.error ?? "Could not load game state.");
      if (
        sequence !== refreshSequence.current ||
        inFlightPatchesRef.current > 0
      )
        return;
      lastSyncAtRef.current = Date.now();
      consecutiveErrorsRef.current = 0;
      hasDataRef.current = true;
      const isNewTurn = next.turn?.id !== turnIdRef.current;
      let turnPreloaded = next.preloaded;
      let deckReconciled = false;
      if (isNewTurn) {
        turnIdRef.current = next.turn?.id ?? null;
        timeoutSent.current = false;
        turnDeckRef.current = createTurnDeck<PromptCard>(
          next.card ?? next.question,
          turnPreloaded,
        );
        currentCardIndexRef.current = 0;
        hasPreloadedRef.current = turnPreloaded.length > 0;
      }
      if (turnPreloaded.length > 0) hasPreloadedRef.current = true;
      if (
        !isNewTurn &&
        turnPreloaded.length > 0 &&
        turnDeckRef.current.length <= 1
      ) {
        turnDeckRef.current = createTurnDeck<PromptCard>(
          next.card ?? next.question,
          turnPreloaded,
        );
      }
      const serverPromptId = next.card?.id ?? next.question?.id;
      if (
        !isNewTurn &&
        serverPromptId &&
        turnDeckRef.current[currentCardIndexRef.current]?.id !== serverPromptId
      ) {
        turnDeckRef.current = createTurnDeck<PromptCard>(
          next.card ?? next.question,
          turnPreloaded,
        );
        currentCardIndexRef.current = 0;
        deckReconciled = true;
      }
      setClock(Date.now());
      setClockOffset(next.serverNow - Date.now());
      setData((prev) => {
        if (!prev || isNewTurn || next.game.status === "results") {
          return next;
        }
        return {
          ...next,
          preloaded:
            !deckReconciled && prev.preloaded.length > 0
              ? prev.preloaded
              : turnPreloaded,
        };
      });
      setServicePaused(false);
      setError("");
    },
    [roomCode, router],
  );

  useEffect(() => {
    let alive = true;
    let stream: EventSource | null = null;
    let timer: number | undefined;
    let polling = false;
    const poll = async (force = false) => {
      if (polling || inFlightPatchesRef.current > 0) return;
      if (!force && Date.now() - lastPatchAtRef.current < 1000) return;
      polling = true;
      try {
        await refresh(!hasPreloadedRef.current);
      } catch (cause) {
        if (!hasDataRef.current) {
          for (const delay of [450, 900]) {
            await new Promise((resolve) => window.setTimeout(resolve, delay));
            if (!alive) return;
            try {
              await refresh(true);
              return;
            } catch {
              // Continue retry loop before surfacing initial load error.
            }
          }
        }
        consecutiveErrorsRef.current += 1;
        if (alive && hasDataRef.current) {
          setServicePaused(true);
        }
        if (
          alive &&
          (!hasDataRef.current || consecutiveErrorsRef.current >= 3)
        ) {
          setError(
            cause instanceof Error ? cause.message : "Connection interrupted.",
          );
        }
      } finally {
        polling = false;
      }
    };
    void poll(true);
    stream = new EventSource(`/api/rooms/${roomCode}/events`);
    const onRoomEvent = (event: Event) => {
      const message = event as MessageEvent<string>;
      if (message.data) {
        try {
          const parsed = JSON.parse(message.data) as {
            type?: string;
          };
          if (parsed.type === "CONNECTED") return;
        } catch {
          // Ignore malformed event data and sync anyway.
        }
      }
      // Prompt and turn transitions should bypass the periodic poll throttle.
      void poll(true);
    };
    const onFocus = () => void poll(true);
    const onVisibility = () => {
      if (document.visibilityState === "visible") void poll(true);
    };
    stream.addEventListener("room", onRoomEvent);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    timer = window.setInterval(() => {
      if (Date.now() - lastSyncAtRef.current >= 900) {
        void poll();
      }
    }, 900);
    return () => {
      alive = false;
      stream?.removeEventListener("room", onRoomEvent);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
      stream?.close();
      if (timer !== undefined) window.clearInterval(timer);
    };
  }, [refresh, roomCode]);

  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 100);
    return () => window.clearInterval(timer);
  }, []);
  const promptId = data?.card?.id ?? data?.question?.id ?? null;
  useEffect(() => {
    if (!promptId || shownPromptId.current === promptId) return;
    if (shownPromptId.current !== null) {
      setCardColorIndex((index) => (index + 1) % 6);
      setAnswerInput("");
      setHintShown(false);
    }
    shownPromptId.current = promptId;
  }, [promptId]);
  const countdownTarget = data?.turn
    ? new Date(data.turn.wordReadyAt ?? data.turn.startedAt).getTime()
    : (initialCountdownUntil ?? 0);
  const countdownLeft = countdownTarget
    ? Math.max(0, Math.ceil((countdownTarget - (clock + clockOffset)) / 1000))
    : 0;
  const secondsLeft = data?.turn
    ? Math.max(
        0,
        Math.ceil(
          (new Date(data.turn.endsAt).getTime() -
            Math.max(
              clock + clockOffset,
              new Date(data.turn.startedAt).getTime(),
            )) /
            1000,
        ),
      )
    : 0;
  const currentPlayer = data?.players.find(
    (player) => player.id === data.playerId,
  );
  const canCallTaboo = Boolean(
    (data?.game.mode === "classic" || data?.game.mode === "message_taboo") &&
    data.turn &&
    !data.turn.isDescriber &&
    currentPlayer &&
    currentPlayer.teamId !== data.turn.teamId,
  );

  const submit = useCallback(
    async (
      action: "correct" | "skip" | "forbidden" | "answer",
      answer?: string,
    ) => {
      if (
        busy ||
        actionInFlightRef.current ||
        !data?.turn ||
        (!data.turn.isDescriber &&
          !(action === "skip" && secondsLeft === 0) &&
          !(action === "forbidden" && canCallTaboo))
      )
        return;
      const previousData = data;
      const currentPromptId = data.card?.id ?? data.question?.id;
      const nextPreloaded = getNextDeckCard(
        turnDeckRef.current,
        currentCardIndexRef.current,
      );
      actionInFlightRef.current = true;
      setBusy(true);
      inFlightPatchesRef.current += 1;
      // Invalidate snapshots started before this action so a slow GET cannot
      // overwrite the prompt advanced optimistically below.
      refreshSequence.current += 1;
      setError("");
      let refreshAfterAction = false;
      if (nextPreloaded) {
        currentCardIndexRef.current += 1;
        setData((current) => {
          if (!current || current.turn?.id !== previousData.turn?.id)
            return current;
          const remaining = turnDeckRef.current.slice(
            currentCardIndexRef.current + 1,
          );
          if ("targetWord" in nextPreloaded) {
            return {
              ...current,
              card: {
                id: nextPreloaded.id,
                targetWord: nextPreloaded.targetWord ?? "",
                forbiddenWords: nextPreloaded.forbiddenWords ?? [],
                category: nextPreloaded.category ?? "General",
              },
              question: null,
              preloaded: remaining,
            };
          }
          return {
            ...current,
            card: null,
            question: {
              id: nextPreloaded.id,
              mode: nextPreloaded.mode ?? current.game.mode,
              prompt: nextPreloaded.prompt ?? "",
              choices: nextPreloaded.choices ?? null,
              clues: nextPreloaded.clues,
              ...(typeof nextPreloaded.answer === "string"
                ? { answer: nextPreloaded.answer }
                : {}),
              ...(typeof nextPreloaded.explanation === "string"
                ? { explanation: nextPreloaded.explanation }
                : {}),
              ...(nextPreloaded.hint
                ? { hint: nextPreloaded.hint }
                : typeof nextPreloaded.answer === "string" &&
                    nextPreloaded.mode !== "who_said_it" &&
                    nextPreloaded.mode !== "message_taboo"
                  ? {
                      hint: {
                        firstLetter: nextPreloaded.answer.trim().charAt(0),
                        answerLength: nextPreloaded.answer.trim().length,
                        label: `Starts with “${nextPreloaded.answer.trim().charAt(0)}” · ${nextPreloaded.answer.trim().length} characters`,
                      },
                    }
                  : {}),
            },
            preloaded: remaining,
          };
        });
      }
      try {
        const response = await fetch(`/api/rooms/${roomCode}/play`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action,
            answer,
            turnId: previousData.turn?.id,
            currentContentId: currentPromptId,
            submittedAt: Math.round(Date.now() + clockOffset),
            nextContentId: nextPreloaded?.id,
            idempotencyKey: crypto.randomUUID(),
          }),
        });
        const result = await readJsonSafe<{
          error?: string;
          sameTurn?: boolean;
          stalePrompt?: boolean;
          staleTurn?: boolean;
          pointsDelta?: number;
          teamId?: string;
        }>(response);
        if (!response.ok)
          throw new Error(result?.error ?? "Turn action failed.");
        if (result?.stalePrompt || result?.staleTurn) {
          if (nextPreloaded) currentCardIndexRef.current -= 1;
          refreshAfterAction = true;
          return;
        }
        if (result?.teamId && typeof result.pointsDelta === "number") {
          const { teamId, pointsDelta } = result;
          setData((current) =>
            current
              ? {
                  ...current,
                  scores: current.scores.map((team) =>
                    team.id === teamId
                      ? { ...team, score: team.score + pointsDelta }
                      : team,
                  ),
                }
              : current,
          );
        }
        refreshAfterAction = !result?.sameTurn;
        setAnswerInput("");
      } catch (cause) {
        if (nextPreloaded) currentCardIndexRef.current -= 1;
        setData(previousData);
        const msg =
          cause instanceof Error ? cause.message : "Turn action failed.";
        if (
          msg.toLowerCase().includes("unavailable") ||
          msg.toLowerCase().includes("fetch") ||
          msg.toLowerCase().includes("empty response")
        ) {
          setServicePaused(true);
        }
        setError(msg);
      } finally {
        actionInFlightRef.current = false;
        inFlightPatchesRef.current = Math.max(
          0,
          inFlightPatchesRef.current - 1,
        );
        setBusy(false);
        if (refreshAfterAction) {
          lastPatchAtRef.current = Date.now();
          void refresh(true).catch(() => undefined);
        }
      }
    },
    [busy, canCallTaboo, clockOffset, data, refresh, roomCode, secondsLeft],
  );

  const handleRoomExit = useCallback(
    async (action: "leave" | "end_game") => {
      if (roomActionBusy) return;
      setRoomActionBusy(action);
      setError("");
      try {
        const response = await fetch(`/api/rooms/${roomCode}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action }),
        });
        const resData = await readJsonSafe<{
          error?: string;
          left?: boolean;
          ended?: boolean;
        }>(response);
        if (!response.ok)
          throw new Error(resData?.error ?? "Could not update room.");
        router.replace("/");
      } catch (cause) {
        setError(
          cause instanceof Error ? cause.message : "Could not update room.",
        );
        setRoomActionBusy(null);
      }
    },
    [roomActionBusy, roomCode, router],
  );

  useEffect(() => {
    if (
      !servicePaused &&
      countdownLeft === 0 &&
      secondsLeft === 0 &&
      data?.turn &&
      data.game.status === "playing" &&
      !timeoutSent.current &&
      !timeoutRequestRef.current &&
      !actionInFlightRef.current &&
      !busy
    ) {
      timeoutRequestRef.current = true;
      timeoutSent.current = true;
      // Make the authoritative transition request as soon as the countdown
      // reaches zero; the preloaded next prompt is displayed optimistically.
      void submit("skip").finally(() => {
        timeoutRequestRef.current = false;
      });
    }
  }, [busy, countdownLeft, data, secondsLeft, servicePaused, submit]);

  if (!data)
    return error ? (
      <section className="room-panel" aria-live="polite">
        <p role="alert">{error}</p>
        <button
          type="button"
          className="button button-dark"
          onClick={() => window.location.reload()}
        >
          Retry
        </button>
      </section>
    ) : countdownLeft > 0 ? (
      <section className="room-panel" aria-live="polite">
        <div className="countdown-overlay" role="status" aria-live="assertive">
          <div className="countdown-card">
            <div className="eyebrow">GET READY</div>
            <div className="countdown-number">{countdownLeft}</div>
            <p>Loading your first card…</p>
          </div>
        </div>
      </section>
    ) : (
      <PageSkeleton variant="room" label="Loading game…" />
    );
  const sortedScores = [...data.scores].sort((a, b) => b.score - a.score);
  const winningScore = sortedScores[0]?.score;
  const tied =
    sortedScores.filter((team) => team.score === winningScore).length > 1;

  if (data.game.status === "results")
    return (
      <section className="room-panel game-results">
        <div className="eyebrow">GAME COMPLETE</div>
        <h1>
          {tied
            ? "A close finish."
            : `${sortedScores[0]?.name ?? "Your teams"} win!`}
        </h1>
        <p>Final score</p>
        <div className="scoreboard">
          {sortedScores.map((team) => (
            <div className="score-row" key={team.id}>
              <div className="score-team-details">
                <strong>{team.name}</strong>
                <small>
                  {data.players
                    .filter((player) => player.teamId === team.id)
                    .map((player) => player.name)
                    .join(", ") || "No players"}
                </small>
              </div>
              <b>{team.score}</b>
            </div>
          ))}
        </div>
        {data.answers?.length ? (
          <div className="results-answers">
            <h2>All answers</h2>
            {data.answers.map((item) => (
              <article className="revealed-answer" key={item.id}>
                <small>{item.mode.replaceAll("_", " ")}</small>
                <strong>{item.answer}</strong>
                <p>{item.prompt}</p>
                {item.explanation && <p>{item.explanation}</p>}
                {Array.isArray(item.clues) && item.clues.length > 0 && (
                  <ol>
                    {(item.clues as string[]).map((clue, index) => (
                      <li key={`${item.id}-${index}`}>{clue}</li>
                    ))}
                  </ol>
                )}
              </article>
            ))}
          </div>
        ) : (
          <p>No answer details were recorded for this game.</p>
        )}
        {isHost ? (
          <button
            className="button button-dark"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const response = await fetch(`/api/rooms/${roomCode}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "rematch" }),
              });
              if (response.ok) window.location.reload();
              else {
                const result = await response.json();
                setError(result.error ?? "Could not start rematch.");
                setBusy(false);
              }
            }}
          >
            Rematch with this room
          </button>
        ) : (
          <p>Waiting for the host to start a rematch.</p>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </section>
    );

  const messageGame = data.game.mode !== "classic";
  return (
    <section className="room-panel game-panel">
      {countdownLeft > 0 && data.game.status === "playing" && (
        <div className="countdown-overlay" role="status" aria-live="assertive">
          <div className="countdown-card">
            <div className="eyebrow">GET READY</div>
            <div className="countdown-number">{countdownLeft}</div>
            <p>
              {data.turn?.isDescriber
                ? "You are up first! Get ready to describe."
                : `${data.turn?.activePlayerName ?? "First player"} is up first!`}
            </p>
          </div>
        </div>
      )}
      <div className="game-panel-top">
        <div>
          <div className="eyebrow">
            {messageGame
              ? data.game.playlistMode === "sermon_battles"
                ? "THE MESSAGE · SERMON BATTLES"
                : "THE MESSAGE"
              : "TABOO"}{" "}
            · ROUND {data.game.currentRound} OF {data.game.maxRounds}
          </div>
          <h1>
            {data.turn?.isDescriber
              ? "Your turn."
              : `${data.turn?.activePlayerName ?? "A teammate"} is playing.`}
          </h1>
        </div>
        <div
          className={`game-timer ${secondsLeft <= 10 ? "timer-low" : ""}`}
          aria-live="off"
        >
          {secondsLeft}
          <small>{servicePaused ? "SYNC" : "SEC"}</small>
        </div>
      </div>
      <div className="scoreboard">
        {sortedScores.map((team) => (
          <div className="score-row" key={team.id}>
            <strong>{team.name}</strong>
            <b>{team.score}</b>
          </div>
        ))}
      </div>
      {messageGame &&
      data.question &&
      (data.question.mode !== "message_taboo" ||
        data.turn?.isDescriber ||
        canCallTaboo) ? (
        <div
          className={`active-word-card message-question-card word-card-color-${cardColorIndex}`}
        >
          <small>{data.question.mode.replaceAll("_", " ")}</small>
          <h2>{data.question.prompt}</h2>
          {data.question.mode === "guess_sermon" &&
          data.turn?.isDescriber &&
          Array.isArray(data.question.clues) ? (
            <>
              <small>CLUE {data.question.clues.length} OF 4</small>
              <ol className="message-clues">
                {(data.question.clues as string[]).map((clue, index) => (
                  <li key={index}>{clue}</li>
                ))}
              </ol>
            </>
          ) : null}
          {data.question.choices?.length &&
          data.turn?.isDescriber &&
          data.question.mode !== "message_taboo" ? (
            <fieldset className="answer-choices">
              <legend>Choose your answer</legend>
              {data.question.choices.map((choice) => (
                <label key={choice}>
                  <input
                    type="radio"
                    name="message-choice"
                    value={choice}
                    checked={answerInput === choice}
                    onChange={() => setAnswerInput(choice)}
                  />{" "}
                  {choice}
                </label>
              ))}
            </fieldset>
          ) : null}
          {data.turn?.isDescriber &&
            data.question.hint &&
            data.question.mode !== "who_said_it" &&
            data.question.mode !== "message_taboo" && (
              <div className="question-hint-control">
                <button
                  type="button"
                  className="button button-outline"
                  disabled={hintShown}
                  onClick={() => setHintShown(true)}
                >
                  {hintShown ? "Hint revealed" : "Reveal a hint"}
                </button>
                {hintShown && (
                  <span role="status">
                    {data.question.hint.label ??
                      `Starts with “${data.question.hint.firstLetter}”`}
                  </span>
                )}
              </div>
            )}
          {data.question.mode === "message_taboo" &&
          (data.turn?.isDescriber || canCallTaboo) &&
          data.question.answer ? (
            <>
              <div className="forbidden-words">
                <strong>{data.question.answer}</strong>
              </div>
              <div className="forbidden-words">
                {data.question.forbiddenWords?.map((word) => (
                  <span key={word}>{word}</span>
                ))}
              </div>
              {canCallTaboo && (
                <p>
                  Watch {data.turn?.activePlayerName ?? "the describer"} closely
                  — tap TABOO if they say a forbidden word.
                </p>
              )}
            </>
          ) : null}
          <ReportControl
            roomCode={roomCode}
            type="message_question"
            targetId={data.question.id}
          />
        </div>
      ) : (data.turn?.isDescriber || canCallTaboo) && data.card ? (
        <div className={`active-word-card word-card-color-${cardColorIndex}`}>
          <div className="active-word-card-header">
            <small>{data.card.category}</small>
            <h2>{data.card.targetWord}</h2>
          </div>
          <div className="active-word-card-body">
            <div className="dont-say-label">DON’T SAY</div>
            <div className="forbidden-words">
              {data.card.forbiddenWords.map((word) => (
                <span key={word}>{word}</span>
              ))}
            </div>
            <p>
              {data.turn?.isDescriber
                ? "Help your team guess the word. Avoid the words above."
                : `Watch ${data.turn?.activePlayerName ?? "the describer"} closely — tap TABOO if they say a forbidden word.`}
            </p>
            <ReportControl
              roomCode={roomCode}
              type="taboo_card"
              targetId={data.card.id}
            />
          </div>
        </div>
      ) : data.turn?.isDescriber ? (
        <div className="waiting-word-card">
          <p>Your card is being loaded. Try again in a moment.</p>
          <button
            type="button"
            className="button button-outline"
            onClick={() => void refresh()}
          >
            Reload card
          </button>
        </div>
      ) : (
        <div className="waiting-word-card">
          <span className="live-dot" />
          {data.turn?.activePlayerName ?? "A teammate"} from{" "}
          {data.turn?.teamName ?? "the active"} team is up. Keep the word secret
          and listen to the clues.
        </div>
      )}
      {data.turn?.isDescriber &&
        messageGame &&
        data.game.mode === "message_taboo" && (
          <div className="game-actions">
            <button
              className="button button-dark"
              disabled={busy || secondsLeft === 0}
              onClick={() => void submit("correct")}
            >
              Correct +1
            </button>
            <button
              className="button button-outline"
              disabled={busy}
              onClick={() => void submit("skip")}
            >
              Skip
            </button>
          </div>
        )}
      {data.turn?.isDescriber &&
        messageGame &&
        data.game.mode !== "message_taboo" && (
          <form
            className="game-answer-form"
            onSubmit={(event) => {
              event.preventDefault();
              void submit("answer", answerInput);
            }}
          >
            <label htmlFor="game-answer">YOUR ANSWER</label>
            {data.question?.choices?.length ? null : (
              <input
                id="game-answer"
                value={answerInput}
                onChange={(event) => setAnswerInput(event.target.value)}
                maxLength={180}
                disabled={busy || secondsLeft === 0}
                autoComplete="off"
              />
            )}
            <button
              className="button button-dark"
              disabled={busy || secondsLeft === 0 || !answerInput.trim()}
            >
              Submit answer
            </button>
            <button
              type="button"
              className="button button-outline"
              disabled={busy}
              onClick={() => void submit("skip")}
            >
              Skip
            </button>
          </form>
        )}
      {data.turn?.isDescriber && !messageGame && (
        <div className="game-actions">
          <button
            className="button button-dark"
            disabled={busy || !data.card}
            onClick={() => void submit("correct")}
          >
            Correct +1
          </button>
          <button
            className="button button-outline"
            disabled={busy || !data.card}
            onClick={() => void submit("skip")}
          >
            Skip
          </button>
        </div>
      )}
      {canCallTaboo && (
        <div className="game-actions opponent-actions">
          <button
            className="button button-outline"
            disabled={busy || secondsLeft === 0}
            onClick={() => void submit("forbidden")}
          >
            TABOO
          </button>
          <span>Tap if the active player says a forbidden word.</span>
        </div>
      )}
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      <div className="room-actions">
        {isHost ? (
          <button
            type="button"
            className="quiet-action"
            disabled={roomActionBusy !== null}
            onClick={() => void handleRoomExit("end_game")}
          >
            {roomActionBusy === "end_game" ? (
              <>
                Ending game
                <FancyLoader />
              </>
            ) : (
              "End game"
            )}
          </button>
        ) : (
          <button
            type="button"
            className="quiet-action"
            disabled={roomActionBusy !== null}
            onClick={() => void handleRoomExit("leave")}
          >
            {roomActionBusy === "leave" ? (
              <>
                Leaving
                <FancyLoader />
              </>
            ) : (
              "Leave room"
            )}
          </button>
        )}
      </div>
      <p className="room-refresh-note">
        Game state is server-scored and refreshes automatically.
      </p>
    </section>
  );
}
