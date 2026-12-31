// @vitest-environment happy-dom
/* Punto 10 (2026-12-31, usuario: «Sólo el último día») · el semáforo de «Manejo de agua» juzga lo del ÚLTIMO DÍA con registro.
   Tomaba el último valor medido de cada variable, fuera del día que fuera: con espuma alta el día 1 y nada medido el 3, el
   tanque salía en alerta en Larvicultura y «Sin datos» en el Supervisor. `semaforoAgua.paridad.test.js` ata los cortes; aquí
   se ata QUÉ valores se juzgan, con las mismas filas por las dos vías. Cifras INVENTADAS. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../core/charts.js', () => ({
  makeChart: () => null, destroyChart: () => {}, destroyAllCharts: () => {}, Chart: class {},
}));

import { store } from '../../core/store.js';
import { larviculturaView } from './index.js';
import { buildMgmt } from './extra.js';
import { aguaSemaforo } from './status.js';
import { buildParamSection } from '../supervisor/params.js';
import { tankColorInfo } from '../../core/aguaColor.js';

globalThis.requestAnimationFrame = (cb) => { cb(); return 0; };

const fila = (fecha, v = {}) => ({ _SheetOrigin: 'Larvicultura', 'Módulo': 'M01', Corrida: '600', Tanque: 'TQ1', Fecha: fecha, 'Estadío': 'Z1', ...v });
const nivel = (filas) => aguaSemaforo(buildMgmt(filas).ult).level;
/** El nivel del grupo «agua» en el Supervisor, con el color como lo arma `tank.js`. */
const nivelSup = (filas) => {
  const conColor = [...filas].reverse().find((r) => r.Color);
  const color = conColor ? { ...tankColorInfo(conColor.Color), fecha: conColor.Fecha } : null;
  const d = document.createElement('div');
  d.innerHTML = buildParamSection(filas, 'larv', filas, color).html;
  const g = [...d.querySelectorAll('.lv-grp-sem')].find((n) => /agua/i.test(n.querySelector('.lv-grp-sem-status').textContent));
  if (!g) throw new Error('no está el grupo del agua');
  return g.className.match(/lv-grp-(rojo|ambar|verde|sin)/)[1];
};

const ALTA_ANTES = [fila('01/10/2026', { '% Espuma': '20', '% Suciedad': '40', Color: 'Negro verdoso' }), fila('03/10/2026', { '% Recambio': '30' })];

let root, errSpy;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 9, 10, 12));
  store.dateFrom = null; store.dateTo = null;
  document.body.innerHTML = '';
  root = document.createElement('div');
  document.body.appendChild(root);
  errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { store.globalData = []; errSpy.mockRestore(); vi.useRealTimers(); });

describe('punto 10 · el agua se juzga con lo del último día, en las dos vistas', () => {
  it.each([
    ['alta días antes y nada el último', ALTA_ANTES, 'sin'],
    ['alta días antes y bien el último', [ALTA_ANTES[0], fila('03/10/2026', { '% Espuma': '3', '% Suciedad': '2' })], 'verde'],
    ['suciedad alta antes, sólo espuma el último', [ALTA_ANTES[0], fila('03/10/2026', { '% Espuma': '12' })], 'ambar'],
    ['bien antes y alta el último', [fila('01/10/2026', { '% Espuma': '3' }), fila('03/10/2026', { '% Espuma': '20' })], 'rojo'],
    ['sólo el color, anómalo, el último', [fila('01/10/2026', { '% Espuma': '3' }), fila('03/10/2026', { Color: 'Negro verdoso' })], 'ambar'],
  ])('🔴 %s', (_, filas, esperado) => {
    expect(nivel(filas), 'Larvicultura').toBe(esperado);
    expect(nivelSup(filas), 'Supervisor').toBe(esperado);
  });

  it('una fecha posterior a hoy no es el último día', () => {
    const m = buildMgmt([fila('03/10/2026', { '% Espuma': '20' }), fila('03/10/2027', { '% Espuma': '3' })]);
    expect(m.ult).toMatchObject({ fecha: '03/10/2026', espuma: 20 });
    expect(buildMgmt([fila('03/10/2027', { '% Espuma': '3' })]).ult).toBeNull();
    expect(buildMgmt([]).ult).toBeNull();
  });

  it('🔴 en pantalla: la franja, gris; el pie sigue dando el último valor medido, con su fecha', () => {
    store.globalData = ALTA_ANTES;
    larviculturaView(root);
    for (const [nombre, val] of [['modulo', 'M01'], ['corrida', '600'], ['tanque', 'TQ1']]) {
      const s = root.querySelector(`[data-filter="${nombre}"]`);
      if (!s) continue;
      const o = [...s.options].find((x) => x.value === val);
      if (!o) throw new Error(`sin ${val} en ${nombre}`);
      [...s.options].forEach((x) => { x.selected = x === o; x.removeAttribute('selected'); });
      o.setAttribute('selected', 'selected');
      s.dispatchEvent(new window.Event('change', { bubbles: true }));
    }
    const f = [...root.querySelectorAll('.lq-sem')].find((n) => n.textContent.includes('Manejo de agua:'));
    expect(f.className).toContain('lq-sem-sin');
    expect(f.querySelector('.lq-sem-detail').textContent).toBe('Sin espuma, suciedad ni color el último día · Recambio 30.0%');
    const pie = [...root.querySelectorAll('.lq-mini-cap')].find((n) => n.textContent.includes('Espuma'));
    const fechas = [...pie.querySelectorAll('small')].map((n) => n.textContent);
    expect(fechas, 'espuma, suciedad y color, del día 1; el recambio es del último: sin fecha').toHaveLength(3);
    expect(pie.textContent).toContain('20.0% del ');
    expect(pie.textContent).toMatch(/Recambio 30\.0% \(prom/);
  });
});
