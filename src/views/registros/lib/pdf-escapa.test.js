// @vitest-environment happy-dom
/* ============================================================
   REGISTROS · los PDF ESCAPAN lo tecleado (T2.11, 2026-12-18)

   El PDF de una ficha se escribe con `document.write` en una ventana del MISMO origen que la app. `pdfVal`
   ponía cada valor tal cual, y en Calidad de agua las Observaciones son texto libre: un «<img onerror=…>»
   tecleado ahí se EJECUTABA al abrir el PDF, con acceso a lo guardado en el equipo. Igual la Fecha de la
   cabecera de las fichas y el título del PDF de Desinfección. Ahora salen como texto.

   Se arranca el motor ENTERO y se intercepta la ventana: lo que se comprueba es la página que se escribe.
   Datos FICTICIOS.
   ============================================================ */
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ENGINE = join(process.cwd(), 'public/registros/engine.js');
const SHELL = join(process.cwd(), 'src/views/registros/shell.html');
const EXPORTAR = ['downloadPDF', 'downloadDesinfeccionPDF', 'pdfVal', 'FICHAS', 'saveE'];
const H = {};
const paginas = [];
const MALO = '<img src=x onerror="alert(1)">';

beforeAll(async () => {
  if (typeof globalThis.localStorage === 'undefined') {
    const m = new Map();
    globalThis.localStorage = {
      getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)),
      removeItem: (k) => m.delete(k), clear: () => m.clear(),
      key: (i) => Array.from(m.keys())[i] ?? null, get length() { return m.size; },
    };
  }
  const seguridad = await import('./security.js');
  const modulos = await import('./modules.js');
  const repro = await import('./reproductivo.data.js');
  window.__rgLib = { ...seguridad, ...modulos, ...repro };

  const host = document.createElement('div');
  host.className = 'registros-app';
  host.innerHTML = readFileSync(SHELL, 'utf8');
  document.body.appendChild(host);

  const epilogo = '\n;(function(){ var H = globalThis.__ENG;\n'
    + EXPORTAR.map((n) => 'try{ H[' + JSON.stringify(n) + '] = ' + n + '; }catch(_){}').join('\n')
    + '\ntry{ H.setToast=function(f){toast=f;}; }catch(_){}'
    + '\ntry{ H.setVista=function(m,t){ curMod=m; curTab=t; }; }catch(_){}\n})();';
  globalThis.__ENG = H;
  new Function('window', 'document', 'localStorage', 'globalThis', readFileSync(ENGINE, 'utf8') + epilogo)(
    window, document, globalThis.localStorage, globalThis,
  );
  H.setToast(() => {});
  /* La ventana del PDF: se guarda lo que se escribe en ella. */
  window.open = () => ({ document: { write: (s) => paginas.push(String(s)), close() {}, title: '' } });
});

beforeEach(() => { paginas.length = 0; localStorage.clear(); });

describe('T2.11 · los PDF no ejecutan lo tecleado', () => {
  it('🔴 Calidad de agua: una Observación con HTML sale como TEXTO, y la Fecha de la cabecera también', () => {
    H.setVista(3, 'calagua');
    expect(H.FICHAS, 'la ficha tiene PDF').toContain('calagua');
    H.downloadPDF('calagua', { fecha: '<b>2026-01-05</b>', corrida: '10', e_0: 'Z1', ob_0: MALO });
    expect(paginas, 'el fixture ejerce algo: se escribió la página del PDF').toHaveLength(1);
    const p = paginas[0];
    expect(p, 'la observación entra cruda: se ejecutaría').not.toContain(MALO);
    expect(p).toContain('&lt;img src=x onerror=');
    expect(p, 'la fecha entra cruda').not.toContain('<b>2026-01-05</b>');
    expect(p).toContain('&lt;b&gt;2026-01-05&lt;/b&gt;');
    expect(p, 'lo normal sigue saliendo igual').toContain('<td>Z1</td>');
  });

  it('un valor vacío sigue saliendo como «—», no como texto escapado', () => {
    expect(H.pdfVal('')).toBe('<span class="empty">—</span>');
    expect(H.pdfVal(null)).toBe('<span class="empty">—</span>');
    expect(H.pdfVal(12.5)).toBe('12.5');
  });

  it('🔴 Desinfección: la Fecha del título sale como TEXTO', () => {
    H.setVista(3, 'calidad');   // con la pestaña de Desinfección ABIERTA leería el formulario en pantalla, no lo guardado
    expect(H.saveE(3, 'desinfeccion', { fecha: '</title>' + MALO, _tipo: '1' }), 'se guardó la ficha').toBe(true);
    H.downloadDesinfeccionPDF();
    expect(paginas, 'el fixture ejerce algo: se escribió la página del PDF').toHaveLength(1);
    expect(paginas[0]).not.toContain(MALO);
    expect(paginas[0]).toContain('&lt;/title&gt;&lt;img src=x');
  });
});
