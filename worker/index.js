// Cloudflare Worker (free plan): receives Telegram button taps and starts the GitHub "Publish reel" workflow.
// Also understands chat commands from you:
//   /new                 make a reel now
//   /new <idea>          make a reel now about this idea, e.g. "/new toys from Japan"
//   /help
// Secrets (wrangler secret put …): TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, TELEGRAM_WEBHOOK_SECRET, GITHUB_TOKEN
// Vars (wrangler.toml): GITHUB_REPO = "owner/repo", GITHUB_BRANCH = "main"

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'GET' && url.pathname === '/') return new Response('reel bot ok');
    if (request.method !== 'POST' || url.pathname !== '/telegram') return new Response('not found', { status: 404 });
    // only Telegram knows this secret (set when the webhook is registered)
    if (request.headers.get('X-Telegram-Bot-Api-Secret-Token') !== env.TELEGRAM_WEBHOOK_SECRET) return new Response('forbidden', { status: 403 });

    const update = await request.json();
    const tg = (method, body) => fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    const dispatch = (workflow, inputs) => fetch(`https://api.github.com/repos/${env.GITHUB_REPO}/actions/workflows/${workflow}/dispatches`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.GITHUB_TOKEN}`, Accept: 'application/vnd.github+json', 'User-Agent': 'reel-bot-worker', 'X-GitHub-Api-Version': '2022-11-28' },
      body: JSON.stringify({ ref: env.GITHUB_BRANCH || 'main', inputs }),
    });

    // button taps
    const cb = update.callback_query;
    if (cb) {
      if (String(cb.message?.chat?.id) !== String(env.TELEGRAM_CHAT_ID)) { await tg('answerCallbackQuery', { callback_query_id: cb.id, text: 'Not allowed' }); return new Response('ok'); }
      const [action, runId] = String(cb.data || '').split(':');
      if (!['approve', 'skip', 'remake'].includes(action) || !/^reel-\d{8}-\d+$/.test(runId || '')) { await tg('answerCallbackQuery', { callback_query_id: cb.id, text: 'Unknown button' }); return new Response('ok'); }
      const r = await dispatch('publish.yml', { run_id: runId, action });
      const ok = r.status === 204;
      await tg('answerCallbackQuery', { callback_query_id: cb.id, text: ok ? { approve: 'Posting… ✅', skip: 'Skipped ❌', remake: 'Making a new one 🔁' }[action] : `GitHub error ${r.status}` });
      if (ok) {
        // remove the buttons so a reel cannot be posted twice
        await tg('editMessageReplyMarkup', { chat_id: cb.message.chat.id, message_id: cb.message.message_id, reply_markup: { inline_keyboard: [] } });
        await tg('sendMessage', { chat_id: cb.message.chat.id, reply_to_message_id: cb.message.message_id, text: { approve: '✅ Approved — uploading now. I will send the links.', skip: '❌ Skipped.', remake: '🔁 OK, making a new reel with a different idea.' }[action] });
      } else {
        await tg('sendMessage', { chat_id: cb.message.chat.id, text: `⚠️ Could not start GitHub workflow (${r.status}): ${(await r.text()).slice(0, 300)}` });
      }
      return new Response('ok');
    }

    // text commands
    const m = update.message;
    if (m && String(m.chat?.id) === String(env.TELEGRAM_CHAT_ID) && typeof m.text === 'string') {
      const text = m.text.trim();
      if (/^\/new\b/i.test(text)) {
        const idea = text.replace(/^\/new(@\w+)?/i, '').trim().slice(0, 300);
        const r = await dispatch('daily.yml', { idea, country: '' });
        await tg('sendMessage', { chat_id: m.chat.id, text: r.status === 204 ? `🎬 Making a reel${idea ? ` about: ${idea}` : ''}. It takes about 15 minutes.` : `⚠️ GitHub error ${r.status}` });
      } else if (/^\/(help|start)\b/i.test(text)) {
        await tg('sendMessage', { chat_id: m.chat.id, text: 'Commands:\n/new — make a reel now\n/new <idea> — make a reel about an idea\n\nEvery new reel comes here with buttons: ✅ Approve & post, 🔁 New idea, ❌ Skip.' });
      }
    } else if (m && typeof m.text === 'string' && /^\/start/.test(m.text)) {
      // helps with setup: tells you your chat id
      await tg('sendMessage', { chat_id: m.chat.id, text: `Your chat id is ${m.chat.id}. Put it in the TELEGRAM_CHAT_ID secrets.` });
    }
    return new Response('ok');
  },
};
