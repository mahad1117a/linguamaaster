import React from 'react';

interface SkeletonLoaderProps {
  label?: string;
}

export const SkeletonLoader: React.FC<SkeletonLoaderProps> = ({
  label = 'Loading workspace...',
}) => {
  return (
    <div
      className="space-y-6 animate-pulse"
      role="status"
      aria-live="polite"
      aria-label={label}
    >
      <div className="rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-6 space-y-4">
        <div className="h-5 w-48 rounded bg-slate-200 dark:bg-slate-800" />
        <div className="h-4 w-3/4 rounded bg-slate-100 dark:bg-slate-900" />
        <div className="flex gap-3 pt-2">
          <div className="h-11 w-32 rounded-xl bg-slate-200 dark:bg-slate-800" />
          <div className="h-11 w-28 rounded-xl bg-slate-100 dark:bg-slate-900" />
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((n) => (
          <div
            key={n}
            className="h-28 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5 space-y-2.5"
          >
            <div className="h-3 w-20 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-7 w-16 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-3 w-24 rounded bg-slate-100 dark:bg-slate-900" />
          </div>
        ))}
      </div>
      <span className="sr-only">{label}</span>
    </div>
  );
};
