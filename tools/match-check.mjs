#!/usr/bin/env node
// How the matchmaker spreads its picks: plays the stored tracking of the test clips through the real face code.
//   node tools/match-check.mjs            node tools/match-check.mjs --moods
import fs from 'node:fs'; import { build } from 'vite';
const CLIPS = process.env.CLIPS ?? '/home/user/vibe-test/clips';
fs.writeFileSync('/tmp/match-entry.ts', `export * from '${process.cwd()}/src/match.ts'; export { FaceBook } from '${process.cwd()}/src/core/faces.ts';`);
await build({ configFile: false, logLevel: 'error', root: process.cwd(), build: { outDir: '/tmp/match-build', emptyOutDir: true, minify: false, lib: { entry: '/tmp/match-entry.ts', formats: ['es'], fileName: 'm' }, rollupOptions: {} } });
const f = fs.readdirSync('/tmp/match-build').find((x) => /^m\.(m?js)$/.test(x)), { FaceBook, Impression, Matchmaker, TASTE } = await import('/tmp/match-build/' + f);
const ids = Object.keys(TASTE), room = { bright: 0.55, warm: 0.55, colour: 0.4, contrast: 0.5 };
const PHASES = [['neutral', 0, 0.55], ['smile', 0.7, 1.3], ['surprise', 1.5, 2.2], ['frown+squint', 2.4, 3.05], ['kiss', 3.3, 3.95], ['sleepy', 4.3, 5.1], ['wink', 5.2, 5.7]];
const load = (c) => JSON.parse(fs.readFileSync(`${CLIPS}/${c}/track.json`));
function trait(track, a, b) {
  const book = new FaceBook(), im = new Impression(), dt = 1 / track.fps, n = track.frames.length;
  for (let i = Math.round((a - 2.5) * track.fps); i < b * track.fps; i++) { const fr = track.frames[((i % n) + n) % n]; book.update(fr.faces.map((x) => ({ lm: Float32Array.from(x.lm), bs: x.bs })), track.width, track.height, dt); book.tick(dt, 1); if (i >= a * track.fps && book.list[0]) im.add(book.list[0], dt); }
  return im.traits(room, 1, new Date(2027, 5, 1));
}
const total = {};
for (const [name, a, b] of PHASES) {
  const count = {}; const sum = {};
  for (const c of ['ana', 'zoe', 'tom', 'kai', 'leo', 'sam', 'mia', 'gus', 'yui']) {
    const t = trait(load(c), a, b); for (const k in t) sum[k] = (sum[k] ?? 0) + t[k] / 9;
    const m = new Matchmaker(ids); for (let i = 0; i < 200; i++) { const id = m.rank(t)[0].id; count[id] = (count[id] ?? 0) + 1 / 18; total[id] = (total[id] ?? 0) + 1 / 126; }
  }
  console.log(name.padEnd(13), Object.entries(count).sort((x, y) => y[1] - x[1]).slice(0, 8).map(([k, v]) => `${k} ${v.toFixed(0)}%`).join('  '));
  console.log(' '.repeat(13), Object.entries(sum).filter(([k, v]) => v > 0.12 && !/^(still|bright|warm|colour|contrast|grey)$/.test(k)).map(([k, v]) => `${k} ${v.toFixed(2)}`).join('  '));
}
console.log('all'.padEnd(13), ids.map((k) => `${k} ${(total[k] ?? 0).toFixed(1)}`).join('  '));
// A party: nine calm-ish faces in a row, with memory of what was shown.
const t = trait(load('ana'), 0, 0.55), m = new Matchmaker(ids), seq = []; for (let i = 0; i < 16; i++) { const id = m.rank(t)[0].id; m.shown(id); seq.push(id); } console.log('calm evening ', seq.join(' '));
