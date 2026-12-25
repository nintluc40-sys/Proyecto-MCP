// @vitest-environment happy-dom
/* ============================================================
   LARVICULTURA · los refrescos parciales no acumulan gráficos (punto 30 · 2026-12-25)

   Cambiar la variable del histograma o el modo de la población quita el canvas con `innerHTML`. `makeChart` busca el
   gráfico anterior por su canvas, y el nuevo ya es otro: el viejo se quedaba en memoria. Hay que destruirlo ANTES.
   ============================================================ */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const vivos = new Map();   // canvas → id, como el registro de core/charts.js
vi.mock('../../core/charts.js', () => {
  const el = (c) => (typeof c === 'string' ? document.getElementById(c) : c);
  return {
    makeChart: (c) => { const e = el(c); if (e) vivos.set(e, e.id); return null; },
    destroyChart: (c) => { const e = el(c); if (e) vivos.delete(e); },
    destroyAllCharts: () => vivos.clear(),
    Chart: class {},
  };
});

import { store } from '../../core/store.js';
import { larviculturaView } from './index.js';

globalThis.requestAnimationFrame = (cb) => { cb(); return 0; };
const ctx = new Proxy({}, { get: () => () => {}, set: () => true });
globalThis.HTMLCanvasElement.prototype.getContext = () => ctx;

const click = (el) => el.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
const cuantos = (id) => [...vivos.values()].filter((x) => x === id).length;
let root;
beforeEach(() => {
  store.role = 'administrativo'; store.currentView = 'larvicultura'; store.dateFrom = null; store.dateTo = null;
  store.globalData = ['TQ1', 'TQ2'].flatMap((tq) => ['01/06/2026', '03/06/2026', '05/06/2026'].map((f, i) => ({
    _SheetOrigin: 'Larvicultura', 'Módulo': 'M01', Corrida: '573', Tanque: tq, Fecha: f, 'Estadío': ['N5', 'Z1', 'Z3'][i],
    'Población': String(1000 - i * 90), Intestino_Vacio: String(4 + i), Deformidad: String(3 + i), Retraso: String(10 + i), 'Estrés': '3', '% Actividad': '90', '% Suciedad': '6',
  })));
  root = document.createElement('div'); document.body.appendChild(root);
  larviculturaView(root);
  const sel = [...root.querySelectorAll('select')].find((s) => [...s.options].some((o) => o.value === 'M01'));
  sel.value = 'M01'; sel.dispatchEvent(new window.Event('change', { bubbles: true }));
});
afterEach(() => { root.remove(); vivos.clear(); store.globalData = []; });

describe('punto 30 · un solo gráfico vivo por tarjeta', () => {
  it.each([['histvar', 'lqHist'], ['popmode', 'lqPop']])('🔴 al cambiar «%s» varias veces, queda uno', (dato, id) => {
    expect(cuantos(id), 'el fixture lo dibuja').toBe(1);
    const n = root.querySelectorAll(`[data-${dato}]`).length;
    expect(n).toBeGreaterThan(1);
    for (let i = 0; i < n; i++) click(root.querySelectorAll(`[data-${dato}]`)[i]);
    expect(cuantos(id)).toBe(1);
  });
});
