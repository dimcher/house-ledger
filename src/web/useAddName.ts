import { useState } from 'react';
import { chosenParentId, offeredItems } from '../shared/choices';
import type { Labels, List, ListItem, Lists } from '../shared/model';
import { api } from './api';

type OnReady = (list: List, item: ListItem) => void;

function askName(list: List): string {
  return window.prompt(`New name for ${list.name}`)?.trim().slice(0, 80) ?? '';
}

function findSameName(lists: Lists, labels: Labels, list: List, name: string): ListItem | undefined {
  return offeredItems(lists, labels, list).find((item) => item.name.toLowerCase() === name.toLowerCase());
}

export function useAddName(lists: Lists, labels: Labels, onReady: OnReady, onListsChanged: () => Promise<void>) {
  const [problem, setProblem] = useState('');

  const create = async (list: List, name: string) => {
    const parentId = chosenParentId(lists, labels, list);
    const item = { id: crypto.randomUUID(), name, isHidden: false, parentId };
    try {
      await api.saveListItem(list.id, item);
      await onListsChanged();
      onReady(list, item);
    } catch (error) {
      const isOffline = error instanceof TypeError;
      const reason = error instanceof Error && !isOffline ? error.message : 'Check your connection.';
      setProblem(`Could not add "${name}". ${reason}`);
    }
  };

  const addName = (list: List) => {
    setProblem('');
    const name = askName(list);
    if (!name) return;
    const existing = findSameName(lists, labels, list, name);
    if (existing) onReady(list, existing);
    else void create(list, name);
  };

  return { problem, addName };
}
