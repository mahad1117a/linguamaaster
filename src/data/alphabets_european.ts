import type { AlphabetCharacter } from '../types/academy';

interface LetterSeed {
  char: string;
  up?: string;
  lo?: string;
  name: string;
  pron: string;
  ipa: string;
  cat: string;
  exEn: string;
  exUr: string;
  mouthEn?: string;
  mouthUr?: string;
  mistakeEn?: string;
  mistakeUr?: string;
  exW: string;
  audioText?: string;
  letterAudioText?: string;
  meanEn: string;
  meanUr: string;
}

function buildEntries(lang: string, seeds: LetterSeed[]): AlphabetCharacter[] {
  return seeds.map((s, idx) => ({
    id: `${lang}-${idx + 1}-${s.up ?? s.char.replace(/\s+/g, '')}`,
    char: s.char,
    uppercase: s.up,
    lowercase: s.lo,
    name: s.name,
    pronunciation: s.pron,
    ipa: s.ipa,
    category: s.cat,
    explanationEn: s.exEn,
    explanationUr: s.exUr,
    mouthGuideEn: s.mouthEn ?? `Pronounce "${s.name}" cleanly with natural native articulation.`,
    mouthGuideUr: s.mouthUr ?? `مقامی تلفظ کے مطابق "${s.name}" کو صاف اور واضح ادا کریں۔`,
    commonMistakeEn: s.mistakeEn ?? `Do not substitute plain English spelling rules for ${s.name}.`,
    commonMistakeUr: s.mistakeUr ?? `اس حرف پر انگریزی تلفظ کے اصول لاگو نہ کریں۔`,
    exampleWord: s.exW,
    audioText: s.audioText ?? s.exW,
    letterAudioText: s.letterAudioText ?? (s.lo ?? s.exW),
    exampleMeaningEn: s.meanEn,
    exampleMeaningUr: s.meanUr,
  }));
}

