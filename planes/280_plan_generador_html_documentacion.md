# Plan 280: Generador de HTML autocontenido para la documentación

> **Fecha:** 16 de diciembre de 2026
> **Estado:** Implementado (tarea 280)
> **Partes afectadas:** scripts de la raíz / CI / documentación (no toca backend ni frontend)

---

## 1. Objetivo

Los documentos se siguen escribiendo en Markdown, la fuente que leen y editan los agentes. Un comando nuevo genera a partir de ellos HTML **autocontenido** para leerlos cómodamente y compartirlos por WhatsApp o Teams.

Cada página es un único archivo `.html` que se ve igual sin conexión y sin carpeta de recursos:

- CSS en línea y fuentes del sistema;
- diagramas Mermaid convertidos a SVG;
- fórmulas en MathML;
- imágenes como `data:`;
- sin JavaScript.

Se aplica a `documentation/` (24 documentos), `planes/` (26) y `tareas/` (280).

## 2. Escenarios

- **Escenario: un documento genera un único HTML sin dependencias externas**
  - **Dado** un Markdown con títulos, tablas, código y enlaces
  - **Cuando** se ejecuta `npm run docs:html -- documentation/registro_actividad.md`
  - **Entonces** se crea `html/documentation/registro_actividad.html`, sin `<script>` ni `<link>`, y sin `src`/`href` a recursos `http(s)` (los enlaces normales a webs sí se mantienen)
- **Escenario: se ve bien en el móvil y en modo oscuro**
  - **Dado** el HTML generado
  - **Cuando** se abre en una pantalla estrecha o con el tema oscuro
  - **Entonces** el texto ocupa todo el ancho sin zoom, las tablas anchas se desplazan dentro de su caja y los colores siguen la paleta de Plappin en claro y en oscuro
- **Escenario: los diagramas Mermaid se convierten en SVG**
  - **Dado** un bloque `mermaid` (hay 36 documentos con alguno)
  - **Cuando** se genera con Chrome disponible
  - **Entonces** el bloque se sustituye por un SVG en línea y el SVG queda en caché, de modo que la siguiente generación no vuelve a abrir Chrome si no cambia
- **Escenario: sin Chrome, el diagrama se muestra como código**
  - **Dado** un equipo o el CI sin Chrome
  - **Cuando** se genera
  - **Entonces** el bloque se muestra como código con el aviso «Diagrama sin renderizar» y la generación no falla
- **Escenario: las fórmulas se muestran sin fuentes externas**
  - **Dado** `$$…$$` o `$…$` (como en `procesamiento_actividades_mapa_intermodular.md`)
  - **Cuando** se genera
  - **Entonces** sale MathML, que los navegadores muestran sin CSS ni fuentes de KaTeX
- **Escenario: los enlaces entre documentos siguen funcionando**
  - **Dado** un enlace a otro `.md` del repositorio, por ejemplo `[Plan](../planes/278_plan_x.md)`
  - **Cuando** se genera
  - **Entonces** apunta al `.html` equivalente. Los enlaces a archivos de código apuntan a su página en GitHub (rama `main`)
- **Escenario: generar todo crea también un índice**
  - **Dado** `npm run docs:html` sin argumentos
  - **Cuando** termina
  - **Entonces** existe `html/index.html` con las tres secciones (documentación, planes y tareas), y en planes y tareas los documentos van ordenados por número de forma descendente
- **Escenario: solo se regenera lo que cambia**
  - **Dado** una generación previa
  - **Cuando** se vuelve a ejecutar sin cambios
  - **Entonces** no se reescribe ningún archivo; con `--force` se regeneran todos

## 3. Alternativas

| Opción | A favor | En contra |
|---|---|---|
| **A. Script Node propio con `marked`** (recomendada) | `marked` ya es la librería del proyecto (v18 en backend y frontend). Control total del HTML y del CSS, sin servidor | Hay que mantener la plantilla y el CSS (~150 líneas) |
| B. Pandoc | Muy completo | Binario externo que no está instalado. Mermaid necesita filtros aparte |
| C. Generador de sitios (VitePress, MkDocs) | Buscador y navegación | Genera un sitio con JS y recursos separados: no sirve para adjuntar un solo archivo |
| D. Mermaid con su JS incrustado (~3 MB por página) | No necesita Chrome | Muchos visores de móvil (WhatsApp, Teams) no ejecutan JS. Archivos enormes |

**Mermaid:** se renderiza con `@mermaid-js/mermaid-cli` usando el Chrome del sistema (`/usr/bin/google-chrome-stable`), sin descargar Chromium. Si no hay Chrome, se usa la alternativa de mostrarlo como código.

**Fórmulas:** se usa KaTeX con `output: 'mathml'`, porque el HTML de KaTeX necesitaría su CSS y sus fuentes.

