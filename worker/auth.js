import { Buffer } from 'node:buffer';
import { generateRegistrationOptions, generateAuthenticationOptions,
  verifyRegistrationResponse, verifyAuthenticationResponse } from '@simplewebauthn/server';
import { checkSession, clean, hash, now, requireThat, token } from './common.js';

const sessionSeconds = 30 * 86400;
const algorithms = [-7, -257];

async function begin(ctx, body) {
  const { db, session, jar, origin } = ctx;
  const { purpose } = body;
  requireThat(['register', 'login', 'add', 'delete'].includes(purpose));
  const creating = purpose === 'register' || purpose === 'add';
  const managing = purpose === 'add' || purpose === 'delete';
  if (managing) checkSession(session, body.user);
  else requireThat(!session, 409, 'account_changed');

  const id = purpose === 'register' ? crypto.randomUUID() : session?.id || null;
  const name = purpose === 'register' ? clean(body.name, 24) : session?.name || null;
  const rpID = new URL(origin).hostname;
  const options = { rpID, timeout: 120000 };
  if (managing) {
    const { results } = await db.prepare('SELECT id FROM passkeys WHERE user_id=?').bind(id).all();
    if (purpose === 'add') {
      requireThat(now() - session.created < 300, 403, 'login_again');
      requireThat(results.length < 8, 409, 'key_limit');
      options.excludeCredentials = results;
    } else options.allowCredentials = results;
  }
  const challenge = creating
    ? await generateRegistrationOptions({
        ...options, rpName: 'UniGun', userName: name + ' (' + id.slice(0, 8) + ')',
        userDisplayName: name, userID: new TextEncoder().encode(id), supportedAlgorithmIDs: algorithms,
        attestationType: 'none', authenticatorSelection: { residentKey: 'required', userVerification: 'required' }
      })
    : await generateAuthenticationOptions({ ...options, userVerification: 'required' });

  const ticket = token();
  await db.prepare(`INSERT INTO challenges(hash,challenge,purpose,user_id,name,session_hash,expires)
    VALUES(?,?,?,?,?,?,?)`).bind(await hash(ticket), challenge.challenge, purpose, id, name,
    session?.hash || null, now() + 180).run();
  jar.set('challenge', ticket, 180);
  return challenge;
}

async function verify(fn, options) {
  try {
    const result = await fn(options);
    if (result.verified) return result;
  } catch { /* Return a single error for rejected credentials. */ }
  requireThat(false, 403, 'verification_failed');
}

async function finish({ db, session, jar, origin }, body) {
  const ticket = jar.read('challenge');
  requireThat(ticket, 403, 'challenge_expired');
  const row = await db.prepare('DELETE FROM challenges WHERE hash=? AND expires>? RETURNING *')
    .bind(await hash(ticket), now()).first();
  jar.set('challenge', '', 0);
  requireThat(row && row.session_hash === (session?.hash || null), 403, 'challenge_expired');
  const { purpose, user_id: id } = row;
  const response = body.credential;
  requireThat(typeof response?.id === 'string' && response.id.length < 2048);
  const options = {
    response, expectedChallenge: row.challenge, expectedOrigin: origin,
    expectedRPID: new URL(origin).hostname, requireUserVerification: true
  };
  const writes = [];
  let owner = id;
  if (purpose === 'register' || purpose === 'add') {
    const { registrationInfo } = await verify(verifyRegistrationResponse, {
      ...options, supportedAlgorithmIDs: algorithms
    });
    const { credential } = registrationInfo;
    if (purpose === 'register') {
      writes.push(db.prepare('INSERT INTO users(id,name,created) VALUES(?,?,?)').bind(id, row.name, now()));
    }
    writes.push(db.prepare(`INSERT INTO passkeys(id,user_id,public_key,counter,transports,created)
      VALUES(?,?,?,?,?,?)`).bind(credential.id, id, Buffer.from(credential.publicKey).toString('base64url'),
      credential.counter, JSON.stringify(credential.transports || []), now()));
    if (purpose === 'add') {
      await db.batch(writes);
      return { ok: true };
    }
  } else {
    const stored = await db.prepare('SELECT * FROM passkeys WHERE id=?').bind(response.id).first();
    requireThat(stored && (!id || stored.user_id === id), 403, 'verification_failed');
    owner = stored.user_id;
    const handle = response.response?.userHandle;
    requireThat(!handle || handle === Buffer.from(owner).toString('base64url'), 403, 'verification_failed');
    const { authenticationInfo } = await verify(verifyAuthenticationResponse, {
      ...options, credential: {
        id: stored.id, publicKey: new Uint8Array(Buffer.from(stored.public_key, 'base64url')),
        counter: stored.counter, transports: JSON.parse(stored.transports)
      }
    });
    if (purpose === 'delete') {
      await db.prepare('DELETE FROM users WHERE id=?').bind(owner).run();
      jar.set('session', '', 0);
      return { ok: true };
    }
    writes.push(db.prepare('UPDATE passkeys SET counter=MAX(counter,?) WHERE id=?')
      .bind(authenticationInfo.newCounter, stored.id));
  }
  const secret = token();
  writes.push(db.prepare('INSERT INTO sessions(hash,user_id,created,expires) VALUES(?,?,?,?)')
    .bind(await hash(secret), owner, now(), now() + sessionSeconds));
  await db.batch(writes);
  jar.set('session', secret, sessionSeconds);
  return { ok: true };
}

export async function authenticate(ctx, body, path) {
  requireThat(ctx.site === 'portal', 403, 'forbidden');
  if (path === '/auth/start') return begin(ctx, body);
  if (path === '/auth/finish') return finish(ctx, body);
  requireThat(false, 404, 'not_found');
}
