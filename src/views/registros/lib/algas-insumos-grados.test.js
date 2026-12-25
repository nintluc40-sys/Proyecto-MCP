/* LAB. ALGAS · 🧪 INSUMOS · GRADO TÉCNICO (G.T.) Y GRADO PURO (G.A.) (2026-12-25, usuario, desde «Luis.xlsx»): las dosis nuevas de
   Fundas, el adicional del 10 %, un total por grado, y las corridas de antes, que se reabren y suman COMO ANTES. Cifras inventadas. */
import { describe, it, expect } from 'vitest';
import {
  ALG_INS_HEADERS, ALG_INS_PRODUCTOS, ALG_INS_PARAMS, algInsNuevo, algInsCalcular, algInsBuildRows, algInsDesdeHoja, algInsResumenHoja,
  algInsParamsAlDia, algInsParamsMigrar, algInsParamsDef, algInsValidar, algInsExcelCorrida,
} from './algas-insumos.model.js';

const k = (nombre) => ALG_INS_PRODUCTOS.find((p) => p.p === nombre).k;
const objetos = (rows) => rows.map((r) => Object.fromEntries(ALG_INS_HEADERS.map((h, i) => [h, r[i]])));
const corrida = () => { const m = algInsNuevo('2026-12-25'); m.corrida = '905'; m.modulos = ['3']; m.tecnico = 'Juan Murillo - Andy Carló'; m.pbrTn = '2'; m.pbrN = '1';
  m.dias = [{ prod: '70', tw: '1', tn: '10' }, { prod: '140', tw: '1', tn: '10' }]; return m; };
const fila = (Tipo, Bloque, Concepto, Valor) => ({ Corrida: '590', 'Módulos': '3', 'Técnico': 'X', Fecha: '2026-12-01', Tipo, Bloque, Concepto, Valor });
// Como la guardaba la ficha hasta el 25-12: 1 día de 70 fundas = 80 con sus matrices.
const deAntes = () => [fila('Día', 'Día 1', 'Fundas de producción', 70),
  ...Object.entries({ 'Sol. 1 (nitrato y fosfato) por funda': 12, 'Sol. 2 (metasilicato) por funda': 6, 'Sol. 3 (hierro y metales) por funda': 10, 'Sol. 4 (vitaminas) por funda': 3.5,
    'Volumen adicional por solución y día': 200, 'Nitrato en la solución madre': 440, 'Fosfato en la solución madre': 15, 'Metasilicato en la solución madre': 120,
    'Cloruro férrico (G.T.) en la solución madre': 20, 'Metales en la solución madre': 2, 'Thiosulfato por día de entrega': 100 }).map(([c, v]) => fila('Dosis', 'Fundas', c, v))];

