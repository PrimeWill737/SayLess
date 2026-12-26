"use client";

import { useEffect, useState } from "react";
import { GuestSessionForm } from "@/features/rooms/guest-session-form";
import { PageSkeleton } from "@/components/loaders";

type Card = {
  id: string;
  targetWord: string;
  forbiddenWords: string[];
  difficulty: string;
  locale: string;
  status: string;
  sourceNote: string;
  category: string;
};

type ReviewAction = "approve" | "publish" | "archive" | "return";

export function CardReview() {
  const [cards, setCards] = useState<Card[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [setupRequired, setSetupRequired] = useState(false);

  async function load() {
    try {
      const response = await fetch("/api/admin/cards", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "Could not load card review.");
      } else if (data.setupRequired) {
        setSetupRequired(true);
        setError("");
        setCards([]);
        setSelectedIds([]);
      } else {
        setSetupRequired(false);
        setError("");
        setCards(data.cards);
        setSelectedIds((current) =>
          current.filter((id) =>
            data.cards.some((card: Card) => card.id === id),
          ),
        );
      }
    } catch {
      setError("Could not connect to the review service.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void fetch("/api/admin/cards", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) {
          setError(data.error ?? "Could not load card review.");
        } else if (data.setupRequired) {
          setSetupRequired(true);
          setError("");
          setCards([]);
          setSelectedIds([]);
        } else {
          setSetupRequired(false);
          setError("");
          setCards(data.cards);
        }
      })
      .catch(() => setError("Could not connect to the review service."))
      .finally(() => setLoading(false));
  }, []);

  async function review(cardId: string, action: ReviewAction) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/cards", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cardId, action }),
      });
      const data = await response.json();
      if (!response.ok) setError(data.error ?? "Review could not be saved.");
      else await load();
    } catch {
      setError("Could not connect to the review service.");
    } finally {
      setBusy(false);
    }
  }

  const selectedCards = cards.filter((card) => selectedIds.includes(card.id));
  const approveIds = selectedCards
    .filter((card) => ["draft", "needs_review"].includes(card.status))
    .map((card) => card.id);
  const publishIds = selectedCards
    .filter((card) => card.status === "approved")
    .map((card) => card.id);

  function selectAll(statuses: string[]) {
    setSelectedIds(
      cards
        .filter((card) => statuses.includes(card.status))
        .map((card) => card.id),
    );
  }

  function toggleSelected(cardId: string) {
    setSelectedIds((current) =>
      current.includes(cardId)
        ? current.filter((id) => id !== cardId)
        : [...current, cardId],
    );
  }

  async function reviewSelected(action: "approve" | "publish") {
    const cardIds = action === "approve" ? approveIds : publishIds;
    if (cardIds.length === 0) return;
    if (
      action === "publish" &&
      !window.confirm(`Publish ${cardIds.length} selected TABOO card(s)?`)
    )
      return;

    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/cards", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cardIds, action }),
      });
      const data = await response.json();
      if (!response.ok)
        setError(data.error ?? "Bulk review could not be saved.");
      else {
        setSelectedIds([]);
        await load();
      }
    } catch {
      setError("Could not connect to the review service.");
    } finally {
      setBusy(false);
    }
  }

  const count = (status: string) =>
    cards.filter((card) => card.status === status).length;
  const selectable = (status: string) =>
    ["draft", "needs_review", "approved"].includes(status);

  if (loading)
    return <PageSkeleton variant="admin" label="Loading editorial queue…" />;
  if (setupRequired || error.includes("Admin access is not enabled"))
    return (
      <section className="admin-panel">
        <div className="eyebrow">ADMIN ACCESS</div>
        <h1>Set up your editor profile.</h1>
        <p>
          Start a guest session, then grant that profile editor access using the
          one-time SQL statement in <code>docs/ADMIN-SETUP.md</code>. Only
          database administrators should run that statement.
        </p>
        <GuestSessionForm />
      </section>
    );

  return (
    <section className="admin-panel">
      <div className="eyebrow">CONTENT REVIEW</div>
      <h1>TABOO card library</h1>
      <p>
        Review every card before it becomes available in games. Approval and
        publication are separate steps.
      </p>
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      <div className="admin-counts">
        <span>{count("draft")} draft</span>
        <span>{count("needs_review")} needs review</span>
        <span>{count("approved")} approved</span>
        <span>{count("published")} published</span>
      </div>
      {cards.length === 0 ? (
        <p>
          No cards have been seeded yet. Run <code>bun run db:seed:taboo</code>{" "}
          against the intended project.
        </p>
      ) : (
        <>
          <div className="admin-bulk-controls" aria-label="Bulk card review">
            <div className="admin-bulk-selection">
              <strong>{selectedIds.length} selected</strong>
              <button
                type="button"
                className="button button-outline"
                disabled={busy || count("draft") + count("needs_review") === 0}
                onClick={() => selectAll(["draft", "needs_review"])}
              >
                Select all drafts and needs review
              </button>
              <button
                type="button"
                className="button button-outline"
                disabled={busy || count("approved") === 0}
                onClick={() => selectAll(["approved"])}
              >
                Select all approved
              </button>
              <button
                type="button"
                className="quiet-action"
                disabled={busy || selectedIds.length === 0}
                onClick={() => setSelectedIds([])}
              >
                Clear selection
              </button>
            </div>
            <div className="admin-card-actions">
              <button
                type="button"
                className="button button-outline"
                disabled={busy || approveIds.length === 0}
                onClick={() => void reviewSelected("approve")}
              >
                Approve selected ({approveIds.length})
              </button>
              <button
                type="button"
                className="button button-dark"
                disabled={busy || publishIds.length === 0}
                onClick={() => void reviewSelected("publish")}
              >
                Publish selected ({publishIds.length})
              </button>
            </div>
          </div>
          <div className="admin-card-list">
            {cards.map((card) => (
              <article className="admin-card" key={card.id}>
                <div className="admin-card-heading">
                  <div>
                    <small>
                      {card.category} · {card.difficulty} · {card.locale}
                    </small>
                    <h2>{card.targetWord}</h2>
                  </div>
                  <span className={`status-pill status-${card.status}`}>
                    {card.status.replace("_", " ")}
                  </span>
                </div>
                <p className="forbidden-list">
                  Avoid: {card.forbiddenWords.join(" · ")}
                </p>
                <p className="admin-source-note">{card.sourceNote}</p>
                <div className="admin-card-actions">
                  {selectable(card.status) && (
                    <label className="admin-card-select">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(card.id)}
                        disabled={busy}
                        onChange={() => toggleSelected(card.id)}
                      />
                      Select card
                    </label>
                  )}
                  {["draft", "needs_review"].includes(card.status) && (
                    <button
                      disabled={busy}
                      className="button button-outline"
                      onClick={() => void review(card.id, "approve")}
                    >
                      Approve
                    </button>
                  )}
                  {card.status === "approved" && (
                    <>
                      <button
                        disabled={busy}
                        className="button button-dark"
                        onClick={() => void review(card.id, "publish")}
                      >
                        Publish
                      </button>
                      <button
                        disabled={busy}
                        className="button button-outline"
                        onClick={() => void review(card.id, "return")}
                      >
                        Needs changes
                      </button>
                    </>
                  )}
                  {card.status !== "archived" &&
                    card.status !== "published" && (
                      <button
                        disabled={busy}
                        className="quiet-action"
                        onClick={() => void review(card.id, "archive")}
                      >
                        Archive
                      </button>
                    )}
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
