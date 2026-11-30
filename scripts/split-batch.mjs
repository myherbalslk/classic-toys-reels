// Turn Claude's batch files into one folder per reel.
// Usage: node scripts/split-batch.mjs <batchId>
// Reads queue/pending/<batchId>-part*.json (each a JSON array of reel objects, in posting order)
// and writes queue/pending/<batchId>-01/content.json, -02, … Then removes the part files and any
// other stray files/folders Claude may have left in queue/pending.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, writeJSON } from './lib.mjs';

const batch = process.argv[2];
const dir = path.join(ROOT, 'queue', 'pending');
const parts = fs.readdirSync(dir).filter(f => f.startsWith(batch + '-part') && f.endsWith('.json'))
  .sort((a, b) => parseInt(a.match(/part(\d+)/)[1]) - parseInt(b.match(/part(\d+)/)[1]));
const clean = t => t.trim().replace(/^```(?:json)?\s*|```\s*$/g, '').replace(/,\s*([}\]])/g, '$1');
let n = 0;
for (const p of parts) {
  let arr;
  try { arr = JSON.parse(clean(fs.readFileSync(path.join(dir, p), 'utf8'))); }
  catch (e) { console.error(`${p}: not valid JSON (${e.message}) — skipped`); continue; }
  if (!Array.isArray(arr)) arr = arr.reels || [arr];
  for (const reel of arr) {
    if (!reel || !Array.isArray(reel.toys)) continue;
    n++;
    writeJSON(path.join(dir, `${batch}-${String(n).padStart(2, '0')}`, 'content.json'), reel);
  }
}
// tidy: keep only real reel folders (with content.json) and .gitkeep
for (const f of fs.readdirSync(dir)) {
  const p = path.join(dir, f);
  if (f === '.gitkeep') continue;
  if (fs.statSync(p).isDirectory() && fs.existsSync(path.join(p, 'content.json'))) continue;
  fs.rmSync(p, { recursive: true, force: true });
}
console.log(`${n} reels written for ${batch}`);
if (!n) process.exit(1);
