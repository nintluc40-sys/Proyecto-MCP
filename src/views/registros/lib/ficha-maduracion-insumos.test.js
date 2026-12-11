/* MADURACIÓN · INSUMOS · el modelo (2026-12-04, usuario). Catálogo y unidades de su consulta, una fila por uso, la
   validación y lo que va al Excel. Cifras INVENTADAS. */
import { describe, it, expect } from 'vitest';
import {
  MAD_INS_SHEET, MAD_INS_HEADERS, MAD_INS_CATALOGO, MAD_INS_TURNOS, insProducto, insCantidad, insFechaIso, insId,
  buildInsRows, buildInsPayload, validarIns, insDesdeHoja, insExcelFilas, MAD_INS_EXCEL_NOMBRE, insNombreExcel, insExcelDiaFilas,
} from './ficha-maduracion-insumos.schema.js';

const BASE = { fecha: '2026-12-04', turno: 'Matutino', responsable: 'Operario A' };

describe('Insumos · el catálogo del usuario', () => {
  it('la hoja y sus columnas (el ID el último de los de siempre y, detrás, la fecha hasta del periodo, 10-12)', () => {
    expect(MAD_INS_SHEET).toBe('Maduración Insumos');
    expect(MAD_INS_HEADERS).toEqual(['Fecha', 'Turno', 'Responsable', 'Tipo', 'Producto', 'Unidad', 'Cantidad', 'Uso', 'ID', 'Fecha hasta']);
    expect(MAD_INS_TURNOS).toEqual(['Matutino', 'Nocturno']);
  });
  it('29 químicos y 4 utilitarios, en su orden y con sus unidades (consulta del 04-12; Metabisulfito, 10-12)', () => {
    const q = MAD_INS_CATALOGO.filter((c) => c.t === 'Químicos').map((c) => c.p + ' (' + c.u + ')');
    expect(q).toEqual(['Cloro líquido (mL)', 'Trilon B (g)', 'Argentine (mL)', 'Treflam (mL)', 'Agua dulce (TN)', 'Detergente (g)',
      'Vitamina C (g)', 'Alcohol (mL)', 'Formol (mL)', 'Cooper (mL)', 'P24 (gal)', 'Carbonato de calcio (g)', 'Thiosulfato de sodio (g)',
      'Ácido nítrico (mL)', 'Agua purificada (botella)', 'Prokura (shrimp live) (g)', 'Peróxido (mL)', 'Full Calcio (kg)',
      'Full Magnesio (kg)', 'Full Potasio (kg)', 'Bicarbonato (kg)', 'EM-1 (kg)', 'Bacmil (L)', 'Lactosac (L)', 'Lipofeed (L)',
      'Complex B (L)', 'Aqua Booster (L)', 'Garligano (L)', 'Metabisulfito (g)']);
    expect(MAD_INS_CATALOGO.filter((c) => c.t === 'Utilitarios').map((c) => c.p + ' (' + c.u + ')'))
      .toEqual(['Cartones (ud)', 'Fundas (ud)', 'Ligas (kg)', 'Cilindro de oxígeno (ud)']);
  });
  it('el producto se reconoce sin mayúsculas ni espacios de más; uno inventado, no', () => {
    expect(insProducto('  trilon   b ').p).toBe('Trilon B');
    expect(insProducto('Trilon')).toBeNull();
  });
});

describe('Insumos · cantidades y fechas', () => {
  it('la cantidad: con coma o punto, > 0; vacía = null; texto = NaN', () => {
    expect(insCantidad('840')).toBe(840);
    expect(insCantidad('1,5')).toBe(1.5);
    expect(insCantidad(' 0.25 ')).toBe(0.25);
    expect(insCantidad('')).toBeNull();
    expect(insCantidad('abc')).toBeNaN();
    expect(insCantidad('-3')).toBeNaN();
    expect(insCantidad('1.000,5')).toBeNaN();
  });
  it('la fecha de la hoja, de cualquiera de sus formas', () => {
    expect(insFechaIso('2026-12-04')).toBe('2026-12-04');
    expect(insFechaIso('2026-12-04T05:00:00.000Z')).toBe('2026-12-04');
    expect(insFechaIso('4/12/2026')).toBe('2026-12-04');
    expect(insFechaIso(new Date(2026, 11, 4))).toBe('2026-12-04');
    expect(insFechaIso('ayer')).toBe('');
  });
});

