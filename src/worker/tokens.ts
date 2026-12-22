import { jwtVerify, SignJWT, type JWTPayload } from 'jose';

/** Keeps a token made for one purpose from being accepted for the other. */
type Purpose = 'session' | 'sign-in';

const keyFrom = (secret: string) => new TextEncoder().encode(secret);

export function sealToken(payload: JWTPayload, purpose: Purpose, seconds: number, secret: string): Promise<string> {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setAudience(purpose)
    .setIssuedAt()
    .setExpirationTime(`${seconds}s`)
    .sign(keyFrom(secret));
}

export async function openToken(
  token: string | undefined,
  purpose: Purpose,
  secret: string,
): Promise<JWTPayload | null> {
  if (!token) return null;
  try {
    return (await jwtVerify(token, keyFrom(secret), { audience: purpose, algorithms: ['HS256'] })).payload;
  } catch {
    return null;
  }
}
