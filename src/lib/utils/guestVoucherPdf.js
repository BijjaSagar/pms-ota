// Guest "Stay voucher & receipt" as an A4 PDF (jsPDF, vector text), drawn from the same view model as the
// on-screen sheet (guestVoucher.js) in the TriponX Luxe palette: ink band, gold rules, ivory panels, serif names.
import { buildGuestVoucher } from './guestVoucher.js';
import { trackDownload } from '../analytics/monitoringTracker.js';

const INK = [28, 43, 45];
const INK2 = [74, 90, 92];
const MUTED = [110, 123, 124];
const LINE = [232, 224, 210];
const GOLD = [176, 141, 87];
const GOLD_DEEP = [138, 106, 56];
const WASH = [243, 234, 219];
const IVORY = [248, 244, 236];
const PAPER = [255, 253, 249];
const GREEN = [47, 107, 85];
const GREEN_WASH = [230, 240, 234];
const RED = [168, 72, 59];
const RED_WASH = [251, 237, 234];
const AMBER = [154, 106, 18];

// The PDF's built-in fonts cover Latin-1 / WinAnsi only.
const clean = (value) => String(value ?? '')
  .replace(/₹\s?/g, 'INR ')
  .replace(/[−–]/g, '-')
  .replace(/★/g, '*')
  .replace(/[“”]/g, '"')
  .replace(/[‘’]/g, "'")
  .replace(/[^\x20-\x7E\xA0-\xFF\u2014\u2022\u00B7]/g, '');
const money = (n) => `INR ${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(Number(n) || 0)}`;

