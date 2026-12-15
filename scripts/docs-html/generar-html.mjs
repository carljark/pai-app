#!/usr/bin/env node
// Genera HTML autocontenido a partir de los Markdown del repositorio (plan 280).
//   npm run docs:html                      → todo documentation/, planes/ y tareas/, más html/index.html
//   npm run docs:html -- ruta/doc.md ...   → solo esos documentos
//   --force                                → regenera aunque no hayan cambiado
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CARPETAS, convertir, escapar, extraerTitulo, marcadorMermaid } from './markdown.mjs';
import { VERSION_PLANTILLA, bloqueDiagrama, pagina } from './plantilla.mjs';
import { VERSION_MERMAID, crearRenderizador } from './mermaid.mjs';

const RAIZ_REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const NOMBRES_SECCION = { documentation: 'Documentación', planes: 'Planes', tareas: 'Tareas' };

/** Markdown de las carpetas documentadas, como rutas relativas al repositorio. */
export const listarDocumentos = (raiz) => CARPETAS.flatMap((carpeta) => {
  const dir = path.join(raiz, carpeta);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { recursive: true })
    .filter((archivo) => String(archivo).endsWith('.md'))
    .map((archivo) => path.posix.join(carpeta, String(archivo).split(path.sep).join('/')))
    .sort();
});

const hashFuente = (markdown) =>
  crypto.createHash('sha256').update(`${VERSION_PLANTILLA}.${VERSION_MERMAID}\n${markdown}`).digest('hex');
const rutaSalida = (salida, origen) => path.join(salida, origen.replace(/\.md$/, '.html'));
const subirHastaRaiz = (origen) => '../'.repeat(origen.split('/').length - 1);

const leerManifiesto = (archivo) => (fs.existsSync(archivo) ? JSON.parse(fs.readFileSync(archivo, 'utf8')) : {});

/** Sustituye los marcadores de los diagramas por su SVG (o su código, si no hay render). */
const insertarDiagramas = async (html, diagramas, renderizador, origen) => {
  let resultado = html;
  let pendientes = 0;
  for (const [indice, codigo] of diagramas.entries()) {
    const { svg, error } = await renderizador.render(codigo);
    if (error) {
      pendientes++;
      console.warn(`[docs-html] ${origen}: diagrama ${indice + 1} sin renderizar (${error})`);
    }
    resultado = resultado.replace(marcadorMermaid(indice), bloqueDiagrama(svg, codigo));
  }
  return { html: resultado, pendientes };
};

/** Convierte un documento y lo escribe. Devuelve el número de diagramas sin renderizar. */
const convertirDocumento = async ({ raiz, salida, origen, renderizador, fecha, markdown }) => {
  const { html, diagramas, titulo } = convertir(markdown, { raiz, origen });
  const { html: cuerpo, pendientes } = await insertarDiagramas(html, diagramas, renderizador, origen);
  const destino = rutaSalida(salida, origen);
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.writeFileSync(destino, pagina({ titulo, cuerpo, origen, raiz: subirHastaRaiz(origen), fecha }));
  return pendientes;
};

/** Procesa un documento si ha cambiado (o con `force`). Devuelve 'generado', 'omitido' o 'pendiente'. */
const procesar = async (opciones, origen, manifiesto) => {
  const markdown = fs.readFileSync(path.join(opciones.raiz, origen), 'utf8');
  const hash = hashFuente(markdown);
  const previo = manifiesto[origen];
  // Si faltó Chrome, se reintenta en cuanto lo haya; los diagramas inválidos ya quedan en caché
  const conChrome = opciones.renderizador.conChrome !== false;
  const reintentar = previo?.sinChrome && conChrome;
  const intacto = previo?.hash === hash && !reintentar && fs.existsSync(rutaSalida(opciones.salida, origen));
  if (intacto && !opciones.force) return previo.pendientes ? 'pendiente' : 'omitido';
  const pendientes = await convertirDocumento({ ...opciones, origen, markdown });
  manifiesto[origen] = { hash, pendientes, sinChrome: pendientes > 0 && !conChrome };
  return pendientes ? 'pendiente' : 'generado';
};

const numeroDe = (origen) => Number(path.posix.basename(origen).match(/^(\d+)_/)?.[1] ?? NaN);

