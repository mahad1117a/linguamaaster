import type { DocumentChunk } from '../AIProvider.ts';

export function buildDocumentAnalysisPrompt(
  fileName: string,
  targetLanguage: string,
  chunks: DocumentChunk[]
): string {
  const excerpt = chunks
    .slice(0, 14)
    .map((c) => `[${c.sourceRef}] ${c.text}`)
    .join('\n\n');

  return [
    `You are assisting a language learner studying ${targetLanguage} with English and Urdu explanations.`,
    `Analyze the extracted text from "${fileName}" strictly using ONLY the provided excerpts.`,
    `Return valid JSON with fields:`,
    `- summary: string[] (3 to 5 concise bullet points grounded in the text)`,
    `- keywords: { term: string, score: number, frequency: number }[] (up to 10 key terms)`,
    `- vocabulary: { id: string, term: string, meaningEn: string, meaningUr: string, contextSentence: string, sourceRef: string, partOfSpeech: string }[] (up to 10 useful study words/phrases)`,
    `- exercises: { id: string, type: "cloze" | "comprehension", question: string, options: string[], correctAnswer: string, explanation: string, sourceRef: string }[] (up to 4 study questions)`,
    `Document Excerpts:\n${excerpt}`,
  ].join('\n');
}

export function buildDocumentQuestionPrompt(
  fileName: string,
  question: string,
  relevantChunks: DocumentChunk[]
): string {
  const context = relevantChunks
    .map((c) => `[${c.sourceRef}] ${c.text}`)
    .join('\n\n');

  return [
    `Answer the learner's question using ONLY the provided excerpts from "${fileName}".`,
    `If the excerpts do not contain the answer, state that clearly.`,
    `Cite exact source references (Page/Sheet/Slide) in your answer.`,
    `Question: ${question}`,
    `Excerpts:\n${context}`,
  ].join('\n');
}
