import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { CAL_FMT_RANGE_BASE, CAL_FMTRANGES_KEY, rangosDeMedidas, rangosModificados } from './calagua.data.js';
import {
  isCalAguaRow, calEstado, calRangeText, calCtx, calValue, calMeasured, loadCalRanges,
  calEnsayoData, CAL_PARAMS, CAL_PARAM_BY_KEY,
  calExcursion, calSeverity, calSubIndex, calWQI, calRiskLevel, calGroupTree, calDiagnosis, calLocation,
  controlStats, boxStats, calStageCmp, procesoDe, parametrosConRango, CAL_RANGE_BASE,
} from './calagua.data.js';

const ph = CAL_PARAM_BY_KEY.ph;
const nitrito = CAL_PARAM_BY_KEY.nitrito;

describe('isCalAguaRow', () => {
  it('reconoce la hoja por _SheetOrigin (tolerante a acentos/espacios)', () => {
    expect(isCalAguaRow({ _SheetOrigin: 'Calidad de Agua' })).toBe(true);
    expect(isCalAguaRow({ _SheetOrigin: 'calidad de  agua' })).toBe(true);
    expect(isCalAguaRow({ _SheetOrigin: 'Microbiología' })).toBe(false);
    expect(isCalAguaRow(null)).toBe(false);
  });
});

describe('calEstado', () => {
  const R = { ph: { min: 7.5, max: 8.5 }, nitrito: { max: 0.2 }, alc: { min: 120 } };
  it('clasifica dentro/fuera por min y max', () => {
    expect(calEstado('ph', 8.0, R)).toBe('dentro');
    expect(calEstado('ph', 7.0, R)).toBe('fuera'); // < min
    expect(calEstado('ph', 9.0, R)).toBe('fuera'); // > max
    expect(calEstado('nitrito', 0.1, R)).toBe('dentro');
    expect(calEstado('nitrito', 0.5, R)).toBe('fuera'); // solo max
    expect(calEstado('alc', 100, R)).toBe('fuera'); // solo min
  });
  it('sin-rango si no hay rango o valor inválido', () => {
    expect(calEstado('temp', 25, R)).toBe('sin-rango'); // parámetro sin rango
    expect(calEstado('ph', null, R)).toBe('sin-rango');
    expect(calEstado('ph', NaN, R)).toBe('sin-rango');
  });
});

