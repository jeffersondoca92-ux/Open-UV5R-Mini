// get.html: the download for this device first, then all of them, from the newest release.
import './visit.js';
import { FILES, RELEASES, REPO, system } from './getapp.js';

const $ = id => document.getElementById(id);
const NOTES = {
  Windows: 'Windows may warn that it does not know the publisher: choose More info, then Run anyway.',
  macOS: 'Apple has not signed it. The first time, allow it in System Settings, Privacy & Security, with Open Anyway.',
  Android: 'Android asks you to allow installing from your browser the first time.',
};

function link(text, href, button) {
  const a = document.createElement('a');
  a.textContent = text; a.href = href;
  if (button) a.className = button;
  return a;
}

const os = system();
if (os) {
  $('g-for').textContent = 'For ' + os;
  $('g-for').hidden = false;
  $('g-note').textContent = NOTES[os] || '';
  $('g-note').hidden = !NOTES[os];
}

let assets = [];
try {
  const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } });
  if (r.ok) {
    const release = await r.json();
    assets = release.assets;
    const date = new Date(release.published_at).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
    $('g-version').textContent = `Version ${release.tag_name.replace(/^v/, '')}, ${date}`;
    $('g-version').hidden = false;
  }
} catch { /* no network, or GitHub says no: the list of releases is left */ }

for (const f of FILES) {
  const a = assets.find(x => f.end.test(x.name));
  if (!a) continue;
  const size = ` (${Math.round(a.size / 1e6)} MB)`;
  const li = document.createElement('li');
  li.append(link(f.label, a.browser_download_url), size);
  $('g-all').append(li);
  if (f.os === os) $('g-mine').append(link(f.label + size, a.browser_download_url,
    $('g-mine').childElementCount ? 'button' : 'button primary'));
}
if (!assets.length) $('g-all').append(link('See the downloads on GitHub', RELEASES));
if (os && !$('g-mine').childElementCount) $('g-mine').append(link('Download from GitHub', RELEASES, 'button primary'));
