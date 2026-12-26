"use client";

import { type FormEvent, useState } from "react";
import { FancyLoader } from "@/components/loaders";

export function GuestSessionForm() {
  const [done, setDone] = useState(false);
  const [playerId, setPlayerId] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/guest-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: form.get("displayName"),
          avatarKey: form.get("avatarKey"),
        }),
      });
      const data = await response.json();
      if (!response.ok)
        setError(data.error ?? "Could not start a guest session.");
      else {
        setPlayerId(data.playerId);
        setDone(true);
      }
    } catch {
      setError(
        "Could not reach the local SAYLESS server. Check that it is running and try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  if (done)
    return (
      <p className="form-notice" role="status">
        Guest session ready. Profile ID: <code>{playerId}</code>. Ask a database
        administrator to enable this exact profile, then refresh this page.
      </p>
    );
  return (
    <form className="room-setup-form" onSubmit={(event) => void submit(event)}>
      <label>
        ADMIN PROFILE NICKNAME
        <input name="displayName" maxLength={24} required />
      </label>
      <label>
        AVATAR
        <select name="avatarKey">
          <option value="sun">Sun</option>
          <option value="moon">Moon</option>
          <option value="leaf">Leaf</option>
          <option value="star">Star</option>
        </select>
      </label>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button className="button button-dark" disabled={busy}>
        {busy ? (
          <>
            Creating profile
            <FancyLoader />
          </>
        ) : (
          "Create admin profile"
        )}
      </button>
    </form>
  );
}
