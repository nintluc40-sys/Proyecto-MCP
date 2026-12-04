// @vitest-environment happy-dom
/* Decisión del usuario (2026-12-03, «Todas por unidad») · las cuatro gráficas que SUMAN UFC (carga total por patógeno,
   matriz Patógeno × Ubicación, tendencias y colonias de la placa) sumaban UFC/mL, UFC/g y UFC/placa en una sola cifra,
   como hacía el KPI antes del punto 29. Ahora suman una sola unidad: con más de una en el filtro, la del selector
   (UFC/mL por omisión); con una sola, sin selector. Cifras INVENTADAS. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const charts = {};
vi.mock('../../core/charts.js', () => ({
  makeChart: (id, cfg) => { charts[id] = cfg; return null; },
  destroyChart: () => {}, destroyAllCharts: () => {}, Chart: class {},
}));

import { store } from '../../core/store.js';
import { porUnidad, unidadesDe, pathogenRecords } from './data.js';
import { microbiologiaView } from './index.js';

if (typeof globalThis.requestAnimationFrame !== 'function') {
  globalThis.requestAnimationFrame = (cb) => { cb(); return 0; };
}

const M = (f, o) => ({ _SheetOrigin: 'Microbiología', Corrida: '573', 'Módulo/Sala': '1', 'TQ/N°': '1', 'Fecha muestreo': f, ...o });
const dia = (f, k) => [
  M(f, { Formato: 'Larvicultura · Muestra', 'Tipo de muestra': 'Agua', 'V.Amarillos UFC': String(300 * k) }),
  M(f, { Formato: 'Larvicultura · Muestra', 'Tipo de muestra': 'Animal', 'V.Amarillos UFC': String(20 * k), 'V.Verdes UFC': String(5 * k) }),
  M(f, { Formato: 'Hisopados', 'V.Verdes UFC': String(7 * k) }),
];
const DOS_DIAS = [...dia('05/06/2026', 1), ...dia('06/06/2026', 2)];
const SOLO_AGUA = DOS_DIAS.filter((r) => r['Tipo de muestra'] === 'Agua');

describe('porUnidad (pura)', () => {
  const recs = pathogenRecords(dia('05/06/2026', 1));
  it('las unidades, en orden mL · g · placa', () => { expect(unidadesDe(recs)).toEqual(['UFC/mL', 'UFC/g', 'UFC/placa']); });
  it('con varias: la pedida; si no está, la primera (UFC/mL)', () => {
    expect(porUnidad(recs, 'UFC/g').records.map((r) => r.ufc)).toEqual([20, 5]);
    expect(porUnidad(recs, 'UFC/xx').unidad).toBe('UFC/mL');
    expect(porUnidad(recs, 'UFC/xx').records.map((r) => r.ufc)).toEqual([300]);
  });
  it('con una sola: esa, con todos sus registros, aunque se pida otra', () => {
    const g = recs.filter((r) => r.tipoMuestra === 'Animal');
    expect(porUnidad(g, 'UFC/mL')).toEqual({ unidades: ['UFC/g'], unidad: 'UFC/g', records: g });
    expect(porUnidad([], 'UFC/mL')).toEqual({ unidades: [], unidad: null, records: [] });
  });
});

let root, errSpy;
beforeEach(() => {
  Object.keys(charts).forEach((k) => delete charts[k]);
  const s0 = {};
  globalThis.localStorage = { getItem: (k) => (k in s0 ? s0[k] : null), setItem: (k, v) => { s0[k] = String(v); }, removeItem: (k) => { delete s0[k]; } };
  store.role = 'administrativo';
  store.currentView = 'microbiologia';
  document.body.innerHTML = '';
  errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  root = document.createElement('div');
  document.body.appendChild(root);
});
afterEach(() => { store.globalData = []; errSpy.mockRestore(); delete globalThis.localStorage; });

const clic = (sel) => { const el = root.querySelector(sel); expect(el, sel).toBeTruthy(); el.click(); };
function abrir(rows, ap, tab) {
  store.globalData = rows;
  microbiologiaView(root);
  clic('[data-mic-sub="bacteriologia"]');
  const a = root.querySelector(`[data-mic-ap="${ap}"]`);
  if (!a.classList.contains('is-active')) a.click();
  if (tab) clic(`[data-mic-petab="${tab}"]`);
  const ml = root.querySelector('[data-mic-ufcu="UFC/mL"]');   // el estado de la vista dura entre pruebas
  if (ml && !ml.classList.contains('is-on')) ml.click();
}
const unidades = () => [...root.querySelectorAll('[data-mic-ufcu]')].map((b) => b.dataset.micUfcu + (b.classList.contains('is-on') ? '*' : ''));
const carga = () => { const c = charts.micUfc; return Object.fromEntries(c.data.labels.map((l, i) => [l, c.data.datasets[0].data[i]])); };

describe('🧫 Carga total por patógeno', () => {
  it('🔴 con varias unidades: selector, y suma SÓLO la elegida (antes V. Amarillos = 300 + 20 + 600 + 40)', () => {
    abrir(DOS_DIAS, 'conglomerado');
    expect(unidades()).toEqual(['UFC/mL*', 'UFC/g', 'UFC/placa']);
    expect(Object.values(carga())).toEqual([900]);   // sólo agua: 300 + 600
    clic('[data-mic-ufcu="UFC/g"]');
    expect(unidades()).toEqual(['UFC/mL', 'UFC/g*', 'UFC/placa']);
    expect(Object.values(carga()).sort((a, b) => b - a)).toEqual([60, 15]);   // animal: V. Amarillos 20+40, V. Verdes 5+10
  });
  it('la ayuda de la gráfica dice la unidad (auditoría 04-12: decía «UFC» a secas)', () => {
    abrir(DOS_DIAS, 'conglomerado');
    const ayuda = () => charts.micUfc.options.plugins.tooltip.callbacks.label({ parsed: { x: 900 } });
    expect(ayuda().endsWith('UFC/mL')).toBe(true);
    clic('[data-mic-ufcu="UFC/g"]');
    expect(ayuda().endsWith('UFC/g')).toBe(true);
  });
  it('con una sola unidad: sin selector y la misma suma de siempre', () => {
    abrir(SOLO_AGUA, 'conglomerado');
    expect(unidades()).toEqual([]);
    expect(Object.values(carga())).toEqual([900]);
  });
});

describe('🗺️ Matriz Patógeno × Ubicación', () => {
  it('🔴 cada celda suma una sola unidad', () => {
    abrir(DOS_DIAS, 'petri', 'matriz');
    const celdas = () => [...root.querySelectorAll('.mic-mx-cell')].map((c) => c.textContent.trim());
    expect(unidades()).toEqual(['UFC/mL*', 'UFC/g', 'UFC/placa']);
    expect(celdas()).toEqual(['900']);
    clic('[data-mic-ufcu="UFC/placa"]');
    expect(celdas()).toEqual(['21']);   // hisopados: V. Verdes 7 + 14
  });
});

describe('🧫 Placa · colonias del día', () => {
  it('🔴 las colonias suman una sola unidad (antes V. Amarillos = 300 + 20 el mismo día)', () => {
    abrir(dia('05/06/2026', 1), 'petri', 'placa');
    const leyenda = () => [...root.querySelectorAll('.mic-pe-leg')].map((n) => n.querySelector('.mic-pe-leg-l').textContent.trim() + '=' + n.querySelector('.mic-pe-leg-v').textContent.trim());
    expect(unidades()).toEqual(['UFC/mL*', 'UFC/g', 'UFC/placa']);
    expect(leyenda()).toHaveLength(1);
    expect(leyenda()[0]).toMatch(/=300$/);
    clic('[data-mic-ufcu="UFC/g"]');
    expect(leyenda().map((t) => t.split('=')[1]).sort()).toEqual(['20', '5']);
  });
  it('«UFC máx» y «Dominante» dicen de qué unidad son cuando hay selector; con una sola, como siempre (auditoría 04-12)', () => {
    const rotulos = () => [...root.querySelectorAll('.mic-pe-st-l')].map((n) => n.textContent.trim());
    abrir(dia('05/06/2026', 1), 'petri', 'placa');
    expect(rotulos()).toEqual(expect.arrayContaining(['UFC máx (UFC/mL)', 'Dominante (UFC/mL)']));
    clic('[data-mic-ufcu="UFC/g"]');
    expect(rotulos()).toEqual(expect.arrayContaining(['UFC máx (UFC/g)', 'Dominante (UFC/g)']));
    abrir(SOLO_AGUA.slice(0, 1), 'petri', 'placa');
    expect(rotulos()).toEqual(expect.arrayContaining(['UFC máx', 'Dominante']));
  });
});

describe('📊 Tendencias', () => {
  it('🔴 la suma diaria es de una sola unidad', () => {
    abrir(DOS_DIAS, 'petri', 'tendencias');
    expect(unidades()).toEqual(['UFC/mL*', 'UFC/g', 'UFC/placa']);
    expect(charts.micTrendChart.data.datasets[0].data).toEqual([300, 600]);   // antes 320 y 640
    clic('[data-mic-ufcu="UFC/g"]');
    const t = charts.micTrendChart.data.datasets[0].data;
    expect([[20, 40], [5, 10]]).toContainEqual(t);
  });
});
