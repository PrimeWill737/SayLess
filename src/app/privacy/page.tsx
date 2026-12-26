import Link from "next/link";
import { Icon } from "@/components/icon";
import Image from "next/image";
export const metadata = { title: "Privacy — SAYLESS" };
export default function PrivacyPage() {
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
        <div className="eyebrow">SAYLESS · PRIVACY</div>
        <h1>
          A little about
          <br />
          <em>your data.</em>
        </h1>
        <p>
          This project is still in development. The live privacy policy must be
          reviewed and published before public launch.
        </p>
        <h2>What the product is designed to use</h2>
        <p>
          Casual play is designed around a temporary anonymous identity, a
          nickname, avatar, room membership and game activity. It does not
          require an email or password. Temporary identity may be lost if
          browser data is cleared or the player signs out.
        </p>
        <h2>What is not live here</h2>
        <p>
          This workspace has no configured Supabase service. It is not
          collecting or storing player records through the SAYLESS app.
        </p>
        <p>
          <Link href="/terms">
            Read the development terms note <Icon name="arrow-right" />
          </Link>
        </p>
      </article>
    </main>
  );
}
