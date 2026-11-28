import type { Category, Transaction } from '@/types';
import { categoryReport, categorySummary } from './reportData';
import { downloadTablePDF } from './tableReportPDF';

export function generateCategoryBreakdownPDF(transactions: Transaction[], categories: Category[], periodLabel = 'All time') {
  const rows = categorySummary(transactions, categories).sort((a, b) => b.expense - a.expense);
  downloadTablePDF(categoryReport(rows, periodLabel));
}
