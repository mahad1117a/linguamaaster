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

export class PublicAIProvider implements AIProvider {
  readonly kind = 'public-ai' as const;
  readonly name = 'Public Keyless AI Service';
  readonly requiresExternalTransfer = true;

  private requestTimestamps: number[] = [];
  private readonly maxRequestsPerMinute = 6;

  private get endpoint(): string | undefined {
    const val = process.env.PUBLIC_AI_URL?.trim();
    return val ? val : undefined;
  }

  private get modelName(): string {
    return process.env.PUBLIC_AI_MODEL?.trim() || 'default';
  }

  private isWithinRateLimit(): boolean {
    const cutoff = Date.now() - 60_000;
    this.requestTimestamps = this.requestTimestamps.filter((ts) => ts > cutoff);
    return this.requestTimestamps.length < this.maxRequestsPerMinute;
  }

  private get urlPolicy() {
    return {
      allowHttp: false,
      allowLoopback: false,
      allowPrivateNetwork: false,
    };
  }

  async checkAvailability(): Promise<ProviderAvailability> {
    if (!this.endpoint) {
      return {
        kind: this.kind,
        name: this.name,
        available: false,
        requiresExternalTransfer: true,
        requiresApiKey: false,
        capabilities: [],
        reason:
          'No credential-free public AI endpoint is currently configured or verified. Built-in local NLP handles all extraction offline.',
        rateLimitNote: 'Strict rate limits apply if an external endpoint is configured.',
      };
    }

    if (!this.isWithinRateLimit()) {
      return {
        kind: this.kind,
        name: this.name,
        available: false,
        requiresExternalTransfer: true,
        requiresApiKey: false,
        capabilities: [],
        reason: 'Rate limit reached (max 6 requests/minute). Falling back to local NLP.',
        rateLimitNote: '6 requests/minute cap enforced.',
      };
    }

    try {
      await assertSafeOutboundUrl(this.endpoint, { ...this.urlPolicy, skipDnsLookup: true });
      return {
        kind: this.kind,
        name: this.name,
        available: true,
        requiresExternalTransfer: true,
        requiresApiKey: false,
        capabilities: ['summarize', 'keywords', 'flashcards', 'exercises', 'qa'],
        reason:
          'External keyless public endpoint configured; explicit user confirmation required before sending document text.',
        rateLimitNote: 'Max 6 requests/minute.',
      };
    } catch {
      return {
        kind: this.kind,
        name: this.name,
        available: false,
        requiresExternalTransfer: true,
        requiresApiKey: false,
        capabilities: [],
        reason: 'PUBLIC_AI_URL must be a safe public HTTPS destination.',
      };
    }
  }

  async analyzeDocument(
    doc: ExtractedDocument,
    targetLanguage: string
  ): Promise<DocumentAnalysisOutput> {
    if (!this.endpoint) {
      throw new Error('Public AI endpoint not configured');
    }
    if (!this.isWithinRateLimit()) {
      throw new Error('Public AI rate limit exceeded');
    }
    this.requestTimestamps.push(Date.now());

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
          messages: [{ role: 'user', content: prompt }],
        }),
      },
      { ...this.urlPolicy, timeoutMs: 10000 }
    );

    if (!res.ok) {
      throw new Error(`Public AI endpoint returned HTTP ${res.status}`);
    }

    const buf = await readResponseBufferWithLimit(res, MAX_AI_RESPONSE_BYTES);
    const data = JSON.parse(buf.toString('utf8')) as {
      choices?: { message?: { content?: string } }[];
      text?: string;
    };
    const content = data.choices?.[0]?.message?.content ?? data.text ?? '';
    const validated = validateAIAnalysisPayload(
      content,
      'public-ai',
      'External Keyless Public AI'
    );
    if (!validated) {
      throw new Error('Public AI response failed validation');
    }
    return validated;
  }

  async answerQuestion(
    doc: ExtractedDocument,
    question: string
  ): Promise<DocumentAskOutput> {
    if (!this.endpoint) {
      throw new Error('Public AI endpoint not configured');
    }
    if (!this.isWithinRateLimit()) {
      throw new Error('Public AI rate limit exceeded');
    }
    this.requestTimestamps.push(Date.now());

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
        }),
      },
      { ...this.urlPolicy, timeoutMs: 10000 }
    );

    if (!res.ok) {
      throw new Error(`Public AI Q&A returned HTTP ${res.status}`);
    }

    const buf = await readResponseBufferWithLimit(res, MAX_AI_RESPONSE_BYTES);
    const data = JSON.parse(buf.toString('utf8')) as {
      choices?: { message?: { content?: string } }[];
      text?: string;
    };
    const answer = (data.choices?.[0]?.message?.content ?? data.text ?? '').trim();
    if (!answer) {
      throw new Error('Empty Public AI response');
    }

    return {
      provenance: 'public-ai',
      isAiGenerated: true,
      providerLabel: 'External Keyless Public AI',
      answer: answer.slice(0, 4000),
      citations: relevant.map((c, idx) => ({
        sourceRef: c.sourceRef,
        excerpt: c.text.slice(0, 200),
        relevance: relevant.length - idx,
      })),
    };
  }
}
