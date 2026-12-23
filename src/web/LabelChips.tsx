import type { NamedItem } from '../shared/model';

type Props = {
  label: string;
  items: NamedItem[];
  chosen: string[];
  onChange: (ids: string[]) => void;
  onAddNew: () => void;
};

export function LabelChips({ label, items, chosen, onChange, onAddNew }: Props) {
  const toggled = (id: string) => (chosen.includes(id) ? chosen.filter((other) => other !== id) : [...chosen, id]);
  return (
    <div className="chips" role="group" aria-label={label}>
      <span className="label-name">{label}</span>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          aria-pressed={chosen.includes(item.id)}
          onClick={() => onChange(toggled(item.id))}
        >
          {item.name}
        </button>
      ))}
      <button type="button" onClick={onAddNew}>
        + Add new…
      </button>
    </div>
  );
}
