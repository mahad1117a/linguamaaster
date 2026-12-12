import type {
  AIProvider,
  DocumentAnalysisOutput,
  DocumentAskOutput,
  DocumentChunk,
  ExtractedDocument,
  FlashcardSuggestion,
  ProviderAvailability,
  RuleExerciseSuggestion,
} from '../AIProvider.ts';

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'from', 'are', 'was', 'were',
  'have', 'has', 'had', 'not', 'but', 'you', 'your', 'can', 'will', 'all',
  'about', 'into', 'than', 'then', 'their', 'there', 'these', 'those', 'what',
  'when', 'where', 'which', 'who', 'why', 'how', 'also', 'more', 'most', 'some',
  'such', 'only', 'over', 'very', 'just', 'page', 'slide', 'sheet', 'section',
  'der', 'die', 'das', 'und', 'ein', 'eine', 'einen', 'einem', 'einer', 'ist',
  'sind', 'war', 'nicht', 'mit', 'auf', 'für', 'von', 'den', 'dem', 'des',
  'zu', 'zum', 'zur', 'im', 'in', 'an', 'am', 'es', 'sie', 'wir', 'ihr', 'als',
]);

// Curated bilingual gloss table for common study & German/European vocabulary encountered in docs
const KNOWN_GLOSSES: Record<string, { en: string; ur: string; pos: string }> = {
  sprache: { en: 'Language', ur: 'زبان', pos: 'Noun (die)' },
  deutsch: { en: 'German', ur: 'جرمن', pos: 'Adjective / Noun' },
  lernen: { en: 'To learn', ur: 'سیکھنا', pos: 'Verb' },
  übung: { en: 'Exercise / Practice', ur: 'مشق', pos: 'Noun (die)' },
  grammatik: { en: 'Grammar', ur: 'گرامر / قواعد', pos: 'Noun (die)' },
  wortschatz: { en: 'Vocabulary', ur: 'ذخیرہ الفاظ', pos: 'Noun (der)' },
  beispiel: { en: 'Example', ur: 'مثال', pos: 'Noun (das)' },
  satz: { en: 'Sentence', ur: 'جملہ', pos: 'Noun (der)' },
  frage: { en: 'Question', ur: 'سوال', pos: 'Noun (die)' },
  antwort: { en: 'Answer', ur: 'جواب', pos: 'Noun (die)' },
  arbeit: { en: 'Work / Job', ur: 'کام / ملازمت', pos: 'Noun (die)' },
  studium: { en: 'University studies', ur: 'اعلیٰ تعلیم', pos: 'Noun (das)' },
  vertrag: { en: 'Contract', ur: 'معاہدہ', pos: 'Noun (der)' },
  termin: { en: 'Appointment', ur: 'ملاقات / وقت', pos: 'Noun (der)' },
  wohnung: { en: 'Apartment', ur: 'فلیٹ / رہائش', pos: 'Noun (die)' },
  anmeldung: { en: 'Registration', ur: 'رجسٹریشن / اندراج', pos: 'Noun (die)' },
  prüfung: { en: 'Examination', ur: 'امتحان', pos: 'Noun (die)' },
  rechnung: { en: 'Invoice / Bill', ur: 'بل / رسید', pos: 'Noun (die)' },
  bahnhof: { en: 'Train station', ur: 'ریلوے اسٹیشن', pos: 'Noun (der)' },
  ausbildung: { en: 'Vocational training', ur: 'پیشہ ورانہ تربیت', pos: 'Noun (die)' },
  bewerbung: { en: 'Job application', ur: 'ملازمت کی درخواست', pos: 'Noun (die)' },
  gesundheit: { en: 'Health', ur: 'صحت', pos: 'Noun (die)' },
  zeit: { en: 'Time', ur: 'وقت', pos: 'Noun (die)' },
  stadt: { en: 'City', ur: 'شہر', pos: 'Noun (die)' },
  schule: { en: 'School', ur: 'اسکول', pos: 'Noun (die)' },
  universität: { en: 'University', ur: 'یونیورسٹی', pos: 'Noun (die)' },
  dokument: { en: 'Document', ur: 'دستاویز', pos: 'Noun (das)' },
  curriculum: { en: 'Structured course syllabus', ur: 'نصابِ تعلیم', pos: 'Noun' },
  alphabet: { en: 'Writing system letters', ur: 'حروفِ تہجی', pos: 'Noun' },
  pronunciation: { en: 'Spoken sound articulation', ur: 'تلفظ', pos: 'Noun' },
  vocabulary: { en: 'Core word bank', ur: 'ذخیرہ الفاظ', pos: 'Noun' },
  grammar: { en: 'Structural language rules', ur: 'قواعدِ زبان', pos: 'Noun' },
  assessment: { en: 'Evaluation test', ur: 'جائزہ / امتحان', pos: 'Noun' },
  comprehension: { en: 'Understanding of text/speech', ur: 'فہم و ادراک', pos: 'Noun' },
};

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w) && !/^\d+$/.test(w));
}

