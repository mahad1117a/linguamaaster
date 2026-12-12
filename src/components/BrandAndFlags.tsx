import React from 'react';
import type { LanguageId } from '../types/academy';

export const LinguaMasterLogo: React.FC<{ className?: string }> = ({ className = 'w-8 h-8' }) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect width="64" height="64" rx="14" fill="#0F294A" />
    <circle cx="32" cy="30" r="18" stroke="#1D4ED8" strokeWidth="1.5" opacity="0.55" />
    <ellipse cx="32" cy="30" rx="9" ry="18" stroke="#14B8A6" strokeWidth="1.25" opacity="0.65" />
    <path d="M15 30H49M18 22H46M18 38H46" stroke="#1D4ED8" strokeWidth="1.2" opacity="0.45" />
    <path
      d="M14 27C14 24.8 15.8 23 18 23H30C31.1 23 32 23.9 32 25V46C32 44.9 31.1 44 30 44H18C15.8 44 14 42.2 14 40V27Z"
      fill="#FFFFFF"
    />
    <path
      d="M50 27C50 24.8 48.2 23 46 23H34C32.9 23 32 23.9 32 25V46C32 44.9 32.9 44 34 44H46C48.2 44 50 42.2 50 40V27Z"
      fill="#E2E8F0"
    />
    <path
      d="M19 29H27M19 34H27M37 29H45M37 34H45"
      stroke="#0F294A"
      strokeWidth="2"
      strokeLinecap="round"
    />
    <path
      d="M38 11H50C52.2 11 54 12.8 54 15V21C54 23.2 52.2 25 50 25H44L39 29V25H38C35.8 25 34 23.2 34 21V15C34 12.8 35.8 11 38 11Z"
      fill="#0D9488"
    />
    <circle cx="40.5" cy="18" r="1.3" fill="#FFFFFF" />
    <circle cx="44.5" cy="18" r="1.3" fill="#FFFFFF" />
    <circle cx="48.5" cy="18" r="1.3" fill="#FFFFFF" />
  </svg>
);

