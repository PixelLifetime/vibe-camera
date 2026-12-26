import { defineConfig, type Plugin } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { quietTracker } from './tools/quiet-tracker.ts';

const CLIPS = process.env.CLIPS ?? '/home/user/vibe-test/clips';
/** Test clips for dev/preview.html; not part of the app. */
const clips: Plugin = {
  name: 'clips', apply: 'serve',
  configureServer(s) {
    s.middlewares.use('/clips', (req, res, next) => {
      const f = path.join(CLIPS, decodeURIComponent((req.url ?? '').split('?')[0]));
      if (!f.startsWith(CLIPS) || !fs.existsSync(f)) return next();
      res.setHeader('content-type', f.endsWith('.json') ? 'application/json' : 'image/jpeg');
      fs.createReadStream(f).pipe(res);
    });
  },
};
/** The built page may load from and talk to its own address only. */
const POLICY = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self' blob: data:; img-src 'self' blob: data:; media-src 'self' blob: mediastream:; style-src 'self' 'unsafe-inline'; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'";
const policy: Plugin = { name: 'policy', apply: 'build', transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: POLICY }, injectTo: 'head-prepend' }] };
/** Date and short name of the version, for the small print on the trouble screen. */
const build = (() => { try { return execSync('git log -1 --format="%cd %h" --date=format:%Y-%m-%d', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return 'unknown'; } })();
const size = (f: string) => { try { return fs.statSync(f).size; } catch { return 1; } };
export default defineConfig({
  define: { __BUILD__: JSON.stringify(build), __TRACKER_BYTES__: size('public/mp/vision_wasm_module_internal.wasm') + size('public/models/face_landmarker.task') },
  base: './',
  plugins: [clips, quietTracker(), policy],
  worker: { format: 'es', plugins: () => [quietTracker()] },
  // Kept out of Vite's own bundling in development, so that the plugin sees it there too.
  optimizeDeps: { exclude: ['@mediapipe/tasks-vision'] },
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 1500 },
  server: { hmr: process.env.NO_HMR ? false : undefined, port: 5199, strictPort: true },
});
