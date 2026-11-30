// For every reel of a batch: find photo candidates, pre-select the best-scored one per toy (image_url in
// content.json), and make one review sheet per reel (cand/review.jpg: the 5 chosen photos, labelled 0–4)
// so Claude only has to look at 1 image per reel and fix the bad picks.
// Usage: node scripts/prepare-photos.mjs <reelDir> [<reelDir> …]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT, readJSON, writeJSON } from './lib.mjs';

const FONT = path.join(ROOT, 'renderer', 'fonts', 'Poppins-Bold.ttf');
const UA = 'ClassicToysReelBot/0.1 (automated nostalgic-toy reels; contact via repository)';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const node = (...a) => execFileSync(process.execPath, a, { stdio: 'inherit', cwd: ROOT });
const esc = s => s.replace(/[\\':%]/g, ' ').slice(0, 26);

async function get(url, file) {
  for (let k = 0; k < 5; k++) {
    let r; try { r = await fetch(url, { headers: { 'User-Agent': UA } }); } catch { return false; }
    if (r.status === 429 || r.status >= 500) { await sleep(3000 * (k + 1)); continue; }
    if (!r.ok) return false;
    fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
    return true;
  }
  return false;
}

for (const dir of process.argv.slice(2).map(d => path.resolve(ROOT, d))) {
  const cj = path.join(dir, 'content.json');
  const c = readJSON(cj);
  if (!c) { console.log(`${dir}: no content.json`); continue; }
  console.log(`\n== ${path.basename(dir)}: ${c.title}`);
  if (c.toys.some(t => !t.image_url)) node('scripts/images.mjs', dir, '--list');
  const list = readJSON(path.join(dir, 'image-candidates.json'), []);
  for (const [i, t] of c.toys.entries()) {
    if (t.image_url) continue;
    const top = list.find(x => x.index === i)?.candidates?.[0];
    if (top) Object.assign(t, { image_url: top.url, image_license: top.license, image_author: top.author, image_page: top.page });
    else console.log(`  toy ${i} ${t.name}: no free photo found`);
  }
  writeJSON(cj, c);
  // review sheet
  const cand = path.join(dir, 'cand'); fs.mkdirSync(cand, { recursive: true });
  const tiles = [];
  for (const [i, t] of c.toys.entries()) {
    const tile = path.join(cand, `pick-${i}.jpg`), raw = tile + '.src';
    let ok = t.image_url && await get(t.image_url, raw);
    try {
      execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...(ok ? ['-i', raw] : ['-f', 'lavfi', '-i', 'color=gray:s=380x380']), '-vf',
        `scale=360:360:force_original_aspect_ratio=decrease,pad=380:430:(ow-iw)/2:50:white,drawtext=fontfile=${FONT}:text='${i}  ${esc(t.name)}${ok ? '' : ' (NONE)'}':x=10:y=8:fontsize=30:fontcolor=black`,
        '-frames:v', '1', tile]);
      tiles.push(tile);
    } catch { /* unreadable image: leave it out */ }
    fs.rmSync(raw, { force: true });
    await sleep(700);
  }
  if (tiles.length === 1) fs.copyFileSync(tiles[0], path.join(cand, 'review.jpg'));
  if (tiles.length > 1) execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...tiles.flatMap(t => ['-i', t]), '-filter_complex', `hstack=${tiles.length}`, '-frames:v', '1', path.join(cand, 'review.jpg')]);
  if (tiles.length) {
    console.log(`  review sheet: ${path.relative(ROOT, path.join(cand, 'review.jpg'))}`);
  }
}
