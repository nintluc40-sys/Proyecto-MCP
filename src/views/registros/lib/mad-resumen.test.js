/* MADURACIÓN · RESUMEN (pestaña Saldo, 2026-09-15): el módulo con un caso calculado a mano, y su PARIDAD con el
   bloque inline de engine.js. Cada cifra de abajo está razonada en el comentario de su prueba. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createContext, Script } from 'node:vm';
import { resumenMaduracion, estadisticaDia, diasEntre, rasComoTexto, RESUMEN_TEMPS, RESUMEN_OXIGENOS } from './mad-resumen.js';
import { areaTanqueM2 } from './ficha-maduracion-ingreso.schema.js';
import { construirLibro, ubicKey } from './mad-libro.js';

const ing = (Fecha, Lote, cg, Sala, Tanque, Machos, Hembras) => ({ Fecha, Lote, 'Código genético': cg, Sala, Tanque, Machos, Hembras });
const tq = (Fecha, Sala, Tanque, extra = {}) => Object.assign({ Fecha, Sala, Tanque, 'Machos muertos': 0, 'Hembras muertas': 0,
  'Machos muertos por descarte de selección': 0, 'Hembras muertas por descarte de selección': 0, 'Cópulas': 0, Muda: 0,
  'Peso promedio machos (g)': '', 'Peso promedio hembras (g)': '' }, extra);
const sala = (Fecha, Sala, Estado, RAS, lecturas) => Object.assign({ Fecha, Sala, Estado, RAS }, lecturas);
const des = (Fecha, Lote, Desoves, huevos, noViables, N2, N5) => ({ Fecha, Lote, 'Código genético': 'CG1', Desoves, 'Total de huevos': huevos, 'Hembras no viables': noViables, N2, N5 });
const trat = (Fecha, Sala, Tipo, Area, Lotes, Productos, ras) => ({ Fecha, Sala, Tipo, 'Área': Area, Lotes, Productos, 'Productos RAS': ras });

const FUENTES = () => ({
  ingresos: [ing('2026-01-01', 'AB', 'CG1', 'Sala 1', 1, 20, 60), ing('2026-01-20', 'CD', 'CG2', 'Sala 1', 1, 10, 20), ing('2026-01-01', 'AB', 'CG1', 'Sala 2', 3, 10, 40)],
  tanques: [
    tq('2026-01-10', 'Sala 1', 1, { 'Machos muertos': 2, 'Hembras muertas': 4, 'Cópulas': 3, Muda: 1, 'Peso promedio machos (g)': 40, 'Peso promedio hembras (g)': 55 }),
    tq('2026-01-30', 'Sala 1', 1, { 'Hembras muertas': 6, 'Hembras muertas por descarte de selección': 2, Muda: 3, 'Peso promedio machos (g)': 42, 'Peso promedio hembras (g)': 58 }),
    tq('2026-01-30', 'Sala 2', 3, { 'Machos muertos': 1, 'Cópulas': 2, Muda: 1, 'Peso promedio hembras (g)': 60 }),
  ],
  mortDesove: [{ Fecha: '2026-01-31', Lote: 'AB', 'Tipo de tanque': 'Desove', 'Hembras que entran': 20, 'Hembras muertas': 2 }],
  sala: [
    sala('2026-01-29', 'Sala 1', 'Producción', 'SI', { 'Temperatura 2:00': 27, 'Temperatura 4:00': 28, 'Oxígeno 06:00': 5 }),
    sala('2026-01-30', 'Sala 1', 'Producción', 'SI', { 'Temperatura 2:00': 28, 'Temperatura 4:00': '28.5', 'Temperatura 6:00': 29, 'Temperatura 8:00': '', 'Oxígeno 06:00': 5, 'Oxígeno 12:00': 6 }),
    sala('2026-01-30', 'Sala 2', 'Producción', 'NO', { 'Temperatura 2:00': 30 }),
    sala('', 'Sala 3', 'Producción', 'SI', { 'Temperatura 2:00': 31 }),
  ],
  desoves: [des('2026-01-12', 'AB', 10, 1000000, 3, 600000, 500000), des('2026-01-20', 'ab', 6, 800000, 1, '', ''), des('2026-01-25', 'AB', 4, 400000, '', 300000, '')],
  tratamientos: [
    trat('2026-01-28', 'Sala 1', 'Preventivo', 'Lotes', 'AB, CD', 'Bacmil', 'EM-1'),
    trat('2026-01-29', 'Sala 1', 'Desinfección', 'Salas y tanques', '', 'Formol', ''),
    trat('2026-01-30', 'Sala 2', 'Preventivo', 'Lotes', 'AB', 'Lactosac', ''),
    trat('2026-01-31', '', 'Desinfección', 'RAS y tuberías', '', 'Cloro', ''),
  ],
});
/* Punto 2 (2026-10-04) · pesos tecleados en 🍤 Alimentación: S1 t1 el 31/01 (♀61 ♂45, cuentan: el más reciente), el 30/01
   (el mismo día que Tanques pesó los dos sexos: no), S2 t3 el 30/01 sólo ♂33 (Tanques pesó ese día sólo ♀: sí) y una
   referencia copiada (no). */
const CON_ALIMENTACION = () => Object.assign(FUENTES(), { alimentacion: [
  { Fecha: '2026-01-31', Sala: 'Sala 1', Tanque: 1, 'Peso hembras (g)': 61, 'Peso machos (g)': 45, 'Fuente del peso': '♀ Manual · ♂ Manual' },
  { Fecha: '2026-01-30', Sala: 'Sala 1', Tanque: 1, 'Peso hembras (g)': 90, 'Peso machos (g)': 90, 'Fuente del peso': '♀ Manual · ♂ Manual' },
  { Fecha: '2026-01-30', Sala: 'Sala 2', Tanque: 3, 'Peso machos (g)': 33, 'Fuente del peso': '♂ Manual' },
  { Fecha: '2026-01-31', Sala: 'Sala 2', Tanque: 3, 'Peso hembras (g)': 99, 'Fuente del peso': '♀ Biometría 2026-01-30' },
] });
/* Punto 2 (2026-10-13) · lo del ÚLTIMO DÍA: el 31/01 la Sala 1 da DOS partes (16:00 y 06:30, en ese orden en la hoja) en su
   t1 —el que comparten AB y CD desde el 20/01—; 🍤 Alimentación guarda ese día el t1 (3,5 kg: 2 de poliqueto y 1,5 de
   calamar; biomasa 6,2) y el t3 de la Sala 2 (1 kg de krill, sólo AB). La del 30/01 es más vieja y no cuenta. */
