import { useState, type FormEvent } from 'react';
import type { Lists, NamedItem } from '../shared/model';
import { api, type ListName } from './api';

type EditorProps = { title: string; list: ListName; items: NamedItem[]; onChanged: () => Promise<void> };

function ListEditor({ title, list, items, onChanged }: EditorProps) {
  const [name, setName] = useState('');
  const [problem, setProblem] = useState('');

  const save = async (item: NamedItem) => {
    setProblem('');
    try {
      await api.saveListItem(list, item);
      await onChanged();
      return true;
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'Could not save');
      return false;
    }
  };

  const add = async (event: FormEvent) => {
    event.preventDefault();
    if (await save({ id: crypto.randomUUID(), name })) setName('');
  };

  const rename = (item: NamedItem) => {
    const next = window.prompt('New name', item.name)?.trim();
    if (next && next !== item.name) void save({ ...item, name: next });
  };

  return (
    <section>
      <h2>{title}</h2>
      <ul className="files">
        {items.map((item) => (
          <li key={item.id}>
            {item.name}
            <button className="link" onClick={() => rename(item)}>
              Rename
            </button>
          </li>
        ))}
      </ul>
      <form className="row" onSubmit={(event) => void add(event)}>
        <input
          aria-label={`New name for ${title}`}
          placeholder="New name"
          required
          maxLength={80}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <button>Add</button>
      </form>
      {problem && <p className="problem">{problem}</p>}
    </section>
  );
}

export function ListsPage({ lists, onChanged }: { lists: Lists; onChanged: () => Promise<void> }) {
  return (
    <>
      <ListEditor title="Buildings" list="buildings" items={lists.buildings} onChanged={onChanged} />
      <ListEditor title="Categories" list="categories" items={lists.categories} onChanged={onChanged} />
    </>
  );
}
