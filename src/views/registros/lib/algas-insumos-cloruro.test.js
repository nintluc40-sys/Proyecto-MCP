/* LAB. ALGAS · 🧪 INSUMOS · «el Sulfato de hierro es realmente Cloruro férrico» (2026-12-10, usuario).
   Un solo producto: la solución 3 de Fundas (hierro y metales) lleva Cloruro férrico con la dosis que tenía el sulfato, y se suma
   al de Cepas. Decisión del usuario: las corridas ya guardadas en la hoja, que dicen «Sulfato de hierro», se LEEN unificadas al
   reabrirlas y en el Excel de varias; la hoja no se toca. Datos ficticios. */
import { describe, it, expect } from 'vitest';
import {
  ALG_INS_PRODUCTOS, ALG_INS_PARAMS, algInsParamsMigrar, algInsNuevo, algInsCalcular, algInsBuildRows, algInsDesdeHoja, algInsResumenHoja, algInsExcelVarias,
} from './algas-insumos.model.js';

const k = (nombre) => ALG_INS_PRODUCTOS.find((p) => p.p === nombre).k;
const corrida = () => {
  const m = algInsNuevo('2026-12-10');
  m.corrida = '901'; m.modulos = ['3']; m.tecnico = 'X';
  m.dias = [{ prod: '70', tw: '1', tn: '10' }, { prod: '35', tn: '10' }];
  return m;
};
const fila = (Tipo, Bloque, Concepto, Valor, Corrida = '570') => ({ Corrida, 'Módulos': '3', 'Técnico': 'X', Fecha: '2026-11-02', Tipo, Bloque, Concepto, Unidad: 'g', Valor });

describe('Insumos de Algas · Cloruro férrico (antes también «Sulfato de hierro»)', () => {
  it('🔴 ya no hay «Sulfato de hierro»: un solo producto «Cloruro férrico», también en las dosis de Fundas', () => {
    expect(ALG_INS_PRODUCTOS.map((p) => p.p)).not.toContain('Sulfato de hierro');
    expect(ALG_INS_PRODUCTOS.filter((p) => p.p === 'Cloruro férrico')).toHaveLength(1);
    const d = ALG_INS_PARAMS.find((p) => p.b === 'Fundas' && p.c === 'Cloruro férrico en la solución madre');
    expect(d && d.d).toBe(20);
    expect(ALG_INS_PARAMS.some((p) => /Sulfato de hierro/.test(p.c))).toBe(false);
  });
  it('🔴 la solución 3 de Fundas lleva Cloruro férrico, y el Total suma el de Cepas y el de Fundas', () => {
    const R = algInsCalcular(corrida());
    expect(R.bloques.Fundas[k('Cloruro férrico')]).toBeCloseTo(R.sol[2] * 20 / 1000, 9);
    expect(R.bloques.Fundas[k('Cloruro férrico')]).toBeGreaterThan(0);
    expect(R.bloques.Cepas[k('Cloruro férrico')]).toBeGreaterThan(0);
    expect(R.total[k('Cloruro férrico')]).toBeCloseTo(R.bloques.Cepas[k('Cloruro férrico')] + R.bloques.Fundas[k('Cloruro férrico')], 9);
    expect(algInsBuildRows(corrida()).some((r) => r.includes('Sulfato de hierro'))).toBe(false);
  });
  it('🔴 una corrida VIEJA reabierta: su dosis «Sulfato de hierro en la solución madre» es la del Cloruro férrico de Fundas', () => {
    const m = algInsDesdeHoja([fila('Dosis', 'Fundas', 'Sulfato de hierro en la solución madre', 25)], '570');
    expect(m.params['fun.g.cloruroFe']).toBe('25');
  });
  it('🔴 en el resumen de la hoja, lo viejo se suma al Cloruro férrico, en cualquier orden de filas', () => {
    const viejas = [fila('Resultado', 'Cepas', 'Cloruro férrico', 1.5), fila('Resultado', 'Fundas', 'Sulfato de hierro', 4),
      fila('Resultado', 'Total', 'Sulfato de hierro', 4), fila('Resultado', 'Total', 'Cloruro férrico', 1.5)];
    for (const hoja of [viejas, viejas.slice().reverse()]) {
      const r = algInsResumenHoja(hoja)[0];
      expect(r.bloques.Cepas[k('Cloruro férrico')]).toBe(1.5);
      expect(r.bloques.Fundas[k('Cloruro férrico')]).toBe(4);
      expect(r.total[k('Cloruro férrico')]).toBe(5.5);
    }
    const ex = algInsExcelVarias(algInsResumenHoja(viejas), '', '');
    expect(ex.map((f) => f[4])).toEqual(['Cloruro férrico']);
    expect(ex[0][ex[0].length - 1]).toBe(5.5);
  });
  it('🔴 las dosis con la clave de antes pasan a la del Cloruro férrico, sin pisar una que ya traiga la nueva', () => {
    expect(algInsParamsMigrar({ 'fun.g.sulfatoFe': '25', 'mas.cloro': '70' })).toEqual({ 'fun.g.cloruroFe': '25', 'mas.cloro': '70' });
    expect(algInsParamsMigrar({ 'fun.g.sulfatoFe': '25', 'fun.g.cloruroFe': '30' })).toEqual({ 'fun.g.cloruroFe': '30' });
    const p = { 'fun.g.sulfatoFe': '25' };
    algInsParamsMigrar(p);
    expect(p, 'no toca lo que recibe').toEqual({ 'fun.g.sulfatoFe': '25' });
    expect(algInsParamsMigrar(null)).toEqual({});
  });
  it('una corrida NUEVA (sin alias) se lee igual que antes: sin sumas de más', () => {
    const r = algInsResumenHoja([fila('Resultado', 'Total', 'Cloruro férrico', 3, '902')])[0];
    expect(r.total[k('Cloruro férrico')]).toBe(3);
  });
});
