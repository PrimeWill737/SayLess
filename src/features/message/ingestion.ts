import { createHash } from "node:crypto";
import { z } from "zod";

export const MESSAGE_MODES = [
  "complete_quote",
  "guess_sermon",
  "message_taboo",
  "who_said_it",
  "scripture_challenge",
] as const;

export type MessageMode = (typeof MESSAGE_MODES)[number];

export type MessageQuestionShape = {
  mode: MessageMode;
  prompt: string;
  answer: string;
  choices: string[];
  clues: string[];
  bibleReference?: string;
  bibleTranslation?: string;
};

export function messageQuestionIssue(
  question: MessageQuestionShape,
): string | null {
  if (
    question.mode === "complete_quote" &&
    !/(?:_{3,}|\[\s*\])/u.test(question.prompt)
  )
    return "Complete the Quote prompts need a blank marked with ___ or [].";
  if (question.mode === "guess_sermon" && question.clues.length !== 4)
    return "Guess the Sermon needs four verified clues for progressive scoring.";
  if (question.mode === "message_taboo") {
    const uniqueForbidden = new Set(
      question.choices.map((choice) => choice.trim().toLocaleLowerCase()),
    );
    if (question.choices.length < 3 || question.choices.length > 7)
      return "Message Taboo needs 3 to 7 forbidden words.";
    if (uniqueForbidden.size !== question.choices.length)
      return "Message Taboo forbidden words must be unique.";
    if (uniqueForbidden.has(question.answer.trim().toLocaleLowerCase()))
      return "The target answer cannot also be a forbidden word.";
  }
  if (question.mode === "who_said_it") {
    if (question.choices.length < 2)
      return "Who Said It? needs at least two answer choices.";
    if (
      !question.choices.some(
        (choice) =>
          choice.trim().toLocaleLowerCase() ===
          question.answer.trim().toLocaleLowerCase(),
      )
    )
      return "Who Said It? answer must be one of the choices.";
  }
  if (question.mode === "scripture_challenge") {
    if (!question.bibleReference?.trim())
      return "Scripture Challenge needs a Bible reference.";
    if (!question.bibleTranslation?.trim())
      return "Scripture Challenge needs a named Bible translation.";
  }
  return null;
}

export const SourceImportRequestSchema = z.object({
  sourceId: z.string().uuid(),
  scope: z.array(z.string().trim().min(1)).min(1),
  since: z.iso.datetime().optional(),
  dryRun: z.boolean().default(true),
});

export const ImportedSourceItemSchema = z
  .object({
    externalId: z.string().trim().min(1).max(100),
    title: z.string().trim().min(1).max(180),
    sermonDate: z.iso.date().optional(),
    location: z.string().trim().max(180).optional(),
    durationSeconds: z.number().int().nonnegative().optional(),
    language: z.string().trim().min(2).max(16).default("en"),
    sourceUrl: z.url({ protocol: /^https?$/ }),
    contentHash: z.string().regex(/^[a-f0-9]{64}$/i),
  })
  .strict();

export type SourceImportRequest = z.infer<typeof SourceImportRequestSchema>;
export type ImportedSourceItem = z.infer<typeof ImportedSourceItemSchema>;
type MetadataWithoutHash = Omit<ImportedSourceItem, "contentHash">;

export interface KnowledgeSourceAdapter {
  validateAccess(): Promise<{ ok: boolean; message?: string }>;
  listChangedItems(
    request: SourceImportRequest,
  ): AsyncIterable<ImportedSourceItem>;
  fetchItem(externalId: string): Promise<ImportedSourceItem>;
}

export function metadataFingerprint(
  input: MetadataWithoutHash | ImportedSourceItem,
): string {
  const { contentHash: _hash, ...metadata } = input as ImportedSourceItem;
  return createHash("sha256")
    .update(JSON.stringify(metadata), "utf8")
    .digest("hex");
}

export function validateImportedItem(input: unknown): ImportedSourceItem {
  const item = ImportedSourceItemSchema.parse(input);
  if (metadataFingerprint(item) !== item.contentHash.toLocaleLowerCase()) {
    throw new Error(
      `Metadata hash mismatch for source item ${item.externalId}`,
    );
  }
  return item;
}

export async function previewImport(
  items: AsyncIterable<unknown>,
): Promise<{ items: ImportedSourceItem[]; duplicates: string[] }> {
  const accepted: ImportedSourceItem[] = [];
  const duplicates: string[] = [];
  const externalIds = new Set<string>();
  for await (const input of items) {
    const item = validateImportedItem(input);
    if (externalIds.has(item.externalId)) {
      duplicates.push(item.externalId);
      continue;
    }
    externalIds.add(item.externalId);
    accepted.push(item);
  }
  return { items: accepted, duplicates };
}

export function mayPublishQuestion(input: {
  rightsStatus: "pending" | "approved" | "restricted" | "rejected";
  reviewStatus:
    "draft" | "needs_review" | "approved" | "published" | "archived";
  sourceCount: number;
  active: boolean;
}): boolean {
  return (
    input.rightsStatus === "approved" &&
    input.reviewStatus === "approved" &&
    input.sourceCount > 0 &&
    input.active
  );
}
