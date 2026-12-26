"use client";

import { type FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/icon";
import { FancyLoader } from "@/components/loaders";

export function CreateRoomForm({
  initialGameSection = "TABOO",
}: {
  initialGameSection?: "TABOO" | "MESSAGE";
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [gameSection, setGameSection] = useState<"TABOO" | "MESSAGE">(
    initialGameSection,
  );

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: formData.get("displayName"),
          gameSection: formData.get("gameSection"),
          messageMode:
            formData.get("gameSection") === "MESSAGE"
              ? formData.get("messageMode")
              : "guess_sermon",
          battleMode:
            formData.get("gameSection") === "MESSAGE"
              ? formData.get("battleMode")
              : "off",
          avatarKey: formData.get("avatarKey"),
          visibility: formData.get("visibility"),
          joinPolicy: formData.get("joinPolicy"),
          turnSeconds: Number(formData.get("turnSeconds")),
          targetScore:
            formData.get("gameSection") === "TABOO"
              ? Number(formData.get("targetScore") ?? 10)
              : 10,
          totalTurns: Number(formData.get("totalTurns") ?? 0),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not create room.");
      router.push(`/room/${data.roomCode}`);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not create room.",
      );
      setBusy(false);
    }
  }

  return (
    <form className="room-setup-form" onSubmit={(event) => void submit(event)}>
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
        CHOOSE A GAME
        <select
          name="gameSection"
          value={gameSection}
          onChange={(event) =>
            setGameSection(event.target.value as "TABOO" | "MESSAGE")
          }
        >
          <option value="TABOO">TABOO</option>
          <option value="MESSAGE">THE MESSAGE</option>
        </select>
      </label>
      {gameSection === "MESSAGE" && (
        <>
          <label>
            THE MESSAGE MODE
            <select name="messageMode" defaultValue="guess_sermon">
              <option value="complete_quote">Complete the Quote</option>
              <option value="guess_sermon">Guess the Sermon</option>
              <option value="message_taboo">Message Taboo</option>
              <option value="who_said_it">Who Said It?</option>
              <option value="scripture_challenge">Scripture Challenge</option>
            </select>
          </label>
          <label>
            SERMON BATTLES PLAYLIST
            <select name="battleMode" defaultValue="off">
              <option value="off">Off</option>
              <option value="sermon_battles">Play all five modes</option>
            </select>
          </label>
          <p className="form-help">
            Sermon Battles runs one round from each of the five THE MESSAGE
            modes and needs at least one published question in every mode.
            Message Taboo uses its own question deck and scoring; classic TABOO
            is a separate game above.
          </p>
        </>
      )}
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
      <div className="room-setup-row">
        <label>
          TURN LENGTH
          <select name="turnSeconds" defaultValue="60">
            <option value="30">30 seconds</option>
            <option value="45">45 seconds</option>
            <option value="60">60 seconds</option>
            <option value="90">90 seconds</option>
            <option value="120">2 minutes</option>
          </select>
        </label>
        {gameSection === "TABOO" && (
          <label>
            TARGET SCORE
            <select name="targetScore" defaultValue="10">
              <option value="5">5 points</option>
              <option value="10">10 points</option>
              <option value="15">15 points</option>
              <option value="20">20 points</option>
            </select>
          </label>
        )}
      </div>
      <label>
        TOTAL TURNS
        <select name="totalTurns" defaultValue="0">
          <option value="0">Auto (even turns, scales with players)</option>
          <option value="2">2 turns (1 each)</option>
          <option value="4">4 turns (2 each)</option>
          <option value="6">6 turns (3 each)</option>
          <option value="8">8 turns (4 each)</option>
          <option value="10">10 turns (5 each)</option>
          <option value="12">12 turns (6 each)</option>
          <option value="16">16 turns (8 each)</option>
          <option value="20">20 turns (10 each)</option>
        </select>
      </label>
      <label>
        WHO CAN JOIN
        <select name="joinPolicy" defaultValue="open">
          <option value="open">Anyone with the code</option>
          <option value="approval">I approve each player</option>
        </select>
      </label>
      <input type="hidden" name="visibility" value="private" />
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      <button className="button button-dark" disabled={busy} type="submit">
        {busy ? (
          <>
            Creating your room
            <FancyLoader />
          </>
        ) : (
          <>
            Create room
            <span className="arrow" aria-hidden="true">
              <Icon name="arrow-up-right" />
            </span>
          </>
        )}
      </button>
    </form>
  );
}
