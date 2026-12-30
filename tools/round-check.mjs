#!/usr/bin/env node
// The rule of the round, without a browser: nothing comes back by itself before every other vibe was seen.
import fs from 'node:fs'; import { build } from 'vite';
fs.writeFileSync('/tmp/round-entry.ts', `export * from '${process.cwd()}/src/match.ts';`);
await build({ configFile: false, logLevel: 'error', root: process.cwd(), build: { outDir: '/tmp/round-build', emptyOutDir: true, minify: false, lib: { entry: '/tmp/round-entry.ts', formats: ['es'], fileName: 'm' }, rollupOptions: {} } });
const f = fs.readdirSync('/tmp/round-build').find((x) => /^m\.(m?js)$/.test(x)), { Matchmaker, TASTE, drawLuck, Impression, PLAIN_ROOM } = await import('/tmp/round-build/' + f);
const ids = Object.keys(TASTE), N = ids.length; let bad = 0;
const check = (name, ok, note = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}  ${note}`); if (!ok) bad++; };
const moods = [{}, { smile: 0.9 }, { mouthOpen: 0.9 }, { browDown: 0.8, frown: 0.5 }, { sleepy: 0.9 }, { kiss: 0.8 }, { eyesWide: 0.8, browUp: 0.7 }, { wink: 0.9 }];
const traits = (m) => { const i = new Impression(); i.add({ expr: { smile: 0, mouthOpen: 0, browUp: 0, browDown: 0, browSkew: 0, squint: 0, eyesWide: 0, blinkL: 0, blinkR: 0, sleepy: 0, wink: 0, kiss: 0, cheekPuff: 0, frown: 0, sneer: 0, ...m }, roll: 0, yaw: 0, pitch: 0, energy: 0.1 }, 1); return i.traits(PLAIN_ROOM, 1, new Date(2027, 5, 1)); };
const T = moods.map(traits), any = () => T[Math.floor(Math.random() * T.length)];
let repeats = 0, straight = 0, near = 99, firsts = new Map(), same = 0;
for (let run = 0; run < 400; run++) {
  // The same smile all evening is the hardest case.
  const m = new Matchmaker(ids), t = run % 2 ? T[1] : null, seen = []; let last;
  for (let k = 0; k < N * 3; k++) { const id = m.rank(t ?? any(), [], last, drawLuck())[0].id; seen.push(id); m.shown(id); last = id; }
  for (let r = 0; r < 3; r++) repeats += N - new Set(seen.slice(r * N, r * N + N)).size;
  for (let k = 1; k < seen.length; k++) { if (seen[k] === seen[k - 1]) straight++; const p = seen.lastIndexOf(seen[k], k - 1); if (p >= 0) near = Math.min(near, k - p); }
  if (run % 2 === 0) firsts.set(seen[0], (firsts.get(seen[0]) ?? 0) + 1);
}
check(`${N} choices show ${N} different vibes, in each of 3 rounds`, repeats === 0, '400 runs');
check('none comes straight back', straight === 0, `closest repeat over a new round: ${near} later`);
// How random is it for one and the same face?
for (const [name, k] of [['resting face', 0], ['smile', 1], ['open mouth', 2], ['frown', 3]]) { const c = {}; for (let i = 0; i < 3000; i++) { const id = new Matchmaker(ids).rank(T[k])[0].id; c[id] = (c[id] ?? 0) + 1; } const l = Object.entries(c).sort((a, b) => b[1] - a[1]); console.log(`     first pick, ${name}: ${l.length} different, ` + l.slice(0, 9).map(([a, b]) => `${a} ${(b / 30).toFixed(0)}%`).join(' ')); }
// Five people at once, one vibe broken, some picked by hand.
{ const m = new Matchmaker(ids.filter((x) => x !== 'cat')), worn = [], all = []; for (let k = 0; k < N - 1; k++) { const taken = worn.slice(-4), id = m.rank(any(), taken)[0].id; if (taken.includes(id)) bad++; worn.push(id); all.push(id); m.shown(id); } check(`five people, one vibe missing: ${N - 1} different`, new Set(all).size === N - 1); }
{ const m = new Matchmaker(ids); m.shown('duck'); m.shown('duck'); m.shown('cat'); const all = []; for (let k = 0; k < N - 2; k++) { const id = m.rank(any())[0].id; all.push(id); m.shown(id); } check('picked by hand counts as seen', !all.includes('duck') && !all.includes('cat') && new Set(all).size === N - 2); }
{ const box = {}, store = { getItem: (k) => box[k] ?? null, setItem: (k, v) => { box[k] = v; } }, a = new Matchmaker(ids, store), all = []; for (let k = 0; k < 15; k++) { const id = a.rank(any())[0].id; all.push(id); a.shown(id); } const b = new Matchmaker(ids, store); for (let k = 0; k < N - 15; k++) { const id = b.rank(any())[0].id; all.push(id); b.shown(id); } check('a reload in the middle keeps the round', new Set(all).size === N, `${b.left} left after it`); }
process.exit(bad ? 1 : 0);
