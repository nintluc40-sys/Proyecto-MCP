/* LAB. ALGAS · 🧪 INSUMOS · PREMASIVOS (2026-12-10, usuario): al lado de los masivos, por día, «Premasivos» y «Toneladas de
   premasivos», con la fórmula de masivos. Decisiones del usuario: las MISMAS dosis por tonelada que masivos (mismas casillas; el
   metasilicato sólo en la parte Tw del día) y su PROPIO bloque «Premasivos» (columna en Totales; el Total suma los dos). Cifras
   inventadas. */
import { describe, it, expect } from 'vitest';
import {
  ALG_INS_DIA, ALG_INS_BLOQUES, ALG_INS_HEADERS, ALG_INS_PRODUCTOS, ALG_INS_PARAMS, ALG_INS_EXCEL_VARIAS_CAB,
  algInsNuevo, algInsCalcular, algInsBuildRows, algInsDesdeHoja, algInsResumenHoja, algInsExcelVarias, algInsExcelCorrida, algInsValidar,
} from './algas-insumos.model.js';

const k = (nombre) => ALG_INS_PRODUCTOS.find((p) => p.p === nombre).k;
const comoObjetos = (rows) => rows.map((r) => Object.fromEntries(ALG_INS_HEADERS.map((h, i) => [h, r[i]])));
const corrida = () => {
  const m = algInsNuevo('2026-12-10');
  m.corrida = '903'; m.modulos = ['3']; m.tecnico = 'Juan Murillo - Andy Carló';
  m.dias = [{ prod: '70', tw: '1', tt: '1', tn: '10', pm: '2', tnPm: '4' }, { prod: '35', tw: '1', tn: '5', pm: '1', tnPm: '3' }];
  return m;
};