describe('Insumos · una fila por uso', () => {
  it('🔴 el caso del usuario: Trilon B dos veces en el mismo turno = DOS filas, cada una con su uso', () => {
    const rows = buildInsRows({ ...BASE, usos: [
      { producto: 'Trilon B', cantidad: '840', uso: 'Limpieza tanques de desove' },
      { producto: 'Cloro líquido', cantidad: '100', uso: '' },
      { producto: 'Trilon B', cantidad: '360', uso: 'Limpieza del reservorio' },
    ] });
    expect(rows).toEqual([
      ['2026-12-04', 'Matutino', 'Operario A', 'Químicos', 'Cloro líquido', 'mL', 100, '', '2026-12-04-M-CLOROLIQUIDO-1', ''],
      ['2026-12-04', 'Matutino', 'Operario A', 'Químicos', 'Trilon B', 'g', 840, 'Limpieza tanques de desove', '2026-12-04-M-TRILONB-1', ''],
      ['2026-12-04', 'Matutino', 'Operario A', 'Químicos', 'Trilon B', 'g', 360, 'Limpieza del reservorio', '2026-12-04-M-TRILONB-2', ''],
    ]);
  });
  it('sólo los productos con cantidad; lo vacío o inválido no escribe fila', () => {
    const rows = buildInsRows({ ...BASE, turno: 'Nocturno', usos: [
      { producto: 'Fundas', cantidad: '20' }, { producto: 'Formol', cantidad: '' , uso: 'algo' }, { producto: 'Ligas', cantidad: '0' },
      { producto: 'Inventado', cantidad: '5' }, null,
    ] });
    expect(rows.map((r) => [r[4], r[6], r[8]])).toEqual([['Fundas', 20, '2026-12-04-N-FUNDAS-1']]);
  });
  it('el payload va a SU hoja con sus cabeceras', () => {
    const p = buildInsPayload({ ...BASE, usos: [{ producto: 'Alcohol', cantidad: '50' }] });
    expect(p.sheetName).toBe('Maduración Insumos');
    expect(p.headers).toEqual(MAD_INS_HEADERS);
    expect(p.rows).toHaveLength(1);
  });
  it('el ID distingue turno, producto y n.º de uso', () => {
    expect(insId('2026-12-04', 'Nocturno', 'Ácido nítrico', 2)).toBe('2026-12-04-N-ACIDONITRICO-2');
    expect(insId('2026-12-04', 'Matutino', 'Prokura (shrimp live)', 1)).toBe('2026-12-04-M-PROKURASHRIMPLIVE-1');
  });
});

describe('Insumos · validar', () => {
  const ok = { ...BASE, usos: [{ producto: 'Trilon B', cantidad: '840' }] };
  it('lo completo pasa', () => { expect(validarIns(ok).errores).toEqual([]); });
  it('falta responsable, turno o fecha', () => {
    expect(validarIns({ ...ok, responsable: ' ' }).errores).toEqual(['Falta el responsable del turno.']);
    expect(validarIns({ ...ok, turno: 'Tarde' }).errores).toEqual(['Elige el turno (Matutino o Nocturno).']);
    expect(validarIns({ ...ok, fecha: '2026-02-30' }).errores).toEqual(['Falta la fecha, o no es válida.']);
  });
  it('uso sin cantidad, y cantidad que no es número', () => {
    expect(validarIns({ ...BASE, usos: [{ producto: 'Formol', cantidad: '', uso: 'reservorio' }] }).errores)
      .toEqual(['Formol (mL): tiene uso pero falta la cantidad.']);
    expect(validarIns({ ...BASE, usos: [{ producto: 'Formol', cantidad: 'mucho' }] }).errores)
      .toEqual(['Formol (mL): la cantidad «mucho» no es un número mayor que 0.']);
    expect(validarIns({ ...BASE, usos: [{ producto: 'Formol', cantidad: '0' }] }).errores).toHaveLength(1);
  });
  it('nada que registrar', () => {
    expect(validarIns({ ...BASE, usos: [] }).errores).toEqual(['No hay ningún insumo con cantidad que registrar.']);
  });
});

