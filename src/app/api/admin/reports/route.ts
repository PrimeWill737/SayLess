import { z } from "zod";
import { assertSameOrigin, getCurrentGuest } from "@/features/rooms/session";
import { sql } from "@/lib/db";
export const runtime = "nodejs";
const schema = z.object({
  reportType: z.enum(["room", "content"]),
  reportId: z.string().uuid(),
  status: z.enum(["resolved", "dismissed"]),
});
async function adminId() {
  if (!sql) return null;
  const guest = await getCurrentGuest();
  if (!guest) return null;
  const [admin] =
    await sql`select id from public.profiles where id=${guest.playerId} and is_admin=true`;
  return admin?.id as string | undefined;
}
export async function GET() {
  if (!sql)
    return Response.json(
      { error: "Database is not configured." },
      { status: 503 },
    );
  if (!(await adminId()))
    return Response.json(
      { error: "Admin access is not enabled for this guest profile." },
      { status: 403 },
    );
  const [roomReports, contentReports] = await Promise.all([
    sql`select r.id,r.room_id as "roomId",rooms.code as "roomCode",p.display_name as reporter,reported.display_name as "reportedPlayer",r.reason,r.details,r.status,r.created_at as "createdAt" from public.room_reports r join public.rooms on rooms.id=r.room_id left join public.profiles p on p.id=r.reporter_id left join public.profiles reported on reported.id=r.reported_player_id order by r.created_at desc limit 200`,
    sql`select r.id,r.content_type as "contentType",r.content_id as "contentId",p.display_name as reporter,r.reason,r.details,r.status,r.created_at as "createdAt" from public.content_reports r left join public.profiles p on p.id=r.reporter_id order by r.created_at desc limit 200`,
  ]);
  return Response.json(
    { roomReports, contentReports },
    { headers: { "Cache-Control": "no-store" } },
  );
}
export async function PATCH(request: Request) {
  try {
    assertSameOrigin(request);
    if (!sql)
      return Response.json(
        { error: "Database is not configured." },
        { status: 503 },
      );
    const reviewerId = await adminId();
    if (!reviewerId)
      return Response.json(
        { error: "Admin access is not enabled for this guest profile." },
        { status: 403 },
      );
    const input = schema.parse(await request.json());
    const [report] =
      input.reportType === "room"
        ? await sql`update public.room_reports set status=${input.status},reviewed_by=${reviewerId} where id=${input.reportId} and status='open' returning id`
        : await sql`update public.content_reports set status=${input.status},reviewed_by=${reviewerId} where id=${input.reportId} and status='open' returning id`;
    if (!report)
      return Response.json(
        { error: "Open report not found." },
        { status: 404 },
      );
    await sql`insert into public.admin_audit_logs (admin_id,action,entity_type,entity_id,after_data) values (${reviewerId},${input.status},${input.reportType + "_report"},${input.reportId},${JSON.stringify({ status: input.status })}::jsonb)`;
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof z.ZodError)
      return Response.json(
        { error: "Invalid moderation action." },
        { status: 400 },
      );
    if (error instanceof Error && error.message === "INVALID_ORIGIN")
      return Response.json(
        { error: "Request origin rejected." },
        { status: 403 },
      );
    return Response.json(
      { error: "Report could not be updated." },
      { status: 503 },
    );
  }
}
