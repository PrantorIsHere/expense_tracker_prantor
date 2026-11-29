const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const JsBarcode = require('jsbarcode');

// Real TypeScript modules with isolated settings and session; no server or personal data.
function loadModule(relative, overrides = {}) {
  const filename = path.resolve(__dirname, '../src/lib', relative);
  const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true }
  }).outputText;
  const module = { exports: {} };
  // ExcelJS checks array and date constructors, so run the compiled modules in its realm.
  const run = vm.compileFunction(compiled, ['module', 'exports', 'require'], { filename });
  run(module, module.exports, name => {
    if (name in overrides) return overrides[name];
    if (name.startsWith('./')) return loadModule(`${name.slice(2)}.ts`, overrides);
    return require(name);
  });
  return module.exports;
}

const overrides = {
  './storage': { getUserSettingsSync: () => ({ currency: 'BDT', softwareName: 'Expense Tracker' }) },
  './auth': { getCurrentSession: () => ({ username: 'tester' }) },
};
const style = loadModule('pdfStyle.ts', overrides);
const voucher = loadModule('voucherGenerator.ts', overrides);
const statement = loadModule('monthlyStatementPDF.ts', overrides);
const period = loadModule('statementPeriod.ts', overrides);

const ARROW = String.fromCharCode(0x2192);
const BS = String.fromCharCode(92);
const user = { id: 'u1', name: 'Karim', createdAt: '' };
const category = { id: 'c1', name: 'Transport', createdAt: '' };
const tx = (fields = {}) => ({
  id: 'id', voucherId: '2026-11-28-0001', title: 'Bus fare', amount: 160, type: 'expense',
  categoryId: 'c1', userId: 'u1', date: '2026-11-28T10:00:00+06:00', createdAt: '', updatedAt: '', ...fields
});
const november = () => period.createStatementPeriod('2026-11-01', '2026-11-28');

test('amounts in words follow the currency', () => {
  assert.equal(style.amountInWords(0, 'BDT'), 'Zero taka only');
  assert.equal(style.amountInWords(160, 'BDT'), 'One hundred sixty taka only');
  assert.equal(style.amountInWords(160.5, 'BDT'), 'One hundred sixty taka and fifty paisa only');
  assert.equal(style.amountInWords(100000, 'BDT'), 'One lakh taka only');
  assert.equal(style.amountInWords(9876543210.55, 'BDT'),
    'Nine hundred eighty seven crore sixty five lakh forty three thousand two hundred ten taka and fifty five paisa only');
  assert.equal(style.amountInWords(1.01, 'USD'), 'One US dollar and one cent only');
  assert.equal(style.amountInWords(1500000, 'USD'), 'One million five hundred thousand US dollars only');
});

test('money keeps two decimals, separators and a sign that copies as a minus', () => {
  assert.equal(style.formatMoney(3227.15), '3,227.15');
  assert.equal(style.formatSignedMoney(3227.15 - 25829.15, 'BDT'), '-BDT 22,602.00');
  assert.equal(style.formatSignedMoney(75, 'BDT'), '+BDT 75.00');
  assert.equal(style.formatSignedMoney(0, 'BDT'), 'BDT 0.00');
});

test('text the built-in font cannot print is made safe', () => {
  assert.equal(style.pdfText(`Transfer: BRAC Bank ${ARROW} Cash`), 'Transfer: BRAC Bank to Cash');
  assert.equal(style.pdfText(`Net ${String.fromCharCode(0x2212)}5`), 'Net -5');
  assert.equal(style.pdfText(`${String.fromCharCode(0x09ac, 0x09be)} groceries`), '? groceries');
  assert.equal(style.transferRoute({ title: `Transfer: MTB ${ARROW} bKash` }), 'MTB to bKash');
  assert.equal(style.transferRoute({ title: 'x', accountName: 'Cash', toAccountName: 'bKash' }), 'Cash to bKash');
});

