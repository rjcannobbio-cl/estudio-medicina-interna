'use strict';

/* ---------- Configuración ---------- */
const PREGUNTAS_POR_RONDA = 10;
const DIA = 24 * 60 * 60 * 1000;
// Repetición espaciada tipo Leitner: días hasta volver a mostrar según la caja.
const INTERVALOS = [0, 1, 3, 7, 16, 35];
const REINTENTO_ERROR = 10 * 60 * 1000; // una fallada vuelve en la ronda siguiente
const CLAVE = 'estudio-mi.v1';
const LETRAS = ['A', 'B', 'C', 'D', 'E', 'F'];

/* ---------- Estado persistente (en el celular) ---------- */
function cargarProgreso() {
  try {
    const p = JSON.parse(localStorage.getItem(CLAVE));
    if (p && p.q) return Object.assign({ hist: {}, dias: {}, reportes: [], instalarOculto: false }, p);
  } catch (e) { /* datos corruptos: se parte de cero */ }
  return { q: {}, hist: {}, dias: {}, reportes: [], instalarOculto: false };
}
let progreso = cargarProgreso();
function guardar() {
  try { localStorage.setItem(CLAVE, JSON.stringify(progreso)); } catch (e) { /* sin espacio */ }
}

/* ---------- Contenido ---------- */
let indice = null;           // content/index.json
const temas = {};            // id -> objeto del tema (con preguntas)

async function cargarIndice() {
  const r = await fetch('content/index.json', { cache: 'no-cache' });
  indice = await r.json();
}
async function cargarTema(id) {
  if (temas[id]) return temas[id];
  const meta = metaTema(id);
  const r = await fetch(meta.archivo);
  const t = await r.json();
  t.preguntas.forEach(p => { p.temaId = t.id; });
  temas[id] = t;
  return t;
}
async function cargarTodos() {
  await Promise.all(todosLosTemas().map(t => cargarTema(t.id)));
}
function todosLosTemas() {
  return indice.especialidades.flatMap(e => e.temas);
}
function metaTema(id) {
  return todosLosTemas().find(t => t.id === id);
}

/* ---------- Utilidades ---------- */
const app = document.getElementById('app');

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
// Texto con **negritas** opcionales.
function txt(s) {
  return esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
}
function expl(s) {
  return txt(String(s || '').replace(/^s*(in)?correctas*[.:,–-]s*/i, ''));
}
function plural(n, uno, varios) { return n + ' ' + (n === 1 ? uno : varios); }
function mezclar(a) {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}
function hoyClave() {
  const d = new Date();
  return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
}
function fuenteDe(tema, ref) {
  return (tema.fuentes || []).find(f => f.id === ref) || (tema.fuentes || [])[0] || {};
}
function nombreFuente(f) {
  return [f.sociedad, f.guia, f.anio].filter(Boolean).join(' · ');
}
// Versión corta para citar dentro de una sección: "ATA 2016".
function fuenteCorta(f) {
  return [f.sociedad, f.anio].filter(Boolean).join(' ');
}
function ir(hash) {
  if (location.hash === hash) render(); else location.hash = hash;
}
function arriba() { window.scrollTo(0, 0); }

/* ---------- Semáforo por tema ---------- */
function estadoTema(id) {
  const h = progreso.hist[id] || [];
  const meta = metaTema(id);
  const vistas = meta ? meta.ids.filter(q => progreso.q[q]).length : 0;
  if (h.length < 5) {
    return { color: '', etiqueta: h.length ? 'Recién empezando' : 'Sin empezar', vistas };
  }
  const ultimos = h.slice(-10);
  const acierto = ultimos.reduce((a, b) => a + b, 0) / ultimos.length;
  if (acierto >= 0.8) return { color: 'verde', etiqueta: 'Bien', vistas, acierto };
  if (acierto >= 0.6) return { color: 'amarillo', etiqueta: 'Regular', vistas, acierto };
  return { color: 'rojo', etiqueta: 'Repasar', vistas, acierto };
}