// French: 26 base letters + É, È, Ê, À, Ç, OU, OI, ON/AN (34 entries)
const FRENCH_SEEDS: LetterSeed[] = [
  { char: 'A a', up: 'A', lo: 'a', name: 'A', pron: 'ah', ipa: '/a/', cat: 'Base Alphabet', exEn: 'Open bright "ah" as in "chat".', exUr: 'کھلی اور صاف "آ" کی آواز۔', exW: 'ami', meanEn: 'Friend', meanUr: 'دوست' },
  { char: 'B b', up: 'B', lo: 'b', name: 'Bé', pron: 'b', ipa: '/b/', cat: 'Base Alphabet', exEn: 'Crisp "b" as in "bonjour".', exUr: 'صاف "ب" کی آواز۔', exW: 'bonjour', meanEn: 'Hello', meanUr: 'سلام' },
  { char: 'C c', up: 'C', lo: 'c', name: 'Cé', pron: 's (e/i/y) / k (a/o/u)', ipa: '/s/ · /k/', cat: 'Base Alphabet', exEn: 'Soft "s" before e/i/y (merci); hard "k" before a/o/u (café).', exUr: 'e/i/y سے پہلے "س" اور a/o/u سے پہلے "ک"۔', exW: 'merci', meanEn: 'Thank you', meanUr: 'شکریہ' },
  { char: 'D d', up: 'D', lo: 'd', name: 'Dé', pron: 'd (silent at end)', ipa: '/d/', cat: 'Base Alphabet', exEn: 'Soft dental "d"; silent at the end of most words (grand, froid).', exUr: 'نرم دندانی "د"؛ عموماً لفظ کے آخر میں خاموش۔', exW: 'deux', meanEn: 'Two', meanUr: 'دو' },
  { char: 'E e', up: 'E', lo: 'e', name: 'E', pron: 'uh / silent at end', ipa: '/ə/', cat: 'Base Alphabet', exEn: 'Soft rounded "uh" in "le/je", and usually silent at the end of words (table, porte).', exUr: 'لفظ کے درمیان ہلکا "اَ/او" اور آخر میں عموماً خاموش۔', exW: 'petit', meanEn: 'Small', meanUr: 'چھوٹا' },
  { char: 'F f', up: 'F', lo: 'f', name: 'Eff', pron: 'f', ipa: '/f/', cat: 'Base Alphabet', exEn: 'Clean "f"; stays pronounced at ends of words like "neuf".', exUr: 'صاف "ف" کی آواز۔', exW: 'famille', meanEn: 'Family', meanUr: 'خاندان' },
  { char: 'G g', up: 'G', lo: 'g', name: 'Gé', pron: 'zh (e/i/y) / g (a/o/u)', ipa: '/ʒ/ · /ɡ/', cat: 'Base Alphabet', exEn: 'Soft "zh" before e/i/y (manger, girafe); hard "g" before a/o/u (gare).', exUr: 'e/i/y سے پہلے "ژ" اور a/o/u سے پہلے سخت "گ"۔', exW: 'garçon', meanEn: 'Boy / Waiter', meanUr: 'لڑکا' },
  { char: 'H h', up: 'H', lo: 'h', name: 'Hache', pron: 'always silent', ipa: '/∅/', cat: 'Base Alphabet', exEn: 'French H is NEVER pronounced! (hôtel = oh-tel, heure = eur).', exUr: 'فرانسیسی میں H ہمیشہ خاموش رہتا ہے اور بولا نہیں جاتا۔', exW: 'hôtel', meanEn: 'Hotel', meanUr: 'ہوٹل' },
  { char: 'I i', up: 'I', lo: 'i', name: 'I', pron: 'ee', ipa: '/i/', cat: 'Base Alphabet', exEn: 'Always bright "ee" as in "ski".', exUr: 'ہمیشہ صاف "ای" کی آواز دیتا ہے۔', exW: 'livre', meanEn: 'Book', meanUr: 'کتاب' },
  { char: 'J j', up: 'J', lo: 'j', name: 'Ji', pron: 'zh (measure)', ipa: '/ʒ/', cat: 'Base Alphabet', exEn: 'Soft "zh" as in "measure" (je, jour), never English "j".', exUr: 'نرم "ژ" (measure میں s جیسا)۔', exW: 'jour', meanEn: 'Day', meanUr: 'دن' },
  { char: 'K k', up: 'K', lo: 'k', name: 'Ka', pron: 'k', ipa: '/k/', cat: 'Base Alphabet', exEn: 'Crisp unaspirated "k" in loanwords.', exUr: 'صاف "ک" کی آواز۔', exW: 'kilo', meanEn: 'Kilogram', meanUr: 'کلوگرام' },
  { char: 'L l', up: 'L', lo: 'l', name: 'Elle', pron: 'light l (y after i)', ipa: '/l/ · /j/', cat: 'Base Alphabet', exEn: 'Light front "l"; "-ille" often glides to "y" (famille = fameey).', exUr: 'ہلکا "ل"؛ "-ille" میں "ی" کی آواز۔', exW: 'lune', meanEn: 'Moon', meanUr: 'چاند' },
  { char: 'M m', up: 'M', lo: 'm', name: 'Emme', pron: 'm (or nasalizes vowel)', ipa: '/m/', cat: 'Base Alphabet', exEn: 'Clean "m" before vowels; nasalizes the preceding vowel before consonants/end (nom).', exUr: 'مصوتے سے پہلے "م"؛ آخر میں پچھلے مصوتے کو غنہ بناتا ہے۔', exW: 'maison', meanEn: 'House', meanUr: 'گھر' },
  { char: 'N n', up: 'N', lo: 'n', name: 'Enne', pron: 'n (or nasalizes vowel)', ipa: '/n/', cat: 'Base Alphabet', exEn: 'Clean "n" before vowels; triggers nasal vowels (an, en, in, on) at syllable ends.', exUr: 'مصوتے سے پہلے "ن"؛ ورنہ ناک سے غنہ آواز پیدا کرتا ہے۔', exW: 'nuit', meanEn: 'Night', meanUr: 'رات' },
  { char: 'O o', up: 'O', lo: 'o', name: 'O', pron: 'pure oh / open aw', ipa: '/o/ · /ɔ/', cat: 'Base Alphabet', exEn: 'Pure rounded "o" without "w" offglide.', exUr: 'خالص گول "او" کی آواز۔', exW: 'orange', meanEn: 'Orange', meanUr: 'نارنگی' },
  { char: 'P p', up: 'P', lo: 'p', name: 'Pé', pron: 'p (usually silent at end)', ipa: '/p/', cat: 'Base Alphabet', exEn: 'Crisp "p"; silent at word end in words like "trop" or "beaucoup".', exUr: 'صاف "پ"؛ لفظ کے آخر میں عموماً خاموش۔', exW: 'pain', meanEn: 'Bread', meanUr: 'روٹی' },
  { char: 'Q q', up: 'Q', lo: 'q', name: 'Ku', pron: 'k (qu = k)', ipa: '/k/', cat: 'Base Alphabet', exEn: 'QU almost always sounds like plain "k" (qui = kee, quatre = katr) — NEVER "kw".', exUr: 'QU عموماً صرف "ک" بولا جاتا ہے، U خاموش رہتا ہے۔', exW: 'question', meanEn: 'Question', meanUr: 'سوال' },
  { char: 'R r', up: 'R', lo: 'r', name: 'Erre', pron: 'soft throat r', ipa: '/ʁ/', cat: 'Base Alphabet', exEn: 'Produced gently at the back of the throat (similar to soft Urdu غ). Usually silent in "-er" verb endings (parler).', exUr: 'حلق کے پچھلے حصے سے ہلکی آواز؛ "-er" فعل کے آخر میں خاموش۔', exW: 'rouge', meanEn: 'Red', meanUr: 'سرخ' },
  { char: 'S s', up: 'S', lo: 's', name: 'Esse', pron: 's / z (between vowels) / silent end', ipa: '/s/ · /z/', cat: 'Base Alphabet', exEn: 'Sharp "s", buzzing "z" between two vowels (maison), silent at word end (les, chats).', exUr: 'شروع میں "س"، دو مصوتوں کے درمیان "ز"، اور آخر میں عموماً خاموش۔', exW: 'soleil', meanEn: 'Sun', meanUr: 'سورج' },
  { char: 'T t', up: 'T', lo: 't', name: 'Té', pron: 't (silent at end)', ipa: '/t/', cat: 'Base Alphabet', exEn: 'Crisp dental "t"; usually silent at the end (petit, chat) unless linked in liaison.', exUr: 'صاف دندانی "ت"؛ عموماً لفظ کے آخر میں خاموش۔', exW: 'table', meanEn: 'Table', meanUr: 'میز' },
  { char: 'U u', up: 'U', lo: 'u', name: 'U', pron: 'rounded ee', ipa: '/y/', cat: 'Base Alphabet', exEn: 'Say "ee" while rounding lips tightly like "oo" (tu vs tout).', exUr: 'زبان سے "ای" اور گول ہونٹوں کے ساتھ ادا ہونے والا مصوتہ۔', exW: 'rue', meanEn: 'Street', meanUr: 'گلی' },
  { char: 'V v', up: 'V', lo: 'v', name: 'Vé', pron: 'v', ipa: '/v/', cat: 'Base Alphabet', exEn: 'Voiced "v" with upper teeth touching lower lip.', exUr: 'صاف "و/وی" کی آواز۔', exW: 'ville', meanEn: 'City', meanUr: 'شہر' },
  { char: 'W w', up: 'W', lo: 'w', name: 'Double vé', pron: 'v / w (loanwords)', ipa: '/v/ · /w/', cat: 'Base Alphabet', exEn: 'Used in loanwords ("wagon" = vagon, "weekend" = wikend).', exUr: 'بیرونی الفاظ میں "و" یا "وی" کی آواز۔', exW: 'wagon', meanEn: 'Train car', meanUr: 'ریل کا ڈبہ' },
  { char: 'X x', up: 'X', lo: 'x', name: 'Iks', pron: 'ks / gz / silent end', ipa: '/ks/ · /ɡz/', cat: 'Base Alphabet', exEn: '"ks" in taxi, "gz" in exemple, silent at plural ends (deux, chevaux).', exUr: 'taxi میں "کس"، exemple میں "گز"، اور آخر میں خاموش۔', exW: 'exemple', meanEn: 'Example', meanUr: 'مثال' },
  { char: 'Y y', up: 'Y', lo: 'y', name: 'I grec', pron: 'ee / y', ipa: '/i/ · /j/', cat: 'Base Alphabet', exEn: 'Sounds like "ee" as a vowel (stylo); means "there" as a pronoun.', exUr: '"ای" یا "ی" کی آواز دیتا ہے۔', exW: 'yeux', meanEn: 'Eyes', meanUr: 'آنکھیں' },
  { char: 'Z z', up: 'Z', lo: 'z', name: 'Zède', pron: 'z (silent end)', ipa: '/z/', cat: 'Base Alphabet', exEn: 'Buzzing "z" at start (zéro); silent at end of "-ez" verbs (parlez).', exUr: 'شروع میں "ز" اور "-ez" کے آخر میں خاموش۔', exW: 'zéro', meanEn: 'Zero', meanUr: 'صفر' },
  { char: 'É é', up: 'É', lo: 'é', name: 'E accent aigu', pron: 'ay (clean)', ipa: '/e/', cat: 'French Accents', exEn: 'Crisp closed "ay" sound; always pronounced even at word end (café, été).', exUr: 'بند اور صاف "اے"؛ لفظ کے آخر میں بھی واضح پڑھا جاتا ہے۔', exW: 'café', meanEn: 'Coffee', meanUr: 'کافی' },
  { char: 'È / Ê', up: 'È', lo: 'è', name: 'E accent grave / circonflexe', pron: 'eh (bed)', ipa: '/ɛ/', cat: 'French Accents', exEn: 'Open "eh" sound as in "bed" (père, fenêtre).', exUr: 'کھلی "اے" کی آواز جیسے "bed" میں۔', exW: 'mère', meanEn: 'Mother', meanUr: 'ماں' },
  { char: 'Ç ç', up: 'Ç', lo: 'ç', name: 'C cédille', pron: 'soft s', ipa: '/s/', cat: 'French Accents', exEn: 'Softens hard "c" before a/o/u into clean "s" (français, garçon).', exUr: 'a/o/u سے پہلے C کو نرم "س" بنا دیتا ہے۔', exW: 'français', meanEn: 'French', meanUr: 'فرانسیسی' },
  { char: 'OU / OI', name: 'Digraphs OU & OI', pron: 'oo / wa', ipa: '/u/ · /wa/', cat: 'French Phonetics', exEn: '"ou" sounds like "oo" (bonjour); "oi" sounds like "wa" (moi, bonsoir).', exUr: 'ou کی آواز "اُو" اور oi کی آواز "وا" ہوتی ہے (مثال: bonsoir)۔', exW: 'bonsoir', letterAudioText: 'ou, oi', meanEn: 'Good evening', meanUr: 'شام بخیر' },
  { char: 'ON / AN', name: 'Nasal Vowels', pron: 'nasal oh / nasal ah', ipa: '/ɔ̃/ · /ɑ̃/', cat: 'French Phonetics', exEn: 'Resonate through nose WITHOUT closing tongue for final "n" (bon, france).', exUr: 'آواز کو ناک سے غنہ کے ساتھ نکالیں، آخر میں "ن" الگ نہ بولیں۔', exW: 'bonjour', letterAudioText: 'on, an', meanEn: 'Hello / Good day', meanUr: 'سلام' },
];

