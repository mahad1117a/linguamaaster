import type { AlphabetCharacter, LanguageId } from '../types/academy';
import { EUROPEAN_ALPHABETS } from './alphabets_european';
import { GERMAN_ALPHABET } from './alphabets_german';
import {
  ARABIC_ALPHABET,
  CHINESE_ALPHABET,
  JAPANESE_ALPHABET,
  KOREAN_ALPHABET,
  RUSSIAN_ALPHABET,
} from './alphabets_world';

export const ALPHABET_DATA: Record<LanguageId, AlphabetCharacter[]> = {
  de: GERMAN_ALPHABET,
  fr: EUROPEAN_ALPHABETS.fr,
  ar: ARABIC_ALPHABET,
  es: EUROPEAN_ALPHABETS.es,
  it: EUROPEAN_ALPHABETS.it,
  pt: EUROPEAN_ALPHABETS.pt,
  nl: EUROPEAN_ALPHABETS.nl,
  tr: EUROPEAN_ALPHABETS.tr,
  ja: JAPANESE_ALPHABET,
  ko: KOREAN_ALPHABET,
  ru: RUSSIAN_ALPHABET,
  zh: CHINESE_ALPHABET,
  sv: EUROPEAN_ALPHABETS.sv,
  no: EUROPEAN_ALPHABETS.no,
  pl: EUROPEAN_ALPHABETS.pl,
};
