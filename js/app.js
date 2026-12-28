import { $, el, icono, ponerIcono, reloj, cuantas, avisar, abrirMenu, ventana, cerrar, pie, botonVentana, confirmar, pedirNombre } from './piezas.js';
import { datos, guardar, alCambiarEnOtraPestana } from './almacen.js';
import * as audius from './audius.js';
import * as yt from './youtube.js';
import { ficha, propias, esPropia, recordar, completar, completarVideo, sePuedeTocar, estaPerdida, cargarPropias, agregarArchivos, quitarPropia } from './catalogo.js';
import * as m from './motor.js';
import { recomendar } from './recomendar.js';
import { crearEscena } from './escena.js';
import { paletaDe, aRgb, portadaTejida, franjasDe } from './color.js';

const app = $('#app'); const lista = $('#lista'); const campo = $('#buscar');
const movil = matchMedia('(max-width: 820px)');
let ruta = { vista: 'explorar', detalle: null };
const sinVideos = () => ({ estado: 'nada', refs: [], otras: [], verOtras: false, artistas: [], lista: null, error: null, aviso: null, todas: false });
let explorar = { genero: '', texto: '', estado: 'cargando', refs: [], error: null, video: sinVideos() };
const porGenero = new Map();
let peticion = null; let tocarAlLlegar = false;

// ============ Portadas ============
const tejidas = new Map();
function tejida(f) {
  if (!tejidas.has(f.ref)) tejidas.set(f.ref, portadaTejida(`${f.titulo}${f.artista}`, 120).toDataURL('image/jpeg', 0.85));
  return tejidas.get(f.ref);
}
// Cada portada tiene copias en varios servidores. Los que fallan se dejan para el final.
const caidos = new Set(); const buenos = new Set();
const orden = (src) => { const h = new URL(src).host; return caidos.has(h) ? 2 : buenos.has(h) ? 0 : 1; };
function direcciones(p, talla) {
  const u = new URL(p[talla]);
  if (u.protocol === 'blob:') return [u.href];
  return [u.href, ...(p.espejos || []).map((e) => new URL(u.pathname, e).href)]
    .sort((a, b) => orden(a) - orden(b));
}
const fallo = (src) => { const h = new URL(src).host; caidos.add(h); buenos.delete(h); };
const alVerse = new IntersectionObserver((v) => {
  for (const x of v) if (x.isIntersecting) { alVerse.unobserve(x.target); x.target.empezar?.(); }
}, { rootMargin: '200px' });
function miniatura(f, clase) {
  const i = el('img', { alt: '', decoding: 'async', clase });
  if (f.portada && !f.propia) { i.empezar = () => ponerPortada(i, f); alVerse.observe(i); } else ponerPortada(i, f);
  return i;
}
function ponerPortada(img, f) {
  clearTimeout(img.reloj); img.onerror = img.onload = null;
  if (!f) { img.removeAttribute('src'); return; }
  if (!f.portada) { img.src = tejida(f); return; }
  if (f.propia) { img.src = f.portada.chica; return; }
  const op = direcciones(f.portada, 'chica'); let n = 0;
  img.crossOrigin = 'anonymous';
  const probar = () => {
    clearTimeout(img.reloj);
    if (n >= op.length) { img.onerror = img.onload = null; img.src = tejida(f); return; }
    img.src = op[n];
    img.reloj = setTimeout(img.onerror, 2800);
  };
  img.onload = () => { clearTimeout(img.reloj); buenos.add(new URL(op[n]).host); };
  img.onerror = () => { fallo(op[n]); n++; probar(); };
  probar();
}
async function cargarImagen(f, talla) {
  for (const src of direcciones(f.portada, talla)) {
    const i = new Image(); i.crossOrigin = 'anonymous'; i.src = src;
    const listo = await Promise.race([i.decode().then(() => true, () => false), new Promise((r) => { setTimeout(r, 5000, false); })]);
    if (listo) return i;
    if (!f.propia) fallo(src);
    i.src = '';
  }
  return null;
}

// ============ Escena ============
const tela = $('#tela'); const zona = $('#escena');
let escena = null;
try { escena = crearEscena(tela, $('#portada'), { oido: m.oido, sonando: () => m.suena() && !m.esVideo() }); } catch (e) { console.warn('El efecto no está disponible en este dispositivo.', e.message); }
let circulo = { x: 0, y: 0, r: 0 };

function acomodar() {
  const w = zona.clientWidth, h = zona.clientHeight;
  if (!w || !h) return;
  const texto = $('.titulo').offsetHeight + 24;
  const libre = h - texto;
  if (m.esVideo()) return acomodarVideo(w, h, libre, texto);
  const alto = w < libre * 0.92; // en vertical la portada ocupa todo el ancho
  circulo = alto
    ? { x: w / 2, y: libre * 0.5, r: w * 0.515 }
    : { x: w / 2, y: Math.max(libre * 0.5, 40), r: Math.min(w * 0.3, libre * 0.4) };
  if (!escena) $('#portada').style.transform = `translate(${circulo.x - 256}px, ${circulo.y - 256}px) scale(${circulo.r / 256})`;
  escena?.colocar({ ...circulo, vertical: alto, pie: [Math.max(0.2, (h - texto - 120) / h), (h - texto + 12) / h] });
  escena?.medir();
}
// El video va entero y sin nada encima, con un mínimo de 200 por 200, como pide YouTube.
function acomodarVideo(w, h, libre, texto) {
  const acoplado = movil.matches && ruta.vista !== 'suena';
  const alto = w < libre * 0.92; const margen = acoplado || w < 560 ? 0 : 72;
  let an = w, al = h;
  if (!acoplado) {
    an = Math.max(200, Math.min(w - margen * 2, (libre - (alto ? 0 : 40)) * 16 / 9)); al = Math.max(200, an * 9 / 16);
  }
  const y = acoplado ? h / 2 : Math.max(al / 2 + (alto ? 0 : 12), libre * 0.5);
  Object.assign($('#video').style, { left: `${Math.round(w / 2 - an / 2)}px`, top: `${Math.round(y - al / 2)}px`, width: `${Math.round(an)}px`, height: `${Math.round(al)}px` });
  circulo = { x: w / 2, y, r: 0 };
  if (alto !== tejidoVertical && pintada) { tejidoVertical = alto; pintada = null; pintarPortada(); }
  escena?.colocar({ x: w / 2, y, r: alto ? w * 0.515 : al / 2, vertical: alto, pie: [Math.max(0.2, (h - texto - 90) / h), (h - texto + 12) / h] });
  escena?.medir();
}
let tejidoVertical = false;
new ResizeObserver(acomodar).observe(zona);
new ResizeObserver(acomodar).observe($('.titulo'));

let pintada = null; let vez = 0;
async function pintarPortada() {
  const f = ficha(m.actual());
  // Si el mismo video pasa del reproductor oficial al solo sonido, hay que pintar la portada.
  const clave = f && `${f.ref}|${m.esVideo() ? 'video' : 'portada'}`;
  if (!f || pintada === clave) return;
  pintada = clave; const mia = ++vez;
  let img = f.portada ? await cargarImagen(f, 'media') : null;
  if (mia !== vez) return;
  img ||= portadaTejida(`${f.titulo}${f.artista}`);
  const p = paletaDe(img);
  for (const [k, v] of Object.entries(p)) document.documentElement.style.setProperty(`--${k}`, v);
  const rgb = aRgb(p.fondo);
  $('meta[name="theme-color"]').content = `#${rgb.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`;
  if (f.video && m.esVideo()) {
    $('#video-imagen').src = f.portada.grande;
    escena?.fondo(rgb); escena?.portada(img.tagName === 'IMG' ? franjasDe(img, tejidoVertical) : img);
    return;
  }
  ponerGrande(img, f);
  if (!escena) return;
  escena.fondo(rgb); escena.portada(img);
  if (f.portada && circulo.r * 2 * Math.min(devicePixelRatio, 1.75) > 500) {
    const grande = await cargarImagen(f, 'grande');
    if (grande && mia === vez) { ponerGrande(grande, f, true); escena.mejorar(grande); }
  }
}

