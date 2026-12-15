# Tarea 280: Generador de HTML autocontenido para la documentación

> **Plan:** [280 — Generador de HTML autocontenido para la documentación](../planes/280_plan_generador_html_documentacion.md)

## Propósito

El usuario prefiere leer la documentación en HTML y quiere enviarla por WhatsApp o Teams. Los documentos se siguen escribiendo en Markdown, que es la fuente que usan los agentes, y `npm run docs:html` genera a partir de ellos páginas de un solo archivo que se ven igual adjuntadas y sin conexión.

## Arquitectura y flujo

1. **Selección.** `generar-html.mjs` lista los Markdown de `documentation/`, `planes/` y `tareas/`, o toma los que se le pasan como argumento.
2. **Cambios.** Compara el hash de cada fuente (más la versión de la plantilla y la de Mermaid) con el manifiesto de `.cache/docs-html/` y procesa solo los que han cambiado.
3. **Conversión.** `markdown.mjs` convierte con `marked`:
   - anclas en los títulos (`marked-gfm-heading-id`);
   - fórmulas en MathML (`marked-katex-extension` con `output: 'mathml'`), con la regla de Pandoc para no tomar los importes en dólares como fórmulas;
   - enlaces a otros documentos reescritos a su `.html`, y el resto de archivos del repositorio a GitHub;
   - imágenes locales incrustadas como `data:`;
   - HTML peligroso eliminado;
   - un marcador en lugar de cada bloque `mermaid`.
4. **Diagramas.** `mermaid.mjs` renderiza cada diagrama a SVG con la API de `@mermaid-js/mermaid-cli`, usando un solo Chrome del sistema para toda la generación y sin incrustar fuentes. Guarda en caché los SVG y los errores. Si no hay Chrome, o el diagrama tiene errores de sintaxis, el generador lo muestra como código con un aviso.
5. **Página.** `plantilla.mjs` monta la página completa con el CSS en línea: paleta de Plappin, modos claro y oscuro, diseño para móvil, tablas con desplazamiento e impresión.
6. **Índice.** En la generación completa se escribe también `html/index.html`, con planes y tareas por número descendente.

Documentación de uso y mantenimiento: `documentation/documentacion_html.md`.

## Archivos modificados

1. `scripts/docs-html/generar-html.mjs`: línea de comandos, generación incremental e índice.
2. `scripts/docs-html/markdown.mjs`: conversión de Markdown, enlaces, imágenes, fórmulas y la regla del dólar.
3. `scripts/docs-html/mermaid.mjs`: render de los diagramas con caché.
4. `scripts/docs-html/plantilla.mjs`: plantilla y CSS.
5. `scripts/docs-html/generar-html.test.mjs`: 11 tests con `node:test`.
6. `package.json` y `package-lock.json` (raíz): dependencias `marked`, `marked-gfm-heading-id`, `marked-katex-extension`, `katex` y `@mermaid-js/mermaid-cli`, y scripts `docs:html` y `test:docs`.
7. `.gitignore`: `html/` y `.cache/docs-html/`.
8. `.github/workflows/ci.yml`: job `docs` sin Chrome (`PUPPETEER_SKIP_DOWNLOAD`).
9. `documentation/documentacion_html.md`: documentación nueva.
10. `CLAUDE.md`: referencia al generador.
11. `planes/280_*.md` y `planes/README.md`: estado del plan.

## Decisiones técnicas

- **`marked`** porque ya es la librería de Markdown del proyecto. Se descartaron Pandoc (no está instalado), los generadores de sitios (necesitan JS y varios archivos) y Mermaid con su JS incrustado (los visores del móvil no ejecutan JS y pesa unos 3 MB).
- **API de mermaid-cli en lugar de `mmdc`.** El comando `mmdc` lanza Chrome para cada diagrama (unos 5 s cada uno) e incrusta unos 170 KB de fuentes por diagrama. Con la API y `fontEmbed: false` hay un solo navegador por generación, y un diagrama pasa de unos 197 KB a entre 10 y 40 KB.
- **MathML en lugar del HTML de KaTeX**, que necesitaría su CSS y sus fuentes.
- **Errores de Mermaid en caché.** Así no se relanza Chrome en cada generación. Un documento que se generó sin Chrome sí se reintenta en cuanto lo hay.
- **`html/` fuera de git.** Es un derivado de unos 330 archivos (5 MB): se genera cuando hace falta compartir.
- **Regla del dólar.** Al generarlo todo aparecieron dos falsos positivos (la tarea 247 y el plan 251, con importes como «0,253 $ por…»), y se corrigieron con la regla de Pandoc. Las cuatro páginas con fórmulas reales siguen mostrándolas.

## Verificación

- **Tests.** `npm run test:docs`: 11 tests en verde. Cubren:
  - que la página es autocontenida;
  - las fórmulas y los importes con `$`;
  - los enlaces y las imágenes;
  - la alternativa y la caché de los diagramas;
  - el índice ordenado;
  - la generación incremental, `--force` y el reintento con Chrome;
  - los argumentos.
- **Generación completa en local** (`npm run docs:html`):
  - 327 documentos en unos 60 s; una segunda pasada sin cambios tarda 0,7 s;
  - 34 diagramas en caché; 3 diagramas antiguos con errores de sintaxis (tareas 62, 76 y 93) salen como código con aviso.
- **Páginas autocontenidas.** Comprobado con `grep` sobre `html/`: ningún archivo contiene `<script`, `<link`, `src="http`, `@font-face` ni `@import`. La página más grande ocupa 60 KB.
- **Revisión visual** con capturas de Chrome sin interfaz:
  - una tarea con diagrama a 390 px;
  - un documento en modo oscuro;
  - el índice en el móvil;
  - la sección de fórmulas.

  Se corrigieron tres detalles: el código partido letra a letra dentro de las tablas, la fórmula ancha que se salía de la caja y la ruta larga de la cabecera.
- **Instalación limpia.** `npm ci` de la raíz en una carpeta temporal funciona con el `package-lock.json` actualizado.
- **Backend y frontend.** No se ha tocado ningún archivo de `backend/` ni de `frontend/`, y sus suites las ejecuta el CI.

## Desviaciones respecto al plan

- **Mermaid:** se usa la API de mermaid-cli con un solo navegador y sin fuentes incrustadas, en lugar del comando, por rendimiento y tamaño.
- **Regla del dólar:** se añadió la regla de Pandoc, que el plan no preveía, al detectar los dos falsos positivos.
- **Errores de diagramas en caché:** tampoco estaba previsto; evita relanzar Chrome en cada generación.
