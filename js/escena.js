// La escena: la portada se estira como una tela hasta los bordes y el sonido viaja por ella.
// Cada fila de la tela es una banda de frecuencia (graves abajo, agudos arriba) y la distancia
// a la portada es tiempo: lo que se ve lejos es lo que sonó hace un instante.

const PASOS = 256;   // memoria: algo más de 4 segundos a 60 pasos por segundo
const BANDAS = 48;

// Las ondas se calculan en los vértices de una malla (barato) y el fragmento solo colorea.
const VERTICES = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform vec3 uCaja;      // centro x, centro y, medio lado (px)
uniform vec3 uPuntero;   // x, y, fuerza
uniform float uEje, uCabeza, uTiempo, uSuelto;
uniform sampler2D uHist;
in vec2 p;
out vec4 vTela;          // fila de la portada, distancia al centro, energía, soltura
out vec2 vLuz;           // posición transversal, luz de los pliegues

float espejo(float y){ float m = mod(y + 1., 4.); return m < 2. ? m - 1. : 3. - m; }
vec2 memoria(float edad, float banda){
  return textureLod(uHist, vec2((uCabeza - edad) / ${PASOS}., clamp(banda, .01, .99)), 0.).rg;
}
void main(){
  vec2 q = p * uRes - uCaja.xy;
  vec2 pt = uPuntero.xy - uCaja.xy;
  if (uEje > .5) { q = q.yx; pt = pt.yx; }
  q /= uCaja.z; pt /= uCaja.z;

  float lejos = max(abs(q.x) - 1., 0.);
  float dentro = max(abs(q.x) - .9, 0.);
  float edad = dentro * 40. + 6.;
  float suelta = 1. - exp(-dentro * 1.7);

  // Ondulación de toda la tela: el vaivén que sale de los graves.
  float vaiven = (memoria(edad, .1).g - .5) * 2.;
  float fila = q.y - vaiven * suelta * .42 * uSuelto;

  // Cada banda empuja sus propias filas. Varias lecturas, para que la onda sea líquida.
  float banda = .5 - .5 * clamp(espejo(fila), -1., 1.);
  if (uEje > .5) banda = 1. - abs(espejo(fila));
  float s0 = memoria(edad - 5., banda).r, s1 = memoria(edad - 1.7, banda).r;
  float s2 = memoria(edad + 1.7, banda).r, s3 = memoria(edad + 5., banda).r;
  float e = (s0 + 2. * s1 + 2. * s2 + s3) / 6.;
  float cambio = (s0 + s1 - s2 - s3) * .5;
  fila += suelta * uSuelto * (e * .15 * sin(fila * 7. + uTiempo * .35) + cambio * .2);

  // El puntero aparta la tela.
  vec2 dp = vec2(q.x - pt.x, fila - pt.y);
  float cerca = exp(-dot(dp, dp) * 5.) * uPuntero.z * uSuelto * smoothstep(0., .5, lejos + .05);
  fila -= dp.y * cerca * .62;

  float pliegue = sin((fila + vaiven * .3) * 5. + lejos * 1.7 - uTiempo * .22);
  vTela = vec4(fila, q.x, e, suelta);
  vLuz = vec2(q.y, 1. - suelta * .1 * (pliegue * .5 + .5));
  gl_Position = vec4(p.x * 2. - 1., 1. - p.y * 2., 0., 1.);
}`;

const FRAGMENTOS = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform vec3 uFondo;
uniform float uEje, uMezcla, uHayA;
uniform vec2 uPie;       // dónde empieza y dónde termina de oscurecerse
uniform sampler2D uA, uB;
in vec4 vTela;
in vec2 vLuz;
out vec4 salida;
void main(){
  float fila = vTela.x;
  float ax = abs(vTela.y);
  float lejos = max(ax - 1., 0.);
  float e = vTela.z, suelta = vTela.w;

  // La portada se repite en espejo por encima y por debajo.
  float m0 = mod(fila + 1., 4.);
  float y = m0 < 2. ? m0 - 1. : 3. - m0;
  float fuera = max(abs(fila) - 1., 0.);

  // A lo largo, la tela muestra el borde de la portada muy estirado.
  float l7 = lejos * .7;
  float hacia = l7 / (1. + l7) * .19 + e * suelta * .03;
  float x = lejos > 0. ? sign(vTela.y) * (1. - hacia) : vTela.y;
  float lod = min(lejos * 1.2, .9) + min(fuera * 7., 3.4);
  vec2 uv = vec2(x, y) * .5 + .5;
  if (uEje > .5) uv = uv.yx;
  vec3 col = textureLod(uB, uv, lod).rgb;

  // Al cambiar de canción, la nueva portada sale del centro hacia los bordes.
  if (uHayA > .5 && uMezcla < 1.) {
    float corte = uMezcla * 4.2 - (ax * .75 + abs(vLuz.x) * .25);
    col = mix(textureLod(uA, uv, lod).rgb, col, smoothstep(0., .85, corte));
  }

  // Luz: las filas que suenan se encienden; lejos y fuera de la franja se apagan.
  col *= (1. + (e * .5 - .06) * suelta) * vLuz.y;
  col = mix(vec3(dot(col, vec3(.299, .587, .114))), col, 1. + e * suelta * .18);
  float l4 = lejos * .4;
  col = mix(col, uFondo, l4 / (1. + l4) * .62);
  float f2 = fuera * 2.2;
  col = mix(col, uFondo, min(fuera * 20., 1.) * .52 + f2 / (1. + f2) * .4);

  // Pie más oscuro para que el título siempre se lea.
  float alto = 1. - gl_FragCoord.y / uRes.y;
  col = mix(col, uFondo, smoothstep(uPie.x, uPie.y, alto) * .88 + smoothstep(uPie.y, 1., alto) * .08);
  salida = vec4(col, 1.);
}`;
const COLUMNAS = 112, FILAS = 72;

