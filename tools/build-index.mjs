// Valida el contenido y genera content/index.json + versión del service worker.
// Uso: node tools/build-index.mjs
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const dirContenido = join(raiz, 'content');
const NOMBRES = {
  endocrino: 'Endocrinología', hemato: 'Hematología', gastro: 'Gastroenterología',
  nefro: 'Nefrología', infecto: 'Infectología', uci: 'Medicina intensiva', _prueba: 'Prueba'
};
const ORDEN_ESP = Object.keys(NOMBRES);
// --solo=endocrino,nefro publica solo esas especialidades (para no publicar contenido aún en revisión).
const argSolo = process.argv.find(a => a.startsWith('--solo='));
const SOLO = argSolo ? argSolo.slice(7).split(',') : null;
// --sin=endocrino/dislipidemia,endocrino/obesidad deja fuera temas sueltos aún en revisión.
const argSin = process.argv.find(a => a.startsWith('--sin='));
const SIN = argSin ? argSin.slice(6).split(',').map(s => s.replace(/\.json$/, '')) : [];
// Contenido agregado a un tema ya publicado lleva "tanda": 2, 3…; la app lo pone en lecciones nuevas al final.
function tandasDe(t) {
  const items = (t.preguntas || []).concat(t.ejercicios || []);
  const cuenta = {};
  for (const it of items) if (it.tanda) cuenta[it.tanda] = (cuenta[it.tanda] || 0) + 1;
  const claves = Object.keys(cuenta).map(Number).sort((a, b) => a - b);
  return claves.length ? { tandas: claves.map(k => cuenta[k]) } : {};
}
const conPrueba = process.argv.includes('--prueba'); // incluye content/_prueba (solo para probar en local)

const errores = [];
const avisos = [];
const idsPreguntas = new Set();
const hash = createHash('sha1');
const especialidades = [];

