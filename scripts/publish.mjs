// Upload an approved reel to YouTube (Shorts) and Facebook (Page Reels), then record it.
// Usage: node scripts/publish.mjs <workdir> <runId>
// Platforms run only when their secrets exist:
//   YouTube:  YT_CLIENT_ID, YT_CLIENT_SECRET, YT_REFRESH_TOKEN   (optional YT_PRIVACY=public|unlisted|private)
//   Facebook: FB_PAGE_ID, FB_PAGE_TOKEN                          (optional FB_GRAPH_VERSION)
import fs from 'node:fs';
import path from 'node:path';
import { env, fb, FB_VER, googleAccessToken, HISTORY, USED, readJSON, writeJSON, toyKey } from './lib.mjs';

const work = path.resolve(process.argv[2]); const id = process.argv[3];
const video = fs.readFileSync(path.join(work, 'reel.mp4'));
const post = readJSON(path.join(work, 'post.json'), {});
const content = readJSON(path.join(work, 'content.json'), {});
const results = {}, errors = [];

async function youtube() {
  const token = await googleAccessToken();
  const meta = {
    snippet: { title: post.title, description: post.description, tags: post.tags, categoryId: '24' },
    status: { privacyStatus: env('YT_PRIVACY') || 'public', selfDeclaredMadeForKids: false },
  };
  const init = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': 'video/mp4', 'X-Upload-Content-Length': String(video.length) },
    body: JSON.stringify(meta),
  });
  if (!init.ok) throw new Error(`YouTube init ${init.status}: ${await init.text()}`);
  const up = await fetch(init.headers.get('location'), { method: 'PUT', headers: { 'Content-Type': 'video/mp4', 'Content-Length': String(video.length) }, body: video });
  const j = await up.json();
  if (!up.ok || !j.id) throw new Error(`YouTube upload ${up.status}: ${JSON.stringify(j)}`);
  results.youtube = { id: j.id, url: `https://youtube.com/shorts/${j.id}`, privacy: j.status?.privacyStatus, uploaded_at: new Date().toISOString() };
  if (post.pinned_comment) {   // first comment (YouTube's API cannot pin it; pin it in the app if you like)
    try {
      await fetch('https://www.googleapis.com/youtube/v3/commentThreads?part=snippet', {
        method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ snippet: { videoId: j.id, topLevelComment: { snippet: { textOriginal: post.pinned_comment } } } }),
      });
    } catch {}
  }
}

async function facebook() {
  const page = env('FB_PAGE_ID', true), token = env('FB_PAGE_TOKEN', true);
  const start = await fb(`${page}/video_reels?upload_phase=start`, { method: 'POST' });
  const up = await fetch(`https://rupload.facebook.com/video-upload/${FB_VER()}/${start.video_id}`, {
    method: 'POST', headers: { Authorization: `OAuth ${token}`, offset: '0', file_size: String(video.length) }, body: video,
  });
  const uj = await up.json().catch(() => ({}));
  if (!up.ok || uj.success === false) throw new Error(`Facebook upload ${up.status}: ${JSON.stringify(uj)}`);
  const q = new URLSearchParams({ upload_phase: 'finish', video_id: start.video_id, video_state: 'PUBLISHED', description: post.caption || '' });
  await fb(`${page}/video_reels?${q}`, { method: 'POST' });
  results.facebook = { id: start.video_id, url: `https://www.facebook.com/reel/${start.video_id}`, uploaded_at: new Date().toISOString() };
  if (post.pinned_comment) {
    // the reel needs a moment to process before comments are accepted
    for (let k = 0; k < 6; k++) {
      try { await fb(`${start.video_id}/comments?${new URLSearchParams({ message: post.pinned_comment })}`, { method: 'POST' }); break; }
      catch { await new Promise(r => setTimeout(r, 20000)); }
    }
  }
}

if (env('YT_REFRESH_TOKEN')) { try { await youtube(); } catch (e) { errors.push(e.message); } } else console.log('YouTube: no secrets, skipped');
if (env('FB_PAGE_TOKEN')) { try { await facebook(); } catch (e) { errors.push(e.message); } } else console.log('Facebook: no secrets, skipped');

// record
const hist = readJSON(HISTORY, []);
let e = hist.find(x => x.id === id);
if (!e) {
  e = { id, created_at: new Date().toISOString(), title: content.title, theme: content.theme || '', hook: content.hook?.text || '', hook_voice: content.hook?.voice_script || '',
    thumbnail_text: content.thumbnail_text || '', learned: content.learned || '',
    toys: (content.toys || []).map(t => ({ name: t.name, country: t.country, year: t.year })), analytics: {} };
  hist.push(e);
}
e.posts = Object.assign(e.posts || {}, results);
if (Object.keys(results).length) { e.status = 'published'; e.published_at = new Date().toISOString(); }
writeJSON(HISTORY, hist);
if (Object.keys(results).length) {
  const used = readJSON(USED, { toys: [] }); const keys = new Set(used.toys.map(toyKey));
  for (const t of content.toys || []) if (!keys.has(toyKey(t.name))) { keys.add(toyKey(t.name)); used.toys.push(t.name); }
  writeJSON(USED, used);
}
fs.writeFileSync(path.join(work, 'publish-result.txt'), [
  ...Object.entries(results).map(([k, v]) => `✅ ${k}: ${v.url}${v.privacy && v.privacy !== 'public' ? ` (${v.privacy})` : ''}`),
  ...errors.map(x => `⚠️ ${x.slice(0, 300)}`),
].join('\n') || 'Nothing was posted (no platform secrets set).');
console.log(fs.readFileSync(path.join(work, 'publish-result.txt'), 'utf8'));
if (!Object.keys(results).length) process.exit(1);   // nothing posted: keep the reel in the queue
