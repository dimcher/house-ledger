import { useEffect, useState } from 'react';
import type { EntryPage, EntryView } from '../shared/model';
import { api } from './api';

export type Filters = { building: string | null; category: string | null; year: string; q: string; view: EntryView };

const SEARCH_DELAY_MS = 250;

function toQuery(filters: Filters): URLSearchParams {
  const filled = Object.entries(filters).filter((pair): pair is [string, string] => Boolean(pair[1]));
  return new URLSearchParams(filled);
}

export function useEntries(filters: Filters, version: number) {
  const [page, setPage] = useState<EntryPage | null>(null);
  const [problem, setProblem] = useState('');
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

  return { page, problem };
}
