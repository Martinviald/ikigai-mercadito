// Saca capturas del sitio ya construido (dist/) con el Chrome del computador.
//   node herramientas/capturas.mjs <carpeta-salida> [ruta ...]
// Por defecto: índice, dos fichas, /ikigai, una no disponible y el 404, en celular
// (390 px) claro y oscuro, y el índice en escritorio.
import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { crearServidor } from '../src/servir.mjs';

const salida = path.resolve(process.argv[2] || 'capturas');
const rutas = process.argv.slice(3).length ? process.argv.slice(3) : ['/', '/e/k7m2qx', '/ikigai', '/e/y6wd3r', '/e/q9zz4a', '/no-existe', '/qr/k7m2qx'];
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
await mkdir(salida, { recursive: true });
const srv = crearServidor().listen(0, '127.0.0.1');
await new Promise((ok) => srv.once('listening', ok));
const base = `http://127.0.0.1:${srv.address().port}`;
const nav = await chromium.launch({ executablePath: CHROME });
const nombre = (r) => (r === '/' ? 'indice' : r.replace(/^\//, '').replace(/\//g, '_'));
for (const esquema of ['light', 'dark']) {
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: esquema, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  for (const r of rutas) {
    await p.goto(base + r, { waitUntil: 'networkidle' });
    // Las imágenes diferidas no cargan en una captura de página completa.
    await p.evaluate(async () => {
      document.querySelectorAll('img[loading=lazy]').forEach((i) => (i.loading = 'eager'));
      await Promise.all([...document.images].map((i) => i.complete || new Promise((ok) => (i.onload = i.onerror = ok))));
      await document.fonts.ready;
    });
    await p.screenshot({ path: path.join(salida, `${nombre(r)}-movil-${esquema}.png`), fullPage: true });
  }
  await ctx.close();
}
const ctx = await nav.newContext({ viewport: { width: 1280, height: 900 } });
const p = await ctx.newPage();
for (const r of ['/', rutas[1]]) {
  await p.goto(base + r, { waitUntil: 'networkidle' });
  await p.screenshot({ path: path.join(salida, `${nombre(r)}-escritorio.png`), fullPage: true });
}
await nav.close();
srv.close();
console.log('Capturas en', salida);
