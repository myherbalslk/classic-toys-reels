// Build the post texts from content.json + credits.json.
// Usage: node scripts/caption.mjs <workdir>
// Writes <workdir>/post.json: { title, caption, description, tags, pinned_comment }
//   caption      short text for Facebook / TikTok (caption + hashtags + photo credits)
//   description  YouTube description (same, plus credits with links)
import fs from 'node:fs';
import path from 'node:path';

const work = path.resolve(process.argv[2] || 'out');
const c = JSON.parse(fs.readFileSync(path.join(work, 'content.json'), 'utf8'));
const credits = fs.existsSync(path.join(work, 'credits.json')) ? JSON.parse(fs.readFileSync(path.join(work, 'credits.json'), 'utf8')) : [];

const tags = (c.hashtags || []).map(h => '#' + String(h).replace(/^#+/, '').replace(/\s+/g, ''));
const credShort = credits.length ? 'Photos: ' + credits.map(x => `${x.toy} – ${x.author} (${x.license})`).join('; ') + ', via Wikimedia Commons / Openverse.' : '';
const credLong = credits.length ? 'Photo credits:\n' + credits.map(x => `• ${x.toy}: ${x.author}, ${x.license} – ${x.page}`).join('\n') : '';

// YouTube titles: max 100 characters; "#Shorts" helps it be treated as a Short
let title = (c.title || c.hook?.text || 'Classic toys').trim();
if (!/#shorts/i.test(title)) title = `${title} #Shorts`;
if (title.length > 100) title = title.slice(0, 92).trim() + '… #Shorts';

const post = {
  title,
  caption: [c.caption, tags.join(' '), credShort].filter(Boolean).join('\n\n'),
  description: [c.caption, (c.toys || []).map((t, i) => `${i + 1}. ${t.name} (${t.country || ''}, ${t.year || ''})`).join('\n'), tags.join(' '), credLong, 'Narration: AI voice (Kokoro TTS).'].filter(Boolean).join('\n\n'),
  tags: tags.map(t => t.slice(1)).concat((c.toys || []).map(t => t.name)).slice(0, 15),
  pinned_comment: c.pinned_comment || '',
};
fs.writeFileSync(path.join(work, 'post.json'), JSON.stringify(post, null, 2));
console.log(post.caption);
