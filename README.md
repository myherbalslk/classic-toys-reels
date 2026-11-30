# Classic Toys Reels: automatic Facebook reels, 2 per day

Same look as your **Classic Toys Reel Maker** extension, fully automatic:

```
Every ~10 days  — "Plan next reels" (uses Claude, your Pro plan)
  1. reads Facebook results of all posted reels (plays, reach, likes, comments, shares, watch time)
  2. Claude: what worked → short trend research → writes the next 20 reels (content, captions, hashtags)
  3. photos: automatic first pick from Wikimedia / Openverse (free licences) → Claude checks and fixes bad ones
  4. saves them in queue/pending/  → Telegram: "Planned 20 new reels"

Twice a day — "Post reel" (no Claude, no tokens)
  next reel from the queue → photos → Kokoro voice (am_michael) → your renderer → reel.mp4 + thumbnail
  → posted to your Facebook Page → Telegram: thumbnail + link
```

**Times:** every 12 hours, around **5:30 AM and 5:30 PM Sri Lanka time** (≈ 7 AM and 7 PM New York in winter, 8 AM / 8 PM in summer). GitHub may start a few minutes late.
**Cost:** $0 + your Claude Pro plan (Claude is used about once every 10 days).

## Secrets (repo → Settings → Secrets and variables → Actions)
| Secret | What |
|---|---|
| `CLAUDE_CODE_OAUTH_TOKEN` | from `claude setup-token` (Claude Pro login) |
| `TELEGRAM_BOT_TOKEN` | from @BotFather |
| `TELEGRAM_CHAT_ID` | **your** id from @userinfobot (not the bot's number) |
| `FB_PAGE_ID`, `FB_PAGE_TOKEN` | from `node scripts/facebook-token.mjs APP_ID APP_SECRET USER_TOKEN` (see below) |
| `YT_CLIENT_ID`, `YT_CLIENT_SECRET`, `YT_REFRESH_TOKEN` | optional, later — YouTube is skipped while these are missing |

Also once: **Settings → Actions → General → Workflow permissions → Read and write permissions**.

### Facebook Page token
1. developers.facebook.com → My Apps → your app → Use cases → add permissions: `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `publish_video`, `read_insights`, `pages_manage_engagement`.
2. Graph API Explorer → your app → Get User Access Token → tick those permissions → Generate → choose your Page → allow all.
3. In a Codespace: `node scripts/facebook-token.mjs <APP_ID> <APP_SECRET> <TOKEN>` → copy `FB_PAGE_ID` and `FB_PAGE_TOKEN` into secrets (this Page token does not expire).

## Daily use
Nothing to do. You get a Telegram message after every post, and one when a new batch of 20 is planned.

- **Plan now / change the idea:** Actions → **Plan next reels** → Run workflow → tick *force*. (Edit `prompts/plan.md` to change Claude's instructions.)
- **Post one now:** Actions → **Post reel** → Run workflow.
- **See / edit what will be posted:** `queue/pending/<id>/content.json` (posted in name order). Delete a folder to skip that reel; edit text to change it. Posted reels move to `queue/done/`.
- **Your own photo or voice:** put `images/0.jpg … 4.jpg` or `voice/hook.wav, toy0.wav … outro.wav` in the reel folder — existing files are used instead.
- If a post fails (for example a photo could not be downloaded), the reel stays in the queue and is tried again at the next time slot; Telegram tells you.

## Settings
| What | Where |
|---|---|
| Post times | `.github/workflows/post.yml` → `cron` (UTC) |
| Reels per batch | Plan next reels → `count` (default 20) |
| Voice / speed | `post.yml` → `REEL_VOICE` (`am_michael`, `af_heart`, `bm_george` …), `REEL_VOICE_SPEED` |
| Brand (tagline, colours, music, photo style) | `brand.json` (presets: poppy, retro, teal90, candy, sunny, arcade) |
| Claude's rules (format, length, audience) | `prompts/plan.md`, `prompts/photos.md` |

## Files
- `renderer/` — your extension's renderer, audio, MP4 writer, fonts (unchanged) + `headless.js`
- `scripts/` — pipeline steps (explained at the top of each file)
- `queue/pending/`, `queue/done/` — planned and posted reels (text only)
- `data/history.json` — every posted reel with links and results · `data/used-toys.json` · `data/analytics-summary.md`
- `docs/privacy-policy.md` — for the Google / Meta app forms

## Run on your own computer
```
bash scripts/get_models.sh && pip install -r requirements.txt && npm install && npx playwright install chromium
node scripts/images.mjs <reelDir> && python scripts/voice.py <reelDir> && node scripts/render.mjs <reelDir> && node scripts/caption.mjs <reelDir>
```

## Good to know
- Photos are free-licence (CC BY / BY-SA / CC0); credits are added to every caption automatically, as the licences require.
- The narration is an AI voice. Follow Facebook's AI-content labelling rules if they apply to your videos.
- GitHub Actions free plan (private repo): 2,000 minutes/month. Two posts a day use about 400–500 minutes; planning about 60–120 minutes per batch.
- TikTok / YouTube can be added later (YouTube code is already there; it runs when its secrets exist).
