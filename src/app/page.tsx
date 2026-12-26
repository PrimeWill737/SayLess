import Link from "next/link";
import Image from "next/image";
import { Icon } from "@/components/icon";

const Logo = ({ className = "" }: { className?: string }) => (
  <Image
    src="/sayless-logo.png"
    alt="SAYLESS — Play, learn, connect"
    width={2048}
    height={665}
    priority
    className={`sayless-logo ${className}`.trim()}
  />
);

const Arrow = () => (
  <span aria-hidden="true" className="arrow">
    <Icon name="arrow-up-right" />
  </span>
);

export default function HomePage() {
  return (
    <main className="site-shell">
      <header className="topbar">
        <Link className="wordmark" href="/" aria-label="SAYLESS home">
          <Logo />
        </Link>
        <nav aria-label="Main navigation" className="nav-links">
          <Link href="/taboo">The games</Link>
          <Link href="/rules">How to play</Link>
        </nav>
        <Link className="nav-join" href="/join">
          Join a room <Icon name="arrow-up-right" aria-hidden="true" />
        </Link>
      </header>

      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-copy">
          <div className="eyebrow">
            <span className="live-dot" /> MADE FOR YOUR PEOPLE
          </div>
          <h1 id="hero-title">
            Less scrolling.
            <br />
            <em>More “wait, what?”</em>
          </h1>
          <p className="hero-intro">
            The room’s getting good. Pull your people together for a game that
            gets everyone talking.
          </p>
          <div className="hero-actions">
            <Link className="button button-dark" href="/create">
              Start a room <Arrow />
            </Link>
            <Link className="text-link" href="/join">
              I have a room code <Icon name="arrow-right" aria-hidden="true" />
            </Link>
          </div>
          <div className="trust-row">
            <span className="avatars" aria-hidden="true">
              <b>O</b>
              <b>T</b>
              <b>A</b>
              <b>+</b>
            </span>
            <span>No account. No awkward intro. Just play.</span>
          </div>
        </div>
        <div
          className="hero-art"
          aria-label="Illustration of friends gathered around a game"
          role="img"
        >
          <div className="art-sticker sticker-top">
            YOUR TURN <Icon name="sparkle" />
          </div>
          <div className="art-sun" />
          <div className="orbit orbit-one" />
          <div className="orbit orbit-two" />
          <div className="art-card card-back">
            <span>say</span>
            <strong>LESS</strong>
            <small>GOOD GAMES, GREAT COMPANY</small>
          </div>
          <div className="art-card card-front">
            <span>describe it</span>
            <strong>
              WITHOUT
              <br />
              SAYING IT.
            </strong>
            <Icon name="arrow-up-right" />
          </div>
          <div className="art-person person-left">
            <b>O</b>
            <i />
          </div>
          <div className="art-person person-right">
            <b>T</b>
            <i />
          </div>
          <div className="art-sticker sticker-bottom">
            ROUND 01 <Icon name="sparkle" />
          </div>
        </div>
      </section>

      <section className="games-section" aria-labelledby="games-heading">
        <div className="section-heading">
          <div>
            <div className="eyebrow muted">PICK YOUR KIND OF CHAOS</div>
            <h2 id="games-heading">
              Two ways to <span>say less.</span>
            </h2>
          </div>
          <p>One room, one link, a whole lot of “I knew that.”</p>
        </div>
        <div className="game-grid">
          <Link
            href="/taboo"
            className="game-card taboo-card"
            aria-label="Explore and play TABOO"
          >
            <div className="game-card-top">
              <span className="game-index">01 / THE CLASSIC</span>
              <span className="game-glyph" aria-hidden="true">
                <Icon name="sparkle" />
              </span>
            </div>
            <div className="mini-card-stack" aria-hidden="true">
              <div className="mini-card mini-back">
                DON’T
                <br />
                SAY IT
              </div>
              <div className="mini-card mini-front">
                <small>YOUR WORD</small>
                <strong>VACATION</strong>
                <span>
                  <Icon name="sparkle" /> &nbsp; beach &nbsp;{" "}
                  <Icon name="sparkle" /> &nbsp; hotel
                </span>
              </div>
            </div>
            <div className="game-card-copy">
              <div>
                <h3>TABOO</h3>
                <p>
                  Get them to say it. Without saying any of the obvious stuff.
                </p>
              </div>
              <span className="round-link" aria-hidden="true">
                <Icon name="arrow-up-right" />
              </span>
            </div>
            <div className="game-meta">
              <span>FAST THINKING</span>
              <span>LOUD LAUGHING</span>
              <span>ALL AGES</span>
            </div>
          </Link>
          <Link
            href="/message"
            className="game-card message-card"
            aria-label="Explore and play THE MESSAGE"
          >
            <div className="game-card-top">
              <span className="game-index">02 / THE THOUGHTFUL ONE</span>
              <span className="game-glyph" aria-hidden="true">
                <Icon name="sparkle" />
              </span>
            </div>
            <div className="message-visual" aria-hidden="true">
              <div className="message-orbit" />
              <span className="verse-mark">“</span>
              <div className="message-lines">
                <i />
                <i />
                <i />
              </div>
              <span className="message-label">
                A LITTLE WISDOM
                <br />
                GOES A LONG WAY
              </span>
            </div>
            <div className="game-card-copy">
              <div>
                <h3>THE MESSAGE</h3>
                <p>Scripture, sermons, and the questions that stay with you.</p>
              </div>
              <span className="round-link" aria-hidden="true">
                <Icon name="arrow-up-right" />
              </span>
            </div>
            <div className="game-meta">
              <span>KNOWLEDGE</span>
              <span>GOOD CONVERSATION</span>
              <span>PLAY TOGETHER</span>
            </div>
          </Link>
        </div>
      </section>
      <section className="steps-strip">
        <span className="eyebrow muted">THAT’S THE WHOLE SETUP</span>
        <div className="step">
          <b>01</b>
          <span>Pick a game</span>
        </div>
        <div className="step">
          <b>02</b>
          <span>Send the link</span>
        </div>
        <div className="step">
          <b>03</b>
          <span>Get into it</span>
        </div>
        <Link href="/create" className="button button-coral">
          Bring everyone in <Arrow />
        </Link>
      </section>
      <footer className="footer">
        <Link className="wordmark" href="/" aria-label="SAYLESS home">
          <Logo className="footer-logo" />
        </Link>
        <span>Good games. Great company.</span>
        <div>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
          <Link href="/rules">Rules</Link>
          <a href="https://william-lac.vercel.app">Developer</a>
        </div>
      </footer>
    </main>
  );
}
