import type { Context } from 'hono';
import { createMiddleware } from 'hono/factory';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { AppEnv, Bindings } from './env';

type KeySet = ReturnType<typeof createRemoteJWKSet>;
const keySets = new Map<string, KeySet>();

function keySetFor(issuer: string): KeySet {
  const known = keySets.get(issuer);
  if (known) return known;
  const created = createRemoteJWKSet(new URL(`${issuer}/cdn-cgi/access/certs`));
  keySets.set(issuer, created);
  return created;
}

function localUser(c: Context<AppEnv>): string | null {
  const isLocalhost = new URL(c.req.url).hostname === 'localhost';
  return isLocalhost ? (c.env.LOCAL_USER ?? null) : null;
}

async function emailFromToken(token: string, env: Bindings): Promise<string | null> {
  const issuer = `https://${env.ACCESS_TEAM_DOMAIN}`;
  try {
    const { payload } = await jwtVerify(token, keySetFor(issuer), {
      issuer,
      audience: env.ACCESS_AUD,
    });
    return typeof payload.email === 'string' ? payload.email : null;
  } catch {
    return null;
  }
}

async function accessUser(c: Context<AppEnv>): Promise<string | null> {
  const token = c.req.header('Cf-Access-Jwt-Assertion');
  const isConfigured = Boolean(c.env.ACCESS_TEAM_DOMAIN && c.env.ACCESS_AUD);
  return token && isConfigured ? emailFromToken(token, c.env) : null;
}

export const requireUser = createMiddleware<AppEnv>(async (c, next) => {
  const email = localUser(c) ?? (await accessUser(c));
  if (!email) return c.json({ error: 'Please sign in' }, 401);
  c.set('userEmail', email);
  return next();
});
