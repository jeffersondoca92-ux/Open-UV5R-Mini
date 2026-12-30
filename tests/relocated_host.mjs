// An app moved by the page (web/lib/userapp.js relocated, for Run once) is byte for byte the one linked for that address.
//   node tests/relocated_host.mjs   (needs build/site and UV-5R-Mini-Apps)
import { buildApp } from '../web/tools/nodebuild.mjs';
import { relocated } from '../web/lib/userapp.js';
import { checkout, appCode } from './userbuild.mjs';

let bad = 0;
const files = checkout(), RUN = 0x1E56000, BIG = 0x1E6B000;
const shelf = d => ({ run: RUN + d, len: 0x4000, big: BIG + d, blen: 0xC000, free: 255, of: 255, max: 64, cache: 1 });
for (const n of process.argv[2] ? process.argv.slice(2) : ['calc', 'bitchat']) {
  const a = await buildApp('build/site', files, appCode(n), shelf(0));
  for (const d of [-0x4000, 0x7000]) {
    const b = await buildApp('build/site', files, appCode(n), shelf(d)), c = relocated(a.data, a.at, a.at + d);
    const at = c.findIndex((x, i) => x !== b.data[i]), ok = b.at === a.at + d && c.length === b.data.length && at < 0;
    bad += !ok;
    console.log(`${ok ? 'ok    ' : 'FAIL  '}${n}, ${a.data.length} bytes, moved by ${d}${ok ? '' : `: differs from byte ${at}, sizes ${c.length} ${b.data.length}`}`);
  }
}
console.log(bad ? bad + ' FAILED' : 'relocated_host: all passed');
process.exit(bad ? 1 : 0);