function ponerGrande(img, f, mejora = false) {
  const caja = $('#portada'); const vieja = caja.lastElementChild;
  img.className = ''; if (img.tagName === 'IMG') img.alt = `Portada de ${f.titulo}`; else { img.setAttribute('role', 'img'); img.setAttribute('aria-label', `Portada de ${f.titulo}`); }
  if (!mejora && vieja) { img.className = 'entra'; }
  caja.append(img); img.getBoundingClientRect(); img.className = '';
  for (const x of [...caja.children].slice(0, -1)) setTimeout(() => x.remove(), 600);
}

// ============ Video ============
yt.montarEn($('#video-reproductor'));
let preparando = false; // se está abriendo una lista de YouTube
function pintarVideo() {
  const si = m.esVideo(); app.toggleAttribute('data-video', si); const caja = $('#video'); const dentro = m.enReproductor() === m.actual();
  if (caja.hidden === si) { caja.hidden = !si; $('#portada').hidden = si; if (si) $('#portada').replaceChildren(); acomodar(); }
  // La miniatura solo se ve mientras el reproductor todavía no tiene este video.
  $('#video-tapa').hidden = !si || dentro;
  $('#video-reproductor').classList.toggle('escondido', !si || !dentro);
  // En el móvil el video sigue a la vista mientras se busca otra canción.
  if (!si) acoplar(false); else if (dentro && m.quiereSonar()) acoplar(true);
}
function acoplar(si) { app.toggleAttribute('data-acoplado', si); }
$('#video-tapa').addEventListener('click', () => m.sonar());

// Abre una lista pública de YouTube (un Top 100, el canal de un artista, una lista pegada) y la toca.
async function tocarListaDeVideos(lista, primero = null) {
  if (preparando) return;
  preparando = true; avisar('Abriendo la lista en YouTube');
  try {
    if (m.quiereSonar()) m.pausar();
    const refs = (await yt.traerLista(lista)).map((id) => `y:${id}`);
    if (!refs.length) return;
    m.tocarLista(refs, Math.max(0, refs.indexOf(`y:${primero}`)));
    irA(movil.matches ? 'suena' : 'cola');
  } catch (e) {
    avisar(e.tipo === 'lista-youtube' ? 'Esa lista es privada o ya no existe' : e.tipo === 'sin-internet' ? 'No hay internet. Puedes escuchar tus propias canciones.' : 'YouTube no responde. Prueba otra vez en un momento.');
  } finally { preparando = false; }
}