test('payment voucher is one 210 x 99 mm landscape page with the transaction details', () => {
  const doc = voucher.generateVoucherPDF(tx(), user, category);
  assert.equal(doc.getNumberOfPages(), 1);
  assert.equal(Math.round(doc.internal.pageSize.getWidth()), 210);
  assert.equal(Math.round(doc.internal.pageSize.getHeight()), 99);
  const content = doc.output();
  const box = content.slice(content.indexOf('/MediaBox [') + 11).split(']')[0].trim().split(' ').map(Number);
  assert.ok(Math.abs(box[2] - 595.276) < 0.01 && Math.abs(box[3] - 280.630) < 0.01, `page is ${box[2]} x ${box[3]} pt`);
  for (const text of ['Payment Voucher', 'VOUCHER ID', 'DATE', '2026-11-28-0001', '28/11/2026', 'BDT', '160.00',
    'One hundred sixty taka only', 'PAYER', 'tester', 'PAYEE', 'Karim', 'TYPE', 'Expense', 'CATEGORY', 'Transport',
    'PURPOSE', 'Bus fare', 'This is a system-generated voucher. No signature required.', 'Generated ']) {
    assert.ok(content.includes(text), `voucher must include ${text}`);
  }
  assert.ok(!content.includes('PAID'));
});

test('voucher barcode keeps the CODE128 payload and draws every bar', () => {
  const id = 'V-20261102-0001';
  const content = voucher.generateVoucherPDF(tx({ voucherId: id }), user, category).output();
  const holder = {};
  JsBarcode(holder, id, { format: 'CODE128' });
  const bars = (holder.encodings.map(e => e.data).join('').match(/1+/g) || []).length;
  const rectangles = (content.match(/ re/g) || []).length;
  assert.ok(rectangles >= bars, `expected at least ${bars} bar rectangles, found ${rectangles}`);
});

test('voucher purpose uses the description with the transaction title as fallback', () => {
  const described = voucher.generateVoucherPDF(tx({ description: 'Office trip' }), user, category).output();
  assert.ok(described.includes('(PURPOSE)') && described.includes('(Office trip)'));
  assert.ok(!described.includes('(Bus fare)'));
  const fallback = voucher.generateVoucherPDF(tx({ description: '  ' }), user, category).output();
  assert.ok(fallback.includes('(PURPOSE)') && fallback.includes('(Bus fare)'));
});

test('transfers get a voucher without a person, and large amounts stay on one page', () => {
  const transfer = voucher.generateVoucherPDF(
    tx({ type: 'transfer', voucherId: 'V-20261102-0001', title: `Transfer: BRAC Bank ${ARROW} Cash`, userId: '' }),
    undefined, { id: 'c6', name: 'Transfer', createdAt: '' }).output();
  assert.ok(transfer.includes('Transfer: BRAC Bank to Cash'));
  const large = voucher.generateVoucherPDF(tx({ amount: 9876543210.55, title: 'A '.repeat(200) }), user, category);
  assert.equal(large.getNumberOfPages(), 1);
  assert.ok(large.output().includes('9,876,543,210.55'));
});

test('statement ledger: transfers in words, loans classified, totals signed', () => {
  const rows = [
    tx({ id: 'a', voucherId: '2026-11-02-0001', type: 'income', amount: 3227.15, title: 'Interest', date: '2026-11-02T09:00:00+06:00' }),
    tx({ id: 'b', voucherId: '2026-11-03-0001', type: 'expense', amount: 25829.15, title: 'Tour', date: '2026-11-03T09:00:00+06:00' }),
    tx({ id: 'c', voucherId: 'V-20261104-0001', type: 'transfer', amount: 5000, title: `Transfer: BRAC Bank ${ARROW} Cash`, userId: '', date: '2026-11-04T09:00:00+06:00' }),
    tx({ id: 'd', voucherId: '2026-11-05-0001', type: 'loan_given', amount: 300, title: 'Loan Given to Rahim', date: '2026-11-05T09:00:00+06:00' }),
    tx({ id: 'e', voucherId: '2026-11-06-0001', type: 'loan_received', amount: 300, title: 'Loan Repayment from Rahim', date: '2026-11-06T09:00:00+06:00' }),
  ];
  const content = statement.generateStatementPDF(rows, [user], [category], november()).output();
  // In: 3,227.15 income + 300 repaid to you. Out: 25,829.15 expense + 300 lent. Transfers count in neither.
  for (const text of ['BDT 3,527.15', 'BDT 26,129.15', '-BDT 22,602.00', 'BRAC Bank to Cash', 'BDT 5,000.00',
    'Loan given', 'Loan repaid to you', 'Transfers between accounts are not counted in the totals.',
    'This is a computer-generated statement and does not require a signature.',
    `Money Out ${BS}(BDT${BS})`, `Money In ${BS}(BDT${BS})`, 'Transaction Details', 'Voucher ID']) {
    assert.ok(content.includes(text), `statement must include ${text}`);
  }
  assert.ok(!content.includes('info@company.com'));
  assert.ok(!content.includes(String.fromCharCode(0)), 'no text may fall back to two-byte encoding');
});

