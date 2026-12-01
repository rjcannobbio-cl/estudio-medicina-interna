# Estudio Medicina Interna

App web (PWA) para estudiar para la beca de Medicina Interna con preguntas y resúmenes
basados en guías clínicas oficiales. Sin servidor ni base de datos: el progreso se guarda
en el celular.

- `index.html`, `styles.css`, `app.js`: la app.
- `sw.js`: funcionamiento sin internet.
- `content/<especialidad>/<tema>.json`: preguntas y resumen de cada tema (ver `FORMATO-CONTENIDO.md`).
- `tools/build-index.mjs`: valida el contenido y genera `content/index.json`. Correrlo antes de publicar:

```
node tools/build-index.mjs
```

Publicada con GitHub Pages desde la rama `main`.

El contenido es una ayuda de estudio: parafrasea y cita las guías oficiales, con link a cada una.
No reemplaza la lectura de la guía original.