function makeStandardLatinSeeds(
  letters: string[],
  examples: Record<string, [string, string, string]>,
  overrides: Record<string, Partial<LetterSeed>>
): LetterSeed[] {
  return letters.map((ch) => {
    const up = ch.toUpperCase();
    const lo = ch.toLowerCase();
    const [exW, meanEn, meanUr] = examples[up] ?? [lo, up, up];
    const custom = overrides[up] ?? {};
    return {
      char: `${up} ${lo}`,
      up,
      lo,
      name: custom.name ?? up,
      pron: custom.pron ?? lo,
      ipa: custom.ipa ?? `/${lo}/`,
      cat: custom.cat ?? 'Full Alphabet',
      exEn: custom.exEn ?? `Standard letter "${up}" used cleanly in words like "${exW}".`,
      exUr: custom.exUr ?? `اس زبان کا بنیادی حرف "${up}"، مثال: ${exW} (${meanUr})۔`,
      mouthEn: custom.mouthEn,
      mouthUr: custom.mouthUr,
      mistakeEn: custom.mistakeEn,
      mistakeUr: custom.mistakeUr,
      exW,
      audioText: custom.audioText ?? exW,
      letterAudioText: custom.letterAudioText ?? lo,
      meanEn,
      meanUr,
    };
  });
}

// Spanish 27 letters + Ñ + RR/LL
const ES_LETTERS = 'A B C D E F G H I J K L M N Ñ O P Q R S T U V W X Y Z'.split(' ');
const ES_EXAMPLES: Record<string, [string, string, string]> = {
  A: ['agua', 'Water', 'پانی'], B: ['bueno', 'Good', 'اچھا'], C: ['casa', 'House', 'گھر'],
  D: ['día', 'Day', 'دن'], E: ['escuela', 'School', 'اسکول'], F: ['familia', 'Family', 'خاندان'],
  G: ['gato', 'Cat', 'بلی'], H: ['hola', 'Hello', 'سلام'], I: ['isla', 'Island', 'جزیرہ'],
  J: ['jueves', 'Thursday', 'جمعرات'], K: ['kilo', 'Kilo', 'کلو'], L: ['libro', 'Book', 'کتاب'],
  M: ['mañana', 'Morning/Tomorrow', 'صبح / کل'], N: ['noche', 'Night', 'رات'],
  Ñ: ['español', 'Spanish', 'ہسپانوی'], O: ['ojo', 'Eye', 'آنکھ'], P: ['pan', 'Bread', 'روٹی'],
  Q: ['queso', 'Cheese', 'پنیر'], R: ['rojo', 'Red', 'سرخ'], S: ['sol', 'Sun', 'سورج'],
  T: ['tiempo', 'Time/Weather', 'وقت / موسم'], U: ['uno', 'One', 'ایک'],
  V: ['vida', 'Life', 'زندگی'], W: ['web', 'Web', 'ویب'], X: ['examen', 'Exam', 'امتحان'],
  Y: ['yo', 'I', 'میں'], Z: ['zapato', 'Shoe', 'جوتا'],
};
const ES_OVERRIDES: Record<string, Partial<LetterSeed>> = {
  C: { pron: 'k / th-s', ipa: '/k/ · /θ~s/', cat: 'Key Consonants', exEn: 'Soft "th/s" before e/i (ciudad), hard "k" before a/o/u (casa).', exUr: 'e/i سے پہلے نرم س/ث، اور a/o/u سے پہلے سخت "ک"۔' },
  G: { pron: 'g / kh', ipa: '/ɡ/ · /x/', cat: 'Key Consonants', exEn: 'Hard "g" before a/o/u (gato); throaty "kh" before e/i (gente).', exUr: 'a/o/u سے پہلے "گ" اور e/i سے پہلے "خ"۔' },
  H: { name: 'Hache', pron: 'silent', ipa: '/∅/', cat: 'Silent Letters', exEn: 'Always completely silent in Spanish ("hola" = oh-la)!', exUr: 'ہسپانوی میں H ہمیشہ خاموش رہتا ہے (hola = اولا)۔' },
  J: { name: 'Jota', pron: 'kh (Urdu خ)', ipa: '/x/', cat: 'Key Consonants', exEn: 'Throaty "kh" sound (Urdu خ), never English "j" (jueves, jamón).', exUr: 'اردو "خ" کی طرح حلق سے بولا جاتا ہے، انگریزی J نہیں۔' },
  Ñ: { name: 'Eñe', pron: 'ny (canyon)', ipa: '/ɲ/', cat: 'Distinctive Letters', exEn: 'Official 15th letter of Spanish sounding like "ny" in "canyon" (España, mañana).', exUr: 'ہسپانوی کا مستقل حرف جس کی آواز "نی" (canyon میں ny) جیسی ہے۔' },
  Q: { name: 'Cu', pron: 'k (qu+e/i)', ipa: '/k/', cat: 'Key Consonants', exEn: '"que" = keh, "qui" = kee — the U inside QU is always silent!', exUr: 'QUE/QUI میں U خاموش رہتا ہے اور صرف "ک" بولا جاتا ہے۔' },
  V: { name: 'Uve', pron: 'soft b/v', ipa: '/b ~ β/', cat: 'Key Consonants', exEn: 'In Spanish, V and B share the exact same bilabial /b/ sound!', exUr: 'ہسپانوی میں V اور B کی آواز تقریباً ایک جیسی "ب" ہوتی ہے۔' },
  Z: { name: 'Zeta', pron: 'th (Spain) / s (Latin Am.)', ipa: '/θ/ · /s/', cat: 'Key Consonants', exEn: 'Voiceless "th" (Spain) or crisp "s" (Latin America), never buzzing "z".', exUr: 'ہسپانیہ میں "ث" اور لاطینی امریکہ میں "س" پڑھا جاتا ہے۔' },
};
const SPANISH_SEEDS: LetterSeed[] = [
  ...makeStandardLatinSeeds(ES_LETTERS, ES_EXAMPLES, ES_OVERRIDES),
  { char: 'RR rr', name: 'Erre doble', pron: 'strong rolled r', ipa: '/r/', cat: 'Digraphs', exEn: 'Strong trilled "rr" between vowels (perro = dog vs pero = but).', exUr: 'دو مصوتوں کے درمیان مضبوط لرزتی ہوئی "ر" کی آواز۔', exW: 'perro', letterAudioText: 'erre doble', meanEn: 'Dog', meanUr: 'کتا' },
  { char: 'LL ll', name: 'Elle (doble ele)', pron: 'y / zh', ipa: '/ʝ/', cat: 'Digraphs', exEn: 'Sounds like "y" in "yes" (llamo, calle), never English "L".', exUr: 'دوہرا LL ہمیشہ "ی" (yes) کی آواز دیتا ہے، "ل" نہیں۔', exW: 'calle', letterAudioText: 'elle', meanEn: 'Street', meanUr: 'سڑک' },
];

