# Formato de contenido

Cada tema es un archivo JSON en `content/<especialidad>/<slug>.json`.
El índice `content/index.json` lista especialidades y temas (lo genera `tools/build-index.mjs`).

Todo el texto va en español de Chile, registro médico, sin relleno.

## Reglas de fuente (obligatorias)

- Cada afirmación del resumen y cada respuesta correcta debe estar respaldada por una
  guía oficial que se haya **leído** (texto completo, resumen ejecutivo o tabla de
  recomendaciones). Nunca desde memoria.
- `respaldo` es una **paráfrasis en español** de lo que dice la guía, no una copia.
  No se copian párrafos de las guías. Si se incluye texto literal, máximo 15 palabras
  y entre comillas.
- `url` debe ser un link real y verificado (PubMed, DOI, PMC o sitio de la sociedad).
- `seccion`: nombre o número de la sección / recomendación / tabla de la guía.

## Esquema

```json
{
  "id": "endo-hipotiroidismo",
  "especialidad": "Endocrinología",
  "tema": "Hipotiroidismo",
  "orden": 5,
  "fuentes": [
    {
      "id": "ata2014",
      "sociedad": "ATA",
      "guia": "Guidelines for the Treatment of Hypothyroidism",
      "anio": 2014,
      "url": "https://pubmed.ncbi.nlm.nih.gov/25266247/"
    }
  ],
  "resumen": {
    "fisiopatologia": {
      "texto": "Párrafo de 5 a 8 líneas.",
      "esquema": ["Causa", "Mecanismo", "Consecuencia"],
      "fuente": "ata2014",
      "seccion": "Introducción"
    },
    "diagnostico": {
      "puntos": ["Criterio 1", "Criterio 2"],
      "fuente": "ata2014",
      "seccion": "..."
    },
    "estudio": {
      "puntos": ["..."],
      "tabla": {
        "columnas": ["Examen", "Qué buscar"],
        "filas": [["TSH", "..."], ["T4 libre", "..."]]
      },
      "fuente": "ata2014",
      "seccion": "..."
    },
    "tratamiento": {
      "puntos": ["..."],
      "algoritmo": [
        { "paso": "Paso o pregunta" },
        { "si": "Condición", "entonces": "Acción", "sino": "Acción alternativa" },
        { "paso": "Siguiente paso" }
      ],
      "fuente": "ata2014",
      "seccion": "..."
    },
    "seguimiento": {
      "puntos": ["..."],
      "fuente": "ata2014",
      "seccion": "..."
    }
  },
  "preguntas": [
    {
      "id": "endo-hipotiroidismo-01",
      "enunciado": "Caso clínico breve o pregunta directa.",
      "alternativas": [
        { "texto": "A", "explicacion": "Por qué es correcta o incorrecta (1-2 frases)." },
        { "texto": "B", "explicacion": "..." },
        { "texto": "C", "explicacion": "..." },
        { "texto": "D", "explicacion": "..." },
        { "texto": "E", "explicacion": "..." }
      ],
      "correcta": 2,
      "fuente": {
        "ref": "ata2014",
        "seccion": "Recomendación 22",
        "respaldo": "Paráfrasis en español de lo que dice la guía (1-3 frases)."
      },
      "puntoClave": "Una frase con el dato que hay que recordar."
    }
  ]
}
```

Notas:
- `estudio` puede tener `puntos`, `tabla` o ambos. `tratamiento.algoritmo` es opcional.
- `correcta` es el índice (0 a 4) de la alternativa correcta. Variar su posición.
- 5 alternativas por pregunta, todas plausibles, sin "todas las anteriores".
- `puntoClave` alimenta el mini resumen al final de cada ronda.
