// Headless version of the extension's app.js: same timeline, sound and export logic,
// no UI. Driven by scripts/render.mjs through Playwright.
//   await window.loadReel(job)   -> sets up the reel, returns { duration }
//   await window.exportReel()    -> MP4 bytes (base64), H.264 + Opus/AAC
//   window.thumbnail()           -> PNG data URL of the cover
//   window.still(t)              -> PNG data URL of one frame (for checks)

const FPS = 30;
const norm = s => (s || '').trim().toLowerCase().replace(/\s+/g, ' ');
const toU8 = d => d instanceof Uint8Array ? d : ArrayBuffer.isView(d) ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength) : new Uint8Array(d);

const DEFAULT_BRAND = Object.assign({
  tagline: '🧸 Classic Toys · Do you remember?', preset: 'poppy', photoStyle: 'polaroid', upper: true,
  voiceVol: 1, musicVol: 0.3, musicOn: true, followText: 'Follow for Part 2 ➡️', fx: true,
}, BRAND_PRESETS.poppy);

let brand, video, timeline, musicBuf = null, bitrate = 7_000_000;
const A = { images: {}, flags: {}, voices: {} };
const S = () => ({ brand, video, timeline });

async function loadFonts() {
  const faces = [
    new FontFace('QPop', 'url(fonts/Poppins-Bold.ttf)', { weight: '600 900' }),
    new FontFace('QPop', 'url(fonts/Poppins-Medium.ttf)', { weight: '100 599' }),
    new FontFace('QMont', 'url(fonts/Montserrat-Variable.ttf)', { weight: '100 900' }),
  ];
  for (const f of faces) { await f.load(); document.fonts.add(f); }
}
async function decodeUrl(u) { return decodeSound(await (await fetch(u)).arrayBuffer()); }

function speechRange(buf) {
  const d = buf.getChannelData(0), n = d.length, th = 0.02;
  let a = 0, b = n - 1;
  while (a < n && Math.abs(d[a]) < th) a++;
  while (b > a && Math.abs(d[b]) < th) b--;
  return { start: a / buf.sampleRate, end: b / buf.sampleRate };
}
function timeWords(script, a, b) {
  const words = (script || '').split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const wt = words.map(w => w.replace(/[^\p{L}\p{N}]/gu, '').length + 2 + (/[.,!?;:]$/.test(w) ? 2.5 : 0));
  const sum = wt.reduce((x, y) => x + y, 0);
  let t = a;
  return words.map((w, i) => { const d = (b - a) * wt[i] / sum; const o = { w, t0: t, t1: t + d * 0.92 }; t += d; return o; });
}
const estSpeech = s => Math.max(1, (s || '').split(/\s+/).filter(Boolean).length / 2.6);

function buildTimeline() {
  const segs = []; let t = 0;
  const add = (type, key, script, lead, tail, min, extra = {}) => {
    const buf = A.voices[key];
    const r = buf ? speechRange(buf) : null;
    const sp = r ? Math.max(0.3, r.end - r.start) : estSpeech(script);
    const dur = Math.max(min, lead + sp + tail);
    segs.push(Object.assign({ type, key, start: t, dur, voiceAt: t + lead - (r ? r.start : 0), buf, words: timeWords(script, t + lead, t + lead + sp) }, extra));
    t += dur;
  };
  const h = video.hook;
  add('hook', 'hook', h.voice_script || h.text, 0.3, 0.5, 2.8, { showSubs: !!h.voice_script && norm(h.voice_script) !== norm(h.text) });
  video.toys.forEach((ty, i) => add('toy', ty.id, ty.script, 0.5, 0.55, 3.2, { index: i }));
  const o = video.outro;
  add('outro', 'outro', o.voice_script || o.text, 0.55, 1.4, 3.2, { showSubs: !!o.voice_script && norm(o.voice_script) !== norm(o.text) });
  timeline = { segments: segs, duration: t };
}

