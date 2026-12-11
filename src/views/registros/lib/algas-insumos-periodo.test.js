/* LAB. ALGAS · 🧪 INSUMOS · el periodo de la corrida (2026-12-11, usuario): «Fecha hasta» opcional = el tiempo en que Algas
   usó los insumos. Vacía = como antes; sin tope de días; puede ser futura; no se compara con los días de entrega; va en una
   columna DETRÁS del ID (la llave sigue siendo la Corrida). Cifras INVENTADAS. */
import { describe, it, expect } from 'vitest';
import {
  ALG_INS_HEADERS, ALG_INS_EXCEL_VARIAS_CAB, ALG_INS_TECNICOS, algInsNuevo, algInsBuildRows, algInsValidar, algInsDesdeHoja,
  algInsResumenHoja, algInsExcelVarias, algInsExcelCorrida, algInsHasta, algInsPeriodoDias, algInsPeriodoTxt,
} from './algas-insumos.model.js';

const comoObjetos = (rows) => rows.map((r) => Object.fromEntries(ALG_INS_HEADERS.map((h, i) => [h, r[i]])));
function corrida(hasta) {
  const m = algInsNuevo('2026-12-08');
  m.corrida = '903'; m.modulos = ['4', '5']; m.tecnico = ALG_INS_TECNICOS[0];
  m.dias = [{ prod: '150', tw: '2', tn: '40' }, { prod: '90', tw: '1', tt: '1', tn: '40' }];
  m.pbrTn = '12'; m.pbrN = '4';
  if (hasta !== undefined) m.hasta = hasta;
  return m;
}
const errores = (m) => algInsValidar(m).errores;

