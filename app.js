'use strict';

/* =========================================================
   Configuración
   ========================================================= */
const PREGUNTAS_POR_RONDA = 10;
const POR_LECCION = 5;
const DIA = 24 * 60 * 60 * 1000;
// Repetición espaciada tipo Leitner: días hasta volver a mostrar según la caja.
const INTERVALOS = [0, 1, 3, 7, 16, 35];
const REINTENTO_ERROR = 10 * 60 * 1000; // una fallada vuelve en la ronda siguiente
const CLAVE = 'estudio-mi.v1';
const LETRAS = ['A', 'B', 'C', 'D', 'E', 'F'];
const METAS = [10, 20, 30, 50];
const PUNTOS_ACIERTO = 10;
const PUNTOS_COMBO = 5;      // extra desde la 3.ª correcta seguida
const APROBAR_SALTO = 0.8;   // prueba para saltar: 8 de 10

/* =========================================================
   Progreso guardado en el celular
   ========================================================= */
function cargarProgreso() {
  const base = {
    q: {}, hist: {}, dias: {}, reportes: [], instalarOculto: false,
    meta: 20, sonido: true, puntos: 0, lecciones: {}, tarjetas: {}, mejorRacha: 0
  };
  try {
    const p = JSON.parse(localStorage.getItem(CLAVE));
    if (p && p.q) {
      const r = Object.assign(base, p);
      // Migración: claves de día antiguas "2026-12-1" → "2026-12-01".
      const dias = {};
      for (const [k, v] of Object.entries(r.dias || {})) {
        const [a, m, d] = k.split('-').map(Number);
        dias[claveDia(new Date(a, m - 1, d))] = Object.assign({ n: 0, ok: 0, pts: 0, temas: {} }, v);
      }
      r.dias = dias;
      return r;
    }
  } catch (e) { /* datos corruptos: se parte de cero */ }
  return base;
}
function claveDia(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function hoyClave() { return claveDia(new Date()); }
function diaDesdeClave(k) { const [a, m, d] = k.split('-').map(Number); return new Date(a, m - 1, d); }
function sumarDias(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }

let progreso = cargarProgreso();
function guardar() {
  try { localStorage.setItem(CLAVE, JSON.stringify(progreso)); } catch (e) { /* sin espacio */ }
}

/* =========================================================
   Contenido
   ========================================================= */
let indice = null;
const temas = {};

async function cargarIndice() {
  const r = await fetch('content/index.json', { cache: 'no-cache' });
  indice = await r.json();
}
async function cargarTema(id) {
  if (temas[id]) return temas[id];
  const meta = metaTema(id);
  const r = await fetch(meta.archivo);
  const t = await r.json();
  t.preguntas.forEach(p => { p.tipo = 'opcion'; p.temaId = t.id; });
  (t.ejercicios || []).forEach(e => { e.temaId = t.id; });
  (t.tarjetas || []).forEach(c => { c.temaId = t.id; });
  t.items = t.preguntas.concat(t.ejercicios || []);
  temas[id] = t;
  return t;
}
async function cargarTodos() { await Promise.all(todosLosTemas().map(t => cargarTema(t.id))); }
function todosLosTemas() { return indice.especialidades.flatMap(e => e.temas); }
function metaTema(id) { return todosLosTemas().find(t => t.id === id); }
function espDeTema(id) { return indice.especialidades.find(e => e.temas.some(t => t.id === id)); }
function espPorId(id) { return indice.especialidades.find(e => e.id === id); }
async function cargarEsp(espId) { const e = espPorId(espId); await Promise.all(e.temas.map(t => cargarTema(t.id))); return e.temas.map(t => temas[t.id]); }
function totalItems(meta) { return meta.nPreguntas + (meta.nEjercicios || 0); }

/* =========================================================
   Utilidades
   ========================================================= */
const app = document.getElementById('app');

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function txt(s) { return esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>'); }
function expl(s) { return txt(String(s || '').replace(/^\s*(in)?correcta\s*[.:,–-]\s*/i, '')); }
function plural(n, uno, varios) { return n + ' ' + (n === 1 ? uno : varios); }
function mezclar(a, rnd = Math.random) {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}
// Azar con semilla: el orden de las lecciones de un tema es siempre el mismo.
function azarConSemilla(texto) {
  let h = 2166136261;
  for (const c of texto) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}
function fuenteDe(tema, ref) {
  return (tema.fuentes || []).find(f => f.id === ref) || (tema.fuentes || [])[0] || {};
}
function nombreFuente(f) { return [f.sociedad, f.guia, f.anio].filter(Boolean).join(' · '); }
function fuenteCorta(f) { return [f.sociedad, f.anio].filter(Boolean).join(' '); }
function ir(hash) { if (location.hash === hash) render(); else location.hash = hash; }
function arriba() { window.scrollTo(0, 0); }
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];
const MESES_LARGO = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS_CORTO = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
function fechaCorta(d) { return d.getDate() + ' ' + MESES[d.getMonth()]; }
function textoItem(it) {
  return it.enunciado || it.afirmacion || it.texto || it.instruccion || '';
}

// Link que abre la guía y salta a la frase citada (fragmento de texto).
function enlaceProfundo(f, fuente) {
  const base = (f && f.enlace) || fuente.url || '';
  if (!base || !f || !f.cita || /\.pdf($|[#?])/i.test(base) || /#page=/i.test(base)) return base;
  // Solo los espacios normales separan palabras: los espacios finos o duros
  // (entre número y unidad) se conservan para que calcen con la página.
  const palabras = f.cita.replace(/[ \t\r\n]+/g, ' ').trim().split(' ');
  const cod = s => encodeURIComponent(s).replace(/-/g, '%2D');
  const directiva = palabras.length > 10
    ? 'text=' + cod(palabras.slice(0, 5).join(' ')) + ',' + cod(palabras.slice(-4).join(' '))
    : 'text=' + cod(palabras.join(' '));
  const [u, hash] = base.split('#');
  return u + '#' + (hash || '') + ':~:' + directiva;
}

/* =========================================================
   Sonido y celebración
   ========================================================= */
let audio = null;
function tono(notas, tipo = 'sine', vol = 0.12) {
  if (!progreso.sonido) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    let t = audio.currentTime;
    for (const [frec, dur] of notas) {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = tipo; o.frequency.value = frec;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(audio.destination);
      o.start(t); o.stop(t + dur + 0.02);
      t += dur * 0.8;
    }
  } catch (e) { /* sin audio */ }
}
const sonidoBien = () => tono([[880, 0.12], [1318.5, 0.22]]);
const sonidoMal = () => { tono([[220, 0.25]], 'triangle', 0.15); if (navigator.vibrate) navigator.vibrate(40); };
const sonidoMeta = () => tono([[659.3, 0.14], [784, 0.14], [1046.5, 0.14], [1318.5, 0.35]]);

function confeti() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const capa = document.createElement('div');
  capa.className = 'confeti';
  const colores = ['var(--acento)', 'var(--bien)', 'var(--medio)', 'var(--fuego)'];
  for (let i = 0; i < 46; i++) {
    const s = document.createElement('span');
    s.style.setProperty('--x', (Math.random() * 2 - 1) * 46 + 'vw');
    s.style.setProperty('--y', (40 + Math.random() * 55) + 'vh');
    s.style.setProperty('--r', (Math.random() * 720 - 360) + 'deg');
    s.style.setProperty('--d', (0.9 + Math.random() * 0.8) + 's');
    s.style.background = colores[i % colores.length];
    capa.appendChild(s);
  }
  document.body.appendChild(capa);
  setTimeout(() => capa.remove(), 1900);
}

/* =========================================================
   Racha, meta diaria y semana
   ========================================================= */
function diaStats(k) { return progreso.dias[k] || { n: 0, ok: 0, pts: 0, temas: {} }; }
function semanaClave(d) {
  const lunes = sumarDias(d, -((d.getDay() + 6) % 7));
  return claveDia(lunes);
}
// Racha de días con meta cumplida. Un día sin meta por semana se cubre solo (día de gracia).
function calcularRacha() {
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const claves = Object.keys(progreso.dias).sort();
  const primero = claves.length ? diaDesdeClave(claves[0]) : hoy;
  const hoyCumplida = !!diaStats(hoyClave()).cumplida;
  const gracias = new Set();        // semanas con día de gracia usado
  const congelados = [];
  let n = hoyCumplida ? 1 : 0;
  let d = sumarDias(hoy, -1);
  while (d >= primero) {
    const k = claveDia(d);
    if (diaStats(k).cumplida) n++;
    else {
      const sem = semanaClave(d);
      const anterior = diaStats(claveDia(sumarDias(d, -1)));
      if (!gracias.has(sem) && sumarDias(d, -1) >= primero && (anterior.cumplida || n > 0)) {
        gracias.add(sem); congelados.push(k);
      } else break;
    }
    d = sumarDias(d, -1);
  }
  // Si el último tramo terminó en un día de gracia sin días cumplidos antes, no cuenta.
  const graciaEstaSemana = gracias.has(semanaClave(hoy));
  if (n > (progreso.mejorRacha || 0)) { progreso.mejorRacha = n; guardar(); }
  return { n, hoyCumplida, congelados: new Set(congelados), graciaEstaSemana };
}

function resumenSemana() {
  const hoy = new Date();
  const dias = [];
  const porTema = {};
  let n = 0, ok = 0, pts = 0;
  for (let i = 6; i >= 0; i--) {
    const d = sumarDias(hoy, -i);
    const s = diaStats(claveDia(d));
    dias.push({ d, n: s.n });
    n += s.n; ok += s.ok; pts += s.pts || 0;
    for (const [t, [tn, tok]] of Object.entries(s.temas || {})) {
      const a = porTema[t] = porTema[t] || [0, 0];
      a[0] += tn; a[1] += tok;
    }
  }
  const debiles = Object.entries(porTema)
    .filter(([id, [tn]]) => tn >= 3 && metaTema(id))
    .map(([id, [tn, tok]]) => ({ id, n: tn, acierto: tok / tn }))
    .filter(t => t.acierto < 0.85)
    .sort((a, b) => a.acierto - b.acierto)
    .slice(0, 3);
  return { dias, n, ok, pts, debiles };
}

/* =========================================================
   Dominio por tema (nivel 0 a 5) y lecciones
   ========================================================= */
function nivelTema(id) {
  const meta = metaTema(id);
  if (!meta || !meta.ids.length) return { nivel: 0, avance: 0 };
  const suma = meta.ids.reduce((a, q) => a + Math.min((progreso.q[q] || {}).box || 0, 4) / 4, 0);
  const avance = suma / meta.ids.length;
  return { nivel: Math.min(5, Math.floor(avance * 5 + 1e-9)), avance };
}
function nLecciones(n) {
  if (n <= POR_LECCION) return 1;
  const llenas = Math.floor(n / POR_LECCION);
  return n % POR_LECCION >= 3 ? llenas + 1 : llenas;
}
function partirEnLecciones(orden) {
  if (!orden.length) return [];
  const total = nLecciones(orden.length);
  const grupos = [];
  for (let i = 0; i < total; i++) {
    const fin = i === total - 1 ? orden.length : (i + 1) * POR_LECCION;
    grupos.push(orden.slice(i * POR_LECCION, fin));
  }
  return grupos;
}
// Las preguntas estilo prueba van en lecciones aparte, al final del camino,
// para que agregarlas no cambie las lecciones que ya existían. Lo mismo con el
// contenido agregado después a un tema publicado (campo "tanda": 2, 3…): cada
// tanda va en lecciones nuevas al final.
function leccionesDe(t) {
  const sinTanda = t.items.filter(it => !it.tanda);
  const base = sinTanda.filter(it => it.estilo !== 'prueba');
  const prueba = sinTanda.filter(it => it.estilo === 'prueba');
  const grupos = partirEnLecciones(mezclar(base, azarConSemilla(t.id)));
  const inicioPrueba = grupos.length;
  grupos.push(...partirEnLecciones(mezclar(prueba, azarConSemilla(t.id + ':prueba'))));
  const finPrueba = grupos.length;
  const tandas = [...new Set(t.items.filter(it => it.tanda).map(it => it.tanda))].sort((a, b) => a - b);
  for (const n of tandas) {
    grupos.push(...partirEnLecciones(mezclar(t.items.filter(it => it.tanda === n), azarConSemilla(t.id + ':tanda' + n))));
  }
  grupos.inicioPrueba = inicioPrueba;
  grupos.finPrueba = finPrueba;
  return grupos;
}
function totalLecciones(meta) {
  const nPrueba = meta.nPrueba || 0;
  const tandas = meta.tandas || [];
  const nTandas = tandas.reduce((a, n) => a + n, 0);
  return nLecciones(totalItems(meta) - nPrueba - nTandas) + (nPrueba ? nLecciones(nPrueba) : 0)
    + tandas.reduce((a, n) => a + nLecciones(n), 0);
}
function leccionesHechas(id) { return progreso.lecciones[id] || 0; }

/* =========================================================
   Selección de ítems (repetición espaciada)
   ========================================================= */
function noReportados(pool) {
  const reportadas = new Set(progreso.reportes.map(r => r.id));
  return pool.filter(p => !reportadas.has(p.id));
}
function elegirItems(pool, n) {
  const ahora = Date.now();
  const vencidas = [], nuevas = [], futuras = [];
  for (const p of noReportados(pool)) {
    const s = progreso.q[p.id];
    if (!s) nuevas.push(p);
    else if (s.due <= ahora) vencidas.push(p);
    else futuras.push(p);
  }
  vencidas.sort((a, b) => (progreso.q[a.id].box - progreso.q[b.id].box) || (progreso.q[a.id].due - progreso.q[b.id].due));
  futuras.sort((a, b) => progreso.q[a.id].due - progreso.q[b.id].due);
  const elegidas = [];
  const tomar = (lista, max) => { while (lista.length && elegidas.length < n && max-- > 0) elegidas.push(lista.shift()); };
  tomar(vencidas, Math.ceil(n * 0.4));
  tomar(mezclar(nuevas), n);
  tomar(vencidas, n);
  tomar(futuras, n);
  return mezclar(elegidas);
}
function errores() {
  return Object.entries(progreso.q)
    .filter(([, s]) => s.box === 0 && s.mal > 0)
    .sort((a, b) => b[1].last - a[1].last)
    .map(([id]) => id);
}
function dificiles(t) {
  return noReportados(t.items)
    .filter(it => progreso.q[it.id])
    .map(it => { const s = progreso.q[it.id]; return { it, peso: (s.mal + 1) / (s.n + 1) - s.box * 0.05 }; })
    .sort((a, b) => b.peso - a.peso)
    .slice(0, PREGUNTAS_POR_RONDA)
    .map(x => x.it);
}

function registrarRespuesta(it, ok, pts) {
  const ahora = Date.now();
  const s = progreso.q[it.id] || { box: 0, n: 0, ok: 0, mal: 0 };
  s.n++;
  if (ok) {
    s.ok++;
    s.box = Math.min(s.box + 1, INTERVALOS.length - 1);
    s.due = ahora + INTERVALOS[s.box] * DIA;
  } else {
    s.mal++;
    s.box = 0;
    s.due = ahora + REINTENTO_ERROR;
  }
  s.last = ahora;
  progreso.q[it.id] = s;
  const h = progreso.hist[it.temaId] || [];
  h.push(ok ? 1 : 0);
  progreso.hist[it.temaId] = h.slice(-20);

  const k = hoyClave();
  const d = progreso.dias[k] = Object.assign({ n: 0, ok: 0, pts: 0, temas: {} }, progreso.dias[k]);
  d.n++; if (ok) d.ok++;
  d.pts = (d.pts || 0) + pts;
  const tt = d.temas[it.temaId] = d.temas[it.temaId] || [0, 0];
  tt[0]++; if (ok) tt[1]++;
  progreso.puntos = (progreso.puntos || 0) + pts;
  let metaRecien = false;
  if (!d.cumplida && d.n >= progreso.meta) { d.cumplida = true; metaRecien = true; }
  // Se guardan ~14 meses de días.
  const claves = Object.keys(progreso.dias).sort();
  if (claves.length > 430) for (const c of claves.slice(0, claves.length - 430)) delete progreso.dias[c];
  guardar();
  return metaRecien;
}

/* =========================================================
   Sesión de estudio (práctica, lección, errores, salto, repaso)
   ========================================================= */
let ronda = null;

function prepararItem(it) {
  const x = { it, r: null };
  if (it.tipo === 'opcion') x.orden = mezclar(it.alternativas.map((_, i) => i));
  if (it.tipo === 'cifra') x.opciones = mezclar([it.correcta, ...it.distractores]);
  if (it.tipo === 'emparejar') {
    x.izq = mezclar(it.pares.map((_, i) => i));
    x.der = mezclar(it.pares.map((_, i) => i));
    x.hechos = []; x.sel = null; x.fallos = 0; x.flash = null;
  }
  if (it.tipo === 'ordenar') { x.banco = mezclar(it.pasos.map((_, i) => i)); x.puestos = []; }
  return x;
}

async function empezar(modo, temaId, extra) {
  app.innerHTML = '<p class="cargando">Preparando…</p>';
  let items = [];
  let titulo = '';
  if (modo === 'practica') {
    if (temaId) items = elegirItems((await cargarTema(temaId)).items, PREGUNTAS_POR_RONDA);
    else { await cargarTodos(); items = elegirItems(Object.values(temas).flatMap(t => t.items), PREGUNTAS_POR_RONDA); }
  } else if (modo === 'leccion') {
    const t = await cargarTema(temaId);
    items = mezclar(noReportados(leccionesDe(t)[extra] || []));
    titulo = `Lección ${extra + 1}`;
  } else if (modo === 'errores') {
    await cargarTodos();
    const ids = new Set(errores().slice(0, PREGUNTAS_POR_RONDA));
    items = mezclar(Object.values(temas).flatMap(t => t.items).filter(it => ids.has(it.id)));
    titulo = 'Mis errores';
  } else if (modo === 'saltar') {
    const t = await cargarTema(temaId);
    items = mezclar(noReportados(t.items)).slice(0, PREGUNTAS_POR_RONDA);
    titulo = 'Prueba para saltar';
  } else if (modo === 'dificil') {
    items = mezclar(dificiles(await cargarTema(temaId)));
    titulo = 'Repaso difícil';
  } else if (modo === 'especialidad') {
    const ts = await cargarEsp(extra);
    items = elegirItems(ts.flatMap(t => t.items), PREGUNTAS_POR_RONDA);
    titulo = espPorId(extra).nombre;
  } else if (modo === 'prueba') {
    const ts = extra ? await cargarEsp(extra) : (await cargarTodos(), Object.values(temas));
    items = elegirItems(ts.flatMap(t => t.items).filter(it => it.estilo === 'prueba'), PREGUNTAS_POR_RONDA);
    titulo = 'Estilo prueba';
  } else if (modo === 'repetir') {
    await cargarTodos();
    const ids = new Set(extra || []);
    items = mezclar(Object.values(temas).flatMap(t => t.items).filter(it => ids.has(it.id)));
    titulo = 'Las que fallaste';
  }
  if (!items.length) { ir(temaId ? `#/tema/${temaId}` : '#/'); return; }
  ronda = { modo, temaId: temaId || null, leccion: modo === 'leccion' ? extra : null, titulo, items: items.map(prepararItem), i: 0, combo: 0, puntos: 0, metaRecien: false, celebrado: false };
  guardarRonda();
  arriba();
  ir('#/ronda');
}

/* ---------- La ronda se guarda en el celular ----------
   Si la app se recarga (por ejemplo, al volver de abrir la guía en el navegador),
   se retoma la pregunta o el resultado donde estaba. */
const CLAVE_RONDA = 'estudio-mi.ronda';
function guardarRonda() {
  if (!ronda) return;
  try {
    const items = ronda.items.map(x => { const { it, ...resto } = x; return Object.assign({ id: it.id }, resto); });
    localStorage.setItem(CLAVE_RONDA, JSON.stringify(Object.assign({}, ronda, { items })));
  } catch (e) { /* sin espacio */ }
}
async function recuperarRonda() {
  try {
    const g = JSON.parse(localStorage.getItem(CLAVE_RONDA));
    if (!g || !g.items || !g.items.length) return false;
    await cargarTodos();
    const porId = {};
    Object.values(temas).forEach(t => t.items.forEach(it => { porId[it.id] = it; }));
    if (g.items.some(x => !porId[x.id])) return false;
    g.items = g.items.map(({ id, ...resto }) => Object.assign({ it: porId[id] }, resto));
    g.metaRecien = false;
    ronda = g;
    return true;
  } catch (e) { return false; }
}

/* ---------- Pantalla de un ítem ---------- */
function vistaRonda() {
  if (!ronda || !ronda.items.length) return ir('#/');
  const x = ronda.items[ronda.i];
  const it = x.it;
  const tema = temas[it.temaId];
  const total = ronda.items.length;
  const hecha = !!x.r;
  let html = `
    <div class="barra-pregunta">
      <button class="volver" data-accion="salir-ronda">‹ Terminar</button>
      <span class="contador">${ronda.titulo ? esc(ronda.titulo) + ' · ' : ''}${ronda.i + 1} de ${total}</span>
    </div>
    <div class="progreso"><div style="width:${((ronda.i + (hecha ? 1 : 0)) / total) * 100}%"></div></div>
    ${ronda.temaId ? '' : `<p class="tema-actual">${esc(tema.tema)}</p>`}`;
  html += ({ opcion: htmlOpcion, vf: htmlVF, cifra: htmlCifra, emparejar: htmlEmparejar, ordenar: htmlOrdenar }[it.tipo] || htmlOpcion)(x);
  if (hecha) html += htmlFeedback(x, tema);
  app.innerHTML = html;
}

function htmlOpcion(x) {
  const it = x.it, r = x.r;
  return `${it.estilo === 'prueba' && ronda.modo !== 'prueba' ? '<p class="consigna">Estilo prueba</p>' : ''}<p class="enunciado">${txt(it.enunciado)}</p>
    <ol class="alternativas">${x.orden.map((orig, pos) => {
      let c = '';
      if (r) c = orig === it.correcta ? 'correcta' : orig === r.elegida ? 'elegida-mal' : 'apagada';
      return `<li><button class="alt ${c}" data-resp="${orig}" ${r ? 'disabled' : ''}>
        <span class="letra">${LETRAS[pos]}</span><span>${txt(it.alternativas[orig].texto)}</span></button></li>`;
    }).join('')}</ol>`;
}
function htmlVF(x) {
  const it = x.it, r = x.r;
  const boton = (valor, etiqueta) => {
    let c = '';
    if (r) c = valor === it.verdadero ? 'correcta' : valor === r.elegida ? 'elegida-mal' : 'apagada';
    return `<button class="alt vf ${c}" data-resp="${valor}" ${r ? 'disabled' : ''}>${etiqueta}</button>`;
  };
  return `<p class="consigna">¿Verdadero o falso?</p>
    <p class="enunciado">${txt(it.afirmacion)}</p>
    <div class="vf-botones">${boton(true, 'Verdadero')}${boton(false, 'Falso')}</div>`;
}
function htmlCifra(x) {
  const it = x.it, r = x.r;
  const [antes, despues] = it.texto.split('___');
  const hueco = r ? `<span class="hueco lleno ${r.ok ? 'bien' : 'mal'}">${esc(r.elegida)}</span>` : '<span class="hueco"></span>';
  return `<p class="consigna">Completa la cifra</p>
    <p class="enunciado">${txt(antes)}${hueco}${txt(despues)}</p>
    ${r && !r.ok ? `<p class="corrige">Correcta: <b>${esc(it.correcta)}</b></p>` : ''}
    <div class="chips">${x.opciones.map(o => {
      let c = '';
      if (r) c = o === it.correcta ? 'correcta' : o === r.elegida ? 'elegida-mal' : 'apagada';
      return `<button class="chip ${c}" data-resp="${esc(o)}" ${r ? 'disabled' : ''}>${esc(o)}</button>`;
    }).join('')}</div>`;
}
function htmlEmparejar(x) {
  const it = x.it;
  if (x.r) {
    return `<p class="consigna">Emparejar</p>
      <p class="enunciado">${txt(it.instruccion)}</p>
      <ul class="pares-final">${it.pares.map(p => `<li><span>${txt(p[0])}</span><span>${txt(p[1])}</span></li>`).join('')}</ul>`;
  }
  const col = (lado, orden) => orden.map(i => {
    const hecho = x.hechos.includes(i);
    const sel = x.sel && x.sel.lado === lado && x.sel.i === i;
    const flash = x.flash && x.flash[lado] === i;
    return `<button class="par ${hecho ? 'hecho' : ''} ${sel ? 'sel' : ''} ${flash ? 'error' : ''}" data-par="${lado}:${i}" ${hecho || x.r ? 'disabled' : ''}>${txt(it.pares[i][lado === 'izq' ? 0 : 1])}</button>`;
  }).join('');
  return `<p class="consigna">Emparejar</p>
    <p class="enunciado">${txt(it.instruccion)}</p>
    <div class="emparejar"><div>${col('izq', x.izq)}</div><div>${col('der', x.der)}</div></div>
    ${x.fallos && !x.r ? `<p class="tenue">${plural(x.fallos, 'error', 'errores')}</p>` : ''}`;
}
function htmlOrdenar(x) {
  const it = x.it, r = x.r;
  if (r) {
    return `<p class="consigna">Ordenar</p>
      <p class="enunciado">${txt(it.instruccion)}</p>
      <ol class="orden-final">${it.pasos.map((p, i) => {
        const bien = r.puestos[i] === i;
        return `<li class="${bien ? 'bien' : 'mal'}">${txt(p)}${bien ? '' : `<span class="tuyo">Pusiste: ${txt(it.pasos[r.puestos[i]])}</span>`}</li>`;
      }).join('')}</ol>`;
  }
  const libres = x.banco.filter(i => !x.puestos.includes(i));
  return `<p class="consigna">Ordenar</p>
    <p class="enunciado">${txt(it.instruccion)}</p>
    <ol class="orden-puestos">${x.puestos.map(i => `<li><button data-quitar="${i}">${txt(it.pasos[i])}</button></li>`).join('')
      || '<li class="vacio-orden">Toca los pasos en orden</li>'}</ol>
    <div class="banco">${libres.map(i => `<button data-poner="${i}">${txt(it.pasos[i])}</button>`).join('')}</div>
    ${!libres.length ? '<div class="pie"><button class="btn primario" data-accion="comprobar">Comprobar</button></div>' : ''}`;
}

function htmlCita(it, tema) {
  const f = it.fuente || {};
  const fuente = fuenteDe(tema, f.ref);
  const link = enlaceProfundo(f, fuente);
  return `<div class="guia">
      <p class="cita-fuente">${esc(fuenteCorta(fuente))}${f.seccion ? ' · ' + esc(f.seccion) : ''}</p>
      ${f.cita ? `<blockquote lang="en">“${esc(f.cita)}”</blockquote>` : ''}
      ${f.respaldo ? `<p class="${f.cita ? 'respaldo' : ''}">${txt(f.respaldo)}</p>` : ''}
      ${link ? `<a href="${esc(link)}" target="_blank" rel="noopener">${f.cita ? 'Ver esta frase en la guía ↗' : 'Ver en la guía ↗'}</a>` : ''}
    </div>`;
}

function htmlFeedback(x, tema) {
  const it = x.it, r = x.r;
  const ya = progreso.reportes.some(p => p.id === it.id);
  let h = `<div class="feedback" id="feedback">
    <p class="veredicto ${r.ok ? 'bien' : 'mal'}">${r.ok ? 'Correcta' : it.tipo === 'emparejar' ? `Con ${plural(x.fallos, 'error', 'errores')}` : 'Incorrecta'}${r.pts ? `<span class="pts">+${r.pts}${r.combo >= 3 ? ` · ${r.combo} seguidas` : ''}</span>` : ''}</p>`;
  if (it.tipo === 'opcion') {
    const letra = orig => LETRAS[x.orden.indexOf(orig)];
    const correcta = it.alternativas[it.correcta];
    if (r.ok) h += `<p>${expl(correcta.explicacion)}</p>`;
    else h += `<p><span class="rotulo">Elegiste la ${letra(r.elegida)}.</span> ${expl(it.alternativas[r.elegida].explicacion)}</p>
      <p><span class="rotulo">La correcta es la ${letra(it.correcta)}.</span> ${expl(correcta.explicacion)}</p>`;
  } else if (it.tipo === 'vf') {
    h += `<p>${r.ok ? '' : `<span class="rotulo">Es ${it.verdadero ? 'verdadero' : 'falso'}.</span> `}${expl(it.explicacion)}</p>`;
  } else {
    h += `<p>${expl(it.explicacion)}</p>`;
  }
  h += htmlCita(it, tema);
  if (tema.resumen) {
    h += r.ok
      ? `<button class="enlace-resumen" data-accion="ver-resumen" data-tema="${esc(tema.id)}">Ver el resumen de ${esc(tema.tema)}</button>`
      : `<button class="btn secundario" data-accion="ver-resumen" data-tema="${esc(tema.id)}">Repasar el resumen del tema</button>`;
  }
  if (it.tipo === 'opcion') {
    h += `<details class="todas"><summary>Ver por qué cada alternativa</summary>
      <ol>${x.orden.map((orig, pos) => `<li><b>${LETRAS[pos]}${orig === it.correcta ? ' ✓' : ''}</b>${expl(it.alternativas[orig].explicacion)}</li>`).join('')}</ol>
    </details>`;
  }
  h += `${ya ? '<p class="reportado">Reportaste esta pregunta. No volverá a aparecer.</p>'
              : '<button class="reportar" data-accion="reportar">Esto está mal</button>'}
    </div>
    <div class="pie"><button class="btn primario" data-accion="siguiente">${ronda.i + 1 < ronda.items.length ? 'Siguiente' : 'Ver resultado'}</button></div>`;
  return h;
}

/* ---------- Responder ---------- */
function cerrarItem(x, ok, datos) {
  ronda.combo = ok ? ronda.combo + 1 : 0;
  const pts = ok ? PUNTOS_ACIERTO + (ronda.combo >= 3 ? PUNTOS_COMBO : 0) : 0;
  ronda.puntos += pts;
  x.r = Object.assign({ ok, pts, combo: ronda.combo }, datos);
  if (registrarRespuesta(x.it, ok, pts)) ronda.metaRecien = true;
  guardarRonda();
  ok ? sonidoBien() : sonidoMal();
  vistaRonda();
  const fb = document.getElementById('feedback');
  if (fb) setTimeout(() => fb.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
}
function responder(valor) {
  const x = ronda.items[ronda.i];
  if (x.r) return;
  const it = x.it;
  if (it.tipo === 'opcion') { const v = Number(valor); cerrarItem(x, v === it.correcta, { elegida: v }); }
  else if (it.tipo === 'vf') { const v = valor === 'true'; cerrarItem(x, v === it.verdadero, { elegida: v }); }
  else if (it.tipo === 'cifra') cerrarItem(x, valor === String(it.correcta), { elegida: valor });
}
function tocarPar(lado, i) {
  const x = ronda.items[ronda.i];
  if (x.r || x.hechos.includes(i)) return;
  x.flash = null;
  if (!x.sel || x.sel.lado === lado) { x.sel = { lado, i }; return vistaRonda(); }
  const izq = lado === 'izq' ? i : x.sel.i;
  const der = lado === 'der' ? i : x.sel.i;
  x.sel = null;
  if (izq === der) {
    x.hechos.push(izq);
    tono([[987.8, 0.08]], 'sine', 0.08);
    if (x.hechos.length === x.it.pares.length) return cerrarItem(x, x.fallos === 0, {});
  } else {
    x.fallos++;
    x.flash = { izq, der };
    sonidoMal();
  }
  vistaRonda();
}
function ponerPaso(i) {
  const x = ronda.items[ronda.i];
  if (!x.r && !x.puestos.includes(i)) { x.puestos.push(i); vistaRonda(); }
}
function quitarPaso(i) {
  const x = ronda.items[ronda.i];
  if (!x.r) { x.puestos = x.puestos.filter(p => p !== i); vistaRonda(); }
}
function comprobarOrden() {
  const x = ronda.items[ronda.i];
  if (x.r) return;
  cerrarItem(x, x.puestos.every((p, i) => p === i), { puestos: x.puestos.slice() });
}
function siguiente() {
  if (ronda.i + 1 < ronda.items.length) { ronda.i++; guardarRonda(); vistaRonda(); arriba(); }
  else { ronda.terminada = true; guardarRonda(); ir('#/resultado'); }
}

/* ---------- Resultado ---------- */
function vistaResultado() {
  if (!ronda) return ir('#/');
  const hechas = ronda.items.filter(x => x.r);
  if (!hechas.length) { ronda = null; return ir('#/'); }
  const buenas = hechas.filter(x => x.r.ok).length;
  const completa = hechas.length === ronda.items.length;
  let titular = '';
  if (ronda.modo === 'leccion' && completa) {
    const antes = leccionesHechas(ronda.temaId);
    if (ronda.leccion + 1 > antes) { progreso.lecciones[ronda.temaId] = ronda.leccion + 1; guardar(); }
    titular = `Lección ${ronda.leccion + 1} completada`;
  }
  if (ronda.modo === 'saltar' && completa) {
    const aprobado = buenas / hechas.length >= APROBAR_SALTO;
    if (aprobado) {
      const t = temas[ronda.temaId];
      progreso.lecciones[ronda.temaId] = leccionesDe(t).length; guardar();
      titular = 'Aprobaste: tema desbloqueado';
    } else titular = `Para saltar necesitas ${Math.ceil(APROBAR_SALTO * hechas.length)} de ${hechas.length}`;
  }

  const porTema = {};
  for (const x of hechas) (porTema[x.it.temaId] = porTema[x.it.temaId] || []).push(x);
  const grupos = Object.entries(porTema)
    .map(([id, xs]) => ({ id, xs, malas: xs.filter(x => !x.r.ok).length }))
    .sort((a, b) => b.malas - a.malas || b.xs.length - a.xs.length);
  const malas = hechas.length - buenas;
  const comentario = malas === 0 ? 'Todo correcto.'
    : malas === 1 ? 'La que fallaste vuelve en la próxima ronda.' : 'Las que fallaste vuelven en la próxima ronda.';
  const racha = calcularRacha();
  const dia = diaStats(hoyClave());

  let html = `<div class="resultado">
      ${titular ? `<p class="titular-ronda">${esc(titular)}</p>` : ''}
      <p class="marcador">${buenas} <span>de ${hechas.length} correctas</span></p>
      <p class="comentario">${esc(comentario)}</p>
      <p class="ganado">+${ronda.puntos} puntos · meta de hoy ${Math.min(dia.n, progreso.meta)} de ${progreso.meta}${racha.n ? ` · racha de ${plural(racha.n, 'día', 'días')}` : ''}</p>
    </div>
    <div class="repaso">`;
  const falladas = hechas.filter(x => !x.r.ok);
  if (falladas.length) {
    html += `<section class="falladas">
        <h2>${falladas.length === 1 ? 'La que fallaste' : `Las ${falladas.length} que fallaste`}</h2>
        <p class="tenue">Toca cada una para ver la respuesta y la cita de la guía.</p>
        ${falladas.map(htmlFallada).join('')}
        <button class="btn primario" data-accion="repetir">${falladas.length === 1 ? 'Responderla de nuevo' : `Responder de nuevo las ${falladas.length}`}</button>
      </section>`;
  }
  for (const g of grupos) {
    const tema = temas[g.id];
    const claves = [];
    const agregar = s => { if (s && !claves.includes(s) && claves.length < 5) claves.push(s); };
    g.xs.filter(x => !x.r.ok).forEach(x => agregar(x.it.puntoClave));
    g.xs.filter(x => x.r.ok).forEach(x => agregar(x.it.puntoClave));
    if (claves.length < 3) tema.items.forEach(it => { if (claves.length < 3) agregar(it.puntoClave); });
    const fuentes = [...new Set(g.xs.map(x => (x.it.fuente || {}).ref))].map(ref => fuenteDe(tema, ref)).filter(f => f.sociedad);
    html += `<div class="repaso-tema">
        <h3>${esc(tema.tema)}</h3>
        <p class="aciertos ${g.malas ? 'mal' : ''}">${g.malas ? `Fallaste ${g.malas} de ${g.xs.length}` : `${plural(g.xs.length, 'correcta', 'correctas')} de ${g.xs.length}`}</p>
        <ul>${claves.map(c => `<li>${txt(c)}</li>`).join('')}</ul>
        <p class="tenue">${esc([...new Set(fuentes.map(fuenteCorta))].join(' · '))}</p>
        <div class="acciones">
          <button data-accion="ver-resumen" data-tema="${esc(g.id)}">Leer el resumen</button>
          <button data-accion="practicar" data-tema="${esc(g.id)}">Hacer una ronda de este tema</button>
        </div>
      </div>`;
  }
  let otra = `<button class="btn ${falladas.length ? 'secundario' : 'primario'}" data-accion="practicar" data-tema="${esc(ronda.temaId || '')}">Otra ronda</button>`;
  if (ronda.modo === 'leccion' || ronda.modo === 'saltar') otra = `<button class="btn primario" data-ir="#/tema/${esc(ronda.temaId)}">Volver al tema</button>`;
  if (ronda.modo === 'errores') otra = errores().length ? '<button class="btn primario" data-accion="errores">Seguir con mis errores</button>' : '';
  html += `</div><div class="fin-botones">${otra}<button class="btn secundario" data-ir="#/">Inicio</button></div>`;
  app.innerHTML = html;
  if (ronda.celebrado) return;   // al volver a esta pantalla no se repite la celebración
  ronda.celebrado = true;
  guardarRonda();
  arriba();
  if (ronda.metaRecien) {
    ronda.metaRecien = false;
    setTimeout(() => { confeti(); sonidoMeta(); mostrarAviso(`Meta del día cumplida. Racha de ${plural(racha.n, 'día', 'días')}.`); }, 250);
  } else if (malas === 0 || titular.includes('completada') || titular.startsWith('Aprobaste')) {
    setTimeout(() => { confeti(); sonidoMeta(); }, 250);
  }
}

// Una pregunta fallada en el resultado: se abre para ver la respuesta, la explicación y la cita.
function htmlFallada(x) {
  const it = x.it, r = x.r, tema = temas[it.temaId];
  let tuya = '', correcta = '';
  if (it.tipo === 'opcion') {
    tuya = it.alternativas[r.elegida].texto;
    correcta = it.alternativas[it.correcta].texto;
  } else if (it.tipo === 'vf') {
    tuya = r.elegida ? 'Verdadero' : 'Falso';
    correcta = it.verdadero ? 'Verdadero' : 'Falso';
  } else if (it.tipo === 'cifra') {
    tuya = r.elegida; correcta = it.correcta;
  } else if (it.tipo === 'emparejar') {
    correcta = it.pares.map(p => p[0] + ' = ' + p[1]).join(' · ');
  } else if (it.tipo === 'ordenar') {
    tuya = (r.puestos || []).map(i => it.pasos[i]).join(' → ');
    correcta = it.pasos.join(' → ');
  }
  const expTuya = it.tipo === 'opcion' ? it.alternativas[r.elegida].explicacion : '';
  const expCorrecta = it.tipo === 'opcion' ? it.alternativas[it.correcta].explicacion : it.explicacion;
  return `<details class="fallada">
      <summary><span class="tema-actual">${esc(tema.tema)}</span><span class="txt-fallada">${txt(textoItem(it))}</span></summary>
      <div class="detalle-fallada">
        ${tuya ? `<p class="tu-resp"><b>Respondiste:</b> ${txt(tuya)}${expTuya ? ` — ${expl(expTuya)}` : ''}</p>` : ''}
        <p class="resp-correcta"><b>Correcta:</b> ${txt(correcta)}</p>
        <p>${expl(expCorrecta)}</p>
        ${htmlCita(it, tema)}
        ${tema.resumen ? `<button class="enlace-resumen" data-accion="ver-resumen" data-tema="${esc(tema.id)}">Leer el resumen de ${esc(tema.tema)}</button>` : ''}
      </div>
    </details>`;
}

function mostrarAviso(texto) {
  const a = document.createElement('div');
  a.className = 'aviso';
  a.textContent = texto;
  document.body.appendChild(a);
  setTimeout(() => a.classList.add('fuera'), 3200);
  setTimeout(() => a.remove(), 3700);
}

/* =========================================================
   Tarjetas de repaso
   ========================================================= */
let mazo = null;
async function empezarTarjetas(temaId) {
  const t = await cargarTema(temaId);
  const ahora = Date.now();
  const cartas = (t.tarjetas || []).slice().sort((a, b) =>
    ((progreso.tarjetas[a.id] || {}).due || 0) - ((progreso.tarjetas[b.id] || {}).due || 0));
  if (!cartas.length) return ir(`#/tema/${temaId}`);
  mazo = { temaId, cartas, i: 0, volteada: false, sabia: 0, ahora };
  ir('#/tarjetas');
}
function vistaTarjetas() {
  if (!mazo) return ir('#/');
  const tema = temas[mazo.temaId];
  if (mazo.i >= mazo.cartas.length) {
    app.innerHTML = `<div class="resultado">
        <p class="marcador">${mazo.sabia} <span>de ${mazo.cartas.length} sabías</span></p>
        <p class="comentario">Las que marcaste para repasar aparecen primero la próxima vez.</p>
      </div>
      <div class="fin-botones">
        <button class="btn primario" data-accion="practicar" data-tema="${esc(mazo.temaId)}">Practicar este tema</button>
        <button class="btn secundario" data-ir="#/tema/${esc(mazo.temaId)}">Volver al tema</button>
      </div>`;
    return;
  }
  const c = mazo.cartas[mazo.i];
  const fuente = fuenteDe(tema, c.ref);
  app.innerHTML = `
    <div class="barra-pregunta">
      <button class="volver" data-ir="#/tema/${esc(mazo.temaId)}">‹ Terminar</button>
      <span class="contador">Tarjeta ${mazo.i + 1} de ${mazo.cartas.length}</span>
    </div>
    <div class="progreso"><div style="width:${(mazo.i / mazo.cartas.length) * 100}%"></div></div>
    <button class="tarjeta ${mazo.volteada ? 'volteada' : ''}" data-accion="voltear" ${mazo.volteada ? 'disabled' : ''}>
      <span class="frente">${txt(c.frente)}</span>
      ${mazo.volteada ? `<span class="reverso">${txt(c.reverso)}</span>${fuente.sociedad ? `<span class="cita-fuente">${esc(fuenteCorta(fuente))}</span>` : ''}` : '<span class="tenue">Toca para ver la respuesta</span>'}
    </button>
    ${mazo.volteada ? `<div class="pie dos">
        <button class="btn secundario" data-accion="carta-repasar">Repasar de nuevo</button>
        <button class="btn primario" data-accion="carta-sabia">Lo sabía</button>
      </div>` : ''}`;
}
function marcarCarta(sabia) {
  const c = mazo.cartas[mazo.i];
  const s = progreso.tarjetas[c.id] || { box: 0 };
  s.box = sabia ? Math.min(s.box + 1, INTERVALOS.length - 1) : 0;
  s.due = Date.now() + (sabia ? INTERVALOS[s.box] * DIA : 0);
  progreso.tarjetas[c.id] = s;
  guardar();
  if (sabia) { mazo.sabia++; tono([[880, 0.1]], 'sine', 0.08); }
  mazo.i++; mazo.volteada = false;
  vistaTarjetas();
}

/* =========================================================
   Inicio
   ========================================================= */
let eventoInstalar = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); eventoInstalar = e; if (location.hash === '' || location.hash === '#/') render(); });

