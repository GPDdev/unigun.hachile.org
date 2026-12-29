import { checkSession, hash, now, requireThat, token } from './common.js';

export async function issueForumTicket({ db, session, site }, body) {
  requireThat(site === 'forum', 403, 'forbidden');
  checkSession(session, body.user);
  const ticket = token();
  const result = await db.prepare(`INSERT INTO forum_tickets (hash, session_hash, expires)
    SELECT ?,session_hash,? FROM grants WHERE session_hash=? AND site='forum'`)
    .bind(await hash(ticket), now() + 60, session.hash).run();
  requireThat(result.meta.changes === 1, 403, 'disconnected');
  return { ticket };
}

export async function redeemForumTicket(request, db) {
  const headers = { 'Cache-Control': 'no-store' };
  const reject = () => Response.json({error:'invalid_ticket'}, {status:401, headers});
  if (request.method !== 'POST' || new URL(request.url).pathname !== '/api/forum/redeem' ||
      request.headers.get('Content-Type')?.split(';')[0] !== 'application/json' ||
      Number(request.headers.get('Content-Length')) > 256) return reject();
  const body = await request.json().catch(() => null);
  if (typeof body?.ticket !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(body.ticket)) return reject();

  // Claim first, so two requests carrying the same ticket cannot both succeed.
  const claimed = await db.prepare('DELETE FROM forum_tickets WHERE hash=? AND expires>? RETURNING session_hash')
    .bind(await hash(body.ticket), now()).first();
  if (!claimed) return reject();
  const user = await db.prepare(`SELECT u.id,u.name FROM users u JOIN sessions s ON s.user_id=u.id
    JOIN grants g ON g.session_hash=s.hash WHERE g.site='forum' AND s.hash=? AND s.expires>?`)
    .bind(claimed.session_hash, now()).first();
  return user ? Response.json({user}, {headers}) : reject();
}
