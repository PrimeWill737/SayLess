import { describe, expect, it } from "vitest";
import {
  balanceTeams,
  canJoinRoom,
  computeTotalTurns,
  generateRoomCode,
  generateUniqueRoomCode,
  isTurnExpired,
  matchesAcceptedAnswer,
  normalizeRoomCode,
  pickNextTurnPlayerIndex,
  scoreTabooAction,
  sermonCluePoints,
  validatePlayerCount,
} from "../../src/features/game-engine/rules";
import { tabooCards, validateTabooCards } from "../../src/features/taboo/cards";
import {
  metadataFingerprint,
  messageQuestionIssue,
  mayPublishQuestion,
  previewImport,
  validateImportedItem,
} from "../../src/features/message/ingestion";
import { validateDatabaseUrl } from "../../src/lib/db/connection-policy";
import {
  advanceDeckIndex,
  createTurnDeck,
  getDeckCard,
  getNextDeckCard,
} from "../../src/features/game-engine/turn-deck";

describe("persistent turn deck", () => {
  it("keeps the turn's loaded order and advances by one card per action", () => {
    const deck = createTurnDeck({ id: "card-1", word: "sun" }, [
      { id: "card-2", word: "moon" },
      { id: "card-3", word: "star" },
    ]);
    expect(getDeckCard(deck, 0)?.id).toBe("card-1");
    expect(getNextDeckCard(deck, 0)?.id).toBe("card-2");
    expect(getNextDeckCard(deck, 1)?.id).toBe("card-3");
    expect(deck.map((card) => card.id)).toEqual(["card-1", "card-2", "card-3"]);
  });

  it("does not create or select another card during timer-only renders", () => {
    const initial = [{ id: "card-1" }, { id: "card-2" }];
    const deck = createTurnDeck(initial[0], initial.slice(1));
    for (let tick = 0; tick < 20; tick += 1) {
      expect(getDeckCard(deck, 0)?.id).toBe("card-1");
      expect(getNextDeckCard(deck, 0)?.id).toBe("card-2");
    }
    expect(deck).toHaveLength(2);
  });

  it("keeps cards unique when the loaded queue has no duplicates", () => {
    const deck = createTurnDeck({ id: "card-1" }, [
      { id: "card-2" },
      { id: "card-3" },
    ]);
    expect(new Set(deck.map((card) => card.id)).size).toBe(deck.length);
  });

  it("advances once only when the server's current card matches the display", () => {
    const deck = [{ id: "card-1" }, { id: "card-2" }, { id: "card-3" }];
    expect(advanceDeckIndex(deck, 0, "card-1")).toBe(1);
    expect(advanceDeckIndex(deck, 1, "card-1")).toBeNull();
    expect(advanceDeckIndex(deck, 2, "card-3")).toBeNull();
  });
});

describe("room rules", () => {
  it("creates a non-ambiguous six-character code and normalizes it", () => {
    expect(generateRoomCode(() => 0)).toBe("AAAAAA");
    expect(generateRoomCode(() => 0.999999)).toBe("999999");
    expect(normalizeRoomCode(" k7-m4 qx ")).toBe("K7M4QX");
  });
  it("retries code collisions and fails after the bounded retry count", async () => {
    let calls = 0;
    const allocated = await generateUniqueRoomCode(async () => ++calls === 1, {
      random: () => 0,
    });
    expect(allocated).toBe("AAAAAA");
    expect(calls).toBe(2);
    await expect(
      generateUniqueRoomCode(async () => true, { attempts: 2 }),
    ).rejects.toThrow(/collision retries/);
  });
  it("rejects player counts outside 2–100", () => {
    expect(() => validatePlayerCount(2)).not.toThrow();
    expect(() => validatePlayerCount(100)).not.toThrow();
    expect(() => validatePlayerCount(1)).toThrow(RangeError);
    expect(() => validatePlayerCount(101)).toThrow(RangeError);
  });
  it("enforces the 100-player ceiling, lock and approval policy", () => {
    expect(
      canJoinRoom({
        count: 99,
        maxPlayers: 100,
        status: "open",
        policy: "open",
      }),
    ).toEqual({ allowed: true });
    expect(
      canJoinRoom({
        count: 100,
        maxPlayers: 100,
        status: "open",
        policy: "open",
      }).reason,
    ).toBe("full");
    expect(
      canJoinRoom({
        count: 1,
        maxPlayers: 100,
        status: "locked",
        policy: "open",
      }).reason,
    ).toBe("locked");
    expect(
      canJoinRoom({
        count: 1,
        maxPlayers: 100,
        status: "open",
        policy: "approval",
      }).reason,
    ).toBe("approval");
  });
  it("balances teams with no more than a one player size difference", () => {
    const teams = balanceTeams(["a", "b", "c", "d", "e"], 2);
    expect(teams.flat()).toHaveLength(5);
    expect(Math.abs(teams[0].length - teams[1].length)).toBeLessThanOrEqual(1);
  });
  it("scores only correct answers by default", () => {
    expect(scoreTabooAction("correct")).toBe(1);
    expect(scoreTabooAction("skip")).toBe(0);
    expect(scoreTabooAction("forbidden")).toBe(0);
    expect(scoreTabooAction("forbidden", true)).toBe(-1);
  });
  it("normalizes accepted quote answers", () => {
    expect(matchesAcceptedAnswer("  JOSÉ!  ", ["Jose"])).toBe(true);
    expect(matchesAcceptedAnswer("wrong", ["right"])).toBe(false);
  });
  it("applies progressive sermon clue scoring and rejects out-of-range clues", () => {
    expect([1, 2, 3, 4].map(sermonCluePoints)).toEqual([40, 30, 20, 10]);
    expect(() => sermonCluePoints(5)).toThrow(RangeError);
  });
  it("rejects actions at or after the authoritative deadline", () => {
    expect(isTurnExpired(new Date(1000), new Date(999))).toBe(false);
    expect(isTurnExpired(new Date(1000), new Date(1000))).toBe(true);
  });
  it("defaults total turns to an even number (>= 4) and scales evenly with players or host override", () => {
    expect(computeTotalTurns(2)).toBe(4);
    expect(computeTotalTurns(4, 0)).toBe(4);
    expect(computeTotalTurns(5, 0)).toBe(6);
    expect(computeTotalTurns(8, 0)).toBe(8);
    expect(computeTotalTurns(2, 2)).toBe(2);
    expect(computeTotalTurns(2, 12)).toBe(12);
    expect(computeTotalTurns(2, 5)).toBe(6);
  });
  it("wraps team turn player index across multiple rounds", () => {
    expect([1, 2, 3, 4, 5].map((r) => pickNextTurnPlayerIndex(r, 1))).toEqual([
      0, 0, 0, 0, 0,
    ]);
    expect([1, 2, 3, 4, 5].map((r) => pickNextTurnPlayerIndex(r, 2))).toEqual([
      0, 1, 1, 0, 0,
    ]);
  });
});

