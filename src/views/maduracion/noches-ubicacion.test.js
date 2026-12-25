/* ============================================================
   MICROCHIPS · las hembras-noche se REPARTEN por ubicación (2026-12-24, usuario: «Repartir las noches»)

   Una hembra con eventos en dos tanques sumaba todas sus noches en los dos, y la tasa del tanque donde estuvo menos
   salía hundida. Ahora cada noche cuenta una vez, donde estaba la hembra según su último evento o traslado conocido.
   Fixture ficticio con cuentas a mano: del 01/06 al 10/06, 10 noches.
   ============================================================ */
import { describe, it, expect } from 'vitest';
import { buildReproModel, makeFilter, locationStats, kpis } from './data.js';

const MZ = (t, tq, extra = {}) => ({ 'Trovan ID': t, Lote: 'L1', 'Sala actual': 'Sala 4', 'Tanque actual': tq, Estado: 'Vivo', 'Fecha ingreso': '2026-06-01', ...extra });
const EV = (t, fecha, tq, tipo = 'Desove') => ({ 'Trovan ID': t, Fecha: fecha, Tipo: tipo, Sala: 'Sala 4', Tanque: tq });
const TR = (t, fecha, de, a) => ({ 'TR-ID': 'TR-1', Fecha: fecha, 'Trovan ID': t, 'Sala origen': 'Sala 4', 'Tanque origen': de, 'Sala destino': 'Sala 4', 'Tanque destino': a });

/* A desova el 01 en T1 y el 09 y el 10 en T2: 8 noches en T1 y 2 en T2.
   B no se mueve: 10 noches en T1. C no tiene eventos: 10 en T3, por la MATRIZ. */
const MATRIZ = [MZ('A', 'Tanque 2'), MZ('B', 'Tanque 1'), MZ('C', 'Tanque 3')];
const BITACORA = [EV('A', '2026-06-01', 'Tanque 1'), EV('A', '2026-06-09', 'Tanque 2'), EV('A', '2026-06-10', 'Tanque 2'), EV('B', '2026-06-05', 'Tanque 1')];
const noches = (st) => Object.fromEntries(st.map((x) => [x.key, x.hembrasNoche]));

describe('Microchips · hembras-noche por ubicación', () => {
  it('🔴 una hembra que cambió de tanque reparte sus noches, y la tasa del segundo deja de hundirse', () => {
    const st = locationStats(buildReproModel(MATRIZ, BITACORA, []), makeFilter({}), 'tanque');
    expect(noches(st)).toEqual({ 'Sala 4 · Tanque 1': 18, 'Sala 4 · Tanque 2': 2, 'Sala 4 · Tanque 3': 10 });
    expect(st.find((x) => x.tanque === 'Tanque 2').tasaDesove).toBe(100);   // 2 desoves en 2 noches; antes, en 10
  });

  it('🔴 las noches de todos los tanques suman las del KPI global, y por sala también', () => {
    const m = buildReproModel(MATRIZ, BITACORA, []), f = makeFilter({});
    const suma = (nivel) => locationStats(m, f, nivel).reduce((a, x) => a + x.hembrasNoche, 0);
    expect(kpis(m, f).hembrasNoche).toBe(30);
    expect([suma('tanque'), suma('sala')]).toEqual([30, 30]);
  });

  it('🔴 un traslado mueve las noches desde su día; antes, las del origen', () => {
    // C pasa de T3 a T1 el 04 y desova allí el 08 (el traslado manda por ser ANTERIOR): 3 noches en T3 (01, 02, 03) y 7 en T1.
    const m = buildReproModel([MATRIZ[0], MATRIZ[1], MZ('C', 'Tanque 1'), MZ('D', 'Tanque 3')], [...BITACORA, EV('C', '2026-06-08', 'Tanque 1')], [TR('C', '2026-06-04', 'Tanque 3', 'Tanque 1')]);
    expect(noches(locationStats(m, makeFilter({}), 'tanque'))).toEqual({ 'Sala 4 · Tanque 1': 25, 'Sala 4 · Tanque 2': 2, 'Sala 4 · Tanque 3': 13 });
  });

  it('🔴 con mes, la ubicación al empezar es la del último evento ANTERIOR al mes', () => {
    // E: evento en T1 el 20/05 y en T2 el 06/06. En junio (hasta el 10): 5 noches en T1 y 5 en T2.
    const m = buildReproModel([MZ('E', 'Tanque 2', { 'Fecha ingreso': '2026-05-01' }), MATRIZ[1]],
      [EV('E', '2026-05-20', 'Tanque 1'), EV('E', '2026-06-06', 'Tanque 2'), EV('B', '2026-06-10', 'Tanque 1')], []);
    expect(noches(locationStats(m, makeFilter({ month: '2026-06' }), 'tanque'))).toEqual({ 'Sala 4 · Tanque 1': 15, 'Sala 4 · Tanque 2': 5 });
  });

  it('🔴 una muerta deja de contar el día que murió, en el tanque donde murió', () => {
    // El período empieza en el primer evento, el 02. F: en T1 el 02 y muere en T2 el 04 → 2 noches en T1 y 1 en T2. B: 9 en T1.
    const m = buildReproModel([MATRIZ[1], MZ('F', 'Tanque 2', { Estado: 'Muerto', 'Fecha muerte': '2026-06-04' })],
      [EV('F', '2026-06-02', 'Tanque 1'), EV('F', '2026-06-04', 'Tanque 2', 'Mortalidad'), EV('B', '2026-06-10', 'Tanque 1')], []);
    expect(noches(locationStats(m, makeFilter({}), 'tanque'))).toEqual({ 'Sala 4 · Tanque 1': 11, 'Sala 4 · Tanque 2': 1 });
  });

  it('🔴 el lote del filtro también acota las noches', () => {
    const m = buildReproModel([...MATRIZ, MZ('G', 'Tanque 1', { Lote: 'L2' })], BITACORA, []);
    expect(noches(locationStats(m, makeFilter({ lote: 'L1' }), 'tanque'))['Sala 4 · Tanque 1']).toBe(18);
    expect(noches(locationStats(m, makeFilter({ lote: 'L2' }), 'tanque'))).toEqual({ 'Sala 4 · Tanque 1': 10 });
  });
});