const entradaIndice = (raiz, origen) => {
  const titulo = extraerTitulo(fs.readFileSync(path.join(raiz, origen), 'utf8'), origen);
  const numero = numeroDe(origen);
  const etiqueta = Number.isNaN(numero) ? '' : `<span class="indice__numero">${numero}</span>`;
  return `<li>${etiqueta}<a href="${escapar(origen.replace(/\.md$/, '.html'))}">${escapar(titulo)}</a></li>`;
};

/** Orden del índice: planes y tareas por número descendente; la documentación, alfabética. */
const ordenar = (documentos) => [...documentos].sort((a, b) => {
  const [na, nb] = [numeroDe(a), numeroDe(b)];
  if (Number.isNaN(na) || Number.isNaN(nb)) return Number.isNaN(na) - Number.isNaN(nb) || a.localeCompare(b);
  return nb - na;
});

/** Escribe `html/index.html` con las tres secciones. */
export const escribirIndice = ({ raiz, salida, documentos, fecha = new Date() }) => {
  const secciones = CARPETAS.map((carpeta) => {
    const propios = ordenar(documentos.filter((origen) => origen.startsWith(`${carpeta}/`)));
    if (!propios.length) return '';
    return `<h2>${NOMBRES_SECCION[carpeta]} (${propios.length})</h2>\n<ul>\n${propios.map((o) => entradaIndice(raiz, o)).join('\n')}\n</ul>`;
  });
  const cuerpo = `<div class="indice"><h1>Documentación de Plappin</h1>\n${secciones.join('\n')}</div>`;
  fs.mkdirSync(salida, { recursive: true });
  fs.writeFileSync(path.join(salida, 'index.html'), pagina({ titulo: 'Documentación', cuerpo, fecha }));
};

/**
 * Genera los documentos indicados (o todos, con índice). Devuelve el resumen y las rutas escritas.
 * `renderizador` permite sustituir el de mermaid (tests); por defecto usa el Chrome del sistema.
 */
export const generar = async ({ raiz = RAIZ_REPO, salida = path.join(raiz, 'html'), archivos = [], force = false,
  renderizador, fecha = new Date() } = {}) => {
  const cacheDir = path.join(raiz, '.cache', 'docs-html');
  const render = renderizador ?? crearRenderizador({ cacheDir });
  const archivoManifiesto = path.join(cacheDir, 'manifiesto.json');
  const manifiesto = leerManifiesto(archivoManifiesto);
  const documentos = archivos.length ? archivos : listarDocumentos(raiz);
  const resumen = { generado: [], omitido: [], pendiente: [] };
  try {
    for (const origen of documentos) resumen[await procesar({ raiz, salida, renderizador: render, force, fecha }, origen, manifiesto)].push(origen);
  } finally {
    await render.cerrar?.();
  }
  fs.mkdirSync(cacheDir, { recursive: true });
  fs.writeFileSync(archivoManifiesto, JSON.stringify(manifiesto, null, 1));
  if (!archivos.length) escribirIndice({ raiz, salida, documentos, fecha });
  return { ...resumen, salidas: documentos.map((origen) => rutaSalida(salida, origen)) };
};

/** Normaliza los argumentos de la línea de comandos a rutas relativas al repositorio. */
export const leerArgumentos = (argv, raiz = RAIZ_REPO, cwd = process.env.INIT_CWD ?? process.cwd()) => {
  const force = argv.includes('--force');
  const archivos = argv.filter((arg) => !arg.startsWith('--')).map((arg) => {
    const relativa = path.relative(raiz, path.resolve(cwd, arg)).split(path.sep).join('/');
    if (!relativa.endsWith('.md') || relativa.startsWith('..') || !fs.existsSync(path.join(raiz, relativa))) {
      throw new Error(`No es un Markdown del repositorio: ${arg}`);
    }
    return relativa;
  });
  return { force, archivos };
};

const principal = async () => {
  const { force, archivos } = leerArgumentos(process.argv.slice(2));
  const { generado, omitido, pendiente, salidas } = await generar({ archivos, force });
  console.log(`[docs-html] ${generado.length} generados, ${omitido.length} sin cambios, ${pendiente.length} con diagramas sin renderizar.`);
  if (pendiente.length) console.log(`[docs-html] Sin renderizar: ${pendiente.join(', ')}`);
  console.log(archivos.length ? salidas.join('\n') : path.join(RAIZ_REPO, 'html', 'index.html'));
};

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  principal().catch((error) => { console.error(`[docs-html] ${error.message}`); process.exitCode = 1; });
}
