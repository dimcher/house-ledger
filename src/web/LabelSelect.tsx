import type { NamedItem } from '../shared/model';

type Props = {
  label: string;
  emptyText: string;
  items: NamedItem[];
  value: string | null;
  onChange: (id: string | null) => void;
};

export function LabelSelect({ label, emptyText, items, value, onChange }: Props) {
  return (
    <label>
      {label}
      <select value={value ?? ''} onChange={(event) => onChange(event.target.value || null)}>
        <option value="">{emptyText}</option>
        {items.map((item) => (
          <option key={item.id} value={item.id}>
            {item.name}
          </option>
        ))}
      </select>
    </label>
  );
}
