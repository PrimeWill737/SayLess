import Image from "next/image";
import Link from "next/link";
import { Icon } from "@/components/icon";
import { ModerationQueue } from "@/features/admin/moderation";
export const metadata = { title: "Moderation — SAYLESS" };
export default function ReportsPage() {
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
        <nav className="admin-nav">
          <Link href="/admin/cards">TABOO</Link>
          <Link href="/admin/message-content">THE MESSAGE</Link>
          <Link href="/">
            <Icon name="arrow-left" /> Home
          </Link>
        </nav>
      </header>
      <ModerationQueue />
    </main>
  );
}
