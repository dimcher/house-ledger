import { useState, type FormEvent } from 'react';
import { itemPath } from '../shared/choices';
import type { Hideable, List, Lists, NamedItem } from '../shared/model';
import { api } from './api';

type Run = (action: () => Promise<unknown>) => Promise<boolean>;

function useChange(onChanged: () => Promise<void>) {
  const [problem, setProblem] = useState('');
  const run: Run = async (action) => {
    setProblem('');
    try {
      await action();
      await onChanged();
      return true;
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'Could not save');
      return false;
    }
  };
  return { problem, run };
}

function askNewName(current: string): string | null {
  const next = window.prompt('New name', current)?.trim();
  return next && next !== current ? next : null;
}

function moveUp(lists: Lists, index: number): string[] {
  const ids = lists.map((list) => list.id);
  const [moved = ''] = ids.splice(index, 1);
  ids.splice(index - 1, 0, moved);
  return ids;
}

type AddFormProps = {
  label: string;
  choiceLabel?: string;
  choices?: NamedItem[];
  onAdd: (item: Hideable, choice: string) => Promise<boolean>;
};

function AddForm({ label, choiceLabel, choices = [], onAdd }: AddFormProps) {
  const [name, setName] = useState('');
  const [choice, setChoice] = useState(choices[0]?.id ?? '');
  const add = async (event: FormEvent) => {
    event.preventDefault();
    if (await onAdd({ id: crypto.randomUUID(), name, isHidden: false }, choice)) setName('');
  };
  return (
    <form className={choices.length > 0 ? 'row wrap' : 'row'} onSubmit={(event) => void add(event)}>
      <input
        aria-label={label}
        placeholder={label}
        required
        maxLength={80}
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      {choices.length > 0 && (
        <select aria-label={choiceLabel} value={choice} onChange={(event) => setChoice(event.target.value)}>
          {choices.map(({ id, name: text }) => (
            <option key={id} value={id}>
              {text}
            </option>
          ))}
        </select>
      )}
      <button>Add</button>
    </form>
  );
}

type ItemButtonsProps<T> = { item: T; name?: string; onSave: (item: T) => void };

function ItemButtons<T extends Hideable>({ item, name: fullName = item.name, onSave }: ItemButtonsProps<T>) {
  const rename = () => {
    const name = askNewName(item.name);
    if (name) onSave({ ...item, name });
  };
  return (
    <>
      <button className="link" aria-label={`Rename ${fullName}`} onClick={rename}>
        Rename
      </button>
      <button
        className="link"
        aria-label={`${item.isHidden ? 'Show' : 'Hide'} ${fullName}`}
        onClick={() => onSave({ ...item, isHidden: !item.isHidden })}
      >
        {item.isHidden ? 'Show' : 'Hide'}
      </button>
    </>
  );
}

function ItemName({ item, name = item.name }: { item: Hideable; name?: string }) {
  return item.isHidden ? <span className="muted">{name} (hidden)</span> : <span>{name}</span>;
}

function kindText(list: List, parentList: List | undefined): string {
  if (list.allowsMany) return 'Several choices on an entry';
  return parentList ? `One choice, under ${parentList.name}` : 'One choice on an entry';
}

function parentChoices(parentList: List | undefined): NamedItem[] {
  if (!parentList) return [];
  return [{ id: '', name: `Any ${parentList.name}` }, ...parentList.items.filter((item) => !item.isHidden)];
}

function kindChoices(lists: Lists): NamedItem[] {
  const parents = lists.filter((list) => !list.isHidden && !list.allowsMany);
  return [
    { id: 'one', name: 'One choice' },
    { id: 'many', name: 'Several choices' },
    ...parents.map(({ id, name }) => ({ id, name: `Under ${name}` })),
  ];
}

function toNewList(item: Hideable, kind: string) {
  return { ...item, allowsMany: kind === 'many', parentListId: kind === 'one' || kind === 'many' ? null : kind };
}

function ListEditor({
  list,
  lists,
  onMoveUp,
  onChanged,
}: {
  list: List;
  lists: Lists;
  onMoveUp: (() => void) | undefined;
  onChanged: () => Promise<void>;
}) {
  const { problem, run } = useChange(onChanged);
  const parentList = lists.find((other) => other.id === list.parentListId);
  const saveSettings = ({ items: _, ...settings }: List) => run(() => api.saveList(settings));

  return (
    <section className="card" aria-label={list.name}>
      <div className="list-top">
        <h2>
          <ItemName item={list} />
        </h2>
        {onMoveUp && (
          <button className="link" aria-label={`Move ${list.name} up`} onClick={onMoveUp}>
            Move up
          </button>
        )}
        <ItemButtons item={list} onSave={(changed) => void saveSettings(changed)} />
      </div>
      {!list.isHidden && (
        <>
          <p className="muted">{kindText(list, parentList)}</p>
          <ul className="files">
            {list.items.map((item) => (
              <li key={item.id}>
                <ItemName item={item} name={itemPath(lists, list, item)} />
                <span>
                  <ItemButtons
                    item={item}
                    name={itemPath(lists, list, item)}
                    onSave={(changed) => void run(() => api.saveListItem(list.id, changed))}
                  />
                </span>
              </li>
            ))}
          </ul>
          <AddForm
            label={`Add to ${list.name}`}
            choiceLabel={`Where in ${list.name}`}
            choices={parentChoices(parentList)}
            onAdd={(item, parentId) => run(() => api.saveListItem(list.id, { ...item, parentId: parentId || null }))}
          />
        </>
      )}
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
    </section>
  );
}

export function ListsPage({ lists, onChanged }: { lists: Lists; onChanged: () => Promise<void> }) {
  const { problem, run } = useChange(onChanged);
  const orderFor = (index: number) => () => void run(() => api.orderLists(moveUp(lists, index)));

  return (
    <>
      <p className="muted">
        You can also add names from the Add screen. Hiding a name or a list keeps it on the entries you already saved.
      </p>
      {lists.map((list, index) => (
        <ListEditor
          key={list.id}
          list={list}
          lists={lists}
          onMoveUp={index > 0 ? orderFor(index) : undefined}
          onChanged={onChanged}
        />
      ))}
      <section aria-label="New list">
        <h2>New list</h2>
        <AddForm
          label="List name, like Person or Project"
          choiceLabel="Kind of list"
          choices={kindChoices(lists)}
          onAdd={(item, kind) => run(() => api.saveList(toNewList(item, kind)))}
        />
        {problem && (
          <p className="problem" role="alert">
            {problem}
          </p>
        )}
      </section>
    </>
  );
}