/* 2027-01-02 (diagnóstico, punto 11) · el agua de mar se juzgaba con los rangos de cultivo en el tablero y con los suyos en la ficha. */
describe('agua de mar · sus bandas propias, las de la ficha', () => {
  const mar = (o) => ({ _SheetOrigin: 'Calidad de Agua', Formato: 'Maduración · Agua de mar', ...o });
  const est = (r) => Object.fromEntries(calMeasured(r, loadCalRanges()).map((m) => [m.key, m.estado]));
  const mem = new Map();
  const antes = globalThis.localStorage;
  beforeEach(() => { mem.clear(); globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) }; });
  afterEach(() => { globalThis.localStorage = antes; });

  it('🔴 las mismas bandas que el motor', () => {
    const E = readFileSync('public/registros/engine.js', 'utf8');
    const i = E.indexOf('const CAL_FMT_RANGE_BASE = ');
    expect(CAL_FMT_RANGE_BASE).toEqual(new Function(E.slice(i, E.indexOf('\n};', i) + 3) + '\nreturn CAL_FMT_RANGE_BASE;')());
  });
  it('🔴 alcalinidad 110 es buena en el mar y baja en cultivo; pH y potasio, sin rango en el mar; nitrito hereda', () => {
    const v = { Alcalinidad: '110', pH: '9', Potasio: '500', Nitrito: '0,5' };
    expect(est(mar(v))).toEqual({ alc: 'dentro', ph: 'sin-rango', potasio: 'sin-rango', nitrito: 'fuera' });
    expect(est({ ...mar(v), Formato: 'Maduración' })).toEqual({ alc: 'fuera', ph: 'fuera', potasio: 'fuera', nitrito: 'fuera' });
    expect(est({ ...mar(v), Formato: 'Agua de mar y Reservorios' }).alc, 'otro formato').toBe('fuera');
  });
  it('🔴 el WQI la juzga con los suyos aunque reciba los generales, y el rango dibujado es el suyo sólo si va sola', () => {
    const R = loadCalRanges();
    const a = calMeasured(mar({ Alcalinidad: '110', pH: '9' }), R), b = calMeasured({ Alcalinidad: '130' }, R);
    expect(calWQI(a, R)).toMatchObject({ wqi: 100, n: 1 });
    expect(rangosDeMedidas(a, R).alc).toEqual({ min: 100, max: 120 });
    expect(rangosDeMedidas(a, R).ph).toBeNull();
    expect(rangosDeMedidas([...a, ...b], R).alc).toEqual({ min: 120, max: 150 });
  });
  it('🔴 un ajuste hecho en la ficha (este navegador) se respeta y se avisa como rango propio', () => {
    expect(rangosModificados()).toEqual([]);
    mem.set(CAL_FMTRANGES_KEY, JSON.stringify({ 'mad-mar': { alc: { max: 105 } } }));
    expect(est(mar({ Alcalinidad: '110' })).alc).toBe('fuera');
    expect(rangosModificados()).toEqual([{ param: 'alc', campo: 'max', base: 120, actual: 105, formato: 'mad-mar' }]);
  });
});

describe('calRangeText', () => {
  const R = { ph: { min: 7.5, max: 8.5 }, nitrito: { max: 0.2 }, alc: { min: 120 } };
  it('formatea el rango objetivo según min/max presentes', () => {
    expect(calRangeText('ph', R)).toBe('7.5–8.5');
    expect(calRangeText('nitrito', R)).toBe('≤0.2');
    expect(calRangeText('alc', R)).toBe('≥120');
    expect(calRangeText('temp', R)).toBe('');
  });
});

describe('calValue / calCtx', () => {
  const row = {
    _SheetOrigin: 'Calidad de Agua', 'Fecha muestreo': '05/06/2026', Corrida: '580',
    Departamento: 'Larvicultura', Formato: 'Larvicultura', 'Tipo de muestra': 'Agua',
    'Módulo': '3', 'Estadío': 'Z2', 'TQ/N°': '4',
    pH: '7,8', 'S‰': '32', Nitrito: '0.5',
  };
  it('lee valores numéricos tolerando coma decimal y alias', () => {
    expect(calValue(row, ph)).toBe(7.8); // "7,8" → 7.8
    expect(calValue(row, nitrito)).toBe(0.5);
  });
  it('extrae el contexto de la muestra', () => {
    const c = calCtx(row);
    expect(c.corrida).toBe('580');
    expect(c.depto).toBe('Larvicultura');
    expect(c.modulo).toBe('3');
    expect(c.tq).toBe('4');
    expect(c.fecha instanceof Date).toBe(true);
  });

  /* CIO entró como opción del selector de Módulo, y no es un número: la ubicación no
     puede componerse con el `'M' + modulo` del 1..10 o se lee «MCIO». Las dos
     aserciones van juntas — la de CIO sola la aprobaría un cambio que quitara la M
     a todos. */
  it('CIO se lee CIO en la ubicación, y los numerados conservan la M', () => {
    expect(calLocation(calCtx({ ...row, 'Módulo': 'CIO' }))).toContain('CIO');
    expect(calLocation(calCtx({ ...row, 'Módulo': 'CIO' }))).not.toContain('MCIO');
    expect(calLocation(calCtx({ ...row, 'Módulo': '3' }))).toContain('M3');
  });
  it('CIO llega entero al contexto de Calidad de Agua', () => {
    expect(calCtx({ ...row, 'Módulo': 'CIO' }).modulo).toBe('CIO');
  });
});

