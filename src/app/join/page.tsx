import Image from "next/image";
import Link from "next/link";
import { Icon } from "@/components/icon";
import { JoinRoomForm } from "@/features/rooms/join-room-form";

export const metadata = { title: "Join a room — SAYLESS" };

export default async function JoinPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>;
}) {
  const params = await searchParams;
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
      <section className="flow-card join-card">
        <div className="eyebrow">YOU HAVE AN INVITE</div>
        <h1>
          Find your
          <br />
          <em>people.</em>
        </h1>
        <p>Enter the room code your host shared with you.</p>
        <JoinRoomForm initialCode={params.code} />
        <p className="form-hint">
          Room codes use six letters and numbers. Ask your host for a fresh
          invite if it has expired.
        </p>
      </section>
    </main>
  );
}
