import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readdirSync, readFileSync } from 'node:fs';
import worker from '../worker/index.js';
import { hash, now, sites, token } from '../worker/common.js';

async function fixture(t) {
  const sql = new DatabaseSync(':memory:');
  t.after(() => sql.close());
  sql.exec('PRAGMA foreign_keys=ON');
  for (const file of readdirSync('worker/migrations').sort()) {
    sql.exec(readFileSync('worker/migrations/' + file, 'utf8'));
  }
  const DB = {
    prepare(query) {
      const stmt = sql.prepare(query);
      return {
        bind(...values) {
          return {
            first: () => stmt.get(...values),
            run: () => ({ meta: stmt.run(...values) }),
            all: () => ({ results: stmt.all(...values) })
          };
        }
      };
    },
    batch: statements => statements.map(stmt => stmt.all())
  };
  const limiter = { limit: async () => ({ success: true }) };
  const env = { DB, AUTH_LIMIT: limiter, WRITE_LIMIT: limiter };
  const secrets = { alice: token(), bob: token(), tablet: token() };
  sql.exec("INSERT INTO users VALUES('alice','Alice',NULL,0), ('bob','Bob',NULL,0)");
  for (const [device, value] of Object.entries(secrets)) {
    sql.prepare('INSERT INTO sessions VALUES(?,?,?,?)')
      .run(await hash(value), device === 'tablet' ? 'alice' : device, now(), now() + 3600);
  }
  return async (site, path, data = {}, device = 'alice', extra = {}) => {
    const headers = { origin: sites(false)[site] ?? site, 'content-type': 'application/json',
      cookie: '__Host-ug-session=' + secrets[device], ...extra };
    const req = new Request('https://unigun-api.hachile.org/api/' + path, {
      method: 'POST', headers, body: JSON.stringify(data)
    });
    const res = await worker.fetch(req, env);
    return { status: res.status, body: await res.json(), headers: res.headers };
  };
}

test('exact origins only, no ambient access to private data', async t => {
  const call = await fixture(t);
  for (const origin of ['https://other.hachile.org', 'http://localhost:18787', 'null']) {
    const denied = await call(origin, 'session');
    assert.equal(denied.status, 403);
    assert.equal(denied.headers.get('Access-Control-Allow-Origin'), null);
  }
  assert.equal((await call('portal', 'session', {}, 'alice', { 'content-type': 'text/plain' })).status, 415);
  assert.deepEqual((await call('tools', 'session')).body, { user: null });
  assert.equal((await call('events', 'auth/start', { purpose: 'login' })).status, 403);
  assert.equal((await call('portal', 'session')).headers.get('cache-control'), 'no-store');
});

test('grant applies to one site and session, revocation preserves account favorites', async t => {
  const call = await fixture(t);
  const data = { user: 'alice', site: 'events' };
  assert.equal((await call('events', 'connect', data)).status, 403);
  assert.equal((await call('portal', 'connect', data)).status, 200);
  const favorite = { ...data, items: ['e:example', 'c:example'], saved: true };
  assert.equal((await call('events', 'favorites', favorite)).status, 200);
  assert.equal((await call('events', 'favorites', { ...favorite, site: 'tools' })).status, 403);
  assert.equal((await call('events', 'task', data)).status, 403);
  assert.equal((await call('events', 'logout', data)).status, 403);
  assert.deepEqual((await call('tools', 'session')).body, { user: null });
  assert.deepEqual((await call('events', 'session', {}, 'tablet')).body, { user: null });
  const result = await call('events', 'session');
  assert.deepEqual(Object.keys(result.body).sort(), ['items','user']);
  assert.equal(result.body.items.length, 2);
  assert.equal((await call('events', 'disconnect', data)).status, 200);
  assert.equal((await call('events', 'favorites', favorite)).status, 403);
  assert.equal((await call('portal', 'session', {}, 'tablet')).body.events.length, 2);
  assert.equal((await call('portal', 'session', {}, 'bob')).body.events.length, 0);
});

test('stale tabs cannot write to a different account, global logout invalidates all sessions', async t => {
  const call = await fixture(t);
  const task = { user: 'alice', action: 'add', id: crypto.randomUUID(), title: 'Hello' };
  assert.equal((await call('portal', 'task', task, 'bob')).status, 409);
  assert.equal((await call('portal', 'task', task)).status, 200);
  assert.equal((await call('portal', 'task', task)).status, 200);
  assert.equal((await call('portal', 'session', {}, 'tablet')).body.tasks.length, 1);
  assert.equal((await call('portal', 'session', {}, 'bob')).body.tasks.length, 0);
  assert.equal((await call('portal', 'logout', { user: 'alice', all: true })).status, 200);
  for (const device of ['alice','tablet']) {
    assert.equal((await call('portal', 'task', task, device)).status, 401);
  }
  assert.equal((await call('portal', 'session', {}, 'bob')).body.user.id, 'bob');
});

test('registration challenge is short-lived, browser-bound and consumed once', async t => {
  const call = await fixture(t);
  const start = await call('portal', 'auth/start', { purpose: 'register', name: 'Reader' }, 'visitor');
  assert.equal(start.status, 200);
  assert.equal(start.body.rp.id, 'unigun.hachile.org');
  const cookie = start.headers.get('set-cookie');
  assert.match(cookie, /^__Host-ug-challenge=.*HttpOnly; SameSite=Strict; Path=\/; Max-Age=180; Secure$/);
  const headers = { cookie: cookie.split(';')[0] };
  assert.equal((await call('portal','auth/finish',{},'visitor')).body.error, 'challenge_expired');
  assert.equal((await call('portal','auth/finish',{},'visitor',headers)).body.error, 'invalid_request');
  assert.equal((await call('portal','auth/finish',{},'visitor',headers)).body.error, 'challenge_expired');
});
