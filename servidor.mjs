// Servidor local para abrir Vaivén en este equipo, con la misma función de audio que en Vercel.
// Uso: node servidor.mjs  ->  http://localhost:8787
import http from 'node:http';
import path from 'node:path';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { GET as audio } from './api/audio.mjs';
import { GET as youtube } from './api/youtube.mjs';

const RAIZ = path.dirname(fileURLToPath(import.meta.url));
const PUERTO = Number(process.env.PORT) || 8787;
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.pdf': 'application/pdf',
};

async function api(req, res, url, funcion) {
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(', ') : v);
  const peticion = new Request(url, { method: req.method, headers });
  const r = await funcion(peticion);
  res.writeHead(r.status, Object.fromEntries(r.headers));
  res.end(Buffer.from(await r.arrayBuffer()));
}

const servidor = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || `localhost:${PUERTO}`}`);
    if (url.pathname === '/api/audio' && req.method === 'GET') return await api(req, res, url, audio);
    if (url.pathname === '/api/youtube' && req.method === 'GET') return await api(req, res, url, youtube);
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
    const ruta = path.resolve(RAIZ, `.${decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname)}`);
    if (!ruta.startsWith(RAIZ + path.sep)) { res.writeHead(403); return res.end(); }
    const info = await stat(ruta);
    if (!info.isFile()) { res.writeHead(404); return res.end(); }
    const cuerpo = await readFile(ruta);
    res.writeHead(200, {
      'content-type': TIPOS[path.extname(ruta).toLowerCase()] || 'application/octet-stream',
      'content-length': cuerpo.length, 'cache-control': 'no-cache',
    });
    res.end(req.method === 'HEAD' ? undefined : cuerpo);
  } catch (e) {
    if (e?.code === 'ENOENT') { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); res.end('No encontrado'); return; }
    res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' }); res.end('Error');
  }
});
servidor.listen(PUERTO, '127.0.0.1', () => console.log(`Vaivén en http://localhost:${PUERTO}`));