export async function downloadGuestVoucherPdf(booking) {
  const { jsPDF } = await import('jspdf');
  const v = buildGuestVoucher(booking);
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 14;
  const CW = W - M * 2;
  let y = 0;

  doc.setProperties({ title: `TriponX Stay Voucher ${v.reference}`, subject: 'Stay voucher & receipt', creator: 'TriponX' });

  const color = (c, kind = 'text') => {
    if (kind === 'text') doc.setTextColor(...c);
    else if (kind === 'fill') doc.setFillColor(...c);
    else doc.setDrawColor(...c);
  };
  const font = (family, style, size) => { doc.setFont(family, style); doc.setFontSize(size); };
  const pageBg = () => { color(PAPER, 'fill'); doc.rect(0, 0, W, H, 'F'); };
  const ensure = (needed) => {
    if (y + needed > H - 22) {
      doc.addPage();
      pageBg();
      y = M;
    }
  };
  const heading = (label, x, width, atY) => {
    font('times', 'bold', 13);
    color(INK);
    doc.text(clean(label), x, atY);
    const tw = doc.getTextWidth(clean(label));
    color(GOLD, 'draw');
    doc.setLineWidth(0.3);
    doc.line(x + tw + 3, atY - 1.2, x + width, atY - 1.2);
  };
  // label/value rows in a column; returns the height used
  const rows = (list, x, width, atY, labelW = 26, draw = true) => {
    let yy = atY;
    list.forEach(([k, val]) => {
      font('helvetica', 'normal', 9);
      const lines = doc.splitTextToSize(clean(val), width - labelW);
      if (draw) {
        font('helvetica', 'bold', 6.8);
        color(MUTED);
        doc.text(clean(k).toUpperCase(), x, yy);
        font('helvetica', 'bold', 9);
        color(INK);
        doc.text(lines, x + labelW, yy);
      }
      yy += lines.length * 4.1 + 2;
    });
    return yy - atY;
  };

  pageBg();

  // ---------- band ----------
  color(INK, 'fill');
  doc.rect(0, 0, W, 26, 'F');
  color(GOLD, 'fill');
  doc.rect(0, 26, W, 1.1, 'F');
  color(GOLD, 'fill');
  doc.roundedRect(M, 7.5, 11, 11, 2.4, 2.4, 'F');
  font('times', 'bold', 15);
  color(INK);
  doc.text('T', M + 5.5, 15.4, { align: 'center' });
  font('helvetica', 'bold', 15);
  doc.setTextColor(255, 255, 255);
  doc.text('Tripon', M + 14, 15.6);
  const tw = doc.getTextWidth('Tripon');
  color(GOLD);
  doc.text('X', M + 14 + tw, 15.6);
  font('times', 'bold', 16);
  doc.setTextColor(255, 255, 255);
  doc.text('Stay voucher & receipt', W - M, 13.5, { align: 'right' });
  font('helvetica', 'normal', 8);
  doc.setTextColor(217, 199, 166);
  doc.text(clean(`Issued ${v.issuedOn}`), W - M, 19, { align: 'right' });
  y = 27.1;

  // ---------- ID strip ----------
  color(IVORY, 'fill');
  doc.rect(0, y, W, 17, 'F');
  color(LINE, 'draw');
  doc.setLineWidth(0.2);
  doc.line(0, y + 17, W, y + 17);
  const ids = [['Booking ID', v.reference, true], ...(v.hotelCode ? [['Hotel ID', v.hotelCode, true]] : []), ...(v.bookedOn ? [['Booked on', v.bookedOn, false]] : [])];
  const colW = (CW - 34) / ids.length;
  ids.forEach(([k, val, mono], i) => {
    const x = M + i * colW;
    font('helvetica', 'bold', 6.5);
    color(MUTED);
    doc.text(k.toUpperCase(), x, y + 6.5);
    font(mono ? 'courier' : 'helvetica', 'bold', mono ? 10.5 : 9);
    color(INK);
    doc.text(clean(val), x, y + 12.2);
  });
  // status stamp
  const stampColor = v.cancelled ? RED : v.status === 'pending_payment' ? AMBER : GREEN;
  font('helvetica', 'bold', 8);
  const label = clean(v.statusLabel).toUpperCase();
  const sw = doc.getTextWidth(label) + 8;
  color(stampColor, 'draw');
  doc.setLineWidth(0.5);
  doc.roundedRect(W - M - sw, y + 4.5, sw, 8, 1.2, 1.2, 'S');
  color(stampColor);
  doc.text(label, W - M - sw / 2, y + 9.8, { align: 'center' });
  y += 17;

  // ---------- hotel ----------
  y += 9;
  if (v.hotel.kind) {
    font('helvetica', 'bold', 7);
    color(GOLD_DEEP);
    doc.text(clean(v.hotel.kind).toUpperCase(), M, y);
    y += 8.5;
  }
  font('times', 'bold', 21);
  color(INK);
  const nameLines = doc.splitTextToSize(clean(v.hotel.name), CW);
  doc.text(nameLines, M, y);
  y += nameLines.length * 7.5;
  if (v.hotel.city) {
    font('helvetica', 'bold', 9.5);
    color(INK2);
    doc.text(clean(v.hotel.city), M, y);
    y += 5;
  }
  const contact = [v.hotel.address, v.hotel.phone ? `Tel ${v.hotel.phone}` : '', v.hotel.email].filter(Boolean).join('   ·   ');
  if (contact) {
    font('helvetica', 'normal', 8.5);
    color(INK2);
    const cl = doc.splitTextToSize(clean(contact), CW);
    doc.text(cl, M, y);
    y += cl.length * 4;
  }
  if (v.hotel.directions) {
    font('helvetica', 'bold', 8.5);
    color(GOLD_DEEP);
    doc.textWithLink('Get directions >', M, y + 1, { url: v.hotel.directions });
    y += 4;
  }

  // ---------- stay strip ----------
  y += 5;
  const sh = 21;
  color(LINE, 'draw');
  doc.setLineWidth(0.3);
  doc.roundedRect(M, y, CW, sh, 3, 3, 'S');
  const cell = (k, day, time, x, align) => {
    font('helvetica', 'bold', 6.8);
    color(GOLD_DEEP);
    doc.text(k, x, y + 6, { align });
    font('helvetica', 'bold', 11);
    color(INK);
    doc.text(clean(day || '-'), x, y + 12, { align });
    if (time) {
      font('helvetica', 'normal', 8);
      color(MUTED);
      doc.text(clean(time), x, y + 17, { align });
    }
  };
  cell('CHECK-IN', v.stay.checkIn, v.stay.checkInTime, M + 6, 'left');
  cell('CHECK-OUT', v.stay.checkOut, v.stay.checkOutTime, W - M - 6, 'right');
  color(WASH, 'fill');
  doc.circle(W / 2, y + sh / 2, 8.2, 'F');
  font('times', 'bold', 15);
  color(INK);
  doc.text(String(v.stay.nights || '-'), W / 2, y + sh / 2 + 1.2, { align: 'center' });
  font('helvetica', 'bold', 5.6);
  color(GOLD_DEEP);
  doc.text(v.stay.nights === 1 ? 'NIGHT' : 'NIGHTS', W / 2, y + sh / 2 + 4.8, { align: 'center' });
  y += sh + 9;

  // ---------- guest + room ----------
  const half = (CW - 10) / 2;
  const guestRows = [
    ['Lead guest', v.guest.lead], ['Also staying', v.guest.others.join(', ')], ['Email', v.guest.email],
    ['Mobile', v.guest.phone], ['Arriving', v.guest.arrival], ['GST', v.guest.gst],
  ].filter(([, val]) => val);
  const roomRows = [
    ['Room', `${v.room.name}${v.room.count > 1 ? ` x ${v.room.count}` : ''}`], ['Guests', v.room.occupancy], ['Meal plan', v.room.meal],
    ['Features', [v.room.bed, v.room.size, v.room.view].filter(Boolean).join(' · ')], ['Extras', v.room.extras.join(', ')], ['Requests', v.guest.requests],
  ].filter(([, val]) => val);
  const blockH = Math.max(rows(guestRows, M, half, 0, 26, false), rows(roomRows, M, half, 0, 26, false)) + 8;
  ensure(blockH + 4);
  heading('Guest', M, half, y);
  heading('Room', M + half + 10, half, y);
  rows(guestRows, M, half, y + 7);
  rows(roomRows, M + half + 10, half, y + 7);
  y += blockH + 6;

  // ---------- receipt ----------
  ensure(20 + v.lines.length * 7 + 30);
  heading('Receipt', M, CW, y);
  y += 7;
  font('helvetica', 'bold', 6.8);
  color(MUTED);
  doc.text('DESCRIPTION', M, y);
  doc.text('AMOUNT', W - M, y, { align: 'right' });
  y += 2.5;
  v.lines.forEach((l) => {
    font('helvetica', 'normal', 9.2);
    const ll = doc.splitTextToSize(clean(l.label), CW - 40);
    const rh = ll.length * 4.2 + 3.2;
    color(l.kind === 'discount' ? GREEN : INK2);
    doc.text(ll, M, y + 4.4);
    font('helvetica', 'bold', 9.2);
    color(l.kind === 'discount' ? GREEN : INK);
    doc.text(`${l.kind === 'discount' ? '- ' : ''}${money(l.amount)}`, W - M, y + 4.4, { align: 'right' });
    y += rh;
    color(LINE, 'draw');
    doc.setLineDashPattern([0.8, 0.8], 0);
    doc.setLineWidth(0.2);
    doc.line(M, y, W - M, y);
    doc.setLineDashPattern([], 0);
  });
  y += 6;
  font('helvetica', 'bold', 10.5);
  color(INK);
  doc.text('Booking total', M, y);
  doc.text(money(v.total), W - M, y, { align: 'right' });
  y += 5;

  // pay box
  const tone = v.payment.tone;
  const boxFill = tone === 'paid' || tone === 'refund' ? GREEN_WASH : tone === 'void' ? RED_WASH : WASH;
  const boxEdge = tone === 'paid' || tone === 'refund' ? GREEN : tone === 'void' ? RED : GOLD;
  font('helvetica', 'normal', 8.4);
  const note = `${v.payment.note}${v.savings > 0 ? ` You saved ${money(v.savings)}.` : ''}`;
  const noteLines = doc.splitTextToSize(clean(note), CW - 14);
  const wordLines = doc.splitTextToSize(clean(v.amountWords), CW - 14);
  const bh = 14 + wordLines.length * 4 + noteLines.length * 3.9 + 3;
  ensure(bh + 4);
  color(boxFill, 'fill');
  doc.roundedRect(M, y, CW, bh, 3, 3, 'F');
  color(boxEdge, 'fill');
  doc.rect(M, y, 1.4, bh, 'F');
  font('helvetica', 'bold', 7.5);
  color(INK2);
  doc.text(clean(v.payment.label).toUpperCase(), M + 6, y + 8.4);
  font('times', 'bold', 18);
  color(INK);
  doc.text(money(v.payment.amount), W - M - 5, y + 9.2, { align: 'right' });
  font('helvetica', 'italic', 8.4);
  color(INK2);
  doc.text(wordLines, M + 6, y + 15);
  font('helvetica', 'normal', 8.2);
  color(MUTED);
  doc.text(noteLines, M + 6, y + 15 + wordLines.length * 4);
  y += bh + 9;

  // ---------- policies + good to know ----------
  const policyRows = [
    ['Cancellation', v.policies.cancellation], ['Children', v.policies.children], ['Pets', v.policies.pets],
    ['House rules', v.policies.houseRules.join(' · ')],
  ].filter(([, val]) => val);
  font('helvetica', 'normal', 8.4);
  const noteBlocks = v.notes.map((n) => doc.splitTextToSize(clean(n), half - 5));
  const notesH = noteBlocks.reduce((s, b) => s + b.length * 3.9 + 2, 0);
  const finH = Math.max(rows(policyRows, M, half, 0, 24, false), notesH) + 8;
  ensure(finH + 4);
  heading('Hotel policies', M, half, y);
  heading('Good to know', M + half + 10, half, y);
  rows(policyRows, M, half, y + 7, 24);
  let ny = y + 7;
  noteBlocks.forEach((b) => {
    color(GOLD, 'fill');
    doc.circle(M + half + 11, ny - 1.2, 0.8, 'F');
    font('helvetica', 'normal', 8.4);
    color(INK2);
    doc.text(b, M + half + 15, ny);
    ny += b.length * 3.9 + 2;
  });
  y += finH;

  // ---------- footer on every page ----------
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p += 1) {
    doc.setPage(p);
    color(IVORY, 'fill');
    doc.rect(0, H - 16, W, 16, 'F');
    color(GOLD, 'fill');
    doc.rect(0, H - 16, W, 0.6, 'F');
    font('helvetica', 'normal', 7.6);
    color(INK2);
    doc.text(clean(`Need help? Open My trips or Help & Support on TriponX and quote Booking ID ${v.reference}.`), M, H - 8.5);
    font('times', 'italic', 9.5);
    color(GOLD_DEEP);
    doc.text(pages > 1 ? `TriponX · page ${p} of ${pages}` : 'TriponX · curated stays', W - M, H - 8.5, { align: 'right' });
  }

  doc.save(`TriponX-Voucher-${String(v.reference).replace(/[^A-Za-z0-9-]/g, '')}.pdf`);
  trackDownload({ fileType: 'pdf', fileKind: 'guest voucher', moduleName: 'BOOKING', recordType: 'BOOKING', recordId: v.reference });
}
