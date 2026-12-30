// Our own small drawings: ink lines, flat colour. --a and --b are the vibe's two colours, --p the paper.
const svg = (body: string, vb = '0 0 64 64') => `<svg viewBox="${vb}" aria-hidden="true" focusable="false">${body}</svg>`;
import { A, B, K, N, P, I } from './icons/ink.ts';

export const VIBE_ICON: Record<string, string> = {
  count: svg(`<path ${A} d="M8 56 5 22l15 14h24l15-14-3 34-24-10z"/><path ${P} d="M18 18c0-9 6-13 14-13s14 4 14 13v10c0 9-6 16-14 16s-14-7-14-16z"/><path ${K} d="M17 20C17 8 23 3 32 3s15 5 15 17l-7-6-8 9-8-9z"/><path ${N} d="M25 34c4 3 10 3 14 0"/><path ${P} stroke-width="2" d="m27 35 2 6 2-5m2 0 2 5 2-6"/>`),
  hero: svg(`<path ${A} d="m10 34-6-14 12 3-2-16 13 10 6-14 6 14 14-9-3 15 11-2-8 14z"/><path ${P} d="M15 33c0-4 7-9 17-9s17 5 17 9v6c0 10-7 18-17 18s-17-8-17-18z"/><path ${B} d="M13 31c12-7 26-7 38 0v7c-12-6-26-6-38 0z"/><path ${N} d="m21 41 7 2m15-2-7 2m-9 7c3 2 7 2 10 0"/>`),
  starlight: svg(`<path ${A} d="m40 6 5 11 12 1-9 8 3 12-11-6-10 6 2-12-9-8 12-1z"/><path ${B} d="m31 30 4 4-22 25c-3 2-7-2-5-5z"/><path ${N} d="M12 10v8m-4-4h8m34 32v10m-5-5h10"/>`),
  frost: svg(`<path ${B} d="M9 44 5 17l12 11L22 8l10 16L42 8l5 20 12-11-4 27z"/><path ${A} d="M9 44h46v10c-14 5-32 5-46 0z"/><path ${N} d="M32 24v14m-12-6 3 8m21-8-3 8"/><circle cx="32" cy="50" r="3" ${K}/>`),
  mirrorball: svg(`<path ${N} d="M32 3v8"/><circle cx="32" cy="35" r="23" ${A}/><path ${N} d="M10 28h44M10 42h44M32 12c-14 13-14 33 0 46m0-46c14 13 14 33 0 46"/><path fill="var(--b)" d="M22 29h9v12h-9zM39 43h9l-4 8-7 2z"/><path ${N} d="M56 6v8m-4-4h8M7 8v6m-3-3h6"/>`),
  neon: svg(`<path ${P} d="M12 24C12 12 20 5 32 5s20 7 20 19v14c0 12-8 21-20 21S12 50 12 38z"/><path fill="#17130f" ${I} d="M5 23h54l-4 17H36l-4-4-4 4H9z"/><path fill="none" stroke="var(--a)" stroke-width="4" stroke-linecap="round" d="M14 31h9m18 0h9"/><path ${N} d="M27 50h10"/>`),
  dream: svg(`<path ${A} d="M8 42C8 22 20 8 38 9c12 1 18 10 19 23l-9-6c4 6 4 11 3 16z"/><path ${B} d="M5 41h50v10c-16 6-34 6-50 0z"/><circle cx="57" cy="35" r="5" ${P}/><path ${N} d="M7 9h9L7 19h9"/><path ${N} d="m25 24 3 1m8-6 3 2m-7 10 3 1"/>`),
  parrot: svg(`<path ${A} d="M14 58V26C14 13 22 5 33 5s18 8 18 18c0 6-3 9-3 14v21z"/><path ${B} d="M47 17c9 0 12 6 11 14-4-3-7-4-12-4z"/><circle cx="37" cy="19" r="6" ${P}/><circle cx="38.500" cy="19" r="2.500" ${K}/><path ${B} d="M14 34c12 0 18 8 18 24H14z"/><path ${N} d="M27 6c-2-3-5-4-8-3"/>`),
  noon: svg(`<circle cx="32" cy="24" r="19" ${B}/><path ${A} d="M3 38c8 4 13 1 16-2l3-17c4-6 7-4 10-1 3-3 6-5 10 1l3 17c3 3 8 6 16 2-4 11-16 14-29 14S7 49 3 38z"/><path ${N} d="M20 35c8 4 16 4 24 0"/>`),
  noir: svg(`<path ${A} d="M4 34c9-1 13-4 14-8l3-14c1-5 6-5 11-2 5-3 10-3 11 2l3 14c1 4 5 7 14 8-6 7-16 9-28 9S10 41 4 34z"/><path fill="#17130f" d="M18 26c9 4 19 4 28 0l1 7c-10 3-20 3-30 0z"/><path ${N} d="M12 48v9m9-7v9m11-10v9m11-8v9m9-11v9"/>`),
  vinok: svg(`<path ${N} d="M12 40c-3 8-3 12-6 19m46-19c3 8 3 12 6 19"/><ellipse cx="32" cy="34" rx="24" ry="13" fill="none" stroke="#17130f" stroke-width="7"/><ellipse cx="32" cy="34" rx="24" ry="13" fill="none" stroke="var(--b)" stroke-width="3"/><g ${A}><path d="M32 8c5 0 6 5 4 7 5-1 7 3 5 7-2 3-6 3-7 1 0 4-4 5-7 3s-3-5-1-6c-4 0-6-4-4-7s6-3 7-1c-1-2 0-4 3-4z"/><circle cx="11" cy="27" r="7"/><circle cx="53" cy="27" r="7"/></g><g ${B}><circle cx="32" cy="17" r="3"/><circle cx="11" cy="27" r="2"/><circle cx="53" cy="27" r="2"/></g>`),
  dragon: svg(`<path ${B} d="M22 17C15 14 12 9 13 2c4 5 9 6 15 8zm20 0c7-3 10-8 9-15-4 5-9 6-15 8z"/><path ${A} d="M6 27c5 0 8-1 10-5 3-7 9-10 16-10s13 3 16 10c2 4 5 5 10 5-2 5-6 7-10 8-1 5-4 7-4 13v3c0 6-5 10-12 10s-12-4-12-10v-3c0-6-3-8-4-13-4-1-8-3-10-8z"/><path ${B} d="m32 9 5 8-5 7-5-7z"/><path ${N} d="m20 28 8 4m16-4-8 4"/><path ${N} d="M22 50c6 4 14 4 20 0"/><path fill="#fff6e0" stroke="#17130f" stroke-width="2" stroke-linejoin="round" d="m24 51 2 6 3-4.500zm16 0-2 6-3-4.500z"/><circle cx="28" cy="44" r="1.800" ${K}/><circle cx="36" cy="44" r="1.800" ${K}/>`),
  orbit: svg(`<circle cx="32" cy="32" r="22" ${P}/><path ${A} d="M22 33c4-8 14-9 20-2l7-6v15l-7-5c-6 7-16 5-20-2z"/><circle cx="29" cy="31" r="2.200" ${K}/><path ${N} d="M7 45C-2 56 14 56 33 45S66 20 57 14"/><circle cx="54" cy="14" r="5" ${B}/><path ${N} d="M18 20c2-3 5-5 8-6"/>`),
  wig: svg(`<path ${P} d="M15 57V28c-3-13 5-24 17-24s20 11 17 24v29z"/><path ${N} d="M22 14c6-4 14-4 20 0M19 23c8-5 18-5 26 0"/><g ${B}><circle cx="13" cy="35" r="6"/><circle cx="51" cy="35" r="6"/><circle cx="13" cy="48" r="6"/><circle cx="51" cy="48" r="6"/></g><path ${A} d="M24 33c4-3 12-3 16 0v13c0 5-4 8-8 8s-8-3-8-8z"/><circle cx="37" cy="46" r="1.600" ${K}/>`),
  countdown: svg(`<path ${A} d="M32 9 50 53c-10 6-26 6-36 0z"/><path ${B} d="m27 21 13 9 3 7-20-6zm-7 18 27 7 3 7-6 2-27-9z"/><circle cx="32" cy="8" r="5" ${B}/><path ${N} d="M8 12v7m-3.500-3.500h7M55 9l4 5m-9 8 6-1M7 32l5 3"/>`),
  duck: svg(`<path fill="#ffc928" ${I} d="M8 36c5 3 10 2 14-3-6-4-7-11-4-17C21 9 28 6 35 9c7 2 10 9 8 16 9 1 15 8 14 16-1 10-10 15-24 15C18 56 8 50 8 36z"/><path fill="#ff8a3c" ${I} d="M18 18 5 21c0 6 6 9 14 7z"/><circle cx="29" cy="18" r="2.600" ${K}/><path ${N} d="M36 38c5 3 11 2 14-3"/><circle cx="54" cy="10" r="4" ${P}/><circle cx="46" cy="4" r="2" ${N}/>`),
};
// The newer ones have a file each, icons/<vibe>.ts, with the drawing inside a 64 x 64 box.
for (const [f, body] of Object.entries(import.meta.glob<string>(['./icons/*.ts', '!./icons/ink.ts'], { eager: true, import: 'default' }))) VIBE_ICON[f.slice(8, -3)] = svg(body);
const line = (d: string) => svg(`<path fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round" d="${d}"/>`, '0 0 24 24');
export const UI_ICON = {
  flip: line('M4 9a8 8 0 0 1 14-3l2 2m0-5v5h-5M20 15a8 8 0 0 1-14 3l-2-2m0 5v-5h5'),
  sound: line('M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a7.800 7.800 0 0 1 0 11'),
  muted: line('M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM16 9.500l5 5m0-5-5 5'),
  light: line('M9 3h6v4l-1.500 3v10.500h-3V10L9 7zM9 7h6'),
  dice: svg('<g fill="none" stroke="currentColor" stroke-width="2.400" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="4.500"/></g><g fill="currentColor"><circle cx="8.700" cy="8.700" r="1.500"/><circle cx="15.300" cy="8.700" r="1.500"/><circle cx="12" cy="12" r="1.500"/><circle cx="8.700" cy="15.300" r="1.500"/><circle cx="15.300" cy="15.300" r="1.500"/></g>', '0 0 24 24'),
  close: line('M6 6l12 12M18 6 6 18'),
  share: line('M12 15V3.500m0 0L7.500 8M12 3.500 16.500 8M5 12v7.500h14V12'),
  save: line('M12 4v11m0 0-4.500-4.500M12 15l4.500-4.500M5 20h14'),
};
