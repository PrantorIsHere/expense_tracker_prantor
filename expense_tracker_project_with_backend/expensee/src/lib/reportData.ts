import type { Transaction, Category, User } from '@/types';
import type { RentHistoryItem, TransactionHistoryItem } from './additionalInfoStorage';
import { getCurrentSession } from './auth';
import { getStoredDateInputValue } from './dhakaTime';
import { cashSign } from './finance';
import { amountInWords, currencyCode, dayKeyDate, softwareName, transferRoute } from './pdfStyle';
import { selectStatementTransactions, type StatementPeriod } from './statementPeriod';
import { TX_LABEL } from './transactionLabels';

export interface ReportColumn {
  label: string;
  width: number;
  format?: 'money' | 'percent' | 'date' | 'count';
  sum?: boolean;
}
export type ReportValue = string | number | Date | null;
export interface LedgerReport {
  kind: 'category' | 'history' | 'rent' | 'statement' | 'voucher';
  title: string;
  context: string;
  filename: string;
  columns: ReportColumn[];
  rows: ReportValue[][];
  empty: string;
}

function dateCell(value: string): Date | string {
  const day = new Date(getStoredDateInputValue(value) + 'T00:00:00Z');
  return Number.isFinite(day.getTime()) ? day : value;
}

export function categorySummary(transactions: Transaction[], categories: Category[]) {
  const byId = new Map(categories.map(c => [c.id, c]));
  const byName = new Map(categories.map(c => [c.name.toLowerCase(), c]));
  const groups = new Map<string, { id: string; name: string; color: string; income: number; expense: number; count: number }>();
  for (const t of transactions) {
    if (t.type !== 'income' && t.type !== 'expense') continue;
    const cat = byId.get(t.categoryId) ?? byName.get((t.categoryName ?? '').toLowerCase());
    const storedName = t.categoryName?.trim();
    const id = cat?.id ?? (storedName ? 'legacy:' + storedName.toLowerCase() : 'uncategorized');
    const row = groups.get(id) ?? {
      id, name: cat?.name ?? (storedName || 'Uncategorized'), color: cat?.color ?? t.categoryColor ?? '#9ca3af', income: 0, expense: 0, count: 0,
    };
    row[t.type] += t.amount;
    row.count++;
    groups.set(id, row);
  }
  return [...groups.values()].map(row => ({ ...row, net: row.income - row.expense }));
}

export function categoryReport(categories: ReturnType<typeof categorySummary>, context: string): LedgerReport {
  const income = categories.reduce((sum, row) => sum + row.income, 0);
  const expense = categories.reduce((sum, row) => sum + row.expense, 0);
  return {
    kind: 'category', title: 'Category breakdown', context, filename: 'Category_Breakdown_Report',
    empty: 'No income or expenses in this selection.',
    columns: [
      { label: 'Category', width: 30 },
      { label: 'Income', width: 18, format: 'money', sum: true },
      { label: 'Expense', width: 18, format: 'money', sum: true },
      { label: 'Net', width: 18, format: 'money', sum: true },
      { label: 'Income share', width: 15, format: 'percent' },
      { label: 'Expense share', width: 16, format: 'percent' },
      { label: 'Entries', width: 14, format: 'count', sum: true },
    ],
    rows: categories.map(r => [r.name, r.income, r.expense, r.net, income ? r.income / income : 0, expense ? r.expense / expense : 0, r.count]),
  };
}

export function historyReport(items: TransactionHistoryItem[]): LedgerReport {
  return {
    kind: 'history', title: 'Transaction history', context: "Prantor's House", filename: 'Prantors_House_History_of_Transaction',
    empty: 'No transaction history entries.',
    columns: [{ label: 'No.', width: 10 }, { label: 'Transaction', width: 52 }, { label: 'Amount', width: 22, format: 'money', sum: true }],
    rows: items.map((t, i) => [i + 1, t.name, t.amount]),
  };
}

export function rentReport(items: RentHistoryItem[]): LedgerReport {
  return {
    kind: 'rent', title: 'House rent', context: "Prantor's House", filename: 'Prantors_House_History_of_House_Rent',
    empty: 'No rent entries.',
    columns: [
      { label: 'Month', width: 26 }, { label: 'Date paid', width: 17, format: 'date' },
      { label: 'Amount', width: 22, format: 'money', sum: true }, { label: 'Deed with homeowner', width: 50 },
    ],
    rows: items.map(r => [r.month, dateCell(r.date), r.amount, r.deedNote || '']),
  };
}

export function statementReport(transactions: Transaction[], users: User[], categories: Category[], period: StatementPeriod, filters: string[] = []): LedgerReport {
  const items = selectStatementTransactions(transactions, period).sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  return {
    kind: 'statement', title: 'Transaction statement', context: [dayKeyDate(period.start) + ' – ' + dayKeyDate(period.end), ...filters].join('  /  '),
    filename: period.filename.replace(/\.pdf$/i, ''), empty: 'No transactions in this period.',
    columns: [
      { label: 'Date', width: 15, format: 'date' }, { label: 'Voucher ID', width: 23 },
      { label: 'Transaction', width: 40 }, { label: 'Type', width: 23 }, { label: 'Category', width: 24 },
      { label: 'Person', width: 24 }, { label: 'Money out', width: 20, format: 'money', sum: true },
      { label: 'Money in', width: 20, format: 'money', sum: true }, { label: 'Transfer amount', width: 20, format: 'money' },
    ],
    rows: items.map(t => {
      const sign = cashSign(t.type);
      const route = t.type === 'transfer' && transferRoute(t);
      const description = route && !t.title.includes('→') && t.title ? t.title + ', ' + route : route || t.title;
      return [dateCell(t.date), t.voucherId, description, TX_LABEL[t.type] ?? t.type,
        categories.find(c => c.id === t.categoryId)?.name || t.categoryName || '',
        users.find(u => u.id === t.userId)?.name || t.userName || '',
        sign < 0 ? t.amount : null, sign > 0 ? t.amount : null, t.type === 'transfer' ? t.amount : null];
    }),
  };
}

export function voucherReport(t: Transaction, user: User | undefined, category: Category): LedgerReport {
  return {
    kind: 'voucher', title: 'Money receipt', context: 'Voucher ' + t.voucherId, filename: 'voucher-' + t.voucherId, empty: '',
    columns: [{ label: 'Detail', width: 24 }, { label: 'Value', width: 68 }],
    rows: [
      ['Amount (' + currencyCode() + ')', t.amount], ['Amount in words', amountInWords(t.amount, currencyCode())],
      ['Voucher ID', t.voucherId], ['Date', dateCell(t.date)], ['Payer', getCurrentSession()?.username || softwareName()],
      ['Payee', user?.name || ''], ['Type', TX_LABEL[t.type] ?? t.type], ['Category', category.name],
      ['Title', t.title], ['Purpose', t.description || t.title],
    ],
  };
}

export const columnTotal = (report: LedgerReport, column: number) =>
  report.rows.reduce((sum, row) => sum + (typeof row[column] === 'number' ? Number(row[column]) : 0), 0);
