// Update data/history.json (and data/used-toys.json).
// Usage:
//   node scripts/record.mjs created <workdir> <runId>     after a reel is rendered (status: waiting for approval)
//   node scripts/record.mjs status <runId> <status>       skipped / remade
import path from 'node:path';
import { HISTORY, readJSON, writeJSON } from './lib.mjs';

const [, , cmd, a, b] = process.argv;
const hist = readJSON(HISTORY, []);

if (cmd === 'created') {
  const c = readJSON(path.join(path.resolve(a), 'content.json'), {});
  const e = hist.find(x => x.id === b) || {};
  Object.assign(e, {
    id: b, created_at: new Date().toISOString(), status: 'waiting_approval',
    title: c.title, theme: c.theme || '', hook: c.hook?.text || '', hook_voice: c.hook?.voice_script || '',
    toys: (c.toys || []).map(t => ({ name: t.name, country: t.country, year: t.year })),
    thumbnail_text: c.thumbnail_text || '', learned: c.learned || '', posts: {}, analytics: {},
  });
  if (!hist.includes(e)) hist.push(e);
} else if (cmd === 'status') {
  const e = hist.find(x => x.id === a);
  if (e) { e.status = b; e[`${b}_at`] = new Date().toISOString(); }
} else {
  console.error('unknown command'); process.exit(1);
}
writeJSON(HISTORY, hist);
console.log('history updated');
