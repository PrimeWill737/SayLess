import { createHash } from "node:crypto";
import { z } from "zod";
import { assertSameOrigin, getCurrentGuest } from "@/features/rooms/session";
import { sql } from "@/lib/db";
import {
  MESSAGE_MODES,
  messageQuestionIssue,
} from "@/features/message/ingestion";
export const runtime = "nodejs";

const createSchema = z.object({
  mode: z.enum(MESSAGE_MODES),
  prompt: z.string().trim().min(8).max(500),
  answer: z.string().trim().min(1).max(180),
  acceptedAnswers: z
    .array(z.string().trim().min(1).max(180))
    .max(8)
    .default([]),
  choices: z.array(z.string().trim().min(1).max(180)).max(8).default([]),
  clues: z.array(z.string().trim().min(1).max(240)).max(4).default([]),
  explanation: z.string().trim().min(8).max(600),
  difficulty: z.enum(["easy", "medium", "hard", "expert"]),
  sourceTitle: z.string().trim().min(3).max(180),
  sourceUrl: z.url(),
  sourceIdentifier: z.string().trim().max(80).optional(),
  sourceLocator: z.string().trim().min(1).max(180),
  permissionReference: z.string().trim().max(240).optional(),
  bibleReference: z.string().trim().max(120).optional(),
  bibleTranslation: z.string().trim().max(80).optional(),
});
const reviewSchema = z.discriminatedUnion("action", [
  z.object({
    questionId: z.string().uuid(),
    action: z.enum(["approve", "publish", "archive", "return"]),
  }),
  z.object({
    action: z.enum(["approve_all", "publish_all"]),
  }),
]);

async function adminId() {
  if (!sql) return null;
  const guest = await getCurrentGuest();
  if (!guest) return null;
  const [row] =
    await sql`select id from public.profiles where id=${guest.playerId} and is_admin=true`;
  return row?.id as string | undefined;
}
function denied() {
  return Response.json(
    { error: "Admin access is not enabled for this guest profile." },
    { status: 403 },
  );
}

function databaseFailure(operation: string, error: unknown) {
  const databaseError = error as {
    code?: string;
    name?: string;
    message?: string;
    cause?: unknown;
    errors?: unknown[];
  };
  const cause = (databaseError.errors?.[0] ?? databaseError.cause) as
    { code?: string; name?: string; message?: string } | undefined;
  const code = databaseError.code ?? cause?.code ?? "UNKNOWN";
  console.error(
    `THE MESSAGE ${operation} failed`,
    JSON.stringify({
      name: databaseError.name ?? "UnknownError",
      code,
      message: databaseError.message ?? "",
      cause: cause
        ? { name: cause.name, code: cause.code, message: cause.message }
        : undefined,
    }),
  );
  return code;
}

