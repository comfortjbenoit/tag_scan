// MSI Plessey decoder. Bit 1 = wide bar + narrow space, bit 0 = narrow bar + wide space.
// Start = one "1" pair, stop = one "0" pair + a final narrow bar. Each digit = 4 bits, MSB first.
// Each bit is judged by comparing its bar to its own space, so it tolerates blur and odd scale.
window.MSI = (() => {
  const median = a => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };

  // One row of luminance -> run widths (sub-pixel), plus which color the first run is.
  function runs(row) {
    const n = row.length;
    let mn = 255, mx = 0;
    for (let i = 0; i < n; i++) { const v = row[i]; if (v < mn) mn = v; if (v > mx) mx = v; }
    const range = mx - mn;
    if (range < 35) return null;
    // Local threshold (handles glare across a laminated tag), falling back to global in flat areas.
    const win = Math.max(12, (n / 14) | 0), thr = new Float32Array(n), gmid = (mn + mx) / 2;
    for (let i = 0; i < n; i += 4) {
      let a = 255, b = 0;
      for (let j = Math.max(0, i - win), e = Math.min(n, i + win); j < e; j++) { const v = row[j]; if (v < a) a = v; if (v > b) b = v; }
      const t = (b - a) < range * 0.35 ? gmid : (a + b) / 2;
      for (let k = i; k < i + 4 && k < n; k++) thr[k] = t;
    }
    const w = []; let dark = row[0] < thr[0], firstDark = dark, last = 0;
    for (let i = 1; i < n; i++) {
      const d = row[i] < thr[i];
      if (d !== dark) {
        const a = row[i - 1] - thr[i], b = row[i] - thr[i];
        const x = (i - 1) + (a === b ? 0.5 : a / (a - b));   // interpolated edge
        w.push(x - last); last = x; dark = d;
      }
    }
    w.push(n - last);
    return { w, firstDark };
  }

  // seg: widths starting and ending with a bar. Returns digit string or null.
  function decodeSeg(seg) {
    const B = (seg.length + 1) / 2;
    if (B < 7 || (B - 3) % 4) return null;
    const sums = [];
    for (let i = 0; i < B - 1; i++) sums.push(seg[2 * i] + seg[2 * i + 1]);
    const m = median(sums);
    const bits = [];
    for (let i = 0; i < B - 1; i++) {
      const bar = seg[2 * i], sp = seg[2 * i + 1];
      if (sums[i] < m * 0.6 || sums[i] > m * 1.45) return null;
      const r = bar > sp ? bar / sp : sp / bar;
      if (r < 1.25) return null;                    // can't tell wide from narrow
      bits.push(bar > sp ? 1 : 0);
    }
    if (bits[0] !== 1 || bits[bits.length - 1] !== 0) return null;   // start / stop
    if (seg[seg.length - 1] > m * 0.6) return null;                  // final narrow bar
    let out = '';
    for (let i = 1; i < bits.length - 1; i += 4) {
      const d = bits[i] * 8 + bits[i + 1] * 4 + bits[i + 2] * 2 + bits[i + 3];
      if (d > 9) return null;
      out += d;
    }
    return out;
  }

  function decodeRow(row) {
    const r = runs(row); if (!r) return [];
    const { w, firstDark } = r;
    const inner = w.slice(1, -1); if (inner.length < 13) return [];
    const q = median(inner) * 3;
    const found = [];
    // Walk segments bounded by quiet zones (wide light runs or the row edge).
    let start = -1;
    for (let i = 0; i < w.length; i++) {
      const isDark = ((i % 2 === 0) === firstDark);
      if (!isDark && (w[i] > q || i === 0 || i === w.length - 1)) {
        if (start >= 0) {
          const seg = w.slice(start, i);
          const d = decodeSeg(seg) || decodeSeg(seg.slice().reverse());
          if (d) found.push(d);
        }
        start = i + 1;
      } else if (start < 0 && isDark && i === 0) start = 0;
    }
    return found;
  }

  // Check digits. Returns {item, scheme} with check digits stripped, or {item:'', scheme:''}.
  function m10(d) { let s = 0, dbl = true; for (let i = d.length - 1; i >= 0; i--) { let v = +d[i]; if (dbl) { v *= 2; if (v > 9) v -= 9; } s += v; dbl = !dbl; } return (10 - s % 10) % 10; }
  function m11(d) { let s = 0, w = 2; for (let i = d.length - 1; i >= 0; i--) { s += +d[i] * w; w = w === 7 ? 2 : w + 1; } return (11 - s % 11) % 11; }
  function check(raw) {
    const L = raw.length, last = +raw[L - 1];
    if (L >= 3 && m10(raw.slice(0, -1)) === last) return { item: raw.slice(0, -1), scheme: 'Mod 10' };
    if (L >= 3 && m11(raw.slice(0, -1)) === last) return { item: raw.slice(0, -1), scheme: 'Mod 11' };
    return { item: '', scheme: '' };
  }

  // Scan an ImageData across many rows; return best {raw, votes, ...check} or null.
  function decodeImage(img, rows = 17) {
    const { data, width, height } = img, row = new Float32Array(width), votes = {};
    for (let k = 0; k < rows; k++) {
      const y = Math.round(height * (k + 1) / (rows + 1));
      for (let x = 0, p = y * width * 4; x < width; x++, p += 4) row[x] = data[p] * 0.299 + data[p + 1] * 0.587 + data[p + 2] * 0.114;
      for (const d of decodeRow(row)) votes[d] = (votes[d] || 0) + 1;
    }
    let best = null, bv = 0;
    for (const d in votes) if (votes[d] > bv) { best = d; bv = votes[d]; }
    if (!best) return null;
    const c = check(best);
    if (!c.scheme || c.item.length < 4 || bv < 2) return null;   // valid check digit + 2 rows agreeing, or nothing
    return { raw: best, votes: bv, ...c };
  }

  return { decodeImage, decodeRow, check };
})();
