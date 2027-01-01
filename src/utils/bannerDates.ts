/** Banners run on whole days in India time, from the start of the start date to the end of the expiry date. */
const INDIA_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** The date in India as YYYY-MM-DD, the form that date fields use. */
export const toIndiaDate = (value: string | number | Date = Date.now()): string => {
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? new Date(time + INDIA_OFFSET_MS).toISOString().slice(0, 10) : '';
};

export const indiaDateInDays = (days: number): string => toIndiaDate(Date.now() + days * 86_400_000);

export const bannerStartTime = (date: string): string => new Date(`${date}T00:00:00+05:30`).toISOString();
export const bannerEndTime = (date: string): string => new Date(`${date}T23:59:59.999+05:30`).toISOString();

/** DD/MM/YYYY in India, whatever time zone the device is in. */
export const formatBannerDate = (value?: string | null): string =>
  value ? toIndiaDate(value).split('-').reverse().join('/') : '';
