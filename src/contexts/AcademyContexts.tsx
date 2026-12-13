import React, { createContext, useContext } from 'react';
import type {
  CustomCurriculumPack,
  DailyLearningStat,
  LanguageId,
  LanguagePackStatus,
  MistakeRecord,
  RevisionHistoryEntry,
  RevisionItem,
  UserProfile,
} from '../types/academy';

export interface AuthAndSettingsContextValue {
  profile: UserProfile;
  updateProfile: (updated: UserProfile) => void;
  packStatuses: Record<LanguageId, LanguagePackStatus>;
  customPacks: CustomCurriculumPack[];
}

export interface LearningProgressContextValue {
  revisions: RevisionItem[];
  revisionHistory: RevisionHistoryEntry[];
  mistakes: MistakeRecord[];
  dailyStats: DailyLearningStat[];
}

export interface ActiveSessionContextValue {
  activeTab: string;
  isOnline: boolean;
  focusSecondsLeft: number;
  focusRunning: boolean;
  setFocusRunning: React.Dispatch<React.SetStateAction<boolean>>;
  resetFocusTimer: () => void;
}

export const AuthAndSettingsContext = createContext<AuthAndSettingsContextValue | null>(null);
export const LearningProgressContext = createContext<LearningProgressContextValue | null>(null);
export const ActiveSessionContext = createContext<ActiveSessionContextValue | null>(null);

export function useAuthAndSettings(): AuthAndSettingsContextValue | null {
  return useContext(AuthAndSettingsContext);
}

export function useLearningProgress(): LearningProgressContextValue | null {
  return useContext(LearningProgressContext);
}

export function useActiveSession(): ActiveSessionContextValue | null {
  return useContext(ActiveSessionContext);
}
