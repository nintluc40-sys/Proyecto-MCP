// @vitest-environment happy-dom
// Visitante · la supervivencia, con la regla oficial (A22; 2026-12-29, usuario: «Sí, solo Visitante»). Antes dividía la
// cosecha entre la siembra de TODOS los tanques, y uno recién sembrado contaba como 100 %. Cifras inventadas.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const graficos = {};
vi.mock('../../core/charts.js', () => ({ makeChart: (id, cfg) => { graficos[id] = cfg; return null; }, destroyChart: () => {}, destroyAllCharts: () => {}, Chart: class {} }));

import { store } from '../../core/store.js';
import { visitanteView } from './index.js';

const L = (mod, cor, tq, fecha, pob) => ({ _SheetOrigin: 'Larvicultura', 'Módulo': mod, Corrida: cor, Tanque: tq, Fecha: fecha, 'Población': String(pob) });
// La 573 y la 574 son de junio (como en navigation.test.js).
const CONTADOS = [
  L('M01', '573', 'TQ1', '01/06/2026', 1000), L('M01', '573', 'TQ1', '10/06/2026', 600),
  L('M02', '573', 'TQ1', '01/06/2026', 3000), L('M02', '573', 'TQ1', '10/06/2026', 0),
];
const RECIEN = [L('M02', '573', 'TQ2', '10/06/2026', 4000), L('M01', '574', 'TQ1', '11/06/2026', 5000)];

let root;
beforeEach(() => {
  store.role = 'visitante'; store.currentView = 'visitante';
  document.body.innerHTML = ''; root = document.createElement('div'); document.body.appendChild(root);
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2026, 5, 15, 12));
});
afterEach(() => { vi.useRealTimers(); store.globalData = []; });
const pintar = (filas) => {
  store.globalData = filas; visitanteView(root);
  return { mes: root.querySelector('.vt-sum-card[data-sum="superv"]').children[1].textContent.trim(),
    total: [...root.querySelectorAll('.vt-total-row td')].map((td) => td.textContent.trim()),
    barras: graficos.vtChart.data.datasets[0].data };
};

describe('Visitante · supervivencia oficial', () => {
  it('🔴 un tanque con sólo su siembra no entra en la supervivencia, y sí en siembra y cosecha', () => {
    const solo = pintar(CONTADOS), con = pintar([...CONTADOS, ...RECIEN]);
    expect(solo.mes).toBe('15.0%');         // (600 + 0) / 4000
    expect(con.mes).toBe('15.0%');          // antes, (600 + 4000 + 5000) / 13000 = 73,8 %
    expect(con.total[4]).toBe('15.0%');
    expect(con.total[2]).not.toBe(solo.total[2]);
    expect(con.total[3]).not.toBe(solo.total[3]);
  });

  it('🔴 la barra de una corrida sin segundos conteos queda vacía, no en 100 %', () => {
    expect(pintar([...CONTADOS, ...RECIEN]).barras).toEqual([15, null]);
  });
});
