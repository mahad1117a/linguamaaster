import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import {
  isPrivateOrReservedIp,
  readResponseBufferWithLimit,
  safeFetch,
} from '../security/ssrfGuard.ts';

export type SupportedVocabLanguageId =
  | 'de'
  | 'fr'
  | 'ar'
  | 'es'
  | 'it'
  | 'pt'
  | 'nl'
  | 'tr'
  | 'ja'
  | 'ko'
  | 'ru'
  | 'zh'
  | 'sv'
  | 'no'
  | 'pl';

export interface OnlineVocabEntry {
  id: string;
  languageId: SupportedVocabLanguageId;
  word: string;
  meaningEn: string;
  meaningUr: string;
  pronunciation: string;
  ipa: string;
  audioUrl?: string;
  sourceProvider?: string;
  partOfSpeech: string;
  cefrLevel: 'A1' | 'A2' | 'B1' | 'B2';
  topic: string;
  difficulty: 'Core' | 'Standard' | 'Challenge';
  similarityToEnglish: 'High' | 'Medium' | 'Low';
  frequencyRank: number;
  exampleSentence: string;
  exampleTranslationEn: string;
  exampleTranslationUr: string;
  synonyms: string[];
  antonyms: string[];
  relatedWords: string[];
  commonMistakeEn: string;
  commonMistakeUr: string;
}

export interface OnlineLookupResult {
  query: string;
  languageId: SupportedVocabLanguageId;
  source: 'online-internet' | 'offline-local-fallback';
  onlineUsed: boolean;
  apiKeyRequired: false;
  providersConsulted: string[];
  fallbackNotice?: string;
  liveEntries: OnlineVocabEntry[];
  localMatches: OnlineVocabEntry[];
}

export interface SentenceTranslationMatch {
  id: string;
  segment: string;
  translation: string;
  quality: number;
  createdBy: string;
}

export interface SentenceTranslationResult {
  sourceText: string;
  fromLang: string;
  toLang: string;
  translatedText: string;
  matchScore: number;
  provider: string;
  matches: SentenceTranslationMatch[];
}

export interface CountryCulturalInfo {
  name: string;
  officialName: string;
  nativeName?: string;
  code: string;
  flagEmoji: string;
  capital: string;
  region: string;
  subregion: string;
  population: number;
  currencies: string[];
  languages: string[];
  flagUrl?: string;
}

export interface PublicApiCatalogItem {
  id: string;
  name: string;
  category: string;
  description: string;
  auth: 'None (Free)';
  cors: 'Yes';
  https: 'Yes';
  githubReference: string;
  docsUrl: string;
  sampleEndpoint: string;
  integratedFeatures: string[];
}

const LANGUAGE_INFO: Record<
  SupportedVocabLanguageId,
  { myMemoryCode: string; wiktionaryName: string; englishName: string; restCountriesCode: string }
> = {
  de: { myMemoryCode: 'de', wiktionaryName: 'German', englishName: 'German', restCountriesCode: 'deu' },
  fr: { myMemoryCode: 'fr', wiktionaryName: 'French', englishName: 'French', restCountriesCode: 'fra' },
  ar: { myMemoryCode: 'ar', wiktionaryName: 'Arabic', englishName: 'Arabic', restCountriesCode: 'ara' },
  es: { myMemoryCode: 'es', wiktionaryName: 'Spanish', englishName: 'Spanish', restCountriesCode: 'spa' },
  it: { myMemoryCode: 'it', wiktionaryName: 'Italian', englishName: 'Italian', restCountriesCode: 'ita' },
  pt: { myMemoryCode: 'pt', wiktionaryName: 'Portuguese', englishName: 'Portuguese', restCountriesCode: 'por' },
  nl: { myMemoryCode: 'nl', wiktionaryName: 'Dutch', englishName: 'Dutch', restCountriesCode: 'nld' },
  tr: { myMemoryCode: 'tr', wiktionaryName: 'Turkish', englishName: 'Turkish', restCountriesCode: 'tur' },
  ja: { myMemoryCode: 'ja', wiktionaryName: 'Japanese', englishName: 'Japanese', restCountriesCode: 'jpn' },
  ko: { myMemoryCode: 'ko', wiktionaryName: 'Korean', englishName: 'Korean', restCountriesCode: 'kor' },
  ru: { myMemoryCode: 'ru', wiktionaryName: 'Russian', englishName: 'Russian', restCountriesCode: 'rus' },
  zh: { myMemoryCode: 'zh-CN', wiktionaryName: 'Chinese', englishName: 'Chinese', restCountriesCode: 'zho' },
  sv: { myMemoryCode: 'sv', wiktionaryName: 'Swedish', englishName: 'Swedish', restCountriesCode: 'swe' },
  no: { myMemoryCode: 'no', wiktionaryName: 'Norwegian', englishName: 'Norwegian', restCountriesCode: 'nor' },
  pl: { myMemoryCode: 'pl', wiktionaryName: 'Polish', englishName: 'Polish', restCountriesCode: 'pol' },
};