function splitSentencesWithRef(chunks: DocumentChunk[]): { text: string; sourceRef: string }[] {
  const results: { text: string; sourceRef: string }[] = [];
  for (const chunk of chunks) {
    const parts = chunk.text
      .split(/(?<=[.!?۔])\s+|\n+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 24 && s.length <= 280);
    for (const part of parts) {
      results.push({ text: part, sourceRef: chunk.sourceRef });
    }
  }
  return results;
}

export class RuleBasedProvider implements AIProvider {
  readonly kind = 'rule-based' as const;
  readonly name = 'Local Rule-Based NLP Engine';
  readonly requiresExternalTransfer = false;

  async checkAvailability(): Promise<ProviderAvailability> {
    return {
      kind: this.kind,
      name: this.name,
      available: true,
      requiresExternalTransfer: false,
      requiresApiKey: false,
      capabilities: ['summarize', 'keywords', 'flashcards', 'exercises', 'qa'],
      reason: 'Built-in deterministic NLP extraction is always available locally without API keys.',
    };
  }

  async analyzeDocument(
    doc: ExtractedDocument,
    targetLanguage: string
  ): Promise<DocumentAnalysisOutput> {
    const tokens = tokenize(doc.cleanText);
    const freqMap = new Map<string, number>();
    for (const token of tokens) {
      freqMap.set(token, (freqMap.get(token) ?? 0) + 1);
    }

    const totalTokens = Math.max(1, tokens.length);
    const keywords = [...freqMap.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([term, frequency]) => ({
        term,
        frequency,
        score: Number(((frequency / totalTokens) * 100).toFixed(2)),
      }));

    const topTerms = new Set(keywords.map((k) => k.term));
    const sentences = splitSentencesWithRef(doc.chunks);

    // Extractive summary: rank sentences by keyword density + position
    const scoredSentences = sentences.map((s, idx) => {
      const sTokens = tokenize(s.text);
      const overlap = sTokens.reduce((acc, t) => acc + (topTerms.has(t) ? 1 : 0), 0);
      const positionBonus = idx < 4 ? 1.5 : 0;
      const lengthPenalty = sTokens.length < 5 ? -2 : 0;
      return {
        ...s,
        score: overlap + positionBonus + lengthPenalty,
      };
    });

    const summary = scoredSentences
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
      .map((s) => `[${s.sourceRef}] ${s.text}`);

    if (summary.length === 0 && doc.chunks.length > 0) {
      summary.push(`[${doc.chunks[0].sourceRef}] ${doc.chunks[0].text.slice(0, 220)}...`);
    }

    // Vocabulary identification & Flashcards
    const vocabulary: FlashcardSuggestion[] = [];
    const seenTerms = new Set<string>();

    // Prefer capitalized/domain terms or known bilingual glosses first
    const candidateTerms = [
      ...Object.keys(KNOWN_GLOSSES).filter((t) => freqMap.has(t)),
      ...keywords.map((k) => k.term),
    ];

    for (const rawTerm of candidateTerms) {
      if (vocabulary.length >= 10) break;
      const lower = rawTerm.toLowerCase();
      if (seenTerms.has(lower)) continue;
      seenTerms.add(lower);

      const matchChunk =
        doc.chunks.find((c) => c.text.toLowerCase().includes(lower)) ?? doc.chunks[0];
      const contextSentence =
        sentences.find((s) => s.text.toLowerCase().includes(lower))?.text ??
        (matchChunk ? matchChunk.text.slice(0, 140) : '');

      const gloss = KNOWN_GLOSSES[lower];
      const displayTerm = rawTerm.charAt(0).toUpperCase() + rawTerm.slice(1);
      vocabulary.push({
        id: `rb-vocab-${vocabulary.length + 1}`,
        term: displayTerm,
        meaningEn: gloss
          ? gloss.en
          : `Key ${targetLanguage} / document term (${freqMap.get(lower) ?? 1}x in text)`,
        meaningUr: gloss
          ? gloss.ur
          : `دستاویز میں اہم لفظ (${freqMap.get(lower) ?? 1} مرتبہ استعمال)`,
        contextSentence,
        sourceRef: matchChunk?.sourceRef ?? 'Document',
        partOfSpeech: gloss?.pos ?? 'Keyword',
      });
    }

    // Rule-based cloze & comprehension exercises
    const exercises: RuleExerciseSuggestion[] = [];
    const distractorPool = keywords.map((k) => k.term);

    for (const s of sentences) {
      if (exercises.length >= 4) break;
      const sWords = s.text.split(/\s+/);
      const targetWord = sWords.find((w) => {
        const clean = w.toLowerCase().replace(/[^\p{L}]/gu, '');
        return clean.length >= 5 && topTerms.has(clean);
      });
      if (!targetWord) continue;

      const cleanTarget = targetWord.replace(/[^\p{L}\p{N}-]/gu, '');
      const masked = s.text.replace(targetWord, '________');
      const distractors = distractorPool
        .filter((d) => d.toLowerCase() !== cleanTarget.toLowerCase())
        .slice(0, 3)
        .map((d) => d.charAt(0).toUpperCase() + d.slice(1));

      if (distractors.length < 2) continue;
      const options = [cleanTarget, ...distractors].sort((a, b) => a.localeCompare(b));

      exercises.push({
        id: `rb-ex-${exercises.length + 1}`,
        type: 'cloze',
        question: `Complete the sentence from ${s.sourceRef}: "${masked}"`,
        options,
        correctAnswer: cleanTarget,
        explanation: `Extracted directly from ${s.sourceRef} via rule-based cloze generation.`,
        sourceRef: s.sourceRef,
      });
    }

    return {
      provenance: 'rule-based',
      isAiGenerated: false,
      providerLabel: 'Local Rule-Based NLP (No AI Required)',
      summary,
      keywords,
      vocabulary,
      exercises,
    };
  }