describe("TABOO seed validation", () => {
  it("contains 500 unique cards with valid forbidden words and required distribution", () => {
    expect(tabooCards).toHaveLength(500);
    expect(validateTabooCards(tabooCards)).toEqual([]);
    expect(validateTabooCards(tabooCards, { minimumPublished: 500 })).toContain(
      "expected at least 500 published cards, found 0",
    );
  });
});

describe("private source ingestion", () => {
  it("requires the mode-specific fields for every THE MESSAGE format", () => {
    const base = {
      prompt: "Which option completes this question?",
      answer: "answer",
      choices: [] as string[],
      clues: [] as string[],
    };
    expect(
      messageQuestionIssue({
        ...base,
        mode: "complete_quote",
        prompt: "Complete the quote: ___ is the answer.",
      }),
    ).toBeNull();
    expect(
      messageQuestionIssue({
        ...base,
        mode: "guess_sermon",
        clues: ["Date", "Location", "Reference", "Topic"],
      }),
    ).toBeNull();
    expect(
      messageQuestionIssue({
        ...base,
        mode: "message_taboo",
        choices: ["one", "two", "three"],
      }),
    ).toBeNull();
    expect(
      messageQuestionIssue({
        ...base,
        mode: "who_said_it",
        answer: "source one",
        choices: ["source one", "source two"],
      }),
    ).toBeNull();
    expect(
      messageQuestionIssue({
        ...base,
        mode: "scripture_challenge",
        bibleReference: "John 3:16",
        bibleTranslation: "KJV",
      }),
    ).toBeNull();
    expect(
      messageQuestionIssue({ ...base, mode: "guess_sermon", clues: [] }),
    ).toMatch(/four verified clues/);
    expect(
      messageQuestionIssue({
        ...base,
        mode: "scripture_challenge",
        bibleReference: "John 3:16",
      }),
    ).toMatch(/named Bible translation/);
  });

  it("validates public metadata hashes and reports duplicate external identifiers", async () => {
    const metadata = {
      externalId: "sermon-1",
      title: "Public sermon title",
      sermonDate: "1965-01-01",
      location: "Public listing location",
      language: "en",
      sourceUrl: "https://branham.org/en/messageaudio",
    };
    const item = { ...metadata, contentHash: metadataFingerprint(metadata) };
    expect(validateImportedItem(item)).toEqual(item);
    expect(() =>
      validateImportedItem({ ...item, contentHash: "0".repeat(64) }),
    ).toThrow(/metadata hash mismatch/i);
    async function* items() {
      yield item;
      yield item;
    }
    const preview = await previewImport(items());
    expect(preview.items).toHaveLength(1);
    expect(preview.duplicates).toEqual(["sermon-1"]);
  });

  it("publishes only active, source-linked, reviewed, rights-approved questions", () => {
    expect(
      mayPublishQuestion({
        rightsStatus: "approved",
        reviewStatus: "approved",
        sourceCount: 1,
        active: true,
      }),
    ).toBe(true);
    expect(
      mayPublishQuestion({
        rightsStatus: "pending",
        reviewStatus: "approved",
        sourceCount: 1,
        active: true,
      }),
    ).toBe(false);
    expect(
      mayPublishQuestion({
        rightsStatus: "approved",
        reviewStatus: "approved",
        sourceCount: 0,
        active: true,
      }),
    ).toBe(false);
  });
});

describe("Session Pooler connection policy", () => {
  it("accepts the Supabase shared Session Pooler on port 5432 and rejects unsafe modes", () => {
    expect(
      validateDatabaseUrl(
        "postgresql://pooler:secret@aws-1.pooler.supabase.com:5432/postgres",
      ).port,
    ).toBe("5432");
    expect(() =>
      validateDatabaseUrl(
        "postgresql://pooler:secret@db.example.supabase.co:5432/postgres",
      ),
    ).toThrow(/Session Pooler/);
    expect(() =>
      validateDatabaseUrl(
        "postgresql://pooler:secret@aws-1.pooler.supabase.com:6543/postgres",
      ),
    ).toThrow(/Session Pooler/);
    expect(() =>
      validateDatabaseUrl(
        "postgresql://pooler:secret@aws-1.pooler.supabase.com:5432/postgres?sslmode=disable",
      ),
    ).toThrow(/SSL/);
  });
});