export function isSupportedVocabLanguageId(id: string): id is SupportedVocabLanguageId {
  return id in LANGUAGE_INFO;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const VOCAB_DIR = path.resolve(__dirname, '../../public/vocab');

const localPackCache = new Map<SupportedVocabLanguageId, OnlineVocabEntry[]>();
const lookupCache = new Map<string, { expiresAt: number; result: OnlineLookupResult }>();
const sentenceCache = new Map<string, { expiresAt: number; result: SentenceTranslationResult }>();
const countryCache = new Map<
  SupportedVocabLanguageId,
  { expiresAt: number; data: CountryCulturalInfo[] }
>();
const CACHE_TTL_MS = 15 * 60 * 1000;
const MAX_CACHE_ENTRIES = 350;
const MAX_PUBLIC_API_RESPONSE_BYTES = 1024 * 1024; // 1 MB cap per upstream JSON response

const TRUSTED_PUBLIC_API_HOSTS = [
  'api.dictionaryapi.dev',
  'api.mymemory.translated.net',
  'en.wiktionary.org',
  'restcountries.com',
];

const myMemoryResponseSchema = z.object({
  responseData: z
    .object({
      translatedText: z.string().optional(),
      match: z.number().optional(),
    })
    .optional(),
  matches: z
    .array(
      z.object({
        id: z.union([z.string(), z.number()]).optional(),
        segment: z.string().optional(),
        translation: z.string().optional(),
        quality: z.union([z.string(), z.number()]).optional(),
        'created-by': z.string().optional(),
      })
    )
    .optional(),
});

const wiktionaryResponseSchema = z.record(
  z.string(),
  z.array(
    z.object({
      partOfSpeech: z.string().optional(),
      language: z.string().optional(),
      definitions: z
        .array(
          z.object({
            definition: z.string().optional(),
            parsedExamples: z.array(z.object({ example: z.string().optional() })).optional(),
          })
        )
        .optional(),
    })
  )
);

const freeDictResponseSchema = z.array(
  z.object({
    phonetic: z.string().optional(),
    phonetics: z
      .array(z.object({ text: z.string().optional(), audio: z.string().optional() }))
      .optional(),
    meanings: z
      .array(
        z.object({
          partOfSpeech: z.string().optional(),
          definitions: z
            .array(
              z.object({
                definition: z.string().optional(),
                example: z.string().optional(),
                synonyms: z.array(z.string()).optional(),
                antonyms: z.array(z.string()).optional(),
              })
            )
            .optional(),
          synonyms: z.array(z.string()).optional(),
          antonyms: z.array(z.string()).optional(),
        })
      )
      .optional(),
  })
);

const restCountriesResponseSchema = z.array(
  z.object({
    name: z
      .object({
        common: z.string().optional(),
        official: z.string().optional(),
        nativeName: z.record(z.string(), z.object({ common: z.string().optional() })).optional(),
      })
      .optional(),
    cca2: z.string().optional(),
    flag: z.string().optional(),
    capital: z.array(z.string()).optional(),
    region: z.string().optional(),
    subregion: z.string().optional(),
    population: z.number().optional(),
    currencies: z
      .record(z.string(), z.object({ name: z.string().optional(), symbol: z.string().optional() }))
      .optional(),
    languages: z.record(z.string(), z.string()).optional(),
    flags: z.object({ svg: z.string().optional(), png: z.string().optional() }).optional(),
  })
);

function stripHtmlTags(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function isNonLatinTargetScript(text: string): boolean {
  return /[^\u0000-\u024F\s.,!?'"()-]/.test(text);
}

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    h === 'localhost' ||
    h === '::1' ||
    h === '0.0.0.0' ||
    h.endsWith('.local') ||
    h.endsWith('.internal')
  ) {
    return true;
  }
  if (isPrivateOrReservedIp(h)) return true;
  return false;
}

export function sanitizeSafeExternalMediaUrl(rawUrl: string | undefined): string | undefined {
  if (!rawUrl || typeof rawUrl !== 'string') return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 512) return undefined;
  const normalized = trimmed.startsWith('//') ? `https:${trimmed}` : trimmed;
  try {
    const parsed = new URL(normalized);
    if (parsed.protocol !== 'https:') return undefined;
    if (parsed.username || parsed.password) return undefined;
    if (isPrivateOrLoopbackHost(parsed.hostname)) return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}

export type SafeFetchLike = typeof safeFetch;

async function fetchTrustedJson(
  url: string,
  allowedHost: string,
  timeoutMs: number,
  headers?: Record<string, string>,
  fetcher: SafeFetchLike = safeFetch
): Promise<unknown | null> {
  const maxAttempts = 2;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const resp = await fetcher(
        url,
        { headers },
        {
          allowHttp: false,
          allowedHostSuffixes: [allowedHost],
          timeoutMs,
        }
      );
      if (!resp.ok) {
        if ((resp.status >= 500 || resp.status === 429) && attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, 150 * attempt));
          continue;
        }
        return null;
      }
      const buf = await readResponseBufferWithLimit(resp, MAX_PUBLIC_API_RESPONSE_BYTES);
      return JSON.parse(buf.toString('utf8')) as unknown;
    } catch {
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 150 * attempt));
        continue;
      }
      return null;
    }
  }
  return null;
}

async function readLocalPack(langId: SupportedVocabLanguageId): Promise<OnlineVocabEntry[]> {
  if (localPackCache.has(langId)) {
    return localPackCache.get(langId)!;
  }
  try {
    const resolvedPath = path.resolve(VOCAB_DIR, `${langId}.json`);
    if (!resolvedPath.startsWith(VOCAB_DIR + path.sep)) {
      return [];
    }
    const raw = await fs.readFile(resolvedPath, 'utf8');
    const parsed = JSON.parse(raw) as { vocabulary?: OnlineVocabEntry[] };
    const entries = Array.isArray(parsed.vocabulary) ? parsed.vocabulary : [];
    localPackCache.set(langId, entries);
    return entries;
  } catch {
    return [];
  }
}

