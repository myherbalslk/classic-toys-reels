// Classic Toys reel renderer (1080 x 1920). Timing comes from the voices (see buildTimeline in app.js).

const W = 1080, H = 1920;
const FONT = '"QPop", "Segoe UI", Arial, sans-serif';
const FONT_SUB = '"QMont", "QPop", "Segoe UI", Arial, sans-serif';
const EMOJI = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';

const BRAND_PRESETS = {
  poppy:  { name: 'Pop Retro', bg1: '#FFE7C2', bg2: '#FFAE6B', accent: '#E63946', text: '#2A1A12', dark: false },
  retro:  { name: 'Retro Cream', bg1: '#FFF4E0', bg2: '#F9D3A0', accent: '#EF6C3A', text: '#2B1B12', dark: false },
  teal90: { name: '90s Teal',    bg1: '#E6FAF6', bg2: '#A6E6DB', accent: '#FF4F9A', text: '#0F2E2A', dark: false },
  candy:  { name: 'Candy Pink',  bg1: '#FFF0F5', bg2: '#F7C3D4', accent: '#7C3AED', text: '#2A1033', dark: false },
  sunny:  { name: 'Sunny Yellow', bg1: '#FFFBE6', bg2: '#FFE08A', accent: '#E8452C', text: '#2B2210', dark: false },
  arcade: { name: 'Arcade Night', bg1: '#24164A', bg2: '#0C0824', accent: '#FFD23F', text: '#FFFFFF', dark: true },
};

const ease = x => 1 - Math.pow(1 - x, 3);
const easeBack = x => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const clamp01 = x => Math.max(0, Math.min(1, x));
const rand = s => { const x = Math.sin(s * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function fit(ctx, text, weight, size, maxW, family = FONT) {
  let s = size;
  do { ctx.font = `${weight} ${s}px ${family}`; s -= 2; } while (ctx.measureText(text).width > maxW && s > 18);
  return s + 2;
}
function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

// film grain made once, moved every frame (vintage feel, cheap to draw)
let GRAIN = null;
function grain() {
  if (GRAIN) return GRAIN;
  const c = document.createElement('canvas'); c.width = 360; c.height = 640;
  const x = c.getContext('2d'); const d = x.createImageData(360, 640);
  for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 22; }
  x.putImageData(d, 0, 0);
  return (GRAIN = c);
}

function drawBackground(ctx, B, t) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, B.bg1); g.addColorStop(1, B.bg2);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // slowly turning sunburst (nostalgic, keeps a little motion)
  ctx.save();
  ctx.translate(W / 2, H * 0.4); ctx.rotate(t * 0.05);
  ctx.fillStyle = B.dark ? 'rgba(255,255,255,0.035)' : hexA(B.accent, 0.06);
  for (let i = 0; i < 18; i++) {
    ctx.beginPath(); ctx.moveTo(0, 0);
    const a = i * Math.PI * 2 / 18;
    ctx.arc(0, 0, 1700, a, a + Math.PI / 18); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // dot pattern
  ctx.fillStyle = B.dark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.035)';
  for (let y = 40; y < H; y += 60) for (let x = (y / 60 % 2) * 30 + 20; x < W; x += 60) { ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill(); }
  // grain + vignette
  const gr = grain();
  ctx.save(); ctx.globalAlpha = 0.5;
  const ox = Math.floor(rand(Math.floor(t * 12)) * 90), oy = Math.floor(rand(Math.floor(t * 12) + 3) * 160);
  ctx.drawImage(gr, -ox, -oy, W + 360, H + 640);
  ctx.restore();
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.8);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, B.dark ? 'rgba(0,0,0,0.45)' : 'rgba(60,30,10,0.16)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
}

function drawTagline(ctx, B, text) {
  if (!text) return;
  const y = 150;
  const s = fit(ctx, text, 800, 44, 880);
  ctx.font = `800 ${s}px ${FONT}`;
  const w = ctx.measureText(text).width + 64, h = 78;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.15)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 5;
  rr(ctx, W / 2 - w / 2, y - h / 2, w, h, 39); ctx.fillStyle = B.accent; ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, W / 2, y + 2);
}

