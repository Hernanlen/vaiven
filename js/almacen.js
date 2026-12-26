// Todo lo que se recuerda entre visitas.
// - Ajustes, favoritas, listas y cola: localStorage (solo referencias, nunca datos de Audius ni de YouTube).
// - Canciones propias: IndexedDB, en este dispositivo.

const CLAVE = 'vaiven:v1';

const inicial = () => ({
  volumen: 0.8, silencio: false, aleatorio: false, repetir: 'no',
  favoritas: [], listas: [], cola: [], base: null, indice: -1, segundo: 0, atajos: true,
  claveYt: '', soloPortada: false, acepto: '', pais: 'Todo el mundo',
  bloqueados: {}, // videos que YouTube no dejó reproducir aquí: { id: cuándo }
});

export const datos = inicial();

function leer() {
  try {
    const crudo = JSON.parse(localStorage.getItem(CLAVE) || 'null');
    if (!crudo || typeof crudo !== 'object') return;
    const d = inicial();
    for (const k of Object.keys(d)) {
      if (k in crudo && (d[k] === null || (crudo[k] !== null && typeof crudo[k] === typeof d[k]))) d[k] = crudo[k];
    }
    Object.assign(datos, d);
  } catch { /* datos dañados: se empieza de cero */ }
}
leer();

let espera = 0;
export function guardar(ya = false) {
  clearTimeout(espera);
  const escribir = () => {
    try { localStorage.setItem(CLAVE, JSON.stringify(datos)); } catch { /* sin espacio o bloqueado */ }
  };
  if (ya) escribir(); else espera = setTimeout(escribir, 250);
}

// Si hay dos pestañas abiertas, las favoritas y listas se ponen de acuerdo.
export function alCambiarEnOtraPestana(fn) {
  addEventListener('storage', (e) => {
    if (e.key !== CLAVE || !e.newValue) return;
    try {
      const otro = JSON.parse(e.newValue);
      if (Array.isArray(otro.favoritas)) datos.favoritas = otro.favoritas;
      if (Array.isArray(otro.listas)) datos.listas = otro.listas;
      fn();
    } catch { /* se ignora */ }
  });
}

// ---------- IndexedDB ----------
let conexion;
function abrir() {
  conexion ||= new Promise((ok, mal) => {
    const p = indexedDB.open('vaiven', 1);
    p.onupgradeneeded = () => {
      p.result.createObjectStore('fichas', { keyPath: 'id' });
      p.result.createObjectStore('audios');
    };
    p.onsuccess = () => {
      p.result.onversionchange = () => p.result.close();
      ok(p.result);
    };
    p.onerror = () => { conexion = null; mal(p.error); };
  });
  return conexion;
}

const esperar = (tx) => new Promise((ok, mal) => {
  tx.oncomplete = () => ok();
  tx.onabort = tx.onerror = () => mal(tx.error);
});
const pedir = (r) => new Promise((ok, mal) => {
  r.onsuccess = () => ok(r.result);
  r.onerror = () => mal(r.error);
});

export async function fichasPropias() {
  const bd = await abrir();
  const f = await pedir(bd.transaction('fichas').objectStore('fichas').getAll());
  return f.sort((a, b) => b.agregada - a.agregada);
}

export async function guardarPropia(ficha, archivo) {
  const bd = await abrir();
  const tx = bd.transaction(['fichas', 'audios'], 'readwrite');
  const fin = esperar(tx);
  tx.objectStore('fichas').put(ficha);
  tx.objectStore('audios').put(archivo, ficha.id);
  await fin;
}

export async function audioPropio(id) {
  const bd = await abrir();
  return pedir(bd.transaction('audios').objectStore('audios').get(id));
}

export async function borrarPropia(id) {
  const bd = await abrir();
  const tx = bd.transaction(['fichas', 'audios'], 'readwrite');
  const fin = esperar(tx);
  tx.objectStore('fichas').delete(id);
  tx.objectStore('audios').delete(id);
  await fin;
}

export const pedirPermanencia = () => navigator.storage?.persist?.().catch(() => false);