describe('Insumos · lo guardado y el Excel', () => {
  const HOJA = [
    { Fecha: '2026-12-04', Turno: 'Nocturno', Responsable: 'B', Tipo: 'Químicos', Producto: 'Cloro líquido', Unidad: 'mL', Cantidad: 100, Uso: '' },
    { Fecha: '2026-12-04', Turno: 'Matutino', Responsable: 'A', Tipo: 'Utilitarios', Producto: 'Fundas', Unidad: 'ud', Cantidad: 20, Uso: '' },
    { Fecha: '2026-12-04', Turno: 'Matutino', Responsable: 'A', Tipo: 'Químicos', Producto: 'Trilon B', Unidad: 'g', Cantidad: 840, Uso: 'Desove' },
    { Fecha: '2026-12-03', Turno: 'Matutino', Responsable: 'A', Tipo: 'Químicos', Producto: 'Formol', Unidad: 'mL', Cantidad: 5, Uso: '' },
    { Fecha: '2026-12-05', Turno: 'Matutino', Responsable: 'A', Tipo: 'Químicos', Producto: 'Formol', Unidad: 'mL', Cantidad: '', Uso: '' },
  ];
  it('lo de un día y turno vuelve a la ficha', () => {
    expect(insDesdeHoja(HOJA, '2026-12-04', 'Matutino')).toEqual({ responsable: 'A', usos: [
      { producto: 'Fundas', cantidad: '20', uso: '' }, { producto: 'Trilon B', cantidad: '840', uso: 'Desove' }] });
    expect(insDesdeHoja(HOJA, '2026-12-06', 'Matutino')).toBeNull();
  });
  it('🔴 el Excel: sólo filas con cantidad, del rango, por fecha · turno · catálogo (con los nombres del Excel, 10-12)', () => {
    const x = insExcelFilas(HOJA, '2026-12-04', '2026-12-05');
    expect(x.map((f) => f[0] + ' ' + f[2] + ' ' + f[5])).toEqual([
      '2026-12-04 Matutino TRILON B', '2026-12-04 Matutino FUNDA LARVERA (19 X 33*** ESPESOR 2.00MIC', '2026-12-04 Nocturno HIPOCLORITO DE SODIO']);
    expect(x[0]).toEqual(['2026-12-04', '', 'Matutino', 'A', 'Químicos', 'TRILON B', 'g', 840, 'Desove']);
    expect(insExcelFilas(HOJA, '', '')).toHaveLength(4);
  });
});

/* 2026-12-10 (usuario) · los nombres de su lista en el Excel; los que no están en ella, con el suyo. */
describe('Insumos · los nombres en el Excel (10-12)', () => {
  it('🔴 cada producto de su lista con el nombre que dio; los demás con el suyo', () => {
    expect(insNombreExcel('Fundas')).toBe('FUNDA LARVERA (19 X 33*** ESPESOR 2.00MIC');
    expect(insNombreExcel('Cartones')).toBe('MASTER VANONI 20KG SIN FRANJA');
    expect(insNombreExcel('Cloro líquido')).toBe('HIPOCLORITO DE SODIO');
    expect(insNombreExcel('Cilindro de oxígeno')).toBe('CARGA DE OXICAMARON 10.5 MT3 X50S');
    expect(insNombreExcel('Treflam')).toBe('Treflam');
    expect(insNombreExcel('Detergente')).toBe('Detergente');
    expect(Object.keys(MAD_INS_EXCEL_NOMBRE)).toHaveLength(19);
    // todos son productos del catálogo (un nombre mal escrito no se usaría nunca)
    const cat = MAD_INS_CATALOGO.map((c) => c.p);
    Object.keys(MAD_INS_EXCEL_NOMBRE).forEach((p) => expect(cat, p).toContain(p));
  });
});

