// What the radio hears, played here: the lines "%..." of AUDIO LINK (src/app/audiolink.h). Each line: a counter digit, 4
// characters of the decoder's state (predictor 16 bits, step index 8), then 80 characters of IMA ADPCM, six bits each as
// '0' + v, little end first: 120 samples at 6 kHz, low nibble first.
export const RATE = 6000;
const STEP = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118,
  130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060,
  1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484,
  7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767];
const MOVE = [-1, -1, -1, -1, 2, 4, 6, 8];

// one line (without the '%') -> { seq, samples: Float32Array of 120 in -1..1 }, or null if it is not one
// by Bluetooth it can also come as bytes (AUDIO_Raw): a key, then 64 bytes XORed with it; line: those 65, without the '&'
function unpack(b) {
  if (b.length !== 65) return null;
  const d = b.subarray(1).map(v => v ^ b[0]);
  return { seq: (d[0] & 15).toString(16).toUpperCase(), pred: (d[1] | d[2] << 8) << 16 >> 16, index: d[3], bytes: d.subarray(4) };
}
function unline(line) {
  if (line.length !== 85) return null;
  const v6 = i => line.charCodeAt(i) - 48, word = i => v6(i) | v6(i + 1) << 6 | v6(i + 2) << 12 | v6(i + 3) << 18;
  for (let i = 1; i < 85; i++) if (v6(i) < 0 || v6(i) > 63) return null;
  const st = word(1), bytes = [];
  for (let i = 5; i < 85; i += 4) { const w = word(i); bytes.push(w & 0xFF, w >> 8 & 0xFF, w >> 16 & 0xFF); }
  return { seq: line[0], pred: (st & 0xFFFF) << 16 >> 16, index: st >> 16 & 0xFF, bytes };
}
export function decodeLine(line) {
  const f = typeof line === 'string' ? unline(line) : unpack(line);
  if (!f) return null;
  let pred = f.pred, index = Math.min(88, f.index);
  const out = new Float32Array(120);
  let n = 0;
  for (const byte of f.bytes) {
    for (const c of [byte & 15, byte >> 4]) {
      const step = STEP[index];
      let diff = step >> 3;
      if (c & 4) diff += step;
      if (c & 2) diff += step >> 1;
      if (c & 1) diff += step >> 2;
      pred = Math.max(-32768, Math.min(32767, pred + (c & 8 ? -diff : diff)));
      index = Math.max(0, Math.min(88, index + MOVE[c & 7]));
      out[n++] = pred / 32768;
    }
  }
  return { seq: f.seq, samples: out };
}

// 6 kHz to the sound card's rate, carrying on from one line to the next. A buffer a line at 6 kHz was resampled by the
// browser on its own, with a click at every join: 50 a second, heard as crackle. A 16-point windowed sinc, 64 places between
// two samples.
const HALF = 8, PHASES = 64;
const FIR = Array.from({ length: PHASES }, (_, p) => {
  const row = Array.from({ length: 2 * HALF }, (_, k) => {
    const x = k - HALF + 1 - p / PHASES, a = Math.PI * 0.9 * x;
    return (a ? Math.sin(a) / a : 1) * (0.5 + 0.5 * Math.cos(Math.PI * x / HALF));
  });
  const sum = row.reduce((a, b) => a + b, 0);
  return row.map(v => v / sum);
});

export class Resampler {
  constructor(to) { this.step = RATE / to; this.keep = new Float32Array(2 * HALF); this.pos = HALF; }
  push(x) {
    const all = new Float32Array(this.keep.length + x.length), out = [];
    all.set(this.keep); all.set(x, this.keep.length);
    for (; this.pos + HALF < all.length; this.pos += this.step) {
      const i = Math.floor(this.pos), row = FIR[Math.floor((this.pos - i) * PHASES)];
      let v = 0;
      for (let k = 0; k < 2 * HALF; k++) v += all[i - HALF + 1 + k] * row[k];
      out.push(v);
    }
    this.pos -= x.length;
    this.keep = all.slice(all.length - 2 * HALF);
    return Float32Array.from(out);
  }
}

// Plays the lines as they come, 150 ms behind, so that the link's bumps don't break it up. No more than that: on a link
// that carries less than the radio makes, a longer reserve only made longer holes.
const LEAD = 0.15;
// the equalizer's bands, Hz: two thirds of an octave each, over all of hearing. Listen's sound ends at 3 kHz; what is
// above is noise (clicks, the resampler's leftovers), there to be cut
export const EQ_BANDS = [25, 40, 63, 100, 160, 250, 400, 630, 1000, 1600, 2500, 4000, 6300, 10000, 16000];
export const EQ_Q = 2.14;                             // two thirds of an octave
export class Player {
  constructor(ctx = null) { this.ctx = ctx; this.at = 0; this.from = this.to = this.run = 0; this.lines = 0; this.lost = 0; this.last = null; }
  // preamp (+) or cut (-) in dB, on what is playing too
  level(db) { this.db = db; if (this.out) this.out.gain.value = 10 ** (db / 20); }
  // a band of the equalizer (EQ_BANDS): up or down in dB, and how narrow
  band(i, db, q = EQ_Q) {
    (this.eq ??= [])[i] = [db, q];
    if (this.bands?.[i]) { this.bands[i].gain.value = db; this.bands[i].Q.value = q; }
  }
  start() {
    if (!this.ctx) this.ctx = new AudioContext();
    this.ctx.resume?.();
    this.at = 0;
    this.up = null;
    this.out = this.ctx.createGain?.() ?? null;   // none in the tests' stand-in
    this.level(this.db || 0);
    this.bands = this.ctx.createBiquadFilter ? EQ_BANDS.map((f, i) => {
      const b = this.ctx.createBiquadFilter();
      b.type = 'peaking'; b.frequency.value = f; b.Q.value = this.eq?.[i]?.[1] || EQ_Q;
      b.gain.value = this.eq?.[i]?.[0] || 0;
      return b;
    }) : [];
    // the equalizer comes last, after the preamp or cut
    this.bands.forEach((b, i) => b.connect(this.bands[i + 1] || this.ctx.destination));
    this.out?.connect(this.bands[0] || this.ctx.destination);
  }
  stop() { this.ctx?.close?.(); this.ctx = null; }
  // the part of the sound that gets here (0..1), over a stretch of at least 2 s without a pause; else null. A line is
  // 20 ms of sound, so a link that keeps up brings 50 a second
  arriving(t = performance.now()) {
    if (t - this.to > 500) { this.from = t; this.run = 0; } else this.run++;
    this.to = t;
    return t - this.from < 2000 ? null : Math.min(1, this.run * 20 / (t - this.from));
  }
  feed(line) {
    const d = decodeLine(line);
    if (!d) return;
    this.lines++;
    if (this.last !== null && parseInt(d.seq, 16) !== ((parseInt(this.last, 16) + 1) & 15)) this.lost++;
    this.last = d.seq;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.at < now) this.at = now + LEAD;              // the start, or the sound ran out
    else if (this.at > now + LEAD + 0.4) return;          // far behind: this one is left out, never laid over another
    const rate = this.ctx.sampleRate;
    const x = (this.up ??= new Resampler(rate)).push(d.samples);
    const b = this.ctx.createBuffer(1, x.length, rate);
    b.copyToChannel(x, 0);
    const s = this.ctx.createBufferSource();
    s.buffer = b;
    s.connect(this.out || this.ctx.destination);
    s.start(Math.round(this.at * rate) / rate);   // on a sample of the card, where the last one ended
    this.at += x.length / rate;
  }
}
