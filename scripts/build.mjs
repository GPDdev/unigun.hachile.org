import { build } from 'esbuild';
import { readFile, writeFile, copyFile } from 'node:fs/promises';
import { icons } from 'lucide';
import { isStudentTool } from '../docs/apps.js';

await build({
  entryPoints: ['scripts/passkeys.js'], bundle: true, format: 'esm', target: 'es2022',
  outfile: 'docs/passkeys.js', legalComments: 'inline'
});
await copyFile('node_modules/lucide/LICENSE', 'docs/lucide-LICENSE.txt');
await copyFile('node_modules/@simplewebauthn/browser/LICENSE.md', 'docs/passkeys-LICENSE.txt');

const names = [
  'Vote','Lightbulb','ChartNoAxesColumn','Dumbbell',
  'Flag','School','Gamepad2','Utensils','BriefcaseBusiness',
  'PanelsTopLeft','LayoutGrid','ShieldCheck','Sun','Moon','UserRound','LogIn','ArrowUpRight',
  'CalendarDays','Clock3','Settings2','Check','Plus','Minus','ListTodo','Star','Wrench',
  'X','Trash2','CircleCheck','Circle','KeyRound','Fingerprint','LogOut','ChevronRight','Cloud',
  'Search','Link2','BookOpen','CodeXml','UsersRound','Newspaper','Images','Mail','Terminal',
  'GraduationCap','Activity','Microscope','Globe2','Library','Bot','Map','Laptop','Landmark',
  'AtSign','Palette','Network','CloudSun','Archive','NotepadText','Shield','FlaskConical',
  'ArrowRight','ListChecks','SquarePen','ExternalLink','CheckCheck','BookMarked','Undo2','Command'
];
function child([tag, props, children = []]) {
  const attrs = Object.entries(props).map(([k, v]) => k + '="' + v + '"').join(' ');
  return '<' + tag + ' ' + attrs + '>' + children.map(child).join('') + '</' + tag + '>';
}
const symbols = names.map(name => {
  if (!icons[name]) throw new Error('No icon ' + name);
  return '<symbol id="' + name + '" viewBox="0 0 24 24">' + icons[name][2].map(child).join('') + '</symbol>';
});
await writeFile('docs/icons.svg', '<svg xmlns="http://www.w3.org/2000/svg">\n' + symbols.join('\n') + '\n</svg>\n');

// Snapshots are checked in, so a standalone clone needs no sibling repositories.
if (process.argv.includes('--catalog')) {
  const source = await readFile('../tools.hachile.org/index.html', 'utf8');
  const tools = new Map();
  for (const [, href, title] of source.matchAll(/class="link-card" href="([^"]+)"[^>]*>.*?<strong>([^<]+)<\/strong>/g)) {
    const url = new URL(href.replaceAll('&amp;', '&'));
    if (!['https:', 'http:'].includes(url.protocol)) throw new Error('Invalid tool URL');
    if (isStudentTool(url.href)) tools.set(url.href, title);
  }
  if (!tools.size) throw new Error('No tools found');
  const { events, catalog } = JSON.parse(await readFile('../events.hachile.org/data.json', 'utf8'));
  const data = {
    tools: Array.from(tools, ([url, title]) => ({ url, title })),
    events: events.map(({ id, start, end, stage, title }) => ({ id, start, end, stage, title })),
    catalog: catalog.map(({ id, title }) => ({ id, title }))
  };
  await writeFile('docs/directory.json', JSON.stringify(data, null, 2) + '\n');
}
