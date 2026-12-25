/* LAB. ALGAS · 🧪 INSUMOS · el Cloruro férrico (2026-12-10, usuario, dos pedidos el mismo día).
   1) «el Sulfato de hierro es realmente Cloruro férrico»: la solución 3 de Fundas lleva Cloruro férrico con la dosis del sulfato.
   2) «se separe para fundas y cepas, debido a que son distintos en presentación»: DOS productos, «Cloruro férrico (G.A.)» el de
      Cepas y «Cloruro férrico (G.T.)» el de Fundas, con sus dosis de siempre (3 g y 20 g por solución madre; el de Fundas, 5 g desde el 25-12).
   Lo guardado antes —«Sulfato de hierro» o «Cloruro férrico» sin apellido— se LEE según su bloque; el Total viejo de esas filas
   no se puede partir y se rehace desde los bloques. La hoja no se toca. Datos ficticios. */
import { describe, it, expect } from 'vitest';
import {
  ALG_INS_PRODUCTOS, ALG_INS_PARAMS, algInsParamsMigrar, algInsNuevo, algInsCalcular, algInsBuildRows, algInsDesdeHoja, algInsResumenHoja, algInsExcelVarias,
} from './algas-insumos.model.js';

const GA = 'Cloruro férrico (G.A.)', GT = 'Cloruro férrico (G.T.)';
const k = (nombre) => ALG_INS_PRODUCTOS.find((p) => p.p === nombre).k;
const corrida = () => {
  const m = algInsNuevo('2026-12-10');
  m.corrida = '901'; m.modulos = ['3']; m.tecnico = 'X';
  m.dias = [{ prod: '70', tw: '1', tn: '10' }, { prod: '35', tn: '10' }];
  return m;
};
const fila = (Tipo, Bloque, Concepto, Valor, Corrida = '570') => ({ Corrida, 'Módulos': '3', 'Técnico': 'X', Fecha: '2026-11-02', Tipo, Bloque, Concepto, Unidad: 'g', Valor });

