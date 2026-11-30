# Check the photos of the new reels

Each reel folder has a `content.json` with 5 toys and an automatically chosen photo per toy (`image_url`). The chosen photos of all reels are shown in a few review images (4 reels per image). Each row starts with the reel folder name on a yellow strip, then 5 photos labelled with the toy index (0–4) and name.

Review images:
{{GRIDS}}

Reel folders are in `queue/pending/`.

1. Read (look at) every review image above. Note every **bad** photo as (folder, toy index). A photo is **good** if it clearly shows that toy (classic version, recognisable, the toy is the main subject). It is **bad** if: wrong object, identifiable people or children's faces as the main subject, a shop shelf full of other things, a logo/drawing/diagram/patent, blurry, not family-friendly, or "(NONE)". Be practical: an ordinary but correct photo is good.
2. For each bad photo (folder `F`, toy index `i`) — the candidates are already searched, do **not** search again first:
   - `node scripts/sheet.mjs F --only i`, then look at `F/cand/sheet-i.jpg` (candidates numbered 1–6) and run `node scripts/choose.mjs F i <number>` for the best one.
   - Only if none of the 6 is good: change that toy's `search_query` in `F/content.json` (simpler words), run `node scripts/images.mjs F --list --only i`, then the sheet step again — once. If still nothing good, replace the toy in content.json with a different real classic toy that follows the same rules (new name, year, country_id, country, inventor, voice_script 11–14 words, search_query, fun_fact; update `hero_toy` if needed; it must not repeat any toy in these folders or this list: {{EXCLUDE}}), delete its `image_url`, and do the search + sheet + choose steps for it.
3. Don't re-check good photos. Be quick: few steps, no long explanations.

Do not run git and do not edit anything outside these folders. Never stop to ask questions — nobody is there to answer; decide yourself. Finish with one short line per changed photo, or "all OK".