describe('calMeasured', () => {
  it('devuelve solo parámetros con valor, con estado y rango', () => {
    const row = { pH: '8.0', Nitrito: '0.5', Temperatura: '' }; // temp vacío → excluido
    const meas = calMeasured(row, { ph: { min: 7.5, max: 8.5 }, nitrito: { max: 0.2 } });
    const byKey = Object.fromEntries(meas.map((m) => [m.key, m]));
    expect(meas.length).toBe(2); // pH + Nitrito (temp vacío no entra)
    expect(byKey.ph.estado).toBe('dentro');
    expect(byKey.nitrito.estado).toBe('fuera');
    expect(byKey.nitrito.range).toBe('≤0.2');
  });
});

describe('loadCalRanges', () => {
  it('devuelve los rangos base (sin overrides de localStorage)', () => {
    const R = loadCalRanges();
    expect(R.ph).toEqual({ min: 7.5, max: 8.5 });
    expect(R.nitrito).toEqual({ max: 0.2 });
    expect(R.potasio).toEqual({ min: 380, max: 420 });
  });

  describe('overrides de localStorage', () => {
    const KEY = 'larv4_cal_ranges';
    let store0;
    beforeEach(() => {
      store0 = {};
      globalThis.localStorage = {
        getItem: (k) => (k in store0 ? store0[k] : null),
        setItem: (k, v) => { store0[k] = String(v); },
        removeItem: (k) => { delete store0[k]; },
      };
    });
    afterEach(() => { delete globalThis.localStorage; });

    it('aplica un override legítimo', () => {
      store0[KEY] = JSON.stringify({ ph: { min: 7 } });
      const R = loadCalRanges();
      expect(R.ph.min).toBe(7);
      expect(R.ph.max).toBe(8.5);   // se fusiona con la base, no la reemplaza
    });

    it('un override con "__proto__" NO inyecta rangos fantasma', () => {
      // JSON.parse crea __proto__ como propiedad PROPIA; la asignación cambiaba el
      // prototipo del objeto de rangos y `R.turbidez` devolvía un rango que nadie
      // configuró → calEstado marcaba "fuera" algo que debía salir "sin-rango".
      store0[KEY] = '{"__proto__": {"turbidez": {"min": 0, "max": 1}}}';
      const R = loadCalRanges();
      expect(R.turbidez).toBeUndefined();
      expect(calEstado('turbidez', 50, R)).toBe('sin-rango');
      expect(Object.prototype.hasOwnProperty.call(R, 'turbidez')).toBe(false);
      expect(({}).turbidez).toBeUndefined();   // ni contamina el prototipo global
      expect(R.ph).toEqual({ min: 7.5, max: 8.5 });   // la base sigue intacta
    });

    it('ignora "constructor" y "prototype" pero conserva el resto del override', () => {
      store0[KEY] = JSON.stringify({ constructor: { min: 1 }, prototype: { max: 2 }, nitrito: { max: 0.5 } });
      const R = loadCalRanges();
      expect(R.nitrito.max).toBe(0.5);
      expect(typeof R.constructor).toBe('function');   // sigue siendo el nativo, no un rango
      expect(Object.prototype.hasOwnProperty.call(R, 'prototype')).toBe(false);
    });
  });
});

