import { PageSkeleton } from "@/components/loaders";

export default function RoomLoading() {
  return (
    <main className="flow-shell">
      <PageSkeleton variant="room" label="Loading room…" />
    </main>
  );
}
