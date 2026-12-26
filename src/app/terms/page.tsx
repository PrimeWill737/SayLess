import Link from "next/link";
import { Icon } from "@/components/icon";
import Image from "next/image";
export const metadata = { title: "Terms — SAYLESS" };
export default function TermsPage() {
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
      <article className="plain-page legal-page">
        <div className="eyebrow">SAYLESS · TERMS</div>
        <h1>
          Play fair.
          <br />
          <em>Be good company.</em>
        </h1>
        <p>
          This is a development placeholder, not final legal terms. Final terms
          should be reviewed before the app is opened to players.
        </p>
        <h2>When the service is available</h2>
        <p>
          Players will be expected to use respectful nicknames and follow the
          host’s room rules. Hosts will be able to remove players and lock a
          room. Players should report inaccurate or inappropriate game content.
        </p>
        <h2>Content</h2>
        <p>
          THE MESSAGE questions will only be published after source permission,
          attribution and editorial review are recorded.
        </p>
        <p>
          <Link href="/rules">
            How to play <Icon name="arrow-right" />
          </Link>
        </p>
      </article>
    </main>
  );
}