describe('Insumos de Algas · G.T. y G.A.', () => {
  it('🔴 Fundas, por funda, lo del Excel de Luis más el 10 %', () => {
    const R = algInsCalcular(corrida()), F = R.bloques.Fundas, n = R.fundas;
    expect(n).toBe(70 + 2 * 10 + 140 + 20);
    const conSil = n - 48;
    const g = { 'Nitrato (G.T.)': 4 * n, 'Fosfato (G.T.)': 0.18 * n, 'Metasilicato (G.T.)': 0.72 * conSil, 'Cloruro férrico (G.T.)': 0.05 * n, Metales: 0.01 * n,
      Tiamina: 0.0035 * n, Biotina: 0.00035 * n, 'Vitamina B12': 0.00035 * n, Thiosulfato: 0.6 * n };
    for (const [p, v] of Object.entries(g)) expect(F[k(p)], p).toBeCloseTo(v * 1.1, 9);
    expect(F[k('Agua destilada')], 'sin la del thiosulfato').toBeCloseTo(((20 + 1.5 + 10 + 3.5) * n + 6 * conSil) * 1.1, 6);
  });
  it('🔴 Cepas gasta sólo G.A.; Fundas, Masivos, Premasivos y PBR sólo G.T.; cada grado con su total', () => {
    const R = algInsCalcular(corrida());
    for (const p of ['Nitrato', 'Fosfato', 'Metasilicato', 'Cloruro férrico']) {
      const ga = k(p + ' (G.A.)'), gt = k(p + ' (G.T.)');
      expect(R.bloques.Cepas[ga], p).toBeGreaterThan(0);
      expect(R.bloques.Cepas[gt], p).toBe(0);
      for (const b of ['Fundas', 'Masivos', 'Premasivos', 'PBR']) expect(R.bloques[b][ga], p + b).toBe(0);
      expect(R.total[ga], p).toBe(R.bloques.Cepas[ga]);
      expect(R.total[gt], p).toBeCloseTo(R.bloques.Fundas[gt] + R.bloques.Masivos[gt] + R.bloques.PBR[gt], 9);
    }
    expect(ALG_INS_PRODUCTOS.filter((p) => ['Tiamina', 'Biotina', 'Vitamina B12'].includes(p.p)).map((p) => p.g)).toEqual(['GA', 'GA', 'GA']);
    expect(ALG_INS_PRODUCTOS.map((p) => p.g || '').filter((g, i, l) => g !== l[i - 1]), 'agrupados').toEqual(['GT', 'GA', '']);
  });
  it('🔴 una corrida de antes se reabre con SU fórmula: las mismas cifras, al re-guardarla también', () => {
    const m = algInsDesdeHoja(deAntes(), '590');
    const esperado = (x) => { const F = algInsCalcular(x).bloques.Fundas;
      expect(F[k('Nitrato (G.T.)')]).toBeCloseTo((80 * 12 + 200) * 0.44, 9);
      expect(F[k('Fosfato (G.T.)')]).toBeCloseTo((80 * 12 + 200) * 0.015, 9);
      expect(F[k('Metasilicato (G.T.)')]).toBeCloseTo((32 * 6 + 200) * 0.12, 9);
      expect(F[k('Cloruro férrico (G.T.)')]).toBeCloseTo((80 * 10 + 200) * 0.02, 9);
      expect(F[k('Thiosulfato')]).toBe(100);
      expect(F[k('Agua destilada')]).toBeCloseTo((80 * 12 + 200) + (32 * 6 + 200) + (80 * 10 + 200) + (80 * 3.5 + 200), 9); };
    esperado(m);
    esperado(algInsDesdeHoja(objetos(algInsBuildRows(m)), '590'));
  });
  it('🔴 una corrida nueva no guarda las dosis de antes; ida y vuelta, el mismo total', () => {
    const rows = algInsBuildRows(corrida());
    expect(rows.some((r) => /Volumen adicional|Thiosulfato por día/.test(r[6]))).toBe(false);
    expect(rows.find((r) => r[6] === 'Adicional en cada solución').slice(7, 9)).toEqual(['%', 10]);
    const back = algInsDesdeHoja(objetos(rows), '905');
    expect(back.params).toEqual(corrida().params);
    expect(algInsCalcular(back).total).toEqual(algInsCalcular(corrida()).total);
  });
  it('🔴 al día para una corrida nueva: cambia sólo lo de Fundas del 25-12; unas dosis ya nuevas no se tocan', () => {
    const viejas = algInsParamsMigrar({ 'fun.extra': '200', 'fun.thioDia': '100', 'fun.ml1': '12', 'fun.g.metales': '2', 'fun.ml4': '4', 'mas.cloro': '40' });
    const p = algInsParamsAlDia(viejas);
    expect(p).toMatchObject({ 'fun.ml1': '20', 'fun.mlFos': '1.5', 'fun.g.metales': '1', 'fun.extraPct': '10', 'fun.mlThio': '3', 'fun.ml4': '4', 'mas.cloro': '40' });
    expect(Object.keys(p).filter((x) => x === 'fun.extra' || x === 'fun.thioDia')).toEqual([]);
    const nuevas = { ...algInsParamsDef(), 'fun.ml1': '21' };
    expect(algInsParamsAlDia(nuevas)).toEqual(nuevas);
    expect(ALG_INS_PARAMS.filter((x) => x.antes).map((x) => x.k)).toEqual(['fun.extra', 'fun.thioDia']);
  });
  it('🔴 en el resumen de la hoja, el nitrato sin grado va por bloque y su Total se rehace por grado', () => {
    const r = algInsResumenHoja([fila('Resultado', 'Total', 'Nitrato', 60), fila('Resultado', 'Cepas', 'Nitrato', 10), fila('Resultado', 'Fundas', 'Nitrato', 20.1), fila('Resultado', 'Masivos', 'Nitrato', 29.9)])[0];
    expect(r.total).toEqual({ nitrato: 50, nitratoGA: 10 });
    // y el de un producto que ya venía con su grado se queda como se guardó (la suma de sus bloques, redondeados, podría diferir)
    const c = 'Cloruro férrico (G.T.)', t = algInsResumenHoja([fila('Resultado', 'Fundas', c, 6.999), fila('Resultado', 'Total', c, 7), fila('Resultado', 'Total', 'Nitrato', 60)])[0].total;
    expect(t).toEqual({ cloruroFeGT: 7 });
  });
  it('el adicional es un porcentaje: 200 no se guarda', () => {
    const m = corrida(); m.params['fun.extraPct'] = '200';
    expect(algInsValidar(m).errores).toEqual(['Fundas · Adicional en cada solución: es un porcentaje, de 0 a 100 (dice 200).']);
    m.params['fun.extraPct'] = '0';
    expect(algInsValidar(m).errores).toEqual([]);
  });
  it('el Excel: columna «Grado», y en Fundas una columna por solución', () => {
    const x = algInsExcelCorrida(corrida());
    expect(x.Resumen.filter((r) => /^Nitrato/.test(r[0])).map((r) => r.slice(0, 3))).toEqual([['Nitrato (G.T.)', 'G.T.', 'g'], ['Nitrato (G.A.)', 'G.A.', 'g']]);
    expect(x.Fundas[0].slice(6)).toEqual(['Nitrato (mL)', 'Fosfato (mL)', 'Metasilicato (mL)', 'Cloruro férrico y metales (mL)', 'Vitaminas (Sol. 4) (mL)', 'Thiosulfato (mL)']);
    expect(x.Fundas.find((r) => r[0] === 'Totales')).toHaveLength(12);
    expect(x.Fundas.find((r) => r[0] === 'Tiamina en la solución madre')).toEqual(['Tiamina en la solución madre', 1, 'g', 'G.A.']);
  });
});