export function crearEscena(canvas, portada, { oido, sonando }) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
  if (!gl) return null;

  let u; let texA; let texB; let texH; let hayB = false; let hayA = false;
  const hist = new Uint8Array(PASOS * BANDAS * 2);
  const columna = new Uint8Array(BANDAS * 2);

  const compilar = (tipo, src) => {
    const s = gl.createShader(tipo); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  function nuevaTextura() {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([40, 40, 40, 255]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    return t;
  }
  function montar() {
    const prog = gl.createProgram();
    gl.attachShader(prog, compilar(gl.VERTEX_SHADER, VERTICES));
    gl.attachShader(prog, compilar(gl.FRAGMENT_SHADER, FRAGMENTOS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    const puntos = new Float32Array((COLUMNAS + 1) * (FILAS + 1) * 2); const caras = new Uint16Array(COLUMNAS * FILAS * 6);
    let n = 0; let k = 0;
    for (let y = 0; y <= FILAS; y++) for (let x = 0; x <= COLUMNAS; x++) { puntos[n++] = x / COLUMNAS; puntos[n++] = y / FILAS; }
    for (let y = 0; y < FILAS; y++) for (let x = 0; x < COLUMNAS; x++) {
      const a = y * (COLUMNAS + 1) + x; const b = a + COLUMNAS + 1;
      caras.set([a, b, a + 1, a + 1, b, b + 1], k); k += 6;
    }
    gl.bufferData(gl.ARRAY_BUFFER, puntos, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, caras, gl.STATIC_DRAW);
    const p = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    u = {};
    for (const n of ['uRes', 'uCaja', 'uFondo', 'uPuntero', 'uSuelto', 'uEje', 'uMezcla', 'uCabeza', 'uTiempo', 'uHayA', 'uPie', 'uA', 'uB', 'uHist']) u[n] = gl.getUniformLocation(prog, n);
    gl.uniform1i(u.uA, 0); gl.uniform1i(u.uB, 1); gl.uniform1i(u.uHist, 2);
    texA = nuevaTextura(); texB = nuevaTextura();
    texH = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texH);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    for (let i = 1; i < hist.length; i += 2) hist[i] = 128;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, PASOS, BANDAS, 0, gl.RG, gl.UNSIGNED_BYTE, hist);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }
  montar();

  // ---------- Estado visual ----------
  const quieto = matchMedia('(prefers-reduced-motion: reduce)');
  let caja = null; let puesta = false; let cajaMeta = { x: 0, y: 0, r: 100 }; let eje = 0; let pie = [0.5, 0.8]; let dpr = 1;
  let fondo = [0.1, 0.1, 0.1]; let fondoMeta = [0.1, 0.1, 0.1];
  let mezcla = 1; let ultima = null;
  let cabeza = 0; let resto = 0; let tiempo = 0; let antes = 0; let tope = 0.35;
  const nivel = new Float32Array(BANDAS); let graves = 0; let fase = 0; let amplitud = 0;
  const puntero = { x: -9999, y: -9999, fx: -9999, fy: -9999, f: 0, meta: 0 };
  let arrastre = 0; let arrastreV = 0; let arrastrando = false; let arrastreMeta = 0;
  let calidad = 1; let valla = null; let hechos = 0; let saltados = 0;
  let espectro; let cortes; let marco = 0; let quietud = 0; let viva = true;

  function medir() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(devicePixelRatio || 1, 1.5) * calidad;
    const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
    despertar();
  }

  function escuchar(dt) {
    const an = oido(); const activo = sonando() && an;
    if (activo) {
      if (!espectro) {
        espectro = new Uint8Array(an.frequencyBinCount);
        const hz = an.context.sampleRate / an.fftSize;
        cortes = Array.from({ length: BANDAS + 1 }, (_, i) => Math.max(1, Math.round(45 * (11000 / 45) ** (i / BANDAS) / hz)));
      }
      an.getByteFrequencyData(espectro);
      let mayor = 0;
      for (let b = 0; b < BANDAS; b++) {
        let a = cortes[b]; const z = Math.max(a + 1, cortes[b + 1]); let s = 0; const n = z - a;
        for (; a < z; a++) s += espectro[a];
        // Los agudos tienen menos energía: se compensan para que toda la tela responda.
        const v = (s / n / 255) * (0.82 + 0.55 * (b / BANDAS));
        mayor = Math.max(mayor, v);
        const meta = Math.max(0, v / tope - 0.32) * 1.35;
        nivel[b] += (Math.min(1, meta) - nivel[b]) * (1 - Math.exp(-dt * (meta > nivel[b] ? 26 : 9)));
      }
      tope += (Math.max(0.3, mayor) - tope) * (mayor > tope ? 0.2 : 0.004);
      let g = 0; for (let b = 0; b < 9; b++) g += nivel[b]; g /= 9;
      graves += (g - graves) * (1 - Math.exp(-dt * (g > graves ? 24 : 5)));
    } else {
      for (let b = 0; b < BANDAS; b++) nivel[b] *= Math.exp(-dt * 5);
      graves *= Math.exp(-dt * 3);
    }
    // El vaivén: respira despacio en reposo y se agranda con los graves.
    const meta = activo ? 0.16 + graves * 0.84 : 0.2;
    amplitud += (meta - amplitud) * Math.min(1, dt * (activo ? 6 : 1.2));
    fase += dt * (activo ? 1.9 + graves * 3.2 : 0.9);
  }

  function anotar() {
    const vaiven = Math.sin(fase) * amplitud * 0.8 + Math.sin(fase * 0.43 + 1.3) * amplitud * 0.2;
    // En vertical, el arrastre también dobla la tela.
    const doblez = eje ? arrastre / Math.max(1, cajaMeta.r) * 1.1 : 0;
    const g = Math.round(128 + Math.max(-1, Math.min(1, vaiven - doblez)) * 127);
    for (let b = 0; b < BANDAS; b++) { columna[b * 2] = nivel[b] * 255; columna[b * 2 + 1] = g; }
    gl.texSubImage2D(gl.TEXTURE_2D, 0, cabeza % PASOS, 0, 1, BANDAS, gl.RG, gl.UNSIGNED_BYTE, columna);
    cabeza++;
  }

  function dibujar(ahora) {
    marco = 0;
    if (!viva || document.hidden || gl.isContextLost()) return;
    const calma = !sonando() && !arrastrando && mezcla >= 1 && Math.abs(arrastre) < 0.3 && puntero.f < 0.01 && caja && Math.abs(caja.r - cajaMeta.r) < 0.5;
    // Si la tarjeta gráfica no ha terminado el cuadro anterior, no se le pide otro.
    if (valla) {
      if (gl.clientWaitSync(valla, 0, 0) === gl.TIMEOUT_EXPIRED) { saltados++; pedir(); return; }
      gl.deleteSync(valla); valla = null;
    }
    // Y si le cuesta seguir el ritmo, se baja la resolución de la tela (la portada no cambia).
    if (++hechos >= 50) {
      if (saltados > 12 && calidad > 0.4) { calidad *= 0.75; medir(); }
      hechos = 0; saltados = 0;
    }
    // En reposo basta con la mitad de cuadros.
    if (calma && ahora - antes < 30) { pedir(); return; }
    const dt = Math.min(0.1, (ahora - antes) / 1000 || 0.016);
    antes = ahora; tiempo += dt;

    escuchar(dt);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, texH);
    resto += dt * 60;
    while (resto >= 1) { anotar(); resto--; }

    if (mezcla < 1) mezcla = Math.min(1, mezcla + dt / (quieto.matches ? 0.3 : 1.15));
    caja ||= { ...cajaMeta };
    for (const n of ['x', 'y', 'r']) caja[n] += (cajaMeta[n] - caja[n]) * (quieto.matches ? 1 : Math.min(1, dt * 9));
    for (let i = 0; i < 3; i++) fondo[i] += (fondoMeta[i] - fondo[i]) * Math.min(1, dt * 4);
    puntero.f += (puntero.meta - puntero.f) * Math.min(1, dt * 6);
    puntero.x += (puntero.fx - puntero.x) * Math.min(1, dt * 14);
    puntero.y += (puntero.fy - puntero.y) * Math.min(1, dt * 14);
    if (arrastrando) { const v = arrastreMeta - arrastre; arrastre += v * Math.min(1, dt * 26); arrastreV = v * 14; } else {
      arrastreV += (-190 * arrastre - 22 * arrastreV) * dt; arrastre += arrastreV * dt;
    }

    const latido = quieto.matches ? 0 : graves * 0.028;
    const k = mezcla < 1 ? 1 - Math.pow(1 - mezcla, 3) : 1;
    gl.uniform2f(u.uRes, canvas.width, canvas.height);
    gl.uniform3f(u.uCaja, (caja.x + arrastre) * dpr, caja.y * dpr, caja.r * dpr * (1 + latido));
    gl.uniform3fv(u.uFondo, fondo);
    gl.uniform3f(u.uPuntero, puntero.x * dpr, puntero.y * dpr, puntero.f);
    gl.uniform1f(u.uSuelto, quieto.matches ? 0 : 1);
    gl.uniform1f(u.uEje, eje);
    gl.uniform1f(u.uMezcla, k);
    gl.uniform1f(u.uCabeza, cabeza - 0.5 + (quieto.matches ? 0 : resto));
    gl.uniform1f(u.uTiempo, quieto.matches ? 0 : tiempo);
    gl.uniform1f(u.uHayA, hayA ? 1 : 0);
    gl.uniform2fv(u.uPie, pie);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texA);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texB);
    gl.drawElements(gl.TRIANGLES, COLUMNAS * FILAS * 6, gl.UNSIGNED_SHORT, 0);
    valla = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
    portada.style.transform = `translate3d(${caja.x + arrastre - 256}px, ${caja.y - 256}px, 0) scale(${caja.r * (1 + latido) / 256})`;

    // Con movimiento reducido y sin música no hace falta seguir dibujando.
    quietud = calma && quieto.matches ? quietud + 1 : 0;
    if (quietud < 40) pedir();
  }
  const pedir = () => { marco ||= requestAnimationFrame(dibujar); };
  const despertar = () => { quietud = 0; pedir(); };

  function subir(tex, img) {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  }

  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => { valla = null; montar(); hayA = false; if (ultima) subir(texB, ultima); medir(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { antes = performance.now(); despertar(); } });
  quieto.addEventListener('change', despertar);

  return {
    medir,
    despertar,
    colocar(c) { const v = c.vertical ? 1 : 0; cajaMeta = { x: c.x, y: c.y, r: c.r }; if (v !== eje || !puesta) caja = null; puesta = true; eje = v; pie = c.pie; despertar(); },
    fondo(rgb) { fondoMeta = rgb; if (!hayB) fondo = [...rgb]; despertar(); },
    portada(img) {
      if (hayB) { if (mezcla > 0.45 || !hayA) { [texA, texB] = [texB, texA]; } hayA = true; }
      subir(texB, img); ultima = img; hayB = true; mezcla = hayA ? 0 : 1;
      despertar();
    },
    mejorar(img) { subir(texB, img); ultima = img; despertar(); },
    apuntar(x, y, dentro) {
      if (dentro && puntero.meta === 0 && puntero.f < 0.05) { puntero.x = x; puntero.y = y; }
      if (dentro) { puntero.fx = x; puntero.fy = y; }
      puntero.meta = dentro ? 1 : 0; despertar();
    },
    arrastrar(dx) { arrastrando = true; arrastreMeta = dx; despertar(); },
    soltar(impulso = 0) { arrastrando = false; arrastreV = quieto.matches ? 0 : impulso; if (quieto.matches) arrastre = 0; despertar(); },
    activar(si) { viva = si; if (si) { antes = performance.now(); despertar(); } },
    medidas: () => ({ calidad, ancho: canvas.width, graves, amplitud, tope, energia: nivel.reduce((a, b) => a + b, 0) / BANDAS }),
  };
}
