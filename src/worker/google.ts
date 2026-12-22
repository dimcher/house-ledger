import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { SignInSettings } from './signInSettings';

const AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];
const googleKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));

export type SignInAttempt = { state: string; nonce: string };

export function authorizeUrl(settings: SignInSettings, attempt: SignInAttempt, redirectUri: string): string {
  const query = new URLSearchParams({
    client_id: settings.clientId,
    response_type: 'code',
    scope: 'openid email',
    redirect_uri: redirectUri,
    prompt: 'select_account',
    ...attempt,
  });
  return `${AUTHORIZE_URL}?${query.toString()}`;
}

async function exchangeCode(settings: SignInSettings, code: string, redirectUri: string): Promise<string> {
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    body: new URLSearchParams({
      code,
      client_id: settings.clientId,
      client_secret: settings.clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }),
  });
  const body: { id_token?: string; error?: string } = await response.json();
  if (!body.id_token) throw new Error(`Google refused the code: ${response.status} ${body.error ?? ''}`);
  return body.id_token;
}

async function verifiedEmail(settings: SignInSettings, idToken: string, nonce: string): Promise<string | null> {
  const { payload } = await jwtVerify(idToken, googleKeys, {
    issuer: ISSUERS,
    audience: settings.clientId,
    algorithms: ['RS256'],
  });
  const isTrusted = payload.nonce === nonce && payload.email_verified === true;
  return isTrusted && typeof payload.email === 'string' ? payload.email.toLowerCase() : null;
}

export async function emailFromCode(
  settings: SignInSettings,
  code: string,
  nonce: string,
  redirectUri: string,
): Promise<string | null> {
  return verifiedEmail(settings, await exchangeCode(settings, code, redirectUri), nonce);
}
