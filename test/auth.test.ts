import { env } from 'cloudflare:workers';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import app from '../src/worker/index';
import { call } from './client';

const SITE = 'https://ledger.example.com';
const settings = {
  ...env,
  GOOGLE_CLIENT_ID: 'my-app',
  GOOGLE_CLIENT_SECRET: 'google-secret',
  OWNER_EMAIL: 'Me@example.com',
  SESSION_SECRET: 'a-test-secret-with-more-than-32-letters',
};
const { privateKey, publicKey } = await generateKeyPair('RS256', { extractable: true });
const { privateKey: strangerKey } = await generateKeyPair('RS256');
const keys = [{ ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256' }];

let idToken = '';

function answerAsGoogle(input: RequestInfo | URL) {
  const url = input instanceof Request ? input.url : String(input);
  return Promise.resolve(Response.json(url.includes('/certs') ? { keys } : { id_token: idToken }));
}

beforeEach(() => {
  vi.stubGlobal('fetch', answerAsGoogle);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function visit(path: string, cookie = '', bindings: object = settings) {
  return app.request(`${SITE}/api${path}`, { headers: { Cookie: cookie } }, bindings);
}

function cookieFrom(response: Response, name: string): string {
  const cookies = response.headers.getSetCookie().map((cookie) => cookie.split(';')[0]);
  return cookies.find((cookie) => cookie.startsWith(`__Host-${name}=`)) ?? '';
}

async function beginSignIn() {
  const response = await visit('/sign-in');
  const query = new URL(response.headers.get('Location') ?? '').searchParams;
  return { cookie: cookieFrom(response, 'sign-in'), state: query.get('state') ?? '', nonce: query.get('nonce') ?? '' };
}

type Claims = { nonce: string; email?: string; email_verified?: boolean; audience?: string; issuer?: string };

function googleToken(
  { audience = 'my-app', issuer = 'https://accounts.google.com', ...claims }: Claims,
  key = privateKey,
) {
  return new SignJWT({ email: 'me@example.com', email_verified: true, ...claims })
    .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
    .setIssuer(issuer)
    .setAudience(audience)
    .setExpirationTime('5m')
    .sign(key);
}

async function signIn(changes: Partial<Claims> = {}, key = privateKey) {
  const { cookie, state, nonce } = await beginSignIn();
  idToken = await googleToken({ nonce, ...changes }, key);
  return visit(`/sign-in/callback?code=abc&state=${state}`, cookie);
}

it('ignores the local test user on a public address', async () => {
  expect((await call('GET', '/lists', undefined, SITE)).status).toBe(401);
});

it('sends the visitor to Google and back to this site', async () => {
  const location = new URL((await visit('/sign-in')).headers.get('Location') ?? '');
  expect(location.origin).toBe('https://accounts.google.com');
  expect(location.searchParams.get('redirect_uri')).toBe(`${SITE}/api/sign-in/callback`);
  expect(location.searchParams.get('scope')).toBe('openid email');
  expect(location.href.toLowerCase()).not.toContain('me%40example.com');
});

it('lets the owner in with a cookie that scripts and other sites cannot use', async () => {
  const response = await signIn();
  expect(response.headers.get('Location')).toBe('/');
  const raw = response.headers.getSetCookie().find((cookie) => cookie.startsWith('__Host-session=')) ?? '';
  for (const rule of ['HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/']) expect(raw).toContain(rule);
  expect((await visit('/lists', cookieFrom(response, 'session'))).status).toBe(200);
});

it.each([
  ['another Google account', { email: 'someone@example.com' }],
  ['an email Google has not verified', { email_verified: false }],
  ['a token made for another app', { audience: 'another-app' }],
  ['a token from another issuer', { issuer: 'https://evil.example.com' }],
  ['a token from another sign-in', { nonce: 'old' }],
])('refuses %s', async (_name, changes) => {
  const response = await signIn(changes);
  expect(response.status).toBe(403);
  expect(cookieFrom(response, 'session')).toBe('');
});

it('refuses a token that Google did not sign', async () => {
  expect((await signIn({}, strangerKey)).status).toBe(403);
});

it('refuses a callback that this browser did not start', async () => {
  const { cookie, state, nonce } = await beginSignIn();
  idToken = await googleToken({ nonce });
  expect((await visit(`/sign-in/callback?code=abc&state=${state}`)).status).toBe(403);
  expect((await visit('/sign-in/callback?code=abc&state=other', cookie)).status).toBe(403);
  expect((await visit('/sign-in/callback?error=access_denied', cookie)).status).toBe(403);
});

it('does not accept a sign-in attempt as a session', async () => {
  const { cookie } = await beginSignIn();
  expect((await visit('/lists', cookie.replace('__Host-sign-in', '__Host-session'))).status).toBe(401);
});

it('ends every session when the secret or the owner changes', async () => {
  const cookie = cookieFrom(await signIn(), 'session');
  const newSecret = { ...settings, SESSION_SECRET: 'another-secret-with-more-than-32-letters' };
  expect((await visit('/lists', cookie, newSecret)).status).toBe(401);
  expect((await visit('/lists', cookie, { ...settings, OWNER_EMAIL: 'new@example.com' })).status).toBe(401);
});

it.each(['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'OWNER_EMAIL', 'SESSION_SECRET'])(
  'refuses everyone when %s is missing',
  async (name) => {
    const cookie = cookieFrom(await signIn(), 'session');
    const incomplete = { ...settings, [name]: '' };
    expect((await visit('/lists', cookie, incomplete)).status).toBe(401);
    expect((await visit('/sign-in', '', incomplete)).status).toBe(403);
  },
);

it('refuses a short session secret', async () => {
  expect((await visit('/sign-in', '', { ...settings, SESSION_SECRET: 'short' })).status).toBe(403);
});
