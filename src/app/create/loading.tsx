import { PageSkeleton } from "@/components/loaders";

export default function CreateRoomLoading() {
  return (
    <main className="flow-shell">
      <PageSkeleton variant="form" label="Loading room setup…" />
    </main>
  );
}
