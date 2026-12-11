/* PARIDAD · Insumos de Maduración (2026-12-04). La lógica vive en el módulo y como bloque inline en engine.js (los
   monolitos de Music no tienen módulos): se extrae el bloque REAL y se exige lo mismo. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createContext, Script } from 'node:vm';
import { sanitizeStr } from '../../../core/trovan.js';
import * as M from './ficha-maduracion-insumos.schema.js';

const src = readFileSync(new URL('../../../../public/registros/engine.js', import.meta.url), 'utf8').split('\r\n').join('\n');

function motor() {
  const desde = 'const MAD_INS_SHEET = "Maduración Insumos";', hasta = '// ── fin del modelo de Insumos ──';
  const i = src.indexOf(desde), j = src.indexOf(hasta, i);
  if (i < 0 || j < 0) throw new Error('No se encontró el bloque de Insumos en engine.js');
  const ctx = { String, Number, Object, Array, JSON, Math, Date, isNaN, sanitizeStr };
  ctx.globalThis = ctx;
  createContext(ctx);
  new Script(src.slice(i, j) + '\n;globalThis.__api = { MAD_INS_SHEET, MAD_INS_TURNOS, MAD_INS_TIPOS, MAD_INS_CATALOGO, MAD_INS_HEADERS,'
    + ' MAD_INS_EXCEL_CAB, madInsProducto, madInsCantidad, madInsFechaIso, madInsId, madInsBuildRows, buildMadInsPayload, madInsValidar,'
    + ' madInsDesdeHoja, madInsExcelFilas, MAD_INS_EXCEL_DIA_CAB, madInsExcelDiaFilas, MAD_INS_EXCEL_NOMBRE, madInsNombreExcel };').runInContext(ctx);
  return ctx.__api;
}
const api = motor();
const plano = (x) => JSON.parse(JSON.stringify(x));

const MODELOS = [
  { fecha: '2026-12-04', turno: 'Matutino', responsable: 'A', usos: [
    { producto: 'Trilon B', cantidad: '840', uso: 'desove' }, { producto: 'trilon b', cantidad: '360,5', uso: '=reservorio' },
    { producto: 'Cilindro de oxígeno', cantidad: '2' }, { producto: 'X', cantidad: '1' }, { producto: 'Formol', cantidad: '', uso: 'u' },
    { producto: 'Ligas', cantidad: 'abc' }, null] },
  { fecha: '2026-13-01', turno: 'Tarde', responsable: '', usos: [] },
  { fecha: '2026-12-04', turno: 'Nocturno', responsable: 'B', usos: [{ producto: 'Ácido nítrico', cantidad: '.5' }] },
  // 10-12 noche · los periodos (Fecha hasta)
  { fecha: '2026-12-04', hasta: '2026-12-10', turno: 'Matutino', responsable: 'C', usos: [{ producto: 'Formol', cantidad: '40' }] },
  { fecha: '2026-12-04', hasta: '2026-12-04', turno: 'Matutino', responsable: 'C', usos: [] },
  { fecha: '2026-12-04', hasta: '2027-02-01', turno: 'Matutino', responsable: 'C', usos: [] },
  { fecha: '2026-12-04', hasta: 'x', turno: 'Matutino', responsable: 'C', usos: [] },
  {},
];
const HOJA = [
  { Fecha: '04/12/2026', Turno: 'Nocturno', Responsable: 'B', Producto: 'Cloro líquido', Cantidad: 100, Uso: '' },
  { Fecha: '2026-12-04', Turno: 'Matutino', Responsable: '', Producto: 'Fundas', Cantidad: '20', Uso: 'x' },
  { Fecha: '2026-12-04', Turno: 'Matutino', Responsable: 'A', Producto: 'Otro', Tipo: 'T', Unidad: 'U', Cantidad: '3', Uso: '' },
  { Fecha: '2026-12-02', Turno: 'Matutino', Responsable: 'A', Producto: 'Formol', Cantidad: '0', Uso: '' },
  { Fecha: '2026-12-04', Turno: 'Matutino', Responsable: 'C', Producto: 'Formol', Cantidad: 40, Uso: '', 'Fecha hasta': '10/12/2026' },
  { Fecha: '2026-11-28', Turno: 'Nocturno', Responsable: 'C', Producto: 'Fundas', Cantidad: 9, Uso: '', 'Fecha hasta': '2026-12-02' },
];

describe('Insumos · el monolito y el módulo dicen lo mismo', () => {
  it('la misma hoja, turnos, tipos, catálogo y columnas', () => {
    expect(plano([api.MAD_INS_SHEET, api.MAD_INS_TURNOS, api.MAD_INS_TIPOS, api.MAD_INS_CATALOGO, api.MAD_INS_HEADERS, api.MAD_INS_EXCEL_CAB]))
      .toEqual([M.MAD_INS_SHEET, M.MAD_INS_TURNOS, M.MAD_INS_TIPOS, M.MAD_INS_CATALOGO, M.MAD_INS_HEADERS, M.MAD_INS_EXCEL_CAB]);
  });
  it('los mismos productos, cantidades, fechas e IDs', () => {
    for (const p of ['Trilon B', ' cloro  LÍQUIDO', 'Nada', '', null]) expect(plano(api.madInsProducto(p)), String(p)).toEqual(M.insProducto(p));
    for (const v of ['840', '1,5', '.5', '0', 'abc', '', null, '1.000,5']) expect(String(api.madInsCantidad(v)), String(v)).toBe(String(M.insCantidad(v)));
    for (const v of ['2026-12-04', '4/12/2026', '2026-12-04T05:00:00Z', 'x', null]) expect(api.madInsFechaIso(v)).toBe(M.insFechaIso(v));
    expect(api.madInsId('2026-12-04', 'Nocturno', 'Ácido nítrico', 2)).toBe(M.insId('2026-12-04', 'Nocturno', 'Ácido nítrico', 2));
    expect(api.madInsId('2026-12-04', 'Nocturno', 'Formol', 1, '2026-12-10')).toBe(M.insId('2026-12-04', 'Nocturno', 'Formol', 1, '2026-12-10'));
  });
  it('las mismas filas, validación, lo guardado y el Excel', () => {
    for (const m of MODELOS) {
      expect(plano(api.madInsBuildRows(m))).toEqual(M.buildInsRows(m));
      expect(plano(api.buildMadInsPayload(m))).toEqual(M.buildInsPayload(m));
      expect(plano(api.madInsValidar(m))).toEqual(M.validarIns(m));
    }
    for (const [f, t, h] of [['2026-12-04', 'Matutino'], ['2026-12-04', 'Nocturno'], ['2026-12-09', 'Matutino'], ['2026-12-04', 'Matutino', '2026-12-10'], ['2026-11-28', 'Nocturno', '2026-12-02']]) {
      expect(plano(api.madInsDesdeHoja(HOJA, f, t, h))).toEqual(M.insDesdeHoja(HOJA, f, t, h));
    }
    for (const [d, h] of [['2026-12-01', '2026-12-31'], ['2026-12-04', '2026-12-04'], ['', ''], ['2026-12-01', '2026-12-03'], ['2026-12-08', '2026-12-31']]) {
      expect(plano(api.madInsExcelFilas(HOJA, d, h))).toEqual(M.insExcelFilas(HOJA, d, h));
    }
    // 2026-12-10 · el Excel del día por producto y turno
    expect(plano(api.MAD_INS_EXCEL_DIA_CAB)).toEqual(M.MAD_INS_EXCEL_DIA_CAB);
    expect(plano(api.MAD_INS_EXCEL_NOMBRE), 'los nombres del Excel (10-12)').toEqual(M.MAD_INS_EXCEL_NOMBRE);
    ['Fundas', 'Treflam', 'x'].forEach((p) => expect(api.madInsNombreExcel(p)).toBe(M.insNombreExcel(p)));
    for (const f of ['2026-12-04', '2026-12-02', '2026-12-09']) {
      expect(plano(api.madInsExcelDiaFilas(HOJA, f))).toEqual(M.insExcelDiaFilas(HOJA, f));
    }
  });
});
