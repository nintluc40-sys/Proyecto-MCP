/* LAB. ALGAS · 🧪 INSUMOS · el modelo de cálculo (2026-12-04, usuario). El caso es la corrida 577 de «ALGAS Químicos.xlsx»
   (hoja «Algas (2)»): sus días de entrega y sus dosis. Donde el usuario mantuvo el cálculo del Excel, la cifra es la del Excel;
   donde decidió otra cosa (Cepas con llenado, PBR con dos toneladas, matrices enteras, metasilicato sólo Tw), la de su regla. */
import { describe, it, expect } from 'vitest';
import {
  ALG_INS_SHEET, ALG_INS_HEADERS, ALG_INS_TECNICOS, algInsTecnicoValido, ALG_INS_PRODUCTOS, ALG_INS_PARAMS, ALG_INS_EXCEL_VARIAS_CAB,
  algInsNum, algInsModulosTxt, algInsNuevo, algInsCalcular, algInsBuildRows, buildAlgInsPayload, algInsValidar,
  algInsDesdeHoja, algInsResumenHoja, algInsExcelVarias, algInsExcelCorrida, algInsEnRango, algInsFechaIso,
} from './algas-insumos.model.js';

/** La corrida 577 tal como la trae el Excel (B27:C31, B49:B53 y el día 5 «1 Tw 1 Tt» con sus 48 fundas sin silicato). */
function corrida577() {
  const m = algInsNuevo('2026-12-04');
  m.corrida = '577'; m.modulos = ['5', '4']; m.tecnico = 'John Muñoz - Nelson de la Cruz';
  m.dias = [
    { prod: '150', veces: '2', tw: '2', tn: '40' }, { prod: '120', veces: '2', tw: '2', tn: '40' },
    { prod: '150', veces: '2', tw: '3', tn: '75' }, { prod: '120', veces: '2', tw: '2', tn: '40' },
    { prod: '90', veces: '1', tw: '1', tt: '1', fundasTt: '48', tn: '40' },
  ];
  return m;
}
const comoObjetos = (rows) => rows.map((r) => Object.fromEntries(ALG_INS_HEADERS.map((h, i) => [h, r[i]])));
const k = (nombre) => ALG_INS_PRODUCTOS.find((p) => p.p === nombre).k;

describe('Insumos de Algas · los números tecleados', () => {
  it('coma o punto decimal; vacío es null; negativo o texto es NaN', () => {
    expect(algInsNum('1,5')).toBe(1.5);
    expect(algInsNum(' 12.5 ')).toBe(12.5);
    expect(algInsNum('')).toBe(null);
    expect(algInsNum(null)).toBe(null);
    expect(algInsNum('-3')).toBeNaN();
    expect(algInsNum('abc')).toBeNaN();
    expect(algInsNum('1.2.3')).toBeNaN();
    expect(algInsNum(-1)).toBeNaN();
    expect(algInsNum(0)).toBe(0);
  });
  it('los módulos: sin repetir, CIO primero y en orden numérico', () => {
    expect(algInsModulosTxt(['10', '5', 'cio', '4', '5'])).toBe('CIO, 4, 5, 10');
    expect(algInsModulosTxt([])).toBe('');
  });
  it('las dosis nacen con los valores del Excel', () => {
    const m = algInsNuevo('');
    expect(m.dias).toHaveLength(5);
    expect(m.dias[0].veces).toBe('2');
    expect(m.params['cep.vol1']).toBe('0.75');
    expect(m.params['pbr.tn']).toBe('12.5');
    expect(m.params['pbr.tnDes']).toBe('3');
    expect(new Set(ALG_INS_PARAMS.map((p) => p.b + '|' + p.c)).size).toBe(ALG_INS_PARAMS.length);   // el concepto es la llave al reabrir
  });
});

