import type {
  DialogueScenario,
  GrammarTopic,
  LanguageId,
  PracticeQuestion,
  ReadingPassage,
  SmartConnectionEntry,
  WritingPrompt,
} from '../types/academy';

export const EXPANDED_STARTER_CONNECTIONS: Partial<Record<LanguageId, SmartConnectionEntry[]>> = {
  es: [
    {
      id: 'sc-es-1',
      languageId: 'es',
      type: 'false-friend',
      targetWord: 'embarazada',
      englishAnchor: 'Embarrassed (False Friend!)',
      meaningEn: 'Pregnant (NOT embarrassed — use "avergonzado")',
      meaningUr: 'حاملہ (شرمندہ نہیں!)',
      pronunciation: 'em-bah-rah-sah-dah',
      ipa: '/embaɾaˈθaða/',
      wordType: 'Adjective',
      exampleSentence: 'Mi hermana está embarazada.',
      exampleTranslationEn: 'My sister is pregnant.',
      exampleTranslationUr: 'میری بہن امید سے ہے۔',
      relatedWords: ['avergonzado (embarrassed)'],
      differenceNoteEn: 'Famous Spanish false friend; use "tengo vergüenza" for embarrassed.',
      differenceNoteUr: 'شرمندہ ہونے کے لیے avergonzado استعمال کریں۔',
      memoryTipEn: 'Never say "Estoy embarazado" when you just feel shy!',
      memoryTipUr: 'شرمندگی ظاہر کرنے کے لیے یہ لفظ ہرگز نہ بولیں۔',
    },
  ],
  it: [
    {
      id: 'sc-it-1',
      languageId: 'it',
      type: 'cognate',
      targetWord: 'la musica / la famiglia',
      englishAnchor: 'Music / Family',
      meaningEn: 'Music / Family',
      meaningUr: 'موسیقی / خاندان',
      pronunciation: 'moo-zee-kah / fah-mee-lyah',
      ipa: '/ˈmuːzika/',
      wordType: 'Noun (Feminine)',
      exampleSentence: 'La mia famiglia ama la musica.',
      exampleTranslationEn: 'My family loves music.',
      exampleTranslationUr: 'میرا خاندان موسیقی پسند کرتا ہے۔',
      relatedWords: ['la stazione (station)', 'il problema (problem — masculine!)'],
      differenceNoteEn: 'Italian nouns ending in -a are usually feminine (except Greek loans like il problema).',
      differenceNoteUr: 'عام طور پر -a پر ختم ہونے والے اطالوی الفاظ مؤنث ہوتے ہیں۔',
      memoryTipEn: 'Think of musical terms like piano, tempo, soprano — all are pure Italian!',
      memoryTipUr: 'موسیقی کے اکثر عالمی الفاظ اطالوی زبان سے آئے ہیں۔',
    },
  ],
  pt: [
    {
      id: 'sc-pt-1',
      languageId: 'pt',
      type: 'similar-spelling',
      targetWord: 'nação / coração / informação',
      englishAnchor: '-tion Words (-ção)',
      meaningEn: 'Nation / Heart / Information',
      meaningUr: 'قوم / دل / معلومات',
      pronunciation: 'nah-sow / koh-rah-sow',
      ipa: '/nɐˈsɐ̃w̃/',
      wordType: 'Noun Pattern',
      exampleSentence: 'Esta informação é muito importante.',
      exampleTranslationEn: 'This information is very important.',
      exampleTranslationUr: 'یہ معلومات بہت اہم ہیں۔',
      relatedWords: ['estação (station)', 'lição (lesson)'],
      differenceNoteEn: 'Hundreds of English "-tion" nouns convert directly into Portuguese "-ção" (plural "-ções").',
      differenceNoteUr: 'انگریزی کے "-tion" الفاظ پرتگالی میں "-ção" بن جاتے ہیں۔',
      memoryTipEn: 'Replace English "-tion" with "-ção" (feminine) to unlock instant vocabulary!',
      memoryTipUr: '"-tion" کو "-ção" سے بدل کر سینکڑوں الفاظ یاد کریں۔',
    },
  ],
  ja: [
    {
      id: 'sc-ja-1',
      languageId: 'ja',
      type: 'loanword',
      targetWord: 'コーヒー / ホテル / タクシー',
      englishAnchor: 'Gairaigo (Katakana Loanwords)',
      meaningEn: 'Coffee / Hotel / Taxi',
      meaningUr: 'کافی / ہوٹل / ٹیکسی',
      pronunciation: 'kōhī / hoteru / takushī',
      ipa: '/koːçiː/',
      wordType: 'Loanword (Katakana)',
      exampleSentence: 'ホテルで コーヒーを のみます。',
      exampleTranslationEn: 'I drink coffee at the hotel.',
      exampleTranslationUr: 'میں ہوٹل میں کافی پیتا ہوں۔',
      relatedWords: ['レストラン (restaurant)', 'バス (bus)', 'スーパー (supermarket)'],
      differenceNoteEn: 'Sound out Katakana words into Japanese syllables ending cleanly in vowels or ん.',
      differenceNoteUr: 'کاتاکانا میں لکھے غیر ملکی الفاظ جاپانی صوتی نظام کے مطابق بولے جاتے ہیں۔',
      memoryTipEn: 'Whenever you see angular Katakana script, read it aloud as an international word!',
      memoryTipUr: 'کاتاکانا رسم الخط عموماً بیرونی یا عالمی الفاظ کی نشاندہی کرتا ہے۔',
    },
  ],
  ko: [
    {
      id: 'sc-ko-1',
      languageId: 'ko',
      type: 'loanword',
      targetWord: '버스 / 택시 / 커피 / 컴퓨터',
      englishAnchor: 'Konglish Loanwords',
      meaningEn: 'Bus / Taxi / Coffee / Computer',
      meaningUr: 'بس / ٹیکسی / کافی / کمپیوٹر',
      pronunciation: 'beo-seu / taek-si / keo-pi',
      ipa: '/pʌs͈ɯ/',
      wordType: 'Loanword',
      exampleSentence: '버스를 타고 학교에 가요.',
      exampleTranslationEn: 'I take the bus and go to school.',
      exampleTranslationUr: 'میں بس پر بیٹھ کر اسکول جاتا ہوں۔',
      relatedWords: ['호텔 (hotel)', '카메라 (camera)', '피자 (pizza)'],
      differenceNoteEn: 'English "f" maps to ㅍ (커피 = coffee), and "v" maps to ㅂ (비디오 = video).',
      differenceNoteUr: 'کوریائی میں F کی آواز ㅍ اور V کی آواز ㅂ میں بدل جاتی ہے۔',
      memoryTipEn: 'Practicing Hangul on English loanwords builds reading speed fast!',
      memoryTipUr: 'مانوس عالمی الفاظ کو ہنگول میں پڑھنے سے روانی جلدی آتی ہے۔',
    },
  ],
  ru: [
    {
      id: 'sc-ru-1',
      languageId: 'ru',
      type: 'cognate',
      targetWord: 'магазин / университет / паспорт',
      englishAnchor: 'Shop (False Friend) / University / Passport',
      meaningEn: 'Store/Shop (магазин is NOT a magazine!) / University / Passport',
      meaningUr: 'دکان / یونیورسٹی / پاسپورٹ',
      pronunciation: 'ma-ga-zeen / oo-nee-ver-see-tyet / pas-port',
      ipa: '/məɡɐˈzʲin/',
      wordType: 'International Nouns',
      exampleSentence: 'Мой паспорт в сумке.',
      exampleTranslationEn: 'My passport is in the bag.',
      exampleTranslationUr: 'میرا پاسپورٹ بیگ میں ہے۔',
      relatedWords: ['журнал (magazine!)', 'станция (station)', 'банк (bank)'],
      differenceNoteEn: 'Warning: русский "магазин" means store/shop, while "журнал" means magazine!',
      differenceNoteUr: 'توجہ: روسی میں магазин کا مطلب دکان ہے، رسالہ نہیں۔',
      memoryTipEn: 'Decode Cyrillic letter-by-letter to recognize dozens of familiar words.',
      memoryTipUr: 'سریلک حروف پڑھنا سیکھ کر آپ درجنوں عالمی الفاظ فوراً پہچان سکتے ہیں۔',
    },
  ],
  zh: [
    {
      id: 'sc-zh-1',
      languageId: 'zh',
      type: 'compound',
      targetWord: '电脑 / 火车 / 手机',
      englishAnchor: 'Logical Chinese Compounds',
      meaningEn: 'Computer (electric brain) / Train (fire vehicle) / Mobile phone (hand machine)',
      meaningUr: 'کمپیوٹر (بجلی دماغ) / ٹرین (آگ گاڑی) / موبائل (ہاتھ مشین)',
      pronunciation: 'diànnǎo / huǒchē / shǒujī',
      ipa: '/tjɛn˥˩naʊ˨˩˦/',
      wordType: 'Compound Nouns',
      exampleSentence: '我用电脑学习中文。',
      exampleTranslationEn: 'I use a computer to study Chinese.',
      exampleTranslationUr: 'میں چینی سیکھنے کے لیے کمپیوٹر استعمال کرتا ہوں۔',
      relatedWords: ['电 (electricity)', '车 (vehicle)', '机 (machine)'],
      differenceNoteEn: 'Mandarin builds modern nouns logically out of ancient 1-character roots.',
      differenceNoteUr: 'چینی زبان میں جدید الفاظ بنیادی حروف کو جوڑ کر منطقی انداز میں بنتے ہیں۔',
      memoryTipEn: 'Learn 20 root characters (电, 车, 人, 水) to decode hundreds of new nouns!',
      memoryTipUr: 'بنیادی حروف کے معنی سیکھ کر مرکب الفاظ آسانی سے سمجھیں۔',
    },
  ],
  sv: [
    {
      id: 'sc-sv-1',
      languageId: 'sv',
      type: 'cognate',
      targetWord: 'hus / bok / vatten / hand',
      englishAnchor: 'House / Book / Water / Hand',
      meaningEn: 'House / Book / Water / Hand',
      meaningUr: 'گھر / کتاب / پانی / ہاتھ',
      pronunciation: 'hoos / book / vah-ten / hahnd',
      ipa: '/hʉːs/',
      wordType: 'Germanic Cognates',
      exampleSentence: 'Jag läser en bok i ett hus.',
      exampleTranslationEn: 'I read a book in a house.',
      exampleTranslationUr: 'میں ایک گھر میں کتاب پڑھتا ہوں۔',
      relatedWords: ['en vän (a friend)', 'ett äpple (an apple)'],
      differenceNoteEn: 'Swedish puts the definite article AT THE END of the noun: en bok (a book) → boken (the book)!',
      differenceNoteUr: 'سویڈش میں "the" اسم کے آخر میں جڑتا ہے (en bok → boken)۔',
      memoryTipEn: 'Attach -en or -et to turn "a" into "the"!',
      memoryTipUr: 'لفظ کے آخر میں -en یا -et لگا کر معرفہ بنائیں۔',
    },
  ],
  no: [
    {
      id: 'sc-no-1',
      languageId: 'no',
      type: 'cognate',
      targetWord: 'vann / brød / bok / hus',
      englishAnchor: 'Water / Bread / Book / House',
      meaningEn: 'Water / Bread / Book / House',
      meaningUr: 'پانی / روٹی / کتاب / گھر',
      pronunciation: 'vahn / broe / book / hoos',
      ipa: '/vɑnː/',
      wordType: 'Germanic Cognates',
      exampleSentence: 'Jeg spiser brød og drikker vann.',
      exampleTranslationEn: 'I eat bread and drink water.',
      exampleTranslationUr: 'میں روٹی کھاتا ہوں اور پانی پیتا ہوں۔',
      relatedWords: ['en by (a city)', 'byen (the city)'],
      differenceNoteEn: 'Like Swedish, Norwegian suffixes -en/-a/-et onto nouns for "the".',
      differenceNoteUr: 'نارویجن میں بھی معرفہ بنانے کے لیے لفظ کے آخر میں -en یا -et جڑتا ہے۔',
      memoryTipEn: 'Norwegian V2 word order mirrors German & Swedish closely!',
      memoryTipUr: 'جملے کی ترتیب جرمن اور سویڈش سے بہت ملتی ہے۔',
    },
  ],
  pl: [
    {
      id: 'sc-pl-1',
      languageId: 'pl',
      type: 'cognate',
      targetWord: 'herbata / kawa / cukier / paszport',
      englishAnchor: 'Tea / Coffee / Sugar / Passport',
      meaningEn: 'Tea / Coffee / Sugar / Passport',
      meaningUr: 'چائے / کافی / چینی / پاسپورٹ',
      pronunciation: 'her-bah-tah / kah-vah / tsoo-kyer',
      ipa: '/xɛrˈbata/',
      wordType: 'Everyday Nouns',
      exampleSentence: 'Poproszę kawę lub herbatę.',
      exampleTranslationEn: 'Coffee or tea, please.',
      exampleTranslationUr: 'براہِ کرم کافی یا چائے دیجیے۔',
      relatedWords: ['woda (water)', 'chleb (bread)', 'mleko (milk)'],
      differenceNoteEn: 'Polish uses no articles (no "a" or "the") and signals roles through noun endings (cases)!',
      differenceNoteUr: 'پولش میں a یا the جیسے آرٹیکلز نہیں ہوتے بلکہ لفظ کے آخری حصے بدلتے ہیں۔',
      memoryTipEn: 'Herbata comes from Latin herba thea ("tea herb")!',
      memoryTipUr: 'کچھ پولش الفاظ لاطینی اور یورپی زبانوں سے جڑے ہیں۔',
    },
  ],
};

