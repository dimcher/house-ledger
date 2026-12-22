import { downloadZip } from 'client-zip';
import type { Entry, Lists } from '../shared/model';
import { receiptFileName, toCsv } from '../shared/report';
import { api } from './api';

type ZipItem = { name: string; input: Blob | string };

function download(content: Blob, filename: string): void {
  const url = URL.createObjectURL(content);
  const link = Object.assign(document.createElement('a'), { href: url, download: filename });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function downloadCsv(entries: Entry[], lists: Lists, title: string): void {
  download(new Blob([toCsv(entries, lists)], { type: 'text/csv' }), `${title}.csv`);
}

async function* zipItems(entries: Entry[], lists: Lists, title: string): AsyncGenerator<ZipItem> {
  yield { name: `${title}.csv`, input: toCsv(entries, lists) };
  for (const entry of entries) {
    for (const receipt of entry.receipts) {
      yield { name: `receipts/${receiptFileName(entry, receipt)}`, input: await api.receiptFile(receipt.id) };
    }
  }
}

export async function downloadZipWithReceipts(entries: Entry[], lists: Lists, title: string): Promise<void> {
  download(await downloadZip(zipItems(entries, lists, title)).blob(), `${title}.zip`);
}