/* ---------- Selección de preguntas (repetición espaciada) ---------- */
function elegirPreguntas(pool, n) {
  const ahora = Date.now();
  const reportadas = new Set(progreso.reportes.map(r => r.id));
  const disponibles = pool.filter(p => !reportadas.has(p.id));
  const vencidas = [], nuevas = [], futuras = [];
  for (const p of disponibles) {
    const s = progreso.q[p.id];
    if (!s) nuevas.push(p);
    else if (s.due <= ahora) vencidas.push(p);
    else futuras.push(p);
  }
  vencidas.sort((a, b) => (progreso.q[a.id].box - progreso.q[b.id].box) || (progreso.q[a.id].due - progreso.q[b.id].due));
  futuras.sort((a, b) => progreso.q[a.id].due - progreso.q[b.id].due);
  const elegidas = [];
  const tomar = (lista, max) => { while (lista.length && elegidas.length < n && max-- > 0) elegidas.push(lista.shift()); };
  tomar(vencidas, Math.ceil(n * 0.4));   // primero las falladas y las que tocan repaso
  tomar(mezclar(nuevas), n);              // luego preguntas nuevas
  tomar(vencidas, n);
  tomar(futuras, n);                      // si ya vio todo, adelanta las próximas
  return mezclar(elegidas);
}
function falladasPendientes() {
  const ahora = Date.now();
  return Object.values(progreso.q).filter(s => s.box === 0 && s.due <= ahora + REINTENTO_ERROR).length;
}

function registrarRespuesta(p, ok) {
  const ahora = Date.now();
  const s = progreso.q[p.id] || { box: 0, n: 0, ok: 0, mal: 0 };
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
  progreso.q[p.id] = s;
  const h = progreso.hist[p.temaId] || [];
  h.push(ok ? 1 : 0);
  progreso.hist[p.temaId] = h.slice(-20);
  const d = progreso.dias[hoyClave()] || { n: 0, ok: 0 };
  d.n++; if (ok) d.ok++;
  progreso.dias = { [hoyClave()]: d }; // solo se guarda el día actual
  guardar();
}

/* ---------- Ronda de práctica ---------- */
let ronda = null;

async function empezarRonda(temaId) {
  app.innerHTML = '<p class="cargando">Preparando preguntas…</p>';
  let pool;
  if (temaId) {
    pool = (await cargarTema(temaId)).preguntas;
  } else {
    await cargarTodos();
    pool = Object.values(temas).flatMap(t => t.preguntas);
  }
  const preguntas = elegirPreguntas(pool, PREGUNTAS_POR_RONDA);
  ronda = {
    temaId: temaId || null,
    preguntas: preguntas.map(p => ({ p, orden: mezclar(p.alternativas.map((_, i) => i)) })),
    i: 0,
    respuestas: []
  };
  arriba();
  ir('#/ronda');
}