describe('Insumos de Algas · la corrida 577 del Excel', () => {
  const R = algInsCalcular(corrida577());
  it('Masivos: lo mismo que el Excel (filas 49 a 53), con el metasilicato del día 5 a la mitad', () => {
    expect(R.tnMasivos).toBe(235);
    expect(R.bloques.Masivos[k('Cloro')]).toBe(16450);          // 70 mL/Tn × 235 Tn
    expect(R.bloques.Masivos[k('Trilon B')]).toBe(3525);
    expect(R.bloques.Masivos[k('Metasilicato')]).toBe(6450);    // 1200 + 1200 + 2250 + 1200 + 600 (I53 = /2)
  });
  it('Fundas: matrices enteras hacia arriba, «veces» del día y el silicato sin las fundas de Tt', () => {
    expect(R.dias.map((d) => d.matrices)).toEqual([22, 18, 22, 18, 13]);
    expect(R.dias.map((d) => d.fundas)).toEqual([194, 156, 194, 156, 103]);
    expect(R.fundas).toBe(803);
    expect(R.sol[1]).toBe((803 - 48) * 6 + 5 * 200);                  // Sol. 2 sin las 48 de Tt
    expect(R.bloques.Fundas[k('Cloro')]).toBe(750 * 5);              // por día real
    expect(R.bloques.Fundas[k('Thiosulfato')]).toBe(100 * 5);
    expect(R.bloques.Fundas[k('Nitrato')]).toBeCloseTo(10636 * 440 / 1000, 6);
  });
  it('Cepas: frascos × su llenado (≈178 L, no los 241 del Excel)', () => {
    expect(R.cepas).toMatchObject({ n2: 93, n1: 31, n150: 31, tubos: 93 });
    expect(R.cepas.litros).toBeCloseTo(93 * 1.6 + 31 * 0.75 + 31 * 0.15 + 93 * 0.01, 9);
    expect(R.bloques.Cepas[k('Nitrato')]).toBeCloseTo(60 * R.cepas.litros / 400, 9);
  });
  it('PBR: nutrientes sobre 12,5 Tn, desinfección sobre 3 Tn, y el cuadro fijo se SUMA', () => {
    expect(R.bloques.PBR[k('Nitrato')]).toBe(875);
    expect(R.bloques.PBR[k('Cloro')]).toBe(3 * 70 + 500);
    expect(R.bloques.PBR[k('Thiosulfato')]).toBe(3 * 9 + 50);
    expect(R.bloques.PBR[k('Sodpol')]).toBe(3);
    expect(R.bloques.PBR[k('Ácido muriático')]).toBe(4);
  });
  it('el Total suma los cuatro bloques; la B12 de Cepas y la de Fundas son UN producto', () => {
    const b12 = k('Vitamina B12');
    expect(R.total[b12]).toBeCloseTo(R.bloques.Cepas[b12] + R.bloques.Fundas[b12], 12);
    expect(R.bloques.Cepas[b12]).toBeGreaterThan(0);
    expect(R.bloques.Fundas[b12]).toBeGreaterThan(0);
    expect(R.total[k('Cloro')]).toBe(3750 + 16450 + 710);
  });
});

