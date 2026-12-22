import { env } from 'cloudflare:workers';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { afterEach, expect, it, vi } from 'vitest';
import app from '../src/worker/index';
import { call } from './client';

const TEAM = 'team.cloudflareaccess.com';
const settings = { ...env, ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: 'my-app' };

afterEach(() => vi.unstubAllGlobals());

async function publishedKey() {
  const { privateKey, publicKey } = await generateKeyPair('RS256', { extractable: true });
  const keys = [{ ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256' }];
  vi.stubGlobal('fetch', async () => Response.json({ keys }));
  return privateKey;
}

function sign(key: CryptoKey, audience: string) {
  return new SignJWT({ email: 'me@example.com' })
    .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
    .setIssuer(`https://${TEAM}`)
    .setAudience(audience)
    .setExpirationTime('5m')
    .sign(key);
}

function visit(token: string) {
  return app.request(
    'https://ledger.example.com/api/lists',
    { headers: { 'Cf-Access-Jwt-Assertion': token } },
    settings,
  );
}

it('ignores the local test user on a public address', async () => {
  expect((await call('GET', '/lists', undefined, 'https://ledger.example.com')).status).toBe(401);
});

it('lets in only a token signed for this app', async () => {
  const key = await publishedKey();
  expect((await visit(await sign(key, 'my-app'))).status).toBe(200);
  expect((await visit(await sign(key, 'another-app'))).status).toBe(401);
  expect((await visit('not-a-token')).status).toBe(401);
});
