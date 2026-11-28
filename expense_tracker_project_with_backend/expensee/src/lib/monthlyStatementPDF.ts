import jsPDF from 'jspdf';
import { Transaction, User, Category } from '@/types';
import { createMonthlyPeriod, selectStatementTransactions, type StatementPeriod } from './statementPeriod';
import { cashSign } from './finance';
import { TX_LABEL } from './transactionLabels';
import {
  PDF_COLOR, PT, currencyCode, dayKeyDate, drawBrand, fitSize, formatMoney, formatSignedMoney, hairline,
  lineHeight, pdfDate, pdfText, setType, softwareName, transferRoute, wrapText,
} from './pdfStyle';

export interface StatementOptions {
  /** Filters the export applied, printed in the header, for example "Account: BRAC Bank". */
  filters?: string[];
}

// A4 portrait, in millimetres.
const PAGE_H = 297;
const LEFT = 16;
const RIGHT = 194;
const CONTENT_BOTTOM = PAGE_H - 21;
const FOOTER_RULE_Y = PAGE_H - 16;

// Ledger columns: Date, Voucher ID, Transaction Details, Money Out, Money In.
const DATE_X = LEFT;
const VOUCHER_X = LEFT + 21;
const IN_RIGHT = RIGHT;
const OUT_RIGHT = RIGHT - 30;
const AMOUNT_WIDTH = 27;
const COLUMN_GAP = 3;

const PRIMARY_PT = 8.5;
const SECONDARY_PT = 7;
const PRIMARY_LINE = lineHeight(PRIMARY_PT, 1.2);
const SECONDARY_LINE = lineHeight(SECONDARY_PT, 1.25);
const ROW_FIRST_BASELINE = 4.6;
const ROW_BOTTOM_PAD = 2.4;
const HEADER_ROW_HEIGHT = 6.4;
const TOTALS_HEIGHT = 27;

// Money in and money out, unchanged from the earlier statement: income, loans taken and
// repayments received come in; expenses, loans given and repayments paid go out.
// Transfers between accounts count in neither.
const isCashIn = (type: string) => cashSign(type) > 0;
const isCashOut = (type: string) => cashSign(type) < 0;

interface LedgerRow {
  date: string;
  voucherId: string;
  details: string[];
  meta: string[];
  moneyOut: string;
  moneyIn: string;
  height: number;
}

