// The phone's own screen stays on while something needs it: a transfer (lib/working.js, lib/buttonbar.js), the remote
// control if asked for, an app's web page. Each holds it for itself; the browser may say no (battery saver).
//   const free = stayOn(); ... free();
const holds = new Set();
let lock = null, asking = false, no = '';
// '' or why the screen may go off: said where the work is shown (lib/working.js)
const say = why => { if (why !== no) { no = why; document.dispatchEvent(new Event('awake')); } };
export const refused = () => no;

async function look() {
  if (asking) return;                                    // it looks again itself when that answer is there
  asking = true;
  try {
    if (!holds.size) { const l = lock; lock = null; say(''); await l?.release(); }
    else if (!canStayOn()) say('This browser cannot keep the screen on.');
    else if (!document.hidden && (!lock || lock.released)) {
      lock = await navigator.wakeLock.request('screen');
      lock.addEventListener?.('release', () => { if (holds.size) look(); });   // the system took it, not us
      say('');
    }
  } catch (e) {                                          // not now: the next hold, a tap, or coming back to the page asks again
    lock = null;
    console.warn('[awake] ' + e.name + ': ' + e.message);
    if (!document.hidden) say('This screen may turn off. Is battery saver on?');
  }
  asking = false;
  if (!holds.size && lock) look();
}
// the browser takes it back when the page is left
document.addEventListener('visibilitychange', () => { if (holds.size) look(); });
document.addEventListener('pointerup', () => { if (holds.size) look(); });

export const canStayOn = () => 'wakeLock' in navigator;
export function stayOn() {
  const me = {};
  holds.add(me);
  look();
  return () => { if (holds.delete(me)) look(); };
}
