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
import {
  assertSafeOutboundUrl,
  readResponseBufferWithLimit,
  safeFetch,
} from '../../security/ssrfGuard.ts';

const MAX_AI_RESPONSE_BYTES = 1024 * 1024;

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

  private get urlPolicy() {
    return {
      allowHttp: true,
      allowLoopback: true,
      allowPrivateNetwork: process.env.ALLOW_LOCAL_AI_PRIVATE_NET === 'true',
    };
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
      const parsed = await assertSafeOutboundUrl(this.endpoint, this.urlPolicy);
      const healthUrl = `${parsed.origin}/api/tags`;
      const res = await safeFetch(healthUrl, {}, { ...this.urlPolicy, timeoutMs: 1500 });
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

    const res = await safeFetch(
      this.endpoint,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: this.modelName,
          messages: [
            { role: 'system', content: 'Respond strictly with valid JSON.' },
            { role: 'user', content: prompt },
          ],
          stream: false,
        }),
      },
      { ...this.urlPolicy, timeoutMs: 12000 }
    );

    if (!res.ok) {
      throw new Error(`Local AI request failed (${res.status})`);
    }

    const buf = await readResponseBufferWithLimit(res, MAX_AI_RESPONSE_BYTES);
    const data = JSON.parse(buf.toString('utf8')) as {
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

    const res = await safeFetch(
      this.endpoint,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: this.modelName,
          messages: [{ role: 'user', content: prompt }],
          stream: false,
        }),
      },
      { ...this.urlPolicy, timeoutMs: 12000 }
    );

    if (!res.ok) {
      throw new Error(`Local AI Q&A failed (${res.status})`);
    }
    const buf = await readResponseBufferWithLimit(res, MAX_AI_RESPONSE_BYTES);
    const data = JSON.parse(buf.toString('utf8')) as {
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
      answer: answer.slice(0, 4000),
      citations: relevant.map((c, idx) => ({
        sourceRef: c.sourceRef,
        excerpt: c.text.slice(0, 200),
        relevance: relevant.length - idx,
      })),
    };
  }
}
