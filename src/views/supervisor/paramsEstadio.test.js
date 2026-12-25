// @vitest-environment happy-dom
// Alineación entre lo que el ICL RESTA y lo que la pantalla puede EXPLICAR.
// `iclSeries` no filtra por estadío (correcto: las bandas ICL_BANDS se calibraron así),
// pero los tres consumidores de `v.stage` —alertas, heatmap morfológico y panel de
// parámetros— sí. Cuatro variables morfológicas estaban marcadas 'larv' aunque el
// laboratorio las registra en post-larva: bajaban el ICL sin que nada lo justificara.
// Medido sobre 550 filas reales en PL: No Viables 365 (66 %), Retraso 50, Hongos 25.
import { describe, it, expect } from 'vitest';
import { iclSeries, paramAlerts, buildParamSection } from './params.js';

const L = (o) => ({ _SheetOrigin: 'Larvicultura', 'Módulo': 'M01', Corrida: '585', Tanque: 'TQ1', ...o });

// Tanque en POST-LARVA con «No Viables» fuera de rango (umbral: < 10 %).
const filasPL = () => [
  L({ Fecha: '01/07/2026', 'Estadío': 'PL5', 'Población': '900000', '% Actividad': '90', 'No_Viables': '35' }),
  L({ Fecha: '02/07/2026', 'Estadío': 'PL6', 'Población': '880000', '% Actividad': '90', 'No_Viables': '40' }),
];

describe('variables morfológicas medidas en post-larva', () => {
  it('el ICL las resta (no filtra por estadío)', () => {
    const sinNvi = iclSeries([
      L({ Fecha: '01/07/2026', 'Estadío': 'PL5', 'Población': '900000', '% Actividad': '90' }),
    ]).values[0];
    const conNvi = iclSeries([filasPL()[0]]).values[0];
    expect(conNvi).toBeLessThan(sinNvi);          // resta
    expect(sinNvi - conNvi).toBeCloseTo(35, 6);   // exactamente su valor
  });

  it('y AHORA la alerta también las señala en post-larva', () => {
    const alerts = paramAlerts(filasPL(), 'postl');
    const nvi = alerts.find((a) => a.key === 'nvi');
    expect(nvi, 'No Viables debe alertar en post-larva').toBeTruthy();
    expect(nvi.label).toBe('No Viables');
  });

  it('Retraso y Hongos también se evalúan en post-larva', () => {
    const rows = [L({ Fecha: '01/07/2026', 'Estadío': 'PL5', 'Población': '900000', Retraso: '80', Hongos: '15' })];
    const keys = paramAlerts(rows, 'postl').map((a) => a.key);
    expect(keys).toContain('ret');
    expect(keys).toContain('hng');
  });

  it('siguen alertando en estadío larval (sin regresión)', () => {
    const rows = [L({ Fecha: '01/07/2026', 'Estadío': 'Z3', 'Población': '900000', 'No_Viables': '35' })];
    expect(paramAlerts(rows, 'larv').map((a) => a.key)).toContain('nvi');
  });

  it('sin dato NO inventan alerta, sea cual sea el estadío', () => {
    const rows = [L({ Fecha: '01/07/2026', 'Estadío': 'PL5', 'Población': '900000' })];
    const keys = paramAlerts(rows, 'postl').map((a) => a.key);
    expect(keys).not.toContain('nvi');
    expect(keys).not.toContain('ret');
    expect(keys).not.toContain('hng');
  });

  it('dentro de rango tampoco alertan', () => {
    const rows = [L({ Fecha: '01/07/2026', 'Estadío': 'PL5', 'Población': '900000', 'No_Viables': '2' })];
    expect(paramAlerts(rows, 'postl').map((a) => a.key)).not.toContain('nvi');
  });
});

/* A24 (2026-11-07, usuario: «Solo lo del último día») · la alerta «de hoy» tomaba el último valor MEDIDO de cada variable:
   Hongos fuera de rango el 01/07 seguía alertando el 05/07, cuando ya no se midió. Datos ficticios. */
describe('A24 · la alerta «de hoy» es sólo del último día con registro', () => {
  it('🔴 un valor de días anteriores ya no alerta hoy (antes, sí)', () => {
    const rows = [
      L({ Fecha: '01/07/2026', 'Estadío': 'Z3', 'Población': '900000', Hongos: '9' }),
      L({ Fecha: '05/07/2026', 'Estadío': 'Z3', 'Población': '880000', 'No_Viables': '2' }),
    ];
    expect(paramAlerts(rows, 'larv').map((a) => a.key)).not.toContain('hng');
  });

  it('medido el último día, sí alerta', () => {
    const rows = [
      L({ Fecha: '01/07/2026', 'Estadío': 'Z3', 'Población': '900000', Hongos: '1' }),
      L({ Fecha: '05/07/2026', 'Estadío': 'Z3', 'Población': '880000', Hongos: '9' }),
    ];
    expect(paramAlerts(rows, 'larv').map((a) => a.key)).toContain('hng');
  });

  /* Punto 56 (2026-12-25, usuario: «Misma cuenta y fecha») */
  const seccion = (rows) => { const d = document.createElement('div'); d.innerHTML = buildParamSection(rows, 'larv').html; return d; };
  const tarjeta = (d, clave) => d.querySelector('#lvv_' + clave).closest('.lv-vcard').querySelector('.lv-vcard-val').textContent;
  it('🔴 «fuera de rango» cuenta lo mismo que las alertas, y el valor de otro día dice cuál', () => {
    const rows = [
      L({ Fecha: '01/07/2026', 'Estadío': 'Z3', 'Población': '900000', Hongos: '9' }),
      L({ Fecha: '05/07/2026', 'Estadío': 'Z3', 'Población': '880000', 'No_Viables': '2' }),
    ];
    const d = seccion(rows);
    expect(d.querySelector('.lv-out-pill').textContent).toBe('0/1 fuera de rango el último día');   // antes: 1/2
    expect(paramAlerts(rows, 'larv')).toHaveLength(0);
    expect(tarjeta(d, 'hng')).toContain('del 01 jul');
    expect(tarjeta(d, 'nvi')).not.toContain('del');
  });

  it('🔴 si el último día no se midió nada con umbral, lo dice en vez de «0/0»', () => {
    const d = seccion([L({ Fecha: '01/07/2026', 'Estadío': 'Z3', Hongos: '9' }), L({ Fecha: '05/07/2026', 'Estadío': 'Z3', 'Población': '880000' })]);
    expect(d.querySelector('.lv-out-pill').textContent).toBe('sin parámetros medidos el último día');
    expect(d.querySelector('.lv-out-pill').className).toContain('is-sin');
  });
});
