// YouTube con su reproductor oficial siempre que se deja ver. Si no, Vaivén pide solo el sonido a api/audio.mjs.
// - Sin clave: los videos oficiales de canciones y artistas conocidos se localizan en Wikidata.
// - Búsqueda completa, con la API de YouTube (100 al día): en la página publicada pasa por api/youtube.mjs,
//   que tiene la clave; en este equipo usa la clave que la persona pegó en Ayuda.
// - Títulos y miniaturas viven en memoria; en disco solo se guarda el identificador del video.
import { ErrorDeMusica } from './audius.js';
import { datos, guardar } from './almacen.js';

export const esVideo = (ref) => !!ref && ref.startsWith('y:');
export const enlaceDe = (id) => `https://www.youtube.com/watch?v=${id}`;
export const buscarFuera = (texto) => `https://www.youtube.com/results?search_query=${encodeURIComponent(texto)}`;
const ID = /^[\w-]{11}$/;

// En la página publicada nadie pega su clave: YouTube pide una sola por aplicación.
export const enEsteEquipo = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
let publicada = false;
export const completa = () => (enEsteEquipo ? !!datos.claveYt : publicada);
export const alSaber = enEsteEquipo ? Promise.resolve() : fetch('api/youtube').then((r) => r.json()).then((j) => { publicada = !!j.activa; }).catch(() => {});

// "(Video oficial)" y parecidos no aportan nada en la lista.
const sinCola = (t) => t.replace(/\s*[([][^)\]]*\b(official|oficial|videoclip)\b[^)\]]*[)\]]/gi, '').trim() || t;

// Los audios oficiales, con la portada fija, salen en canales que YouTube llama "Artista - Topic".
const DE_TEMA = / - (Topic|Tema)$/;

function ficha(id, titulo, artista, duracion = 0, oficial) {
  const base = `https://i.ytimg.com/vi/${id}/`;
  return {
    ref: `y:${id}`, titulo: sinCola(String(titulo || '').trim()) || 'Video sin título', artista: String(artista || 'YouTube').replace(DE_TEMA, '').trim(), duracion,
    portada: { chica: `${base}mqdefault.jpg`, media: `${base}mqdefault.jpg`, grande: `${base}hqdefault.jpg`, espejos: [] },
    enlace: enlaceDe(id), propia: false, video: true, oficial,
  };
}
// Para los videos que llegan desde las recomendaciones de Invidious.
export const fichaDeVideo = (id, { titulo, artista, duracion, oficial } = {}) => ficha(id, titulo, artista, duracion, oficial);

async function traer(url, signal) {
  try { return await fetch(url, { signal }); } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new ErrorDeMusica(navigator.onLine === false ? 'sin-internet' : 'sin-respuesta');
  }
}

