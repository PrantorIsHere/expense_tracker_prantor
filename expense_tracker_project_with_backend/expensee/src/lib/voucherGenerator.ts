import jsPDF from 'jspdf';
import JsBarcode from 'jsbarcode';
import { Transaction, User, Category } from '@/components/types';
import { getCurrentSession } from './auth';
import { TX_LABEL } from './transactionLabels';
import {
  PDF_COLOR, amountInWords, currencyCode, drawBrand, fitSize, formatMoney, hairline, lineHeight,
  pdfDate, pdfDateTime, pdfText, setType, softwareName, wrapText,
} from './pdfStyle';

/** The printed voucher: 210 × 99 mm landscape, which jsPDF writes as a 595.276 × 280.630 pt page. */
export const VOUCHER_PAGE_MM = { width: 210, height: 99 };

const MARGIN = 12;
const DIVIDER_X = 92;
const GRID_X = 98;
const BODY_TOP = 37;
const BODY_BOTTOM = 80.5;
const FOOTER_RULE_Y = 84;

const LABEL_PT = 7;
const VALUE_PT = 8.5;
const VALUE_LINE = lineHeight(VALUE_PT, 1.2);
const LABEL_TO_VALUE = 3.7;
const ROW_GAP = 4.7;

/**
 * CODE128 bars for the value (the same payload and symbology as before), drawn as vector
 * rectangles so they print sharp, on a white field with a 10-module quiet zone each side.
 * barsX is where the first bar starts. Returns the module width used, in millimetres.
 */
function drawBarcode(pdf: jsPDF, value: string, barsX: number, top: number, maxBarsWidth: number, barHeight: number) {
  const holder: { encodings?: { data: string }[] } = {};
  JsBarcode(holder, value, { format: 'CODE128' });
  const bits = (holder.encodings ?? []).map(encoding => encoding.data).join('');
  if (!bits) return 0;

  const module = Math.min(0.3, maxBarsWidth / bits.length);
  const quiet = module * 10;
  const barsWidth = bits.length * module;
  const { white, black } = PDF_COLOR;
  pdf.setFillColor(white[0], white[1], white[2]);
  pdf.rect(barsX - quiet, top - 1.5, barsWidth + quiet * 2, barHeight + 6.6, 'F');

  pdf.setFillColor(black[0], black[1], black[2]);
  for (let i = 0; i < bits.length;) {
    if (bits[i] !== '1') {
      i += 1;
      continue;
    }
    let end = i;
    while (end < bits.length && bits[end] === '1') end += 1;
    pdf.rect(barsX + i * module, top, (end - i) * module, barHeight, 'F');
    i = end;
  }

  // Human-readable line under the bars, kept as selectable text.
  setType(pdf, 7, 'normal');
  pdf.text(pdfText(value), barsX + barsWidth / 2, top + barHeight + 3.3, { align: 'center' });
  return module;
}

type Field = { label: string; value: string; x: number; width: number; maxLines: number };

