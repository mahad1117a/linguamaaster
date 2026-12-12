import { z } from 'zod';
import type { ExtractedDocument } from '../ai/AIProvider.ts';

const safeIdRegex = /^[a-zA-Z0-9_-]{4,80}$/;

const chunkSchema = z
  .object({
    id: z.string().regex(/^[a-zA-Z0-9_-]{1,40}$/),
    index: z.number().int().min(0).max(250),
    sourceRef: z.string().trim().min(1).max(80),
    text: z.string().min(1).max(2500),
    wordCount: z.number().int().min(0).max(1000),
  })
  .strict();

const metadataSchema = z
  .object({
    id: z.string().regex(safeIdRegex),
    fileName: z
      .string()
      .trim()
      .min(1)
      .max(140)
      .refine((v) => !/[\\/\u0000-\u001F\u007F]/.test(v), {
        message: 'Invalid characters in document filename.',
      }),
    fileType: z.enum(['pdf', 'docx', 'xlsx', 'pptx']),
    sizeBytes: z.number().int().min(1).max(15 * 1024 * 1024),
    unitCount: z.number().int().min(1).max(500),
    unitLabel: z.enum(['pages', 'sections', 'sheets', 'slides']),
    wordCount: z.number().int().min(0).max(500_000),
    charCount: z.number().int().min(0).max(2_000_000),
    extractedAt: z.string().trim().min(4).max(64),
    detectedLanguageHint: z.string().trim().min(1).max(60),
  })
  .strict();

export const fallbackDocumentSchema = z
  .object({
    metadata: metadataSchema,
    cleanText: z.string().min(1).max(300_000),
    chunks: z.array(chunkSchema).min(1).max(250),
  })
  .strict();

export function parseValidatedFallbackDocument(raw: unknown): ExtractedDocument | null {
  const parsed = fallbackDocumentSchema.safeParse(raw);
  if (!parsed.success) return null;
  return parsed.data;
}
