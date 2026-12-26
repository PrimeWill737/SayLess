import { PageSkeleton } from "@/components/loaders";

export default function AdminMessageContentLoading() {
  return (
    <main className="flow-shell">
      <PageSkeleton variant="admin" label="Loading message review…" />
    </main>
  );
}
