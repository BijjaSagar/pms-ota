import { trackDownload } from '../analytics/monitoringTracker.js';

const sanitizeText = (value, maxLen = 160) =>
  String(value ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, maxLen);

const sanitizeFilename = (name) =>
  String(name ?? 'report')
    .replace(/[^A-Za-z0-9_.-]/g, '-')
    .replace(/-{2,}/g, '-')
    .slice(0, 80);

export const pdfMoney = (value, currency = 'INR') => {
  const code = /^[A-Z]{3}$/.test(String(currency ?? '')) ? String(currency) : 'INR';
  const locale = code === 'INR' ? 'en-IN' : 'en-US';
  // Exact amounts (rupees and paise), e.g. INR 6,960.00 / INR 309.60.
  return `${code} ${new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value) || 0)}`;
};

async function loadDoc(title) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  doc.setProperties({
    title: sanitizeText(title, 120),
    subject: 'TriponX Partner Hub payments report',
    creator: 'TriponX Partner Hub',
  });
  return doc;
}

function drawHeading(doc, title, subtitle) {
  const width = doc.internal.pageSize.getWidth();
  const maxWidth = width - 28;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(28, 43, 45);
  const titleLines = doc.splitTextToSize(sanitizeText(title, 120), maxWidth);
  doc.text(titleLines, 14, 18);

  const subY = 18 + titleLines.length * 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(91, 105, 101);
  const subLines = doc.splitTextToSize(sanitizeText(subtitle, 180), maxWidth);
  doc.text(subLines, 14, subY);

  const ruleY = subY + subLines.length * 4.5 + 2;
  doc.setDrawColor(210, 220, 215);
  doc.line(14, ruleY, width - 14, ruleY);
  return ruleY + 6;
}

function drawSummary(doc, items, startY) {
  const width = doc.internal.pageSize.getWidth();
  const contentWidth = width - 28;
  const cardWidth = (contentWidth - 6) / Math.min(items.length, 2);
  const y = startY;

  items.forEach((item, index) => {
    const column = index % 2;
    const row = Math.floor(index / 2);
    const x = 14 + column * (cardWidth + 6);
    const cardY = y + row * 15;
    doc.setFillColor(242, 247, 244);
    doc.roundedRect(x, cardY, cardWidth, 12, 2, 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(91, 105, 101);
    doc.text(sanitizeText(item.label, 40).toUpperCase(), x + 3, cardY + 4.5);
    doc.setFontSize(10);
    doc.setTextColor(28, 43, 45);
    doc.text(sanitizeText(item.value, 48), x + 3, cardY + 9);
  });

  return y + Math.ceil(items.length / 2) * 15 + 3;
}

function drawTable(doc, columns, rows, startY) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const weight = columns.reduce((total, column) => total + (column.width ?? 1), 0);
  const widths = columns.map((column) => ((column.width ?? 1) / weight) * contentWidth);
  let y = startY;

  const header = () => {
    doc.setFillColor(236, 242, 239);
    doc.rect(margin, y, contentWidth, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(28, 43, 45);
    let x = margin;
    columns.forEach((column, index) => {
      doc.text(sanitizeText(column.label, 40).toUpperCase(), x + 2, y + 5.2);
      x += widths[index];
    });
    y += 8;
  };

  header();
  rows.forEach((row, rowIndex) => {
    const cells = columns.map((column, index) => ({
      lines: doc.splitTextToSize(sanitizeText(row[column.key], 120), widths[index] - 4).slice(0, 6),
      width: widths[index],
    }));
    const height = Math.max(...cells.map((cell) => Math.max(1, cell.lines.length))) * 4.2 + 4;

    if (y + height > pageHeight - margin) {
      doc.addPage();
      y = margin;
      header();
    }

    if (rowIndex % 2 === 1) {
      doc.setFillColor(249, 250, 249);
      doc.rect(margin, y, contentWidth, height, 'F');
    }

    let x = margin;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(41, 56, 54);
    cells.forEach((cell, index) => {
      doc.text(cell.lines, x + 2, y + 4);
      x += cell.width;
    });

    y += height;
    doc.setDrawColor(220, 226, 222);
    doc.line(margin, y, margin + contentWidth, y);
  });

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(120, 132, 128);
    doc.text(
      `Page ${page} of ${pages}`,
      doc.internal.pageSize.getWidth() - 14,
      doc.internal.pageSize.getHeight() - 8,
      { align: 'right' },
    );
  }
}

export async function downloadPaymentsPdf({ title, subtitle, summary, columns, rows, filename, track = {} }) {
  const doc = await loadDoc(title);
  let y = drawHeading(doc, title, subtitle);
  y = drawSummary(doc, summary, y);
  drawTable(doc, columns, rows, y);
  doc.save(sanitizeFilename(filename));
  trackDownload({
    fileType: 'pdf', fileKind: track.fileKind || 'payments report', moduleName: 'PARTNER_PAYMENTS',
    recordType: track.recordType, recordId: track.recordId,
  });
}