function vistaPregunta() {
  if (!ronda || !ronda.preguntas.length) return ir('#/');
  const item = ronda.preguntas[ronda.i];
  const { p, orden } = item;
  const tema = temas[p.temaId];
  const total = ronda.preguntas.length;
  const respondida = ronda.respuestas[ronda.i];

  let html = `
    <div class="barra-pregunta">
      <button class="volver" data-accion="salir-ronda">‹ Terminar</button>
      <span class="contador">${ronda.i + 1} de ${total}</span>
    </div>
    <div class="progreso"><div style="width:${((ronda.i + (respondida ? 1 : 0)) / total) * 100}%"></div></div>
    ${ronda.temaId ? '' : `<p class="tema-actual">${esc(tema.tema)}</p>`}
    <p class="enunciado">${txt(p.enunciado)}</p>
    <ol class="alternativas">
      ${orden.map((orig, pos) => {
        let clase = '';
        if (respondida) {
          if (orig === p.correcta) clase = 'correcta';
          else if (orig === respondida.elegida) clase = 'elegida-mal';
          else clase = 'apagada';
        }
        return `<li><button class="alt ${clase}" data-alt="${orig}" ${respondida ? 'disabled' : ''}>
          <span class="letra">${LETRAS[pos]}</span><span>${txt(p.alternativas[orig].texto)}</span></button></li>`;
      }).join('')}
    </ol>`;

  if (respondida) {
    const letraDe = orig => LETRAS[orden.indexOf(orig)];
    const correcta = p.alternativas[p.correcta];
    const f = p.fuente || {};
    const fuente = fuenteDe(tema, f.ref);
    const yaReportada = progreso.reportes.some(r => r.id === p.id);
    html += `<div class="feedback" id="feedback">`;
    if (respondida.ok) {
      html += `<p class="veredicto bien">Correcta</p>
        <p>${expl(correcta.explicacion)}</p>`;
    } else {
      const elegida = p.alternativas[respondida.elegida];
      html += `<p class="veredicto mal">Incorrecta</p>
        <p><span class="rotulo">Elegiste la ${letraDe(respondida.elegida)}.</span> ${expl(elegida.explicacion)}</p>
        <p><span class="rotulo">La correcta es la ${letraDe(p.correcta)}.</span> ${expl(correcta.explicacion)}</p>`;
    }
    html += `
      <div class="guia">
        <p class="cita-fuente">${esc(fuenteCorta(fuente))}${f.seccion ? ' · ' + esc(f.seccion) : ''}</p>
        <p>${txt(f.respaldo)}</p>
        ${fuente.url ? `<a href="${esc(fuente.url)}" target="_blank" rel="noopener">Ver en la guía ↗</a>` : ''}
      </div>
      <details class="todas">
        <summary>Ver por qué cada alternativa</summary>
        <ol>${orden.map((orig, pos) => `<li><b>${LETRAS[pos]}${orig === p.correcta ? ' ✓' : ''}</b>${expl(p.alternativas[orig].explicacion)}</li>`).join('')}</ol>
      </details>
      ${yaReportada ? '<p class="reportado">Reportaste esta pregunta. No volverá a aparecer.</p>'
                    : '<button class="reportar" data-accion="reportar">Esto está mal</button>'}
    </div>
    <div class="pie"><button class="btn primario" data-accion="siguiente">${ronda.i + 1 < total ? 'Siguiente' : 'Ver resultado'}</button></div>`;
  }
  app.innerHTML = html;
}

