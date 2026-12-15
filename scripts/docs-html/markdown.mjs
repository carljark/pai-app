// Conversión de Markdown a HTML para las páginas autocontenidas (plan 280).
// Los bloques mermaid se sustituyen por marcadores que el generador rellena con su SVG.
import path from 'node:path';
import fs from 'node:fs';
import { Marked } from 'marked';
import { gfmHeadingId } from 'marked-gfm-heading-id';
import markedKatex from 'marked-katex-extension';

/** Carpetas cuyos Markdown se convierten; un enlace a ellas apunta a su HTML. */
export const CARPETAS = ['documentation', 'planes', 'tareas'];
export const GITHUB_BLOB = 'https://github.com/carljark/pai-app/blob/main/';
export const marcadorMermaid = (indice) => `<!--mermaid:${indice}-->`;

const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
const PELIGROSO = /<script\b[\s\S]*?<\/script\s*>|<(?:script|link|iframe|object|embed|base|meta)\b[^>]*>/gi;

export const escapar = (texto) =>
  String(texto).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const esExterno = (href) => /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(href);

/** Ruta del repositorio a la que apunta un enlace relativo de `origen` (o null si sale del repo). */
export const resolverRuta = (origen, href) => {
  const destino = path.posix.normalize(path.posix.join(path.posix.dirname(origen), href));
  return destino.startsWith('..') ? null : destino;
};

/** Reescribe un enlace relativo: a otro documento convertido → su .html; a cualquier otro archivo → GitHub. */
export const reescribirEnlace = (origen, href) => {
  if (!href || esExterno(href)) return href;
  const [ruta, ancla = ''] = href.split('#');
  const destino = resolverRuta(origen, decodeURI(ruta));
  if (!destino) return href;
  const sufijo = ancla ? `#${ancla}` : '';
  if (destino.endsWith('.md') && CARPETAS.includes(destino.split('/')[0])) {
    return `${ruta.replace(/\.md$/, '.html')}${sufijo}`;
  }
  return `${GITHUB_BLOB}${encodeURI(destino)}${sufijo}`;
};

/** Imagen local como data URI; las remotas se convierten en un enlace para no cargar nada de fuera. */
const renderizarImagen = (raiz, origen, { href, text }) => {
  const destino = esExterno(href) ? null : resolverRuta(origen, decodeURI(href));
  const mime = destino && MIME[path.extname(destino).toLowerCase()];
  const archivo = destino && path.join(raiz, destino);
  if (!mime || !fs.existsSync(archivo)) return `<a href="${escapar(href)}">${escapar(text || href)}</a>`;
  const datos = fs.readFileSync(archivo).toString('base64');
  return `<img src="data:${mime};base64,${datos}" alt="${escapar(text)}">`;
};

/**
 * Importes como «0,253 $ por…»: como en Pandoc, `$…$` no es una fórmula si el contenido empieza o
 * acaba en espacio. Se registra después de KaTeX para que marked la pruebe antes.
 */
export const dolarLiteral = {
  name: 'dolarLiteral',
  level: 'inline',
  start: (src) => src.indexOf('$'),
  tokenizer(src) {
    if (src.startsWith('$$')) return undefined;
    const formula = src.match(/^\$((?:\\.|[^\\\n$])+?)\$/);
    if (formula && !/^\s|\s$/.test(formula[1])) return undefined;
    return src.startsWith('$') ? { type: 'dolarLiteral', raw: '$' } : undefined;
  },
  renderer: () => '$',
};

const crearMarked = (raiz, origen, diagramas) => {
  const marked = new Marked({ gfm: true });
  marked.use(gfmHeadingId(), markedKatex({ output: 'mathml', throwOnError: false }));
  marked.use({ extensions: [dolarLiteral] });
  marked.use({
    renderer: {
      code({ text, lang }) {
        if (lang?.trim() !== 'mermaid') return false;
        diagramas.push(text);
        return marcadorMermaid(diagramas.length - 1);
      },
      link({ href, title, tokens }) {
        const titulo = title ? ` title="${escapar(title)}"` : '';
        return `<a href="${escapar(reescribirEnlace(origen, href))}"${titulo}>${this.parser.parseInline(tokens)}</a>`;
      },
      image: (token) => renderizarImagen(raiz, origen, token),
      html: ({ text }) => text.replace(PELIGROSO, ''),
    },
  });
  return marked;
};

/** Título del documento: el primer encabezado de nivel 1, o el nombre del archivo. */
export const extraerTitulo = (markdown, origen) => {
  const linea = markdown.match(/^#\s+(.+?)\s*#*\s*$/m);
  return linea ? linea[1].replace(/[*_`]/g, '').trim() : path.basename(origen, '.md');
};

/** Convierte el Markdown de `origen` (ruta relativa al repo) y devuelve el HTML y los diagramas mermaid. */
export const convertir = (markdown, { raiz, origen }) => {
  const diagramas = [];
  const html = crearMarked(raiz, origen, diagramas)
    .parse(markdown)
    .replace(/<table>/g, '<div class="tabla"><table>')
    .replace(/<\/table>/g, '</table></div>');
  return { html, diagramas, titulo: extraerTitulo(markdown, origen) };
};
