import { startRegistration, startAuthentication } from './passkeys.js';
import { defaults, local, visiblePins } from './apps.js?v=students';

const messages = {
  challenge_expired: '验证已过期，请重试。',
  verification_failed: '验证未通过，请选择本账号的通行密钥。',
  login_again: '添加新密钥前，请先退出并重新登录，在五分钟内添加。',
  key_limit: '每个账号最多保存 8 把通行密钥。',
  task_limit: '最多保留 100 条待办，请先清理已完成的任务。',
  rate_limited: '操作频繁，请稍后重试。',
  signed_out: '登录已过期，请重新登录。',
  account_changed: '当前账号已变更，请重试。',
  invalid_request: '请检查输入内容。',
  NotAllowedError: '你取消了验证，或设备上没有匹配的通行密钥。',
  InvalidStateError: '这把通行密钥已经添加。',
  NotSupportedError: '当前设备无法创建通行密钥，请换用支持的设备。'
};

export function explain(error) {
  return messages[error.code] || messages[error.name] || '暂时无法完成操作，请稍后重试。';
}

export async function api(path, body = {}) {
  const host = local ? '' : 'https://unigun-api.hachile.org';
  const response = await fetch(host + '/api/' + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body), credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(15000)
  });
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error), { code: data.error });
  return data;
}

export async function passkey(purpose, user, name) {
  if (!window.PublicKeyCredential || !window.isSecureContext) throw new DOMException('', 'NotSupportedError');
  const optionsJSON = await api('auth/start', { purpose, user: user?.id, name });
  const useKey = purpose === 'register' || purpose === 'add' ? startRegistration : startAuthentication;
  const credential = await useKey({ optionsJSON });
  await api('auth/finish', { credential });
}

const guestKey = 'unigun-guest-v1';
export function guestData() {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(guestKey)); } catch { /* Fresh local workspace. */ }
  return {
    user: null, grants: [], pins: visiblePins(saved?.pins) ?? defaults,
    tasks: Array.isArray(saved?.tasks) ? saved.tasks : [],
    events: Array.isArray(saved?.events) ? saved.events : [], tools: Array.isArray(saved?.tools) ? saved.tools : []
  };
}

export function editGuest(path, body) {
  const data = guestData();
  if (path === 'pins') data.pins = body.pins;
  if (path === 'favorites') {
    const values = new Set(data[body.site]);
    for (const item of body.items) {
      if (body.saved) values.add(item);
      else values.delete(item);
    }
    data[body.site] = [...values];
  }
  if (path === 'task') {
    const { id, action, title, done } = body;
    if (action === 'add') {
      if (data.tasks.length >= 100) throw Object.assign(new Error(), { code: 'task_limit' });
      data.tasks.unshift({ id, title, done: false });
    } else if (action === 'remove') data.tasks = data.tasks.filter(task => task.id !== id);
    else {
      const task = data.tasks.find(item => item.id === id);
      if (task) task.done = done;
    }
  }
  localStorage.setItem(guestKey, JSON.stringify(data));
  return data;
}

export function hasGuestData() {
  const local = guestData();
  return local.tasks.length || local.events.length || local.tools.length || local.pins.join() !== defaults.join();
}

export async function mergeGuest(user, pins) {
  const local = guestData();
  for (const site of ['events', 'tools']) {
    if (local[site].length) await api('favorites', { user, site, items: local[site], saved: true });
  }
  for (const task of [...local.tasks].reverse()) {
    await api('task', { user, action: 'add', id: task.id, title: task.title, done: Boolean(task.done) });
  }
  if (!pins && local.pins.join() !== defaults.join()) await api('pins', { user, pins: local.pins });
  localStorage.removeItem(guestKey);
}
