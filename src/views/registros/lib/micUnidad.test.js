// @vitest-environment happy-dom
/* ============================================================
   REGISTROS · Microbiología · la UNIDAD de los UFC en la captura y su PDF (2026-12-18, usuario: «La unidad de cada formato»)

   La captura (Nuevo análisis, Reporte y PDF) rotulaba «UFC/mL» para todo, aunque el tablero distingue UFC/mL, UFC/g y
   UFC/placa desde H-011: un hisopado (por placa) o una artemia (por gramo) salían «por mL». Ahora cada formato lleva su
   unidad junto al nombre, y la ayuda de la captura dice la del formato elegido.

   🔑 Dos tablas, una regla: la del motor (`micUnidadUFC`, engine.js e index (8)) y la del tablero (`unidadUFC`,
   src/views/microbiologia/data.js) tienen que decir lo MISMO para cada formato y tipo de muestra, o la captura y el
   tablero rotularían distinto el mismo análisis. Esta prueba las compara formato a formato. Datos FICTICIOS.
   ============================================================ */
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { unidadUFC } from '../../microbiologia/data.js';

const ENGINE = join(process.cwd(), 'public/registros/engine.js');
const SHELL = join(process.cwd(), 'src/views/registros/shell.html');
const EXPORTAR = ['MIC_FORMATS', 'micUnidadUFC', 'micUnidadesTxt', 'micUnidadesPosiblesTxt', 'renderMicNuevo', 'micTypeSet',
  'loadMicDraft', 'saveMicDraft', 'downloadMicPDF', 'renderMicReporte'];
const H = {};
const paginas = [];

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
    + EXPORTAR.map((n) => `try{ H[${JSON.stringify(n)}] = ${n}; }catch(_){}`).join('\n')
    + '\ntry{ H.setToast=function(f){toast=f;}; }catch(_){}\n})();';
  globalThis.__ENG = H;
  new Function('window', 'document', 'localStorage', 'globalThis', readFileSync(ENGINE, 'utf8') + epilogo)(
    window, document, globalThis.localStorage, globalThis,
  );
  H.setToast(() => {});
  window.open = () => ({ document: { write: (s) => paginas.push(String(s)), close() {}, title: '' } });
});

const TIPOS = ['', 'Agua', 'agua de mar', 'Animal', 'Animal (larvas)', 'Hepatopáncreas', 'Superficie', 'Agua limpia y mar'];

describe('la unidad de los UFC: el motor dice lo mismo que el tablero', () => {
  it('🔴 para CADA formato de la captura y cada tipo de muestra', () => {
    const formatos = Object.keys(H.MIC_FORMATS);
    expect(formatos.length, 'el fixture ejerce algo: la captura tiene formatos').toBeGreaterThan(10);
    for (const f of formatos) {
      for (const t of TIPOS) expect(H.micUnidadUFC(f, t), `${f} · «${t}»`).toBe(unidadUFC(f, t));
    }
  });

  it('la regla, con ejemplos: el agua por mL, el animal por gramo, la superficie por placa', () => {
    expect(H.micUnidadUFC('reservorios', '')).toBe('UFC/mL');
    expect(H.micUnidadUFC('artemia', '')).toBe('UFC/g');
    expect(H.micUnidadUFC('hisopados', '')).toBe('UFC/placa');
    expect(H.micUnidadUFC('larv-muestra', 'Agua')).toBe('UFC/mL');
    expect(H.micUnidadUFC('larv-muestra', 'Animal')).toBe('UFC/g');
    expect(H.micUnidadUFC('externas', '')).toBe('UFC');
  });

  it('las unidades de un formato: las de sus filas, en orden; antes de teclear, las posibles', () => {
    expect(H.micUnidadesTxt('larv-muestra', [{ tipoMuestra: 'Animal' }, { tipoMuestra: 'Agua' }])).toBe('UFC/mL · UFC/g');
    expect(H.micUnidadesTxt('artemia', [{}])).toBe('UFC/g');
    expect(H.micUnidadesPosiblesTxt('larv-muestra')).toBe('UFC/mL o UFC/g');
    expect(H.micUnidadesPosiblesTxt('hisopados')).toBe('UFC/placa');
  });
});

describe('la captura y su PDF rotulan la unidad de cada formato', () => {
  const borrador = () => {
    localStorage.clear();
    H.micTypeSet('bact');
    const d = H.loadMicDraft();
    d.meta = Object.assign({}, d.meta, { fechaMuestreo: '2026-01-05', corrida: '10' });
    d.sections = { artemia: { rows: [{ modulo: '1', vamar: '12' }] }, hisopados: { rows: [{ vamar: '3' }] } };
    return d;
  };

  it('🔴 el PDF: cada formato con SU unidad, y ningún «UFC/mL» para una artemia o un hisopado', () => {
    paginas.length = 0;
    H.downloadMicPDF(borrador());
    expect(paginas, 'el fixture ejerce algo: se escribió el PDF').toHaveLength(1);
    const p = paginas[0];
    expect(p).toContain('Larvicultura · Artemia · UFC/g');
    expect(p).toMatch(/Hisopados[^<]* · UFC\/placa/);
    expect(p, 'queda un «UFC/mL» en un PDF sin ningún formato de agua').not.toContain('UFC/mL');
  });

  it('🔴 el Reporte en pantalla, igual', () => {
    const d = borrador(); H.saveMicDraft(d);
    H.renderMicReporte();
    const txt = document.getElementById('fp-micrep').textContent;
    expect(txt).toContain('Larvicultura · Artemia · UFC/g');
    expect(txt).not.toContain('UFC/mL');
  });

  it('🔴 la ayuda del Nuevo análisis dice la unidad del formato elegido', () => {
    const d = borrador(); d.activeFmt = 'artemia'; H.saveMicDraft(d);
    H.renderMicNuevo();
    const txt = document.getElementById('fp-micnuevo').textContent;
    expect(txt).toContain('UFC/g = conteo × factor');
  });
});
