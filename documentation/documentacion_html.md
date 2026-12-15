# Documentación en HTML autocontenido

Los documentos del repositorio se escriben en **Markdown**, que es la fuente que leen y editan las personas y los agentes. Para leerlos cómodamente o compartirlos, `npm run docs:html` genera a partir de ellos páginas HTML de **un solo archivo**, que se pueden adjuntar por WhatsApp, Teams o correo y se ven igual sin conexión. Se implementó en la tarea 280 (`planes/280_plan_generador_html_documentacion.md`).

## Uso

Desde la raíz del repositorio, con las dependencias instaladas (`npm install`):

```bash
npm run docs:html                                   # documentation/, planes/ y tareas/, más html/index.html
npm run docs:html -- planes/280_plan_generador_html_documentacion.md   # uno o varios documentos
npm run docs:html -- --force                        # regenera aunque no hayan cambiado
```

- **Salida:** `html/`, que reproduce las rutas de origen (por ejemplo, `html/tareas/278_registro_actividad_usuarios.html`), y el índice `html/index.html`. Para compartir una página basta con adjuntar ese archivo.
- **Fuera de git:** `html/` y la caché `.cache/docs-html/` están en `.gitignore`. Son derivados y se regeneran cuando hace falta.
- **Rapidez:** la primera generación completa tarda alrededor de un minuto, casi todo en los diagramas. Después solo se regeneran los documentos que cambian (unos 0,7 s si no ha cambiado nada).
- **Otros Markdown:** se puede convertir cualquier `.md` del repositorio pasándolo como argumento.

## Qué contiene cada página

| Elemento | Cómo se resuelve |
|---|---|
| Estilos | CSS en línea con la paleta de Plappin (`_variables.scss`), modo claro y oscuro según el sistema, diseño para móvil y estilos de impresión |
| Tipografía | Fuentes del sistema; no se incrusta ni se descarga ninguna |
| Tablas | Dentro de una caja que se desplaza en horizontal en pantallas estrechas |
| Diagramas `mermaid` | SVG en línea, renderizado con `@mermaid-js/mermaid-cli` y el Chrome del sistema |
| Fórmulas `$…$` y `$$…$$` | MathML (KaTeX con `output: 'mathml'`), que el navegador muestra sin CSS ni fuentes de KaTeX |
| Imágenes locales | Incrustadas como `data:` |
| Imágenes remotas | Se convierten en un enlace, para no cargar nada de fuera |
| Enlaces a otro `.md` de `documentation/`, `planes/` o `tareas/` | Apuntan a su `.html` |
| Enlaces a otros archivos del repositorio | Apuntan a su página en GitHub (rama `main`) |
| HTML incrustado en el Markdown | Se eliminan `<script>`, `<link>`, `<iframe>`, `<object>`, `<embed>`, `<base>` y `<meta>` |
| JavaScript | Ninguno: muchos visores de móvil no lo ejecutan |

## Diagramas

- **Rendimiento.** Se abre un solo Chrome para todos los diagramas de la generación, y solo si hace falta.
- **Caché.** Cada SVG se guarda en `.cache/docs-html/<hash>.svg`, así que un diagrama que no cambia no vuelve a renderizarse.
- **Chrome.** Se busca en `CHROME_PATH` y en las rutas habituales (`/usr/bin/google-chrome-stable`, Chromium, macOS). Al instalar no se descarga Chromium: la descarga de Puppeteer no se ejecuta (`PUPPETEER_SKIP_DOWNLOAD` en el CI).
- **Sin Chrome**, como en el CI, el diagrama se muestra como código con el aviso «Diagrama sin renderizar». Se reintenta automáticamente en cuanto se genera en un equipo con Chrome.
- **Diagramas con errores de sintaxis.** Se muestran también como código, y el error queda en caché (`<hash>.svg.error`) para no relanzar Chrome cada vez. La consola indica el documento y el diagrama. Hoy les pasa a las tareas 62, 76 y 93.
- **Ligereza.** No se incrustan las fuentes de Mermaid (unos 170 KB por diagrama). El diagrama usa la fuente del sistema y va sobre fondo blanco, también en modo oscuro.

## Signos de dólar

Para no confundir importes como «0,253 $ por actividad» con fórmulas se aplica la regla de Pandoc: `$…$` solo es una fórmula si el contenido no empieza ni acaba en espacio.

## Estructura del código

Está en `scripts/docs-html/`, con las dependencias en el `package.json` de la raíz. No afecta a `backend/` ni a `frontend/`.

| Archivo | Responsabilidad |
|---|---|
| `generar-html.mjs` | Línea de comandos, recorrido de las carpetas, generación incremental (manifiesto en `.cache/docs-html/manifiesto.json`) e índice |
| `markdown.mjs` | `marked` con anclas en los títulos, KaTeX→MathML, regla del dólar, reescritura de enlaces e imágenes, y marcadores para los diagramas |
| `mermaid.mjs` | Render de los diagramas con caché y alternativa |
| `plantilla.mjs` | Documento HTML y CSS |
| `generar-html.test.mjs` | Tests con `node:test` (`npm run test:docs`); también se ejecutan en el job `docs` del CI |

**Al cambiar el CSS o la plantilla**, incrementa `VERSION_PLANTILLA` en `plantilla.mjs` para que se regeneren todas las páginas. Si cambia la forma de renderizar los diagramas, incrementa `VERSION_MERMAID` en `mermaid.mjs`.
