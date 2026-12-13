import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Search, Zap } from 'lucide-react';
import { APP_VERSION } from '../constants/version';
import { LANGUAGE_CATALOG } from '../data/languages';
import type {
  CEFRLevel,
  ExplanationLang,
  LanguageId,
  LearningInterest,
  UserProfile,
} from '../types/academy';
import { CountryFlag, LinguaMasterLogo } from './BrandAndFlags';
import { Footer } from './Footer';

interface OnboardingWizardProps {
  profile: UserProfile;
  onComplete: (updated: UserProfile) => void;
  onRunPlacementTest: (updated: UserProfile) => void;
}

const INTEREST_OPTIONS: { id: LearningInterest; label: string; labelUr: string }[] = [
  { id: 'vocabulary', label: 'Vocabulary & Smart Connections', labelUr: 'ذخیرہ الفاظ اور باہمی روابط' },
  { id: 'grammar', label: 'Grammar Academy', labelUr: 'قواعدِ زبان' },
  { id: 'pronunciation', label: 'Alphabet & Pronunciation', labelUr: 'حروف اور تلفظ' },
  { id: 'listening', label: 'Listening Comprehension', labelUr: 'سننے کی مشق' },
  { id: 'reading', label: 'Reading Academy', labelUr: 'پڑھنے کی مہارت' },
  { id: 'writing', label: 'Guided Writing', labelUr: 'لکھنے کی مشق' },
  { id: 'speaking', label: 'Speaking Lab', labelUr: 'بولنے کی مشق' },
];

