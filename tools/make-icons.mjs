#!/usr/bin/env node
// Draws the app icon, our own winking lens, and saves every size the phone asks for.
import fs from 'node:fs'; import { launch } from './browser.mjs';
const INK = '#17130f', PAPER = '#fff6e0', SUN = '#ffcb3d', TOMATO = '#ff5a36';
const lens = (s) => `<g transform="translate(256 262) scale(${s}) translate(-50 -50)">
  <circle cx="50" cy="55" r="47" fill="#d9930c"/><circle cx="50" cy="50" r="47" fill="${INK}"/><circle cx="50" cy="50" r="38" fill="${PAPER}"/>
  <g fill="none" stroke="${INK}" stroke-width="4.600" stroke-linecap="round"><path d="M29 32q7-6 15-1M57 28q8-5 14 2"/><path d="M29 47q7 6 15 0"/></g>
  <ellipse cx="63" cy="45" rx="6.200" ry="7.800" fill="${INK}"/><circle cx="65.400" cy="42" r="2.200" fill="${PAPER}"/>
  <path d="M30 59q20 6 40 0q-3 20-20 20T30 59z" fill="${INK}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/><path d="M41 74q9-7 18 0q-9 6-18 0z" fill="${TOMATO}"/></g>`;
const bits = `<g stroke="${INK}" stroke-width="11" stroke-linejoin="round" stroke-linecap="round"><path fill="${TOMATO}" d="m424 62 13 30 32 3-24 22 7 32-28-17-28 17 7-32-24-22 32-3z"/><path fill="none" d="M70 88v44M48 110h44"/></g>`;
const svg = (s, round, extra = true) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${round ? `<rect width="512" height="512" rx="116" fill="${SUN}"/>` : `<rect width="512" height="512" fill="${SUN}"/>`}${extra ? bits : ''}${lens(s)}</svg>`;
fs.mkdirSync('public/icons', { recursive: true });
fs.writeFileSync('public/icons/icon.svg', svg(3.9, true));
const jobs = [['icon-192.png', 192, svg(3.9, true)], ['icon-512.png', 512, svg(3.9, true)], ['maskable-192.png', 192, svg(3.15, false, false)], ['maskable-512.png', 512, svg(3.15, false, false)], ['apple-touch.png', 180, svg(3.9, false)]];
const b = await launch(), p = await b.newPage();
for (const [name, size, s] of jobs) { await p.setViewportSize({ width: size, height: size }); await p.setContent(`<style>*{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${s}`); await p.screenshot({ path: `public/icons/${name}`, omitBackground: true }); }
await b.close(); console.log(jobs.map((j) => j[0]).join(' '));
