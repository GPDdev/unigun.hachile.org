import { authenticate } from './auth.js';
import { checkSession, clean, cookies, now, requireThat, sessionFor, sites } from './common.js';

import { authorized, isApp } from './access.js';
import { simulator } from './simulator.js';
import { issueForumTicket } from './forum.js';

async function snapshot(ctx) {
  if (!await authorized(ctx)) return { user: null };
  const { db, session, site } = ctx;
  const user = { id: session.id, name: session.name };
  if (site === 'tjsim' || site === 'forum') return {user};
  if (isApp(site)) {
    const { results } = await db.prepare('SELECT item FROM favorites WHERE user_id=? AND site=? ORDER BY created DESC')
      .bind(user.id, site).all();
    return { user, items: results.map(r => r.item) };
  }
  const [saved, tasks, grants, keys, devices, counts, game] = await db.batch([
    db.prepare("SELECT site,item FROM favorites WHERE user_id=? AND site IN ('events','tools') ORDER BY created DESC").bind(user.id),
    db.prepare('SELECT id,title,done FROM tasks WHERE user_id=? ORDER BY created DESC').bind(user.id),
    db.prepare('SELECT site FROM grants WHERE session_hash=?').bind(session.hash),
    db.prepare('SELECT created FROM passkeys WHERE user_id=? ORDER BY created').bind(user.id),
    db.prepare('SELECT COUNT(*) AS count FROM sessions WHERE user_id=? AND expires>?').bind(user.id, now()),
    db.prepare('SELECT site, COUNT(*) AS count FROM favorites WHERE user_id=? GROUP BY site').bind(user.id),
    db.prepare('SELECT modified FROM simulator_saves WHERE user_id=?').bind(user.id)
  ]);
  return {
    user, pins: session.pins ? JSON.parse(session.pins) : null, tasks: tasks.results,
    grants: grants.results.map(row => row.site), keys: keys.results.map(row => row.created),
    sessions: devices.results[0].count,
    counts: Object.fromEntries(counts.results.map(row => [row.site,row.count])),
    gameUpdated: game.results[0]?.modified || null,
    ...Object.fromEntries(['events', 'tools'].map(app =>
      [app, saved.results.filter(row => row.site === app).map(row => row.item)]))
  };
}

function validBookmark(site, item) {
  if (typeof item !== 'string') return false;
  if (site === 'events') return /^[ec]:[a-zA-Z0-9_-]{1,100}$/.test(item);
  if (site === 'vote') return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(item);
  if (site === 'ideas') return /^[a-z][a-z0-9-]{0,99}$/.test(item);
  if (site === 'ai') return /^res-[a-z0-9-]{1,48}$/.test(item);
  if (site === 'muscle') return /^(venue|course|tip)-[a-z0-9-]{1,60}$/.test(item);
  if (site === 'bench') return /^[a-z0-9][a-z0-9_-]*(?:\.[a-z0-9_-]+)*$/.test(item) && item.length <= 100;
  if (site !== 'tools') return /^[A-Za-z0-9][A-Za-z0-9_:-]{0,99}$/.test(item);
  return item.length <= 512 && /^https?:\/\/[^\s]+$/.test(item) && URL.canParse(item);
}

async function saveFavorites(ctx, body) {
  const { db, session, site } = ctx;
  const app = body.site;
  requireThat(isApp(app) && app !== 'tjsim' && app !== 'forum' && (site === app ||
    (site === 'portal' && ['events','tools'].includes(app))), 403, 'forbidden');
  const items = body.items;
  requireThat(Array.isArray(items) && items.length > 0 && items.length <= 600 &&
    items.every(item => validBookmark(app, item)) && typeof body.saved === 'boolean');
  const data = JSON.stringify([...new Set(items)]);
  if (body.saved) {
    await db.prepare(`INSERT OR IGNORE INTO favorites (user_id,site,item,created)
      SELECT ?,?,value,? FROM json_each(?)`).bind(session.id, app, Date.now(), data).run();
  } else {
    await db.prepare(`DELETE FROM favorites WHERE user_id=? AND site=?
      AND item IN (SELECT value FROM json_each(?))`).bind(session.id, app, data).run();
  }
}

