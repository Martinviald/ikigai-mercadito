// Prueba el sitio construido con los datos de ejemplo en un Chrome real.
// Requiere Google Chrome instalado (o la variable CHROME con su ruta).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile, access } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import jsQR from 'jsqr';
import { crearServidor, crearEndpointPrueba } from '../src/servir.mjs';

const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SITIO = 'https://mercadito.ikigaiwoman.cl';
let srv, fake, endpoint, base, nav, ctx, p;

before(async () => {
  // Un Apps Script de mentira, en otro puerto (otro origen, como script.google.com).
  fake = crearEndpointPrueba().listen(0, '127.0.0.1');
  await new Promise((ok) => fake.once('listening', ok));
  endpoint = `http://127.0.0.1:${fake.address().port}/exec`;
  execFileSync('node', ['src/build.mjs', '--ejemplo'], { stdio: 'pipe', env: { ...process.env, MERCADITO_ENDPOINT: endpoint } });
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
  fake?.close();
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
  for (const r of ['/', '/e/k7m2qx', '/e/y6wd3r', '/e/q9zz4a', '/qr/k7m2qx', '/ikigai', '/qr/ikigai']) {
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

// ------------------------------------------------------------ /ikigai y la Comunidad IKIGAI

/** Página /ikigai recién cargada, en una pestaña aparte. */
async function paginaIkigai() {
  const pg = await ctx.newPage();
  await pg.goto(base + '/ikigai');
  return pg;
}

async function llenar(pg, { correo, nombre = '', acepto = true }) {
  await pg.fill('#club-correo', correo);
  if (nombre) await pg.fill('#club-nombre', nombre);
  if (acepto) await pg.check('#club-acepto');
}

test('/ikigai muestra la ficha de IKIGAI con lo que existe, sin WhatsApp ni transferencia', async () => {
  const r = await p.goto(base + '/ikigai');
  assert.equal(r.status(), 200);
  assert.equal((await p.textContent('.cabecera h1')).trim(), 'IKIGAI Women');
  assert.match(await p.textContent('.mision'), /Encuentros para mujeres/);
  assert.ok(await p.getAttribute('.logo-tile img', 'src'));
  const etiquetas = await p.$$eval('.accion-et', (els) => els.map((e) => e.textContent));
  assert.deepEqual(etiquetas, ['Instagram', 'Sitio web']);
  assert.equal(await p.getAttribute('.accion >> nth=0', 'href'), 'https://www.instagram.com/ikigai.women/');
  assert.equal(await p.getAttribute('.accion >> nth=1', 'href'), 'https://ikigaiwoman.cl/');
  assert.equal(await p.$('.transfer'), null);
  assert.equal(await p.$('.pie-club'), null, 'en /ikigai el pie no se enlaza a sí mismo');
  assert.equal((await p.textContent('#club-titulo')).trim(), 'Únete a la Comunidad IKIGAI');
  assert.match(await p.getAttribute('html', 'style'), /--a-claro:#546038;.*--a-base:#546038/);
  const html = await readFile('dist/ikigai.html', 'utf8');
  assert.match(html, /<meta name="robots" content="noindex/);
  assert.match(html, /<link rel="canonical" href="https:\/\/mercadito\.ikigaiwoman\.cl\/ikigai">/);
});

test('el formulario de la comunidad es accesible: etiquetas, aria-live, trampa oculta y áreas de 44 px', async () => {
  await p.goto(base + '/ikigai');
  for (const id of ['club-correo', 'club-nombre', 'club-acepto']) {
    assert.ok(await p.$(`label[for="${id}"]`), `falta la etiqueta de #${id}`);
  }
  assert.equal(await p.getAttribute('#club-correo', 'type'), 'email');
  assert.equal(await p.getAttribute('[data-estado]', 'aria-live'), 'polite');
  // La trampa queda fuera de la pantalla (no display:none, que los robots saltan).
  const trampa = await p.locator('#club-sitio').boundingBox();
  assert.ok(!trampa || trampa.x + trampa.width <= 0, 'la trampa se ve en pantalla');
  assert.equal(await p.getAttribute('.club-trampa', 'aria-hidden'), 'true');
  assert.equal(await p.getAttribute('#club-sitio', 'tabindex'), '-1');
  for (const sel of ['#club-correo', '#club-nombre', '.club-enviar']) {
    const caja = await p.locator(sel).boundingBox();
    assert.ok(caja.height >= 44, `${sel} mide ${caja.height}px de alto`);
  }
  const casilla = await p.locator('.consentimiento').boundingBox();
  assert.ok(casilla.height >= 44);
  assert.equal(
    (await p.textContent('label[for="club-acepto"]')).trim(),
    'Acepto recibir correos de IKIGAI con descuentos, novedades y concursos. Puedo darme de baja cuando quiera.',
  );
});

test('club: sin correo o sin aceptar no envía y dice qué falta', async () => {
  const pg = await paginaIkigai();
  await pg.click('.club-enviar');
  assert.match(await pg.textContent('#club-correo-error'), /Escribe tu correo/);
  assert.equal(await pg.getAttribute('#club-correo', 'aria-invalid'), 'true');
  assert.equal(await pg.evaluate(() => document.activeElement.id), 'club-correo');
  await pg.fill('#club-correo', 'sinarroba');
  await pg.click('.club-enviar');
  assert.match(await pg.textContent('#club-correo-error'), /Revisa tu correo/);
  await pg.fill('#club-correo', 'nueva@ejemplo.cl');
  await pg.click('.club-enviar');
  assert.ok(await pg.isVisible('#club-acepto-error'));
  assert.equal(fake.inscritos.filter((x) => x.correo === 'nueva@ejemplo.cl').length, 0);
  await pg.close();
});

test('club: inscripción con teclado, luego el mismo correo en mayúsculas cuenta como inscrito', async () => {
  const pg = await paginaIkigai();
  await pg.focus('#club-correo');
  await pg.keyboard.type('Clara@Ejemplo.cl');
  await pg.keyboard.press('Tab');
  await pg.keyboard.type('Clara');
  await pg.keyboard.press('Tab');
  await pg.keyboard.press('Space');
  assert.equal(await pg.isChecked('#club-acepto'), true);
  await pg.keyboard.press('Enter');
  await pg.waitForSelector('.club-listo:not([hidden])');
  assert.equal((await pg.textContent('.club-listo-titulo')).trim(), '¡Listo! Ya eres parte de la Comunidad IKIGAI');
  assert.equal(await pg.evaluate(() => document.activeElement.className), 'club-listo');
  assert.equal(await pg.isVisible('.club-form'), false);
  const guardado = fake.inscritos.find((x) => x.correo === 'clara@ejemplo.cl');
  assert.equal(guardado.nombre, 'Clara');
  assert.equal(guardado.origen, 'sitio /ikigai');
  assert.equal(guardado.consentimiento, 'Acepto recibir correos de IKIGAI con descuentos, novedades y concursos. Puedo darme de baja cuando quiera.');
  await pg.close();

  const pg2 = await paginaIkigai();
  await llenar(pg2, { correo: 'CLARA@ejemplo.CL' });
  await pg2.click('.club-enviar');
  await pg2.waitForSelector('.club-listo:not([hidden])');
  assert.equal((await pg2.textContent('.club-listo-titulo')).trim(), '¡Listo! Ya eres parte de la Comunidad IKIGAI');
  assert.match(await pg2.textContent('.club-listo-txt'), /ya estaba inscrito/);
  assert.equal(fake.inscritos.filter((x) => x.correo === 'clara@ejemplo.cl').length, 1);
  await pg2.close();
});

test('club: si falla, muestra el error y "Volver a intentar" funciona', async () => {
  const pg = await paginaIkigai();
  // Primero sin red: el envío y el reintento a ciegas fallan.
  await pg.route(endpoint + '**', (r) => r.abort('internetdisconnected'));
  await llenar(pg, { correo: 'dora@ejemplo.cl' });
  await pg.click('.club-enviar');
  await pg.waitForSelector('.club-error:not([hidden])');
  assert.match(await pg.textContent('.club-error'), /No pudimos guardar tu correo/);
  assert.equal(await pg.isEnabled('.club-enviar'), true);
  assert.equal(await pg.evaluate(() => document.activeElement.className), 'boton sec club-reintentar');
  // Vuelve la red.
  await pg.unroute(endpoint + '**');
  await pg.keyboard.press('Enter');
  await pg.waitForSelector('.club-listo:not([hidden])');
  assert.equal(fake.inscritos.filter((x) => x.correo === 'dora@ejemplo.cl').length, 1);
  await pg.close();
});

test('club: un 500 con HTML de Google también es error, no un "listo" falso', async () => {
  const pg = await paginaIkigai();
  await llenar(pg, { correo: 'falla@ejemplo.cl' });
  await pg.click('.club-enviar');
  await pg.waitForSelector('.club-error:not([hidden])');
  assert.equal(await pg.isVisible('.club-listo'), false);
  await pg.close();
});

test('club: si el navegador no deja leer la respuesta (CORS), reenvía a ciegas y confirma', async () => {
  const pg = await paginaIkigai();
  await llenar(pg, { correo: 'sincors@ejemplo.cl' });
  await pg.click('.club-enviar');
  await pg.waitForSelector('.club-listo:not([hidden])');
  assert.equal((await pg.textContent('.club-listo-titulo')).trim(), '¡Listo! Ya eres parte de la Comunidad IKIGAI');
  // El primer envío llegó aunque no se pudo leer; el segundo no duplica.
  assert.equal(fake.inscritos.filter((x) => x.correo === 'sincors@ejemplo.cl').length, 1);
  await pg.close();
});

test('club: la trampa llena responde "listo" pero no guarda', async () => {
  const pg = await paginaIkigai();
  await llenar(pg, { correo: 'robot@ejemplo.cl' });
  await pg.evaluate(() => { document.querySelector('#club-sitio').value = 'http://spam.example'; });
  await pg.click('.club-enviar');
  await pg.waitForSelector('.club-listo:not([hidden])');
  assert.equal(fake.inscritos.filter((x) => x.correo === 'robot@ejemplo.cl').length, 0);
  await pg.close();
});

test('sin endpoint (vista previa o datos de ejemplo), la tarjeta de la comunidad dice "Muy pronto"', async () => {
  const { cargarIkigai } = await import('../src/datos.mjs');
  const { paginaIkigai: plantilla } = await import('../src/plantillas.mjs');
  const f = await cargarIkigai('datos/ikigai.json');
  const html = plantilla(f, { sitio: SITIO, versionAssets: 'x', endpoint: '' });
  assert.match(html, /class="club-pronto"/);
  assert.doesNotMatch(html, /<form|club\.js/);
  assert.match(html, /Únete a la Comunidad IKIGAI/);
});

test('el índice destaca /ikigai y todas las páginas lo enlazan desde el pie', async () => {
  await p.goto(base + '/');
  assert.equal(await p.getAttribute('.destacado', 'href'), '/ikigai');
  // El destacado va antes de la grilla.
  assert.ok(await p.evaluate(() => document.querySelector('.destacado').compareDocumentPosition(document.querySelector('.grilla')) & Node.DOCUMENT_POSITION_FOLLOWING));
  for (const r of ['/', '/e/k7m2qx', '/e/q9zz4a', '/no-existe']) {
    await p.goto(base + r);
    assert.equal(await p.getAttribute('.pie-club', 'href'), '/ikigai', `falta el enlace en ${r}`);
  }
  await p.click('.pie-club');
  await p.waitForURL(base + '/ikigai');
});

test('el QR de /ikigai apunta a su URL fija y está en la hoja de tarjetas', async () => {
  for (const archivo of ['dist/qr/ikigai.png']) {
    const { data, info } = await sharp(archivo).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    assert.equal(jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data, `${SITIO}/ikigai`);
  }
  // El SVG también: se rasteriza y se lee.
  const { data, info } = await sharp('dist/qr/ikigai.svg', { density: 300 }).flatten({ background: '#ffffff' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.equal(jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data, `${SITIO}/ikigai`);
  await p.goto(base + '/qr/');
  const urls = await p.$$eval('.qr-url', (els) => els.map((e) => e.textContent));
  assert.equal(urls[0], 'mercadito.ikigaiwoman.cl/ikigai');
  assert.equal(urls.length, 14);
  await p.goto(base + '/qr/ikigai');
  assert.match(await p.textContent('.qr-llamado'), /Comunidad IKIGAI/);
  assert.equal(await p.getAttribute('a[download]', 'href'), '/qr/ikigai.png');
});