export async function downloadDetailedStatementPdf({
  summary,
  payouts,
  rangeLabel = 'Month Till Date',
  currency = 'INR',
  truncated = false,
}) {
  const truncNote = truncated ? ' · First 500 records shown' : '';
  await downloadPaymentsPdf({
    title: 'Payment Settlement Statement',
    subtitle: `Detailed payout history · ${rangeLabel}${truncNote} · TriponX Partner Hub`,
    summary: [
      { label: 'Payments made', value: summary.paymentsMade ?? 0 },
      { label: 'Bookings count', value: summary.bookingsCount ?? 0 },
      { label: 'Payment settled', value: pdfMoney(summary.settled, currency) },
      { label: 'Amount transferred', value: pdfMoney(summary.transferred, currency) },
    ],
    columns: [
      { key: 'reference', label: 'Payment reference', width: 2 },
      { key: 'date', label: 'Payment date', width: 1.4 },
      { key: 'bookings', label: 'Bookings', width: 1 },
      { key: 'settled', label: 'Settled', width: 1.5 },
      { key: 'transferred', label: 'Transferred', width: 1.5 },
      { key: 'adjusted', label: 'Adjusted', width: 1.2 },
    ],
    rows: payouts.map((payout) => ({
      ...payout,
      date: formatPdfDate(payout.date),
      settled: pdfMoney(payout.settled, payout.currency || currency),
      transferred: pdfMoney(payout.transferred, payout.currency || currency),
      adjusted: pdfMoney(payout.adjusted, payout.currency || currency),
    })),
    filename: 'payment-settlement-statement.pdf',
    track: { fileKind: 'settlement statement' },
  });
}

export async function downloadPayoutReportPdf(payout, bookings = [], { truncated = false } = {}) {
  const hasBookings = Array.isArray(bookings) && bookings.length > 0;
  const currency = payout.currency || 'INR';
  const utrNote = payout.utrReference ? ` · UTR ${payout.utrReference}` : '';
  const bankNote = payout.bankAccountLast4 ? ` · Bank ****${payout.bankAccountLast4}` : '';
  const truncNote = truncated ? ' · First 500 bookings shown' : '';

  await downloadPaymentsPdf({
    title: `Settlement Report ${payout.reference}`,
    subtitle: `Individual transaction report · ${formatPdfDate(payout.date)}${utrNote}${bankNote}${truncNote}`,
    summary: [
      { label: 'Payment reference', value: payout.reference },
      { label: 'Bookings covered', value: payout.bookings ?? bookings.length },
      { label: 'Payment settled', value: pdfMoney(payout.settled, currency) },
      { label: 'Amount transferred', value: pdfMoney(payout.transferred, currency) },
      { label: 'Amount adjusted', value: pdfMoney(payout.adjusted, currency) },
    ],
    columns: hasBookings
      ? [
          { key: 'id', label: 'Booking ID', width: 1.5 },
          { key: 'guest', label: 'Guest', width: 1.5 },
          { key: 'stay', label: 'Stay', width: 1.5 },
          { key: 'commissionAmount', label: 'Commission', width: 1.2 },
          { key: 'commissionGstAmount', label: 'GST on commission', width: 1.2 },
          { key: 'taxWithheldAmount', label: 'TDS u/s 194-O', width: 1.1 },
          { key: 'payable', label: 'Payable to property', width: 1.3 },
          { key: 'transferred', label: 'Transferred', width: 1.3 },
          { key: 'adjusted', label: 'Adjusted', width: 1.2 },
        ]
      : [
          { key: 'label', label: 'Detail', width: 2 },
          { key: 'value', label: 'Amount', width: 2 },
        ],
    rows: hasBookings
      ? bookings.map((row) => ({
          ...row,
          commissionAmount: pdfMoney(row.commissionAmount, row.currency || currency),
          commissionGstAmount: pdfMoney(row.commissionGstAmount, row.currency || currency),
          taxWithheldAmount: pdfMoney(row.taxWithheldAmount, row.currency || currency),
          payable: pdfMoney(row.payable, row.currency || currency),
          transferred: pdfMoney(row.transferred, row.currency || currency),
          adjusted: pdfMoney(row.adjusted, row.currency || currency),
        }))
      : [
          { label: 'Payment settled', value: pdfMoney(payout.settled, currency) },
          { label: 'Amount transferred', value: pdfMoney(payout.transferred, currency) },
          { label: 'Amount adjusted', value: pdfMoney(payout.adjusted, currency) },
        ],
    filename: `${sanitizeFilename(payout.reference)}-report.pdf`,
    track: { fileKind: 'payout settlement report', recordType: 'PAYOUT', recordId: payout.id ?? payout.reference },
  });
}

function formatPdfDate(iso) {
  if (!iso) return '—';
  const parsed = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return sanitizeText(iso, 32);
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(parsed);
}