function makeStarterGrammar(
  id: string,
  languageId: LanguageId,
  title: string,
  titleUr: string,
  objEn: string,
  objUr: string,
  expEn: string,
  expUr: string,
  pattern: string,
  headers: string[],
  rows: string[][],
  ex: { pos: string; neg: string; q: string; en: string; ur: string },
  quizQ: { promptEn: string; promptUr: string; options: string[]; answer: string; expEn: string; expUr: string }
): GrammarTopic {
  return {
    id,
    languageId,
    cefrLevel: 'A1',
    order: 1,
    title,
    titleUr,
    objectiveEn: objEn,
    objectiveUr: objUr,
    explanationEn: expEn,
    explanationUr: expUr,
    structurePattern: pattern,
    tables: [{ title, headers, rows }],
    examples: [
      {
        positive: ex.pos,
        negative: ex.neg,
        question: ex.q,
        translationEn: ex.en,
        translationUr: ex.ur,
      },
    ],
    exceptionsEn: 'Watch gender agreement and polite address forms as you expand into A2.',
    exceptionsUr: 'جنس اور شائستہ خطاب کے اصولوں پر توجہ دیں۔',
    commonMistakesEn: 'Do not translate word-for-word from English word order.',
    commonMistakesUr: 'انگریزی جملوں کی ترتیب کا لفظی ترجمہ کرنے سے گریز کریں۔',
    quiz: [
      {
        id: `${id}-q1`,
        languageId,
        cefrLevel: 'A1',
        mode: 'mcq',
        promptEn: quizQ.promptEn,
        promptUr: quizQ.promptUr,
        options: quizQ.options,
        correctAnswer: quizQ.answer,
        explanationEn: quizQ.expEn,
        explanationUr: quizQ.expUr,
      },
    ],
  };
}

