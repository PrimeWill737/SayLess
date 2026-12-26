import { PageSkeleton } from "@/components/loaders";

export default function AdminCardsLoading() {
  return (
    <main className="flow-shell">
      <PageSkeleton variant="admin" label="Loading card review…" />
    </main>
  );
}