// Mover el puntero aparta la tela; arrastrar cambia de canción; tocar la portada pausa.
let gesto = null;
const punto = (e) => { const r = tela.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
tela.addEventListener('pointermove', (e) => {
  const [x, y] = punto(e);
  if (e.pointerType === 'mouse' || gesto) escena?.apuntar(x, y, true);
  if (!gesto || gesto.id !== e.pointerId) return;
  const dx = e.clientX - gesto.x;
  if (Math.abs(dx) > 6) { gesto.movio = true; tela.classList.add('arrastrando'); }
  if (!gesto.movio) return;
  gesto.v = (dx - gesto.dx) / Math.max(1, e.timeStamp - gesto.t) * 0.6 + gesto.v * 0.4;
  gesto.dx = dx; gesto.t = e.timeStamp;
  const tope = zona.clientWidth * 0.55;
  escena?.arrastrar(tope * Math.tanh(dx / tope));
});
tela.addEventListener('pointerdown', (e) => {
  if (e.button || gesto) return;
  tela.setPointerCapture(e.pointerId);
  gesto = { id: e.pointerId, x: e.clientX, dx: 0, v: 0, t: e.timeStamp, movio: false };
  escena?.apuntar(...punto(e), true);
});
function terminarGesto(e, vale) {
  if (!gesto || gesto.id !== e.pointerId) return;
  const g = gesto; gesto = null;
  tela.classList.remove('arrastrando');
  if (e.pointerType !== 'mouse') escena?.apuntar(0, 0, false);
  escena?.soltar(g.v * 600);
  if (!vale) return;
  if (g.movio) {
    if (Math.abs(g.dx) > 90 || Math.abs(g.v) > 0.6 && Math.abs(g.dx) > 24) { if (g.dx < 0) m.siguiente(); else m.anterior(); }
    return;
  }
  const [x, y] = punto(e);
  if (Math.abs(x - circulo.x) < circulo.r && Math.abs(y - circulo.y) < circulo.r) m.alternar();
}
tela.addEventListener('pointerup', (e) => terminarGesto(e, true));
tela.addEventListener('pointercancel', (e) => terminarGesto(e, false));
tela.addEventListener('pointerleave', () => escena?.apuntar(0, 0, false));

function soloPortada(si = !app.classList.contains('solo-portada')) {
  if (movil.matches) return;
  app.classList.toggle('solo-portada', si);
  const b = $('#ampliar');
  b.setAttribute('aria-pressed', si); ponerIcono(b, si ? 'reducir' : 'ampliar');
}
$('#ampliar').addEventListener('click', () => soloPortada());

// ============ Rutas ============
const VISTAS = ['suena', 'explorar', 'musica', 'cola'];
const irA = (r) => { if (location.hash === `#/${r}`) leerRuta(); else location.hash = `#/${r}`; };
function leerRuta() {
  const [vista, detalle] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  let v = VISTAS.includes(vista) ? vista : movil.matches ? 'suena' : 'explorar';
  if (v === 'suena' && !movil.matches) v = 'explorar';
  const cambia = ruta.vista !== v || ruta.detalle !== (detalle || null);
  ruta = { vista: v, detalle: v === 'musica' && detalle ? detalle : null };
  app.dataset.vista = v;
  for (const a of document.querySelectorAll('.pestanas a')) {
    if (a.dataset.ir === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  escena?.activar(!movil.matches || v === 'suena');
  if (m.esVideo()) { if (!m.quiereSonar()) acoplar(false); acomodar(); }
  if (v !== 'suena') { pintarLista(); if (cambia) lista.scrollTop = 0; }
  if (ruta.detalle) $('#lista h2')?.focus({ preventScroll: true });
}
addEventListener('hashchange', leerRuta);
movil.addEventListener('change', leerRuta);

// ============ Filas ============
const nombreDe = (f) => `${f.titulo}, de ${f.artista}`;
function abrirAlla(ref) { if (m.quiereSonar()) m.pausar(); window.open(yt.enlaceDe(ref.slice(2)), '_blank', 'noopener'); }

function fila(ref, i, donde) {
  const f = ficha(ref);
  const li = el('li', { clase: yt.esVideo(ref) ? 'fila video' : 'fila', dataset: { ref, i } });
  if (!f) {
    li.classList.add('ida');
    if (yt.esVideo(ref) && !estaPerdida(ref)) { li.empezar = () => llegar(li, ref, i, donde); alVerse.observe(li); }
    li.append(el('div', { clase: 'fila-boton' }, el('span', { clase: 'fila-texto' }, el('span', { clase: 'fila-titulo' }, estaPerdida(ref) ? (yt.esVideo(ref) ? 'Video no disponible' : 'Canción no disponible') : 'Cargando'))));
  } else {
    const orden = donde.tipo === 'cola' || donde.tipo === 'lista';
    if (orden && !donde.filtrada) li.append(el('span', { clase: 'asa', 'aria-hidden': 'true' }, icono('mover')));
    li.append(el('button', { type: 'button', clase: 'fila-boton', onclick: () => tocarFila(ref, i, donde) },
      miniatura(f),
      el('span', { clase: 'fila-texto' }, el('span', { clase: 'fila-titulo' }, f.titulo), el('span', { clase: 'fila-artista' }, f.artista)),
      el('span', { clase: 'fila-dura' }, dura(f))));
  }
  li.append(el('button', {
    type: 'button', clase: 'redondo', 'aria-haspopup': 'menu', 'aria-label': f ? `Opciones de ${f.titulo}` : 'Opciones',
    onclick: (e) => menuDeFila(e.currentTarget, ref, i, donde),
  }, icono('opciones')));
  return li;
}

const dura = (f) => (f.duracion ? reloj(f.duracion) : '');
// Los datos de un video se piden cuando su fila aparece en pantalla.
function llegar(li, ref, i, donde) {
  completarVideo(ref).then(() => { if (li.isConnected) { li.replaceWith(fila(ref, i, donde)); marcarActual(); } }).catch(() => {});
}

let turnoRec = 0;
async function recomendarDesde(ref) {
  const mio = ++turnoRec;
  try {
    const lista = await recomendar(ref.slice(2));
    if (mio !== turnoRec || m.actual() !== ref) return;
    const refs = lista.map((x) => `y:${x.id}`).filter((r) => !yt.bloqueado(r) && !estaPerdida(r));
    if (!refs.length) return;
    const fichas = lista.filter((x) => refs.includes(`y:${x.id}`))
      .map((x) => yt.fichaDeVideo(x.id, { titulo: x.titulo, artista: x.artista, duracion: x.duracion }));
    recordar(fichas);
    m.ponerDespues(fichas.map((f) => f.ref));
  } catch { /* si el puente no responde, se queda con la cola de la búsqueda */ }
}
function tocarFila(ref, i, donde) {
  if (donde.tipo === 'cola') return i === datos.indice ? m.alternar() : m.saltarA(i);
  if (ref === m.actual()) return m.alternar();
  const refs = donde.refs.filter((r) => sePuedeTocar(r));
  turnoRec++;
  m.tocarLista(refs, Math.max(0, refs.indexOf(ref)));
  if (donde.tipo === 'youtube' && yt.esVideo(ref)) recomendarDesde(ref);
}

function pintarFilas(refs, donde) {
  const ul = el('ul', { clase: 'canciones' }, refs.map((x) => (Array.isArray(x) ? fila(x[0], x[1], donde) : null)));
  if ((donde.tipo === 'cola' || donde.tipo === 'lista') && !donde.filtrada) ordenable(ul, donde);
  return ul;
}
const numeradas = (refs) => refs.map((r, i) => [r, i]);

function marcarActual() {
  const ref = m.actual();
  for (const li of lista.querySelectorAll('.fila')) {
    const f = ficha(li.dataset.ref); if (!f) continue;
    const es = li.dataset.ref === ref && (ruta.vista !== 'cola' || +li.dataset.i === datos.indice);
    if (es) li.setAttribute('aria-current', 'true'); else li.removeAttribute('aria-current');
    $('.fila-dura', li).textContent = es ? (m.quiereSonar() ? 'Suena' : 'En pausa') : dura(f);
    $('.fila-boton', li).setAttribute('aria-label', `${es && m.quiereSonar() ? 'Pausar' : 'Reproducir'} ${nombreDe(f)}`);
  }
}

// Arrastrar para ordenar la cola y las listas propias.
function ordenable(ul, donde) {
  ul.addEventListener('pointerdown', (e) => {
    const li = e.target.closest('.asa')?.parentElement;
    if (!li || e.button) return;
    e.preventDefault();
    const filas = [...ul.children]; const de = filas.indexOf(li); const alto = li.offsetHeight;
    // Las filas de video son más altas: cada una guarda su sitio.
    const sitio = filas.map((f) => ({ y: f.offsetTop, h: f.offsetHeight })); const ultimo = sitio[sitio.length - 1];
    const y0 = e.clientY; const s0 = lista.scrollTop; let a = de; let y = y0; let raf = 0;
    li.setPointerCapture(e.pointerId);
    ul.classList.add('moviendo'); li.classList.add('llevada');
    const mover = () => {
      raf = requestAnimationFrame(mover);
      const r = lista.getBoundingClientRect();
      if (y > r.bottom - 50) lista.scrollTop += 7; else if (y < r.top + 50) lista.scrollTop -= 7;
      const d = Math.max(sitio[0].y - sitio[de].y, Math.min(ultimo.y + ultimo.h - sitio[de].y - alto, y - y0 + lista.scrollTop - s0));
      li.style.transform = `translateY(${d}px)`;
      a = de;
      if (d > 0) { while (a < filas.length - 1 && sitio[de].y + alto + d > sitio[a + 1].y + sitio[a + 1].h / 2) a++; } else while (a > 0 && sitio[de].y + d < sitio[a - 1].y + sitio[a - 1].h / 2) a--;
      filas.forEach((f, k) => { if (f !== li) f.style.transform = k > de && k <= a ? `translateY(${-alto}px)` : k < de && k >= a ? `translateY(${alto}px)` : ''; });
    };
    mover();
    const sigue = (ev) => { y = ev.clientY; };
    const fin = (ev) => {
      cancelAnimationFrame(raf);
      li.removeEventListener('pointermove', sigue); li.removeEventListener('pointerup', fin); li.removeEventListener('pointercancel', fin);
      ul.classList.remove('moviendo');
      if (ev.type === 'pointerup' && a !== de) moverEn(donde, de, a); else pintarLista();
    };
    li.addEventListener('pointermove', sigue); li.addEventListener('pointerup', fin); li.addEventListener('pointercancel', fin);
  });
}
function moverEn(donde, de, a) {
  if (donde.tipo === 'cola') return m.moverEnCola(de, a);
  const l = listaPor(donde.id); if (!l || a < 0 || a >= l.canciones.length) return;
  const [r] = l.canciones.splice(de, 1); l.canciones.splice(a, 0, r);
  guardar(); pintarLista();
}

function menuDeFila(boton, ref, i, donde) {
  const f = ficha(ref); const fav = datos.favoritas.includes(ref);
  const n = donde.tipo === 'cola' ? datos.cola.length : donde.tipo === 'lista' ? donde.refs.length : 0; const aqui = !!f;
  abrirMenu(boton, [
    aqui && donde.tipo !== 'cola' && { texto: 'Escuchar a continuación', hacer: () => { m.agregarACola([ref], true); avisar('Sonará a continuación'); } },
    aqui && donde.tipo !== 'cola' && { texto: 'Añadir a la cola', hacer: () => { m.agregarACola([ref]); avisar('Añadida a la cola'); } },
    f && { texto: fav ? 'Quitar de favoritas' : 'Guardar en favoritas', hacer: () => cambiarFavorita(ref) },
    f && { texto: 'Añadir a una lista', hacer: () => elegirLista(ref) },
    n > 1 && !donde.filtrada && i > 0 && { texto: 'Subir', hacer: () => moverEn(donde, i, i - 1) },
    n > 1 && !donde.filtrada && i < n - 1 && { texto: 'Bajar', hacer: () => moverEn(donde, i, i + 1) },
    donde.tipo === 'cola' && { texto: 'Quitar de la cola', hacer: () => m.quitarDeCola(i) },
    donde.tipo === 'lista' && { texto: 'Quitar de esta lista', hacer: () => quitarDeLista(donde.id, i) },
    !f && donde.tipo === 'favoritas' && { texto: 'Quitar de favoritas', hacer: () => cambiarFavorita(ref) },
    f?.enlace && { texto: f.video ? 'Ver en YouTube' : 'Ver en Audius', enlace: f.enlace },
    f?.propia && { texto: 'Borrar de este dispositivo', hacer: () => borrarArchivo(ref) },
  ]);
}

// ============ Favoritas, listas y archivos ============
function cambiarFavorita(ref = m.actual()) {
  if (!ref) return;
  const i = datos.favoritas.indexOf(ref);
  if (i >= 0) {
    datos.favoritas.splice(i, 1);
    avisar('Quitada de favoritas', { texto: 'Deshacer', hacer: () => { datos.favoritas.splice(i, 0, ref); alCambiarGuardadas(); } });
  } else { datos.favoritas.unshift(ref); avisar('Guardada en favoritas'); }
  alCambiarGuardadas();
}
function alCambiarGuardadas() {
  guardar(); pintarBotones();
  if (ruta.vista === 'musica') pintarLista();
}
const listaPor = (id) => datos.listas.find((l) => l.id === id);

async function crearLista(refs = []) {
  const nombre = await pedirNombre('Nueva lista', '', 'Crear lista');
  if (!nombre) return null;
  const l = { id: crypto.randomUUID().slice(0, 8), nombre, canciones: [...refs] };
  datos.listas.unshift(l); alCambiarGuardadas();
  return l;
}
async function elegirLista(ref = m.actual()) {
  if (!ref) return;
  const nueva = async () => { cerrar(); const l = await crearLista([ref]); if (l) avisar(`Añadida a ${l.nombre}`); };
  if (!datos.listas.length) return nueva();
  ventana('Añadir a una lista', el('p', {}, ficha(ref)?.titulo || ''), el('div', { clase: 'opciones' }, datos.listas.map((l) => el('button', {
    type: 'button',
    onclick: () => {
      cerrar();
      if (l.canciones.includes(ref)) return avisar(`Ya está en ${l.nombre}`);
      l.canciones.push(ref); alCambiarGuardadas(); avisar(`Añadida a ${l.nombre}`);
    },
  }, el('span', {}, l.nombre), el('small', {}, cuantas(l.canciones.length))))), pie(
    botonVentana('Cancelar', 'segundo', () => cerrar()), botonVentana('Nueva lista', 'principal', nueva)));
}
function quitarDeLista(id, i) {
  const l = listaPor(id); if (!l) return;
  const [ref] = l.canciones.splice(i, 1); alCambiarGuardadas();
  avisar(`Quitada de ${l.nombre}`, { texto: 'Deshacer', hacer: () => { l.canciones.splice(i, 0, ref); alCambiarGuardadas(); } });
}
async function borrarLista(l) {
  if (!await confirmar(`¿Borrar la lista ${l.nombre}?`, 'Solo se borra la lista. Las canciones siguen en su sitio.', 'Borrar lista')) return;
  datos.listas = datos.listas.filter((x) => x !== l); guardar();
  irA('musica'); avisar('Lista borrada');
}
async function borrarArchivo(ref) {
  const f = ficha(ref);
  if (!await confirmar(`¿Borrar ${f.titulo}?`, 'Se quita de Vaivén, de tus listas y de favoritas. El archivo original de tu dispositivo no se toca.', 'Borrar canción')) return;
  m.olvidar(ref);
  datos.favoritas = datos.favoritas.filter((r) => r !== ref);
  for (const l of datos.listas) l.canciones = l.canciones.filter((r) => r !== ref);
  await quitarPropia(ref);
  alCambiarGuardadas(); avisar('Canción borrada');
}

const entradaArchivos = $('#archivos');
const elegirArchivos = () => entradaArchivos.click();
let ocupada = false;
async function recibir(archivos) {
  const l = [...archivos]; if (!l.length) return;
  if (ocupada) return avisar('Espera a que terminen de añadirse las anteriores');
  ocupada = true;
  if (l.length > 3) avisar(`Añadiendo ${l.length} archivos`);
  try {
    const r = await agregarArchivos(l);
    const n = r.nuevas.length; const partes = [];
    if (n) partes.push(n === 1 ? `${ficha(r.nuevas[0]).titulo} ya está en tu música` : `${n} canciones añadidas`);
    if (r.repetidas) partes.push(r.repetidas === 1 ? 'Una ya la tenías' : `${r.repetidas} ya las tenías`);
    if (r.noSirven.length) partes.push(r.noSirven.length === 1 ? `No se pudo abrir ${r.noSirven[0]}` : `${r.noSirven.length} archivos no se pudieron abrir`);
    if (r.sinEspacio) partes.push('No queda espacio en este dispositivo');
    avisar(partes.join('. '));
    if (n) {
      if (!datos.cola.length) m.agregarACola(r.nuevas);
      irA('musica/propias');
    }
  } catch { avisar('No se pudieron guardar. Revisa que el navegador permita guardar datos.'); } finally { ocupada = false; }
}
entradaArchivos.addEventListener('change', () => { recibir(entradaArchivos.files).finally(() => { entradaArchivos.value = ''; }); });

let encima = 0;
const traeArchivos = (e) => e.dataTransfer?.types?.includes('Files');
addEventListener('dragenter', (e) => { if (traeArchivos(e)) { e.preventDefault(); encima++; $('#soltar').hidden = false; } });
addEventListener('dragover', (e) => { if (traeArchivos(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
addEventListener('dragleave', (e) => { if (traeArchivos(e) && --encima <= 0) { encima = 0; $('#soltar').hidden = true; } });
addEventListener('drop', (e) => { if (!traeArchivos(e)) return; e.preventDefault(); encima = 0; $('#soltar').hidden = true; recibir(e.dataTransfer.files); });

// ============ Vistas ============
const boton = (texto, clase, hacer) => el('button', { type: 'button', clase, onclick: hacer }, texto);
const huecos = (n = 8) => el('ul', { clase: 'canciones', 'aria-label': 'Cargando canciones' }, Array.from({ length: n }, () => el('li', { clase: 'hueco' })));

function pintarLista() {
  const activo = document.activeElement?.closest?.('.fila')?.dataset.i; const arriba = lista.scrollTop;
  const grupo = document.activeElement?.closest?.('.generos')?.getAttribute('aria-label');
  const partes = { explorar: vistaExplorar, musica: vistaMusica, cola: vistaCola }[ruta.vista]?.() || [];
  lista.replaceChildren(...partes.flat().filter(Boolean));
  lista.scrollTop = arriba;
  if (activo !== undefined && document.activeElement === document.body) $(`.fila[data-i="${activo}"] .fila-boton`, lista)?.focus({ preventScroll: true });
  if (grupo && document.activeElement === document.body) $(`.generos[aria-label="${grupo}"] [aria-pressed="true"]`, lista)?.focus({ preventScroll: true });
  marcarActual();
}

const ERRORES = {
  'sin-internet': ['No tienes internet', 'Puedes escuchar tus propias canciones. Cuando vuelva la conexión, prueba otra vez.'],
  'muchas-peticiones': ['Demasiadas búsquedas seguidas', 'Espera un momento y prueba otra vez.'],
  'youtube': ['YouTube no responde', 'Puede ser algo pasajero. Prueba otra vez en un momento.'],
  'sin-respuesta': ['Audius no responde', 'Puede ser algo pasajero. Prueba otra vez en un momento.'],
};
const enEspanol = (s) => s.toLocaleLowerCase('es').normalize('NFD').replace(/\p{M}/gu, '');
const coincide = (f, t) => f && t.split(/\s+/).every((p) => enEspanol(`${f.titulo} ${f.artista}`).includes(p));

function vistaExplorar() {
  const x = explorar; const partes = [];
  if (x.texto) {
    const t = enEspanol(x.texto);
    const mias = [...new Set([...propias, ...datos.favoritas, ...datos.listas.flatMap((l) => l.canciones)])].filter((r) => coincide(ficha(r), t));
    if (mias.length) partes.push(el('h2', { clase: 'grupo' }, 'En tu música'), pintarFilas(numeradas(mias), { tipo: 'mias', refs: mias }));
    partes.push(...grupoVideos(x), el('h2', { clase: 'grupo' }, 'En Audius'));
    if (x.video.enlace) return partes.slice(0, -1);
  } else {
    partes.push(...grupoTop(), el('h2', { clase: 'grupo' }, 'Artistas independientes en Audius'), el('div', { clase: 'generos', role: 'group', 'aria-label': 'Género' }, audius.GENEROS.map(([g, n]) => el('button', {
      type: 'button', 'aria-pressed': String(g === x.genero), dataset: { g }, onclick: () => { x.genero = g; traer(); $(`.generos [data-g="${CSS.escape(g)}"]`)?.focus({ preventScroll: true }); },
    }, n))));
  }
  if (x.estado === 'cargando') partes.push(huecos());
  else if (x.estado === 'error') {
    const [a, b] = ERRORES[x.error] || ERRORES['sin-respuesta'];
    partes.push(el('p', { clase: 'nota' }, `${a}. ${b}`), el('div', { clase: 'acciones' }, boton('Probar otra vez', 'segundo', () => traer())));
  } else if (!x.refs.length) partes.push(el('p', { clase: 'nota' }, x.texto ? `Nada con “${x.texto}”. Aquí solo hay artistas independientes.` : 'Aquí todavía no hay canciones.'));
  else partes.push(pintarFilas(numeradas(x.refs), { tipo: 'audius', refs: x.refs }));
  return partes;
}

function grupoTop() {
  const elegir = el('select', { 'aria-label': 'País', onchange: () => { datos.pais = elegir.value; guardar(); } },
    yt.TOP.map(([p]) => el('option', { value: p, selected: p === datos.pais }, p)));
  return [el('h2', {}, 'Las 100 más escuchadas en YouTube'), el('div', { clase: 'top' }, el('span', { clase: 'elegir' }, elegir),
    boton('Escuchar', 'principal', () => tocarListaDeVideos((yt.TOP.find(([p]) => p === datos.pais) || yt.TOP[0])[1])))];
}

const fuera = (href, texto, clase) => el('a', { href, target: '_blank', rel: 'noopener', clase }, texto);
function grupoVideos(x) {
  const v = x.video; const partes = [el('h2', { clase: 'grupo' }, 'En YouTube')];
  if (yt.completa() && !v.enlace && !v.aviso) partes.push(el('div', { clase: 'generos', id: 'versiones', role: 'group', 'aria-label': 'Versiones de YouTube' }, [[false, 'Todo'], [true, 'Solo portada']].map(([solo, n]) => el('button', { type: 'button', 'aria-pressed': String(solo === datos.soloPortada), onclick: () => elegirVersion(solo) }, n))));
  if (v.estado === 'cargando' || v.estado === 'nada') return [...partes, huecos(3)];
  if (v.estado === 'error') {
    const [a, b] = ERRORES[v.error] && v.error !== 'sin-respuesta' ? ERRORES[v.error] : ERRORES.youtube;
    return [...partes, el('p', { clase: 'nota' }, `${a}. ${b}`), el('div', { clase: 'acciones' }, boton('Probar otra vez', 'segundo', () => traer(true)))];
  }
  if (v.aviso) partes.push(el('p', { clase: 'nota' }, v.aviso === 'limite-youtube' ? 'Se acabaron las búsquedas completas de hoy. Mientras tanto salen solo canciones conocidas.' : yt.enEsteEquipo ? 'YouTube no aceptó tu clave, así que salen solo canciones conocidas. Revísala en Búsqueda completa.' : 'La búsqueda completa no funciona ahora, así que salen solo canciones conocidas.'));
  if (v.sinPortada && v.refs.length) partes.push(el('p', { clase: 'nota pista' }, 'No encontré una versión solo con portada. Estos son los videos.'));
  const listas = [v.lista && { nombre: v.lista.nombre, detalle: v.lista.autor ? `Lista de ${v.lista.autor}` : 'Lista de YouTube', lista: v.lista.id, primero: v.refs[0]?.slice(2) }, ...v.artistas.map((a) => ({ nombre: a.nombre, detalle: 'Los videos más vistos de su canal', lista: a.lista }))].filter(Boolean);
  if (listas.length) partes.push(el('ul', { clase: 'indice' }, listas.map((l) => el('li', {}, el('button', { type: 'button', onclick: () => tocarListaDeVideos(l.lista, l.primero) }, el('span', { clase: 'collage una' }, icono('suena')), el('span', {}, el('b', {}, l.nombre), el('small', {}, l.detalle)))))));
  const ver = v.todas ? v.refs : v.refs.slice(0, 6);
  if (ver.length) partes.push(pintarFilas(numeradas(ver), { tipo: 'youtube', refs: v.refs }));
  else if (!listas.length && !v.otras.length) partes.push(el('p', { clase: 'nota' }, v.enlace ? 'Ese enlace no existe, es privado o no se puede ver fuera de YouTube.' : v.completa ? `Nada con “${x.texto}”.` : `“${x.texto}” no está entre las canciones conocidas.`));
  const mas = v.refs.length > ver.length && boton(`Ver ${v.refs.length - ver.length} más`, 'segundo', () => { v.todas = true; pintarLista(); $(`.fila.video[data-i="6"] .fila-boton`, lista)?.focus({ preventScroll: true }); });
  if (v.enlace) return partes;
  if (v.completa) {
    if (mas) partes.push(el('div', { clase: 'acciones' }, mas));
    const otras = v.verOtras ? v.otras : v.otras.slice(0, 6); const faltan = v.otras.length - otras.length;
    if (otras.length) partes.push(el('h2', { clase: 'grupo', id: 'otras' }, 'Subidas por otras personas'), el('p', { clase: 'nota' }, 'Si alguna no se deja ver aquí, Vaivén reproduce solo su sonido.'), pintarFilas(otras.map((r, i) => [r, i + 1000]), { tipo: 'youtube', refs: v.otras }));
    if (faltan) partes.push(el('div', { clase: 'acciones' }, boton(`Ver ${faltan} más`, 'segundo', () => { v.verOtras = true; pintarLista(); $('.fila[data-i="1006"] .fila-boton', lista)?.focus({ preventScroll: true }); })));
    return partes;
  }
  return [...partes, !v.aviso && el('p', { clase: 'nota pista' }, yt.enEsteEquipo ? 'Aquí salen canciones y artistas conocidos. Para encontrar cualquier otra, activa la búsqueda completa.' : 'Aquí salen canciones y artistas conocidos. Para escuchar cualquier otra, pega su enlace de YouTube en el buscador.'),
    el('div', { clase: 'acciones' }, mas, yt.enEsteEquipo && boton('Búsqueda completa', 'segundo', activarBusqueda), fuera(yt.buscarFuera(x.texto), 'Abrir YouTube', 'segundo'))];
}

// La clave la crea la persona en Google; aquí solo se guarda en este dispositivo.
function activarBusqueda() {
  const clave = el('input', { type: 'text', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'off' });
  const estado = el('p', { role: 'status' }); const guardarla = el('button', { type: 'submit', clase: 'principal' }, 'Guardar clave');
  const cambiar = (c) => { datos.claveYt = c; guardar(true); cerrar(); if (explorar.texto) traer(true); };
  ventana('Buscar en todo YouTube',
    el('p', {}, 'Google pide una clave gratuita para buscar entre todos sus videos. Se crea una sola vez y permite 100 búsquedas al día.'),
    el('ol', { clase: 'pasos' },
      el('li', {}, 'Entra en ', fuera('https://console.cloud.google.com/apis/library/youtube.googleapis.com', 'YouTube Data API v3'), ' con tu cuenta de Google, crea un proyecto si te lo pide y pulsa Habilitar.'),
      el('li', {}, 'Abre ', fuera('https://console.cloud.google.com/apis/credentials', 'Credenciales'), ', pulsa Crear credenciales y elige Clave de API.'),
      el('li', {}, 'Copia la clave y pégala aquí. Se guarda en este navegador y solo se envía a Google al buscar.')),
    el('form', { onsubmit: async (e) => {
      e.preventDefault(); const c = clave.value.trim(); if (!c) return clave.focus();
      guardarla.disabled = true; estado.textContent = 'Comprobando la clave';
      try { await yt.probarClave(c); cambiar(c); avisar('Ya puedes buscar en todo YouTube'); } catch (x) {
        if (x.tipo === 'limite-youtube') { cambiar(c); avisar('Clave guardada. Ya usaste las búsquedas de hoy.'); return; }
        guardarla.disabled = false; estado.textContent = x.tipo === 'clave-youtube' ? 'Google no acepta esa clave. Comprueba que está completa y que habilitaste YouTube Data API v3.' : 'No se pudo comprobar. Revisa tu conexión y prueba otra vez.';
      }
    } }, el('label', { clase: 'campo' }, el('span', {}, datos.claveYt ? 'Clave nueva' : 'Clave de API'), clave), estado, pie(
      datos.claveYt && botonVentana('Quitar clave', 'segundo', () => { cambiar(''); avisar('Clave quitada'); }),
      botonVentana('Cancelar', 'segundo', () => cerrar()), guardarla)));
}

function elegirVersion(solo) {
  if (solo !== datos.soloPortada) { datos.soloPortada = solo; guardar(); traerVideos(true); pintarLista(); }
  $('#versiones [aria-pressed="true"]')?.focus({ preventScroll: true });
}
let peticionVideos;
async function traerVideos(ya) {
  peticionVideos?.abort(); peticionVideos = new AbortController(); const s = peticionVideos.signal;
  const x = explorar; const enlace = yt.leerEnlace(x.texto); const v = x.video = { ...sinVideos(), estado: 'cargando', enlace: !!enlace };
  try {
    // Con la clave hay un número limitado de búsquedas: se espera a que termine de escribir.
    if (!ya && !enlace) await new Promise((r) => { setTimeout(r, yt.completa() ? 900 : 250); });
    if (s.aborted) return;
    if (enlace) {
      if (enlace.id) { const f = await yt.datosDe(enlace.id); if (f) v.refs = recordar([f]); }
      if (enlace.lista) { const d = await yt.datosDeLista(enlace.lista); if (d) v.lista = { id: enlace.lista, ...d }; }
    } else {
      const r = await yt.buscar(x.texto, s);
      Object.assign(v, { refs: recordar(r.canciones), otras: recordar(r.otras), artistas: r.artistas, completa: r.completa, aviso: r.aviso, sinPortada: r.sinPortada });
    }
    if (s.aborted) return;
    v.estado = 'listo';
  } catch (e) {
    if (e.name === 'AbortError' || s.aborted) return;
    v.estado = 'error'; v.error = e.tipo;
  }
  alLlegarResultados();
}
function alLlegarResultados() {
  const x = explorar; const v = x.video;
  if (ruta.vista === 'explorar') pintarLista();
  if (tocarAlLlegar && x.texto && v.estado !== 'cargando' && (v.refs.length || x.estado !== 'cargando')) { tocarAlLlegar = false; tocarPrimera(); }
}

async function traer(ya = false) {
  const x = explorar;
  peticion?.abort(); peticion = new AbortController(); const s = peticion.signal;
  if (x.texto) traerVideos(ya); else { peticionVideos?.abort(); x.video = sinVideos(); }
  if (x.video.enlace) { x.refs = []; x.estado = 'listo'; pintarLista(); return; }
  if (!x.texto && porGenero.has(x.genero)) { x.refs = porGenero.get(x.genero); x.estado = 'listo'; } else {
    x.estado = 'cargando';
    if (ruta.vista === 'explorar') pintarLista();
    try {
      const refs = recordar(x.texto ? await audius.buscar(x.texto, s) : await audius.masEscuchadas(x.genero, s));
      if (s.aborted) return;
      if (!x.texto) porGenero.set(x.genero, refs);
      x.refs = refs; x.estado = 'listo';
    } catch (e) {
      if (e.name === 'AbortError' || s.aborted) return;
      x.estado = 'error'; x.error = e.tipo; x.refs = [];
    }
  }
  alLlegarResultados();
}
function tocarPrimera() { $('.fila .fila-boton', lista)?.click(); }

let pausaBusqueda = 0; let buscado = '';
function escribir(ya) {
  const t = campo.value.trim();
  $('#borrar').hidden = !campo.value;
  clearTimeout(pausaBusqueda);
  if (t === buscado) return;
  tocarAlLlegar = false;
  const ir = () => {
    buscado = t; explorar.texto = t.length > 1 ? t : ''; lista.scrollTop = 0;
    if (ruta.vista !== 'explorar') irA('explorar');
    traer(ya);
  };
  if (ya || !t) ir(); else { pausaBusqueda = setTimeout(ir, 380); }
}
campo.addEventListener('input', () => escribir());
campo.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown') { e.preventDefault(); $('.fila-boton', lista)?.focus(); }
  if (e.key === 'Escape') { if (campo.value) { campo.value = ''; escribir(true); } else campo.blur(); }
});
$('#buscador').addEventListener('submit', (e) => {
  e.preventDefault(); escribir(true);
  if (movil.matches) { campo.blur(); return; }
  if (!explorar.texto) return;
  const v = explorar.video;
  if (v.estado === 'cargando' || (!v.refs.length && explorar.estado === 'cargando')) tocarAlLlegar = true; else tocarPrimera();
});
$('#borrar').addEventListener('click', () => { campo.value = ''; escribir(true); campo.focus(); });

function collage(refs, vacio) {
  const f = refs.map(ficha).filter(Boolean);
  const l = f.length >= 4 ? f.slice(0, 4) : f.slice(0, 1);
  return el('span', { clase: `collage${l.length < 4 ? ' una' : ''}` }, l.length ? l.map((x) => miniatura(x)) : icono(vacio));
}
const entrada = (href, nombre, detalle, refs, vacio) => el('li', {}, el('a', { href }, collage(refs, vacio), el('span', {}, el('b', {}, nombre), el('small', {}, detalle))));

function vistaMusica() {
  if (ruta.detalle) return vistaDetalle(ruta.detalle);
  return [
    el('h2', { clase: 'oculto' }, 'Tu música'),
    el('ul', { clase: 'indice' },
      entrada('#/musica/favoritas', 'Favoritas', cuantas(datos.favoritas.length), datos.favoritas, 'favorita'),
      entrada('#/musica/propias', 'En este dispositivo', cuantas(propias.length), propias, 'mas')),
    el('h2', { clase: 'grupo' }, 'Tus listas'),
    datos.listas.length
      ? el('ul', { clase: 'indice' }, datos.listas.map((l) => entrada(`#/musica/${l.id}`, l.nombre, cuantas(l.canciones.length), l.canciones, 'a-lista')))
      : el('p', { clase: 'nota' }, 'Crea una lista y ve añadiendo canciones desde el menú de cada una.'),
    el('div', { clase: 'acciones' },
      boton('Nueva lista', 'segundo', async () => { const l = await crearLista(); if (l) irA(`musica/${l.id}`); }),
      boton('Añadir archivos', 'segundo', elegirArchivos)),
  ];
}

const pendientes = new Set();
function pedirFaltantes(refs) {
  const f = refs.filter((r) => !yt.esVideo(r) && !ficha(r) && !estaPerdida(r) && !pendientes.has(r));
  if (!f.length || navigator.onLine === false) return;
  f.forEach((r) => pendientes.add(r));
  completar(f).catch(() => {}).finally(() => { f.forEach((r) => pendientes.delete(r)); if (ruta.vista !== 'explorar' && ruta.vista !== 'suena') pintarLista(); });
}

let filtro = { de: null, texto: '' };
function vistaDetalle(id) {
  const l = listaPor(id);
  const d = id === 'favoritas' ? { nombre: 'Favoritas', refs: datos.favoritas, tipo: 'favoritas', vacia: 'Pulsa el corazón mientras suena una canción y la encontrarás aquí.' }
    : id === 'propias' ? { nombre: 'En este dispositivo', refs: propias, tipo: 'propias', vacia: 'Añade tus archivos de música o arrástralos a esta ventana. Se quedan en este dispositivo.' }
      : l ? { nombre: l.nombre, refs: l.canciones, tipo: 'lista', id, vacia: 'Esta lista está vacía. Busca una canción y añádela desde su menú.' } : null;
  if (!d) return [el('h2', { tabindex: '-1' }, 'Esta lista ya no existe'), el('div', { clase: 'acciones' }, boton('Ver tu música', 'segundo', () => irA('musica')))];
  if (filtro.de !== id) filtro = { de: id, texto: '' };
  pedirFaltantes(d.refs);
  const segundos = d.refs.reduce((a, r) => a + (ficha(r)?.duracion || 0), 0);
  const cuerpo = el('div', { clase: 'filas' });
  const pintar = () => {
    const t = enEspanol(filtro.texto.trim());
    const v = numeradas(d.refs).filter(([r]) => !t || coincide(ficha(r), t));
    cuerpo.replaceChildren(v.length || !d.refs.length ? pintarFilas(v, { ...d, filtrada: !!t }) : el('p', { clase: 'nota' }, 'Ninguna canción coincide.'));
    marcarActual();
  };
  pintar();
  return [
    el('a', { clase: 'volver', href: '#/musica' }, icono('volver'), 'Tu música'),
    el('h2', { tabindex: '-1' }, d.nombre),
    el('p', { clase: 'nota' }, d.refs.length ? `${cuantas(d.refs.length)}${segundos ? `, ${segundos < 3600 ? `${Math.max(1, Math.round(segundos / 60))} min` : `${Math.floor(segundos / 3600)} h ${Math.round(segundos % 3600 / 60)} min`}` : ''}` : d.vacia),
    el('div', { clase: 'acciones' },
      d.refs.length > 0 && boton('Reproducir', 'principal', () => { const r = d.refs.filter(sePuedeTocar); m.tocarLista(r, datos.aleatorio ? Math.floor(Math.random() * r.length) : 0); }),
      d.tipo === 'propias' && boton('Añadir archivos', d.refs.length ? 'segundo' : 'principal', elegirArchivos),
      l && boton('Cambiar nombre', 'segundo', async () => { const n = await pedirNombre('Cambiar nombre', l.nombre, 'Guardar'); if (n) { l.nombre = n; alCambiarGuardadas(); } }),
      l && boton('Borrar lista', 'segundo', () => borrarLista(l))),
    d.refs.length > 5 && el('label', { clase: 'filtro' }, el('span', { clase: 'oculto' }, 'Buscar en esta lista'), el('input', {
      type: 'search', placeholder: 'Buscar en esta lista', value: filtro.texto, autocomplete: 'off', oninput: (e) => { filtro.texto = e.target.value; pintar(); },
    })),
    cuerpo,
  ];
}

function vistaCola() {
  const c = datos.cola;
  pedirFaltantes(c);
  return [
    el('h2', {}, 'Cola'),
    el('p', { clase: 'nota' }, c.length ? `${cuantas(c.length)}. Arrastra para cambiar el orden.` : 'La cola está vacía. Elige una canción en Explorar.'),
    c.length > 1 && el('div', { clase: 'acciones' },
      boton('Guardar como lista', 'segundo', async () => { const l = await crearLista([...new Set(c)]); if (l) avisar(`Lista ${l.nombre} creada`); }),
      boton('Vaciar', 'segundo', () => { m.vaciarCola(); avisar('Cola vaciada'); })),
    pintarFilas(numeradas(c), { tipo: 'cola', refs: c }),
  ];
}
lista.addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  const b = e.target.closest?.('.fila-boton'); if (!b) return;
  const abajo = e.key === 'ArrowDown';
  if (e.altKey) {
    const li = b.parentElement; const i = +li.dataset.i; const a = i + (abajo ? 1 : -1);
    const donde = ruta.vista === 'cola' ? { tipo: 'cola' } : ruta.detalle && listaPor(ruta.detalle) && !filtro.texto ? { tipo: 'lista', id: ruta.detalle } : null;
    if (!donde || a < 0 || a >= li.parentElement.children.length) return;
    e.preventDefault(); e.stopPropagation(); moverEn(donde, i, a);
    $(`.fila[data-i="${a}"] .fila-boton`, lista)?.focus();
    return;
  }
  const todas = [...lista.querySelectorAll('button.fila-boton')]; const i = todas.indexOf(b) + (abajo ? 1 : -1);
  e.preventDefault(); e.stopPropagation();
  if (i < 0) campo.focus(); else todas[i]?.focus();
});

// ============ Controles ============
const avance = $('#avance'); const volumen = $('#volumen');
let buscandoPunto = false; let empezo = false; let esperaCarga = 0;

function pintarCancion() {
  const f = ficha(m.actual());
  $('#titulo').textContent = f ? f.titulo : datos.cola.length ? 'Cargando música' : 'Elige una canción';
  $('#artista').textContent = f ? (f.video ? `${f.artista}, ${m.esVideo() ? 'en YouTube' : 'solo audio'}` : f.artista) : datos.cola.length ? '' : 'Busca una o añade las tuyas';
  $('#mini-titulo').textContent = f?.titulo || ''; $('#mini-artista').textContent = f?.artista || '';
  $('#mini').classList.toggle('vacia', !f);
  ponerPortada($('#mini-portada'), f);
  pintarVideo(); pintarPortada(); pintarTiempo(); pintarBotones(); pintarEstado();
  if (!f && m.esVideo()) {
    const ref = m.actual();
    completarVideo(ref).then(() => { if (m.actual() === ref && ficha(ref)) pintarCancion(); }).catch(() => {});
  }
}
function pintarEstado() {
  const f = ficha(m.actual()); const si = m.quiereSonar();
  if (si) empezo = true;
  for (const b of [$('#tocar'), $('#mini-tocar')]) { ponerIcono(b, si ? 'pausa' : 'tocar'); b.setAttribute('aria-label', si ? 'Pausar' : 'Reproducir'); b.disabled = !f && !m.esVideo(); }
  $('#empezar').hidden = !f || empezo;
  pintarVideo();
  document.title = f && si ? `${f.titulo}, ${f.artista}` : 'Vaivén, reproductor de música';
  if (!si) cargando(false);
  escena?.despertar();
  marcarActual();
}
function cargando(si) {
  clearTimeout(esperaCarga);
  if (si) esperaCarga = setTimeout(() => $('#tocar').classList.add('cargando'), 350); else $('#tocar').classList.remove('cargando');
}
function pintarBotones() {
  const ref = m.actual(); const fav = !!ref && datos.favoritas.includes(ref);
  const b = $('#favorita'); b.setAttribute('aria-pressed', fav); b.disabled = $('#a-lista').disabled = !ref;
  b.setAttribute('aria-label', 'Favorita');
  $('#aleatorio').setAttribute('aria-pressed', datos.aleatorio);
  const r = $('#repetir'); r.classList.toggle('activo', datos.repetir !== 'no');
  ponerIcono(r, datos.repetir === 'una' ? 'repetir-una' : 'repetir');
  r.setAttribute('aria-label', { no: 'Repetir: no', todas: 'Repetir: toda la cola', una: 'Repetir: esta canción' }[datos.repetir]);
}
function pintarTiempo() {
  const d = m.duracion(); const s = buscandoPunto ? avance.value / 1000 * d : m.segundo();
  avance.disabled = !d;
  if (!buscandoPunto) avance.value = d ? Math.round(s / d * 1000) : 0;
  avance.style.setProperty('--p', `${avance.value / 10}%`);
  avance.setAttribute('aria-valuetext', `${reloj(s)} de ${reloj(d)}`);
  $('#va').textContent = reloj(s); $('#total').textContent = d ? reloj(d) : '';
}
function pintarVolumen() {
  const v = datos.silencio ? 0 : Math.round(datos.volumen * 100);
  volumen.value = v; volumen.style.setProperty('--p', `${v}%`);
  volumen.setAttribute('aria-valuetext', `${v} %`);
  $('#silencio').setAttribute('aria-pressed', datos.silencio);
  ponerIcono($('#silencio'), v ? 'volumen' : 'silencio');
}
avance.addEventListener('input', () => { buscandoPunto = true; pintarTiempo(); });
avance.addEventListener('change', () => { buscandoPunto = false; m.irA(avance.value / 1000 * m.duracion()); });
volumen.addEventListener('input', () => m.ponerVolumen(volumen.value / 100));
$('#tocar').addEventListener('click', m.alternar);
$('#mini-tocar').addEventListener('click', () => { const para = m.esVideo() && m.quiereSonar(); m.alternar(); if (para) acoplar(false); });
$('#empezar').addEventListener('click', () => { m.sonar(); $('#tocar').focus({ preventScroll: true }); });
$('#siguiente').addEventListener('click', () => m.siguiente());
$('#mini-siguiente').addEventListener('click', () => m.siguiente());
$('#anterior').addEventListener('click', m.anterior);
$('#aleatorio').addEventListener('click', () => m.ponerAleatorio());
$('#repetir').addEventListener('click', m.cambiarRepetir);
$('#silencio').addEventListener('click', () => m.silenciar());
$('#favorita').addEventListener('click', () => cambiarFavorita());
$('#a-lista').addEventListener('click', () => elegirLista());

m.motor.addEventListener('cancion', pintarCancion);
m.motor.addEventListener('estado', pintarEstado);
m.motor.addEventListener('tiempo', pintarTiempo);
m.motor.addEventListener('volumen', pintarVolumen);
m.motor.addEventListener('orden', pintarBotones);
m.motor.addEventListener('cola', () => { if (ruta.vista === 'cola') pintarLista(); else marcarActual(); });
m.motor.addEventListener('carga', (e) => cargando(e.detail && m.quiereSonar()));
m.motor.addEventListener('bloqueado', () => avisar('Toca el video para que empiece'));
m.motor.addEventListener('final', () => avisar('Esta es la última canción de la cola'));
// Si un video no se pudo ver y se busca otro, se refresca la lista.
m.motor.addEventListener('bloqueado-aqui', () => { if (ruta.vista === 'explorar') pintarLista(); });
m.motor.addEventListener('otra-version', (e) => avisar(`${e.detail.motivo === 100 ? 'Ese video ya no está disponible' : 'Ese video no se pudo reproducir aquí'}. Aquí suena el de ${ficha(e.detail.otra).artista}`, e.detail.motivo !== 100 && { texto: 'Abrirlo', hacer: () => abrirAlla(e.detail.ref) }));
m.motor.addEventListener('fallo', (e) => {
  const f = ficha(e.detail.ref); const id = yt.esVideo(e.detail.ref) && e.detail.ref.slice(2);
  if (id && e.detail.motivo) {
    const nombre = f?.titulo || 'Este video';
    avisar([101, 150].includes(e.detail.motivo) ? `${nombre} no se pudo reproducir aquí. Ábrelo en YouTube` : `${nombre} no está disponible`, { texto: 'Abrir', hacer: () => abrirAlla(e.detail.ref) });
    return;
  }
  avisar(navigator.onLine === false && !f?.propia ? 'No hay internet. Puedes escuchar tus propias canciones.' : `No se pudo reproducir ${f?.titulo || 'la canción'}`);
});
alCambiarEnOtraPestana(() => { pintarBotones(); if (ruta.vista === 'musica') pintarLista(); });

// ============ Teclado ============
const TECLAS = [
  ['Espacio', 'Reproducir o pausar'], ['N', 'Canción siguiente'], ['B', 'Canción anterior'],
  ['← →', 'Atrasar o adelantar 5 segundos'], ['↑ ↓', 'Subir o bajar el volumen'], ['M', 'Silenciar'],
  ['A', 'Orden aleatorio'], ['R', 'Repetir'], ['F', 'Guardar en favoritas'], ['P', 'Ver solo la portada'],
  ['/', 'Buscar'], ['C', 'Ver la cola'], ['Alt + ↑ ↓', 'Mover una canción en la cola o en una lista'], ['?', 'Abrir esta ayuda'],
];
addEventListener('keydown', (e) => {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || $('#dialogo').open || $('#menu').matches(':popover-open')) return;
  const t = e.target; const escribe = t.matches?.('input:not([type="range"], [type="checkbox"]), textarea, select');
  if (escribe) return;
  if (e.key === 'Escape' && app.classList.contains('solo-portada')) return soloPortada(false);
  if (!datos.atajos) return;
  const rango = t.matches?.('input[type="range"]');
  if (e.key === ' ' && t.matches?.('button, a, summary') && t.matches(':focus-visible')) return;
  const f = {
    ' ': m.alternar, n: () => m.siguiente(), b: m.anterior, m: () => m.silenciar(), a: () => m.ponerAleatorio(), r: m.cambiarRepetir,
    f: () => cambiarFavorita(), p: () => soloPortada(), c: () => irA('cola'), '?': ayuda,
    '/': () => { soloPortada(false); if (ruta.vista === 'suena') irA('explorar'); requestAnimationFrame(() => { campo.focus(); campo.select(); }); },
    ...(!rango && {
      arrowleft: () => m.irA(m.segundo() - 5), arrowright: () => m.irA(m.segundo() + 5),
      arrowup: () => m.ponerVolumen(datos.volumen + 0.05), arrowdown: () => m.ponerVolumen(datos.volumen - 0.05),
    }),
  }[e.key.toLowerCase()];
  if (!f || (e.repeat && !e.key.startsWith('Arrow'))) return;
  e.preventDefault(); f();
});

// ============ Ayuda e instalación ============
let instalable = null;
const instalada = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); instalable = e; $('#instalar').hidden = false; });
addEventListener('appinstalled', () => { instalable = null; $('#instalar').hidden = true; avisar('Vaivén ya está instalada'); });
$('#instalar').addEventListener('click', async () => { if (!instalable) return; instalable.prompt(); await instalable.userChoice; instalable = null; $('#instalar').hidden = true; });

