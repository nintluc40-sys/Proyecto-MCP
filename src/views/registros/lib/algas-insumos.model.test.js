/* LAB. ALGAS · 🧪 INSUMOS · el modelo de cálculo (2026-12-04, usuario; cambiado el 07-12 desde «CONSUMO DE ALGAS (2).xlsx»).
   Los casos son corridas del Excel: la 577 (con sus dosis de entonces) y la 612 (la última). Donde el usuario mantuvo el cálculo
   del Excel, la cifra es la del Excel; donde decidió otra cosa (Cepas con llenado, matrices enteras, metasilicato sólo Tw), la
   de su regla. 07-12: PBR = todas las dosis × «Toneladas de PBR»; Proline A y B por fotobiorreactor; «veces» y fundas sin
   silicato automáticas (2 / 1 el último día; 48 el último día); sin Real; dosis por módulos. */
import { describe, it, expect } from 'vitest';
import {
  ALG_INS_SHEET, ALG_INS_HEADERS, ALG_INS_TECNICOS, algInsTecnicoValido, ALG_INS_PRODUCTOS, ALG_INS_PARAMS, ALG_INS_EXCEL_VARIAS_CAB,
  ALG_INS_DIA, ALG_INS_DOSIS_MOD, algInsParamsExcel, algInsParamsDef, algInsDosisPrevias,
  algInsNum, algInsModulosTxt, algInsNuevo, algInsCalcular, algInsBuildRows, buildAlgInsPayload, algInsValidar,
  algInsDesdeHoja, algInsResumenHoja, algInsExcelVarias, algInsExcelCorrida, algInsEnRango, algInsFechaIso,
} from './algas-insumos.model.js';

/** La corrida 577 tal como la trae el Excel (días, masivos y sus dosis de entonces: 70/9/3/15/70 y el cuadro 3/4/500/50). */
function corrida577() {
  const m = algInsNuevo('2026-12-04');
  m.corrida = '577'; m.modulos = ['5', '4']; m.tecnico = 'John Muñoz - Nelson de la Cruz';
  m.dias = [
    { prod: '150', tw: '2', tn: '40' }, { prod: '120', tw: '2', tn: '40' },
    { prod: '150', tw: '3', tn: '75' }, { prod: '120', tw: '2', tn: '40' },
    { prod: '90', tw: '1', tt: '1', tn: '40' },
  ];
  m.pbrTn = '12.5'; m.pbrN = '4';
  Object.assign(m.params, { 'mas.thio': '9', 'mas.vitc': '3', 'mas.trilon': '15', 'mas.nitrato': '70',
    'pbr.sodpol': '3', 'pbr.muriatico': '4', 'pbr.cloro': '500', 'pbr.thio': '50' });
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
  it('por día se teclean sólo fundas de producción, masivos y toneladas (07-12)', () => {
    // 10-12: y los premasivos con sus toneladas (algas-insumos-premasivos.test.js).
    expect(ALG_INS_DIA.map((f) => f.c)).toEqual(['Fundas de producción', 'Masivos Tw', 'Masivos Tt', 'Toneladas de masivos', 'Premasivos', 'Toneladas de premasivos']);
    const m = algInsNuevo('');
    expect(m.dias).toHaveLength(5);
    expect(m).toMatchObject({ pbrTn: '', pbrN: '' });
    expect(new Set(ALG_INS_PARAMS.map((p) => p.b + '|' + p.c)).size).toBe(ALG_INS_PARAMS.length);   // el concepto es la llave al reabrir
  });
});