function soundEvents() {
  const ev = [], vol = +brand.voiceVol || 1;
  timeline.segments.forEach(s => {
    if (s.type !== 'hook') ev.push({ type: 'whoosh', t: s.start });
    if (s.type === 'toy' && brand.fx !== false) {
      ev.push({ type: 'shutter', t: s.start + 0.04, vol: 0.8 });
      ev.push({ type: 'pop', t: s.start + 0.52, vol: 0.7 }, { type: 'pop', t: s.start + 0.66, vol: 0.6 });
    }
    if (s.buf) ev.push({ type: 'voice', t: Math.max(0, s.voiceAt), buffer: s.buf, vol });
  });
  if (musicBuf && brand.musicOn) ev.push({ type: 'music', t: 0, buffer: musicBuf, vol: +brand.musicVol });
  return ev;
}

// job: { content, brand?, images: [url|null per toy], voices: { hook, outro, toys: [url] }, music?, flags: { code: url } }
window.loadReel = async function (job) {
  await loadFonts();
  if (job.bitrate) bitrate = job.bitrate;
  brand = Object.assign({}, DEFAULT_BRAND, job.brand && job.brand.preset ? BRAND_PRESETS[job.brand.preset] : {}, job.brand || {});
  const j = job.content;
  const toys = j.toys.map((x, i) => {
    const id = String(x.country_id || '').toLowerCase();
    const code = COUNTRIES.some(c => c[0] === id) ? id : findCountry(x.country || '');
    return { id: 't' + i, name: x.name || '', year: x.year ? String(x.year) : '', country: code || '', countryText: code ? '' : (x.country || ''),
      countryName: code ? countryName(code) : '', inventor: x.inventor || '', script: x.voice_script || '' };
  });
  const hi = toys.findIndex(t => norm(t.name) === norm(j.hero_toy || ''));
  video = {
    title: j.title || '',
    hook: { text: j.hook?.text || '', voice_script: j.hook?.voice_script || '' },
    outro: { text: j.outro?.text || 'Which one did you have? 👇', voice_script: j.outro?.voice_script || '' },
    toys, hero: hi >= 0 ? hi : null,
    thumbText: j.thumbnail_text || '', thumbBadge: j.thumbnail_badge || '', lastBadge: j.last_badge || '', extras: {},
  };
  for (let i = 0; i < toys.length; i++) {
    const u = job.images[i];
    if (!u) continue;
    const src = brand.photoStyle === 'cutout' ? await cutoutFromDataURL(await toDataURL(u), true, 40, true) : u;
    A.images[toys[i].id] = await loadImage(src);
  }
  for (const [code, u] of Object.entries(job.flags || {})) { try { A.flags[code] = await loadImage(u); } catch {} }
  if (job.voices.hook) A.voices.hook = await decodeUrl(job.voices.hook);
  if (job.voices.outro) A.voices.outro = await decodeUrl(job.voices.outro);
  for (let i = 0; i < toys.length; i++) if (job.voices.toys?.[i]) A.voices[toys[i].id] = await decodeUrl(job.voices.toys[i]);
  musicBuf = job.music ? await decodeUrl(job.music) : null;
  buildTimeline();
  return { duration: timeline.duration, segments: timeline.segments.map(s => ({ type: s.type, start: +s.start.toFixed(2), dur: +s.dur.toFixed(2) })) };
};

async function toDataURL(u) {
  const b = await (await fetch(u)).blob();
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b); });
}
function b64(u8) {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}

window.still = function (t) {
  const c = document.getElementById('canvas');
  renderFrame(c.getContext('2d'), S(), A, t);
  return c.toDataURL('image/png');
};
window.thumbnail = function () {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  renderThumb(c.getContext('2d'), S(), A);
  return c.toDataURL('image/png');
};

