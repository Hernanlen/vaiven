// Lee título, artista, álbum y portada de MP3 (ID3), M4A, FLAC, OGG y WAV con ID3.
// Todo se hace en el dispositivo, sin librerías.

const latin = new TextDecoder('windows-1252');
const utf8 = new TextDecoder('utf-8');
const ascii = (b, i, n) => { let s = ''; for (let k = 0; k < n; k++) s += String.fromCharCode(b[i + k]); return s; };
const u32 = (b, i) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
const u32le = (b, i) => ((b[i + 3] << 24) | (b[i + 2] << 16) | (b[i + 1] << 8) | b[i]) >>> 0;
const u24 = (b, i) => (b[i] << 16) | (b[i + 1] << 8) | b[i + 2];
const sinc = (b, i) => (b[i] << 21) | (b[i + 1] << 14) | (b[i + 2] << 7) | b[i + 3];
const trozo = async (f, a, b) => new Uint8Array(await f.slice(a, Math.min(b, f.size)).arrayBuffer());

function tipoDeImagen(b) {
  if (b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg';
  if (b[0] === 0x89 && b[1] === 0x50) return 'image/png';
  if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') return 'image/webp';
  if (ascii(b, 0, 3) === 'GIF') return 'image/gif';
  return null;
}
function imagen(b) {
  if (!b || b.length < 16) return null;
  const type = tipoDeImagen(b);
  return type ? new Blob([b], { type }) : null;
}

// ---------- ID3v2 ----------
function texto(cod, b) {
  if (cod === 1 || cod === 2) {
    let le = cod === 1; let i = 0;
    if (b[0] === 0xff && b[1] === 0xfe) { le = true; i = 2; } else if (b[0] === 0xfe && b[1] === 0xff) { le = false; i = 2; }
    return new TextDecoder(le ? 'utf-16le' : 'utf-16be').decode(b.subarray(i));
  }
  if (cod === 3) return utf8.decode(b);
  // Muchos programas escriben UTF-8 y lo marcan como Latin-1.
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return latin.decode(b); }
}
function finDeTexto(cod, b, i) {
  if (cod === 1 || cod === 2) { while (i + 1 < b.length && (b[i] || b[i + 1])) i += 2; return [i, i + 2]; }
  while (i < b.length && b[i]) i++;
  return [i, i + 1];
}
function sinRelleno(b) {
  const s = new Uint8Array(b.length); let n = 0;
  for (let i = 0; i < b.length; i++) { s[n++] = b[i]; if (b[i] === 0xff && b[i + 1] === 0) i++; }
  return s.subarray(0, n);
}
const primero = (s) => s.split('\0').map((x) => x.trim()).filter(Boolean).join(', ');

export function leerId3(b) {
  const r = {};
  if (ascii(b, 0, 3) !== 'ID3') return r;
  const v = b[3]; const banderas = b[5];
  let d = b.subarray(10, 10 + sinc(b, 6));
  if (banderas & 0x80 && v < 4) d = sinRelleno(d);
  let i = 0;
  if (banderas & 0x40 && v > 2) i = v === 4 ? sinc(d, 0) : u32(d, 0) + 4;
  const corto = v === 2; const cab = corto ? 6 : 10;
  while (i + cab <= d.length && d[i]) {
    const id = ascii(d, i, corto ? 3 : 4);
    const n = corto ? u24(d, i + 3) : v === 4 ? sinc(d, i + 4) : u32(d, i + 4);
    const marcas = corto ? 0 : d[i + 9];
    let c = d.subarray(i + cab, i + cab + n);
    i += cab + n;
    if (!n || c.length < n) break;
    if (v === 4 && marcas & 1) c = c.subarray(4);
    if (v === 4 && (marcas & 2 || banderas & 0x80)) c = sinRelleno(c);
    const t = () => primero(texto(c[0], c.subarray(1)));
    if (id === 'TIT2' || id === 'TT2') r.titulo = t();
    else if (id === 'TPE1' || id === 'TP1') r.artista = t();
    else if (id === 'TALB' || id === 'TAL') r.album = t();
    else if ((id === 'APIC' || id === 'PIC') && (!r.portada || r.tipo !== 3)) {
      let j;
      if (corto) j = 4; else { j = 1; while (j < c.length && c[j]) j++; j++; }
      const tipo = c[j++];
      const [, sig] = finDeTexto(c[0], c, j);
      const img = imagen(c.subarray(sig));
      if (img) { r.portada = img; r.tipo = tipo; }
    }
  }
  delete r.tipo;
  return r;
}

