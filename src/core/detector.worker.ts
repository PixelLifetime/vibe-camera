import './own-address.ts';
import { Detector } from './detector.ts';
const det = new Detector();
self.onmessage = async (e: MessageEvent) => {
  const m = e.data;
  try {
    if (m.type === 'init') { await det.init(m.base, m.want); postMessage({ type: 'ready', delegate: det.delegate }); }
    if (m.type === 'remake') { await det.remake(m.delegate); postMessage({ type: 'remade', delegate: det.delegate }); }
    if (m.type === 'frame') {
      const r = det.detect(m.bitmap, m.t);
      m.bitmap.close();
      (postMessage as any)({ type: 'result', id: m.id, r }, [r.lm.buffer, r.bs.buffer]);
    }
  } catch (err) {
    m.bitmap?.close?.();
    postMessage({ type: 'error', id: m.id, stage: m.type, message: String((err as Error)?.message ?? err) });
  }
};