// Título y canal de un video. Devuelve null si ya no existe o si no permite verse fuera de YouTube.
async function preguntar(url, signal) {
  const r = await traer(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`, signal);
  if ([400, 401, 403, 404].includes(r.status)) return null;
  if (!r.ok) throw new ErrorDeMusica('sin-respuesta');
  return r.json();
}
export async function datosDe(id, signal) {
  const j = await preguntar(enlaceDe(id), signal);
  return j && ficha(id, j.title, j.author_name);
}
export async function datosDeLista(lista, signal) {
  const j = await preguntar(`https://www.youtube.com/playlist?list=${lista}`, signal);
  return j && { nombre: j.title || 'Lista de YouTube', autor: j.author_name || '' };
}

// ---------- Enlaces pegados ----------
export function leerEnlace(texto) {
  let u;
  try { u = new URL(/^https?:\/\//i.test(texto) ? texto : `https://${texto}`); } catch { return null; }
  const casa = u.hostname.replace(/^(www|m|music)\./, '');
  if (!['youtube.com', 'youtu.be', 'youtube-nocookie.com'].includes(casa)) return null;
  const trozos = u.pathname.split('/').filter(Boolean);
  const id = casa === 'youtu.be' ? trozos[0] : u.searchParams.get('v') || (['shorts', 'embed', 'live', 'v'].includes(trozos[0]) ? trozos[1] : null);
  const lista = u.searchParams.get('list');
  // Las mezclas automáticas (RD…) y las listas privadas no se pueden abrir desde fuera.
  const r = { id: ID.test(id || '') ? id : null, lista: /^(PL|UU|OL|FL)[\w-]{8,}$/.test(lista || '') ? lista : null };
  return r.id || r.lista ? r : null;
}

// ---------- Búsqueda sin clave ----------
const limpio = (s) => s.toLocaleLowerCase('es').normalize('NFD').replace(/\p{M}/gu, '');
const consulta = (campos, busca, limite, patron) => `SELECT ${campos} WHERE { hint:Query hint:optimizer "None". SERVICE wikibase:mwapi { bd:serviceParam wikibase:endpoint "www.wikidata.org"; wikibase:api "Search"; mwapi:srsearch "${busca}"; mwapi:srlimit "${limite}". ?i wikibase:apiOutputItem mwapi:title. } ${patron} ?i wikibase:sitelinks ?n. SERVICE wikibase:label { bd:serviceParam wikibase:language "es,mul,en". } } LIMIT 300`;

async function wikidata(q, signal) {
  const r = await traer(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(q)}`, signal);
  if (r.status === 429) throw new ErrorDeMusica('muchas-peticiones');
  if (!r.ok) throw new ErrorDeMusica('sin-respuesta');
  return (await r.json()).results.bindings;
}

async function artistasDe(t, signal) {
  const filas = await wikidata(consulta('?i ?iLabel ?c ?n', `${t} haswbstatement:P2397 haswbstatement:P136`, 8, '?i wdt:P2397 ?c.'), signal);
  const vistos = new Map(); const palabras = limpio(t).split(' ');
  for (const b of filas) {
    const nombre = b.iLabel.value; const n = +b.n.value;
    if (vistos.has(b.i.value) || !/^UC[\w-]{22}$/.test(b.c.value) || !palabras.every((p) => (p.length < 3 ? limpio(nombre).split(/\s+/).includes(p) : limpio(nombre).includes(p)))) continue;
    // "UULP" es la lista que YouTube mantiene con los videos más vistos de cada canal.
    vistos.set(b.i.value, { nombre, lista: `UULP${b.c.value.slice(2)}`, n: n + (limpio(nombre) === limpio(t) ? 1000 : 0) });
  }
  const orden = [...vistos.values()].sort((a, b) => b.n - a.n).slice(0, 3);
  // Algunos canales ya no existen: solo se ofrecen los que YouTube reconoce.
  const siguen = await Promise.all(orden.map((a) => datosDeLista(a.lista, signal).catch((e) => { if (e.name === 'AbortError') throw e; return null; })));
  const vivos = orden.filter((_, i) => siguen[i]); const exacto = vivos.filter((a) => limpio(a.nombre) === limpio(t));
  return exacto.length ? exacto.slice(0, 1) : vivos;
}

async function cancionesDe(t, signal) {
  const filas = await wikidata(consulta('?i ?iLabel ?v ?a ?aLabel ?n', `${t} haswbstatement:P1651 haswbstatement:P175`, 50, '?i wdt:P1651 ?v; wdt:P175 ?a.'), signal);
  const obras = new Map();
  for (const b of filas) {
    if (!ID.test(b.v.value) || /^Q\d+$/.test(b.iLabel.value)) continue;
    const o = obras.get(b.i.value) || { id: b.v.value, titulo: b.iLabel.value, artistas: new Set(), n: +b.n.value };
    if (!/^Q\d+$/.test(b.aLabel.value)) o.artistas.add(b.aLabel.value);
    obras.set(b.i.value, o);
  }
  const palabras = limpio(t).split(' '); const ids = new Set();
  const puntos = (o) => { const s = limpio(`${o.titulo} ${[...o.artistas].join(' ')}`); return palabras.filter((p) => s.includes(p)).length / palabras.length * 1000 + o.n; };
  return [...obras.values()].map((o) => ({ ...o, p: puntos(o) })).filter((o) => o.p >= 500)
    .sort((a, b) => b.p - a.p).filter((o) => !ids.has(o.id) && ids.add(o.id)).map((o) => o.id);
}
// Wikidata puede apuntar a videos borrados: se comprueban antes de mostrarlos.
async function losQueSiguen(ids, signal) {
  const cola = ids.slice(0, 18).map((id, i) => [id, i]); const r = [];
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (cola.length) { const [id, i] = cola.shift(); r[i] = await datosDe(id, signal).catch((e) => { if (e.name === 'AbortError') throw e; return null; }); }
  }));
  return r.filter(Boolean);
}

async function buscarConocidas(texto, signal) {
  // Solo letras y números: el texto va dentro de una consulta.
  const t = texto.replace(/[^\p{L}\p{N}]+/gu, ' ').trim().slice(0, 80);
  if (t.length < 2) return { canciones: [], artistas: [] };
  const [c, a] = await Promise.allSettled([cancionesDe(t, signal).then((ids) => losQueSiguen(ids, signal)), artistasDe(t, signal)]);
  if (signal?.aborted) throw new DOMException('', 'AbortError');
  if (c.status === 'rejected' && a.status === 'rejected') throw c.reason;
  let artistas = a.value || []; const trozos = t.split(' ');
  // "karol g provenza": si no sale nada, prueba con el principio, que suele ser el nombre del artista.
  if (!artistas.length && !c.value?.length && trozos.length > 2) artistas = await artistasDe(trozos.slice(0, 2).join(' '), signal).catch(() => []);
  return { canciones: c.value || [], artistas };
}

// ---------- Búsqueda en todo YouTube, con la clave de la persona ----------
async function api(ruta, params, clave, signal) {
  const r = await traer(`https://www.googleapis.com/youtube/v3/${ruta}?${new URLSearchParams({ ...params, key: clave })}`, signal);
  if (r.ok) return r.json();
  const e = (await r.json().catch(() => null))?.error;
  const motivos = [e?.errors?.[0]?.reason, ...(e?.details || []).map((d) => d.reason)].join(' ');
  if (r.status === 429 || /quota|rateLimit/i.test(motivos)) throw new ErrorDeMusica('limite-youtube');
  throw new ErrorDeMusica(r.status >= 500 ? 'sin-respuesta' : 'clave-youtube');
}
export const probarClave = (clave) => api('videos', { part: 'id', id: 'kJQP7kiw5Fk' }, clave);

const sinCodigos = (s) => new DOMParser().parseFromString(s, 'text/html').documentElement.textContent;
const aSegundos = (d) => { const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(d || ''); return m ? (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0) : 0; };
const yaBuscado = new Map();

async function pedir(q, signal) {
  if (!enEsteEquipo) return pedirPublicada(q, signal);
  const j = await api('search', { part: 'snippet', type: 'video', videoCategoryId: '10', maxResults: '50', q }, datos.claveYt, signal);
  const v = (j.items || []).filter((x) => ID.test(x.id?.videoId || '')).map(({ id, snippet: s }) => ({ id: id.videoId, titulo: sinCodigos(s.title), canal: sinCodigos(s.channelTitle), detalle: sinCodigos(s.description || '') }));
  if (!v.length) return v;
  const d = await api('videos', { part: 'contentDetails,status', id: v.map((x) => x.id).join(',') }, datos.claveYt, signal).catch((e) => { if (e.name === 'AbortError') throw e; return null; });
  if (!d) return v;
  // Los que tienen restricción de edad o no se dejan insertar piden el sonido a api/audio.mjs. "licensedContent" es que los subió su dueño.
  const mas = new Map((d.items || []).map((x) => [x.id, x]));
  return v.filter((x) => mas.has(x.id))
    .map((x) => { const { contentDetails: c, status: s } = mas.get(x.id); return { ...x, duracion: aSegundos(c?.duration), oficial: !!c?.licensedContent, soloAlla: s?.embeddable === false || !!c?.contentRating?.ytRating }; });
}
async function pedirPublicada(q, signal) {
  const r = await traer(`api/youtube?v=4&q=${encodeURIComponent(q.toLocaleLowerCase('es').replace(/\s+/g, ' ').trim().slice(0, 150))}`, signal);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new ErrorDeMusica({ limite: 'limite-youtube', clave: 'clave-youtube' }[j.error] || 'sin-respuesta');
  return (j.videos || []).filter((x) => ID.test(x.id)).map((x) => ({ id: x.id, titulo: sinCodigos(x.titulo), canal: sinCodigos(x.canal), detalle: sinCodigos(x.detalle), duracion: aSegundos(x.dura), oficial: x.oficial, soloAlla: x.soloAlla }));
}
// Todos los audios oficiales llevan "Provided to YouTube by" en su descripción.
async function pedirPortadas(texto, signal) {
  const palabras = limpio(texto).split(/[^\p{L}\p{N}]+/u).filter((p) => p.length > 2 || /\d/.test(p));
  const vistos = new Set();
  const fijas = (await pedir(`"provided to youtube by" ${texto.replaceAll('"', ' ')}`, signal))
    .filter((x) => DE_TEMA.test(x.canal) || /^Provided to YouTube/i.test(x.detalle))
    .filter((x) => { const c = limpio(`${x.titulo}|${x.canal}`); return !vistos.has(c) && vistos.add(c); });
  const acierta = (x) => { const t = limpio(`${x.titulo} ${x.canal} ${x.detalle}`); return palabras.every((p) => t.includes(p)); };
  // Si ninguna es lo que se buscó, no sirven: se vuelve a la búsqueda normal.
  const buenas = fijas.filter(acierta);
  return buenas.length ? [...buenas, ...fijas.filter((x) => !acierta(x))] : [];
}

async function buscarEnTodo(texto, signal, soloPortada = false) {
  const k = `${soloPortada ? 'portada' : 'todo'}|${limpio(texto)}`;
  if (yaBuscado.has(k)) return yaBuscado.get(k);
  const hallados = await (soloPortada ? pedirPortadas : pedir)(texto, signal);
  if (soloPortada && !hallados.length) {
    const r = { ...await buscarEnTodo(texto, signal), sinPortada: true };
    yaBuscado.set(k, r);
    return r;
  }
  const r = { canciones: hallados.map((x) => ({ ...ficha(x.id, x.titulo, x.canal, x.duracion, x.oficial), soloAlla: !!x.soloAlla })), artistas: [], completa: true };
  yaBuscado.set(k, r);
  return r;
}

// ---------- Videos que no se dejan ver fuera de YouTube ----------
// Las discográficas bloquean fuera de YouTube casi todas las copias que suben otras personas (sobre todo las
// de letras), y la búsqueda no lo dice. Si una falla, se recuerda una semana para buscar otra versión antes.
const SEMANA = 7 * 864e5;
export const bloqueado = (ref) => Date.now() - (datos.bloqueados[ref.slice(2)] || 0) < SEMANA;
export function apuntarBloqueado(ref) {
  datos.bloqueados[ref.slice(2)] = Date.now();
  datos.bloqueados = Object.fromEntries(Object.entries(datos.bloqueados).filter(([, t]) => Date.now() - t < SEMANA).slice(-300));
  guardar();
}

const TIPOS = ['remix', 'slowed', 'reverb', 'sped', 'speed', 'nightcore', 'live', 'vivo', 'concierto', 'acoustic', 'acustico', 'acustica', 'cover', 'karaoke', 'instrumental', 'mix', 'mashup', 'session', '8d', 'bass', 'hora', 'hour', 'medley'];
const ADORNOS = new Set(['letra', 'letras', 'lyric', 'lyrics', 'official', 'oficial', 'video', 'videoclip', 'clip', 'audio', 'music', 'musica', 'hd', 'hq', '4k', 'sub', 'subtitulada', 'subtitulado', 'traduccion', 'espanol', 'visualizer', 'con']);
const trozar = (s) => limpio(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const tipoDe = (t) => { const x = trozar(t); return TIPOS.filter((y) => x.includes(y)).join(); };
// "J Balvin - 6 AM (Letra) ft. Farruko" se queda en "balvin 6 am".
const nucleo = (f) => trozar((f.oficial === false || /\s[-–—|·]\s/.test(f.titulo) ? f.titulo : `${f.artista.replace(/vevo$/i, '')} ${f.titulo}`).replace(/[([{][^)\]}]*[)\]}]/g, ' ').replace(/\b(ft|feat|featuring)\b.*$/i, '')).filter((p) => (p.length > 1 || /\d/.test(p)) && !ADORNOS.has(p));

// Busca la misma canción en un video que sí se pueda ver aquí. Con "gastar" puede hacer una búsqueda nueva.
export async function otraVersion(f, gastar) {
  const palabras = [...new Set(nucleo(f))]; const tipo = tipoDe(f.titulo);
  if (!palabras.length) return null;
  const sirve = (c) => {
    if (c.ref === f.ref || bloqueado(c.ref) || c.oficial === false || tipoDe(c.titulo) !== tipo) return false;
    if (f.duracion && c.duracion && Math.abs(f.duracion - c.duracion) > f.duracion * 0.2) return false;
    const x = new Set([...trozar(c.titulo), ...trozar(c.artista)]); const junto = trozar(c.artista).join('');
    return palabras.every((p) => x.has(p) || (p.length > 3 && junto.includes(p)));
  };
  for (const r of yaBuscado.values()) { const c = r.canciones.find(sirve); if (c) return c; }
  if (!gastar) return null;
  const r = await buscar([...palabras, ...(tipo ? tipo.split(',') : [])].filter((p, i, l) => l.indexOf(p) === i).join(' ')).catch(() => null);
  return r?.canciones.find(sirve) || null;
}

// Separa los videos de su dueño de los que subieron otras personas.
function repartir(r) {
  return { ...r, canciones: r.canciones.filter((c) => c.oficial !== false), otras: r.canciones.filter((c) => c.oficial === false) };
}
export async function buscar(texto, signal) { return repartir(await hallar(texto, signal)); }
async function hallar(texto, signal) {
  await alSaber;
  if (!completa()) return buscarConocidas(texto, signal);
  try { return await buscarEnTodo(texto, signal, datos.soloPortada); } catch (e) {
    if (e.name === 'AbortError' || !['limite-youtube', 'clave-youtube'].includes(e.tipo)) throw e;
    return { ...await buscarConocidas(texto, signal), aviso: e.tipo };
  }
}

// Las cien canciones más escuchadas de la semana: listas públicas que publica y actualiza YouTube.
const T = 'PL4fGSI1pDJn';
export const TOP = [
  ['Todo el mundo', `${T}6puJdseH2Rt9sMvt9E2M4i`], ['Argentina', `${T}4Kd7YEG9LbUqvt64PLs9Fo`], ['Bolivia', `${T}5Vi4RJX33LnETbjMhmPc9V`],
  ['Brasil', `${T}7rGBE8kEC0CqTa1nMh9AKB`], ['Chile', `${T}777t00zYu_BKjXHUdhkXH9`], ['Colombia', `${T}6CW97F1vSZOkoU7k7VsYk9`],
  ['Costa Rica', `${T}6U9fUfBkfy3uyXE7Rtvo4b`], ['Ecuador', `${T}7K4bdLZJ5GppzLDAihF58q`], ['El Salvador', `${T}6ALv-WRypOl0nGaLgtW6nC`],
  ['España', `${T}6sMPCoD7PdSlEgyUylgxuT`], ['Estados Unidos', `${T}6O1LS0XSdF3RyO0Rq_LDeI`], ['Guatemala', `${T}7NCQ_U0nwlhidgZ8E3uBQw`],
  ['Honduras', `${T}5ZVtAKP9-OKnn09CJ-Znpt`], ['México', `${T}6fko1AmNa_pdGPZr5ROFvd`], ['Nicaragua', `${T}7eCAxG3AuCuottnW_D5C5w`],
  ['Panamá', `${T}4G4B-V4UTrxD7l5mE9cPS-`], ['Paraguay', `${T}5G0B8V2PSgs7O9EA4gF5m_`], ['Perú', `${T}4k5jOJjYpq8pluME-gNAnh`],
  ['República Dominicana', `${T}4C36SQoHh9fII-EXde2i3k`], ['Uruguay', `${T}5caN5mlO8NWCPSyuHkQANg`],
];

// ============ Reproductor oficial ============
// Se carga solo cuando hace falta por primera vez.
let caja = null; let oyente = () => {}; let puerta = null; let p = null;
let arrancando = false; let callar = 0; let pedido = 0; let alTenerLista = null; let vigia = 0; let nivel = 1; let ultimaLista = { lista: null, ids: '' };

export const montarEn = (nodo) => { caja = nodo; };
export const alOcurrir = (f) => { oyente = f; };

function abrir() {
  puerta ||= new Promise((ok, mal) => {
    const fallar = () => { clearTimeout(t); puerta = null; caja.replaceChildren(); mal(new ErrorDeMusica(navigator.onLine === false ? 'sin-internet' : 'sin-respuesta')); };
    const t = setTimeout(fallar, 15000);
    const crear = () => {
      const hueco = document.createElement('div'); caja.replaceChildren(hueco);
      const nuevo = new window.YT.Player(hueco, {
        width: '100%', height: '100%', host: 'https://www.youtube-nocookie.com',
        playerVars: { playsinline: 1, rel: 0, hl: 'es', origin: location.origin },
        events: {
          onReady: () => { clearTimeout(t); p = nuevo; nuevo.getIframe().title = 'Reproductor de YouTube'; volumen(nivel); ok(nuevo); },
          onStateChange: (e) => alCambiar(e.data),
          onError: (e) => { clearTimeout(vigia); arrancando = false; if (alTenerLista) alTenerLista(false); else oyente('error', e.data); },
          onAutoplayBlocked: () => { clearTimeout(vigia); oyente('bloqueado'); },
        },
      });
    };
    if (window.YT?.Player) { crear(); return; }
    window.onYouTubeIframeAPIReady = crear;
    const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { s.remove(); fallar(); };
    document.head.append(s);
  });
  return puerta;
}

function alCambiar(e) {
  if (e === 5) { alTenerLista?.(true); return; }
  if (alTenerLista) return;
  if (e === 1) {
    clearTimeout(vigia);
    // Se pidió pausa mientras todavía cargaba.
    if (Date.now() < callar) { p.pauseVideo(); return; }
    arrancando = false; oyente('suena');
  } else if (e === 3) oyente('carga');
  else if (arrancando) { /* estados del video anterior */ } else if (e === 2) oyente('pausa');
  else if (e === 0) oyente('fin');
}

export async function cargar(id, desde = 0) {
  const mio = ++pedido; arrancando = true; callar = 0;
  const r = await abrir();
  if (mio !== pedido) return false;
  r.loadVideoById({ videoId: id, startSeconds: Math.floor(desde) });
  clearTimeout(vigia);
  // Algunos teléfonos solo dejan empezar si se toca el propio video.
  vigia = setTimeout(() => { if (arrancando && mio === pedido && [-1, 5].includes(p.getPlayerState())) oyente('bloqueado'); }, 7000);
  return true;
}

// Pide a YouTube los videos de una lista pública (hasta 200).
export async function traerLista(lista) {
  const mio = ++pedido; arrancando = true;
  const r = await abrir();
  if (mio !== pedido) return [];
  const bien = await new Promise((ok) => {
    const t = setTimeout(ok, 12000, false);
    alTenerLista = (si) => { clearTimeout(t); ok(si); };
    r.cuePlaylist({ listType: 'playlist', list: lista });
  });
  alTenerLista = null;
  if (mio !== pedido) return [];
  const ids = (bien && r.getPlaylist()) || []; const junto = ids.join();
  // Si la lista no se puede abrir, YouTube a veces devuelve la anterior.
  if (!ids.length || (junto === ultimaLista.ids && lista !== ultimaLista.lista)) throw new ErrorDeMusica('lista-youtube');
  ultimaLista = { lista, ids: junto };
  return ids.filter((x) => ID.test(x));
}

export const tocar = () => { callar = 0; p?.playVideo(); };
export const pausar = () => { callar = Date.now() + 1500; p?.pauseVideo(); };
export const parar = () => { pedido++; clearTimeout(vigia); arrancando = true; p?.stopVideo(); };
export const irA = (s) => p?.seekTo(s, true);
export const suena = () => !!p && !arrancando && [1, 3].includes(p.getPlayerState());
export const segundo = () => (p && !arrancando ? p.getCurrentTime() || 0 : null);
export const duracion = () => (p && !arrancando ? p.getDuration() || 0 : 0);
export function volumen(v) {
  nivel = v;
  if (!p) return;
  if (v > 0) { p.unMute(); p.setVolume(Math.max(1, Math.round(v * 100))); } else p.mute();
}
