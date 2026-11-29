// Check Claude's output before spending time on voice + render.
// Usage: node scripts/validate.mjs <workdir>    (exit code 1 = problem, message explains)
import fs from 'node:fs';
import path from 'node:path';
import { USED, readJSON, toyKey } from './lib.mjs';

const work = path.resolve(process.argv[2]);
const c = readJSON(path.join(work, 'content.json'));
const problems = [];
if (!c) problems.push('content.json missing or not valid JSON');
else {
  if (!Array.isArray(c.toys) || c.toys.length !== 5) problems.push(`need exactly 5 toys (got ${c.toys?.length ?? 0})`);
  for (const k of ['title', 'hero_toy', 'caption']) if (!c[k]) problems.push(`missing ${k}`);
  if (!c.hook?.text || !c.hook?.voice_script) problems.push('missing hook text / voice_script');
  if (!c.outro?.text) problems.push('missing outro text');
  const used = new Set((readJSON(USED, { toys: [] }).toys || []).map(toyKey)), seen = new Set();
  (c.toys || []).forEach((t, i) => {
    const k = toyKey(t.name);
    if (!t.name || !t.voice_script || !/^\d{4}$/.test(String(t.year || ''))) problems.push(`toy ${i + 1}: needs name, voice_script and a 4-digit year`);
    if (used.has(k)) problems.push(`toy ${i + 1} "${t.name}" was used in an earlier reel`);
    if (seen.has(k)) problems.push(`toy ${i + 1} "${t.name}" appears twice`);
    seen.add(k);
    if (!['.jpg', '.jpeg', '.png', '.webp'].some(e => fs.existsSync(path.join(work, 'images', i + e)))) problems.push(`toy ${i + 1} "${t.name}" has no photo`);
    const words = (t.voice_script || '').split(/\s+/).filter(Boolean).length;
    if (words > 24) problems.push(`toy ${i + 1} voice_script too long (${words} words, max ~16)`);
  });
  if (c.hero_toy && !(c.toys || []).some(t => t.name === c.hero_toy)) console.warn('note: hero_toy does not match a toy name exactly; the last toy will be the hero');
}
if (problems.length) { console.error('Content check failed:\n- ' + problems.join('\n- ')); process.exit(1); }
console.log('content OK:', c.title);
