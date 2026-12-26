import Image from "next/image";
import Link from "next/link";
import { Icon } from "@/components/icon";
import { MessageReview } from "@/features/admin/message-review";
export const metadata = { title: "THE MESSAGE review — SAYLESS" };
export default function MessageContentPage() {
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
          <Link href="/admin/cards">TABOO cards</Link>
          <Link href="/admin/reports">Reports</Link>
          <Link href="/">
            <Icon name="arrow-left" /> Home
          </Link>
        </nav>
      </header>
      <MessageReview />
    </main>
  );
}
