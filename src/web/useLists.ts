import { useCallback, useEffect, useState } from 'react';
import { api, SignInNeeded } from './api';
import { readSavedLists, saveLists } from './lastUsed';

export function useLists() {
  const [lists, setLists] = useState(readSavedLists);

  const [needsSignIn, setNeedsSignIn] = useState(false);

  const reload = useCallback(async () => {
    try {
      const loaded = await api.lists();
      saveLists(loaded);
      setLists(loaded);
      setNeedsSignIn(false);
    } catch (error) {
      if (error instanceof SignInNeeded) setNeedsSignIn(true);
      throw error;
    }
  }, []);

  useEffect(() => {
    reload().catch(() => undefined);
  }, [reload]);

  return { lists, needsSignIn, reload };
}
