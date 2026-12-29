// @vitest-environment happy-dom
/* ============================================================
   Punto 10 (2026-12-28, usuario) · LAS CURVAS DE SUPERVIVENCIA QUE NO SEGUÍAN LA REGLA OFICIAL (A22)

   · OM vs Tex: la tendencia saltaba el 0 (un tanque vaciado se quedaba en su último positivo, con la tabla en 0 %) y
     contaba el día de la siembra como 100 %.
   · Tanque: con sólo el conteo de siembra, el KPI decía «—» y la gráfica y «SV hoy» del pronóstico, 100 %. Desde el 2.º
     conteo la línea sí arranca en el 100 % de la siembra (decisión del usuario).
   Se monta la vista de verdad; sólo se sustituye el gráfico, para leer lo que se le pasa. Datos ficticios.
   ============================================================ */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const graficos = {};
vi.mock('../../core/charts.js', async (original) => ({ ...(await original()), makeChart: (id, cfg) => { graficos[id] = cfg; return null; }, destroyChart: () => {} }));
const { store } = await import('../../core/store.js');
const { buildContext } = await import('./stats.js');
const { renderTank } = await import('./tank.js');
const { renderOmTex } = await import('./omtex.js');

const row = (tq, fecha, pob, lote = 'L1') => ({ _SheetOrigin: 'Larvicultura', 'Módulo': 'M01', Corrida: '573', Tanque: tq, Fecha: fecha, Lote: lote, 'Población': String(pob) });

function montar(render, filas, desde = null) {
  store.globalData = filas;
  store.dateFrom = desde;
  store.dateTo = null;
  const ctx = buildContext({ corrida: null });
  ctx.vState = { corrida: null };
  const { html, after } = render(ctx);
  const root = document.createElement('div');
  document.body.appendChild(root);
  root.innerHTML = html;
  after(root, ctx);
  return root;
}

beforeEach(() => { Object.keys(graficos).forEach((k) => delete graficos[k]); });
afterEach(() => { store.globalData = []; store.dateFrom = null; store.dateTo = null; document.body.innerHTML = ''; });

describe('OM vs Tex · la tendencia de supervivencia', () => {
  const curva = (filas, desde) => {
    montar((ctx) => renderOmTex(ctx, 'M01'), filas, desde);
    const { labels, datasets } = graficos.omtexTrend.data;
    const tex = datasets.find((d) => /Tex/i.test(d.label)).data;
    return Object.fromEntries(labels.map((l, i) => [l, tex[i]]));
  };
  const OM = [row('9', '2026-06-01', 1000, 'AB'), row('9', '2026-06-05', 900, 'AB'), row('9', '2026-06-06', 900, 'AB')];

  it('🔴 un tanque que baja a 0 cuenta como 0', () => {
    const c = curva([...OM, row('1', '2026-06-01', 1000), row('1', '2026-06-05', 800), row('1', '2026-06-06', 0),
      row('2', '2026-06-01', 1000), row('2', '2026-06-06', 600)]);
    expect(c['2026-06-05']).toBe(80);
    expect(c['2026-06-06']).toBe(30);   // (0 + 60) / 2; antes, 60
  });

  it('🔴 el día de su siembra un tanque no sube el promedio con un 100 %', () => {
    const c = curva([...OM, row('1', '2026-06-01', 1000), row('1', '2026-06-05', 800), row('2', '2026-06-05', 2000), row('2', '2026-06-06', 1000)]);
    expect(c['2026-06-05']).toBe(80);   // antes, 90
    expect(c['2026-06-06']).toBe(50);
  });

  it('🔴 con filtro de fecha, la siembra sigue siendo la de la corrida', () => {
    const c = curva([...OM, row('1', '2026-06-01', 1000), row('1', '2026-06-05', 800), row('1', '2026-06-03', 900), row('1', '2026-06-06', 600)], new Date(2026, 5, 5));
    expect(Object.keys(c)).toEqual(['2026-06-05', '2026-06-06']);   // la ventana se aplicó: el 03/06 no sale
    expect(c['2026-06-05']).toBe(80);
    expect(c['2026-06-06']).toBe(60);
  });
});

describe('Tanque · la supervivencia con un solo conteo', () => {
  const abrir = async (filas, desde) => {
    const root = montar((ctx) => renderTank(ctx, 'M01', '1'), filas, desde);
    root.querySelector('[data-forecast-open]').click();
    await new Promise((r) => setTimeout(r, 50));   // el modal dibuja en el siguiente cuadro
    return { sv: graficos.svTankSv.data.datasets[0].data, pop: graficos.svTankPop.data.datasets[0].data, kpis: root.querySelector('#svForecastKpis').textContent };
  };

  it('🔴 sólo la siembra: ni la gráfica ni «SV hoy» dicen 100 %; la población sí sale', async () => {
    const r = await abrir([row('1', '2026-06-01', 1000)]);
    expect(r.sv).toEqual([null]);
    expect(r.kpis).toContain('—SV hoy');
    expect(r.pop).toEqual([1000]);
  });

  it('desde el 2.º conteo la línea arranca en el 100 % de la siembra', async () => {
    const r = await abrir([row('1', '2026-06-01', 1000), row('1', '2026-06-05', 800)]);
    expect(r.sv).toEqual([100, 80]);
    expect(r.kpis).toContain('80.0%SV hoy');
  });

  it('un solo conteo A LA VISTA, con la siembra fuera del filtro de fecha, sí tiene supervivencia', async () => {
    const r = await abrir([row('1', '2026-06-01', 1000), row('1', '2026-06-05', 800)], new Date(2026, 5, 5));
    expect(r.sv).toEqual([80]);
  });
});