describe('calEnsayoData', () => {
  it('promedia antes/después por pareja y calcula delta y %', () => {
    const rows = [
      { 'S‰ antes': '30', 'S‰ después': '33', 'Calcio antes': '400', 'Calcio después': '440' },
      { 'S‰ antes': '32', 'S‰ después': '35' }, // sin calcio
    ];
    const data = calEnsayoData(rows);
    const byKey = Object.fromEntries(data.map((p) => [p.key, p]));
    expect(byKey.sal.antes).toBe(31); // (30+32)/2
    expect(byKey.sal.desp).toBe(34);  // (33+35)/2
    expect(byKey.sal.delta).toBe(3);
    expect(byKey.sal.pct).toBeCloseTo(9.677, 2); // 3/31*100
    expect(byKey.calcio.antes).toBe(400);
    expect(byKey.calcio.desp).toBe(440);
    // pH/Mg/K sin datos → no aparecen.
    expect(byKey.ph).toBeUndefined();
    expect(byKey.magnesio).toBeUndefined();
  });
  it('devuelve [] si no hay datos de ensayo', () => {
    expect(calEnsayoData([{ pH: '8.0' }])).toEqual([]);
  });
});

describe('CAL_PARAMS', () => {
  it('los 23 parámetros generales tienen encabezado exacto como primer alias', () => {
    // 22 desde el 2026-09-13: «Sulfato» (formato Algas de la ficha, columna 48 de la hoja).
    // 23 desde el 2026-10-01: «Sulfuros» (Larvicultura, Maduración y los de agua de Maduración; columna 49).
    expect(CAL_PARAMS.length).toBe(23);
    expect(ph.alias[0]).toBe('pH');
    expect(CAL_PARAM_BY_KEY.sal.alias[0]).toBe('S‰');
    expect(CAL_PARAM_BY_KEY.sulfato.alias[0]).toBe('Sulfato');
    expect(CAL_PARAM_BY_KEY.sulfato.unit).toBe('mg/L');
    expect(CAL_PARAM_BY_KEY.sulfuro.alias[0]).toBe('Sulfuros');
    expect(CAL_PARAM_BY_KEY.sulfuro.unit).toBe('mg/L');
  });
});

describe('calExcursion', () => {
  const R = { ph: { min: 7.5, max: 8.5 }, nitrito: { max: 0.2 }, alc: { min: 120 } };
  it('rango de dos lados: 0 en el centro, 1 en el borde', () => {
    expect(calExcursion('ph', 8.0, R)).toBeCloseTo(0, 6);   // centro
    expect(calExcursion('ph', 8.5, R)).toBeCloseTo(1, 6);   // borde superior
    expect(calExcursion('ph', 9.0, R)).toBeCloseTo(2, 6);   // media franja fuera
  });
  it('solo techo: value/max', () => {
    expect(calExcursion('nitrito', 0.1, R)).toBeCloseTo(0.5, 6);
    expect(calExcursion('nitrito', 0.2, R)).toBeCloseTo(1, 6);
    expect(calExcursion('nitrito', 0.4, R)).toBeCloseTo(2, 6);
  });
  it('solo piso: min/value', () => {
    expect(calExcursion('alc', 120, R)).toBeCloseTo(1, 6);
    expect(calExcursion('alc', 240, R)).toBeCloseTo(0.5, 6); // por encima → mejor
    expect(calExcursion('alc', 60, R)).toBeCloseTo(2, 6);    // por debajo → peor
  });
  it('null sin rango o valor inválido', () => {
    expect(calExcursion('temp', 25, R)).toBe(null);
    expect(calExcursion('ph', null, R)).toBe(null);
  });
});

describe('calSeverity', () => {
  const R = { ph: { min: 7.5, max: 8.5 }, nitrito: { max: 0.2 } };
  it('4 niveles según la excursión', () => {
    expect(calSeverity('ph', 8.0, R)).toBe('optimo');       // e≈0
    expect(calSeverity('nitrito', 0.19, R)).toBe('vigilancia'); // e=0.95
    expect(calSeverity('nitrito', 0.3, R)).toBe('fuera');   // e=1.5
    expect(calSeverity('nitrito', 0.5, R)).toBe('critico'); // e=2.5
    expect(calSeverity('temp', 25, R)).toBe('sin-rango');
  });
});

