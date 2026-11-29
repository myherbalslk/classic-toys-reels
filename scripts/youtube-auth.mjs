// One-time: get a YouTube refresh token for the GitHub secret YT_REFRESH_TOKEN.
// Usage (on your own computer, Node 18+): node scripts/youtube-auth.mjs <CLIENT_ID> <CLIENT_SECRET>
// 1. Open the link it prints, choose your channel, allow.
// 2. The browser goes to http://localhost:8765/... — this script catches it automatically.
//    (If the page does not load, copy the whole address from the browser bar and paste it here.)
import http from 'node:http';
import readline from 'node:readline';

const [, , id, secret] = process.argv;
if (!id || !secret) { console.log('Usage: node scripts/youtube-auth.mjs <CLIENT_ID> <CLIENT_SECRET>'); process.exit(1); }
const REDIRECT = 'http://localhost:8765';
const SCOPES = ['https://www.googleapis.com/auth/youtube.upload', 'https://www.googleapis.com/auth/youtube.force-ssl', 'https://www.googleapis.com/auth/yt-analytics.readonly'];
const url = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: id, redirect_uri: REDIRECT, response_type: 'code', scope: SCOPES.join(' '), access_type: 'offline', prompt: 'consent' });

async function finish(code) {
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code, client_id: id, client_secret: secret, redirect_uri: REDIRECT, grant_type: 'authorization_code' }) });
  const j = await r.json();
  if (!j.refresh_token) { console.log('\nFailed:', j); process.exit(1); }
  console.log('\n✅ Success. Add this as the GitHub secret YT_REFRESH_TOKEN:\n\n' + j.refresh_token + '\n');
  process.exit(0);
}

console.log('\nOpen this link, choose your YouTube channel and allow access:\n\n' + url + '\n');
http.createServer((req, res) => {
  const code = new URL(req.url, REDIRECT).searchParams.get('code');
  res.end(code ? 'Done - you can close this tab and go back to the terminal.' : 'No code found.');
  if (code) finish(code);
}).listen(8765).on('error', () => {});
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
rl.question('(Waiting… or paste the full localhost address here and press Enter)\n', a => { const c = a.trim() && new URL(a.trim()).searchParams.get('code'); if (c) finish(c); });