describe('Insumos de Algas · las reglas de la corrida', () => {
  it('«veces» vacía vale 2; «0» vale 0', () => {
    const m = algInsNuevo(''); m.dias = [{ prod: '70', veces: '' }];
    expect(algInsCalcular(m).dias[0].fundas).toBe(70 + 2 * 10);
    m.dias[0].veces = '0';
    expect(algInsCalcular(m).dias[0].fundas).toBe(70);
  });
  it('un día sólo de Tt no lleva metasilicato en masivos', () => {
    const m = algInsNuevo(''); m.dias = [{ tt: '2', tn: '40' }];
    expect(algInsCalcular(m).bloques.Masivos[k('Metasilicato')]).toBe(0);
    expect(algInsCalcular(m).bloques.Masivos[k('Nitrato')]).toBe(2800);
  });
  it('los días vacíos no cuentan (ni para el cloro por día)', () => {
    const m = corrida577(); m.dias.splice(2, 0, { veces: '2' });
    expect(algInsCalcular(m).bloques.Fundas[k('Cloro')]).toBe(750 * 5);
    m.dias.pop();
    expect(algInsCalcular(m).bloques.Fundas[k('Cloro')]).toBe(750 * 4);
  });
  it('una dosis cambiada cambia su producto', () => {
    const m = corrida577(); m.params['mas.cloro'] = '80';
    expect(algInsCalcular(m).bloques.Masivos[k('Cloro')]).toBe(80 * 235);
  });
  it('el Real y la diferencia', () => {
    const m = corrida577(); m.real[k('Nitrato')] = '21000';
    const R = algInsCalcular(m);
    expect(R.real[k('Nitrato')]).toBe(21000);
    expect(R.dif[k('Nitrato')]).toBeCloseTo(21000 - R.total[k('Nitrato')], 9);
    expect(R.dif[k('Fosfato')]).toBe(null);
  });
});

describe('Insumos de Algas · las filas de la hoja', () => {
  const m = corrida577(); m.real[k('Cloro')] = '20000';
  const rows = algInsBuildRows(m);
  it('cada fila con las 11 columnas, la corrida delante y un ID único al final', () => {
    expect(ALG_INS_HEADERS[ALG_INS_HEADERS.length - 1]).toBe('ID');
    expect(rows.every((r) => r.length === ALG_INS_HEADERS.length)).toBe(true);
    expect(rows.every((r) => r[0] === '577' && r[1] === '4, 5' && r[3] === '2026-12-04')).toBe(true);
    expect(new Set(rows.map((r) => r[10])).size).toBe(rows.length);
  });
  it('días, dosis y resultados; el Total lleva el Real', () => {
    const o = comoObjetos(rows);
    expect(o.filter((r) => r.Tipo === 'Día' && r.Concepto === 'Fundas de producción').map((r) => r.Valor)).toEqual([150, 120, 150, 120, 90]);
    expect(o.filter((r) => r.Tipo === 'Dosis')).toHaveLength(ALG_INS_PARAMS.length);
    const cloro = o.find((r) => r.Tipo === 'Resultado' && r.Bloque === 'Total' && r.Concepto === 'Cloro');
    expect(cloro).toMatchObject({ Valor: 20910, Real: 20000, Unidad: 'mL' });
    expect(o.some((r) => r.Bloque === 'Cepas' && r.Concepto === 'Cloro')).toBe(false);   // sólo lo que tiene cantidad
  });
  it('un día vacío en medio no se guarda y los de después se renumeran', () => {
    const m2 = corrida577(); m2.dias.splice(1, 0, { veces: '2' });
    const dias = comoObjetos(algInsBuildRows(m2)).filter((r) => r.Tipo === 'Día' && r.Concepto === 'Fundas de producción');
    expect(dias.map((r) => r.Bloque)).toEqual(['Día 1', 'Día 2', 'Día 3', 'Día 4', 'Día 5']);
  });
  it('el payload va a «Insumos Algas»', () => {
    const p = buildAlgInsPayload(m);
    expect(p.sheetName).toBe(ALG_INS_SHEET);
    expect(ALG_INS_SHEET).toBe('Insumos Algas');
    expect(p.headers).toEqual(ALG_INS_HEADERS);
  });
});

