import { authorized } from './access.js';
import { checkSession, requireThat } from './common.js';

// A single private slot. The caller must have seen the current revision before
// replacing it, even when the slot was empty on another device.
export async function simulator(ctx, body) {
  const { site, session, db } = ctx;
  checkSession(session, body.user);
  requireThat(site === 'tjsim' && await authorized(ctx), 403, 'forbidden');
  const { action, revision, data } = body;
  if (action === 'read') {
    const row = await db.prepare('SELECT revision,modified,data FROM simulator_saves WHERE user_id=?')
      .bind(session.id).first();
    return row ? { ...row, data:JSON.parse(row.data) } : { revision:null };
  }

  requireThat(revision === null || (typeof revision === 'string' && revision.length === 36));
  let result;
  if (action === 'clear') {
    result = await db.prepare('DELETE FROM simulator_saves WHERE user_id=? AND revision=?')
      .bind(session.id,revision).run();
  } else {
    requireThat(action === 'write' && data?.game && Array.isArray(data.unlocked) &&
      typeof data.game.name === 'string' && data.game.name.length > 0 && data.game.name.length <= 16 &&
      Array.isArray(data.game.journal) && Number.isInteger(data.game.term) && data.game.term >= 0 && data.game.term <= 7);
    const payload = JSON.stringify({game:data.game, unlocked:data.unlocked});
    requireThat(new TextEncoder().encode(payload).length <= 196608,413);
    const args = [crypto.randomUUID(), Date.now(), payload, session.id];
    result = revision === null
      ? await db.prepare('INSERT OR IGNORE INTO simulator_saves(revision,modified,data,user_id) VALUES(?,?,?,?)')
        .bind(...args).run()
      : await db.prepare('UPDATE simulator_saves SET revision=?,modified=?,data=? WHERE user_id=? AND revision=?')
        .bind(...args,revision).run();
  }
  requireThat(result.meta.changes === 1,409,'save_changed');
  return { ok:true };
}
