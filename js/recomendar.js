// Recomendaciones de YouTube para el siguiente video, según el tipo de música, la vibra,
// el género y el autor del video que se acaba de buscar. Usa las recomendaciones que ya
// trae el detalle de Invidious y, si son pocas, completa con una búsqueda por sus rasgos.
import { detalle, INVIDIOUS } from './invidious.js';

const norm = (s) => String(s || '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
const limpio = (s) => norm(s).replace(/[^a-z0-9]+/g, ' ').trim();
const compacto = (s) => limpio(s).replaceAll(' ', '');
const ID = /^[\w-]{11}$/;

const TIPOS = {
  slowed: ['slowed', 'slow'],
  reverb: ['reverb', 'reverbed'],
  sped: ['sped up', 'spedup', 'speed up', 'speedup'],
  nightcore: ['nightcore', 'daycore'],
  remix: ['remix', 'rmx', 'mashup', 'medley'],
  acoustic: ['acoustic', 'acustico', 'acustica', 'unplugged'],
  instrumental: ['instrumental', 'karaoke', 'backing track'],
  cover: ['cover'],
  live: ['live', 'en vivo', 'concierto', 'concert', 'session'],
  extended: ['extended'],
  eightd: ['8d', '8d audio'],
  bass: ['bass boosted', 'bassboosted', 'bass boost'],
  piano: ['piano'],
};
const GENEROS = {
  reggaeton: ['reggaeton', 'regueton', 'perreo', 'dembow', 'urbano', 'urbana', 'trap latino', 'latin', 'latino', 'latinmusic', 'spanish', 'espanol', 'latinpop', 'musica latina', 'latin hit'],
  tropical: ['cumbia', 'salsa', 'merengue', 'bachata', 'vallenato', 'tropical', 'cuarteto'],
  pop: ['pop', 'popmusic', 'teenpop', 'synthpop'],
  rock: ['rock', 'rockmusic', 'metal', 'punk', 'indie', 'alternative', 'alternativo', 'grunge'],
  hiphop: ['hip hop', 'hiphop', 'rap', 'trap', 'drill'],
  electronica: ['electronic', 'electronica', 'edm', 'house', 'techno', 'dubstep', 'trance', 'drum and bass', 'dnb', 'synthwave', 'phonk', 'electro'],
  rnb: ['r b', 'rnb', 'soul', 'funk', 'disco'],
  jazz: ['jazz', 'blues', 'swing', 'bossa'],
  clasica: ['classical', 'clasica', 'opera', 'orchestral', 'orquesta'],
  regional: ['corrido', 'corridos', 'ranchera', 'norteno', 'banda', 'mariachi', 'grupero', 'regional mexicano'],
  lofi: ['lofi', 'lo fi', 'chill', 'chillout', 'ambient', 'ambiental', 'relax'],
  reggae: ['reggae', 'dancehall', 'ska'],
  country: ['country', 'folk', 'bluegrass'],
  kpop: ['kpop', 'k pop', 'korean', 'coreano', 'coreana', 'korea'],
};
const ARTISTAS = {
  reggaeton: ['j balvin', 'farruko', 'bad bunny', 'daddy yankee', 'don omar', 'nicky jam', 'maluma', 'ozuna', 'anuel aa', 'karol g', 'feid', 'rauw alejandro', 'jhayco', 'sech', 'nengo flow', 'blessd', 'manuel turizo', 'wisin', 'yandel', 'tito el bambino', 'arcangel', 'de la ghetto', 'plan b', 'becky g', 'natti natasha', 'ricky martin', 'enrique iglesias', 'luis fonsi', 'shakira', 'carlos vives', 'pedro capo', 'anitta', '6ix9ine', 'rkm', 'ken y', 'alexis y fido', 'zion y lennox', 'tito rojas', 'mora', 'jowell y randy', 'cauty'],
  tropical: ['marc anthony', 'juan luis guerra', 'romeo santos', 'prince royce', 'frank reyes', 'grupo niche', 'orquesta guayacan', 'el gran combo'],
  pop: ['rick astley', 'wham', 'michael jackson', 'madonna', 'a-ha', 'tears for fears', 'ed sheeran', 'camila cabello', 'ariana grande', 'mariah carey', 'justin bieber', 'coldplay', 'avicii', 'kygo', 'martin garrix', 'chainsmokers', 'dua lipa', 'george michael', 'elton john', 'prince', 'taylor swift', 'bruno mars', 'adele', 'beyonce', 'rihanna', 'katy perry', 'lady gaga', 'the weeknd', 'backstreet boys', 'nsync', 'britney spears', 'christina aguilera', 'nelly furtado'],
  rock: ['queen', 'the beatles', 'nirvana', 'metallica', 'linkin park', 'green day', 'foo fighters', 'guns n roses', 'ac dc', 'led zeppelin', 'pink floyd', 'bon jovi', 'u2', 'radiohead', 'arctic monkeys', 'coldplay', 'oasis', 'red hot chili peppers'],
  hiphop: ['eminem', 'drake', 'kanye west', 'kendrick lamar', '50 cent', 'snoop dogg', 'tupac', 'notorious big', 'cardi b', 'travis scott', 'post malone', '6ix9ine', 'daddy yankee', 'bad bunny', 'nicki minaj'],
  electronica: ['avicii', 'kygo', 'martin garrix', 'chainsmokers', 'daft punk', 'calvin harris', 'david guetta', 'tiesto', 'marshmello', 'alan walker', 'skrillex', 'deadmau5', 'zedd'],
  regional: ['peso pluma', 'natanael cano', 'juan gabriel', 'vicente fernandez', 'jose jose', 'los tucanes', 'la arrolladora', 'banda ms', 'christian nodal', 'grupo firme'],
  clasica: ['mozart', 'beethoven', 'bach', 'chopin', 'vivaldi', 'debussy'],
  jazz: ['frank sinatra', 'miles davis', 'louis armstrong', 'ella fitzgerald', 'bill evans', 'dave brubeck'],
  country: ['johnny cash', 'dolly parton', 'willie nelson', 'taylor swift', 'luke combs', 'morgan wallen'],
  kpop: ['psy', 'bts', 'blackpink', 'twice', 'stray kids', 'newjeans', 'seventeen', 'jung kook', 'jimin', 'rose', 'lisa', 'jennie', 'jisoo', 'exo', 'girls generation', 'super junior', 'bigbang', '2ne1', 'txt', 'tomorrow x together', 'enhypen', 'ive', 'aespa', 'le sserafim', 'itzy', 'nct', 'monsta x', 'got7'],
};
const VIBRAS = {
  calmada: ['slowed', 'reverb', 'reverbed', 'lofi', 'lo fi', 'chill', 'relax', 'relajante', 'sleep', 'dormir', 'sueno', 'dreamy', 'soft', 'suave', 'acoustic', 'acustico', 'piano', 'lluvia', 'rain', 'night', 'noche', 'atardecer', 'sunset', 'sad', 'triste', 'melancolico', 'nostalgia', 'nostalgic', 'aesthetic', 'ambient', 'ethereal', 'calm', 'calma', 'tranquilo', 'tranquila', 'peaceful', 'spa', 'meditation', 'meditacion'],
  energica: ['sped', 'speed', 'nightcore', 'remix', 'party', 'fiesta', 'bailar', 'dance', 'perreo', 'gym', 'workout', 'cardio', 'turbo', 'bass', 'edm', 'hard', 'intense', 'rapido', 'fast', 'hype', 'lit', 'club', 'turreo', 'rkt', 'dembow', 'reggaeton', 'regueton', 'cumbia', 'salsa', 'merengue', 'punk', 'metal'],
  romantica: ['love', 'amor', 'romantico', 'romantic', 'heart', 'corazon', 'balada', 'te amo', 'boda', 'wedding', 'kiss', 'beso'],
  retro: ['80s', '70s', '90s', '60s', 'y2k', 'classic', 'clasico', 'retro', 'old school', 'oldies', 'vintage', 'throwback', 'hits', 'nostalgia', 'nostalgic'],
  viral: ['tiktok', 'viral', 'trend', 'trending', 'edit', 'edits', 'shorts', 'reels', 'phonk', 'sigma'],
  verano: ['summer', 'verano', 'playa', 'beach', 'sol', 'sun', 'vacation', 'vacaciones'],
  epica: ['epic', 'epica', 'cinematic', 'cinematografico', 'trailer', 'battle', 'orchestral'],
  divertida: ['funny', 'humor', 'comedy', 'comedia', 'meme', 'momos'],
};
const FRASES = ['official video', 'music video', 'videoclip oficial', 'video oficial', 'lyric video', 'lyrics', 'letra', 'letras', 'audio', 'hd', 'hq', '4k', 'remaster', 'remastered', 'sub', 'subtitulada', 'subtitulado', 'traduccion', 'visualizer', 'video', 'official', 'oficial', 'videoclip', 'clip', 'versión', 'version'];

const todas = (dicc) => Object.entries(dicc).flatMap(([k, l]) => l.map((a) => [k, limpio(a), compacto(a)]));
const ARTISTAS_ALIAS = Object.entries(ARTISTAS).flatMap(([, l]) => l.map((a) => [a, limpio(a), compacto(a)]));
const ALIAS = { tipos: todas(TIPOS), generos: todas(GENEROS), vibras: todas(VIBRAS), artistas: ARTISTAS_ALIAS };
const COMPACTOS = Object.fromEntries(Object.entries(ALIAS).map(([k, lista]) => [k, lista.filter(([, , c]) => c.length > 4).sort((a, b) => b[2].length - a[2].length)]));
const GENERO_DE_ARTISTA = new Map();
for (const [g, lista] of Object.entries(ARTISTAS)) for (const a of lista) {
  const s = GENERO_DE_ARTISTA.get(a) || new Set();
  s.add(g); GENERO_DE_ARTISTA.set(a, s);
}

function palabrasEn(texto, alias) {
  const l = ` ${limpio(texto)} `; const out = new Set();
  for (const [k, a] of alias) if (a && l.includes(` ${a} `)) out.add(k);
  return out;
}
function compactoEn(claves, alias) {
  const out = new Set();
  for (const clave of claves) {
    let t = compacto(clave);
    if (!t) continue;
    for (const [k, , c] of alias) if (t.includes(c)) { out.add(k); t = t.replaceAll(c, ' '); }
  }
  return out;
}
const unir = (...ss) => new Set(ss.flatMap((s) => [...s]));

const SOBRAN = new Set([
  ...FRASES.flatMap((x) => limpio(x).split(' ')),
  ...Object.values(TIPOS).flat().flatMap((x) => limpio(x).split(' ')),
  ...Object.values(GENEROS).flat().flatMap((x) => limpio(x).split(' ')),
  ...Object.values(VIBRAS).flat().flatMap((x) => limpio(x).split(' ')),
  ...Object.values(ARTISTAS).flat().flatMap((x) => limpio(x).split(' ')),
  'de', 'la', 'el', 'los', 'las', 'y', 'and', 'the', 'a', 'en', 'con', 'del', 'por', 'para', 'un', 'una', 'al', 'ft', 'feat', 'featuring', 'of', 'to', 'in', 'my', 'me', 'se', 'que', 'su', 'lo', 'le',
]);

export function rasgos(v) {
  const titulo = v.titulo || v.title || '';
  const autor = v.autor || v.author || '';
  const genero = v.genero || v.genre || '';
  const claves = (v.keywords || []).map(String);
  const clavesSimples = claves.filter((c) => !/\s/.test(c.trim()));
  const texto = `${titulo} ${autor} ${genero}`;
  const textoConClaves = `${texto} ${claves.join(' ')}`;
  const tipos = unir(
    palabrasEn(`${texto} ${clavesSimples.join(' ')}`, ALIAS.tipos),
    compactoEn(clavesSimples, COMPACTOS.tipos),
  );
  if (!palabrasEn(texto, ALIAS.tipos).has('live')) tipos.delete('live');
  const generos = unir(palabrasEn(textoConClaves, ALIAS.generos), compactoEn(claves, COMPACTOS.generos));
  const vibras = unir(palabrasEn(textoConClaves, ALIAS.vibras), compactoEn(claves, COMPACTOS.vibras));
  const artistas = unir(palabrasEn(textoConClaves, ALIAS.artistas), compactoEn(claves, COMPACTOS.artistas));
  for (const a of artistas) for (const g of GENERO_DE_ARTISTA.get(a) || []) generos.add(g);
  const core = new Set(limpio(titulo).split(' ').filter((p) => (p.length > 1 || /\d/.test(p)) && !SOBRAN.has(p)));
  return { tipos, generos, vibras, artistas, autor: limpio(autor), core, dur: +(v.lengthSeconds || v.duracion || 0) };
}

const vistas = (t) => {
  const m = /([\d.,]+)\s*([KM])?/i.exec(t || '');
  if (!m) return 0;
  const n = parseFloat(m[1].replace(',', '.'));
  return n * ({ K: 1e3, M: 1e6 }[m[2]?.toUpperCase()] || 1);
};
const inter = (a, b) => [...a].filter((x) => b.has(x));

export function puntuar(sem, c, i, total) {
  const f = rasgos(c);
  let p = 0; let semantica = false; let misma = false;
  const notas = [];
  if (sem.tipos.size) {
    const o = inter(sem.tipos, f.tipos).length;
    p += 6 * o / sem.tipos.size;
    if (o) { semantica = true; notas.push(`tipo:${inter(sem.tipos, f.tipos).join('+')}`); }
    p -= [...f.tipos].filter((x) => !sem.tipos.has(x)).length;
  } else p -= f.tipos.size;
  if (sem.generos.size) {
    const o = inter(sem.generos, f.generos).length;
    if (o) { p += 5 * o / sem.generos.size; semantica = true; notas.push(`genero:${inter(sem.generos, f.generos).join('+')}`); }
  }
  if (sem.vibras.size) {
    const o = inter(sem.vibras, f.vibras).length;
    if (o) { p += 4 * o / sem.vibras.size; semantica = true; notas.push(`vibra:${inter(sem.vibras, f.vibras).join('+')}`); }
  }
  if (sem.artistas.size) {
    const o = inter(sem.artistas, f.artistas).length;
    if (o) { p += 7 * o / sem.artistas.size; semantica = true; notas.push(`autor:${inter(sem.artistas, f.artistas).join('+')}`); }
  }
  if (sem.autor && f.autor && sem.autor === f.autor) { p += 4; semantica = true; notas.push('canal'); }
  if (sem.core.size) {
    const o = inter(sem.core, f.core).length;
    if (o) {
      const r = o / sem.core.size;
      misma = r >= 0.75;
      p += (misma ? 1 : 4) * r;
      if (misma) p -= 2;
      semantica = true; notas.push(`${misma ? 'misma' : 'titulo'}:${inter(sem.core, f.core).join('+')}`);
    }
  }
  const v = vistas(c.viewCountText); if (v) p += Math.min(1, Math.log10(v + 1) / 10) * 0.8;
  p += (1 - i / Math.max(1, total)) * 0.8;
  if (f.dur && sem.dur) {
    if (f.dur < 45) return { p: -Infinity, notas: ['corta'], f, semantica, misma };
    if (sem.dur < 900 && f.dur > Math.max(720, sem.dur * 2.2)) p -= 5;
  }
  return { p, notas, f, semantica, misma };
}

export function ordenar(sem, recomendados) {
  return recomendados.map((c, i) => ({ c, ...puntuar(sem, c, i, recomendados.length) }))
    .filter((x) => x.semantica && Number.isFinite(x.p) && (sem.dur >= 900 || !x.f.dur || x.f.dur <= 1200))
    .sort((a, b) => b.p - a.p);
}

export function consulta(sem, autorCrudo) {
  const partes = [];
  if (sem.artistas.size) partes.push(...[...sem.artistas].slice(0, 2));
  else {
    const a = (autorCrudo || sem.autor || '').replace(/\b(vevo|official|oficial|topic|tema|music)\b/gi, ' ').trim();
    if (a) partes.push(a);
    partes.push(...[...sem.core].slice(0, 3));
  }
  partes.push(...[...sem.tipos].slice(0, 2));
  if (sem.generos.size) partes.push([...sem.generos][0]);
  else if (sem.vibras.size) partes.push([...sem.vibras][0]);
  return [...new Set(partes.map((x) => limpio(x)).filter(Boolean))].join(' ');
}

const sirve = (c) => ID.test(c?.videoId || '') && +c.lengthSeconds > 0 && !c.liveNow && !c.isUpcoming;
const recuerdos = new Map(); // id -> { lista, expira }
const RECUERDO_MS = 10 * 60e3;

export async function recomendar(id) {
  const guardado = recuerdos.get(id);
  if (guardado && guardado.expira > Date.now()) return guardado.lista;
  const d = await detalle(id);
  const semilla = rasgos(d);
  const vistos = new Set([id]);
  const base = [];
  for (const c of d.recommendedVideos || []) if (sirve(c) && !vistos.has(c.videoId)) { vistos.add(c.videoId); base.push(c); }
  let orden = ordenar(semilla, base);
  let buenas = orden.filter((x) => !x.misma);
  if (buenas.length < 6) {
    const q = consulta(semilla, d.author);
    if (q) {
      try {
        const r = await fetch(`${INVIDIOUS}/api/v1/search?${new URLSearchParams({ q, type: 'video' })}`, {
          headers: { accept: 'application/json' }, signal: AbortSignal.timeout(8000),
        });
        if (r.ok) {
          const extra = await r.json();
          if (Array.isArray(extra)) {
            for (const c of extra) if (sirve(c) && !vistos.has(c.videoId)) { vistos.add(c.videoId); base.push(c); }
            orden = ordenar(semilla, base);
            buenas = orden.filter((x) => !x.misma);
          }
        }
      } catch { /* si la búsqueda no responde, se queda con las recomendaciones del video */ }
    }
  }
  const elegidos = buenas.length ? buenas : orden;
  const lista = [];
  const ya = new Set([id]);
  for (const x of elegidos) {
    const vid = x.c.videoId;
    if (ya.has(vid)) continue;
    ya.add(vid);
    lista.push({
      id: vid,
      titulo: String(x.c.title || '').trim(),
      artista: String(x.c.author || 'YouTube').trim(),
      duracion: Math.max(0, Math.round(+x.c.lengthSeconds || 0)),
      puntos: x.p,
      notas: x.notas,
    });
    if (lista.length >= 12) break;
  }
  if (lista.length) {
    recuerdos.set(id, { lista, expira: Date.now() + RECUERDO_MS });
    if (recuerdos.size > 40) recuerdos.delete(recuerdos.keys().next().value);
  }
  return lista;
}