describe('Insumos de Algas · reabrir desde la hoja', () => {
  it('ida y vuelta: la misma corrida, también si la hoja la devuelve con comas, número y fecha dd/mm/yyyy', () => {
    const m = corrida577(); m.real[k('Trilon B')] = '3400'; m.params['fun.ml4'] = '4';
    const hoja = comoObjetos(algInsBuildRows(m)).map((r) => ({ ...r, Corrida: 577, Fecha: '04/12/2026',
      Valor: typeof r.Valor === 'number' ? String(r.Valor).replace('.', ',') : r.Valor }));
    const back = algInsDesdeHoja(hoja, '577');
    expect(back.fecha).toBe('2026-12-04');
    expect(back.modulos).toEqual(['4', '5']);
    expect(back.tecnico).toBe('John Muñoz - Nelson de la Cruz');
    expect(back.dias).toHaveLength(5);
    expect(back.dias[4]).toMatchObject({ prod: '90', veces: '1', fundasTt: '48', tw: '1', tt: '1', tn: '40' });
    expect(back.params['fun.ml4']).toBe('4');
    expect(back.real[k('Trilon B')]).toBe('3400');
    expect(algInsCalcular(back).total).toEqual(algInsCalcular(m).total);
  });
  it('otra corrida, o ninguna: null', () => {
    const hoja = comoObjetos(algInsBuildRows(corrida577()));
    expect(algInsDesdeHoja(hoja, '578')).toBe(null);
    expect(algInsDesdeHoja(hoja, '')).toBe(null);
    expect(algInsDesdeHoja([], '577')).toBe(null);
  });
  it('la fecha de la hoja, venga como venga', () => {
    expect(algInsFechaIso('2026-12-04T05:00:00.000Z')).toBe('2026-12-04');
    expect(algInsFechaIso('4/12/2026')).toBe('2026-12-04');
    expect(algInsFechaIso(new Date(2026, 11, 4))).toBe('2026-12-04');
  });
});

describe('Insumos de Algas · validar', () => {
  it('el técnico: una de las 6 duplas de la lista (usuario, 2026-12-07: «Solo la lista»)', () => {
    expect(ALG_INS_TECNICOS).toHaveLength(6);
    expect(ALG_INS_TECNICOS[0]).toBe('Juan Murillo - Andy Carló');
    expect(ALG_INS_TECNICOS[5]).toBe('Rudy Orrala - José Rodriguez');
    expect(algInsTecnicoValido('  John Muñoz - Nelson de la Cruz ')).toBe(true);
    expect(algInsTecnicoValido('Nelson')).toBe(false);
    const m = corrida577(); m.tecnico = 'Nelson';
    expect(algInsValidar(m).errores).toEqual(['«Nelson» no es una de las duplas de la lista: elige una.']);
    m.tecnico = '';
    expect(algInsValidar(m).errores).toEqual(['Falta el técnico: elige la dupla.']);
  });
  it('todo en orden: sin errores ni avisos', () => {
    expect(algInsValidar(corrida577())).toEqual({ errores: [], avisos: [] });
  });
  it('falta lo de arriba', () => {
    const m = algInsNuevo('');
    const e = algInsValidar(m).errores.join(' | ');
    expect(e).toContain('corrida');
    expect(e).toContain('técnico');
    expect(e).toContain('módulo');
    expect(e).toContain('fecha');
    expect(e).toContain('al menos un día');
  });
  it('números mal escritos, más fundas de Tt que fundas, dosis vacía y Real mal escrito', () => {
    const m = corrida577();
    m.dias[0].tn = 'cuarenta';
    m.dias[1].fundasTt = '999';
    m.params['cep.vol2'] = '';
    m.real[k('Nitrato')] = '-5';
    const e = algInsValidar(m).errores.join(' | ');
    expect(e).toContain('Día 1: «Toneladas de masivos» no es un número válido');
    expect(e).toContain('Día 2: hay más fundas de Tt (999) que fundas en total (156)');
    expect(e).toContain('Dosis vacía: Cepas · Llenado del frasco de 2 L');
    expect(e).toContain('El Real de «Nitrato»');
  });
  it('avisos: masivos sin toneladas, toneladas sin especie, y un día vacío en medio', () => {
    const m = corrida577();
    m.dias[0].tn = '';
    m.dias[1].tw = '';
    m.dias.splice(2, 0, { veces: '2' });
    const a = algInsValidar(m).avisos.join(' | ');
    expect(a).toContain('Día 1: tiene masivos pero no toneladas');
    expect(a).toContain('Día 2: tiene toneladas pero no dice cuántos masivos');
    expect(a).toContain('Día 3 está vacío');
  });
});

