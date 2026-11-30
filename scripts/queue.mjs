// The reel queue: queue/pending/<id>/content.json (ready to post, oldest id first) → queue/done/<id>/
// Usage:
//   node scripts/queue.mjs count             number of reels waiting
//   node scripts/queue.mjs next              path of the next reel to post (empty if none)
//   node scripts/queue.mjs toys              names of toys already planned (so a new batch never repeats them)
//   node scripts/queue.mjs batch-id          id for a new batch, e.g. b20261130
//   node scripts/queue.mjs list <batchId>    paths of that batch's reels
//   node scripts/queue.mjs done <path>       move a posted reel to queue/done
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, readJSON } from './lib.mjs';

const PENDING = path.join(ROOT, 'queue', 'pending'), DONE = path.join(ROOT, 'queue', 'done');
const ids = dir => fs.existsSync(dir) ? fs.readdirSync(dir).filter(d => fs.existsSync(path.join(dir, d, 'content.json'))).sort() : [];
const rel = p => path.relative(ROOT, p);
const [, , cmd, arg] = process.argv;

if (cmd === 'count') console.log(ids(PENDING).length);
else if (cmd === 'next') { const n = ids(PENDING)[0]; console.log(n ? rel(path.join(PENDING, n)) : ''); }
else if (cmd === 'toys') {
  const names = [...ids(PENDING).map(d => path.join(PENDING, d)), ...ids(DONE).map(d => path.join(DONE, d))]
    .flatMap(d => (readJSON(path.join(d, 'content.json'), {}).toys || []).map(t => t.name));
  console.log([...new Set(names)].join(', '));
}
else if (cmd === 'batch-id') {
  let id = 'b' + new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const taken = new Set([...ids(PENDING), ...ids(DONE)].map(d => d.split('-')[0]));
  for (let k = 2; taken.has(id); k++) id = id.replace(/_\d+$/, '') + '_' + k;
  console.log(id);
}
else if (cmd === 'list') console.log(ids(PENDING).filter(d => d.startsWith(arg + '-')).map(d => rel(path.join(PENDING, d))).join('\n'));
else if (cmd === 'done') {
  const src = path.resolve(ROOT, arg), dst = path.join(DONE, path.basename(src));
  fs.mkdirSync(DONE, { recursive: true });
  // keep only the small text files in the repo (video, voices and photos are rebuilt any time)
  fs.mkdirSync(dst, { recursive: true });
  for (const f of ['content.json', 'post.json', 'credits.json', 'publish-result.txt']) if (fs.existsSync(path.join(src, f))) fs.copyFileSync(path.join(src, f), path.join(dst, f));
  fs.rmSync(src, { recursive: true, force: true });
  console.log('moved to', rel(dst));
}
else { console.error('unknown command'); process.exit(1); }
