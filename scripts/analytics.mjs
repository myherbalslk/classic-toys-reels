// Collect results for published reels and write a summary that Claude reads before the next idea.
// Usage: node scripts/analytics.mjs
// Checks every published reel that is at least 20 h old and at most 30 days old (numbers keep growing,
// so they are refreshed every day). Writes data/history.json (analytics per platform) and
// data/analytics-summary.md (ranking + averages).
import fs from 'node:fs';
import path from 'node:path';
import { env, fb, googleAccessToken, HISTORY, ROOT, readJSON, writeJSON } from './lib.mjs';

const hist = readJSON(HISTORY, []);
const now = Date.now(), H = 3600e3;
const due = hist.filter(e => e.status === 'published' && e.published_at && now - Date.parse(e.published_at) > 20 * H && now - Date.parse(e.published_at) < 30 * 24 * H);
const day = d => new Date(d).toISOString().slice(0, 10);

let ytToken = null;
async function youtubeStats(e) {
  const vid = e.posts.youtube.id;
  ytToken = ytToken || await googleAccessToken();
  const h = { Authorization: `Bearer ${ytToken}` };
  const out = {};
  const v = await (await fetch(`https://www.googleapis.com/youtube/v3/videos?part=statistics&id=${vid}`, { headers: h })).json();
  const s = v.items?.[0]?.statistics || {};
  Object.assign(out, { views: +s.viewCount || 0, likes: +s.likeCount || 0, comments: +s.commentCount || 0 });
  try {   // watch-time numbers (needs the yt-analytics.readonly scope)
    const q = new URLSearchParams({ ids: 'channel==MINE', startDate: day(e.published_at), endDate: day(now), metrics: 'views,averageViewDuration,averageViewPercentage,shares,subscribersGained', filters: `video==${vid}` });
    const a = await (await fetch(`https://youtubeanalytics.googleapis.com/v2/reports?${q}`, { headers: h })).json();
    const row = a.rows?.[0];
    if (row) Object.assign(out, { avg_view_seconds: row[1], avg_view_percent: row[2], shares: row[3], subs_gained: row[4] });
  } catch {}
  return out;
}

async function facebookStats(e) {
  const vid = e.posts.facebook.id, out = {};
  try {
    const v = await fb(`${vid}?fields=likes.summary(true).limit(0),comments.summary(true).limit(0)`);
    out.likes = v.likes?.summary?.total_count ?? 0; out.comments = v.comments?.summary?.total_count ?? 0;
  } catch {}
  // metric names Facebook documents for Reels; any that fail are just skipped
  for (const [m, k] of [['blue_reels_play_count', 'views'], ['post_impressions_unique', 'reach'], ['post_video_avg_time_watched', 'avg_view_ms'], ['post_video_social_actions', 'social']]) {
    try {
      const r = await fb(`${vid}/video_insights?metric=${m}`);
      const val = r.data?.[0]?.values?.[0]?.value;
      if (val !== undefined) out[k] = typeof val === 'object' ? val : +val;
    } catch {}
  }
  if (typeof out.social === 'object') { out.shares = out.social.SHARE ?? out.social.share ?? 0; delete out.social; }
  if (out.avg_view_ms) { out.avg_view_seconds = +(out.avg_view_ms / 1000).toFixed(1); delete out.avg_view_ms; }
  return out;
}

for (const e of due) {
  e.analytics = e.analytics || {};
  if (e.posts?.youtube && env('YT_REFRESH_TOKEN')) {
    try { e.analytics.youtube = { ...(await youtubeStats(e)), checked_at: new Date().toISOString() }; } catch (x) { console.warn('YouTube stats:', x.message); }
  }
  if (e.posts?.facebook && env('FB_PAGE_TOKEN')) {
    try { e.analytics.facebook = { ...(await facebookStats(e)), checked_at: new Date().toISOString() }; } catch (x) { console.warn('Facebook stats:', x.message); }
  }
  const hours = Math.round((now - Date.parse(e.published_at)) / H);
  e.analytics.age_hours = hours;
  const tot = k => Object.values(e.analytics).reduce((s, p) => s + (typeof p === 'object' && p ? (+p[k] || 0) : 0), 0);
  e.analytics.total = { views: tot('views'), likes: tot('likes'), comments: tot('comments'), shares: tot('shares') };
  console.log(`${e.id} ${e.title}: ${e.analytics.total.views} views after ${hours} h`);
}
writeJSON(HISTORY, hist);

// summary for Claude: best and worst reels, and what they had in common
const rated = hist.filter(e => e.analytics?.total);
const pct = e => e.analytics.youtube?.avg_view_percent;
const lines = ['# Analytics summary', '', `Updated ${new Date().toISOString()}. ${rated.length} published reels with numbers.`, ''];
if (rated.length) {
  const by = [...rated].sort((a, b) => b.analytics.total.views - a.analytics.total.views);
  const avg = k => (rated.reduce((s, e) => s + (e.analytics.total[k] || 0), 0) / rated.length).toFixed(0);
  lines.push(`Average per reel: ${avg('views')} views, ${avg('likes')} likes, ${avg('comments')} comments, ${avg('shares')} shares.`, '');
  lines.push('| Rank | Reel | Theme | Hook | Views | Likes | Comments | Shares | YT % watched | Age h |', '|---|---|---|---|---|---|---|---|---|---|');
  by.forEach((e, i) => { const t = e.analytics.total; lines.push(`| ${i + 1} | ${e.title} | ${e.theme || ''} | ${e.hook || ''} | ${t.views} | ${t.likes} | ${t.comments} | ${t.shares} | ${pct(e) ?? ''} | ${e.analytics.age_hours} |`); });
  lines.push('', 'Toys in the top 3 reels: ' + by.slice(0, 3).flatMap(e => e.toys.map(t => `${t.name} (${t.country}, ${t.year})`)).join(', '));
}
fs.writeFileSync(path.join(ROOT, 'data', 'analytics-summary.md'), lines.join('\n') + '\n');
console.log(`checked ${due.length} reel(s)`);