function responder(orig) {
  const item = ronda.preguntas[ronda.i];
  if (ronda.respuestas[ronda.i]) return;
  const ok = orig === item.p.correcta;
  ronda.respuestas[ronda.i] = { elegida: orig, ok };
  registrarRespuesta(item.p, ok);
  vistaPregunta();
  const fb = document.getElementById('feedback');
  if (fb) fb.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function siguiente() {
  if (ronda.i + 1 < ronda.preguntas.length) {
    ronda.i++;
    vistaPregunta();
    arriba();
  } else {
    ir('#/resultado');
  }
}

/* ---------- Resultado + mini resumen ---------- */
function vistaResultado() {
  if (!ronda) return ir('#/');
  const hechas = ronda.respuestas.map((r, i) => r && { ...r, p: ronda.preguntas[i].p }).filter(Boolean);
  if (!hechas.length) { ronda = null; return ir('#/'); }
  const buenas = hechas.filter(r => r.ok).length;

  // Agrupar por tema; primero los temas con más errores.
  const porTema = {};
  for (const r of hechas) {
    (porTema[r.p.temaId] = porTema[r.p.temaId] || []).push(r);
  }
  const grupos = Object.entries(porTema).map(([id, rs]) => ({
    id, rs, malas: rs.filter(r => !r.ok).length
  })).sort((a, b) => b.malas - a.malas || b.rs.length - a.rs.length);

  const malas = hechas.length - buenas;
  const comentario = malas === 0 ? 'Todo correcto.'
    : malas === 1 ? 'La que fallaste vuelve en la próxima ronda.'
    : 'Las que fallaste vuelven en la próxima ronda.';

  let html = `
    <div class="resultado">
      <p class="marcador">${buenas} <span>de ${hechas.length} correctas</span></p>
      <p class="comentario">${esc(comentario)}</p>
    </div>
    <div class="repaso">`;

  for (const g of grupos) {
    const tema = temas[g.id];
    // Puntos clave: primero los de preguntas falladas, luego acertadas, luego otros del tema.
    const claves = [];
    const agregar = s => { if (s && !claves.includes(s) && claves.length < 5) claves.push(s); };
    g.rs.filter(r => !r.ok).forEach(r => agregar(r.p.puntoClave));
    g.rs.filter(r => r.ok).forEach(r => agregar(r.p.puntoClave));
    if (claves.length < 3) tema.preguntas.forEach(p => { if (claves.length < 3) agregar(p.puntoClave); });
    const refs = [...new Set(g.rs.map(r => (r.p.fuente || {}).ref))];
    const fuentes = refs.map(ref => fuenteDe(tema, ref)).filter(f => f.sociedad);
    html += `
      <div class="repaso-tema">
        <h3>${esc(tema.tema)}</h3>
        <p class="aciertos ${g.malas ? 'mal' : ''}">${g.malas ? `Fallaste ${g.malas} de ${g.rs.length}` : `${plural(g.rs.length, 'correcta', 'correctas')} de ${g.rs.length}`}</p>
        <ul>${claves.map(c => `<li>${txt(c)}</li>`).join('')}</ul>
        <p class="tenue">${esc([...new Set(fuentes.map(f => f.sociedad + ' ' + f.anio))].join(' · '))}</p>
        <div class="acciones">
          <button data-accion="practicar" data-tema="${esc(g.id)}">Repasar este tema</button>
          <button data-ir="#/resumen/${esc(g.id)}">Ver resumen</button>
        </div>
      </div>`;
  }
  html += `</div>
    <div class="fin-botones">
      <button class="btn primario" data-accion="practicar" data-tema="${esc(ronda.temaId || '')}">Otra ronda</button>
      <button class="btn secundario" data-ir="#/">Inicio</button>
    </div>`;
  app.innerHTML = html;
  arriba();
}

/* ---------- Inicio ---------- */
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

function vistaInicio() {
  const pendientes = falladasPendientes();
  const hoy = progreso.dias[hoyClave()];
  const nTemas = todosLosTemas().length;
  const nTotal = todosLosTemas().reduce((n, t) => n + t.nPreguntas, 0);
  app.innerHTML = `
    <div class="inicio">
      <h1>Medicina Interna</h1>
      <button class="btn primario grande" data-accion="practicar">
        Practicar
        <small>${Math.min(PREGUNTAS_POR_RONDA, nTotal)} preguntas mezcladas de ${plural(nTemas, 'tema', 'temas')}</small>
      </button>
      ${pendientes ? `<p class="tenue nota">${pendientes === 1 ? 'Incluye 1 pregunta que fallaste.' : `Incluye preguntas que fallaste (${pendientes} pendientes).`}</p>` : ''}
      <button class="btn secundario" data-ir="#/temas">Por tema</button>
      <button class="btn secundario" data-ir="#/resumenes">Resúmenes</button>
      ${hoy ? `<p class="tenue hoy">Hoy: ${plural(hoy.n, 'pregunta', 'preguntas')}, ${plural(hoy.ok, 'correcta', 'correctas')}.</p>` : ''}
      ${avisoInstalar()}
    </div>`;
}

/* ---------- Por tema / Resúmenes: listas ---------- */
function listaTemas(destino) {
  const esps = indice.especialidades;
  const conPuntos = destino === 'tema';
  const bloques = esps.map(e => {
    const items = e.temas.map(t => {
      const s = estadoTema(t.id);
      return `<li><button data-ir="#/${destino}/${esc(t.id)}">
        ${conPuntos ? `<span class="punto ${s.color}" aria-hidden="true"></span>` : ''}
        <span class="nombre">${esc(t.tema)}${conPuntos ? `<span class="estado">${esc(s.etiqueta)}</span>` : ''}</span>
        <span class="flecha" aria-hidden="true">›</span>
      </button></li>`;
    }).join('');
    return `${esps.length > 1 ? `<h2 style="margin-top:28px">${esc(e.nombre)}</h2>` : ''}<ul class="lista">${items}</ul>`;
  }).join('');
  const titulo = destino === 'tema' ? 'Por tema' : 'Resúmenes';
  const sub = esps.length === 1 ? `<p class="tenue" style="margin-top:6px">${esc(esps[0].nombre)}</p>` : '';
  app.innerHTML = `<button class="volver" data-ir="#/">‹ Inicio</button><h1>${titulo}</h1>${sub}${bloques}`;
}

async function vistaTema(id) {
  const meta = metaTema(id);
  if (!meta) return ir('#/temas');
  const s = estadoTema(id);
  const pendientes = Object.keys(progreso.q).filter(q => meta.ids.includes(q) && progreso.q[q].box === 0).length;
  app.innerHTML = `
    <button class="volver" data-ir="#/temas">‹ Temas</button>
    <div class="tema-pagina">
      <h1>${esc(meta.tema)}</h1>
      <p class="estado-tema"><span class="punto ${s.color}" aria-hidden="true"></span>
        ${esc(s.etiqueta)} · ${s.vistas} de ${plural(meta.nPreguntas, 'pregunta vista', 'preguntas vistas')}${pendientes ? ` · ${plural(pendientes, 'fallada por repasar', 'falladas por repasar')}` : ''}</p>
      <button class="btn primario" data-accion="practicar" data-tema="${esc(id)}">Practicar este tema</button>
      <button class="btn secundario" data-ir="#/resumen/${esc(id)}">Leer el resumen</button>
    </div>`;
}

/* ---------- Resumen ---------- */
function lineaFuente(tema, bloque) {
  if (!bloque) return '';
  const refs = Array.isArray(bloque.fuente) ? bloque.fuente : [bloque.fuente];
  const nombres = [...new Set(refs.map(r => fuenteCorta(fuenteDe(tema, r))))].join(' y ');
  const partes = [nombres, bloque.seccion].filter(Boolean).join(' · ');
  return partes ? `<p class="fuente-seccion">${esc(partes)}</p>` : '';
}
function lista(puntos) {
  return puntos && puntos.length ? `<ul>${puntos.map(p => `<li>${txt(p)}</li>`).join('')}</ul>` : '';
}
function tabla(t) {
  if (!t || !t.filas || !t.filas.length) return '';
  return `<div class="tabla-wrap"><table>
    ${t.columnas ? `<thead><tr>${t.columnas.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead>` : ''}
    <tbody>${t.filas.map(f => `<tr>${f.map(c => `<td>${txt(c)}</td>`).join('')}</tr>`).join('')}</tbody>
  </table></div>`;
}
function algoritmo(pasos) {
  if (!pasos || !pasos.length) return '';
  return `<p class="rotulo-algoritmo">Algoritmo</p><ol class="algoritmo">${pasos.map(p => {
    if (p.si) {
      return `<li><p class="decision">${txt(p.si)}</p><div class="rama">
        <b>Sí</b><span>${txt(p.entonces)}</span>
        ${p.sino ? `<b>No</b><span>${txt(p.sino)}</span>` : ''}</div></li>`;
    }
    return `<li>${txt(p.paso)}</li>`;
  }).join('')}</ol>`;
}

async function vistaResumen(id) {
  if (!metaTema(id)) return ir('#/resumenes');
  const t = await cargarTema(id);
  const r = t.resumen || {};
  const fp = r.fisiopatologia || {};
  const secciones = [
    fp.texto && `<section><h2>Fisiopatología</h2>
      <p class="parrafo">${txt(fp.texto)}</p>
      ${fp.esquema && fp.esquema.length ? `<ol class="cadena">${fp.esquema.map(e => `<li>${txt(e)}</li>`).join('')}</ol>` : ''}
      ${lineaFuente(t, fp)}</section>`,
    r.diagnostico && `<section><h2>Diagnóstico</h2>${lista(r.diagnostico.puntos)}${tabla(r.diagnostico.tabla)}${lineaFuente(t, r.diagnostico)}</section>`,
    r.estudio && `<section><h2>Estudio inicial</h2>${lista(r.estudio.puntos)}${tabla(r.estudio.tabla)}${lineaFuente(t, r.estudio)}</section>`,
    r.tratamiento && `<section><h2>Tratamiento</h2>${lista(r.tratamiento.puntos)}${tabla(r.tratamiento.tabla)}${algoritmo(r.tratamiento.algoritmo)}${lineaFuente(t, r.tratamiento)}</section>`,
    r.seguimiento && `<section><h2>Seguimiento</h2>${lista(r.seguimiento.puntos)}${lineaFuente(t, r.seguimiento)}</section>`
  ].filter(Boolean).join('');
  app.innerHTML = `
    <article class="resumen">
      <button class="volver" data-accion="atras" data-respaldo="#/resumenes">‹ Volver</button>
      <h1>${esc(t.tema)}</h1>
      ${secciones}
      <div class="fuentes-lista">Guías usadas
        <ul>${(t.fuentes || []).map(f => `<li>${f.url ? `<a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(nombreFuente(f))}</a>` : esc(nombreFuente(f))}</li>`).join('')}</ul>
      </div>
    </article>
    <div class="pie"><button class="btn primario" data-accion="practicar" data-tema="${esc(id)}">Practicar este tema</button></div>`;
  arriba();
}

/* ---------- Reporte "Esto está mal" ---------- */
const dialogo = document.getElementById('reporte');
function abrirReporte() {
  document.getElementById('reporte-texto').value = '';
  dialogo.showModal();
}
document.getElementById('reporte-enviar').addEventListener('click', () => {
  const item = ronda && ronda.preguntas[ronda.i];
  if (!item) return dialogo.close();
  const p = item.p;
  const comentario = document.getElementById('reporte-texto').value.trim();
  progreso.reportes.push({ id: p.id, comentario, fecha: Date.now() });
  guardar();
  const mensaje = [
    'Reporte – app de estudio',
    `Tema: ${temas[p.temaId].tema}`,
    `Pregunta (${p.id}): ${p.enunciado}`,
    `Respuesta marcada como correcta: ${p.alternativas[p.correcta].texto}`,
    comentario ? `Comentario: ${comentario}` : ''
  ].filter(Boolean).join('\n');
  dialogo.close();
  window.open('https://wa.me/?text=' + encodeURIComponent(mensaje), '_blank');
  vistaPregunta();
});

/* ---------- Eventos ---------- */
app.addEventListener('click', e => {
  const alt = e.target.closest('[data-alt]');
  if (alt && !alt.disabled) return responder(Number(alt.dataset.alt));
  const destino = e.target.closest('[data-ir]');
  if (destino) {
    return ir(destino.dataset.ir);
  }
  const accion = e.target.closest('[data-accion]');
  if (!accion) return;
  switch (accion.dataset.accion) {
    case 'practicar': return empezarRonda(accion.dataset.tema || null);
    case 'siguiente': return siguiente();
    case 'salir-ronda': return ronda.respuestas.some(Boolean) ? ir('#/resultado') : (ronda = null, ir('#/'));
    case 'reportar': return abrirReporte();
    case 'atras': return navegado ? history.back() : ir(accion.dataset.respaldo || '#/');
    case 'instalar':
      if (eventoInstalar) { eventoInstalar.prompt(); eventoInstalar = null; }
      return;
    case 'ocultar-instalar':
      progreso.instalarOculto = true; guardar(); return render();
  }
});

/* ---------- Router ---------- */
async function render() {
  const h = location.hash || '#/';
  const [, ruta, param] = h.split('/');
  try {
    if (ruta === 'temas') listaTemas('tema');
    else if (ruta === 'resumenes') listaTemas('resumen');
    else if (ruta === 'tema') await vistaTema(decodeURIComponent(param));
    else if (ruta === 'resumen') await vistaResumen(decodeURIComponent(param));
    else if (ruta === 'ronda') vistaPregunta();
    else if (ruta === 'resultado') vistaResultado();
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
  // Si recarga en medio de una ronda, vuelve al inicio.
  if (location.hash === '#/ronda' || location.hash === '#/resultado') history.replaceState(null, '', '#/');
  render();
  cargarTodos().catch(() => {});
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
