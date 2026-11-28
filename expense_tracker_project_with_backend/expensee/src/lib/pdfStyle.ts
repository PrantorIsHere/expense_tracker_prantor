/**
 * Shared look and formatting for the voucher and the transaction statement PDFs:
 * white paper, near-black text, one muted accent, fine rules and Helvetica, so both
 * documents read the same and stay legible in grayscale.
 */
import type { jsPDF } from 'jspdf';
import { getUserSettingsSync } from './storage';
import { DHAKA_TIME_ZONE, formatDateDhaka } from './dhakaTime';
import { orderDate } from './dateFormat';

export type RGB = [number, number, number];

export const PDF_FONT = 'helvetica';

export const PDF_COLOR = {
  ink: [26, 29, 33] as RGB,
  muted: [92, 99, 110] as RGB,
  rule: [200, 206, 213] as RGB,
  /** Muted teal from the app's primary color; the only accent on the page. */
  accent: [16, 104, 110] as RGB,
  white: [255, 255, 255] as RGB,
  black: [0, 0, 0] as RGB,
};

/** Millimetres in one typographic point. */
export const PT = 0.352778;

export function setType(pdf: jsPDF, size: number, style: 'normal' | 'bold' = 'normal', color: RGB = PDF_COLOR.ink) {
  pdf.setFont(PDF_FONT, style);
  pdf.setFontSize(size);
  pdf.setTextColor(color[0], color[1], color[2]);
}

export function hairline(pdf: jsPDF, x1: number, y1: number, x2: number, y2: number, color: RGB = PDF_COLOR.rule, width = 0.18) {
  pdf.setDrawColor(color[0], color[1], color[2]);
  pdf.setLineWidth(width);
  pdf.line(x1, y1, x2, y2);
}

/** Line height in millimetres for a font size in points. */
export const lineHeight = (sizePt: number, factor = 1.25) => sizePt * factor * PT;

// ── Text ─────────────────────────────────────────────────────────────────────

// jsPDF's built-in fonts print Windows-1252 only. A single character outside that set
// (an arrow, the minus sign, the taka sign) makes jsPDF re-encode the whole string,
// which then prints as spaced-out garbage. Map the usual suspects to plain text.
const CP1252_EXTRA = '\u20ac\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\u017d\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\u017e\u0178';
const REPLACEMENTS: [RegExp, string][] = [
  [/\s*[\u2192\u27f6\u2794\u279d\u279e\u21d2]\s*/g, ' to '],
  [/[\u2212\u2012]/g, '-'],
  [/\u09f3\s*/g, 'BDT '],
  [/\u20b9\s*/g, 'INR '],
  [/[\u200b-\u200d\ufeff]/g, ''],
];

function printable(ch: string) {
  const code = ch.codePointAt(0) ?? 0;
  return (code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff) || CP1252_EXTRA.includes(ch);
}

/** Text the built-in fonts can print. Characters they lack (such as Bangla script) become "?". */
export function pdfText(value: unknown): string {
  let text = value == null ? '' : String(value);
  for (const [pattern, replacement] of REPLACEMENTS) text = text.replace(pattern, replacement);
  text = text.replace(/\s+/g, ' ').trim();
  let out = '';
  let unknownRun = false;
  for (const ch of text) {
    if (printable(ch)) {
      out += ch;
      unknownRun = false;
    } else if (!unknownRun) {
      out += '?';
      unknownRun = true;
    }
  }
  return out;
}

/** Wraps text to a width; past maxLines the last line ends with an ellipsis. */
export function wrapText(pdf: jsPDF, text: string, width: number, maxLines = Infinity): string[] {
  const lines: string[] = pdf.splitTextToSize(text, width);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  let last = `${kept[maxLines - 1]}\u2026`;
  while (last.length > 1 && pdf.getTextWidth(last) > width) last = `${last.slice(0, -2).trimEnd()}\u2026`;
  kept[maxLines - 1] = last;
  return kept;
}

/** Largest font size (down to min) at which the text fits the width. */
export function fitSize(pdf: jsPDF, text: string, width: number, size: number, min: number, style: 'normal' | 'bold' = 'normal') {
  pdf.setFont(PDF_FONT, style);
  let current = size;
  while (current > min) {
    pdf.setFontSize(current);
    if (pdf.getTextWidth(text) <= width) break;
    current -= 0.5;
  }
  pdf.setFontSize(current);
  return current;
}

// ── Settings ─────────────────────────────────────────────────────────────────

export function currencyCode(): string {
  try {
    return getUserSettingsSync().currency || 'BDT';
  } catch {
    return 'BDT';
  }
}

export function softwareName(): string {
  try {
    return (getUserSettingsSync() as { softwareName?: string }).softwareName || 'Expense Tracker';
  } catch {
    return 'Expense Tracker';
  }
}

// ── Numbers and dates ────────────────────────────────────────────────────────

const money = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 1234.5 becomes "1,234.50": two decimals and thousands separators, no sign. */
export const formatMoney = (amount: number) => money.format(Math.abs(amount));

/** "-BDT 22,602.00", "+BDT 1,000.00" or "BDT 0.00". The hyphen-minus copies as a real minus. */
export function formatSignedMoney(amount: number, code: string) {
  const cents = Math.round(amount * 100);
  const sign = cents < 0 ? '-' : cents > 0 ? '+' : '';
  return `${sign}${code} ${formatMoney(amount)}`;
}

/** A stored transaction date in the date order chosen in Settings (Dhaka calendar day). */
export const pdfDate = (value: string | Date) => formatDateDhaka(value);

