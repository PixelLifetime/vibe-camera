import { defineConfig, type Plugin } from 'vite';
import fs from 'node:fs';
import path from 'node:path';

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
export default defineConfig({
  base: './',
  plugins: [clips],
  worker: { format: 'es' },
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 1500 },
  server: { hmr: process.env.NO_HMR ? false : undefined, port: 5199, strictPort: true },
});