const CON_DIA = () => Object.assign(FUENTES(), {
  tanques: FUENTES().tanques.concat([
    tq('2026-01-31', 'Sala 1', 1, { Hora: '16:00', Parte: 2, 'Machos muertos': 1, 'Hembras muertas por descarte de selección': 1, 'Cópulas': 2 }),
    tq('2026-01-31', 'Sala 1', 1, { Hora: '06:30', Parte: 1, 'Hembras muertas': 1, 'Cópulas': 4, Muda: 2 }),
  ]),
  alimentacion: [
    { Fecha: '2026-01-30', Sala: 'Sala 1', Tanque: 1, 'Biomasa total (kg)': 9, 'Poliqueto (kg/día)': 9, 'Total (kg/día)': 9 },
    { Fecha: '2026-01-31', Sala: 'Sala 1', Tanque: 1, 'Biomasa total (kg)': 6.2, 'Poliqueto (kg/día)': 2, 'Calamar (kg/día)': 1.5, 'Krill (kg/día)': '', 'Total (kg/día)': 3.5 },
    { Fecha: '2026-01-31', Sala: 'Sala 2', Tanque: 3, 'Biomasa total (kg)': 2, 'Krill (kg/día)': 1, 'Total (kg/día)': 1 },
  ],
});
/* … y con ♂ descartados ANTES del último día (3 el 30/01) y en él (1 el 31/01): los del día no son los acumulados. */
const CON_DIA_DESCARTES = () => Object.assign(CON_DIA(), { tanques: CON_DIA().tanques.concat([
  tq('2026-01-30', 'Sala 1', 1, { Hora: '21:00', Parte: 3, 'Machos muertos por descarte de selección': 3 }),
  tq('2026-01-31', 'Sala 1', 1, { Hora: '21:00', Parte: 3, 'Machos muertos por descarte de selección': 1 }),
]) });
/* 3 (2026-10-01) · un desove de AB con N2 y SIN «Total de huevos» (lo de 60 de las 72 filas reales). */
const N2_SIN_HUEVOS = () => Object.assign(FUENTES(), { desoves: FUENTES().desoves.concat([des('2026-01-26', 'AB', 5, '', '', 700000, '')]) });
const SALA_PARCIAL = () => [
  sala('2026-01-07', 'Sala 9', 'Producción', '', { 'Temperatura 2:00': 27, 'Temperatura 4:00': 27, 'Oxígeno 06:00': 4 }),
  sala('2026-01-08', 'Sala 9', 'Producción', 'NO', {}),
  sala('2026-01-09', 'Sala 9', '', '', { 'Temperatura 2:00': 30, 'Temperatura 4:00': 31 }),
  sala('2026-01-12', 'Sala 9', 'Cuarentena', '', {}),
  sala('2026-01-13', 'Sala 9', '', '', { 'Oxígeno 06:00': 5 }),
];
/* H1: el tanque 2 de la Sala 7 lo usó OLD (pesado el 01-05, cerrado el 01-06) y después recibió a NEW, que venía del
   tanque 3, donde se pesó el 01-04. */
const TANQUE_REUTILIZADO = () => ({
  ingresos: [ing('2026-01-01', 'OLD', 'CG1', 'Sala 7', 2, 4, 8), ing('2026-01-02', 'NEW', 'CG2', 'Sala 7', 3, 5, 10)],
  tanques: [tq('2026-01-04', 'Sala 7', 3, { Muda: 1, 'Peso promedio machos (g)': 30, 'Peso promedio hembras (g)': 35 }),
    tq('2026-01-05', 'Sala 7', 2, { Muda: 2, 'Cópulas': 3, 'Peso promedio machos (g)': 50, 'Peso promedio hembras (g)': 60 })],
  cierres: [{ Fecha: '2026-01-06', Lote: 'OLD', Tipo: 'Total', Machos: 4, Hembras: 8, Sala: '' }],
  movimientos: [{ Fecha: '2026-01-08', Tipo: 'Transferencia', 'Sala origen': 'Sala 7', 'Tanque origen': 3, 'Sala destino': 'Sala 7', 'Tanque destino': 2,
    Machos: 5, Hembras: 10, 'Agua destino': 'RAS', Motivo: 'Logística', Observaciones: '' }],
});
/* LOS BORDES DE LA CARGA, cada uno puesto a propósito porque el banco de mutación demostró que
   sin ellos se podía romper en silencio:
     · Sala 3 t22 SIN ningún peso           → la carga métrica queda vacía, nunca en cero;
     · Sala 4 t1 con SÓLO el peso de ♀      → sí se calcula, contando los ♂ como 0;
     · Sala 5 con 0 t registradas           → volumen 0, y la volumétrica NO se divide entre cero;
     · Sala 9, que no está en NINGÚN catálogo, CON toneladas → vale lo registrado (y sin ÁREA, la métrica vacía);
     · Sala 4 con DOS registros de toneladas → manda el último;
     · dos días de revisión de nauplios      → sólo el último, sin acumular;
     · D16 · Sala 5 t7 (WW) y t9 (VV) con la MISMA biomasa (80 g) → sólo el ÁREA los distingue: 40 m² frente a 27. */
const CARGA_LIMITES = () => ({
  ingresos: [ing('2026-01-01', 'ZZ', 'CG1', 'Sala 3', 22, 10, 20), ing('2026-01-01', 'XX', 'CG2', 'Sala 4', 1, 4, 6),
    ing('2026-01-01', 'WW', 'CG3', 'Sala 5', 7, 2, 3), ing('2026-01-01', 'YY', 'CG4', 'Sala 9', 99, 5, 5),
    ing('2026-01-01', 'VV', 'CG5', 'Sala 5', 9, 2, 3)],
  tanques: [
    tq('2026-01-10', 'Sala 3', 22, {}),
    tq('2026-01-10', 'Sala 4', 1, { 'Peso promedio hembras (g)': 50 }),
    tq('2026-01-10', 'Sala 5', 7, { 'Peso promedio machos (g)': 10, 'Peso promedio hembras (g)': 20 }),
    tq('2026-01-10', 'Sala 9', 99, { 'Peso promedio machos (g)': 10, 'Peso promedio hembras (g)': 20 }),
    tq('2026-01-10', 'Sala 5', 9, { 'Peso promedio machos (g)': 10, 'Peso promedio hembras (g)': 20 }),
  ],
  sala: [
    Object.assign(sala('2026-01-10', 'Sala 4', 'Producción', ''), { Toneladas: 5 }),
    Object.assign(sala('2026-01-20', 'Sala 4', 'Producción', ''), { Toneladas: 12 }),
    Object.assign(sala('2026-01-10', 'Sala 5', 'Producción', ''), { Toneladas: 0 }),
    Object.assign(sala('2026-01-10', 'Sala 9', 'Producción', ''), { Toneladas: 8 }),
  ],
  mortDesove: [
    { Fecha: '2026-01-10', Lote: 'ZZ', 'Revisión': 'Entrada', Deformidad: 'Alta', Actividad: 'Baja', Hongos: 'Presente', Fototropismo: 'Baja', 'Aireación': 'Baja', Salinidad: 30, Temperatura: 27 },
    { Fecha: '2026-01-20', Lote: 'ZZ', 'Revisión': 'Lavado', Deformidad: 'Baja', Actividad: 'Alta', Hongos: 'Ausente', Fototropismo: 'Alta', 'Aireación': 'Media', Salinidad: 34, Temperatura: 29 },
  ],
});

const R = resumenMaduracion(FUENTES(), { hoy: '2026-02-01' });
const lote = (n) => R.lotes.find((l) => l.lote === n);
const deSala = (n) => R.salas.find((s) => s.sala === n);

