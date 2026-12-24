import type { Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { createMiddleware } from 'hono/factory';
import type { AppEnv } from './env';
import { authorizeUrl, emailFromCode } from './google';
import { signInSettings, type SignInSettings } from './signInSettings';
import { openToken, sealToken } from './tokens';

const SESSION_SECONDS = 90 * 24 * 60 * 60;
const ATTEMPT_SECONDS = 10 * 60;
const SESSION_COOKIE = 'session';
const ATTEMPT_COOKIE = 'sign-in';

function localUser(c: Context<AppEnv>): string | null {
  const isLocalhost = new URL(c.req.url).hostname === 'localhost';
  return isLocalhost ? (c.env.LOCAL_USER ?? null) : null;
}

/** Lax, not Strict: the browser must send the cookie when Google redirects back. */
function setSecureCookie(c: Context<AppEnv>, name: string, value: string, maxAge: number) {
  setCookie(c, name, value, { prefix: 'host', path: '/', secure: true, httpOnly: true, sameSite: 'Lax', maxAge });
}

function redirectUri(c: Context<AppEnv>): string {
  return `${new URL(c.req.url).origin}/api/sign-in/callback`;
}

function refuse(c: Context<AppEnv>, reason: string) {
  return c.html(
    `<meta name="viewport" content="width=device-width"><p>${reason}</p><a href="/">Back to the app</a>`,
    403,
  );
}

async function sessionUser(c: Context<AppEnv>): Promise<string | null> {
  const settings = signInSettings(c.env);
  if (!settings) return null;
  const session = await openToken(getCookie(c, SESSION_COOKIE, 'host'), 'session', settings.sessionSecret);
  return session?.email === settings.ownerEmail ? settings.ownerEmail : null;
}

async function startSession(c: Context<AppEnv>, { ownerEmail, sessionSecret }: SignInSettings) {
  const token = await sealToken({ email: ownerEmail }, 'session', SESSION_SECONDS, sessionSecret);
  setSecureCookie(c, SESSION_COOKIE, token, SESSION_SECONDS);
}

async function takeAttempt(c: Context<AppEnv>, settings: SignInSettings) {
  const token = getCookie(c, ATTEMPT_COOKIE, 'host');
  deleteCookie(c, ATTEMPT_COOKIE, { prefix: 'host', path: '/', secure: true });
  return openToken(token, 'sign-in', settings.sessionSecret);
}

async function emailFromCallback(c: Context<AppEnv>, settings: SignInSettings): Promise<string | null> {
  const attempt = await takeAttempt(c, settings);
  const { code, state } = c.req.query();
  if (!code || !state || attempt?.state !== state || typeof attempt.nonce !== 'string') return null;
  try {
    return await emailFromCode(settings, code, attempt.nonce, redirectUri(c));
  } catch (error) {
    console.error(error);
    return null;
  }
}

export async function startSignIn(c: Context<AppEnv>) {
  if (localUser(c)) return c.redirect('/');
  const settings = signInSettings(c.env);
  if (!settings) return refuse(c, 'Sign-in is not set up yet.');
  const attempt = { state: crypto.randomUUID(), nonce: crypto.randomUUID() };
  const token = await sealToken(attempt, 'sign-in', ATTEMPT_SECONDS, settings.sessionSecret);
  setSecureCookie(c, ATTEMPT_COOKIE, token, ATTEMPT_SECONDS);
  return c.redirect(authorizeUrl(settings, attempt, redirectUri(c)));
}

export async function finishSignIn(c: Context<AppEnv>) {
  const settings = signInSettings(c.env);
  if (!settings) return refuse(c, 'Sign-in is not set up yet.');
  const email = await emailFromCallback(c, settings);
  if (!email) return refuse(c, 'Sign-in did not work. Please try again.');
  if (email !== settings.ownerEmail) return refuse(c, 'This Google account cannot use this app.');
  await startSession(c, settings);
  return c.redirect('/');
}

export async function signOut(c: Context<AppEnv>) {
  deleteCookie(c, SESSION_COOKIE, { prefix: 'host', path: '/', secure: true });
  return c.redirect('/');
}

export const requireUser = createMiddleware<AppEnv>(async (c, next) => {
  const email = localUser(c) ?? (await sessionUser(c));
  if (!email) return c.json({ error: 'Please sign in' }, 401);
  c.set('userEmail', email);
  return next();
});
