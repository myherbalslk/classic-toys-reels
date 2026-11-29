// Render a reel in headless Chromium with the extension's renderer.
// Usage: node scripts/render.mjs <workdir>
//   <workdir>/content.json   AI JSON (same structure as the extension's master prompt)
//   <workdir>/images/0.jpg … one photo per toy (any of .jpg/.png/.webp)
//   <workdir>/voice/hook.wav, toy0.wav …, outro.wav
// Writes <workdir>/reel.mp4 (H.264 + AAC), thumbnail.png, preview-*.png
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RENDERER = path.join(ROOT, 'renderer');
const work = path.resolve(process.argv[2] || 'out');
const content = JSON.parse(fs.readFileSync(path.join(work, 'content.json'), 'utf8'));
const brand = fs.existsSync(path.join(ROOT, 'brand.json')) ? JSON.parse(fs.readFileSync(path.join(ROOT, 'brand.json'), 'utf8')) : {};

const ORIGIN = 'https://render.local';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.ttf': 'font/ttf', '.mp3': 'audio/mpeg', '.wav': 'audio/wav',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.gif': 'image/gif' };

const findImage = i => {
  for (const ext of ['.jpg', '.jpeg', '.png', '.webp', '.gif']) if (fs.existsSync(path.join(work, 'images', i + ext))) return `${ORIGIN}/work/images/${i}${ext}`;
  return null;
};
const has = p => fs.existsSync(path.join(work, p));

// flags: cached under data/flags (fetched in Node, so the browser needs no network)
async function flagUrl(code) {
  if (!code) return null;
  const dir = path.join(ROOT, 'data', 'flags'); fs.mkdirSync(dir, { recursive: true });
  const f = path.join(dir, code + '.png');
  if (!fs.existsSync(f)) {
    try { const r = await fetch(`https://flagcdn.com/w320/${code}.png`); if (!r.ok) return null; fs.writeFileSync(f, Buffer.from(await r.arrayBuffer())); }
    catch { return null; }
  }
  return `${ORIGIN}/flags/${code}.png`;
}

const flags = {};
for (const t of content.toys) { const c = String(t.country_id || '').toLowerCase(); if (c && !flags[c]) { const u = await flagUrl(c); if (u) flags[c] = u; } }
const musicFile = brand.music || 'music/music-box-memory.mp3';
const job = {
  content, brand, flags, bitrate: +(process.env.REEL_BITRATE || 7_000_000),
  images: content.toys.map((_, i) => findImage(i)),
  voices: { hook: has('voice/hook.wav') ? `${ORIGIN}/work/voice/hook.wav` : null, outro: has('voice/outro.wav') ? `${ORIGIN}/work/voice/outro.wav` : null,
    toys: content.toys.map((_, i) => has(`voice/toy${i}.wav`) ? `${ORIGIN}/work/voice/toy${i}.wav` : null) },
  music: brand.musicOn === false ? null : `${ORIGIN}/${musicFile}`,
};

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('[page]', m.text()); });
page.on('pageerror', e => console.log('[page error]', e.message));
await page.route(`${ORIGIN}/**`, route => {
  const u = new URL(route.request().url());
  let p = decodeURIComponent(u.pathname);
  let file;
  if (p.startsWith('/work/')) file = path.join(work, p.slice(6));
  else if (p.startsWith('/flags/')) file = path.join(ROOT, 'data', 'flags', p.slice(7));
  else file = path.join(RENDERER, p === '/' ? 'render.html' : p.slice(1));
  if (!fs.existsSync(file)) return route.fulfill({ status: 404, body: 'not found' });
  route.fulfill({ status: 200, contentType: MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', body: fs.readFileSync(file) });
});
await page.exposeFunction('reportProgress', p => process.stdout.write(`\rrendering ${p}%   `));
await page.goto(`${ORIGIN}/render.html`);

const info = await page.evaluate(j => window.loadReel(j), job);
console.log(`reel: ${info.duration.toFixed(1)}s`, info.segments.map(s => `${s.type}@${s.start}`).join(' '));

const save = (name, dataUrl) => fs.writeFileSync(path.join(work, name), Buffer.from(dataUrl.split(',')[1], 'base64'));
save('thumbnail.png', await page.evaluate(() => window.thumbnail()));
// a few stills to check the look without playing the video
const segs = info.segments;
const picks = [['hook', segs[0].start + 2.0], ['toy1', segs[1].start + 2.5], ['outro', segs.at(-1).start + 2.0]];
for (const [n, t] of picks) save(`preview-${n}.png`, await page.evaluate(x => window.still(x), Math.min(t, info.duration - 0.05)));

const t0 = Date.now();
const res = await page.evaluate(() => window.exportReel());
console.log(`\nencoded ${res.frames} frames (${res.audio}) in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
await browser.close();

const raw = path.join(work, 'reel-raw.mp4');
fs.writeFileSync(raw, Buffer.from(res.b64, 'base64'));
// platforms like AAC best: keep the H.264 video as is, re-encode only the sound
execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', raw, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', path.join(work, 'reel.mp4')]);
fs.unlinkSync(raw);
console.log('wrote', path.join(work, 'reel.mp4'));
