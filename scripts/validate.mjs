// Check reel content before it is queued / rendered.
// Usage: node scripts/validate.mjs <reelDir> [<reelDir> …]
//   Checks every folder, and that no toy repeats across the folders, used-toys.json or posted reels.
//   A toy needs a photo: image_url in content.json or a file in <reelDir>/images/.
// Exit code 1 = problems (listed); folders that are fine are printed as OK.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, USED, readJSON, toyKey } from './lib.mjs';

const dirs = process.argv.slice(2).map(d => path.resolve(ROOT, d));
const used = new Set((readJSON(USED, { toys: [] }).toys || []).map(toyKey));
const doneDir = path.join(ROOT, 'queue', 'done');
if (fs.existsSync(doneDir)) for (const d of fs.readdirSync(doneDir)) for (const t of readJSON(path.join(doneDir, d, 'content.json'), {}).toys || []) used.add(toyKey(t.name));
const seen = new Map();
let bad = 0;

for (const dir of dirs) {
  const name = path.basename(dir), c = readJSON(path.join(dir, 'content.json'));
  const problems = [];
  if (!c) problems.push('content.json missing or not valid JSON');
  else {
    if (!Array.isArray(c.toys) || c.toys.length !== 5) problems.push(`need exactly 5 toys (got ${c.toys?.length ?? 0})`);
    for (const k of ['title', 'hero_toy', 'caption']) if (!c[k]) problems.push(`missing ${k}`);
    if (!c.hook?.text || !c.hook?.voice_script) problems.push('missing hook text / voice_script');
    if (!c.outro?.text) problems.push('missing outro text');
    (c.toys || []).forEach((t, i) => {
      const k = toyKey(t.name);
      if (!t.name || !t.voice_script || !/^\d{4}$/.test(String(t.year || ''))) problems.push(`toy ${i} needs name, voice_script and a 4-digit year`);
      if (used.has(k)) problems.push(`toy ${i} "${t.name}" was already posted`);
      if (seen.has(k)) problems.push(`toy ${i} "${t.name}" is also in ${seen.get(k)}`);
      seen.set(k, name);
      const hasFile = ['.jpg', '.jpeg', '.png', '.webp'].some(e => fs.existsSync(path.join(dir, 'images', i + e)));
      if (!t.image_url && !hasFile) problems.push(`toy ${i} "${t.name}" has no photo`);
      const words = (t.voice_script || '').split(/\s+/).filter(Boolean).length;
      if (words > 22) problems.push(`toy ${i} voice_script too long (${words} words)`);
    });
  }
  if (problems.length) { bad++; console.error(`✗ ${name}:\n  - ${problems.join('\n  - ')}`); }
  else console.log(`✓ ${name}: ${c.title}`);
}
process.exit(bad ? 1 : 0);
