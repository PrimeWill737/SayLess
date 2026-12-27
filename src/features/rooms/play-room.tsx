"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ReportControl } from "@/features/rooms/report-control";
import { FancyLoader, PageSkeleton } from "@/components/loaders";
import { readJsonSafe } from "@/lib/http/read-json";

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
    forbiddenWords?: string[];
    category?: string;
    mode?: string;
    prompt?: string;
    choices?: string[] | null;
    clues?: unknown;
    answer?: string;
  }[];
  scores: { id: string; name: string; score: number }[];
  players: { id: string; name: string; teamId: string }[];
  playerId: string;
  serverNow: number;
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
  const [pendingAction, setPendingAction] = useState<
    "correct" | "skip" | "forbidden" | "answer" | null
  >(null);
  const [answerInput, setAnswerInput] = useState("");
  const [hintShown, setHintShown] = useState(false);
  const [cardColorIndex, setCardColorIndex] = useState(0);
  const [servicePaused, setServicePaused] = useState(false);
  const pausedAtRef = useRef<number | null>(null);
  const pausedTurnIdRef = useRef<string | null>(null);
  const [roomActionBusy, setRoomActionBusy] = useState<
    "leave" | "end_game" | null
  >(null);
  const timeoutSent = useRef(false);
  const turnIdRef = useRef<string | null>(null);
  const shownPromptId = useRef<string | null>(null);
  const refreshSequence = useRef(0);
  const optimisticEpochRef = useRef(0);
  const turnOptimisticRef = useRef<string | null>(null);
  const inFlightPatchesRef = useRef(0);
  const hasDataRef = useRef(false);
  const hasPreloadedRef = useRef(false);
  const lastSyncAtRef = useRef(0);
  const lastPatchAtRef = useRef(0);
  const consecutiveErrorsRef = useRef(0);

  const refresh = useCallback(
    async (includePreloaded = !hasPreloadedRef.current) => {
      const sequence = ++refreshSequence.current;
      const epoch = optimisticEpochRef.current;
      const url = includePreloaded
        ? `/api/rooms/${roomCode}/play`
        : `/api/rooms/${roomCode}/play?preloaded=0`;
      const response = await fetch(url, {
        cache: "no-store",
      });
      const next = await readJsonSafe<
        GameData & { error?: string; roomEnded?: boolean; removed?: boolean }
      >(response);
      if (!next)
        throw new Error(
          "Game service returned an empty response. Please retry.",
        );
      if (next.roomEnded || next.removed) {
        router.replace("/");
        return;
      }
      if (!response.ok)
        throw new Error(next.error ?? "Could not load game state.");
      if (
        sequence !== refreshSequence.current ||
        epoch !== optimisticEpochRef.current ||
        inFlightPatchesRef.current > 0
      )
        return;
      lastSyncAtRef.current = Date.now();
      consecutiveErrorsRef.current = 0;
      hasDataRef.current = true;
      const isNewTurn = next.turn?.id !== turnIdRef.current;
      if (isNewTurn) {
        turnIdRef.current = next.turn?.id ?? null;
        timeoutSent.current = false;
        if (next.preloaded.length === 0) {
          hasPreloadedRef.current = false;
        }
      }
      if (next.preloaded.length > 0) hasPreloadedRef.current = true;
      setClockOffset(next.serverNow - Date.now());
      setData((prev) => {
        if (!prev || isNewTurn || next.game.status === "results") {
          return next;
        }
        const keepDescriberPrompt =
          Boolean(next.turn?.isDescriber) &&
          turnOptimisticRef.current === next.turn?.id;
        const mergedQuestion =
          keepDescriberPrompt && prev.question
            ? next.question?.id === prev.question.id
              ? next.question
              : prev.question
            : next.question;
        const mergedCard =
          keepDescriberPrompt && prev.card ? prev.card : next.card;
        const mergedPreloaded =
          next.preloaded.length === 0 && prev.preloaded.length > 0
            ? prev.preloaded
            : keepDescriberPrompt && prev.preloaded.length > 0
              ? prev.preloaded
              : next.preloaded;
        return {
          ...next,
          card: mergedCard,
          question: mergedQuestion,
          preloaded: mergedPreloaded,
        };
      });
      if (pausedAtRef.current !== null) {
        const pausedMs = Date.now() - pausedAtRef.current;
        const pausedTurnId = pausedTurnIdRef.current;
        pausedAtRef.current = null;
        pausedTurnIdRef.current = null;
        setServicePaused(false);
        if (
          pausedMs >= 1000 &&
          next.game.status === "playing" &&
          next.turn?.id &&
          next.turn.id === pausedTurnId
        ) {
          void fetch(`/api/rooms/${roomCode}/play`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "resume_pause",
              pauseMs: Math.min(120_000, pausedMs),
              idempotencyKey: crypto.randomUUID(),
            }),
          })
            .then(async (res) => {
              if (!res.ok) return;
              const body = await readJsonSafe<{ state?: GameData }>(res);
              if (body?.state) {
                setClockOffset(body.state.serverNow - Date.now());
                setData(body.state);
              }
            })
            .catch(() => { });
        }
      } else {
        setServicePaused(false);
      }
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
          if (pausedAtRef.current === null) {
            pausedAtRef.current = Date.now();
            pausedTurnIdRef.current = turnIdRef.current;
          }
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
          const parsed = JSON.parse(message.data) as { type?: string };
          if (parsed.type === "CONNECTED") return;
        } catch {
          // Ignore malformed event data and sync anyway.
        }
      }
      void poll();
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
    if (
      data?.turn?.isDescriber &&
      data.preloaded.length === 0 &&
      !hasPreloadedRef.current &&
      inFlightPatchesRef.current === 0
    ) {
      void refresh(true);
    }
  }, [
    data?.turn?.id,
    data?.turn?.isDescriber,
    data?.preloaded.length,
    refresh,
  ]);

  useEffect(() => {
    if (servicePaused || busy) return;
    const timer = window.setInterval(() => setClock(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [busy, servicePaused]);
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
        !data?.turn ||
        (!data.turn.isDescriber &&
          !(action === "skip" && secondsLeft === 0) &&
          !(action === "forbidden" && canCallTaboo))
      )
        return;
      const previousData = data;
      const currentPromptId = data.card?.id ?? data.question?.id;
      const filteredPreloaded = data.preloaded.filter(
        (item) => item.id !== currentPromptId,
      );
      const nextPreloaded = filteredPreloaded[0];
      const nextContentId = nextPreloaded?.id;
      const canInstantSwap =
        secondsLeft > 0 &&
        data.turn.isDescriber &&
        Boolean(nextPreloaded) &&
        (action === "correct" ||
          action === "skip" ||
          action === "forbidden" ||
          action === "answer");

      if (canInstantSwap && nextPreloaded) {
        const optimisticDelta =
          action === "correct"
            ? 1
            : action === "forbidden" &&
              (data.game.mode === "classic" ||
                data.game.mode === "message_taboo")
              ? -1
              : 0;
        const remaining = filteredPreloaded.slice(1);
        const nextScores =
          optimisticDelta !== 0
            ? data.scores.map((team) =>
              team.id === data.turn?.teamId
                ? { ...team, score: team.score + optimisticDelta }
                : team,
            )
            : data.scores;
        optimisticEpochRef.current += 1;
        turnOptimisticRef.current = data.turn.id;
        refreshSequence.current += 1;
        inFlightPatchesRef.current += 1;
        setData({
          ...data,
          scores: nextScores,
          preloaded: remaining,
          card:
            data.game.mode === "classic"
              ? {
                id: nextPreloaded.id,
                targetWord: nextPreloaded.targetWord ?? "",
                forbiddenWords: nextPreloaded.forbiddenWords ?? [],
                category: nextPreloaded.category ?? "General",
              }
              : data.card,
          question:
            data.game.mode !== "classic"
              ? {
                id: nextPreloaded.id,
                mode: nextPreloaded.mode ?? data.game.mode,
                prompt: nextPreloaded.prompt ?? "",
                choices: nextPreloaded.choices ?? null,
                clues:
                  (nextPreloaded.mode ?? data.game.mode) === "guess_sermon" &&
                    Array.isArray(nextPreloaded.clues)
                    ? nextPreloaded.clues.slice(0, 1)
                    : nextPreloaded.clues,
                ...(nextPreloaded.mode === "message_taboo" ||
                  data.game.mode === "message_taboo"
                  ? {
                    forbiddenWords: nextPreloaded.choices ?? [],
                    answer: nextPreloaded.answer ?? "",
                  }
                  : {}),
              }
              : data.question,
        });
        setAnswerInput("");
        setError("");
        lastPatchAtRef.current = Date.now();
        void fetch(`/api/rooms/${roomCode}/play`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action,
            answer,
            turnId: previousData.turn?.id,
            nextContentId,
            idempotencyKey: crypto.randomUUID(),
          }),
        })
          .then(async (response) => {
            const result = await readJsonSafe<{
              error?: string;
              sameTurn?: boolean;
              pointsDelta?: number;
              teamId?: string;
              serverNow?: number;
              state?: GameData;
            }>(response);
            if (!response.ok)
              throw new Error(result?.error ?? "Turn action failed.");
            lastPatchAtRef.current = Date.now();
            lastSyncAtRef.current = Date.now();
            consecutiveErrorsRef.current = 0;
            if (result?.serverNow) {
              setClockOffset(result.serverNow - Date.now());
            }
            if (
              action === "answer" &&
              result?.pointsDelta &&
              result.pointsDelta !== 0 &&
              result.teamId
            ) {
              setData((current) =>
                current
                  ? {
                    ...current,
                    scores: current.scores.map((team) =>
                      team.id === result.teamId
                        ? { ...team, score: team.score + result.pointsDelta! }
                        : team,
                    ),
                  }
                  : current,
              );
            }
            if (result?.state) {
              hasPreloadedRef.current = result.state.preloaded.length > 0;
              setData(result.state);
            } else if (remaining.length <= 4 && inFlightPatchesRef.current <= 1) {
              window.setTimeout(() => {
                if (inFlightPatchesRef.current === 0) void refresh(true);
              }, 50);
            }
          })
          .catch((cause) => {
            setData(previousData);
            const msg =
              cause instanceof Error ? cause.message : "Turn action failed.";
            if (
              msg.toLowerCase().includes("unavailable") ||
              msg.toLowerCase().includes("fetch") ||
              msg.toLowerCase().includes("empty response")
            ) {
              if (pausedAtRef.current === null) {
                pausedAtRef.current = Date.now();
                pausedTurnIdRef.current = turnIdRef.current;
              }
              setServicePaused(true);
            }
            setError(msg);
          })
          .finally(() => {
            inFlightPatchesRef.current = Math.max(
              0,
              inFlightPatchesRef.current - 1,
            );
          });
        return;
      }

      setBusy(true);
      setPendingAction(action);
      setError("");
      try {
        const response = await fetch(`/api/rooms/${roomCode}/play`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action,
            answer,
            turnId: previousData.turn?.id,
            nextContentId,
            idempotencyKey: crypto.randomUUID(),
          }),
        });
        const result = await readJsonSafe<{
          error?: string;
          sameTurn?: boolean;
          serverNow?: number;
          state?: GameData;
        }>(response);
        if (!response.ok)
          throw new Error(result?.error ?? "Turn action failed.");
        const state = result?.state;
        if (state) {
          lastPatchAtRef.current = Date.now();
          lastSyncAtRef.current = Date.now();
          consecutiveErrorsRef.current = 0;
          hasPreloadedRef.current = state.preloaded.length > 0;
          setClockOffset(state.serverNow - Date.now());
          setData(state);
          if (state.turn?.id !== turnIdRef.current) {
            turnIdRef.current = state.turn?.id ?? null;
            timeoutSent.current = false;
          } else if (action === "skip" && secondsLeft === 0 && result?.sameTurn) {
            window.setTimeout(() => {
              timeoutSent.current = false;
            }, 350);
          }
        } else await refresh(true);
        setAnswerInput("");
      } catch (cause) {
        setData(previousData);
        const msg =
          cause instanceof Error ? cause.message : "Turn action failed.";
        if (
          msg.toLowerCase().includes("unavailable") ||
          msg.toLowerCase().includes("fetch") ||
          msg.toLowerCase().includes("empty response")
        ) {
          if (pausedAtRef.current === null) {
            pausedAtRef.current = Date.now();
            pausedTurnIdRef.current = turnIdRef.current;
          }
          setServicePaused(true);
        }
        setError(msg);
      } finally {
        setBusy(false);
        setPendingAction(null);
      }
    },
    [busy, canCallTaboo, data, refresh, roomCode, secondsLeft],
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
      !busy
    ) {
      timeoutSent.current = true;
      void submit("skip");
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
              <strong>{team.name}</strong>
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
          <small>{servicePaused || busy ? "PAUSED" : "SEC"}</small>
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
              {pendingAction === "correct" ? (
                <>
                  <FancyLoader /> Correct +1
                </>
              ) : (
                "Correct +1"
              )}
            </button>
            <button
              className="button button-outline"
              disabled={busy}
              onClick={() => void submit("skip")}
            >
              {pendingAction === "skip" ? (
                <>
                  <FancyLoader /> Skip
                </>
              ) : (
                "Skip"
              )}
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
              {pendingAction === "answer" ? (
                <>
                  <FancyLoader /> Submitting
                </>
              ) : (
                "Submit answer"
              )}
            </button>
            <button
              type="button"
              className="button button-outline"
              disabled={busy}
              onClick={() => void submit("skip")}
            >
              {pendingAction === "skip" ? (
                <>
                  <FancyLoader /> Skip
                </>
              ) : (
                "Skip"
              )}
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
            {pendingAction === "correct" ? (
              <>
                Loading next word
                <FancyLoader />
              </>
            ) : (
              "Correct +1"
            )}
          </button>
          <button
            className="button button-outline"
            disabled={busy || !data.card}
            onClick={() => void submit("skip")}
          >
            {pendingAction === "skip" ? (
              <>
                Loading next word
                <FancyLoader />
              </>
            ) : (
              "Skip"
            )}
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
            {pendingAction === "forbidden" ? (
              <>
                Calling TABOO
                <FancyLoader />
              </>
            ) : (
              "TABOO"
            )}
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