function leerId3v1(b) {
  if (b.length < 128 || ascii(b, 0, 3) !== 'TAG') return {};
  const t = (a, n) => primero(texto(0, b.subarray(a, a + n)));
  return { titulo: t(3, 30), artista: t(33, 30), album: t(63, 30) };
}

// ---------- Comentarios Vorbis (FLAC y OGG) ----------
function imagenFlac(b) {
  let i = 4; i += 4 + u32(b, i); i += 4 + u32(b, i); i += 16;
  const n = u32(b, i);
  return imagen(b.subarray(i + 4, i + 4 + n));
}
function leerVorbis(b, i) {
  const r = {}; const artistas = [];
  i += 4 + u32le(b, i);
  let n = u32le(b, i); i += 4;
  while (n-- > 0 && i + 4 <= b.length) {
    const largo = u32le(b, i); i += 4;
    const linea = b.subarray(i, i + largo); i += largo;
    const igual = linea.indexOf(61);
    if (igual < 1) continue;
    const k = ascii(linea, 0, igual).toUpperCase();
    const v = utf8.decode(linea.subarray(igual + 1)).trim();
    if (k === 'TITLE') r.titulo ||= v;
    else if (k === 'ARTIST') artistas.push(v);
    else if (k === 'ALBUM') r.album ||= v;
    else if (k === 'METADATA_BLOCK_PICTURE' && !r.portada) {
      try { r.portada = imagenFlac(Uint8Array.from(atob(v), (c) => c.charCodeAt(0))); } catch { /* portada dañada */ }
    }
  }
  if (artistas.length) r.artista = artistas.join(', ');
  return r;
}
async function leerFlac(f, inicio = 0) {
  let i = inicio + 4; const r = {};
  for (let k = 0; k < 64; k++) {
    const c = await trozo(f, i, i + 4);
    if (c.length < 4) break;
    const n = u24(c, 1); const tipo = c[0] & 0x7f;
    if (tipo === 4) Object.assign(r, { ...leerVorbis(await trozo(f, i + 4, i + 4 + n), 0), ...(r.portada && { portada: r.portada }) });
    if (tipo === 6 && !r.portada) { const p = imagenFlac(await trozo(f, i + 4, i + 4 + n)); if (p) r.portada = p; }
    i += 4 + n;
    if (c[0] & 0x80) break;
  }
  return r;
}
async function leerOgg(f) {
  // Une las páginas del segundo paquete, que es donde van los comentarios.
  const b = await trozo(f, 0, 8 * 1024 * 1024);
  let i = 0; let paquete = 0; const partes = [];
  while (i + 27 < b.length && ascii(b, i, 4) === 'OggS') {
    const segs = b[i + 26]; let p = i + 27 + segs;
    for (let s = 0; s < segs; s++) {
      const n = b[i + 27 + s];
      if (paquete === 1) partes.push(b.subarray(p, p + n));
      p += n;
      if (n < 255) { paquete++; if (paquete > 1) break; }
    }
    if (paquete > 1) break;
    i = p;
  }
  const total = partes.reduce((a, x) => a + x.length, 0);
  const c = new Uint8Array(total); let o = 0;
  for (const x of partes) { c.set(x, o); o += x.length; }
  if (ascii(c, 0, 8) === 'OpusTags') return leerVorbis(c, 8);
  if (ascii(c, 1, 6) === 'vorbis') return leerVorbis(c, 7);
  return {};
}

