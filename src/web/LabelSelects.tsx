import { choose, chosenParentId, itemPath, offeredItems } from '../shared/choices';
import type { Labels, List, ListItem, Lists, NamedItem } from '../shared/model';
import { LabelChips } from './LabelChips';
import { LabelSelect } from './LabelSelect';

type Props = { lists: Lists; labels: Labels; onChange: (labels: Labels) => void };

function toOptions({ lists, labels }: Props, list: List): NamedItem[] {
  const isUnderChoice = chosenParentId(lists, labels, list) !== null;
  const nameOf = (item: ListItem) => (isUnderChoice ? item.name : itemPath(lists, list, item));
  return offeredItems(lists, labels, list).map((item) => ({
    id: item.id,
    name: item.isHidden ? `${nameOf(item)} (hidden)` : nameOf(item),
  }));
}

function shown(lists: Lists): Lists {
  return lists.filter((list) => !list.isHidden);
}

export function LabelFilters(props: Props) {
  const { lists, labels, onChange } = props;
  return shown(lists)
    .map((list) => ({ list, items: toOptions(props, list) }))
    .filter(({ items }) => items.length > 0)
    .map(({ list, items }) => (
      <LabelSelect
        key={list.id}
        label={list.name}
        emptyText="All"
        items={items}
        value={labels[list.id]?.[0] ?? null}
        onChange={(id) => onChange(choose(lists, labels, list, id ? [id] : []))}
      />
    ));
}

export function LabelFields({ onAddNew, ...props }: Props & { onAddNew: (list: List) => void }) {
  const { lists, labels, onChange } = props;
  const fieldFor = (list: List) => {
    const shared = { label: list.name, items: toOptions(props, list), onAddNew: () => onAddNew(list) };
    const pick = (ids: string[]) => onChange(choose(lists, labels, list, ids));
    if (list.allowsMany) {
      return <LabelChips key={list.id} {...shared} chosen={labels[list.id] ?? []} onChange={pick} />;
    }
    const value = labels[list.id]?.[0] ?? null;
    return (
      <LabelSelect key={list.id} {...shared} emptyText="None" value={value} onChange={(id) => pick(id ? [id] : [])} />
    );
  };
  return shown(lists).map(fieldFor);
}