describe('calSubIndex / calWQI', () => {
  const R = { ph: { min: 7.5, max: 8.5 }, nitrito: { max: 0.2 } };
  it('sub-índice 100 en TODO el rango (incl. el borde), decae fuera hasta 0 al duplicar', () => {
    expect(calSubIndex('ph', 8.0, R)).toBe(100);   // centro
    expect(calSubIndex('ph', 8.5, R)).toBe(100);   // borde, aún dentro → 100
    expect(calSubIndex('nitrito', 0.2, R)).toBe(100); // borde (e=1), dentro → 100
    expect(calSubIndex('nitrito', 0.3, R)).toBeCloseTo(50, 6); // e=1.5 → 50
    expect(calSubIndex('nitrito', 0.4, R)).toBeCloseTo(0, 6);  // e=2 → 0
  });
  it('WQI = media de sub-índices; punto todo en rango da 100', () => {
    expect(calWQI([{ key: 'ph', label: 'pH', value: 8.0 }, { key: 'nitrito', label: 'Nitrito', value: 0.2 }], R).wqi).toBe(100);
    const w = calWQI([{ key: 'ph', label: 'pH', value: 8.0 }, { key: 'nitrito', label: 'Nitrito', value: 0.3 }], R);
    expect(w.wqi).toBe(75); // media(100, 50)
    expect(w.worst.key).toBe('nitrito');
    expect(w.n).toBe(2);
  });
  it('WQI null si ningún parámetro tiene rango', () => {
    expect(calWQI([{ key: 'temp', label: 'Temp', value: 25 }], R).wqi).toBe(null);
  });
});

describe('calStageCmp', () => {
  it('ordena AS → Nauplio → Zoea → Mysis → PL, por número, y la simple antes que "(MB)"', () => {
    const input = ['Z1', 'M1', 'N5', 'PL2', 'N5 (MB)', 'AS', 'Z3', 'N6', 'PL10'];
    expect([...input].sort(calStageCmp)).toEqual(['AS', 'N5', 'N5 (MB)', 'N6', 'Z1', 'Z3', 'M1', 'PL2', 'PL10']);
  });
  it('los tokens desconocidos van al final', () => {
    expect(['Adulto', 'Z1', 'AS'].sort(calStageCmp)).toEqual(['AS', 'Z1', 'Adulto']);
  });
});

describe('calRiskLevel', () => {
  it('SIN WQI toma la peor severidad presente (compat.)', () => {
    expect(calRiskLevel(['optimo', 'critico', 'fuera'])).toBe('critico');
    expect(calRiskLevel(['optimo', 'fuera'])).toBe('alto');
    expect(calRiskLevel(['optimo', 'vigilancia'])).toBe('medio');
    expect(calRiskLevel(['optimo', 'optimo'])).toBe('bajo');
    expect(calRiskLevel([])).toBe('sin-datos');
    expect(calRiskLevel(['sin-rango', 'sin-rango'])).toBe('sin-datos');
  });
  it('CON WQI es proporcional: 1 parámetro fuera entre varios no dispara riesgo alto', () => {
    // 5 óptimos + 1 fuera → WQI alto → riesgo bajo (antes la peor severidad daba "alto").
    expect(calRiskLevel(['optimo', 'optimo', 'optimo', 'optimo', 'optimo', 'fuera'], 90)).toBe('bajo');
    // Muchos parámetros fuera → WQI bajo → alto.
    expect(calRiskLevel(['fuera', 'fuera', 'fuera', 'fuera', 'optimo', 'optimo'], 60)).toBe('alto');
    // Piso: un crítico puntual con WQI alto no se diluye a "bajo" (queda al menos "medio").
    expect(calRiskLevel(['optimo', 'optimo', 'optimo', 'optimo', 'optimo', 'critico'], 88)).toBe('medio');
    // Dos o más críticos → al menos "alto" aunque el WQI ronde "medio".
    expect(calRiskLevel(['optimo', 'optimo', 'optimo', 'optimo', 'critico', 'critico'], 72)).toBe('alto');
  });
});

