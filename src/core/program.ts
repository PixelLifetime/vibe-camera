import type { Program } from './detector.ts';

/** The files couldn't be fetched: the one kind of trouble where the connection is to blame. */
export class DownloadError extends Error {}
declare const __TRACKER_BYTES__: number;
let kept: Promise<Program> | null = null, got = 0;
/** How much of the face finder has arrived, 0..1. */
export const arrived = () => Math.min(1, got / __TRACKER_BYTES__);

async function get(url: string): Promise<Response> {
  let r: Response;
  try { r = await fetch(url); } catch (e) { throw new DownloadError(String((e as Error).message ?? e)); }
  if (!r.ok || !r.body) throw new DownloadError(`${url.split('/').pop()}: ${r.status}`);
  return r;
}
function counted(r: Response, type: string) {
  const count = new TransformStream<Uint8Array, Uint8Array>({ transform(c, out) { got += c.byteLength; out.enqueue(c); } });
  return new Response(r.body!.pipeThrough(count), { headers: { 'content-type': type } });
}
async function load(base: string): Promise<Program> {
  got = 0;
  const at = (f: string) => new URL(base + f, location.href).href;
  const compile = async () => {
    const r = await get(at('mp/vision_wasm_module_internal.wasm'));
    // From the offline copy it is handed over untouched, because the browser then keeps the compiled program too.
    const body = navigator.serviceWorker?.controller ? r : counted(r, 'application/wasm');
    if ((body.headers.get('content-type') ?? '').startsWith('application/wasm') && WebAssembly.compileStreaming) return WebAssembly.compileStreaming(body);
    return WebAssembly.compile(await body.arrayBuffer());
  };
  // A browser that can't compile while loading gets the whole file at once.
  const wasm = compile().catch(async (e) => { if (e instanceof DownloadError) throw e; return WebAssembly.compile(await (await get(at('mp/vision_wasm_module_internal.wasm'))).arrayBuffer()); });
  const model = get(at('models/face_landmarker.task')).then((r) => counted(r, 'application/octet-stream').arrayBuffer());
  // A connection that breaks halfway shows up while reading, as a TypeError.
  const honest = <T>(p: Promise<T>) => p.catch((e) => { throw e instanceof TypeError ? new DownloadError(e.message) : e; });
  const [w, m] = await Promise.all([honest(wasm), honest(model)]);
  return { loader: at('mp/vision_wasm_module_internal.js'), wasm: w, model: new Uint8Array(m) };
}
/** Fetched and compiled once per visit, and again only after a failure. */
export const program = (base: string) => (kept ??= load(base).catch((e) => { kept = null; throw e; }));
