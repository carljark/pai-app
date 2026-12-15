// Plantilla de las páginas autocontenidas (plan 280): un único archivo con el CSS en línea,
// fuentes del sistema y sin JavaScript ni recursos externos. Paleta de frontend/src/styles/_variables.scss.
import { escapar } from './markdown.mjs';

/** Cambia si cambia la plantilla o el CSS, para regenerar todas las páginas. */
export const VERSION_PLANTILLA = 5;

export const CSS = `
:root{--bg:#f5f7f6;--surface:#fff;--surface-alt:#f0f4f2;--fg:#1f2937;--muted:#6b7280;--border:#dde5e2;
--primary:#4a7c65;--primary-dark:#345a49;--primary-soft:#e8f2ee;--warning:#8a6820;--warning-bg:#fdf4e0;
--body:system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;
--mono:ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace;color-scheme:light dark}
@media (prefers-color-scheme:dark){:root{--bg:#141a17;--surface:#1b2420;--surface-alt:#222d28;--fg:#e5ebe8;
--muted:#9aa8a1;--border:#33423b;--primary:#7fb398;--primary-dark:#a6cfb9;--primary-soft:#22332b;
--warning:#e2c27a;--warning-bg:#33291a}}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%;text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.65 var(--body);overflow-wrap:break-word}
.pagina{max-width:46rem;margin:0 auto;padding:1.25rem 1rem 3rem}
.cabecera{display:flex;flex-wrap:wrap;gap:.25rem .75rem;align-items:baseline;justify-content:space-between;
padding-bottom:.75rem;margin-bottom:1.5rem;border-bottom:1px solid var(--border);font-size:.85rem;color:var(--muted)}
.cabecera a{color:var(--primary);font-weight:600;text-decoration:none}.cabecera span{overflow-wrap:anywhere}
.documento{background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:1.25rem 1.1rem}
@media (min-width:40rem){.pagina{padding:2rem 1.5rem 4rem}.documento{padding:2rem 2.25rem}}
h1,h2,h3,h4{line-height:1.25;color:var(--primary-dark);margin:1.8em 0 .6em}
h1{font-size:1.75rem;margin-top:0}h2{font-size:1.35rem;padding-bottom:.3em;border-bottom:1px solid var(--border)}
h3{font-size:1.12rem}h4{font-size:1rem}
p,ul,ol,blockquote,pre,.tabla,.diagrama{margin:0 0 1rem}
ul,ol{padding-left:1.4rem}li{margin:.25rem 0}li>ul,li>ol{margin:.25rem 0 0}
a{color:var(--primary);text-underline-offset:2px}
strong{color:var(--fg)}
hr{border:0;border-top:1px solid var(--border);margin:2rem 0}
blockquote{margin-left:0;padding:.6rem 1rem;border-left:4px solid var(--primary);background:var(--primary-soft);
border-radius:0 8px 8px 0;color:var(--fg)}
blockquote>:last-child{margin-bottom:0}
code{font:.88em/1.5 var(--mono);background:var(--surface-alt);border:1px solid var(--border);border-radius:4px;
padding:.05em .3em;overflow-wrap:break-word}
pre{background:var(--surface-alt);border:1px solid var(--border);border-radius:8px;padding:.8rem 1rem;overflow-x:auto}
pre code{background:none;border:0;padding:0;overflow-wrap:normal;white-space:pre}
.tabla{overflow-x:auto;border:1px solid var(--border);border-radius:8px}
table{border-collapse:collapse;width:100%;font-size:.92rem}
th,td{padding:.5rem .7rem;border-bottom:1px solid var(--border);text-align:left;vertical-align:top;min-width:7rem}
th{background:var(--surface-alt);font-weight:600}
td code,th code{overflow-wrap:normal;white-space:nowrap}
tr:last-child td{border-bottom:0}
input[type=checkbox]{margin-right:.4rem}
img{max-width:100%;height:auto}
math{font-size:1.05em}
.katex:has(>math[display=block]){display:block;overflow-x:auto;overflow-y:hidden;padding:.35rem 0}
.diagrama{overflow-x:auto;padding:1rem;background:#fff;border:1px solid var(--border);border-radius:8px;text-align:center}
.diagrama svg{max-width:100%;height:auto}
.diagrama--pendiente{text-align:left;background:var(--warning-bg)}
.diagrama__aviso{margin:0 0 .5rem;color:var(--warning);font-size:.85rem;font-weight:600}
.diagrama--pendiente pre{margin:0}
.pie{margin-top:1.5rem;font-size:.8rem;color:var(--muted);text-align:center}
.indice h2{margin-top:1.6em}.indice ul{list-style:none;padding:0}.indice a{text-decoration:none}
.indice li{padding:.45rem 0;border-bottom:1px solid var(--border);margin:0}
.indice__numero{display:inline-block;min-width:3.2rem;color:var(--muted);font:600 .85rem var(--mono)}
@media print{body{background:#fff}.documento{border:0;padding:0}.cabecera a{color:inherit}a{color:inherit}
.tabla,pre,.diagrama{overflow:visible;break-inside:avoid}}
`;

const fechaLarga = (fecha) =>
  new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }).format(fecha);

/** Documento HTML completo. `raiz` es la ruta relativa desde la página hasta `html/` ('' o '../'). */
export const pagina = ({ titulo, cuerpo, origen = '', raiz = '', fecha = new Date() }) => `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="Plappin docs-html ${VERSION_PLANTILLA}">
<title>${escapar(titulo)} · Plappin</title>
<style>${CSS}</style>
</head>
<body>
<div class="pagina">
<header class="cabecera"><a href="${raiz}index.html">Plappin · Documentación</a>${origen ? `<span>${escapar(origen)}</span>` : ''}</header>
<main class="documento">
${cuerpo}
</main>
<footer class="pie">Generado el ${fechaLarga(fecha)}${origen ? ` a partir de <code>${escapar(origen)}</code>` : ''}</footer>
</div>
</body>
</html>
`;

/** Bloque de un diagrama: el SVG o, si no se pudo renderizar, su código con un aviso. */
export const bloqueDiagrama = (svg, codigo) => (svg
  ? `<figure class="diagrama">${svg}</figure>`
  : `<div class="diagrama diagrama--pendiente"><p class="diagrama__aviso">Diagrama sin renderizar</p><pre><code>${escapar(codigo)}</code></pre></div>`);