for (const esp of readdirSync(dirContenido).sort((a, b) => (ORDEN_ESP.indexOf(a) + 1 || 99) - (ORDEN_ESP.indexOf(b) + 1 || 99))) {
  const dirEsp = join(dirContenido, esp);
  if (!statSync(dirEsp).isDirectory()) continue;
  if (esp.startsWith('_') && !conPrueba) continue;
  if (SOLO && !SOLO.includes(esp)) continue;
  const temas = [];
  for (const archivo of readdirSync(dirEsp).filter(f => f.endsWith('.json') && !f.startsWith('_')).sort()) {
    if (SIN.includes(`${esp}/${archivo.replace(/\.json$/, '')}`)) continue;
    const ruta = `content/${esp}/${archivo}`;
    const crudo = readFileSync(join(dirEsp, archivo), 'utf8');
    hash.update(crudo);
    let t;
    try { t = JSON.parse(crudo); } catch (e) { errores.push(`${ruta}: JSON inválido (${e.message})`); continue; }
    const err = m => errores.push(`${ruta}: ${m}`);
    const aviso = m => avisos.push(`${ruta}: ${m}`);

    for (const k of ['id', 'especialidad', 'tema', 'fuentes', 'resumen', 'preguntas']) if (!t[k]) err(`falta "${k}"`);
    const refs = new Set((t.fuentes || []).map(f => f.id));
    for (const f of t.fuentes || []) {
      if (!f.id || !f.sociedad || !f.guia || !f.anio) err(`fuente incompleta ${JSON.stringify(f).slice(0, 80)}`);
      if (!/^https?:\/\//.test(f.url || '')) err(`fuente ${f.id} sin url`);
    }
    const r = t.resumen || {};
    for (const s of ['fisiopatologia', 'diagnostico', 'estudio', 'tratamiento', 'seguimiento']) {
      if (!r[s]) { err(`resumen sin sección ${s}`); continue; }
      for (const ref of [].concat(r[s].fuente || [])) if (!refs.has(ref)) err(`resumen.${s}.fuente "${ref}" no está en fuentes`);
    }
    if (r.fisiopatologia && !r.fisiopatologia.texto) err('fisiopatología sin texto');
    for (const s of ['diagnostico', 'estudio', 'tratamiento', 'seguimiento']) {
      const b = r[s];
      if (b && !(b.puntos && b.puntos.length) && !(b.tabla && b.tabla.filas && b.tabla.filas.length)) err(`resumen.${s} vacío`);
      if (b && b.tabla && b.tabla.columnas) {
        b.tabla.filas.forEach((f, i) => { if (f.length !== b.tabla.columnas.length) err(`resumen.${s}.tabla fila ${i} con ${f.length} celdas (esperadas ${b.tabla.columnas.length})`); });
      }
    }
    for (const paso of (r.tratamiento && r.tratamiento.algoritmo) || []) {
      if (!paso.paso && !(paso.si && paso.entonces)) err(`paso de algoritmo inválido ${JSON.stringify(paso).slice(0, 80)}`);
    }

    const conteo = {};
    for (const p of t.preguntas || []) {
      const id = p.id || '(sin id)';
      if (!p.id) err('pregunta sin id');
      if (idsPreguntas.has(p.id)) err(`id repetido ${p.id}`);
      idsPreguntas.add(p.id);
      if (!p.enunciado) err(`${id}: sin enunciado`);
      if (!Array.isArray(p.alternativas) || p.alternativas.length < 4) err(`${id}: necesita al menos 4 alternativas`);
      (p.alternativas || []).forEach((a, i) => { if (!a.texto || !a.explicacion) err(`${id}: alternativa ${i} sin texto o explicación`); });
      if (!Number.isInteger(p.correcta) || p.correcta < 0 || p.correcta >= (p.alternativas || []).length) err(`${id}: "correcta" fuera de rango`);
      if (!p.fuente || !refs.has(p.fuente.ref)) err(`${id}: fuente.ref inválida`);
      if (!p.fuente || !p.fuente.respaldo) err(`${id}: sin respaldo`);
      if (!p.puntoClave) aviso(`${id}: sin puntoClave`);
      if (p.estilo === 'prueba' && (p.alternativas || []).length !== 4) err(`${id}: estilo prueba necesita exactamente 4 alternativas`);
      if (p.estilo && p.estilo !== 'prueba') err(`${id}: estilo desconocido "${p.estilo}"`);
      const textos = (p.alternativas || []).map(a => (a.texto || '').toLowerCase());
      if (textos.some(x => /todas las anteriores|ninguna de las anteriores/.test(x))) err(`${id}: usa "todas/ninguna de las anteriores" (se barajan las alternativas)`);
      if (/\b[A-E]\s+y\s+[A-E]\b/.test((p.alternativas || []).map(a => a.texto).join(' | '))) aviso(`${id}: una alternativa parece referirse a otras por letra`);
      conteo[p.correcta] = (conteo[p.correcta] || 0) + 1;
      revisarCita(p.fuente, id);
    }

    // v2: citas textuales, ejercicios y tarjetas (ver FORMATO-CONTENIDO-V2.md)
    function revisarCita(fu, id) {
      if (!fu) return;
      if (!fu.cita) return aviso(`${id}: sin cita textual`);
      const palabras = fu.cita.trim().split(/\s+/).length;
      if (palabras < 5 || palabras > 25) aviso(`${id}: cita de ${palabras} palabras (se esperan 8-20)`);
      if (/\.\.\.|…/.test(fu.cita)) err(`${id}: la cita tiene puntos suspensivos`);
      if (!/^https?:\/\//.test(fu.enlace || '')) err(`${id}: cita sin enlace`);
      if (/:~:text=/.test(fu.enlace || '')) err(`${id}: el enlace no debe traer #:~:text= (lo arma la app)`);
    }
    for (const it of (t.preguntas || []).concat(t.ejercicios || [])) {
      if (it.tanda !== undefined && !(Number.isInteger(it.tanda) && it.tanda >= 2)) err(`${it.id}: "tanda" debe ser un entero ≥2`);
    }
    for (const e of t.ejercicios || []) {
      const id = e.id || '(ejercicio sin id)';
      if (!e.id) err('ejercicio sin id');
      if (idsPreguntas.has(e.id)) err(`id repetido ${e.id}`);
      idsPreguntas.add(e.id);
      if (!e.explicacion) err(`${id}: sin explicación`);
      if (!e.fuente || !refs.has(e.fuente.ref)) err(`${id}: fuente.ref inválida`);
      if (!e.puntoClave) aviso(`${id}: sin puntoClave`);
      revisarCita(e.fuente, id);
      if (e.tipo === 'vf') {
        if (!e.afirmacion || typeof e.verdadero !== 'boolean') err(`${id}: vf necesita afirmacion y verdadero (true/false)`);
      } else if (e.tipo === 'cifra') {
        if (!e.texto || e.texto.split('___').length !== 2) err(`${id}: cifra necesita ___ una sola vez en el texto`);
        const ops = [e.correcta, ...(e.distractores || [])];
        if (!e.correcta || (e.distractores || []).length !== 3) err(`${id}: cifra necesita correcta y 3 distractores`);
        if (new Set(ops.map(String)).size !== ops.length) err(`${id}: opciones de cifra repetidas`);
      } else if (e.tipo === 'emparejar') {
        const pares = e.pares || [];
        if (pares.length !== 4 || pares.some(p => !Array.isArray(p) || p.length !== 2 || !p[0] || !p[1])) err(`${id}: emparejar necesita 4 pares [izq, der]`);
        if (new Set(pares.map(p => p[0])).size !== pares.length || new Set(pares.map(p => p[1])).size !== pares.length) err(`${id}: elementos repetidos en emparejar`);
      } else if (e.tipo === 'ordenar') {
        if (!Array.isArray(e.pasos) || e.pasos.length < 3 || e.pasos.length > 6) err(`${id}: ordenar necesita 3 a 6 pasos`);
      } else err(`${id}: tipo desconocido "${e.tipo}"`);
    }
    for (const c of t.tarjetas || []) {
      if (!c.id || !c.frente || !c.reverso) err(`tarjeta incompleta ${JSON.stringify(c).slice(0, 60)}`);
      if (c.ref && !refs.has(c.ref)) err(`tarjeta ${c.id}: ref inválida`);
    }
    if ((t.preguntas || []).length < 8) aviso(`solo ${(t.preguntas || []).length} preguntas`);

    temas.push({
      id: t.id,
      tema: t.tema,
      orden: t.orden ?? 99,
      archivo: ruta,
      nPreguntas: (t.preguntas || []).length,
      nEjercicios: (t.ejercicios || []).length,
      nPrueba: (t.preguntas || []).filter(p => p.estilo === 'prueba' && !p.tanda).length,
      ...tandasDe(t),
      nTarjetas: (t.tarjetas || []).length,
      ids: (t.preguntas || []).map(p => p.id).concat((t.ejercicios || []).map(e => e.id))
    });
  }
  if (temas.length) {
    temas.sort((a, b) => a.orden - b.orden || a.tema.localeCompare(b.tema, 'es'));
    especialidades.push({ id: esp, nombre: NOMBRES[esp] || esp, temas });
  }
}

for (const a of avisos) console.warn('aviso:', a);
if (errores.length) {
  for (const e of errores) console.error('ERROR:', e);
  console.error(`\n${errores.length} errores. No se generó el índice.`);
  process.exit(1);
}

const version = hash.digest('hex').slice(0, 10) + '-' + createHash('sha1')
  .update(['app.js', 'styles.css', 'index.html'].map(f => readFileSync(join(raiz, f), 'utf8')).join('')).digest('hex').slice(0, 6);
writeFileSync(join(dirContenido, 'index.json'), JSON.stringify({ version, especialidades }, null, 1) + '\n');
const swRuta = join(raiz, 'sw.js');
writeFileSync(swRuta, readFileSync(swRuta, 'utf8').replace(/const VERSION = '[^']*';/, `const VERSION = '${version}';`));

const total = especialidades.reduce((n, e) => n + e.temas.reduce((m, t) => m + t.nPreguntas, 0), 0);
console.log(`OK: ${especialidades.reduce((n, e) => n + e.temas.length, 0)} temas, ${total} preguntas. Versión ${version}`);
