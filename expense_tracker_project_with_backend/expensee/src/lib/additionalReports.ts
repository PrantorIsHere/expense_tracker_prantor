import type { RentHistoryItem, TransactionHistoryItem } from './additionalInfoStorage';
import { historyReport, rentReport } from './reportData';
import { downloadTablePDF } from './tableReportPDF';

export function generateTransactionReport(items: TransactionHistoryItem[]) {
  downloadTablePDF(historyReport(items));
}

export function generateRentReport(items: RentHistoryItem[]) {
  downloadTablePDF(rentReport(items));
}
