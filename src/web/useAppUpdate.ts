import { useEffect, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';

export function useAppUpdate(): (() => void) | null {
  const [apply, setApply] = useState<(() => void) | null>(null);

  useEffect(() => {
    const update = registerSW({ immediate: true, onNeedRefresh: () => setApply(() => () => void update(true)) });
  }, []);

  return apply;
}
