import { Buffer } from 'node:buffer';

export function requireThat(ok, status = 400, code = 'invalid_request') {
  if (!ok) throw Object.assign(new Error(code), { status, code });
}

export function clean(value, max) {
  requireThat(typeof value === 'string');
  const text = value.normalize('NFC').replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, '').trim();
  requireThat(text.length > 0 && text.length <= max);
  return text;
}

export const now = () => Math.floor(Date.now() / 1000);

export function token() {
  return Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');
}

export async function hash(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Buffer.from(digest).toString('hex');
}

export function sites(local) {
  return local ? {
    portal: 'http://localhost:18787', events: 'http://localhost:18790', tools: 'http://localhost:18791'
  } : {
    portal: 'https://unigun.hachile.org', events: 'https://events.hachile.org', tools: 'https://tools.hachile.org'
  };
}

export function cookies(request, headers, local) {
  const prefix = local ? 'local-ug-' : '__Host-ug-';
  const values = (request.headers.get('Cookie') || '').split(/;\s*/);
  return {
    read(key) {
      const start = prefix + key + '=';
      return values.find(v => v.startsWith(start))?.slice(start.length) || '';
    },
    set(key, value, seconds) {
      const secure = local ? '' : '; Secure';
      headers.append('Set-Cookie', prefix + key + '=' + value +
        '; HttpOnly; SameSite=Strict; Path=/; Max-Age=' + seconds + secure);
    }
  };
}

export async function sessionFor(db, jar) {
  const value = jar.read('session');
  if (!value) return null;
  return db.prepare(`SELECT s.hash, s.created, s.user_id AS id, u.name, u.pins
    FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.hash=? AND s.expires>?`)
    .bind(await hash(value), now()).first();
}

export function checkSession(session, user) {
  requireThat(session, 401, 'signed_out');
  requireThat(session.id === user, 409, 'account_changed');
}