describe('Insumos de Algas · Cloruro férrico (G.A.) en Cepas y (G.T.) en Fundas', () => {
  it('🔴 dos productos con su nombre, ninguno sin apellido ni el sulfato; cada uno con su dosis de siempre en su bloque', () => {
    const nombres = ALG_INS_PRODUCTOS.map((p) => p.p);
    expect(nombres).toContain(GA);
    expect(nombres).toContain(GT);
    expect(nombres).not.toContain('Cloruro férrico');
    expect(nombres).not.toContain('Sulfato de hierro');
    expect(ALG_INS_PARAMS.find((p) => p.c === GA + ' en la solución madre')).toMatchObject({ b: 'Cepas', d: 3 });
    expect(ALG_INS_PARAMS.find((p) => p.c === GT + ' en la solución madre')).toMatchObject({ b: 'Fundas', d: 5 });
    expect(ALG_INS_PARAMS.some((p) => /Sulfato de hierro/.test(p.c))).toBe(false);
  });
  it('🔴 Cepas gasta sólo el G.A. y Fundas sólo el G.T. (su solución 3); el Total de cada uno es el de su bloque', () => {
    const R = algInsCalcular(corrida());
    expect(R.bloques.Cepas[k(GA)]).toBeGreaterThan(0);
    expect(R.bloques.Fundas[k(GT)]).toBeCloseTo(R.sol[3] * 5 / 1000, 9);
    expect(R.bloques.Fundas[k(GT)]).toBeGreaterThan(0);
    expect(R.bloques.Cepas[k(GT)] || 0).toBe(0);
    expect(R.bloques.Fundas[k(GA)] || 0).toBe(0);
    expect(R.total[k(GA)]).toBeCloseTo(R.bloques.Cepas[k(GA)], 9);
    expect(R.total[k(GT)]).toBeCloseTo(R.bloques.Fundas[k(GT)], 9);
    const filas = algInsBuildRows(corrida());
    expect(filas.some((r) => r.includes('Sulfato de hierro') || r.includes('Cloruro férrico'))).toBe(false);
    expect(filas.some((r) => r.includes(GA))).toBe(true);
    expect(filas.some((r) => r.includes(GT))).toBe(true);
  });
  it('🔴 una corrida VIEJA reabierta: sus dosis se leen por bloque (sulfato y cloruro de Fundas → G.T.; cloruro de Cepas → G.A.)', () => {
    const m1 = algInsDesdeHoja([fila('Dosis', 'Fundas', 'Sulfato de hierro en la solución madre', 25), fila('Dosis', 'Cepas', 'Cloruro férrico en la solución madre', 4)], '570');
    expect(m1.params['fun.g.cloruroFeGT']).toBe('25');
    expect(m1.params['cep.g.cloruroFeGA']).toBe('4');
    const m2 = algInsDesdeHoja([fila('Dosis', 'Fundas', 'Cloruro férrico en la solución madre', 22)], '570');
    expect(m2.params['fun.g.cloruroFeGT']).toBe('22');
  });
  it('🔴 en el resumen de la hoja, lo viejo va a su producto por bloque y el Total se rehace, en cualquier orden de filas', () => {
    // De antes del 10-12: Cloruro en Cepas, Sulfato en Fundas, dos filas de Total.
    const antes = [fila('Resultado', 'Cepas', 'Cloruro férrico', 1.5), fila('Resultado', 'Fundas', 'Sulfato de hierro', 4),
      fila('Resultado', 'Total', 'Sulfato de hierro', 4), fila('Resultado', 'Total', 'Cloruro férrico', 1.5)];
    // Del día del cambio (unificado): Cloruro en los dos bloques y un Total que los suma.
    const unif = [fila('Resultado', 'Cepas', 'Cloruro férrico', 1.5, '571'), fila('Resultado', 'Fundas', 'Cloruro férrico', 4, '571'),
      fila('Resultado', 'Total', 'Cloruro férrico', 5.5, '571')];
    for (const hoja of [antes.concat(unif), antes.concat(unif).reverse()]) {
      for (const r of algInsResumenHoja(hoja)) {
        expect(r.bloques.Cepas[k(GA)], r.corrida).toBe(1.5);
        expect(r.bloques.Fundas[k(GT)], r.corrida).toBe(4);
        expect(r.total[k(GA)], r.corrida).toBe(1.5);
        expect(r.total[k(GT)], r.corrida).toBe(4);
        expect(r.bloques.Fundas[k(GA)], r.corrida).toBeUndefined();
      }
    }
    // Sólo la fila del Total vieja, sin bloques: no se inventa un total.
    const solo = algInsResumenHoja([fila('Resultado', 'Total', 'Sulfato de hierro', 4, '572')])[0];
    expect(solo.total[k(GT)]).toBeUndefined();
    expect(solo.total[k(GA)]).toBeUndefined();
    const ex = algInsExcelVarias(algInsResumenHoja(antes), '', '');
    expect(ex.map((f) => [f[5], f[6], f[8], f[9], f[13]])).toEqual([[GT, 'G.T.', '', 4, 4], [GA, 'G.A.', 1.5, '', 1.5]]);
  });
  it('🔴 las dosis guardadas en el equipo con claves de antes pasan a las de ahora, sin pisar una que ya traiga la nueva', () => {
    expect(algInsParamsMigrar({ 'fun.g.sulfatoFe': '25', 'mas.cloro': '70' })).toEqual({ 'fun.g.cloruroFeGT': '25', 'mas.cloro': '70' });
    expect(algInsParamsMigrar({ 'fun.g.cloruroFe': '22', 'cep.g.cloruroFe': '4' })).toEqual({ 'fun.g.cloruroFeGT': '22', 'cep.g.cloruroFeGA': '4' });
    expect(algInsParamsMigrar({ 'fun.g.sulfatoFe': '25', 'fun.g.cloruroFeGT': '30' })).toEqual({ 'fun.g.cloruroFeGT': '30' });
    const p = { 'fun.g.sulfatoFe': '25' };
    algInsParamsMigrar(p);
    expect(p, 'no toca lo que recibe').toEqual({ 'fun.g.sulfatoFe': '25' });
    expect(algInsParamsMigrar(null)).toEqual({});
  });
  it('una corrida NUEVA se lee tal cual: su Total no se rehace', () => {
    const r = algInsResumenHoja([fila('Resultado', 'Cepas', GA, 1, '902'), fila('Resultado', 'Total', GA, 3, '902')])[0];
    expect(r.total[k(GA)]).toBe(3);
  });
});
