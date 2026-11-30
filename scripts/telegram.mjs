// Telegram notifications. Needs TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID.
//   node scripts/telegram.mjs --text "message"     plain message
//   node scripts/telegram.mjs --posted <reelDir>    thumbnail + title + links after a reel was posted
import fs from 'node:fs';
import path from 'node:path';
import { env, readJSON } from './lib.mjs';

const TOKEN = env('TELEGRAM_BOT_TOKEN', true), CHAT = env('TELEGRAM_CHAT_ID', true);
if (CHAT.trim() === TOKEN.split(':')[0]) {
  console.error('TELEGRAM_CHAT_ID is the bot\'s own id. Use YOUR id: open @userinfobot in Telegram, press Start, copy the number.');
  process.exit(1);
}
async function call(method, form) {
  const r = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, { method: 'POST', body: form });
  const j = await r.json();
  if (!j.ok) throw new Error(`Telegram ${method}: ${j.description}`);
  return j.result;
}

const [, , mode, ...rest] = process.argv;
if (mode === '--text') {
  const f = new FormData(); f.set('chat_id', CHAT); f.set('text', rest.join(' ').slice(0, 4000)); f.set('disable_web_page_preview', 'true');
  await call('sendMessage', f);
} else if (mode === '--posted') {
  const work = path.resolve(rest[0]);
  const c = readJSON(path.join(work, 'content.json'), {});
  const result = fs.existsSync(path.join(work, 'publish-result.txt')) ? fs.readFileSync(path.join(work, 'publish-result.txt'), 'utf8') : '';
  const left = rest[1] ? `\n📦 ${rest[1]} reels left in the queue` : '';
  const text = `🧸 Posted: ${c.title || ''}\n${(c.toys || []).map(t => t.name).join(' · ')}\n\n${result}${left}`.slice(0, 1000);
  const f = new FormData(); f.set('chat_id', CHAT); f.set('caption', text);
  const thumb = path.join(work, 'thumbnail.png');
  if (fs.existsSync(thumb)) { f.set('photo', new Blob([fs.readFileSync(thumb)], { type: 'image/png' }), 'thumbnail.png'); await call('sendPhoto', f); }
  else { f.delete('caption'); f.set('text', text); await call('sendMessage', f); }
} else {
  console.error('usage: --text "message" | --posted <reelDir> [left]'); process.exit(1);
}