// Italian 21 native + 5 loan letters + 5 clusters (31 entries)
const IT_LETTERS = 'A B C D E F G H I L M N O P Q R S T U V Z'.split(' ');
const IT_EXAMPLES: Record<string, [string, string, string]> = {
  A: ['amore', 'Love', 'محبت'], B: ['buono', 'Good', 'اچھا'], C: ['ciao', 'Hello/Bye', 'سلام'],
  D: ['donna', 'Woman', 'عورت'], E: ['espresso', 'Espresso', 'ایسپریسو'], F: ['famiglia', 'Family', 'خاندان'],
  G: ['giorno', 'Day', 'دن'], H: ['hotel', 'Hotel', 'ہوٹل'], I: ['Italia', 'Italy', 'اٹلی'],
  L: ['libro', 'Book', 'کتاب'], M: ['mare', 'Sea', 'سمندر'], N: ['notte', 'Night', 'رات'],
  O: ['ora', 'Now/Hour', 'اب / گھنٹہ'], P: ['pane', 'Bread', 'روٹی'], Q: ['quattro', 'Four', 'چار'],
  R: ['rosso', 'Red', 'سرخ'], S: ['sole', 'Sun', 'سورج'], T: ['treno', 'Train', 'ٹرین'],
  U: ['uno', 'One', 'ایک'], V: ['vino', 'Drink/Grape', 'شربت'], Z: ['zero', 'Zero', 'صفر'],
};
const IT_OVERRIDES: Record<string, Partial<LetterSeed>> = {
  C: { pron: 'ch (e/i) / k (a/o/u)', ipa: '/tʃ/ · /k/', cat: 'Italian Sound Rules', exEn: 'Sounds like "ch" before e/i (ciao), hard "k" before a/o/u (casa) or with "h" (chi).', exUr: 'e/i سے پہلے "چ" (ciao) اور a/o/u یا ch میں "ک"۔' },
  G: { pron: 'j (e/i) / g (a/o/u)', ipa: '/dʒ/ · /ɡ/', cat: 'Italian Sound Rules', exEn: 'Soft "j" before e/i (gelato), hard "g" before a/o/u or "h" (spaghetti).', exUr: 'e/i سے پہلے "ج" (gelato) اور a/o/u سے پہلے "گ"۔' },
  H: { pron: 'always silent', ipa: '/∅/', cat: 'Silent Modifiers', exEn: 'Always silent; signals hard "k/g" after c/g (chi = kee, spaghetti).', exUr: 'ہمیشہ خاموش؛ صرف c/g کی آواز سخت کرنے کے لیے لگتا ہے۔' },
  Z: { pron: 'ts / dz', ipa: '/ts/ · /dz/', cat: 'Italian Sound Rules', exEn: 'Pronounced "ts" (pizza = peet-sa) or "dz" (zero).', exUr: 'Pizza میں "تس" اور zero میں "دز" کی آواز دیتا ہے۔' },
};
const ITALIAN_SEEDS: LetterSeed[] = [
  ...makeStandardLatinSeeds(IT_LETTERS, IT_EXAMPLES, IT_OVERRIDES),
  { char: 'GLI gli', name: 'Trigrafo GLI', pron: 'lyee', ipa: '/ʎi/', cat: 'Italian Clusters', exEn: 'Palatal "lyee" (like "lli" in "million"), never hard "glee" (famiglia).', exUr: 'تالو سے نکلنے والی نرم "لی" کی آواز (مثال: famiglia)۔', exW: 'famiglia', letterAudioText: 'gli', meanEn: 'Family', meanUr: 'خاندان' },
  { char: 'GN gn', name: 'Digrafo GN', pron: 'ny (canyon)', ipa: '/ɲ/', cat: 'Italian Clusters', exEn: 'Sounds like Spanish ñ / "ny" in "canyon" (gnocchi, bagno).', exUr: 'ہسپانوی ñ کی طرح "نی" کی آواز (مثال: bagno)۔', exW: 'bagno', letterAudioText: 'gn', meanEn: 'Bathroom', meanUr: 'غسل خانہ' },
  { char: 'SC + e/i', name: 'SC Dolce', pron: 'sh (shoe)', ipa: '/ʃ/', cat: 'Italian Clusters', exEn: 'Before e/i, SC sounds like "sh" (pesce = peh-sheh); before h/a/o/u it is "sk" (scuola).', exUr: 'e/i سے پہلے "ش" (pesce) اور a/o/u سے پہلے "سک" (scuola)۔', exW: 'pesce', letterAudioText: 'sce, sci', meanEn: 'Fish', meanUr: 'مچھلی' },
  { char: 'J K W X Y', name: 'Foreign Letters', pron: 'loanword letters', ipa: '/j/ · /k/ · /v/', cat: 'Loanword Letters', exEn: 'Used only in international/foreign words (taxi, yogurt, kiwi, weekend, jeans).', exUr: 'یہ پانچ حروف صرف بیرونی الفاظ میں استعمال ہوتے ہیں۔', exW: 'taxi', letterAudioText: 'j, k, w, x, y', meanEn: 'Taxi', meanUr: 'ٹیکسی' },
];

