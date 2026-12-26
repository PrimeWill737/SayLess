import Link from "next/link";
import { Icon } from "@/components/icon";
import Image from "next/image";
export const metadata = { title: "How to play — SAYLESS" };
export default function RulesPage() {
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
      <section className="plain-page">
        <div className="eyebrow">HOW IT WORKS</div>
        <h1>
          Three steps.
          <br />
          <em>Then you’re in.</em>
        </h1>
        <div className="plain-steps">
          <article>
            <b>01</b>
            <h2>Pick a game</h2>
            <p>
              Choose TABOO for fast, playful guessing or THE MESSAGE for
              thoughtful knowledge rounds.
            </p>
          </article>
          <article>
            <b>02</b>
            <h2>Start a room</h2>
            <p>
              Your host gets a short code and invite link. Everyone joins with a
              nickname and avatar.
            </p>
          </article>
          <article>
            <b>03</b>
            <h2>Play together</h2>
            <p>
              Teams take turns, the room keeps score, and everyone can jump back
              in for a rematch.
            </p>
          </article>
        </div>
        <Link className="button button-dark" href="/create">
          Start a room{" "}
          <span className="arrow">
            <Icon name="arrow-up-right" />
          </span>
        </Link>
      </section>
    </main>
  );
}
