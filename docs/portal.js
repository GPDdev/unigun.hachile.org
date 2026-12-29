import { apps, defaults, portals, visiblePins, isStudentTool } from './apps.js?v=forum1';
import { clients } from './clients.js?v=forum1';
import { api, passkey, guestData, editGuest, mergeGuest, hasGuestData, explain } from './service.js?v=students';

if (window.top !== window.self) {
  document.body.textContent = '请在独立窗口中打开 UniGun Portal。';
  throw new Error('Embedded portal disabled');
}

const $ = id => document.getElementById(id);
const siteNames = Object.fromEntries(Object.entries(clients).map(([key, client]) => [key,client.name]));
const connection = new URLSearchParams(location.search).get('connect');
const requested = Object.hasOwn(siteNames, connection) ? connection : null;
const directory = { tools: [], events: [], catalog: [] };
const filters = { agenda: 'next', tool: 'main' };
let state = guestData();
let notice = '';
let timer;
let busy = false;
let initialized = false;
let sequence = 0;

function esc(text) {
  return String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}
function icon(id) {
  return `<svg class="ico" aria-hidden="true"><use href="./icons.svg?v=ai1#${id}"></use></svg>`;
}
function tile(app) {
  return `<span class="tile ${app.color}">${icon(app.icon)}</span>`;
}
function empty(message, image = 'Star') {
  return `<p class="empty">${icon(image)}${esc(message)}</p>`;
}
function toast(message) {
  $('toast').textContent = message;
  $('toast').hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => { $('toast').hidden = true; }, 3600);
}

function theme() {
  const dark = document.documentElement.dataset.theme === 'dark';
  $('theme').innerHTML = icon(dark ? 'Sun' : 'Moon');
  $('theme').setAttribute('aria-label', dark ? '使用浅色模式' : '使用深色模式');
}
$('theme').onclick = () => {
  const root = document.documentElement;
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  theme();
  try { localStorage.setItem('ug-theme', root.dataset.theme); } catch { /* Session only. */ }
};

