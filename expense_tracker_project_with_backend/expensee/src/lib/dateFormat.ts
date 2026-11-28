/**
 * The date order chosen in Settings.
 *
 * Saved values are 'DMY', 'MDY' or 'YMD'. Older accounts hold 'MM/DD/YYYY' (the
 * registration default) or similar strings that the app never applied: dates have
 * always been shown day first. Those legacy values therefore mean 'DMY', so nobody's
 * dates flip until they pick an order in Settings.
 */
export type DateOrder = 'DMY' | 'MDY' | 'YMD';

export const DATE_ORDERS: { value: DateOrder; label: string }[] = [
  { value: 'DMY', label: 'Day / month / year' },
  { value: 'MDY', label: 'Month / day / year' },
  { value: 'YMD', label: 'Year-month-day' },
];

// Same key userStorage.cacheSettings writes; read directly to avoid an import cycle.
const SETTINGS_CACHE_KEY = 'expense_tracker_settings_cache';

export const toDateOrder = (value: unknown): DateOrder =>
  value === 'MDY' || value === 'YMD' ? value : 'DMY';

export function getDateOrder(): DateOrder {
  try {
    const raw = globalThis.localStorage?.getItem(SETTINGS_CACHE_KEY);
    return toDateOrder(raw ? JSON.parse(raw).dateFormat : undefined);
  } catch {
    return 'DMY';
  }
}

/** Formats day, month and year parts in the chosen order. */
export function orderDate(day: string, month: string, year: string, order: DateOrder = getDateOrder()) {
  if (order === 'MDY') return `${month}/${day}/${year}`;
  if (order === 'YMD') return `${year}-${month}-${day}`;
  return `${day}/${month}/${year}`;
}
