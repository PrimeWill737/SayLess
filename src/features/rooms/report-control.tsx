"use client";

import { type FormEvent, useState } from "react";

export function ReportControl({
  roomCode,
  type = "room",
  targetId,
}: {
  roomCode: string;
  type?: "room" | "taboo_card" | "message_question";
  targetId?: string;
}) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        roomCode,
        type,
        targetId,
        reason: form.get("reason"),
        details: form.get("details"),
      }),
    });
    const data = await response.json();
    if (!response.ok) setError(data.error ?? "Report could not be sent.");
    else {
      setDone(true);
      setOpen(false);
    }
  }
  if (done)
    return (
      <span className="report-thanks" role="status">
        Thanks. The host team will review it.
      </span>
    );
  return (
    <div className="report-control">
      <button
        className="quiet-action"
        type="button"
        onClick={() => setOpen(!open)}
      >
        Report {type === "room" ? "a concern" : "this question"}
      </button>
      {open && (
        <form className="report-form" onSubmit={(event) => void submit(event)}>
          <label>
            REASON
            <select name="reason">
              <option value="inappropriate">Inappropriate content</option>
              <option value="harassment">Harassment or conduct</option>
              <option value="incorrect">Incorrect answer or source</option>
              <option value="technical">Technical issue</option>
              <option value="other">Other</option>
            </select>
          </label>
          <label>
            DETAILS
            <textarea name="details" minLength={5} maxLength={500} required />
          </label>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button className="button button-dark">Send report</button>
        </form>
      )}
    </div>
  );
}