async function ayuda() {
  const uso = await navigator.storage?.estimate?.().catch(() => null);
  const peso = propias.reduce((a, r) => a + (ficha(r)?.peso || 0), 0);
  const iphone = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  ventana('Ayuda',
    !movil.matches && [
      el('h3', {}, 'Teclas'),
      el('dl', { clase: 'teclas' }, TECLAS.map(([k, t]) => el('div', {}, el('dt', {}, t), el('dd', {}, k)))),
      el('label', { clase: 'casilla' }, el('input', { type: 'checkbox', checked: datos.atajos, onchange: (e) => { datos.atajos = e.target.checked; guardar(); } }), 'Usar estas teclas'),
    ],
    movil.matches && [el('h3', {}, 'Gestos'), el('p', {}, 'Toca la portada para pausar. Deslízala hacia un lado para cambiar de canción.')],
    el('h3', {}, 'De dónde sale la música'),
    el('p', {}, 'Los videos se ven con el reproductor oficial de YouTube, con sus anuncios si los tiene. Si un video no se deja ver fuera de YouTube, Vaivén intenta reproducir solo su sonido.'),
    el('p', {}, 'También puedes pegar en el buscador el enlace de un video o de una lista de YouTube.'),
    (yt.enEsteEquipo || yt.completa()) && el('p', {}, 'Con la búsqueda completa puedes elegir Solo portada: salen primero los audios oficiales, que muestran la portada fija en lugar del videoclip.'),
    el('p', {}, 'Al usarlo aceptas las ', fuera('https://www.youtube.com/t/terms', 'Condiciones de YouTube'), ' y la ', fuera('https://policies.google.com/privacy', 'Política de privacidad de Google'), '.'),
    el('p', {}, el('a', { href: 'privacidad.html' }, 'Privacidad de Vaivén')),
    yt.enEsteEquipo && el('div', { clase: 'acciones' }, botonVentana(datos.claveYt ? 'Cambiar la clave de búsqueda' : 'Activar búsqueda completa', 'segundo', activarBusqueda)),
    el('p', {}, 'Las canciones de artistas independientes vienen de Audius. Todo se escucha por internet y no se guarda en tu dispositivo.'),
    el('p', {}, fuera('https://audius.co/legal/privacy-policy', 'Privacidad de Audius'), ' · ', fuera('https://audius.co/documents/ApiTerms.pdf', 'Condiciones de Audius')),
    el('h3', {}, 'Tus archivos'),
    el('p', {}, `Se guardan solo en este dispositivo y no se envían a ningún lugar. Si borras los datos del navegador, también se borran.${peso ? ` Ahora ocupan ${peso > 1e9 ? `${(peso / 1e9).toFixed(1).replace('.', ',')} GB` : `${Math.max(1, Math.round(peso / 1e6))} MB`}${uso?.quota ? ` de ${Math.round(uso.quota / 1e9)} GB disponibles` : ''}.` : ''}`),
    !instalada && iphone && [el('h3', {}, 'Instalar en iPhone'), el('p', {}, 'En Safari, abre el menú Compartir y elige Añadir a pantalla de inicio.')],
    pie(botonVentana('Cerrar', 'principal', () => cerrar())));
}
$('#ayuda').addEventListener('click', ayuda);

