import { useEffect, useState } from 'react';
import type { Entry, Lists } from '../shared/model';
import { formatCents } from '../shared/money';
import { linesBy, totalLine, type ReportLine } from '../shared/report';
import { api } from './api';
import { LabelSelect } from './LabelSelect';
import { downloadCsv, downloadZipWithReceipts } from './reportFiles';
import { recentYears } from './years';

type Choice = { building: string | null; category: string | null; year: string | null };
type Loaded = { query: string; entries: Entry[] };

function thisYear(): Choice {
  return { building: null, category: null, year: String(new Date().getFullYear()) };
}

function toQuery(choice: Choice): string {
  const filled = Object.entries(choice).filter((pair): pair is [string, string] => Boolean(pair[1]));
  return new URLSearchParams(filled).toString();
}

function useReport(query: string, version: number) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failedQuery, setFailedQuery] = useState<string | null>(null);

  useEffect(() => {
    let isCurrent = true;
    const showLoaded = (entries: Entry[]) => {
      setLoaded({ query, entries });
      setFailedQuery(null);
    };
    api
      .report(new URLSearchParams(query))
      .then((entries) => isCurrent && showLoaded(entries))
      .catch(() => isCurrent && setFailedQuery(query));
    return () => {
      isCurrent = false;
    };
  }, [query, version]);

  return { entries: loaded?.query === query ? loaded.entries : null, hasFailed: failedQuery === query };
}

function reportTitle({ building, category, year }: Choice, lists: Lists): string {
  const name = [...lists.buildings, ...lists.categories]
    .filter((item) => item.id === building || item.id === category)
    .map((item) => item.name);
  return ['report', ...name, year]
    .filter(Boolean)
    .join('-')
    .replace(/[^\p{L}\p{N}-]+/gu, '-');
}

function LineRow({ line }: { line: ReportLine }) {
  return (
    <tr>
      <th scope="row">{line.name}</th>
      <td>{formatCents(line.spentCents)}</td>
      <td>{formatCents(line.incomeCents)}</td>
    </tr>
  );
}

function LineTable({ title, lines, total }: { title: string; lines: ReportLine[]; total: ReportLine }) {
  return (
    <table>
      <thead>
        <tr>
          <th scope="col">{title}</th>
          <th scope="col">Spent</th>
          <th scope="col">Income</th>
        </tr>
      </thead>
      <tbody>
        {lines.map((line) => (
          <LineRow key={line.name} line={line} />
        ))}
      </tbody>
      <tfoot>
        <LineRow line={total} />
      </tfoot>
    </table>
  );
}

function DownloadButtons({ entries, lists, title }: { entries: Entry[]; lists: Lists; title: string }) {
  const [isPreparing, setIsPreparing] = useState(false);
  const [problem, setProblem] = useState('');

  const saveZip = async () => {
    setIsPreparing(true);
    setProblem('');
    try {
      await downloadZipWithReceipts(entries, lists, title);
    } catch {
      setProblem('Could not get every receipt, so no zip was made. Check your connection and try again.');
    } finally {
      setIsPreparing(false);
    }
  };

  return (
    <>
      <div className="row">
        <button onClick={() => downloadCsv(entries, lists, title)}>Download CSV</button>
        <button disabled={isPreparing} onClick={() => void saveZip()}>
          {isPreparing ? 'Preparing…' : 'CSV and receipts (zip)'}
        </button>
      </div>
      {problem && <p className="problem">{problem}</p>}
    </>
  );
}

function ReportBody({ entries, lists, title }: { entries: Entry[]; lists: Lists; title: string }) {
  if (entries.length === 0) return <p className="muted">Nothing to report yet.</p>;
  const total = totalLine(entries);
  const unfinished = entries.filter((entry) => entry.amountCents === null).length;
  return (
    <>
      {unfinished > 0 && <p className="problem">{unfinished} in the Inbox with no amount, so not in these totals.</p>}
      <LineTable
        title="Building"
        lines={linesBy('buildingId', entries, lists.buildings, 'No building')}
        total={total}
      />
      <LineTable
        title="Category"
        lines={linesBy('categoryId', entries, lists.categories, 'No category')}
        total={total}
      />
      <p className="muted">Spent is expenses minus refunds.</p>
      <DownloadButtons entries={entries} lists={lists} title={title} />
    </>
  );
}

export function ReportPage({ lists, version }: { lists: Lists; version: number }) {
  const [choice, setChoice] = useState(thisYear);
  const { entries, hasFailed } = useReport(toQuery(choice), version);
  const update = (changes: Partial<Choice>) => setChoice((current) => ({ ...current, ...changes }));

  return (
    <section>
      <div className="row">
        <LabelSelect
          label="Building"
          emptyText="All buildings"
          items={lists.buildings}
          value={choice.building}
          onChange={(building) => update({ building })}
        />
        <LabelSelect
          label="Category"
          emptyText="All categories"
          items={lists.categories}
          value={choice.category}
          onChange={(category) => update({ category })}
        />
        <LabelSelect
          label="Year"
          emptyText="All years"
          items={recentYears()}
          value={choice.year}
          onChange={(year) => update({ year })}
        />
      </div>
      {hasFailed && <p className="problem">Could not load the report. Check your connection.</p>}
      {entries && <ReportBody entries={entries} lists={lists} title={reportTitle(choice, lists)} />}
    </section>
  );
}
