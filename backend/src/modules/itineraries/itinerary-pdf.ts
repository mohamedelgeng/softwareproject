import PDFDocument = require('pdfkit');

export type PdfItinerary = {
  title: string;
  countries: string[];
  author: string;
  creditedAuthorName: string | null;
  startDate: string;
  endDate: string;
  days: Array<{
    dayNumber: number;
    date: string;
    city: string;
    notes: string;
    activities: Array<{ time: string | null; name: string; description: string; cost: number | null; currency: string | null }>;
    budgets: Array<{ category: string; description: string; amount: number; currency: string }>;
    transports: Array<{ mode: string; from: string; to: string; amount: number; currency: string }>;
    subtotals: Record<string, number>;
  }>;
  /** Converted totals in the owner's currency (ITN-14, ITN-18); null for public copies. */
  summary: { currency: string; rateDate: string; total: number; byCategory: Record<string, number> } | null;
  /** Unconverted totals per currency. */
  totalsByCurrency: Record<string, number>;
};

const NAVY = '#0f1a2c';
const GOLD = '#b8955a';
const INK = '#18202c';
const MUTED = '#5c6370';
const LINE = '#e4ddcf';
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The standard PDF fonts cover Latin-1 only: map common symbols and drop what they cannot draw. */
const safe = (text: string) =>
  text
    .replace(/→/g, '->')
    .replace(/[^\x09\x0a\x0d\x20-\xff–—‘’“”•…€]/g, '');
