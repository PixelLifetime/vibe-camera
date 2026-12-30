#!/usr/bin/env node
// End-to-end check of the built app in headless Chromium with a film of 3D people as its camera.
//   node tools/e2e.mjs [--nobuild] [--only main,groups,refused,...]     pictures go to /home/user/vibe-test/ui/
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import os from 'node:os'; import { execSync } from 'node:child_process';
import chromium from '@sparticuz/chromium'; import { chromium as pw } from 'playwright-core';
const args = process.argv.slice(2), only = args.includes('--only') ? args[args.indexOf('--only') + 1].split(',') : null;
const OUT = '/home/user/vibe-test/ui', CLIPS = process.env.CLIPS ?? '/home/user/vibe-test/clips', DIST = path.resolve(process.env.DIST ?? 'dist-e2e');
fs.mkdirSync(OUT, { recursive: true });
if (!args.includes('--nobuild')) { execSync(`node tools/copy-tracker.mjs && npx vite build --outDir ${DIST} --emptyOutDir --logLevel error && node tools/make-sw.mjs ${DIST}`, { stdio: 'inherit' }); }
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', webmanifest: 'application/manifest+json', wasm: 'application/wasm', woff2: 'font/woff2', png: 'image/png', svg: 'image/svg+xml', ogg: 'audio/ogg', m4a: 'audio/mp4', task: 'application/octet-stream' };
let down = false, block = null, served = 0;
const server = http.createServer((q, s) => {
  if (down || block?.test(q.url)) return q.socket.destroy();
  let f = path.join(DIST, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html';
  if (!f.startsWith(DIST) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); }
  served++; s.writeHead(200, { 'content-type': TYPES[f.split('.').pop()] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(s);
});
await new Promise((ok) => server.listen(0, ok)); const port = server.address().port, URL_ = `http://localhost:${port}/`;
const exe = await chromium.executablePath(), drop = /single-process|disable-web-security|AudioService|no-zygote/;
const results = []; const check = (name, ok, note = '') => { results.push({ name, ok, note }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${note !== '' ? '  ' + note : ''}`); };
const log = [];
async function open({ netlog, clip, view = { width: 412, height: 915 }, refuse = false, dir, scale = 1.5, camera = true, ua, chip }) {
  const flags = [...chromium.args.filter((a) => !drop.test(a)), '--autoplay-policy=user-gesture-required', ...(camera ? ['--use-fake-device-for-media-stream', ...(clip ? [`--use-file-for-fake-video-capture=${CLIPS}/${clip}.mjpeg`] : [])] : [])];
  if (netlog) flags.push(`--log-net-log=${netlog}`, '--net-log-capture-mode=IncludeSensitive');
  if (!refuse && camera) flags.push('--use-fake-ui-for-media-stream');
  const ctx = await pw.launchPersistentContext(dir ?? fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-')), { executablePath: exe, headless: true, args: flags, viewport: view, deviceScaleFactor: scale, hasTouch: true, isMobile: true, acceptDownloads: true, ...(ua ? { userAgent: ua } : {}) });
  const p = ctx.pages()[0] ?? (await ctx.newPage());
  // A phone turns its picture upright by itself; the film is upright already, so the wished size must not crop it.
  await ctx.addInitScript(() => { const md = navigator.mediaDevices, g = md.getUserMedia.bind(md); md.getUserMedia = (c) => { if (c.video?.width && innerWidth < innerHeight) c = { ...c, video: { ...c.video, width: { ideal: 720 }, height: { ideal: 1280 } } }; return g(c); }; });
  await ctx.addInitScript((chip) => {
    window.__workers = 0; window.Worker = new Proxy(window.Worker, { construct(W, a) { window.__workers++; return new W(...a); } });
    if (chip) for (const C of [WebGLRenderingContext, WebGL2RenderingContext]) { const g = C.prototype.getParameter; C.prototype.getParameter = function (k) { return k === 37446 ? chip : g.call(this, k); }; }
  }, chip);
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|SwiftShader|GL Driver|INFO:|OpenGL error checking|XNNPACK|parallel_shader_compile/.test(m.text())) log.push(`${m.type()}: ${m.text().slice(0, 300)}`); });
  p.on('pageerror', (e) => log.push('page error: ' + String(e.stack ?? e).slice(0, 500)));
  return { ctx, p };
}
const GO = '?debug&find=cpu&lock';   // the graphics path is software here and far too slow to be a test
const st = (p) => p.evaluate(() => window.__app.state);
const until = async (p, name, fn, ms) => { const t0 = Date.now(); let last; while (Date.now() - t0 < ms) { last = await st(p); if (fn(last)) { return { s: last, ms: Date.now() - t0 }; } await new Promise((r) => setTimeout(r, 120)); } return { s: last, ms: null }; };
const pic = async (p, n) => { await p.addStyleTag({ content: '.debug{display:none}' }).catch(() => {}); await p.screenshot({ path: `${OUT}/${n}.png`, timeout: 100000 }); };
const run = async (name, fn) => { if (only && !only.includes(name)) return; console.log(`-- ${name}`); try { await fn(); } catch (e) { check(name + ' ran through', false, String(e).slice(0, 300)); } };

await run('main', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-')), { ctx, p } = await open({ clip: 'ana', dir });
  await p.goto(URL_ + GO); await p.waitForTimeout(1500); await pic(p, '01-start');
  await p.click('.big'); await p.waitForTimeout(250); await pic(p, '02-loading');
  let r = await until(p, 'live', (s) => s.state === 'live', 60000); check('camera opens and tracker loads', !!r.ms, JSON.stringify(r.s?.timing));
  r = await until(p, 'face', (s) => s.faces > 0, 15000); check('face found', !!r.ms, `${r.ms} ms after the camera`);
  await p.waitForTimeout(300); await pic(p, '03-looking');
  r = await until(p, 'show', (s) => s.people[0]?.state === 'show', 20000); check('vibe chosen', !!r.ms, `${r.s?.lead} after ${r.ms} ms`);
  await p.waitForTimeout(1200); await pic(p, '04-reveal');
  r = await until(p, 'music', (s) => s.playing && s.audio.running && s.audio.level > 0.005, 12000); check('music plays', !!r.ms, `${r.s?.playing}, level ${r.s?.audio.level.toFixed(3)}, clock ${r.s?.audio.time.toFixed(1)} s`);
  await p.waitForTimeout(3000); const a = await st(p); await pic(p, '05-live'); check('keeps running', a.draw.fps > 0, `software rendering: draws ${a.draw.fps.toFixed(1)}/s (${a.draw.ms.toFixed(0)} ms of script), finds ${a.find.rps.toFixed(1)}/s, ${a.find.ms.toFixed(0)} ms each on ${a.find.way}, ratio ${a.draw.ratio.toFixed(2)}, ${a.draw.locked ? 'locked' : 'live'}`);
  const before = (await st(p)).people[0]; await p.touchscreen.tap(206, 380); await p.waitForTimeout(500); await pic(p, '06-reroll');
  r = await until(p, 'reroll', (s) => s.people[0]?.state === 'show' && (s.people[0].t < before.t || s.lead !== before.vibe), 15000); check('tap rerolls', !!r.ms, `${before.vibe} -> ${r.s?.lead}`);
  await p.waitForTimeout(1500);
  await p.click('[aria-label="All vibes"]'); await p.waitForTimeout(500); await pic(p, '07-list'); const n = await p.locator('.tile').count(); check('list opens', n > 0, `${n} vibes`);
  await p.locator('.tile').first().click(); await p.waitForTimeout(400); check('list closes', (await p.locator('.drawer').count()) === 0);
  await until(p, 'x', (s) => s.people[0]?.state === 'show', 15000); await p.waitForTimeout(1500);
  const box = await p.locator('.shutter').boundingBox(), cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  await p.touchscreen.tap(cx, cy); r = await until(p, 'photo', (s) => s.shot?.kind === 'photo', 8000); await p.waitForTimeout(700); await pic(p, '08-photo'); check('photo', !!r.ms, JSON.stringify(r.s?.shot));
  if (r.s?.shot) { const b64 = await p.evaluate(async () => { const b = new Uint8Array(await window.__app.shot.blob.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); }); fs.writeFileSync(`${OUT}/photo.jpg`, Buffer.from(b64, 'base64')); }
  const dl = p.waitForEvent('download', { timeout: 5000 }).catch(() => null); await p.locator('.act', { hasText: 'Save' }).click(); const d = await dl; check('photo saves', !!d, d?.suggestedFilename());
  await p.click('[aria-label="Back to the camera"]'); await p.waitForTimeout(600); check('back to the camera', !(await st(p)).halted);
  await p.mouse.move(cx, cy); await p.mouse.down(); await p.waitForTimeout(2600); await pic(p, '09-recording'); await p.mouse.up();
  r = await until(p, 'clip', (s) => s.shot?.kind === 'clip', 10000); await p.waitForTimeout(700); await pic(p, '10-clip'); check('clip', !!r.ms && r.s.shot.size > 20000, JSON.stringify(r.s?.shot));
  if (r.s?.shot) { const b64 = await p.evaluate(async () => { const b = new Uint8Array(await window.__app.shot.blob.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); }); fs.writeFileSync(`${OUT}/clip.webm`, Buffer.from(b64, 'base64'));
    try { const o = execSync(`ffmpeg -hide_banner -i ${OUT}/clip.webm 2>&1 | grep Stream || true`).toString(); check('clip has picture and sound', /Video/.test(o) && /Audio/.test(o), o.replace(/\s+/g, ' ').trim().slice(0, 200)); } catch { /* no ffmpeg */ } }
  await p.click('[aria-label="Back to the camera"]'); await p.waitForTimeout(500);
  await p.click('[aria-label="Turn sound off"]'); await p.waitForTimeout(500); await pic(p, '11-muted');
  // offline: wait for the whole copy, then cut the server
  const cached = async () => p.evaluate(async () => { const c = await caches.open('vibe-camera'); return (await c.keys()).length; }); let k = 0; for (let i = 0; i < 60; i++) { const x = await cached(); if (x === k && i > 8) break; k = x; await p.waitForTimeout(700); }
  down = true; server.closeAllConnections?.(); await p.reload(); await p.waitForTimeout(700); check('start screen opens offline', await p.locator('.big').isVisible(), `${k} files stored`);
  await p.click('.big'); r = await until(p, 'live', (s) => s.people[0]?.state === 'show', 60000); check('works offline', !!r.ms, `${r.s?.lead}`); check('mute is remembered', await p.locator('[aria-label="Turn sound on"]').isVisible());
  down = false; await ctx.close();
});
// The browser's own network record holds each request, whoever made it: page, workers, service worker, and on closing.
await run('private', async () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'net-')), 'net.json'), { ctx, p } = await open({ clip: 'ana', scale: 1, netlog: file }); await p.goto(URL_ + GO); await p.click('.big');
  const r = await until(p, 'show', (s) => s.people[0]?.state === 'show', 45000), t0 = Date.now(); await p.waitForTimeout(70000); const s = await st(p); check('tracks for over a minute', !!r.ms && s.faces > 0, `${Math.round((Date.now() - t0) / 1000)} s`);
  await p.close(); await new Promise((ok) => setTimeout(ok, 2500)); await ctx.close(); await new Promise((ok) => setTimeout(ok, 1000));
  const hosts = {}; for (const m of fs.readFileSync(file, 'utf8').matchAll(/"url":"((?:https?|wss?):\/\/[^"\/]+)/g)) hosts[m[1]] = (hosts[m[1]] ?? 0) + 1;
  const other = Object.keys(hosts).filter((h) => h !== `http://localhost:${port}`); check('contacts no address but its own', hosts[`http://localhost:${port}`] > 20 && !other.length, JSON.stringify(hosts));
});
await run('groups', async () => {
  const { ctx, p } = await open({ clip: 'five', scale: 1 }); await p.goto(URL_ + GO); await p.click('.big');
  let r = await until(p, 'faces', (s) => s.faces >= 4, 90000); check('several faces', !!r.ms, `${r.s?.faces} people`); await p.waitForTimeout(500); await pic(p, '12-group-looking');
  r = await until(p, 'all', (s) => s.people.filter((x) => x.state === 'show').length >= 4, 100000); await p.waitForTimeout(1500); const s = await st(p); await pic(p, '13-group');
  const v = s.people.map((x) => x.vibe); check('each has a vibe', !!r.ms, v.join(' ')); check('vibes differ', new Set(v.filter(Boolean)).size === v.filter(Boolean).length, v.join(' ')); check('group speed', true, `software rendering: draws ${s.draw.fps.toFixed(1)}/s, finds ${s.find.rps.toFixed(1)}/s, ${s.find.ms.toFixed(0)} ms each`);
  await ctx.close();
});
await run('empty', async () => {
  const { ctx, p } = await open({ clip: 'empty' }); await p.goto(URL_); await p.click('.big'); await p.waitForSelector('.note', { timeout: 60000 }); check('hint when nobody is in view', true); await p.waitForTimeout(400); await pic(p, '14-nobody'); await ctx.close();
});
await run('refused', async () => {
  const { ctx, p } = await open({ clip: 'ana', refuse: true }); await p.goto(URL_);
  await p.evaluate(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no', 'NotAllowedError')); }); await p.click('.big'); await p.waitForSelector('.trouble', { timeout: 15000 }); await p.waitForTimeout(300); await pic(p, '15-refused'); check('refused camera screen', (await p.locator('.trouble h2').textContent()).includes('blocked'));
  await p.evaluate(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no', 'NotFoundError')); }); await p.click('.trouble .big'); await p.waitForFunction(() => document.querySelector('.trouble h2')?.textContent.includes('No camera'), null, { timeout: 15000 }); await pic(p, '16-none'); check('no camera screen', true); await ctx.close();
});
await run('front', async () => {
  const { ctx, p } = await open({ clip: 'sam', scale: 1 }); await p.goto(URL_ + GO); await p.click('.big'); await until(p, 'show', (s) => s.people[0]?.state === 'show', 60000);
  await p.evaluate(() => { const b = document.querySelector('[aria-label="Switch camera"]'); b.hidden = false; b.click(); }); await p.waitForTimeout(1200); const r = await until(p, 'show', (s) => s.people[0]?.state === 'show' && s.people[0].reveal === 1, 60000); await p.waitForTimeout(500); await pic(p, '20-front'); check('front camera, mirrored', !!r.ms, r.s?.lead); await ctx.close();
});
await run('landscape', async () => {
  const { ctx, p } = await open({ clip: 'wide', view: { width: 915, height: 412 } }); await p.goto(URL_ + GO); await p.waitForTimeout(1200); await pic(p, '17-start-landscape'); await p.click('.big');
  const r = await until(p, 'show', (s) => s.people[0]?.state === 'show', 60000); await p.waitForTimeout(1300); await pic(p, '18-live-landscape'); check('landscape', !!r.ms); await p.click('[aria-label="All vibes"]'); await p.waitForTimeout(400); await pic(p, '19-list-landscape'); await ctx.close();
});
// The detector breaks on purpose, in each way a phone's can. The camera picture has to go on, and another way has to take over.
// Counts the time without a new picture while the page itself was running: this computer's software graphics stop it for
// seconds at times, with or without a fault.
const gaps = (p, ms) => p.evaluate((ms) => new Promise((ok) => { const t0 = performance.now(), from = window.__app.state.shows; let n = from, still = 0, worst = 0, tick = t0, busy = 0; (function look() { const now = performance.now(), dt = now - tick, k = window.__app.state.shows; tick = now; busy = Math.max(busy, dt); still += Math.min(300, dt); worst = Math.max(worst, still); if (k !== n) { n = k; still = 0; } now - t0 < ms ? requestAnimationFrame(look) : ok({ worst: Math.round(worst), pictures: n - from, computerBusy: Math.round(busy) }); })(); }), ms);
const breaks = (name, find, fault, want, more = 45000) => run(name, async () => {
  const { ctx, p } = await open({ clip: 'sam', scale: 0.75 }); await p.goto(`${URL_}?debug&find=${find}&fault=${fault}`); await p.waitForTimeout(500); await p.click('.big');
  let r = await until(p, 'live', (s) => s.state === 'live', 50000); check(`${fault}: camera opens`, !!r.ms, `${r.s?.find.way} after ${r.ms} ms`);
  const moving = gaps(p, 14000); r = await until(p, 'other', (s) => want.includes(s.find.way), more); check(`${fault}: ${want.join(' or ')} takes over`, !!r.ms, (r.s?.find.notes ?? []).join(' | '));
  const g = await moving; check(`${fault}: picture keeps moving`, g.worst < 1500 && g.pictures > 8, JSON.stringify(g));
  r = await until(p, 'faces', (s) => s.faces > 0 && !s.find.stale && s.people[0]?.state === 'show', 20000); check(`${fault}: vibe is back`, !!r.ms, r.s?.lead ?? ''); await ctx.close();
});
// Nothing broken, for comparison: how long this computer's software graphics hold the picture up anyway.
await breaks('sound-gpu', 'gpu', 'gpu:none', ['gpu']);
await breaks('sound-cpu', 'cpu', 'cpu:none', ['cpu']);
await breaks('cpu-throw', 'cpu', 'cpu:throw:2', ['plain']);
await breaks('cpu-hang', 'cpu', 'cpu:hang:2', ['plain'], 45000);
await breaks('cpu-nan', 'cpu', 'cpu:nan:2', ['plain']);
await breaks('cpu-wild', 'cpu', 'cpu:wild:2', ['plain']);
await breaks('gpu-throw', 'gpu', 'gpu:throw:1', ['cpu']);
await breaks('gpu-hang', 'gpu', 'gpu:hang:1', ['cpu']);
await breaks('gpu-nan', 'gpu', 'gpu:nan:1', ['cpu']);
await breaks('gpu-shift', 'gpu', 'gpu:shift:-1', ['cpu']);
await breaks('worker-mute', 'cpu', 'cpu:mute', ['plain']);
await breaks('no-worker', 'cpu', 'cpu:start,plain:start', ['page']);
await run('slow', async () => {
  const { ctx, p } = await open({ clip: 'sam', scale: 0.75 }); await p.goto(`${URL_}?debug&find=cpu&fault=cpu:slow:0`); await p.waitForTimeout(500); await p.click('.big'); const r = await until(p, 'show', (s) => s.people[0]?.state === 'show', 50000), g = await gaps(p, 5000), s = await st(p);
  check('slow detection: the picture runs on ahead', !!r.ms && !s.draw.locked && g.worst < 1200, `${s.find.ms.toFixed(0)} ms each, ${JSON.stringify(g)}`); await ctx.close();
});
await run('hopeless', async () => {
  const { ctx, p } = await open({ clip: 'sam', scale: 1 }); await p.goto(`${URL_}?debug&find=cpu&fault=all:throw:3`); await p.waitForTimeout(500); await p.click('.big'); await p.waitForSelector('.trouble', { timeout: 100000 }); await p.waitForTimeout(400); await pic(p, '21-hopeless');
  const t = await p.locator('.trouble').innerText(); check('nothing works: says so, with details', /can.t find faces/i.test(t) && /Graphics:/.test(t) && /detection failed/.test(t) && !/20 MB/.test(t), t.split('\n').slice(-9).join(' | '));
  await p.evaluate(() => history.replaceState(null, '', '?debug')); await p.click('.trouble .big'); const r = await until(p, 'again', (s) => s.state === 'live' || s.state === 'trouble', 40000); check('Try again starts over', !!r.ms, r.s?.state); await ctx.close();
});
await run('switch', async () => {
  const { ctx, p } = await open({ clip: 'sam', scale: 1 }), kept = () => p.evaluate(() => localStorage.getItem('finder')), on = () => p.locator('.seg [aria-checked=true]').innerText();
  await p.goto(URL_ + '?debug'); check('the switch starts on Auto', (await on()) === 'Auto'); await p.click('.seg [data-n=safe]'); await pic(p, '23-switch'); check('a tap is kept on this phone', (await on()) === 'Safer' && (await kept()) === 'safe');
  await p.click('.big'); let r = await until(p, 'live', (s) => s.state === 'live', 40000); check('Safer uses the processor', r.s?.find.way === 'cpu');
  await p.goto(URL_ + '?debug&find=plain'); check('kept after closing', (await on()) === 'Safer'); await p.click('.big'); r = await until(p, 'live', (s) => s.state === 'live', 40000); check('an address that asks for a way wins', r.s?.find.way === 'plain'); await ctx.close();
});
await run('known-chip', async () => {
  const { ctx, p } = await open({ clip: 'sam', scale: 1, chip: 'ANGLE (Qualcomm, Adreno (TM) 830, OpenGL ES 3.2)' }); await p.goto(URL_ + '?debug&fault=cpu:slow:-1'); await p.waitForTimeout(400); await p.click('.big'); const r = await until(p, 'live', (s) => s.state === 'live', 50000), n = await p.evaluate(() => window.__workers);
  check('Auto on the graphics chip that failed: processor, chip not tried', r.s?.find.way === 'cpu' && n === 1, `${r.s?.find.way}, ${n} tried`); await ctx.close();
});
await run('auto', async () => {
  const { ctx, p } = await open({ clip: 'sam', scale: 1 }); await p.goto(URL_ + '?debug&fault=cpu:slow:-1,gpu:shift:-1'); await p.waitForTimeout(400); await p.click('.big'); const r = await until(p, 'live', (s) => s.state === 'live', 50000), n = await p.evaluate(() => window.__workers);
  check('Auto tries the chip when the processor is slow, and turns it down for wrong points', r.s?.find.way === 'cpu' && n === 2, `${r.s?.find.way}, ${n} tried, ${r.s?.find.notes}`); await ctx.close();
});
await run('trouble-switch', async () => {
  const { ctx, p } = await open({ clip: 'sam', scale: 1 }); await p.goto(URL_ + '?debug&fault=all:start'); await p.waitForTimeout(400); await p.click('.big'); await p.waitForSelector('.trouble', { timeout: 50000 }); await p.click('.trouble .seg [data-n=safe]'); await p.waitForTimeout(300); await pic(p, '24-trouble-switch');
  check('the switch works on the trouble screen', (await p.locator('.seg [aria-checked=true]').innerText()) === 'Safer'); await p.evaluate(() => { window.__app.faults(''); }); await p.click('.trouble .big'); const r = await until(p, 'live', (s) => s.state === 'live', 40000); check('and Try again uses it, without reloading', r.s?.find.way === 'cpu'); await ctx.close();
});
await run('iphone', async () => {
  const { ctx, p } = await open({ clip: 'sam', scale: 1, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1', view: { width: 393, height: 760 } }); await p.goto(URL_ + GO); await p.click('.big'); const r = await until(p, 'show', (s) => s.people[0]?.state === 'show', 40000);
  await p.evaluate(() => window.__app.hint()); await p.waitForTimeout(500); await pic(p, '25-iphone-hint'); const t = await p.locator('.install').innerText(); check('iPhone: how to add it to the home screen', !!r.ms && /Share/.test(t) && /Add to Home Screen/.test(t)); await p.click('.install .yes'); check('the hint closes', (await p.locator('.install').count()) === 0); await ctx.close();
});
await run('no-download', async () => {
  const { ctx, p } = await open({ clip: 'sam', scale: 1 }); block = /face_landmarker\.task/; await p.goto(URL_ + '?debug'); await p.waitForTimeout(500); await p.click('.big'); await p.waitForSelector('.trouble', { timeout: 25000 }); const t = await p.locator('.trouble').innerText(); check('broken download is named as one', /download/i.test(t) && /20 MB/.test(t)); await pic(p, '22-no-download');
  block = null; await p.click('.trouble .big'); const r = await until(p, 'live', (s) => s.state === 'live', 40000); check('works on the next try', !!r.ms); await ctx.close();
});
await run('all', async () => {
  // Rolls on until the round is over: every vibe, with its real song, in the finished app.
  const { ctx, p } = await open({ clip: 'ana', scale: 0.6 }); await p.goto(URL_ + GO); await p.click('.big'); const seen = [], songs = new Set(), t0 = Date.now(), ALL = fs.readdirSync('src/vibes').filter((f) => f.endsWith('.ts')).length; let left = null;
  while (seen.length < ALL + 1 && Date.now() - t0 < 560000) { const n = seen.length, r = await until(p, 'next', (s) => s.people[0]?.state === 'show' && (s.reveals > n), 70000); if (!r.ms && r.ms !== 0) break; seen.push(r.s.lead); const m = await until(p, 'song', (s) => s.playing === s.lead, 9000); if (m.s?.playing === r.s.lead) songs.add(r.s.lead); if (n === ALL - 1) left = r.s.left; console.log(n + 1, r.s.lead, m.s?.playing === r.s.lead ? '' : 'NO SONG', JSON.stringify(m.s?.mem)); await p.evaluate(() => window.__app.director.reroll()); }
  check('as many rolls as vibes, all different', new Set(seen.slice(0, ALL)).size === ALL, `${new Set(seen.slice(0, ALL)).size} of ${ALL}`); check('each with its own song', songs.size === ALL, `${songs.size}`); check('then a new round', left === ALL && seen.length === ALL + 1, `${left} to come, next is ${seen[ALL]}`); await ctx.close();
});
server.close();
if (log.length) console.log('\nconsole:\n' + [...new Set(log)].slice(0, 20).join('\n'));
const bad = results.filter((r) => !r.ok).length; console.log(`\n${results.length - bad} of ${results.length} checks passed`); process.exit(bad ? 1 : 0);
