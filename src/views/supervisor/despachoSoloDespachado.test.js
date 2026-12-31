/* Punto 11 (2026-12-31, usuario: «Sólo lo despachado») · «Cantidad cosechada» y «Rendimiento cosecha» de 🚛 Despacho cuentan
   sólo los tanques con despacho. Contaban todos: un módulo recién sembrado daba 100 % y llamaba cosecha a lo que seguía en
   los tanques. Una corrida despachada entera, con agrupados y descartados, da lo mismo que antes. Cifras INVENTADAS. */
import { describe, it, expect } from 'vitest';
import { renderDespacho } from './despacho.js';

const L = (tq, fecha, pob, o = {}) => ({ _SheetOrigin: 'Larvicultura', 'Módulo': 'M01', Corrida: '573', Tanque: tq, Fecha: fecha,
  'Estadío': 'PL5', 'Población': String(pob), ...o });
const SALE = { Destino: 'Piscina 1', Biomasa: '10' };
const siembra = (tq, pob = 1000000, o) => L(tq, '01/06/2026', pob, o);
const sale = (tq, pob, o) => L(tq, '20/06/2026', pob, { ...SALE, ...o });

function kpis(filas, corrida = '573') {
  const { html } = renderDespacho({ vState: { corrida }, allMods: ['M01'], larvCM: filas }, 'M01');
  const de = (rot) => {
    const m = html.match(new RegExp(rot + '</div>\\s*<div class="sv-kpi-value">([^<]*)</div>\\s*(?:<div class="sv-kpi-sub">([^<]*)</div>)?'));
    if (!m) throw new Error('no está el KPI ' + rot);
    return [m[1], m[2] || ''];
  };
  return { cosechada: de('Cantidad cosechada'), rendimiento: de('Rendimiento cosecha') };
}

describe('punto 11 · las cifras de cosecha, sólo de lo despachado', () => {
  it('🔴 recién sembrado, sin ningún despacho: «—» en las dos, y lo dice (antes, 100 %)', () => {
    const k = kpis([siembra('TQ1'), siembra('TQ2'), siembra('TQ3', 1000000, { Observaciones: 'Descartado' })]);
    expect(k.cosechada).toEqual(['—', '0 de 2 tanque(s) despachados']);
    expect(k.rendimiento).toEqual(['—', '0 de 2 tanque(s) despachados']);
  });

  it('🔴 a medio despachar: cuenta sólo el que salió', () => {
    const k = kpis([siembra('TQ1'), sale('TQ1', 600000), siembra('TQ2'), siembra('TQ3')]);
    expect(k.cosechada).toEqual(['600.000', '1 de 3 tanque(s) despachados']);
    expect(k.rendimiento[0]).toBe('60,0%');
  });

  it('🔴 un agrupado o descartado no se despacha, pero su siembra sigue restando', () => {
    for (const obs of ['Agrupado con TQ1', 'Descartado']) {
      const k = kpis([siembra('TQ1'), sale('TQ1', 900000), siembra('TQ2'), L('TQ2', '10/06/2026', 0, { Observaciones: obs })]);
      expect(k.rendimiento, obs).toEqual(['45,0%', '1 de 1 tanque(s) despachados']);
    }
  });

  it('control: despachada entera, las cifras de siempre', () => {
    const k = kpis([siembra('TQ1'), sale('TQ1', 700000), siembra('TQ2'), sale('TQ2', 800000)]);
    expect(k.cosechada).toEqual(['1.500.000', '2 de 2 tanque(s) despachados']);
    expect(k.rendimiento[0]).toBe('75,0%');
  });

  it('🔴 con todas las corridas, el despacho de una anterior no hace cosecha de la siembra de ahora', () => {
    const nueva = L('TQ1', '01/07/2026', 900000, { Corrida: '574' });
    const k = kpis([siembra('TQ1'), sale('TQ1', 600000), nueva, siembra('TQ2'), sale('TQ2', 500000)], null);
    expect(k.cosechada[0], 'sólo la del TQ2').toBe('500.000');
    expect(k.cosechada[1]).toBe('1 de 2 tanque(s) despachados · la ÚLTIMA corrida de cada tanque');
  });
});
