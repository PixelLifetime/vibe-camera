#!/usr/bin/env node
// Pictures of vibes on the test people. Needs the preview server: tools/serve.sh
//   node tools/shot.mjs --vibe count --clip ana                       a sheet of six moments
//   node tools/shot.mjs --vibe count,frost --clip trio --at 1,2       several vibes, one per person
//   --at 0.95,1.8   seconds in the clip      --out file.jpg   --w 540   --cols 3
//   --crop x,y,w,h  parts (0..1) of the picture, for a close look at full detail (use with --w 1080)
//   --every 0,3 --out dir   every frame from 0 s to 3 s as dir/0001.jpg (for films)
//   --occluder      shows the hidden head shape   --vibe none   bare picture
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { launch } from './browser.mjs';
const a = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((s) => { const [k, ...v] = s.trim().split(' '); return [k, v.join(' ') || true]; }));
const vibes = String(a.vibe ?? 'none').split(','), clip = a.clip ?? 'ana', every = a.every && String(a.every).split(',').map(Number);
const at = every || String(a.at ?? '0.2,0.95,1.8,2.7,3.6,5.45').split(',').map(Number);
const w = +(a.w ?? 540), wide = clip === 'wide', h = Math.round(wide ? (w * 9) / 16 : (w * 16) / 9);
const out = a.out ?? `/home/user/vibe-test/shots/${vibes.join('-')}-${clip}.jpg`;
const b = await launch(), p = await b.newPage({ viewport: { width: 1200, height: 900 } });
p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|SwiftShader|GL Driver/.test(m.text())) console.log(m.type() + ':', m.text().slice(0, 600)); });
p.on('pageerror', (e) => console.log('page error:', String(e.stack ?? e).slice(0, 900)));
await p.goto((process.env.PREVIEW ?? 'http://localhost:5199') + '/dev/preview.html'); await p.waitForFunction('window.ready', null, { timeout: 30000 });
const r = await p.evaluate((j) => window.run(j), { vibes, clip, at, w, h, every: !!every, occluder: !!a.occluder, lead: a.lead === undefined ? undefined : +a.lead, pre: a.pre ? +a.pre : undefined });
await b.close();
console.log(JSON.stringify(r.info));
const files = every ? out : fs.mkdtempSync('/tmp/shot-'); fs.mkdirSync(files, { recursive: true });
r.shots.forEach((s, i) => fs.writeFileSync(path.join(files, String(i + 1).padStart(4, '0') + '.jpg'), Buffer.from(s.split(',')[1], 'base64')));
if (!every && r.shots.length) {
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const cols = Math.min(+(a.cols ?? 3), r.shots.length), rows = Math.ceil(r.shots.length / cols);
  const crop = a.crop ? (([x, y, cw, ch]) => `crop=iw*${cw}:ih*${ch}:iw*${x}:ih*${y},`)(String(a.crop).split(',').map(Number)) : '';
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', path.join(files, '%04d.jpg'), '-vf', `${crop}tile=${cols}x${rows}:padding=6`, '-frames:v', '1', '-q:v', '3', out]);
  console.log(out);
}
