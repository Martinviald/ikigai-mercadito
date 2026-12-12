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

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  crearServidor().listen(PUERTO, '127.0.0.1', () => console.log(`Vista previa en http://localhost:${PUERTO}`));
}
