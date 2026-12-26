"use client";

import { type FormEvent, useState } from "react";

const example = JSON.stringify(
  [
    {
      externalId: "1201-000",
      title: "Public sermon title",
      sermonDate: "1965-01-01",
      location: "Public listing location",
      durationSeconds: 3600,
      language: "en",
      sourceUrl: "https://branham.org/en/messageaudio",
    },
  ],
  null,
  2,
);

export function MetadataImport() {
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function run(formElement: HTMLFormElement, dryRun: boolean) {
    setBusy(true);
    setError("");
    setResult("");
    const form = new FormData(formElement);
    let items: unknown;
    try {
      items = JSON.parse(String(form.get("items")));
    } catch {
      setError("Paste a valid JSON array of public metadata records.");
      setBusy(false);
      return;
    }
    const response = await fetch("/api/admin/metadata-import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        dryRun,
        sourceTitle: form.get("sourceTitle"),
        sourceUrl: form.get("sourceUrl"),
        items,
      }),
    });
    const data = await response.json();
    if (!response.ok) setError(data.error ?? "Import failed.");
    else setResult(JSON.stringify(data, null, 2));
    setBusy(false);
  }
  function preview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run(event.currentTarget, true);
  }
  return (
    <section className="metadata-import">
      <h2>Import public metadata</h2>
      <p>
        JSON accepts sermon identifiers, titles, dates, locations, durations,
        language, and public source URLs. It rejects transcript text. Preview
        first, then commit the same payload.
      </p>
      <form className="message-editor" onSubmit={preview}>
        <label>
          LISTING TITLE
          <input
            name="sourceTitle"
            defaultValue="VGR Message Audio listing"
            required
          />
        </label>
        <label>
          LISTING URL
          <input
            name="sourceUrl"
            type="url"
            defaultValue="https://branham.org/en/messageaudio"
            required
          />
        </label>
        <label>
          METADATA JSON
          <textarea name="items" defaultValue={example} required />
        </label>
        <div className="import-actions">
          <button
            className="button button-outline"
            disabled={busy}
            type="submit"
          >
            Preview import
          </button>
          <button
            className="button button-dark"
            disabled={busy}
            type="button"
            onClick={(event) => {
              const form = event.currentTarget.form;
              if (form) void run(form, false);
            }}
          >
            Commit import
          </button>
        </div>
      </form>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {result && (
        <pre className="import-result" role="status">
          {result}
        </pre>
      )}
    </section>
  );
}