async function fetchMyMemoryRaw(
  text: string,
  fromCode: string,
  toCode: string,
  fetcher: SafeFetchLike = safeFetch
): Promise<{ translated: string | null; matchScore: number; matches: SentenceTranslationMatch[] }> {
  if (fromCode === toCode) {
    return { translated: text, matchScore: 100, matches: [] };
  }
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(fromCode)}|${encodeURIComponent(toCode)}`;
  const rawJson = await fetchTrustedJson(url, 'api.mymemory.translated.net', 4500, undefined, fetcher);
  const parsed = myMemoryResponseSchema.safeParse(rawJson);
  if (!parsed.success) return { translated: null, matchScore: 0, matches: [] };

  const data = parsed.data;
  const rawTranslated = data.responseData?.translatedText?.trim();
  if (
    !rawTranslated ||
    /MYMEMORY WARNING/i.test(rawTranslated) ||
    rawTranslated.includes('QUERY LENGTH LIMIT')
  ) {
    return { translated: null, matchScore: 0, matches: [] };
  }

  const rawMatches = Array.isArray(data.matches) ? data.matches : [];
  const parsedMatches: SentenceTranslationMatch[] = rawMatches
    .filter((m) => m.translation && m.translation !== rawTranslated)
    .slice(0, 4)
    .map((m, idx) => ({
      id: String(m.id || idx),
      segment: stripHtmlTags(m.segment || text),
      translation: stripHtmlTags(m.translation || ''),
      quality: typeof m.quality === 'number' ? m.quality : Number(m.quality) || 70,
      createdBy: stripHtmlTags(m['created-by'] || 'Human Community Translator').slice(0, 80),
    }));

  return {
    translated: stripHtmlTags(rawTranslated),
    matchScore: Math.round((data.responseData?.match || 0.85) * 100),
    matches: parsedMatches,
  };
}

interface WiktionaryExtract {
  partOfSpeech: string;
  definitions: string[];
  examples: string[];
}

async function fetchWiktionaryDefinition(
  word: string,
  wiktionaryLangName: string,
  fetcher: SafeFetchLike = safeFetch
): Promise<WiktionaryExtract | null> {
  const cleanWord = word.trim().split(/\s+/)[0] || word.trim();
  if (!cleanWord) return null;
  const url = `https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(cleanWord)}`;
  const rawJson = await fetchTrustedJson(
    url,
    'en.wiktionary.org',
    4500,
    {
      'User-Agent': 'LinguaMasterAcademy/4.0.1 (educational-open-public-apis)',
    },
    fetcher
  );
  const parsed = wiktionaryResponseSchema.safeParse(rawJson);
  if (!parsed.success) return null;

  const sections = Object.values(parsed.data).flat();
  const targetSection = sections.find(
    (s) => s.language?.toLowerCase() === wiktionaryLangName.toLowerCase()
  );
  if (!targetSection) return null;

  const defs: string[] = [];
  const exs: string[] = [];
  for (const item of targetSection.definitions ?? []) {
    if (item.definition) {
      const cleanDef = stripHtmlTags(item.definition);
      if (cleanDef) defs.push(cleanDef);
    }
    for (const ex of item.parsedExamples ?? []) {
      if (ex.example) {
        const cleanEx = stripHtmlTags(ex.example);
        if (cleanEx) exs.push(cleanEx);
      }
    }
    if (defs.length >= 2) break;
  }

  return {
    partOfSpeech: stripHtmlTags(targetSection.partOfSpeech || 'Vocabulary').slice(0, 60),
    definitions: defs,
    examples: exs,
  };
}

interface FreeDictInfo {
  ipa: string;
  audioUrl?: string;
  synonyms: string[];
  antonyms: string[];
  example: string;
  partOfSpeech: string;
}

async function fetchFreeDictEnglish(
  englishWord: string,
  fetcher: SafeFetchLike = safeFetch
): Promise<FreeDictInfo | null> {
  const cleanWord = englishWord.trim().split(/\s+/)[0]?.replace(/[^a-zA-Z-]/g, '');
  if (!cleanWord) return null;
  const url = `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(cleanWord.toLowerCase())}`;
  const rawJson = await fetchTrustedJson(url, 'api.dictionaryapi.dev', 4000, undefined, fetcher);
  const parsed = freeDictResponseSchema.safeParse(rawJson);
  if (!parsed.success || parsed.data.length === 0) return null;

  const first = parsed.data[0];
  let audioUrl: string | undefined;
  if (Array.isArray(first.phonetics)) {
    const candidate = first.phonetics.find(
      (p) => typeof p.audio === 'string' && p.audio.trim().length > 0
    );
    if (candidate?.audio) {
      audioUrl = sanitizeSafeExternalMediaUrl(candidate.audio);
    }
  }

  const m = first.meanings?.[0];
  const d = m?.definitions?.[0];
  return {
    ipa: stripHtmlTags(first.phonetic || '').slice(0, 80),
    audioUrl,
    partOfSpeech: stripHtmlTags(m?.partOfSpeech || 'Vocabulary').slice(0, 60),
    example: stripHtmlTags(d?.example || '').slice(0, 300),
    synonyms: (m?.synonyms || d?.synonyms || []).slice(0, 4).map(stripHtmlTags),
    antonyms: (m?.antonyms || d?.antonyms || []).slice(0, 3).map(stripHtmlTags),
  };
}

// Built-in verified cultural country fallbacks for all 15 languages
const DEFAULT_COUNTRY_DATA: Record<SupportedVocabLanguageId, CountryCulturalInfo[]> = {
  ar: [
    { name: 'Saudi Arabia', officialName: 'Kingdom of Saudi Arabia', nativeName: 'المملكة العربية السعودية', code: 'SA', flagEmoji: '🇸🇦', capital: 'Riyadh', region: 'Asia', subregion: 'Middle East', population: 36408820, currencies: ['Saudi riyal (SAR)'], languages: ['Arabic'] },
    { name: 'Egypt', officialName: 'Arab Republic of Egypt', nativeName: 'جمهورية مصر العربية', code: 'EG', flagEmoji: '🇪🇬', capital: 'Cairo', region: 'Africa', subregion: 'Northern Africa', population: 104258327, currencies: ['Egyptian pound (EGP)'], languages: ['Arabic'] },
    { name: 'United Arab Emirates', officialName: 'United Arab Emirates', nativeName: 'الإمارات العربية المتحدة', code: 'AE', flagEmoji: '🇦🇪', capital: 'Abu Dhabi', region: 'Asia', subregion: 'Middle East', population: 9890400, currencies: ['UAE dirham (AED)'], languages: ['Arabic'] },
    { name: 'Morocco', officialName: 'Kingdom of Morocco', nativeName: 'المملكة المغربية', code: 'MA', flagEmoji: '🇲🇦', capital: 'Rabat', region: 'Africa', subregion: 'Northern Africa', population: 37457971, currencies: ['Moroccan dirham (MAD)'], languages: ['Arabic', 'Berber'] },
    { name: 'Jordan', officialName: 'Hashemite Kingdom of Jordan', nativeName: 'المملكة الأردنية الهاشمية', code: 'JO', flagEmoji: '🇯🇴', capital: 'Amman', region: 'Asia', subregion: 'Middle East', population: 10203140, currencies: ['Jordanian dinar (JOD)'], languages: ['Arabic'] },
  ],
  de: [
    { name: 'Germany', officialName: 'Federal Republic of Germany', nativeName: 'Bundesrepublik Deutschland', code: 'DE', flagEmoji: '🇩🇪', capital: 'Berlin', region: 'Europe', subregion: 'Western Europe', population: 83240525, currencies: ['Euro (EUR)'], languages: ['German'] },
    { name: 'Austria', officialName: 'Republic of Austria', nativeName: 'Republik Österreich', code: 'AT', flagEmoji: '🇦🇹', capital: 'Vienna', region: 'Europe', subregion: 'Central Europe', population: 8917205, currencies: ['Euro (EUR)'], languages: ['German'] },
    { name: 'Switzerland', officialName: 'Swiss Confederation', nativeName: 'Schweizerische Eidgenossenschaft', code: 'CH', flagEmoji: '🇨🇭', capital: 'Bern', region: 'Europe', subregion: 'Western Europe', population: 8654622, currencies: ['Swiss franc (CHF)'], languages: ['German', 'French', 'Italian'] },
  ],
  fr: [
    { name: 'France', officialName: 'French Republic', nativeName: 'République française', code: 'FR', flagEmoji: '🇫🇷', capital: 'Paris', region: 'Europe', subregion: 'Western Europe', population: 67391582, currencies: ['Euro (EUR)'], languages: ['French'] },
    { name: 'Canada', officialName: 'Canada', nativeName: 'Canada', code: 'CA', flagEmoji: '🇨🇦', capital: 'Ottawa', region: 'Americas', subregion: 'North America', population: 38005238, currencies: ['Canadian dollar (CAD)'], languages: ['English', 'French'] },
    { name: 'Belgium', officialName: 'Kingdom of Belgium', nativeName: 'Royaume de Belgique', code: 'BE', flagEmoji: '🇧🇪', capital: 'Brussels', region: 'Europe', subregion: 'Western Europe', population: 11589623, currencies: ['Euro (EUR)'], languages: ['French', 'Dutch', 'German'] },
    { name: 'Senegal', officialName: 'Republic of Senegal', nativeName: 'République du Sénégal', code: 'SN', flagEmoji: '🇸🇳', capital: 'Dakar', region: 'Africa', subregion: 'Western Africa', population: 16743930, currencies: ['West African CFA franc (XOF)'], languages: ['French'] },
  ],
  es: [
    { name: 'Spain', officialName: 'Kingdom of Spain', nativeName: 'Reino de España', code: 'ES', flagEmoji: '🇪🇸', capital: 'Madrid', region: 'Europe', subregion: 'Southern Europe', population: 47351567, currencies: ['Euro (EUR)'], languages: ['Spanish'] },
    { name: 'Mexico', officialName: 'United Mexican States', nativeName: 'Estados Unidos Mexicanos', code: 'MX', flagEmoji: '🇲🇽', capital: 'Mexico City', region: 'Americas', subregion: 'North America', population: 128932753, currencies: ['Mexican peso (MXN)'], languages: ['Spanish'] },
    { name: 'Argentina', officialName: 'Argentine Republic', nativeName: 'República Argentina', code: 'AR', flagEmoji: '🇦🇷', capital: 'Buenos Aires', region: 'Americas', subregion: 'South America', population: 45376763, currencies: ['Argentine peso (ARS)'], languages: ['Spanish'] },
    { name: 'Colombia', officialName: 'Republic of Colombia', nativeName: 'República de Colombia', code: 'CO', flagEmoji: '🇨🇴', capital: 'Bogotá', region: 'Americas', subregion: 'South America', population: 50882884, currencies: ['Colombian peso (COP)'], languages: ['Spanish'] },
  ],
  it: [
    { name: 'Italy', officialName: 'Italian Republic', nativeName: 'Repubblica Italiana', code: 'IT', flagEmoji: '🇮🇹', capital: 'Rome', region: 'Europe', subregion: 'Southern Europe', population: 59554023, currencies: ['Euro (EUR)'], languages: ['Italian'] },
    { name: 'Switzerland', officialName: 'Swiss Confederation', nativeName: 'Confederazione Svizzera', code: 'CH', flagEmoji: '🇨🇭', capital: 'Bern', region: 'Europe', subregion: 'Western Europe', population: 8654622, currencies: ['Swiss franc (CHF)'], languages: ['Italian', 'German', 'French'] },
  ],
  pt: [
    { name: 'Portugal', officialName: 'Portuguese Republic', nativeName: 'República Portuguesa', code: 'PT', flagEmoji: '🇵🇹', capital: 'Lisbon', region: 'Europe', subregion: 'Southern Europe', population: 10305564, currencies: ['Euro (EUR)'], languages: ['Portuguese'] },
    { name: 'Brazil', officialName: 'Federative Republic of Brazil', nativeName: 'República Federativa do Brasil', code: 'BR', flagEmoji: '🇧🇷', capital: 'Brasília', region: 'Americas', subregion: 'South America', population: 212559409, currencies: ['Brazilian real (BRL)'], languages: ['Portuguese'] },
  ],
  nl: [
    { name: 'Netherlands', officialName: 'Kingdom of the Netherlands', nativeName: 'Koninkrijk der Nederlanden', code: 'NL', flagEmoji: '🇳🇱', capital: 'Amsterdam', region: 'Europe', subregion: 'Western Europe', population: 17441139, currencies: ['Euro (EUR)'], languages: ['Dutch'] },
    { name: 'Belgium', officialName: 'Kingdom of Belgium', nativeName: 'Koninkrijk België', code: 'BE', flagEmoji: '🇧🇪', capital: 'Brussels', region: 'Europe', subregion: 'Western Europe', population: 11589623, currencies: ['Euro (EUR)'], languages: ['Dutch', 'French'] },
  ],
  tr: [
    { name: 'Turkey', officialName: 'Republic of Turkey', nativeName: 'Türkiye Cumhuriyeti', code: 'TR', flagEmoji: '🇹🇷', capital: 'Ankara', region: 'Asia/Europe', subregion: 'Western Asia', population: 84339067, currencies: ['Turkish lira (TRY)'], languages: ['Turkish'] },
    { name: 'Cyprus', officialName: 'Republic of Cyprus', nativeName: 'Kıbrıs Cumhuriyeti', code: 'CY', flagEmoji: '🇨🇾', capital: 'Nicosia', region: 'Europe', subregion: 'Southern Europe', population: 1207361, currencies: ['Euro (EUR)'], languages: ['Turkish', 'Greek'] },
  ],
  ja: [
    { name: 'Japan', officialName: 'Japan', nativeName: '日本国', code: 'JP', flagEmoji: '🇯🇵', capital: 'Tokyo', region: 'Asia', subregion: 'Eastern Asia', population: 125836021, currencies: ['Japanese yen (JPY)'], languages: ['Japanese'] },
  ],
  ko: [
    { name: 'South Korea', officialName: 'Republic of Korea', nativeName: '대한민국', code: 'KR', flagEmoji: '🇰🇷', capital: 'Seoul', region: 'Asia', subregion: 'Eastern Asia', population: 51780579, currencies: ['South Korean won (KRW)'], languages: ['Korean'] },
  ],
  ru: [
    { name: 'Russia', officialName: 'Russian Federation', nativeName: 'Российская Федерация', code: 'RU', flagEmoji: '🇷🇺', capital: 'Moscow', region: 'Europe/Asia', subregion: 'Eastern Europe', population: 144104080, currencies: ['Russian ruble (RUB)'], languages: ['Russian'] },
    { name: 'Kazakhstan', officialName: 'Republic of Kazakhstan', nativeName: 'Қазақстан Республикасы', code: 'KZ', flagEmoji: '🇰🇿', capital: 'Astana', region: 'Asia', subregion: 'Central Asia', population: 18754440, currencies: ['Kazakhstani tenge (KZT)'], languages: ['Kazakh', 'Russian'] },
  ],
  zh: [
    { name: 'China', officialName: "People's Republic of China", nativeName: '中华人民共和国', code: 'CN', flagEmoji: '🇨🇳', capital: 'Beijing', region: 'Asia', subregion: 'Eastern Asia', population: 1402112000, currencies: ['Chinese yuan (CNY)'], languages: ['Standard Chinese'] },
    { name: 'Singapore', officialName: 'Republic of Singapore', nativeName: '新加坡共和国', code: 'SG', flagEmoji: '🇸🇬', capital: 'Singapore', region: 'Asia', subregion: 'South-Eastern Asia', population: 5685807, currencies: ['Singapore dollar (SGD)'], languages: ['English', 'Chinese', 'Malay', 'Tamil'] },
  ],
  sv: [
    { name: 'Sweden', officialName: 'Kingdom of Sweden', nativeName: 'Konungariket Sverige', code: 'SE', flagEmoji: '🇸🇪', capital: 'Stockholm', region: 'Europe', subregion: 'Northern Europe', population: 10353442, currencies: ['Swedish krona (SEK)'], languages: ['Swedish'] },
    { name: 'Finland', officialName: 'Republic of Finland', nativeName: 'Republiken Finland', code: 'FI', flagEmoji: '🇫🇮', capital: 'Helsinki', region: 'Europe', subregion: 'Northern Europe', population: 5540720, currencies: ['Euro (EUR)'], languages: ['Finnish', 'Swedish'] },
  ],
  no: [
    { name: 'Norway', officialName: 'Kingdom of Norway', nativeName: 'Kongeriket Norge', code: 'NO', flagEmoji: '🇳🇴', capital: 'Oslo', region: 'Europe', subregion: 'Northern Europe', population: 5379475, currencies: ['Norwegian krone (NOK)'], languages: ['Norwegian'] },
  ],
  pl: [
    { name: 'Poland', officialName: 'Republic of Poland', nativeName: 'Rzeczpospolita Polska', code: 'PL', flagEmoji: '🇵🇱', capital: 'Warsaw', region: 'Europe', subregion: 'Central Europe', population: 37950802, currencies: ['Polish złoty (PLN)'], languages: ['Polish'] },
  ],
};

export class OnlineVocabService {
  private readonly fetcher: SafeFetchLike;

  constructor(fetcher: SafeFetchLike = safeFetch) {
    this.fetcher = fetcher;
  }

  async lookup(
    rawQuery: string,
    languageId: SupportedVocabLanguageId,
    direction: 'auto' | 'to-target' | 'to-english' = 'auto'
  ): Promise<OnlineLookupResult> {
    const query = rawQuery.trim().slice(0, 120);
    const cacheKey = `${languageId}:${direction}:${query.toLowerCase()}`;
    const cached = lookupCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.result;
    }

    const pack = await readLocalPack(languageId);
    const qLower = query.toLowerCase();
    const localMatches = pack
      .filter(
        (item) =>
          item.word.toLowerCase().includes(qLower) ||
          item.meaningEn.toLowerCase().includes(qLower) ||
          item.meaningUr.toLowerCase().includes(qLower)
      )
      .slice(0, 8);

    const langMeta = LANGUAGE_INFO[languageId];
    const providersConsulted: string[] = [];
    const liveEntries: OnlineVocabEntry[] = [];
    let onlineUsed = false;
    let fallbackNotice: string | undefined;

    const treatAsTargetToEnglish =
      direction === 'to-english' ||
      (direction === 'auto' &&
        (isNonLatinTargetScript(query) ||
          localMatches.some((m) => m.word.toLowerCase() === qLower)));

    try {
      let targetWord = query;
      let meaningEn = '';
      let meaningUr = '';

      if (treatAsTargetToEnglish) {
        const [enRes, urRes, wiktRes] = await Promise.all([
          fetchMyMemoryRaw(query, langMeta.myMemoryCode, 'en', this.fetcher).catch(() => null),
          fetchMyMemoryRaw(query, langMeta.myMemoryCode, 'ur', this.fetcher).catch(() => null),
          fetchWiktionaryDefinition(query, langMeta.wiktionaryName, this.fetcher).catch(() => null),
        ]);
        if (enRes?.translated) {
          providersConsulted.push('MyMemory Translation (Public APIs)');
          meaningEn = enRes.translated;
          onlineUsed = true;
        }
        if (urRes?.translated) {
          meaningUr = urRes.translated;
        }
        if (wiktRes && wiktRes.definitions.length > 0) {
          providersConsulted.push('Wiktionary REST (Public APIs)');
          onlineUsed = true;
          if (!meaningEn) {
            meaningEn = wiktRes.definitions[0];
          }
        }
        const dictInfo = meaningEn
          ? await fetchFreeDictEnglish(meaningEn, this.fetcher).catch(() => null)
          : null;
        if (dictInfo) {
          providersConsulted.push('Free Dictionary API (Public APIs)');
        }

        if (onlineUsed && meaningEn) {
          liveEntries.push({
            id: `${languageId}-net-${Date.now().toString(36)}`,
            languageId,
            word: targetWord,
            meaningEn,
            meaningUr: meaningUr || meaningEn,
            pronunciation: targetWord,
            ipa: dictInfo?.ipa || '',
            audioUrl: dictInfo?.audioUrl,
            sourceProvider: 'Free Dictionary API + MyMemory (Public APIs)',
            partOfSpeech: wiktRes?.partOfSpeech || dictInfo?.partOfSpeech || 'Online Lookup',
            cefrLevel: 'B1',
            topic: 'Internet Dictionary',
            difficulty: 'Standard',
            similarityToEnglish: 'Low',
            frequencyRank: 2400,
            exampleSentence: wiktRes?.examples[0] || '',
            exampleTranslationEn: dictInfo?.example || wiktRes?.definitions[0] || '',
            exampleTranslationUr: '',
            synonyms: dictInfo?.synonyms || [],
            antonyms: dictInfo?.antonyms || [],
            relatedWords: [],
            commonMistakeEn: 'Fetched live from free public APIs list (github.com/public-apis/public-apis).',
            commonMistakeUr: 'پبلک APIs فہرست سے بغیر کسی API کلید کے حاصل شدہ لفظ۔',
          });
        }
      } else {
        const [targetRes, urRes, dictInfo] = await Promise.all([
          fetchMyMemoryRaw(query, 'en', langMeta.myMemoryCode, this.fetcher).catch(() => null),
          fetchMyMemoryRaw(query, 'en', 'ur', this.fetcher).catch(() => null),
          fetchFreeDictEnglish(query, this.fetcher).catch(() => null),
        ]);
        if (targetRes?.translated) {
          providersConsulted.push('MyMemory Translation (Public APIs)');
          targetWord = targetRes.translated;
          meaningEn = query;
          onlineUsed = true;
        }
        if (urRes?.translated) {
          meaningUr = urRes.translated;
        }
        if (dictInfo) {
          providersConsulted.push('Free Dictionary API (Public APIs)');
        }

        let wiktRes: WiktionaryExtract | null = null;
        if (onlineUsed && targetWord) {
          wiktRes = await fetchWiktionaryDefinition(
            targetWord,
            langMeta.wiktionaryName,
            this.fetcher
          ).catch(() => null);
          if (wiktRes) providersConsulted.push('Wiktionary REST (Public APIs)');
        }

        if (onlineUsed && targetWord) {
          liveEntries.push({
            id: `${languageId}-net-${Date.now().toString(36)}`,
            languageId,
            word: targetWord,
            meaningEn: meaningEn || query,
            meaningUr: meaningUr || query,
            pronunciation: targetWord,
            ipa: dictInfo?.ipa || '',
            audioUrl: dictInfo?.audioUrl,
            sourceProvider: 'Free Dictionary API + MyMemory (Public APIs)',
            partOfSpeech: wiktRes?.partOfSpeech || dictInfo?.partOfSpeech || 'Online Lookup',
            cefrLevel: 'B1',
            topic: 'Internet Dictionary',
            difficulty: 'Standard',
            similarityToEnglish: 'Low',
            frequencyRank: 2400,
            exampleSentence: wiktRes?.examples[0] || '',
            exampleTranslationEn: dictInfo?.example || wiktRes?.definitions[0] || '',
            exampleTranslationUr: '',
            synonyms: dictInfo?.synonyms || [],
            antonyms: dictInfo?.antonyms || [],
            relatedWords: [],
            commonMistakeEn: 'Fetched live from free public APIs list (github.com/public-apis/public-apis).',
            commonMistakeUr: 'پبلک APIs فہرست سے بغیر کسی API کلید کے حاصل شدہ لفظ۔',
          });
        }
      }
    } catch {
      fallbackNotice = 'Online dictionary request timed out; showing offline 2,300-word pack matches.';
    }

    if (!onlineUsed && !fallbackNotice) {
      fallbackNotice =
        'Public online dictionary is temporarily unavailable or offline. Showing offline 2,300-word dictionary matches.';
    }

    const result: OnlineLookupResult = {
      query,
      languageId,
      source: onlineUsed ? 'online-internet' : 'offline-local-fallback',
      onlineUsed,
      apiKeyRequired: false,
      providersConsulted: Array.from(new Set(providersConsulted)),
      fallbackNotice,
      liveEntries,
      localMatches,
    };

    if (lookupCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = lookupCache.keys().next().value;
      if (oldestKey) lookupCache.delete(oldestKey);
    }
    lookupCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, result });

    return result;
  }

  async translateSentence(
    sourceText: string,
    fromCode: string,
    toCode: string
  ): Promise<SentenceTranslationResult> {
    const normalizedFrom = fromCode === 'zh' ? 'zh-CN' : fromCode;
    const normalizedTo = toCode === 'zh' ? 'zh-CN' : toCode;
    const text = sourceText.trim().slice(0, 400);
    const cacheKey = `${normalizedFrom}:${normalizedTo}:${text.toLowerCase()}`;
    const cached = sentenceCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.result;
    }

    const raw = await fetchMyMemoryRaw(text, normalizedFrom, normalizedTo, this.fetcher).catch(() => ({
      translated: null,
      matchScore: 0,
      matches: [],
    }));

    const result: SentenceTranslationResult = {
      sourceText: text,
      fromLang: normalizedFrom,
      toLang: normalizedTo,
      translatedText: raw.translated || text,
      matchScore: raw.matchScore || (raw.translated ? 80 : 0),
      provider: 'MyMemory Translated API (Public APIs: Translation)',
      matches: raw.matches,
    };

    if (sentenceCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = sentenceCache.keys().next().value;
      if (oldestKey) sentenceCache.delete(oldestKey);
    }
    sentenceCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, result });
    return result;
  }

  async getLanguageCountries(languageId: SupportedVocabLanguageId): Promise<CountryCulturalInfo[]> {
    const cached = countryCache.get(languageId);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }

    const defaults = DEFAULT_COUNTRY_DATA[languageId] || [];
    const meta = LANGUAGE_INFO[languageId];

    try {
      const url = `https://restcountries.com/v3.1/lang/${meta.restCountriesCode}?fields=name,cca2,flag,capital,region,subregion,population,currencies,languages,flags`;
      const rawJson = await fetchTrustedJson(url, 'restcountries.com', 4500, undefined, this.fetcher);
      const parsed = restCountriesResponseSchema.safeParse(rawJson);

      if (parsed.success && parsed.data.length > 0) {
        const liveList: CountryCulturalInfo[] = parsed.data.slice(0, 8).map((c) => {
          const nativeNames = c.name?.nativeName ? Object.values(c.name.nativeName) : [];
          const nativeFirst = nativeNames[0]?.common || '';
          const currList = c.currencies
            ? Object.entries(c.currencies).map(([k, v]) => `${v.name || k} (${v.symbol || k})`)
            : [];
          const langList = c.languages ? Object.values(c.languages) : [];

          return {
            name: c.name?.common || 'Country',
            officialName: c.name?.official || c.name?.common || '',
            nativeName: nativeFirst,
            code: c.cca2 || '',
            flagEmoji: c.flag || '🌐',
            capital: c.capital?.[0] || 'Capital',
            region: c.region || 'Region',
            subregion: c.subregion || '',
            population: c.population || 0,
            currencies: currList,
            languages: langList,
            flagUrl: sanitizeSafeExternalMediaUrl(c.flags?.svg || c.flags?.png),
          };
        });

        countryCache.set(languageId, { expiresAt: Date.now() + CACHE_TTL_MS, data: liveList });
        return liveList;
      }
    } catch {
      // Fallback cleanly to built-in verified country records
    }

    countryCache.set(languageId, { expiresAt: Date.now() + CACHE_TTL_MS, data: defaults });
    return defaults;
  }

  getCatalog(): PublicApiCatalogItem[] {
    return [
      {
        id: 'free-dict',
        name: 'Free Dictionary API',
        category: 'Dictionaries & Lexicography',
        description: 'Complete word definitions, phonetic transcriptions, grammatical forms, synonyms, antonyms, and native human studio audio recordings.',
        auth: 'None (Free)',
        cors: 'Yes',
        https: 'Yes',
        githubReference: 'https://github.com/public-apis/public-apis#dictionaries',
        docsUrl: 'https://dictionaryapi.dev',
        sampleEndpoint: 'https://api.dictionaryapi.dev/api/v2/entries/en/academy',
        integratedFeatures: [
          'IPA phonetic guides',
          'Native studio human audio playback',
          'Definitions & usage examples',
          'Synonyms & antonyms',
        ],
      },
      {
        id: 'mymemory',
        name: 'MyMemory Translated API',
        category: 'Translation & Memory Pairs',
        description: "The world's largest collaborative translation memory with human and neural translation pairs across 100+ global languages, including English and Urdu.",
        auth: 'None (Free)',
        cors: 'Yes',
        https: 'Yes',
        githubReference: 'https://github.com/public-apis/public-apis#translation',
        docsUrl: 'https://mymemory.translated.net/doc/spec.php',
        sampleEndpoint: 'https://api.mymemory.translated.net/get?q=welcome&langpair=en|ar',
        integratedFeatures: [
          'Bidirectional sentence & phrase translation',
          'Urdu and target language alignment',
          'Match confidence score percentages',
          'Community-submitted alternate translations',
        ],
      },
      {
        id: 'wiktionary',
        name: 'Wiktionary REST API',
        category: 'Open Knowledge & Lexical Data',
        description: 'Collaborative multilingual dictionary and morphological database by the Wikimedia Foundation with etymology and grammatical categories.',
        auth: 'None (Free)',
        cors: 'Yes',
        https: 'Yes',
        githubReference: 'https://github.com/public-apis/public-apis#dictionaries',
        docsUrl: 'https://en.wiktionary.org/api/rest_v1/',
        sampleEndpoint: 'https://en.wiktionary.org/api/rest_v1/page/definition/study',
        integratedFeatures: [
          'Multi-language lexical classification',
          'Structured parts of speech',
          'Literary context examples',
        ],
      },
      {
        id: 'rest-countries',
        name: 'REST Countries Public API',
        category: 'Open Geodata & Cultural Immersion',
        description: 'Comprehensive country dataset providing sovereign flags, native language names, capitals, populations, currencies, and official spoken languages.',
        auth: 'None (Free)',
        cors: 'Yes',
        https: 'Yes',
        githubReference: 'https://github.com/public-apis/public-apis#geocoding',
        docsUrl: 'https://restcountries.com',
        sampleEndpoint: 'https://restcountries.com/v3.1/lang/ara',
        integratedFeatures: [
          'Target language country map and flags',
          'Native script official country names',
          'Capital cities and population counts',
          'Currencies used in target language regions',
        ],
      },
    ];
  }

  async pingProvider(
    id: string
  ): Promise<{ ok: boolean; latencyMs: number; status: number; message: string }> {
    const start = Date.now();
    try {
      let pingUrl = 'https://api.dictionaryapi.dev/api/v2/entries/en/hello';
      if (id === 'mymemory') {
        pingUrl = 'https://api.mymemory.translated.net/get?q=hi&langpair=en|es';
      } else if (id === 'wiktionary') {
        pingUrl = 'https://en.wiktionary.org/api/rest_v1/page/definition/book';
      } else if (id === 'rest-countries') {
        pingUrl = 'https://restcountries.com/v3.1/name/germany?fields=name';
      }

      const resp = await this.fetcher(
        pingUrl,
        {
          headers: { 'User-Agent': 'LinguaMasterAcademy/4.0.1 (ping-check)' },
        },
        {
          allowHttp: false,
          allowedHostSuffixes: TRUSTED_PUBLIC_API_HOSTS,
          timeoutMs: 4000,
        }
      );
      const latencyMs = Date.now() - start;
      return {
        ok: resp.ok,
        status: resp.status,
        latencyMs,
        message: resp.ok ? 'Connected (Keyless Public API)' : `HTTP status ${resp.status}`,
      };
    } catch {
      return {
        ok: false,
        status: 0,
        latencyMs: Date.now() - start,
        message: 'Network timed out or blocked by client environment.',
      };
    }
  }
}