/* 2026-12-10 noche (usuario) · «que solicite la fecha de un punto a otro»: UN registro de todo el periodo (Fecha … Fecha hasta). */
describe('Insumos · registro de un PERIODO (10-12 noche)', () => {
  const PER = { ...BASE, hasta: '2026-12-10', usos: [{ producto: 'Formol', cantidad: '40', uso: 'semana' }] };
  it('🔴 la fila lleva la fecha hasta al final y un ID propio del periodo', () => {
    expect(buildInsRows(PER)).toEqual([['2026-12-04', 'Matutino', 'Operario A', 'Químicos', 'Formol', 'mL', 40, 'semana', '2026-12-04_2026-12-10-M-FORMOL-1', '2026-12-10']]);
    expect(insId('2026-12-04', 'Matutino', 'Formol', 1, '')).toBe('2026-12-04-M-FORMOL-1');
  });
  it('🔴 la hasta: válida, posterior al inicio y como mucho 31 días; vacía = un día', () => {
    expect(validarIns(PER).errores).toEqual([]);
    expect(validarIns({ ...PER, hasta: '2026-12-04' }).errores[0]).toMatch(/posterior a la fecha de inicio/);
    expect(validarIns({ ...PER, hasta: '2026-12-01' }).errores[0]).toMatch(/posterior/);
    expect(validarIns({ ...PER, hasta: '2026-02-30' }).errores[0]).toMatch(/«hasta» no es válida/);
    expect(validarIns({ ...PER, hasta: '2027-01-04' }).errores[0]).toMatch(/pasa de 31 días/);   // 4-dic → 4-ene = 32 días
    expect(validarIns({ ...PER, hasta: '2027-01-03' }).errores).toEqual([]);                        // 4-dic → 3-ene = 31 días
    expect(validarIns({ ...PER, hasta: '' }).errores).toEqual([]);
  });
  const HOJA_P = [
    { Fecha: '2026-12-04', Turno: 'Matutino', Responsable: 'A', Producto: 'Formol', Cantidad: 5, Uso: 'día' },
    { Fecha: '2026-12-04', Turno: 'Matutino', Responsable: 'B', Producto: 'Formol', Cantidad: 40, Uso: 'semana', 'Fecha hasta': '10/12/2026' },
    { Fecha: '2026-11-28', Turno: 'Nocturno', Responsable: 'C', Producto: 'Fundas', Cantidad: 9, Uso: '', 'Fecha hasta': '2026-12-02' },
  ];
  it('🔴 lo guardado del día y lo del periodo se leen por separado', () => {
    expect(insDesdeHoja(HOJA_P, '2026-12-04', 'Matutino').usos.map((u) => u.cantidad)).toEqual(['5']);
    expect(insDesdeHoja(HOJA_P, '2026-12-04', 'Matutino', '2026-12-10').usos.map((u) => u.cantidad)).toEqual(['40']);
    expect(insDesdeHoja(HOJA_P, '2026-12-04', 'Matutino', '2026-12-09')).toBe(null);
  });
  it('🔴 el Excel del día no cuenta los periodos (ni como turno guardado)', () => {
    const d = insExcelDiaFilas(HOJA_P, '2026-12-04');
    expect(d.filas.map((f) => f[2])).toEqual([5]);
    expect(d.faltan).toEqual(['Nocturno']);
  });
  it('🔴 el Excel del rango: un periodo entra si se cruza con el rango, con su fecha hasta', () => {
    expect(insExcelFilas(HOJA_P, '2026-12-01', '2026-12-03').map((f) => [f[0], f[1], f[7]])).toEqual([['2026-11-28', '2026-12-02', 9]]);
    expect(insExcelFilas(HOJA_P, '2026-12-03', '2026-12-03')).toEqual([]);
    expect(insExcelFilas(HOJA_P, '2026-12-08', '2026-12-31').map((f) => f[7])).toEqual([40]);   // 04→10 se cruza con 08→31
    expect(insExcelFilas(HOJA_P, '2026-12-11', '2026-12-31')).toEqual([]);
  });
});