// Turkish 29 official letters in exact order
const TR_LETTERS = 'A B C Ç D E F G Ğ H I İ J K L M N O Ö P R S Ş T U Ü V Y Z'.split(' ');
const TR_EXAMPLES: Record<string, [string, string, string]> = {
  A: ['araba', 'Car', 'گاڑی'], B: ['baba', 'Father', 'والد'], C: ['cami', 'Mosque', 'مسجد'],
  Ç: ['çay', 'Tea', 'چائے'], D: ['deniz', 'Sea', 'سمندر'], E: ['ev', 'House', 'گھر'],
  F: ['fiyat', 'Price', 'قیمت'], G: ['gün', 'Day', 'دن'], Ğ: ['dağ', 'Mountain', 'پہاڑ'],
  H: ['hava', 'Weather/Air', 'ہوا / موسم'], I: ['kapı', 'Door', 'دروازہ'], İ: ['isim', 'Name', 'نام'],
  J: ['jandarma', 'Police/Gendarme', 'پولیس'], K: ['kitap', 'Book', 'کتاب'], L: ['limon', 'Lemon', 'لیموں'],
  M: ['masa', 'Table', 'میز'], N: ['ne', 'What', 'کیا'], O: ['okul', 'School', 'اسکول'],
  Ö: ['öğrenci', 'Student', 'طالب علم'], P: ['para', 'Money', 'پیسہ'], R: ['renk', 'Color', 'رنگ'],
  S: ['su', 'Water', 'پانی'], Ş: ['şeker', 'Sugar', 'چینی'], T: ['tren', 'Train', 'ٹرین'],
  U: ['uçak', 'Airplane', 'ہوائی جہاز'], Ü: ['üzüm', 'Grape', 'انگور'], V: ['vakit', 'Time', 'وقت'],
  Y: ['yol', 'Road', 'سڑک / راستہ'], Z: ['zaman', 'Time', 'زمانہ / وقت'],
};
const TR_OVERRIDES: Record<string, Partial<LetterSeed>> = {
  C: { name: 'Ce', pron: 'j (jam)', ipa: '/dʒ/', cat: 'Turkish Key Consonants', exEn: 'In Turkish, plain C ALWAYS sounds like "j" in "jam" (cami = mosque)!', exUr: 'ترکی میں C ہمیشہ اردو "ج" کی آواز دیتا ہے (مثال: cami = مسجد)۔' },
  Ç: { up: 'Ç', lo: 'ç', name: 'Çe', pron: 'ch (church)', ipa: '/tʃ/', cat: 'Turkish Special Letters', exEn: 'C-cedilla ALWAYS sounds like "ch" in "church" (çay = tea)!', exUr: 'Ç ہمیشہ "چ" کی آواز دیتا ہے (مثال: çay = چائے)۔' },
  Ğ: { up: 'Ğ', lo: 'ğ', name: 'Yumuşak G', pron: 'silent lengthener', ipa: '/ː/', cat: 'Turkish Special Letters', exEn: 'Soft G is silent—smoothly lengthens the preceding vowel (dağ = daa).', exUr: 'نرم گ (Ğ) خود خاموش رہتا ہے اور پچھلے مصوتے کو لمبا کرتا ہے۔' },
  I: { up: 'I', lo: 'ı', name: 'Dotless I (I ı)', pron: 'uh (back unrounded)', ipa: '/ɯ/', cat: 'Turkish Special Letters', exEn: 'Dotless I/ı is a distinct back vowel—do NOT put a dot over lowercase ı!', exUr: 'بغیر نقطے کا ı ترکی کا الگ مصوتہ ہے، اسے نقطے والے i سے نہ ملائیں۔' },
  İ: { up: 'İ', lo: 'i', name: 'Dotted İ (İ i)', pron: 'ee', ipa: '/i/', cat: 'Turkish Special Letters', exEn: 'Dotted İ keeps its dot even in UPPERCASE! Sounds like crisp "ee".', exUr: 'نقطے والا İ بڑے حروف میں بھی نقطے کے ساتھ لکھا جاتا ہے اور "ای" بولتا ہے۔' },
  Ö: { up: 'Ö', lo: 'ö', name: 'Ö', pron: 'rounded eh', ipa: '/œ/', cat: 'Turkish Front Vowels', exEn: 'Say "eh" while rounding lips cleanly.', exUr: '"اے" کہتے ہوئے ہونٹ گول رکھیں۔' },
  Ş: { up: 'Ş', lo: 'ş', name: 'Şe', pron: 'sh (shoe)', ipa: '/ʃ/', cat: 'Turkish Special Letters', exEn: 'Always pronounced "sh" (Urdu ش), as in şeker / teşekkür!', exUr: 'ہمیشہ اردو "ش" کی آواز دیتا ہے (مثال: teşekkür)۔' },
  Ü: { up: 'Ü', lo: 'ü', name: 'Ü', pron: 'rounded ee', ipa: '/y/', cat: 'Turkish Front Vowels', exEn: 'Say "ee" while rounding lips tightly.', exUr: '"ای" بولتے ہوئے ہونٹ گول رکھیں۔' },
};

// Portuguese (26 + Ç + ÃO + LH/NH)
const PT_LETTERS = 'A B C D E F G H I J K L M N O P Q R S T U V W X Y Z'.split(' ');
const PT_EXAMPLES: Record<string, [string, string, string]> = {
  A: ['água', 'Water', 'پانی'], B: ['bom', 'Good', 'اچھا'], C: ['casa', 'House', 'گھر'],
  D: ['dia', 'Day', 'دن'], E: ['escola', 'School', 'اسکول'], F: ['falar', 'To speak', 'بولنا'],
  G: ['gato', 'Cat', 'بلی'], H: ['hora', 'Hour', 'گھنٹہ'], I: ['ilha', 'Island', 'جزیرہ'],
  J: ['janela', 'Window', 'کھڑکی'], K: ['kiwi', 'Kiwi', 'کیوی'], L: ['livro', 'Book', 'کتاب'],
  M: ['mãe', 'Mother', 'ماں'], N: ['não', 'No', 'نہیں'], O: ['obrigado', 'Thank you', 'شکریہ'],
  P: ['pão', 'Bread', 'روٹی'], Q: ['quatro', 'Four', 'چار'], R: ['rua', 'Street', 'گلی'],
  S: ['sol', 'Sun', 'سورج'], T: ['tempo', 'Time', 'وقت'], U: ['um', 'One', 'ایک'],
  V: ['vida', 'Life', 'زندگی'], W: ['web', 'Web', 'ویب'], X: ['xícara', 'Cup', 'پیالی'],
  Y: ['yoga', 'Yoga', 'یوگا'], Z: ['zero', 'Zero', 'صفر'],
};
const PT_OVERRIDES: Record<string, Partial<LetterSeed>> = {
  H: { pron: 'silent', ipa: '/∅/', cat: 'Silent Letters', exEn: 'Silent at start of words (hora = ora); modifies L/N in LH/NH.', exUr: 'ابتدا میں خاموش؛ LH اور NH میں آواز نرم کرتا ہے۔' },
  J: { pron: 'zh (measure)', ipa: '/ʒ/', cat: 'Consonants', exEn: 'Soft "zh" as in "measure" (janela, hoje).', exUr: 'نرم "ژ" کی آواز دیتا ہے۔' },
  R: { pron: 'h / rolled r', ipa: '/ʁ/ · /ɾ/', cat: 'Consonants', exEn: 'Strong throat "h/r" at start (rua) or double RR; light tapped "r" between vowels.', exUr: 'شروع میں گلے کی آواز اور درمیان میں ہلکی "ر"۔' },
  X: { pron: 'sh / z / ks', ipa: '/ʃ/ · /z/', cat: 'Consonants', exEn: 'Most commonly pronounced "sh" (xícara, baixo)!', exUr: 'اکثر الفاظ میں "ش" پڑھا جاتا ہے۔' },
};
const PORTUGUESE_SEEDS: LetterSeed[] = [
  ...makeStandardLatinSeeds(PT_LETTERS, PT_EXAMPLES, PT_OVERRIDES),
  { char: 'Ç ç', up: 'Ç', lo: 'ç', name: 'Cê-cedilha', pron: 'soft s', ipa: '/s/', cat: 'Accents & Digraphs', exEn: 'Always pronounced "s" before a/o/u (coração = heart).', exUr: 'a/o/u سے پہلے ہمیشہ صاف "س"۔', exW: 'coração', meanEn: 'Heart', meanUr: 'دل' },
  { char: 'ÃO ão', name: 'Ditongo Nasal ÃO', pron: 'nasal ow', ipa: '/ɐ̃w̃/', cat: 'Nasal Diphthongs', exEn: 'Signature Portuguese nasal diphthong heard in "não" (no) and "pão" (bread).', exUr: 'پرتگالی کی خاص ناک سے نکلنے والی غنہ آواز۔', exW: 'não', letterAudioText: 'ão', meanEn: 'No', meanUr: 'نہیں' },
  { char: 'LH / NH', name: 'Palatal LH & NH', pron: 'ly / ny', ipa: '/ʎ/ · /ɲ/', cat: 'Accents & Digraphs', exEn: '"lh" sounds like "lli" in million (trabalho); "nh" sounds like "ny" (amanhã).', exUr: 'lh کی آواز "لی" اور nh کی آواز "نی"۔', exW: 'amanhã', letterAudioText: 'lh, nh', meanEn: 'Tomorrow', meanUr: 'کل (آنے والا)' },
];

