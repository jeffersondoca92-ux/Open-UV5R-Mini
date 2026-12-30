// The front page: marks the download for this device, and shows what GitHub has counted (lib/counts.js).
import { system } from './getapp.js';
import { counts } from './counts.js';

document.querySelector(`.os[data-os="${system()}"]`)?.classList.add('mine');

counts().then(c => {
  for (const [id, n] of [['c-flash', c.flashed], ['c-update', c.updated], ['c-apps', c.apps], ['c-app', c.downloads]]) {
    if (!n) continue;
    const box = document.getElementById(id);
    box.querySelector('dd').textContent = n.toLocaleString();
    box.hidden = false;
    document.getElementById('counts').hidden = document.getElementById('since').hidden = false;
  }
});
