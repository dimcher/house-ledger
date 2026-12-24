import { env } from 'cloudflare:workers';
import { expect, it } from 'vitest';
import app from '../src/worker/index';

it('health reports db and kv ok without sign-in', async () => {
  const response = await app.request('http://localhost/api/health', {}, env);
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ ok: true, checks: { db: true, kv: true } });
});

it('sets security headers on responses', async () => {
  const response = await app.request('http://localhost/api/health', {}, env);
  expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
  expect(response.headers.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
  expect(response.headers.get('Content-Security-Policy')).toContain("default-src 'self'");
});

it('sign-out clears the session cookie and redirects home', async () => {
  const response = await app.request('http://localhost/api/sign-out', { method: 'POST', redirect: 'manual' }, env);
  expect(response.status).toBe(302);
  expect(response.headers.get('location')).toBe('/');
  expect(response.headers.get('set-cookie')).toContain('session=');
});
