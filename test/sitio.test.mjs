// Prueba el sitio construido con los datos de ejemplo en un Chrome real.
// Requiere Google Chrome instalado (o la variable CHROME con su ruta).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile, access } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import jsQR from 'jsqr';
import { crearServidor } from '../src/servir.mjs';

const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SITIO = 'https://mercadito.ikigaiwoman.cl';
let srv, base, nav, ctx, p;

before(async () => {
  execFileSync('node', ['src/build.mjs', '--ejemplo'], { stdio: 'pipe' });
  srv = crearServidor().listen(0, '127.0.0.1');
  await new Promise((ok) => srv.once('listening', ok));
  base = `http://127.0.0.1:${srv.address().port}`;
  nav = await chromium.launch({ executablePath: CHROME });
  ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, permissions: ['clipboard-read', 'clipboard-write'] });
  p = await ctx.newPage();
});
after(async () => {
  await nav?.close();
  srv?.close();
});

test('"Copiar datos" copia el bloque exacto y muestra ¡Copiado!', async () => {
  await p.goto(base + '/e/k7m2qx');
  await p.click('button.copiar');
  const copiado = await p.evaluate(() => navigator.clipboard.readText());
  assert.equal(
    copiado,
    'Nombre: Josefina Andrea Rivas Soto\nRUT: 16.543.210-K\nBanco: Banco de Chile\nTipo de cuenta: Cuenta corriente\nNúmero de cuenta: 001234567809\nCorreo: pagos@lunaceramica.cl',
  );
  await p.waitForSelector('.aviso.visible');
  assert.equal((await p.textContent('.aviso')).trim(), '¡Copiado!');
});

test('sin API de portapapeles (navegador dentro de una app) igual copia', async () => {
  const p2 = await ctx.newPage();
  await p2.addInitScript(() => Object.defineProperty(Navigator.prototype, 'clipboard', { get: () => undefined }));
  await p2.goto(base + '/e/h3rz5d');
  assert.equal(await p2.evaluate(() => navigator.clipboard), undefined);
  await p2.click('button.copiar');
  await p2.waitForSelector('.aviso.visible');
  assert.equal((await p2.textContent('.aviso')).trim(), '¡Copiado!');
  await p2.close();
  const copiado = await p.evaluate(() => navigator.clipboard.readText());
  assert.match(copiado, /^Nombre: María Paz Contreras Lagos\nRUT: 12\.456\.789-/);
});

test('los botones chicos copian solo el RUT o el número', async () => {
  await p.goto(base + '/e/k7m2qx');
  await p.click('button[aria-label="Copiar rut"]');
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), '16.543.210-K');
  await p.click('button[aria-label="Copiar número de cuenta"]');
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), '001234567809');
});

test('la página no se ensancha en el celular', async () => {
  for (const r of ['/', '/e/k7m2qx', '/e/y6wd3r', '/e/q9zz4a', '/qr/k7m2qx']) {
    await p.goto(base + r);
    const ancho = await p.evaluate(() => document.documentElement.scrollWidth);
    assert.ok(ancho <= 390, `${r} mide ${ancho}px`);
  }
});

test('solo aparecen los botones de contacto que existen', async () => {
  await p.goto(base + '/e/w9bc2f'); // Tejidos Alba: sin WhatsApp ni web
  const etiquetas = await p.$$eval('.accion-et', (els) => els.map((e) => e.textContent));
  assert.deepEqual(etiquetas, ['Instagram']);
  await p.goto(base + '/e/k7m2qx');
  assert.equal(await p.getAttribute('.accion >> nth=0', 'href'), 'https://wa.me/56987654321?text=Hola%2C%20te%20escribo%20desde%20el%20Mercadito%20IKIGAI.');
});

test('sin datos de transferencia no hay tarjeta', async () => {
  await p.goto(base + '/e/s2nb5k');
  assert.equal(await p.$('.transfer'), null);
});

test('un código dado de baja muestra "no disponible" y lo desconocido da 404', async () => {
  const r1 = await p.goto(base + '/e/q9zz4a');
  assert.equal(r1.status(), 200);
  assert.match(await p.textContent('h1'), /no está disponible/);
  const r2 = await p.goto(base + '/e/zzzzzz');
  assert.equal(r2.status(), 404);
  assert.match(await p.textContent('h1'), /No encontramos/);
});

test('el índice lista todo y el buscador filtra sin tildes', async () => {
  await p.goto(base + '/');
  assert.equal(await p.$$eval('.grilla li', (l) => l.length), 13);
  await p.fill('#buscar', 'ceramica');
  assert.equal(await p.$$eval('.grilla li:not([hidden])', (l) => l.length), 1);
  await p.fill('#buscar', 'xyz');
  assert.ok(await p.isVisible('.sin-resultados'));
});

test('las fichas no se indexan y el índice sí', async () => {
  const ficha = await readFile('dist/e/k7m2qx.html', 'utf8');
  const indice = await readFile('dist/index.html', 'utf8');
  assert.match(ficha, /<meta name="robots" content="noindex/);
  assert.doesNotMatch(indice, /noindex/);
});

test('cada QR apunta a la URL fija de su ficha', async () => {
  const datos = JSON.parse(await readFile('datos/ejemplo.json', 'utf8'));
  for (const e of datos.emprendimientos) {
    const { data, info } = await sharp(`dist/qr/${e.codigo}.png`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const r = jsQR(new Uint8ClampedArray(data), info.width, info.height);
    assert.equal(r?.data, `${SITIO}/e/${e.codigo}`);
    await access(`dist/e/${e.codigo}.html`);
  }
});

test('nada de lo escrito por la planilla se inyecta como HTML', async () => {
  const { normalizar } = await import('../src/datos.mjs');
  const { paginaFicha } = await import('../src/plantillas.mjs');
  const { ficha } = normalizar({ codigo: 'abcdef', nombre: '<script>alert(1)</script>', mision: '"><img src=x onerror=alert(1)>' });
  const html = paginaFicha(ficha, { sitio: SITIO, versionAssets: 'x' });
  assert.doesNotMatch(html, /<script>alert|<img src=x/);
});
