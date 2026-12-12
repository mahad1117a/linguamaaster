import type {
  DocumentAnalysisOutput,
  DocumentAskOutput,
  ExtractedDocument,
  ProviderAvailability,
  ProviderKind,
} from './AIProvider.ts';
import { LocalAIProvider } from './providers/LocalAIProvider.ts';
import { PublicAIProvider } from './providers/PublicAIProvider.ts';
import { RuleBasedProvider } from './providers/RuleBasedProvider.ts';

export interface AIServiceStatus {
  apiKeyRequired: false;
  activeDefault: ProviderKind;
  providers: ProviderAvailability[];
}

export class AIService {
  private readonly ruleBased = new RuleBasedProvider();
  private readonly localAI = new LocalAIProvider();
  private readonly publicAI = new PublicAIProvider();

  async getStatus(): Promise<AIServiceStatus> {
    const [ruleStatus, localStatus, publicStatus] = await Promise.all([
      this.ruleBased.checkAvailability(),
      this.localAI.checkAvailability(),
      this.publicAI.checkAvailability(),
    ]);

    const activeDefault: ProviderKind = localStatus.available
      ? 'local-ai'
      : 'rule-based';

    return {
      apiKeyRequired: false,
      activeDefault,
      providers: [ruleStatus, localStatus, publicStatus],
    };
  }

  async analyzeDocument(
    doc: ExtractedDocument,
    targetLanguage: string,
    options: {
      requestedProvider?: ProviderKind | 'auto';
      externalTransferConfirmed?: boolean;
    } = {}
  ): Promise<DocumentAnalysisOutput> {
    const requested = options.requestedProvider ?? 'rule-based';

    if (requested === 'local-ai' || requested === 'auto') {
      const localCheck = await this.localAI.checkAvailability();
      if (localCheck.available) {
        try {
          return await this.localAI.analyzeDocument(doc, targetLanguage);
        } catch (err) {
          const fallback = await this.ruleBased.analyzeDocument(doc, targetLanguage);
          return {
            ...fallback,
            fallbackNotice: `Local AI unavailable (${err instanceof Error ? err.message : 'error'}); produced using Rule-Based NLP.`,
          };
        }
      }
      if (requested === 'local-ai') {
        const fallback = await this.ruleBased.analyzeDocument(doc, targetLanguage);
        return {
          ...fallback,
          fallbackNotice: `${localCheck.reason} Switched to Rule-Based NLP.`,
        };
      }
    }

    if (requested === 'public-ai') {
      if (!options.externalTransferConfirmed) {
        const fallback = await this.ruleBased.analyzeDocument(doc, targetLanguage);
        return {
          ...fallback,
          fallbackNotice:
            'External transfer was not confirmed by user; processed locally with Rule-Based NLP.',
        };
      }
      const publicCheck = await this.publicAI.checkAvailability();
      if (publicCheck.available) {
        try {
          return await this.publicAI.analyzeDocument(doc, targetLanguage);
        } catch (err) {
          const fallback = await this.ruleBased.analyzeDocument(doc, targetLanguage);
          return {
            ...fallback,
            fallbackNotice: `External AI failed (${err instanceof Error ? err.message : 'network error'}); switched to Rule-Based NLP.`,
          };
        }
      }
      const fallback = await this.ruleBased.analyzeDocument(doc, targetLanguage);
      return {
        ...fallback,
        fallbackNotice: `${publicCheck.reason} Switched to Rule-Based NLP.`,
      };
    }

    return this.ruleBased.analyzeDocument(doc, targetLanguage);
  }

  async answerQuestion(
    doc: ExtractedDocument,
    question: string,
    _targetLanguage: string,
    options: {
      requestedProvider?: ProviderKind | 'auto';
      externalTransferConfirmed?: boolean;
    } = {}
  ): Promise<DocumentAskOutput> {
    const requested = options.requestedProvider ?? 'rule-based';

    if (requested === 'local-ai' || requested === 'auto') {
      const localCheck = await this.localAI.checkAvailability();
      if (localCheck.available) {
        try {
          return await this.localAI.answerQuestion(doc, question);
        } catch (err) {
          const fallback = await this.ruleBased.answerQuestion(doc, question);
          return {
            ...fallback,
            fallbackNotice: `Local AI failed (${err instanceof Error ? err.message : 'error'}); answered via Rule-Based Excerpt Matcher.`,
          };
        }
      }
    }

    if (requested === 'public-ai') {
      if (!options.externalTransferConfirmed) {
        const fallback = await this.ruleBased.answerQuestion(doc, question);
        return {
          ...fallback,
          fallbackNotice:
            'External AI transfer not confirmed; answered locally via Rule-Based Excerpt Matcher.',
        };
      }
      const publicCheck = await this.publicAI.checkAvailability();
      if (publicCheck.available) {
        try {
          return await this.publicAI.answerQuestion(doc, question);
        } catch (err) {
          const fallback = await this.ruleBased.answerQuestion(doc, question);
          return {
            ...fallback,
            fallbackNotice: `External AI failed (${err instanceof Error ? err.message : 'network error'}); answered via Rule-Based Excerpt Matcher.`,
          };
        }
      }
    }

    return this.ruleBased.answerQuestion(doc, question);
  }
}
