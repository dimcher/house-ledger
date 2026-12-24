import { useEffect, useState } from 'react';
import type { EntryPage, EntryView, Labels } from '../shared/model';
import { api } from './api';

export type Filters = { labels: Labels; year: string; q: string; view: EntryView };

const SEARCH_DELAY_MS = 250;

export function toQuery({ labels, ...rest }: Partial<Filters>): URLSearchParams {
  const itemIds = Object.values(labels ?? {})
    .flatMap((ids) => ids ?? [])
    .join(',');
  const filled = Object.entries({ ...rest, labels: itemIds }).filter((pair): pair is [string, string] =>
    Boolean(pair[1]),
  );
  return new URLSearchParams(filled);
}

export function useEntries(filters: Filters, version: number) {
  const [page, setPage] = useState<EntryPage | null>(null);
  const [problem, setProblem] = useState('');
  const [loadingMore, setLoadingMore] = useState(false);
  const query = toQuery(filters).toString();

  useEffect(() => {
    let isCurrent = true;
    const load = async () => {
      try {
        const loaded = await api.entries(new URLSearchParams(query));
        if (!isCurrent) return;
        setPage(loaded);
        setProblem('');
      } catch {
        if (isCurrent) setProblem('Could not load entries. Check your connection.');
      }
    };
    const timer = setTimeout(load, SEARCH_DELAY_MS);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [query, version]);

  const loadMore = async () => {
    if (!page?.nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const next = await api.entries(new URLSearchParams(`${query}&cursor=${encodeURIComponent(page.nextCursor)}`));
      setPage((current) =>
        current ? { ...current, entries: [...current.entries, ...next.entries], nextCursor: next.nextCursor } : next,
      );
    } catch {
      setProblem('Could not load more entries. Check your connection.');
    } finally {
      setLoadingMore(false);
    }
  };

  return { page, problem, loadMore, loadingMore };
}
