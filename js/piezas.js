// Piezas pequeñas de interfaz: elementos, menús, ventanas y avisos.
// Los textos de otras personas (títulos, artistas) entran siempre como texto, nunca como HTML.

export const $ = (s, r = document) => r.querySelector(s);

export function el(etiqueta, props = {}, ...hijos) {
  const e = document.createElement(etiqueta);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(e.dataset, v);
    else if (k in e && k !== 'list' && typeof v !== 'string') e[k] = v;
    else e.setAttribute(k === 'clase' ? 'class' : k, v === true ? '' : v);
  }
  e.append(...hijos.flat().filter((h) => h !== null && h !== undefined && h !== false));
  return e;
}

export function icono(nombre) {
  const NS = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('class', 'ico'); s.setAttribute('aria-hidden', 'true');
  const u = document.createElementNS(NS, 'use');
  u.setAttribute('href', `#i-${nombre}`);
  s.append(u);
  return s;
}
export const ponerIcono = (boton, nombre) => $('use', boton).setAttribute('href', `#i-${nombre}`);

export function reloj(s) {
  s = Math.max(0, Math.floor(s || 0));
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`;
}
export const cuantas = (n) => (n === 0 ? 'Sin canciones' : n === 1 ? '1 canción' : `${n} canciones`);

// ---------- Avisos ----------
export function avisar(texto, accion) {
  const caja = $('#avisos');
  while (caja.children.length > 1) caja.firstChild.remove();
  const quitar = () => { a.classList.add('fuera'); setTimeout(() => a.remove(), 260); };
  const a = el('div', { clase: 'aviso fuera' }, el('span', {}, texto),
    accion && el('button', { type: 'button', onclick: () => { accion.hacer(); quitar(); } }, accion.texto));
  caja.append(a);
  a.getBoundingClientRect();
  a.classList.remove('fuera');
  let t = setTimeout(quitar, accion ? 7000 : 4200);
  a.addEventListener('pointerenter', () => clearTimeout(t));
  a.addEventListener('pointerleave', () => { t = setTimeout(quitar, 2500); });
}

// ---------- Menú ----------
let origen = null;
export function abrirMenu(boton, entradas) {
  const m = $('#menu');
  if (m.matches(':popover-open') && origen === boton) { m.hidePopover(); return; }
  origen = boton;
  m.replaceChildren(...entradas.filter(Boolean).map((x) => (x.enlace
    ? el('a', { role: 'menuitem', href: x.enlace, target: '_blank', rel: 'noopener', tabindex: '-1', onclick: () => m.hidePopover() }, x.texto)
    : el('button', { type: 'button', role: 'menuitem', tabindex: '-1', onclick: () => { m.hidePopover(); x.hacer(); } }, x.texto))));
  m.showPopover();
  const r = boton.getBoundingClientRect(); const w = m.offsetWidth, h = m.offsetHeight;
  const abajo = r.bottom + h + 12 < innerHeight;
  const y = abajo ? r.bottom + 4 : Math.max(8, Math.min(r.top - h - 4, innerHeight - h - 8));
  const x = Math.max(8, Math.min(r.right - w, innerWidth - w - 8));
  m.style.left = `${x}px`; m.style.top = `${y}px`;
  m.style.setProperty('--ox', `${r.left + r.width / 2 - x}px`);
  m.style.setProperty('--oy', abajo ? '0px' : '100%');
  m.firstElementChild?.focus({ preventScroll: true });
}
$('#menu').addEventListener('keydown', (e) => {
  const l = [...e.currentTarget.children]; const i = l.indexOf(document.activeElement);
  const a = { ArrowDown: (i + 1) % l.length, ArrowUp: (i - 1 + l.length) % l.length, Home: 0, End: l.length - 1 }[e.key];
  if (a !== undefined) { e.preventDefault(); l[a].focus(); }
  if (e.key === 'Tab') { e.preventDefault(); e.currentTarget.hidePopover(); }
});
$('#menu').addEventListener('toggle', (e) => {
  if (e.newState === 'closed' && (document.activeElement === document.body || e.currentTarget.contains(document.activeElement))) origen?.isConnected && origen.focus({ preventScroll: true });
});

// ---------- Ventanas ----------
const v = $('#dialogo');
let resolver = null;
export const cerrar = (r = null) => { const f = resolver; resolver = null; v.close(); f?.(r); };
v.addEventListener('close', () => { const f = resolver; resolver = null; f?.(null); });
v.addEventListener('pointerdown', (e) => { if (e.target === v) { const r = v.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) cerrar(); } });

export function ventana(titulo, ...contenido) {
  if (v.open) cerrar();
  v.replaceChildren(el('h2', { id: 'dialogo-titulo' }, titulo), ...contenido.flat().filter(Boolean));
  v.showModal();
  return new Promise((ok) => { resolver = ok; });
}
export const pie = (...b) => el('div', { clase: 'pie' }, b);
export const botonVentana = (texto, clase, hacer) => el('button', { type: 'button', clase, onclick: hacer }, texto);

export function confirmar(titulo, texto, aceptar) {
  return ventana(titulo, el('p', {}, texto), pie(
    botonVentana('Cancelar', 'segundo', () => cerrar(false)),
    botonVentana(aceptar, 'principal', () => cerrar(true)),
  ));
}
export function pedirNombre(titulo, valor, aceptar) {
  const entrada = el('input', { type: 'text', maxlength: '60', required: true, autocomplete: 'off', autofocus: true });
  entrada.value = valor;
  const p = ventana(titulo, el('form', {
    onsubmit: (e) => { e.preventDefault(); const t = entrada.value.trim(); if (t) cerrar(t); else entrada.focus(); },
  }, el('label', { clase: 'campo' }, el('span', {}, 'Nombre de la lista'), entrada), pie(
    botonVentana('Cancelar', 'segundo', () => cerrar()),
    el('button', { type: 'submit', clase: 'principal' }, aceptar),
  )));
  entrada.focus(); entrada.select();
  return p;
}
