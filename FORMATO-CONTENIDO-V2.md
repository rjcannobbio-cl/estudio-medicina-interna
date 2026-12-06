# Formato de contenido v2: citas textuales, ejercicios y tarjetas

Complementa a `FORMATO-CONTENIDO.md` (que sigue vigente). Cada tema JSON suma tres cosas.

## 1. Cita textual en cada pregunta (`preguntas[].fuente`)

A cada pregunta existente se le agregan dos campos dentro de `fuente`:

```json
"fuente": {
  "ref": "ata2014",
  "seccion": "Recomendación 22",
  "respaldo": "Paráfrasis en español (ya existe, no cambiar salvo error).",
  "cita": "Frase TEXTUAL de la guía, copiada exacta, de 8 a 20 palabras",
  "enlace": "https://pmc.ncbi.nlm.nih.gov/articles/PMC4267409/"
}
```

Reglas de `cita`:
- Copiada **carácter por carácter** desde la página que abre `enlace` (mismo idioma, mismas mayúsculas,
  mismos símbolos: si la página dice "≥6.5%" no escribas ">=6,5%"). La app usa la cita para saltar
  a esa frase exacta en la página (fragmento de texto `#:~:text=`), así que si no calza letra por letra
  el salto no funciona.
- Entre 8 y 20 palabras. Una sola oración o un trozo de oración. Sin "..." en medio.
- Elegir la frase que respalda la respuesta correcta (idealmente la recomendación misma).
- No partir la cita en un salto de línea, título, celda de tabla distinta o nota al pie: debe ser texto
  continuo de un mismo párrafo.

Reglas de `enlace`:
- La página donde está el texto completo y donde se encontró la cita: PMC (`https://pmc.ncbi.nlm.nih.gov/articles/PMCxxxx/`),
  la versión HTML de la revista (academic.oup.com, diabetesjournals.org, etc.) o la página oficial de la sociedad/MINSAL.
- Si la página tiene ancla de sección útil (ej. `#sec12`), puedes incluirla. No agregues `#:~:text=`: lo arma la app.
- Si la fuente solo existe como PDF, usa el link al PDF con `#page=N` (N = página donde está la cita).
- Nunca PubMed (solo tiene el abstract) salvo que la cita esté en el abstract.

## 2. Ejercicios de formatos nuevos (`ejercicios`, arreglo nuevo en la raíz del tema)

Por tema: **4 `vf`, 3 `cifra`, 2 `emparejar`, 1 `ordenar`** (10 en total). Todos llevan `id` único
(`<id-del-tema>-e01`…), `explicacion` (1-2 frases), `fuente` (con `ref`, `seccion`, `respaldo`, `cita`, `enlace`)
y `puntoClave`.

```json
"ejercicios": [
  {
    "id": "endo-hipotiroidismo-e01",
    "tipo": "vf",
    "afirmacion": "Afirmación clínica que es verdadera o falsa según la guía.",
    "verdadero": false,
    "explicacion": "Por qué es verdadera o falsa.",
    "fuente": { "ref": "ata2014", "seccion": "...", "respaldo": "...", "cita": "...", "enlace": "..." },
    "puntoClave": "..."
  },
  {
    "id": "endo-hipotiroidismo-e05",
    "tipo": "cifra",
    "texto": "La dosis de reemplazo completa de levotiroxina es de ___ µg/kg/día.",
    "correcta": "1,6",
    "distractores": ["1,0", "2,2", "0,8"],
    "explicacion": "...",
    "fuente": { ... },
    "puntoClave": "..."
  },
  {
    "id": "endo-hipotiroidismo-e08",
    "tipo": "emparejar",
    "instruccion": "Une cada examen con su punto de corte.",
    "pares": [["Izquierda 1", "Derecha 1"], ["Izquierda 2", "Derecha 2"], ["Izquierda 3", "Derecha 3"], ["Izquierda 4", "Derecha 4"]],
    "explicacion": "...",
    "fuente": { ... },
    "puntoClave": "..."
  },
  {
    "id": "endo-hipotiroidismo-e10",
    "tipo": "ordenar",
    "instruccion": "Ordena los pasos del manejo según la guía.",
    "pasos": ["Primer paso", "Segundo paso", "Tercer paso", "Cuarto paso"],
    "explicacion": "...",
    "fuente": { ... },
    "puntoClave": "..."
  }
]
```

Reglas:
- `vf`: mitad verdaderas y mitad falsas por tema. Las falsas deben ser errores típicos plausibles
  (cifra cambiada, fármaco equivocado), no absurdos. La explicación de una falsa dice cuál es lo correcto.
- `cifra`: el texto contiene `___` exactamente una vez; la unidad va en el texto, no en las opciones.
  Las opciones se escriben con coma decimal chilena ("6,5"). Los 3 distractores son cifras plausibles,
  distintas entre sí y de la correcta. Usar para umbrales diagnósticos, dosis, plazos, metas.
- `emparejar`: exactamente 4 pares, cada elemento de 1 a 6 palabras, y cada izquierda calza con
  una sola derecha sin ambigüedad (que ninguna derecha sirva también para otra izquierda).
- `ordenar`: 4 o 5 pasos de un algoritmo de la guía cuyo orden sea inequívoco según la guía.
  Cada paso de máximo 10 palabras. `pasos` va en el orden CORRECTO (la app los baraja).
- `cita` y `enlace` con las mismas reglas de la sección 1.

