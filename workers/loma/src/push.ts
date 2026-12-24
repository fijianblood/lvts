// Phone alerts for the desk (Web Push). The alert carries no words at all: the phone just shows
// "Someone needs a person" (public/desk-push.js), so nothing about a visitor passes through
// Apple's, Google's or Microsoft's push service. The signing key makes itself the first time.

const enc = new TextEncoder();
export const b64url = (buf: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(buf as ArrayBuffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** Only the browsers' own push services, so the server can't be pointed anywhere else. */
export function pushEndpoint(sub: unknown): string | null {
  const e = (sub as { endpoint?: unknown } | null)?.endpoint;
  if (typeof e !== 'string' || e.length > 1000) return null;
  let u: URL;
  try { u = new URL(e); } catch { return null; }
  const known = ['fcm.googleapis.com', 'push.apple.com', 'push.services.mozilla.com', 'notify.windows.com'];
  return u.protocol === 'https:' && !u.port && known.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`)) ? u.href : null;
}

export interface VapidKeys { publicKey: string; privateJwk: JsonWebKey }

export async function makeVapid(): Promise<VapidKeys> {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  return {
    publicKey: b64url((await crypto.subtle.exportKey('raw', pair.publicKey)) as ArrayBuffer),
    privateJwk: (await crypto.subtle.exportKey('jwk', pair.privateKey)) as JsonWebKey,
  };
}

/** The signed Authorization header one push service asks for (RFC 8292). */
export async function vapidHeader(endpoint: string, keys: VapidKeys, contact: string, now: number): Promise<string> {
  const key = await crypto.subtle.importKey('jwk', keys.privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const part = (o: unknown) => b64url(enc.encode(JSON.stringify(o)));
  const unsigned = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: contact })}`;
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(unsigned));
  return `vapid t=${unsigned}.${b64url(sig)}, k=${keys.publicKey}`;
}

/** Sends one wordless alert. False when that phone has switched alerts off, so it can be forgotten. */
export async function sendPush(endpoint: string, keys: VapidKeys, contact: string, now: number): Promise<boolean> {
  const res = await fetch(endpoint, { method: 'POST', headers: { Authorization: await vapidHeader(endpoint, keys, contact, now), TTL: '3600', Urgency: 'high', 'Content-Length': '0' } });
  if (!res.ok) console.warn('desk alert:', res.status, new URL(endpoint).hostname);
  return res.status !== 404 && res.status !== 410;
}