function avisoInstalar() {
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  if (standalone || progreso.instalarOculto) return '';
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  let texto;
  if (eventoInstalar) texto = `Puedes dejarla como app en el celular. <button data-accion="instalar">Instalar</button>`;
  else if (ios) texto = 'Para dejarla como app: toca el botón Compartir de Safari y luego “Agregar a inicio”.';
  else if (/android/i.test(navigator.userAgent)) texto = 'Para dejarla como app: abre el menú ⋮ de Chrome y toca “Agregar a la pantalla principal”.';
  else return '';
  return `<div class="instalar"><p>${texto}</p><button data-accion="ocultar-instalar" aria-label="Ocultar aviso">✕</button></div>`;
}

const ICONO_FUEGO = '<svg class="fuego" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2.4 1.2-4 2.5-5.3.2 1.6 1 2.6 2 3.1C11 8 11 5 12 2z"/></svg>';

function siguienteLeccion() {
  // El tema empezado más reciente que tenga lecciones pendientes.
  let mejor = null;
  for (const t of todosLosTemas()) {
    const hechas = leccionesHechas(t.id);
    const total = totalLecciones(t);
    if (hechas > 0 && hechas < total) {
      const ult = Math.max(0, ...t.ids.map(q => (progreso.q[q] || {}).last || 0));
      if (!mejor || ult > mejor.ult) mejor = { t, hechas, ult };
    }
  }
  return mejor;
}

