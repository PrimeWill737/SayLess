import Image from "next/image";
import Link from "next/link";
import { Icon } from "@/components/icon";
import { CreateRoomForm } from "@/features/rooms/create-room-form";

export const metadata = { title: "Start a room — SAYLESS" };

export default async function CreatePage({
  searchParams,
}: {
  searchParams: Promise<{ game?: string | string[] }>;
}) {
  const params = await searchParams;
  const initialGameSection =
    params.game === "MESSAGE" ? "MESSAGE" : "TABOO";
  return (
    <main className="flow-shell">
      <header className="flow-nav">
        <Link className="wordmark" href="/" aria-label="SAYLESS home">
          <Image
            src="/sayless-logo.png"
            alt="SAYLESS — Play, learn, connect"
            width={2048}
            height={665}
            className="sayless-logo"
            priority
          />
        </Link>
        <Link href="/">
          <Icon name="arrow-left" /> Back home
        </Link>
      </header>
      <section className="flow-card">
        <div className="eyebrow">
          <span className="live-dot" /> YOUR ROOM STARTS HERE
        </div>
        <h1>
          Bring your
          <br />
          <em>people in.</em>
        </h1>
        <p>
          Choose a game and settings. Friends can join with a code; no account
          is needed.
        </p>
        <CreateRoomForm initialGameSection={initialGameSection} />
      </section>
    </main>
  );
}
