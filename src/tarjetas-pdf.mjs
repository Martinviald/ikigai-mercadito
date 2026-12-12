// Genera las tarjetas QR en PDF, listas para mandar a imprenta o imprimir en casa.
//
//   npm run tarjetas                       desde el sitio publicado
//   npm run tarjetas -- --local            desde dist/ (después de npm run build)
//
// Deja en tarjetas/: todas.pdf (todas juntas, en A4) y una por emprendimiento
// (<codigo>-<nombre>.pdf, del tamaño exacto de la tarjeta: 9 × 13 cm).
// Usa el Chrome del computador.

import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { crearServidor } from './servir.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SALIDA = path.join(RAIZ, 'tarjetas');
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const local = process.argv.includes('--local');

let srv;
let base = (process.env.SITIO_URL || 'https://mercadito.ikigaiwoman.cl').replace(/\/$/, '');
if (local) {
  srv = crearServidor().listen(0, '127.0.0.1');
  await new Promise((ok) => srv.once('listening', ok));
  base = `http://127.0.0.1:${srv.address().port}`;
}

const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

// Una tarjeta por página de 9 × 13 cm. El CSS de impresión arma una grilla de
// dos columnas para la hoja A4: aquí se deja en una sola, sin borde de corte.
export const TARJETA_SOLA =
  '@page{size:90mm 130mm;margin:0} .qr-hoja{padding:0!important} ' +
  '.qr-pagina{grid-template-columns:90mm!important;gap:0!important;justify-content:start!important} ' +
  '.qr-tarjeta{box-shadow:none!important;border:0!important}';

await mkdir(SALIDA, { recursive: true });
const nav = await chromium.launch({ executablePath: CHROME });
const p = await nav.newPage();
await p.emulateMedia({ colorScheme: 'light' });
await p.goto(`${base}/qr/`, { waitUntil: 'networkidle' });
const tarjetas = await p.$$eval('.qr-tarjeta', (els) =>
  els.map((el) => ({ nombre: el.querySelector('h2').textContent, url: el.querySelector('.qr-url').textContent })),
);
if (!tarjetas.length) {
  console.log('No hay tarjetas: todavía no hay emprendimientos publicados.');
} else {
  await p.evaluate(() => document.fonts.ready);
  await p.pdf({ path: path.join(SALIDA, 'todas.pdf'), format: 'A4', printBackground: true, preferCSSPageSize: true });
  for (const t of tarjetas) {
    const codigo = t.url.split('/').pop();
    await p.goto(`${base}/qr/${codigo}`, { waitUntil: 'networkidle' });
    await p.addStyleTag({ content: TARJETA_SOLA });
    await p.evaluate(() => document.fonts.ready);
    await p.pdf({ path: path.join(SALIDA, `${codigo}-${slug(t.nombre)}.pdf`), printBackground: true, preferCSSPageSize: true });
  }
  console.log(`${tarjetas.length} tarjetas en ${SALIDA}`);
}
await nav.close();
srv?.close();