describe('Insumos de Algas · las dosis (07-12: las del Excel «CONSUMO DE ALGAS (2)»)', () => {
  it('sin módulos: las de la corrida 612; Cepas y Fundas, las de siempre', () => {
    const d = algInsParamsDef();
    expect([d['mas.cloro'], d['mas.thio'], d['mas.vitc'], d['mas.trilon'], d['mas.nitrato'], d['mas.fosfato'], d['mas.metasilicato']])
      .toEqual(['70', '6', '7', '20', '50', '10', '30']);
    expect([d['pbr.sodpol'], d['pbr.muriatico'], d['pbr.cloro'], d['pbr.thio'], d['pbr.prolineA'], d['pbr.prolineB']]).toEqual(['6', '8', '600', '150', '2', '2']);
    expect([d['cep.g.nitrato'], d['fun.veces'], d['fun.vecesUlt'], d['fun.sinSilUlt']]).toEqual(['60', '2', '1', '48']);   // las de Fundas del 25-12: algas-insumos-grados.test.js
    expect(algInsParamsExcel('CIO')).toEqual(d);
    expect(algInsParamsExcel('')).toEqual(d);
  });
  it('por módulos: las de la última corrida de esa pareja en el Excel', () => {
    expect(algInsParamsExcel('9, 10')['mas.cloro']).toBe('40');                          // 608
    expect(algInsParamsExcel('4, 5')).toMatchObject({ 'mas.vitc': '9', 'mas.trilon': '22', 'pbr.cloro': '500', 'pbr.thio': '50' });   // 607
    expect(algInsParamsExcel('8')).toMatchObject({ 'mas.vitc': '7', 'pbr.sodpol': '4', 'pbr.cloro': '1200' });   // 611
    expect(algInsParamsExcel('1, 2')).toMatchObject({ 'mas.thio': '9', 'mas.vitc': '3', 'pbr.thio': '248' });    // 610
    expect(algInsParamsExcel('3')).toEqual(algInsParamsDef());                           // 612
    expect(new Set(Object.keys(ALG_INS_DOSIS_MOD))).toEqual(new Set(['1, 2', '3', '4, 5', '6, 7', '8', '9, 10']));
    for (const e of Object.values(ALG_INS_DOSIS_MOD)) for (const kk of Object.keys(e.d)) expect(ALG_INS_PARAMS.some((p) => p.k === kk), kk).toBe(true);
    expect(algInsParamsExcel('toString')).toEqual(algInsParamsDef());                    // no se cuela nada del prototipo
  });
  it('una corrida nueva toma las de la corrida guardada MÁS ALTA de esos módulos', () => {
    const de = (c, mods, cloro) => { const m = corrida577(); m.corrida = c; m.modulos = mods; m.params['mas.cloro'] = cloro; return algInsBuildRows(m); };
    const hoja = comoObjetos([...de('590', ['4', '5'], '60'), ...de('600', ['4', '5'], '55'), ...de('605', ['8'], '33')]);
    const p = algInsDosisPrevias(hoja, '4, 5', '');
    expect(p.corrida).toBe('600');
    expect(p.params['mas.cloro']).toBe('55');
    expect(algInsDosisPrevias(hoja, '4, 5', '600').corrida).toBe('590');   // la que se está escribiendo no cuenta
    expect(algInsDosisPrevias(hoja, '3', '')).toBe(null);
    expect(algInsDosisPrevias(hoja, '', '')).toBe(null);
    expect(algInsDosisPrevias([], '4, 5', '')).toBe(null);
  });
});

