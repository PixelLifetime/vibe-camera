// Puts the face tracker's program next to the app. Only the module version is used, in the worker and on the page alike.
import fs from 'node:fs';
const from = 'node_modules/@mediapipe/tasks-vision/wasm/', to = 'public/mp/', use = ['vision_wasm_module_internal.js', 'vision_wasm_module_internal.wasm'];
fs.mkdirSync(to, { recursive: true });
for (const f of use) if (!fs.existsSync(to + f) || fs.statSync(to + f).size !== fs.statSync(from + f).size) fs.copyFileSync(from + f, to + f);
for (const f of fs.readdirSync(to)) if (!use.includes(f)) fs.unlinkSync(to + f);