test('an empty period still produces a complete one-page statement', () => {
  const doc = statement.generateStatementPDF([], [], [], november());
  assert.equal(doc.getNumberOfPages(), 1);
  const content = doc.output();
  for (const text of ['No transactions in this period.', 'BDT 0.00', 'Page 1 of 1']) {
    assert.ok(content.includes(text), `empty statement must include ${text}`);
  }
});

test('filters chosen in Reports are named in the header', () => {
  const content = statement.generateStatementPDF([tx()], [user], [category], november(), { filters: ['Account: BRAC Bank'] }).output();
  assert.ok(content.includes('Filtered') && content.includes('Account: BRAC Bank'));
});

const data = loadModule('reportData.ts', overrides);
const { buildWorkbook } = loadModule('reportWorkbook.ts', overrides);
const { buildTablePDF } = loadModule('tableReportPDF.ts', overrides);

test('category exports count each income or expense once and preserve historical category names', async () => {
  const groups = data.categorySummary([
    tx({ type: 'income', amount: 250, categoryName: 'Old name' }),
    tx({ categoryId: '', categoryName: 'transport', amount: 40 }),
    tx({ categoryId: '', categoryName: 'Books', amount: 15 }),
    tx({ categoryId: '', categoryName: 'Food', amount: 20 }),
    tx({ type: 'transfer', amount: 999 }),
  ], [category]);
  const report = data.categoryReport(groups, 'All time');
  const pdf = buildTablePDF(report).output();
  for (const name of ['Transport', 'Books', 'Food', '175.00']) assert.ok(pdf.includes(name));
  const book = await buildWorkbook(report);
  const reopened = new (require('exceljs').Workbook)();
  await reopened.xlsx.load(await book.xlsx.writeBuffer());
  const sheet = reopened.worksheets[0];
  assert.equal(sheet.getCell('D9').result, 175);
  assert.equal(sheet.getCell('G9').result, 4);
  assert.equal(sheet.getCell('E6').result, 1);
  assert.equal(sheet.getCell('F6').formula, 'IFERROR(C6/C$9,0)');
  assert.equal(sheet.getCell('A5').fill.fgColor.argb, 'FF185A53');
});

test('Excel statement uses Dhaka dates, period filters and separate transfer amounts', async () => {
  const report = data.statementReport([
    tx({ date: '2026-10-31T19:00:00Z', amount: 100 }),
    tx({ type: 'loan_taken', amount: 200 }),
    tx({ type: 'transfer', amount: 900 }),
    tx({ date: '2026-11-29', amount: 500 }),
  ], [user], [category], november(), ['Account: Cash']);
  const sheet = (await buildWorkbook(report)).worksheets[0];
  assert.match(sheet.getCell('A2').value, /Account: Cash/);
  assert.equal(sheet.getCell('A6').value.toISOString(), '2026-11-01T00:00:00.000Z');
  assert.equal(sheet.getCell('I8').value, 900);
  assert.equal(sheet.getCell('G9').result, 100);
  assert.equal(sheet.getCell('H9').result, 200);
  assert.equal(sheet.getCell('H10').result, 100);
});

test('empty histories export a zero total and long rent notes continue across PDF pages', async () => {
  const empty = data.historyReport([]);
  const sheet = (await buildWorkbook(empty)).worksheets[0];
  assert.equal(sheet.getCell('A6').value, empty.empty);
  assert.equal(sheet.getCell('C7').value, 0);
  const rents = Array.from({ length: 70 }, (_, i) => ({
    month: 'Month ' + (i + 1), amount: 123.45, date: '2026-11-10',
    deedNote: i === 69 ? 'Renewal terms. '.repeat(400) + 'End of deed.' : '',
  }));
  const pdf = buildTablePDF(data.rentReport(rents));
  assert.ok(pdf.getNumberOfPages() > 2);
  assert.ok(pdf.output().includes('End of deed.'));
  const rentSheet = (await buildWorkbook(data.rentReport(rents))).worksheets[0];
  assert.equal(rentSheet.getCell('D75').value, rents[69].deedNote);
});
