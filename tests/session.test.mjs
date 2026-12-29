import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readdirSync, readFileSync } from 'node:fs';
import worker from '../worker/index.js';
import { redeemForumTicket } from '../worker/forum.js';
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
  const call = async (site, path, data = {}, device = 'alice', extra = {}) => {
    const headers = { origin: sites(false)[site] ?? site, 'content-type': 'application/json',
      cookie: '__Host-ug-session=' + secrets[device], ...extra };
    const req = new Request('https://unigun-api.hachile.org/api/' + path, {
      method: 'POST', headers, body: JSON.stringify(data)
    });
    const res = await worker.fetch(req, env);
    return { status: res.status, body: await res.json(), headers: res.headers };
  };
  call.sql = sql;
  call.redeem = async ticket => {
    const res = await redeemForumTicket(new Request('https://unigun-api.hachile.org/api/forum/redeem', {
      method: 'POST', headers: {'content-type':'application/json'}, body: JSON.stringify({ticket})
    }), DB);
    return { status: res.status, body: await res.json() };
  };
  return call;
}

test('forum authorization permits only an identity check with a single-use server ticket', async t => {
  const call = await fixture(t);
  const login = { site:'forum', user:'alice' };
  assert.equal(sites(true).forum,'http://localhost:18805');
  assert.equal(sites(false).forum,'https://forum.hachile.org');
  assert.deepEqual((await call('forum','session')).body,{user:null});
  assert.equal((await call('forum','forum/ticket',login,'none')).status,401);
  assert.equal((await call('forum','forum/ticket',login)).status,403);
  assert.equal((await call('portal','connect',login)).status,200);
  assert.equal((await call('forum','forum/ticket',login,'tablet')).status,403);
  assert.equal((await call('forum','forum/ticket',login,'bob')).status,409);
  assert.equal((await call('portal','forum/ticket',login)).status,403);
  assert.equal((await call('forum','favorites',{...login,items:['a'],saved:true})).status,403);
  assert.equal((await call('forum','task',login)).status,403);
  assert.equal((await call('forum','save',login)).status,403);
  const who = { user:{id:'alice', name:'Alice'} };
  assert.deepEqual((await call('forum','session')).body,who);
  const {body,headers} = await call('forum','forum/ticket',login);
  assert.match(body.ticket,/^[A-Za-z0-9_-]{43}$/);
  assert.equal(headers.get('cache-control'),'no-store');
  assert.equal(headers.get('set-cookie'),null);
  assert.equal((await call('forum','forum/redeem',body)).status,404);
  assert.equal((await call.redeem('not-a-ticket')).status,401);
  const results = await Promise.all([call.redeem(body.ticket),call.redeem(body.ticket)]);
  assert.deepEqual(results.map(r => r.status).sort(),[200,401]);
  assert.deepEqual(results.find(r => r.status===200).body,who);
});

test('forum tickets expire and do not survive revocation or logout', async t => {
  const call = await fixture(t);
  const login = { site:'forum', user:'alice' };
  const issue = async () => (await call('forum','forum/ticket',login)).body.ticket;
  await call('portal','connect',login);
  const expired = await issue();
  const row = call.sql.prepare('SELECT hash, expires FROM forum_tickets').get();
  assert.equal(row.hash, await hash(expired));
  assert.ok(row.expires <= now() + 60 && row.expires > now());
  call.sql.exec('UPDATE forum_tickets SET expires=0');
  assert.equal((await call.redeem(expired)).status,401);
  const revoked = await issue();
  await call('portal','disconnect',login);
  await call('portal','connect',login);
  assert.equal((await call.redeem(revoked)).status,401);
  const logout = await issue();
  await call('portal','logout',login);
  assert.equal((await call.redeem(logout)).status,401);
  assert.equal(call.sql.prepare('SELECT COUNT(*) AS n FROM forum_tickets').get().n,0);
});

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

test('connected app grants are independent and the dashboard only gets counts for these apps', async t => {
  const call = await fixture(t);
  const ids = { team:'vision', opp:'nus', club:'123456', lost:crypto.randomUUID(),
    room:'north-101', tjfood:'pork-chop', relay:'first-paper', muscle:'venue-sp-track', ai:'res-csdiy',
    vote:crypto.randomUUID(), ideas:'meet', bench:'gpt-6.3-astra' };
  for (const [site,item] of Object.entries(ids)) {
    const request = { site,user:'alice',items:[item],saved:true };
    assert.deepEqual((await call(site,'session')).body,{user:null});
    assert.equal((await call(site,'favorites',request)).status,403);
    assert.equal((await call('portal','connect',request)).status,200);
    assert.equal((await call(site,'favorites',request)).status,200);
    assert.equal((await call(site,'favorites',{...request,site:'tools'})).status,403);
    assert.equal((await call(site,'favorites',{...request,items:['https://invalid.test/']})).status,400);
    assert.deepEqual((await call(site,'session')).body.items,[item]);
    assert.equal((await call(site,'save',{user:'alice',action:'read'})).status,403);
    assert.deepEqual((await call(site,'session',{},'tablet')).body,{user:null});
    const summary = (await call('portal','session')).body;
    assert.equal(summary.counts[site],1);
    assert.equal(summary[site],undefined);
    assert.equal((await call('portal','disconnect',request)).status,200);
    assert.deepEqual((await call(site,'session')).body,{user:null});
  }
});