describe('Resumen · piezas', () => {
  it('estadística del día: promedio, ÚLTIMA lectura en orden, CV muestral; con una lectura no hay CV', () => {
    expect(estadisticaDia([28, '28.5', 29, '', null])).toEqual({ n: 3, prom: 28.5, ultima: 29, cv: 1.75 });
    expect(estadisticaDia([30])).toEqual({ n: 1, prom: 30, ultima: 30, cv: '' });
    expect(estadisticaDia(['', 'x'])).toEqual({ n: 0, prom: '', ultima: '', cv: '' });
    expect(RESUMEN_TEMPS).toHaveLength(12);
    // 2026-12-21 · el O₂ cada 2 h, en el orden de la hora (no el de la hoja: allí las 8 nuevas van al final)
    expect(RESUMEN_OXIGENOS).toEqual(['02:00', '04:00', '06:00', '08:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00', '22:00', '00:00'].map((h) => 'Oxígeno ' + h));
  });
  it('días entre fechas, en UTC', () => {
    expect(diasEntre('2026-01-10', '2026-02-01')).toBe(22);
    expect(diasEntre('2026-01-01', 'x')).toBe('');
  });
  it('🔴 el RAS como lo eligió la ficha: Sheets guarda «100%» como la fracción 1 (medido el 2026-09-19)', () => {
    // Fracción de 0 a 1 → su porcentaje, con dos decimales como mucho. Lo que no es una fracción, tal cual: «No», los
    // «SI»/«NO» viejos, un texto que ya dice «100%» y un número mayor que 1, que no es ninguna opción de la ficha.
    expect([1, '1', 0.15, '0.7', 0, 0.155, 'No', 'SI', '', null, '100%', 15, 1.5].map(rasComoTexto))
      .toEqual(['100%', '100%', '15%', '70%', '0%', '15.5%', 'No', 'SI', '', '', '100%', '15', '1.5']);
  });
  it('🔴 D16 · el ÁREA de cada tanque (m²): una por sala, y la Sala 5 tanque a tanque', () => {
    expect([areaTanqueM2('Sala 1', 1), areaTanqueM2('Sala 1', 15), areaTanqueM2('Sala 2', 16), areaTanqueM2('Sala 3', 27), areaTanqueM2('Sala 4', 6)])
      .toEqual([13.14, 13.14, 50, 50, 40]);
    // La única sala con tanques distintos: los dos primeros (7 y 8) de 40, los otros tres de 27.
    expect([7, 8, 9, 10, 11].map((t) => areaTanqueM2('Sala 5', t))).toEqual([40, 40, 27, 27, 27]);
    // Lo que no está en la tabla NO tiene área (ni se supone la de la sala): un tanque 12 de la Sala 5 o una sala ajena.
    expect([areaTanqueM2('Sala 5', 12), areaTanqueM2('Sala 9', 1), areaTanqueM2('', 1), areaTanqueM2(null, null)]).toEqual(['', '', '', '']);
    // Como llegan de las hojas: con espacios y el tanque como texto.
    expect([areaTanqueM2(' Sala 1 ', '3'), areaTanqueM2('Sala 5', '9')]).toEqual([13.14, 27]);
  });
});

describe('Resumen · salas', () => {
  it('🔴 último registro: estado, RAS, T° y O2 con Δ contra el registro anterior y CV', () => {
    // T°: [28, 28.5, 29] → prom 28.5, CV 0.5/28.5 = 1.75 %; el 01-29 promediaba 27.5 → Δ +1. O2: [5, 6] → 5.5, CV 12.86 %; antes 5 → Δ 0.5.
    expect(deSala('Sala 1')).toMatchObject({ fecha: '2026-01-30', estado: 'Producción', ras: 'SI',
      temp: { prom: 28.5, ultima: 29, cv: 1.75, delta: 1 }, ox: { prom: 5.5, ultima: 6, cv: 12.86, delta: 0.5 } });
    expect(deSala('Sala 2')).toMatchObject({ ras: 'NO', temp: { prom: 30, ultima: 30, cv: '', delta: '' }, ox: { prom: '', ultima: '', cv: '', delta: '' } });
    expect(R.salas.map((s) => s.sala)).toEqual(['Sala 1', 'Sala 2']);   // la fila sin fecha de la Sala 3 no cuenta
  });
  it('🔴 el RAS de la sala como lo eligió la ficha, no como la fracción que devuelve ?p=rows', () => {
    const f = { sala: [sala('2026-01-10', 'Sala 1', 'Producción', 1, {}), sala('2026-01-10', 'Sala 2', 'Producción', 0.15, {}),
      sala('2026-01-10', 'Sala 3', 'Producción', 'No', {})] };
    expect(resumenMaduracion(f, { hoy: '2026-01-14' }).salas.map((s) => [s.sala, s.ras, s.fechaRas]))
      .toEqual([['Sala 1', '100%', '2026-01-10'], ['Sala 2', '15%', '2026-01-10'], ['Sala 3', 'No', '2026-01-10']]);
  });
  it('🔴 H2: cada variable sale del último registro QUE LA TRAE (el de sólo estado no borra la T°)', () => {
    // Medido en producción (Sala 4, 2026-09-13): el registro de «Proponer estado» no trae lecturas. T°: la última con
    // lecturas es la del 01-09 [30, 31] → prom 30.5, CV 0.7071/30.5 = 2.32 %; la anterior CON T° es la del 01-07 (27) → Δ 3.5,
    // no la del 01-08, que no tiene T°. O2: el 01-13 (5) contra el 01-07 (4) → Δ 1. RAS del 01-08. Estado del 01-12: el último
    // registro (01-13) no trae estado.
    const f = { sala: SALA_PARCIAL() };
    expect(resumenMaduracion(f, { hoy: '2026-01-14' }).salas[0]).toMatchObject({ sala: 'Sala 9', fecha: '2026-01-12', estado: 'Cuarentena',
      ras: 'NO', fechaRas: '2026-01-08', temp: { prom: 30.5, ultima: 31, cv: 2.32, delta: 3.5, fecha: '2026-01-09' },
      ox: { prom: 5, ultima: 5, cv: '', delta: 1, fecha: '2026-01-13' } });
  });
  it('🔴 lotes de la sala con su estado, y tanques y animales en producción y cuarentena', () => {
    // Sala 1: AB 18♂ 49♀ (copuló el 01-10: Producción) y CD 10♂ 18♀ (entró el 01-20, sin cópula: Cuarentena).
    expect(deSala('Sala 1')).toMatchObject({ lotes: [{ lote: 'AB', estado: 'Producción', machos: 18, hembras: 49 }, { lote: 'CD', estado: 'Cuarentena', machos: 10, hembras: 18 }],
      tanquesProduccion: 1, animalesProduccion: 67, animalesCuarentena: 28 });
    expect(deSala('Sala 2')).toMatchObject({ tanquesProduccion: 1, animalesProduccion: 48, animalesCuarentena: 0 });
    expect(deSala('Sala 1').tratamientos.map((t) => [t.fecha, t.tipo])).toEqual([['2026-01-29', 'Desinfección'], ['2026-01-28', 'Preventivo']]);
  });
});

