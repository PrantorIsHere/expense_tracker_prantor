import type { Cell, Fill, Row } from 'exceljs';
import { toast } from 'sonner';
import { getDateOrder } from './dateFormat';
import { currencyCode, pdfDate, softwareName } from './pdfStyle';
import { columnTotal, type LedgerReport } from './reportData';

const ink = 'FF203834';
const teal = 'FF185A53';
const muted = 'FF536960';
const paper = 'FFF5F8F6';
const white = 'FFFFFFFF';
const money = '#,##0.00;(#,##0.00);0.00';
const fill = (argb: string): Fill => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });

function paint(cell: Cell, background: string, color: string, size: number, bold = false) {
  cell.fill = fill(background);
  cell.font = { name: 'Calibri', size, bold, color: { argb: color } };
  cell.alignment = { vertical: 'middle', wrapText: true, indent: 1 };
}

export async function buildWorkbook(report: LedgerReport) {
  const { Workbook } = await import('exceljs');
  const book = new Workbook();
  book.creator = softwareName();
  book.title = report.title;
  const voucher = report.kind === 'voucher';
  const header = 5;
  const first = header + 1;
  const last = header + report.rows.length;
  const sheet = book.addWorksheet(report.title, {
    views: [voucher ? { state: 'normal', showGridLines: false } : { state: 'frozen', ySplit: header, showGridLines: false }],
    pageSetup: { paperSize: 9, orientation: report.columns.length > 5 ? 'landscape' : 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  sheet.pageSetup.printTitlesRow = '1:' + header;
  sheet.headerFooter.oddFooter = '&L' + pdfDate(new Date()) + '&RPage &P of &N';
  sheet.columns = report.columns.map(c => ({ width: c.width }));

  function banner(row: number, text: string, background: string, color: string, size: number, height: number) {
    sheet.mergeCells(row, 1, row, report.columns.length);
    const cell = sheet.getCell(row, 1);
    cell.value = text;
    paint(cell, background, color, size);
    sheet.getRow(row).height = height;
  }

  banner(1, report.title, ink, white, 22, 43);
  const lineCapacity = Math.max(30, report.columns.reduce((sum, c) => sum + c.width, 0) - 6);
  banner(2, report.context, ink, 'FFDCEBE4', 11, Math.max(28, Math.ceil(report.context.length / lineCapacity) * 17 + 8));
  banner(3, 'Amounts in ' + currencyCode() + '   /   Issued ' + pdfDate(new Date()), white, muted, 10, 25);
  sheet.getRow(4).height = 7;
  const heading = sheet.getRow(header);
  heading.values = report.columns.map(c => c.label);
  heading.height = 25;
  heading.eachCell(cell => paint(cell, teal, white, 11, true));
  const dateFormat = { DMY: 'dd/mm/yyyy', MDY: 'mm/dd/yyyy', YMD: 'yyyy-mm-dd' }[getDateOrder()];

  report.rows.forEach((values, i) => {
    const row = sheet.getRow(first + i);
    row.values = values.map(value => value === '' ? null : value);
    // Excel auto-fits wrapped rows on open when the row height is left unspecified.
    values.forEach((value, j) => {
      const cell = row.getCell(j + 1);
      paint(cell, i % 2 ? paper : white, ink, 11, voucher && i === 0);
      const format = report.columns[j].format;
      if (format === 'money' || (voucher && i === 0 && j === 1)) cell.numFmt = money;
      if (format === 'percent') cell.numFmt = '0.0%';
      if (value instanceof Date) cell.numFmt = dateFormat;
      if (typeof value === 'number') cell.alignment = { ...cell.alignment, horizontal: 'right' };
    });
    if (report.kind === 'category') {
      const n = row.number;
      row.getCell(4).value = { formula: 'B' + n + '-C' + n, result: values[3] as number };
      row.getCell(5).value = { formula: 'IFERROR(B' + n + '/B$' + (last + 1) + ',0)', result: values[4] as number };
      row.getCell(6).value = { formula: 'IFERROR(C' + n + '/C$' + (last + 1) + ',0)', result: values[5] as number };
    }
  });
  if (!report.rows.length) banner(first, report.empty, paper, muted, 11, 28);
  if (!voucher && report.rows.length) {
    sheet.autoFilter = { from: { row: header, column: 1 }, to: { row: last, column: report.columns.length } };
  }

  function styleTotal(row: Row) {
    row.height = 26;
    report.columns.forEach((_, i) => paint(row.getCell(i + 1), 'FFDFECE5', ink, 11, true));
  }

  if (report.columns.some(c => c.sum)) {
    const total = sheet.getRow(Math.max(last, first) + 1);
    total.getCell(1).value = 'Total';
    styleTotal(total);
    report.columns.forEach((col, j) => {
      if (!col.sum) return;
      const cell = total.getCell(j + 1);
      const letter = sheet.getColumn(j + 1).letter;
      cell.value = report.rows.length
        ? { formula: 'SUM(' + letter + first + ':' + letter + last + ')', result: columnTotal(report, j) }
        : 0;
      if (col.format === 'money') cell.numFmt = money;
    });
    if (report.kind === 'statement') {
      const net = sheet.getRow(total.number + 1);
      net.getCell(1).value = 'Net cash flow';
      styleTotal(net);
      net.getCell(8).value = { formula: 'H' + total.number + '-G' + total.number, result: columnTotal(report, 7) - columnTotal(report, 6) };
      net.getCell(8).numFmt = money;
    }
  }
  return book;
}

export async function downloadExcel(report: LedgerReport) {
  try {
    const book = await buildWorkbook(report);
    const data = await book.xlsx.writeBuffer();
    const url = URL.createObjectURL(new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = report.filename + '.xlsx';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch {
    toast.error('Could not download the Excel file. Try again.');
    return false;
  }
}