// Dutch (26 + IJ + UI + EU)
const NL_LETTERS = 'A B C D E F G H I J K L M N O P Q R S T U V W X Y Z'.split(' ');
const NL_EXAMPLES: Record<string, [string, string, string]> = {
  A: ['appel', 'Apple', 'سیب'], B: ['brood', 'Bread', 'روٹی'], C: ['centrum', 'Center', 'مرکز'],
  D: ['dag', 'Day/Hello', 'دن / سلام'], E: ['een', 'One/A', 'ایک'], F: ['fiets', 'Bicycle', 'سائیکل'],
  G: ['goed', 'Good', 'اچھا'], H: ['huis', 'House', 'گھر'], I: ['ik', 'I', 'میں'],
  J: ['ja', 'Yes', 'ہاں'], K: ['koffie', 'Coffee', 'کافی'], L: ['land', 'Country', 'ملک'],
  M: ['maan', 'Moon', 'چاند'], N: ['naam', 'Name', 'نام'], O: ['oog', 'Eye', 'آنکھ'],
  P: ['pen', 'Pen', 'قلم'], Q: ['quiz', 'Quiz', 'کوئز'], R: ['regen', 'Rain', 'بارش'],
  S: ['straat', 'Street', 'سڑک'], T: ['trein', 'Train', 'ٹرین'], U: ['uur', 'Hour', 'گھنٹہ'],
  V: ['vriend', 'Friend', 'دوست'], W: ['water', 'Water', 'پانی'], X: ['taxi', 'Taxi', 'ٹیکسی'],
  Y: ['yoga', 'Yoga', 'یوگا'], Z: ['zon', 'Sun', 'سورج'],
};
const NL_OVERRIDES: Record<string, Partial<LetterSeed>> = {
  G: { pron: 'guttural gh/kh', ipa: '/ɣ/ · /x/', cat: 'Dutch Key Sounds', exEn: 'Signature Dutch throaty "kh/gh" (goed, graag), similar to Urdu خ/غ!', exUr: 'ڈچ کا خاص حلق سے ادا ہونے والا حرف، اردو "خ/غ" جیسا۔' },
  J: { pron: 'y (yes)', ipa: '/j/', cat: 'Dutch Key Sounds', exEn: 'Always pronounced like English "Y" in "yes" (ja = yah).', exUr: 'ہمیشہ اردو "ی" (yes) کی آواز دیتا ہے۔' },
  V: { pron: 'v/f soft', ipa: '/v/', cat: 'Dutch Key Sounds', exEn: 'Lightly voiced "v" between English f and v.', exUr: 'ہلکی "و/ف" کی درمیانی آواز۔' },
  W: { pron: 'soft labiodental v/w', ipa: '/ʋ/', cat: 'Dutch Key Sounds', exEn: 'Upper teeth lightly touch lower lip smoothly (water).', exUr: 'اوپر کے دانت نچلے ہونٹ سے ہلکا چھو کر بولیں۔' },
};
const DUTCH_SEEDS: LetterSeed[] = [
  ...makeStandardLatinSeeds(NL_LETTERS, NL_EXAMPLES, NL_OVERRIDES),
  { char: 'IJ ij', name: 'Lange IJ', pron: 'ay / eye', ipa: '/ɛi/', cat: 'Dutch Digraphs', exEn: 'Treated as one letter (both I and J capitalize: IJssel). Pronounced like "ay/eye".', exUr: 'ڈچ میں IJ ایک واحد حرف شمار ہوتا ہے اور دونوں بڑے لکھے جاتے ہیں۔', exW: 'fijn', letterAudioText: 'ij', meanEn: 'Nice / Fine', meanUr: 'عمدہ' },
  { char: 'UI ui', name: 'Tweeklank UI', pron: 'ow-y (rounded)', ipa: '/œy/', cat: 'Dutch Digraphs', exEn: 'Unique Dutch diphthong in "huis" (house) and "buiten" (outside).', exUr: 'ڈچ کی منفرد آواز (مثال: huis = گھر)۔', exW: 'huis', letterAudioText: 'ui', meanEn: 'House', meanUr: 'گھر' },
  { char: 'EU eu', name: 'Klinker EU', pron: 'rounded eh/er', ipa: '/øː/', cat: 'Dutch Digraphs', exEn: 'Similar to German Ö (neus = nose, keuken = kitchen).', exUr: 'گول ہونٹوں کے ساتھ "اے" (جیسے جرمن Ö)۔', exW: 'neus', letterAudioText: 'eu', meanEn: 'Nose', meanUr: 'ناک' },
];

