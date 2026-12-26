import './own-address.ts';
import { Detector } from './detector.ts';
import { Fault } from './fault.ts';
const det = new Detector();
let fault: Fault | null = null;
det.onLost = () => postMessage({ type: 'error', message: 'The browser took the graphics away' });
self.onmessage = async (e: MessageEvent) => {
  const m = e.data;
  try {
    if (m.type === 'init') {
      fault = m.fault ? Fault.read(m.fault, m.way) : null; fault?.start();
      await det.init(m.program, m.delegate); postMessage({ type: 'ready' });
    } else if (m.type === 'frame') {
      const run = () => det.detect(m.picture, m.t), r = fault ? fault.run(m.checking, run) : run();
      m.picture.close?.();
      (postMessage as any)({ type: 'result', id: m.id, r }, [r.lm.buffer, r.bs.buffer]);
    }
  } catch (err) {
    m.picture?.close?.();
    postMessage({ type: 'error', id: m.id, message: String((err as Error)?.message ?? err).slice(0, 300) });
  }
};
self.addEventListener('unhandledrejection', (e) => postMessage({ type: 'error', message: String((e as PromiseRejectionEvent).reason).slice(0, 300) }));