export const EXPANDED_STARTER_GRAMMAR: Partial<Record<LanguageId, GrammarTopic[]>> = {
  it: [
    makeStarterGrammar(
      'it-g-1', 'it',
      'Italian Articles & Gender (il, la, l’, i, le)',
      'اطالوی جنس اور آرٹیکلز (il, la, l’)',
      'Match Italian nouns with masculine (il/lo/l’) and feminine (la/l’) articles.',
      'اطالوی اسماء کے ساتھ درست مذکر اور مؤنث آرٹیکل لگانا۔',
      'Singular nouns ending in -o are generally masculine (il libro -> plural i libri); nouns ending in -a are generally feminine (la casa -> plural le case).',
      '-o پر ختم ہونے والے الفاظ عموماً مذکر (il) اور -a پر ختم ہونے والے مؤنث (la) ہوتے ہیں۔',
      'il libro (m.) / la casa (f.) / l’amico (vowel)',
      ['Gender', 'Singular', 'Plural', 'Example'],
      [['Masculine', 'il / lo / l’', 'i / gli', 'il treno → i treni'], ['Feminine', 'la / l’', 'le', 'la stazione → le stazioni']],
      { pos: 'Prendo il treno per Roma.', neg: 'Non prendo il treno oggi.', q: 'Prendi il treno?', en: 'I take the train to Rome.', ur: 'میں روم کے لیے ٹرین لیتا ہوں۔' },
      { promptEn: 'What is the feminine singular article for "casa" (house)?', promptUr: 'لفظ "casa" (گھر) کے لیے درست آرٹیکل کیا ہے؟', options: ['il', 'la', 'i', 'gli'], answer: 'la', expEn: '"casa" ends in -a (feminine singular), so it takes "la casa".', expUr: 'مؤنث اسم casa کے ساتھ la لگتا ہے۔' }
    ),
  ],
  pt: [
    makeStarterGrammar(
      'pt-g-1', 'pt',
      'Portuguese Ser vs. Estar & Articles (o, a, os, as)',
      'پرتگالی Ser بمقابلہ Estar اور آرٹیکلز',
      'Distinguish permanent traits (ser) from location/states (estar) with o/a articles.',
      'مستقل صفات (ser) اور مقام/عارضی حالت (estar) میں فرق کرنا۔',
      'Portuguese definite articles are single vowels: "o" (masculine) and "a" (feminine). Like Spanish, "ser" describes identity while "estar" describes location and feelings.',
      'پرتگالی میں مذکر آرٹیکل o اور مؤنث آرٹیکل a ہے؛ شناخت کے لیے ser اور مقام کے لیے estar آتا ہے۔',
      'Eu sou (identity) / Eu estou (location & state)',
      ['Verb Form', 'Meaning', 'Example'],
      [['Eu sou ...', 'I am (permanent)', 'Eu sou estudante.'], ['Eu estou ...', 'I am (location/state)', 'Eu estou em Lisboa.']],
      { pos: 'Eu estou em casa hoje.', neg: 'Eu não estou cansado.', q: 'Onde está o livro?', en: 'I am at home today. / Where is the book?', ur: 'میں آج گھر پر ہوں۔ / کتاب کہاں ہے؟' },
      { promptEn: 'Choose the correct article for feminine "água" (water):', promptUr: 'مؤنث لفظ "água" (پانی) کے لیے درست آرٹیکل چنیں:', options: ['o', 'a', 'os', 'um'], answer: 'a', expEn: '"água" is feminine singular, taking "a água".', expUr: 'مؤنث لفظ کے ساتھ a آتا ہے۔' }
    ),
  ],
  nl: [
    makeStarterGrammar(
      'nl-g-1', 'nl',
      'Dutch De vs. Het Nouns & V2 Word Order',
      'ڈچ De اور Het آرٹیکلز اور جملے کی ترتیب',
      'Use common-gender "de" vs neuter "het" and keep the conjugated verb in 2nd position.',
      'ڈچ میں de اور het کا فرق اور فعل کو جملے کے دوسرے حصے میں رکھنا۔',
      'Dutch has two definite articles: "de" (~75% of nouns + ALL plurals!) and "het" (~25% singular nouns + all diminutives -je). Verbs sit in second position.',
      'ڈچ میں تقریباً 75 فیصد الفاظ اور تمام جمع اسماء کے ساتھ de آتا ہے، جبکہ باقی کے ساتھ het۔',
      'de man / het huis / de huizen (all plurals = de)',
      ['Category', 'Article', 'Example'],
      [['Common singular', 'de', 'de trein (the train)'], ['Neuter singular', 'het', 'het water (the water)'], ['All Plurals', 'de', 'de boeken (the books)']],
      { pos: 'Ik leer vandaag Nederlands.', neg: 'Ik spreek geen Frans.', q: 'Spreekt u Engels?', en: 'I am learning Dutch today.', ur: 'میں آج ڈچ سیکھ رہا ہوں۔' },
      { promptEn: 'Which article is ALWAYS used for plural nouns in Dutch?', promptUr: 'ڈچ میں جمع اسماء کے ساتھ ہمیشہ کون سا آرٹیکل لگتا ہے؟', options: ['de', 'het', 'een', 'das'], answer: 'de', expEn: 'Every plural noun in Dutch takes "de", even if singular was "het" (het boek -> de boeken).', expUr: 'ہر جمع لفظ کے ساتھ ہمیشہ de استعمال ہوتا ہے۔' }
    ),
  ],
  tr: [
    makeStarterGrammar(
      'tr-g-1', 'tr',
      'Turkish Vowel Harmony & Plurals (-ler / -lar)',
      'ترکی صوتی ہم آہنگی اور جمع (-ler / -lar)',
      'Form regular Turkish plurals with -ler/-lar using two-way vowel harmony.',
      'حرف کی آخری آواز کے مطابق -ler یا -lar لگا کر جمع بنانا۔',
      'Turkish has NO grammatical gender! Plurals attach directly to the noun: if the last vowel is a front vowel (e, i, ö, ü), add "-ler" (evler); if back (a, ı, o, u), add "-lar" (kitaplar).',
      'ترکی میں تذکیر و تانیث نہیں ہوتی۔ اگر آخری مصوتہ باریک (e, i, ö, ü) ہو تو -ler اور بھاری (a, ı, o, u) ہو تو -lar لگتا ہے۔',
      'Front vowels → -ler | Back vowels → -lar (SOV word order)',
      ['Last Vowel Group', 'Plural Suffix', 'Example'],
      [['e, i, ö, ü (front)', '-ler', 'ev → evler (houses)'], ['a, ı, o, u (back)', '-lar', 'kitap → kitaplar (books)']],
      { pos: 'Masada kitaplar var.', neg: 'Masada kitap yok.', q: 'Kitap var mı?', en: 'There are books on the table.', ur: 'میز پر کتابیں موجود ہیں۔' },
      { promptEn: 'What is the plural of "kitap" (book — last vowel "a")?', promptUr: 'لفظ "kitap" کی درست جمع کیا ہوگی؟', options: ['kitapler', 'kitaplar', 'kitaps', 'kitaplarıs'], answer: 'kitaplar', expEn: 'Since "a" is a back vowel, Turkish harmony selects "-lar" -> kitaplar.', expUr: 'آخری مصوتہ a ہونے کی وجہ سے -lar لگے گا۔' }
    ),
  ],
  ko: [
    makeStarterGrammar(
      'ko-g-1', 'ko',
      'Korean SOV Order & Polite Verbs (-아/어요)',
      'کوریائی SOV جملوں کی ترتیب اور شائستہ افعال (-아/어요)',
      'Place topic (-은/는) and object (-을/를) before the sentence-final polite verb.',
      'فاعل اور مفعول کے بعد جملے کے آخر میں شائستہ فعل لگانا (اردو کی طرح!)۔',
      'Like Urdu and Japanese, Korean puts verbs AT THE END of the sentence. Attach polite -아요/-어요 to verbs (가요 = go, 먹어요 = eat).',
      'اردو کی طرح کوریائی میں بھی فعل جملے کے آخر میں آتا ہے۔ شائستہ گفتگو کے لیے -아요/-어요 لگایا جاتا ہے۔',
      '[Subject 은/는] + [Object 을/를] + [Verb 아요/어요]',
      ['Particle', 'Role', 'Example'],
      [['은 / 는', 'Topic marker', '저는 학생이에요 (I am a student)'], ['을 / 를', 'Direct object', '물을 마셔요 (I drink water)']],
      { pos: '저는 한국어를 공부해요.', neg: '저는 커피를 안 마셔요.', q: '한국어를 공부해요?', en: 'I study Korean. / I do not drink coffee.', ur: 'میں کوریائی زبان پڑھتا ہوں۔' },
      { promptEn: 'Where does the main verb belong in a Korean sentence?', promptUr: 'کوریائی جملے میں فعل کہاں آتا ہے؟', options: ['At the very beginning', 'At the very end', 'Between articles', 'Before the topic'], answer: 'At the very end', expEn: 'Korean follows Subject–Object–Verb (SOV) structure.', expUr: 'کوریائی میں فعل ہمیشہ جملے کے آخر میں آتا ہے۔' }
    ),
  ],
  ru: [
    makeStarterGrammar(
      'ru-g-1', 'ru',
      'Russian Noun Gender & No Articles (Он / Она / Оно)',
      'روسی اسماء کی جنس (مذکر، مؤنث، بے جان)',
      'Identify masculine, feminine, and neuter nouns from their final letter.',
      'لفظ کے آخری حرف سے روسی اسم کی جنس پہچاننا (روسی میں a/the نہیں ہوتا)۔',
      'Russian uses NO articles ("a" or "the"). You identify noun gender cleanly by ending: consonant = masculine (дом), -а/-я = feminine (книга), -о/-е = neuter (окно).',
      'روسی زبان میں a یا the جیسے آرٹیکلز نہیں ہوتے۔ حرفِ صحیح پر ختم ہونے والے الفاظ مذکر، -а/-я پر مؤنث اور -о/-е پر بے جان ہوتے ہیں۔',
      'Consonant → Masculine | -а/-я → Feminine | -о/-е → Neuter',
      ['Ending', 'Gender', 'Example'],
      [['Consonant / -й', 'Masculine (он)', 'дом (house), чай (tea)'], ['-а / -я', 'Feminine (она)', 'книга (book), вода (water)'], ['-о / -е', 'Neuter (оно)', 'окно (window), море (sea)']],
      { pos: 'Это новая книга.', neg: 'Это не старая книга.', q: 'Где моя книга?', en: 'This is a new book.', ur: 'یہ ایک نئی کتاب ہے۔' },
      { promptEn: 'What gender is "вода" (water — ends in -а)?', promptUr: 'لفظ "вода" (-a پر ختم ہونے کی وجہ سے) کون سی جنس ہے؟', options: ['Masculine', 'Feminine', 'Neuter', 'Plural only'], answer: 'Feminine', expEn: 'Russian nouns ending in -а or -я are almost always feminine.', expUr: '-а پر ختم ہونے والے روسی اسماء مؤنث ہوتے ہیں۔' }
    ),
  ],
  zh: [
    makeStarterGrammar(
      'zh-g-1', 'zh',
      'Mandarin SVO Sentences & Questions with 吗 (ma)',
      'چینی سادہ جملے (SVO) اور 吗 (ma) سے سوال بنانا',
      'Build Subject–Verb–Object sentences without verb conjugations and ask yes/no questions with 吗.',
      'بغیر فعل کی گردان بدلے جملے بنانا اور آخر میں 吗 لگا کر سوال پوچھنا۔',
      'Mandarin verbs NEVER change form for I/you/he/past/future! Add 吗 (ma) to turn any statement into a yes/no question, and use 不 (bù) before a verb for negation.',
      'چینی افعال فاعل کے مطابق نہیں بدلتے! آخر میں 吗 لگانے سے سوال اور فعل سے پہلے 不 لگانے سے نفی بن جاتی ہے۔',
      'Statement + 吗 (ma)?  |  Subject + 不 (bù) + Verb',
      ['Pattern', 'Chinese', 'Pinyin', 'English'],
      [['Statement', '我是学生。', 'Wǒ shì xuésheng.', 'I am a student.'], ['Negation', '我不是老师。', 'Wǒ bú shì lǎoshī.', 'I am not a teacher.'], ['Question', '你是学生吗？', 'Nǐ shì xuésheng ma?', 'Are you a student?']],
      { pos: '我学习中文。', neg: '我不喝咖啡。', q: '你喝茶吗？', en: 'I study Chinese. / Do you drink tea?', ur: 'میں چینی پڑھتا ہوں۔ / کیا آپ چائے پیتے ہیں؟' },
      { promptEn: 'Which particle placed at the end turns any Mandarin statement into a yes/no question?', promptUr: 'چینی جملے کے آخر میں کون سا حرف لگانے سے سوال بنتا ہے؟', options: ['不 (bù)', '吗 (ma)', '很 (hěn)', '的 (de)'], answer: '吗 (ma)', expEn: 'Adding neutral-tone 吗 (ma) turns statements cleanly into questions.', expUr: 'آخر میں 吗 لگانے سے ہاں/نہیں والا سوال بن جاتا ہے۔' }
    ),
  ],
  sv: [
    makeStarterGrammar(
      'sv-g-1', 'sv',
      'Swedish En/Ett Nouns & Definite Suffixes (-en / -et)',
      'سویڈش En اور Ett اسماء اور آخری معرفہ علامت',
      'Use "en/ett" for indefinite nouns and suffix "-en/-et" for "the".',
      'سویڈش میں en/ett کا استعمال اور لفظ کے آخر میں -en/-et لگا کر معرفہ بنانا۔',
      'Swedish divides nouns into "en-words" (~75%) and "ett-words" (~25%). Instead of putting "the" in front, Swedish glues "-en" or "-et" onto the end: en bok -> boken (the book), ett hus -> huset (the house).',
      'سویڈش میں اسم کی دو قسمیں ہیں: en اور ett۔ معرفہ ("the") بنانے کے لیے یہی آخر میں لگ جاتے ہیں (boken, huset)۔',
      'en bok (a book) → boken (the book) | ett hus → huset',
      ['Class', 'Indefinite', 'Definite ("the")'],
      [['en-word', 'en bil (a car)', 'bilen (the car)'], ['ett-word', 'ett hus (a house)', 'huset (the house)']],
      { pos: 'Jag läser boken nu.', neg: 'Jag förstår inte ännu.', q: 'Var ligger stationen?', en: 'I am reading the book now.', ur: 'میں اب کتاب پڑھ رہا ہوں۔' },
      { promptEn: 'How do you say "the house" from "ett hus" in Swedish?', promptUr: 'سویڈش میں "ett hus" سے "the house" کیسے بنتا ہے؟', options: ['het hus', 'huset', 'en hus', 'husen'], answer: 'huset', expEn: 'Neuter "ett"-words suffix "-et" for the definite form -> huset.', expUr: 'ett والے الفاظ کے آخر میں -et جڑتا ہے۔' }
    ),
  ],
  no: [
    makeStarterGrammar(
      'no-g-1', 'no',
      'Norwegian V2 Rule & Definite Suffixes (-en / -et)',
      'نارویجن V2 اصول اور آخری معرفہ علامت (-en / -et)',
      'Keep the conjugated verb in second position and form definite nouns with suffixes.',
      'جملے میں فعل کو دوسرے نمبر پر رکھنا اور -en/-et سے معرفہ بنانا۔',
      'Like German and Swedish, Norwegian obeys strict V2 word order: if time starts the sentence ("I dag"), the verb comes immediately next ("I dag leser jeg"). Definite nouns take -en/-a/-et.',
      'نارویجن میں فعل ہمیشہ دوسرے مقام پر رہتا ہے، چاہے جملہ وقت سے شروع ہو۔',
      '[Time / Subject] + [Verb #2] + [Subject / Object]',
      ['Class', 'Indefinite', 'Definite ("the")'],
      [['Masculine (en)', 'en dag (a day)', 'dagen (the day)'], ['Neuter (et)', 'et brød (a bread)', 'brødet (the bread)']],
      { pos: 'I dag lærer jeg norsk.', neg: 'Jeg snakker ikke fort.', q: 'Hvor er stasjonen?', en: 'Today I am learning Norwegian.', ur: 'آج میں نارویجن سیکھ رہا ہوں۔' },
      { promptEn: 'If a Norwegian sentence starts with "I dag" (Today), what comes right after it?', promptUr: 'اگر نارویجن جملہ "I dag" سے شروع ہو تو اس کے فوراً بعد کیا آئے گا؟', options: ['The noun object', 'The conjugated verb (#2)', 'Adverb "ikke"', 'Nothing'], answer: 'The conjugated verb (#2)', expEn: 'Norwegian V2 places the finite verb strictly in slot 2.', expUr: 'V2 قانون کے مطابق فعل ہمیشہ دوسرے نمبر پر آتا ہے۔' }
    ),
  ],
  pl: [
    makeStarterGrammar(
      'pl-g-1', 'pl',
      'Polish Present Verbs (-m/-sz) & No Articles',
      'پولش حال کے افعال اور بغیر آرٹیکل جملے',
      'Conjugate common "-m/-sz" verbs (mam, czytam) without using articles.',
      'آرٹیکلز کے بغیر پولش افعال کی گردان سیکھنا۔',
      'Polish has no words for "a" or "the". Verb endings clearly show the subject so pronouns (ja = I, ty = you) are often optional: "Mam czas" = I have time.',
      'پولش میں a یا the نہیں ہوتے، اور فعل کا اختتام خود فاعل کو ظاہر کر دیتا ہے۔',
      '(Ja) mam / (Ty) masz / Czy ...? (question starter)',
      ['Pronoun', 'mieć (to have)', 'czytać (to read)'],
      [['ja (I)', 'mam', 'czytam'], ['ty (you)', 'masz', 'czytasz'], ['on/ona (he/she)', 'ma', 'czyta']],
      { pos: 'Mam nową książkę.', neg: 'Nie mam dzisiaj czasu.', q: 'Czy masz czas jutro?', en: 'I have a new book. / Do you have time tomorrow?', ur: 'میرے پاس نئی کتاب ہے۔ / کیا کل آپ کے پاس وقت ہے؟' },
      { promptEn: 'Which short word often starts formal yes/no questions in Polish?', promptUr: 'پولش میں سوال شروع کرنے کے لیے کون سا لفظ استعمال ہوتا ہے؟', options: ['Nie', 'Czy', 'Ale', 'Lub'], answer: 'Czy', expEn: '"Czy ..." opens yes/no questions in Polish ("Czy mówisz po polsku?").', expUr: 'سوال شروع کرنے کے لیے Czy لگایا جاتا ہے۔' }
    ),
  ],
};