function vistaInicio() {
  const racha = calcularRacha();
  const dia = diaStats(hoyClave());
  const nErr = errores().length;
  const nTemas = todosLosTemas().length;
  const sig = siguienteLeccion();
  const avanceMeta = Math.min(1, dia.n / progreso.meta);
  app.innerHTML = `
    <div class="inicio">
      <div class="estado-hoy" data-ir="#/progreso" role="button" tabindex="0">
        <p class="racha ${racha.n ? 'activa' : ''}">${ICONO_FUEGO}<b>${racha.n}</b> ${racha.n === 1 ? 'día' : 'días'}</p>
        <div class="meta-hoy">
          <p>${dia.cumplida ? 'Meta de hoy cumplida' : `Meta de hoy: ${Math.min(dia.n, progreso.meta)} de ${progreso.meta}`}</p>
          <div class="barra-meta"><div style="width:${avanceMeta * 100}%"></div></div>
        </div>
      </div>
      <button class="btn primario grande" data-accion="practicar">
        Practicar
        <small>${PREGUNTAS_POR_RONDA} preguntas mezcladas de ${plural(nTemas, 'tema', 'temas')}</small>
      </button>
      ${sig ? `<button class="btn secundario" data-accion="leccion" data-tema="${esc(sig.t.id)}" data-leccion="${sig.hechas}">Seguir con ${esc(sig.t.tema)}, lección ${sig.hechas + 1}</button>` : ''}
      ${nErr ? `<button class="btn secundario" data-accion="errores">Mis errores (${nErr})</button>` : ''}
      ${avisoInstalar()}
    </div>`;
}

