// Puente Invidious público: de ahí salen el audio de los videos que YouTube no deja insertar
// y las recomendaciones del video que se está escuchando. Se guarda un rato en memoria.
export const INVIDIOUS = 'https://yt.chocolatemoo53.com';
const DETALLE_MS = 10 * 60e3;
const detalles = new Map(); // id -> { datos, expira }
const pidiendo = new Map(); // id -> promesa en curso
const direcciones = new Map(); // id -> { url, expira }

export async function detalle(id) {
  const ahora = Date.now();
  const guardado = detalles.get(id);
  if (guardado && guardado.expira > ahora) return guardado.datos;
  if (pidiendo.has(id)) return pidiendo.get(id);
  const p = (async () => {
    const r = await fetch(`${INVIDIOUS}/api/v1/videos/${encodeURIComponent(id)}?local=true`, {
      headers: { accept: 'application/json' }, signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) throw new Error('sin-detalle');
    const j = await r.json();
    if (!j || typeof j !== 'object') throw new Error('sin-detalle');
    detalles.set(id, { datos: j, expira: Date.now() + DETALLE_MS });
    if (detalles.size > 60) detalles.delete(detalles.keys().next().value);
    return j;
  })();
  pidiendo.set(id, p);
  try { return await p; } finally { pidiendo.delete(id); }
}

export async function audio(id) {
  const ahora = Date.now();
  const guardada = direcciones.get(id);
  if (guardada && guardada.expira > ahora) return guardada.url;
  const j = await detalle(id);
  const formatos = (j.adaptiveFormats || []).filter((f) => f?.url && /^audio\//.test(f.type || ''));
  const orden = (a, b) => (+b.bitrate || 0) - (+a.bitrate || 0);
  const elegido = formatos.filter((f) => /^audio\/mp4/i.test(f.type || '')).sort(orden)[0]
    || formatos.filter((f) => /^audio\/webm/i.test(f.type || '')).sort(orden)[0]
    || formatos.sort(orden)[0];
  if (!elegido) { detalles.delete(id); throw new Error('sin-audio'); }
  let expira = ahora + 1800e3;
  try {
    const e = Number(new URL(elegido.url).searchParams.get('expire')) * 1000;
    if (Number.isFinite(e) && e > ahora) expira = Math.min(expira, e - 60e3);
  } catch { /* se queda con media hora */ }
  direcciones.set(id, { url: elegido.url, expira });
  if (direcciones.size > 40) direcciones.delete(direcciones.keys().next().value);
  return elegido.url;
}

// Si una dirección de audio falla, se olvida para pedir otra nueva.
export function olvidar(id) {
  direcciones.delete(id);
  detalles.delete(id);
}
