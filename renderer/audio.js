// Sound effects: built-in synthesized tick + whoosh, or user-uploaded files.
// The whole soundtrack is rendered offline into one AudioBuffer so timing is exact.

const SR = 48000;

function synthTick(ctx, t, vol) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(1900, t);
  o.frequency.exponentialRampToValueAtTime(1300, t + 0.07);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(1.0 * vol, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
  o.connect(g).connect(ctx.destination);
  o.start(t); o.stop(t + 0.1);
  // tiny click layer for a crisp electronic attack
  const o2 = ctx.createOscillator();
  const g2 = ctx.createGain();
  o2.type = 'square';
  o2.frequency.setValueAtTime(3800, t);
  g2.gain.setValueAtTime(0.18 * vol, t);
  g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.015);
  o2.connect(g2).connect(ctx.destination);
  o2.start(t); o2.stop(t + 0.02);
  // low "body" so the tick is felt on phone speakers too
  const o3 = ctx.createOscillator(), g3 = ctx.createGain();
  o3.type = 'triangle'; o3.frequency.setValueAtTime(820, t);
  g3.gain.setValueAtTime(0.0001, t);
  g3.gain.exponentialRampToValueAtTime(0.55 * vol, t + 0.003);
  g3.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
  o3.connect(g3).connect(ctx.destination);
  o3.start(t); o3.stop(t + 0.08);
}

function synthWhoosh(ctx, t, vol) {
  const dur = 0.45;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 1.2;
  bp.frequency.setValueAtTime(350, t);
  bp.frequency.exponentialRampToValueAtTime(2800, t + dur * 0.45);
  bp.frequency.exponentialRampToValueAtTime(700, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.9 * vol, t + dur * 0.4);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(bp).connect(g).connect(ctx.destination);
  src.start(t); src.stop(t + dur);
}

// soft bell "ding" when the answer appears (a small reward sound)
function synthDing(ctx, t, vol) {
  [[1318.5, 0], [1975.5, 0.07]].forEach(([f, d]) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(f, t + d);
    g.gain.setValueAtTime(0.0001, t + d);
    g.gain.exponentialRampToValueAtTime(0.45 * vol, t + d + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.55);
    o.connect(g).connect(ctx.destination);
    o.start(t + d); o.stop(t + d + 0.6);
  });
}

// camera shutter: short noise click + mechanical clack
function synthShutter(ctx, t, vol) {
  const len = Math.floor(ctx.sampleRate * 0.12);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2400; bp.Q.value = 0.9;
  const g = ctx.createGain(); g.gain.value = 0.55 * vol;
  src.connect(bp).connect(g).connect(ctx.destination); src.start(t);
  const src2 = ctx.createBufferSource(); src2.buffer = buf;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
  const g2 = ctx.createGain(); g2.gain.value = 0.45 * vol;
  src2.connect(lp).connect(g2).connect(ctx.destination); src2.start(t + 0.06);
}
// soft "pop" for chips / badges
function synthPop(ctx, t, vol) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(720, t); o.frequency.exponentialRampToValueAtTime(240, t + 0.08);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35 * vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.12);
}

function playBuffer(ctx, buffer, t, vol) {
  const s = ctx.createBufferSource();
  const g = ctx.createGain();
  s.buffer = buffer;
  g.gain.value = vol;
  s.connect(g).connect(ctx.destination);
  s.start(t);
}

// Decode an uploaded sound file (ArrayBuffer) once, for reuse.
async function decodeSound(arrayBuffer) {
  const ctx = new OfflineAudioContext(2, SR, SR);
  return await ctx.decodeAudioData(arrayBuffer.slice(0));
}

