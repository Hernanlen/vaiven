// Saca una paleta de la portada. Trabaja en OKLCH para que todo sea legible y nada chille.

function aOklab(r, g, b) {
  const l = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const R = l(r), G = l(g), B = l(b);
  const L = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const M = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const S = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [
    0.2104542553 * L + 0.793617785 * M - 0.0040720468 * S,
    1.9779984951 * L - 2.428592205 * M + 0.4505937099 * S,
    0.0259040371 * L + 0.7827717662 * M - 0.808675766 * S,
  ];
}

const TRAMOS = 24;
const lienzo = document.createElement('canvas');
lienzo.width = lienzo.height = 40;
const cx = lienzo.getContext('2d', { willReadFrequently: true });

export function paletaDe(imagen) {
  cx.clearRect(0, 0, 40, 40);
  cx.drawImage(imagen, 0, 0, 40, 40);
  const px = cx.getImageData(0, 0, 40, 40).data;
  const t = Array.from({ length: TRAMOS }, () => ({ p: 0, a: 0, b: 0, c: 0 }));
  let croma = 0;
  for (let i = 0; i < px.length; i += 4) {
    const [L, a, b] = aOklab(px[i], px[i + 1], px[i + 2]);
    const c = Math.hypot(a, b);
    croma += c;
    if (c < 0.025 || L < 0.16 || L > 0.97) continue;
    const h = (Math.atan2(b, a) / (2 * Math.PI) + 1) % 1;
    const k = t[Math.floor(h * TRAMOS) % TRAMOS];
    const p = c * (0.35 + L);
    k.p += p; k.a += a * p; k.b += b * p; k.c += c * p;
  }
  croma /= 1600;
  const orden = t.map((k, i) => ({ ...k, i })).filter((k) => k.p > 0).sort((x, y) => y.p - x.p);
  if (!orden.length || croma < 0.012) return componer(70, 0.008, 70, 0.02);
  const tono = (k) => (Math.atan2(k.b, k.a) * 180 / Math.PI + 360) % 360;
  const uno = orden[0];
  const lejos = (k) => { const d = Math.abs(k.i - uno.i); return Math.min(d, TRAMOS - d) >= 3; };
  const dos = orden.find((k) => lejos(k) && k.p > uno.p * 0.12) || uno;
  return componer(tono(uno), uno.c / uno.p, tono(dos), dos.c / dos.p);
}

function componer(h1, c1, h2, c2) {
  const lim = (v, a, b) => Math.min(b, Math.max(a, v));
  const n = (v, d = 3) => +v.toFixed(d);
  const H = n(h1, 1), base = lim(c1 * 0.55, 0.006, 0.07);
  const A = n(h2, 1), viva = lim(c2, 0.02, 0.135);
  return {
    fondo: `oklch(0.2 ${n(base * 0.8)} ${H})`,
    panel: `oklch(0.268 ${n(base)} ${H})`,
    alto: `oklch(0.345 ${n(base * 1.1)} ${H})`,
    linea: `oklch(0.44 ${n(base * 1.1)} ${H})`,
    tinta: `oklch(0.972 ${n(Math.min(base * 0.25, 0.014))} ${H})`,
    suave: `oklch(0.83 ${n(Math.min(base * 0.7, 0.045))} ${H})`,
    viva: `oklch(0.845 ${n(viva)} ${A})`,
    sobre: `oklch(0.2 ${n(Math.min(viva, 0.05))} ${A})`,
  };
}

// Un color OKLCH pasado a sRGB 0-1, para dárselo al efecto.
export function aRgb(css) {
  const [L, C, H] = css.match(/[\d.]+/g).map(Number);
  const a = C * Math.cos(H * Math.PI / 180), b = C * Math.sin(H * Math.PI / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const g = (v) => { v = Math.min(1, Math.max(0, v)); return v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055; };
  return [
    g(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    g(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    g(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

// Franjas con los colores de una imagen, fila por fila. Es el fondo que acompaña a los videos.
export function franjasDe(imagen, vertical = false, lado = 320) {
  cx.clearRect(0, 0, 40, 40);
  cx.drawImage(imagen, 0, 0, 40, 40);
  const px = cx.getImageData(0, 0, 40, 40).data;
  const c = document.createElement('canvas'); c.width = c.height = lado;
  const g = c.getContext('2d');
  if (vertical) { g.translate(lado, 0); g.rotate(Math.PI / 2); }
  // Muchas miniaturas traen bordes negros: se buscan los límites de la imagen de verdad.
  const luz = (x, y) => { const i = (y * 40 + x) * 4; return px[i] + px[i + 1] + px[i + 2]; };
  const llena = (n, porFila) => { let s = 0; for (let k = 0; k < 40; k++) s += porFila ? luz(k, n) : luz(n, k); return s / 40 > 40; };
  const limites = (porFila) => { let a = 0, b = 39; while (a < 14 && !llena(a, porFila)) a++; while (b > 25 && !llena(b, porFila)) b--; return [a, b - a]; };
  const [fy, fh] = limites(true), [kx, kw] = limites(false);
  const tono = (f0, k0) => { const f = Math.round(fy + f0 / 39 * fh), k = Math.round(kx + k0 / 39 * kw); const i = (f * 40 + k) * 4; return `rgb(${px[i]} ${px[i + 1]} ${px[i + 2]})`; };
  for (let y = 0, n = 1; y < lado; n++) {
    const alto = lado * (0.012 + 0.055 * ((n * 0.618034) % 1));
    const f = Math.min(39, Math.floor((y + alto / 2) / lado * 40)); const d = g.createLinearGradient(0, 0, lado, 0);
    d.addColorStop(0, tono(f, 3)); d.addColorStop(0.5, tono(f, 12 + (n * 7) % 16)); d.addColorStop(1, tono(f, 36));
    g.fillStyle = d; g.fillRect(0, y, lado, alto + 1);
    y += alto;
  }
  return c;
}

// Portada para canciones que no traen una: franjas de color tejidas a partir del título.
export function portadaTejida(texto, lado = 480) {
  let s = 2166136261;
  for (const c of texto) s = Math.imul(s ^ c.codePointAt(0), 16777619);
  const azar = () => { s = Math.imul(s ^ (s >>> 15), 2246822507); s = Math.imul(s ^ (s >>> 13), 3266489909); return ((s ^= s >>> 16) >>> 0) / 4294967296; };
  const c = document.createElement('canvas');
  c.width = c.height = lado;
  const g = c.getContext('2d');
  const h = azar() * 360;
  const tonos = [h, h + 28, h + 165, h + 195];
  g.fillStyle = `oklch(0.42 0.08 ${h})`;
  g.fillRect(0, 0, lado, lado);
  for (let y = 0; y < lado;) {
    const alto = 3 + azar() ** 2 * lado * 0.13;
    const t = tonos[Math.floor(azar() * 4)];
    const l = 0.32 + azar() * 0.5;
    const d = g.createLinearGradient(0, 0, lado, 0);
    d.addColorStop(0, `oklch(${l} 0.09 ${t})`);
    d.addColorStop(0.3 + azar() * 0.4, `oklch(${Math.min(0.88, l + 0.12)} 0.1 ${t + 14})`);
    d.addColorStop(1, `oklch(${l * 0.86} 0.08 ${t - 10})`);
    g.fillStyle = d;
    g.fillRect(0, y, lado, alto + 1);
    y += alto;
  }
  return c;
}
