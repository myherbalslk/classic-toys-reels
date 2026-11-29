// Send a finished reel to your Telegram for approval (buttons: Approve / New idea / Skip).
// Usage: node scripts/telegram.mjs <workdir> <runId>
// Needs TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID. The buttons are handled by the Cloudflare Worker (worker/).
// Also: node scripts/telegram.mjs --text "message"   (plain message, used for errors and results)
import fs from 'node:fs';
import path from 'node:path';
import { env, readJSON } from './lib.mjs';

const TOKEN = env('TELEGRAM_BOT_TOKEN', true), CHAT = env('TELEGRAM_CHAT_ID', true);
if (CHAT.trim() === TOKEN.split(':')[0]) {
  console.error('TELEGRAM_CHAT_ID is the bot\'s own id. Use YOUR id: open @userinfobot in Telegram, press Start, copy the number.');
  process.exit(1);
}
const api = (m) => `https://api.telegram.org/bot${TOKEN}/${m}`;

async function call(method, form) {
  const r = await fetch(api(method), { method: 'POST', body: form });
  const j = await r.json();
  if (!j.ok) throw new Error(`Telegram ${method}: ${j.description}`);
  return j.result;
}
const fileBlob = (f, type) => new Blob([fs.readFileSync(f)], { type });

if (process.argv[2] === '--text') {
  const f = new FormData(); f.set('chat_id', CHAT); f.set('text', process.argv.slice(3).join(' ')); f.set('disable_web_page_preview', 'true');
  await call('sendMessage', f);
  process.exit(0);
}

const work = path.resolve(process.argv[2]); const id = process.argv[3];
const c = readJSON(path.join(work, 'content.json'), {});
const post = readJSON(path.join(work, 'post.json'), {});

if (fs.existsSync(path.join(work, 'thumbnail.png'))) {
  const f = new FormData(); f.set('chat_id', CHAT); f.set('photo', fileBlob(path.join(work, 'thumbnail.png'), 'image/png'), 'thumbnail.png');
  f.set('caption', `🧸 New reel ready: ${c.title || ''}`);
  await call('sendPhoto', f);
}
const info = [
  `🎬 ${c.title || 'New reel'}`,
  `Toys: ${(c.toys || []).map(t => t.name).join(', ')}`,
  c.learned ? `📈 ${c.learned}` : '',
  '',
  post.caption || '',
].filter(x => x !== null).join('\n').slice(0, 1000);
const f = new FormData();
f.set('chat_id', CHAT);
f.set('video', fileBlob(path.join(work, 'reel.mp4'), 'video/mp4'), 'reel.mp4');
f.set('caption', info);
f.set('supports_streaming', 'true');
f.set('reply_markup', JSON.stringify({ inline_keyboard: [[
  { text: '✅ Approve & post', callback_data: `approve:${id}` },
  { text: '🔁 New idea', callback_data: `remake:${id}` },
  { text: '❌ Skip', callback_data: `skip:${id}` },
]] }));
await call('sendVideo', f);
console.log('sent to Telegram for approval:', id);