function makeReading(
  id: string,
  languageId: LanguageId,
  title: string,
  titleUr: string,
  text: string,
  translationEn: string,
  translationUr: string,
  glossedWords: ReadingPassage['glossedWords'],
  qPromptEn: string,
  qPromptUr: string,
  options: string[],
  answer: string,
  expEn: string,
  expUr: string
): ReadingPassage {
  return {
    id,
    languageId,
    cefrLevel: 'A1',
    title,
    titleUr,
    category: 'Starter Story',
    text,
    translationEn,
    translationUr,
    glossedWords,
    questions: [
      {
        id: `${id}-q1`,
        languageId,
        cefrLevel: 'A1',
        mode: 'reading',
        promptEn: qPromptEn,
        promptUr: qPromptUr,
        options,
        correctAnswer: answer,
        explanationEn: expEn,
        explanationUr: expUr,
      },
    ],
  };
}

export const EXPANDED_STARTER_READING: Partial<Record<LanguageId, ReadingPassage[]>> = {
  es: [
    makeReading(
      'es-r-1', 'es', 'Por la mañana en Madrid', 'میڈرڈ میں ایک صبح',
      'Buenos días. Me llamo Carlos y soy estudiante. Hoy estoy en la estación de tren porque viajo a Barcelona con mi familia.',
      'Good morning. My name is Carlos and I am a student. Today I am at the train station because I am traveling to Barcelona with my family.',
      'صبح بخیر۔ میرا نام کارلوس ہے اور میں طالب علم ہوں۔ آج میں ریلوے اسٹیشن پر ہوں کیونکہ میں اپنے خاندان کے ساتھ بارسلونا جا رہا ہوں۔',
      {
        Buenos: { meaningEn: 'Good', meaningUr: 'اچھا', ipa: '/ˈbwenos/', pos: 'Adjective', grammarNote: 'Matches masculine días' },
        estación: { meaningEn: 'Station', meaningUr: 'اسٹیشن', ipa: '/estaˈθjon/', pos: 'Noun (la)', grammarNote: 'Nouns in -ción are feminine' },
        familia: { meaningEn: 'Family', meaningUr: 'خاندان', ipa: '/faˈmilja/', pos: 'Noun (la)', grammarNote: 'Feminine noun' },
      },
      'Where is Carlos traveling today?', 'کارلوس آج کہاں سفر کر رہا ہے؟',
      ['To Barcelona', 'To Seville', 'To Lisbon'], 'To Barcelona',
      'The text says "viajo a Barcelona con mi familia."', 'متن میں بارسلونا جانے کا ذکر ہے۔'
    ),
  ],
  it: [
    makeReading(
      'it-r-1', 'it', 'Un caffè a Roma', 'روم میں ایک کافی',
      'Buongiorno! Mi chiamo Marco e abito a Roma. Ogni mattina prendo un caffè al bar vicino alla stazione.',
      'Good morning! My name is Marco and I live in Rome. Every morning I have a coffee at the café near the station.',
      'صبح بخیر! میرا نام مارکو ہے اور میں روم میں رہتا ہوں۔ ہر صبح میں اسٹیشن کے قریب کیفے پر کافی پیتا ہوں۔',
      {
        Buongiorno: { meaningEn: 'Good morning', meaningUr: 'صبح بخیر', ipa: '/bwɔnˈdʒorno/', pos: 'Greeting', grammarNote: 'Daytime greeting' },
        caffè: { meaningEn: 'Coffee', meaningUr: 'کافی', ipa: '/kafˈfɛ/', pos: 'Noun (il)', grammarNote: 'Invariable accent' },
        stazione: { meaningEn: 'Station', meaningUr: 'اسٹیشن', ipa: '/statˈtsjone/', pos: 'Noun (la)', grammarNote: 'Feminine noun' },
      },
      'Where does Marco drink coffee?', 'مارکو کہاں کافی پیتا ہے؟',
      ['Near the station', 'At the airport', 'At university'], 'Near the station',
      'He goes to the café "vicino alla stazione".', 'متن میں اسٹیشن کے قریب کیفے کا ذکر ہے۔'
    ),
  ],
  pt: [
    makeReading(
      'pt-r-1', 'pt', 'Uma tarde em Lisboa', 'لزبن میں ایک سہ پہر',
      'Olá! Eu sou a Ana e moro em Lisboa. Gosto muito de pão fresco e café quente pela manhã.',
      'Hi! I am Ana and I live in Lisbon. I really like fresh bread and hot coffee in the morning.',
      'ہیلو! میں آنا ہوں اور لزبن میں رہتی ہوں۔ مجھے صبح کے وقت تازہ روٹی اور گرم کافی بہت پسند ہے۔',
      {
        pão: { meaningEn: 'Bread', meaningUr: 'روٹی', ipa: '/pɐ̃w̃/', pos: 'Noun (o)', grammarNote: 'Nasal diphthong ão' },
        café: { meaningEn: 'Coffee', meaningUr: 'کافی', ipa: '/kɐˈfɛ/', pos: 'Noun (o)', grammarNote: 'Masculine' },
      },
      'What does Ana like in the morning?', 'آنا کو صبح کیا پسند ہے؟',
      ['Fresh bread & hot coffee', 'Cold soup', 'Green tea only'], 'Fresh bread & hot coffee',
      'She says "Gosto muito de pão fresco e café quente."', 'متن میں تازہ روٹی اور گرم کافی کا ذکر ہے۔'
    ),
  ],
  nl: [
    makeReading(
      'nl-r-1', 'nl', 'Met de trein naar Utrecht', 'ٹرین سے یوٹریخت کا سفر',
      'Goedemorgen! Ik woon in Utrecht en ik neem de trein naar mijn werk. Het weer is vandaag heel goed.',
      'Good morning! I live in Utrecht and take the train to work. The weather is very good today.',
      'صبح بخیر! میں یوٹریخت میں رہتا ہوں اور کام پر ٹرین سے جاتا ہوں۔ آج موسم بہت اچھا ہے۔',
      {
        trein: { meaningEn: 'Train', meaningUr: 'ٹرین', ipa: '/trɛin/', pos: 'Noun (de)', grammarNote: 'ei diphthong' },
        weer: { meaningEn: 'Weather', meaningUr: 'موسم', ipa: '/ʋeːr/', pos: 'Noun (het)', grammarNote: 'Neuter noun' },
      },
      'How does the speaker go to work?', 'متکلم کام پر کیسے جاتا ہے؟',
      ['By train (de trein)', 'By car', 'By plane'], 'By train (de trein)',
      'The text says "ik neem de trein naar mijn werk."', 'وہ کام پر جانے کے لیے ٹرین لیتا ہے۔'
    ),
  ],
  tr: [
    makeReading(
      'tr-r-1', 'tr', 'İstanbul’da Sabah', 'استنبول میں صبح',
      'Merhaba! Benim adım Ali. Her sabah çay içerim ve kitap okurum. İstanbul çok güzel bir şehir.',
      'Hello! My name is Ali. Every morning I drink tea and read a book. Istanbul is a very beautiful city.',
      'سلام! میرا نام علی ہے۔ ہر صبح میں چائے پیتا ہوں اور کتاب پڑھتا ہوں۔ استنبول ایک بہت خوبصورت شہر ہے۔',
      {
        çay: { meaningEn: 'Tea', meaningUr: 'چائے', ipa: '/tʃaj/', pos: 'Noun', grammarNote: 'Shared cultural word' },
        kitap: { meaningEn: 'Book', meaningUr: 'کتاب', ipa: '/citap/', pos: 'Noun', grammarNote: 'Cognate with Urdu کتاب' },
        güzel: { meaningEn: 'Beautiful', meaningUr: 'خوبصورت', ipa: '/ɡyˈzɛl/', pos: 'Adjective', grammarNote: 'Front vowels ü, e' },
      },
      'What does Ali do every morning?', 'علی ہر صبح کیا کرتا ہے؟',
      ['Drinks tea & reads a book', 'Goes swimming', 'Drives to Ankara'], 'Drinks tea & reads a book',
      'He says "çay içerim ve kitap okurum."', 'وہ چائے پیتا ہے اور کتاب پڑھتا ہے۔'
    ),
  ],
  ja: [
    makeReading(
      'ja-r-1', 'ja', 'あさの こうえん', 'صبح کے وقت پارک',
      'おはようございます。わたしは さくらです。まいあさ みずを のんで、ほんを よみます。',
      'Good morning. I am Sakura. Every morning I drink water and read a book.',
      'صبح بخیر۔ میں ساکورا ہوں۔ ہر صبح میں پانی پیتی ہوں اور کتاب پڑھتی ہوں۔',
      {
        おはようございます: { meaningEn: 'Good morning', meaningUr: 'صبح بخیر', ipa: '/ohajoː gozaimasɯ/', pos: 'Greeting', grammarNote: 'Polite morning greeting' },
        みず: { meaningEn: 'Water', meaningUr: 'پانی', ipa: '/mizɯ/', pos: 'Noun', grammarNote: 'Direct object with を' },
        ほん: { meaningEn: 'Book', meaningUr: 'کتاب', ipa: '/hoɴ/', pos: 'Noun', grammarNote: 'Native reading' },
      },
      'What two things does Sakura do every morning?', 'ساکورا ہر صبح کیا کرتی ہے؟',
      ['Drinks water & reads a book', 'Takes a taxi', 'Cooks dinner'], 'Drinks water & reads a book',
      'She says みずを のんで、ほんを よみます.', 'وہ پانی پیتی ہے اور کتاب پڑھتی ہے۔'
    ),
  ],
  ko: [
    makeReading(
      'ko-r-1', 'ko', '도서관에서 공부해요', 'لائبریری میں مطالعہ',
      '안녕하세요! 저는 지민이에요. 오늘 아침에 물과 커피를 마시고 한국어 책을 읽어요.',
      'Hello! I am Jimin. This morning I drink water and coffee and read a Korean book.',
      'آداب! میں جیمن ہوں۔ آج صبح میں پانی اور کافی پی کر کوریائی کتاب پڑھتی ہوں۔',
      {
        물: { meaningEn: 'Water', meaningUr: 'پانی', ipa: '/mul/', pos: 'Noun', grammarNote: 'Final ㄹ sounds like light L' },
        책: { meaningEn: 'Book', meaningUr: 'کتاب', ipa: '/tɕʰɛk/', pos: 'Noun', grammarNote: 'Aspirated ㅊ' },
      },
      'What language book does Jimin read?', 'جیمن کس زبان کی کتاب پڑھتی ہے؟',
      ['A Korean book', 'A Russian book', 'A German book'], 'A Korean book',
      'She says 한국어 책을 읽어요 (Korean book).', 'متن میں کوریائی کتاب کا ذکر ہے۔'
    ),
  ],
  ru: [
    makeReading(
      'ru-r-1', 'ru', 'Доброе утро в Москве', 'ماسکو میں خوشگوار صبح',
      'Привет! Меня зовут Анна. Я читаю новую книгу и пью горячий чай дома.',
      'Hi! My name is Anna. I am reading a new book and drinking hot tea at home.',
      'سلام! میرا نام آنا ہے۔ میں گھر پر ایک نئی کتاب پڑھ رہی ہوں اور گرم چائے پی رہی ہوں۔',
      {
        книгу: { meaningEn: 'Book', meaningUr: 'کتاب', ipa: '/ˈknʲiɡʊ/', pos: 'Noun (Acc.)', grammarNote: 'Feminine accusative -у' },
        чай: { meaningEn: 'Tea', meaningUr: 'چائے', ipa: '/tɕaj/', pos: 'Noun (m.)', grammarNote: 'Ends in й' },
      },
      'What is Anna drinking at home?', 'آنا گھر پر کیا پی رہی ہے؟',
      ['Hot tea (чай)', 'Cold water', 'Milk'], 'Hot tea (чай)',
      'She says "пью горячий чай дома."', 'وہ گھر پر گرم چائے پی رہی ہے۔'
    ),
  ],
  zh: [
    makeReading(
      'zh-r-1', 'zh', '我在学校学习中文', 'اسکول میں چینی کا مطالعہ',
      '你好！我叫李明。我每天在学校学习中文，也很喜欢喝茶。',
      'Hello! My name is Li Ming. Every day I study Chinese at school, and I also like drinking tea.',
      'آداب! میرا نام لی منگ ہے۔ میں روزانہ اسکول میں چینی سیکھتا ہوں اور مجھے چائے پینا بھی پسند ہے۔',
      {
        中文: { meaningEn: 'Chinese language', meaningUr: 'چینی زبان', ipa: '/ʈʂʊŋ˥wən˧˥/', pos: 'Noun', grammarNote: 'Tone 1 + Tone 2' },
        学校: { meaningEn: 'School', meaningUr: 'اسکول', ipa: '/ɕɥɛ˧˥ɕjaʊ̯˥˩/', pos: 'Noun', grammarNote: 'No plural suffix needed' },
      },
      'Where does Li Ming study Chinese every day?', 'لی منگ روزانہ چینی کہاں سیکھتا ہے؟',
      ['At school (学校)', 'At a hotel', 'At the train station'], 'At school (学校)',
      'He says "在学校学习中文".', 'وہ اسکول میں چینی سیکھتا ہے۔'
    ),
  ],
  sv: [
    makeReading(
      'sv-r-1', 'sv', 'Fika i Stockholm', 'اسٹاک ہوم میں فیکا (کافی بریک)',
      'Hej! Jag heter Erik. På morgonen dricker jag kaffe och läser en bok hemma.',
      'Hi! My name is Erik. In the morning I drink coffee and read a book at home.',
      'سلام! میرا نام ایرک ہے۔ صبح کے وقت میں گھر پر کافی پیتا ہوں اور کتاب پڑھتا ہوں۔',
      {
        kaffe: { meaningEn: 'Coffee', meaningUr: 'کافی', ipa: '/ˈkafːɛ/', pos: 'Noun (ett)', grammarNote: 'Invariable noun' },
        bok: { meaningEn: 'Book', meaningUr: 'کتاب', ipa: '/buːk/', pos: 'Noun (en)', grammarNote: 'Definite: boken' },
      },
      'What does Erik drink in the morning?', 'ایرک صبح کیا پیتا ہے؟',
      ['Coffee (kaffe)', 'Orange juice', 'Soup'], 'Coffee (kaffe)',
      'He says "dricker jag kaffe".', 'وہ صبح کافی پیتا ہے۔'
    ),
  ],
  no: [
    makeReading(
      'no-r-1', 'no', 'En dag i Oslo', 'اوسلو میں ایک دن',
      'Hei! Jeg bor i Oslo. Om morgenen spiser jeg brød og drikker vann før skolen.',
      'Hi! I live in Oslo. In the morning I eat bread and drink water before school.',
      'سلام! میں اوسلو میں رہتا ہوں۔ صبح اسکول سے پہلے میں روٹی کھاتا ہوں اور پانی پیتا ہوں۔',
      {
        brød: { meaningEn: 'Bread', meaningUr: 'روٹی', ipa: '/brøː/', pos: 'Noun (et)', grammarNote: 'Uses Norwegian Ø' },
        vann: { meaningEn: 'Water', meaningUr: 'پانی', ipa: '/vɑnː/', pos: 'Noun (et)', grammarNote: 'Neuter noun' },
      },
      'Which Norwegian city does the speaker live in?', 'متکلم ناروے کے کس شہر میں رہتا ہے؟',
      ['Oslo', 'Bergen', 'Tromsø'], 'Oslo',
      'The text states "Jeg bor i Oslo."', 'متن میں اوسلو کا ذکر ہے۔'
    ),
  ],
  pl: [
    makeReading(
      'pl-r-1', 'pl', 'Poranek w Krakowie', 'کراکوف میں صبح',
      'Dzień dobry! Mam na imię Piotr. Rano piję herbatę i czytam ciekawą książkę w domu.',
      'Good day! My name is Piotr. In the morning I drink tea and read an interesting book at home.',
      'آداب! میرا نام پیوتر ہے۔ صبح میں چائے پیتا ہوں اور گھر پر ایک دلچسپ کتاب پڑھتا ہوں۔',
      {
        herbatę: { meaningEn: 'Tea', meaningUr: 'چائے', ipa: '/xɛrˈbatɛ/', pos: 'Noun (Acc.)', grammarNote: 'Ends in nasal ę here' },
        domu: { meaningEn: 'Home', meaningUr: 'گھر', ipa: '/ˈdɔmu/', pos: 'Noun (Loc.)', grammarNote: 'w domu = at home' },
      },
      'What does Piotr drink in the morning?', 'پیوتر صبح کیا پیتا ہے؟',
      ['Tea (herbatę)', 'Hot chocolate', 'Milk'], 'Tea (herbatę)',
      'He says "Rano piję herbatę."', 'وہ صبح چائے پیتا ہے۔'
    ),
  ],
};