describe('Resumen · lotes', () => {
  it('🔴 población, muertos (tanques + desove), descartes y tasas sobre lo ingresado', () => {
    // AB: ingresan 30♂ 100♀. Muertos ♂ 2+1 = 3; ♀ 4 + 5 (de las 8 bajas del 01-30 le tocan 6: 5 muertas y 1 descarte) + 2 en desove = 11.
    expect(lote('AB')).toMatchObject({ machos: 27, hembras: 88, estado: 'Producción', ingresados: { machos: 30, hembras: 100 },
      muertos: { machos: 3, hembras: 11 }, descartes: { machos: 0, hembras: 1 }, tasaMortalidad: { machos: 10, hembras: 11, total: 10.77 } });
    expect(lote('CD')).toMatchObject({ machos: 10, hembras: 18, estado: 'Cuarentena', muertos: { machos: 0, hembras: 2 }, tasaMortalidad: { machos: 0, hembras: 10, total: 6.67 } });
  });
  it('🔴 días: la cópula antes de los 15 días termina la cuarentena; una cópula tardía no la alarga', () => {
    expect(lote('AB').dias).toEqual([
      { sala: 'Sala 1', estado: 'Producción', diasCuarentena: 9, diasProduccion: 22 },
      { sala: 'Sala 2', estado: 'Producción', diasCuarentena: 15, diasProduccion: 16 },
    ]);
    expect(lote('CD').dias).toEqual([{ sala: 'Sala 1', estado: 'Cuarentena', diasCuarentena: 12, diasProduccion: 0 }]);
  });
  it('🔴 relación H:M de cada tanque, su carga y el peso del lote (el de sus tanques, ponderado por sus animales)', () => {
    /* Las cargas van con la relación porque salen de las mismas dos cifras. A mano, con los pesos de CADA TANQUE
       (tarea 7 de la ronda 6, 2026-10-24: los de la ración, `alimPesosDeReferencia`), el ÁREA del tanque (D16) y las
       toneladas de CADA tanque de su sala:
         · Sala 1 t1, su biometría del 01-30 (♂ 42 g · ♀ 58 g) → 67×58 + 28×42 = 5062 g ÷ 13,14 m² = 385,24 g/m²
           · 5,06 kg ÷ 5,5 m³ = 0,92 kg/m³
         · Sala 2 t3, su biometría del 01-30 (sólo ♀ 60 g); sus ♂ no tienen peso propio, y desde el 2026-10-25 llevan la
           última biometría de su lote donde estaba (AB en la Sala 1 t1 el 01-30: ♂ 42 g, «Biometría del lote»)
           → 39×60 + 9×42 = 2718 g ÷ 50 m² = 54,36 g/m² · 2,72 kg ÷ 21 m³ = 0,13 kg/m³
       Las dos salas llevan áreas y volúmenes MUY distintos a propósito: con los mismos, tomar los de
       la sala equivocada daría lo mismo y esta prueba no probaría nada. Y 385,24 —no 385,08— fija que
       se divide la biomasa EXACTA, no los 5,06 kg ya redondeados.
       🔑 El PESO DEL LOTE (2026-10-25, usuario: «que cuadre con su biomasa») es el de sus tanques ponderado por SUS
       animales: ♂ 42 (sólo la Sala 1 t1 trae peso de ♂ propio; la Sala 2 t3, el del lote, también 42) y
       ♀ (49 × 58 + 39 × 60) ÷ 88 = 58,89. Antes era el promedio SIMPLE de sus tanques en su último día pesado: ♀ 59. */
    expect(lote('AB').tanques).toEqual([
      { sala: 'Sala 1', tanque: 1, machos: 28, hembras: 67, relacion: 2.39, cargaMetrica: 385.24, area: 13.14, volumen: 5.5, cargaVolumetrica: 0.92 },
      { sala: 'Sala 2', tanque: 3, machos: 9, hembras: 39, relacion: 4.33, cargaMetrica: 54.36, area: 50, volumen: 21, cargaVolumetrica: 0.13 },
    ]);
    expect([lote('AB').pesoMachos, lote('AB').pesoHembras]).toEqual([{ valor: 42, fecha: '2026-01-30' }, { valor: 58.89, fecha: '2026-01-30' }]);
    // y su biomasa = vivos × ese peso: 27 × 42 = 1,13 kg y 88 × 58,89 = 5,18 kg
    expect(lote('AB').biomasa).toEqual({ machos: 1.13, hembras: 5.18, total: 6.31 });
  });

  it('🔴 tarea 7 (ronda 6) · un tanque COMPARTIDO tiene UNA carga: la misma en sus dos lotes', () => {
    /* La Sala 1 t1 la comparten AB y CD desde el 01-20. Con el peso de cada LOTE salían dos: AB 390,33 (♀ 59, el promedio
       de sus dos tanques) y CD 385,24 (♀ 58, el de su único tanque), y 🛢 Tanques tenía que elegir la mayor. Con los
       pesos del TANQUE (su biometría del 01-30) las dos copias son la misma, también la volumétrica. */
    const ab = lote('AB').tanques.find((t) => t.sala === 'Sala 1' && t.tanque === 1);
    const cd = lote('CD').tanques.find((t) => t.sala === 'Sala 1' && t.tanque === 1);
    expect([cd.cargaMetrica, cd.cargaVolumetrica]).toEqual([385.24, 0.92]);
    expect([cd.cargaMetrica, cd.cargaVolumetrica]).toEqual([ab.cargaMetrica, ab.cargaVolumetrica]);
    expect(lote('AB').pesoHembras.valor, 'el peso del LOTE: el de sus tanques ponderado por sus animales (arriba)').toBe(58.89);
  });

  it('🔑 sin ningún peso registrado, la carga queda VACÍA y no en cero', () => {
    /* Un cero diría «el tanque no pesa nada» sobre un tanque lleno de animales, y la carga
       volumétrica heredaría la mentira. El volumen sí se sabe: es del catálogo. */
    const sinPeso = FUENTES();
    sinPeso.tanques = sinPeso.tanques.map((r) => Object.assign({}, r, { 'Peso promedio machos (g)': '', 'Peso promedio hembras (g)': '' }));
    const t = resumenMaduracion(sinPeso, { hoy: '2026-02-01' }).lotes.find((x) => x.lote === 'AB').tanques[0];
    expect([t.cargaMetrica, t.cargaVolumetrica]).toEqual(['', '']);
    expect(t.volumen, 'el volumen no depende del peso').toBe(5.5);
    expect(t.area, 'ni el área').toBe(13.14);
  });

  it('🔑 lo REGISTRADO en la ficha de Salas manda sobre el catálogo de toneladas', () => {
    // La Sala 2 se registra con 10,5 t: la mitad de las 21 del catálogo, así que la carga se dobla.
    const f = FUENTES();
    f.sala = f.sala.concat([{ Fecha: '2026-01-31', Sala: 'Sala 2', Toneladas: 10.5 }]);
    const R = resumenMaduracion(f, { hoy: '2026-02-01' });
    const t = R.lotes.find((x) => x.lote === 'AB').tanques.find((x) => x.sala === 'Sala 2');
    expect(t.volumen).toBe(10.5);
    expect(t.cargaVolumetrica).toBe(0.26);                       // 2,72 ÷ 10,5 (los pesos del t3: arriba)
    const s2 = R.salas.find((x) => x.sala === 'Sala 2');
    expect([s2.toneladas, s2.fechaToneladas, s2.volumenTanque, s2.tanquesSala]).toEqual([10.5, '2026-01-31', 10.5, 6]);
  });

  it('🔑 los BORDES de la carga: sin peso, con medio peso, con 0 t y con una sala desconocida', () => {
    const X = resumenMaduracion(CARGA_LIMITES(), { hoy: '2026-02-01' });
    const tq1 = (n) => X.lotes.find((l) => l.lote === n).tanques[0];
    // Sin ningún peso: vacía, NO cero. El volumen sí se sabe (21 t por tanque en la Sala 3).
    expect([tq1('ZZ').cargaMetrica, tq1('ZZ').cargaVolumetrica, tq1('ZZ').volumen]).toEqual(['', '', 21]);
    // Con sólo el peso de ♀ sí se calcula, contando los ♂ como 0: 6 × 50 = 300 g ÷ 40 m² = 7,5 g/m² (y 0,3 kg).
    // Y la Sala 4 tiene DOS registros de toneladas: manda el último (12 m³): 0,3 ÷ 12 = 0,03 kg/m³.
    expect([tq1('XX').cargaMetrica, tq1('XX').volumen, tq1('XX').cargaVolumetrica]).toEqual([7.5, 12, 0.03]);
    // 0 t registradas: el volumen es 0 y la volumétrica NO se divide entre cero. La métrica sí: 80 g ÷ 40 m² = 2.
    expect([tq1('WW').cargaMetrica, tq1('WW').volumen, tq1('WW').cargaVolumetrica]).toEqual([2, 0, '']);
    // D16 · la MISMA biomasa en el t9 de la Sala 5, que mide 27 m² y no 40: 80 ÷ 27 = 2,96 g/m².
    expect([tq1('VV').cargaMetrica, tq1('VV').area]).toEqual([2.96, 27]);
    // Sala 9 no está en ningún catálogo, pero SÍ registró toneladas: vale lo registrado (0,15 kg ÷ 8 = 0,02 kg/m³).
    // Área no hay en ninguna parte —no se registra—, así que su carga métrica queda VACÍA, no con un área supuesta.
    expect([tq1('YY').cargaMetrica, tq1('YY').area, tq1('YY').volumen, tq1('YY').cargaVolumetrica]).toEqual(['', '', 8, 0.02]);
    const s4 = X.salas.find((s) => s.sala === 'Sala 4');
    expect([s4.toneladas, s4.fechaToneladas, s4.volumenTanque]).toEqual([12, '2026-01-20', 12]);
  });

  /* 🔴 CONTRA EL EXCEL DEL MÓDULO, que es de donde sale la definición. Hoja «SEPTIEMBRE 2026»,
     fila 4 = tanque 1 de la Sala 1: 33♀ a 68 g (AK) y 59♂ a 54 g (AL), y su celda BA lleva el
     rótulo «Carga volumetrica (kG/m3)» con la fórmula ((♀+♂) × pesoPromedio ÷ 1000) ÷ 4,65.
       (33×68 + 59×54) = 5430 g = 5,43 kg · 5,43 ÷ 4,65 = 1,1677 → 1,17 kg/m³
     Se registran las 4,65 t DEL EXCEL, no las 5,5 del catálogo, para comparar contra su divisor.
     ⚠ Esta prueba es la que fija que las toneladas son POR TANQUE: con el reparto entre los 15
     tanques de la Sala 1 saldría 17,5 kg/m³, quince veces la cifra del Excel.
     ✅ 2026-09-16 · Y ESTO NO DICE QUE EL CATÁLOGO ESTÉ MAL (decisión del usuario): mandan sus
     cifras (Sala 1 = 5,5 t). Lo que aquí se fija es la FORMA de la cuenta —biomasa del tanque ÷ el
     volumen de UN tanque—, no el valor; por eso el fixture TECLEA el del Excel en vez de tirar del
     catálogo. Nadie debe «cuadrar» `MAD_SALA_TONELADAS` con esta hoja. */
  it('🔴 contra el EXCEL: la carga volumétrica del tanque 1 de la Sala 1 cuadra al decimal', () => {
    const f = {
      ingresos: [ing('2026-01-01', 'EX', 'CG1', 'Sala 1', 1, 59, 33)],
      tanques: [tq('2026-01-02', 'Sala 1', 1, { 'Peso promedio machos (g)': 54, 'Peso promedio hembras (g)': 68 })],
      sala: [Object.assign(sala('2026-01-02', 'Sala 1', 'Producción', ''), { Toneladas: 4.65 })],
    };
    const t = resumenMaduracion(f, { hoy: '2026-01-05' }).lotes.find((l) => l.lote === 'EX').tanques[0];
    expect([t.hembras, t.machos]).toEqual([33, 59]);
    // La métrica ya no es la biomasa en kg (D16): 5430 g ÷ 13,14 m² = 413,24 g/m². Los 5,43 kg siguen siendo el numerador de abajo.
    expect(t.cargaMetrica).toBe(413.24);
    expect(t.volumen).toBe(4.65);
    expect(t.cargaVolumetrica).toBe(1.17);
  });

  it('🔑 de la revisión de nauplios sólo queda el ÚLTIMO día, sin acumular los anteriores', () => {
    const X = resumenMaduracion(CARGA_LIMITES(), { hoy: '2026-02-01' });
    const n = X.lotes.find((l) => l.lote === 'ZZ').nauplios;
    expect(n.fecha).toBe('2026-01-20');
    expect(n.revisiones).toEqual([{ revision: 'Lavado', deformidad: 'Baja', actividad: 'Alta', hongos: 'Ausente',
      fototropismo: 'Alta', aireacion: 'Media', salinidad: 34, temperatura: 29 }]);
  });

  it('sin nada registrado, la sala sale con las toneladas de su catálogo y sin fecha', () => {
    const s1 = resumenMaduracion(FUENTES(), { hoy: '2026-02-01' }).salas.find((x) => x.sala === 'Sala 1');
    expect([s1.toneladas, s1.fechaToneladas, s1.volumenTanque, s1.tanquesSala]).toEqual([5.5, '', 5.5, 15]);
  });
  it('🔴 H1: peso, mudas y cópulas sólo de las filas de tanques que ESE DÍA tenían el lote (tanque reutilizado y lote movido)', () => {
    // NEW está hoy en el tanque 2, pero la fila del 01-05 de ese tanque es de OLD (50 g, 2 mudas, 3 cópulas). Lo de NEW es
    // la fila del 01-04 en el tanque 3, donde estaba: 30 g ♂, 35 g ♀, 1 muda sobre 15 vivos = 6.67 %, 0 cópulas sobre 10 ♀.
    const X = resumenMaduracion(TANQUE_REUTILIZADO(), { hoy: '2026-01-09' });
    expect(X.lotes.map((l) => l.lote)).toEqual(['NEW']);
    expect(X.lotes[0].tanques.map((t) => t.tanque)).toEqual([2]);
    expect(X.lotes[0]).toMatchObject({ pesoMachos: { valor: 30, fecha: '2026-01-04' }, pesoHembras: { valor: 35, fecha: '2026-01-04' },
      fechaDia: '2026-01-04', pctMudas: 6.67, pctCopulas: 0 });
  });
  it('H1: un lote sin ninguna fila suya en Tanques sale sin peso ni mudas, aunque su tanque tenga filas de otro lote', () => {
    const f = TANQUE_REUTILIZADO();
    f.tanques = f.tanques.filter((r) => r.Tanque === 2);
    expect(resumenMaduracion(f, { hoy: '2026-01-09' }).lotes[0]).toMatchObject({ pesoMachos: { valor: '', fecha: '' }, fechaDia: '', pctMudas: '', pctCopulas: '' });
  });
  it('🔴 % mudas y % cópulas del último día, sobre los vivos DE ESE DÍA (antes de la mortalidad en desove del 01-31)', () => {
    // AB el 01-30: mudas 3+1 = 4 sobre 96 + 49 vivos = 2.76 %; cópulas 0+2 sobre 68 + 40 hembras = 1.85 %.
    expect([lote('AB').fechaDia, lote('AB').pctMudas, lote('AB').pctCopulas]).toEqual(['2026-01-30', 2.76, 1.85]);
    expect([lote('CD').pctMudas, lote('CD').pctCopulas]).toEqual([3.13, 0]);
  });
  it('🔴 desoves: totales, Nauplios/Hembra sólo con N5 y fertilidad sólo con N2 (los pendientes no diluyen)', () => {
    expect(lote('AB').desoves).toEqual({ desoves: 20, noViables: 4, huevos: 2200000, n2: 900000, n5: 500000, naupliosPorHembra: 50000, fertilidad: 64.29 });
    expect(lote('CD').desoves).toMatchObject({ desoves: 0, naupliosPorHembra: '', fertilidad: '' });
  });
  /* 3 (2026-10-01, usuario: «la tasa de fertilidad sale 2134,82 %») · 60 de las 72 filas reales traen N2 SIN «Total de
     huevos»: su N2 entraba arriba y sus huevos (ninguno) abajo. La tasa, sólo de los desoves con N2 Y huevos. */
  it('🔴 3 · un desove con N2 pero sin huevos contados no entra en la tasa de fertilidad (su N2 sí en el total)', () => {
    const f = N2_SIN_HUEVOS();
    const d = resumenMaduracion(f, { hoy: '2026-02-01' }).lotes.find((x) => x.lote === 'AB').desoves;
    // Antes: (900 000 + 700 000) ÷ 1 400 000 = 114,29 %. Ahora, como sin esa fila: 900 000 ÷ 1 400 000 = 64,29 %.
    expect([d.n2, d.fertilidad]).toEqual([1600000, 64.29]);
  });
  it('mortalidad en desove y recuperación, y los preventivos del lote más recientes primero', () => {
    expect([lote('AB').mortDesove, lote('AB').mortRecuperacion]).toEqual([{ entran: 20, muertas: 2, pct: 10 }, { entran: 0, muertas: 0, pct: '' }]);
    expect(lote('AB').tratamientos).toEqual([{ fecha: '2026-01-30', sala: 'Sala 2', productos: 'Lactosac', ras: '' }, { fecha: '2026-01-28', sala: 'Sala 1', productos: 'Bacmil', ras: 'EM-1' }]);
    expect(lote('CD').tratamientos.map((t) => t.fecha)).toEqual(['2026-01-28']);
  });
  it('RAS: lo aplicado al RAS (por su área o como productos RAS), más reciente primero; y la fecha del libro', () => {
    expect(R.ras).toEqual([{ fecha: '2026-01-31', sala: '', tipo: 'Desinfección', productos: 'Cloro' }, { fecha: '2026-01-28', sala: 'Sala 1', tipo: 'Preventivo', productos: 'EM-1' }]);
    expect([R.hoy, R.hasta, R.avisos]).toEqual(['2026-02-01', '2026-01-31', 0]);
  });
  it('un lote CERRADO y sin animales no aparece', () => {
    const f = FUENTES();
    f.cierres = [{ Fecha: '2026-01-31', Lote: 'CD', Tipo: 'Total', Machos: 10, Hembras: 18, Sala: '' }];
    expect(resumenMaduracion(f, { hoy: '2026-02-01' }).lotes.map((l) => l.lote)).toEqual(['AB']);
  });
});

