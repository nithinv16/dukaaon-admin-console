/**
 * Server-side admin session: a signed, HttpOnly cookie set at login.
 *
 * Before this, "logged in" only meant an object in localStorage, and every /api/admin/*
 * route answered anyone on the internet (users with phone numbers and KYC links, orders,
 * role changes). The cookie carries {id, email, role, exp} signed with HMAC-SHA256 using
 * ADMIN_SESSION_SECRET; middleware.ts rejects /api/admin/* requests without a valid one.
 *
 * Web Crypto only, so the same code runs in the Edge middleware and in Node routes.
 */

export const ADMIN_COOKIE = 'dk_admin_session';
export const ADMIN_SESSION_HOURS = 12;

export interface AdminSession {
  id: string;
  email: string;
  role: string;
  exp: number; // unix seconds
}

const enc = new TextEncoder();

function b64url(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64url(s: string): Uint8Array {
  const pad = s.length % 4 ? '='.repeat(4 - (s.length % 4)) : '';
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function secret(): string | null {
  const s = process.env.ADMIN_SESSION_SECRET || '';
  return s.length >= 32 ? s : null;
}

/** True when the server can issue and check sessions. */
export function adminSessionConfigured(): boolean {
  return secret() !== null;
}

async function hmac(data: string, key: string): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(data)));
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export async function signAdminSession(admin: { id: string; email: string; role: string }): Promise<string> {
  const key = secret();
  if (!key) throw new Error('ADMIN_SESSION_SECRET is not configured');
  const payload: AdminSession = {
    id: String(admin.id),
    email: String(admin.email),
    role: String(admin.role),
    exp: Math.floor(Date.now() / 1000) + ADMIN_SESSION_HOURS * 3600,
  };
  const body = b64url(enc.encode(JSON.stringify(payload)));
  return `${body}.${b64url(await hmac(body, key))}`;
}

/** The session in a cookie value, or null when it is missing, forged or expired. */
export async function verifyAdminSession(token: string | undefined | null): Promise<AdminSession | null> {
  const key = secret();
  if (!key || !token) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  try {
    if (!sameBytes(fromB64url(sig), await hmac(body, key))) return null;
    const payload = JSON.parse(new TextDecoder().decode(fromB64url(body))) as AdminSession;
    if (!payload?.id || !payload?.email || typeof payload.exp !== 'number') return null;
    if (payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

export const adminCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'strict' as const,
  path: '/',
  maxAge: ADMIN_SESSION_HOURS * 3600,
};