function dLine(speaker: string, text: string, translationEn: string, translationUr: string) {
  return { speaker, text, translationEn, translationUr };
}

export const STARTER_DIALOGUES: Partial<Record<LanguageId, DialogueScenario[]>> = {
  fr: [{ id: 'dlg-fr-1', languageId: 'fr', cefrLevel: 'A1', situation: 'Daily Life', title: 'Au café à Paris', titleUr: 'پیرس کے کیفے میں', lines: [dLine('Client', 'Bonjour ! Je voudrais un café, s’il vous plaît.', 'Hello! I would like a coffee, please.', 'سلام! براہِ کرم مجھے ایک کافی دیجیے۔'), dLine('Serveur', 'Avec plaisir ! Voici votre café. C’est trois euros.', 'With pleasure! Here is your coffee. That is three euros.', 'ضرور! یہ رہی آپ کی کافی۔ اس کے تین یورو ہیں۔'), dLine('Client', 'Merci beaucoup, bonne journée !', 'Thank you very much, have a nice day!', 'بہت شکریہ، آپ کا دن اچھا گزرے!')] }],
  ar: [{ id: 'dlg-ar-1', languageId: 'ar', cefrLevel: 'A1', situation: 'Daily Life', title: 'التَّعَارُف وَالسَّلَام', titleUr: 'سلام اور تعارف', lines: [dLine('أحمد', 'السَّلَامُ عَلَيْكُمْ، كَيْفَ حَالُكَ؟', 'Peace be upon you, how are you?', 'السلام علیکم، آپ کا کیا حال ہے؟'), dLine('خالد', 'وَعَلَيْكُمُ السَّلَامُ، أَنَا بِخَيْرٍ وَالْحَمْدُ لِلَّهِ.', 'And upon you peace, I am well, praise be to God.', 'وعلیکم السلام، میں خیریت سے ہوں الحمدللہ۔'), dLine('أحمد', 'شُكْرًا جَزِيلًا، إِلَى اللِّقَاءِ.', 'Thank you very much, goodbye.', 'بہت شکریہ، خدا حافظ۔')] }],
  es: [{ id: 'dlg-es-1', languageId: 'es', cefrLevel: 'A1', situation: 'Travel', title: 'En la estación', titleUr: 'ریلوے اسٹیشن پر', lines: [dLine('Viajero', 'Buenos días, ¿dónde está el tren a Madrid?', 'Good morning, where is the train to Madrid?', 'صبح بخیر، میڈرڈ کی ٹرین کہاں ہے؟'), dLine('Agente', 'Está en el andén número dos, a la derecha.', 'It is on platform number two, to the right.', 'وہ دائیں طرف پلیٹ فارم نمبر دو پر ہے۔'), dLine('Viajero', 'Muchas gracias.', 'Thank you very much.', 'بہت شکریہ۔')] }],
  it: [{ id: 'dlg-it-1', languageId: 'it', cefrLevel: 'A1', situation: 'Shopping', title: 'Al bar italiano', titleUr: 'کیفے میں گفتگو', lines: [dLine('Cliente', 'Buongiorno, un cappuccino per favore.', 'Good morning, a cappuccino please.', 'صبح بخیر، براہِ کرم ایک کیپوچینو۔'), dLine('Barista', 'Subito! Ecco a lei.', 'Right away! Here you go.', 'ابھی حاضر ہے! لیجیے۔'), dLine('Cliente', 'Grazie mille, arrivederci!', 'Thanks a lot, goodbye!', 'بہت شکریہ، خدا حافظ!')] }],
  pt: [{ id: 'dlg-pt-1', languageId: 'pt', cefrLevel: 'A1', situation: 'Daily Life', title: 'Saudação simples', titleUr: 'روزمرہ سلام دعا', lines: [dLine('João', 'Bom dia! Tudo bem com você?', 'Good morning! Is everything good with you?', 'صبح بخیر! سب خیریت ہے؟'), dLine('Maria', 'Tudo ótimo, obrigada! E com você?', 'Everything is great, thank you! And with you?', 'سب بہترین ہے، شکریہ! اور آپ سنائیں؟'), dLine('João', 'Muito bem também!', 'Very well too!', 'میں بھی بالکل ٹھیک ہوں!')] }],
  nl: [{ id: 'dlg-nl-1', languageId: 'nl', cefrLevel: 'A1', situation: 'Travel', title: 'Op het station', titleUr: 'اسٹیشن پر پوچھ گچھ', lines: [dLine('Reiziger', 'Goedemorgen, hoe laat vertrekt de trein?', 'Good morning, what time does the train leave?', 'صبح بخیر، ٹرین کتنے بجے روانہ ہوگی؟'), dLine('Medewerker', 'Om negen uur vanaf spoor vier.', 'At nine o’clock from track four.', 'نو بجے ٹریک نمبر چار سے۔'), dLine('Reiziger', 'Dank u wel!', 'Thank you very much!', 'بہت شکریہ!')] }],
  tr: [{ id: 'dlg-tr-1', languageId: 'tr', cefrLevel: 'A1', situation: 'Daily Life', title: 'Çay siparişi', titleUr: 'چائے کا آرڈر', lines: [dLine('Müşteri', 'Merhaba, bir çay alabilir miyim?', 'Hello, could I get a tea?', 'سلام، کیا مجھے ایک چائے مل سکتی ہے؟'), dLine('Garson', 'Tabii efendim, hemen geliyor.', 'Of course, coming right away.', 'جی ضرور جناب، ابھی لاتا ہوں۔'), dLine('Müşteri', 'Çok teşekkür ederim.', 'Thank you very much.', 'بہت بہت شکریہ۔')] }],
  ja: [{ id: 'dlg-ja-1', languageId: 'ja', cefrLevel: 'A1', situation: 'Daily Life', title: 'はじめてのあいさつ', titleUr: 'پہلی ملاقات', lines: [dLine('A', 'おはようございます。わたしは ケンです。', 'Good morning. I am Ken.', 'صبح بخیر۔ میں کین ہوں۔'), dLine('B', 'おはようございます。よろしく おねがいします。', 'Good morning. Nice to meet you.', 'صبح بخیر۔ آپ سے مل کر خوشی ہوئی۔'), dLine('A', 'ありがとうございます。', 'Thank you very much.', 'بہت بہت شکریہ۔')] }],
  ko: [{ id: 'dlg-ko-1', languageId: 'ko', cefrLevel: 'A1', situation: 'Daily Life', title: '반가운 인사', titleUr: 'خوشگوار تعارف', lines: [dLine('민수', '안녕하세요! 이름이 뭐예요?', 'Hello! What is your name?', 'آداب! آپ کا نام کیا ہے؟'), dLine('지영', '안녕하세요, 저는 지영이에요.', 'Hello, I am Jiyoung.', 'آداب، میں جی یونگ ہوں۔'), dLine('민수', '만나서 반갑습니다.', 'Nice to meet you.', 'آپ سے مل کر خوشی ہوئی۔')] }],
  ru: [{ id: 'dlg-ru-1', languageId: 'ru', cefrLevel: 'A1', situation: 'Daily Life', title: 'Знакомство', titleUr: 'تعارف', lines: [dLine('Иван', 'Здравствуйте! Как вас зовут?', 'Hello! What is your name?', 'آداب! آپ کا نام کیا ہے؟'), dLine('Ольга', 'Меня зовут Ольга. Очень приятно!', 'My name is Olga. Very nice to meet you!', 'میرا نام اولگا ہے۔ مل کر خوشی ہوئی!'), dLine('Иван', 'Спасибо, до свидания!', 'Thank you, goodbye!', 'شکریہ، خدا حافظ!')] }],
  zh: [{ id: 'dlg-zh-1', languageId: 'zh', cefrLevel: 'A1', situation: 'Daily Life', title: '你好与感谢', titleUr: 'سلام اور شکریہ', lines: [dLine('A', '你好！请问你喝茶吗？', 'Hello! May I ask if you drink tea?', 'آداب! کیا آپ چائے پیتے ہیں؟'), dLine('B', '我喝绿茶，谢谢！', 'I drink green tea, thank you!', 'میں سبز چائے پیتا ہوں، شکریہ!'), dLine('A', '不客气！', 'You are welcome!', 'کوئی بات نہیں!')] }],
  sv: [{ id: 'dlg-sv-1', languageId: 'sv', cefrLevel: 'A1', situation: 'Daily Life', title: 'På kaféet', titleUr: 'کیفے میں گفتگو', lines: [dLine('Kund', 'Hej! En kopp kaffe, tack.', 'Hi! A cup of coffee, please.', 'سلام! ایک کپ کافی دیجیے۔'), dLine('Personal', 'Varsågod! Det blir fyrtio kronor.', 'Here you go! That is forty kronor.', 'لیجیے! اس کے چالیس کرونر ہیں۔'), dLine('Kund', 'Tack så mycket!', 'Thank you so much!', 'بہت بہت شکریہ!')] }],
  no: [{ id: 'dlg-no-1', languageId: 'no', cefrLevel: 'A1', situation: 'Daily Life', title: 'God morgen', titleUr: 'صبح کی گفتگو', lines: [dLine('Lise', 'God morgen! Hvordan går det?', 'Good morning! How is it going?', 'صبح بخیر! کیسے مزاج ہیں؟'), dLine('Ola', 'Takk, bare bra! Og med deg?', 'Thanks, just great! And with you?', 'شکریہ، بالکل ٹھیک! اور آپ؟'), dLine('Lise', 'Veldig bra, tusen takk!', 'Very well, thank you!', 'بہت اچھا، بہت شکریہ!')] }],
  pl: [{ id: 'dlg-pl-1', languageId: 'pl', cefrLevel: 'A1', situation: 'Daily Life', title: 'W kawiarni', titleUr: 'کیفے میں', lines: [dLine('Gość', 'Dzień dobry, poproszę gorącą herbatę.', 'Good day, hot tea please.', 'آداب، براہِ کرم گرم چائے دیجیے۔'), dLine('Kelner', 'Oczywiście, proszę bardzo.', 'Of course, here you are.', 'بالکل، یہ لیجیے۔'), dLine('Gość', 'Dziękuję bardzo!', 'Thank you very much!', 'بہت بہت شکریہ!')] }],
};

