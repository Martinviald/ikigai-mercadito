// Logos: los descarga de donde estén, los optimiza y, si la planilla no trae
// color, saca el color de marca del propio logo.

import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { acentos, luminancia } from './utiles.mjs';
import { pedirJSON, urlLogoDrive } from './datos.mjs';

const MAX_BYTES = 8 * 1024 * 1024;

async function bytesDelLogo(origen, { endpoint, raiz, codigo }) {
  if (!origen) return null;
  if (origen.tipo === 'archivo') {
    const buf = await readFile(path.resolve(raiz, origen.ruta));
    return origen.pintar ? pintarSilueta(buf, origen.pintar) : buf;
  }
  if (origen.tipo === 'drive') {
    if (!endpoint) throw new Error('logo en Drive, pero no hay endpoint');
    const r = await pedirJSON(urlLogoDrive(endpoint, codigo));
    if (!r.base64) throw new Error(r.error || 'el endpoint no devolvió la imagen');
    return Buffer.from(r.base64, 'base64');
  }
  if (origen.tipo === 'url') {
    const r = await fetch(origen.url, { redirect: 'follow', signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > MAX_BYTES) throw new Error('la imagen pesa más de 8 MB');
    return buf;
  }
  throw new Error(`tipo de logo desconocido: ${origen.tipo}`);
}

/** Una silueta (lo que importa es su transparencia) pintada de un color. */
async function pintarSilueta(buf, color) {
  const { width, height } = await sharp(buf).metadata();
  const alfa = await sharp(buf).ensureAlpha().extractChannel('alpha').toBuffer();
  return sharp({ create: { width, height, channels: 3, background: color } }).joinChannel(alfa).png().toBuffer();
}

/** Color dominante del logo, si es un color "de marca" y no blanco, negro o gris. */
async function colorDominante(buf) {
  const { dominant } = await sharp(buf).flatten({ background: '#ffffff' }).stats();
  const h = '#' + [dominant.r, dominant.g, dominant.b].map((v) => v.toString(16).padStart(2, '0')).join('');
  const max = Math.max(dominant.r, dominant.g, dominant.b);
  const min = Math.min(dominant.r, dominant.g, dominant.b);
  const saturacion = max === 0 ? 0 : (max - min) / max;
  const l = luminancia(h);
  if (saturacion < 0.18 || l > 0.85 || l < 0.02) return null;
  return h;
}

/**
 * Procesa el logo de una ficha. Si falla, la ficha queda con sus iniciales y
 * se informa como advertencia: una foto rota no debe impedir que se publiquen
 * los datos de transferencia de todas las demás.
 */
export async function procesarLogo(ficha, { endpoint, raiz, dist, advertir }) {
  let buf;
  try {
    buf = await bytesDelLogo(ficha.logoOrigen, { endpoint, raiz, codigo: ficha.codigo });
  } catch (e) {
    advertir(`${ficha.nombre}: no se pudo descargar el logo (${e.message}). Se muestran sus iniciales.`);
    return;
  }
  if (!buf) return;

  try {
    let img = sharp(buf, { failOn: 'error' }).rotate();
    // Recorta los márgenes blancos o transparentes que suelen traer los logos
    // exportados desde Canva, para que todos llenen su recuadro parecido.
    try {
      const recortado = await img.clone().trim({ threshold: 12 }).toBuffer();
      const meta = await sharp(recortado).metadata();
      if (meta.width > 24 && meta.height > 24) img = sharp(recortado);
    } catch {
      /* sin márgenes que recortar */
    }
    const base = await img.png().toBuffer();
    const hash = createHash('sha1').update(base).digest('hex').slice(0, 8);
    const dir = path.join(dist, 'logos');
    await mkdir(dir, { recursive: true });

    const nombre = (ancho, ext) => `${ficha.archivoQR}-${hash}-${ancho}.${ext}`;
    const caja = (ancho) => sharp(base).resize(ancho, ancho, { fit: 'inside', withoutEnlargement: false });
    await writeFile(path.join(dir, nombre(240, 'webp')), await caja(240).webp({ quality: 90 }).toBuffer());
    await writeFile(path.join(dir, nombre(480, 'webp')), await caja(480).webp({ quality: 88 }).toBuffer());
    // Para la vista previa en WhatsApp e Instagram: PNG cuadrado sobre blanco.
    const og = await sharp({ create: { width: 600, height: 600, channels: 3, background: '#ffffff' } })
      .composite([{ input: await caja(440).png().toBuffer(), gravity: 'center' }])
      .png()
      .toBuffer();
    await writeFile(path.join(dir, nombre(600, 'png')), og);

    const meta = await sharp(await caja(480).png().toBuffer()).metadata();
    ficha.logo = {
      src: `/logos/${nombre(240, 'webp')}`,
      src2x: `/logos/${nombre(480, 'webp')}`,
      og: `/logos/${nombre(600, 'png')}`,
      proporcion: meta.width / meta.height,
    };

    if (!ficha.colorPlanilla) {
      const c = await colorDominante(base);
      if (c) ficha.acentos = acentos(c);
    }
  } catch (e) {
    advertir(`${ficha.nombre}: el logo no es una imagen que se pueda leer (${e.message}). Se muestran sus iniciales.`);
    ficha.logo = null;
  }
}