/* ── 2026-09-15 (usuario) · MORTALIDAD DEL DÍA + ACUMULADA CON SU RANGO ────────────────────
   «Rematar la cantidad registrada del día (más el porcentaje) y adicional cómo se lleva el
   total hasta el día (acumulada) y sus porcentajes asimismo; ubicar al lado la fecha de dicho
   total, de qué fecha a qué fecha es.»

   🔑 EL FIXTURE ESTÁ ELEGIDO PARA QUE DISTINGA. El tanque 1 de la Sala 1 está MEZCLADO el
   01-30 (AB desde el 01-01, CD desde el 01-20), así que las 6 hembras muertas y las 2 de
   descarte de esa fila son del TANQUE y hay que repartirlas. Si la cifra del día se calculara
   sumando la fila —que es la implementación «obvia»— AB se apuntaría las 6, y el número
   saldría plausible y equivocado. */
describe('Resumen · mortalidad del día y acumulada', () => {
  const AB = () => R.lotes.find((x) => x.lote === 'AB');
  const CD = () => R.lotes.find((x) => x.lote === 'CD');

  it('el fixture ejerce algo: los dos lotes comparten el tanque 1 de la Sala 1', () => {
    const enT1 = (L) => L.tanques.some((t) => t.sala === 'Sala 1' && t.tanque === 1);
    expect(enT1(AB()) && enT1(CD()), 'sin tanque mezclado el caso no distinguiría nada').toBe(true);
    expect(AB().fechaDia).toBe('2026-01-30');
  });

  it('🔴 la del día NO es la suma de la fila: el tanque mezclado se reparte por vivos', () => {
    /* El 01-30, AB tenía 56♀ vivas en el t1 y CD 20♀. Las 8 bajas (6 muertas + 2 de descarte)
       se reparten 6 para AB y 2 para CD, y dentro de cada lote se parten entre muertas y
       descarte en la proporción de la fila: AB acaba con 5 muertas + 1 de descarte, CD con 2 + 0.
       Y en la Sala 2, el tanque 3 —sólo de AB— aporta su macho. */
    expect(AB().muertosDia).toEqual({ machos: 1, hembras: 5 });
    expect(AB().muertosDia.hembras, 'se apuntó a AB la fila entera').toBeLessThan(6);
    expect(CD().muertosDia).toEqual({ machos: 0, hembras: 2 });
  });

  it('🔴 el % del día va sobre los animales EN RIESGO ese día, no sobre lo ingresado', () => {
    /* AB llegaba al 01-30 con 28♂ y 96♀ vivos (30♂ 100♀ ingresados menos las bajas del 01-10).
       1/28 = 3,57 % · 5/96 = 5,21 % · 6/124 = 4,84 %. Sobre lo INGRESADO darían 3,33 y 5,00:
       parecido, y por eso hay que fijarlo — dividir la mortalidad de un día entre lo que
       ingresó hace un mes da una cifra que no significa nada. */
    expect(AB().tasaMortalidadDia).toEqual({ machos: 3.57, hembras: 5.21, total: 4.84 });
    expect(AB().tasaMortalidadDia.hembras).not.toBe(5);
  });

  it('la acumulada sigue siendo sobre lo ingresado, y es OTRA cifra', () => {
    expect(AB().muertos).toEqual({ machos: 3, hembras: 11 });
    expect(AB().tasaMortalidad).toEqual({ machos: 10, hembras: 11, total: 10.77 });
  });

  it('un lote con un solo día tiene la misma cifra en el día y en el acumulado', () => {
    // CD entró el 01-20 y sólo tiene bajas del 01-30: es el control de que las dos no se cruzan.
    expect(CD().muertosDia).toEqual(CD().muertos);
    expect(CD().tasaMortalidadDia.total).toBe(CD().tasaMortalidad.total);
  });

  it('🔴 el acumulado dice DESDE CUÁNDO: del ingreso del lote a la fecha de cálculo', () => {
    // Sin el rango, un total no dice de cuánto tiempo es y se lee como si fuera del día.
    expect(AB().rangoAcumulado).toEqual({ desde: '2026-01-01', hasta: '2026-02-01' });
    // Y es el de CADA lote, no el del libro: CD entró diecinueve días después.
    expect(CD().rangoAcumulado).toEqual({ desde: '2026-01-20', hasta: '2026-02-01' });
  });

  it('sin ningún día con filas de sus tanques, el día sale en cero y sin tasas', () => {
    const solo = resumenMaduracion({ ingresos: FUENTES().ingresos }, { hoy: '2026-02-01' });
    const ab = solo.lotes.find((x) => x.lote === 'AB');
    expect(ab.muertosDia).toEqual({ machos: 0, hembras: 0 });
    expect(ab.tasaMortalidadDia).toEqual({ machos: '', hembras: '', total: '' });
    expect(ab.rangoAcumulado.desde, 'el rango no depende de que haya bajas').toBe('2026-01-01');
  });
});