function drawProgress(ctx, B, k, n, p) {
  const total = Math.min(620, 70 * n), gap = 10, segW = (total - gap * (n - 1)) / n, h = 10, y = 232;
  let x = W / 2 - total / 2;
  for (let i = 0; i < n; i++) {
    rr(ctx, x, y, segW, h, 5); ctx.fillStyle = B.dark ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.12)'; ctx.fill();
    const f = i < k ? 1 : i === k ? p : 0;
    if (f > 0) { ctx.save(); rr(ctx, x, y, segW, h, 5); ctx.clip(); ctx.fillStyle = B.accent; ctx.fillRect(x, y, segW * f, h); ctx.restore(); }
    x += segW + gap;
  }
}

// photo as a polaroid (or a cut-out with shadow). Portrait photos get a taller picture area.
function drawPhoto(ctx, img, cx, cy, box, rot, scale, style, caption, B, alpha = 1, opts = {}) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, cy); ctx.rotate(rot); ctx.scale(scale, scale);
  if (style === 'cutout' && img) {
    const s = Math.min(box / img.width, box * 1.2 / img.height);
    const w = img.width * s, h = img.height * s;
    ctx.shadowColor = 'rgba(40,20,0,0.25)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 22;
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
    ctx.shadowColor = 'transparent';
    if (opts.number) drawNumber(ctx, -w / 2 + 10, -h / 2 + 10, box * 0.14, opts.number, B);
    ctx.restore();
    return;
  }
  const portrait = img && img.height / img.width > 1.1;
  const pad = box * 0.045, bottom = caption ? box * 0.16 : box * 0.09;
  const iw = box - pad * 2, ih = portrait ? iw * 1.25 : iw;
  const pw = box, ph = ih + pad + bottom;
  ctx.shadowColor = 'rgba(30,15,0,0.32)'; ctx.shadowBlur = 44; ctx.shadowOffsetY = 22;
  ctx.fillStyle = '#FFFEF9'; ctx.fillRect(-pw / 2, -ph / 2, pw, ph);
  ctx.shadowColor = 'transparent';
  const ix = -pw / 2 + pad, iy = -ph / 2 + pad;
  ctx.fillStyle = '#EDE6DA'; ctx.fillRect(ix, iy, iw, ih);
  if (img) {
    const s = Math.max(iw / img.width, ih / img.height);
    const dw = img.width * s, dh = img.height * s;
    ctx.save(); ctx.beginPath(); ctx.rect(ix, iy, iw, ih); ctx.clip();
    ctx.drawImage(img, ix + (iw - dw) / 2, iy + (ih - dh) / 2, dw, dh);
    ctx.fillStyle = 'rgba(255,180,90,0.07)'; ctx.fillRect(ix, iy, iw, ih);
    ctx.restore();
  } else {
    ctx.fillStyle = '#B9AE9C'; ctx.font = `600 ${box * 0.06}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('photo', 0, iy + ih / 2);
  }
  if (caption) {
    ctx.fillStyle = '#5A4A3A'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    fit(ctx, caption, 600, box * 0.07, pw - pad * 2);
    ctx.fillText(caption, 0, iy + ih + bottom / 2 + pad * 0.1);
  }
  // a strip of tape on top (scrapbook feel)
  if (opts.tape !== false) {
    ctx.save();
    ctx.translate(0, -ph / 2 + 4); ctx.rotate(-0.05);
    ctx.fillStyle = 'rgba(255,240,190,0.78)';
    ctx.fillRect(-box * 0.14, -box * 0.035, box * 0.28, box * 0.07);
    ctx.restore();
  }
  if (opts.number) drawNumber(ctx, -pw / 2 + box * 0.02, -ph / 2 + box * 0.02, box * 0.15, opts.number, B);
  ctx.restore();
}

// round "#3" sticker
function drawNumber(ctx, x, y, r, n, B) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(-0.18);
  ctx.shadowColor = 'rgba(0,0,0,0.25)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 6;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fillStyle = B.accent; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = r * 0.12; ctx.strokeStyle = '#FFFFFF'; ctx.stroke();
  ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `800 ${r * 1.05}px ${FONT}`;
  ctx.fillText('#' + n, 0, r * 0.06);
  ctx.restore();
}

// starburst badge (e.g. "30 YEARS!")
function drawBurstBadge(ctx, x, y, r, text, B, rot = 0.2) {
  if (!text) return;
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot);
  ctx.shadowColor = 'rgba(0,0,0,0.25)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 8;
  ctx.beginPath();
  for (let i = 0; i < 32; i++) { const a = i * Math.PI / 16, rr2 = i % 2 ? r * 0.82 : r; ctx.lineTo(Math.cos(a) * rr2, Math.sin(a) * rr2); }
  ctx.closePath(); ctx.fillStyle = '#FFD23F'; ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 6; ctx.strokeStyle = B.accent; ctx.stroke();
  ctx.fillStyle = B.accent; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const words = text.toUpperCase().split(' ');
  const lines = words.length > 1 ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')] : words;
  const fs = fit(ctx, lines.reduce((a, b) => a.length > b.length ? a : b), 800, r * 0.5, r * 1.35);
  ctx.font = `800 ${fs}px ${FONT}`;
  lines.forEach((ln, i) => ctx.fillText(ln, 0, (i - (lines.length - 1) / 2) * fs * 1.02 + fs * 0.05));
  ctx.restore();
}

function drawChip(ctx, x, y, h, flagImg, text, B, alpha, slide) {
  if (alpha <= 0) return 0;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(0, (1 - slide) * 40);
  ctx.font = `700 ${h * 0.46}px ${FONT}`;
  const fw = flagImg ? h * 0.62 * (flagImg.width / flagImg.height) : 0;
  const tw = ctx.measureText(text).width;
  const w = 36 + (flagImg ? fw + 14 : 0) + tw;
  rr(ctx, x, y - h / 2, w, h, h / 2);
  ctx.fillStyle = B.dark ? 'rgba(255,255,255,0.12)' : '#FFFFFF'; ctx.fill();
  ctx.strokeStyle = hexA(B.accent, 0.5); ctx.lineWidth = 3; ctx.stroke();
  let tx = x + 18;
  if (flagImg) {
    const fh = h * 0.62;
    ctx.save(); rr(ctx, tx, y - fh / 2, fw, fh, 6); ctx.clip(); ctx.drawImage(flagImg, tx, y - fh / 2, fw, fh); ctx.restore();
    tx += fw + 14;
  }
  ctx.fillStyle = B.text; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(text, tx, y + 2);
  ctx.restore();
  return w;
}

// word-by-word karaoke subtitles. words: [{w, t0, t1}] in absolute time
function drawSubtitles(ctx, B, words, t, y, upper) {
  if (!words || !words.length) return;
  // group into short captions (max 4 words / 22 chars, break after punctuation)
  if (!words._chunks) {
    const chunks = []; let cur = [];
    words.forEach((w, i) => {
      cur.push(w);
      const len = cur.map(x => x.w).join(' ').length;
      if (cur.length >= 4 || len >= 22 || /[.,!?;:]$/.test(w.w) || i === words.length - 1) { chunks.push(cur); cur = []; }
    });
    // never leave a single word alone if it fits with its neighbour
    for (let i = chunks.length - 1; i >= 0; i--) {
      if (chunks[i].length !== 1) continue;
      const j = i > 0 ? i - 1 : i + 1;
      if (!chunks[j]) continue;
      const merged = i > 0 ? chunks[j].concat(chunks[i]) : chunks[i].concat(chunks[j]);
      if (merged.length <= 5 && merged.map(x => x.w).join(' ').length <= 28) { chunks.splice(Math.min(i, j), 2, merged); }
    }
    words._chunks = chunks;
  }
  const chunk = words._chunks.find(c => t >= c[0].t0 - 0.05 && t <= c[c.length - 1].t1 + 0.12);
  if (!chunk) return;
  const size = 74;
  ctx.font = `900 ${size}px ${FONT_SUB}`;
  const txt = w => upper ? w.w.toUpperCase() : w.w;
  const space = ctx.measureText(' ').width * 1.7;   // extra room so the bigger active word never touches its neighbours
  const widths = chunk.map(w => ctx.measureText(txt(w)).width);
  const total = widths.reduce((a, b) => a + b, 0) + space * (chunk.length - 1);
  const scaleAll = Math.min(1, 940 / total);
  const age = t - chunk[0].t0;
  const pop = 0.85 + 0.15 * easeBack(clamp01(age / 0.18));
  ctx.save();
  ctx.translate(W / 2, y); ctx.scale(scaleAll * pop, scaleAll * pop);
  let x = -total / 2;
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  chunk.forEach((w, i) => {
    const active = t >= w.t0 && t < w.t1 + 0.02;
    const spoken = t >= w.t0;
    const sc = active ? 1.08 : 1;
    ctx.save();
    ctx.translate(x + widths[i] / 2, 0); ctx.scale(sc, sc);
    ctx.lineWidth = 16; ctx.strokeStyle = 'rgba(20,10,5,0.92)';
    ctx.strokeText(txt(w), -widths[i] / 2, 0);
    ctx.fillStyle = active ? '#FFD23F' : spoken ? '#FFFFFF' : 'rgba(255,255,255,0.75)';
    if (active && B.accent && !B.dark) ctx.fillStyle = '#FFD23F';
    ctx.fillText(txt(w), -widths[i] / 2, 0);
    ctx.restore();
    x += widths[i] + space;
  });
  ctx.restore();
}

function drawFlash(ctx, a) { if (a > 0) { ctx.fillStyle = `rgba(255,255,255,${a})`; ctx.fillRect(0, 0, W, H); } }

// ---------- segments ----------
function heroIndex(S) {
  const toys = S.video.toys;
  if (S.video.hero != null && toys[S.video.hero]) return S.video.hero;
  const hook = ((S.video.hook && (S.video.hook.text + ' ' + S.video.hook.voice_script)) || '').toLowerCase();
  const i = toys.findIndex(t => t.name && hook.includes(t.name.toLowerCase()));
  return i >= 0 ? i : Math.max(0, toys.length - 1);
}

function bigText(ctx, B, text, y, maxSize, maxW, lt, delay = 0) {
  // big outlined headline, up to 2 lines, words pop in (already visible on frame 1)
  const upper = text;
  ctx.font = `800 ${maxSize}px ${FONT}`;
  const words = upper.split(/\s+/);
  const lines = []; let cur = '';
  for (const w of words) { const t2 = cur ? cur + ' ' + w : w; if (ctx.measureText(t2).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t2; }
  if (cur) lines.push(cur);
  const size = Math.min(maxSize, ...lines.map(l => maxSize * maxW / Math.max(maxW, ctx.measureText(l).width)));
  ctx.font = `800 ${size}px ${FONT}`;
  let wi = 0;
  lines.forEach((ln, li) => {
    const lw = ctx.measureText(ln).width;
    let x = W / 2 - lw / 2;
    const yy = y + (li - (lines.length - 1) / 2) * size * 1.12;
    ln.split(' ').forEach(w => {
      const ww = ctx.measureText(w).width;
      const p = clamp01((lt - delay - wi * 0.06) / 0.22);
      const sc = 0.88 + 0.12 * easeBack(p);   // visible from the first frame, then a small pop
      ctx.save();
      ctx.translate(x + ww / 2, yy); ctx.scale(sc, sc);
      ctx.lineJoin = 'round'; ctx.lineWidth = size * 0.2; ctx.strokeStyle = B.dark ? 'rgba(0,0,0,0.7)' : '#FFFFFF';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.strokeText(w, 0, 0);
      ctx.fillStyle = (wi % 3 === 2 || /\d/.test(w)) ? B.accent : B.text;
      ctx.fillText(w, 0, 0);
      ctx.restore();
      x += ww + ctx.measureText(' ').width; wi++;
    });
  });
}

function drawHook(ctx, S, seg, t, A) {
  const lt = t - seg.start;
  const B = S.brand;
  const toys = S.video.toys;
  const hero = heroIndex(S);
  const others = toys.map((ty, i) => i).filter(i => i !== hero).slice(0, 6);
  const style = B.photoStyle === 'cutout' ? 'polaroid' : B.photoStyle;
  // small photos around (all visible on frame 1, gentle float)
  const spots = [[-330, -330, -0.2], [330, -320, 0.18], [-360, 120, 0.15], [360, 140, -0.16], [-250, -520, 0.08], [260, -520, -0.1]];
  others.forEach((ti, k) => {
    const [dx, dy, r] = spots[k];
    const p = clamp01((lt - 0.05 * k) / 0.35);
    drawPhoto(ctx, A.images[toys[ti].id] || null, W / 2 + dx, 760 + dy + Math.sin(lt * 1.5 + k) * 7, 330, r + Math.sin(lt + k) * 0.02, 0.92 + 0.08 * easeBack(p), style, '', B, 1, { tape: false });
  });
  // the hero toy, big in the middle
  const hp = clamp01(lt / 0.4);
  drawPhoto(ctx, A.images[toys[hero]?.id] || null, W / 2, 760 + Math.sin(lt * 1.3) * 6, 560, -0.04 + Math.sin(lt * 0.9) * 0.015, (0.94 + 0.06 * easeBack(hp)) * (1 + 0.03 * clamp01(lt / seg.dur)), style, '', B, 1);
  if (S.video.thumbBadge) drawBurstBadge(ctx, W / 2 + 270, 520 + Math.sin(lt * 3) * 4, 115, S.video.thumbBadge, B, 0.2 + Math.sin(lt * 2) * 0.03);
  const text = (S.video.hook && S.video.hook.text) || '';
  if (text) bigText(ctx, B, S.brand.upper ? text.toUpperCase() : text, 1300, 100, 960, lt);
  if (seg.showSubs) drawSubtitles(ctx, B, seg.words, t, 1585, S.brand.upper);
}

// toy segment. "out" = 0..1 while this toy slides away at the start of the next one
function drawToyLayer(ctx, S, seg, t, A, out = 0) {
  const lt = t - seg.start;
  const B = S.brand, toy = S.video.toys[seg.index];
  const img = A.images[toy.id];
  const enter = clamp01(lt / 0.42);
  const kb = 1 + 0.05 * clamp01(lt / seg.dur);
  const baseRot = seg.index % 2 ? 0.035 : -0.035;
  const rot = baseRot * (1 - 0.4 * ease(enter)) + Math.sin(lt * 1.2) * 0.006 - out * 0.25;
  const fx = W / 2 + (1 - ease(enter)) * 1000 - ease(out) * 1150;
  const fy = 730 + Math.sin(lt * 1.5) * 6;
  drawPhoto(ctx, img, fx, fy, 740, rot, (0.86 + 0.14 * easeBack(enter)) * kb, B.photoStyle, '', B, 1, { number: seg.index + 1 });
  const textA = 1 - clamp01(out * 3);
  if (textA <= 0) return;
  ctx.save(); ctx.globalAlpha = textA;
  const pn = clamp01((lt - 0.25) / 0.3);
  if (pn > 0 && toy.name) {
    ctx.save();
    const y = 1290;
    ctx.translate(W / 2, y); const sc = 0.55 + 0.45 * easeBack(pn); ctx.scale(sc, sc); ctx.globalAlpha *= Math.min(1, pn * 2);
    const s = fit(ctx, toy.name, 800, 108, 980);
    ctx.font = `800 ${s}px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.lineWidth = s * 0.18; ctx.strokeStyle = B.dark ? 'rgba(0,0,0,0.6)' : '#FFFFFF';
    ctx.strokeText(toy.name, 0, 0);
    ctx.fillStyle = B.text; ctx.fillText(toy.name, 0, 0);
    ctx.restore();
  }
  const chips = [];
  if (toy.country) chips.push({ flag: A.flags[toy.country], text: toy.countryName || toy.country.toUpperCase() });
  if (toy.year) chips.push({ flag: null, text: `📅 ${toy.year}` });
  const h = 96, y = 1410;
  ctx.font = `700 ${h * 0.46}px ${FONT}`;
  const widths = chips.map(c => 36 + (c.flag ? h * 0.62 * (c.flag.width / c.flag.height) + 14 : 0) + ctx.measureText(c.text).width);
  const total = widths.reduce((a, b) => a + b, 0) + 20 * Math.max(0, chips.length - 1);
  let x = W / 2 - total / 2;
  chips.forEach((c, i) => {
    const p = clamp01((lt - 0.5 - i * 0.14) / 0.28);
    drawChip(ctx, x, y, h, c.flag, c.text, B, p, easeBack(p));
    x += widths[i] + 20;
  });
  ctx.restore();
}

