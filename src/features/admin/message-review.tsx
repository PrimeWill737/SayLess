"use client";

import { type FormEvent, useEffect, useState } from "react";
import { MetadataImport } from "@/features/admin/metadata-import";
import { PageSkeleton } from "@/components/loaders";

type Question = {
  id: string;
  mode: string;
  prompt: string;
  answer: string;
  explanation: string;
  difficulty: string;
  rightsStatus: string;
  status: string;
  locator: string;
  sourceTitle: string;
  sourceUrl: string;
  permissionReference: string | null;
  bibleReference: string | null;
  bibleTranslation: string | null;
};
const modes = [
  ["guess_sermon", "Guess the Sermon"],
  ["message_taboo", "Message Taboo"],
  ["who_said_it", "Who Said It?"],
  ["complete_quote", "Complete the Quote"],
  ["scripture_challenge", "Scripture Challenge"],
];

export function MessageReview() {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [authorized, setAuthorized] = useState(false);

  async function load() {
    try {
      const response = await fetch("/api/admin/message-content", {
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "Could not load THE MESSAGE review.");
        setAuthorized(response.status !== 403);
      } else {
        setError("");
        setAuthorized(true);
        setQuestions(data.questions);
      }
    } catch {
      setError("Could not connect to the review service.");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void fetch("/api/admin/message-content", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) {
          setError(data.error ?? "Could not load review.");
          setAuthorized(response.status !== 403);
        } else {
          setAuthorized(true);
          setQuestions(data.questions);
        }
        setLoading(false);
      })
      .catch(() => {
        setError("Could not connect to the review service.");
        setLoading(false);
      });
  }, []);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      const response = await fetch("/api/admin/message-content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: form.get("mode"),
          prompt: form.get("prompt"),
          answer: form.get("answer"),
          acceptedAnswers: [],
          choices: String(form.get("choices") ?? "")
            .split(/[\n,]/)
            .map((choice) => choice.trim())
            .filter(Boolean),
          clues: String(form.get("clues") ?? "")
            .split(/[\n,]/)
            .map((clue) => clue.trim())
            .filter(Boolean),
          explanation: form.get("explanation"),
          difficulty: form.get("difficulty"),
          sourceTitle: form.get("sourceTitle"),
          sourceUrl: form.get("sourceUrl"),
          sourceIdentifier: form.get("sourceIdentifier"),
          sourceLocator: form.get("sourceLocator"),
          permissionReference: form.get("permissionReference") || undefined,
          bibleReference: form.get("bibleReference") || undefined,
          bibleTranslation: form.get("bibleTranslation") || undefined,
        }),
      });
      const data = await response.json();
      if (!response.ok) setError(data.error ?? "Question could not be saved.");
      else {
        formElement.reset();
        await load();
      }
    } catch {
      setError("Could not connect to the review service.");
    } finally {
      setBusy(false);
    }
  }
  async function review(questionId: string, action: string) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/message-content", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId, action }),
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
  async function reviewAll(action: "approve_all" | "publish_all") {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/message-content", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await response.json();
      if (!response.ok) setError(data.error ?? "Bulk review could not be saved.");
      else await load();
    } catch {
      setError("Could not connect to the review service.");
    } finally {
      setBusy(false);
    }
  }

  if (loading)
    return <PageSkeleton variant="admin" label="Loading THE MESSAGE review…" />;
  if (!authorized)
    return (
      <section className="admin-panel">
        <div className="eyebrow">ADMIN ACCESS REQUIRED</div>
        <h1>Message question review</h1>
        <p>
          Enable your verified profile in the database using the instructions in
          docs/ADMIN-SETUP.md.
        </p>
        {error}
      </section>
    );
  return (
    <section className="admin-panel">
      <div className="eyebrow">PUBLIC FACTS · ORIGINAL QUESTIONS</div>
      <h1>THE MESSAGE question bank</h1>
      <p>
        Use cited public facts and metadata. Do not paste sermon transcripts,
        audio text or Bible translation text unless the required reuse basis is
        documented.
      </p>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <form className="message-editor" onSubmit={(event) => void create(event)}>
        <label>
          MODE
          <select name="mode">
            {modes.map(([value, label]) => (
              <option value={value} key={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          ORIGINAL QUESTION
          <input name="prompt" minLength={8} maxLength={500} required />
        </label>
        <label>
          ANSWER
          <input name="answer" maxLength={180} required />
        </label>
        <label>
          ANSWER CHOICES OR FORBIDDEN WORDS (one per line; required by mode)
          <textarea name="choices" maxLength={500} />
        </label>
        <label>
          FOUR VERIFIED CLUES (Guess the Sermon, one per line)
          <textarea name="clues" maxLength={1000} />
        </label>
        <label>
          EXPLANATION
          <textarea name="explanation" minLength={8} maxLength={600} required />
        </label>
        <label>
          DIFFICULTY
          <select name="difficulty">
            <option>easy</option>
            <option>medium</option>
            <option>hard</option>
            <option>expert</option>
          </select>
        </label>
        <label>
          SOURCE TITLE
          <input name="sourceTitle" maxLength={180} required />
        </label>
        <label>
          PUBLIC SOURCE URL
          <input name="sourceUrl" type="url" placeholder="https://…" required />
        </label>
        <label>
          SERMON / SOURCE ID
          <input name="sourceIdentifier" maxLength={80} />
        </label>
        <label>
          FACTUAL LOCATOR
          <input
            name="sourceLocator"
            maxLength={180}
            placeholder="Public title listing, date, location, or page heading"
            required
          />
        </label>
        <label>
          SEPARATE PERMISSION REFERENCE (quote/verse modes only)
          <input name="permissionReference" maxLength={240} />
        </label>
        <label>
          BIBLE REFERENCE (SCRIPTURE CHALLENGE)
          <input name="bibleReference" maxLength={120} />
        </label>
        <label>
          BIBLE TRANSLATION (SCRIPTURE CHALLENGE)
          <input name="bibleTranslation" maxLength={80} />
        </label>
        <button className="button button-dark" disabled={busy}>
          {busy ? "Saving…" : "Save draft"}
        </button>
      </form>
      <div className="admin-card-actions" style={{ marginTop: "1rem" }}>
        <button
          type="button"
          className="button button-outline"
          disabled={
            busy ||
            !questions.some((q) => ["draft", "needs_review"].includes(q.status))
          }
          onClick={() => void reviewAll("approve_all")}
        >
          Approve all drafts
        </button>
        <button
          type="button"
          className="button button-dark"
          disabled={
            busy ||
            !questions.some(
              (q) => q.status === "approved" && q.rightsStatus === "approved",
            )
          }
          onClick={() => void reviewAll("publish_all")}
        >
          Publish all approved
        </button>
      </div>
      <div className="admin-card-list message-question-list">
        {questions.map((question) => (
          <article className="admin-card" key={question.id}>
            <div className="admin-card-heading">
              <div>
                <small>
                  {question.mode.replaceAll("_", " ")} · {question.difficulty} ·{" "}
                  {question.rightsStatus}
                </small>
                <h2>{question.prompt}</h2>
              </div>
              <span className={`status-pill status-${question.status}`}>
                {question.status.replaceAll("_", " ")}
              </span>
            </div>
            <p>
              <strong>Answer:</strong> {question.answer}
            </p>
            <p className="admin-source-note">
              <a href={question.sourceUrl} target="_blank" rel="noreferrer">
                {question.sourceTitle}
              </a>{" "}
              · {question.locator}
            </p>
            {question.bibleReference && question.bibleTranslation && (
              <p className="admin-source-note">
                Scripture: {question.bibleReference} ·{" "}
                {question.bibleTranslation}
              </p>
            )}
            <div className="admin-card-actions">
              {["draft", "needs_review"].includes(question.status) && (
                <button
                  className="button button-outline"
                  disabled={busy}
                  onClick={() => void review(question.id, "approve")}
                >
                  Approve
                </button>
              )}
              {question.status === "approved" && (
                <button
                  className="button button-dark"
                  disabled={busy}
                  onClick={() => void review(question.id, "publish")}
                >
                  Publish
                </button>
              )}
              {question.status !== "archived" &&
                question.status !== "published" && (
                  <button
                    className="quiet-action"
                    disabled={busy}
                    onClick={() => void review(question.id, "archive")}
                  >
                    Archive
                  </button>
                )}
            </div>
          </article>
        ))}
      </div>
      <MetadataImport />
    </section>
  );
}
