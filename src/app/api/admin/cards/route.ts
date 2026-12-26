import { z } from "zod";
import { assertSameOrigin, getCurrentGuest } from "@/features/rooms/session";
import { sql } from "@/lib/db";

export const runtime = "nodejs";
const reviewSchema = z.object({
  cardId: z.string().uuid(),
  action: z.enum(["approve", "publish", "archive", "return"]),
});
const bulkReviewSchema = z
  .object({
    cardIds: z.array(z.string().uuid()).min(1).max(600),
    action: z.enum(["approve", "publish"]),
  })
  .refine((input) => new Set(input.cardIds).size === input.cardIds.length, {
    message: "Selected cards must be unique.",
  });

async function adminId() {
  if (!sql) return null;
  const guest = await getCurrentGuest();
  if (!guest) return null;
  const [row] =
    await sql`select id from public.profiles where id = ${guest.playerId} and is_admin = true`;
  return row?.id as string | undefined;
}

export async function GET() {
  if (!sql)
    return Response.json(
      { error: "Database is not configured." },
      { status: 503 },
    );
  const guest = await getCurrentGuest();
  if (!guest)
    return Response.json(
      { setupRequired: true, cards: [] },
      { headers: { "Cache-Control": "no-store" } },
    );
  const [admin] =
    await sql`select is_admin as "isAdmin" from public.profiles where id = ${guest.playerId}`;
  if (!admin?.isAdmin)
    return Response.json(
      { error: "Admin access is not enabled for this guest profile." },
      { status: 403 },
    );
  const cards = await sql`
    select c.id, c.target_word as "targetWord", c.forbidden_words as "forbiddenWords", c.difficulty, c.locale,
      c.status, c.source_note as "sourceNote", c.created_at as "createdAt", cat.name as category
    from public.taboo_cards c join public.taboo_categories cat on cat.id = c.category_id
    order by case c.status when 'needs_review' then 0 when 'draft' then 1 when 'approved' then 2 else 3 end, c.created_at
    limit 600
  `;
  return Response.json({ cards }, { headers: { "Cache-Control": "no-store" } });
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
    const body = await request.json();
    const bulkInput = bulkReviewSchema.safeParse(body);
    if (bulkInput.success) {
      const result = await sql.begin(async (tx) => {
        const cardIdArray = tx.array(bulkInput.data.cardIds, 2950);
        const cards = await tx`
          select id, status from public.taboo_cards
          where id = any(${cardIdArray})
          order by id
          for update
        `;
        if (cards.length !== bulkInput.data.cardIds.length)
          return {
            error: "One or more selected cards no longer exist.",
            httpStatus: 404,
          };

        const allowedStatuses =
          bulkInput.data.action === "approve"
            ? ["draft", "needs_review"]
            : ["approved"];
        const invalid = cards.find(
          (card) => !allowedStatuses.includes(card.status),
        );
        if (invalid)
          return {
            error: `Cannot ${bulkInput.data.action} the selected ${invalid.status} card(s). Refresh and select eligible cards.`,
            httpStatus: 409,
          };

        const cardIds = cards.map((card) => card.id as string);
        const selectedIds = tx.array(cardIds, 2950);
        const priorStatuses = tx.array(
          cards.map((card) => card.status as string),
          25,
        );
        const nextStatus =
          bulkInput.data.action === "approve" ? "approved" : "published";
        await tx`
          update public.taboo_cards
          set status = ${nextStatus}, updated_at = now()
          where id = any(${selectedIds})
        `;
        await tx`
          insert into public.content_reviews
            (record_type, record_id, reviewer_id, decision, notes, reviewed_version)
          select 'taboo_card', c.id, ${reviewerId}, ${bulkInput.data.action}, '', 1
          from public.taboo_cards c
          where c.id = any(${selectedIds})
        `;
        const nextStatusJson = JSON.stringify({ status: nextStatus });
        await tx`
          insert into public.admin_audit_logs
            (admin_id, action, entity_type, entity_id, before_data, after_data)
          select ${reviewerId}, ${bulkInput.data.action}, 'taboo_card', prior.id,
            jsonb_build_object('status', prior.status),
            ${nextStatusJson}::jsonb
          from unnest(${selectedIds}, ${priorStatuses}) as prior(id, status)
        `;
        return { ok: true, count: cardIds.length, status: nextStatus };
      });
      if ("error" in result)
        return Response.json(
          { error: result.error },
          { status: result.httpStatus },
        );
      return Response.json(result);
    }

    const input = reviewSchema.parse(body);
    const result = await sql.begin(async (tx) => {
      const [card] =
        await tx`select id, status from public.taboo_cards where id = ${input.cardId} for update`;
      if (!card) return { error: "Card not found.", httpStatus: 404 };
      const allowed =
        input.action === "approve"
          ? ["draft", "needs_review"]
          : input.action === "publish"
            ? ["approved"]
            : input.action === "archive"
              ? ["draft", "needs_review", "approved", "published"]
              : ["approved"];
      if (!allowed.includes(card.status))
        return {
          error: `Cannot ${input.action} a ${card.status} card.`,
          httpStatus: 409,
        };
      const nextStatus =
        input.action === "approve"
          ? "approved"
          : input.action === "publish"
            ? "published"
            : input.action === "archive"
              ? "archived"
              : "needs_review";
      await tx`update public.taboo_cards set status = ${nextStatus}, updated_at = now() where id = ${card.id}`;
      await tx`insert into public.content_reviews (record_type, record_id, reviewer_id, decision, notes, reviewed_version) values ('taboo_card', ${card.id}, ${reviewerId}, ${input.action}, '', 1)`;
      await tx`insert into public.admin_audit_logs (admin_id, action, entity_type, entity_id, before_data, after_data) values (${reviewerId}, ${input.action}, 'taboo_card', ${card.id}, ${JSON.stringify({ status: card.status })}::jsonb, ${JSON.stringify({ status: nextStatus })}::jsonb)`;
      return { ok: true, status: nextStatus };
    });
    if ("error" in result)
      return Response.json(
        { error: result.error },
        { status: result.httpStatus },
      );
    return Response.json(result);
  } catch (error) {
    if (error instanceof z.ZodError)
      return Response.json(
        { error: "Invalid review action." },
        { status: 400 },
      );
    if (error instanceof Error && error.message === "INVALID_ORIGIN")
      return Response.json(
        { error: "Request origin rejected." },
        { status: 403 },
      );
    const databaseError = error as {
      code?: string;
      name?: string;
      message?: string;
      errors?: unknown[];
      cause?: unknown;
    };
    const cause = (databaseError.errors?.[0] ?? databaseError.cause) as
      { code?: string; name?: string; message?: string } | undefined;
    const code = databaseError.code ?? cause?.code ?? "UNKNOWN";
    console.error(
      "TABOO card review failed",
      JSON.stringify({
        name: databaseError.name ?? "UnknownError",
        code,
        message: databaseError.message ?? "",
        cause: cause
          ? { name: cause.name, code: cause.code, message: cause.message }
          : undefined,
      }),
    );
    return Response.json(
      { error: `Review could not be saved (database error ${code}).` },
      { status: 503 },
    );
  }
}