/* ── PE1.5 (2026-09-16, usuario) · alcalinidad de DÍA y de NOCHE ─────────────────────────────
   Cada turno es su columna en la misma fila del área, y se anotan cuando se miden: la de noche puede
   llegar otro día. Por eso cada uno lleva SU última cifra y SU fecha; un solo «último registro» del área
   dejaría la de día en blanco en cuanto se guarde una fila sólo de noche. El fixture lo distingue. */
const ALCALINIDAD_TURNOS = () => Object.assign(FUENTES(), { mortDesove: FUENTES().mortDesove.concat([
  { Fecha: '2026-01-21', 'Área': 'Sala 1', 'Alcalinidad día': 142, 'Alcalinidad noche': '' },
  { Fecha: '2026-01-22', 'Área': 'Sala 1', 'Alcalinidad día': '', 'Alcalinidad noche': 139 },
  { Fecha: '2026-01-21', 'Área': 'RAS', 'Alcalinidad día': 118, 'Alcalinidad noche': 116 },
]) });
describe('Resumen · la alcalinidad de día y de noche (PE1.5)', () => {
  it('🔴 cada turno con SU última cifra y SU fecha, en la sala y en el RAS', () => {
    const r = resumenMaduracion(ALCALINIDAD_TURNOS(), { hoy: '2026-02-01' });
    expect(r.salas.find((s) => s.sala === 'Sala 1').alcalinidad)
      .toEqual({ dia: { valor: 142, fecha: '2026-01-21' }, noche: { valor: 139, fecha: '2026-01-22' } });
    expect(r.rasAlcalinidad).toEqual({ dia: { valor: 118, fecha: '2026-01-21' }, noche: { valor: 116, fecha: '2026-01-21' } });
  });

  it('sin alcalinidad, los dos turnos en blanco (no uno solo)', () => {
    expect(resumenMaduracion(FUENTES(), { hoy: '2026-02-01' }).rasAlcalinidad)
      .toEqual({ dia: { valor: '', fecha: '' }, noche: { valor: '', fecha: '' } });
  });
});

