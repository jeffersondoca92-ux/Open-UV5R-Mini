// The page's accent color follows the radio's theme (the THEME app, ui/theme.h): "theme get" answers with its ten
// RGB565 colors. Only the accent is taken, and only when it is not the radio's default, so an unthemed radio leaves the
// page as it is. The color is moved toward black or white until it can be read on the page's background.
const DEFAULT_ACCENT = 0x2C1F;           // RGB565(40, 130, 255), THEME_DEFAULT_ACCENT
const ACCENT = 5;                        // its place in the radio's list (THEME_ACCENT)
let accent = null;                       // [r, g, b] while a themed radio is connected

const rgb = c => [c >> 11, (c >> 5) & 63, c & 31].map((v, i) => Math.round(v * 255 / (i === 1 ? 63 : 31)));
const lum = c => c.reduce((t, v, i) => {
  const s = v / 255;
  return t + [0.2126, 0.7152, 0.0722][i] * (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4);
}, 0);
const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
const css = c => `rgb(${c.join(' ')})`;

export function readable(color, paper) {
  const to = lum(paper) < 0.2 ? 255 : 0;
  let c = color;
  for (let i = 1; i <= 20 && ratio(lum(c), lum(paper)) < 4.5; i++) c = color.map(v => Math.round(v + (to - v) * i / 20));
  return c;
}

function paint() {
  const root = document.documentElement.style;
  if (!accent) { root.removeProperty('--accent'); root.removeProperty('--accent-ink'); return; }
  const paper = getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g).slice(0, 3).map(Number);
  const c = readable(accent, paper), l = lum(c);
  root.setProperty('--accent', css(c));
  root.setProperty('--accent-ink', ratio(l, 1) > ratio(l, 0) ? '#fff' : '#000');
}

export async function readRadioTheme(link, still = () => true) {
  let lines;
  try { lines = await link.cmd('theme get'); } catch { return; }      // a system from before the command
  const w = lines.find(x => x.startsWith('theme '))?.split(' ').slice(1);
  if (!still() || !w || w.length <= ACCENT) return;
  const value = parseInt(w[ACCENT], 16);
  accent = value === DEFAULT_ACCENT || Number.isNaN(value) ? null : rgb(value);
  paint();
}
export function clearRadioTheme() { accent = null; paint(); }

if (typeof matchMedia === 'function') matchMedia('(prefers-color-scheme: dark)').addEventListener('change', paint);
