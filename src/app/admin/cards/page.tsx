import Image from "next/image";
import Link from "next/link";
import { Icon } from "@/components/icon";
import { CardReview } from "@/features/admin/card-review";
export const metadata = { title: "Card review — SAYLESS" };
export default function AdminCardsPage() {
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
          <Link href="/admin/message-content">THE MESSAGE</Link>
          <Link href="/admin/reports">REPORTS</Link>
          <Link href="/">
            <Icon name="arrow-left" /> Back home
          </Link>
        </nav>
      </header>
      <CardReview />
    </main>
  );
}
