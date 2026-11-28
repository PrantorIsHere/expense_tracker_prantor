import jsPDF from 'jspdf';
import autoTable, { type UserOptions } from 'jspdf-autotable';
import { currencyCode, dayKeyDate, fitSize, formatMoney, hairline, PDF_COLOR, pdfDate, pdfText, setType, softwareName } from './pdfStyle';
import { columnTotal, type LedgerReport, type ReportValue } from './reportData';

const margin = 16;
const signedAmount = (n: number) => (n < 0 ? '-' : '') + formatMoney(n);

function printable(value: ReportValue, format?: string) {
  if (value instanceof Date) return dayKeyDate(value.toISOString().slice(0, 10));
  if (typeof value !== 'number') return pdfText(value);
  if (format === 'money') return signedAmount(value);
  if (format === 'percent') return (value * 100).toFixed(1) + '%';
  return String(value);
}

export function buildTablePDF(report: LedgerReport) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const { ink, accent, muted, rule } = PDF_COLOR;
  const right = doc.internal.pageSize.getWidth() - margin;
  const code = currencyCode();
  const app = softwareName();
  const category = report.kind === 'category';
  const rent = report.kind === 'rent';
  const columns = rent ? report.columns.slice(0, 3) : report.columns;
  const moneyIndex = category ? 3 : columns.findIndex(c => c.format === 'money');
  const amount = signedAmount(columnTotal(report, moneyIndex));
  doc.setProperties({ title: report.title, author: app });
  setType(doc, 21, 'normal');
  doc.setFont('times', 'normal');
  doc.text(report.title, margin, 24);
  setType(doc, 9, 'normal', muted);
  const context = doc.splitTextToSize(pdfText(report.context), right - margin);
  doc.text(context, margin, 32);
  const ruleY = 35 + context.length * 4;
  hairline(doc, margin, ruleY, right, ruleY);
  setType(doc, 9, 'normal', muted);
  doc.text(category ? 'Net balance' : 'Total amount', margin, ruleY + 8);
  setType(doc, 18, 'bold', accent);
  doc.text(code + ' ' + amount, margin, ruleY + 18);
  setType(doc, 9, 'normal', muted);
  doc.text('Amounts in ' + code, right, ruleY + 18, { align: 'right' });

  const base: UserOptions = {
    theme: 'plain', margin: { top: 19, bottom: 19, left: margin, right: margin },
    styles: { fontSize: 9, textColor: ink, cellPadding: { top: 3, bottom: 3, left: 2, right: 2 }, valign: 'middle' },
    headStyles: { fillColor: [228, 237, 234], textColor: ink, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [247, 249, 248] },
    footStyles: { fillColor: [228, 237, 234], textColor: ink, fontStyle: 'bold' },
    showFoot: 'lastPage', rowPageBreak: 'avoid',
  };
  const widthUnits = columns.reduce((sum, c) => sum + c.width, 0);
  autoTable(doc, {
    ...base, startY: ruleY + 23,
    head: [columns.map(c => c.label)],
    body: report.rows.length ? report.rows.map(row => columns.map((col, i) => printable(row[i], col.format))) :
      [[{ content: report.empty, colSpan: columns.length }]],
    columnStyles: Object.fromEntries(columns.map((col, i) => [i, { cellWidth: (right - margin) * col.width / widthUnits }])),
    didParseCell: ({ cell, column }) => {
      if (columns[column.index].format && columns[column.index].format !== 'date' && cell.colSpan === 1) cell.styles.halign = 'right';
    },
    foot: category ? [columns.map((col, i) => i === 0 ? 'Total' : col.sum ? printable(columnTotal(report, i), col.format) : '')] : [],
  });

  if (rent) {
    const notes = report.rows.filter(r => String(r[3]).trim()).map(r => [pdfText(r[0]), pdfText(r[3])]);
    if (notes.length) {
      let top = (doc.lastAutoTable?.finalY ?? 50) + 9;
      if (top > doc.internal.pageSize.getHeight() - 42) { doc.addPage(); top = 20; }
      autoTable(doc, { ...base, startY: top, head: [['Month', 'Deed with homeowner']], body: notes, columnStyles: { 0: { cellWidth: 45 } } });
    }
  }

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    const y = doc.internal.pageSize.getHeight() - 14;
    hairline(doc, margin, y, right, y, rule);
    setType(doc, 8, 'normal', muted);
    const footer = pdfText(app) + '   /   ' + pdfDate(new Date());
    fitSize(doc, footer, right - margin - 34, 8, 7);
    doc.text(doc.splitTextToSize(footer, right - margin - 34)[0], margin, y + 5);
    doc.text('Page ' + page + ' of ' + pages, right, y + 5, { align: 'right' });
    if (page > 1) doc.text(report.title, margin, 13);
  }
  return doc;
}

export function downloadTablePDF(report: LedgerReport) {
  buildTablePDF(report).save(report.filename + '.pdf');
}
