import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { apps, defaults, portals, visiblePins, isStudentTool } from '../docs/apps.js';

test('the directory offers public student apps, with no unrelated site shortcuts', () => {
  const expected = ['events','tools','team','opp','club','lost','room','tjfood','relay',
    'muscle','ai','tjsim','vote','ideas','bench','tjwild','ghc','tj'];
  assert.deepEqual(apps.map(a => a.key), expected);
  assert.deepEqual(defaults, ['events','tools','tjwild','ghc']);
  assert.deepEqual(Object.keys(portals), [...expected.slice(0,15), 'forum']);
  assert.equal(portals.forum, 'https://forum.hachile.org/');
  for (const app of apps) assert.equal(app.url, 'https://' + app.key + '.hachile.org/');
  const markup = readFileSync('docs/index.html','utf8');
  assert.doesNotMatch(markup,/status\.hachile\.org|站群状态/);
});

test('legacy pins no longer occupy slots or change the order of retained apps', () => {
  const legacy = ['blog','tjai','events','pony','status','dev','groups','tools'];
  assert.deepEqual(visiblePins(legacy), ['events','tools']);
  assert.equal(legacy.length, 8);
  assert.deepEqual(visiblePins(['club','team','club','ghost']), ['club','team']);
  assert.deepEqual(visiblePins([]), []);
  assert.equal(visiblePins(null), null);
  assert.equal(visiblePins(['sky','home']), null);
});

test('saved tools cannot reintroduce personal sites or project links', () => {
  for (const url of ['https://github.com/GPDdev/LiveCue','https://github.com/gpddev',
    'https://sky.hachile.org/','https://hachile.org/','https://groups.hachile.org/','invalid']) {
    assert.equal(isStudentTool(url),false,url);
  }
  assert.ok(isStudentTool('https://www.ilovepdf.com/zh-cn'));
  const {tools} = JSON.parse(readFileSync('docs/directory.json','utf8'));
  assert.ok(tools.length && tools.every(tool => isStudentTool(tool.url)));
});
