// Fichas en memoria: une las canciones de Audius (a:), las propias (l:) y los videos de YouTube (y:).
import { porIds } from './audius.js';
import { fichasPropias, guardarPropia, borrarPropia, pedirPermanencia } from './almacen.js';
import { leerEtiquetas } from './etiquetas.js';
import { esVideo, datosDe } from './youtube.js';

const fichas = new Map();
const perdidas = new Set();
export const propias = [];

export const ficha = (ref) => fichas.get(ref);
export const esPropia = (ref) => ref.startsWith('l:');

export function recordar(lista) {
  for (const f of lista) { fichas.set(f.ref, f); perdidas.delete(f.ref); }
  return lista.map((f) => f.ref);
}

function comoFicha(g) {
  let portada = null;
  if (g.portada) { const u = URL.createObjectURL(g.portada); portada = { chica: u, media: u, grande: u, espejos: [], tipo: g.portada.type }; }
  return {
    ref: `l:${g.id}`, titulo: g.titulo, artista: g.artista || 'Sin artista', duracion: g.duracion,
    portada, enlace: null, propia: true, peso: g.peso, archivo: g.archivo,
  };
}

export async function cargarPropias() {
  const lista = (await fichasPropias()).map(comoFicha);
  propias.length = 0;
  propias.push(...recordar(lista));
}

// Pide a Audius los datos que falten para una lista de referencias.
export async function completar(refs) {
  const faltan = [...new Set(refs)].filter((r) => r.startsWith('a:') && !fichas.has(r) && !perdidas.has(r));
  if (!faltan.length) return;
  recordar(await porIds(faltan.map((r) => r.slice(2))));
  for (const r of faltan) if (!fichas.has(r)) perdidas.add(r);
}

// Los videos se consultan de uno en uno, solo cuando se ven en pantalla y de cuatro en cuatro como mucho.
const enCurso = new Map(); const enFila = []; let activos = 0;
function seguir() {
  while (activos < 4 && enFila.length) { activos++; enFila.shift()().finally(() => { activos--; seguir(); }); }
}
export function completarVideo(ref) {
  if (!esVideo(ref) || fichas.has(ref) || perdidas.has(ref)) return Promise.resolve();
  if (!enCurso.has(ref)) {
    enCurso.set(ref, new Promise((ok, mal) => {
      enFila.push(() => datosDe(ref.slice(2)).then((f) => { if (f) recordar([f]); else perdidas.add(ref); }).then(ok, mal).finally(() => enCurso.delete(ref)));
      seguir();
    }));
  }
  return enCurso.get(ref);
}
export const sePuedeTocar = (ref) => fichas.has(ref) || (esVideo(ref) && !perdidas.has(ref));

export const estaPerdida = (ref) => perdidas.has(ref) || (esPropia(ref) && !fichas.has(ref));

// ---------- Añadir archivos propios ----------
const AUDIO = /\.(mp3|m4a|m4b|mp4|aac|flac|ogg|oga|opus|wav|weba|webm)$/i;

const medir = (archivo) => new Promise((ok) => {
  const a = new Audio(); const u = URL.createObjectURL(archivo);
  const fin = (n) => { clearTimeout(t); a.removeAttribute('src'); a.load(); URL.revokeObjectURL(u); ok(n); };
  const t = setTimeout(() => fin(0), 8000);
  a.preload = 'metadata';
  a.onloadedmetadata = () => {
    if (Number.isFinite(a.duration)) return fin(a.duration);
    // Algunos archivos no declaran su duración: se salta al final para conocerla.
    a.ondurationchange = () => Number.isFinite(a.duration) && fin(a.duration);
    a.currentTime = 1e7;
  };
  a.onerror = () => fin(null);
  a.src = u;
});

async function reducir(blob) {
  try {
    const m = await createImageBitmap(blob);
    const k = Math.min(1, 1000 / Math.max(m.width, m.height));
    if (k === 1 && blob.size < 600_000) return blob;
    const c = new OffscreenCanvas(Math.round(m.width * k), Math.round(m.height * k));
    c.getContext('2d').drawImage(m, 0, 0, c.width, c.height);
    return await c.convertToBlob({ type: 'image/jpeg', quality: 0.88 });
  } catch { return blob; }
}

export async function agregarArchivos(archivos, alAvanzar) {
  const r = { nuevas: [], repetidas: 0, noSirven: [], sinEspacio: false };
  const lista = [...archivos];
  if (lista.length) pedirPermanencia();
  for (const [i, f] of lista.entries()) {
    alAvanzar?.(i + 1, lista.length);
    if (!f.type.startsWith('audio/') && !AUDIO.test(f.name)) { r.noSirven.push(f.name); continue; }
    if (propias.some((ref) => { const x = fichas.get(ref); return x.archivo === f.name && x.peso === f.size; })) { r.repetidas++; continue; }
    const duracion = await medir(f);
    if (duracion === null) { r.noSirven.push(f.name); continue; }
    const e = await leerEtiquetas(f);
    const g = {
      id: crypto.randomUUID(), titulo: e.titulo, artista: e.artista, album: e.album, duracion,
      portada: e.portada ? await reducir(e.portada) : null, peso: f.size, archivo: f.name, agregada: Date.now() + i,
    };
    try {
      await guardarPropia(g, new Blob([f], { type: f.type || 'audio/mpeg' }));
    } catch (error) {
      if (error?.name === 'QuotaExceededError') r.sinEspacio = true; else r.noSirven.push(f.name);
      if (r.sinEspacio) break;
      continue;
    }
    const [ref] = recordar([comoFicha(g)]);
    propias.unshift(ref);
    r.nuevas.push(ref);
  }
  return r;
}

export async function quitarPropia(ref) {
  await borrarPropia(ref.slice(2));
  const f = fichas.get(ref);
  if (f?.portada) URL.revokeObjectURL(f.portada.media);
  fichas.delete(ref);
  const i = propias.indexOf(ref);
  if (i >= 0) propias.splice(i, 1);
}
