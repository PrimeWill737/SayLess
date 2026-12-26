import Link from "next/link";
import { Icon } from "@/components/icon";
import Image from "next/image";
import { tabooCards } from "@/features/taboo/cards";
export const metadata = { title: "TABOO — SAYLESS" };
export default function TabooPage() {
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
      <section className="detail-hero detail-taboo">
        <div className="eyebrow">
          THE CLASSIC · FAST THINKING · LOUD LAUGHING
        </div>
        <h1>
          Get them to say it.
          <br />
          <em>Without saying it.</em>
        </h1>
        <p>
          One player describes the word. Their team guesses. The catch? Those
          obvious clues are off limits.
        </p>
        <Link href="/create" className="button button-dark">
          Set up a room{" "}
          <span className="arrow">
            <Icon name="arrow-up-right" />
          </span>
        </Link>
        <div className="rules-row">
          <article>
            <b>01</b>
            <strong>Describe</strong>
            <p>
              Give your team clues without saying the target or forbidden words.
            </p>
          </article>
          <article>
            <b>02</b>
            <strong>Guess</strong>
            <p>Get it right before the timer runs out to earn a point.</p>
          </article>
          <article>
            <b>03</b>
            <strong>Pass or play</strong>
            <p>Skip when you need to. The other team gets the next turn.</p>
          </article>
        </div>
      </section>
      <section className="availability">
        <span className="eyebrow muted">CONTENT CHECK</span>
        <h2>Original cards are part of the launch.</h2>
        <p>
          The original deck contains {tabooCards.length} unique cards across{" "}
          {new Set(tabooCards.map((card) => card.category)).size} categories.
          Cards enter live rooms after editorial review and publishing.
        </p>
      </section>
    </main>
  );
}