async function edit(ctx, path, body) {
  const { db, session, site, jar } = ctx;
  checkSession(session, body.user);
  requireThat(await authorized(ctx), 403, 'disconnected');
  if (path === '/favorites') return saveFavorites(ctx, body);
  if (path === '/disconnect') {
    requireThat(isApp(body.site) && (site === 'portal' || site === body.site), 403, 'forbidden');
    await db.prepare('DELETE FROM grants WHERE session_hash=? AND site=?').bind(session.hash, body.site).run();
    return;
  }

  requireThat(site === 'portal', 403, 'forbidden');
  switch (path) {
    case '/connect':
      requireThat(isApp(body.site));
      await db.prepare('INSERT OR IGNORE INTO grants(session_hash,site,created) VALUES(?,?,?)')
        .bind(session.hash, body.site, now()).run();
      break;
    case '/logout':
      if (body.all === true) await db.prepare('DELETE FROM sessions WHERE user_id=?').bind(session.id).run();
      else await db.prepare('DELETE FROM sessions WHERE hash=?').bind(session.hash).run();
      jar.set('session', '', 0);
      break;
    case '/profile':
      await db.prepare('UPDATE users SET name=? WHERE id=?').bind(clean(body.name, 24), session.id).run();
      break;
    case '/pins':
      requireThat(Array.isArray(body.pins) && body.pins.length <= 8 &&
        body.pins.every(item => typeof item === 'string' && /^[a-z0-9-]{1,32}$/.test(item)));
      await db.prepare('UPDATE users SET pins=? WHERE id=?')
        .bind(JSON.stringify([...new Set(body.pins)]), session.id).run();
      break;
    case '/task': {
      const { id, action } = body;
      requireThat(typeof id === 'string' && /^[0-9a-f-]{36}$/.test(id));
      if (action === 'add') {
        const result = await db.prepare(`INSERT OR IGNORE INTO tasks(user_id,id,title,done,created)
          SELECT ?,?,?,?,? WHERE (SELECT COUNT(*) FROM tasks WHERE user_id=?) < 100`)
          .bind(session.id, id, clean(body.title, 100), Number(body.done === true), Date.now(), session.id).run();
        if (result.meta.changes === 0) {
          const task = await db.prepare('SELECT 1 FROM tasks WHERE user_id=? AND id=?').bind(session.id, id).first();
          requireThat(task, 409, 'task_limit');
        }
      } else if (action === 'check' && typeof body.done === 'boolean') {
        await db.prepare('UPDATE tasks SET done=? WHERE user_id=? AND id=?')
          .bind(Number(body.done), session.id, id).run();
      } else {
        requireThat(action === 'remove');
        await db.prepare('DELETE FROM tasks WHERE user_id=? AND id=?').bind(session.id, id).run();
      }
      break;
    }
    default: requireThat(false, 404, 'not_found');
  }
}

async function readBody(request, limit) {
  requireThat(request.method === 'POST', 405);
  requireThat(request.headers.get('Content-Type')?.split(';')[0] === 'application/json', 415);
  requireThat(Number(request.headers.get('Content-Length')) < limit, 413);
  const raw = await request.text();
  requireThat(raw.length < limit, 413);
  let body;
  try { body = JSON.parse(raw); } catch { requireThat(false); }
  requireThat(body && typeof body === 'object' && !Array.isArray(body));
  return body;
}

async function api(request, env, path) {
  const headers = new Headers({
    'Cache-Control': 'no-store', Vary: 'Origin', 'X-Content-Type-Options': 'nosniff'
  });
  try {
    const local = env.LOCAL === 'yes';
    const allowed = sites(local);
    const origin = request.headers.get('Origin');
    const site = Object.keys(allowed).find(key => allowed[key] === origin);
    requireThat(site, 403, 'forbidden_origin');
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Access-Control-Allow-Credentials', 'true');
    if (request.method === 'OPTIONS') {
      headers.set('Access-Control-Allow-Methods', 'POST');
      headers.set('Access-Control-Allow-Headers', 'Content-Type');
      headers.set('Access-Control-Max-Age', '600');
      return new Response(null, { status: 204, headers });
    }
    const isAuth = path.startsWith('/auth/');
    if (path !== '/session') {
      const limiter = isAuth ? env.AUTH_LIMIT : env.WRITE_LIMIT;
      const { success } = await limiter.limit({ key: request.headers.get('CF-Connecting-IP') || 'local' });
      requireThat(success, 429, 'rate_limited');
    }
    requireThat(path !== '/forum/redeem', 404, 'not_found');
    const body = await readBody(request, site === 'tjsim' && path === '/save' ? 204800 : 65536);
    const jar = cookies(request, headers, local);
    const session = await sessionFor(env.DB, jar);
    const ctx = { db: env.DB, jar, session, origin, site };
    if (isAuth) return Response.json(await authenticate(ctx, body, path), { headers });
    if (path === '/session') return Response.json(await snapshot(ctx), { headers });
    if (path === '/forum/ticket') return Response.json(await issueForumTicket(ctx, body), { headers });
    if (path === '/save') return Response.json(await simulator(ctx,body), { headers });
    await edit(ctx, path, body);
    return Response.json({ ok: true }, { headers });
  } catch (e) {
    if (!e.status) console.error('UniGun request failed', path, e.name);
    return Response.json({ error: e.code && e.status ? e.code : 'server_error' }, { status: e.status || 500, headers });
  }
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith('/api/')) return api(request, env, pathname.slice(4));
    return Response.redirect(sites(env.LOCAL === 'yes').portal + '/', 302);
  },
  async scheduled(event, env) {
    await env.DB.batch([
      env.DB.prepare('DELETE FROM forum_tickets WHERE expires<=?').bind(now()),
      env.DB.prepare('DELETE FROM challenges WHERE expires<=?').bind(now()),
      env.DB.prepare('DELETE FROM sessions WHERE expires<=?').bind(now())
    ]);
  }
};
