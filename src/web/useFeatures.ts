import { useEffect, useState } from 'react';
import type { Features } from '../shared/model';
import { api } from './api';

const ALL_OFF: Features = { readReceipts: false };

export function useFeatures(): Features {
  const [features, setFeatures] = useState(ALL_OFF);

  useEffect(() => {
    const load = () => void api.features().then(setFeatures, () => undefined);
    load();
    window.addEventListener('online', load);
    return () => window.removeEventListener('online', load);
  }, []);

  return features;
}