export const generateVoucherPDF = (transaction: Transaction, user: User | undefined, category: Category) => {
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: [VOUCHER_PAGE_MM.width, VOUCHER_PAGE_MM.height] });
  const right = pdf.internal.pageSize.getWidth() - MARGIN;
  const { muted, rule, accent } = PDF_COLOR;

  const app = softwareName();
  const code = currencyCode();
  const voucherId = pdfText(transaction.voucherId) || '\u2014';
  const title = pdfText(transaction.title);
  const purpose = pdfText(transaction.description || transaction.title);
  const payer = pdfText(getCurrentSession()?.username || app);
  const payee = pdfText(user?.name) || '\u2014';
  const typeLabel = TX_LABEL[transaction.type] ?? pdfText(transaction.type);

  pdf.setProperties({ title: `Money Receipt ${voucherId}`, subject: 'Money Receipt', author: app, creator: app });

  // ── Header: logo and name, receipt title below; voucher ID and one date on the right ──
  drawBrand(pdf, MARGIN, 10.5, app);
  setType(pdf, 20);
  pdf.setFont('times', 'normal');
  pdf.text('Money Receipt', MARGIN, 26);

  const metaLabelX = right - 54;
  const metaValueWidth = right - metaLabelX - 17;
  setType(pdf, LABEL_PT, 'normal', muted);
  pdf.text('Voucher ID', metaLabelX, 15.4);
  pdf.text('Date', metaLabelX, 21.6);
  setType(pdf, 9.5, 'bold');
  fitSize(pdf, voucherId, metaValueWidth, 9.5, 6.5, 'bold');
  pdf.text(voucherId, right, 15.4, { align: 'right' });
  setType(pdf, 9.5, 'normal');
  pdf.text(pdfDate(transaction.date), right, 21.6, { align: 'right' });

  hairline(pdf, MARGIN, 30.5, right, 30.5, accent, 0.35);

  // ── Amount: the strongest element, with the amount in words below ──
  const amountWidth = DIVIDER_X - 6 - MARGIN;
  const number = formatMoney(transaction.amount);
  setType(pdf, LABEL_PT, 'normal', muted);
  pdf.text('Amount', MARGIN, BODY_TOP);
  let numberSize = 22;
  const amountFits = (size: number) => {
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(size * 0.5);
    const codeWidth = pdf.getTextWidth(code) + 1.8;
    pdf.setFontSize(size);
    return codeWidth + pdf.getTextWidth(number) <= amountWidth;
  };
  while (numberSize > 12 && !amountFits(numberSize)) numberSize -= 0.5;
  setType(pdf, numberSize * 0.5, 'bold', accent);
  pdf.text(code, MARGIN, 46);
  const numberX = MARGIN + pdf.getTextWidth(code) + 1.8;
  setType(pdf, numberSize, 'bold', accent);
  pdf.text(number, numberX, 46);

  setType(pdf, 8, 'normal');
  const words = wrapText(pdf, amountInWords(transaction.amount, code), amountWidth, 3);
  pdf.text(words, MARGIN, 52, { lineHeightFactor: 1.3 });

  drawBarcode(pdf, transaction.voucherId, MARGIN, 63.5, 56, 10);

  hairline(pdf, DIVIDER_X, BODY_TOP - 2.5, DIVIDER_X, BODY_BOTTOM, rule);

  // ── Details: a compact labelled grid that wraps long values ──
  const gridWidth = right - GRID_X;
  const colGap = 6;
  const half = (gridWidth - colGap) / 2;
  const secondX = GRID_X + half + colGap;
  const sameText = title.toLowerCase() === purpose.toLowerCase();

  const layout = (pairLines: number, textLines: number): Field[][] => [
    [
      { label: 'Payer', value: payer, x: GRID_X, width: half, maxLines: pairLines },
      { label: 'Payee', value: payee, x: secondX, width: half, maxLines: pairLines },
    ],
    [
      { label: 'Type', value: typeLabel, x: GRID_X, width: half, maxLines: pairLines },
      { label: 'Category', value: pdfText(category.name) || 'Uncategorized', x: secondX, width: half, maxLines: pairLines },
    ],
    ...(sameText
      ? [[{ label: 'Title and purpose', value: title, x: GRID_X, width: gridWidth, maxLines: textLines + 1 }]]
      : [
        [{ label: 'Title', value: title, x: GRID_X, width: gridWidth, maxLines: textLines }],
        [{ label: 'Purpose', value: purpose, x: GRID_X, width: gridWidth, maxLines: textLines }],
      ]),
  ];

  // Measure first: use two lines per value where they fit, fewer where the page is full.
  const measure = (rows: Field[][]) => {
    setType(pdf, VALUE_PT, 'normal');
    let y = BODY_TOP;
    let bottom = y;
    for (const row of rows) {
      const lines = Math.max(...row.map(field => wrapText(pdf, field.value || '\u2014', field.width, field.maxLines).length));
      bottom = y + LABEL_TO_VALUE + (lines - 1) * VALUE_LINE;
      y = bottom + ROW_GAP;
    }
    return bottom;
  };
  const rows = [layout(2, 2), layout(1, 2), layout(1, 1)].find(candidate => measure(candidate) <= BODY_BOTTOM) ?? layout(1, 1);

  let y = BODY_TOP;
  for (const row of rows) {
    let rowBottom = y;
    for (const field of row) {
      setType(pdf, LABEL_PT, 'normal', muted);
      pdf.text(field.label, field.x, y);
      setType(pdf, VALUE_PT, 'normal');
      const lines = wrapText(pdf, field.value || '\u2014', field.width, field.maxLines);
      pdf.text(lines, field.x, y + LABEL_TO_VALUE, { lineHeightFactor: 1.2 });
      rowBottom = Math.max(rowBottom, y + LABEL_TO_VALUE + (lines.length - 1) * VALUE_LINE);
    }
    y = rowBottom + ROW_GAP;
  }

  // ── Footer: signature notice and when this PDF was generated ──
  hairline(pdf, MARGIN, FOOTER_RULE_Y, right, FOOTER_RULE_Y, rule);
  setType(pdf, 7, 'normal', muted);
  pdf.text('This is a system-generated voucher. No signature required.', MARGIN, 88.8);
  pdf.text(`Generated ${pdfDateTime(new Date())}`, right, 88.8, { align: 'right' });

  return pdf;
};

export const downloadVoucher = (transaction: Transaction, user: User | undefined, category: Category) => {
  const pdf = generateVoucherPDF(transaction, user, category);
  pdf.save(`voucher-${transaction.voucherId}.pdf`);
};