/** A YYYY-MM-DD day key in the chosen date order. */
export function dayKeyDate(key: string) {
  const [year, month, day] = key.split('-');
  return year && month && day ? orderDate(day, month, year) : key;
}

/** Date and time in Dhaka, for "Generated" lines: 28/11/2026 09:58:50 pm. */
export function pdfDateTime(date: Date) {
  const time = new Intl.DateTimeFormat('en-GB', {
    timeZone: DHAKA_TIME_ZONE, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true,
  }).format(date);
  return `${pdfDate(date)} ${time}`;
}

// ── Amount in words ──────────────────────────────────────────────────────────

const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

function underThousand(n: number): string {
  const parts: string[] = [];
  if (n >= 100) parts.push(`${ONES[Math.floor(n / 100)]} hundred`);
  const rest = n % 100;
  if (rest >= 20) parts.push(TENS[Math.floor(rest / 10)] + (rest % 10 ? ` ${ONES[rest % 10]}` : ''));
  else if (rest > 0) parts.push(ONES[rest]);
  return parts.join(' ');
}

/** Crore and lakh, as written on taka and rupee receipts. */
function southAsianWords(n: number): string {
  if (n >= 10000000) {
    const rest = n % 10000000;
    return `${southAsianWords(Math.floor(n / 10000000))} crore${rest ? ` ${southAsianWords(rest)}` : ''}`;
  }
  const parts: string[] = [];
  const lakh = Math.floor(n / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  if (lakh) parts.push(`${underThousand(lakh)} lakh`);
  if (thousand) parts.push(`${underThousand(thousand)} thousand`);
  if (n % 1000) parts.push(underThousand(n % 1000));
  return parts.join(' ');
}

function internationalWords(n: number): string {
  const scales: [number, string][] = [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million'], [1e3, 'thousand']];
  const parts: string[] = [];
  let rest = n;
  for (const [size, name] of scales) {
    if (rest >= size) {
      parts.push(`${underThousand(Math.floor(rest / size))} ${name}`);
      rest %= size;
    }
  }
  if (rest) parts.push(underThousand(rest));
  return parts.join(' ');
}

const UNITS: Record<string, { major: [string, string]; minor?: [string, string]; southAsian?: boolean }> = {
  BDT: { major: ['taka', 'taka'], minor: ['paisa', 'paisa'], southAsian: true },
  INR: { major: ['rupee', 'rupees'], minor: ['paisa', 'paise'], southAsian: true },
  USD: { major: ['US dollar', 'US dollars'], minor: ['cent', 'cents'] },
  EUR: { major: ['euro', 'euros'], minor: ['cent', 'cents'] },
  GBP: { major: ['pound', 'pounds'], minor: ['penny', 'pence'] },
  JPY: { major: ['yen', 'yen'] },
  CAD: { major: ['Canadian dollar', 'Canadian dollars'], minor: ['cent', 'cents'] },
  AUD: { major: ['Australian dollar', 'Australian dollars'], minor: ['cent', 'cents'] },
};

/** 160.5 in BDT becomes "One hundred sixty taka and fifty paisa only". */
export function amountInWords(amount: number, code: string): string {
  const unit = UNITS[code] ?? { major: [code, code] as [string, string], minor: undefined };
  const totalCents = Math.round(Math.abs(amount) * 100);
  const whole = Math.floor(totalCents / 100);
  const cents = unit.minor ? totalCents % 100 : 0;
  const words = (n: number) => (n === 0 ? 'zero' : unit.southAsian ? southAsianWords(n) : internationalWords(n));
  let text = `${words(whole)} ${unit.major[whole === 1 ? 0 : 1]}`;
  if (cents && unit.minor) text += ` and ${words(cents)} ${unit.minor[cents === 1 ? 0 : 1]}`;
  text += ' only';
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// ── Brand and transfers ──────────────────────────────────────────────────────

/** Initials of the last two words of the app name: "Prantor's Expense Tracker" gives "ET". */
export function brandInitials(name: string) {
  const words = name.replace(/[^A-Za-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  return words.slice(-2).map(word => word[0].toUpperCase()).join('') || 'ET';
}

/** Small logo mark and the app name. Returns the x where the name ends. */
export function drawBrand(pdf: jsPDF, x: number, y: number, name: string, markSize = 6.5, nameSize = 9.5) {
  const { accent, white } = PDF_COLOR;
  pdf.setFillColor(accent[0], accent[1], accent[2]);
  pdf.roundedRect(x, y, markSize, markSize, markSize * 0.18, markSize * 0.18, 'F');
  setType(pdf, markSize * 1.15, 'bold', white);
  pdf.text(brandInitials(name), x + markSize / 2, y + markSize / 2 + markSize * 1.15 * PT * 0.36, { align: 'center' });
  const label = pdfText(name);
  setType(pdf, nameSize, 'bold');
  const textX = x + markSize + 2.4;
  pdf.text(label, textX, y + markSize / 2 + nameSize * PT * 0.36);
  return textX + pdf.getTextWidth(label);
}

/** "BRAC Bank to Cash" for a transfer, from its account names or its stored "Transfer: A → B" title. */
export function transferRoute(t: { title?: string; accountName?: string; toAccountName?: string }): string | null {
  if (t.accountName && t.toAccountName) return `${t.accountName} to ${t.toAccountName}`;
  const title = t.title ?? '';
  if (title.includes('\u2192')) {
    const [from, to] = title.replace(/^Transfer:\s*/i, '').split('\u2192').map(part => part.trim());
    if (from && to) return `${from} to ${to}`;
  }
  return null;
}
