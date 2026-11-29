import jsPDF from 'jspdf';
import JsBarcode from 'jsbarcode';
import { Transaction, User, Category } from '@/components/types';
import { getCurrentSession } from './auth';
import { TX_LABEL } from './transactionLabels';
import {
  type RGB, PDF_COLOR, amountInWords, currencyCode, formatMoney, hairline,
  pdfDate, pdfDateTime, pdfText, setType, softwareName, wrapText,
} from './pdfStyle';

export const VOUCHER_PAGE_MM = { width: 210, height: 99 };
const INK: RGB = [24, 43, 43];
const TEAL: RGB = [18, 97, 91];
const PANEL: RGB = [18, 78, 73];
const MINT: RGB = [219, 240, 234];
const MUTED: RGB = [77, 99, 97];
const RULE: RGB = [201, 216, 213];

// Measure using the active face, including Courier's fixed-width digits.
function fitLine(pdf: jsPDF, value: string, width: number) {
  const measured = pdf.getTextWidth(value);
  if (measured > width) pdf.setFontSize(pdf.getFontSize() * width / measured);
}

function wrappedLines(pdf: jsPDF, value: string, width: number, maxLines: number, minPt: number) {
  const text = value || '—';
  let lines: string[] = pdf.splitTextToSize(text, width);
  while (lines.length > maxLines && pdf.getFontSize() > minPt) {
    pdf.setFontSize(Math.max(minPt, pdf.getFontSize() - 0.5));
    lines = pdf.splitTextToSize(text, width);
  }
  return lines.length <= maxLines ? lines : wrapText(pdf, text, width, maxLines);
}

function label(pdf: jsPDF, text: string, x: number, y: number) {
  setType(pdf, 7.35, 'bold', MUTED);
  pdf.text(text, x, y, { charSpace: 0.3 });
}

function detail(pdf: jsPDF, name: string, value: string, x: number, y: number, width: number) {
  label(pdf, name, x, y);
  setType(pdf, 11.5, 'bold', name === 'TYPE' ? TEAL : INK);
  // A single line uses the reference baseline. Two lines share the same row height.
  if (pdf.getTextWidth(value) > width) pdf.setFontSize(9);
  const lines = wrappedLines(pdf, value, width, 2, 7);
  pdf.text(lines, x, y + (lines.length === 1 ? 5.7 : 4), { lineHeightFactor: 1.1 });
}

function drawBarcode(pdf: jsPDF, value: string) {
  const holder: { encodings?: { data: string }[] } = {};
  JsBarcode(holder, value, { format: 'CODE128' });
  const bits = (holder.encodings ?? []).map(encoding => encoding.data).join('');
  if (!bits) throw new Error('Could not encode the voucher ID.');

  // The white footer has room for at least ten quiet modules on either side.
  const moduleWidth = Math.min(0.52, 62.4 / bits.length);
  const center = 162.8;
  const left = center - bits.length * moduleWidth / 2;
  pdf.setFillColor(...PDF_COLOR.black);
  for (const run of bits.matchAll(/1+/g)) {
    pdf.rect(left + run.index * moduleWidth, 80.4, run[0].length * moduleWidth, 8.2, 'F');
  }
  setType(pdf, 7.6, 'normal', INK);
  pdf.setFont('courier', 'normal');
  fitLine(pdf, value, 58);
  pdf.text(value, center, 92.6, { align: 'center' });
}

export const generateVoucherPDF = (transaction: Transaction, user: User | undefined, category: Category) => {
  const { width, height } = VOUCHER_PAGE_MM;
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: [width, height] });
  const brand = 'Prantor’s Expense Tracker';
  const code = currencyCode();
  const id = transaction.voucherId;
  const amount = formatMoney(transaction.amount);
  pdf.setProperties({ title: `Payment Voucher ${id}`, subject: 'Payment Voucher', author: brand, creator: softwareName() });

  pdf.setFillColor(...TEAL);
  pdf.roundedRect(10, 8.1, 7.8, 7.8, 1, 1, 'F');
  setType(pdf, 8.5, 'bold', PDF_COLOR.white);
  pdf.text('ET', 13.9, 13.1, { align: 'center' });
  setType(pdf, 10, 'bold', INK);
  pdf.text(brand, 20.5, 13.2);
  pdf.saveGraphicsState();
  pdf.setFont('times', 'bold');
  pdf.setFontSize(29.5);
  pdf.text('Payment Voucher', 10, 26.1, { horizontalScale: 93.4 / pdf.getTextWidth('Payment Voucher') });
  pdf.restoreGraphicsState();

  const metadata = (name: string, value: string, x: number, width: number) => {
    label(pdf, name, x, 19.9);
    setType(pdf, 12, 'normal', INK);
    pdf.setFont('courier', name === 'DATE' ? 'normal' : 'bold');
    fitLine(pdf, value, width);
    pdf.text(value, x, 25.8);
  };
  metadata('VOUCHER ID', id, 109, 46);
  metadata('DATE', pdfDate(transaction.date), 159.5, 41);
  hairline(pdf, 10, 31, 200, 31, TEAL, 0.35);

  pdf.setFillColor(...PANEL);
  pdf.roundedRect(10, 36, 91, 37, 2, 2, 'F');
  setType(pdf, 7.5, 'bold', MINT);
  pdf.text('AMOUNT', 15.5, 43, { charSpace: 0.3 });
  setType(pdf, 11.2, 'bold', MINT);
  pdf.text(code, 15.5, 56.4);
  const numberX = 15.5 + pdf.getTextWidth(code) + 2.8;
  setType(pdf, 35.5, 'bold', PDF_COLOR.white);
  fitLine(pdf, amount, 96 - numberX);
  pdf.text(amount, numberX, 56.4);

  setType(pdf, 9.5, 'normal', MINT);
  const wording = amountInWords(transaction.amount, code);
  const words = pdf.splitTextToSize(wording, 55);
  const lines = words.length <= 2 ? words : wrappedLines(pdf, wording, 80, 2, 6);
  pdf.text(lines, 15.5, 63.5, { lineHeightFactor: 1.37 });

  detail(pdf, 'PAYER', pdfText(getCurrentSession()?.username || softwareName()), 109, 38.8, 46);
  detail(pdf, 'PAYEE', pdfText(user?.name), 159.5, 38.8, 41);
  hairline(pdf, 109, 47.9, 200, 47.9, RULE);
  detail(pdf, 'TYPE', TX_LABEL[transaction.type] ?? pdfText(transaction.type), 109, 52.6, 46);
  detail(pdf, 'CATEGORY', pdfText(category.name) || 'Uncategorized', 159.5, 52.6, 41);
  hairline(pdf, 109, 61.6, 200, 61.6, RULE);
  detail(pdf, 'PURPOSE', pdfText(transaction.description) || pdfText(transaction.title), 109, 66.3, 91);

  hairline(pdf, 10, 77, 200, 77, RULE);
  setType(pdf, 8.45, 'normal', MUTED);
  pdf.text('This is a system-generated voucher. No signature required.', 10, 85.4);
  setType(pdf, 8.1, 'normal', MUTED);
  pdf.setFont('courier', 'normal');
  pdf.text(`Generated ${pdfDateTime(new Date())}`, 10, 90.3);
  drawBarcode(pdf, id);
  return pdf;
};

export const downloadVoucher = (transaction: Transaction, user: User | undefined, category: Category) => {
  const pdf = generateVoucherPDF(transaction, user, category);
  pdf.save(`voucher-${transaction.voucherId}.pdf`);
};