window.exportReel = async function (onProgress) {
  let vcfg = null;
  for (const codec of ['avc1.640028', 'avc1.4d0028', 'avc1.42E028']) {
    const c = { codec, width: W, height: H, bitrate, framerate: FPS, avc: { format: 'avc' }, latencyMode: 'quality' };
    if ((await VideoEncoder.isConfigSupported(c)).supported) { vcfg = c; break; }
  }
  let acfg = null, akind = null;
  for (const [codec, kind] of [['mp4a.40.2', 'aac'], ['opus', 'opus']]) {
    const c = { codec, sampleRate: SR, numberOfChannels: 2, bitrate: 192000 };
    if ((await AudioEncoder.isConfigSupported(c)).supported) { acfg = c; akind = kind; break; }
  }
  if (!vcfg || !acfg) throw new Error('video/audio encoder not available');
  const dur = timeline.duration, n = Math.round(dur * FPS);

  const audio = await renderSoundtrack(dur, soundEvents(), { tickBuffer: null, whooshBuffer: null, tickVol: 0.8, whooshVol: 0.7 });
  const aS = []; let aD = null;
  const ae = new AudioEncoder({ output: (c, m) => { const b = new Uint8Array(c.byteLength); c.copyTo(b); aS.push({ data: b, duration: Math.max(1, Math.round((c.duration || 0) * SR / 1e6)) }); if (m?.decoderConfig?.description && !aD) aD = toU8(m.decoderConfig.description).slice(); }, error: e => console.error(e) });
  ae.configure(acfg);
  const L = audio.getChannelData(0), R = audio.numberOfChannels > 1 ? audio.getChannelData(1) : L;
  for (let i = 0; i < audio.length; i += 1024) {
    const k = Math.min(1024, audio.length - i), d = new Float32Array(k * 2);
    d.set(L.subarray(i, i + k), 0); d.set(R.subarray(i, i + k), k);
    const ad = new AudioData({ format: 'f32-planar', sampleRate: SR, numberOfChannels: 2, numberOfFrames: k, timestamp: Math.round(i * 1e6 / SR), data: d });
    ae.encode(ad); ad.close();
  }
  await ae.flush(); ae.close();
  aS.forEach(s => { if (s.duration < 2) s.duration = akind === 'aac' ? 1024 : 960; });

  const off = document.createElement('canvas'); off.width = W; off.height = H; const octx = off.getContext('2d');
  const vS = []; let vD = null, err = null;
  const ve = new VideoEncoder({ output: (c, m) => { const b = new Uint8Array(c.byteLength); c.copyTo(b); vS.push({ data: b, ts: c.timestamp, key: c.type === 'key' }); if (m?.decoderConfig?.description && !vD) vD = toU8(m.decoderConfig.description).slice(); }, error: e => (err = e) });
  ve.configure(vcfg);
  for (let i = 0; i < n; i++) {
    if (err) throw err;
    renderFrame(octx, S(), A, i / FPS);
    const vf = new VideoFrame(off, { timestamp: Math.round(i * 1e6 / FPS), duration: Math.round(1e6 / FPS) });
    ve.encode(vf, { keyFrame: i % 60 === 0 }); vf.close();
    while (ve.encodeQueueSize > 6) await new Promise(r => setTimeout(r, 2));
    if (i % 90 === 0 && window.reportProgress) window.reportProgress(Math.round(i / n * 100));
  }
  await ve.flush(); ve.close();
  if (err) throw err;
  const vts = FPS * 1000;
  vS.forEach((s, i) => { s.duration = 1000; const c = Math.round((s.ts - i * 1e6 / FPS) * vts / 1e6); if (c) s.cts = c; });
  const parts = buildMP4([
    { kind: 'video', id: 1, timescale: vts, width: W, height: H, description: vD, samples: vS },
    { kind: 'audio', id: 2, codec: akind, timescale: SR, sampleRate: SR, channels: 2, bitrate: 192000, description: aD || (akind === 'aac' ? new Uint8Array([0x11, 0x90]) : null), samples: aS },
  ]);
  const u8 = new Uint8Array(await new Blob(parts).arrayBuffer());
  return { b64: b64(u8), audio: akind, frames: vS.length, duration: dur };
};
