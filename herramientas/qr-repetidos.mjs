// Hoja A4 con un QR pequeño repetido, con guías de corte.
import QRCode from 'qrcode';
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const [raiz, codigo, nombre, salida] = process.argv.slice(2);
const url = `https://mercadito.ikigaiwoman.cl/e/${codigo}`;
const svg = await QRCode.toString(url, { type: 'svg', errorCorrectionLevel: 'M', margin: 0, color: { dark: '#1f2418', light: '#ffffff' } });
const fuente = (f) => 'data:font/woff2;base64,' + readFileSync(path.join(raiz, 'estaticos/fuentes', f)).toString('base64');
const COLS = 5, FILAS = 6;
const celda = `<div class="c"><div class="qr">${svg}</div><p class="n">${nombre}</p><p class="s">Escanéame</p></div>`;
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:Fraunces;src:url(${fuente('fraunces-300-600.woff2')})}
@font-face{font-family:Jost;src:url(${fuente('jost-400-500.woff2')})}
@page{size:A4;margin:0}
*{box-sizing:border-box;margin:0}
body{width:210mm;height:297mm;display:grid;place-items:center}
.g{display:grid;grid-template-columns:repeat(${COLS},38mm);grid-template-rows:repeat(${FILAS},46mm);border-left:.2mm dashed #b9bcae;border-top:.2mm dashed #b9bcae}
.c{border-right:.2mm dashed #b9bcae;border-bottom:.2mm dashed #b9bcae;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1.2mm}
.qr{width:30mm;height:30mm}.qr svg{width:100%;height:100%;display:block}
.n{font-family:Fraunces;font-size:9pt;color:#1f2418;text-align:center;line-height:1.1}
.s{font-family:Jost;font-size:6pt;letter-spacing:.18em;text-transform:uppercase;color:#546038}
</style></head><body><div class="g">${celda.repeat(COLS * FILAS)}</div></body></html>`;
const b = await chromium.launch({ channel: 'chrome' });
const p = await b.newPage();
await p.setContent(html, { waitUntil: 'networkidle' });
await p.evaluate(() => document.fonts.ready);
await p.pdf({ path: salida, format: 'A4', printBackground: true });
await p.setViewportSize({ width: 794, height: 1123 });
await p.screenshot({ path: salida.replace(/\.pdf$/, '.png'), fullPage: true, scale: 'device' });
await b.close();
console.log(url);
