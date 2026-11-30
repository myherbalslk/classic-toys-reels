# Check the photos of the new reels

Each reel folder below has a `content.json` with 5 toys and an automatically chosen photo per toy (`image_url`). For each folder there is one review image `cand/review.jpg` showing the 5 chosen photos side by side, labelled with the toy index (0–4) and name.

Reel folders:
{{DIRS}}

For each folder:
1. Read (look at) `<folder>/cand/review.jpg`.
2. A photo is **good** if it clearly shows that toy (classic version, recognisable, the toy is the main subject). It is **bad** if: wrong object, shows identifiable people or children's faces as the main subject, a shop shelf full of other things, a logo/drawing/diagram/patent, blurry, not family-friendly, or "(NONE)".
3. For each bad photo (toy index `i`):
   - `node scripts/images.mjs <folder> --list --only i` then `node scripts/sheet.mjs <folder> --only i`
   - look at `<folder>/cand/sheet-i.jpg` (candidates numbered 1–6) and run `node scripts/choose.mjs <folder> i <number>` for the best one.
   - If none is good: change that toy's `search_query` in content.json (simpler words) and repeat once. If still nothing good, replace the toy in content.json with a different real classic toy that follows the same rules (new name, year, country_id, country, inventor, voice_script 11–14 words, search_query, fun_fact; update `hero_toy` if needed; it must not repeat any toy in these folders or this list: {{EXCLUDE}}), delete its `image_url`, and repeat the photo steps for it.
4. Don't re-check good photos. Be quick and efficient.

Do not run git and do not edit anything outside these folders. Never stop to ask questions — nobody is there to answer; decide yourself. Finish with one line per folder: OK, or what you changed.
