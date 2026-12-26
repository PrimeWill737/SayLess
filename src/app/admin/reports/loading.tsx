import { PageSkeleton } from "@/components/loaders";

export default function AdminReportsLoading() {
  return (
    <main className="flow-shell">
      <PageSkeleton variant="admin" label="Loading reports…" />
    </main>
  );
}