describe('Insumos de Algas · la corrida 577 del Excel', () => {
  const R = algInsCalcular(corrida577());
  it('Masivos: lo mismo que el Excel, con el metasilicato del día 5 a la mitad', () => {
    expect(R.tnMasivos).toBe(235);
    expect(R.bloques.Masivos[k('Cloro')]).toBe(16450);          // 70 mL/Tn × 235 Tn
    expect(R.bloques.Masivos[k('Trilon B')]).toBe(3525);
    expect(R.bloques.Masivos[k('Metasilicato (G.T.)')]).toBe(6450);    // 1200 + 1200 + 2250 + 1200 + 600 (I53 = /2)
  });
  it('Fundas: matrices enteras hacia arriba, 2 veces cada día y 1 el último, y el último sin 48 fundas de silicato', () => {
    expect(R.dias.map((d) => d.matrices)).toEqual([22, 18, 22, 18, 13]);
    expect(R.dias.map((d) => d.veces)).toEqual([2, 2, 2, 2, 1]);
    expect(R.dias.map((d) => d.fundas)).toEqual([194, 156, 194, 156, 103]);
    expect(R.dias.map((d) => d.fundasTt)).toEqual([0, 0, 0, 0, 48]);
    expect(R.prod).toBe(630);
    expect(R.fundas).toBe(803);
    expect(R.sol[2]).toBeCloseTo((803 - 48) * 6 * 1.1, 6);           // metasilicato, sin las 48 de Tt
    expect(R.bloques.Fundas[k('Cloro')]).toBe(750 * 5);              // por día real
    expect(R.bloques.Fundas[k('Thiosulfato')]).toBeCloseTo(803 * 3 * 1.1 * 0.2, 6);   // por funda (25-12)
    expect(R.bloques.Fundas[k('Nitrato (G.T.)')]).toBeCloseTo(803 * 20 * 1.1 * 0.2, 6);
  });
  it('Cepas: frascos × su llenado (≈178 L, no los 241 del Excel)', () => {
    expect(R.cepas).toMatchObject({ n2: 93, n1: 31, n150: 31, tubos: 93 });
    expect(R.cepas.litros).toBeCloseTo(93 * 1.6 + 31 * 0.75 + 31 * 0.15 + 93 * 0.01, 9);
    expect(R.bloques.Cepas[k('Nitrato (G.A.)')]).toBeCloseTo(60 * R.cepas.litros / 400, 9);
  });
  it('PBR: TODAS las dosis × las toneladas de PBR, más el cuadro de la corrida y Proline por fotobiorreactor', () => {
    expect(R.pbrTn).toBe(12.5);
    expect(R.bloques.PBR[k('Nitrato (G.T.)')]).toBe(875);
    expect(R.bloques.PBR[k('Cloro')]).toBe(70 * 12.5 + 500);
    expect(R.bloques.PBR[k('Thiosulfato')]).toBe(9 * 12.5 + 50);
    expect(R.bloques.PBR[k('Vitamina C')]).toBe(3 * 12.5);
    expect(R.bloques.PBR[k('Metasilicato (G.T.)')]).toBe(30 * 12.5);
    expect(R.bloques.PBR[k('Sodpol')]).toBe(3);
    expect(R.bloques.PBR[k('Ácido muriático')]).toBe(4);
    expect(R.bloques.PBR[k('Proline A')]).toBe(8);   // 2 L × 4 fotobiorreactores
    expect(R.bloques.PBR[k('Proline B')]).toBe(8);
  });
  it('el Total suma los cinco bloques; la B12 de Cepas y la de Fundas son UN producto', () => {
    const b12 = k('Vitamina B12');
    expect(R.total[b12]).toBeCloseTo(R.bloques.Cepas[b12] + R.bloques.Fundas[b12], 12);
    expect(R.bloques.Cepas[b12]).toBeGreaterThan(0);
    expect(R.bloques.Fundas[b12]).toBeGreaterThan(0);
    expect(R.total[k('Cloro')]).toBe(3750 + 16450 + 1375);
    expect(R.real).toBe(undefined);
  });
});

