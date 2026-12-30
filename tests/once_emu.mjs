// "Run once" on the Apps page: an app sent by the page's own lib/updater.js opens on the built image in the emulator without a
// restart, straight in the main flash: it is in the menu and not on the shelf, comes back from the menu, and is gone after a restart,
// when a second one comes, and when an installed app needs its place. A yes to running is no yes to installing.
//   make ufw ...; node tests/once_emu.mjs   (needs build/site and UV-5R-Mini-Apps)
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { LineLink } from '../web/lib/remote.js';
import { radioInfo, askRadio, waitMenu, runOnce, canRun, bye } from '../web/lib/updater.js';
import { forShelf } from '../web/lib/userapp.js';
import { buildExtra, appCode, extImage } from './userbuild.mjs';
import { PYTHON, ISA } from './python.mjs';

let bad = 0;
const check = (ok, what) => { bad += !ok; console.log((ok ? 'ok    ' : 'FAIL  ') + what); return ok; };
class Emu extends LineLink {
  constructor(ext) {
    super();
    this.p = spawn(PYTHON, ['emu/boot_chain.py', '--isa', ISA, '--serve', '--bt', '--calib', ...(ext ? ['--ext', ext] : [])], { stdio: ['pipe', 'pipe', 'inherit'] });
    createInterface({ input: this.p.stdout }).on('line', l => {
      if (/OUTSIDE/.test(l)) check(false, l);
      else if (l !== '.' && l[0] !== '#') this.gotText(l + '\n');
    });
  }
  async write(b) { const t = new TextDecoder().decode(b).replace(/\r\n/, '\n'); this.p.stdin.write(t + '\n\n' + (t.startsWith('!up state') ? 'KEY 5\n' + '\n'.repeat(30) : '')); }
  cmd(c) { return super.cmd(c, 300000); }
  async state() { return (await this.cmd('state'))[0]; }
  async up() { return Number(/up_ms (\d+)/.exec(await this.state())[1]); }
  async wait(ms) { const t = await this.up(); while (await this.up() - t < ms) for (let i = 0; i < 20; i++) await this.cmd('ping'); }
  async key(k, ms = 70) { await this.cmd(`key ${k} ${ms}`); await this.wait(ms + 150); }
  async home() { for (let i = 0; i < 6 && !(await this.state()).includes('screen MAIN'); i++) await this.key('EXIT'); }
  async is(what, why) { const s = await this.state(); return check(s.includes(what), `${why}: ${s}`); }
  say(l) { this.p.stdin.write(l + '\n'); }
  end() { this.p.stdin.write('QUIT\n'); this.p.kill(); }
}
const r = new Emu(), have = await radioInfo(r);
check(canRun(have), 'the radio says that it can: caps ' + have.caps.toString(16));
const room = { ...have, shelf: { ...have.shelf, free: 255 } };
const app = async n => { const b = await buildExtra(n); return forShelf(b.data, room, b.name, appCode(n)); };
const calc = await app('calc'), p25 = await app('p25');
const ask = async m => { await askRadio(r, false, 1, 'RUN: ' + m.name); check(await waitMenu(r) === 'go', 'MENU on the radio for ' + m.name); };
const ms = await r.up();

await ask(calc);
let no = '';
try { await r.cmd(`up xmod ${calc.size.toString(16)} ${calc.crc.toString(16)}`); } catch (e) { no = e.message + (e.lines || []).join(); }
check(/ask first/.test(no), 'a yes to running installs nothing: ' + no);
await runOnce(r, calc);
await r.wait(1500);
await r.is('app CALC', 'it opens');
check(await r.up() > ms, 'without a restart');
for (const k of ['1', '2', 'UP', '3', 'MENU']) await r.key(k);
await r.is('app CALC', 'it runs');
let now = await radioInfo(r);
check(!now.ext.length && now.shelf.free === have.shelf.free, 'nothing is installed, no room taken');
await r.home();
await r.is('screen MAIN', 'EXIT leaves it');
try { await r.cmd('open CALC'); } catch { /* */ }
await r.wait(1200);
await r.is('app CALC', 'it opens again from the menu');
await r.home();

await ask(p25);                             // bigger than the run slot, and it takes the first one's place
await runOnce(r, p25);
await r.wait(2500);
await r.is('app P25', 'a big one opens');
await r.home();
let gone = '';
try { await r.cmd('open CALC'); } catch (e) { gone = e.message; }
await r.wait(500);
check(!(await r.state()).includes('app CALC'), 'the first one is gone: ' + gone);
await askRadio(r, false, 1, 'RUN: P25');
await bye(r);
r.say('EXT build/tmp/once_ext.bin');
await r.cmd('ping');
r.end();

const q = new Emu('build/tmp/once_ext.bin');  // the radio switched off and on
now = await radioInfo(q);
check(!now.ext.length, 'after a restart nothing is there');
try { await q.cmd('open P25'); } catch { /* */ }
await q.wait(500);
check(!(await q.state()).includes('app P25'), 'and nothing opens');
q.end();
// installed apps that fill the cache push it out
const own = await Promise.all(['p25p2', 'nxdn', 'dmr'].map(n => buildExtra(n))), z = new Emu(extImage(own, 'build/tmp/once_ext2.bin'));
now = await radioInfo(z);
check(now.ext.length === 3, 'installed: ' + now.ext.map(m => m.name));
await askRadio(z, false, 1, 'RUN: P25');
check(await waitMenu(z) === 'go', 'MENU on the radio');
await runOnce(z, forShelf(p25.data, now, 'P25', appCode('p25')));
await z.wait(2500);
await z.is('app P25 ', 'P25 opens beside them');
await z.home();
for (const m of own) {
  await z.cmd('open ' + m.name);
  await z.wait(2500);
  await z.is(`app ${m.name} `, 'an installed one opens');
  await z.home();
}
try { await z.cmd('open P25'); } catch { /* */ }
await z.wait(800);
check(!(await z.state()).includes('app P25 '), 'P25 has made room for them');
await z.home();
await z.cmd('open ' + own[0].name);
await z.wait(2500);
await z.is(`app ${own[0].name} `, 'the installed ones still open');
z.end();
console.log(bad ? bad + ' FAILED' : 'once_emu: all passed');
process.exit(bad ? 1 : 0);
