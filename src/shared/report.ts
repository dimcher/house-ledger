import type { Entry, Lists, NamedItem, Receipt } from './model';

export type ReportLine = { name: string; spentCents: number; incomeCents: number };
type Label = 'buildingId' | 'categoryId';

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'application/pdf': 'pdf',
};
const CSV_HEADER = ['Date', 'Type', 'Amount', 'Building', 'Category', 'Vendor', 'Description', 'Receipt files'];

function nameOf(items: NamedItem[], id: string | null): string {
  return items.find((item) => item.id === id)?.name ?? '';
}

function spentCents({ type, amountCents }: Entry): number {
  if (type === 'income') return 0;
  return (type === 'refund' ? -1 : 1) * (amountCents ?? 0);
}

function toLine(name: string, entries: Entry[]): ReportLine {
  const income = entries.filter((entry) => entry.type === 'income');
  return {
    name,
    spentCents: entries.reduce((sum, entry) => sum + spentCents(entry), 0),
    incomeCents: income.reduce((sum, entry) => sum + (entry.amountCents ?? 0), 0),
  };
}

export function totalLine(entries: Entry[]): ReportLine {
  return toLine('Total', entries);
}

export function linesBy(label: Label, entries: Entry[], items: NamedItem[], emptyName: string): ReportLine[] {
  return [...items, { id: null, name: emptyName }].flatMap(({ id, name }) => {
    const matching = entries.filter((entry) => entry[label] === id);
    return matching.length > 0 ? [toLine(name, matching)] : [];
  });
}

function safeFilePart(text: string): string {
  return text
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

export function receiptFileName(entry: Entry, receipt: Receipt): string {
  const amount = entry.amountCents === null ? '' : (entry.amountCents / 100).toFixed(2);
  const parts = [entry.entryDate, safeFilePart(entry.vendor || entry.description), amount, receipt.id.slice(0, 8)];
  return `${parts.filter(Boolean).join('_')}.${EXTENSIONS[receipt.contentType] ?? 'bin'}`;
}

/** Spreadsheet apps run a cell that starts with one of these characters as a formula. */
function withoutFormula(text: string): string {
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
}

function csvCell(text: string): string {
  const safe = withoutFormula(text);
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

function csvRow(entry: Entry, lists: Lists): string[] {
  return [
    entry.entryDate,
    entry.type,
    entry.amountCents === null ? '' : (entry.amountCents / 100).toFixed(2),
    nameOf(lists.buildings, entry.buildingId),
    nameOf(lists.categories, entry.categoryId),
    entry.vendor,
    entry.description,
    entry.receipts.map((receipt) => receiptFileName(entry, receipt)).join('; '),
  ];
}

export function toCsv(entries: Entry[], lists: Lists): string {
  const rows = [CSV_HEADER, ...entries.map((entry) => csvRow(entry, lists))];
  return '\uFEFF' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