// ---------- M4A / MP4 ----------
async function leerMp4(f) {
  const buscar = async (a, z, nombre) => {
    while (a + 8 <= z) {
      const c = await trozo(f, a, a + 16);
      if (c.length < 8) return null;
      let n = u32(c, 0); let cab = 8;
      if (n === 1) { n = u32(c, 8) * 2 ** 32 + u32(c, 12); cab = 16; } else if (n === 0) n = z - a;
      if (n < cab) return null;
      if (ascii(c, 4, 4) === nombre) return [a + cab, a + n];
      a += n;
    }
    return null;
  };
  let caja = [0, f.size];
  for (const nombre of ['moov', 'udta', 'meta', 'ilst']) {
    caja = await buscar(caja[0], caja[1], nombre);
    if (!caja) return {};
    if (nombre === 'meta') caja[0] += 4;
  }
  const b = await trozo(f, caja[0], Math.min(caja[1], caja[0] + 24 * 1024 * 1024));
  const r = {}; let i = 0;
  while (i + 24 <= b.length) {
    const n = u32(b, i); const id = ascii(b, i + 4, 4);
    if (n < 8) break;
    const v = b.subarray(i + 24, i + n);
    if (id === '\xa9nam') r.titulo = utf8.decode(v).trim();
    else if (id === '\xa9ART') r.artista = utf8.decode(v).trim();
    else if (id === '\xa9alb') r.album = utf8.decode(v).trim();
    else if (id === 'covr' && !r.portada) r.portada = imagen(b.subarray(i + 24, i + 8 + u32(b, i + 8)));
    i += n;
  }
  return r;
}

async function leerWav(f) {
  let i = 12;
  for (let k = 0; k < 64 && i + 8 < f.size; k++) {
    const c = await trozo(f, i, i + 8);
    const n = u32le(c, 4);
    if (ascii(c, 0, 4).toLowerCase() === 'id3 ') return leerId3(await trozo(f, i + 8, i + 8 + n));
    i += 8 + n + (n & 1);
  }
  return {};
}

export function desdeNombre(nombre) {
  const base = nombre.replace(/\.[^.]+$/, '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  const m = base.match(/^(?:\d{1,3}[\s.-]+)?(.+?)\s+[-–—]\s+(.+)$/);
  if (m) return { artista: m[1].trim(), titulo: m[2].trim() };
  return { titulo: base.replace(/^\d{1,3}[\s.-]+(?=\D)/, '') || base || 'Canción sin nombre' };
}

export async function leerEtiquetas(f) {
  let r = {};
  try {
    const c = await trozo(f, 0, 16);
    const id = ascii(c, 0, 4);
    if (id.startsWith('ID3')) {
      const fin = 10 + sinc(c, 6);
      r = leerId3(await trozo(f, 0, fin));
      if (ascii(await trozo(f, fin, fin + 4), 0, 4) === 'fLaC') r = { ...r, ...(await leerFlac(f, fin)) };
    } else if (id === 'fLaC') r = await leerFlac(f);
    else if (id === 'OggS') r = await leerOgg(f);
    else if (ascii(c, 4, 4) === 'ftyp') r = await leerMp4(f);
    else if (id === 'RIFF') r = await leerWav(f);
    if (!r.titulo) r = { ...leerId3v1(await trozo(f, Math.max(0, f.size - 128), f.size)), ...r };
  } catch { /* etiquetas dañadas: se usa el nombre del archivo */ }
  const n = desdeNombre(f.name || '');
  return {
    titulo: r.titulo || n.titulo,
    artista: r.artista || (r.titulo ? '' : n.artista) || '',
    album: r.album || '',
    portada: r.portada || null,
  };
}