export const generateStatementPDF = (
  transactions: Transaction[],
  users: User[],
  categories: Category[],
  period: StatementPeriod,
  options: StatementOptions = {},
) => {
  const statementTransactions = [...selectStatementTransactions(transactions, period)]
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const { muted, rule, accent, ink } = PDF_COLOR;

  const app = softwareName();
  const code = currencyCode();
  const periodText = `${dayKeyDate(period.start)} \u2013 ${dayKeyDate(period.end)}`;
  const filters = (options.filters ?? []).map(pdfText).filter(Boolean);

  pdf.setProperties({ title: `Transaction Statement ${period.start} to ${period.end}`, subject: 'Transaction Statement', author: app, creator: app });

  const inflow = statementTransactions.filter(t => isCashIn(t.type)).reduce((sum, t) => sum + t.amount, 0);
  const outflow = statementTransactions.filter(t => isCashOut(t.type)).reduce((sum, t) => sum + t.amount, 0);
  const netCashFlow = inflow - outflow;
  const transferCount = statementTransactions.filter(t => t.type === 'transfer').length;

  // Voucher IDs never wrap: the column is as wide as the longest one.
  setType(pdf, 8, 'normal');
  const voucherWidth = Math.max(27, ...statementTransactions.map(t => pdf.getTextWidth(pdfText(t.voucherId)) + 1));
  const detailsX = VOUCHER_X + voucherWidth + COLUMN_GAP;
  const detailsWidth = OUT_RIGHT - AMOUNT_WIDTH - COLUMN_GAP - detailsX;

  // ── Rows, measured before drawing so none is split across pages ──
  const rows: LedgerRow[] = statementTransactions.map(t => {
    const user = users.find(u => u.id === t.userId) || users.find(u => t.userName && u.name.toLowerCase() === t.userName.toLowerCase());
    const category = categories.find(c => c.id === t.categoryId) || categories.find(c => t.categoryName && c.name.toLowerCase() === t.categoryName.toLowerCase());
    const typeLabel = TX_LABEL[t.type] ?? pdfText(t.type);

    let details = pdfText(t.title);
    const metaParts: string[] = [];
    if (t.type === 'transfer') {
      const route = transferRoute(t);
      if (route) details = !details || t.title.includes('\u2192') ? pdfText(route) : `${details}, ${pdfText(route)}`;
      metaParts.push(typeLabel, `${code} ${formatMoney(t.amount)}`);
    } else {
      metaParts.push(pdfText(category?.name || t.categoryName), pdfText(user?.name || t.userName), typeLabel);
    }
    const meta = metaParts.filter((part, index, all) =>
      part && all.findIndex(other => other.toLowerCase() === part.toLowerCase()) === index);

    setType(pdf, PRIMARY_PT, 'normal');
    const detailLines = wrapText(pdf, details || '\u2014', detailsWidth, 8);
    setType(pdf, SECONDARY_PT, 'normal');
    const metaLines = meta.length ? wrapText(pdf, meta.join(' \u00b7 '), detailsWidth, 3) : [];
    const lastBaseline = ROW_FIRST_BASELINE + (detailLines.length - 1) * PRIMARY_LINE
      + (metaLines.length ? 3.4 + (metaLines.length - 1) * SECONDARY_LINE : 0);

    return {
      date: pdfDate(t.date),
      voucherId: pdfText(t.voucherId),
      details: detailLines,
      meta: metaLines,
      moneyOut: isCashOut(t.type) ? formatMoney(t.amount) : '',
      moneyIn: isCashIn(t.type) ? formatMoney(t.amount) : '',
      height: lastBaseline + ROW_BOTTOM_PAD,
    };
  });

  const amountCell = (text: string, rightX: number, baseline: number, style: 'normal' | 'bold' = 'normal') => {
    if (!text) return;
    setType(pdf, PRIMARY_PT, style);
    fitSize(pdf, text, AMOUNT_WIDTH, PRIMARY_PT, 6.5, style);
    pdf.text(text, rightX, baseline, { align: 'right' });
  };

  const drawColumnHeader = (top: number) => {
    pdf.setFillColor(228, 237, 234);
    pdf.rect(LEFT - 2, top, RIGHT - LEFT + 4, HEADER_ROW_HEIGHT, 'F');
    setType(pdf, 7.5, 'bold');
    const baseline = top + 4.2;
    pdf.text('Date', DATE_X, baseline);
    pdf.text('Voucher ID', VOUCHER_X, baseline);
    pdf.text('Transaction Details', detailsX, baseline);
    pdf.text(`Money Out (${code})`, OUT_RIGHT, baseline, { align: 'right' });
    pdf.text(`Money In (${code})`, IN_RIGHT, baseline, { align: 'right' });
    return top + HEADER_ROW_HEIGHT;
  };

  const drawContinuationHeader = () => {
    const nameEnd = drawBrand(pdf, LEFT, 11.5, app, 5.5, 8.5);
    const baseline = 11.5 + 5.5 / 2 + 8.5 * PT * 0.36;
    setType(pdf, 8.5, 'normal', muted);
    pdf.text('Transaction Statement (continued)', nameEnd + 3, baseline);
    pdf.text(periodText, RIGHT, baseline, { align: 'right' });
    hairline(pdf, LEFT, 21, RIGHT, 21, accent, 0.35);
    return drawColumnHeader(25);
  };

  // ── First page header: brand, title, period and issue date ──
  drawBrand(pdf, LEFT, 14, app);
  setType(pdf, 21);
  pdf.setFont('times', 'normal');
  pdf.text('Transaction Statement', LEFT, 29);

  const metaLabelX = RIGHT - 64;
  const headerMeta: [string, string][] = [['Period', periodText], ['Issued', pdfDate(new Date())]];
  if (filters.length) headerMeta.push(['Filtered', filters.join(', ')]);
  headerMeta.forEach(([label, value], index) => {
    const baseline = 18.4 + index * 5.6;
    setType(pdf, 7, 'normal', muted);
    pdf.text(label, metaLabelX, baseline);
    setType(pdf, 9, 'normal');
    const [line] = wrapText(pdf, value, RIGHT - metaLabelX - 14, 1);
    pdf.text(line, RIGHT, baseline, { align: 'right' });
  });
  const headerBottom = Math.max(34.5, 18.4 + (headerMeta.length - 1) * 5.6 + 4.5);
  hairline(pdf, LEFT, headerBottom, RIGHT, headerBottom, accent, 0.35);

  // ── Summary above the table ──
  const summaryTop = headerBottom + 8;
  const summary: [string, string][] = [
    ['Total Inflow', `${code} ${formatMoney(inflow)}`],
    ['Total Outflow', `${code} ${formatMoney(outflow)}`],
    ['Net Cash Flow', formatSignedMoney(netCashFlow, code)],
  ];
  const summaryColumn = (RIGHT - LEFT) / summary.length;
  summary.forEach(([label, value], index) => {
    const x = LEFT + index * summaryColumn;
    setType(pdf, 7.5, 'normal', muted);
    pdf.text(label, x, summaryTop);
    const size = index === 2 ? 15 : 12;
    setType(pdf, size, 'bold', index === 2 ? accent : ink);
    fitSize(pdf, value, summaryColumn - 4, size, 8, 'bold');
    pdf.text(value, x, summaryTop + 7);
  });
  hairline(pdf, LEFT, summaryTop + 12, RIGHT, summaryTop + 12, rule);

  // ── Ledger ──
  let y = drawColumnHeader(summaryTop + 18);

  if (rows.length === 0) {
    setType(pdf, PRIMARY_PT, 'normal', muted);
    pdf.text('No transactions in this period.', DATE_X, y + ROW_FIRST_BASELINE + 1);
    y += 12;
  }

  rows.forEach((row, index) => {
    const isLast = index === rows.length - 1;
    // The last row travels with the totals, so they never sit alone on a page.
    if (y + row.height + (isLast ? TOTALS_HEIGHT : 0) > CONTENT_BOTTOM) {
      pdf.addPage();
      y = drawContinuationHeader();
    }
    const baseline = y + ROW_FIRST_BASELINE;
    setType(pdf, 8, 'normal');
    pdf.text(row.date, DATE_X, baseline);
    pdf.text(row.voucherId, VOUCHER_X, baseline);

    setType(pdf, PRIMARY_PT, 'normal');
    pdf.text(row.details, detailsX, baseline, { lineHeightFactor: 1.2 });
    if (row.meta.length) {
      setType(pdf, SECONDARY_PT, 'normal', muted);
      pdf.text(row.meta, detailsX, baseline + (row.details.length - 1) * PRIMARY_LINE + 3.4, { lineHeightFactor: 1.25 });
    }
    amountCell(row.moneyOut, OUT_RIGHT, baseline);
    amountCell(row.moneyIn, IN_RIGHT, baseline);

    y += row.height;
    if (!isLast) hairline(pdf, LEFT, y, RIGHT, y, rule);
  });

  // ── Period totals and notices after the last transaction ──
  if (rows.length > 0) {
    hairline(pdf, LEFT, y, RIGHT, y, ink, 0.3);
    const totalsBaseline = y + 5.4;
    setType(pdf, PRIMARY_PT, 'bold');
    pdf.text('Period totals', DATE_X, totalsBaseline);
    const labelEnd = DATE_X + pdf.getTextWidth('Period totals');
    setType(pdf, PRIMARY_PT, 'normal', muted);
    pdf.text(`${rows.length} ${rows.length === 1 ? 'transaction' : 'transactions'}`, labelEnd + 2.5, totalsBaseline);
    amountCell(formatMoney(outflow), OUT_RIGHT, totalsBaseline, 'bold');
    amountCell(formatMoney(inflow), IN_RIGHT, totalsBaseline, 'bold');

    const netBaseline = totalsBaseline + 5.6;
    setType(pdf, PRIMARY_PT, 'bold');
    pdf.text('Net Cash Flow', DATE_X, netBaseline);
    const net = formatSignedMoney(netCashFlow, code);
    fitSize(pdf, net, 60, PRIMARY_PT, 6.5, 'bold');
    pdf.text(net, IN_RIGHT, netBaseline, { align: 'right' });
    y = netBaseline + 4;
  }

  setType(pdf, 7.5, 'normal', muted);
  y += 4;
  if (transferCount > 0) {
    pdf.text('Transfers between accounts are not counted in the totals.', DATE_X, y);
    y += 4.2;
  }
  pdf.text('This is a computer-generated statement and does not require a signature.', DATE_X, y);

  // ── Footer on every page ──
  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    pdf.setPage(page);
    hairline(pdf, LEFT, FOOTER_RULE_Y, RIGHT, FOOTER_RULE_Y, rule);
    setType(pdf, 7.5, 'normal', muted);
    pdf.text(`Page ${page} of ${pages}`, RIGHT, FOOTER_RULE_Y + 5, { align: 'right' });
  }
  return pdf;
};

export const generateMonthlyStatementPDF = (
  transactions: Transaction[],
  users: User[],
  categories: Category[],
  month: number,
  year: number
) => {
  return generateStatementPDF(transactions, users, categories, createMonthlyPeriod(year, month));
};

export const downloadStatementPDF = (
  transactions: Transaction[], users: User[], categories: Category[], period: StatementPeriod, options: StatementOptions = {}
) => {
  const pdf = generateStatementPDF(transactions, users, categories, period, options);
  pdf.save(period.filename);
};

export const downloadMonthlyStatement = (
  transactions: Transaction[], users: User[], categories: Category[], month: number, year: number
) => downloadStatementPDF(transactions, users, categories, createMonthlyPeriod(year, month));
