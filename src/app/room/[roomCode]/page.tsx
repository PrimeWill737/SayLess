import Image from "next/image";
import Link from "next/link";
import { Icon } from "@/components/icon";
import { RoomLobby } from "@/features/rooms/room-lobby";

export const metadata = { title: "Room lobby — SAYLESS" };

export default async function RoomPage({
  params,
}: {
  params: Promise<{ roomCode: string }>;
}) {
  const { roomCode } = await params;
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
      <RoomLobby roomCode={roomCode.toUpperCase()} />
    </main>
  );
}
