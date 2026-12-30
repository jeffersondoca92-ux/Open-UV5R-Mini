// Reports from the apps repository, in the built image in the emulator.   node tests/keep_emu.mjs cw|home
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { readFileSync, writeFileSync } from 'node:fs';
import { LineLink } from '../web/lib/remote.js';
import { readConf, readSection, readOptions, putSetting } from '../web/lib/settings.js';
import { buildExtra, extImage } from './userbuild.mjs';
import { PYTHON, ISA } from './python.mjs';

let bad = 0;
const check = (ok, what) => { bad += !ok; console.log((ok ? 'ok    ' : 'FAIL  ') + what); };

class Emu extends LineLink {
  constructor(ext) {
    super();
    this.p = spawn(PYTHON, ['emu/boot_chain.py', '--isa', ISA, '--serve', '--calib', '--lcd', '--ext', ext], { stdio: ['pipe', 'pipe', 'inherit'] });
    createInterface({ input: this.p.stdout }).on('line', l => {
      if (/OUTSIDE/.test(l)) check(false, l);
      else if (l.startsWith('#read ')) this.got?.(l.split(' ')[2]);
      else if (l !== '.' && l[0] !== '#') this.gotText(l + '\n');
    });
  }
  async write(b) { this.p.stdin.write(new TextDecoder().decode(b).replace(/\r\n/, '\n') + '\n\n'); }
  cmd(c) { return super.cmd(c, 300000); }
  async state() { return (await this.cmd('state'))[0]; }
  async up() { return Number(/up_ms (\d+)/.exec(await this.state())[1]); }
  async wait(ms) { const t = await this.up(); while (await this.up() - t < ms) for (let i = 0; i < 20; i++) await this.cmd('ping'); }
  async key(k, ms = 70) { await this.cmd(`key ${k} ${ms}`); await this.wait(ms + 250); }
  async row(name) { for (const s of (await readConf(this)).sections) { const r = (await readSection(this, s.id)).find(x => x.name === name); if (r) return r; } }
  async set(name, what) { const r = await this.row(name), o = await readOptions(this, r); await putSetting(this, r.id, o.indexOf(what)); await this.wait(500); }
  async dump(file) { this.p.stdin.write(`EXT ${file}\n`); for (let i = 0; i < 5; i++) await this.cmd('ping'); }
  read(name, n) { return new Promise(f => { this.got = f; this.p.stdin.write(`READ ${name} ${n}\n`); this.cmd('ping'); }); }
  end() { this.p.stdin.write('QUIT\n'); this.p.kill(); }
}
const boot = async ext => { const r = new Emu(ext); await r.state(); await r.wait(3000); return r; };
const on = async (r, what, text) => { const s = await r.state(); check(s.includes(text), what + ': ' + s.replace(/ up_ms.*/, '')); };


const which = process.argv[2];
const text = async r => (await r.cmd('screen')).join('\n');
const start = async (r, name) => { await r.set('LAMP PRESS', name); await r.key('EXIT'); await r.key('LAMP'); await r.wait(500); await on(r, name + ' opens', 'app ' + name.replace(/ /g, '_')); };
const file = `build/tmp/keep_${which}`;

if (which === 'cw') {                    // issue 88: the text, the speed and the interval last
  extImage([await buildExtra('cwbeacon')], file + '.bin', null, true);
  let r = await boot(file + '.bin');
  await start(r, 'CW BEACON');
  await r.wait(1500);
  let s = await text(r);
  check(/VVV DE N0CAL/.test(s) && /15 WPM/.test(s), 'the first time: its own text: ' + s.replace(/\s+/g, ' '));
  await r.key('MENU'); for (let i = 0; i < 6; i++) await r.key('*');
  await r.key('2'); await r.wait(1500); await r.key('MENU');
  for (let i = 0; i < 3; i++) await r.key('UP');
  await r.key('#');
  await r.wait(400);
  s = await text(r);
  const line = /VVV DE \S/.exec(s)?.[0];
  check(line && !/N0CAL/.test(s) && /18 WPM/.test(s), 'changed: ' + line);
  await r.wait(5600);
  await r.key('EXIT'); await r.wait(500);
  await r.dump(file + '_1.bin');
  r.end();
  r = await boot(file + '_1.bin');
  await start(r, 'CW BEACON');
  s = await text(r);
  check(s.includes(line) && !/N0CAL/.test(s) && /18 WPM/.test(s), 'after the radio was off: the same text and speed');
  await r.key('2'); await r.key('EXIT'); await r.wait(200);
  r.end();
} else {                                 // issue 47: SIMPLE HOME's choices; issue 58: broadcast FM in an app that can be the home app
  extImage([await buildExtra('simplehome')], file + '.bin', null, true);
  let r = await boot(file + '.bin');
  await start(r, 'SIMPLE HOME');
  const vfo = async digits => { for (const k of digits) await r.key(k); await r.key('MENU'); await r.wait(2500); };
  await r.key('MENU'); await r.wait(400);             // SET AS HOME?: yes
  await vfo('14652');
  check(await r.read('s_parked', 1) === '00', '146.520: the BK4819 receives');
  await vfo('09990');
  await on(r, 'a broadcast station in SIMPLE HOME', 'app SIMPLE_HOME freq 99.900');
  check(await r.read('s_parked', 1) === '01', '99.900: the FM receiver plays, the BK4819 sleeps');
  await r.key('DOWN'); await r.wait(500);
  check(await r.read('s_parked', 1) === '01', 'and on the next step: ' + (await r.state()).slice(0, 45));
  await vfo('14652');
  check(await r.read('s_parked', 1) === '00', 'back on 146.520: the BK4819 again');
  // MENU, V/M: the three choices are the last ones; UP goes round to them
  await r.key('MENU'); await r.key('VM');
  for (let i = 0; i < 3; i++) { await r.key('UP'); await r.key('MENU'); }
  const list = await text(r);
  check(/\* *FREQ AND SIGNAL/.test(list) || /\* *ONE LETTER/.test(list) || /\* *V\/M KEY/.test(list), 'the choices are marked');
  await r.key('EXIT'); await r.key('EXIT'); await r.wait(600);
  const mode = async () => / VFO /.test(await r.state()) ? 'VFO' : 'MR', was = await mode();
  await r.key('VM'); await r.wait(400);
  check(await mode() === was, 'V/M KEY OFF: V/M does nothing');
  r.p.stdin.write('LCD\n');
  await r.wait(5600);
  await r.dump(file + '_1.bin');
  r.end();
  r = await boot(file + '_1.bin');
  await r.key('VM'); await r.wait(400);
  check(await mode() === was, 'and after the radio was off');
  r.end();
}
console.log(bad ? bad + ' FAILED' : 'keep_emu: all passed');
process.exit(bad ? 1 : 0);