function drawToy(ctx, S, seg, t, A) {
  const lt = t - seg.start;
  // previous toy slides out to the left while this one comes in: no empty frames
  const prev = S.timeline.segments.find(s => s.type === 'toy' && s.index === seg.index - 1);
  if (prev && lt < 0.45) drawToyLayer(ctx, S, prev, t, A, clamp01(lt / 0.45));
  drawToyLayer(ctx, S, seg, t, A, 0);
  drawSubtitles(ctx, S.brand, seg.words, t, 1585, S.brand.upper);
  if (seg.index === S.video.toys.length - 1 && S.video.toys.length > 2) {
    const a = clamp01((lt - 0.6) / 0.3) * (1 - clamp01((lt - 3.2) / 0.4));
    if (a > 0) drawBurstBadge(ctx, W / 2 + 330, 400 + Math.sin(lt * 4) * 5, 100, S.video.lastBadge || 'LAST ONE!', S.brand, 0.18);
  }
  drawFlash(ctx, lt < 0.1 ? 0.3 * (1 - lt / 0.1) : 0);
}

function drawOutro(ctx, S, seg, t, A) {
  const lt = t - seg.start;
  const B = S.brand;
  // last toy slides away first
  const prev = S.timeline.segments.find(s => s.type === 'toy' && s.index === S.video.toys.length - 1);
  if (prev && lt < 0.45) drawToyLayer(ctx, S, prev, t, A, clamp01(lt / 0.45));
  const imgs = S.video.toys.map(ty => A.images[ty.id]);
  const n = imgs.length, cols = n <= 4 ? 2 : 3, size = cols === 2 ? 330 : 260;
  const rows = Math.ceil(n / cols);
  imgs.forEach((im, i) => {
    const p = clamp01((lt + 0.12 - i * 0.05) / 0.3);   // grid is already appearing on the first frame
    if (p <= 0) return;
    const r = Math.floor(i / cols), c = i % cols;
    const inRow = Math.min(cols, n - r * cols);
    const x = W / 2 + (c - (inRow - 1) / 2) * (size + 40);
    const y = 700 + (r - (rows - 1) / 2) * (size + 100) + Math.sin(lt * 1.5 + i) * 5;
    drawPhoto(ctx, im, x, y, size, (rand(i + 7) - 0.5) * 0.18, 0.6 + 0.4 * easeBack(p), B.photoStyle === 'cutout' ? 'polaroid' : B.photoStyle, '', B, Math.min(1, p * 2), { number: i + 1, tape: false });
  });
  const text = (S.video.outro && S.video.outro.text) || 'Which one did you have? 👇';
  const p = clamp01((lt - 0.2) / 0.3);
  if (p > 0) {
    ctx.save();
    const y = 1330, pulse = 1 + 0.03 * Math.sin(lt * 5);
    ctx.translate(W / 2, y); ctx.scale((0.6 + 0.4 * easeBack(p)) * pulse, (0.6 + 0.4 * easeBack(p)) * pulse);
    const s = fit(ctx, text, 800, 72, 880);
    ctx.font = `800 ${s}px ${FONT}`;
    const w = ctx.measureText(text).width + 80, h = 124;
    rr(ctx, -w / 2, -h / 2, w, h, 62); ctx.fillStyle = B.accent; ctx.fill();
    ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 3);
    ctx.restore();
  }
  const follow = S.brand.followText;
  const pf = clamp01((lt - 0.9) / 0.35);
  if (follow && pf > 0) {
    ctx.save(); ctx.globalAlpha = pf;
    const s = fit(ctx, follow, 700, 48, 860);
    ctx.font = `700 ${s}px ${FONT}`; ctx.fillStyle = B.text; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(follow, W / 2, 1450 + (1 - ease(pf)) * 20);
    ctx.restore();
  }
  if (seg.showSubs) drawSubtitles(ctx, B, seg.words, t, 1585, S.brand.upper);
}

