import { clients } from '../docs/clients.js';

export const isApp = site => typeof site === 'string' && Object.hasOwn(clients,site);

export async function authorized({ db, session, site }) {
  if (!session) return false;
  if (site === 'portal') return true;
  return isApp(site) && Boolean(await db.prepare('SELECT 1 FROM grants WHERE session_hash=? AND site=?')
    .bind(session.hash, site).first());
}
