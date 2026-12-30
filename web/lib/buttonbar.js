// A button that becomes its own progress bar: it stretches across its row, fills as the work goes, and turns back into
// the button. Nothing sits on the page while there is nothing to measure.
// Work that can't be measured just shows the words. The button must hold plain text.
//   const bar = buttonBar(btn, 'Reading'); bar.progress(0.4); await bar.done();
import { stayOn } from './awake.js';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const stretch = (btn, from, to) => calm() ? Promise.resolve()
  : btn.animate([{ width: from + 'px' }, { width: to + 'px' }], { duration: 320, easing: 'cubic-bezier(.2, .8, .2, 1)' }).finished.catch(() => {});

export function buttonBar(btn, label) {
  const free = stayOn();                                 // a phone's screen going off would stop the transfer
  const row = btn.parentElement, words = btn.textContent, from = btn.offsetWidth;
  const others = [...row.children].filter(e => e !== btn && !e.hidden);
  for (const e of others) e.hidden = true;
  const full = row.clientWidth;
  btn.classList.add('filling');
  btn.style.width = full + 'px';
  const set = p => {
    const n = Math.max(0, Math.min(100, Math.round(p * 100)));
    btn.style.setProperty('--p', n + '%');
    btn.textContent = `${label} ${n}%`;
  };
  btn.textContent = label + '…';                         // until there is something to measure
  btn.setAttribute('aria-live', 'polite');
  const grown = stretch(btn, from, full);
  return {
    progress: set,
    async done() {
      free();
      await grown;
      await stretch(btn, full, from);
      btn.classList.remove('filling');
      btn.style.width = '';
      btn.style.removeProperty('--p');
      btn.textContent = words;
      for (const e of others) e.hidden = false;
    },
  };
}
