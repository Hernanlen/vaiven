// Reproducción: cola, orden aleatorio, repetición, análisis del sonido y controles del sistema.
import { datos, guardar, audioPropio } from './almacen.js';
import { urlDeAudio } from './audius.js';
import { ficha, esPropia, completar, completarVideo, estaPerdida, recordar } from './catalogo.js';
import * as yt from './youtube.js';

export const motor = new EventTarget();
const avisar = (tipo, detail) => motor.dispatchEvent(new CustomEvent(tipo, { detail }));

const audio = new Audio();
audio.crossOrigin = 'anonymous';
audio.preload = 'auto';
audio.preservesPitch = true;

let contexto; let analizador; let ganancia;
let cargada = null;      // referencia que tiene el elemento de audio o el reproductor de YouTube
let enYt = false;        // la que suena está en el reproductor oficial de YouTube
let urlLocal = null;
let turno = 0;           // evita que una carga vieja pise a una nueva
let fallos = 0;
let quiere = false;      // la persona quiere que suene
let elegida = true;      // la canción actual la eligió la persona, no le tocó por turno
const porAudio = new Set(); // videos de YouTube que suenan con <audio> (solo sonido)
const INVIDIOUS = 'https://yt.chocolatemoo53.com';
const direcciones = new Map(); // id -> { url, expira } para no pedir el puente en cada trozo
const reintentos = new Set(); // videos de YouTube a los que ya se reintentó el audio una vez