## 3. Tarjetas de repaso (`tarjetas`, arreglo nuevo en la raíz del tema)

**8 tarjetas por tema**: pregunta corta al frente, respuesta corta atrás. Los datos que más se preguntan
(umbrales, fármaco de elección, contraindicaciones, criterios).

```json
"tarjetas": [
  { "id": "endo-hipotiroidismo-t01", "frente": "¿Meta de TSH en hipotiroidismo primario tratado?", "reverso": "Rango de referencia del laboratorio (ATA 2014).", "ref": "ata2014" }
]
```

- `frente` máximo 12 palabras, `reverso` máximo 25 palabras. Sin repetir textualmente un `puntoClave`.

## 4. Preguntas estilo prueba (`estilo: "prueba"`)

Preguntas de opción múltiple que imitan el formato de las pruebas reales del concurso. Van en el mismo
arreglo `preguntas`, con el mismo esquema, más el campo `"estilo": "prueba"`. Id: `<id-del-tema>-p01`, `-p02`…

Cómo es una pregunta de la prueba (ejemplo real, no copiar):
> Mujer de 32 años, sin fármacos. Menarquia a los 12 años, ciclos de 50 a 90 días desde entonces,
> Ferriman de 18 puntos, IMC 35. Ecografía ginecológica normal y perfil androgénico normal.
> El diagnóstico más probable es: a) Hiperplasia suprarrenal congénita b) Hiperandrogenismo periférico
> c) SOP fenotipo B d) Prolactinoma

Reglas:
- **Exactamente 4 alternativas.** `correcta` de 0 a 3. Variar su posición.
- **Caso clínico breve con datos que hay que integrar**: edad, sexo, antecedentes, síntomas con su
  evolución en el tiempo, examen físico con cifras (IMC, PA, puntajes), laboratorio e imágenes con valores.
  Incluir datos normales que sirven para descartar diagnósticos (como "ecografía normal").
- La pregunta va al final y es una de estas: "¿El diagnóstico más probable es?", "¿La conducta más
  adecuada es?", "¿El examen que corresponde solicitar es?", "¿El tratamiento de elección es?",
  "¿La causa más probable es?".
- Distractores = diagnósticos diferenciales o conductas que un estudiante podría elegir si integra mal
  un dato. Nada absurdo. Una sola alternativa defendible según la guía.
- Sin pistas de forma: largos parecidos, misma estructura gramatical.
- Texto en minúsculas normales (no en mayúsculas como la prueba original).
- Explicación por alternativa, `fuente` con `cita` + `enlace` (reglas de la sección 1) y `puntoClave`, igual que el resto.

### Rasgos de las pruebas reales (de 59 preguntas de pruebas anteriores)
- Tipos: conducta 27%, examen a pedir 25%, dato puntual o definición 20%, diagnóstico más probable 14%,
  interpretación de laboratorio 7%, tratamiento 7%. Repartir así, priorizando conducta y examen a pedir.
- 7 de cada 10 son casos clínicos, en este orden: edad y sexo, antecedentes, quién deriva (matrona,
  consultorio, urólogo, radiólogo), síntomas, examen físico, exámenes. La lectora es la internista que recibe la derivación.
- Valor normal entre paréntesis solo cuando el dato está cerca del límite y hay que interpretarlo
  ("TSH 8,4 uUI/mL (VN: 0,5-5,0)"); se omite si es evidente (calcio 14, sodio 123). Unidades chilenas,
  coma decimal. Vocabulario de informe: TIRADS, Bethesda, unidades Hounsfield, T-score y Z-score por vértebra.
- Cierre con fórmula corta: "La conducta más adecuada es:", "¿Qué examen solicita para…?",
  "El diagnóstico más probable es:", "Usted:". Ocasionalmente pregunta negativa con la palabra clave en mayúscula ("NO").
- Distractores típicos: pasos del mismo algoritmo en otro orden (tamizaje vs confirmación vs localización);
  conductas escaladas hasta un exceso (repetir / tratar / cirugía / PET-CT o biopsia); alternativas que
  difieren solo en plazo o dosis; diferenciales del mismo cuadro; alternativas que son minicasos (cada una
  un paciente distinto, solo uno cumple); cuatro perfiles de laboratorio para elegir el compatible.
- Largo: casos de 40 a 90 palabras; preguntas directas de 12 a 25; alternativas de 2 a 10 palabras
  (minicasos 15 a 25).
- Las preguntas deben ser ORIGINALES: inspiradas en este estilo, nunca copiadas de una prueba real.

## 5. Agregar contenido a un tema ya publicado (`tanda`)

Andrea ya avanzó en las lecciones de los temas publicados. Las lecciones se arman barajando los ítems del tema
con una semilla fija, así que agregar una pregunta o ejercicio normal cambiaría el contenido de las lecciones que
ya completó. Por eso, todo ítem (pregunta o ejercicio) que se agregue a un tema ya publicado lleva
`"tanda": 2` (o el siguiente número si ya existe la tanda 2). La app pone cada tanda en lecciones nuevas al
final del camino. Reglas:

- No borrar ni cambiar el `id` de ítems existentes (el progreso de Andrea está guardado por id). Corregir su
  contenido sí se puede.
- Ids nuevos con sufijo correlativo después del último existente (p. ej. `-13`, `-e11`, `-p05`).
- Las tarjetas y el resumen no llevan `tanda`; se editan directo.
