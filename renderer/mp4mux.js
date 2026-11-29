// Minimal MP4 (ISO BMFF) writer for one H.264 video track + one AAC or Opus audio track.
// Samples are stored in one block per track; the index (moov) is written at the front
// ("fast start"), which is what TikTok / Reels / YouTube like.

(function (root) {
  const enc = new TextEncoder();

  function u8(n) { return [n & 255]; }
  function u16(n) { return [(n >> 8) & 255, n & 255]; }
  function i16(n) { return u16(n < 0 ? n + 65536 : n); }
  function u24(n) { return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function u32(n) { return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]; }
  function i32(n) { return u32(n < 0 ? n + 4294967296 : n); }
  function str(s) { return Array.from(enc.encode(s)); }
  function bytes(b) { return Array.from(b); }

  function box(type, ...parts) {
    const body = [].concat(...parts);
    return u32(body.length + 8).concat(str(type), body);
  }
  function fullbox(type, version, flags, ...parts) {
    return box(type, u8(version), u24(flags), ...parts);
  }

  const MATRIX = [].concat(u32(0x00010000), u32(0), u32(0), u32(0), u32(0x00010000), u32(0), u32(0), u32(0), u32(0x40000000));

  // run-length table of sample durations
  function sttsEntries(durs) {
    const out = [];
    for (const d of durs) {
      if (out.length && out[out.length - 1][1] === d) out[out.length - 1][0]++;
      else out.push([1, d]);
    }
    return out;
  }

  function descr(tag, payload) {
    // MPEG-4 descriptor with 4-byte length (always valid)
    const n = payload.length;
    return [tag, 0x80 | ((n >> 21) & 127), 0x80 | ((n >> 14) & 127), 0x80 | ((n >> 7) & 127), n & 127].concat(payload);
  }

  function esds(asc, bitrate) {
    const dsi = descr(5, bytes(asc));
    const dcd = descr(4, [].concat(u8(0x40), u8(0x15), u24(0), u32(bitrate), u32(bitrate), dsi));
    const sl = descr(6, [2]);
    const es = descr(3, [].concat(u16(0), u8(0), dcd, sl));
    return fullbox('esds', 0, 0, es);
  }

  // Opus: convert WebCodecs "OpusHead" (little-endian) into an MP4 'dOps' box (big-endian)
  function dOps(head, channels, sampleRate) {
    let pre = 312, rate = sampleRate, gain = 0, ch = channels;
    if (head && head.length >= 19) {
      const dv = new DataView(head.buffer, head.byteOffset, head.byteLength);
      ch = dv.getUint8(9); pre = dv.getUint16(10, true); rate = dv.getUint32(12, true); gain = dv.getInt16(16, true);
    }
    return box('dOps', u8(0), u8(ch), u16(pre), u32(rate), i16(gain), u8(0));
  }

  function trak(t, movieTimescale) {
    const isVideo = t.kind === 'video';
    const n = t.samples.length;
    const durs = t.samples.map(s => s.duration);
    const total = durs.reduce((a, b) => a + b, 0);
    const movieDur = Math.round(total / t.timescale * movieTimescale);

    const tkhd = fullbox('tkhd', 0, 3, u32(0), u32(0), u32(t.id), u32(0), u32(movieDur), u32(0), u32(0),
      u16(0), u16(0), u16(isVideo ? 0 : 0x0100), u16(0), MATRIX,
      u32(isVideo ? t.width << 16 : 0), u32(isVideo ? t.height << 16 : 0));
    const mdhd = fullbox('mdhd', 0, 0, u32(0), u32(0), u32(t.timescale), u32(total), u16(0x55C4), u16(0));
    const hdlr = fullbox('hdlr', 0, 0, u32(0), str(isVideo ? 'vide' : 'soun'), u32(0), u32(0), u32(0),
      str(isVideo ? 'VideoHandler' : 'SoundHandler'), [0]);
    const mhd = isVideo ? fullbox('vmhd', 0, 1, u16(0), u16(0), u16(0), u16(0)) : fullbox('smhd', 0, 0, u16(0), u16(0));
    const dinf = box('dinf', fullbox('dref', 0, 0, u32(1), fullbox('url ', 0, 1)));

    let entry;
    if (isVideo) {
      const name = new Array(32).fill(0);
      entry = box('avc1', [0, 0, 0, 0, 0, 0], u16(1), u16(0), u16(0), u32(0), u32(0), u32(0),
        u16(t.width), u16(t.height), u32(0x00480000), u32(0x00480000), u32(0), u16(1), name, u16(0x0018), i16(-1),
        box('avcC', bytes(t.description)));
    } else if (t.codec === 'opus') {
      entry = box('Opus', [0, 0, 0, 0, 0, 0], u16(1), u32(0), u32(0), u16(t.channels), u16(16), u16(0), u16(0),
        u32(48000 * 65536), dOps(t.description, t.channels, t.sampleRate));
    } else {
      entry = box('mp4a', [0, 0, 0, 0, 0, 0], u16(1), u32(0), u32(0), u16(t.channels), u16(16), u16(0), u16(0),
        u32(t.sampleRate * 65536), esds(t.description, t.bitrate || 192000));
    }
    const stsd = fullbox('stsd', 0, 0, u32(1), entry);
    const stts = sttsEntries(durs);
    const sttsBox = fullbox('stts', 0, 0, u32(stts.length), ...stts.map(([c, d]) => u32(c).concat(u32(d))));
    const parts = [stsd, sttsBox];
    // composition offsets (only if frames are reordered)
    if (t.samples.some(s => s.cts)) {
      parts.push(fullbox('ctts', 1, 0, u32(n), ...t.samples.map(s => u32(1).concat(i32(s.cts || 0)))));
    }
    if (isVideo) {
      const keys = []; t.samples.forEach((s, i) => s.key && keys.push(i + 1));
      parts.push(fullbox('stss', 0, 0, u32(keys.length), ...keys.map(k => u32(k))));
    }
    parts.push(fullbox('stsc', 0, 0, u32(1), u32(1), u32(n), u32(1)));
    parts.push(fullbox('stsz', 0, 0, u32(0), u32(n), ...t.samples.map(s => u32(s.data.length))));
    parts.push(fullbox('stco', 0, 0, u32(1), u32(t.offset || 0)));
    const stbl = box('stbl', ...parts);
    const minf = box('minf', mhd, dinf, stbl);
    const mdia = box('mdia', mdhd, hdlr, minf);
    return { box: box('trak', tkhd, mdia), movieDur };
  }

  function moov(tracks) {
    const ts = 1000;
    const traks = tracks.map(t => trak(t, ts));
    const dur = Math.max(...traks.map(t => t.movieDur));
    const mvhd = fullbox('mvhd', 0, 0, u32(0), u32(0), u32(ts), u32(dur), u32(0x00010000), u16(0x0100), u16(0), u32(0), u32(0),
      MATRIX, u32(0), u32(0), u32(0), u32(0), u32(0), u32(0), u32(tracks.length + 1));
    return box('moov', mvhd, ...traks.map(t => t.box));
  }

  // tracks: [{kind:'video', id, timescale, width, height, description, samples:[{data, duration, key, cts}]},
  //          {kind:'audio', id, codec:'aac'|'opus', timescale, sampleRate, channels, description, samples:[...]}]
  function buildMP4(tracks) {
    const ftyp = box('ftyp', str('isom'), u32(512), str('isom'), str('iso2'), str('avc1'), str('mp41'));
    let mdatSize = 8;
    for (const t of tracks) for (const s of t.samples) mdatSize += s.data.length;
    // first pass to learn the size of moov, then fill in the real data offsets
    tracks.forEach(t => (t.offset = 0));
    const moovLen = moov(tracks).length;
    let off = ftyp.length + moovLen + 8;
    for (const t of tracks) { t.offset = off; for (const s of t.samples) off += s.data.length; }
    const moovBytes = moov(tracks);
    const head = new Uint8Array(ftyp.length + moovBytes.length + 8);
    head.set(ftyp, 0);
    head.set(moovBytes, ftyp.length);
    head.set(u32(mdatSize).concat(str('mdat')), ftyp.length + moovBytes.length);
    const parts = [head];
    for (const t of tracks) for (const s of t.samples) parts.push(s.data);
    return parts;   // array of Uint8Array: new Blob(parts, {type:'video/mp4'})
  }

  root.buildMP4 = buildMP4;
})(typeof window !== 'undefined' ? window : globalThis);
