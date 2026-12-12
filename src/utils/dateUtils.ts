/**
 * Returns local calendar date formatted as YYYY-MM-DD, avoiding UTC midnight drift.
 */
export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Returns local date keys for the last N days ending today (oldest first).
 */
export function getLastNLocalDateKeys(days: number, now: Date = new Date()): { key: string; label: string }[] {
  const result: { key: string; label: string }[] = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    result.push({
      key: getLocalDateKey(dt),
      label: dt.toLocaleDateString('en-US', { weekday: 'short' }),
    });
  }
  return result;
}
