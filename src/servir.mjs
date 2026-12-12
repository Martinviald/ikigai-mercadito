// Servidor local que imita a GitHub Pages: /e/abc sirve /e/abc.html, y lo
// que no existe responde 404.html. Solo escucha en este computador.
//
//   node src/servir.mjs [puerto]

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist');
const PUERTO = Number(process.argv[2] || process.env.PUERTO || 8080);
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
};

async function existe(f) {
  try {
    return (await stat(f)).isFile();
  } catch {
    return false;
  }
}

export function crearServidor() {
  return createServer(async (req, res) => {
    const ruta = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const base = path.join(DIST, path.normalize(ruta).replace(/^(\.\.[/\\])+/, ''));
    if (!base.startsWith(DIST)) return res.writeHead(403).end();
    const candidatos = [base, base + '.html', path.join(base, 'index.html')];
    for (const c of candidatos) {
      if (await existe(c)) {
        res.writeHead(200, { 'content-type': TIPOS[path.extname(c)] || 'application/octet-stream', 'cache-control': 'no-store' });
        return res.end(await readFile(c));
      }
    }
    res.writeHead(404, { 'content-type': TIPOS['.html'] });
    res.end(await readFile(path.join(DIST, '404.html')).catch(() => 'No encontrado'));
  });
}

/**
 * Imita el Apps Script para probar la inscripción a la Comunidad IKIGAI sin tocar la
 * planilla real. Como Google: el POST a /exec responde una redirección 302 a
 * otra URL (/echo), que entrega el JSON, y las dos llevan
 * Access-Control-Allow-Origin: *. Corre en otro puerto, así que es otro
 * origen, igual que script.google.com.
 *
 * Casos especiales, según el correo:
 *   contiene "sincors"  responde sin cabeceras CORS (el navegador no la deja leer)
 *   contiene "falla"    responde 500 con una página HTML, como Google cuando algo se cae
 *
 * `inscritos` guarda lo recibido, para revisarlo en las pruebas.
 *
 * Las métricas (accion "medir") quedan en `metricas`: un elemento por pedido,
 * con el cuerpo tal cual llegó (`crudo`), los eventos y si traía cookies.
 */
export function crearEndpointPrueba() {
  const inscritos = [];
  const metricas = [];
  const respuestas = new Map();
  let n = 0;
  const srv = createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    if (req.method === 'POST' && url.pathname === '/exec') {
      let cuerpo = '';
      req.setEncoding('utf8');
      req.on('data', (c) => (cuerpo += c));
      req.on('end', () => {
        let d = {};
        try {
          d = JSON.parse(cuerpo);
        } catch {
          /* cuerpo roto: responde como el script */
        }
        if (d.accion === 'medir') {
          metricas.push({ crudo: cuerpo, eventos: Array.isArray(d.eventos) ? d.eventos : [], cookie: req.headers.cookie || '' });
          res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*' });
          return res.end(JSON.stringify({ ok: true }));
        }
        const correo = String(d.correo || '').trim().toLowerCase();
        const cors = correo.includes('sincors') ? {} : { 'access-control-allow-origin': '*' };
        if (correo.includes('falla')) {
          res.writeHead(500, { 'content-type': 'text/html', ...cors });
          return res.end('<html><body>Error</body></html>');
        }
        let r;
        if (d.accion !== 'suscribir') r = { ok: false, error: 'accion' };
        else if (String(d.sitio_web || '').trim()) r = { ok: true };
        else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(correo)) r = { ok: false, error: 'correo' };
        else if (!String(d.consentimiento || '').trim()) r = { ok: false, error: 'consentimiento' };
        else if (inscritos.some((x) => x.correo === correo)) r = { ok: true, ya: true };
        else {
          inscritos.push({ ...d, correo });
          r = { ok: true };
        }
        const id = String(++n);
        respuestas.set(id, { r, cors });
        res.writeHead(302, { location: `/echo?id=${id}`, ...cors });
        res.end();
      });
      return;
    }
    if (req.method === 'GET' && url.pathname === '/echo' && respuestas.has(url.searchParams.get('id'))) {
      const { r, cors } = respuestas.get(url.searchParams.get('id'));
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', ...cors });
      return res.end(JSON.stringify(r));
    }
    res.writeHead(404, { 'content-type': 'text/plain' }).end('No encontrado');
  });
  srv.inscritos = inscritos;
  srv.metricas = metricas;
  return srv;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  crearServidor().listen(PUERTO, '127.0.0.1', () => console.log(`Vista previa en http://localhost:${PUERTO}`));
}