// ============ Inicio ============
addEventListener('online', () => { if (explorar.estado === 'error') traer(); if (datos.cola.length && !ficha(m.actual())) m.recuperar().catch(() => {}); });

// YouTube pide que se acepte la política de privacidad antes de usar la página publicada.
const POLITICA = '2026-12-27-3';
function pedirPermiso() {
  if (yt.enEsteEquipo || datos.acepto === POLITICA) return;
  const respuesta = ventana('Escucha con Vaivén',
    el('p', {}, 'La música viene de YouTube y de Audius. No hay que crear una cuenta.'),
    el('p', {}, 'Al entrar aceptas la ', el('a', { href: 'privacidad.html' }, 'política de privacidad'), ' de Vaivén y las ', fuera('https://www.youtube.com/t/terms', 'Condiciones de YouTube'), '.'),
    pie(botonVentana('Aceptar y entrar', 'principal', () => { datos.acepto = POLITICA; guardar(true); cerrar(); })),
  );
  $('#dialogo .principal').focus();
  respuesta.then(() => setTimeout(pedirPermiso, 80)); // si se cierra sin aceptar, vuelve a salir
}

async function empezar() {
  pedirPermiso();
  pintarVolumen(); pintarBotones(); leerRuta();
  const guardada = datos.cola.length > 0;
  await cargarPropias().catch(() => avisar('Este navegador no permite guardar archivos. Puede ser una ventana privada.'));
  if (ruta.vista === 'musica') pintarLista();
  const tendencias = traer();
  if (guardada) {
    await m.recuperar().catch(() => { pintarCancion(); });
  } else {
    await tendencias;
    // Primera visita: deja lista la canción más escuchada, sin que suene sola.
    if (!datos.cola.length && explorar.refs.length && !explorar.texto) m.agregarACola(explorar.refs.filter((r) => ficha(r).portada && ficha(r).duracion > 60 && ficha(r).duracion < 600).slice(0, 25));
  }
  pintarCancion();
  const vistas = [...datos.favoritas.slice(0, 8), ...datos.listas.flatMap((l) => l.canciones.slice(0, 4))];
  Promise.all([completar(vistas), ...vistas.map(completarVideo)]).then(() => { if (ruta.vista === 'musica') pintarLista(); }).catch(() => {});
}
empezar();

if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
if (['localhost', '127.0.0.1'].includes(location.hostname)) window.vaiven = { datos, motor: m, escena, ficha, propias };