const money = (amount: number, currency: string) => `${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;
const longDate = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};
const shortDate = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};
const CATEGORY: Record<string, string> = { food: 'Food', accommodation: 'Accommodation', transport: 'Transport', activities: 'Activities' };

/** ITN-28: a printable A4 PDF of an itinerary: cover band, budget, then every day in order. */
export function renderItineraryPdf(it: PdfItinerary): Promise<Buffer> {
  const doc = new PDFDocument({ size: 'A4', margins: { top: 56, bottom: 64, left: 56, right: 56 }, bufferPages: true, info: { Title: safe(it.title), Author: safe(it.author), Creator: 'Trip Planner' } });
  const chunks: Buffer[] = [];
  doc.on('data', (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve) => doc.on('end', () => resolve(Buffer.concat(chunks))));
  const width = doc.page.width - 112;
  const left = 56;

  // Cover band.
  doc.rect(0, 0, doc.page.width, 190).fill(NAVY);
  doc.fillColor(GOLD).font('Helvetica-Bold').fontSize(9).text('TRIP PLANNER  ·  ITINERARY', left, 48, { characterSpacing: 2 });
  doc.fillColor('#ffffff').font('Times-Bold').fontSize(28).text(safe(it.title), left, 70, { width });
  doc.fillColor('#d9dde4').font('Helvetica').fontSize(10.5).text(safe(`${it.countries.join(' · ')}  ·  ${it.days.length} day${it.days.length === 1 ? '' : 's'}  ·  ${shortDate(it.startDate)} – ${shortDate(it.endDate)}`), left, doc.y + 8, { width });
  doc.text(safe(`Planned by ${it.author}${it.creditedAuthorName ? `, based on a plan by ${it.creditedAuthorName}` : ''}`), { width });
  doc.y = 214;

  // Budget.
  const hasMoney = Object.keys(it.totalsByCurrency).length > 0;
  if (it.summary || hasMoney) {
    const top = doc.y;
    doc.fillColor(MUTED).font('Helvetica-Bold').fontSize(8.5).text('BUDGET', left, top, { characterSpacing: 1.5 });
    if (it.summary) {
      doc.fillColor(INK).font('Times-Bold').fontSize(20).text(money(it.summary.total, it.summary.currency), left, doc.y + 4);
      const parts = Object.entries(it.summary.byCategory).filter(([, v]) => v > 0).map(([k, v]) => `${CATEGORY[k] ?? k} ${money(v, it.summary!.currency)}`);
      doc.fillColor(MUTED).font('Helvetica').fontSize(9.5).text(safe(parts.join('   ·   ') || 'No costs entered yet.'), { width });
      doc.fontSize(8).text(`Converted to ${it.summary.currency} at the exchange rates of ${shortDate(it.summary.rateDate)}.`, { width });
    } else {
      doc.fillColor(INK).font('Times-Bold').fontSize(16).text(Object.entries(it.totalsByCurrency).map(([c, v]) => money(v, c)).join('  +  '), left, doc.y + 4, { width });
    }
    doc.moveDown(0.8);
    doc.moveTo(left, doc.y).lineTo(left + width, doc.y).lineWidth(0.6).strokeColor(LINE).stroke();
    doc.moveDown(1);
  }

  // Days.
  let lastCity = '';
  for (const day of it.days) {
    if (doc.y > doc.page.height - 170) doc.addPage();
    if (day.city !== lastCity) {
      doc.fillColor(GOLD).font('Helvetica-Bold').fontSize(8.5).text(safe(day.city.toUpperCase()), left, doc.y, { characterSpacing: 2 });
      doc.moveDown(0.3);
      lastCity = day.city;
    }
    const headTop = doc.y;
    doc.fillColor(INK).font('Times-Bold').fontSize(15).text(`Day ${day.dayNumber}`, left, headTop, { continued: true }).font('Helvetica').fontSize(10).fillColor(MUTED).text(`    ${longDate(day.date)}`);
    // The line advanced by the small date font; keep clear of the larger heading.
    doc.y = Math.max(doc.y, headTop + 19);
    if (day.notes) doc.moveDown(0.2).fillColor(INK).font('Helvetica-Oblique').fontSize(10).text(safe(day.notes), { width });
    doc.moveDown(0.35);

    const row = (label: string, detail: string, amount?: string) => {
      if (doc.y > doc.page.height - 90) doc.addPage();
      const y = doc.y;
      doc.fillColor(INK).font('Helvetica').fontSize(10).text(safe(label), left + 12, y, { width: width - 130 });
      const after = doc.y;
      if (amount) doc.fillColor(INK).font('Helvetica').fontSize(10).text(amount, left + width - 110, y, { width: 110, align: 'right' });
      doc.y = after;
      if (detail) doc.fillColor(MUTED).fontSize(8.5).text(safe(detail), left + 12, doc.y, { width: width - 130 });
      doc.moveDown(0.25);
    };
    for (const a of day.activities) row(`${a.time ? `${a.time}  ` : ''}${a.name}`, a.description, a.cost != null ? money(a.cost, a.currency ?? '') : undefined);
    for (const b of day.budgets) row(`${CATEGORY[b.category] ?? b.category}: ${b.description}`, '', money(b.amount, b.currency));
    for (const t of day.transports) row(`${t.mode}: ${t.from} -> ${t.to}`, '', money(t.amount, t.currency));
    if (!day.activities.length && !day.budgets.length && !day.transports.length) doc.fillColor(MUTED).font('Helvetica-Oblique').fontSize(9.5).text('A free day: nothing planned yet.', left + 12);
    const subtotal = Object.entries(day.subtotals);
    if (subtotal.length) doc.fillColor(MUTED).font('Helvetica').fontSize(8.5).text(`Day total: ${subtotal.map(([c, v]) => money(v, c)).join(' + ')}`, left + 12, doc.y + 2, { width: width - 12, align: 'right' });
    doc.moveDown(0.6);
    doc.moveTo(left, doc.y).lineTo(left + width, doc.y).lineWidth(0.4).strokeColor(LINE).stroke();
    doc.moveDown(0.8);
  }
  if (!it.days.length) doc.fillColor(MUTED).font('Helvetica-Oblique').fontSize(11).text('This itinerary has no days yet.', left);

  // Footer on every page.
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    const bottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    doc.fillColor(MUTED).font('Helvetica').fontSize(8).text(safe(`${it.title}  ·  Trip Planner`), left, doc.page.height - 40, { width: width / 2, lineBreak: false });
    doc.text(`Page ${i - range.start + 1} of ${range.count}`, left + width / 2, doc.page.height - 40, { width: width / 2, align: 'right', lineBreak: false });
    doc.page.margins.bottom = bottom;
  }
  doc.end();
  return done;
}