  async answerQuestion(
    doc: ExtractedDocument,
    question: string
  ): Promise<DocumentAskOutput> {
    const qTokens = tokenize(question);
    if (qTokens.length === 0) {
      return {
        provenance: 'rule-based',
        isAiGenerated: false,
        providerLabel: 'Local Rule-Based Search & Excerpt Matcher',
        answer: 'Please enter a specific keyword or question to search across the extracted document sections.',
        citations: [],
      };
    }

    const scored = doc.chunks.map((chunk) => {
      const cLower = chunk.text.toLowerCase();
      let score = 0;
      for (const token of qTokens) {
        if (cLower.includes(token)) {
          score += 2;
        }
      }
      // Bonus for exact phrase fragments
      const cleanQ = question.toLowerCase().replace(/[?.,!]/g, '').trim();
      if (cleanQ.length > 5 && cLower.includes(cleanQ)) {
        score += 5;
      }
      return { chunk, score };
    });

    const matches = scored
      .filter((m) => m.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);

    if (matches.length === 0) {
      return {
        provenance: 'rule-based',
        isAiGenerated: false,
        providerLabel: 'Local Rule-Based Search & Excerpt Matcher',
        answer: `No exact matches were found for "${question}" in ${doc.metadata.fileName}. Try keywords present in the document's extracted keyword list.`,
        citations: [],
      };
    }

    const topExcerpt = matches[0].chunk.text.slice(0, 320);
    return {
      provenance: 'rule-based',
      isAiGenerated: false,
      providerLabel: 'Local Rule-Based Search & Excerpt Matcher',
      answer: `Relevant passage found in ${matches[0].chunk.sourceRef}: "${topExcerpt}${matches[0].chunk.text.length > 320 ? '...' : ''}"`,
      citations: matches.map((m) => ({
        sourceRef: m.chunk.sourceRef,
        excerpt: m.chunk.text.slice(0, 240),
        relevance: m.score,
      })),
    };
  }
}
