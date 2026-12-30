// @vitest-environment happy-dom
/* ============================================================
   COMPARAR TANQUES · la supervivencia, con la regla oficial (A22; 2026-12-29, usuario: «Sí, regla oficial»)

   LO QUE PASABA: tomaba la columna «Supervivencia» de la hoja, que puede no coincidir con los conteos, y promediaba los %
   de los tanques. Ahora sale de la población, como en el resto del Supervisor. Datos ficticios.
   ============================================================ */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const graficos = {};
vi.mock('../../core/charts.js', () => ({
  makeChart: (id, cfg) => { graficos[id] = cfg; return null; }, destroyChart: () => {}, destroyAllCharts: () => {}, Chart: class {},
}));

import { store } from '../../core/store.js';
import { compareTanksButtonHTML, compareTanksModalHTML, setupCompareTanks } from './compareTanks.js';

// La columna dice 99 siempre: si vuelve a usarse, se ve.
const L = (cor, tq, fecha, pob, lote = 'AB') => ({ _SheetOrigin: 'Larvicultura', 'Módulo': 'M01', Corrida: cor, Tanque: tq, Fecha: fecha, Lote: lote, 'Población': String(pob), Supervivencia: '99' });
const FILAS = [
  L('573', 'TQ1', '01/06/2026', 1000), L('573', 'TQ1', '02/06/2026', 900), L('573', 'TQ1', '03/06/2026', 0),
  L('573', 'TQ2', '01/06/2026', 3000), L('573', 'TQ2', '02/06/2026', 1500), L('573', 'TQ2', '03/06/2026', 1500, 'CD'),
  L('574', 'TQ1', '02/06/2026', 500), L('574', 'TQ1', '03/06/2026', 400),
];

function elegir(sel, val) {
  const opt = [...sel.options].find((o) => o.value === val);
  if (!opt) throw new Error('sin opción ' + val);
  [...sel.options].forEach((o) => { o.selected = o === opt; o.removeAttribute('selected'); });
  opt.setAttribute('selected', 'selected');
  sel.dispatchEvent(new Event('change'));
}
function comparar(modo, a, b) {
  const root = document.createElement('div');
  document.body.appendChild(root);
  root.innerHTML = compareTanksButtonHTML() + compareTanksModalHTML();
  setupCompareTanks(root);
  root.querySelector('[data-ctt-open]').click();
  root.querySelector(`[data-ctmode="${modo}"]`).click();
  elegir(root.querySelector('[data-ct="var"]'), 'sv');
  const attr = { lote: 'ctlote', corrida: 'ctcor' }[modo];
  [['A', a], ['B', b]].forEach(([s, v]) => {
    if (attr) elegir(root.querySelector(`[data-${attr}="${s}"]`), v);
    else ['mod', 'cor', 'tq'].forEach((k, i) => elegir(root.querySelector(`[data-ct="${s}.${k}"]`), v[i]));
  });
  root.querySelector('[data-ct-generate]').click();
  const { labels, datasets } = graficos.cttLine.data;
  return { labels, a: datasets[0].data, b: datasets[1].data };
}

beforeEach(() => { document.body.innerHTML = ''; delete graficos.cttLine; store.globalData = FILAS; });

describe('Comparar Tanques · supervivencia oficial', () => {
  it('🔴 por tanque: conteo ÷ siembra, no la columna; el 0 cuenta y el día de la siembra no aporta', () => {
    const r = comparar('tank', ['M01', '573', 'TQ1'], ['M01', '573', 'TQ2']);
    expect(r.labels).toEqual(['02/06/2026', '03/06/2026']);
    expect(r.a).toEqual([90, 0]);
    expect(r.b).toEqual([50, 50]);
  });

  it('🔴 por corrida: Σ conteos ÷ Σ siembra, no el promedio de los porcentajes', () => {
    const r = comparar('corrida', '573', '574');
    expect(r.a).toEqual([60, 37.5]);      // (900 + 1500) / 4000; el promedio daría 70
    expect(r.b).toEqual([null, 80]);
  });

  it('🔴 el «TQ1» de dos corridas del mismo lote son dos tanques', () => {
    const r = comparar('lote', 'AB', 'CD');
    expect(r.labels).toEqual(['02/06/2026', '03/06/2026']);
    expect(r.a[1]).toBeCloseTo((0 + 1500 + 400) / 4500 * 100, 6);
  });

  it('🔴 una fila de fecha futura no entra en la serie (punto 13, 2026-12-30)', () => {
    const lejos = '03/06/' + (new Date().getFullYear() + 1);
    store.globalData = [...FILAS, L('573', 'TQ1', lejos, 950)];
    const r = comparar('tank', ['M01', '573', 'TQ1'], ['M01', '573', 'TQ2']);
    expect(r.labels).toEqual(['02/06/2026', '03/06/2026']);
    expect(r.a).toEqual([90, 0]);
  });

  it('🔴 un tanque que cambia de lote se mide desde su siembra', () => {
    expect(comparar('lote', 'AB', 'CD').b).toEqual([null, 50]);
  });
});
