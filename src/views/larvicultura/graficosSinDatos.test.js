// @vitest-environment happy-dom
/* Punto 16 (2026-12-28, usuario) · «Composición» y «Manejo de agua» con registros pero sin esas variables: la tarjeta lo
   dice en vez de quedar en blanco. El color del agua, si es lo único anotado, sigue en el pie. Cifras INVENTADAS. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../core/charts.js', () => ({
  makeChart: () => null, destroyChart: () => {}, destroyAllCharts: () => {}, Chart: class {},
}));

import { store } from '../../core/store.js';
import { larviculturaView } from './index.js';

globalThis.requestAnimationFrame = (cb) => { cb(); return 0; };
const fila = (fecha, v = {}) => ({ _SheetOrigin: 'Larvicultura', 'Módulo': 'M01', Corrida: '600', Tanque: 'TQ1', Fecha: fecha, 'Estadío': 'Z1', ...v });

let root;
const setSel = (name, val) => {
  const s = root.querySelector(`[data-filter="${name}"]`);
  const opt = [...s.options].find((o) => o.value === val);
  if (!opt) throw new Error(`sin opción ${val} en ${name}`);
  [...s.options].forEach((o) => { o.selected = o === opt; o.removeAttribute('selected'); });
  opt.setAttribute('selected', 'selected');
  s.dispatchEvent(new window.Event('change', { bubbles: true }));
};
const abrir = (v) => {
  store.globalData = [fila('01/10/2026', v), fila('02/10/2026', v)];
  larviculturaView(root);
  setSel('modulo', 'M01');
  setSel('corrida', '600');
};
const hay = () => ({
  comp: !!root.querySelector('#lqComp'), mgmt: !!root.querySelector('#lqMgmt'),
  avisoComp: root.textContent.includes('Sin datos de composición.'), avisoMgmt: root.textContent.includes('Sin variables de manejo.'),
  pie: /Espuma .*Suciedad .*Recambio .*/.test([...root.querySelectorAll('.lq-mini-cap')].map((n) => n.textContent.replace(/\s+/g, ' ')).join('|')),
});

beforeEach(() => {
  store.dateFrom = null; store.dateTo = null;
  document.body.innerHTML = '';
  root = document.createElement('div');
  document.body.appendChild(root);
});
afterEach(() => { store.globalData = []; });

describe('punto 16 · Larvicultura: tarjetas sin nada que dibujar', () => {
  it('🔴 con registros pero sin esas variables, cada tarjeta lo dice', () => {
    abrir({ 'Población': '1000000' });
    expect(hay()).toEqual({ comp: false, mgmt: false, avisoComp: true, avisoMgmt: true, pie: false });
  });
  it('🔴 sólo el color del agua: el mensaje, y el color en el pie', () => {
    abrir({ Color: 'Verde' });
    expect(hay()).toEqual({ comp: false, mgmt: false, avisoComp: true, avisoMgmt: true, pie: true });
  });
  it('control: con las variables (también en 0), los gráficos', () => {
    abrir({ Intestino_Lleno: '0', '% Recambio': '0' });
    expect(hay()).toEqual({ comp: true, mgmt: true, avisoComp: false, avisoMgmt: false, pie: true });
  });
});
