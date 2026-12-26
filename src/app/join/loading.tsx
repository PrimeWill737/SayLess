import { PageSkeleton } from "@/components/loaders";

export default function JoinRoomLoading() {
  return (
    <main className="flow-shell">
      <PageSkeleton variant="form" label="Loading join room…" />
    </main>
  );
}