export const OnboardingWizard: React.FC<OnboardingWizardProps> = ({
  profile,
  onComplete,
  onRunPlacementTest,
}) => {
  const [step, setStep] = useState(1);
  const [name, setName] = useState(profile.name === 'Learner' ? '' : profile.name);
  const [explanationLang, setExplanationLang] = useState<ExplanationLang>(profile.explanationLang);
  const [activeLanguageId, setActiveLanguageId] = useState<LanguageId>(profile.activeLanguageId);
  const [startingLevel, setStartingLevel] = useState<'zero' | CEFRLevel>('A1');
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState<UserProfile['dailyGoalMinutes']>(
    profile.dailyGoalMinutes
  );
  const [interests, setInterests] = useState<LearningInterest[]>(profile.interests);
  const [langSearch, setLangSearch] = useState('');

  const filteredLanguages = useMemo(() => {
    const q = langSearch.trim().toLowerCase();
    if (!q) return LANGUAGE_CATALOG;
    return LANGUAGE_CATALOG.filter(
      (l) =>
        l.englishName.toLowerCase().includes(q) ||
        l.nativeName.toLowerCase().includes(q) ||
        l.id.toLowerCase().includes(q)
    );
  }, [langSearch]);

  const toggleInterest = (interest: LearningInterest) => {
    setInterests((prev) =>
      prev.includes(interest) ? prev.filter((i) => i !== interest) : [...prev, interest]
    );
  };

  const buildUpdatedProfile = (): UserProfile => {
    const chosenLevel: CEFRLevel = startingLevel === 'zero' ? 'A1' : startingLevel;
    return {
      ...profile,
      name: name.trim() || 'Learner',
      explanationLang,
      activeLanguageId,
      dailyGoalMinutes,
      interests: interests.length > 0 ? interests : ['vocabulary', 'grammar'],
      onboardingCompleted: true,
      progressByLanguage: {
        ...profile.progressByLanguage,
        [activeLanguageId]: {
          ...(profile.progressByLanguage?.[activeLanguageId] ?? {
            completedLessons: [],
            completedGrammar: [],
            completedReading: [],
            completedWriting: [],
            passedExams: [],
            practiceAccuracy: 0,
            totalMinutes: 0,
          }),
          currentLevel: chosenLevel,
        },
      },
    };
  };

  return (
    <div className="min-h-dvh-safe flex flex-col bg-[#F8FAFC] dark:bg-[#0B1120]">
      <div className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-3xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-10 shadow-sm">
        <div className="flex items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <LinguaMasterLogo className="w-10 h-10 shrink-0" />
            <div>
              <h1 className="text-xl font-semibold text-[#0F294A] dark:text-white tracking-tight">
                LinguaMaster
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Every Language. From Zero to Fluent. · v{APP_VERSION}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            <span>Step {step} of 6</span>
            <button
              type="button"
              onClick={() => onComplete(buildUpdatedProfile())}
              className="min-h-[44px] px-2 text-[#1D4ED8] dark:text-blue-400 hover:underline font-medium"
            >
              Skip setup
            </button>
          </div>
        </div>

        {/* Interactive Step Jump Bar */}
        <div className="grid grid-cols-6 gap-1.5 pt-4">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setStep(n)}
              aria-label={`Jump to step ${n}`}
              className={`h-1.5 rounded-full transition-colors ${
                n <= step ? 'bg-[#0D9488]' : 'bg-slate-200 dark:bg-slate-800'
              }`}
            />
          ))}
        </div>

        <div className="py-8">
          {step === 1 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-2xl font-semibold text-slate-900 dark:text-white text-balance">
                  Welcome to your offline-first language academy
                </h2>
                <p className="mt-2 text-slate-600 dark:text-slate-300 leading-relaxed">
                  Learn from absolute zero (alphabet, mouth position, and pronunciation) up to CEFR B2 with clear English and Urdu explanations—without mandatory subscriptions or internet reliance.
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-2">
                  Your Name (stored locally on this device)
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Bilal, Ayesha, or Learner"
                  className="w-full px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                />
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                <div className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-amber-500" />
                  Quick-Start Express Profiles (1 click to enter academy)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      onComplete({
                        ...buildUpdatedProfile(),
                        activeLanguageId: 'de',
                        explanationLang: 'en',
                        dailyGoalMinutes: 20,
                      })
                    }
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-[#0D9488] text-left text-xs"
                  >
                    <div className="font-semibold text-slate-900 dark:text-white">
                      German A1–B2 Academy · English
                    </div>
                    <div className="text-slate-500 mt-0.5">20 min/day · Complete A1–B2 track</div>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onComplete({
                        ...buildUpdatedProfile(),
                        activeLanguageId: 'ar',
                        explanationLang: 'ur',
                        dailyGoalMinutes: 20,
                      })
                    }
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-[#0D9488] text-left text-xs"
                  >
                    <div className="font-semibold text-slate-900 dark:text-white">
                      Arabic + Harakat · Urdu &amp; English
                    </div>
                    <div className="text-slate-500 mt-0.5">20 min/day · Bilingual RTL mode</div>
                  </button>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-2xl font-semibold text-slate-900 dark:text-white">
                  Choose your explanation language
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  You can toggle between English and Urdu instantly on any lesson screen.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <button
                  type="button"
                  onClick={() => setExplanationLang('en')}
                  className={`p-5 rounded-xl border text-left transition-colors ${
                    explanationLang === 'en'
                      ? 'border-[#0D9488] bg-[#0D9488]/5 dark:bg-[#0D9488]/10'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                  }`}
                >
                  <div className="font-semibold text-slate-900 dark:text-white">English Explanations</div>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                    Clear English grammar rules, pronunciation tips, and Urdu glosses available on toggle.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setExplanationLang('ur')}
                  className={`p-5 rounded-xl border text-left transition-colors ${
                    explanationLang === 'ur'
                      ? 'border-[#0D9488] bg-[#0D9488]/5 dark:bg-[#0D9488]/10'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                  }`}
                >
                  <div className="font-semibold text-slate-900 dark:text-white">
                    Urdu + English Bilingual (<span className="font-urdu" lang="ur" dir="rtl">اردو وضاحت</span>)
                  </div>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 font-urdu" lang="ur" dir="rtl">
                    انگریزی انٹرفیس کے ساتھ ہر سبق، تلفظ اور گرامر کی مکمل اردو وضاحت۔
                  </p>
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-2xl font-semibold text-slate-900 dark:text-white">
                  Select your primary target language
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  All 15 supported languages include full A1–B2 Academy tracks, 2,300+ vocabulary words, 13+ grammar topics, and CEFR practice exams. You can switch languages anytime without losing progress.
                </p>
              </div>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={langSearch}
                  onChange={(e) => setLangSearch(e.target.value)}
                  placeholder="Filter 15 supported languages (e.g. Arabic, German, Japanese)..."
                  className="w-full ps-9 pe-4 py-2.5 min-h-[44px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[340px] overflow-y-auto pe-1">
                {filteredLanguages.map((lang) => (
                  <button
                    key={lang.id}
                    type="button"
                    onClick={() => setActiveLanguageId(lang.id)}
                    className={`p-3.5 rounded-xl border text-left transition-colors flex items-start gap-3 ${
                      activeLanguageId === lang.id
                        ? 'border-[#0D9488] bg-[#0D9488]/5 dark:bg-[#0D9488]/10'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                    }`}
                  >
                    <CountryFlag languageId={lang.id} className="w-8 h-6 rounded shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                        {lang.englishName} · {lang.nativeName}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {lang.curriculumScope === 'deep-a1-b2' ? 'Full A1–B2 Academy' : 'Starter Track'}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-2xl font-semibold text-slate-900 dark:text-white">
                  Where would you like to start?
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  Beginners can start from zero (alphabet & sounds) or take a quick placement check.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  { id: 'zero' as const, title: 'Start from Zero', desc: 'Alphabet, letter sounds, IPA, and first words' },
                  { id: 'A1' as const, title: 'CEFR A1 — Absolute Beginner', desc: 'Basic articles, numbers, greetings, present tense' },
                  { id: 'A2' as const, title: 'CEFR A2 — Elementary', desc: 'Past/future forms, modals, everyday situations' },
                  { id: 'B1' as const, title: 'CEFR B1 — Intermediate', desc: 'Subordinate clauses, work, study, independent reading' },
                  { id: 'B2' as const, title: 'CEFR B2 — Upper Intermediate', desc: 'Passive voice, formal writing, academic fluency' },
                ].map((lvl) => (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => setStartingLevel(lvl.id)}
                    className={`p-4 rounded-xl border text-left transition-colors ${
                      startingLevel === lvl.id
                        ? 'border-[#0D9488] bg-[#0D9488]/5 dark:bg-[#0D9488]/10'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                    }`}
                  >
                    <div className="font-semibold text-sm text-slate-900 dark:text-white">{lvl.title}</div>
                    <div className="text-xs text-slate-600 dark:text-slate-400 mt-1">{lvl.desc}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-2xl font-semibold text-slate-900 dark:text-white">
                  Daily study goal
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  Consistent short sessions build long-term memory faster with SM-2 revision.
                </p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {([10, 20, 30, 45, 60] as const).map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setDailyGoalMinutes(mins)}
                    className={`py-4 px-3 rounded-xl border text-center transition-colors tabular-nums ${
                      dailyGoalMinutes === mins
                        ? 'border-[#0D9488] bg-[#0D9488]/5 dark:bg-[#0D9488]/10 text-[#0F294A] dark:text-[#5EEAD4]'
                        : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div className="text-xl font-semibold">{mins}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">min / day</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 6 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-2xl font-semibold text-slate-900 dark:text-white">
                  Your learning interests
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  Select the skills you want emphasized on your personalized dashboard.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {INTEREST_OPTIONS.map((opt) => {
                  const selected = interests.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => toggleInterest(opt.id)}
                      className={`p-3.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors ${
                        selected
                          ? 'border-[#0D9488] bg-[#0D9488]/5 dark:bg-[#0D9488]/10'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <div>
                        <div className="text-sm font-medium text-slate-900 dark:text-white">
                          {opt.label}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 font-urdu" lang="ur" dir="rtl">
                          {opt.labelUr}
                        </div>
                      </div>
                      <span
                        className={`w-5 h-5 rounded flex items-center justify-center border ${
                          selected
                            ? 'bg-[#0D9488] border-[#0D9488] text-white'
                            : 'border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {selected && <Check className="w-3.5 h-3.5" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className="px-4 py-2.5 min-h-[44px] rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 disabled:opacity-40 flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>

          <div className="flex items-center gap-3">
            {step === 6 && (
              <button
                type="button"
                onClick={() => onRunPlacementTest(buildUpdatedProfile())}
                className="px-4 py-2.5 min-h-[44px] rounded-lg border border-[#1D4ED8] text-[#1D4ED8] dark:text-blue-400 dark:border-blue-500 text-sm font-medium hover:bg-blue-50 dark:hover:bg-blue-950/40 whitespace-nowrap shrink-0"
              >
                Take Placement Test
              </button>
            )}
            {step < 6 ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(6, s + 1))}
                className="px-5 py-2.5 min-h-[44px] rounded-lg bg-[#0F294A] hover:bg-[#173B69] text-white text-sm font-medium flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                Continue
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onComplete(buildUpdatedProfile())}
                className="px-5 py-2.5 min-h-[44px] rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-sm font-medium flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                Open My Academy
                <Check className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
      </div>
      <Footer />
    </div>
  );
};
