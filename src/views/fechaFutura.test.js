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
const { modStats, tankStats, buildContext } = await import('./supervisor/stats.js');
const { paramAlerts } = await import('./supervisor/params.js');
const { renderExecutive } = await import('./supervisor/executive.js');
const { renderDespacho } = await import('./supervisor/despacho.js');
const { estadoPlanta } = await import('./planta/estado.js');
const { modCorStats } = await import('../core/prodCalendar.js');
const { sinFuturas } = await import('../core/fields.js');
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

/* Punto 13 (2026-12-30, usuario: «No cuenta en ninguna») · la fila futura mandaba además como «la última»: otra supervivencia,
   otra población y otro estadío, y una alerta sanitaria que desaparecía. Un DESPACHO mal fechado sigue siendo un despacho. */
describe('punto 13 · Supervisor, Producción Omarsa y Planta', () => {
  const FUT = '03/06/2027';
  const fila = (fecha, pob, estadio, extra = {}) => ({ ...L(fecha, pob, estadio, 'TQ 1'), ...extra });
  const SANAS = [fila('01/06/2026', 1000, 'N5'), fila('05/06/2026', 900, 'M1', { Hongos: 9 }), fila('08/06/2026', 800, 'PL1', { Hongos: 9, 'Plg (manual)': 300 })];
  const CT = (fecha, od) => ({ _SheetOrigin: 'Control_Tanque M01', 'Módulo': 'M01', Corrida: '580', Tanque: 'TQ 1', Fecha: fecha, OD: od, Temperatura: 32 });
  const MAL = fila(FUT, 950, 'PL9', { Hongos: 0, 'Plg (manual)': 90 });

  /** Todas las cifras de la prueba para un tanque. */
  const cuentas = (libro) => {
    store.globalData = libro;
    const ctx = buildContext({ corrida: '580' });
    const m = modStats(ctx, 'M01', '580'), t = tankStats(ctx, 'M01', 'TQ 1', '580');
    const p = estadoPlanta().modulos.M1.tanques[1];
    return {
      modulo: [m.sv, m.pop, m.estadio, m.od, m.plgManual], tanque: [t.sv, t.pop, t.estadio, t.od],
      omarsa: modCorStats('M01', '580'), alertas: paramAlerts(t.lRows, 'postl').map((a) => a.key),
      planta: [p.estado, p.sv, p.evolucion.map((d) => d.fecha)],
    };
  };

  it('🔴 con una fila de 2027, las mismas cifras y la misma alerta que sin ella', () => {
    const bien = cuentas([...SANAS, CT('08/06/2026', 6)]);
    expect(bien.modulo).toEqual([80, 800, 'PL1', 6, 300]);
    expect(bien.omarsa).toMatchObject({ superv: 80, cosecha: 800, plg: 300 });
    expect(bien.alertas, 'control: la alerta existe').toContain('hng');
    expect(cuentas([...SANAS, MAL, CT('08/06/2026', 6), CT(FUT, 2)])).toEqual(bien);
  });

  it('🔴 cuando llega su día, cuenta, aunque el libro no se haya vuelto a leer', () => {
    const libro = [...SANAS, fila('09/06/2026', 700, 'PL2')];
    expect([cuentas(libro).modulo[1], cuentas(libro).omarsa.cosecha]).toEqual([800, 800]);
    vi.setSystemTime(new Date(2026, 5, 9, 7, 0, 0));
    expect([cuentas(libro).modulo[1], cuentas(libro).omarsa.cosecha]).toEqual([700, 700]);
    // el contexto del Supervisor se guarda entre pantallas: también caduca al cambiar el día
    const filas = () => buildContext({ corrida: '580' }).larvCM.length;
    expect(filas()).toBe(4);
    vi.setSystemTime(new Date(2026, 5, 8, 7, 0, 0));
    expect(filas()).toBe(3);
  });

  it('🔴 un despacho con el año mal puesto sigue contando como despacho, pero su población no manda', () => {
    store.globalData = [...SANAS, fila(FUT, 950, 'PL9', { Destino: 'Piscina 1', Biomasa: '7' })];
    expect(modCorStats('M01', '580')).toMatchObject({ despachado: true, despachadoFull: true, cosecha: 800 });
    expect(estadoPlanta().modulos.M1).toMatchObject({ estado: 'despachado' });
    const { html } = renderDespacho(buildContext({ corrida: '580' }), 'M01');
    expect(html, 'sale en el historial, para corregirlo').toContain('Piscina 1');
    expect(html).toContain('80,0');       // el rendimiento, con los 800 del último conteo real
    // con otro tanque sin despachar, el módulo no se cierra: el tanque despachado y la tarjeta «Despachando»
    store.globalData = [...store.globalData, L('08/06/2026', 500, 'PL1', 'TQ 2')];
    expect(estadoPlanta().modulos.M1.tanques[1].estado).toBe('despachado');
    expect(estadoPlanta().modulos.M1.tanques[2].estado).toBe('cultivo');
    const root = document.createElement('div');
    document.body.appendChild(root);
    const V = renderExecutive(buildContext({ corrida: null }));
    root.innerHTML = V.html; V.after(root);
    expect(root.textContent, 'la tarjeta de la Vista Ejecutiva').toContain('Despachando');
  });

  it('una fila sin fecha legible se queda, y la de hoy también', () => {
    const hoy = fila('08/06/2026', 1, 'PL1'), sin = fila('ayer', 1, 'PL1');
    expect(sinFuturas([hoy, sin, MAL])).toEqual([hoy, sin]);
  });
});