/* =========================================================
   Temas, camino de lecciones y resúmenes
   ========================================================= */
function barraNivel(nivel) {
  return `<span class="nivel" aria-label="Nivel ${nivel} de 5">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= nivel ? 'on' : ''}"></i>`).join('')}</span>`;
}
function listaEspecialidades(destino) {
  const esps = indice.especialidades;
  if (esps.length === 1) return listaTemas(destino, esps[0].id);
  const raiz = destino === 'tema' ? 'temas' : 'resumenes';
  const items = esps.map(e => {
    let detalle = `${plural(e.temas.length, 'tema', 'temas')}`;
    if (destino === 'tema') {
      const niveles = e.temas.map(t => nivelTema(t.id).nivel);
      const prom = niveles.reduce((a, b) => a + b, 0) / niveles.length;
      detalle = `${barraNivel(Math.floor(prom))} ${detalle}`;
    }
    return `<li><button data-ir="#/${raiz}/${esc(e.id)}">
      <span class="nombre">${esc(e.nombre)}<span class="estado">${detalle}</span></span>
      <span class="flecha" aria-hidden="true">›</span>
    </button></li>`;
  }).join('');
  app.innerHTML = `<h1>${destino === 'tema' ? 'Temas' : 'Resúmenes'}</h1><ul class="lista">${items}</ul>`;
}
function listaTemas(destino, espId) {
  const esps = indice.especialidades.filter(e => e.id === espId);
  if (!esps.length) return ir(destino === 'tema' ? '#/temas' : '#/resumenes');
  const varias = indice.especialidades.length > 1;
  const conNivel = destino === 'tema';
  const bloques = esps.map(e => {
    const items = e.temas.map(t => {
      let detalle = '';
      if (conNivel) {
        const { nivel } = nivelTema(t.id);
        const hechas = leccionesHechas(t.id), total = totalLecciones(t);
        detalle = `<span class="estado">${barraNivel(nivel)} Nivel ${nivel} · ${hechas >= total ? 'lecciones completas' : `lección ${hechas + 1} de ${total}`}</span>`;
      }
      return `<li><button data-ir="#/${destino}/${esc(t.id)}">
        <span class="nombre">${esc(t.tema)}${detalle}</span>
        <span class="flecha" aria-hidden="true">›</span>
      </button></li>`;
    }).join('');
    return `<ul class="lista">${items}</ul>`;
  }).join('');
  const e = esps[0];
  const nPrueba = e.temas.reduce((n, t) => n + (t.nPrueba || 0), 0);
  const nItems = e.temas.reduce((n, t) => n + totalItems(t), 0);
  const acciones = destino === 'tema' ? `<div class="acciones-esp">
      <button class="btn primario" data-accion="especialidad" data-esp="${esc(e.id)}">Practicar ${esc(e.nombre)}<small>${Math.min(PREGUNTAS_POR_RONDA, nItems)} preguntas mezcladas de sus temas</small></button>
      ${nPrueba ? `<button class="btn secundario acceso-prueba" data-accion="prueba" data-esp="${esc(e.id)}">Preguntas estilo prueba<small>Casos clínicos con 4 alternativas</small></button>` : ''}
    </div>` : '';
  const volver = varias ? `<button class="volver" data-ir="#/${destino === 'tema' ? 'temas' : 'resumenes'}">‹ ${destino === 'tema' ? 'Temas' : 'Resúmenes'}</button>` : '';
  app.innerHTML = `${volver}<h1>${esc(e.nombre)}</h1>${acciones}${bloques}`;
}

async function vistaTema(id) {
  const meta = metaTema(id);
  if (!meta) return ir('#/temas');
  const espT = espDeTema(id);
  const t = await cargarTema(id);
  const lecciones = leccionesDe(t);
  const hechas = leccionesHechas(id);
  const { nivel } = nivelTema(id);
  const camino = lecciones.map((l, i) => {
    const estado = i < hechas ? 'hecha' : i === hechas ? 'actual' : 'bloqueada';
    const etiqueta = estado === 'hecha' ? 'Repetir' : estado === 'actual' ? 'Empezar' : 'Bloqueada';
    return `<li class="${estado}">
      <button data-accion="leccion" data-tema="${esc(id)}" data-leccion="${i}" ${estado === 'bloqueada' ? 'disabled' : ''}>
        <span class="nodo">${estado === 'hecha' ? '✓' : i + 1}</span>
        <span class="txt-leccion">Lección ${i + 1}${i >= lecciones.inicioPrueba && i < lecciones.finPrueba ? ' · estilo prueba' : ''}<small>${plural(l.length, 'ejercicio', 'ejercicios')} · ${etiqueta}</small></span>
      </button></li>`;
  }).join('');
  const nTarjetas = (t.tarjetas || []).length;
  const extras = [
    nTarjetas ? `<button data-accion="tarjetas" data-tema="${esc(id)}">Tarjetas de repaso (${nTarjetas})</button>` : '',
    `<button data-ir="#/resumen/${esc(id)}">Leer el resumen</button>`,
    hechas < lecciones.length ? `<button data-accion="saltar" data-tema="${esc(id)}">Prueba para saltar el tema</button>` : '',
    nivel >= 3 ? `<button data-accion="dificil" data-tema="${esc(id)}">Repaso difícil</button>` : ''
  ].filter(Boolean).join('');
  app.innerHTML = `
    <button class="volver" data-ir="#/temas/${esc(espT.id)}">‹ ${esc(espT.nombre)}</button>
    <div class="tema-pagina">
      <h1>${esc(meta.tema)}</h1>
      <p class="estado-tema">${barraNivel(nivel)} Nivel ${nivel} de 5</p>
      <ol class="camino">${camino}</ol>
      <button class="btn secundario" data-accion="practicar" data-tema="${esc(id)}">Practicar este tema</button>
      <div class="extras">${extras}</div>
    </div>`;
}

function lineaFuente(tema, bloque) {
  if (!bloque) return '';
  const refs = Array.isArray(bloque.fuente) ? bloque.fuente : [bloque.fuente];
  const nombres = [...new Set(refs.map(r => fuenteCorta(fuenteDe(tema, r))))].join(' y ');
  const partes = [nombres, bloque.seccion].filter(Boolean).join(' · ');
  return partes ? `<p class="fuente-seccion">${esc(partes)}</p>` : '';
}
function lista(puntos) { return puntos && puntos.length ? `<ul>${puntos.map(p => `<li>${txt(p)}</li>`).join('')}</ul>` : ''; }
function tabla(t) {
  if (!t || !t.filas || !t.filas.length) return '';
  return `<div class="tabla-wrap"><table>
    ${t.columnas ? `<thead><tr>${t.columnas.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead>` : ''}
    <tbody>${t.filas.map(f => `<tr>${f.map(c => `<td>${txt(c)}</td>`).join('')}</tr>`).join('')}</tbody>
  </table></div>`;
}
function algoritmo(pasos) {
  if (!pasos || !pasos.length) return '';
  return `<p class="rotulo-algoritmo">Algoritmo</p><ol class="algoritmo">${pasos.map(p => p.si
    ? `<li><p class="decision">${txt(p.si)}</p><div class="rama"><b>Sí</b><span>${txt(p.entonces)}</span>${p.sino ? `<b>No</b><span>${txt(p.sino)}</span>` : ''}</div></li>`
    : `<li>${txt(p.paso)}</li>`).join('')}</ol>`;
}
function htmlResumen(t) {
  const r = t.resumen || {};
  const fp = r.fisiopatologia || {};
  const secciones = [
    fp.texto && `<section><h2>Fisiopatología</h2><p class="parrafo">${txt(fp.texto)}</p>
      ${fp.esquema && fp.esquema.length ? `<ol class="cadena">${fp.esquema.map(e => `<li>${txt(e)}</li>`).join('')}</ol>` : ''}${lineaFuente(t, fp)}</section>`,
    r.diagnostico && `<section><h2>Diagnóstico</h2>${lista(r.diagnostico.puntos)}${tabla(r.diagnostico.tabla)}${lineaFuente(t, r.diagnostico)}</section>`,
    r.estudio && `<section><h2>Estudio inicial</h2>${lista(r.estudio.puntos)}${tabla(r.estudio.tabla)}${lineaFuente(t, r.estudio)}</section>`,
    r.tratamiento && `<section><h2>Tratamiento</h2>${lista(r.tratamiento.puntos)}${tabla(r.tratamiento.tabla)}${algoritmo(r.tratamiento.algoritmo)}${lineaFuente(t, r.tratamiento)}</section>`,
    r.seguimiento && `<section><h2>Seguimiento</h2>${lista(r.seguimiento.puntos)}${lineaFuente(t, r.seguimiento)}</section>`
  ].filter(Boolean).join('');
  return `${secciones}
      <div class="fuentes-lista">Guías usadas
        <ul>${(t.fuentes || []).map(f => `<li>${f.url ? `<a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(nombreFuente(f))}</a>` : esc(nombreFuente(f))}</li>`).join('')}</ul>
      </div>`;
}
async function vistaResumen(id) {
  if (!metaTema(id)) return ir('#/resumenes');
  const t = await cargarTema(id);
  app.innerHTML = `
    <article class="resumen">
      <button class="volver" data-accion="atras" data-respaldo="#/resumenes/${esc(espDeTema(id).id)}">‹ Volver</button>
      <h1>${esc(t.tema)}</h1>
      ${htmlResumen(t)}
      <div class="fin-botones">
        <button class="btn primario" data-accion="practicar" data-tema="${esc(id)}">Practicar este tema</button>
        ${(t.tarjetas || []).length ? `<button class="btn secundario" data-accion="tarjetas" data-tema="${esc(id)}">Tarjetas de repaso</button>` : ''}
      </div>
    </article>`;
  arriba();
}

/* =========================================================
   Progreso: racha, calendario, semana y ajustes
   ========================================================= */
let mesVisto = null;
function vistaProgreso() {
  const racha = calcularRacha();
  const sem = resumenSemana();
  const hoy = new Date();
  mesVisto = mesVisto || new Date(hoy.getFullYear(), hoy.getMonth(), 1);
  const primero = new Date(mesVisto);
  const diasMes = new Date(primero.getFullYear(), primero.getMonth() + 1, 0).getDate();
  const offset = (primero.getDay() + 6) % 7;
  let celdas = '';
  for (let i = 0; i < offset; i++) celdas += '<span></span>';
  for (let d = 1; d <= diasMes; d++) {
    const f = new Date(primero.getFullYear(), primero.getMonth(), d);
    const k = claveDia(f);
    const s = diaStats(k);
    let c = '';
    if (s.cumplida) c = 'cumplida';
    else if (racha.congelados.has(k)) c = 'gracia';
    else if (s.n) c = 'estudio';
    if (k === hoyClave()) c += ' hoy';
    if (f > hoy) c += ' futuro';
    celdas += `<span class="${c}">${d}</span>`;
  }
  const esteMes = mesVisto.getFullYear() === hoy.getFullYear() && mesVisto.getMonth() === hoy.getMonth();
  const maxDia = Math.max(1, ...sem.dias.map(x => x.n));
  const pct = sem.n ? Math.round((sem.ok / sem.n) * 100) : 0;

  app.innerHTML = `
    <h1>Progreso</h1>
    <section class="bloque">
      <p class="racha-grande ${racha.n ? 'activa' : ''}">${ICONO_FUEGO}<b>${racha.n}</b> ${racha.n === 1 ? 'día seguido' : 'días seguidos'}</p>
      <p class="tenue">${progreso.mejorRacha > racha.n ? `Mejor racha: ${plural(progreso.mejorRacha, 'día', 'días')} · ` : ''}${progreso.puntos || 0} puntos en total</p>
      <p class="tenue">${racha.graciaEstaSemana ? 'Ya usaste el día de gracia de esta semana.' : 'Si un día no alcanzas la meta, esta semana tienes 1 día de gracia.'}</p>
    </section>

    <section class="bloque">
      <div class="mes-cabecera">
        <button data-accion="mes" data-delta="-1" aria-label="Mes anterior">‹</button>
        <h2>${MESES_LARGO[mesVisto.getMonth()]} ${mesVisto.getFullYear()}</h2>
        <button data-accion="mes" data-delta="1" aria-label="Mes siguiente" ${esteMes ? 'disabled' : ''}>›</button>
      </div>
      <div class="calendario">${DIAS_CORTO.map(d => `<b>${d}</b>`).join('')}${celdas}</div>
      <p class="leyenda"><i class="cumplida"></i>Meta cumplida <i class="estudio"></i>Estudió <i class="gracia"></i>Día de gracia</p>
    </section>

    <section class="bloque">
      <h2>Últimos 7 días</h2>
      ${sem.n ? `<p>${plural(sem.n, 'pregunta', 'preguntas')} · ${pct}% correctas · ${sem.pts} puntos</p>` : '<p class="tenue">Todavía no hay preguntas esta semana.</p>'}
      <div class="barras-semana">${sem.dias.map(x => `<div><div class="area"><em>${x.n || ''}</em><span style="height:${(x.n / maxDia) * 100}%" class="${x.n >= progreso.meta ? 'cumplida' : ''}"></span></div><small>${DIAS_CORTO[(x.d.getDay() + 6) % 7]}</small></div>`).join('')}</div>
      ${sem.debiles.length ? `<h3 class="sub">Para reforzar</h3><ul class="lista compacta">${sem.debiles.map(d => `<li><button data-ir="#/tema/${esc(d.id)}"><span class="nombre">${esc(metaTema(d.id).tema)}<span class="estado">${Math.round(d.acierto * 100)}% correctas en ${plural(d.n, 'pregunta', 'preguntas')}</span></span><span class="flecha">›</span></button></li>`).join('')}</ul>` : ''}
    </section>

    <section class="bloque">
      <h2>Ajustes</h2>
      <p class="rotulo-ajuste">Meta diaria (preguntas)</p>
      <div class="segmentos">${METAS.map(m => `<button data-accion="meta" data-meta="${m}" class="${progreso.meta === m ? 'on' : ''}">${m}</button>`).join('')}</div>
      <label class="interruptor"><span>Sonidos</span><input type="checkbox" data-accion="sonido" ${progreso.sonido ? 'checked' : ''}></label>
    </section>`;
}

/* =========================================================
   Resumen del tema encima de la pregunta (sin salir de la ronda)
   ========================================================= */
const hojaResumen = document.getElementById('hoja-resumen');
async function abrirResumen(temaId) {
  const t = await cargarTema(temaId);
  hojaResumen.querySelector('.hoja-titulo').textContent = t.tema;
  hojaResumen.querySelector('.hoja-cuerpo').innerHTML = `<article class="resumen">${htmlResumen(t)}</article>`;
  hojaResumen.showModal();
  hojaResumen.querySelector('.hoja-cuerpo').scrollTop = 0;
  // El botón "atrás" del celular cierra la hoja en vez de salir de la ronda.
  history.pushState({ hoja: true }, '', location.hash);
}
function cerrarResumen() {
  if (!hojaResumen.open) return;
  hojaResumen.close();
  if (history.state && history.state.hoja) history.back();
}
hojaResumen.querySelector('[data-cerrar]').addEventListener('click', cerrarResumen);
hojaResumen.addEventListener('cancel', e => { e.preventDefault(); cerrarResumen(); });
window.addEventListener('popstate', () => { if (hojaResumen.open) hojaResumen.close(); });

/* =========================================================
   Reporte "Esto está mal"
   ========================================================= */
const dialogo = document.getElementById('reporte');
function abrirReporte() {
  document.getElementById('reporte-texto').value = '';
  dialogo.showModal();
}
document.getElementById('reporte-enviar').addEventListener('click', () => {
  const x = ronda && ronda.items[ronda.i];
  if (!x) return dialogo.close();
  const it = x.it;
  const comentario = document.getElementById('reporte-texto').value.trim();
  progreso.reportes.push({ id: it.id, comentario, fecha: Date.now() });
  guardar();
  let correcta = '';
  if (it.tipo === 'opcion') correcta = it.alternativas[it.correcta].texto;
  else if (it.tipo === 'vf') correcta = it.verdadero ? 'Verdadero' : 'Falso';
  else if (it.tipo === 'cifra') correcta = it.correcta;
  else if (it.tipo === 'emparejar') correcta = it.pares.map(p => p.join(' = ')).join('; ');
  else if (it.tipo === 'ordenar') correcta = it.pasos.join(' → ');
  const mensaje = [
    'Reporte – app de estudio',
    `Tema: ${temas[it.temaId].tema}`,
    `Pregunta (${it.id}): ${textoItem(it)}`,
    `Respuesta marcada como correcta: ${correcta}`,
    comentario ? `Comentario: ${comentario}` : ''
  ].filter(Boolean).join('\n');
  dialogo.close();
  window.open('https://wa.me/?text=' + encodeURIComponent(mensaje), '_blank');
  vistaRonda();
});

/* =========================================================
   Eventos
   ========================================================= */
app.addEventListener('click', e => {
  const resp = e.target.closest('[data-resp]');
  if (resp && !resp.disabled) return responder(resp.dataset.resp);
  const par = e.target.closest('[data-par]');
  if (par && !par.disabled) { const [lado, i] = par.dataset.par.split(':'); return tocarPar(lado, Number(i)); }
  const poner = e.target.closest('[data-poner]');
  if (poner) return ponerPaso(Number(poner.dataset.poner));
  const quitar = e.target.closest('[data-quitar]');
  if (quitar) return quitarPaso(Number(quitar.dataset.quitar));
  const destino = e.target.closest('[data-ir]');
  if (destino) return ir(destino.dataset.ir);
  const a = e.target.closest('[data-accion]');
  if (!a || a.disabled) return;
  switch (a.dataset.accion) {
    case 'practicar': return empezar('practica', a.dataset.tema || null);
    case 'leccion': return empezar('leccion', a.dataset.tema, Number(a.dataset.leccion));
    case 'errores': return empezar('errores');
    case 'prueba': return empezar('prueba', null, a.dataset.esp || null);
    case 'especialidad': return empezar('especialidad', null, a.dataset.esp);
    case 'repetir': return empezar('repetir', null, ronda.items.filter(x => x.r && !x.r.ok).map(x => x.it.id));
    case 'saltar': return empezar('saltar', a.dataset.tema);
    case 'dificil': return empezar('dificil', a.dataset.tema);
    case 'tarjetas': return empezarTarjetas(a.dataset.tema);
    case 'voltear': mazo.volteada = true; return vistaTarjetas();
    case 'carta-sabia': return marcarCarta(true);
    case 'carta-repasar': return marcarCarta(false);
    case 'comprobar': return comprobarOrden();
    case 'siguiente': return siguiente();
    case 'salir-ronda': return ronda.items.some(x => x.r) ? ir('#/resultado') : (ronda = null, ir('#/'));
    case 'reportar': return abrirReporte();
    case 'ver-resumen': return abrirResumen(a.dataset.tema);
    case 'atras': return navegado ? history.back() : ir(a.dataset.respaldo || '#/');
    case 'mes': mesVisto = new Date(mesVisto.getFullYear(), mesVisto.getMonth() + Number(a.dataset.delta), 1); return vistaProgreso();
    case 'meta':
      progreso.meta = Number(a.dataset.meta);
      { const d = progreso.dias[hoyClave()]; if (d && d.n >= progreso.meta) d.cumplida = true; }
      guardar(); return vistaProgreso();
    case 'instalar': if (eventoInstalar) { eventoInstalar.prompt(); eventoInstalar = null; } return;
    case 'ocultar-instalar': progreso.instalarOculto = true; guardar(); return render();
  }
});
app.addEventListener('change', e => {
  if (e.target.dataset.accion === 'sonido') { progreso.sonido = e.target.checked; guardar(); if (progreso.sonido) sonidoBien(); }
});
app.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role="button"][data-ir]')) ir(e.target.dataset.ir);
});

/* =========================================================
   Router y pestañas
   ========================================================= */
const pestanas = document.getElementById('pestanas');
const EN_SESION = ['ronda', 'resultado', 'tarjetas'];
async function render() {
  const h = location.hash || '#/';
  const [, ruta, param] = h.split('/');
  const pestana = { '': 'inicio', temas: 'temas', tema: 'temas', resumenes: 'resumenes', resumen: 'resumenes', progreso: 'progreso' }[ruta || ''] || '';
  document.body.classList.toggle('en-sesion', EN_SESION.includes(ruta));
  pestanas.querySelectorAll('a').forEach(a => a.classList.toggle('activa', a.dataset.pestana === pestana));
  try {
    if (ruta === 'temas') param ? listaTemas('tema', decodeURIComponent(param)) : listaEspecialidades('tema');
    else if (ruta === 'resumenes') param ? listaTemas('resumen', decodeURIComponent(param)) : listaEspecialidades('resumen');
    else if (ruta === 'tema') await vistaTema(decodeURIComponent(param));
    else if (ruta === 'resumen') await vistaResumen(decodeURIComponent(param));
    else if (ruta === 'ronda') vistaRonda();
    else if (ruta === 'resultado') vistaResultado();
    else if (ruta === 'tarjetas') vistaTarjetas();
    else if (ruta === 'progreso') vistaProgreso();
    else vistaInicio();
  } catch (err) {
    console.error(err);
    app.innerHTML = `<p class="vacio">No se pudo cargar. Revisa tu conexión e intenta de nuevo.</p>
      <p style="margin-top:16px"><button class="btn secundario" data-ir="#/">Volver al inicio</button></p>`;
  }
  if (ruta !== 'ronda') arriba();
}
let navegado = false;
window.addEventListener('hashchange', () => { navegado = true; render(); });

(async function iniciar() {
  try {
    await cargarIndice();
  } catch (e) {
    app.innerHTML = '<p class="vacio">No se pudo cargar el contenido. Revisa tu conexión e intenta de nuevo.</p>';
    return;
  }
  if (['#/ronda', '#/resultado'].includes(location.hash)) {
    const ok = await recuperarRonda();
    if (ok && ronda.terminada && location.hash === '#/ronda') history.replaceState(null, '', '#/resultado');
    if (!ok) history.replaceState(null, '', '#/');
  }
  if (location.hash === '#/tarjetas') history.replaceState(null, '', '#/');
  render();
  cargarTodos().catch(() => {});
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