// Swedish 29 official + SJ
const SV_LETTERS = 'A B C D E F G H I J K L M N O P Q R S T U V W X Y Z Å Ä Ö'.split(' ');
const SV_EXAMPLES: Record<string, [string, string, string]> = {
  A: ['apa', 'Monkey', 'بندر'], B: ['bok', 'Book', 'کتاب'], C: ['cykel', 'Bicycle', 'سائیکل'],
  D: ['dag', 'Day', 'دن'], E: ['eld', 'Fire', 'آگ'], F: ['fisk', 'Fish', 'مچھلی'],
  G: ['gata', 'Street', 'سڑک'], H: ['hus', 'House', 'گھر'], I: ['is', 'Ice', 'برف'],
  J: ['ja', 'Yes', 'ہاں'], K: ['kaffe', 'Coffee', 'کافی'], L: ['ljus', 'Light', 'روشنی'],
  M: ['mjölk', 'Milk', 'دودھ'], N: ['natt', 'Night', 'رات'], O: ['ord', 'Word', 'لفظ'],
  P: ['pengar', 'Money', 'پیسہ'], Q: ['quiz', 'Quiz', 'کوئز'], R: ['regn', 'Rain', 'بارش'],
  S: ['sol', 'Sun', 'سورج'], T: ['tåg', 'Train', 'ٹرین'], U: ['ut', 'Out', 'باہر'],
  V: ['vatten', 'Water', 'پانی'], W: ['webb', 'Web', 'ویب'], X: ['sax', 'Scissors', 'قینچی'],
  Y: ['yrke', 'Profession', 'پیشہ'], Z: ['zoo', 'Zoo', 'چڑیا گھر'],
  Å: ['år', 'Year', 'سال'], Ä: ['äpple', 'Apple', 'سیب'], Ö: ['öga', 'Eye', 'آنکھ'],
};
const SV_OVERRIDES: Record<string, Partial<LetterSeed>> = {
  G: { pron: 'g / y (before e,i,y,ä,ö)', ipa: '/ɡ/ · /j/', cat: 'Swedish Sound Rules', exEn: 'Hard "g" before a/o/u/å; soft "y" before e/i/y/ä/ö!', exUr: 'a/o/u/å سے پہلے "گ" اور e/i/ä/ö سے پہلے "ی"۔' },
  K: { pron: 'k / sh (before e,i,y,ä,ö)', ipa: '/k/ · /ɕ/', cat: 'Swedish Sound Rules', exEn: 'Hard "k" before back vowels; soft "sh/ch" before front vowels (kärlek).', exUr: 'بنیادی مصوتوں سے پہلے "ک" اور اگلے مصوتوں سے پہلے نرم "ش"۔' },
  Å: { up: 'Å', lo: 'å', name: 'Å', pron: 'aw / oh', ipa: '/oː/', cat: 'Nordic Vowels', exEn: '27th letter placed after Z: rounded "o/aw" (år = year).', exUr: 'Z کے بعد آنے والا حرف؛ گول "او" کی آواز۔' },
  Ä: { up: 'Ä', lo: 'ä', name: 'Ä', pron: 'eh / air', ipa: '/ɛː/', cat: 'Nordic Vowels', exEn: 'Open "eh" sound (äpple = apple).', exUr: 'کھلی "اے" کی آواز۔' },
  Ö: { up: 'Ö', lo: 'ö', name: 'Ö', pron: 'rounded eh', ipa: '/øː/', cat: 'Nordic Vowels', exEn: 'Say "eh" with rounded lips (öga = eye).', exUr: 'ہونٹ گول کر کے "اے" بولیں۔' },
};

// Norwegian 29 official
const NO_LETTERS = 'A B C D E F G H I J K L M N O P Q R S T U V W X Y Z Æ Ø Å'.split(' ');
const NO_EXAMPLES: Record<string, [string, string, string]> = {
  A: ['avis', 'Newspaper', 'اخبار'], B: ['bok', 'Book', 'کتاب'], C: ['camping', 'Camping', 'کیمپنگ'],
  D: ['dag', 'Day', 'دن'], E: ['eple', 'Apple', 'سیب'], F: ['fisk', 'Fish', 'مچھلی'],
  G: ['gate', 'Street', 'سڑک'], H: ['hus', 'House', 'گھر'], I: ['is', 'Ice', 'برف'],
  J: ['ja', 'Yes', 'ہاں'], K: ['kaffe', 'Coffee', 'کافی'], L: ['land', 'Country', 'ملک'],
  M: ['melk', 'Milk', 'دودھ'], N: ['natt', 'Night', 'رات'], O: ['ord', 'Word', 'لفظ'],
  P: ['penger', 'Money', 'پیسہ'], Q: ['quiz', 'Quiz', 'کوئز'], R: ['regn', 'Rain', 'بارش'],
  S: ['sol', 'Sun', 'سورج'], T: ['tog', 'Train', 'ٹرین'], U: ['ute', 'Outside', 'باہر'],
  V: ['vann', 'Water', 'پانی'], W: ['wifi', 'Wi-Fi', 'وائی فائی'], X: ['xylofon', 'Xylophone', 'زائلوفون'],
  Y: ['yrke', 'Occupation', 'پیشہ'], Z: ['zebra', 'Zebra', 'زیبرا'],
  Æ: ['ære', 'Honor', 'عزت'], Ø: ['brød', 'Bread', 'روٹی'], Å: ['år', 'Year', 'سال'],
};
const NO_OVERRIDES: Record<string, Partial<LetterSeed>> = {
  Æ: { up: 'Æ', lo: 'æ', name: 'Æ', pron: 'a (cat / bad)', ipa: '/æː/', cat: 'Nordic Vowels', exEn: 'Open flat "a" as in English "cat/bad".', exUr: 'کھلی "اے/آ" کی آواز۔' },
  Ø: { up: 'Ø', lo: 'ø', name: 'Ø', pron: 'rounded eh', ipa: '/øː/', cat: 'Nordic Vowels', exEn: 'Equivalent to German Ö; say "eh" with rounded lips (brød = bread).', exUr: 'گول ہونٹوں کے ساتھ "اے" کی آواز۔' },
  Å: { up: 'Å', lo: 'å', name: 'Å', pron: 'aw / oh', ipa: '/oː/', cat: 'Nordic Vowels', exEn: 'Pure rounded "o/aw" (år = year, blå = blue).', exUr: 'خالص گول "او" کی آواز۔' },
  O: { pron: 'oo (closed)', ipa: '/uː/', cat: 'Norwegian Vowels', exEn: 'Norwegian O often sounds closer to "oo" while Å makes the "oh/aw" sound!', exUr: 'نارویجن میں O عموماً "اُو" کے قریب اور Å "او" کی آواز دیتا ہے۔' },
};