test('app-specific bookmark formats and permissions also apply with multiple active grants', async t => {
  const call = await fixture(t);
  const good = { vote:crypto.randomUUID(), ideas:'atlas', bench:'claude-fable-5.2', muscle:'tip-wall', ai:'res-pytorch' };
  const bad = { vote:'not-a-poll', ideas:'private data', bench:'version..2', muscle:'profile-42', ai:'progress-7' };
  for (const site of Object.keys(good)) {
    assert.equal((await call('portal','connect',{user:'alice',site})).status,200);
  }
  for (const [site,id] of Object.entries(good)) {
    const update = {user:'alice',site,items:[id],saved:true};
    assert.equal((await call('portal','favorites',update)).status,403);
    assert.equal((await call(site,'favorites',{...update,items:[id,bad[site]]})).status,400);
    assert.deepEqual((await call(site,'session')).body.items,[]);
    for (const other of Object.keys(good)) {
      assert.equal((await call(other,'favorites',update)).status,site === other ? 200 : 403);
    }
    assert.deepEqual((await call(site,'session')).body.items,[id]);
    assert.equal((await call(site,'favorites',{...update,saved:false})).status,200);
    assert.deepEqual((await call(site,'session')).body.items,[]);
  }
});

test('cloud saves require a current grant and cannot overwrite a newer backup', async t => {
  const call = await fixture(t);
  const data = { game:{name:'Student',term:2,journal:[{}]},unlocked:[] };
  const save = (action, revision, device) => call('tjsim','save',{user:'alice', action, revision, data},device);
  assert.equal((await save('write',null)).status,403);
  for (const device of ['alice','tablet']) {
    assert.equal((await call('portal','connect',{site:'tjsim', user:'alice'},device)).status,200);
  }
  assert.equal((await call('tjsim','favorites',{site:'tjsim',user:'alice',items:['demo'],saved:true})).status,403);
  assert.equal((await save('write',null)).status,200);
  assert.equal((await save('write',null,'tablet')).status,409);
  const first = (await save('read',null,'tablet')).body;
  assert.deepEqual(first.data,data);
  assert.equal((await call('portal','session')).body.gameUpdated,first.modified);
  assert.equal((await save('write',first.revision)).status,200);
  assert.equal((await save('clear',first.revision,'tablet')).status,409);
  assert.equal((await save('clear',(await save('read')).body.revision)).status,200);
  assert.equal((await save('read')).body.revision,null);
});

test('migrating existing grants and favorites preserves their data and cascade deletes', () => {
  const db = new DatabaseSync(':memory:');
  const migrate = file => db.exec(readFileSync('worker/migrations/'+file,'utf8'));
  migrate('0001_portal.sql');
  migrate('0002_quota.sql');
  db.exec("INSERT INTO users VALUES ('u','Name',NULL,0); INSERT INTO sessions VALUES ('s','u',0,1); " +
    "INSERT INTO grants VALUES ('s','events',1); INSERT INTO favorites VALUES ('u','events','e:kept',1);");
  migrate('0003_campus.sql');
  db.exec("INSERT INTO grants VALUES ('s','team',1); INSERT INTO favorites VALUES ('u','team','vision',1); " +
    "INSERT INTO simulator_saves VALUES ('u','revision',1,'{}')");
  migrate('0004_connected_sites.sql');
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
  assert.equal(db.prepare("SELECT item FROM favorites WHERE site='team'").get().item,'vision');
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM grants WHERE site='team'").get().n,1);
  assert.equal(db.prepare('SELECT revision FROM simulator_saves').get().revision,'revision');
  assert.throws(() => db.exec("INSERT INTO grants VALUES ('s','unknown',1)"));
  assert.throws(() => db.exec("INSERT INTO favorites VALUES ('u','tjsim','demo',1)"));
  assert.equal(db.prepare("SELECT item FROM favorites WHERE site='events'").get().item,'e:kept');
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM grants WHERE site='events'").get().n,1);
  db.exec("DELETE FROM users WHERE id='u'");
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM favorites').get().n,0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM grants').get().n,0);
  db.close();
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
