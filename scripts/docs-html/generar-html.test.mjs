// Tests del generador de HTML autocontenido (plan 280): node --test scripts/docs-html/
// No necesitan Chrome: el render de mermaid se sustituye por uno simulado.
import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { convertir, reescribirEnlace, GITHUB_BLOB } from './markdown.mjs';
import { pagina, bloqueDiagrama } from './plantilla.mjs';
import { crearRenderizador, hashDiagrama } from './mermaid.mjs';
import { generar, leerArgumentos, listarDocumentos } from './generar-html.mjs';

const MERMAID = 'graph TD\n  A --> B';
const DOC = `# Título del documento

| Col | Otra |
|---|---|
| \`x\` | y |

Ver [el plan](../planes/001_plan_x.md#riesgos), [el código](../backend/src/server.ts) y [la web](https://plappin.org).

\`\`\`mermaid
${MERMAID}
\`\`\`

<script>alert(1)</script>

Fórmula $A_1$ y bloque:

$$x^2$$

Coste: 0,6 $. La otra costó 0,25 $ por actividad.
`;

let raiz;
const escribir = (ruta, texto) => {
  fs.mkdirSync(path.dirname(path.join(raiz, ruta)), { recursive: true });
  fs.writeFileSync(path.join(raiz, ruta), texto);
};
const leer = (ruta) => fs.readFileSync(path.join(raiz, ruta), 'utf8');
const simulado = (svg = '<svg id="m"></svg>') => {
  const llamadas = [];
  return { llamadas, conChrome: true, render: async (codigo) => { llamadas.push(codigo); return svg ? { svg } : { error: 'mal' }; }, cerrar: async () => {} };
};

beforeEach(() => {
  raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'docs-html-'));
  escribir('documentation/guia.md', DOC);
  escribir('planes/001_plan_x.md', '# Plan 1\n\n## Riesgos\n');
  escribir('tareas/9_tarea_nueve.md', '# Tarea 9\n');
  escribir('tareas/10_tarea_diez.md', '# Tarea 10\n');
});
afterEach(() => fs.rmSync(raiz, { recursive: true, force: true }));

