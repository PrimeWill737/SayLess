import React from "react";

export function FancyLoader({ label }: { label?: string }) {
  return (
    <span className="fancy-loader" role="status" aria-label={label ?? "Loading"}>
      <span className="fancy-loader-dot fancy-loader-dot--coral" aria-hidden="true" />
      <span className="fancy-loader-dot fancy-loader-dot--purple" aria-hidden="true" />
      <span className="fancy-loader-dot fancy-loader-dot--gold" aria-hidden="true" />
      {label ? <span className="sr-only">{label}</span> : null}
    </span>
  );
}

export function PageSkeleton({
  variant = "room",
  label = "Loading…",
}: {
  variant?: "room" | "admin" | "form";
  label?: string;
}) {
  return (
    <section
      className={`skeleton-shell ${variant === "admin" ? "admin-panel" : "room-panel"}`}
      aria-busy="true"
      aria-live="polite"
      aria-label={label}
    >
      <span className="sr-only">{label}</span>
      <div className="skeleton-block skeleton-eyebrow" />
      <div className="skeleton-block skeleton-title" />
      <div className="skeleton-block skeleton-subtitle" />

      {variant === "room" && (
        <>
          <div className="skeleton-grid-2">
            <div className="skeleton-card">
              <div className="skeleton-block skeleton-card-head" />
              <div className="skeleton-block skeleton-line" />
              <div className="skeleton-block skeleton-line skeleton-line--short" />
            </div>
            <div className="skeleton-card">
              <div className="skeleton-block skeleton-card-head" />
              <div className="skeleton-block skeleton-line" />
              <div className="skeleton-block skeleton-line skeleton-line--short" />
            </div>
          </div>
          <div className="skeleton-actions">
            <div className="skeleton-block skeleton-button" />
            <div className="skeleton-block skeleton-button skeleton-button--ghost" />
          </div>
        </>
      )}

      {variant === "admin" && (
        <>
          <div className="skeleton-pills">
            <div className="skeleton-block skeleton-pill" />
            <div className="skeleton-block skeleton-pill" />
            <div className="skeleton-block skeleton-pill" />
            <div className="skeleton-block skeleton-pill" />
          </div>
          <div className="skeleton-stack">
            <div className="skeleton-card">
              <div className="skeleton-block skeleton-card-head" />
              <div className="skeleton-block skeleton-line" />
              <div className="skeleton-block skeleton-line skeleton-line--short" />
            </div>
            <div className="skeleton-card">
              <div className="skeleton-block skeleton-card-head" />
              <div className="skeleton-block skeleton-line" />
              <div className="skeleton-block skeleton-line skeleton-line--short" />
            </div>
          </div>
        </>
      )}

      {variant === "form" && (
        <div className="skeleton-stack">
          <div className="skeleton-block skeleton-input" />
          <div className="skeleton-block skeleton-input" />
          <div className="skeleton-block skeleton-input" />
          <div className="skeleton-block skeleton-button skeleton-button--wide" />
        </div>
      )}
    </section>
  );
}