describe('controlStats · carta de individuos (I-MR), H-005', () => {
  // Antes era la σ POBLACIONAL (aquí 2 → límites 11 y −1). Con el rango móvil: |4−2|, 0, 0, 1, 0, 2, 2 → MR̄ = 7/7 = 1 →
  // σ = 1/1,128 ≈ 0,8865 → límites 5 ± 2,6596.
  it('media y límites ±3σ con σ = MR̄/1,128 (rango móvil, en el ORDEN dado)', () => {
    const c = controlStats([2, 4, 4, 4, 5, 5, 7, 9]);
    expect(c.mean).toBe(5);
    expect(c.mrBar).toBeCloseTo(1, 9);
    expect(c.sd).toBeCloseTo(1 / 1.128, 9);
    expect(c.ucl).toBeCloseTo(5 + 3 / 1.128, 9);
    expect(c.lcl).toBeCloseTo(5 - 3 / 1.128, 9);
    expect(c.n).toBe(8);
  });
  it('el orden importa (es una serie en el tiempo): los mismos valores alternados dan límites más anchos', () => {
    expect(controlStats([2, 9, 4, 7, 4, 5, 5, 4]).sd).toBeGreaterThan(controlStats([2, 4, 4, 4, 5, 5, 7, 9]).sd);
  });
  it('con un solo valor no hay rango móvil: sin límites', () => {
    expect(controlStats([7])).toEqual({ mean: 7, sd: null, mrBar: null, ucl: null, lcl: null, n: 1 });
  });
  it('null si no hay valores', () => { expect(controlStats([])).toBe(null); });
});

describe('procesoDe · el proceso de la carta de control es la ubicación SIN el estadío (H-005)', () => {
  it('el mismo tanque en dos estadíos es el mismo proceso; otro tanque, otro', () => {
    const a = procesoDe({ modulo: '3', tq: '5', estadio: 'Z2' });
    expect(a).toBe('M3 · TQ 5');
    expect(procesoDe({ modulo: '3', tq: '5', estadio: 'PL3' })).toBe(a);
    expect(procesoDe({ modulo: '3', tq: '6', estadio: 'Z2' })).not.toBe(a);
    expect(procesoDe({ modulo: 'CIO', tq: '1' })).toBe('CIO · TQ 1');
  });
});

describe('parametrosConRango · los que entran en el WQI (H-008)', () => {
  it('con la base, los de CAL_RANGE_BASE; un rango añadido suma uno', () => {
    const base = parametrosConRango(CAL_RANGE_BASE).map((p) => p.key).sort();
    expect(base).toEqual(Object.keys(CAL_RANGE_BASE).sort());
    expect(parametrosConRango({ ...CAL_RANGE_BASE, sal: { min: 30, max: 35 } })).toHaveLength(base.length + 1);
    expect(base.length).toBeLessThan(CAL_PARAMS.length);
  });
});

describe('boxStats', () => {
  it('cuartiles, bigotes y atípicos', () => {
    const b = boxStats([1, 2, 3, 4, 5, 6, 7, 8, 9, 100]); // 100 = atípico
    expect(b.med).toBeCloseTo(5.5, 6);
    expect(b.min).toBe(1);
    expect(b.max).toBe(100);
    expect(b.outliers).toContain(100);
    expect(b.whiskHi).toBeLessThan(100); // el bigote no llega al atípico
    expect(b.n).toBe(10);
  });
  it('null si no hay valores', () => { expect(boxStats([])).toBe(null); });
});

