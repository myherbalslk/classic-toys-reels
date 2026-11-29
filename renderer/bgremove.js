// Removes a plain background (white or any flat colour) from an image.
// Works best when the object was generated "on a plain white background".
// Method: sample the border colour, flood-fill from every edge pixel that is
// close to it, then soften the edge so the cut-out has no hard halo.
// Returns a canvas cropped tightly to the object.

function loadImage(src) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = rej;
    im.src = src;
  });
}

function toCanvas(img, maxSide = 1200) {
  const s = Math.min(1, maxSide / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * s);
  c.height = Math.round(img.height * s);
  c.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0, c.width, c.height);
  return c;
}

function borderColour(data, w, h) {
  // median of border pixels per channel
  const rs = [], gs = [], bs = [];
  const push = i => { rs.push(data[i]); gs.push(data[i + 1]); bs.push(data[i + 2]); };
  const step = Math.max(1, Math.floor((w + h) / 400));
  for (let x = 0; x < w; x += step) { push((x) * 4); push(((h - 1) * w + x) * 4); }
  for (let y = 0; y < h; y += step) { push((y * w) * 4); push((y * w + w - 1) * 4); }
  const med = a => a.sort((p, q) => p - q)[a.length >> 1];
  return [med(rs), med(gs), med(bs)];
}

function removeBackground(srcCanvas, tolerance = 40, keepShadow = false) {
  const w = srcCanvas.width, h = srcCanvas.height;
  const ctx = srcCanvas.getContext('2d', { willReadFrequently: true });
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  // If the image already has transparency at the border, keep it as it is.
  let transparentBorder = 0, borderCount = 0;
  for (let x = 0; x < w; x += 4) { borderCount++; if (d[x * 4 + 3] < 20) transparentBorder++; }
  if (transparentBorder / borderCount > 0.6) return cropToContent(srcCanvas);

  const [br, bg, bb] = borderColour(d, w, h);
  const tol2 = tolerance * tolerance;
  const dist2 = i => {
    const dr = d[i] - br, dg = d[i + 1] - bg, db = d[i + 2] - bb;
    return dr * dr + dg * dg + db * db;
  };

  // 0 = unvisited, 1 = background, 2 = object
  const mask = new Uint8Array(w * h);
  const stack = new Int32Array(w * h);
  let sp = 0;
  // keepShadow: grey shadow pixels (low colour, darker than the background)
  // also count as background, so they can be turned into a see-through shadow.
  const bgLum = 0.299 * br + 0.587 * bg + 0.114 * bb;
  const lumOf = i => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  const chromaOf = i => Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]);
  const shadowDepth = 70 + tolerance;
  const isBg = i => dist2(i) <= tol2 ||
    (keepShadow && chromaOf(i) <= 26 && bgLum - lumOf(i) <= shadowDepth);
  const seed = p => { if (!mask[p] && isBg(p * 4)) { mask[p] = 1; stack[sp++] = p; } };
  for (let x = 0; x < w; x++) { seed(x); seed((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { seed(y * w); seed(y * w + w - 1); }
  while (sp) {
    const p = stack[--sp];
    const x = p % w, y = (p / w) | 0;
    if (x > 0) seed(p - 1);
    if (x < w - 1) seed(p + 1);
    if (y > 0) seed(p - w);
    if (y < h - 1) seed(p + w);
  }

  // Remove small separate islands (e.g. a corner watermark or specks) so the
  // object stays centred: keep only parts at least 4% the size of the biggest part.
  {
    const label = new Int32Array(w * h);
    const areas = [0];
    let next = 1;
    for (let s = 0; s < w * h; s++) {
      if (mask[s] === 1 || label[s]) continue;
      let area = 0; sp = 0; stack[sp++] = s; label[s] = next;
      while (sp) {
        const p = stack[--sp]; area++;
        const x = p % w;
        const nb = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w];
        for (const q of nb) {
          if (q < 0 || q >= w * h || mask[q] === 1 || label[q]) continue;
          label[q] = next; stack[sp++] = q;
        }
      }
      areas.push(area); next++;
    }
    let biggest = 0;
    for (const a of areas) if (a > biggest) biggest = a;
    const minKeep = biggest * 0.04;
    for (let p = 0; p < w * h; p++) {
      if (label[p] && areas[label[p]] < minKeep) mask[p] = 1;
    }
  }

  // Apply mask, with soft edges: object pixels touching the background get
  // partial alpha depending on how close their colour is to the background.
  const soft2 = (tolerance * 2.2) ** 2;
  for (let p = 0; p < w * h; p++) {
    const i = p * 4;
    if (mask[p] === 1) {
      if (keepShadow) {
        // darker than the background = shadow -> dark, partly see-through
        const a = Math.max(0, Math.min(0.8, (bgLum - lumOf(i)) / bgLum * 1.5));
        if (a < 0.025) { d[i + 3] = 0; continue; }
        d[i] = 30; d[i + 1] = 24; d[i + 2] = 18; d[i + 3] = Math.round(a * 255);
      } else d[i + 3] = 0;
      continue;
    }
    const x = p % w, y = (p / w) | 0;
    const nearBg = (x > 0 && mask[p - 1] === 1) || (x < w - 1 && mask[p + 1] === 1) ||
                   (y > 0 && mask[p - w] === 1) || (y < h - 1 && mask[p + w] === 1);
    if (nearBg) {
      const dd = dist2(i);
      if (dd < soft2) {
        const a = Math.max(0, Math.min(1, (Math.sqrt(dd) - tolerance) / (tolerance * 1.2)));
        d[i + 3] = Math.round(d[i + 3] * (0.25 + 0.75 * a));
      }
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return cropToContent(srcCanvas);
}

function cropToContent(c) {
  const w = c.width, h = c.height;
  const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (d[(y * w + x) * 4 + 3] > 6) {
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return c;
  // small margin so soft shadow edges are never cut off
  const pad = 6;
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad);
  x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
  const out = document.createElement('canvas');
  out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
  out.getContext('2d').drawImage(c, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}

// Full pipeline: data URL in -> cut-out PNG data URL out
async function cutoutFromDataURL(dataURL, removeBg, tolerance, keepShadow = false) {
  const img = await loadImage(dataURL);
  const c = toCanvas(img);
  const out = removeBg ? removeBackground(c, tolerance, keepShadow) : cropToContent(c);
  return out.toDataURL('image/png');
}
