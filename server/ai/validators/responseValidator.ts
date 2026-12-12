import type {
  DocumentAnalysisOutput,
  FlashcardSuggestion,
  ProviderKind,
  RuleExerciseSuggestion,
} from '../AIProvider.ts';

function safeString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value.trim() : fallback;
}

export function validateAIAnalysisPayload(
  rawText: string,
  provenance: ProviderKind,
  providerLabel: string
): DocumentAnalysisOutput | null {
  try {
    const cleaned = rawText
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    const parsed = JSON.parse(cleaned) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;

    const summary = Array.isArray(parsed.summary)
      ? parsed.summary.map((item) => safeString(item)).filter(Boolean).slice(0, 6)
      : [];

    const keywords = Array.isArray(parsed.keywords)
      ? parsed.keywords
          .map((item) => {
            if (!item || typeof item !== 'object') return null;
            const rec = item as Record<string, unknown>;
            const term = safeString(rec.term);
            if (!term) return null;
            return {
              term,
              score: typeof rec.score === 'number' ? rec.score : 1,
              frequency: typeof rec.frequency === 'number' ? rec.frequency : 1,
            };
          })
          .filter((x): x is { term: string; score: number; frequency: number } => x !== null)
          .slice(0, 12)
      : [];

    const vocabulary: FlashcardSuggestion[] = Array.isArray(parsed.vocabulary)
      ? parsed.vocabulary
          .map((item, idx): FlashcardSuggestion | null => {
            if (!item || typeof item !== 'object') return null;
            const rec = item as Record<string, unknown>;
            const term = safeString(rec.term);
            if (!term) return null;
            return {
              id: safeString(rec.id, `ai-vocab-${idx}`),
              term,
              meaningEn: safeString(rec.meaningEn, 'Contextual term from uploaded document'),
              meaningUr: safeString(rec.meaningUr, 'دستاویز سے اخذ کردہ اصطلاح'),
              contextSentence: safeString(rec.contextSentence),
              sourceRef: safeString(rec.sourceRef, 'Document'),
              partOfSpeech: safeString(rec.partOfSpeech, 'Term'),
            };
          })
          .filter((x): x is FlashcardSuggestion => x !== null)
          .slice(0, 12)
      : [];

    const exercises: RuleExerciseSuggestion[] = Array.isArray(parsed.exercises)
      ? parsed.exercises
          .map((item, idx): RuleExerciseSuggestion | null => {
            if (!item || typeof item !== 'object') return null;
            const rec = item as Record<string, unknown>;
            const question = safeString(rec.question);
            const correctAnswer = safeString(rec.correctAnswer);
            const options = Array.isArray(rec.options)
              ? rec.options.map((o) => safeString(o)).filter(Boolean)
              : [];
            if (!question || !correctAnswer || options.length < 2) return null;
            return {
              id: safeString(rec.id, `ai-ex-${idx}`),
              type: rec.type === 'comprehension' ? 'comprehension' : 'cloze',
              question,
              options,
              correctAnswer,
              explanation: safeString(rec.explanation, `Grounded in ${safeString(rec.sourceRef, 'document')}.`),
              sourceRef: safeString(rec.sourceRef, 'Document'),
            };
          })
          .filter((x): x is RuleExerciseSuggestion => x !== null)
          .slice(0, 6)
      : [];

    if (summary.length === 0 && vocabulary.length === 0) return null;

    return {
      provenance,
      isAiGenerated: true,
      providerLabel,
      summary,
      keywords,
      vocabulary,
      exercises,
    };
  } catch {
    return null;
  }
}
