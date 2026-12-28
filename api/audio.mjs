// Sonido de un video de YouTube que no se deja ver fuera de su página.
// La función pide el audio a YouTube y lo entrega por partes a Vaivén. No guarda el audio ni quién lo pide.
// Se usa solo cuando el reproductor oficial falla o la búsqueda avisa de que no se puede insertar.
const PLAYER = 'https://www.youtube.com/youtubei/v1/player?prettyPrint=false&alt=json';
const VISITOR = 'https://www.youtube.com/sw.js_data';
const INVIDIOUS = ['https://yt.chocolatemoo53.com'];
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15';
const UA_INVIDIOUS = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36';
const ID = /^[\w-]{11}$/;
const TROZO = 2 * 1024 * 1024; // 2 MiB por respuesta, por debajo del límite de 4,5 MB de Vercel
const CACHE = new Map(); // id -> { url, tipo, largo, expira }
let visitante = null;
let sinInnerTube = 0;

class Fallo extends Error {
  constructor(tipo, estado = 502) { super(tipo); this.tipo = tipo; this.estado = estado; }
}

const json = (cuerpo, estado = 200) => new Response(JSON.stringify(cuerpo), {
  status: estado, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
});

// Solo para esta página, igual que api/youtube.mjs: así otras webs no usan la función de proxy.
function esDeAqui(request, url) {
  const sitio = request.headers.get('sec-fetch-site');
  if (sitio) return sitio === 'same-origin';
  try { return new URL(request.headers.get('referer')).host === (request.headers.get('host') || url.host); } catch { return false; }
}

