/** Service worker: a full offline copy. A new version waits until the app is next opened and nobody is using it. */
export function registerWorker(idle: () => boolean, songs: string) {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return { cacheRest: () => {} };
  const had = !!navigator.serviceWorker.controller;
  const reg = navigator.serviceWorker.register('./sw.js').then((r) => {
    // Found waiting while still on the start screen: switch over now, before anything has begun.
    void r.update().catch(() => {});
    if (r.waiting && had && idle()) { navigator.serviceWorker.addEventListener('controllerchange', () => { if (idle()) location.reload(); }, { once: true }); r.waiting.postMessage('take-over'); }
    return r;
  }).catch((e) => { console.warn('No offline copy:', e); return null; });
  // On mobile data the songs are left out: each one is kept once it has played.
  return { cacheRest: () => void reg.then(async (r) => { if ((navigator as any).connection?.saveData) return; await navigator.serviceWorker.ready; r?.active?.postMessage(`cache-rest ${songs}${(navigator as any).connection?.type === 'cellular' ? ' no-songs' : ''}`); }) };
}
