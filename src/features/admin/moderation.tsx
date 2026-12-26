"use client";

import { useEffect, useState } from "react";
import { PageSkeleton } from "@/components/loaders";

type Report = {
  id: string;
  reason: string;
  details: string;
  status: string;
  createdAt: string;
  reporter: string | null;
  roomCode?: string;
  reportedPlayer?: string | null;
  contentType?: string;
};
export function ModerationQueue() {
  const [roomReports, setRoomReports] = useState<Report[]>([]);
  const [contentReports, setContentReports] = useState<Report[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  async function load() {
    const response = await fetch("/api/admin/reports", { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) setError(data.error ?? "Could not load reports.");
    else {
      setError("");
      setRoomReports(data.roomReports);
      setContentReports(data.contentReports);
    }
    setLoading(false);
  }
  useEffect(() => {
    void fetch("/api/admin/reports", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) setError(data.error ?? "Could not load reports.");
        else {
          setRoomReports(data.roomReports);
          setContentReports(data.contentReports);
        }
        setLoading(false);
      })
      .catch(() => {
        setError("Could not connect to the moderation service.");
        setLoading(false);
      });
  }, []);
  async function resolve(
    reportType: "room" | "content",
    reportId: string,
    status: "resolved" | "dismissed",
  ) {
    setBusy(reportId);
    const response = await fetch("/api/admin/reports", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reportType, reportId, status }),
    });
    const data = await response.json();
    if (!response.ok) setError(data.error ?? "Could not update report.");
    else await load();
    setBusy("");
  }
  if (loading)
    return <PageSkeleton variant="admin" label="Loading reports…" />;
  if (error.includes("Admin access is not enabled"))
    return (
      <section className="admin-panel">
        <h1>Admin access required</h1>
        <p>Enable a verified editor profile using docs/ADMIN-SETUP.md.</p>
      </section>
    );
  const renderReport = (report: Report, type: "room" | "content") => (
    <article className="admin-card" key={report.id}>
      <div className="admin-card-heading">
        <div>
          <small>
            {report.reason} · {report.reporter ?? "Guest"} ·{" "}
            {new Date(report.createdAt).toLocaleString()}
          </small>
          <h2>
            {type === "room"
              ? `Room ${report.roomCode}${report.reportedPlayer ? ` · ${report.reportedPlayer}` : ""}`
              : `${report.contentType} · ${report.id.slice(0, 8)}`}
          </h2>
        </div>
        <span className={`status-pill status-${report.status}`}>
          {report.status}
        </span>
      </div>
      <p>{report.details}</p>
      {report.status === "open" && (
        <div className="admin-card-actions">
          <button
            className="button button-dark"
            disabled={busy === report.id}
            onClick={() => void resolve(type, report.id, "resolved")}
          >
            Resolve
          </button>
          <button
            className="button button-outline"
            disabled={busy === report.id}
            onClick={() => void resolve(type, report.id, "dismissed")}
          >
            Dismiss
          </button>
        </div>
      )}
    </article>
  );
  return (
    <section className="admin-panel">
      <div className="eyebrow">SAFETY & MODERATION</div>
      <h1>Report queue</h1>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <h2 className="admin-subheading">Room reports</h2>
      <div className="admin-card-list">
        {roomReports.length ? (
          roomReports.map((report) => renderReport(report, "room"))
        ) : (
          <p>No room reports.</p>
        )}
      </div>
      <h2 className="admin-subheading">Content reports</h2>
      <div className="admin-card-list">
        {contentReports.length ? (
          contentReports.map((report) => renderReport(report, "content"))
        ) : (
          <p>No content reports.</p>
        )}
      </div>
    </section>
  );
}
