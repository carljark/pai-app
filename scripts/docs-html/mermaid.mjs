// Diagramas mermaid → SVG con mermaid-cli y el Chrome del sistema (plan 280).
// Un solo navegador para todos los diagramas, caché por contenido y, si no hay Chrome
// o el diagrama no es válido, `null` para que el generador lo muestre como código.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/** Cambia si cambia la forma de renderizar, para invalidar la caché. */
export const VERSION_MERMAID = 1;
const CHROME = ['/usr/bin/google-chrome-stable', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
const CONFIG = { theme: 'neutral', fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' };

export const buscarChrome = (candidatos = CHROME) =>
  [process.env.CHROME_PATH, ...candidatos].find((ruta) => ruta && fs.existsSync(ruta)) ?? null;

export const hashDiagrama = (codigo) =>
  crypto.createHash('sha256').update(`${VERSION_MERMAID}\n${codigo}`).digest('hex');

const lanzar = async (chrome) => {
  const { default: puppeteer } = await import('puppeteer');
  return puppeteer.launch({ executablePath: chrome, args: ['--no-sandbox'], headless: true });
};

const dibujar = async (navegador, codigo, id) => {
  const { renderMermaid } = await import('@mermaid-js/mermaid-cli');
  const { data } = await renderMermaid(navegador, codigo, 'svg', {
    backgroundColor: 'transparent', mermaidConfig: CONFIG, fontEmbed: false, svgId: id,
  });
  return Buffer.from(data).toString('utf8');
};

/**
 * Crea un renderizador con caché en `cacheDir`. `chrome` es la ruta del navegador (null: sin render).
 * `render(codigo)` devuelve `{ svg }` o `{ error }`; `cerrar()` libera el navegador si se llegó a abrir.
 */
export const crearRenderizador = ({ cacheDir, chrome = buscarChrome() }) => {
  let navegador = null;
  fs.mkdirSync(cacheDir, { recursive: true });
  const render = async (codigo) => {
    const hash = hashDiagrama(codigo);
    const archivo = path.join(cacheDir, `${hash}.svg`);
    if (fs.existsSync(archivo)) return { svg: fs.readFileSync(archivo, 'utf8') };
    // Un diagrama inválido se recuerda para no relanzar Chrome en cada generación
    if (fs.existsSync(`${archivo}.error`)) return { error: fs.readFileSync(`${archivo}.error`, 'utf8') };
    if (!chrome) return { error: 'no hay Chrome' };
    try {
      navegador ??= await lanzar(chrome);
      const svg = await dibujar(navegador, codigo, `mermaid-${hash.slice(0, 12)}`);
      fs.writeFileSync(archivo, svg);
      return { svg };
    } catch (error) {
      const motivo = String(error?.message ?? error).split('\n')[0];
      fs.writeFileSync(`${archivo}.error`, motivo);
      return { error: motivo };
    }
  };
  const cerrar = async () => { await navegador?.close(); navegador = null; };
  return { render, cerrar, conChrome: Boolean(chrome) };
};