export async function GET() {
  if (!sql)
    return Response.json(
      { error: "Database is not configured." },
      { status: 503 },
    );
  const id = await adminId();
  if (!id) return denied();
  const questions =
    await sql`select q.id,q.mode,q.prompt,q.canonical_answer as answer,q.explanation,q.difficulty,q.rights_status as "rightsStatus",q.review_status as status,q.source_locator as locator,q.bible_reference as "bibleReference",q.bible_translation as "bibleTranslation",q.created_at as "createdAt",s.source_title as "sourceTitle",s.source_url as "sourceUrl",s.permission_reference as "permissionReference" from public.message_questions q join public.question_sources qs on qs.question_id=q.id join public.knowledge_sources s on s.id=qs.source_id order by q.created_at desc limit 300`;
  return Response.json(
    { questions },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    if (!sql)
      return Response.json(
        { error: "Database is not configured." },
        { status: 503 },
      );
    const actorId = await adminId();
    if (!actorId) return denied();
    const input = createSchema.parse(await request.json());
    const questionIssue = messageQuestionIssue(input);
    if (questionIssue)
      return Response.json({ error: questionIssue }, { status: 400 });
    const quoteMode =
      input.mode === "complete_quote" || input.mode === "scripture_challenge";
    const rightsStatus = quoteMode
      ? input.permissionReference
        ? "approved"
        : "pending"
      : "approved";
    const permissionScope = quoteMode
      ? "separately documented quotation rights"
      : "public facts and metadata";
    const sourceHash = createHash("sha256")
      .update(
        JSON.stringify({
          title: input.sourceTitle,
          url: input.sourceUrl,
          identifier: input.sourceIdentifier ?? "",
          locator: input.sourceLocator,
        }),
      )
      .digest("hex");
    const result = await sql.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(hashtextextended(${input.sourceUrl},0))`;
      const [existingSource] =
        await tx`select id from public.knowledge_sources where source_url=${input.sourceUrl} order by created_at limit 1 for update`;
      const [source] = existingSource
        ? await tx`update public.knowledge_sources set source_title=${input.sourceTitle},source_identifier=coalesce(${input.sourceIdentifier ?? null},source_identifier),permission_scope=${permissionScope},permission_reference=coalesce(${input.permissionReference ?? null},permission_reference),source_version=${sourceHash},import_status='review' where id=${existingSource.id} returning id`
        : await tx`insert into public.knowledge_sources (source_type,source_title,source_identifier,source_url,permission_scope,permission_reference,source_version,language,import_status) values ('public_reference',${input.sourceTitle},${input.sourceIdentifier ?? null},${input.sourceUrl},${permissionScope},${input.permissionReference ?? null},${sourceHash},'en','review') returning id`;
      const [question] =
        await tx`insert into public.message_questions (mode,prompt,choices,clues,canonical_answer,accepted_answers,explanation,difficulty,locale,source_locator,rights_status,review_status,active,bible_reference,bible_translation) values (${input.mode},${input.prompt},${input.choices.length ? JSON.stringify(input.choices) : null}::jsonb,${input.clues.length ? JSON.stringify(input.clues) : null}::jsonb,${input.answer},${tx.array(input.acceptedAnswers)},${input.explanation},${input.difficulty},'en',${input.sourceLocator},${rightsStatus},'draft',true,${input.bibleReference ?? null},${input.bibleTranslation ?? null}) returning id`;
      await tx`insert into public.question_sources (question_id,source_id,exact_locator,relationship,permission_scope) values (${question.id},${source.id},${input.sourceLocator},${quoteMode ? "quotes" : "supports"},${permissionScope})`;
      await tx`insert into public.admin_audit_logs (admin_id,action,entity_type,entity_id,after_data) values (${actorId},'create','message_question',${question.id},${JSON.stringify({ mode: input.mode, rightsStatus, sourceUrl: input.sourceUrl })}::jsonb)`;
      return { id: question.id, rightsStatus };
    });
    return Response.json({ ok: true, ...result }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError)
      return Response.json(
        { error: "Check the question, source URL, and required fields." },
        { status: 400 },
      );
    if (error instanceof Error && error.message === "INVALID_ORIGIN")
      return Response.json(
        { error: "Request origin rejected." },
        { status: 403 },
      );
    const code = databaseFailure("question save", error);
    return Response.json(
      { error: `Question could not be saved (database error ${code}).` },
      { status: 503 },
    );
  }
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
    if (!reviewerId) return denied();
    const input = reviewSchema.parse(await request.json());
    const result = await sql.begin(async (tx) => {
      if (input.action === "approve_all") {
        const candidates =
          await tx`select q.id,q.mode,q.prompt,q.choices,q.clues,q.canonical_answer,q.version,q.bible_reference as "bibleReference",q.bible_translation as "bibleTranslation",count(qs.id)::int as "sourceCount" from public.message_questions q left join public.question_sources qs on qs.question_id=q.id where q.review_status in ('draft','needs_review') group by q.id for update of q`;
        let updated = 0;
        for (const question of candidates) {
          if (question.sourceCount < 1) continue;
          const issue = messageQuestionIssue({
            mode: question.mode,
            prompt: question.prompt,
            answer: question.canonical_answer,
            choices: question.choices ?? [],
            clues: question.clues ?? [],
            bibleReference: question.bibleReference,
            bibleTranslation: question.bibleTranslation,
          });
          if (issue) continue;
          await tx`update public.message_questions set review_status='approved',reviewed_by=${reviewerId},updated_at=now() where id=${question.id}`;
          await tx`insert into public.content_reviews (record_type,record_id,reviewer_id,decision,notes,reviewed_version) values ('message_question',${question.id},${reviewerId},'approve','',${question.version})`;
          updated += 1;
        }
        return { ok: true, updated, status: "approved" };
      }
      if (input.action === "publish_all") {
        const candidates =
          await tx`select q.id,q.mode,q.prompt,q.choices,q.clues,q.canonical_answer,q.version,q.bible_reference as "bibleReference",q.bible_translation as "bibleTranslation",count(qs.id)::int as "sourceCount" from public.message_questions q left join public.question_sources qs on qs.question_id=q.id where q.review_status='approved' and q.rights_status='approved' group by q.id for update of q`;
        let updated = 0;
        for (const question of candidates) {
          if (question.sourceCount < 1) continue;
          const issue = messageQuestionIssue({
            mode: question.mode,
            prompt: question.prompt,
            answer: question.canonical_answer,
            choices: question.choices ?? [],
            clues: question.clues ?? [],
            bibleReference: question.bibleReference,
            bibleTranslation: question.bibleTranslation,
          });
          if (issue) continue;
          await tx`update public.message_questions set review_status='published',reviewed_by=${reviewerId},published_at=now(),updated_at=now() where id=${question.id}`;
          await tx`insert into public.content_reviews (record_type,record_id,reviewer_id,decision,notes,reviewed_version) values ('message_question',${question.id},${reviewerId},'publish','',${question.version})`;
          updated += 1;
        }
        return { ok: true, updated, status: "published" };
      }
      if (!("questionId" in input))
        return { error: "Question ID is required.", httpStatus: 400 };
      const [question] =
        await tx`select id,mode,prompt,choices,clues,canonical_answer,review_status,rights_status,version,bible_reference as "bibleReference",bible_translation as "bibleTranslation" from public.message_questions where id=${input.questionId} for update`;
      if (!question) return { error: "Question not found.", httpStatus: 404 };
      const allowed =
        input.action === "approve"
          ? ["draft", "needs_review"]
          : input.action === "publish"
            ? ["approved"]
            : input.action === "archive"
              ? ["draft", "needs_review", "approved", "published"]
              : ["approved"];
      if (!allowed.includes(question.review_status))
        return {
          error: `Cannot ${input.action} a ${question.review_status} question.`,
          httpStatus: 409,
        };
      if (input.action === "publish" && question.rights_status !== "approved")
        return {
          error: "The source reuse basis must be approved before publication.",
          httpStatus: 409,
        };
      if (input.action !== "archive") {
        const questionIssue = messageQuestionIssue({
          mode: question.mode,
          prompt: question.prompt,
          answer: question.canonical_answer,
          choices: question.choices ?? [],
          clues: question.clues ?? [],
          bibleReference: question.bibleReference,
          bibleTranslation: question.bibleTranslation,
        });
        if (questionIssue) return { error: questionIssue, httpStatus: 409 };
      }
      const [sourceCount] =
        await tx`select count(*)::int as count from public.question_sources where question_id=${question.id}`;
      if (sourceCount.count < 1 && input.action !== "archive")
        return { error: "A source citation is required.", httpStatus: 409 };
      const nextStatus =
        input.action === "approve"
          ? "approved"
          : input.action === "publish"
            ? "published"
            : input.action === "archive"
              ? "archived"
              : "needs_review";
      await tx`update public.message_questions set review_status=${nextStatus},reviewed_by=${reviewerId},published_at=case when ${nextStatus}='published' then now() else null end,updated_at=now() where id=${question.id}`;
      await tx`insert into public.content_reviews (record_type,record_id,reviewer_id,decision,notes,reviewed_version) values ('message_question',${question.id},${reviewerId},${input.action},'',${question.version})`;
      await tx`insert into public.admin_audit_logs (admin_id,action,entity_type,entity_id,before_data,after_data) values (${reviewerId},${input.action},'message_question',${question.id},${JSON.stringify({ status: question.review_status })}::jsonb,${JSON.stringify({ status: nextStatus })}::jsonb)`;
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
    const code = databaseFailure("question review", error);
    return Response.json(
      { error: `Review could not be saved (database error ${code}).` },
      { status: 503 },
    );
  }
}