describe('calGroupTree / calDiagnosis', () => {
  const R = { ph: { min: 7.5, max: 8.5 }, nitrito: { max: 0.2 } };
  const mk = (modulo, tq, ph, nitrito, fecha) => ({
    ctx: { modulo, tq, fecha: new Date(fecha) },
    meas: calMeasured({ pH: String(ph), Nitrito: String(nitrito) }, R),
  });
  const samples = [
    mk('3', '1', 8.0, 0.1, '2026-06-05'), // M3/TQ1 sano
    mk('3', '2', 8.0, 0.5, '2026-06-06'), // M3/TQ2 nitrito crítico
    mk('4', '1', 7.0, 0.1, '2026-06-07'), // M4/TQ1 pH fuera
  ];
  it('agrupa Módulo → Tanque con riesgo y WQI', () => {
    const tree = calGroupTree(samples, R);
    expect(tree.length).toBe(2); // Módulo 3 y Módulo 4
    const m3 = tree.find((m) => m.label === 'Módulo 3');
    expect(m3.tanks.length).toBe(2);
    // Riesgo PROPORCIONAL al WQI: el módulo (4 mediciones, 1 crítica → WQI 75) es "medio",
    // no "crítico" (la peor medición aislada ya no arrastra a todo el nodo).
    expect(m3.risk).toBe('medio');
    // TQ2 (2 parámetros, 1 crítico → WQI 50) queda en "alto"; ordenado primero (mayor riesgo).
    expect(m3.tanks[0].risk).toBe('alto');
    expect(m3.tanks[0].crit).toContain('Nitrito');
  });
  it('diagnóstico resume tanques en riesgo y top parámetros', () => {
    const d = calDiagnosis(samples, R);
    expect(d.total).toBe(3);
    expect(typeof d.wqi).toBe('number');
    expect(d.riskTanks.length).toBe(2); // TQ2 (alto) + M4/TQ1 (alto)
    expect(d.topParams.length).toBeGreaterThan(0);
  });
});

/* A30 (2026-11-06, decisiones del usuario) · «Cuatro niveles, como el WQI» para el cumplimiento, y «Queda sin ese límite»
   al vaciar un mín o un máx en el editor (se guarda `null`): sin ningún límite, el parámetro no tiene rango. */
describe('A30 · cumplimiento y límites vaciados', () => {
  it('sevDeCumplimiento: ≥90 óptimo, ≥70 vigilancia, ≥50 fuera, por debajo crítico; sin cifra, null', async () => {
    const { sevDeCumplimiento } = await import('./calagua.data.js');
    expect([100, 90, 89, 70, 69, 60, 50, 49, 0].map(sevDeCumplimiento))
      .toEqual(['optimo', 'optimo', 'vigilancia', 'vigilancia', 'fuera', 'fuera', 'fuera', 'critico', 'critico']);
    expect(sevDeCumplimiento(null)).toBeNull();
  });
  it('calEstado: un parámetro con los DOS límites vacíos (null) no tiene rango (antes, «dentro»)', () => {
    const R = { ph: { min: null, max: null } };
    expect(calEstado('ph', 8, R)).toBe('sin-rango');
    expect(calSeverity('ph', 8, R)).toBe('sin-rango');
    expect(calEstado('ph', 9, { ph: { min: null, max: 8.5 } })).toBe('fuera');   // sólo techo: sigue mirando el máx
  });
  describe('con overrides guardados', () => {
    const KEY = 'larv4_cal_ranges';
    let store0;
    beforeEach(() => {
      store0 = {};
      globalThis.localStorage = { getItem: (k) => (k in store0 ? store0[k] : null), setItem: (k, v) => { store0[k] = String(v); }, removeItem: (k) => { delete store0[k]; } };
    });
    afterEach(() => { delete globalThis.localStorage; });
    it('un mín guardado como null QUITA el de base (antes lo reponía)', () => {
      store0[KEY] = JSON.stringify({ ph: { min: null, max: 8.5 } });
      const R = loadCalRanges();
      expect(R.ph).toEqual({ min: null, max: 8.5 });
      expect(calEstado('ph', 6, R)).toBe('dentro');   // ya no hay piso
      expect(calRangeText('ph', R)).toBe('≤8.5');
    });
  });
});
