import type { Bindings } from './env';

export type SignInSettings = { clientId: string; clientSecret: string; ownerEmail: string; sessionSecret: string };

const MIN_SECRET_LENGTH = 32;

export function signInSettings(env: Bindings): SignInSettings | null {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, OWNER_EMAIL, SESSION_SECRET } = env;
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET || !OWNER_EMAIL || !SESSION_SECRET) return null;
  if (SESSION_SECRET.length < MIN_SECRET_LENGTH) return null;
  return {
    clientId: GOOGLE_CLIENT_ID.trim(),
    clientSecret: GOOGLE_CLIENT_SECRET.trim(),
    ownerEmail: OWNER_EMAIL.trim().toLowerCase(),
    sessionSecret: SESSION_SECRET,
  };
}
