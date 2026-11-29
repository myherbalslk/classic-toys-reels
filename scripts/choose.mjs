// Choose a photo candidate for a toy (after looking at cand/sheet-<i>.jpg).
// Usage: node scripts/choose.mjs <workdir> <toyIndex> <candidateNumber 1-6>
// Writes image_url / image_license / image_author / image_page into content.json and removes the old photo,
// so the next `node scripts/images.mjs <workdir>` downloads the chosen one.
import fs from 'node:fs';
import path from 'node:path';

const [, , w, i, n] = process.argv;
const work = path.resolve(w);
const cj = path.join(work, 'content.json');
const content = JSON.parse(fs.readFileSync(cj, 'utf8'));
const list = JSON.parse(fs.readFileSync(path.join(work, 'image-candidates.json'), 'utf8'));
const c = list.find(t => t.index === +i)?.candidates[+n - 1];
if (!c) { console.error('no such candidate'); process.exit(1); }
Object.assign(content.toys[+i], { image_url: c.url, image_license: c.license, image_author: c.author, image_page: c.page });
fs.writeFileSync(cj, JSON.stringify(content, null, 2));
for (const e of ['.jpg', '.jpeg', '.png', '.webp']) fs.rmSync(path.join(work, 'images', i + e), { force: true });
console.log(`toy ${i} (${content.toys[+i].name}) -> ${c.title} (${c.license}, ${c.author})`);
