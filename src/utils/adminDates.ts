/** Dates as people in India read them, whatever the time zone of the computer. A missing date is a dash. */
const show = (value: unknown, options: Intl.DateTimeFormatOptions): string => {
  const date = value ? new Date(value as string) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', ...options }) : '—';
};

const DAY: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' };
const TIME: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' };

export const showDate = (value: unknown): string => show(value, DAY);
export const showTime = (value: unknown): string => show(value, TIME);
export const showDateTime = (value: unknown): string => show(value, { ...DAY, ...TIME });
