// Conexión con la API pública de Audius.
// Regla de sus condiciones: sus datos solo viven en memoria durante la visita.
// Por eso aquí no se guarda nada en disco; al volver se piden otra vez por su id.

const BASE = 'https://api.audius.co/v1';
const APP = 'Vaiven';

export class ErrorDeMusica extends Error {
  constructor(tipo) { super(tipo); this.tipo = tipo; }
}

async function pedir(ruta, params = [], signal) {
  const q = new URLSearchParams(params);
  q.append('app_name', APP);
  let r;
  try {
    r = await fetch(`${BASE}${ruta}?${q}`, { signal });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new ErrorDeMusica(navigator.onLine === false ? 'sin-internet' : 'sin-respuesta');
  }
  if (r.status === 429) throw new ErrorDeMusica('muchas-peticiones');
  if (!r.ok) throw new ErrorDeMusica('sin-respuesta');
  const j = await r.json();
  return Array.isArray(j.data) ? j.data : [];
}

const https = (u) => (typeof u === 'string' && u.startsWith('https://') ? u : null);

function portadas(art) {
  if (!art) return null;
  const chica = https(art['150x150']);
  const media = https(art['480x480']);
  const grande = https(art['1000x1000']) || media;
  if (!chica && !media) return null;
  return {
    chica: chica || media,
    media: media || chica,
    grande: grande || chica,
    espejos: (art.mirrors || []).filter(https),
  };
}

function normalizar(t) {
  if (!t || !t.id || !t.title) return null;
  if (t.is_streamable === false || t.is_stream_gated || t.is_delete || t.is_unlisted) return null;
  if (t.access && t.access.stream === false) return null;
  return {
    ref: `a:${t.id}`,
    titulo: String(t.title).trim(),
    artista: String(t.user?.name || 'Artista sin nombre').trim(),
    duracion: Number(t.duration) || 0,
    portada: portadas(t.artwork),
    enlace: https(`https://audius.co${t.permalink || ''}`),
    propia: false,
  };
}

const limpiar = (lista) => lista.map(normalizar).filter(Boolean);

export const GENEROS = [
  ['', 'Todo'],
  ['Latin', 'Latina'],
  ['Pop', 'Pop'],
  ['Hip-Hop/Rap', 'Hip-hop'],
  ['R&B/Soul', 'R&B y soul'],
  ['Electronic', 'Electrónica'],
  ['House', 'House'],
  ['Lo-Fi', 'Lo-fi'],
  ['Rock', 'Rock'],
  ['Jazz', 'Jazz'],
  ['Ambient', 'Ambiental'],
];

export async function masEscuchadas(genero, signal) {
  const p = [['time', 'week'], ['limit', '40']];
  if (genero) p.push(['genre', genero]);
  return limpiar(await pedir('/tracks/trending', p, signal));
}

export async function buscar(texto, signal) {
  return limpiar(await pedir('/tracks/search', [['query', texto], ['limit', '40']], signal));
}

export async function porIds(ids) {
  const salida = [];
  for (let i = 0; i < ids.length; i += 40) {
    const parte = ids.slice(i, i + 40);
    salida.push(...limpiar(await pedir('/tracks', parte.map((id) => ['id', id]))));
  }
  return salida;
}

export const urlDeAudio = (ref) =>
  `${BASE}/tracks/${encodeURIComponent(ref.slice(2))}/stream?app_name=${APP}`;