describe('Insumos de Algas · Premasivos', () => {
  it('🔴 por día, detrás de «Toneladas de masivos»: «Premasivos» y «Toneladas de premasivos»; y su bloque, detrás de Masivos', () => {
    expect(ALG_INS_DIA.map((f) => f.c)).toEqual(['Fundas de producción', 'Masivos Tw', 'Masivos Tt', 'Toneladas de masivos', 'Premasivos', 'Toneladas de premasivos']);
    expect(ALG_INS_BLOQUES).toEqual(['Cepas', 'Fundas', 'Masivos', 'Premasivos', 'PBR']);
    expect(ALG_INS_PARAMS.some((p) => p.b === 'Premasivos'), 'sin dosis propias').toBe(false);
  });
  it('🔴 la fórmula de masivos sobre sus toneladas, con el metasilicato sólo en la parte Tw del día', () => {
    const R = algInsCalcular(corrida());
    expect(R.tnPremasivos).toBe(7);
    expect(R.bloques.Premasivos[k('Cloro')]).toBe(70 * 7);                    // 70 mL/Tn
    expect(R.bloques.Premasivos[k('Trilon B')]).toBe(20 * 7);
    expect(R.bloques.Premasivos[k('Metasilicato (G.T.)')]).toBe(30 * 4 * 0.5 + 30 * 3 * 1);   // día 1 mitad Tw; día 2 todo Tw
    expect(R.bloques.Masivos[k('Cloro')]).toBe(70 * 15);                       // los masivos, sólo lo suyo
  });
  it('🔴 el Total suma los premasivos', () => {
    const R = algInsCalcular(corrida());
    const c = k('Cloro');
    expect(R.total[c]).toBe(R.bloques.Cepas[c] + R.bloques.Fundas[c] + R.bloques.Masivos[c] + R.bloques.Premasivos[c] + R.bloques.PBR[c]);
  });
  it('🔴 las MISMAS dosis que masivos: cambiar la de masivos cambia la de premasivos', () => {
    const m = corrida(); m.params['mas.cloro'] = '40';
    expect(algInsCalcular(m).bloques.Premasivos[k('Cloro')]).toBe(40 * 7);
  });
  it('🔴 a la hoja (sus días y su bloque) y de vuelta', () => {
    const rows = algInsBuildRows(corrida());
    expect(rows.some((r) => r[4] === 'Día' && r[5] === 'Día 1' && r[6] === 'Toneladas de premasivos' && r[8] === 4)).toBe(true);
    expect(rows.some((r) => r[4] === 'Día' && r[5] === 'Día 2' && r[6] === 'Premasivos' && r[8] === 1)).toBe(true);
    expect(rows.some((r) => r[4] === 'Resultado' && r[5] === 'Premasivos' && r[6] === 'Cloro' && r[8] === 490)).toBe(true);
    const back = algInsDesdeHoja(comoObjetos(rows), '903');
    expect(back.dias.map((d) => [d.pm, d.tnPm])).toEqual([['2', '4'], ['1', '3']]);
    const r = algInsResumenHoja(comoObjetos(rows))[0];
    expect(r.bloques.Premasivos[k('Cloro')]).toBe(490);
  });
  it('🔴 Excel de varias: la columna Premasivos entre Masivos y PBR; una corrida de antes la lleva vacía', () => {
    expect(ALG_INS_EXCEL_VARIAS_CAB.slice(8)).toEqual(['Cepas', 'Fundas', 'Masivos', 'Premasivos', 'PBR', 'Total']);
    const hoja = comoObjetos(algInsBuildRows(corrida())).concat([{ Corrida: '500', Tipo: 'Resultado', Bloque: 'Masivos', Concepto: 'Cloro', Valor: 5 },
      { Corrida: '500', Tipo: 'Resultado', Bloque: 'Total', Concepto: 'Cloro', Valor: 5 }]);
    const ex = algInsExcelVarias(algInsResumenHoja(hoja), '', '');
    const cloro903 = ex.find((f) => f[0] === '903' && f[5] === 'Cloro'), cloro500 = ex.find((f) => f[0] === '500' && f[5] === 'Cloro');
    expect(cloro903[11]).toBe(490);
    expect(cloro500[11]).toBe('');
  });
  it('🔴 Excel de la corrida: «Toneladas de premasivos», su columna en el Resumen y su hoja', () => {
    const x = algInsExcelCorrida(corrida());
    expect(Object.keys(x)).toEqual(['Resumen', 'Cepas', 'Fundas', 'Masivos', 'Premasivos', 'PBR']);
    expect(x.Resumen.find((r) => r[0] === 'Toneladas de premasivos')[1]).toBe(7);
    const cab = x.Resumen.find((r) => r[0] === 'Producto');
    expect(cab).toEqual(['Producto', 'Grado', 'Unidad', 'Cepas', 'Fundas', 'Masivos', 'Premasivos', 'PBR', 'Total']);
    expect(x.Resumen.find((r) => r[0] === 'Cloro')[cab.indexOf('Premasivos')]).toBe(490);
    expect(x.Premasivos.find((r) => r[0] === 'Totales')[2]).toBe(7);
    expect(x.Premasivos.find((r) => r[0] === 'Día 1')[1]).toBe(2);
  });
  it('avisos: premasivos sin toneladas, o toneladas sin premasivos', () => {
    const m = corrida(); m.dias = [{ prod: '70', pm: '2' }, { prod: '70', tnPm: '3' }];
    const a = algInsValidar(m).avisos.join(' | ');
    expect(a).toContain('Día 1: tiene premasivos pero no toneladas de premasivos');
    expect(a).toContain('Día 2: tiene toneladas de premasivos pero no cuántos premasivos son');
    // auditoría 10-12: el día 2 no dice cuántos masivos son Tw o Tt, así que el metasilicato de sus premasivos va sobre todo
    expect(a).toContain('Día 2: tiene premasivos pero no dice cuántos masivos son Tw o Tt');
    m.dias = [{ prod: '70', tw: '1', tt: '1', tn: '5', pm: '1', tnPm: '3' }];
    expect(algInsValidar(m).avisos.join(' | ')).not.toContain('metasilicato de los premasivos');
  });
});
