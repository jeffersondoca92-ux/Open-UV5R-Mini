// The Listen equalizer as a graph: the curve of all the bands together, a point a band, and each band's own bell, whose
// width is its Q. Drag a point up or down; the chosen band's Q has a slider beside the graph (remote.js).
import { EQ_BANDS, EQ_Q } from './audio.js';

const FS = 48000, LO = 20, HI = 20000, MAX = 12;
// a peaking filter as the browser's BiquadFilter makes it (the Audio EQ Cookbook): its gain in dB at f
export function peakDb(f0, q, db, f) {
  const A = 10 ** (db / 40), w0 = 2 * Math.PI * f0 / FS, al = Math.sin(w0) / (2 * q), c0 = Math.cos(w0);
  const w = 2 * Math.PI * f / FS;
  const power = (b0, b1, b2) => (b0 + b1 * Math.cos(w) + b2 * Math.cos(2 * w)) ** 2 + (b1 * Math.sin(w) + b2 * Math.sin(2 * w)) ** 2;
  return 10 * Math.log10(power(1 + al * A, -2 * c0, 1 - al * A) / power(1 + al / A, -2 * c0, 1 - al / A));
}

export class EqGraph {
  // change(i): band i's gain was dragged, or another band was chosen
  constructor(canvas, change) {
    this.c = canvas; this.change = change; this.at = 8;
    this.gain = EQ_BANDS.map(() => 0); this.q = EQ_BANDS.map(() => EQ_Q);
    let held = false;
    canvas.addEventListener('pointerdown', e => {
      const { x } = this.where(e);
      this.at = EQ_BANDS.reduce((best, f, i) => Math.abs(this.x(f) - x) < Math.abs(this.x(EQ_BANDS[best]) - x) ? i : best, 0);
      held = true; canvas.setPointerCapture?.(e.pointerId);
      this.drag(e);
    });
    canvas.addEventListener('pointermove', e => { if (held) this.drag(e); });
    for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, () => { held = false; });
    canvas.addEventListener('keydown', e => {
      const step = { ArrowUp: 1, ArrowDown: -1 }[e.key], side = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (!step && !side) return;
      e.preventDefault();
      if (side) this.at = Math.min(EQ_BANDS.length - 1, Math.max(0, this.at + side));
      else this.gain[this.at] = Math.min(MAX, Math.max(-MAX, this.gain[this.at] + step));
      this.draw(); this.change(this.at);
    });
  }
  where(e) { const r = this.c.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  drag(e) {
    const { y } = this.where(e), h = this.c.clientHeight - 16;
    this.gain[this.at] = Math.min(MAX, Math.max(-MAX, Math.round((0.5 - (y - 2) / h) * 2 * (MAX + 1))));
    this.draw(); this.change(this.at);
  }
  x(f) { return 8 + Math.log(f / LO) / Math.log(HI / LO) * (this.c.clientWidth - 16); }
  y(db) { return 2 + (0.5 - db / (2 * (MAX + 1))) * (this.c.clientHeight - 16); }
  draw() {
    const w = this.c.clientWidth, h = this.c.clientHeight;
    if (!w) return;                                   // the drawer is closed
    const dpr = window.devicePixelRatio || 1, css = getComputedStyle(this.c), v = n => css.getPropertyValue(n).trim();
    this.c.width = Math.round(w * dpr); this.c.height = Math.round(h * dpr);
    const g = this.c.getContext('2d');
    g.scale(dpr, dpr);
    const line = (x0, y0, x1, y1) => { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
    g.strokeStyle = v('--rule'); g.lineWidth = 1;
    for (const db of [-12, -6, 0, 6, 12]) line(0, this.y(db), w, this.y(db));
    g.font = '10px system-ui, sans-serif'; g.fillStyle = v('--muted'); g.textAlign = 'center';
    for (const [f, name] of [[50, '50'], [200, '200'], [1000, '1k'], [3000, '3k'], [10000, '10k']]) {
      line(this.x(f), this.y(12), this.x(f), this.y(-12));
      g.fillText(name, this.x(f), h - 3);
    }
    const curve = db => {
      g.beginPath();
      for (let px = 0; px <= w - 16; px += 2) {
        const f = LO * (HI / LO) ** (px / (w - 16));
        g.lineTo(8 + px, this.y(Math.max(-13, Math.min(13, db(f)))));
      }
    };
    const accent = v('--accent');
    g.fillStyle = accent; g.strokeStyle = accent;
    EQ_BANDS.forEach((f0, i) => {                     // each band's bell; the chosen one's stands out
      curve(f => peakDb(f0, this.q[i], this.gain[i], f));
      g.lineTo(w - 8, this.y(0)); g.lineTo(8, this.y(0));
      g.globalAlpha = i === this.at ? 0.4 : 0.14; g.fill();
    });
    g.globalAlpha = 1; g.lineWidth = 2;
    curve(f => EQ_BANDS.reduce((sum, f0, i) => sum + peakDb(f0, this.q[i], this.gain[i], f), 0));
    g.stroke();
    EQ_BANDS.forEach((f0, i) => {
      g.beginPath(); g.arc(this.x(f0), this.y(this.gain[i]), i === this.at ? 6 : 3.5, 0, 2 * Math.PI);
      g.fillStyle = i === this.at ? accent : v('--surface'); g.fill(); g.stroke();
    });
  }
}
