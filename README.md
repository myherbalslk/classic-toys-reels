# Classic Toys Reels: automatic daily pipeline

Every day this makes one reel in the same style as your **Classic Toys Reel Maker** extension, sends it to your **Telegram** for approval, and posts it to **YouTube Shorts** and **Facebook Reels** when you tap ✅. The next day it reads the results (views, likes, comments, % watched) and Claude uses them to choose a better idea.

```
GitHub Actions (free, every day)
  1. analytics.mjs   ← YouTube + Facebook numbers of earlier reels
  2. Claude Code     ← your Claude Pro login: trends + history → content.json, chooses photos
  3. voice.py        ← Kokoro TTS (free), voice am_michael
  4. render.mjs      ← your extension's renderer in headless Chrome → reel.mp4 + thumbnail.png
  5. caption.mjs     ← caption, hashtags, photo credits
  6. Telegram        ← video + buttons: ✅ Approve & post · 🔁 New idea · ❌ Skip
Cloudflare Worker (free) ← button tap → GitHub "Publish reel" → YouTube + Facebook
```

**Cost: $0** + your Claude Pro subscription. (GitHub Actions free minutes, Cloudflare Workers free plan, Kokoro voice runs on GitHub's computer, photos from Wikimedia Commons / Openverse with free licences.)

---

## One-time setup (about 1 hour)

You will create these **GitHub secrets** (repo → Settings → Secrets and variables → Actions → New repository secret):

| Secret | From step |
|---|---|
| `CLAUDE_CODE_OAUTH_TOKEN` | B |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | C |
| `YT_CLIENT_ID`, `YT_CLIENT_SECRET`, `YT_REFRESH_TOKEN` | E |
| `FB_PAGE_ID`, `FB_PAGE_TOKEN` | F |

### A. GitHub repository
1. Create a **private** repository (for example `classic-toys-reels`), empty.
2. Put these files in it (Claude can push them for you).
3. Repo → Settings → Actions → General → Workflow permissions → **Read and write permissions** → Save.

### B. Claude (your Pro plan)
1. On your computer install Claude Code: `npm install -g @anthropic-ai/claude-code`
2. Run `claude setup-token`, log in with your Claude Pro account.
3. Copy the token it shows → secret **`CLAUDE_CODE_OAUTH_TOKEN`**.

The daily run uses your Pro usage limits (about one short session per day).

### C. Telegram bot
1. In Telegram open **@BotFather** → `/newbot` → choose a name → copy the token → secret **`TELEGRAM_BOT_TOKEN`**.
2. Your chat id: open **@userinfobot** in Telegram, press Start, copy your id → secret **`TELEGRAM_CHAT_ID`**.
3. Open your new bot and press **Start** once (bots can only message people who started them).

### D. Cloudflare Worker (for the buttons)
1. Free account at cloudflare.com. On your computer: `npm install -g wrangler` then `wrangler login`.
2. In `worker/wrangler.toml` set `GITHUB_REPO = "yourname/classic-toys-reels"`.
3. Make a GitHub token: GitHub → Settings → Developer settings → **Fine-grained tokens** → Generate → only your reels repo → Permissions: **Actions: Read and write**. Copy it.
4. In the `worker` folder:
   ```
   wrangler secret put TELEGRAM_BOT_TOKEN        (paste bot token)
   wrangler secret put TELEGRAM_CHAT_ID          (paste chat id)
   wrangler secret put TELEGRAM_WEBHOOK_SECRET   (type any long random text, remember it)
   wrangler secret put GITHUB_TOKEN              (paste the fine-grained token)
   wrangler deploy
   ```
   It prints your worker address, like `https://reel-bot.yourname.workers.dev`.
5. Connect Telegram to the worker. Open this in your browser (replace the 3 parts):
   `https://api.telegram.org/bot<BOT_TOKEN>/setWebhook?url=https://reel-bot.yourname.workers.dev/telegram&secret_token=<WEBHOOK_SECRET>`
   It should say `"Webhook was set"`.
6. Send `/help` to your bot. It answers if everything works.

### E. YouTube
1. console.cloud.google.com → create a project → **APIs & Services → Library** → enable **YouTube Data API v3** and **YouTube Analytics API**.
2. **OAuth consent screen** → External → fill the app name and your email → add yourself as a test user → then press **Publish app** (status "In production"). *If it stays in "Testing", the login stops working after 7 days.* Google shows "unverified app" — that is fine for your own channel.
3. **Credentials → Create credentials → OAuth client ID → Desktop app**. Copy the client ID and secret → secrets **`YT_CLIENT_ID`**, **`YT_CLIENT_SECRET`**.
4. On your computer, in this folder: `node scripts/youtube-auth.mjs <CLIENT_ID> <CLIENT_SECRET>` → open the link → choose your channel → allow → copy the printed token → secret **`YT_REFRESH_TOKEN`**.

**Important:** YouTube keeps videos uploaded by new, unverified API projects **private** until the project passes a free "API audit" (Google form: *YouTube API Services – Audit and Quota Extension*). Until then, the reel is uploaded as private; open YouTube Studio and make it public with one tap. After the audit, uploads are public automatically. (You can also set the Actions **variable** `YT_PRIVACY` to `private` or `unlisted`.)

### F. Facebook Page
1. developers.facebook.com → **Create app** → type **Business** (or "Other → Business"). You stay in development mode — that is fine because you are the admin of your own Page.
2. Open **Graph API Explorer** (developers.facebook.com/tools/explorer) → select your app → **Get User Access Token** with: `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `read_insights`, `publish_video` → choose your Page → Generate → copy the token.
3. App settings → Basic: copy **App ID** and **App Secret**.
4. On your computer: `node scripts/facebook-token.mjs <APP_ID> <APP_SECRET> <TOKEN>` → copy **`FB_PAGE_ID`** and **`FB_PAGE_TOKEN`** (this Page token does not expire) into secrets.

### G. First test
GitHub → **Actions → Daily reel → Run workflow**. After ~15 minutes the reel arrives in Telegram. Tap a button.

---

## Every day
- At the scheduled time a reel arrives in Telegram with the thumbnail, the caption and what Claude learned from the analytics.
- **✅ Approve & post** → uploads to YouTube + Facebook, you get the links.
- **🔁 New idea** → makes a different reel now.
- **❌ Skip** → nothing is posted.
- Send **`/new`** to the bot for an extra reel now, or **`/new toys from Japan`** to give your own idea.
- In GitHub → Actions → Daily reel → Run workflow you can also type an idea and a country.
- Your Chrome extension still works for fully manual reels.

## Settings
| What | Where |
|---|---|
| Time of day | `.github/workflows/daily.yml` → `cron` (UTC time) |
| Voice / speed | env `REEL_VOICE` (e.g. `am_michael`, `af_heart`, `bm_george`) and `REEL_VOICE_SPEED` (default 1.1) |
| Brand: tagline, colour preset, music, photo style | `brand.json` (presets: poppy, retro, teal90, candy, sunny, arcade; music: `music/music-box-memory.mp3` or `music/pixel-party-time-loop.mp3`) |
| Claude's instructions (format, rules, length) | `prompts/daily.md` |
| Video bitrate | env `REEL_BITRATE` (default 7000000 — keeps files under Telegram's 50 MB) |

## Run it on your own computer
```
bash scripts/get_models.sh
pip install -r requirements.txt
npm install && npx playwright install chromium
# put content.json in runs/my-reel/ (same JSON as the extension), then:
node scripts/images.mjs runs/my-reel
python scripts/voice.py runs/my-reel
node scripts/render.mjs runs/my-reel
node scripts/caption.mjs runs/my-reel
```
You can also put your own photos in `runs/my-reel/images/0.jpg … 4.jpg` and your own voices (e.g. ElevenLabs) in `runs/my-reel/voice/hook.wav, toy0.wav … outro.wav` — existing files are used instead of new ones.

## Files
- `renderer/` — your extension's renderer, audio, MP4 writer and fonts (unchanged) + `headless.js` (no UI)
- `scripts/` — pipeline steps (see the top of each file)
- `prompts/daily.md` — what Claude does every day
- `data/history.json` — every reel, its posts and analytics · `data/used-toys.json` — never repeated · `data/analytics-summary.md`
- `worker/` — Cloudflare Worker for the Telegram buttons

## Good to know
- **TikTok** is not connected yet: TikTok only allows automatic public posting after an app audit. Apply at developers.tiktok.com (Content Posting API); then it can be added the same way. Until then, download the video from Telegram and post it in the TikTok app (takes 30 seconds).
- Photos are free-licence (CC BY / CC BY-SA / CC0); the credits are added to every caption automatically, as the licences require.
- The narration is an AI voice; the YouTube description says so. Follow each platform's AI-content labelling rules if they apply to your videos.
- GitHub Actions free plan: 2,000 minutes/month for private repos; one daily reel uses about 300–450.
