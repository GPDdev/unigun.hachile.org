import { clients, clientOrigins } from './clients.js?v=forum1';

export const local = globalThis.location?.hostname === 'localhost' && location.port === '18787';
export const portals = Object.fromEntries(Object.entries(clientOrigins(local)).map(([id,url]) => [id,url+'/']));

export const defaults = ['events', 'tools', 'tjwild', 'ghc'];

// Keep the student directory independent of the wider Hachile site list.
const connected = ['team','opp','club','lost','room','tjfood','relay','muscle','ai','tjsim','vote','ideas','bench'];
export const apps = [
  ['events', '活动日历', 'CalendarDays', 'blue'],
  ['tools', '常用工具', 'Wrench', 'orange'],
  ...connected.map(key => {
    const { name, icon, color } = clients[key];
    return [key, name, icon, color];
  }),
  ['tjwild', '同济野史', 'Landmark', 'purple'],
  ['ghc', '国豪书院', 'GraduationCap', 'green'],
  ['tj', '同济账号证明', 'ShieldCheck', 'blue']
].map(([key, name, icon, color]) => ({
  key, name, icon, color, url: portals[key] || 'https://' + key + '.hachile.org/'
}));

const listed = new Set(apps.map(app => app.key));
const hosts = new Set(apps.map(app => app.key + '.hachile.org'));

export function visiblePins(pins) {
  // null uses the default layout, while [] is an intentionally empty layout.
  if (!Array.isArray(pins)) return null;
  const allowed = [...new Set(pins.filter(key => listed.has(key)))].slice(0, 8);
  return pins.length && !allowed.length ? null : allowed;
}

export function isStudentTool(value) {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  if (!['https:', 'http:'].includes(url.protocol)) return false;
  const host = url.hostname.replace(/\.$/, '');
  if (host === 'hachile.org' || host.endsWith('.hachile.org')) return hosts.has(host);
  return !(host === 'github.com' && /^\/GPDdev(?:\/|$)/i.test(url.pathname));
}
