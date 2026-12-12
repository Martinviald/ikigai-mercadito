// Genera el sitio estático en dist/.
//
//   node src/build.mjs              lee la planilla (MERCADITO_ENDPOINT)
//   node src/build.mjs --ejemplo    usa datos/ejemplo.json, para desarrollar
//
// Si la planilla tiene errores o no responde, el build falla y GitHub Pages
// sigue mostrando la última versión buena. Nunca se publica un sitio a medias.

import { createHash } from 'node:crypto';
import { cp, mkdir, readdir, readFile, rm, writeFile, appendFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';
import sharp from 'sharp';
import { cargarDesdeArchivo, cargarDesdeEndpoint, cargarIkigai, prepararTodo, ErrorDatos } from './datos.mjs';
import { procesarLogo } from './imagenes.mjs';
import {
  pagina404, paginaFicha, paginaIkigai, paginaIndice, paginaNoDisponible, paginaTarjetas,
} from './plantillas.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(RAIZ, 'dist');
const args = new Set(process.argv.slice(2));
const SITIO = (process.env.SITIO_URL || 'https://mercadito.ikigaiwoman.cl').replace(/\/$/, '');
const ENDPOINT = process.env.MERCADITO_ENDPOINT || '';

const advertencias = [];
const advertir = (m) => {
  advertencias.push(m);
  console.warn('⚠️  ' + m);
};

async function hashCarpeta(dir) {
  const h = createHash('sha1');
  for (const f of (await readdir(dir, { recursive: true })).sort()) {
    try {
      h.update(f).update(await readFile(path.join(dir, f)));
    } catch {
      /* es una carpeta */
    }
  }
  return h.digest('hex').slice(0, 10);
}

async function escribir(ruta, contenido) {
  const destino = path.join(DIST, ruta);
  await mkdir(path.dirname(destino), { recursive: true });
  await writeFile(destino, contenido);
}

async function enLotes(items, n, fn) {
  for (let i = 0; i < items.length; i += n) await Promise.all(items.slice(i, i + n).map(fn));
}

/** Imagen para compartir el índice: el logo de IKIGAI sobre musgo. */
async function imagenOG() {
  const logo = await sharp(path.join(RAIZ, 'estaticos/img/logo-ikigai.png'))
    .resize({ height: 300 })
    .ensureAlpha()
    .tint('#e4d6a7')
    .png()
    .toBuffer();
  const texto = Buffer.from(`<svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg">
    <text x="600" y="560" text-anchor="middle" font-family="Georgia, serif" font-size="46" fill="#e4d6a7" letter-spacing="10">MERCADITO</text></svg>`);
  return sharp({ create: { width: 1200, height: 630, channels: 3, background: '#546038' } })
    .composite([{ input: logo, top: 140, left: Math.round(600 - (300 * 425) / 365 / 2) }, { input: texto }])
    .png()
    .toBuffer();
}

/**
 * Un QR impreso nunca debe quedar en 404. Si un código que el sitio publicado
 * conoce no viene en esta publicación (ni como ficha ni como no disponible),
 * algo salió mal en la planilla o en el script: mejor no publicar.
 */
async function verificarQueNoDesaparecenCodigos(fichas, noDisponibles) {
  let anteriores;
  try {
    const r = await fetch(`${SITIO}/version.json?t=${Date.now()}`, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) return; // primera publicación
    anteriores = (await r.json()).codigos;
  } catch {
    advertir('No se pudo leer el sitio publicado para comparar los códigos; se sigue igual.');
    return;
  }
  if (!Array.isArray(anteriores)) return;
  const ahora = new Set([...fichas.map((f) => f.codigo), ...noDisponibles]);
  const perdidos = anteriores.filter((c) => !ahora.has(c));
  if (perdidos.length && !process.env.PERMITIR_QUITAR_CODIGOS) {
    throw new ErrorDatos(
      `Estos códigos ya estaban publicados y desaparecieron: ${perdidos.join(', ')}. ` +
        'Sus QR impresos quedarían en 404. Revisa la hoja "_publicado" de la planilla. ' +
        'Si de verdad hay que quitarlos, corre el workflow con PERMITIR_QUITAR_CODIGOS=1.',
    );
  }
}

async function qr(url) {
  const opciones = { errorCorrectionLevel: 'Q', margin: 1, color: { dark: '#20241a', light: '#ffffff' } };
  const svg = await QRCode.toString(url, { ...opciones, type: 'svg' });
  const png = await QRCode.toBuffer(url, { ...opciones, type: 'png', width: 1200, margin: 2 });
  return { svg: svg.replace(/^<\?xml[^>]*>\s*/, '').replace('<svg ', '<svg role="img" aria-label="Código QR" '), png };
}

async function main() {
  const t0 = Date.now();
  let datos;
  if (args.has('--ejemplo')) {
    datos = await cargarDesdeArchivo(path.join(RAIZ, 'datos/ejemplo.json'));
    console.log('Usando datos de ejemplo (datos/ejemplo.json).');
  } else if (ENDPOINT) {
    console.log('Leyendo la planilla…');
    datos = await cargarDesdeEndpoint(ENDPOINT);
  } else if (process.env.GITHUB_ACTIONS) {
    // En GitHub, construir sin planilla publicaría un sitio vacío encima del
    // bueno y dejaría todos los QR impresos sin ficha.
    throw new ErrorDatos('Falta el secreto MERCADITO_ENDPOINT: no se construye un sitio vacío.');
  } else {
    // Sin planilla conectada todavía: se publica el índice con el estado
    // "Muy pronto", para que el subdominio exista desde el primer día.
    advertir('MERCADITO_ENDPOINT no está definido: se genera el sitio vacío ("Muy pronto").');
    datos = { version: null, emprendimientos: [], no_disponibles: [] };
  }

  const { fichas, noDisponibles, version } = prepararTodo(datos);
  if (!args.has('--ejemplo')) await verificarQueNoDesaparecenCodigos(fichas, noDisponibles);

  await rm(DIST, { recursive: true, force: true });
  await mkdir(DIST, { recursive: true });
  await cp(path.join(RAIZ, 'estaticos'), path.join(DIST, 'assets'), { recursive: true });
  await writeFile(path.join(DIST, 'assets/img/og-mercadito.png'), await imagenOG());

  // La misma URL del Apps Script recibe las inscripciones a la Comunidad IKIGAI
  // (doPost). Queda escrita en /ikigai, así que es pública: ver el README.
  const ctx = { sitio: SITIO, versionAssets: await hashCarpeta(path.join(RAIZ, 'estaticos')), endpoint: ENDPOINT };
  if (!ENDPOINT) advertir('Sin MERCADITO_ENDPOINT, la tarjeta de la Comunidad IKIGAI se muestra como "Muy pronto".');

  const ikigai = await cargarIkigai(path.join(RAIZ, 'datos/ikigai.json'));
  await enLotes([ikigai, ...fichas], 4, (f) => procesarLogo(f, { endpoint: ENDPOINT, raiz: RAIZ, dist: DIST, advertir }));

  // /ikigai: su URL está impresa en un QR, igual que las de /e/<código>.
  await escribir('ikigai.html', paginaIkigai(ikigai, ctx));
  const qrIkigai = await qr(`${SITIO}${ikigai.ruta}`);
  await escribir('qr/ikigai.svg', qrIkigai.svg);
  await escribir('qr/ikigai.png', qrIkigai.png);
  await escribir('qr/ikigai.html', paginaTarjetas([{ f: ikigai, svg: qrIkigai.svg }], ctx, { titulo: ikigai.nombre, sola: true }));

  const tarjetas = [{ f: ikigai, svg: qrIkigai.svg }];
  for (const f of fichas) {
    // /e/<codigo>.html: GitHub Pages lo sirve en /e/<codigo>, sin redirección.
    await escribir(`e/${f.codigo}.html`, paginaFicha(f, ctx));
    const { svg, png } = await qr(`${SITIO}/e/${f.codigo}`);
    await escribir(`qr/${f.codigo}.svg`, svg);
    await escribir(`qr/${f.codigo}.png`, png);
    await escribir(`qr/${f.codigo}.html`, paginaTarjetas([{ f, svg }], ctx, { titulo: f.nombre, sola: true }));
    tarjetas.push({ f, svg });
  }
  for (const codigo of noDisponibles) await escribir(`e/${codigo}.html`, paginaNoDisponible(codigo, ctx));

  await escribir('index.html', paginaIndice(fichas, ctx));
  await escribir('404.html', pagina404(ctx));
  await escribir('qr/index.html', paginaTarjetas(tarjetas, ctx, { titulo: 'Todas las tarjetas' }));
  await escribir('.nojekyll', '');
  await escribir('robots.txt', 'User-agent: *\nDisallow: /qr/\n');
  // El workflow compara esta versión con la de la planilla para saber si hay
  // que volver a publicar.
  await escribir(
    'version.json',
    JSON.stringify({
      version: version || null,
      generado: new Date().toISOString(),
      emprendimientos: fichas.length,
      // Todos los códigos que responden: el próximo build revisa que sigan.
      codigos: [...fichas.map((f) => f.codigo), ...noDisponibles].sort(),
    }) + '\n',
  );

  const resumen = [
    `Listo en ${((Date.now() - t0) / 1000).toFixed(1)} s: ${fichas.length} emprendimientos publicados, ${noDisponibles.length} no disponibles.`,
    ...advertencias.map((a) => `⚠️ ${a}`),
  ];
  console.log('\n' + resumen.join('\n'));
  if (process.env.GITHUB_STEP_SUMMARY) {
    await appendFile(process.env.GITHUB_STEP_SUMMARY, '### Mercadito IKIGAI\n\n' + resumen.map((l) => `- ${l}`).join('\n') + '\n');
  }
}

main().catch(async (e) => {
  const msj = e instanceof ErrorDatos ? e.message : e.stack || String(e);
  console.error('\n❌ No se publicó nada.\n' + msj);
  if (process.env.GITHUB_STEP_SUMMARY) {
    await appendFile(process.env.GITHUB_STEP_SUMMARY, '### ❌ No se publicó nada\n\n```\n' + msj + '\n```\n');
  }
  process.exit(1);
});
