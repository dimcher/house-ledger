import { useCallback, useEffect, useState } from 'react';
import { api } from './api';
import { readSavedLists, saveLists } from './lastUsed';

export function useLists() {
  const [lists, setLists] = useState(readSavedLists);

  const reload = useCallback(async () => {
    const loaded = await api.lists();
    saveLists(loaded);
    setLists(loaded);
  }, []);

  useEffect(() => {
    reload().catch(() => undefined);
  }, [reload]);

  return { lists, reload };
}
