import type {
  AIProvider,
  DocumentAnalysisOutput,
  DocumentAskOutput,
  ExtractedDocument,
  ProviderAvailability,
} from '../AIProvider.ts';
import {
  buildDocumentAnalysisPrompt,
  buildDocumentQuestionPrompt,
} from '../prompts/documentPrompts.ts';
import { validateAIAnalysisPayload } from '../validators/responseValidator.ts';

export class LocalAIProvider implements AIProvider {
  readonly kind = 'local-ai' as const;
  readonly name = 'Local Open-Source Model';
  readonly requiresExternalTransfer = false;

  private get endpoint(): string | undefined {
    const val = process.env.LOCAL_AI_URL?.trim();
    return val ? val : undefined;
  }

  private get modelName(): string {
    return process.env.LOCAL_AI_MODEL?.trim() || 'llama3.2';
  }

  async checkAvailability(): Promise<ProviderAvailability> {
    if (!this.endpoint) {
      return {
        kind: this.kind,
        name: this.name,
        available: false,
        requiresExternalTransfer: false,
        requiresApiKey: false,
        capabilities: [],
        reason: 'Optional LOCAL_AI_URL is not configured. Running local rule-based NLP instead.',
      };
    }

    try {
      const parsed = new URL(this.endpoint);
      const healthUrl = `${parsed.origin}/api/tags`;
      const res = await fetch(healthUrl, { signal: AbortSignal.timeout(1500) });
      if (!res.ok) {
        return {
          kind: this.kind,
          name: this.name,
          available: false,
          requiresExternalTransfer: false,
          requiresApiKey: false,
          capabilities: [],
          reason: `Local model endpoint returned HTTP ${res.status}.`,
        };
      }
      return {
        kind: this.kind,
        name: `${this.name} (${this.modelName})`,
        available: true,
        requiresExternalTransfer: false,
        requiresApiKey: false,
        capabilities: ['summarize', 'keywords', 'flashcards', 'exercises', 'qa'],
        reason: 'Local open-source model server is reachable without API keys.',
      };
    } catch {
      return {
        kind: this.kind,
        name: this.name,
        available: false,
        requiresExternalTransfer: false,
        requiresApiKey: false,
        capabilities: [],
        reason: 'Local open-source model server is not running; rule-based fallback active.',
      };
    }
  }

  async analyzeDocument(
    doc: ExtractedDocument,
    targetLanguage: string
  ): Promise<DocumentAnalysisOutput> {
    if (!this.endpoint) {
      throw new Error('Local AI endpoint is not configured');
    }
    const prompt = buildDocumentAnalysisPrompt(
      doc.metadata.fileName,
      targetLanguage,
      doc.chunks
    );

    const res = await fetch(this.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(12000),
      body: JSON.stringify({
        model: this.modelName,
        messages: [
          { role: 'system', content: 'Respond strictly with valid JSON.' },
          { role: 'user', content: prompt },
        ],
        stream: false,
      }),
    });

    if (!res.ok) {
      throw new Error(`Local AI request failed (${res.status})`);
    }

    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
      message?: { content?: string };
    };
    const content = data.choices?.[0]?.message?.content ?? data.message?.content ?? '';
    const validated = validateAIAnalysisPayload(
      content,
      'local-ai',
      `Local Open-Source Model (${this.modelName})`
    );
    if (!validated) {
      throw new Error('Local AI response did not match expected JSON schema');
    }
    return validated;
  }

  async answerQuestion(
    doc: ExtractedDocument,
    question: string
  ): Promise<DocumentAskOutput> {
    if (!this.endpoint) {
      throw new Error('Local AI endpoint is not configured');
    }
    const qWords = question.toLowerCase().split(/\s+/).filter((w) => w.length >= 3);
    const relevant = doc.chunks
      .map((c) => ({
        chunk: c,
        score: qWords.reduce((acc, w) => acc + (c.text.toLowerCase().includes(w) ? 1 : 0), 0),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 4)
      .map((x) => x.chunk);

    const prompt = buildDocumentQuestionPrompt(doc.metadata.fileName, question, relevant);

    const res = await fetch(this.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(12000),
      body: JSON.stringify({
        model: this.modelName,
        messages: [{ role: 'user', content: prompt }],
        stream: false,
      }),
    });

    if (!res.ok) {
      throw new Error(`Local AI Q&A failed (${res.status})`);
    }
    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
      message?: { content?: string };
    };
    const answer = (data.choices?.[0]?.message?.content ?? data.message?.content ?? '').trim();
    if (!answer) {
      throw new Error('Empty Local AI response');
    }

    return {
      provenance: 'local-ai',
      isAiGenerated: true,
      providerLabel: `Local Open-Source Model (${this.modelName})`,
      answer,
      citations: relevant.map((c, idx) => ({
        sourceRef: c.sourceRef,
        excerpt: c.text.slice(0, 200),
        relevance: relevant.length - idx,
      })),
    };
  }
}