// S = { brand, video, timeline: { segments, duration } }, A = { images, flags }
function renderFrame(ctx, S, A, t) {
  const B = S.brand;
  drawBackground(ctx, B, t);
  drawTagline(ctx, B, B.tagline);
  const segs = S.timeline.segments;
  if (!segs.length) return;
  t = Math.max(0, Math.min(t, S.timeline.duration - 1e-4));
  const seg = segs.find(s => t >= s.start && t < s.start + s.dur) || segs[segs.length - 1];
  const toyCount = S.video.toys.length;
  if (seg.type === 'toy') drawProgress(ctx, B, seg.index, toyCount, clamp01((t - seg.start) / seg.dur));
  if (seg.type === 'hook') drawHook(ctx, S, seg, t, A);
  else if (seg.type === 'toy') drawToy(ctx, S, seg, t, A);
  else drawOutro(ctx, S, seg, t, A);
}

// ---------- thumbnail / cover (1080 x 1920) ----------
function renderThumb(ctx, S, A) {
  const B = Object.assign({}, S.brand);
  // brighter background for the cover
  const g = ctx.createRadialGradient(W / 2, H * 0.42, 100, W / 2, H * 0.42, H * 0.75);
  g.addColorStop(0, B.dark ? '#3A2A6A' : '#FFF6E2'); g.addColorStop(1, B.bg2);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.translate(W / 2, H * 0.42);
  ctx.fillStyle = B.dark ? 'rgba(255,255,255,0.05)' : hexA(B.accent, 0.10);
  for (let i = 0; i < 20; i++) { ctx.beginPath(); ctx.moveTo(0, 0); const a = i * Math.PI / 10; ctx.arc(0, 0, 1800, a, a + Math.PI / 20); ctx.closePath(); ctx.fill(); }
  ctx.restore();
  const toys = S.video.toys, hero = heroIndex(S);
  const others = toys.map((t, i) => i).filter(i => i !== hero).slice(0, 6);
  const spots = [[-340, -260, -0.22], [340, -250, 0.2], [-370, 230, 0.16], [370, 250, -0.18], [-230, 560, 0.1], [240, 570, -0.12]];
  others.forEach((ti, k) => { const [dx, dy, r] = spots[k]; drawPhoto(ctx, A.images[toys[ti].id] || null, W / 2 + dx, 800 + dy, 360, r, 1, 'polaroid', '', B, 1, { tape: false }); });
  drawPhoto(ctx, A.images[toys[hero]?.id] || null, W / 2, 820, 600, -0.05, 1, 'polaroid', '', B, 1);
  // red circle + arrow on the hero (classic eye-catch)
  ctx.save();
  ctx.strokeStyle = '#E8202A'; ctx.lineWidth = 16; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.ellipse(W / 2, 800, 340, 380, -0.05, 0.15, Math.PI * 2 - 0.1); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(900, 1290); ctx.quadraticCurveTo(920, 1150, 800, 1090); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(800, 1090); ctx.lineTo(850, 1085); ctx.moveTo(800, 1090); ctx.lineTo(825, 1135); ctx.stroke();
  ctx.restore();
  if (S.video.thumbBadge) drawBurstBadge(ctx, W / 2 + 300, 470, 140, S.video.thumbBadge, B, 0.22);
  // headline at the top
  const head = (S.video.thumbText || (S.video.hook && S.video.hook.text) || 'DO YOU REMEMBER?').toUpperCase();
  bigText(ctx, B, head, 230, 120, 980, 99);
  // bottom line
  const sub = B.tagline || '';
  if (sub) {
    const s = fit(ctx, sub, 800, 56, 900);
    ctx.font = `800 ${s}px ${FONT}`;
    const w = ctx.measureText(sub).width + 70, hgt = 104;
    rr(ctx, W / 2 - w / 2, 1560 - hgt / 2, w, hgt, 52); ctx.fillStyle = B.accent; ctx.fill();
    ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(sub, W / 2, 1563);
  }
}
