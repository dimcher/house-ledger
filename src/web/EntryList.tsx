import { useState } from 'react'
import type { Entry, EntryPage, EntryView, Lists, NamedItem } from '../shared/model'
import { formatCents } from '../shared/money'
import { LabelSelect } from './LabelSelect'
import { useEntries, type Filters } from './useEntries'

export type EntryActions = {
  onEdit: (entry: Entry) => void
  onCopy: (entry: Entry) => void
  onDelete: (entry: Entry) => void
  onRestore: (entry: Entry) => void
}
type Props = EntryActions & { lists: Lists; version: number }

const VIEW_NAMES: Record<EntryView, string> = { active: 'All', inbox: 'Inbox', trash: 'Trash' }
const START_FILTERS: Filters = { building: null, category: null, year: '', q: '', view: 'active' }

function recentYears(): NamedItem[] {
  const thisYear = new Date().getFullYear()
  return Array.from({ length: 8 }, (_, index) => String(thisYear - index)).map((year) => ({ id: year, name: year }))
}

function nameOf(items: NamedItem[], id: string | null): string | undefined {
  return items.find((item) => item.id === id)?.name
}

function TotalsBar({ page }: { page: EntryPage }) {
  const { expense, refund, income } = page.totals
  return (
    <div className="totals">
      <strong>{formatCents(expense - refund)}</strong> spent
      {refund > 0 && <span> after {formatCents(refund)} refunds</span>}
      {income > 0 && <span> · {formatCents(income)} income</span>}
      <span> · {page.count} entries</span>
      {page.count > page.entries.length && <span> (newest {page.entries.length} shown)</span>}
    </div>
  )
}

function ViewTabs({ view, onChange }: { view: EntryView; onChange: (view: EntryView) => void }) {
  return (
    <div className="views">
      {(Object.keys(VIEW_NAMES) as EntryView[]).map((name) => (
        <button key={name} aria-pressed={name === view} onClick={() => onChange(name)}>
          {VIEW_NAMES[name]}
        </button>
      ))}
    </div>
  )
}

function FilterBar({
  filters,
  lists,
  onChange,
}: {
  filters: Filters
  lists: Lists
  onChange: (next: Filters) => void
}) {
  const update = (changes: Partial<Filters>) => onChange({ ...filters, ...changes })
  return (
    <>
      <ViewTabs view={filters.view} onChange={(view) => update({ view })} />
      <div className="row">
        <LabelSelect
          label="Building"
          emptyText="All buildings"
          items={lists.buildings}
          value={filters.building}
          onChange={(building) => update({ building })}
        />
        <LabelSelect
          label="Category"
          emptyText="All categories"
          items={lists.categories}
          value={filters.category}
          onChange={(category) => update({ category })}
        />
        <LabelSelect
          label="Year"
          emptyText="All years"
          items={recentYears()}
          value={filters.year}
          onChange={(year) => update({ year: year ?? '' })}
        />
      </div>
      <input
        type="search"
        aria-label="Search"
        placeholder="Search vendor or description"
        maxLength={100}
        value={filters.q}
        onChange={(event) => update({ q: event.target.value })}
      />
    </>
  )
}

function ActionButtons({ entry, isTrash, actions }: { entry: Entry; isTrash: boolean; actions: EntryActions }) {
  if (isTrash) return <button onClick={() => actions.onRestore(entry)}>Restore</button>
  return (
    <>
      <button onClick={() => actions.onEdit(entry)}>Edit</button>
      <button onClick={() => actions.onCopy(entry)}>Copy</button>
      <button onClick={() => actions.onDelete(entry)}>Delete</button>
    </>
  )
}

function EntryCard({
  entry,
  lists,
  isTrash,
  actions,
}: {
  entry: Entry
  lists: Lists
  isTrash: boolean
  actions: EntryActions
}) {
  const labels = [nameOf(lists.categories, entry.categoryId), nameOf(lists.buildings, entry.buildingId)]
  const details = [entry.entryDate, ...labels, entry.type === 'expense' ? undefined : entry.type]
  return (
    <li className="card">
      <div className="card-top">
        <span>{entry.description || entry.vendor || 'No description'}</span>
        <strong>{entry.amountCents === null ? 'No amount yet' : formatCents(entry.amountCents)}</strong>
      </div>
      <div className="muted">{details.filter(Boolean).join(' · ')}</div>
      <div className="actions">
        {entry.receipts.map((receipt, index) => (
          <a key={receipt.id} href={`/api/receipts/${receipt.id}`} target="_blank" rel="noreferrer">
            Receipt {index + 1}
          </a>
        ))}
        <ActionButtons entry={entry} isTrash={isTrash} actions={actions} />
      </div>
    </li>
  )
}

export function EntryList({ lists, version, ...actions }: Props) {
  const [filters, setFilters] = useState(START_FILTERS)
  const { page, problem } = useEntries(filters, version)
  return (
    <section>
      <FilterBar filters={filters} lists={lists} onChange={setFilters} />
      {problem && <p className="problem">{problem}</p>}
      {page && <TotalsBar page={page} />}
      {page?.count === 0 && <p className="muted">Nothing here yet.</p>}
      <ul className="cards">
        {page?.entries.map((entry) => (
          <EntryCard key={entry.id} entry={entry} lists={lists} isTrash={filters.view === 'trash'} actions={actions} />
        ))}
      </ul>
    </section>
  )
}
