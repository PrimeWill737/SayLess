import { PageSkeleton } from "@/components/loaders";

export default function AdminLoading() {
  return (
    <main className="flow-shell">
      <PageSkeleton variant="admin" label="Loading admin…" />
    </main>
  );
}