/* ── Punto 2 (2026-10-13, usuario) · variables nuevas por SALA y por LOTE ── */
describe('Resumen · lo del último día por sala y lo nuevo del lote (punto 2)', () => {
  const r2 = (n) => Math.round(n * 100) / 100;
  const R = () => resumenMaduracion(CON_DIA(), { hoy: '2026-02-01' });
  const S = (n) => R().salas.find((s) => s.sala === n);
  const L = (n) => R().lotes.find((l) => l.lote === n);
  const libroAl = (f) => construirLibro(CON_DIA(), { hoy: f, hasta: f });

  it('🔴 la sala: su último día con partes, cuántos y a qué horas (ordenadas), y sus bajas, cópulas y mudas sumadas', () => {
    expect(S('Sala 1').dia).toMatchObject({ fecha: '2026-01-31', partes: 2, horas: ['06:30', '16:00'],
      machos: 1, hembras: 1, descarteMachos: 0, descarteHembras: 1, copulas: 6, mudas: 2 });
    expect(S('Sala 2').dia).toMatchObject({ fecha: '2026-01-30', partes: 1, horas: [], machos: 1, copulas: 2, mudas: 1 });
  });
  it('🔴 el % de cópulas y de mudas: sobre las hembras y los vivos de los tanques con parte, con el libro al cierre de ese día', () => {
    const T = libroAl('2026-01-31').tanques.get(ubicKey('Sala 1', 1));
    expect(T.hembras).toBeGreaterThan(0);
    expect(S('Sala 1').dia.pctCopulas).toBe(r2((6 / T.hembras) * 100));
    expect(S('Sala 1').dia.pctMudas).toBe(r2((2 / (T.machos + T.hembras)) * 100));
  });
  it('🔴 el alimento de la sala: su último día, kg por producto (sin los vacíos), el total y la biomasa', () => {
    expect(S('Sala 1').alimento).toEqual({ fecha: '2026-01-31', productos: [{ producto: 'Poliqueto', kg: 2 }, { producto: 'Calamar', kg: 1.5 }], total: 3.5, biomasa: 6.2 });
    expect(S('Sala 2').alimento).toEqual({ fecha: '2026-01-31', productos: [{ producto: 'Krill', kg: 1 }], total: 1, biomasa: 2 });
  });
  it('una sala sin partes ni alimento sale vacía, no inventada', () => {
    const f = CON_DIA();
    const sinNada = { ...f, tanques: f.tanques.filter((r) => r.Sala !== 'Sala 2'), alimentacion: f.alimentacion.filter((r) => r.Sala !== 'Sala 2') };
    const s2 = resumenMaduracion(sinNada, { hoy: '2026-02-01' }).salas.find((s) => s.sala === 'Sala 2');
    expect(s2, 'la Sala 2 sigue en el resumen (tiene animales)').toBeTruthy();
    expect(s2.dia).toMatchObject({ fecha: '', partes: 0, horas: [], pctCopulas: '', pctMudas: '' });
    expect(s2.alimento).toEqual({ fecha: '', productos: [], total: '', biomasa: '' });
  });
  it('🔴 el alimento del lote: en el tanque compartido, la parte de sus animales; entre los dos suman lo de la hoja', () => {
    const ab = L('AB').alimento, cd = L('CD').alimento;
    expect([ab.fecha, cd.fecha]).toEqual(['2026-01-31', '2026-01-31']);
    expect(ab.total + cd.total).toBeCloseTo(4.5, 1);   // 3,5 del t1 compartido + 1 del t3, que es sólo de AB
    expect(cd.productos.map((p) => p.producto)).toEqual(['Poliqueto', 'Calamar']);   // CD no está en el t3: sin krill
    const T = libroAl('2026-01-31').tanques.get(ubicKey('Sala 1', 1));
    const cdT = T.composicion.filter((c) => c.lote === 'CD').reduce((a, c) => a + c.machos + c.hembras, 0);
    expect(cd.total).toBe(r2(3.5 * (cdT / (T.machos + T.hembras))));
  });
  it('🔴 los descartes del día del lote: restando el libro; entre los dos lotes del tanque suman el de la hoja', () => {
    expect(L('AB').descartesDia.hembras + L('CD').descartesDia.hembras).toBe(1);   // el ♀ del 31/01, no los 2 del 30/01
    expect(L('AB').descartesDia.machos + L('CD').descartesDia.machos).toBe(0);
    // y con ♂ descartados ANTES (3 el 30/01) y el último día (1 el 31/01): del día, sólo el del 31; acumulados, los 4.
    const lotes = resumenMaduracion(CON_DIA_DESCARTES(), { hoy: '2026-02-01' }).lotes;
    const suma = (k, s) => lotes.reduce((a, l) => a + l[k][s], 0);
    expect(suma('descartesDia', 'machos')).toBe(1);
    expect(suma('descartes', 'machos')).toBe(4);
  });
  it('🔴 la biomasa del lote = vivos × su último peso, en kg; sin peso, vacía', () => {
    const ab = L('AB');
    expect(ab.biomasa.machos).toBe(r2((ab.machos * ab.pesoMachos.valor) / 1000));
    expect(ab.biomasa.hembras).toBe(r2((ab.hembras * ab.pesoHembras.valor) / 1000));
    expect(ab.biomasa.total).toBe(r2(ab.biomasa.machos + ab.biomasa.hembras));
    const sinPeso = resumenMaduracion({ ...FUENTES(), tanques: [] }, { hoy: '2026-02-01' }).lotes[0];
    expect(sinPeso.biomasa).toEqual({ machos: '', hembras: '', total: '' });
  });
  it('🔴 desoves por 100 ♀ del último día con desoves = Σ desoves ÷ hembras del libro al cierre × 100 (la regla del MCP)', () => {
    const h = libroAl('2026-01-25').lotes.get('AB').hembras;
    expect(L('AB').desovesDia).toEqual({ fecha: '2026-01-25', desoves: 4, hembras: h, por100: r2((4 / h) * 100) });
    expect(L('CD').desovesDia).toEqual({ fecha: '', desoves: 0, hembras: 0, por100: '' });
  });
});