describe('Insumos de Algas · periodo de la corrida', () => {
  it('«Fecha hasta» es la columna 12, detrás del ID, y una corrida nueva arranca sin periodo', () => {
    expect(ALG_INS_HEADERS.indexOf('Fecha hasta')).toBe(11);
    expect(ALG_INS_HEADERS.indexOf('ID')).toBe(10);
    expect(algInsNuevo('2026-12-08').hasta).toBe('');
  });
  it('cada fila lleva el final del periodo; sin periodo, vacío', () => {
    const con = algInsBuildRows(corrida('2026-12-20'));
    expect(con.length).toBeGreaterThan(5);
    expect(con.every((r) => r[11] === '2026-12-20' && r[3] === '2026-12-08')).toBe(true);
    expect(algInsBuildRows(corrida('')).every((r) => r[11] === '')).toBe(true);
    expect(algInsBuildRows(corrida(undefined)).every((r) => r[11] === '')).toBe(true);
    expect(algInsBuildRows(corrida(' 2026-12-20 ')).every((r) => r[11] === '2026-12-20')).toBe(true);
  });
  it('validar: vacía vale; mal escrita, igual a la de inicio o antes de ella, no', () => {
    expect(errores(corrida(''))).toEqual([]);
    expect(errores(corrida('2026-12-20'))).toEqual([]);
    expect(errores(corrida('2026-02-30'))).toContain('La fecha «hasta» no es válida.');
    const igual = errores(corrida('2026-12-08'));
    expect(igual).toHaveLength(1);
    expect(igual[0]).toContain('posterior a la fecha de inicio');
    expect(errores(corrida('2026-12-07'))[0]).toContain('posterior a la fecha de inicio');
  });
  it('sin tope de días, puede ser futura y no se compara con los días de entrega', () => {
    expect(errores(corrida('2027-12-31'))).toEqual([]);          // más de un año, y en el futuro
    expect(errores(corrida('2026-12-09'))).toEqual([]);          // 2 días de periodo con 2 días de entrega
    const m = corrida('2026-12-09');
    m.dias = m.dias.concat([{ prod: '10' }, { prod: '10' }, { prod: '10' }]);
    expect(algInsValidar(m).errores).toEqual([]);                // 5 días de entrega en un periodo de 2
    expect(algInsValidar(m).avisos.join(' ')).not.toContain('periodo');
  });
  it('reabrir desde la hoja trae el periodo; una corrida de antes, sin la columna, queda sin él', () => {
    const hoja = comoObjetos(algInsBuildRows(corrida('2026-12-20')));
    expect(algInsDesdeHoja(hoja, '903').hasta).toBe('2026-12-20');
    const vieja = hoja.map((r) => { const o = { ...r }; delete o['Fecha hasta']; return o; });
    expect(algInsDesdeHoja(vieja, '903').hasta).toBe('');
    const dmy = hoja.map((r) => ({ ...r, 'Fecha hasta': '20/12/2026' }));
    expect(algInsDesdeHoja(dmy, '903').hasta).toBe('2026-12-20');
  });
  it('el resumen de la hoja lleva el periodo de cada corrida', () => {
    const hoja = comoObjetos(algInsBuildRows(corrida('2026-12-20')));
    const r = algInsResumenHoja(hoja)[0];
    expect([r.fecha, r.hasta]).toEqual(['2026-12-08', '2026-12-20']);
  });
  it('los días del periodo cuentan el inicio y el final; sin periodo válido, 0', () => {
    expect(algInsPeriodoDias('2026-12-08', '2026-12-20')).toBe(13);
    expect(algInsPeriodoDias('2026-12-08', '2026-12-09')).toBe(2);
    expect(algInsPeriodoDias('2026-12-28', '2027-01-03')).toBe(7);
    expect(algInsPeriodoDias('2026-03-07', '2026-03-09')).toBe(3);   // cambio de hora en otros países: siguen siendo días enteros
    expect(algInsPeriodoDias('2026-12-08', '2026-12-08')).toBe(0);
    expect(algInsPeriodoDias('2026-12-08', '2026-12-07')).toBe(0);
    expect(algInsPeriodoDias('2026-12-08', '')).toBe(0);
    expect(algInsPeriodoDias('', '2026-12-20')).toBe(0);
    expect(algInsPeriodoDias('2026-12-08', '2026-13-01')).toBe(0);
  });
  it('el texto del periodo: «08/12 – 20/12»; con el año si cambia; sin periodo, la fecha sola', () => {
    expect(algInsPeriodoTxt('2026-12-08', '2026-12-20')).toBe('08/12 – 20/12');
    expect(algInsPeriodoTxt('2026-12-28', '2027-01-03')).toBe('28/12/2026 – 03/01/2027');
    expect(algInsPeriodoTxt('2026-12-08', '')).toBe('08/12/2026');
    expect(algInsPeriodoTxt('2026-12-08', undefined)).toBe('08/12/2026');
    expect(algInsPeriodoTxt('2026-12-08', '2026-12-01')).toBe('08/12/2026');
  });
  it('algInsHasta recorta y tolera lo que falte', () => {
    expect(algInsHasta({ hasta: '  2026-12-20 ' })).toBe('2026-12-20');
    expect(algInsHasta({})).toBe('');
    expect(algInsHasta(null)).toBe('');
    expect(algInsHasta({ hasta: null })).toBe('');
  });
  it('el Excel de varias: columna «Fecha hasta» tras «Fecha», en dd/mm/aaaa o vacía', () => {
    expect(ALG_INS_EXCEL_VARIAS_CAB.slice(3, 6)).toEqual(['Fecha', 'Fecha hasta', 'Producto']);
    const hoja = comoObjetos(algInsBuildRows(corrida('2026-12-20'))).concat(comoObjetos(algInsBuildRows({ ...corrida(''), corrida: '904' })));
    const f = algInsExcelVarias(algInsResumenHoja(hoja), '', '');
    expect(f.filter((r) => r[0] === '903').every((r) => r[3] === '08/12/2026' && r[4] === '20/12/2026')).toBe(true);
    expect(f.filter((r) => r[0] === '904').every((r) => r[4] === '')).toBe(true);
    expect(f.filter((r) => r[0] === '904').length).toBeGreaterThan(0);
  });
  it('el Excel de la corrida: fila «Fecha hasta» bajo «Fecha»', () => {
    expect(algInsExcelCorrida(corrida('2026-12-20')).Resumen.slice(3, 5)).toEqual([['Fecha', '08/12/2026'], ['Fecha hasta', '20/12/2026']]);
    expect(algInsExcelCorrida(corrida('')).Resumen[4]).toEqual(['Fecha hasta', '']);
  });
});
