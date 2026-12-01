// Valida el contenido y genera content/index.json + versión del service worker.
// Uso: node tools/build-index.mjs
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const dirContenido = join(raiz, 'content');
const NOMBRES = { endocrino: 'Endocrinología', _prueba: 'Prueba' };
const conPrueba = process.argv.includes('--prueba'); // incluye content/_prueba (solo para probar en local)

const errores = [];
const avisos = [];
const idsPreguntas = new Set();
const hash = createHash('sha1');
const especialidades = [];

for (const esp of readdirSync(dirContenido).sort()) {
  const dirEsp = join(dirContenido, esp);
  if (!statSync(dirEsp).isDirectory()) continue;
  if (esp.startsWith('_') && !conPrueba) continue;
  const temas = [];
  for (const archivo of readdirSync(dirEsp).filter(f => f.endsWith('.json') && !f.startsWith('_')).sort()) {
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
      const textos = (p.alternativas || []).map(a => (a.texto || '').toLowerCase());
      if (textos.some(x => /todas las anteriores|ninguna de las anteriores/.test(x))) err(`${id}: usa "todas/ninguna de las anteriores" (se barajan las alternativas)`);
      if (/\b[A-E]\s+y\s+[A-E]\b/.test((p.alternativas || []).map(a => a.texto).join(' | '))) aviso(`${id}: una alternativa parece referirse a otras por letra`);
      conteo[p.correcta] = (conteo[p.correcta] || 0) + 1;
    }
    if ((t.preguntas || []).length < 8) aviso(`solo ${(t.preguntas || []).length} preguntas`);

    temas.push({
      id: t.id,
      tema: t.tema,
      orden: t.orden ?? 99,
      archivo: ruta,
      nPreguntas: (t.preguntas || []).length,
      ids: (t.preguntas || []).map(p => p.id)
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
