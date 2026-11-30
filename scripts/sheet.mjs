// Make numbered contact sheets of the photo candidates so an agent (Claude) can look and choose.
// Usage: node scripts/sheet.mjs <workdir> [--only <toyIndex>]   (run images.mjs --list first)
// Writes <workdir>/cand/sheet-<i>.jpg for every toy: up to 6 candidates numbered 1-6.
// Then choose with: node scripts/choose.mjs <workdir> <toyIndex> <candidateNumber>
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FONT = path.join(ROOT, 'renderer', 'fonts', 'Poppins-Bold.ttf');
const work = path.resolve(process.argv[2] || 'out');
const UA = 'ClassicToysReelBot/0.1 (automated nostalgic-toy reels; contact via repository)';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const list = JSON.parse(fs.readFileSync(path.join(work, 'image-candidates.json'), 'utf8'));
const dir = path.join(work, 'cand'); fs.mkdirSync(dir, { recursive: true });

async function get(url, file) {
  for (let k = 0; k < 5; k++) {
    let r;
    try { r = await fetch(url, { headers: { 'User-Agent': UA } }); } catch { return false; }
    if (r.status === 429 || r.status >= 500) { await sleep(3000 * (k + 1)); continue; }
    if (!r.ok) return false;
    fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
    return true;
  }
  return false;
}

// --only <i>: make the sheet for this toy only (after `images.mjs --list --only <i>`), fresh tiles
const onlyArg = process.argv.indexOf('--only'), only = onlyArg > 0 ? +process.argv[onlyArg + 1] : null;
for (const toy of list) {
  if (only !== null && toy.index !== only) continue;
  if (only !== null) for (const f of fs.readdirSync(dir)) if (f.startsWith(`${toy.index}-`)) fs.rmSync(path.join(dir, f));
  const tiles = [];
  for (const [k, c] of toy.candidates.slice(0, 6).entries()) {
    const raw = path.join(dir, `${toy.index}-${k + 1}.src`), tile = path.join(dir, `${toy.index}-${k + 1}.jpg`);
    if (!fs.existsSync(tile)) {
      if (!(await get(c.url, raw))) continue;
      try {
        execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', raw, '-vf',
          `scale=360:360:force_original_aspect_ratio=decrease,pad=380:380:(ow-iw)/2:(oh-ih)/2:white,drawtext=fontfile=${FONT}:text='${k + 1}':x=12:y=8:fontsize=54:fontcolor=white:borderw=4:bordercolor=black`,
          '-frames:v', '1', tile]);
      } catch { continue; } finally { fs.rmSync(raw, { force: true }); }
      await sleep(800);
    }
    tiles.push(tile);
  }
  if (!tiles.length) { console.log(`#${toy.index} ${toy.name}: no candidates`); continue; }
  while (tiles.length < 6) tiles.push(tiles[0].replace(/\d+\.jpg$/, 'blank.jpg'));
  const blank = path.join(dir, `${toy.index}-blank.jpg`);
  if (!fs.existsSync(blank)) execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'color=white:s=380x380', '-frames:v', '1', blank]);
  const out = path.join(dir, `sheet-${toy.index}.jpg`);
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...tiles.flatMap(t => ['-i', t]), '-filter_complex',
    '[0][1][2]hstack=3[top];[3][4][5]hstack=3[bot];[top][bot]vstack=2', '-frames:v', '1', out]);
  console.log(`#${toy.index} ${toy.name}: ${out}`);
}
