#!/usr/bin/env node
// Writes dist/sw.js: the list of every file with its fingerprint, and the small program that serves them offline.
// First the app and the face tracker; songs and vibes follow in the background once the camera runs.
import fs from 'node:fs'; import path from 'node:path'; import { createHash } from 'node:crypto';
const dist = process.argv[2] ?? 'dist', all = [];
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else all.push(path.relative(dist, f).split(path.sep).join('/')); } })(dist);
const skip = /(^sw\.js$|\.map$|^\.nojekyll$)/;
const files = Object.fromEntries(all.filter((f) => !skip.test(f)).sort().map((f) => [f, createHash('sha256').update(fs.readFileSync(path.join(dist, f))).digest('hex').slice(0, 12)]));
// Vibes are split into files of their own; the page itself, its start-up code, fonts and tracker must be there first.
const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
const vibes = new Set(fs.existsSync('src/vibes') ? fs.readdirSync('src/vibes').map((f) => f.replace(/\.ts$/, '')) : []);
const later = Object.keys(files).filter((f) => f.startsWith('music/') || f.includes('NOTICE') || (!html.includes(f) && vibes.has(path.basename(f).split('-')[0])));
const first = Object.keys(files).filter((f) => !later.includes(f));
const version = createHash('sha256').update(JSON.stringify(files)).digest('hex').slice(0, 10);
fs.writeFileSync(path.join(dist, 'sw.js'), `// Made by tools/make-sw.mjs. Version ${version}
const FILES = ${JSON.stringify(files)};
const FIRST = ${JSON.stringify(first)};
const CACHE = 'vibe-camera';
const HOME = self.registration.scope;
const key = (f) => new URL(f + '?v=' + FILES[f], HOME).href;
async function fetchInto(cache, f) {
  if (await cache.match(key(f))) return;                       // unchanged since the last version: nothing to download
  const r = await fetch(new URL(f, HOME), { cache: 'no-cache' });
  if (!r.ok) throw new Error(f + ' ' + r.status);
  await cache.put(key(f), r);
}
self.addEventListener('install', (e) => e.waitUntil((async () => { const c = await caches.open(CACHE); for (let i = 0; i < FIRST.length; i += 4) await Promise.all(FIRST.slice(i, i + 4).map((f) => fetchInto(c, f))); })()));
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  const c = await caches.open(CACHE), keep = new Set(Object.keys(FILES).map(key));
  for (const r of await c.keys()) if (!keep.has(r.url)) await c.delete(r);
  await self.clients.claim();
})()));
self.addEventListener('message', (e) => {
  if (e.data === 'take-over') self.skipWaiting();
  const rest = /^cache-rest( ogg| m4a)?( no-songs)?$/.exec(e.data);
  // Each song comes in two formats, and a phone keeps the one it plays.
  if (rest) e.waitUntil((async () => { const c = await caches.open(CACHE), other = rest[1] === ' m4a' ? '.ogg' : '.m4a'; for (const f of Object.keys(FILES)) if (!f.endsWith(other) && !(rest[2] && /\\.(ogg|m4a)$/.test(f))) await fetchInto(c, f).catch(() => {}); })());
});
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (u.origin !== self.location.origin) return e.respondWith(Response.error());   // no other address, for the page or its worker
  if (e.request.method !== 'GET' || !u.href.startsWith(HOME)) return;
  let f = decodeURIComponent(u.href.slice(HOME.length).split(/[?#]/)[0]);
  if (e.request.mode === 'navigate' && !FILES[f]) f = 'index.html';
  if (!FILES[f]) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), hit = await c.match(key(f)); if (hit) return hit;
    const r = await fetch(e.request); if (r.ok && r.status === 200) e.waitUntil(c.put(key(f), r.clone())); return r;
  })());
});
`);
const mb = (l) => (l.reduce((s, f) => s + fs.statSync(path.join(dist, f)).size, 0) / 1e6).toFixed(1);
console.log(`sw.js ${version}: ${first.length} files first (${mb(first)} MB), ${later.length} later (${mb(later)} MB, of which a phone keeps one song format)`);
