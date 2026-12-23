import type { NamedItem } from '../shared/model';

const ADD_NEW = 'add-new';

type Props = {
  label: string;
  emptyText: string;
  items: NamedItem[];
  value: string | null;
  onChange: (id: string | null) => void;
  onAddNew?: (() => void) | undefined;
};

export function LabelSelect({ label, emptyText, items, value, onChange, onAddNew }: Props) {
  const pick = (picked: string) => (picked === ADD_NEW ? onAddNew?.() : onChange(picked || null));
  return (
    <label>
      <span className="label-name">{label}</span>
      <select value={value ?? ''} onChange={(event) => pick(event.target.value)}>
        <option value="">{emptyText}</option>
        {items.map((item) => (
          <option key={item.id} value={item.id}>
            {item.name}
          </option>
        ))}
        {onAddNew && <option value={ADD_NEW}>+ Add new…</option>}
      </select>
    </label>
  );
}