function makeWriting(
  id: string,
  languageId: LanguageId,
  title: string,
  titleUr: string,
  promptEn: string,
  promptUr: string,
  starterText: string,
  expectedKeywords: string[],
  sampleSolution: string
): WritingPrompt {
  return {
    id,
    languageId,
    cefrLevel: 'A1',
    kind: 'sentence-construction',
    title,
    titleUr,
    promptEn,
    promptUr,
    starterText,
    expectedKeywords,
    sampleSolution,
    rubricNotesEn: 'Use accurate native spelling, greeting, and sentence word order.',
    rubricNotesUr: 'درست املا، سلام اور جملے کی ترتیب استعمال کریں۔',
  };
}

export const EXPANDED_STARTER_WRITING: Partial<Record<LanguageId, WritingPrompt[]>> = {
  es: [makeWriting('es-w-1', 'es', 'Spanish Self-Introduction', 'ہسپانوی تعارف', 'Introduce yourself using "Buenos días" or "Hola" and "Me llamo".', 'Buenos días اور Me llamo کے ساتھ اپنا تعارف لکھیں۔', 'Hola, me llamo ... Soy de ...', ['hola', 'llamo'], 'Hola, me llamo Sara. Soy estudiante y vivo en Madrid.')],
  it: [makeWriting('it-w-1', 'it', 'Italian Cafe Order', 'اطالوی آرڈر لکھنا', 'Write a polite greeting and order using "Buongiorno" and "per favore".', 'Buongiorno اور per favore کے ساتھ کافی آرڈر کریں۔', 'Buongiorno, vorrei ... per favore.', ['buongiorno', 'favore'], 'Buongiorno, vorrei un caffè e acqua, per favore. Grazie!')],
  pt: [makeWriting('pt-w-1', 'pt', 'Portuguese Greeting', 'پرتگالی سلام دعا', 'Write a friendly Portuguese greeting thanking someone with "obrigado/obrigada".', 'پرتگالی میں سلام اور شکریہ لکھیں۔', 'Olá, bom dia! Muito ...', ['dia', 'obrigad'], 'Olá, bom dia! Tudo bem? Muito obrigado pela ajuda.')],
  nl: [makeWriting('nl-w-1', 'nl', 'Dutch Travel Note', 'ڈچ سفری جملہ', 'Say good morning and mention taking "de trein" in Dutch.', 'ڈچ میں سلام اور ٹرین کا جملہ لکھیں۔', 'Goedemorgen, ik neem de ...', ['goedemorgen', 'trein'], 'Goedemorgen, ik neem de trein naar Amsterdam. Dank u wel!')],
  tr: [makeWriting('tr-w-1', 'tr', 'Turkish Polite Intro', 'ترکی شائستہ تعارف', 'Greet someone with "Merhaba" and thank them using "teşekkür".', 'Merhaba اور teşekkür کے ساتھ جملہ بنائیں۔', 'Merhaba, benim adım ...', ['merhaba', 'teşekkür'], 'Merhaba, benim adım Bilal. Yardımınız için çok teşekkür ederim.')],
  ja: [makeWriting('ja-w-1', 'ja', 'Japanese Self-Intro', 'جاپانی تعارف', 'Write a polite sentence starting with "わたしは" and ending with "です".', 'わたしは اور です استعمال کرتے ہوئے اپنا تعارف لکھیں۔', 'おはようございます。わたしは ... です。', ['わたしは', 'です'], 'おはようございます。わたしは がくせいです。よろしく おねがいします。')],
  ko: [makeWriting('ko-w-1', 'ko', 'Korean Greeting Note', 'کوریائی تعارف', 'Say hello in Korean ("안녕하세요") and introduce yourself with "저는".', '안녕하세요 اور 저는 سے تعارف لکھیں۔', '안녕하세요, 저는 ...', ['안녕하세요', '저는'], '안녕하세요, 저는 민수예요. 한국어를 공부해요.')],
  ru: [makeWriting('ru-w-1', 'ru', 'Russian Intro Note', 'روسی تعارف', 'Greet someone in Russian ("Привет" or "Здравствуйте") and say thank you ("спасибо").', 'روسی میں سلام اور спасибо (شکریہ) لکھیں۔', 'Привет! Меня зовут ...', ['привет', 'спасибо'], 'Привет! Меня зовут Али. Большое спасибо!')],
  zh: [makeWriting('zh-w-1', 'zh', 'Chinese Greeting Note', 'چینی تعارف', 'Say hello ("你好") and state what you study using "中文".', '你好 اور 中文 کے ساتھ جملہ لکھیں۔', '你好！我学习 ...', ['你好', '中文'], '你好！我叫安娜，我学习中文。谢谢！')],
  sv: [makeWriting('sv-w-1', 'sv', 'Swedish Cafe Note', 'سویڈش تعارف', 'Greet with "Hej" and say thank you ("tack").', 'Hej اور tack استعمال کر کے جملہ لکھیں۔', 'Hej! Jag heter ... Tack!', ['hej', 'tack'], 'Hej! Jag heter Ali och bor i Stockholm. Tack så mycket!')],
  no: [makeWriting('no-w-1', 'no', 'Norwegian Daily Note', 'نارویجن تعارف', 'Greet with "Hei" and say thank you ("takk").', 'Hei اور takk سے تعارف لکھیں۔', 'Hei! Jeg heter ...', ['hei', 'takk'], 'Hei! Jeg heter Sara og lærer norsk. Tusen takk!')],
  pl: [makeWriting('pl-w-1', 'pl', 'Polish Polite Greeting', 'پولش تعارف', 'Say good day ("Dzień dobry") and thank you ("dziękuję").', 'Dzień dobry اور dziękuję کے ساتھ جملہ لکھیں۔', 'Dzień dobry! Mam na imię ...', ['dzień', 'dziękuję'], 'Dzień dobry! Mam na imię Omar. Dziękuję bardzo!')],
};

