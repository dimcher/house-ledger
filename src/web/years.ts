import type { NamedItem } from '../shared/model';

const YEARS_SHOWN = 8;

export function recentYears(): NamedItem[] {
  const thisYear = new Date().getFullYear();
  return Array.from({ length: YEARS_SHOWN }, (_, index) => String(thisYear - index)).map((year) => ({
    id: year,
    name: year,
  }));
}