describe('Insumos de Algas · tablero y Excel', () => {
  const m1 = corrida577();
  const m2 = corrida577(); m2.corrida = '580'; m2.real[k('Cloro')] = '21000';
  const m3 = corrida577(); m3.corrida = '6';
  const hoja = comoObjetos([...algInsBuildRows(m1), ...algInsBuildRows(m2), ...algInsBuildRows(m3)]);
  it('el resumen de la hoja: una entrada por corrida, de la más alta a la más baja (como números)', () => {
    const r = algInsResumenHoja(hoja);
    expect(r.map((x) => x.corrida)).toEqual(['580', '577', '6']);
    expect(r[0].total[k('Cloro')]).toBe(20910);
    expect(r[0].real[k('Cloro')]).toBe(21000);
    expect(r[1].real[k('Cloro')]).toBe(undefined);
    expect(r[0].bloques.PBR[k('Sodpol')]).toBe(3);
  });
  it('el rango de corridas', () => {
    expect(algInsEnRango('577', '570', '579')).toBe(true);
    expect(algInsEnRango('580', '570', '579')).toBe(false);
    expect(algInsEnRango('6', '570', '')).toBe(false);
    expect(algInsEnRango('6', '', '')).toBe(true);
  });
  it('el Excel de varias corridas: una fila por corrida y producto, con la diferencia', () => {
    const f = algInsExcelVarias(algInsResumenHoja(hoja), '577', '');
    expect(ALG_INS_EXCEL_VARIAS_CAB[0]).toBe('Corrida');
    expect(new Set(f.map((r) => r[0]))).toEqual(new Set(['580', '577']));
    const cloro580 = f.find((r) => r[0] === '580' && r[4] === 'Cloro');
    expect(cloro580.slice(4)).toEqual(['Cloro', 'mL', '', 3750, 16450, 710, 20910, 21000, 90]);
    expect(f.find((r) => r[0] === '577' && r[4] === 'Cloro')[11]).toBe('');
    expect(f.every((r) => r.length === ALG_INS_EXCEL_VARIAS_CAB.length)).toBe(true);
  });
  it('el Excel de la corrida: Resumen y una hoja por bloque, cada una con sus dosis', () => {
    const m = corrida577(); m.real[k('Nitrato')] = '21000';
    const x = algInsExcelCorrida(m);
    expect(Object.keys(x)).toEqual(['Resumen', 'Cepas', 'Fundas', 'Masivos', 'PBR']);
    expect(x.Resumen[0]).toEqual(['Corrida', '577']);
    expect(x.Resumen[3]).toEqual(['Fecha', '04/12/2026']);
    const nit = x.Resumen.find((r) => r[0] === 'Nitrato');
    expect(nit[7]).toBe(21000);
    expect(nit[9]).toBe(Math.round((21000 - algInsCalcular(m).total[k('Nitrato')]) / algInsCalcular(m).total[k('Nitrato')] * 1000) / 10);
    expect(x.Resumen.some((r) => r[0] === 'EDTA')).toBe(true);
    expect(x.Fundas.filter((r) => /^Día /.test(r[0]))).toHaveLength(5);
    expect(x.Masivos.find((r) => r[0] === 'Día 5')[4]).toBe(50);   // parte Tw del día 5
    for (const b of ['Cepas', 'Fundas', 'Masivos', 'PBR']) expect(x[b].some((r) => r[0] === 'Dosis'), b).toBe(true);
    expect(x.PBR.find((r) => r[0] === 'Sodpol')).toEqual(['Sodpol', 'L', 3]);
  });
});
