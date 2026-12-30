// Reports about our apps: how many issues each has open, and whom it works for (issue 204). They are issues of the apps
// repository, sorted and counted there (its .github/scripts/app-issues.mjs) into one small file, so a visit here asks GitHub's
// API for nothing. No file, no numbers: the links stay.
const REPO = 'https://github.com/MegaTheLEGEND/UV-5R-Mini-Apps';
export const COUNTS = 'https://raw.githubusercontent.com/MegaTheLEGEND/UV-5R-Mini-Apps/stats/issues.json';

export async function loadCounts(get = u => fetch(u)) {
  try {
    const r = await get(COUNTS), j = r.ok ? await r.json() : null;
    if (!j?.apps || typeof j.apps !== 'object') return {};
    const apps = { ...j.apps };           // and the thumbs tapped on the cards, from the tally files' counts
    for (const [slug, name] of Object.entries(j.names || {})) {
      const up = whole(j.installs?.['vote-up-' + slug]), down = whole(j.installs?.['vote-down-' + slug]);
      if (up || down) apps[name] = { open: 0, works: {}, ...apps[name], up, down };
    }
    return apps;
  } catch { return {}; }
}

const whole = v => Number.isInteger(v) && v > 0 ? v : 0;
// { open, works, radios: 'NRF 1, NRFB 2' } of an app
export function countOf(apps, name) {
  const a = Object.hasOwn(apps, name) ? apps[name] || {} : {}, w = a.works || {}, nrf = whole(w.NRF), nrfb = whole(w.NRFB);
  return { open: whole(a.open), works: nrf + nrfb, radios: [nrf && 'NRF ' + nrf, nrfb && 'NRFB ' + nrfb].filter(Boolean).join(', ') };
}

// thumbs up: the taps, and the reports on GitHub that it works. Down: the taps
export function votesOf(apps, name) {
  const a = Object.hasOwn(apps, name) ? apps[name] || {} : {};
  return { up: countOf(apps, name).works + whole(a.up), down: whole(a.down) };
}

const query = q => Object.entries(q).filter(([, v]) => v).map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&');
export const issuesUrl = name => `${REPO}/issues?${query({ q: `is:issue is:open label:"app: ${name}"` })}`;
// the form that says it works, with what the page knows filled in (nothing is sent before the person does)
export const reportUrl = (name, version = '', firmware = '') => `${REPO}/issues/new?${query({
  template: 'app-works.yml', title: name + ': works', app: name, version, firmware })}`;