export const CountryFlag: React.FC<{ languageId: LanguageId; className?: string }> = ({
  languageId,
  className = 'w-10 h-7 rounded border border-slate-200 dark:border-slate-700 shrink-0',
}) => {
  switch (languageId) {
    case 'de':
      return (
        <svg viewBox="0 0 30 20" className={className} aria-label="Germany flag">
          <rect width="30" height="6.7" y="0" fill="#111827" />
          <rect width="30" height="6.7" y="6.7" fill="#DC2626" />
          <rect width="30" height="6.7" y="13.3" fill="#FACC15" />
        </svg>
      );
    case 'fr':
      return (
        <svg viewBox="0 0 30 20" className={className} aria-label="France flag">
          <rect width="10" height="20" x="0" fill="#1D4ED8" />
          <rect width="10" height="20" x="10" fill="#FFFFFF" />
          <rect width="10" height="20" x="20" fill="#DC2626" />
        </svg>
      );
    case 'ar':
      return (
        <svg viewBox="0 0 30 20" className={className} aria-label="Arabic flag">
          <rect width="30" height="20" fill="#15803D" />
          <rect x="7" y="9" width="16" height="1.8" rx="0.9" fill="#FFFFFF" />
          <circle cx="15" cy="6.8" r="2" fill="#FFFFFF" />
        </svg>
      );
    case 'es':
      return (
        <svg viewBox="0 0 30 20" className={className} aria-label="Spain flag">
          <rect width="30" height="5" y="0" fill="#DC2626" />
          <rect width="30" height="10" y="5" fill="#FACC15" />
          <rect width="30" height="5" y="15" fill="#DC2626" />
        </svg>
      );
    case 'it':
      return (
        <svg viewBox="0 0 30 20" className={className} aria-label="Italy flag">
          <rect width="10" height="20" x="0" fill="#16A34A" />
          <rect width="10" height="20" x="10" fill="#FFFFFF" />
          <rect width="10" height="20" x="20" fill="#DC2626" />
        </svg>
      );
    case 'pt':
      return (
        <svg viewBox="0 0 30 20" className={className} aria-label="Portugal flag">
          <rect width="12" height="20" x="0" fill="#15803D" />
          <rect width="18" height="20" x="12" fill="#DC2626" />
          <circle cx="12" cy="10" r="4" fill="#FACC15" />
        </svg>
      );
    case 'nl':
      return (
        <svg viewBox="0 0 30 20" className={className} aria-label="Netherlands flag">
          <rect width="30" height="6.7" y="0" fill="#B91C1C" />
          <rect width="30" height="6.7" y="6.7" fill="#FFFFFF" />
          <rect width="30" height="6.7" y="13.3" fill="#1D4ED8" />
        </svg>
      );
    case 'tr':
      return (
        <svg viewBox="0 0 30 20" className={className} aria-label="Turkey flag">
          <rect width="30" height="20" fill="#DC2626" />
          <circle cx="12.5" cy="10" r="4.5" fill="#FFFFFF" />
          <circle cx="13.8" cy="10" r="3.6" fill="#DC2626" />
          <circle cx="18.2" cy="10" r="1.4" fill="#FFFFFF" />
        </svg>
      );
    case 'ja':
      return (
        <svg viewBox="0 0 30 20" className={className} aria-label="Japan flag">
          <rect width="30" height="20" fill="#FFFFFF" />
          <circle cx="15" cy="10" r="5.5" fill="#DC2626" />
        </svg>
      );
    case 'ko':
      return (
        <svg viewBox="0 0 30 20" className={className} aria-label="South Korea flag">
          <rect width="30" height="20" fill="#FFFFFF" />
          <path d="M15 5 A5 5 0 0 1 15 15 A2.5 2.5 0 0 1 15 10 A2.5 2.5 0 0 0 15 5 Z" fill="#DC2626" />
          <path d="M15 15 A5 5 0 0 1 15 5 A2.5 2.5 0 0 1 15 10 A2.5 2.5 0 0 0 15 15 Z" fill="#1D4ED8" />
        </svg>
      );
    case 'ru':
      return (
        <svg viewBox="0 0 30 20" className={className} aria-label="Russia flag">
          <rect width="30" height="6.7" y="0" fill="#FFFFFF" />
          <rect width="30" height="6.7" y="6.7" fill="#1D4ED8" />
          <rect width="30" height="6.7" y="13.3" fill="#DC2626" />
        </svg>
      );
    case 'zh':
      return (
        <svg viewBox="0 0 30 20" className={className} aria-label="China flag">
          <rect width="30" height="20" fill="#DC2626" />
          <circle cx="7" cy="6" r="2.2" fill="#FACC15" />
          <circle cx="11.5" cy="4" r="0.8" fill="#FACC15" />
          <circle cx="12.5" cy="6.2" r="0.8" fill="#FACC15" />
          <circle cx="11.5" cy="8.5" r="0.8" fill="#FACC15" />
        </svg>
      );
    case 'sv':
      return (
        <svg viewBox="0 0 30 20" className={className} aria-label="Sweden flag">
          <rect width="30" height="20" fill="#0284C7" />
          <rect width="30" height="4" y="8" fill="#FACC15" />
          <rect width="4" height="20" x="8" fill="#FACC15" />
        </svg>
      );
    case 'no':
      return (
        <svg viewBox="0 0 30 20" className={className} aria-label="Norway flag">
          <rect width="30" height="20" fill="#DC2626" />
          <rect width="30" height="5" y="7.5" fill="#FFFFFF" />
          <rect width="5" height="20" x="7.5" fill="#FFFFFF" />
          <rect width="30" height="2.6" y="8.7" fill="#1E3A8A" />
          <rect width="2.6" height="20" x="8.7" fill="#1E3A8A" />
        </svg>
      );
    case 'pl':
      return (
        <svg viewBox="0 0 30 20" className={className} aria-label="Poland flag">
          <rect width="30" height="10" y="0" fill="#FFFFFF" />
          <rect width="30" height="10" y="10" fill="#DC2626" />
        </svg>
      );
  }
};