function makeMcq(
  id: string,
  languageId: LanguageId,
  mode: 'mcq' | 'listening' | 'true-false',
  skill: 'Vocabulary' | 'Grammar' | 'Reading' | 'Listening',
  promptEn: string,
  promptUr: string,
  options: string[],
  correctAnswer: string,
  explanationEn: string,
  explanationUr: string,
  audioText?: string
): PracticeQuestion {
  return {
    id,
    languageId,
    cefrLevel: 'A1',
    mode,
    skill,
    promptEn,
    promptUr,
    audioText,
    options,
    correctAnswer,
    explanationEn,
    explanationUr,
  };
}

export const EXPANDED_STARTER_PRACTICE: Partial<Record<LanguageId, PracticeQuestion[]>> = {
  fr: [
    makeMcq('pq-fr-3', 'fr', 'true-false', 'Grammar', 'True or False: In French, the initial letter H in "hôtel" is strongly aspirated like German Haus.', 'صحیح یا غلط: فرانسیسی لفظ hôtel میں ابتدائی H زوردار بولا جاتا ہے۔', ['True', 'False'], 'False', 'French H is silent ("hôtel" = oh-tel).', 'فرانسیسی میں H ہمیشہ خاموش ہوتا ہے۔'),
  ],
  ar: [
    makeMcq('pq-ar-2', 'ar', 'listening', 'Listening', 'Listen and identify the Arabic phrase:', 'سنیں اور درست عربی جملہ چنیں:', ['السَّلَامُ عَلَيْكُمْ', 'كِتَابٌ جَدِيدٌ', 'مَاءٌ بَارِدٌ'], 'السَّلَامُ عَلَيْكُمْ', 'Standard Islamic/Arabic peace greeting.', 'یہ سلامتی کی دعا (السلام علیکم) ہے۔', 'السلام عليكم'),
    makeMcq('pq-ar-3', 'ar', 'true-false', 'Reading', 'True or False: In nominal present sentences like "الْكِتَابُ جَدِيدٌ", Arabic omits any separate verb for "is".', 'صحیح یا غلط: عربی جملہ اسمیہ میں حال کے لیے "ہے" کا الگ فعل نہیں لگایا جاتا۔', ['True', 'False'], 'True', 'Subject + Predicate alone communicates "is/am/are" in present tense.', 'عربی میں مبتدا اور خبر بغیر الگ فعل کے "ہے" کا معنی دیتے ہیں۔'),
  ],
  es: [
    makeMcq('pq-es-2', 'es', 'listening', 'Listening', 'Listen and select the Spanish greeting:', 'سنیں اور درست ہسپانوی سلام منتخب کریں:', ['Buenos días', 'Buenas noches', 'Muchas gracias'], 'Buenos días', '"Buenos días" means Good morning.', 'Buenos días کا مطلب صبح بخیر ہے۔', 'Buenos días'),
    makeMcq('pq-es-3', 'es', 'true-false', 'Grammar', 'True or False: The Spanish letter Ñ (eñe) sounds identically like a plain N.', 'صحیح یا غلط: ہسپانوی حرف Ñ کی آواز بالکل سادہ N جیسی ہے۔', ['True', 'False'], 'False', 'Ñ sounds like "ny" in "canyon" (mañana).', 'Ñ کی آواز "نی" (ny) ہوتی ہے، سادہ N نہیں۔'),
  ],
  it: [
    makeMcq('pq-it-1', 'it', 'mcq', 'Reading', 'How is Italian "ciao" pronounced?', 'اطالوی لفظ "ciao" کا تلفظ کیسے ہوتا ہے؟', ['chow (ch + ow)', 'see-ow', 'kiao', 'show'], 'chow (ch + ow)', 'Before i or e, Italian C sounds like "ch" in church.', 'i یا e سے پہلے C کی آواز "چ" ہوتی ہے۔'),
    makeMcq('pq-it-2', 'it', 'listening', 'Listening', 'Listen and pick the Italian expression spoken:', 'سنیں اور درست اطالوی عبارت منتخب کریں:', ['Buongiorno', 'Arrivederci', 'Famiglia'], 'Buongiorno', '"Buongiorno" means Good morning / Good day.', 'اس کا مطلب صبح بخیر ہے۔', 'Buongiorno'),
    makeMcq('pq-it-3', 'it', 'mcq', 'Grammar', 'Choose the right article for feminine "stazione" (station):', 'مؤنث اسم stazione کے ساتھ کون سا آرٹیکل لگے گا؟', ['il', 'la', 'i', 'uno'], 'la', 'Feminine singular consonant nouns take "la".', 'مؤنث واحد اسم کے ساتھ la آتا ہے۔'),
  ],
  pt: [
    makeMcq('pq-pt-1', 'pt', 'mcq', 'Vocabulary', 'Who says "obrigada" for "Thank you" in Portuguese?', 'پرتگالی میں "obrigada" کون بولتا ہے؟', ['Female speaker', 'Male speaker only', 'Only plural groups', 'Waiters only'], 'Female speaker', 'Men say "obrigado", women say "obrigada".', 'خواتین شکریہ ادا کرتے ہوئے obrigada کہتی ہیں۔'),
    makeMcq('pq-pt-2', 'pt', 'listening', 'Listening', 'Listen and choose the Portuguese word:', 'سنیں اور درست پرتگالی لفظ چنیں:', ['Bom dia', 'Não', 'Obrigada'], 'Bom dia', '"Bom dia" means Good morning.', 'Bom dia کا مطلب صبح بخیر ہے۔', 'Bom dia'),
    makeMcq('pq-pt-3', 'pt', 'mcq', 'Grammar', 'How is "não" (no) pronounced?', 'پرتگالی لفظ "não" کیسے پڑھا جاتا ہے؟', ['Nasal now / nowng', 'Nay-oh', 'Nah-oo hard', 'Nee-ow'], 'Nasal now / nowng', 'The tilde (~) over ã creates nasal resonance.', 'اوپر کی علامت (~) ناک سے غنہ آواز پیدا کرتی ہے۔'),
  ],
  nl: [
    makeMcq('pq-nl-1', 'nl', 'mcq', 'Grammar', 'What happens to "het boek" (the book) when it becomes plural ("the books")?', 'جمع بننے پر "het boek" کا آرٹیکل کیا ہو جاتا ہے؟', ['de boeken', 'het boeken', 'een boeken', 'der boeken'], 'de boeken', 'ALL Dutch plural nouns use "de"!', 'ڈچ میں تمام جمع اسماء کے ساتھ de آتا ہے۔'),
    makeMcq('pq-nl-2', 'nl', 'listening', 'Listening', 'Listen and select the Dutch greeting:', 'سنیں اور درست ڈچ سلام منتخب کریں:', ['Goedemorgen', 'Dank u wel', 'Het station'], 'Goedemorgen', 'Means Good morning.', 'اس کا مطلب صبح بخیر ہے۔', 'Goedemorgen'),
    makeMcq('pq-nl-3', 'nl', 'true-false', 'Reading', 'True or False: Dutch letter J sounds like English Y in "yes" (ja = yah).', 'صحیح یا غلط: ڈچ میں حرف J کی آواز انگریزی Y (ی) جیسی ہے۔', ['True', 'False'], 'True', 'Dutch J = /j/ ("y" in yes).', 'جی ہاں، ڈچ میں J کی آواز "ی" ہوتی ہے۔'),
  ],
  tr: [
    makeMcq('pq-tr-2', 'tr', 'mcq', 'Grammar', 'What is the Turkish plural of "ev" (house — last vowel e)?', 'لفظ "ev" (گھر) کی درست ترکی جمع کیا ہے؟', ['evler', 'evlar', 'evs', 'evleri'], 'evler', 'Front vowel "e" harmonizes with "-ler".', 'باریک مصوتے e کے ساتھ -ler لگتا ہے۔'),
    makeMcq('pq-tr-3', 'tr', 'listening', 'Listening', 'Listen and choose the Turkish expression:', 'سنیں اور درست ترکی عبارت منتخب کریں:', ['Teşekkür ederim', 'Merhaba', 'Günaydın'], 'Teşekkür ederim', 'Standard polite "Thank you".', 'اس کا مطلب شکریہ ہے۔', 'Teşekkür ederim'),
  ],
  ja: [
    makeMcq('pq-ja-2', 'ja', 'listening', 'Listening', 'Listen and identify the Japanese greeting:', 'سنیں اور درست جاپانی لفظ چنیں:', ['ありがとうございます', 'おはようございます', 'さようなら'], 'ありがとうございます', 'Means "Thank you very much".', 'اس کا مطلب بہت بہت شکریہ ہے۔', 'ありがとうございます'),
    makeMcq('pq-ja-3', 'ja', 'true-false', 'Reading', 'True or False: Foreign loanwords in Japanese like コーヒー (coffee) are written in Katakana.', 'صحیح یا غلط: جاپانی میں غیر ملکی الفاظ کاتاکانا میں لکھے جاتے ہیں۔', ['True', 'False'], 'True', 'Katakana is dedicated to loanwords, emphasis, and foreign names.', 'غیر ملکی الفاظ ہمیشہ کاتاکانا میں لکھے جاتے ہیں۔'),
  ],
  ko: [
    makeMcq('pq-ko-2', 'ko', 'listening', 'Listening', 'Listen and choose the Korean greeting:', 'سنیں اور درست کوریائی لفظ چنیں:', ['안녕하세요', '감사합니다', '물'], '안녕하세요', 'Polite "Hello".', 'یہ شائستہ سلام ہے (안녕하세요)۔', '안녕하세요'),
    makeMcq('pq-ko-3', 'ko', 'mcq', 'Grammar', 'In a Hangul syllable block like 한 (h+a+n), what sound does initial ㅇ make when placed before ㅏ (아)?', 'لفظ 아 میں ابتدائی حرف ㅇ کی آواز کیا ہوتی ہے؟', ['Silent vowel carrier', 'Strong k', 'Hard g', 'Rolled r'], 'Silent vowel carrier', 'Initial ㅇ is silent; final bottom ㅇ sounds like "-ng".', 'شروع میں ㅇ خاموش رہتا ہے اور صرف مصوتے کو سہارا دیتا ہے۔'),
  ],
  ru: [
    makeMcq('pq-ru-1', 'ru', 'mcq', 'Reading', 'In Russian Cyrillic, what sound does the letter "В" make (e.g. вода = water)?', 'روسی حرف "В" کی آواز کیا ہوتی ہے؟', ['v (as in vine)', 'b (as in book)', 'p (as in pen)', 'kh'], 'v (as in vine)', 'Russian В is a Latin lookalike false friend that sounds like "V"!', 'لاطینی B جیسا دکھنے والا حرف В دراصل "و" (V) کی آواز دیتا ہے۔'),
    makeMcq('pq-ru-2', 'ru', 'listening', 'Listening', 'Listen and select the Russian word:', 'سنیں اور درست روسی لفظ چنیں:', ['Спасибо', 'Привет', 'Вода'], 'Спасибо', 'Means "Thank you".', 'Спасибо کا مطلب شکریہ ہے۔', 'Спасибо'),
    makeMcq('pq-ru-3', 'ru', 'mcq', 'Grammar', 'What gender is the Russian noun "дом" (house — ends in consonant)?', 'لفظ "дом" (حرفِ صحیح پر ختم ہونے والا) کون سی جنس ہے؟', ['Masculine', 'Feminine', 'Neuter', 'Plural'], 'Masculine', 'Nouns ending in a consonant are masculine in Russian.', 'حرفِ صحیح پر ختم ہونے والے روسی الفاظ مذکر ہوتے ہیں۔'),
  ],
  zh: [
    makeMcq('pq-zh-2', 'zh', 'listening', 'Listening', 'Listen and identify the Mandarin phrase:', 'سنیں اور درست چینی عبارت منتخب کریں:', ['你好', '谢谢', '再见'], '你好', 'Standard Mandarin greeting "nǐ hǎo".', 'اس کا مطلب ہیلو / آداب ہے۔', '你好'),
    makeMcq('pq-zh-3', 'zh', 'true-false', 'Grammar', 'True or False: Chinese verbs change endings cleanly for I, you, and he like German.', 'صحیح یا غلط: چینی افعال فاعل کے مطابق بدلتے ہیں۔', ['True', 'False'], 'False', 'Chinese verbs do not conjugate by person or tense!', 'چینی زبان میں افعال کی گردان نہیں بدلتی۔'),
  ],
  sv: [
    makeMcq('pq-sv-1', 'sv', 'mcq', 'Grammar', 'How do you say "the book" from "en bok" in Swedish?', 'سویڈش میں "en bok" سے "the book" کیسے بنتا ہے؟', ['boken', 'en boket', 'det bok', 'bokar'], 'boken', 'Swedish attaches "-en" at the end of en-nouns.', 'سویڈش میں آخر میں -en جڑتا ہے۔'),
    makeMcq('pq-sv-2', 'sv', 'listening', 'Listening', 'Listen and select the Swedish expression:', 'سنیں اور درست سویڈش عبارت منتخب کریں:', ['Tack så mycket', 'God morgon', 'Varsågod'], 'Tack så mycket', 'Means "Thank you very much".', 'اس کا مطلب بہت بہت شکریہ ہے۔', 'Tack så mycket'),
    makeMcq('pq-sv-3', 'sv', 'true-false', 'Reading', 'True or False: The letter Å sounds like English "ay" in "day".', 'صحیح یا غلط: حرف Å کی آواز انگریزی "ay" جیسی ہے۔', ['True', 'False'], 'False', 'Swedish Å sounds like rounded "aw / oh".', 'Å گول "او" کی آواز دیتا ہے۔'),
  ],
  no: [
    makeMcq('pq-no-1', 'no', 'mcq', 'Reading', 'Which English/German vowel sound does Norwegian "Ø" match?', 'نارویجن حرف "Ø" کس آواز سے ملتا ہے؟', ['German Ö (rounded eh)', 'Plain A', 'English I', 'Silent H'], 'German Ö (rounded eh)', 'Say "eh" while rounding lips cleanly (brød).', 'گول ہونٹوں کے ساتھ "اے" (جرمن Ö) جیسی آواز۔'),
    makeMcq('pq-no-2', 'no', 'listening', 'Listening', 'Listen and pick the Norwegian greeting:', 'سنیں اور درست نارویجن لفظ منتخب کریں:', ['Tusen takk', 'God dag', 'Ha det'], 'Tusen takk', 'Means "Thank you very much".', 'اس کا مطلب بہت شکریہ ہے۔', 'Tusen takk'),
    makeMcq('pq-no-3', 'no', 'mcq', 'Grammar', 'What article turns "et hus" (a house) into "the house" in Norwegian?', 'نارویجن میں "et hus" کو "the house" کیسے بنائیں؟', ['huset', 'husen', 'husa', 'det hus'], 'huset', 'Neuter et-words add -et at the end.', 'آخر میں -et لگانے سے معرفہ بن جاتا ہے۔'),
  ],
  pl: [
    makeMcq('pq-pl-1', 'pl', 'mcq', 'Reading', 'How is the Polish slashed L letter "Ł" pronounced in "miło"?', 'پولش حرف "Ł" کیسے بولا جاتا ہے؟', ['Like English W in water', 'Like heavy L', 'Like R', 'Silent'], 'Like English W in water', 'Polish Ł always sounds like /w/ ("water").', 'پولش Ł ہمیشہ انگریزی W کی آواز دیتا ہے۔'),
    makeMcq('pq-pl-2', 'pl', 'listening', 'Listening', 'Listen and select the Polish phrase:', 'سنیں اور درست پولش عبارت منتخب کریں:', ['Dziękuję bardzo', 'Dzień dobry', 'Do widzenia'], 'Dziękuję bardzo', 'Means "Thank you very much".', 'اس کا مطلب بہت بہت شکریہ ہے۔', 'Dziękuję bardzo'),
    makeMcq('pq-pl-3', 'pl', 'mcq', 'Grammar', 'Does Polish use definite/indefinite articles like English "the" and "a"?', 'کیا پولش زبان میں a یا the جیسے آرٹیکلز ہوتے ہیں؟', ['No, Polish uses no articles', 'Yes, der/die/das', 'Yes, le/la', 'Yes, en/ett'], 'No, Polish uses no articles', 'Slavic languages like Polish and Russian do not use articles.', 'پولش اور روسی میں آرٹیکلز نہیں ہوتے۔'),
  ],
};