describe('Insumos de Algas · la corrida 612 del Excel (la última)', () => {
  const m = algInsNuevo('2026-12-01');
  m.corrida = '612'; m.modulos = ['3']; m.params = algInsParamsExcel('3');
  m.dias = [{ prod: '100', tw: '2', tn: '40' }, { prod: '100', tw: '2', tn: '40' }, { prod: '100', tw: '3', tn: '60' }, { prod: '120', tw: '2', tn: '50' }, { prod: '96', tt: '1', tn: '40' }];
  m.pbrTn = '45';
  const R = algInsCalcular(m);
  it('la fila «PBR Cilindros» (45 Tn): la misma cifra que el Excel en cada químico', () => {
    expect(R.bloques.PBR[k('Cloro')] - 600).toBe(3150);
    expect(R.bloques.PBR[k('Thiosulfato')] - 150).toBe(270);
    expect(R.bloques.PBR[k('Vitamina C')]).toBe(315);
    expect(R.bloques.PBR[k('Trilon B')]).toBe(900);
    expect(R.bloques.PBR[k('Nitrato (G.T.)')]).toBe(2250);
    expect(R.bloques.PBR[k('Fosfato (G.T.)')]).toBe(450);
    expect(R.bloques.PBR[k('Metasilicato (G.T.)')]).toBe(1350);
  });
  it('masivos + PBR: los totales del Excel (C2561…H2561) en lo que no es metasilicato', () => {
    const tot = (x) => R.bloques.Masivos[k(x)] + R.bloques.PBR[k(x)];
    expect(tot('Cloro') - 600).toBe(19250);
    expect(tot('Thiosulfato') - 150).toBe(1650);
    expect(tot('Vitamina C')).toBe(1925);
    expect(tot('Trilon B')).toBe(5500);
    expect(tot('Nitrato (G.T.)')).toBe(13750);
    expect(tot('Fosfato (G.T.)')).toBe(2750);
  });
  it('sin fotobiorreactores, Proline sale en 0', () => {
    expect(R.bloques.PBR[k('Proline A')]).toBe(0);
    expect(R.total[k('Proline B')]).toBe(0);
  });
});

describe('Insumos de Algas · las reglas de la corrida', () => {
  it('un solo día es también el último: 1 vez de matrices y 48 fundas sin silicato', () => {
    const m = algInsNuevo(''); m.dias = [{ prod: '70' }];
    const d = algInsCalcular(m).dias[0];
    expect(d.veces).toBe(1);
    expect(d.fundas).toBe(70 + 10);
    expect(d.fundasTt).toBe(48);
  });
  it('el último día es el último CON DATOS, y las dosis de «veces» y de las 48 se pueden cambiar', () => {
    const m = algInsNuevo(''); m.dias = [{ prod: '70' }, { prod: '70' }, {}];
    expect(algInsCalcular(m).dias.map((d) => d.veces)).toEqual([2, 1]);
    m.params['fun.veces'] = '3'; m.params['fun.vecesUlt'] = '2'; m.params['fun.sinSilUlt'] = '20';
    const R = algInsCalcular(m);
    expect(R.dias.map((d) => d.fundas)).toEqual([100, 90]);
    expect(R.dias[1].fundasTt).toBe(20);
  });
  it('las fundas sin silicato nunca pasan de las del día', () => {
    const m = algInsNuevo(''); m.dias = [{ prod: '20' }];
    const d = algInsCalcular(m).dias[0];
    expect(d.fundasTt).toBe(d.fundas);
    expect(algInsCalcular(m).sol[2]).toBe(0);
  });
  it('un día sólo de Tt no lleva metasilicato en masivos', () => {
    const m = algInsNuevo(''); m.dias = [{ tt: '2', tn: '40' }];
    expect(algInsCalcular(m).bloques.Masivos[k('Metasilicato (G.T.)')]).toBe(0);
    expect(algInsCalcular(m).bloques.Masivos[k('Nitrato (G.T.)')]).toBe(2000);
  });
  it('los días vacíos no cuentan (ni para el cloro por día)', () => {
    const m = corrida577(); m.dias.splice(2, 0, {});
    expect(algInsCalcular(m).bloques.Fundas[k('Cloro')]).toBe(750 * 5);
    m.dias.pop();
    expect(algInsCalcular(m).bloques.Fundas[k('Cloro')]).toBe(750 * 4);
  });
  it('una dosis cambiada cambia su producto', () => {
    const m = corrida577(); m.params['mas.cloro'] = '40';
    expect(algInsCalcular(m).bloques.Masivos[k('Cloro')]).toBe(40 * 235);
    expect(algInsCalcular(m).bloques.PBR[k('Cloro')]).toBe(40 * 12.5 + 500);
  });
});

