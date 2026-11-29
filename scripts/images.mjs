// Find one free-licence photo per toy and save it as <workdir>/images/<i>.<ext>.
// Sources: Wikimedia Commons, then Openverse. Only licences that allow commercial reuse.
// Credits (author + licence) go to <workdir>/credits.json so they can be added to the description.
//
// Usage: node scripts/images.mjs <workdir> [--list]
//   --list  only writes <workdir>/image-candidates.json (top results per toy) without downloading;
//           an agent can look at them and set "image_url" on a toy in content.json to choose one.
// A toy with "image_url" in content.json uses that URL directly.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const work = path.resolve(process.argv[2] || 'out');
const listOnly = process.argv.includes('--list');
const content = JSON.parse(fs.readFileSync(path.join(work, 'content.json'), 'utf8'));
const UA = 'ClassicToysReelBot/0.1 (automated nostalgic-toy reels; contact via repository)';
const OK_LICENSE = /^(cc0|cc[- ]?by(?![- ]?nc)(?:[- ]?sa)?(?:[- ][\d.]+)?|public domain|pd|pdm|no restrictions)/i;
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function getJSON(url, tries = 4) {
  for (let i = 0; i < tries; i++) {
    const r = await fetch(url, { headers: { 'User-Agent': UA, 'Api-User-Agent': UA } });
    if (r.status === 429 || r.status >= 500) { await sleep(1500 * (i + 1)); continue; }
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    return r.json();
  }
  throw new Error('rate limited: ' + url);
}
const strip = s => (s || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

async function commons(q) {
  const u = 'https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({
    action: 'query', format: 'json', generator: 'search', gsrsearch: `${q} filetype:bitmap`, gsrnamespace: '6', gsrlimit: '12',
    prop: 'imageinfo', iiprop: 'url|size|extmetadata|mime', iiurlwidth: '1200',
  });
  const j = await getJSON(u);
  return Object.values(j.query?.pages || {}).sort((a, b) => a.index - b.index).map(p => {
    const ii = p.imageinfo?.[0] || {}, m = ii.extmetadata || {};
    // thumbnails are also served from upload.wikimedia.org (same path); drop tracking params
    const thumb = ii.thumburl ? ii.thumburl.replace('//thumb.wikimedia.org/', '//upload.wikimedia.org/').split('?')[0] : null;
    return { source: 'wikimedia', title: p.title.replace(/^File:/, ''), url: thumb || ii.url, original: ii.url, page: ii.descriptionurl,
      width: ii.width, height: ii.height, mime: ii.mime, license: strip(m.LicenseShortName?.value), author: strip(m.Artist?.value) || 'unknown' };
  });
}
async function openverse(q) {
  const u = 'https://api.openverse.org/v1/images/?' + new URLSearchParams({ q, page_size: '12', license_type: 'commercial', mature: 'false' });
  const j = await getJSON(u);
  return (j.results || []).map(r => ({ source: 'openverse', title: r.title || '', url: r.url, page: r.foreign_landing_url,
    width: r.width, height: r.height, mime: '', license: `${(r.license || '').toUpperCase()} ${r.license_version || ''}`.trim().replace(/^CC0/, 'CC0').replace(/^PDM/, 'Public domain'),
    author: r.creator || 'unknown' }));
}