**Salida:** la carpeta `html/` va en `.gitignore`, porque es un derivado y versionarla duplicaría unos 330 archivos en cada cambio. El HTML se genera cuando hace falta compartirlo. El `planes/278_plan_registro_actividad_usuarios.html` hecho a mano se conserva como está.

## 4. Cambios por archivo

| Archivo | Cambio | Capa |
|---|---|---|
| `scripts/docs-html/generar-html.mjs` | CLI: argumentos (archivos, `--force`), recorrido de las carpetas, escritura incremental (hash de fuente + versión de la plantilla) e índice | application |
| `scripts/docs-html/markdown.mjs` | `marked` con anclas en los títulos, extensión KaTeX→MathML, reescritura de enlaces y bloques `mermaid` | domain |
| `scripts/docs-html/mermaid.mjs` | Render a SVG con mermaid-cli y Chrome del sistema, caché por hash en `.cache/docs-html/`, alternativa como código | infrastructure |
| `scripts/docs-html/plantilla.mjs` | Documento HTML completo: CSS en línea (paleta de `_variables.scss`, claro/oscuro, móvil, tablas con desplazamiento, impresión), cabecera con título y fecha de generación | presentation |
| `scripts/docs-html/generar-html.test.mjs` | Tests con `node:test` de los escenarios (sin Chrome: comprueban la alternativa; el SVG se prueba con un render simulado) | tests |
| `package.json` (raíz) | Dependencias `marked`, `marked-gfm-heading-id`, `marked-katex-extension`, `katex`, `@mermaid-js/mermaid-cli` (con `PUPPETEER_SKIP_DOWNLOAD`); scripts `docs:html` y `test:docs` | config |
| `.gitignore` | `html/` y `.cache/docs-html/` | config |
| `.github/workflows/ci.yml` | Job ligero `docs`: `npm ci` en la raíz y `npm run test:docs` (sin Chrome) | config |
| `documentation/documentacion_html.md` | Uso, decisiones y cómo cambiar el estilo | docs |
| `CLAUDE.md` | Una línea: el Markdown es la fuente y `npm run docs:html -- <archivo>` genera el HTML para compartir | docs |

## 5. Tareas

- [ ] Rama `feature/280_generador_html_documentacion` desde `main`.
- [ ] Instalar las dependencias en la raíz sin descargar Chromium y comprobar mermaid-cli con el Chrome del sistema.
- [ ] Conversión Markdown→HTML (`markdown.mjs`): anclas, MathML, enlaces y bloques mermaid.
- [ ] Render de Mermaid con caché y alternativa (`mermaid.mjs`).
- [ ] Plantilla y CSS autocontenido, responsive y con modo oscuro (`plantilla.mjs`).
- [ ] CLI, generación incremental e índice (`generar-html.mjs`).
- [ ] Tests `node:test` de los escenarios y job `docs` del CI.
- [ ] Generar todo una vez y revisar a mano varios casos: una tarea con Mermaid, la de las fórmulas, una tabla ancha en el móvil, y el modo oscuro.
- [ ] Documentación (`documentation/documentacion_html.md`, `CLAUDE.md`), registro en `tareas/280_*`, commit, CI, integración en `main` y despliegue (no cambia la app).

## 6. Riesgos y verificación prevista

- **Chrome y Puppeteer.** mermaid-cli trae Puppeteer. Si descargara Chromium, sumaría unos 150 MB, así que se evita con `PUPPETEER_SKIP_DOWNLOAD` y se usa la ruta del Chrome del sistema. En el CI no hay Chrome y se prueba la alternativa.
- **Diagramas que Mermaid no sabe interpretar.** Algún diagrama antiguo puede tener errores de sintaxis. En ese caso se usa la alternativa y se avisa por consola con el archivo, sin detener la generación.
- **Signos `$` en el texto normal.** La extensión exige que `$` vaya pegado al contenido, y en el código no se procesa. Se revisará que ningún documento cambie por error: se buscan `$` fuera del código antes y después de generar.
- **Tamaño.** Un SVG de Mermaid ocupa entre 20 y 80 KB, así que cada página queda muy por debajo del límite de adjuntos de WhatsApp (100 MB).
- **Aislamiento.** Las dependencias van en el `package.json` de la raíz, sin tocar `backend/` ni `frontend/`, ni sus tests, ni su despliegue. El despliegue tras integrar no debe cambiar nada en producción.
- **Verificación:** `npm run test:docs` en local y en el CI. Generar todo (`npm run docs:html`) e inspeccionar que ningún HTML contenga `<script` ni recursos `http(s)` (`grep`). Revisión visual en Chrome a 375 px y en modo oscuro.
