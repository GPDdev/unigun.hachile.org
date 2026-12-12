import { clients, clientOrigins } from './clients.js?v=extras';
export const local = location.hostname === 'localhost' && location.port === '18787';
export const portals = Object.fromEntries(Object.entries(clientOrigins(local)).map(([id,url]) => [id,url+'/']));

export const defaults = ['events', 'tools', 'blog', 'dev', 'groups', 'status'];
export const apps = [
  ['events', '活动日历', 'CalendarDays', 'blue'],
  ['tools', '常用工具', 'Wrench', 'orange'],
  ...Object.entries(clients).filter(([,c]) => c.saved).map(([key,c]) => [key,c.name,c.icon,c.color]),
  ['blog', '个人博客', 'BookOpen', 'purple'],
  ['dev', '开发项目', 'CodeXml', 'green'],
  ['groups', '社群目录', 'UsersRound', 'rose'],
  ['status', '站群状态', 'Activity', 'cyan'],
  ['news', 'HACH News', 'Newspaper', 'blue'],
  ['gallery', '画廊', 'Images', 'orange'],
  ['research', '科研成果', 'Microscope', 'green'],
  ['terminal', '终端', 'Terminal', 'purple'],
  ['os', 'Hachile OS', 'PanelsTopLeft', 'blue'],
  ['mail', 'Hachmail', 'Mail', 'blue'],
  ['tjai', '同济 AI 社群', 'Bot', 'green'],
  ['tjwild', '同济野史', 'Landmark', 'orange'],
  ['ghc', '国豪书院', 'GraduationCap', 'rose'],
  ['tj', '同济账号证明', 'ShieldCheck', 'blue'],
  ['tap', '循济', 'CheckCheck', 'purple'],
  ['bot', 'Bot Lab', 'Bot', 'cyan'],
  ['sky', 'Sky', 'CloudSun', 'blue'],
  ['cloud', '云中城', 'Cloud', 'cyan'],
  ['pony', 'Pony', 'Palette', 'purple'],
  ['bronymap', 'Brony Map', 'Map', 'green'],
  ['furpony', 'Furpony Institute', 'Library', 'orange'],
  ['ponylonia', 'Ponylonia', 'FlaskConical', 'rose'],
  ['home', 'Gunpowder Central', 'PanelsTopLeft', 'green'],
  ['1', 'Gunpowder Lab', 'Laptop', 'cyan'],
  ['2', '像素车站', 'Images', 'orange'],
  ['cv', '个人履历', 'NotepadText', 'blue'],
  ['site', '站点目录', 'LayoutGrid', 'green'],
  ['portal', 'Hachile Portal', 'Globe2', 'green'],
  ['old', '旧版 Hachile', 'Archive', 'purple']
].map(([key, name, icon, color]) => ({
  key, name, icon, color, url: portals[key] || (key === 'portal' ? 'https://hachile.org/' : 'https://' + key + '.hachile.org/')
}));
