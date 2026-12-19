// @vitest-environment happy-dom
// Auditoría de cierre · Módulo → modal de Microbiología, pestaña Placa.
// El KPI «Σ UFC total» excluía SOLO «C. Totales», mientras la capa de datos declara DOS
// conteos agregados —`AGGREGATE_KEYS = {'totales','bactTot'}`— y el KPI «Dominante», dos
// líneas más abajo en el mismo bloque, sí los excluye a los dos. Resultado: «Bact. Totales»
// (una suma, y de las grandes) se sumaba a los patógenos específicos e inflaba el total.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../core/charts.js', () => ({
  makeChart: () => null, destroyChart: () => {}, destroyAllCharts: () => {}, Chart: class {},
}));

import { store } from '../../core/store.js';
import { supervisorView } from './index.js';
import { AGGREGATE_KEYS } from '../microbiologia/data.js';

globalThis.requestAnimationFrame = (cb) => { cb(); return 0; };
const click = (el) => el.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
const L = (o) => ({ _SheetOrigin: 'Larvicultura', ...o });

// Un módulo mínimo con vida + UNA muestra de microbiología con dos específicos y los DOS
// agregados. Valores elegidos para que el error sea inconfundible: el total correcto es
// 150 y el equivocado 10.150.
const ESPECIFICOS = 100 + 50;
const BACT_TOTALES = 10000;
function synth() {
  return [
    L({ 'Módulo': 'M01', Corrida: '573', Tanque: 'TQ1', Fecha: '01/06/2026', 'Población': '1000000', 'Estadío': 'N5' }),
    L({ 'Módulo': 'M01', Corrida: '573', Tanque: 'TQ1', Fecha: '10/06/2026', 'Población': '800000', 'Estadío': 'PL5' }),
    {
      _SheetOrigin: 'Microbiología', 'Módulo': 'M01', Corrida: '573', 'Fecha muestreo': '05/06/2026',
      'V.Amarillos UFC': '100',      // específico
      'V.Verdes UFC': '50',          // específico
      'V.Totales UFC': '150',        // AGREGADO (amarillas + verdes)
      'Bact.Totales UFC': String(BACT_TOTALES), // AGREGADO
    },
  ];
}