async function obtenerVisitante(forzar = false) {
  if (!forzar && visitante && Date.now() - visitante.cuando < 6 * 3600e3) return visitante.dato;
  const letras = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  let azar = '';
  for (let i = 0; i < 11; i++) azar += letras[Math.floor(Math.random() * letras.length)];
  const r = await fetch(VISITOR, {
    headers: {
      'accept-language': 'es', 'user-agent': UA, 'referer': 'https://www.youtube.com/sw.js',
      'cookie': `PREF=tz=America.La_Paz;VISITOR_INFO1_LIVE=${azar};`,
    },
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Fallo('youtube');
  const texto = await r.text();
  if (!texto.startsWith(")]}'")) throw new Fallo('youtube');
  let datos;
  try { datos = JSON.parse(texto.slice(texto.indexOf('\n') + 1)); } catch { throw new Fallo('youtube'); }
  const fila = datos?.[0]?.[2]?.[0]?.[0];
  const dato = typeof fila?.[13] === 'string' ? fila[13] : '';
  if (!dato) throw new Fallo('youtube');
  visitante = { dato, cuando: Date.now() };
  return dato;
}

async function pedirPlayer(id) {
  const visitorData = await obtenerVisitante();
  const cuerpo = {
    videoId: id, racyCheckOk: true, contentCheckOk: true,
    playbackContext: { contentPlaybackContext: { vis: 0, splay: false, lactMilliseconds: '-1', signatureTimestamp: 20802 } },
    context: {
      client: {
        hl: 'es', gl: 'US', clientName: 'VISIONOS', clientVersion: '1.02', osName: 'visionOS', osVersion: '26.5.23O471',
        platform: 'MOBILE', originalUrl: 'https://www.youtube.com', visitorData,
      },
      user: { enableSafetyMode: false, lockedSafetyMode: false },
      request: { useSsl: true, internalExperimentFlags: [] },
    },
  };
  const r = await fetch(PLAYER, {
    method: 'POST',
    headers: {
      'content-type': 'application/json', 'origin': 'https://www.youtube.com', 'user-agent': UA,
      'x-youtube-client-name': '101', 'x-youtube-client-version': '1.02', 'x-goog-visitor-id': visitorData,
    },
    body: JSON.stringify(cuerpo), signal: AbortSignal.timeout(8000),
  });
  const j = await r.json().catch(() => null);
  return { r, j };
}

async function pedirInvidious(id) {
  for (const base of INVIDIOUS) {
    try {
      const r = await fetch(`${base}/api/v1/videos/${encodeURIComponent(id)}?local=true`, {
        headers: { accept: 'application/json', 'user-agent': UA_INVIDIOUS },
        signal: AbortSignal.timeout(8000),
      });
      if (!r.ok) continue;
      const j = await r.json().catch(() => null);
      const formatos = (j?.adaptiveFormats || [])
        .filter((f) => f?.url && (f.type || '').startsWith('audio/'))
        .map((f) => ({ url: f.url, mimeType: f.type, bitrate: f.bitrate, contentLength: f.clen }));
      if (formatos.length) return guardarElegido(id, formatos);
    } catch { /* se prueba el siguiente puente */ }
  }
  throw new Fallo('no-audio', 404);
}

async function resolver(id, forzar = false) {
  const ahora = Date.now();
  const guardado = CACHE.get(id);
  if (!forzar && guardado && guardado.expira > ahora) return guardado;
  if (sinInnerTube < ahora) {
    try {
      const pedir = async () => {
        const { r, j } = await pedirPlayer(id).catch(() => { throw new Fallo('youtube'); });
        if (!r.ok) throw new Fallo('youtube');
        return j;
      };
      let j = await pedir();
      let estado = j?.playabilityStatus?.status;
      // Si YouTube pide iniciar sesión suele ser un visitante caducado: se pide otro y se reintenta una vez.
      if (estado === 'LOGIN_REQUIRED') {
        visitante = null;
        j = await pedir();
        estado = j?.playabilityStatus?.status;
      }
      if (estado === 'OK') return guardarFormato(id, j);
      if (estado === 'LOGIN_REQUIRED') sinInnerTube = Date.now() + 10 * 60e3;
    } catch (e) {
      if (!(e instanceof Fallo) || e.tipo !== 'youtube') throw e;
      sinInnerTube = Date.now() + 10 * 60e3;
    }
  }
  // Desde servidores de Vercel YouTube suele pedir inicio de sesión; se resuelve por un puente Invidious.
  return pedirInvidious(id);
}

function guardarElegido(id, formatos) {
  const orden = (a, b) => (+b.bitrate || 0) - (+a.bitrate || 0);
  const elegido = formatos.filter((f) => /^audio\/mp4/i.test(f.mimeType || '')).sort(orden)[0]
    || formatos.filter((f) => /^audio\/webm/i.test(f.mimeType || '')).sort(orden)[0]
    || formatos.sort(orden)[0];
  if (!elegido) throw new Fallo('no-audio', 404);
  const ahora = Date.now();
  let expira = ahora + 1800e3;
  try {
    const e = Number(new URL(elegido.url).searchParams.get('expire')) * 1000;
    if (Number.isFinite(e) && e > ahora) expira = Math.min(expira, e - 60e3);
  } catch { /* se queda con media hora */ }
  const dato = {
    url: elegido.url, tipo: (elegido.mimeType || 'audio/mp4').split(';')[0],
    largo: Number(elegido.contentLength) || 0, expira,
  };
  CACHE.set(id, dato);
  if (CACHE.size > 60) CACHE.delete(CACHE.keys().next().value);
  return dato;
}

function guardarFormato(id, j) {
  const formatos = (j.streamingData?.adaptiveFormats || []).filter((f) => f?.url && (f.mimeType || '').startsWith('audio/'));
  return guardarElegido(id, formatos);
}

// Devuelve el rango que se pide a YouTube y el estado que se le responde al navegador.
function rangoPara(cabecera, largo) {
  if (!cabecera) {
    if (largo && largo <= 3.5 * 1024 * 1024) return { youtube: `bytes=0-${largo - 1}`, estado: 200 };
    return { youtube: `bytes=0-${TROZO - 1}`, estado: 206 };
  }
  const m = /^bytes=(\d*)-(\d*)$/.exec(cabecera.trim());
  if (!m || (!m[1] && !m[2])) return null;
  if (!m[1]) {
    if (!largo) return { youtube: cabecera, estado: 206 };
    const inicio = Math.max(0, largo - Number(m[2]));
    return { youtube: `bytes=${inicio}-${largo - 1}`, estado: 206 };
  }
  const inicio = Number(m[1]);
  if (largo && inicio >= largo) return { invalido: true, largo };
  let fin = m[2] !== '' ? Number(m[2]) : inicio + TROZO - 1;
  if (largo) fin = Math.min(fin, largo - 1);
  fin = Math.min(fin, inicio + TROZO - 1);
  if (fin < inicio) return null;
  return { youtube: `bytes=${inicio}-${fin}`, estado: 206 };
}

async function pedirAudio(id, rango) {
  for (let intento = 0; intento < 2; intento++) {
    const dato = await resolver(id, intento > 0);
    const r = await fetch(dato.url, {
      headers: rango ? { Range: rango } : {}, signal: AbortSignal.timeout(8000),
    });
    if ((r.status === 403 || r.status === 410) && intento === 0) { CACHE.delete(id); continue; }
    return { r, dato };
  }
  throw new Fallo('youtube');
}

export async function GET(request) {
  const url = new URL(request.url, 'https://vaiven.local');
  if (!esDeAqui(request, url)) return json({ error: 'no-permitido' }, 403);
  const id = url.searchParams.get('id') || '';
  if (!ID.test(id)) return json({ error: 'id' }, 400);
  try {
    const dato = await resolver(id);
    const elegido = rangoPara(request.headers.get('range'), dato.largo);
    if (!elegido) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${dato.largo || '*'}`, 'accept-ranges': 'bytes' } });
    if (elegido.invalido) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${elegido.largo}`, 'accept-ranges': 'bytes' } });
    const { r } = await pedirAudio(id, elegido.youtube);
    if (r.status === 416) {
      const hs = new Headers({ 'accept-ranges': 'bytes' });
      const cr = r.headers.get('content-range');
      if (cr) hs.set('content-range', cr);
      return new Response(null, { status: 416, headers: hs });
    }
    if (!r.ok && r.status !== 206) return json({ error: 'audio' }, 502);
    const cuerpo = await r.arrayBuffer();
    const headers = new Headers({
      'content-type': r.headers.get('content-type') || dato.tipo,
      'content-length': String(cuerpo.byteLength),
      'accept-ranges': 'bytes', 'cache-control': 'no-store',
    });
    if (elegido.estado === 200) return new Response(cuerpo, { status: 200, headers });
    if (r.status === 200) return new Response(cuerpo, { status: 200, headers });
    const cr = r.headers.get('content-range');
    if (cr) headers.set('content-range', cr);
    return new Response(cuerpo, { status: 206, headers });
  } catch (e) {
    return json({ error: e.tipo || 'sin-respuesta' }, e.estado || 502);
  }
}
