import { itemPath } from './choices';
import { REPORT_COLUMNS, type Entry, type List, type Lists, type Receipt } from './model';

export type ReportLine = { name: string; spentCents: number; incomeCents: number };

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'application/pdf': 'pdf',
};

export function labelName(entry: Entry, list: List): string {
  const chosen = entry.labels[list.id] ?? [];
  return list.items
    .filter((item) => chosen.includes(item.id))
    .map((item) => item.name)
    .join(', ');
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

export function linesBy(list: List, entries: Entry[], lists: Lists): ReportLine[] {
  const chosenIn = (entry: Entry) => entry.labels[list.id] ?? [];
  const groups = [
    ...list.items.map((item) => ({
      name: itemPath(lists, list, item),
      matching: entries.filter((entry) => chosenIn(entry).includes(item.id)),
    })),
    { name: 'None', matching: entries.filter((entry) => chosenIn(entry).length === 0) },
  ];
  return groups.filter(({ matching }) => matching.length > 0).map(({ name, matching }) => toLine(name, matching));
}

export function usedLists(lists: Lists, entries: Entry[]): Lists {
  return lists.filter((list) => entries.some((entry) => (entry.labels[list.id] ?? []).length > 0));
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
    ...lists.map((list) => labelName(entry, list)),
    entry.vendor,
    entry.description,
    entry.receipts.map((receipt) => receiptFileName(entry, receipt)).join('; '),
  ];
}

export function toCsv(entries: Entry[], lists: Lists): string {
  const header = [...REPORT_COLUMNS.beforeLists, ...lists.map((list) => list.name), ...REPORT_COLUMNS.afterLists];
  const rows = [header, ...entries.map((entry) => csvRow(entry, lists))];
  return '\uFEFF' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
