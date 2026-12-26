import { createHash } from "node:crypto";
import { z } from "zod";
import { assertSameOrigin, getCurrentGuest } from "@/features/rooms/session";
import { metadataFingerprint } from "@/features/message/ingestion";
import { sql } from "@/lib/db";
export const runtime = "nodejs";

const itemSchema = z
  .object({
    externalId: z.string().trim().min(1).max(100),
    title: z.string().trim().min(1).max(180),
    sermonDate: z.iso.date().optional(),
    location: z.string().trim().max(180).optional(),
    durationSeconds: z.number().int().nonnegative().optional(),
    language: z.string().trim().min(2).max(16).default("en"),
    sourceUrl: z.url({ protocol: /^https?$/ }),
  })
  .strict();
const importSchema = z
  .object({
    dryRun: z.boolean().default(true),
    sourceTitle: z.string().trim().min(3).max(180),
    sourceUrl: z.url({ protocol: /^https?$/ }),
    items: z.array(itemSchema).min(1).max(200),
  })
  .superRefine((input, context) => {
    const seen = new Set<string>();
    input.items.forEach((item, index) => {
      if (seen.has(item.externalId))
        context.addIssue({
          code: "custom",
          path: ["items", index, "externalId"],
          message: "Duplicate sermon identifier",
        });
      seen.add(item.externalId);
    });
  });

async function adminId() {
  if (!sql) return null;
  const guest = await getCurrentGuest();
  if (!guest) return null;
  const [row] =
    await sql`select id from public.profiles where id=${guest.playerId} and is_admin=true`;
  return row?.id as string | undefined;
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    if (!sql)
      return Response.json(
        { error: "Database is not configured." },
        { status: 503 },
      );
    const operatorId = await adminId();
    if (!operatorId)
      return Response.json(
        { error: "Admin access is not enabled for this guest profile." },
        { status: 403 },
      );
    const input = importSchema.parse(await request.json());
    const prepared = input.items.map((item) => ({
      ...item,
      contentHash: metadataFingerprint(item),
    }));
    const sourceFingerprint = createHash("sha256")
      .update(prepared.map((item) => item.contentHash).join("\n"))
      .digest("hex");
    const existingSource =
      await sql`select id from public.knowledge_sources where source_url=${input.sourceUrl} limit 1`;
    let unchanged = 0;
    for (const item of prepared) {
      if (!existingSource[0]) continue;
      const [latest] =
        await sql`select checksum from public.sermon_documents where source_id=${existingSource[0].id} and sermon_identifier=${item.externalId} order by version desc limit 1`;
      if (latest?.checksum === item.contentHash) unchanged += 1;
    }
    const preview = {
      submitted: prepared.length,
      newOrChanged: prepared.length - unchanged,
      unchanged,
      fingerprint: sourceFingerprint,
    };
    if (input.dryRun)
      return Response.json(
        { dryRun: true, preview },
        { headers: { "Cache-Control": "no-store" } },
      );

    const result = await sql.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(hashtextextended(${input.sourceUrl},0))`;
      const [existing] =
        await tx`select id from public.knowledge_sources where source_url=${input.sourceUrl} order by created_at limit 1 for update`;
      const [source] = existing
        ? await tx`update public.knowledge_sources set source_type='public_metadata',source_title=${input.sourceTitle},permission_scope='public facts and metadata',source_version=${sourceFingerprint},language='en',import_status='importing' where id=${existing.id} returning id`
        : await tx`insert into public.knowledge_sources (source_type,source_title,source_url,permission_scope,source_version,language,import_status) values ('public_metadata',${input.sourceTitle},${input.sourceUrl},'public facts and metadata',${sourceFingerprint},'en','importing') returning id`;
      let inserted = 0;
      let unchangedCount = 0;
      for (const item of prepared) {
        const [latest] =
          await tx`select version,checksum from public.sermon_documents where source_id=${source.id} and sermon_identifier=${item.externalId} order by version desc limit 1`;
        if (latest?.checksum === item.contentHash) {
          unchangedCount += 1;
          continue;
        }
        const version = Number(latest?.version ?? 0) + 1;
        await tx`insert into public.sermon_documents (source_id,sermon_identifier,title,sermon_date,location,duration_seconds,language,public_source_url,version,checksum) values (${source.id},${item.externalId},${item.title},${item.sermonDate ?? null},${item.location ?? null},${item.durationSeconds ?? null},${item.language},${item.sourceUrl},${version},${item.contentHash})`;
        if (latest) {
          await tx`update public.message_questions q set review_status='needs_review',updated_at=now() from public.question_sources qs where qs.question_id=q.id and qs.source_id=${source.id} and q.review_status='published'`;
        }
        inserted += 1;
      }
      await tx`update public.knowledge_sources set import_status='complete' where id=${source.id}`;
      await tx`insert into public.source_import_batches (source_id,import_method,operator_id,status,finished_at,item_count,error_report,content_fingerprint) values (${source.id},'manual-public-metadata-json',${operatorId},'complete',now(),${inserted},'[]'::jsonb,${sourceFingerprint})`;
      await tx`insert into public.admin_audit_logs (admin_id,action,entity_type,entity_id,after_data) values (${operatorId},'import_public_metadata','knowledge_source',${source.id},${JSON.stringify({ inserted, unchanged: unchangedCount, fingerprint: sourceFingerprint })}::jsonb)`;
      return { inserted, unchanged: unchangedCount };
    });
    return Response.json(
      { dryRun: false, result },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof z.ZodError)
      return Response.json(
        {
          error:
            "Metadata must be valid JSON with unique sermon IDs, public source URLs, and factual fields only.",
        },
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
    };
    console.error(
      "Metadata import failed",
      JSON.stringify({
        name: databaseError.name ?? "UnknownError",
        code: databaseError.code ?? "UNKNOWN",
        message: databaseError.message ?? "",
      }),
    );
    return Response.json(
      { error: "Metadata import could not be completed." },
      { status: 503 },
    );
  }
}