describe('Insumos de Algas · las filas de la hoja', () => {
  const m = corrida577();
  const rows = algInsBuildRows(m);
  it('cada fila con las 12 columnas, la corrida delante, el Real vacío, un ID único y «Fecha hasta» al final', () => {
    // 11-12: «Fecha hasta» va DETRÁS del ID; las 11 de antes no se mueven (la hoja ya escrita sigue valiendo).
    expect(ALG_INS_HEADERS).toEqual(['Corrida', 'Módulos', 'Técnico', 'Fecha', 'Tipo', 'Bloque', 'Concepto', 'Unidad', 'Valor', 'Real', 'ID', 'Fecha hasta']);
    expect(rows.every((r) => r[11] === '')).toBe(true);   // sin periodo, vacía
    expect(rows.every((r) => r.length === ALG_INS_HEADERS.length)).toBe(true);
    expect(rows.every((r) => r[0] === '577' && r[1] === '4, 5' && r[3] === '2026-12-04')).toBe(true);
    expect(rows.every((r) => r[9] === '')).toBe(true);
    expect(new Set(rows.map((r) => r[10])).size).toBe(rows.length);
  });
  it('días, datos de la corrida, dosis y resultados', () => {
    const o = comoObjetos(rows);
    expect(o.filter((r) => r.Tipo === 'Día' && r.Concepto === 'Fundas de producción').map((r) => r.Valor)).toEqual([150, 120, 150, 120, 90]);
    expect(o.some((r) => r.Tipo === 'Día' && /veces|Tt \(/i.test(r.Concepto))).toBe(false);
    expect(o.filter((r) => r.Tipo === 'Dato').map((r) => [r.Bloque, r.Concepto, r.Valor])).toEqual([['PBR', 'Toneladas de PBR', 12.5], ['PBR', 'Fotobiorreactores', 4]]);
    expect(o.filter((r) => r.Tipo === 'Dosis')).toHaveLength(ALG_INS_PARAMS.filter((p) => !p.antes).length);
    expect(o.find((r) => r.Tipo === 'Resultado' && r.Bloque === 'Total' && r.Concepto === 'Cloro')).toMatchObject({ Valor: 21575, Unidad: 'mL' });
    expect(o.find((r) => r.Tipo === 'Resultado' && r.Bloque === 'PBR' && r.Concepto === 'Proline A')).toMatchObject({ Valor: 8, Unidad: 'L' });
    expect(o.some((r) => r.Bloque === 'Cepas' && r.Concepto === 'Cloro')).toBe(false);   // sólo lo que tiene cantidad
  });
  it('sin datos de PBR no hay filas «Dato»', () => {
    const m2 = corrida577(); m2.pbrTn = ''; m2.pbrN = '';
    expect(comoObjetos(algInsBuildRows(m2)).some((r) => r.Tipo === 'Dato')).toBe(false);
  });
  it('un día vacío en medio no se guarda y los de después se renumeran', () => {
    const m2 = corrida577(); m2.dias.splice(1, 0, {});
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
    const m = corrida577(); m.params['fun.ml4'] = '4';
    const hoja = comoObjetos(algInsBuildRows(m)).map((r) => ({ ...r, Corrida: 577, Fecha: '04/12/2026',
      Valor: typeof r.Valor === 'number' ? String(r.Valor).replace('.', ',') : r.Valor }));
    const back = algInsDesdeHoja(hoja, '577');
    expect(back.fecha).toBe('2026-12-04');
    expect(back.modulos).toEqual(['4', '5']);
    expect(back.tecnico).toBe('John Muñoz - Nelson de la Cruz');
    expect(back.dias).toHaveLength(5);
    expect(back.dias[4]).toEqual({ prod: '90', tw: '1', tt: '1', tn: '40' });
    expect(back).toMatchObject({ pbrTn: '12.5', pbrN: '4' });
    expect(back.params['fun.ml4']).toBe('4');
    expect(back.params['mas.thio']).toBe('9');
    expect(algInsCalcular(back).total).toEqual(algInsCalcular(m).total);
  });
  it('una corrida guardada con la ficha de antes (veces, fundas de Tt, Real): se lee sin ellos', () => {
    const viejas = [
      { Corrida: '570', 'Módulos': '4, 5', 'Técnico': 'x', Fecha: '2026-12-05', Tipo: 'Día', Bloque: 'Día 1', Concepto: 'Fundas de producción', Valor: 100 },
      { Corrida: '570', 'Módulos': '4, 5', 'Técnico': 'x', Fecha: '2026-12-05', Tipo: 'Día', Bloque: 'Día 1', Concepto: 'Veces de matrices', Valor: 2 },
      { Corrida: '570', 'Módulos': '4, 5', 'Técnico': 'x', Fecha: '2026-12-05', Tipo: 'Día', Bloque: 'Día 1', Concepto: 'Fundas de Tt (sin silicato)', Valor: 48 },
      { Corrida: '570', 'Módulos': '4, 5', 'Técnico': 'x', Fecha: '2026-12-05', Tipo: 'Dosis', Bloque: 'PBR', Concepto: 'Toneladas de PBR que se desinfectan', Valor: 3 },
      { Corrida: '570', 'Módulos': '4, 5', 'Técnico': 'x', Fecha: '2026-12-05', Tipo: 'Resultado', Bloque: 'Total', Concepto: 'Cloro', Valor: 100, Real: 90 },
    ];
    const m = algInsDesdeHoja(viejas, '570');
    expect(m.dias).toEqual([{ prod: '100' }]);
    expect(m.real).toBe(undefined);
    expect(m.params).toEqual(algInsParamsExcel('4, 5'));   // 21-12: sin dosis guardadas, las del Excel de SUS módulos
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
  it('números mal escritos (también los del PBR) y dosis vacía', () => {
    const m = corrida577();
    m.dias[0].tn = 'cuarenta';
    m.pbrTn = 'doce';
    m.pbrN = '-1';
    m.params['cep.vol2'] = '';
    const e = algInsValidar(m).errores.join(' | ');
    expect(e).toContain('Día 1: «Toneladas de masivos» no es un número válido');
    expect(e).toContain('«Toneladas de PBR» no es un número válido');
    expect(e).toContain('«Fotobiorreactores» no es un número válido');
    expect(e).toContain('Dosis vacía: Cepas · Llenado del frasco de 2 L');
  });
  it('avisos: masivos sin toneladas, toneladas sin especie, un día vacío en medio, y el PBR sin llenar', () => {
    const m = corrida577();
    m.dias[0].tn = '';
    m.dias[1].tw = '';
    m.dias.splice(2, 0, {});
    m.pbrTn = ''; m.pbrN = '';
    const a = algInsValidar(m).avisos.join(' | ');
    expect(a).toContain('Día 1: tiene masivos pero no toneladas');
    expect(a).toContain('Día 2: tiene toneladas pero no dice cuántos masivos');
    expect(a).toContain('Día 3 está vacío');
    expect(a).toContain('No hay «Toneladas de PBR»');
    expect(a).toContain('No hay «N° de fotobiorreactores»');
    expect(algInsValidar(m).errores).toEqual([]);
  });
});

describe('Insumos de Algas · tablero y Excel', () => {
  const m1 = corrida577();
  const m2 = corrida577(); m2.corrida = '580';
  const m3 = corrida577(); m3.corrida = '6';
  const hoja = comoObjetos([...algInsBuildRows(m1), ...algInsBuildRows(m2), ...algInsBuildRows(m3)]);
  it('el resumen de la hoja: una entrada por corrida, de la más alta a la más baja (como números)', () => {
    const r = algInsResumenHoja(hoja);
    expect(r.map((x) => x.corrida)).toEqual(['580', '577', '6']);
    expect(r[0].total[k('Cloro')]).toBe(21575);
    expect(r[0].real).toBe(undefined);
    expect(r[0].bloques.PBR[k('Sodpol')]).toBe(3);
  });
  it('el rango de corridas', () => {
    expect(algInsEnRango('577', '570', '579')).toBe(true);
    expect(algInsEnRango('580', '570', '579')).toBe(false);
    expect(algInsEnRango('6', '570', '')).toBe(false);
    expect(algInsEnRango('6', '', '')).toBe(true);
  });
  it('el Excel de varias corridas: una fila por corrida y producto, sin Real ni diferencia', () => {
    const f = algInsExcelVarias(algInsResumenHoja(hoja), '577', '');
    expect(ALG_INS_EXCEL_VARIAS_CAB).toEqual(['Corrida', 'Módulos', 'Técnico', 'Fecha', 'Fecha hasta', 'Producto', 'Grado', 'Unidad', 'Cepas', 'Fundas', 'Masivos', 'Premasivos', 'PBR', 'Total']);
    expect(new Set(f.map((r) => r[0]))).toEqual(new Set(['580', '577']));
    const cloro580 = f.find((r) => r[0] === '580' && r[5] === 'Cloro');
    expect(cloro580.slice(5)).toEqual(['Cloro', '', 'mL', '', 3750, 16450, '', 1375, 21575]);   // sin premasivos: vacía
    expect(f.find((r) => r[0] === '577' && r[5] === 'Proline B').slice(12)).toEqual([8, 8]);
    expect(f.every((r) => r.length === ALG_INS_EXCEL_VARIAS_CAB.length)).toBe(true);
  });
  it('el Excel de la corrida: Resumen (con fundas de producción y PBR) y una hoja por bloque, cada una con sus dosis', () => {
    const m = corrida577();
    const x = algInsExcelCorrida(m);
    expect(Object.keys(x)).toEqual(['Resumen', 'Cepas', 'Fundas', 'Masivos', 'Premasivos', 'PBR']);
    expect(x.Resumen[0]).toEqual(['Corrida', '577']);
    expect(x.Resumen[3]).toEqual(['Fecha', '04/12/2026']);
    expect(x.Resumen[4]).toEqual(['Fecha hasta', '']);
    expect(x.Resumen[5]).toEqual(['Fundas de producción', 630]);
    expect(x.Resumen[7]).toEqual(['Toneladas de premasivos', 0]);
    expect(x.Resumen[8]).toEqual(['Toneladas de PBR', 12.5]);
    expect(x.Resumen[9]).toEqual(['Fotobiorreactores', 4]);
    const cab = x.Resumen.find((r) => r[0] === 'Producto');
    expect(cab).toEqual(['Producto', 'Grado', 'Unidad', 'Cepas', 'Fundas', 'Masivos', 'Premasivos', 'PBR', 'Total']);
    expect(x.Resumen.find((r) => r[0] === 'Cloro')).toEqual(['Cloro', '', 'mL', 0, 3750, 16450, 0, 1375, 21575]);
    expect(x.Resumen.some((r) => r[0] === 'EDTA')).toBe(true);
    expect(x.Fundas.filter((r) => /^Día /.test(r[0]))).toHaveLength(5);
    expect(x.Fundas.find((r) => r[0] === 'Día 5').slice(3, 6)).toEqual([1, 103, 48]);
    expect(x.Masivos.find((r) => r[0] === 'Día 5')[4]).toBe(50);   // parte Tw del día 5
    for (const b of ['Cepas', 'Fundas', 'Masivos', 'PBR']) expect(x[b].some((r) => r[0] === 'Dosis'), b).toBe(true);
    expect(x.PBR[0]).toEqual(['Toneladas de PBR', 12.5, 'Tn']);
    expect(x.PBR.find((r) => r[0] === 'Sodpol')).toEqual(['Sodpol', 'L', 3]);
    expect(x.PBR.find((r) => r[0] === 'Proline A')).toEqual(['Proline A', 'L', 8]);
  });
});
