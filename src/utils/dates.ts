function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/**
 * Returns the calendar key (YYYY-MM-DD) in the device's local timezone.
 * Activity history stores this key at event time so streaks do not shift
 * when a timestamp is later rendered in another timezone.
 */
export function toLocalDateKey(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function startOfLocalDay(value: Date = new Date()): Date {
  const date = new Date(value.getTime());
  date.setHours(0, 0, 0, 0);
  return date;
}

export function addLocalDays(value: Date, days: number): Date {
  const date = startOfLocalDay(value);
  date.setDate(date.getDate() + days);
  return date;
}
