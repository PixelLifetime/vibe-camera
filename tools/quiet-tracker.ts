import type { Plugin } from 'vite';

/**
 * MediaPipe Tasks reports its own speed and use to Google once a minute (see "Privacy Notice" in its README) and has no
 * switch for that. This takes the reporter out while the app is built: it never starts its timer, collects nothing and has
 * no address to send to. If an update changes that code, the build stops here instead of shipping it.
 */
const REPORTER = /class\{constructor\((\w+)\)\{this\.j=\[\],this\.o=new \w+,this\.i=\1\?\?"",this\.h=setInterval\(\(\)=>\{this\.flush\(\)\},6e4\)\}close\(\)\{.{0,200}?\}flush\(\w+,\w+\)\{.{0,700}?"net-send-failed",\w+\)\}\)\}\}\}/s;
const SILENT = 'class{constructor(){this.j=[];this.error=Error("off")}close(){}flush(t){t?.()}}';
/** Apache 2.0, section 4(b): changed files say so. */
const NOTICE = '/*! Contains MediaPipe Tasks Vision, Copyright The MediaPipe Authors, Apache License 2.0 (licenses/mediapipe-LICENSE.txt). Changed for Vibe Camera: its usage reports were removed. */\n';
const LIB = /@mediapipe[\\/]tasks-vision[\\/]vision_bundle/;
const HOSTS = /odml\.pa\.googleapis|play\.googleapis|google-analytics|\/v1\/log\b|x-goog-api-key/;

export function quietTracker(): Plugin {
  return {
    name: 'quiet-tracker', enforce: 'pre',
    transform(code, id) {
      if (!LIB.test(id)) return;
      const out = code.replace(REPORTER, SILENT);
      if (out === code || HOSTS.test(out)) this.error('The usage reporter in MediaPipe has changed. Update tools/quiet-tracker.ts before shipping.');
      return { code: out, map: null };
    },
    generateBundle(_, bundle) {
      for (const [name, f] of Object.entries(bundle)) { if (f.type === 'chunk' && Object.keys(f.modules).some((m) => LIB.test(m))) f.code = NOTICE + f.code; const text = f.type === 'chunk' ? f.code : typeof f.source === 'string' ? f.source : ''; if (HOSTS.test(text)) this.error(`${name} still holds a reporting address.`); }
    },
  };
}