describe('conversión de Markdown', () => {
  test('un documento genera un único HTML sin dependencias externas', () => {
    const { html, titulo, diagramas } = convertir(DOC, { raiz, origen: 'documentation/guia.md' });
    const completo = pagina({ titulo, cuerpo: html, origen: 'documentation/guia.md', raiz: '../' });
    assert.equal(titulo, 'Título del documento');
    assert.deepEqual(diagramas, [MERMAID]);
    assert.doesNotMatch(completo, /<script|<link|@import|@font-face/i);
    assert.doesNotMatch(completo, /src="https?:/);
    assert.match(completo, /<div class="tabla"><table>/);
    assert.match(completo, /<meta name="viewport"/);
  });

  test('las fórmulas salen en MathML y los importes con $ se quedan como texto', () => {
    const { html } = convertir(DOC, { raiz, origen: 'documentation/guia.md' });
    assert.equal((html.match(/<math/g) ?? []).length, 2);
    assert.match(html, /0,6 \$\. La otra costó 0,25 \$ por actividad/);
  });

  test('los enlaces entre documentos siguen funcionando', () => {
    assert.equal(reescribirEnlace('documentation/guia.md', '../planes/001_plan_x.md#riesgos'), '../planes/001_plan_x.html#riesgos');
    assert.equal(reescribirEnlace('tareas/9.md', '10_tarea_diez.md'), '10_tarea_diez.html');
    assert.equal(reescribirEnlace('documentation/guia.md', '../backend/src/server.ts'), `${GITHUB_BLOB}backend/src/server.ts`);
    assert.equal(reescribirEnlace('documentation/guia.md', '../AGENTS.md'), `${GITHUB_BLOB}AGENTS.md`);
    assert.equal(reescribirEnlace('documentation/guia.md', 'https://plappin.org'), 'https://plappin.org');
    assert.equal(reescribirEnlace('documentation/guia.md', '#anclas'), '#anclas');
    assert.equal(reescribirEnlace('documentation/guia.md', '../../fuera.md'), '../../fuera.md');
  });

  test('las imágenes locales se incrustan y las remotas pasan a ser un enlace', () => {
    escribir('documentation/img/logo.png', 'PNG');
    const md = '![Logo](img/logo.png) ![Remota](https://example.com/a.png) ![Falta](img/no.png)';
    const { html } = convertir(md, { raiz, origen: 'documentation/guia.md' });
    assert.match(html, /<img src="data:image\/png;base64,UE5H" alt="Logo">/);
    assert.match(html, /<a href="https:\/\/example.com\/a.png">Remota<\/a>/);
    assert.doesNotMatch(html, /<img[^>]+https:/);
  });

  test('sin título de nivel 1 se usa el nombre del archivo', () => {
    assert.equal(convertir('Texto', { raiz, origen: 'tareas/5_sin_titulo.md' }).titulo, '5_sin_titulo');
  });
});

describe('diagramas', () => {
  test('sin render, el diagrama se muestra como código con un aviso', () => {
    const html = bloqueDiagrama(undefined, 'graph TD\n A-->B<x>');
    assert.match(html, /Diagrama sin renderizar/);
    assert.match(html, /A--&gt;B&lt;x&gt;/);
    assert.match(bloqueDiagrama('<svg></svg>', MERMAID), /<figure class="diagrama"><svg>/);
  });

  test('sin Chrome no se renderiza, y lo que hay en caché se reutiliza', async () => {
    const cacheDir = path.join(raiz, 'cache');
    const renderizador = crearRenderizador({ cacheDir, chrome: null });
    assert.deepEqual(await renderizador.render(MERMAID), { error: 'no hay Chrome' });
    fs.writeFileSync(path.join(cacheDir, `${hashDiagrama(MERMAID)}.svg`), '<svg>cache</svg>');
    fs.writeFileSync(path.join(cacheDir, `${hashDiagrama('mal')}.svg.error`), 'Parse error');
    assert.deepEqual(await renderizador.render(MERMAID), { svg: '<svg>cache</svg>' });
    assert.deepEqual(await renderizador.render('mal'), { error: 'Parse error' });
    await renderizador.cerrar();
  });
});

describe('generación', () => {
  test('generar todo crea las páginas y un índice ordenado', async () => {
    const renderizador = simulado();
    const resumen = await generar({ raiz, renderizador });
    assert.equal(resumen.generado.length, 4);
    const guia = leer('html/documentation/guia.html');
    assert.match(guia, /<figure class="diagrama"><svg id="m"><\/svg><\/figure>/);
    assert.match(guia, /href="\.\.\/index.html"/);
    const indice = leer('html/index.html');
    assert.ok(indice.indexOf('Tarea 10') < indice.indexOf('Tarea 9'));
    assert.match(indice, /Documentación \(1\)[\s\S]*Planes \(1\)[\s\S]*Tareas \(2\)/);
  });

  test('solo se regenera lo que cambia, salvo con --force', async () => {
    await generar({ raiz, renderizador: simulado() });
    const segunda = await generar({ raiz, renderizador: simulado() });
    assert.equal(segunda.omitido.length, 4);
    escribir('tareas/9_tarea_nueve.md', '# Tarea 9 cambiada\n');
    const tercera = await generar({ raiz, renderizador: simulado() });
    assert.deepEqual(tercera.generado, ['tareas/9_tarea_nueve.md']);
    assert.equal((await generar({ raiz, renderizador: simulado(), force: true })).generado.length, 4);
  });

  test('un diagrama sin Chrome se reintenta cuando hay Chrome', async () => {
    const sinChrome = { ...simulado(null), conChrome: false };
    const primera = await generar({ raiz, renderizador: sinChrome, archivos: ['documentation/guia.md'] });
    assert.deepEqual(primera.pendiente, ['documentation/guia.md']);
    assert.match(leer('html/documentation/guia.html'), /Diagrama sin renderizar/);
    assert.equal(fs.existsSync(path.join(raiz, 'html/index.html')), false);
    const conChrome = simulado();
    await generar({ raiz, renderizador: conChrome, archivos: ['documentation/guia.md'] });
    assert.equal(conChrome.llamadas.length, 1);
    assert.match(leer('html/documentation/guia.html'), /<svg id="m">/);
  });

  test('lista los Markdown y valida los argumentos', () => {
    assert.deepEqual(listarDocumentos(raiz), ['documentation/guia.md', 'planes/001_plan_x.md', 'tareas/10_tarea_diez.md', 'tareas/9_tarea_nueve.md']);
    assert.deepEqual(leerArgumentos(['planes/001_plan_x.md', '--force'], raiz, raiz), { force: true, archivos: ['planes/001_plan_x.md'] });
    assert.throws(() => leerArgumentos(['no-existe.md'], raiz, raiz), /No es un Markdown/);
    assert.throws(() => leerArgumentos(['../x.md'], raiz, raiz), /No es un Markdown/);
  });
});