let errSpy;
beforeEach(() => {
  store.role = 'administrativo'; store.currentView = 'supervisor';
  store.dateFrom = null; store.dateTo = null;
  store.globalData = synth();
  document.body.innerHTML = '';
  errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { store.globalData = []; errSpy.mockRestore(); });

function abrirMicro() {
  const root = document.createElement('div');
  document.body.appendChild(root);
  supervisorView(root);
  // `vState` del Supervisor persiste entre pruebas: si una anterior ya entró al módulo,
  // este render arranca dentro de él y no hay tarjeta de la landing que pulsar.
  const card = root.querySelector('[data-nav="module"]');
  if (card) click(card);
  const btn = root.querySelector('[data-micro-open]');
  expect(btn, 'el botón de Microbiología debe existir con una muestra del módulo').toBeTruthy();
  click(btn);
  return root;
}
// Valor del KPI cuya etiqueta es `label` dentro del modal de microbiología.
function kpi(root, label) {
  const st = [...root.querySelectorAll('.mic-pe-st')].find((n) => n.textContent.includes(label));
  return st ? st.querySelector('.mic-pe-st-v').textContent.trim() : null;
}

describe('Σ UFC por unidad · los conteos AGREGADOS no se suman a los específicos', () => {
  it('control: la capa de datos declara dos agregados, no uno', () => {
    expect([...AGGREGATE_KEYS].sort()).toEqual(['bactTot', 'totales']);
  });

  it('«Bact. Totales» queda fuera del total, igual que «C. Totales»', () => {
    const root = abrirMicro();
    expect(kpi(root, 'Σ UFC por unidad')).toBe(String(ESPECIFICOS) + ' UFC');   // sin Formato: «UFC» a secas
    // El valor inflado que daba antes (100 + 50 + 10.000) no debe aparecer.
    expect(kpi(root, 'Σ UFC por unidad')).not.toBe(String(ESPECIFICOS + BACT_TOTALES) + ' UFC');
  });

  it('los agregados SIGUEN mostrándose como colonias y en la leyenda', () => {
    const root = abrirMicro();
    const txt = root.querySelector('.sv-micro-side').textContent;
    // Excluirlos del SUMATORIO no es ocultarlos: siguen listados con su UFC.
    expect(txt).toContain('Bact. Totales');
    expect(txt).toContain('C. Totales');
    expect(kpi(root, 'Patógenos')).toBe('4'); // los 4 con UFC, agregados incluidos
  });

  it('el «Dominante» tampoco es un agregado (no se rompe lo que ya estaba bien)', () => {
    const root = abrirMicro();
    expect(kpi(root, 'Dominante')).toBe('C. Amarillas'); // el mayor de los ESPECÍFICOS
  });
});

/* Punto 29 (pauta 24-11; usuario 25-11: «Un total por unidad», «también en Supervisor») · el mismo tanque con una muestra de
   AGUA y otra de ANIMAL: una suma por unidad, no 100 + 20 mezclados. Cifras INVENTADAS. */
describe('punto 29 · Placa del tanque · Σ UFC por unidad', () => {
  it('🔴 agua (UFC/mL) y animal (UFC/g) del mismo día salen en líneas separadas', () => {
    const base = synth().slice(0, 2);
    const mic = (tipo, ufc) => ({ _SheetOrigin: 'Microbiología', 'Módulo': 'M01', Corrida: '573', 'Fecha muestreo': '05/06/2026',
      Formato: 'Larvicultura · Muestra', 'Tipo de muestra': tipo, 'V.Amarillos UFC': String(ufc) });
    store.globalData = [...base, mic('Agua', 100), mic('Animal', 20)];
    const root = abrirMicro();
    const st = [...root.querySelectorAll('.mic-pe-st')].find((n) => n.textContent.includes('Σ UFC por unidad'));
    expect(st).toBeTruthy();
    expect([...st.querySelectorAll('.mic-ufc-u')].map((n) => n.textContent.trim())).toEqual(['100 UFC/mL', '20 UFC/g']);
    expect(st.textContent).not.toContain('120');
  });
});

/* 2026-12-18 (usuario: «Una unidad, con selector», como Microbiología) · la PLACA, «UFC máx», «Dominante» y la leyenda
   sumaban UFC/mL y UFC/g en la misma colonia. Ahora la placa es de UNA unidad (por omisión UFC/mL) y, con más de una, un
   selector cambia de unidad; el «Σ UFC por unidad» sigue enseñándolas todas. Cifras INVENTADAS: el agua lleva 100 de
   C. Amarillas y el animal 300, para que el «UFC máx» mezclado (400) y el de cada unidad no puedan confundirse. */
describe('Placa del tanque · una unidad, con selector', () => {
  const mic = (tipo, amar, verd) => ({ _SheetOrigin: 'Microbiología', 'Módulo': 'M01', Corrida: '573', 'Fecha muestreo': '05/06/2026',
    Formato: 'Larvicultura · Muestra', 'Tipo de muestra': tipo, 'V.Amarillos UFC': String(amar), ...(verd ? { 'V.Verdes UFC': String(verd) } : {}) });
  const titulo = (root) => root.querySelector('.sv-micro-dish .mic-chart-title').textContent;

  it('🔴 por omisión, la placa es de UFC/mL: «UFC máx» y la colonia son las del agua, no la suma', () => {
    store.globalData = [...synth().slice(0, 2), mic('Agua', 100), mic('Animal', 300, 50)];
    const root = abrirMicro();
    expect(titulo(root)).toContain('Placa de agar · UFC/mL');
    expect(kpi(root, 'UFC máx')).toBe('100 UFC/mL');
    expect(kpi(root, 'Patógenos'), 'las C. Verdes sólo están en la muestra de animal').toBe('1');
    expect(root.querySelector('.sv-micro-side').textContent, 'la suma mezclada').not.toContain('400');
    expect([...root.querySelectorAll('[data-micro-ufcu]')].map((b) => b.textContent)).toEqual(['UFC/mL', 'UFC/g']);
  });

  it('🔴 el selector cambia la placa a UFC/g', () => {
    store.globalData = [...synth().slice(0, 2), mic('Agua', 100), mic('Animal', 300, 50)];
    const root = abrirMicro();
    click(root.querySelector('[data-micro-ufcu="UFC/g"]'));
    expect(titulo(root)).toContain('Placa de agar · UFC/g');
    expect(kpi(root, 'UFC máx')).toBe('300 UFC/g');
    expect(kpi(root, 'Patógenos')).toBe('2');
    expect(root.querySelector('[data-micro-ufcu="UFC/g"]').getAttribute('aria-pressed')).toBe('true');
    expect(kpi(root, 'Σ UFC por unidad'), 'el total sigue enseñando las dos unidades').toContain('UFC/mL');
  });

  it('con una sola unidad, ésa y ningún selector', () => {
    store.globalData = [...synth().slice(0, 2), mic('Animal', 300)];
    const root = abrirMicro();
    expect(titulo(root)).toContain('Placa de agar · UFC/g');
    expect(root.querySelector('[data-micro-ufcu]')).toBeNull();
  });

  /* 2026-12-18 (usuario: «Sí, una unidad con selector») · el Heatmap y las Tendencias, igual que la Placa. */
  const pestana = (root, modo) => click(root.querySelector(`[data-micmode="${modo}"]`));
  const celdaAmarillas = (root) => [...root.querySelectorAll('.sv-micro-hm tbody tr')]
    .find((tr) => tr.textContent.includes('C. Amarillas')).querySelector('td').textContent.trim();

  it('🔴 Heatmap: la celda suma UNA unidad (UFC/mL por omisión), y el selector pasa a UFC/g', () => {
    store.globalData = [...synth().slice(0, 2), mic('Agua', 100), mic('Animal', 300, 50)];
    const root = abrirMicro();
    pestana(root, 'heatmap');
    expect(celdaAmarillas(root), 'la suma mezclada sería 400').toBe('100');
    expect(root.querySelector('.sv-micro-hm').textContent, 'las C. Verdes sólo son del animal').not.toContain('C. Verdes');
    click(root.querySelector('[data-micro-ufcu="UFC/g"]'));
    expect(celdaAmarillas(root)).toBe('300');
    expect(root.querySelector('.sv-micro-hm').textContent).toContain('C. Verdes');
  });

  it('🔴 Tendencias: la serie suma UNA unidad, y la rotula', () => {
    store.globalData = [...synth().slice(0, 2), mic('Agua', 100), mic('Animal', 300, 50)];
    const root = abrirMicro();
    pestana(root, 'tendencias');
    const kpiTend = () => root.querySelector('.sv-mtrend-stats').textContent;
    expect(kpiTend()).toContain('Σ UFC/mL último día');
    expect(root.querySelector('.sv-mtrend-pill.is-on .sv-mtrend-pval').textContent.trim(), 'la suma mezclada sería 400').toBe('100');
    click(root.querySelector('[data-micro-ufcu="UFC/g"]'));
    expect(kpiTend()).toContain('Σ UFC/g último día');
    expect(root.querySelector('.sv-mtrend-pill.is-on .sv-mtrend-pval').textContent.trim()).toBe('300');
  });
});
