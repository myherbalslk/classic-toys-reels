// Stack the per-reel review sheets (cand/review.jpg) into a few big images, 4 reels each, with the
// reel folder name above each row — so Claude checks 20 reels by looking at 5 images instead of 20.
// Usage: node scripts/review-grid.mjs <reelDir> [<reelDir> …]   → prints the grid image paths
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT } from './lib.mjs';

const FONT = path.join(ROOT, 'renderer', 'fonts', 'Poppins-Bold.ttf');
const out = path.join(ROOT, 'runs', 'review');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const rows = [];
for (const d of process.argv.slice(2)) {
  const src = path.join(ROOT, d, 'cand', 'review.jpg');
  if (!fs.existsSync(src)) continue;
  const row = path.join(out, `row-${rows.length}.jpg`);
  // fixed width 1900 (5 tiles × 380), 50 px label strip on top with the folder name
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', src, '-vf',
    `scale=1900:-2,pad=1900:ih+50:0:50:0xFFE9A8,drawtext=fontfile=${FONT}:text='${path.basename(d)}':x=12:y=6:fontsize=34:fontcolor=black`,
    '-frames:v', '1', row]);
  rows.push(row);
}
for (let g = 0; g * 4 < rows.length; g++) {
  const part = rows.slice(g * 4, g * 4 + 4), file = path.join(out, `grid-${g + 1}.jpg`);
  if (part.length === 1) fs.copyFileSync(part[0], file);
  else execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...part.flatMap(r => ['-i', r]), '-filter_complex', `vstack=${part.length}`, '-q:v', '3', '-frames:v', '1', file]);
  console.log(path.relative(ROOT, file));
}
