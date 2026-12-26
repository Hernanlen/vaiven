// Busca en YouTube con la clave guardada en Vercel (YOUTUBE_API_KEY). La clave nunca llega al navegador.
// - Sin texto: dice si la búsqueda está activa.
// - Con texto: hasta 30 videos de música, con su duración y si son oficiales. Sin los que tienen restricción de edad.
// La misma búsqueda se guarda un día en la red de Vercel, para no gastar otra de las 100 diarias.
const API = 'https://www.googleapis.com/youtube/v3/';

const responder = (cuerpo, estado = 200, guardar = 'no-store') => new Response(JSON.stringify(cuerpo), {
  status: estado, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': guardar },
});

async function pedir(ruta, params, clave) {
  const r = await fetch(`${API}${ruta}?${new URLSearchParams({ ...params, key: clave })}`, { signal: AbortSignal.timeout(8000) });
  const j = await r.json().catch(() => ({}));
  if (r.ok) return j;
  const motivos = [j.error?.errors?.[0]?.reason, ...(j.error?.details || []).map((d) => d.reason)].join(' ');
  throw Object.assign(new Error('YouTube'), { tipo: r.status === 429 || /quota|rateLimit/i.test(motivos) ? 'limite' : r.status >= 500 ? 'sin-respuesta' : 'clave' });
}

// Solo para esta página: así otras webs no gastan las búsquedas.
function esDeAqui(request, url) {
  const sitio = request.headers.get('sec-fetch-site');
  if (sitio) return sitio === 'same-origin';
  try { return new URL(request.headers.get('referer')).host === (request.headers.get('host') || url.host); } catch { return false; }
}

export async function GET(request) {
  const url = new URL(request.url, 'https://vaiven.local');
  const clave = process.env.YOUTUBE_API_KEY;
  const q = (url.searchParams.get('q') || '').trim();
  if (!q) return responder({ activa: !!clave });
  if (!esDeAqui(request, url)) return responder({ error: 'no-permitido' }, 403);
  if (!clave) return responder({ error: 'clave' }, 503);
  if (q.length > 150) return responder({ error: 'texto-largo' }, 400);
  try {
    const j = await pedir('search', { part: 'snippet', type: 'video', videoEmbeddable: 'true', videoCategoryId: '10', maxResults: '30', q }, clave);
    let videos = (j.items || []).filter((x) => x.id?.videoId).map(({ id, snippet: s }) => ({ id: id.videoId, titulo: s.title, canal: s.channelTitle, detalle: s.description || '' }));
    const d = videos.length ? await pedir('videos', { part: 'contentDetails,status', id: videos.map((x) => x.id).join(',') }, clave).catch(() => null) : { items: [] };
    if (d) {
      const datos = new Map((d.items || []).map((x) => [x.id, x]));
      videos = videos.filter((x) => { const y = datos.get(x.id); return y && y.status?.embeddable !== false && !y.contentDetails?.contentRating?.ytRating; })
        .map((x) => { const c = datos.get(x.id).contentDetails; return { ...x, dura: c?.duration || '', oficial: !!c?.licensedContent }; });
    }
    return responder({ videos }, 200, `public, max-age=0, s-maxage=${d ? 86400 : 60}`);
  } catch (e) {
    const tipo = e.tipo || 'sin-respuesta';
    return responder({ error: tipo }, { limite: 429, clave: 503 }[tipo] || 502);
  }
}