// Build the full soundtrack. events: [{type:'tick'|'whoosh', t:seconds}]
// background music: loops, fades in/out, and gets quieter while a voice speaks
function addMusic(ctx, e, duration, voiceEvents) {
  const src = ctx.createBufferSource();
  src.buffer = e.buffer; src.loop = true;
  const g = ctx.createGain();
  const v = e.vol, low = v * 0.4, end = duration;
  // merge voice intervals
  const iv = voiceEvents.map(x => [x.t, x.t + x.buffer.duration]).sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const [a, b] of iv) {
    if (merged.length && a <= merged[merged.length - 1][1] + 0.5) merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], b);
    else merged.push([a, b]);
  }
  g.gain.setValueAtTime(0, 0);
  g.gain.linearRampToValueAtTime(v, 0.8);
  let last = 0.8;
  for (const [a, b] of merged) {
    const s1 = Math.max(last, a - 0.15), s2 = Math.max(s1 + 0.01, a), s3 = Math.max(s2 + 0.01, b), s4 = s3 + 0.3;
    if (s4 > end - 1.6) break;
    g.gain.setValueAtTime(v, s1); g.gain.linearRampToValueAtTime(low, s2);
    g.gain.setValueAtTime(low, s3); g.gain.linearRampToValueAtTime(v, s4);
    last = s4;
  }
  g.gain.setValueAtTime(v, Math.max(last, end - 1.5));
  g.gain.linearRampToValueAtTime(0, end);
  src.connect(g).connect(ctx.destination);
  src.start(0); src.stop(end);
}

async function renderSoundtrack(duration, events, opts) {
  const ctx = new OfflineAudioContext(2, Math.ceil(SR * duration), SR);
  const voices = events.filter(e => e.type === 'voice' && e.buffer);
  for (const e of events) {
    if (e.type === 'music' && e.buffer) { addMusic(ctx, e, duration - 0.3, voices); continue; }
    if (e.type === 'tick') {
      if (opts.tickBuffer) playBuffer(ctx, opts.tickBuffer, e.t, opts.tickVol);
      else synthTick(ctx, e.t, opts.tickVol);
    } else if (e.type === 'whoosh') {
      if (opts.whooshBuffer) playBuffer(ctx, opts.whooshBuffer, e.t, opts.whooshVol);
      else synthWhoosh(ctx, e.t, opts.whooshVol);
    } else if (e.type === 'shutter') {
      synthShutter(ctx, e.t, e.vol ?? 1);
    } else if (e.type === 'pop') {
      synthPop(ctx, e.t, e.vol ?? 1);
    } else if (e.type === 'ding') {
      synthDing(ctx, e.t, opts.tickVol);
    } else if (e.type === 'voice' && e.buffer) {
      playBuffer(ctx, e.buffer, e.t, e.vol ?? 1);
    }
  }
  const out = await ctx.startRendering();
  normalizeLoudness(out);
  return out;
}

// Make the whole soundtrack about as loud as TikTok / Reels expect (~ -14 LUFS)
// and stop peaks at -1 dBFS with a smooth look-ahead limiter (no distortion).
function normalizeLoudness(buf, targetDb = -15, ceiling = 0.89) {
  const chans = [...Array(buf.numberOfChannels).keys()].map(c => buf.getChannelData(c));
  const n = buf.length, block = Math.round(buf.sampleRate * 0.4);
  // gated RMS: ignore quiet blocks so silence does not pull the level down
  let sum = 0, cnt = 0;
  for (let i = 0; i < n; i += block) {
    let b = 0, m = 0;
    for (const d of chans) for (let j = i; j < Math.min(n, i + block); j++) { b += d[j] * d[j]; m++; }
    const db = 10 * Math.log10(b / Math.max(1, m) + 1e-12);
    if (db > -45) { sum += b; cnt += m; }
  }
  if (!cnt) return;
  const rmsDb = 10 * Math.log10(sum / cnt + 1e-12);
  const gain = Math.min(Math.pow(10, (targetDb - rmsDb) / 20), 8);   // at most +18 dB
  // limiter
  const look = Math.round(buf.sampleRate * 0.005), rel = Math.exp(-1 / (buf.sampleRate * 0.08));
  const peak = new Float32Array(n);
  for (let j = 0; j < n; j++) { let p = 0; for (const d of chans) p = Math.max(p, Math.abs(d[j] * gain)); peak[j] = p; }
  // peak of this block and the next one = look-ahead of at least `look` samples
  const nb = Math.ceil(n / look), bp = new Float32Array(nb + 1);
  for (let j = 0; j < n; j++) { const b = (j / look) | 0; if (peak[j] > bp[b]) bp[b] = peak[j]; }
  const ahead = new Float32Array(n);
  for (let j = 0; j < n; j++) { const b = (j / look) | 0; ahead[j] = Math.max(bp[b], bp[b + 1]); }
  let g = 1;
  for (let j = 0; j < n; j++) {
    const want = ahead[j] > ceiling ? ceiling / ahead[j] : 1;
    g = want < g ? want : want + (g - want) * rel;
    const k = gain * g;
    for (const d of chans) d[j] *= k;
  }
}