// Busca una dirección de solo audio en un puente Invidious. Se usa cuando el reproductor oficial no deja ver el video.
async function urlInvidious(id) {
  const ahora = Date.now();
  const guardada = direcciones.get(id);
  if (guardada && guardada.expira > ahora) return guardada.url;
  const r = await fetch(`${INVIDIOUS}/api/v1/videos/${encodeURIComponent(id)}?local=true`, {
    headers: { accept: 'application/json' }, signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) throw new Error('sin-audio');
  const j = await r.json();
  const formatos = (j.adaptiveFormats || []).filter((f) => f?.url && /^audio\//.test(f.type || ''));
  const orden = (a, b) => (+b.bitrate || 0) - (+a.bitrate || 0);
  const elegido = formatos.filter((f) => /^audio\/mp4/i.test(f.type || '')).sort(orden)[0]
    || formatos.filter((f) => /^audio\/webm/i.test(f.type || '')).sort(orden)[0]
    || formatos.sort(orden)[0];
  if (!elegido) throw new Error('sin-audio');
  let expira = ahora + 1800e3;
  try {
    const e = Number(new URL(elegido.url).searchParams.get('expire')) * 1000;
    if (Number.isFinite(e) && e > ahora) expira = Math.min(expira, e - 60e3);
  } catch { /* se queda con media hora */ }
  direcciones.set(id, { url: elegido.url, expira });
  if (direcciones.size > 40) direcciones.delete(direcciones.keys().next().value);
  return elegido.url;
}

// ---------- Sonido ----------
function prepararSonido() {
  if (contexto) { if (contexto.state !== 'running') contexto.resume().catch(() => {}); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  // En iPhone esto pide que la música siga con el interruptor de silencio o la pantalla apagada.
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* no disponible */ }
  contexto = new AC({ latencyHint: 'playback' });
  const fuente = contexto.createMediaElementSource(audio);
  analizador = contexto.createAnalyser();
  analizador.fftSize = 2048;
  analizador.smoothingTimeConstant = 0.55;
  analizador.minDecibels = -88;
  analizador.maxDecibels = -18;
  ganancia = contexto.createGain();
  fuente.connect(analizador).connect(ganancia).connect(contexto.destination);
  aplicarVolumen();
  contexto.resume().catch(() => {});
}
export const oido = () => analizador;

function aplicarVolumen() {
  // Curva suave: el oído no percibe el volumen de forma lineal.
  const v = datos.silencio ? 0 : datos.volumen ** 2;
  if (ganancia) ganancia.gain.setTargetAtTime(v, contexto.currentTime, 0.015);
  else audio.volume = v;
  if (ganancia) audio.volume = 1;
  yt.volumen(v);
}
export function ponerVolumen(v) {
  datos.volumen = Math.min(1, Math.max(0, v));
  if (datos.volumen > 0) datos.silencio = false;
  aplicarVolumen(); guardar(); avisar('volumen');
}
export function silenciar(s = !datos.silencio) {
  datos.silencio = s;
  if (!s && datos.volumen === 0) datos.volumen = 0.5;
  aplicarVolumen(); guardar(); avisar('volumen');
}

// ---------- Estado ----------
export const actual = () => datos.cola[datos.indice] ?? null;
// Un video de YouTube va por el reproductor oficial salvo que ya se sepa que solo se puede oír.
const usaAudio = (ref) => !!ref && (!yt.esVideo(ref) || porAudio.has(ref) || !!ficha(ref)?.soloAlla);
export const esVideo = () => yt.esVideo(actual()) && !usaAudio(actual());
const enVideo = () => !!cargada && enYt;
export const enReproductor = () => cargada;
export const suena = () => quiere && (enVideo() ? yt.suena() : !audio.paused);
export const quiereSonar = () => quiere;
export const segundo = () => {
  if (!cargada || cargada !== actual()) return datos.segundo;
  return enVideo() ? yt.segundo() ?? datos.segundo : audio.currentTime;
};
export const duracion = () => {
  if (cargada && cargada === actual()) {
    if (enVideo()) { const d = yt.duracion(); if (d) return d; } else if (Number.isFinite(audio.duration) && audio.duration > 0) return audio.duration;
  }
  return ficha(actual())?.duracion || 0;
};

function soltar() {
  if (enYt) yt.parar();
  enYt = false;
  marcarPaso(false);
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  if (urlLocal) { URL.revokeObjectURL(urlLocal); urlLocal = null; }
  cargada = null;
}

async function cargar(ref, desde = 0) {
  const mio = ++turno;
  let src;
  if (yt.esVideo(ref) && !usaAudio(ref)) {
    if (cargada && !enYt) soltar();
    enYt = true;
    cargada = ref;
    avisar('carga', true); avisar('estado');
    const listo = await yt.cargar(ref.slice(2), desde);
    return listo && mio === turno;
  }
  if (enYt) soltar();
  if (esPropia(ref)) {
    const b = await audioPropio(ref.slice(2)).catch(() => null);
    if (mio !== turno) return false;
    if (!b) throw new Error('falta-archivo');
    if (urlLocal) URL.revokeObjectURL(urlLocal);
    src = urlLocal = URL.createObjectURL(b);
  } else if (yt.esVideo(ref)) {
    porAudio.add(ref);
    const id = ref.slice(2);
    try { src = await urlInvidious(id); } catch { src = `api/audio?id=${encodeURIComponent(id)}`; }
    if (mio !== turno) return false;
  } else src = urlDeAudio(ref);
  cargada = ref;
  audio.src = src;
  if (desde > 0) {
    audio.addEventListener('loadedmetadata', () => {
      if (mio === turno && desde < audio.duration - 2) audio.currentTime = desde;
    }, { once: true });
  }
  return true;
}

export async function sonar() {
  const ref = actual();
  if (!ref) return;
  quiere = true;
  if (usaAudio(ref)) prepararSonido();
  avisar('estado');
  let mio = turno;
  try {
    if (cargada !== ref) {
      const listo = await cargar(ref, datos.segundo);
      if (!listo) return;
      if (enVideo()) { if (!quiere) yt.pausar(); return; }
      mio = turno;
    } else if (enVideo()) { yt.tocar(); return; }
    if (quiere) await audio.play();
  } catch (e) {
    if (e.name === 'AbortError') return;
    if (e.name === 'NotAllowedError') { quiere = false; avisar('estado'); return; }
    // Si mientras tanto se reintentó o cambió la canción, este error ya es viejo.
    if (actual() === ref && turno === mio) fallar(ref);
  }
}
export function pausar() {
  quiere = false;
  if (enVideo()) yt.pausar(); else audio.pause();
  recordarSegundo(true);
  avisar('estado');
}
export const alternar = () => (quiere ? pausar() : sonar());

// YouTube no deja ver ese video fuera de su página: se cambia por otro de la misma canción.
// Si le tocó por turno y no hay otro a mano, se pasa a la siguiente sin decir nada.
async function cambiarVideo(ref, motivo) {
  yt.apuntarBloqueado(ref); soltar(); fallos++;
  const mio = ++turno; const laEligio = elegida; const suya = datos.favoritas.includes(ref) || datos.listas.some((l) => l.canciones.includes(ref));
  avisar('bloqueado-aqui', { ref }); avisar('carga', true);
  await completarVideo(ref).catch(() => {});
  const f = ficha(ref); const otro = f && fallos < 6 ? await yt.otraVersion(f, laEligio || suya).catch(() => null) : null;
  if (mio !== turno || actual() !== ref) return;
  avisar('carga', false);
  if (otro && (laEligio || !datos.cola.includes(otro.ref))) {
    recordar([otro]);
    if (datos.base) datos.base = datos.base.map((r) => (r === ref ? otro.ref : r));
    datos.cola[datos.indice] = otro.ref;
    if (laEligio) avisar('otra-version', { ref, otra: otro.ref, motivo });
    mover(datos.indice, quiere, laEligio);
    return;
  }
  const quedan = datos.indice < datos.cola.length - 1 && fallos < 25;
  if (laEligio || !quedan) avisar('fallo', { ref, motivo });
  if (quedan) mover(datos.indice + 1, quiere); else { quiere = false; fallos = 0; avisar('estado'); }
}

function fallar(ref, motivo) {
  if (!quiere || actual() !== ref) return;
  if (yt.esVideo(ref)) {
    // El reproductor oficial no deja ver el video: se prueba a oírlo con el mismo audio.
    if ([101, 150].includes(motivo) && !usaAudio(ref)) {
      const segundo = yt.segundo() || datos.segundo || 0;
      porAudio.add(ref); soltar();
      datos.segundo = segundo;
      avisar('cancion'); avisar('estado');
      sonar();
      return;
    }
    if (usaAudio(ref)) {
      const cod = motivo && typeof motivo === 'object' ? motivo.audio : 0;
      // El puente Invidious a veces devuelve un servidor de audio caído: se pide otra dirección y se reintenta una vez.
      if (porAudio.has(ref) && !reintentos.has(ref) && navigator.onLine !== false) {
        reintentos.add(ref);
        direcciones.delete(ref.slice(2));
        const seg = segundo() || datos.segundo || 0;
        soltar();
        datos.segundo = seg;
        avisar('cancion'); avisar('estado');
        sonar();
        return;
      }
      if (cod === 2 || navigator.onLine === false) {
        fallos++;
        avisar('fallo', { ref, motivo: 0, seguir: false });
        quiere = false; soltar(); avisar('estado');
        return;
      }
      yt.apuntarBloqueado(ref);
      cambiarVideo(ref, 150);
      return;
    }
    if ([100, 101, 150].includes(motivo)) { cambiarVideo(ref, motivo); return; }
  }
  fallos++;
  avisar('fallo', { ref, motivo, seguir: fallos < 3 && navigator.onLine !== false && datos.cola.length > 1 });
  soltar();
  if (fallos < 3 && navigator.onLine !== false && datos.indice < datos.cola.length - 1) mover(datos.indice + 1);
  else { quiere = false; fallos = 0; avisar('estado'); }
}

// ---------- Cola ----------
const barajar = (l) => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };

function mover(i, tocar = true, laEligio = false) {
  elegida = laEligio;
  datos.indice = i;
  datos.segundo = 0;
  ++turno;
  if (cargada && cargada !== actual()) {
    // De un video a otro no hace falta vaciar el reproductor.
    if (tocar && enVideo() && esVideo()) cargada = null; else soltar();
  } else if (cargada) alPrincipio();
  guardar();
  avisar('cancion'); avisar('cola');
  if (tocar) sonar();
}

export function tocarLista(refs, i = 0) {
  if (!refs.length) return;
  if (datos.aleatorio) {
    const primera = refs[i];
    datos.base = [...refs];
    datos.cola = [primera, ...barajar(refs.filter((_, k) => k !== i))];
    mover(0, true, true);
  } else {
    datos.base = null;
    datos.cola = [...refs];
    mover(i, true, true);
  }
}
function alPrincipio() { if (enVideo()) yt.irA(0); else audio.currentTime = 0; }
export function saltarA(i) { if (datos.cola[i]) mover(i, true, true); }

export function siguiente(sola = false) {
  if (!datos.cola.length) return;
  if (sola && datos.repetir === 'una') { alPrincipio(); sonar(); return; }
  if (datos.indice < datos.cola.length - 1) return mover(datos.indice + 1);
  if (datos.repetir === 'todas') return mover(0);
  if (sola) { quiere = false; datos.segundo = 0; if (enVideo()) soltar(); else audio.currentTime = 0; guardar(); avisar('estado'); avisar('tiempo'); } else avisar('final');
}
export function anterior() {
  if (!datos.cola.length) return;
  if (segundo() > 3 || (datos.indice === 0 && datos.repetir !== 'todas')) return irA(0);
  mover(datos.indice > 0 ? datos.indice - 1 : datos.cola.length - 1);
}
export function irA(s) {
  const d = duracion();
  const x = Math.max(0, d ? Math.min(s, d - 0.25) : s);
  datos.segundo = x;
  if (cargada === actual()) { if (enVideo()) yt.irA(x); else if (audio.readyState > 0) audio.currentTime = x; }
  guardar(); avisar('tiempo');
}

export function ponerAleatorio(si = !datos.aleatorio) {
  const ref = actual();
  datos.aleatorio = si;
  if (ref) {
    if (si) {
      datos.base = [...datos.cola];
      datos.cola = [ref, ...barajar(datos.cola.filter((_, k) => k !== datos.indice))];
      datos.indice = 0;
    } else if (datos.base) {
      datos.cola = datos.base;
      datos.base = null;
      datos.indice = Math.max(0, datos.cola.indexOf(ref));
    }
  }
  guardar(); avisar('orden'); avisar('cola');
}
export function cambiarRepetir() {
  datos.repetir = { no: 'todas', todas: 'una', una: 'no' }[datos.repetir] || 'no';
  guardar(); avisar('orden');
}

export function agregarACola(refs, enseguida = false) {
  const vacia = !datos.cola.length;
  datos.cola.splice(enseguida ? datos.indice + 1 : datos.cola.length, 0, ...refs);
  datos.base?.push(...refs);
  if (vacia) { datos.indice = 0; datos.segundo = 0; avisar('cancion'); }
  guardar(); avisar('cola');
}
export function quitarDeCola(i) {
  const era = i === datos.indice;
  const [ref] = datos.cola.splice(i, 1);
  if (datos.base) { const k = datos.base.indexOf(ref); if (k >= 0) datos.base.splice(k, 1); }
  if (i < datos.indice) datos.indice--;
  if (era) {
    if (!datos.cola.length) { datos.indice = -1; quiere = false; soltar(); avisar('cancion'); avisar('estado'); }
    else { mover(Math.min(i, datos.cola.length - 1), quiere); return; }
  }
  guardar(); avisar('cola');
}
export function moverEnCola(de, a) {
  if (a < 0 || a >= datos.cola.length || de === a) return;
  const [r] = datos.cola.splice(de, 1);
  datos.cola.splice(a, 0, r);
  if (datos.indice === de) datos.indice = a;
  else if (de < datos.indice && a >= datos.indice) datos.indice--;
  else if (de > datos.indice && a <= datos.indice) datos.indice++;
  guardar(); avisar('cola');
}
export function vaciarCola() {
  const ref = actual();
  datos.cola = ref ? [ref] : [];
  datos.base = null;
  datos.indice = ref ? 0 : -1;
  guardar(); avisar('cola');
}
// Cuando se borra un archivo propio, desaparece también de la cola.
export function olvidar(ref) {
  for (let i = datos.cola.length - 1; i >= 0; i--) if (datos.cola[i] === ref) quitarDeCola(i);
}

// Al volver: recupera los datos de la cola y descarta lo que ya no existe.
export async function recuperar() {
  await Promise.all([completar(datos.cola), completarVideo(actual())]);
  const ref = actual();
  if (datos.cola.some(estaPerdida)) {
    datos.cola = datos.cola.filter((r) => !estaPerdida(r));
    datos.base = datos.base?.filter((r) => !estaPerdida(r)) ?? null;
    datos.indice = datos.cola.indexOf(ref);
    if (datos.indice < 0) { datos.indice = datos.cola.length ? 0 : -1; datos.segundo = 0; }
    guardar();
  }
  if (datos.indice >= datos.cola.length) datos.indice = datos.cola.length - 1;
  avisar('cancion'); avisar('cola');
}

// ---------- Eventos del audio ----------
let ultimoGuardado = 0;
function recordarSegundo(ya = false) {
  if (cargada !== actual()) return;
  datos.segundo = segundo();
  if (ya || Date.now() - ultimoGuardado > 4000) { ultimoGuardado = Date.now(); guardar(ya); }
}
audio.addEventListener('timeupdate', () => { recordarSegundo(); avisar('tiempo'); });
audio.addEventListener('durationchange', () => { avisar('tiempo'); posicionDelSistema(); });
audio.addEventListener('playing', () => { fallos = 0; if (cargada) reintentos.delete(cargada); avisar('carga', false); avisar('estado'); posicionDelSistema(); });
audio.addEventListener('waiting', () => avisar('carga', true));
audio.addEventListener('loadstart', () => quiere && avisar('carga', true));
audio.addEventListener('canplay', () => avisar('carga', false));
audio.addEventListener('seeked', posicionDelSistema);
audio.addEventListener('ended', () => siguiente(true));
audio.addEventListener('pause', () => {
  // El sistema puede pausar por su cuenta (una llamada, unos audífonos desconectados).
  if (quiere && !audio.ended && audio.src && !audio.error && cargada === actual() && audio.readyState > 2) { quiere = false; avisar('estado'); }
});
audio.addEventListener('error', () => {
  if (audio.getAttribute('src') && cargada) { avisar('carga', false); fallar(cargada, { audio: audio.error?.code || 0 }); }
});
addEventListener('pagehide', () => { recordarSegundo(true); });

// ---------- Eventos del reproductor de YouTube ----------
let paso = 0;
function marcarPaso(si) {
  clearInterval(paso); paso = 0;
  if (si) paso = setInterval(() => { recordarSegundo(); avisar('tiempo'); }, 250);
}
yt.alOcurrir((tipo, dato) => {
  if (!enVideo()) return;
  if (tipo === 'suena') {
    fallos = 0; quiere = true; marcarPaso(true);
    const f = ficha(cargada); if (f) f.duracion = yt.duracion() || f.duracion;
    avisar('carga', false); avisar('estado'); avisar('tiempo'); posicionDelSistema();
  } else if (tipo === 'pausa') {
    marcarPaso(false); recordarSegundo(true);
    if (quiere) { quiere = false; avisar('estado'); }
  } else if (tipo === 'carga') avisar('carga', true);
  else if (tipo === 'fin') { marcarPaso(false); siguiente(true); } else if (tipo === 'error') { marcarPaso(false); avisar('carga', false); fallar(cargada, dato); } else if (tipo === 'bloqueado') { quiere = false; avisar('carga', false); avisar('estado'); avisar('bloqueado'); }
});

// ---------- Pantalla bloqueada y teclas multimedia ----------
const ms = navigator.mediaSession;
function posicionDelSistema() {
  const d = duracion();
  if (!ms?.setPositionState || !d) return;
  try { ms.setPositionState({ duration: d, position: Math.min(segundo(), d), playbackRate: 1 }); } catch { /* datos incompletos */ }
}
function fichaDelSistema() {
  if (!ms) return;
  const f = ficha(actual());
  if (!f) { ms.metadata = null; return; }
  const p = f.portada;
  ms.metadata = new MediaMetadata({
    title: f.titulo, artist: f.artista, album: 'Vaivén',
    artwork: p ? (f.propia
      ? [{ src: p.grande, sizes: '512x512', type: p.tipo }]
      : [{ src: p.chica, sizes: '150x150', type: 'image/jpeg' }, { src: p.media, sizes: '480x480', type: 'image/jpeg' }, { src: p.grande, sizes: '1000x1000', type: 'image/jpeg' }])
      : [{ src: new URL('assets/iconos/icono-512.png', location.href).href, sizes: '512x512', type: 'image/png' }],
  });
}
if (ms) {
  const manejar = (a, f) => { try { ms.setActionHandler(a, f); } catch { /* acción no disponible */ } };
  manejar('play', () => sonar());
  manejar('pause', () => pausar());
  manejar('stop', () => pausar());
  manejar('nexttrack', () => siguiente());
  manejar('previoustrack', () => anterior());
  manejar('seekbackward', (d) => irA(segundo() - (d.seekOffset || 10)));
  manejar('seekforward', (d) => irA(segundo() + (d.seekOffset || 10)));
  manejar('seekto', (d) => irA(d.seekTime));
  motor.addEventListener('cancion', fichaDelSistema);
  motor.addEventListener('estado', () => { ms.playbackState = actual() ? (quiere ? 'playing' : 'paused') : 'none'; });
}
