"use client";

import { type FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/icon";
import { FancyLoader } from "@/components/loaders";

export function JoinRoomForm({ initialCode = "" }: { initialCode?: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const code = String(formData.get("code") ?? "")
      .trim()
      .toUpperCase();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/rooms/${encodeURIComponent(code)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: formData.get("displayName"),
          avatarKey: formData.get("avatarKey"),
        }),
      });
      const data = await response.json();
      if (response.status === 202) {
        setNotice(
          "Your request is with the host. Keep this page open while they approve you.",
        );
      } else if (!response.ok) {
        throw new Error(data.error ?? "Could not join that room.");
      } else {
        router.push(`/room/${code}`);
      }
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not join that room.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="room-setup-form" onSubmit={(event) => void submit(event)}>
      <label>
        ROOM CODE
        <input
          name="code"
          defaultValue={initialCode}
          autoCapitalize="characters"
          autoComplete="off"
          minLength={6}
          maxLength={6}
          pattern="[A-HJ-NP-Z2-9]{6}"
          placeholder="K7M4QX"
          required
        />
      </label>
      <label>
        YOUR NICKNAME
        <input
          name="displayName"
          autoComplete="nickname"
          maxLength={24}
          required
        />
      </label>
      <label>
        AVATAR
        <select name="avatarKey" defaultValue="sun">
          <option value="sun">Sun</option>
          <option value="moon">Moon</option>
          <option value="leaf">Leaf</option>
          <option value="star">Star</option>
          <option value="wave">Wave</option>
          <option value="bolt">Bolt</option>
        </select>
      </label>
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="form-notice">
          {notice}
        </p>
      )}
      <button className="button button-dark" disabled={busy} type="submit">
        {busy ? (
          <>
            Joining
            <FancyLoader />
          </>
        ) : (
          <>
            Join room
            <span className="arrow" aria-hidden="true">
              <Icon name="arrow-up-right" />
            </span>
          </>
        )}
      </button>
    </form>
  );
}
