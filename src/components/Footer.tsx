import React from 'react';
import { Mail } from 'lucide-react';
import { APP_VERSION } from '../constants/version';

export const Footer: React.FC = () => {
  return (
    <footer className="w-full border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
          <span className="font-semibold text-[#0F294A] dark:text-white">
            LinguaMaster v{APP_VERSION}
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
            ·
          </span>
          <span>Created by Mahad Hussain</span>
        </div>

        <a
          href="mailto:mahad59632@gmail.com"
          className="inline-flex items-center gap-1.5 min-h-[44px] md:min-h-0 px-2 md:px-0 font-medium text-[#0D9488] hover:text-[#0F766E] dark:text-teal-400 dark:hover:text-teal-300 hover:underline underline-offset-2 transition-colors"
        >
          <Mail className="w-3.5 h-3.5 shrink-0" />
          <span>mahad59632@gmail.com</span>
        </a>
      </div>
    </footer>
  );
};