// simple ranking: licence must be OK, decent size, words of the toy name in the title
function score(c, name) {
  if (!c.url || !OK_LICENSE.test(c.license || '')) return -1;
  if (c.mime && !/jpeg|png|webp/.test(c.mime)) return -1;
  const min = Math.min(c.width || 0, c.height || 0);
  if (min && min < 400) return -1;
  const words = name.toLowerCase().replace(/['’]s\b/g, '').split(/[^a-z0-9]+/).filter(w => w.length > 2);
  const t = c.title.toLowerCase();
  const hits = words.filter(w => t.includes(w)).length;
  const ratio = (c.width && c.height) ? c.width / c.height : 1;
  return hits * 10 + (ratio > 0.6 && ratio < 1.7 ? 3 : 0) + (min >= 800 ? 2 : 0) - (/(logo|diagram|map|svg|drawing|patent)/.test(t) ? 8 : 0);
}

async function candidates(toy) {
  const qs = [toy.search_query, toy.name, `${toy.name} toy`].filter(Boolean);
  const all = [], seen = new Set();
  for (const q of qs) {
    for (const fn of [commons, openverse]) {
      try { for (const c of await fn(q)) if (!seen.has(c.url)) { seen.add(c.url); all.push(c); } }
      catch (e) { console.warn(`  ${fn.name}: ${e.message}`); }
    }
    if (all.filter(c => score(c, toy.name) >= 10).length >= 3) break;
  }
  return all.map(c => ({ ...c, score: score(c, toy.name) })).filter(c => c.score >= 0).sort((a, b) => b.score - a.score);
}

async function download(urls, dest) {
  let lastErr;
  for (const url of urls.filter(Boolean)) {
    try {
      let r;
      for (let k = 0; k < 5; k++) {   // Wikimedia rate-limits downloads: back off and retry
        r = await fetch(url, { headers: { 'User-Agent': UA } });
        if (r.status !== 429 && r.status < 500) break;
        await sleep(3000 * (k + 1));
      }
      if (!r.ok) throw new Error(`download ${r.status}`);
      const type = r.headers.get('content-type') || '';
      const tmp = dest + '.src' + (type.includes('png') ? '.png' : type.includes('webp') ? '.webp' : '.jpg');
      fs.writeFileSync(tmp, Buffer.from(await r.arrayBuffer()));
      // normalise: max 1400 px, JPEG (PNG keeps transparency for cut-outs)
      const png = tmp.endsWith('.png'), file = dest + (png ? '.png' : '.jpg');
      execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', tmp, '-vf', "scale='min(1400,iw)':'min(1400,ih)':force_original_aspect_ratio=decrease", ...(png ? [] : ['-q:v', '3']), '-frames:v', '1', file]);
      fs.unlinkSync(tmp);
      return file;
    } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error('no url');
}

fs.mkdirSync(path.join(work, 'images'), { recursive: true });
const credits = [], listing = [];
for (const [i, toy] of content.toys.entries()) {
  const existing = ['.jpg', '.jpeg', '.png', '.webp'].find(e => fs.existsSync(path.join(work, 'images', i + e)));
  if (existing && !listOnly) { console.log(`#${i + 1} ${toy.name}: using existing images/${i}${existing}`); continue; }
  let pick = null, list = [];
  if (toy.image_url) pick = { source: 'chosen', url: toy.image_url, license: toy.image_license || '', author: toy.image_author || '', page: toy.image_page || toy.image_url, title: toy.name };
  else { list = await candidates(toy); pick = list[0]; }
  listing.push({ index: i, name: toy.name, candidates: list.slice(0, 6) });
  if (listOnly) { console.log(`#${i + 1} ${toy.name}: ${list.length} candidates`); continue; }
  if (!pick) { console.log(`#${i + 1} ${toy.name}: NO free photo found`); continue; }
  try {
    const f = await download([pick.url, pick.original], path.join(work, 'images', String(i)));
    fs.writeFileSync(path.join(work, 'images', `${i}.json`), JSON.stringify({ toy: toy.name, title: pick.title, author: pick.author, license: pick.license, page: pick.page }, null, 2));
    console.log(`#${i + 1} ${toy.name}: ${path.basename(f)} ← ${pick.title} (${pick.license}, ${pick.author})`);
  } catch (e) { console.log(`#${i + 1} ${toy.name}: download failed (${e.message})`); }
  await sleep(1500);
}
fs.writeFileSync(path.join(work, 'image-candidates.json'), JSON.stringify(listing, null, 2));
// credits for every photo in use (sidecar <i>.json written when it was downloaded)
if (!listOnly) {
  for (const i of content.toys.keys()) { const f = path.join(work, 'images', `${i}.json`); if (fs.existsSync(f)) credits.push(JSON.parse(fs.readFileSync(f, 'utf8'))); }
  fs.writeFileSync(path.join(work, 'credits.json'), JSON.stringify(credits, null, 2));
}
