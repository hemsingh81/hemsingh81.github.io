/* Sound: where a sentence ends, equal loudness */
// Where does each sentence end inside a group? Pick the pauses that are long and close to where the text says they should be
export const splits = (pcm, rate, says) => {
  const step = rate / 100 | 0, runs = [];
  for (let f = 0, st = -1, n = pcm.length / step | 0; f <= n; f++) {
    let e = 1; if (f < n) { e = 0; for (let k = f * step; k < (f + 1) * step; k++) e += pcm[k] * pcm[k]; e = Math.sqrt(e / step); }
    if (e < 0.006) { if (st < 0) st = f; } else { if (st > 0 && f - st >= 6) runs.push([st * step, f * step]); st = -1; }
  }
  const w = says.map((x) => x.length + 8 + 3 * (x.match(/\d/g) || []).length), all = w.reduce((a, b) => a + b, 0), N = says.length - 1;
  const want = []; w.reduce((a, b, k) => { if (k < N) want.push(((a + b) / all) * pcm.length); return a + b; }, 0);
  if (runs.length < N) return want.map((x) => [x | 0, x | 0]);
  const cost = (k, r) => (0.4 * Math.abs((r[0] + r[1]) / 2 - want[k]) - (r[1] - r[0])) / rate;
  let best = runs.map((r) => ({ c: N ? cost(0, r) : 0, path: [r] }));
  for (let k = 1; k < N; k++) {
    let m = null; const nx = [];
    runs.forEach((r, j) => { if (j && best[j - 1] && (!m || best[j - 1].c < m.c)) m = best[j - 1]; nx[j] = m ? { c: m.c + cost(k, r), path: [...m.path, r] } : null; });
    best = nx;
  }
  return best.filter(Boolean).reduce((a, b) => (b.c < a.c ? b : a)).path;
};

// Sound of a film: every voice equally loud, less sharp "s" sounds, no rumble, and a soft start and end
export const soften = (x, rate) => {
  const y = new Float32Array(x.length), a = 1 - Math.exp(-2 * Math.PI * 2600 / rate), b = 1 - Math.exp(-2 * Math.PI * 70 / rate);
  let lo = 0, deep = 0, sum = 0, n = 0;
  for (let k = 0; k < x.length; k++) { lo += a * (x[k] - lo); deep += b * (x[k] - deep); y[k] = lo + 0.5 * (x[k] - lo) - deep; if (Math.abs(y[k]) > 0.012) { sum += y[k] * y[k]; n++; } }
  const up = n ? Math.max(0.5, Math.min(2.2, 0.095 / Math.sqrt(sum / n))) : 1, start = rate * 0.02, end = rate * 0.09;
  for (let k = 0; k < y.length; k++) { const v = y[k] * up, m = Math.abs(v); y[k] = (m > 0.6 ? Math.sign(v) * (0.6 + 0.35 * Math.tanh((m - 0.6) / 0.35)) : v) * Math.min(1, k / start, (y.length - k) / end); }
  return y;
};
