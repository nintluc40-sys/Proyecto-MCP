// @vitest-environment happy-dom
/* ============================================================
   Punto 11 (2026-12-28, usuario: «Sí, también Supervisor») · UNA FECHA FUTURA MAL TECLEADA NO MUEVE LAS CUENTAS

   Un año mal puesto en UNA fila (2027 por 2026) dejaba la ventana de 7 días con esa sola fila, la edad del cultivo en
   cientos de días («atrasado»), la curva de pérdida igual de larga (también en la referencia de las otras corridas), la
   comparativa de Revisiones contando desde 2027 y, en el Supervisor, «Días proceso» disparado y «Último registro» en el
   futuro. El punto 21 (25-12) sólo lo había arreglado en `latestDateMs`. Datos ficticios; el reloj va fijado.
   ============================================================ */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../core/charts.js', async (original) => ({ ...(await original()), makeChart: () => null, destroyChart: () => {}, destroyAllCharts: () => {} }));
const { windowRows } = await import('./larvicultura/compute.js');
const { cultivoInfo } = await import('./larvicultura/status.js');
const { curvasDePerdida } = await import('./larvicultura/popReferencia.js');
const { modStats } = await import('./supervisor/stats.js');
const { revisionesView } = await import('./revisiones/index.js');
const { store } = await import('../core/store.js');

const L = (fecha, pob, estadio, tq = 'TQ1') => ({ _SheetOrigin: 'Larvicultura', 'Módulo': 'M01', Corrida: '580', Tanque: tq, Fecha: fecha, 'Población': String(pob), 'Estadío': estadio });
const BUENAS = [L('01/06/2026', 1000, 'N5'), L('05/06/2026', 900, 'M1'), L('08/06/2026', 800, 'PL1')];
const FUTURA = L('08/06/2027', 800, 'PL1', 'TQ2');
const TODAS = [...BUENAS, FUTURA];
const dia = (d) => [d.getDate(), d.getMonth() + 1, d.getFullYear()];

beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2026, 5, 8, 7, 0, 0)); });
afterEach(() => { vi.useRealTimers(); store.globalData = []; document.body.innerHTML = ''; });

describe('punto 11 · Larvicultura', () => {
  it('🔴 la ventana de días cuenta desde el último día real, y la fila futura no entra', () => {
    expect(windowRows(TODAS, 4)).toEqual([BUENAS[1], BUENAS[2]]);
    expect(windowRows(TODAS, null)).toHaveLength(4);   // sin ventana, la fila se sigue viendo
  });

  it('🔴 la edad del cultivo y su estadío esperado', () => {
    expect(cultivoInfo(TODAS)).toEqual({ doc: 8, stage: 'PL1', esperado: 'PL1', status: 'en_tiempo' });
  });

  it('🔴 la curva de pérdida no se alarga', () => {
    expect(curvasDePerdida(TODAS)).toEqual(curvasDePerdida(BUENAS));
    expect(Object.keys(curvasDePerdida(TODAS)['580 · M01'])).toHaveLength(8);
  });

  it('las filas de HOY sí cuentan, también a primera hora (la fecha se lee al mediodía)', () => {
    expect(windowRows(BUENAS, 1)).toEqual([BUENAS[2]]);
    expect(cultivoInfo(BUENAS).doc).toBe(8);
    expect(Object.keys(curvasDePerdida(BUENAS)['580 · M01'])).toHaveLength(8);
  });
});

describe('punto 11 · Supervisor', () => {
  it('🔴 «Días proceso» y «Último registro»', () => {
    const s = modStats({ larvWin: TODAS, larvCM: TODAS, tanqWin: [] }, 'M01', '580');
    expect(s.dias).toBe(8);
    expect(dia(s.lastDate)).toEqual([8, 6, 2026]);
  });
});

describe('punto 11 · Revisiones', () => {
  it('🔴 la comparativa de periodos cuenta desde la última revisión real', () => {
    const R = (Fecha) => ({ _SheetOrigin: 'Registro_Supervision', Corrida: '573', 'Módulo': 'Módulo 1', Siembra: '1', Supervisor: 'Ana', 'Tipo_revisión': 'Matutina', Fecha });
    store.globalData = ['28/05/2026', '04/06/2026', '06/06/2026', '08/06/2026', '08/06/2027'].map(R);
    const root = document.createElement('div');
    document.body.appendChild(root);
    revisionesView(root);
    root.querySelector('[data-cmp-days="7"]').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    const card = root.querySelector('.rv-cmp-card');
    expect(card.querySelector('.rv-cmp-val').textContent).toBe('3');          // 04, 06 y 08/06; antes, 1 (la de 2027)
    expect(card.querySelector('.rv-cmp-prev').textContent).toBe('prev: 1');   // el 28/05
  });
});
