import Link from "next/link";
import { Icon } from "@/components/icon";
import Image from "next/image";
export const metadata = { title: "THE MESSAGE — SAYLESS" };
export default function MessagePage() {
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
      <section className="detail-hero detail-message">
        <div className="eyebrow">THE THOUGHTFUL ONE · LEARN TOGETHER</div>
        <h1>
          Good questions.
          <br />
          <em>Deeper conversations.</em>
        </h1>
        <p>
          Bring Scripture and sermon knowledge into a respectful game built for
          learning and fellowship.
        </p>
        <Link href="/create?game=MESSAGE" className="button button-dark">
          Set up a room{" "}
          <span className="arrow">
            <Icon name="arrow-up-right" />
          </span>
        </Link>
        <div className="mode-grid">
          <div>
            01 <strong>Complete the Quote</strong>
          </div>
          <div>
            02 <strong>Guess the Sermon</strong>
          </div>
          <div>
            03 <strong>Message Taboo</strong>
          </div>
          <div>
            04 <strong>Who Said It?</strong>
          </div>
          <div>
            05 <strong>Scripture Challenge</strong>
          </div>
          <div>
            06 <strong>Sermon Battles</strong>
          </div>
        </div>
      </section>
      <section className="availability">
        <span className="eyebrow muted">CONTENT & SOURCES</span>
        <h2>Respect starts with accurate sources.</h2>
        <p>
          Questions are built from publicly accessible facts and sermon
          metadata, with source references attached. Prompts are written for the
          game; full sermons, audio and translations stay with their publishers.
        </p>
      </section>
    </main>
  );
}