const shanghai = { timeZone: 'Asia/Shanghai' };
function updateTime() {
  const time = new Date();
  const stamp = time.toLocaleTimeString('zh-CN', { ...shanghai, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const hour = Number(stamp.slice(0, 2));
  const greeting = hour < 5 ? '夜深了' : hour < 11 ? '早上好' : hour < 14 ? '中午好' : hour < 18 ? '下午好' : '晚上好';
  $('hello').textContent = greeting + '，' + (state.user?.name || '访客');
  $('date').textContent = time.toLocaleDateString('zh-CN', { ...shanghai, year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' });
  $('clock').textContent = stamp;
  $('clock').title = '北京时间';
}

function route() {
  const view = ['apps', 'account'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'home';
  for (const name of ['home', 'apps', 'account']) $(name).hidden = view !== name;
  for (const a of document.querySelectorAll('nav a')) {
    if (a.hash === '#' + view) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  if (view === 'apps') renderApps();
  if (view === 'account') renderAccount();
}
function renderApps() {
  const pins = state.pins || defaults;
  const query = $('query').value.toLowerCase().trim();
  $('pin-tip').textContent = '用星标管理工作台上的常用应用，已选 ' + pins.length + ' / 8';
  $('catalog').innerHTML = apps.filter(app => (app.name + app.url).toLowerCase().includes(query)).map(app => {
    const saved = pins.includes(app.key);
    return `<article class="panel app"><a href="${app.url}">${tile(app)}<span class="app-copy">${app.name}
      <small>${new URL(app.url).host}</small>${Object.hasOwn(portals, app.key) ? '<em>支持 UniGun 登录</em>' : ''}</span></a>
      <button class="icon-button star" data-pin="${app.key}" aria-pressed="${saved}" aria-label="${saved ? '移除' : '固定'}${app.name}">${icon('Star')}</button></article>`;
  }).join('') || empty('没有找到匹配的应用', 'Search');
}
function renderPins() {
  const active = (state.pins || defaults).map(key => apps.find(app => app.key === key)).filter(Boolean);
  $('pins').innerHTML = active.map(app =>
    `<a class="pin" href="${app.url}">${tile(app)}<span>${app.name}</span></a>`
  ).join('') || '<a class="empty" href="#apps">从应用中心添加常用应用</a>';
}
function renderConnected() {
  const groups = { campus: [], extra: [] };
  for (const { key: id } of apps) {
    const c = clients[id];
    if (!c?.saved) continue;
    const group = c.group || 'campus';
    const connected = state.grants.includes(id);
    const count = state.counts?.[id] || 0;
    const progress = id === 'tjsim'
      ? (state.gameUpdated ? '已备份 ' + new Date(state.gameUpdated).toLocaleDateString('zh-CN', { ...shanghai, month:'numeric', day:'numeric' }) : '云存档')
      : count ? count + ' 项收藏' : c.unit;
    const description = state.user && !connected ? '授权登录' : progress;
    const href = !state.user ? portals[id] : connected ? portals[id] + c.saved : '?connect=' + id;
    const label = c.name.replace(/^(同济(大学)?|Hachile )/, '');
    groups[group].push(`<a class="pin" href="${href}" data-${group}="${id}">${tile(c)}<span>${label}<small>${description}</small></span></a>`);
  }
  for (const [group, links] of Object.entries(groups)) $(group + '-sites').innerHTML = links.join('');
}
function renderTasks() {
  const done = state.tasks.filter(task => task.done).length;
  $('task-count').textContent = done + ' / ' + state.tasks.length;
  $('tasks').innerHTML = [...state.tasks].sort((a, b) => Number(a.done) - Number(b.done)).map(task => {
    const title = esc(task.title);
    return `<div class="task row">
      <button data-check="${esc(task.id)}" aria-pressed="${Boolean(task.done)}">${icon(task.done ? 'CircleCheck' : 'Circle')}${title}</button>
      <button class="icon-button" aria-label="删除${title}" data-remove="${esc(task.id)}">${icon('Trash2')}</button>
    </div>`;
  }).join('') || empty('暂无待办，享受一下闲暇吧', 'CircleCheck');
}
function star(site, item, name) {
  const selected = state[site].includes(item);
  return `<button class="icon-button star" data-fav="${esc(item)}" data-app="${site}" aria-pressed="${selected}"
    aria-label="${selected ? '取消收藏' : '收藏'}${esc(name)}">${icon('Star')}</button>`;
}
function renderAgenda() {
  const saved = filters.agenda === 'saved';
  const now = Date.now();
  const rows = saved ? state.events.map(item => {
    const isEvent = item.startsWith('e:');
    const entry = (isEvent ? directory.events : directory.catalog).find(v => v.id === item.slice(2));
    return { item, ...entry, title: entry?.title || '已从活动目录移除' };
  }) : directory.events.filter(v => {
    const end = v.end || v.start;
    return Date.parse(end.length === 10 ? end + 'T23:59:59+08:00' : end) >= now;
  }).sort((a,b) => (a.end || a.start).localeCompare(b.end || b.start)).slice(0, 4);
  $('agenda').innerHTML = rows.map(row => {
    const key = row.item || 'e:' + row.id;
    const url = portals.events + '?item=' + encodeURIComponent(key);
    const stamp = row.end || row.start;
    const date = stamp?.slice(0, 10);
    const dateBox = date ? `<span class="date-box"><b>${Number(date.slice(-2))}</b><span>${Number(date.slice(5,7))} 月</span></span>` :
      `<span class="tile green">${icon('GraduationCap')}</span>`;
    const sub = date ? [new Date(stamp).toLocaleDateString('zh-CN', { ...shanghai, weekday: 'short' }),
      stamp.length === 10 ? '全天' : stamp.slice(11, 16), row.stage + (row.end && !row.stage.endsWith('截止') ? '截止' : '')].join('　') : '竞赛目录';
    return `<div class="row"><a class="entry" href="${url}">${dateBox}<span>${esc(row.title)}<small>${esc(sub)}</small></span></a>
      ${star('events', key, row.title)}</div>`;
  }).join('') || empty(saved ? '点击日程旁的星标收藏活动' : '暂无近期活动', 'CalendarDays');
}
function renderTools() {
  const picks = ['iLovePDF', '金山文档', 'Hugging Face', 'ProcessOn LaTeX', 'Rail Map Toolkit'];
  const saved = filters.tool === 'saved';
  const rows = saved ? state.tools.filter(isStudentTool).map(url => directory.tools.find(v => v.url === url) || { url, title: '已从工具目录移除', missing: true })
    : picks.map(name => directory.tools.find(tool => tool.title === name)).filter(Boolean);
  $('tool-list').innerHTML = rows.map((tool, i) => {
    const color = ['rose', 'blue', 'orange', 'green', 'purple'][i % 5];
    const mark = tool.title === 'iLovePDF' ? 'P' : tool.title[0];
    return `<div class="row tool-row"><a class="entry" href="${esc(tool.missing ? portals.tools : tool.url)}" target="_blank" rel="noopener noreferrer">
      <span class="tile ${color}">${esc(mark)}</span>${esc(tool.title)}</a>${star('tools', tool.url, tool.title)}</div>`;
  }).join('') || empty('在工具旁点星标，即可在这里查看');
}

function loginButtons() {
  if (!initialized) return '<p role="status">正在检查登录状态…</p>';
  return `<div class="actions"><button class="primary" data-login>${icon('Fingerprint')}登录 UniGun</button>
    <button class="quiet" data-register>创建账号</button></div>`;
}
function renderAccount() {
  if (!state.user) {
    $('settings').innerHTML = `<section class="panel account-summary"><span class="tile green">${icon('KeyRound')}</span>
      <div><h2>使用 UniGun 账号</h2><p>用设备通行密钥登录，跨设备同步待办、常用应用和收藏。</p></div>${loginButtons()}</section>`;
    return;
  }
  const links = Object.entries(siteNames).map(([key, title]) => {
    const granted = state.grants.includes(key);
    const scope = key === 'forum' ? '仅验证论坛身份' : key === 'tjsim' ? '手动备份和恢复存档' : '同步收藏';
    return `<div class="row"><div><strong>${title}</strong><p>${granted ? '已授权' : '未授权'}，${scope}</p></div>
       ${granted ? `<button class="quiet" data-revoke="${key}">取消授权</button>` : `<a class="quiet" href="?connect=${key}">授权登录</a>`}</div>`;
  }).join('');
  $('settings').innerHTML = `<div class="settings-stack">
    <section class="panel"><h2>${icon('UserRound')}个人资料</h2><p>UniGun ID　${esc(state.user.id.slice(0, 8))}</p>
      <form class="field" id="rename"><input required maxlength="24" aria-label="昵称" name="name" value="${esc(state.user.name)}"><button class="primary">保存昵称</button></form>
    </section>
    <section class="panel"><h2>${icon('Link2')}站点登录授权</h2>
      <p>授权站点可以读取昵称和账号标识。各站点只能使用下方列出的功能。取消授权会退出对应站点，已保存的数据仍会保留。</p>${links}</section>
    ${hasGuestData() ? '<section class="panel"><h2>本机数据</h2><p>把访客待办和收藏合并到此账号。如果还未设置常用应用，也会导入本机的排列。成功后清空本机访客副本。</p><button class="quiet" data-import>导入访客数据</button></section>' : ''}
    </div>
    <div class="settings-stack">
      <section class="panel"><h2>${icon('KeyRound')}通行密钥</h2>
        <p>已绑定 ${state.keys.length} 把密钥。请使用同步密钥，或在登录后五分钟内添加备用密钥。丢失全部密钥后无法找回账号。</p>
        <button class="quiet" data-add-key>${icon('Plus')}添加通行密钥</button>
      </section>
      <section class="panel"><h2>${icon('ShieldCheck')}登录会话</h2>
        <p>共 ${state.sessions} 个有效会话。退出后，本次登录授权的站点也会退出。</p>
        <div class="actions"><button class="quiet" data-logout>退出登录</button><button class="quiet" data-everywhere>退出所有设备</button></div>
      </section>
      <section class="panel"><button class="danger" data-erase>删除账号</button></section>
    </div>`;
}

function renderConnection() {
  $('connection').hidden = !requested;
  if (!requested) return;
  const app = siteNames[requested];
  const logged = state.user;
  const scope = clients[requested].scope || (requested === 'tjsim' ? '查看、备份、恢复和删除本账号的模拟器云存档。只有你选择备份时才会上传本机进度。'
    : '同步你在该站的收藏。' + (['team','lost','room','tjfood','relay'].includes(requested) ? '不转移发布记录或管理权限。' : ''));
  $('connection').innerHTML = `<h2>${icon('ShieldCheck')}使用 UniGun 登录${app}</h2>
    <p>${logged ? '当前账号为 ' + esc(logged.name) + '。' : ''}允许${app}读取昵称和账号标识，${scope}授权仅在当前会话有效。</p>
    <div class="actions">${logged ? '<button class="primary" data-allow>允许并返回</button>' : loginButtons()}
      <a class="quiet" href="${portals[requested]}">取消</a></div>`;
}

function render() {
  updateTime();
  $('account-button').disabled = !initialized;
  $('account-button').innerHTML = icon('UserRound') + '<span>' + esc(initialized ? state.user?.name || '登录' : '检查中') + '</span>';
  $('sync').innerHTML = !initialized ? '正在检查登录状态…' : state.user ? icon('Cloud') + '已同步至 UniGun' : '访客数据仅保存在本机';
  $('notice').hidden = !notice && !(state.user && hasGuestData());
  $('notice').textContent = notice;
  if (!notice && state.user && hasGuestData()) {
    $('notice').innerHTML = '本机有访客数据。<a href="#account"><strong>查看导入选项</strong></a>';
  }
  renderConnection();
  renderPins();
  renderConnected();
  renderTasks();
  renderAgenda();
  renderTools();
  route();
}

async function refresh() {
  const round = ++sequence;
  try {
    const next = await api('session');
    if (round !== sequence) return;
    state = next.user ? { ...next, pins: visiblePins(next.pins) } : guestData();
    notice = '';
  } catch {
    if (round !== sequence) return;
    state = guestData();
    notice = '账号服务暂时无法连接，当前使用本机访客数据。';
  }
  initialized = true;
  render();
}

async function perform(action) {
  if (busy || !initialized) return toast('正在同步，请稍候');
  busy = true;
  sequence++;
  try {
    await action();
  } catch (error) {
    const msg = explain(error);
    if ($('modal').open) {
      $('modal-error').hidden = false;
      $('modal-error').textContent = msg;
    } else toast(msg);
    if (['signed_out', 'account_changed', 'disconnected'].includes(error.code)) {
      $('modal').close();
      await refresh();
      toast(msg);
    }
  } finally { busy = false; }
}

async function save(path, body) {
  if (state.user) {
    await api(path, { user: state.user.id, ...body });
    await refresh();
  } else {
    state = editGuest(path, body);
    render();
  }
}

function openDialog(kind) {
  const registering = kind === 'register';
  const deleting = kind === 'delete';
  const title = registering ? '创建 UniGun 账号' : deleting ? '删除 UniGun 账号' : '登录 UniGun';
  const info = registering ? '输入昵称后，使用指纹、面容或设备 PIN 创建通行密钥。请保存或同步密钥，它是访问账号的凭证。' :
    deleting ? '确认后将验证你的通行密钥，永久删除账号、待办、收藏和模拟器云存档，并退出所有设备。' :
    '使用设备中保存的通行密钥登录。登录后即可在不同设备上使用你的工作台。';
  $('modal-body').innerHTML = `<img src="./brand.svg" width="43" height="43" alt=""><h2 id="modal-title">${title}</h2><p>${info}</p>
    ${registering ? '<p>账号会在云端保存昵称、登录凭证公钥、待办、应用和收藏。<a class="privacy" href="https://site.hachile.org/terms/#unigun" target="_blank" rel="noopener noreferrer">查看数据说明</a></p>' : ''}
    <form id="identity-form">${registering ? '<label class="field">昵称<input name="name" required maxlength="24" placeholder="你希望大家怎么称呼你？" autocomplete="nickname"></label>' : ''}
    <div class="actions"><button class="${deleting ? 'danger' : 'primary'}" type="submit">${icon('Fingerprint')}${registering ? '创建通行密钥' : deleting ? '验证并删除' : '使用通行密钥登录'}</button>
      ${deleting ? '' : registering ? '<button type="button" class="quiet" data-login>已有账号</button>' : '<button type="button" class="quiet" data-register>创建账号</button>'}</div>
    </form>`;
  $('modal-error').hidden = true;
  $('identity-form').onsubmit = event => {
    event.preventDefault();
    const form = event.target;
    const name = form.elements.namedItem('name')?.value.trim();
    if (registering && !name) return form.elements.namedItem('name').focus();
    perform(async () => {
      const button = form.querySelector('[type="submit"]');
      button.disabled = true;
      $('modal-error').hidden = true;
      try {
        await passkey(kind, state.user, name);
        $('modal').close();
        await refresh();
        if (!notice) toast(deleting ? '账号已删除' : registering ? '账号已创建' : '已登录 UniGun');
      } finally { button.disabled = false; }
    });
  };
  if (!$('modal').open) $('modal').showModal();
  $('identity-form').querySelector('input,button').focus();
}

$('account-button').onclick = () => {
  if (state.user) location.hash = 'account';
  else openDialog('login');
};
$('modal').querySelector('.close').onclick = () => $('modal').close();
$('edit-pins').onclick = () => { location.hash = 'apps'; };
$('query').oninput = renderApps;
$('add-task').onsubmit = event => {
  event.preventDefault();
  const title = $('task').value.trim();
  if (title) perform(async () => {
    await save('task', { action: 'add', title, id: crypto.randomUUID() });
    if ($('task').value.trim() === title) $('task').value = '';
  });
};
$('account').onsubmit = event => {
  event.preventDefault();
  const name = event.target.elements.namedItem('name').value.trim();
  if (name) perform(async () => { await save('profile', { name }); toast('昵称已更新'); });
};
document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  const data = button.dataset;
  if ('login' in data || 'register' in data || 'erase' in data) return openDialog('login' in data ? 'login' : 'register' in data ? 'register' : 'delete');
  if (data.filter) {
    const tabs = button.parentElement;
    filters[tabs.id.split('-')[0]] = data.filter;
    for (const sibling of tabs.children) sibling.setAttribute('aria-pressed', String(sibling === button));
    renderAgenda();
    renderTools();
  } else if (data.fav) {
    perform(() => save('favorites', { site: data.app, items: [data.fav], saved: !state[data.app].includes(data.fav) }));
  } else if (data.pin) {
    const pins = new Set(state.pins || defaults);
    if (pins.has(data.pin)) pins.delete(data.pin);
    else if (pins.size === 8) return toast('最多固定 8 个应用，请先移除一个');
    else pins.add(data.pin);
    perform(() => save('pins', { pins: [...pins] }));
  } else if (data.remove || data.check) {
    const id = data.remove || data.check;
    perform(() => save('task', { action: data.remove ? 'remove' : 'check', id, done: button.getAttribute('aria-pressed') !== 'true' }));
  } else if (state.user) {
    if ('allow' in data && requested) perform(async () => {
      await api('connect', { site: requested, user: state.user.id });
      const client = clients[requested];
      const destination = new URL(portals[requested]);
      destination.searchParams.set('unigun','connected');
      if (client.group === 'extra') destination.hash = client.saved;
      location.replace(destination);
    });
    if (data.revoke) perform(() => save('disconnect', { site: data.revoke }));
    if ('logout' in data || 'everywhere' in data) perform(() => save('logout', { all: 'everywhere' in data }));
    if ('addKey' in data) perform(async () => {
      await passkey('add', state.user);
      await refresh();
      toast('已添加通行密钥');
    });
    if ('import' in data) perform(async () => {
      await mergeGuest(state.user.id, state.pins);
      await refresh();
      toast('已导入本机数据');
    });
  }
});

for (const node of document.querySelectorAll('[data-icon]')) node.outerHTML = icon(node.dataset.icon);
for (const link of document.querySelectorAll('[data-site]')) link.href = portals[link.dataset.site];
theme();
render();
refresh();
window.addEventListener('hashchange', () => { route(); window.scrollTo(0, 0); });
window.addEventListener('pageshow', event => { if (event.persisted && !busy) refresh(); });
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !busy && !$('modal').open) refresh();
});
setInterval(updateTime, 15000);

async function loadDirectory() {
  const data = await fetch('./directory.json?v=students').then(r => r.json());
  Object.assign(directory, data);
  renderAgenda();
  renderTools();
  try {
    const remote = await fetch(portals.events + 'data.json', { credentials: 'omit', signal: AbortSignal.timeout(6000) });
    if (!remote.ok) return;
    const { events, catalog } = await remote.json();
    if (Array.isArray(events) && Array.isArray(catalog)) {
      directory.events = events;
      directory.catalog = catalog;
      renderAgenda();
    }
  } catch { /* Use the bundled calendar snapshot. */ }
}
loadDirectory().catch(() => toast('无法读取应用目录，请刷新页面'));
