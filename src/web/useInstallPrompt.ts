import { useEffect, useState } from 'react';

type InstallPromptEvent = Event & { prompt: () => Promise<unknown> };

/** Only Android and desktop Chrome offer this. Safari never sends the event, so the button stays hidden there. */
export function useInstallPrompt(): (() => void) | null {
  const [offer, setOffer] = useState<InstallPromptEvent | null>(null);

  useEffect(() => {
    const keepOffer = (event: Event) => {
      event.preventDefault();
      setOffer(event as InstallPromptEvent);
    };
    const dropOffer = () => setOffer(null);
    window.addEventListener('beforeinstallprompt', keepOffer);
    window.addEventListener('appinstalled', dropOffer);
    return () => {
      window.removeEventListener('beforeinstallprompt', keepOffer);
      window.removeEventListener('appinstalled', dropOffer);
    };
  }, []);

  if (!offer) return null;
  return () => {
    setOffer(null);
    void offer.prompt();
  };
}