// Polish 32 official letters + key digraphs
const PL_LETTERS = 'A Ą B C Ć D E Ę F G H I J K L Ł M N Ń O Ó P R S Ś T U W Y Z Ź Ż'.split(' ');
const PL_EXAMPLES: Record<string, [string, string, string]> = {
  A: ['auto', 'Car', 'گاڑی'], Ą: ['mąż', 'Husband', 'شوہر'], B: ['brat', 'Brother', 'بھائی'],
  C: ['cena', 'Price', 'قیمت'], Ć: ['ćwiczenie', 'Exercise', 'مشق'], D: ['dom', 'House', 'گھر'],
  E: ['ekran', 'Screen', 'اسکرین'], Ę: ['dziękuję', 'Thank you', 'شکریہ'], F: ['fotel', 'Armchair', 'آرام کرسی'],
  G: ['gora', 'Mountain', 'پہاڑ'], H: ['herbata', 'Tea', 'چائے'], I: ['imię', 'First name', 'نام'],
  J: ['jabłko', 'Apple', 'سیب'], K: ['kawa', 'Coffee', 'کافی'], L: ['lato', 'Summer', 'گرمی'],
  Ł: ['miło', 'Nice', 'اچھا'], M: ['mama', 'Mom', 'اماں'], N: ['noc', 'Night', 'رات'],
  Ń: ['dzień', 'Day', 'دن'], O: ['oko', 'Eye', 'آنکھ'], Ó: ['stół', 'Table', 'میز'],
  P: ['praca', 'Work', 'کام'], R: ['ręka', 'Hand', 'ہاتھ'], S: ['słońce', 'Sun', 'سورج'],
  Ś: ['świat', 'World', 'دنیا'], T: ['tato', 'Dad', 'ابا'], U: ['ulica', 'Street', 'گلی'],
  W: ['woda', 'Water', 'پانی'], Y: ['syn', 'Son', 'بیٹا'], Z: ['zima', 'Winter', 'سردی'],
  Ź: ['źle', 'Badly', 'برا'], Ż: ['życie', 'Life', 'زندگی'],
};
const PL_OVERRIDES: Record<string, Partial<LetterSeed>> = {
  Ą: { up: 'Ą', lo: 'ą', name: 'Ą (Nasal O)', pron: 'nasal oh-w', ipa: '/ɔ̃/', cat: 'Polish Nasal Vowels', exEn: 'Nasal "on/om" vowel (never "a"!).', exUr: 'ناک سے ادا ہونے والی غنہ "اوں" کی آواز۔' },
  C: { pron: 'ts', ipa: '/ts/', cat: 'Polish Consonants', exEn: 'Always pronounced crisp "ts" as in "cats" (cena = tsena), never "k" or "s"!', exUr: 'ہمیشہ "تس" کی آواز دیتا ہے، "ک" یا "س" نہیں۔' },
  Ć: { up: 'Ć', lo: 'ć', name: 'Ć (Soft Ch)', pron: 'soft palatal ch', ipa: '/tɕ/', cat: 'Polish Soft Consonants', exEn: 'Very soft "ch" made with flat tongue against hard palate.', exUr: 'نرم اور ملائم "چ" کی آواز۔' },
  Ę: { up: 'Ę', lo: 'ę', name: 'Ę (Nasal E)', pron: 'nasal eh (clean e at word end)', ipa: '/ɛ̃/', cat: 'Polish Nasal Vowels', exEn: 'Nasal "en/em" inside words; relaxes nearly to clean "eh" at word end (dziękuję).', exUr: 'درمیان میں غنہ "اے" اور لفظ کے آخر میں تقریباً سادہ "اے"۔' },
  J: { pron: 'y (yes)', ipa: '/j/', cat: 'Polish Consonants', exEn: 'Always sounds like English "Y" (jabłko = yabu-ko).', exUr: 'ہمیشہ اردو "ی" (yes) کی آواز۔' },
  Ł: { up: 'Ł', lo: 'ł', name: 'Ł (Dark L -> W)', pron: 'w (water)', ipa: '/w/', cat: 'Polish Special Letters', exEn: 'Always pronounced like English "W" in "water", NOT like L!', exUr: 'انگریزی حرف W کی طرح "و" بولا جاتا ہے، "ل" نہیں۔' },
  Ó: { up: 'Ó', lo: 'ó', name: 'O kreskowane', pron: 'oo', ipa: '/u/', cat: 'Polish Special Letters', exEn: 'Identical in sound to Polish U ("oo" as in moon: stół = stoow).', exUr: 'بالکل U یعنی "اُو" کی آواز دیتا ہے۔' },
  Ś: { up: 'Ś', lo: 'ś', name: 'Ś (Soft Sh)', pron: 'soft sh', ipa: '/ɕ/', cat: 'Polish Soft Consonants', exEn: 'Very soft high-palate "sh" (świat).', exUr: 'نرم اور ہلکا "ش"۔' },
  W: { pron: 'v (vine)', ipa: '/v/', cat: 'Polish Consonants', exEn: 'Always pronounced like English "V" (woda = voda), never "w" (Ł makes W!).', exUr: 'ہمیشہ "و" (V) کی آواز دیتا ہے۔' },
  Ź: { up: 'Ź', lo: 'ź', name: 'Ź (Soft Zh)', pron: 'soft palatal zh', ipa: '/ʑ/', cat: 'Polish Soft Consonants', exEn: 'Very soft "zh" with tongue high.', exUr: 'نرم "ژ" کی آواز۔' },
  Ż: { up: 'Ż', lo: 'ż', name: 'Ż (Hard Zh)', pron: 'hard zh (measure)', ipa: '/ʐ/', cat: 'Polish Soft Consonants', exEn: 'Hard retroflex "zh" as in "measure" (życie). Matches digraph RZ.', exUr: 'بھاری "ژ" کی آواز۔' },
};
const POLISH_SEEDS: LetterSeed[] = [
  ...makeStandardLatinSeeds(PL_LETTERS, PL_EXAMPLES, PL_OVERRIDES),
  { char: 'SZ / CZ', name: 'Hard SZ & CZ', pron: 'hard sh / hard ch', ipa: '/ʂ/ · /tʂ/', cat: 'Polish Digraphs', exEn: 'Hard retroflex "sh" and "ch" — harder than soft Ś and Ć (szkoła, czas).', exUr: 'سخت "ش" اور "چ" کی آوازیں۔', exW: 'szkoła', letterAudioText: 'sz, cz', meanEn: 'School', meanUr: 'اسکول' },
  { char: 'RZ', name: 'Digraph RZ', pron: 'hard zh (same as Ż)', ipa: '/ʐ/ · /ʂ/', cat: 'Polish Digraphs', exEn: 'Pronounced identically to Ż ("zh", or "sh" after voiceless p/t/k: przepraszam).', exUr: 'اس کی آواز حرف Ż یعنی "ژ" جیسی ہوتی ہے۔', exW: 'rzeka', letterAudioText: 'rz', meanEn: 'River', meanUr: 'دریا' },
];

export const EUROPEAN_ALPHABETS = {
  fr: buildEntries('fr', FRENCH_SEEDS),
  es: buildEntries('es', SPANISH_SEEDS),
  it: buildEntries('it', ITALIAN_SEEDS),
  pt: buildEntries('pt', PORTUGUESE_SEEDS),
  nl: buildEntries('nl', DUTCH_SEEDS),
  tr: buildEntries('tr', makeStandardLatinSeeds(TR_LETTERS, TR_EXAMPLES, TR_OVERRIDES)),
  sv: buildEntries('sv', makeStandardLatinSeeds(SV_LETTERS, SV_EXAMPLES, SV_OVERRIDES)),
  no: buildEntries('no', makeStandardLatinSeeds(NO_LETTERS, NO_EXAMPLES, NO_OVERRIDES)),
  pl: buildEntries('pl', POLISH_SEEDS),
};