/* ── PARIDAD con el monolito ── */
describe('Resumen · el monolito y el módulo dan lo mismo', () => {
  const src = readFileSync(new URL('../../../../public/registros/engine.js', import.meta.url), 'utf8').split('\r\n').join('\n');
  const bloque = (desde, hasta) => {
    const i = src.indexOf(desde);
    const j = src.indexOf(hasta, i);
    if (i < 0 || j < 0) throw new Error('Ancla no encontrada: ' + desde.slice(0, 40));
    return src.slice(i, j + hasta.length);
  };
  const ctx = { String, Number, Object, Array, JSON, Math, Date, parseInt, parseFloat, isFinite };
  ctx.globalThis = ctx;
  createContext(ctx);
  /* ⚠ LOS CATÁLOGOS SE EXTRAEN DEL MONOLITO, no se pasan por `ctx`: las toneladas, las ÁREAS (D16) y los
     tanques de cada sala. La carga por tanque sale de ellos: si uno se pasara desde el módulo, el monolito
     podría llevar OTRAS cifras y esta prueba seguiría en verde sobre las del módulo.
     Tarea 7 (ronda 6, 2026-10-24) · la carga usa los pesos de referencia de la ración: su función del monolito
     (madAlimPesosDeReferencia) y sus ayudantes también se extraen de él, por lo mismo. */
  new Script(bloque('const MAD_SALA_TONELADAS = {', '"Sala 5":  Array.from({length:5},(_,i)=>i+7)\n};') + '\n'
    + bloque('const MAD_CUARENTENA_DIAS = 15;', '  return lotes.sort().join("+");\n}') + '\n'
    + bloque('function _madAlimTxt(v){', 'const n=Number(t); return (Number.isFinite(n) && n>=0) ? n : ""; }') + '\n'
    + bloque('function madAlimPesosDeReferencia(fuentes, libro){', '  });\n  return out;\n}') + '\n'
    + bloque('const MAD_RES_TEMPS = [', 'rasAlcalinidad:{ dia:_madResDe(alc.dia, "RAS") || { valor:"", fecha:"" }, noche:_madResDe(alc.noche, "RAS") || { valor:"", fecha:"" } } };\n}')
    + '\n;globalThis.__api = { madResumenMaduracion, madResEstadisticaDia, madResDiasEntre, MAD_RES_TEMPS, MAD_RES_OXIGENOS, madAreaTanqueM2, _madResRasTxt };').runInContext(ctx);
  const api = ctx.__api;

  it('las mismas lecturas de la sala y las mismas piezas', () => {
    expect([api.MAD_RES_TEMPS, api.MAD_RES_OXIGENOS]).toEqual([RESUMEN_TEMPS, RESUMEN_OXIGENOS]);
    for (const v of [[28, '28.5', 29, '', null], [30], [], ['x'], [-1, 1], [0, 0]]) expect(api.madResEstadisticaDia(v)).toEqual(estadisticaDia(v));
    expect(api.madResDiasEntre('2026-01-10', '2026-02-01')).toBe(22);
    // 2026-09-19 · el RAS: el mismo texto para lo que devuelve ?p=rows y para lo que ya era texto.
    for (const v of [1, '1', 0.15, '0.7', 0, 0.155, 'No', 'SI', '', null, undefined, '100%', 15, 1.5, ' 1 ']) {
      expect(api._madResRasTxt(v), JSON.stringify(v)).toBe(rasComoTexto(v));
    }
  });

  it('🔴 D16 · la misma ÁREA para cada tanque de cada sala, también lo que no está en la tabla', () => {
    const salas = ['Sala 1', 'Sala 2', 'Sala 3', 'Sala 4', 'Sala 5', 'Sala 9', ' Sala 5 ', '', null];
    const tanques = [0, 1, 6, 7, 8, 9, 10, 11, 12, 15, 16, 22, 27, 99, '9', '', null];
    for (const s of salas) for (const t of tanques) expect(api.madAreaTanqueM2(s, t), JSON.stringify([s, t])).toBe(areaTanqueM2(s, t));
  });

  it('🔴 el mismo resumen, cifra a cifra, en el caso completo y en variantes', () => {
    const variantes = [FUENTES(), Object.assign(FUENTES(), { cierres: [{ Fecha: '2026-01-31', Lote: 'CD', Tipo: 'Total', Machos: 10, Hembras: 18, Sala: '' }] }),
      Object.assign(FUENTES(), { sala: [], desoves: [], tratamientos: [] }), {}, Object.assign(FUENTES(), { sala: FUENTES().sala.concat(SALA_PARCIAL()) }), TANQUE_REUTILIZADO(), CARGA_LIMITES(),
      ALCALINIDAD_TURNOS(), N2_SIN_HUEVOS(), CON_ALIMENTACION(), CON_DIA(), CON_DIA_DESCARTES(),   // punto 2 (2026-10-13)
      // 2026-09-19 · el RAS como lo devuelve ?p=rows: fracciones (el 100% es 1) y un número que no es fracción.
      Object.assign(FUENTES(), { sala: FUENTES().sala.map((r, i) => ({ ...r, RAS: [0.7, 1, 1.5, 'No'][i] })) })];
    for (const f of variantes) {
      for (const hoy of ['2026-02-01', '2026-01-25']) expect(api.madResumenMaduracion(f, { hoy })).toEqual(resumenMaduracion(f, { hoy }));
    }
  });
});
