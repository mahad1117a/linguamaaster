import type { LanguageId } from '../types/academy';

export type PhraseCategory =
  | 'Greetings & Courtesy'
  | 'Travel & Directions'
  | 'Dining & Cafe'
  | 'Shopping & Numbers'
  | 'Work & Study'
  | 'Health & Emergency';

export interface SurvivalPhrase {
  id: string;
  languageId: LanguageId;
  category: PhraseCategory;
  phrase: string;
  pronunciation: string;
  meaningEn: string;
  meaningUr: string;
  contextTipEn: string;
}

export const PHRASE_CATEGORIES: PhraseCategory[] = [
  'Greetings & Courtesy',
  'Travel & Directions',
  'Dining & Cafe',
  'Shopping & Numbers',
  'Work & Study',
  'Health & Emergency',
];

const CORE_PHRASES_BY_LANG: Record<LanguageId, Omit<SurvivalPhrase, 'languageId'>[]> = {
  de: [
    { id: 'de-p1', category: 'Greetings & Courtesy', phrase: 'Guten Morgen, wie geht es Ihnen?', pronunciation: 'goo-ten mor-gen, vee gayt es ee-nen', meaningEn: 'Good morning, how are you? (formal)', meaningUr: 'صبح بخیر، آپ کیسے ہیں؟', contextTipEn: 'Use "Ihnen" in offices, shops, and with strangers.' },
    { id: 'de-p2', category: 'Greetings & Courtesy', phrase: 'Vielen Dank für Ihre Hilfe.', pronunciation: 'fee-len dank fyoor ee-reh hil-feh', meaningEn: 'Thank you very much for your help.', meaningUr: 'آپ کی مدد کا بہت شکریہ۔', contextTipEn: 'Polite standard closing in conversations.' },
    { id: 'de-p3', category: 'Travel & Directions', phrase: 'Entschuldigung, wo ist der Bahnhof?', pronunciation: 'ent-shul-dee-gung, vo ist dair bahn-hohf', meaningEn: 'Excuse me, where is the train station?', meaningUr: 'معاف کیجیے، ریلوے اسٹیشن کہاں ہے؟', contextTipEn: 'Station is masculine (der Bahnhof).' },
    { id: 'de-p4', category: 'Travel & Directions', phrase: 'Wann fährt der nächste Zug ab?', pronunciation: 'van fairt dair nekh-steh tsook ap', meaningEn: 'When does the next train depart?', meaningUr: 'اگلی ٹرین کب روانہ ہوگی؟', contextTipEn: 'Separable verb "abfahren" splits "ab" to the end.' },
    { id: 'de-p5', category: 'Dining & Cafe', phrase: 'Ich hätte gern ein Wasser ohne Kohlensäure.', pronunciation: 'ikh het-teh gairn ayn vas-ser oh-neh koh-len-zoy-reh', meaningEn: 'I would like still water, please.', meaningUr: 'براہ کرم مجھے سادہ پانی چاہیے۔', contextTipEn: 'In Germany, default water is often sparkling ("mit Kohlensäure").' },
    { id: 'de-p6', category: 'Dining & Cafe', phrase: 'Die Rechnung, bitte.', pronunciation: 'dee rekh-nung, bit-teh', meaningEn: 'The bill, please.', meaningUr: 'بل لے آئیں، براہ کرم۔', contextTipEn: 'Say this when catching the server’s attention.' },
    { id: 'de-p7', category: 'Shopping & Numbers', phrase: 'Wie viel kostet das insgesamt?', pronunciation: 'vee feel kos-tet das ins-geh-zamt', meaningEn: 'How much does that cost in total?', meaningUr: 'اس کی کل قیمت کتنی ہے؟', contextTipEn: 'Works at bakeries, supermarkets, and ticket counters.' },
    { id: 'de-p8', category: 'Work & Study', phrase: 'Ich möchte einen Termin vereinbaren.', pronunciation: 'ikh mökh-teh ay-nen tair-meen fer-ayn-bah-ren', meaningEn: 'I would like to schedule an appointment.', meaningUr: 'میں ایک ملاقات کا وقت مقرر کرنا چاہتا ہوں۔', contextTipEn: 'Essential for offices, Bürgeramt, and clinics.' },
    { id: 'de-p9', category: 'Health & Emergency', phrase: 'Ich brauche dringend einen Arzt.', pronunciation: 'ikh brow-kheh dring-end ay-nen artst', meaningEn: 'I urgently need a doctor.', meaningUr: 'مجھے فوری طور پر ڈاکٹر کی ضرورت ہے۔', contextTipEn: 'Emergency ambulance in Germany: 112.' },
  ],
  ar: [
    { id: 'ar-p1', category: 'Greetings & Courtesy', phrase: 'السَّلَامُ عَلَيْكُمْ وَرَحْمَةُ اللَّهِ', pronunciation: 'as-sa-laa-mu a-lay-kum wa rah-ma-tul-lah', meaningEn: 'Peace be upon you and the mercy of God', meaningUr: 'آپ پر سلامتی اور اللہ کی رحمت ہو', contextTipEn: 'Universal warm greeting; reply with Wa alaykum as-salam.' },
    { id: 'ar-p2', category: 'Greetings & Courtesy', phrase: 'شُكْرًا جَزِيلًا، بَارَكَ اللَّهُ فِيكَ', pronunciation: 'shuk-ran ja-zee-lan, baa-ra-kal-la-hu feek', meaningEn: 'Thank you very much, may God bless you', meaningUr: 'بہت بہت شکریہ، اللہ آپ کو برکت دے', contextTipEn: 'Warm, respectful Arabic expression of gratitude.' },
    { id: 'ar-p3', category: 'Travel & Directions', phrase: 'لَوْ سَمَحْتَ، أَيْنَ مَحَطَّةُ الْقِطَارِ؟', pronunciation: 'law sa-maht, ay-na ma-hat-ta-tul qi-taar', meaningEn: 'Excuse me, where is the train station?', meaningUr: 'معاف کیجیے، ٹرین اسٹیشن کہاں ہے؟', contextTipEn: 'Start polite requests with "Law samaht" (male) or "Law samahti" (female).' },
    { id: 'ar-p4', category: 'Travel & Directions', phrase: 'كَمْ الْمَسَافَةُ إِلَى الْمَطَارِ؟', pronunciation: 'kam al-ma-saa-fa-tu i-lal ma-taar', meaningEn: 'How far is it to the airport?', meaningUr: 'ہوائی اڈہ کتنی دور ہے؟', contextTipEn: '"Al-Matar" means the airport.' },
    { id: 'ar-p5', category: 'Dining & Cafe', phrase: 'أُرِيدُ مَاءً بَارِدًا مِنْ فَضْلِكَ', pronunciation: 'u-ree-du maa-an baa-ri-dan min fad-lik', meaningEn: 'I would like cold water, please.', meaningUr: 'براہ کرم مجھے ٹھنڈا پانی دیں۔', contextTipEn: '"Min fadlik" means please.' },
    { id: 'ar-p6', category: 'Dining & Cafe', phrase: 'الْحِسَابُ مِنْ فَضْلِكَ', pronunciation: 'al-hi-saa-bu min fad-lik', meaningEn: 'The bill, please.', meaningUr: 'براہ کرم بل لے آئیں۔', contextTipEn: 'Clear polite way to ask for the check.' },
    { id: 'ar-p7', category: 'Shopping & Numbers', phrase: 'بِكَمْ هَذَا لَوْ سَمَحْتَ؟', pronunciation: 'bi-kam haa-dhaa law sa-maht', meaningEn: 'How much is this, please?', meaningUr: 'یہ کتنے کا ہے؟', contextTipEn: 'Essential market and shop phrase.' },
    { id: 'ar-p8', category: 'Work & Study', phrase: 'لَدَيَّ مَوْعِدٌ فِي السَّاعَةِ الْعَاشِرَةِ', pronunciation: 'la-day-ya maw-i-dun fis-saa-a-til aa-shi-rah', meaningEn: 'I have an appointment at ten o’clock.', meaningUr: 'میری دس بجے ملاقات طے ہے۔', contextTipEn: 'Maw‘id = appointment.' },
    { id: 'ar-p9', category: 'Health & Emergency', phrase: 'أَحْتَاجُ إِلَى طَبِيبٍ فَوْرًا', pronunciation: 'ah-taa-ju i-la ta-bee-bin faw-ran', meaningEn: 'I need a doctor immediately.', meaningUr: 'مجھے فوراً ڈاکٹر کی ضرورت ہے۔', contextTipEn: 'Tabib = doctor; Mustashfa = hospital.' },
  ],
  fr: [
    { id: 'fr-p1', category: 'Greetings & Courtesy', phrase: 'Bonjour, comment allez-vous ?', pronunciation: 'bohn-zhoor, ko-mahn ta-lay-voo', meaningEn: 'Hello, how are you?', meaningUr: 'السلام علیکم، آپ کیسے ہیں؟', contextTipEn: 'Always begin French shop interactions with "Bonjour".' },
    { id: 'fr-p2', category: 'Travel & Directions', phrase: 'Excusez-moi, où est la gare ?', pronunciation: 'eks-kyoo-zay mwah, oo ay la gar', meaningEn: 'Excuse me, where is the train station?', meaningUr: 'معاف کیجیے، ٹرین اسٹیشن کہاں ہے؟', contextTipEn: '"La gare" is train station; "le métro" is subway.' },
    { id: 'fr-p3', category: 'Dining & Cafe', phrase: 'L’addition, s’il vous plaît.', pronunciation: 'la-dee-syohn, seel voo play', meaningEn: 'The bill, please.', meaningUr: 'براہ کرم بل لے آئیں۔', contextTipEn: 'Ask directly when ready to pay.' },
    { id: 'fr-p4', category: 'Shopping & Numbers', phrase: 'Combien coûte ceci ?', pronunciation: 'kohm-byan koot suh-see', meaningEn: 'How much does this cost?', meaningUr: 'اس کی قیمت کیا ہے؟', contextTipEn: 'Helpful at markets and bakeries.' },
    { id: 'fr-p5', category: 'Work & Study', phrase: 'J’ai un rendez-vous cet après-midi.', pronunciation: 'zhay uhn rahn-day-voo set a-pray-mee-dee', meaningEn: 'I have an appointment this afternoon.', meaningUr: 'آج سہ پہر میری ملاقات ہے۔', contextTipEn: 'Rendez-vous = scheduled meeting.' },
    { id: 'fr-p6', category: 'Health & Emergency', phrase: 'J’ai besoin d’un médecin.', pronunciation: 'zhay buh-zwan duhn mayd-san', meaningEn: 'I need a doctor.', meaningUr: 'مجھے ڈاکٹر کی ضرورت ہے۔', contextTipEn: 'EU emergency number is 112.' },
  ],
  es: [
    { id: 'es-p1', category: 'Greetings & Courtesy', phrase: 'Buenos días, ¿cómo está usted?', pronunciation: 'bway-nos dee-as, ko-mo es-tah oos-ted', meaningEn: 'Good morning, how are you?', meaningUr: 'صبح بخیر، آپ کیسے ہیں؟', contextTipEn: 'Polite formal greeting across Spain & Latin America.' },
    { id: 'es-p2', category: 'Travel & Directions', phrase: 'Perdón, ¿dónde está la estación?', pronunciation: 'pair-don, don-day es-tah la es-ta-syon', meaningEn: 'Excuse me, where is the station?', meaningUr: 'معاف کیجیے، اسٹیشن کہاں ہے؟', contextTipEn: 'Use "estar" for physical locations.' },
    { id: 'es-p3', category: 'Dining & Cafe', phrase: 'La cuenta, por favor.', pronunciation: 'la kwen-ta, por fa-vor', meaningEn: 'The bill, please.', meaningUr: 'براہ کرم بل لے آئیں۔', contextTipEn: 'Standard restaurant phrase.' },
    { id: 'es-p4', category: 'Shopping & Numbers', phrase: '¿Cuánto cuesta esto?', pronunciation: 'kwan-to kwes-ta es-to', meaningEn: 'How much does this cost?', meaningUr: 'یہ کتنے کا ہے؟', contextTipEn: 'Quick everyday shopping question.' },
    { id: 'es-p5', category: 'Work & Study', phrase: 'Tengo una reunión a las diez.', pronunciation: 'ten-go oo-na ray-oo-nyon a las dyes', meaningEn: 'I have a meeting at ten.', meaningUr: 'دس بجے میری میٹنگ ہے۔', contextTipEn: 'Reunión = meeting.' },
    { id: 'es-p6', category: 'Health & Emergency', phrase: 'Necesito un médico ahora.', pronunciation: 'ne-se-see-to oon may-dee-ko a-o-ra', meaningEn: 'I need a doctor right now.', meaningUr: 'مجھے ابھی ڈاکٹر کی ضرورت ہے۔', contextTipEn: 'Emergency number in Spain: 112.' },
  ],
  it: [
    { id: 'it-p1', category: 'Greetings & Courtesy', phrase: 'Buongiorno, come sta?', pronunciation: 'bwon-jor-no, ko-meh stah', meaningEn: 'Good day, how are you?', meaningUr: 'سلام، آپ کیسے ہیں؟', contextTipEn: 'Polite formal greeting.' },
    { id: 'it-p2', category: 'Travel & Directions', phrase: 'Scusi, dov’è la stazione?', pronunciation: 'skoo-zee, do-veh la stat-syo-neh', meaningEn: 'Excuse me, where is the station?', meaningUr: 'معاف کیجیے، اسٹیشن کہاں ہے؟', contextTipEn: 'Scusi is formal excuse me.' },
    { id: 'it-p3', category: 'Dining & Cafe', phrase: 'Il conto, per favore.', pronunciation: 'eel kon-to, pair fa-vo-reh', meaningEn: 'The bill, please.', meaningUr: 'بل دیجیے، شکریہ۔', contextTipEn: 'Per favore = please.' },
    { id: 'it-p4', category: 'Shopping & Numbers', phrase: 'Quanto costa questo?', pronunciation: 'kwan-to kos-ta kwes-to', meaningEn: 'How much does this cost?', meaningUr: 'اس کی قیمت کتنی ہے؟', contextTipEn: 'Every Italian market uses this.' },
    { id: 'it-p5', category: 'Work & Study', phrase: 'Ho una riunione alle dieci.', pronunciation: 'o oo-na ryoo-nyo-ne al-le dye-chee', meaningEn: 'I have a meeting at ten.', meaningUr: 'دس بجے میری میٹنگ ہے۔', contextTipEn: 'Riunione = meeting; ufficio = office.' },
    { id: 'it-p6', category: 'Health & Emergency', phrase: 'Ho bisogno di un medico.', pronunciation: 'o bee-zon-yo dee oon meh-dee-ko', meaningEn: 'I need a doctor.', meaningUr: 'مجھے ڈاکٹر کی ضرورت ہے۔', contextTipEn: 'EU emergency: 112.' },
  ],
  pt: [
    { id: 'pt-p1', category: 'Greetings & Courtesy', phrase: 'Bom dia, tudo bem?', pronunciation: 'bohn jee-a, too-do beng', meaningEn: 'Good morning, how is everything?', meaningUr: 'صبح بخیر، سب خیریت ہے؟', contextTipEn: 'Reply cheerfully with "Tudo ótimo!".' },
    { id: 'pt-p2', category: 'Travel & Directions', phrase: 'Com licença, onde fica a estação?', pronunciation: 'kohn lee-sen-sa, ohn-jee fee-ka a es-ta-sown', meaningEn: 'Excuse me, where is the station?', meaningUr: 'معاف کیجیے، اسٹیشن کہاں ہے؟', contextTipEn: 'Com licença = excuse me politely.' },
    { id: 'pt-p3', category: 'Dining & Cafe', phrase: 'A conta, por favor.', pronunciation: 'a kohn-ta, por fa-vor', meaningEn: 'The check, please.', meaningUr: 'براہ کرم بل لے آئیں۔', contextTipEn: 'Used across Brazil and Portugal.' },
    { id: 'pt-p4', category: 'Shopping & Numbers', phrase: 'Quanto custa isto?', pronunciation: 'kwan-to koos-ta eesh-too', meaningEn: 'How much is this?', meaningUr: 'یہ کتنے کا ہے؟', contextTipEn: 'Very natural daily phrase.' },
    { id: 'pt-p5', category: 'Work & Study', phrase: 'Tenho uma reunião esta tarde.', pronunciation: 'ten-yo oo-ma he-oo-nyown es-ta tar-jee', meaningEn: 'I have a meeting this afternoon.', meaningUr: 'آج سہ پہر میری میٹنگ ہے۔', contextTipEn: 'Reunião = meeting.' },
    { id: 'pt-p6', category: 'Health & Emergency', phrase: 'Preciso de um médico.', pronunciation: 'pre-see-zo jee oon meh-jee-ko', meaningEn: 'I need a doctor.', meaningUr: 'مجھے ڈاکٹر کی ضرورت ہے۔', contextTipEn: 'Important emergency phrase.' },
  ],
  nl: [
    { id: 'nl-p1', category: 'Greetings & Courtesy', phrase: 'Goedemorgen, hoe gaat het met u?', pronunciation: 'khoo-deh-mor-khen, hoo khaat het met oo', meaningEn: 'Good morning, how are you?', meaningUr: 'صبح بخیر، آپ کیسے ہیں؟', contextTipEn: 'Dutch uses "u" for polite formal address.' },
    { id: 'nl-p2', category: 'Travel & Directions', phrase: 'Pardon, waar is het treinstation?', pronunciation: 'par-don, vaar is het trayn-sta-shon', meaningEn: 'Excuse me, where is the train station?', meaningUr: 'معاف کیجیے، ٹرین اسٹیشن کہاں ہے؟', contextTipEn: 'Stations are central hubs across NL.' },
    { id: 'nl-p3', category: 'Dining & Cafe', phrase: 'Mag ik de rekening, alstublieft?', pronunciation: 'makh ik deh ray-ke-ning, als-too-bleeft', meaningEn: 'May I have the bill, please?', meaningUr: 'کیا مجھے بل مل سکتا ہے؟', contextTipEn: 'Alstublieft = please.' },
    { id: 'nl-p4', category: 'Shopping & Numbers', phrase: 'Hoeveel kost dit?', pronunciation: 'hoo-vayl kost dit', meaningEn: 'How much does this cost?', meaningUr: 'اس کی قیمت کیا ہے؟', contextTipEn: 'Simple shopping question.' },
    { id: 'nl-p5', category: 'Work & Study', phrase: 'Ik heb om tien uur een afspraak.', pronunciation: 'ik hep om teen oor un af-spraak', meaningEn: 'I have an appointment at ten.', meaningUr: 'دس بجے میری ملاقات ہے۔', contextTipEn: 'Afspraak = appointment/meeting.' },
    { id: 'nl-p6', category: 'Health & Emergency', phrase: 'Ik heb een dokter nodig.', pronunciation: 'ik hep un dok-ter noh-dukh', meaningEn: 'I need a doctor.', meaningUr: 'مجھے ڈاکٹر کی ضرورت ہے۔', contextTipEn: 'Dutch emergency number is 112.' },
  ],
  tr: [
    { id: 'tr-p1', category: 'Greetings & Courtesy', phrase: 'Günaydın, nasılsınız?', pronunciation: 'gyoo-nay-dun, na-sul-su-nuz', meaningEn: 'Good morning, how are you?', meaningUr: 'صبح بخیر، آپ کیسے ہیں؟', contextTipEn: 'Reply: İyiyim, teşekkür ederim.' },
    { id: 'tr-p2', category: 'Travel & Directions', phrase: 'Affedersiniz, tren istasyonu nerede?', pronunciation: 'af-fe-der-si-niz, tren is-tas-yo-nu ne-re-de', meaningEn: 'Excuse me, where is the train station?', meaningUr: 'معاف کیجیے، ریلوے اسٹیشن کہاں ہے؟', contextTipEn: 'Nerede = where.' },
    { id: 'tr-p3', category: 'Dining & Cafe', phrase: 'Hesabı alabilir miyim, lütfen?', pronunciation: 'he-sa-bu a-la-bi-lir mi-yim, lyut-fen', meaningEn: 'Could I have the bill, please?', meaningUr: 'براہ کرم بل مل سکتا ہے؟', contextTipEn: 'Lütfen = please.' },
    { id: 'tr-p4', category: 'Shopping & Numbers', phrase: 'Bu ne kadar?', pronunciation: 'boo ne ka-dar', meaningEn: 'How much is this?', meaningUr: 'یہ کتنے کا ہے؟', contextTipEn: 'Short and polite.' },
    { id: 'tr-p5', category: 'Work & Study', phrase: 'Saat onda önemli bir toplantım var.', pronunciation: 'saat on-da ö-nem-li bir top-lan-tum var', meaningEn: 'I have an important meeting at ten.', meaningUr: 'دس بجے میری ایک اہم میٹنگ ہے۔', contextTipEn: 'Toplantı = meeting; randevu = appointment.' },
    { id: 'tr-p6', category: 'Health & Emergency', phrase: 'Acilen doktora ihtiyacım var.', pronunciation: 'a-ji-len dok-to-ra ih-ti-ya-jum var', meaningEn: 'I urgently need a doctor.', meaningUr: 'مجھے فوری طور پر ڈاکٹر کی ضرورت ہے۔', contextTipEn: 'Emergency number in Turkey: 112.' },
  ],
  ja: [
    { id: 'ja-p1', category: 'Greetings & Courtesy', phrase: 'おはようございます。お元気ですか。', pronunciation: 'o-ha-yo go-za-i-masu. o-gen-ki de-su ka', meaningEn: 'Good morning. How are you?', meaningUr: 'صبح بخیر، آپ کیسے ہیں؟', contextTipEn: 'Use "gozaimasu" for polite morning greeting.' },
    { id: 'ja-p2', category: 'Travel & Directions', phrase: 'すみません、駅はどこですか。', pronunciation: 'su-mi-ma-sen, e-ki wa do-ko de-su ka', meaningEn: 'Excuse me, where is the station?', meaningUr: 'معاف کیجیے، اسٹیشن کہاں ہے؟', contextTipEn: 'Sumimasen works for excuse me & thank you.' },
    { id: 'ja-p3', category: 'Dining & Cafe', phrase: 'お会計をお願いします。', pronunciation: 'o-kai-kei o o-ne-gai shi-masu', meaningEn: 'Check, please.', meaningUr: 'براہ کرم بل لے آئیں۔', contextTipEn: 'O-negai shimasu = please.' },
    { id: 'ja-p4', category: 'Shopping & Numbers', phrase: 'これはいくらですか。', pronunciation: 'ko-re wa i-ku-ra de-su ka', meaningEn: 'How much is this?', meaningUr: 'یہ کتنے کا ہے؟', contextTipEn: 'Ikura = how much.' },
    { id: 'ja-p5', category: 'Work & Study', phrase: '十時に会議があります。', pronunciation: 'jū-ji ni kai-gi ga a-ri-ma-su', meaningEn: 'I have a meeting at ten o’clock.', meaningUr: 'دس بجے میری میٹنگ ہے۔', contextTipEn: 'Kaigi = meeting; shiryou = documents.' },
    { id: 'ja-p6', category: 'Health & Emergency', phrase: '病院はどこですか。', pronunciation: 'byo-in wa do-ko de-su ka', meaningEn: 'Where is the hospital?', meaningUr: 'ہسپتال کہاں ہے؟', contextTipEn: 'Byouin = hospital.' },
  ],
  ko: [
    { id: 'ko-p1', category: 'Greetings & Courtesy', phrase: '안녕하세요, 잘 지내셨어요?', pronunciation: 'an-nyeong-ha-se-yo, jal ji-nae-syeo-sseo-yo', meaningEn: 'Hello, have you been well?', meaningUr: 'سلام، آپ خیریت سے ہیں؟', contextTipEn: 'Always end polite Korean with -yo.' },
    { id: 'ko-p2', category: 'Travel & Directions', phrase: '실례합니다, 역이 어디에 있어요?', pronunciation: 'sil-lye-ham-ni-da, yeog-i eo-di-e i-sseo-yo', meaningEn: 'Excuse me, where is the station?', meaningUr: 'معاف کیجیے، اسٹیشن کہاں ہے؟', contextTipEn: 'Sillyehamnida = excuse me.' },
    { id: 'ko-p3', category: 'Dining & Cafe', phrase: '계산서 좀 주세요.', pronunciation: 'gye-san-seo jom ju-se-yo', meaningEn: 'Please give me the bill.', meaningUr: 'براہ کرم بل دے دیں۔', contextTipEn: 'Juseyo = please give.' },
    { id: 'ko-p4', category: 'Shopping & Numbers', phrase: '이거 얼마예요?', pronunciation: 'i-geo eol-ma-ye-yo', meaningEn: 'How much is this?', meaningUr: 'یہ کتنے کا ہے؟', contextTipEn: 'Eolma = how much.' },
    { id: 'ko-p5', category: 'Work & Study', phrase: '오전 열 시에 회의가 있어요.', pronunciation: 'o-jeon yeol si-e hoe-ui-ga i-sseo-yo', meaningEn: 'There is a meeting at 10 AM.', meaningUr: 'صبح دس بجے میٹنگ ہے۔', contextTipEn: 'Hoe-ui = meeting; jaryo = materials.' },
    { id: 'ko-p6', category: 'Health & Emergency', phrase: '의사가 필요해요.', pronunciation: 'ui-sa-ga pi-ryo-hae-yo', meaningEn: 'I need a doctor.', meaningUr: 'مجھے ڈاکٹر کی ضرورت ہے۔', contextTipEn: 'Uisa = doctor; Byeongwon = hospital.' },
  ],
  ru: [
    { id: 'ru-p1', category: 'Greetings & Courtesy', phrase: 'Здравствуйте, как ваши дела?', pronunciation: 'zdra-stvuy-tye, kak va-shi dye-la', meaningEn: 'Hello, how are you? (formal)', meaningUr: 'سلام، آپ کا کیا حال ہے؟', contextTipEn: 'Standard polite Russian greeting.' },
    { id: 'ru-p2', category: 'Travel & Directions', phrase: 'Извините, где находится вокзал?', pronunciation: 'iz-vi-nee-tye, gdye na-kho-dit-sya vak-zal', meaningEn: 'Excuse me, where is the train station?', meaningUr: 'معاف کیجیے، ریلوے اسٹیشن کہاں ہے؟', contextTipEn: 'Izvinite = excuse me.' },
    { id: 'ru-p3', category: 'Dining & Cafe', phrase: 'Счёт, пожалуйста.', pronunciation: 'shchyot, pa-zha-luy-sta', meaningEn: 'The bill, please.', meaningUr: 'براہ کرم بل لے آئیں۔', contextTipEn: 'Pozhaluysta = please.' },
    { id: 'ru-p4', category: 'Shopping & Numbers', phrase: 'Сколько это стоит?', pronunciation: 'skol-ko e-to sto-it', meaningEn: 'How much does this cost?', meaningUr: 'اس کی قیمت کتنی ہے؟', contextTipEn: 'Practical daily question.' },
    { id: 'ru-p5', category: 'Work & Study', phrase: 'У нас встреча в десять часов.', pronunciation: 'oo nas fstrye-cha v dye-syat cha-sof', meaningEn: 'We have a meeting at ten o’clock.', meaningUr: 'ہماری دس بجے ملاقات ہے۔', contextTipEn: 'Vstrecha = meeting; ofis = office.' },
    { id: 'ru-p6', category: 'Health & Emergency', phrase: 'Мне нужен врач.', pronunciation: 'mnye noo-zhen vrach', meaningEn: 'I need a doctor.', meaningUr: 'مجھے ڈاکٹر کی ضرورت ہے۔', contextTipEn: 'Vrach = doctor.' },
  ],
  zh: [
    { id: 'zh-p1', category: 'Greetings & Courtesy', phrase: '你好，请问您贵姓？', pronunciation: 'nǐ hǎo, qǐng wèn nín guì xìng', meaningEn: 'Hello, may I ask your surname?', meaningUr: 'السلام علیکم، آپ کا نام کیا ہے؟', contextTipEn: 'Use "nín" instead of "nǐ" for respectful address.' },
    { id: 'zh-p2', category: 'Travel & Directions', phrase: '请问，火车站在哪里？', pronunciation: 'qǐng wèn, huǒ chē zhàn zài nǎ lǐ', meaningEn: 'Excuse me, where is the train station?', meaningUr: 'معاف کیجیے، ٹرین اسٹیشن کہاں ہے؟', contextTipEn: 'Qǐng wèn = excuse me, may I ask.' },
    { id: 'zh-p3', category: 'Dining & Cafe', phrase: '服务员，请结账。', pronunciation: 'fú wù yuán, qǐng jié zhàng', meaningEn: 'Waiter, the bill please.', meaningUr: 'براہ کرم بل لے آئیں۔', contextTipEn: 'Jié zhàng = settle the bill.' },
    { id: 'zh-p4', category: 'Shopping & Numbers', phrase: '这个多少钱？', pronunciation: 'zhè ge duō shǎo qián', meaningEn: 'How much is this?', meaningUr: 'یہ کتنے کا ہے؟', contextTipEn: 'Duō shǎo qián = how much money.' },
    { id: 'zh-p5', category: 'Work & Study', phrase: '我们十点有一个会议。', pronunciation: 'wǒ men shí diǎn yǒu yí ge huì yì', meaningEn: 'We have a meeting at ten o’clock.', meaningUr: 'ہماری دس بجے میٹنگ ہے۔', contextTipEn: 'Huì yì = meeting; bàngōngshì = office.' },
    { id: 'zh-p6', category: 'Health & Emergency', phrase: '我需要看医生。', pronunciation: 'wǒ xū yào kàn yī shēng', meaningEn: 'I need to see a doctor.', meaningUr: 'مجھے ڈاکٹر کو دکھانا ہے۔', contextTipEn: 'Yī shēng = doctor; Yī yuàn = hospital.' },
  ],
  sv: [
    { id: 'sv-p1', category: 'Greetings & Courtesy', phrase: 'God morgon, hur mår du?', pronunciation: 'goo mor-ron, hoor mor doo', meaningEn: 'Good morning, how are you?', meaningUr: 'صبح بخیر، آپ کیسے ہیں؟', contextTipEn: 'Reply: Jag mår bra, tack!' },
    { id: 'sv-p2', category: 'Travel & Directions', phrase: 'Ursäkta, var ligger tågstationen?', pronunciation: 'oor-shek-ta, var lig-ger tog-sta-shoo-nen', meaningEn: 'Excuse me, where is the train station?', meaningUr: 'معاف کیجیے، ریلوے اسٹیشن کہاں ہے؟', contextTipEn: 'Ursäkta = excuse me.' },
    { id: 'sv-p3', category: 'Dining & Cafe', phrase: 'Notan, tack.', pronunciation: 'noo-tan, tak', meaningEn: 'The bill, please.', meaningUr: 'براہ کرم بل لے آئیں۔', contextTipEn: 'Simple and polite.' },
    { id: 'sv-p4', category: 'Shopping & Numbers', phrase: 'Hur mycket kostar den här?', pronunciation: 'hoor myk-keh kos-tar den hair', meaningEn: 'How much does this cost?', meaningUr: 'اس کی قیمت کتنی ہے؟', contextTipEn: 'Works in any shop.' },
    { id: 'sv-p5', category: 'Work & Study', phrase: 'Jag har ett möte klockan tio.', pronunciation: 'yah har ett mö-teh klok-kan tee-o', meaningEn: 'I have a meeting at ten o’clock.', meaningUr: 'دس بجے میری میٹنگ ہے۔', contextTipEn: 'Ett möte = a meeting.' },
    { id: 'sv-p6', category: 'Health & Emergency', phrase: 'Jag behöver en läkare.', pronunciation: 'yah be-höh-ver en lay-ka-reh', meaningEn: 'I need a doctor.', meaningUr: 'مجھے ڈاکٹر کی ضرورت ہے۔', contextTipEn: 'Emergency number: 112.' },
  ],
  no: [
    { id: 'no-p1', category: 'Greetings & Courtesy', phrase: 'God morgen, hvordan har du det?', pronunciation: 'goo mor-gen, voor-dan har doo deh', meaningEn: 'Good morning, how are you?', meaningUr: 'صبح بخیر، آپ کیسے ہیں؟', contextTipEn: 'Takk = thank you.' },
    { id: 'no-p2', category: 'Travel & Directions', phrase: 'Unnskyld, hvor er togstasjonen?', pronunciation: 'oon-shyl, voor air tog-sta-shoo-nen', meaningEn: 'Excuse me, where is the train station?', meaningUr: 'معاف کیجیے، ریلوے اسٹیشن کہاں ہے؟', contextTipEn: 'Unnskyld = excuse me.' },
    { id: 'no-p3', category: 'Dining & Cafe', phrase: 'Kan jeg få regningen, takk?', pronunciation: 'kan yay faw ray-ning-en, tak', meaningEn: 'Can I have the bill, please?', meaningUr: 'کیا مجھے بل مل سکتا ہے؟', contextTipEn: 'Takk makes any request polite.' },
    { id: 'no-p4', category: 'Shopping & Numbers', phrase: 'Hvor mye koster denne?', pronunciation: 'voor my-eh kos-ter den-neh', meaningEn: 'How much does this cost?', meaningUr: 'اس کی قیمت کتنی ہے؟', contextTipEn: 'Everyday shopping phrase.' },
    { id: 'no-p5', category: 'Work & Study', phrase: 'Jeg har et møte klokken ti.', pronunciation: 'yay har et mö-teh klok-ken tee', meaningEn: 'I have a meeting at ten o’clock.', meaningUr: 'دس بجے میری میٹنگ ہے۔', contextTipEn: 'Et møte = a meeting.' },
    { id: 'no-p6', category: 'Health & Emergency', phrase: 'Jeg trenger en lege.', pronunciation: 'yay treng-er en lay-geh', meaningEn: 'I need a doctor.', meaningUr: 'مجھے ڈاکٹر کی ضرورت ہے۔', contextTipEn: 'Medical emergency: 113.' },
  ],
  pl: [
    { id: 'pl-p1', category: 'Greetings & Courtesy', phrase: 'Dzień dobry, jak się Pan/Pani ma?', pronunciation: 'jen dob-ri, yak shyeh pan/pa-ni ma', meaningEn: 'Good day, how are you? (formal)', meaningUr: 'سلام، آپ کیسے ہیں؟', contextTipEn: 'Use Pan (sir) or Pani (madam).' },
    { id: 'pl-p2', category: 'Travel & Directions', phrase: 'Przepraszam, gdzie jest dworzec?', pronunciation: 'pshe-pra-sham, gjeh yest dvo-zhets', meaningEn: 'Excuse me, where is the station?', meaningUr: 'معاف کیجیے، اسٹیشن کہاں ہے؟', contextTipEn: 'Przepraszam = excuse me / sorry.' },
    { id: 'pl-p3', category: 'Dining & Cafe', phrase: 'Poproszę o rachunek.', pronunciation: 'po-pro-sheh o ra-khoo-nek', meaningEn: 'The bill, please.', meaningUr: 'براہ کرم بل لے آئیں۔', contextTipEn: 'Poproszę = please bring / I ask for.' },
    { id: 'pl-p4', category: 'Shopping & Numbers', phrase: 'Ile to kosztuje?', pronunciation: 'ee-leh to kosh-too-yeh', meaningEn: 'How much does this cost?', meaningUr: 'یہ کتنے کا ہے؟', contextTipEn: 'Universal shopping phrase.' },
    { id: 'pl-p5', category: 'Work & Study', phrase: 'Mam spotkanie o dziesiątej.', pronunciation: 'mam spot-ka-nyeh o je-shon-tay', meaningEn: 'I have a meeting at ten.', meaningUr: 'دس بجے میری میٹنگ ہے۔', contextTipEn: 'Spotkanie = meeting.' },
    { id: 'pl-p6', category: 'Health & Emergency', phrase: 'Potrzebuję lekarza.', pronunciation: 'po-tshe-boo-yeh le-ka-zha', meaningEn: 'I need a doctor.', meaningUr: 'مجھے ڈاکٹر کی ضرورت ہے۔', contextTipEn: 'Emergency number in Poland: 112.' },
  ],
};

export function getPhrasebookForLanguage(languageId: LanguageId): SurvivalPhrase[] {
  const list = CORE_PHRASES_BY_LANG[languageId] ?? [];
  return list.map((item) => ({ ...item, languageId }));
}
