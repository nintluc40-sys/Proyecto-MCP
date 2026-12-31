/* ============================================================
   MADURACIÓN · OPERATIVO — lo que enseña el tablero (F1)

   Qué se exige, y con fixtures que distinguen lo correcto de lo equivocado:
   · El período termina en la foto; «Todo» empieza en la primera fecha registrada (Broodstock por su corte).
   · El tanque sólo con su sala: la Sala 1 y la Sala 4 tienen las dos un tanque 1.
   · El lote y el código casan por su forma canónica («qa» es el lote QA).
   · El estado de un lote es el de ESA sala: QA produce en la Sala 1 y está en cuarentena en la Sala 2.
   · La mortalidad es la del ⚖️ Saldo: muertos ÷ en riesgo (vivos de la víspera + los que ingresaron), y por sala
     sólo se cuentan las muertes registradas; los descartes no son muertes.
   · La fertilidad y los nauplios por hembra, sólo sobre los desoves con su N2 / su N5.
   · La T° y el O₂ de una sala salen del último registro que TRAE cada variable, el mismo que usa el Saldo.
   Datos FICTICIOS.
   ============================================================ */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  PERIODOS, PERIODO_INICIAL, primeraFecha, periodoDe, normalizarFiltro, hayFiltro, posicionEnFiltro,
  kpiVivos, kpiLotes, kpiSalas, kpiOcupacion, kpiMortalidad, kpiReproduccion,
  mapaDePlanta, MODOS_MAPA, ESTADO_VACIO, ESTADO_SIN, alertas, TIPOS_AVISO, ultimosRegistros, ETIQUETA_HOJA, ESPERA_DIAS,
  AVISO_CUARENTENA_DIAS, cuarentenasDeLotes, curvaDeCuarentena, primerIngresoDeLotes, conIngresoDelLote,
  lecturasDelUltimoRegistro, evaluarLecturas, tarjetasDeSalas, detalleDeSala, ambienteDelDia, minPromMax,
  indiceDeFiltro, cicloDelLote, etiquetasDeFiltro, DIMENSIONES_FILTRO, kpiBiomasa,
} from './operativo.tablero.js';
import { modeloOperativo, serieDiaria, diasDeTanque, SALAS_VISIBLES } from './operativo.data.js';
import { graficoMortalidad } from './operativo.kpis.js';   // A26 · la mortalidad del gráfico, con la regla de la tarjeta
import { MAD_OP_HOJAS, MAD_OP_ORIGEN } from './operativo.fuentes.js';
import { sumarDias } from '../registros/lib/mad-libro.js';
import { RESUMEN_TEMPS, RESUMEN_OXIGENOS } from '../registros/lib/mad-resumen.js';
import { MAD_TANQUES_POR_SALA, areaTanqueM2 } from '../registros/lib/ficha-maduracion-ingreso.schema.js';
import { UMBRALES } from './operativo.umbrales.js';

/* Filas como llegan al store (origen «Maduracion», con la firma de su hoja). */
const O = MAD_OP_ORIGEN;
const ING = (fecha, lote, sala, tanque, machos, hembras, cg = 'CA') => ({ _SheetOrigin: O, 'Camaronera origen': 'X', Fecha: fecha,
  Lote: lote, 'Código genético': cg, Sala: sala, Tanque: tanque, Machos: machos, Hembras: hembras });
const TQ = (fecha, sala, tanque, extra) => ({ _SheetOrigin: O, 'Machos muertos': '', Fecha: fecha, Sala: sala, Tanque: tanque, ...extra });
const SALA = (fecha, sala, extra) => ({ _SheetOrigin: O, 'Temperatura 2:00': '', Fecha: fecha, Sala: sala, ...extra });
const TRAT = (fecha, sala, tipo) => ({ _SheetOrigin: O, 'Productos RAS': '', Fecha: fecha, Sala: sala, Tipo: tipo });
const INF = (fecha, extra) => ({ _SheetOrigin: O, 'Tipo de tanque': '', Fecha: fecha, ...extra });
const FIN = (fecha, extra) => ({ _SheetOrigin: O, 'Metabisulfito (kg)': '', Fecha: fecha, ...extra });
const todas = (v) => Object.fromEntries(RESUMEN_TEMPS.map((c) => [c, v]));
const oxs = (v) => Object.fromEntries(RESUMEN_OXIGENOS.map((c) => [c, v]));

const FOTO = '2026-09-19';
/* La planta de las pruebas, al cierre del 19/09:
   · Sala 1 tanque 1: QA (10♂ 20♀, CA) y QC (2♂ 2♀, CB), los dos en producción desde agosto.
   · Sala 2 tanque 16: QD (3♂ 3♀, CB) en producción y QA (5♂ 5♀, CB), que entró el 11/09: en cuarentena EN ESA SALA.
   · Sala 4 tanque 1 —el mismo número que el de la Sala 1—: QB (8♂ 8♀, CA), que entró el 12/09. */
const PLANTA = [
  ING('2026-08-01', 'QA', 'Sala 1', 1, 10, 20, 'CA'),
  ING('2026-08-01', 'QC', 'Sala 1', 1, 2, 2, 'CB'),
  ING('2026-08-01', 'QD', 'Sala 2', 16, 3, 3, 'CB'),
  ING('2026-09-11', 'QA', 'Sala 2', 16, 5, 5, 'CB'),
  ING('2026-09-12', 'QB', 'Sala 4', 1, 8, 8, 'CA'),
  SALA('2026-09-18', 'Sala 1', { Estado: 'Producción', 'Temperatura 2:00': 28, 'Temperatura 4:00': 29, 'Temperatura 6:00': 27.9,
    'Temperatura 8:00': 29.1, 'Oxígeno 06:00': 3.9, 'Oxígeno 12:00': 4, RAS: 1, Toneladas: 5.5 }),
  SALA('2026-09-19', 'Sala 1', { 'Oxígeno 18:00': 4.5 }),                       // sólo O₂: no borra la T° del 18
  SALA('2026-09-05', 'Sala 1', { 'Temperatura 2:00': 20 }),                     // fuera de un período de 7 días
  SALA('2026-09-19', 'Sala 2', { Estado: 'Mixto', ...todas(28.5), ...oxs(5) }),
  SALA('2026-09-19', 'Sala 4', { 'Temperatura 2:00': 30 }),
  INF('2026-09-18', { 'Área': 'Sala 1', 'Alcalinidad día': 95, 'Alcalinidad noche': 120 }),
  TRAT('2026-09-12', 'Sala 1', 'Desinfección'),
  TRAT('2026-09-17', 'Sala 1', 'Preventivo'),                                   // un preventivo no es una desinfección
  TQ('2026-09-16', 'Sala 5', 9, { 'Machos muertos': 1 }),                       // bajas que ningún ingreso explica
  FIN('2026-09-01', { Tipo: 'Parcial' }),                                        // un cierre sin lote
];
const M = modeloOperativo(PLANTA, { hoy: FOTO, fecha: FOTO });
/* F2.3 · el filtro ganó cuatro dimensiones; vacías, son la ausencia de filtro. */
const SIN_DIM = { estado: '', sexo: '', piscinas: [], camaroneras: [] };   // etapa C · la piscina y la camaronera, listas
const SIN = normalizarFiltro({});
const F = (o) => normalizarFiltro(o);

describe('Maduración · tablero · período y filtros', () => {
  it('el período termina en la foto: hoy, 7 d, 30 d (el de por defecto), el mes y una clave desconocida', () => {
    expect(PERIODOS.map((p) => p.clave)).toEqual(['hoy', '7d', '30d', 'mes', 'ciclo', 'todo', 'rango']);   // «Rango»: punto 5, 2026-10-03
    expect(PERIODO_INICIAL).toBe('30d');
    expect(periodoDe('hoy', FOTO, {})).toEqual({ clave: 'hoy', desde: FOTO, hasta: FOTO, dias: 1 });
    expect(periodoDe('7d', FOTO, {})).toEqual({ clave: '7d', desde: '2026-09-13', hasta: FOTO, dias: 7 });
    expect(periodoDe('30d', FOTO, {})).toEqual({ clave: '30d', desde: '2026-08-21', hasta: FOTO, dias: 30 });
    expect(periodoDe('mes', FOTO, {})).toEqual({ clave: 'mes', desde: '2026-09-01', hasta: FOTO, dias: 19 });
    expect(periodoDe('otra', FOTO, {})).toMatchObject({ clave: '30d', desde: '2026-08-21' });
  });

  // Punto 5 (2026-10-03, usuario) · el RANGO: desde la fecha elegida hasta la foto, que sigue siendo su «Hasta».
  it('«Rango»: del «Desde» a la foto; sin «Desde», el de por defecto y lo dice; con uno posterior a la foto, un día y lo dice', () => {
    expect(periodoDe('rango', FOTO, {}, null, '2026-09-05')).toEqual({ clave: 'rango', desde: '2026-09-05', hasta: FOTO, dias: 15 });
    expect(periodoDe('rango', FOTO, {}, null, FOTO)).toEqual({ clave: 'rango', desde: FOTO, hasta: FOTO, dias: 1 });
    expect(periodoDe('rango', FOTO, {}, null, '')).toEqual({ clave: 'rango', desde: '2026-08-21', hasta: FOTO, dias: 30, rangoSinDesde: true });
    expect(periodoDe('rango', FOTO, {}, null, '2026-09-25')).toEqual({ clave: 'rango', desde: FOTO, hasta: FOTO, dias: 1, rangoInvertido: true });
    expect(periodoDe('rango', FOTO, {}, null, 'no es fecha')).toMatchObject({ rangoSinDesde: true });
  });

  it('«Todo» empieza en la primera fecha registrada hasta la foto (Broodstock por su corte, lo posterior no cuenta)', () => {
    const f = { ingresos: [{ Fecha: '2026-08-10' }, { Fecha: 'no es fecha' }], tanques: [{ Fecha: '2026-06-01' }],
      broodstock: [{ 'Fecha de corte': '2026-07-01' }], sala: [{ Fecha: '2026-09-25' }] };
    expect(primeraFecha({ ...f, tanques: [] }, FOTO)).toBe('2026-07-01');
    expect(periodoDe('todo', FOTO, { ...f, tanques: [] })).toMatchObject({ desde: '2026-07-01', hasta: FOTO });
    expect(primeraFecha(f, '2026-05-01')).toBe('');
    expect(periodoDe('todo', '2026-05-01', f)).toMatchObject({ desde: '2026-05-01', dias: 1 });
  });

  it('el filtro: el tanque sólo con su sala y como número; lote y código canónicos', () => {
    /* Punto 2 · etapa A (2026-10-13): el lote y el código son LISTAS (vacía = todos); llegan como un valor o como una lista.
       Etapa B (2026-10-14): la sala y el tanque, también; el tanque es el par «sala|n» y, sin SU sala marcada, se cae. */
    expect(normalizarFiltro({ tanque: 3 })).toEqual({ salas: [], tanques: [], lotes: [], codigos: [], ...SIN_DIM });
    expect(normalizarFiltro({ sala: 'Sala 4', tanque: '1', lote: ' qa ', codigo: 'c b' })).toEqual({ salas: ['Sala 4'], tanques: ['Sala 4|1'], lotes: ['QA'], codigos: ['CB'], ...SIN_DIM });
    expect(normalizarFiltro({ sala: ['Sala 1', 'Sala 4'], tanque: ['Sala 1|03', 'Sala 4|2', 'Sala 2|16', '5', 'Sala 1|x'] }))
      .toMatchObject({ salas: ['Sala 1', 'Sala 4'], tanques: ['Sala 1|3', 'Sala 4|2'] });   // sin su sala, suelto con varias o sin número: fuera
    expect(normalizarFiltro({ sala: 'Sala 1', tanque: 0 }).tanques, 'el tanque 0 cuenta').toEqual(['Sala 1|0']);
    expect(hayFiltro(SIN)).toBe(false);
    expect(hayFiltro(F({ codigo: 'x' }))).toBe(true);
    const p = { sala: 'Sala 1', tanque: 1, lote: 'QA', codigoGenetico: 'CA' };
    expect(posicionEnFiltro(p, F({ sala: 'Sala 1', tanque: 1 }))).toBe(true);
    expect(posicionEnFiltro({ ...p, sala: 'Sala 4' }, F({ sala: 'Sala 1', tanque: 1 }))).toBe(false);
    expect(posicionEnFiltro(p, F({ lote: 'qa', codigo: 'ca' }))).toBe(true);
    expect(posicionEnFiltro(p, F({ codigo: 'CB' }))).toBe(false);
    // El libro guarda el lote y el código TAL COMO se tecleó: también casan por su forma canónica.
    expect(posicionEnFiltro({ ...p, lote: 'qa ', codigoGenetico: 'c a' }, F({ lote: 'QA', codigo: 'CA' }))).toBe(true);
  });
});

describe('Maduración · tablero · los indicadores de la portada', () => {
  it('vivos por sexo y H:M, con cada filtro; el tanque 1 de la Sala 1 no es el de la Sala 4', () => {
    // H:M con el rango del LABORATORIO (0,72–1,22; 2026-10-22 noche, usuario): 1,36 —dentro del publicado, 1–2— es «alto»
    expect(kpiVivos(M.libro, SIN)).toEqual({ machos: 28, hembras: 38, total: 66, hm: 1.36, hmEstado: 'alto' });
    expect(kpiVivos(M.libro, F({ sala: 'Sala 1', tanque: 1 }))).toMatchObject({ machos: 12, hembras: 22 });
    expect(kpiVivos(M.libro, F({ lote: 'qa' }))).toMatchObject({ machos: 15, hembras: 25 });
    expect(kpiVivos(M.libro, F({ codigo: 'cb' }))).toMatchObject({ machos: 10, hembras: 10, hm: 1, hmEstado: 'ok' });
  });

  it('lotes por estado: el de cada sala donde están los animales, y Mixto si sus salas no coinciden', () => {
    expect(kpiLotes(M.libro, SIN)).toMatchObject({ total: 4, produccion: 2, cuarentena: 1, mixto: 1, otros: 0 });
    expect(kpiLotes(M.libro, SIN).lotes).toEqual([
      { lote: 'QA', estado: 'Mixto' }, { lote: 'QB', estado: 'Cuarentena' }, { lote: 'QC', estado: 'Producción' }, { lote: 'QD', estado: 'Producción' }]);
    // En la Sala 2, QA está en cuarentena (su reloj de ESA sala), no «Mixto».
    expect(kpiLotes(M.libro, F({ sala: 'Sala 2' }))).toMatchObject({ total: 2, produccion: 1, cuarentena: 1, mixto: 0 });
    // Los animales CA de QA están sólo en la Sala 1: en producción.
    expect(kpiLotes(M.libro, F({ codigo: 'CA' }))).toMatchObject({ total: 2, produccion: 1, cuarentena: 1, mixto: 0 });
  });

  it('salas: la hoja difiere del libro en una; las que no tienen uno de los dos no se comparan', () => {
    expect(kpiSalas(M.salas, SIN)).toEqual({ total: 5, difieren: 1, coinciden: 1, sinRegistro: 3, sinPropuesta: 2 });
    expect(kpiSalas(M.salas, F({ sala: 'Sala 2' }))).toEqual({ total: 1, difieren: 0, coinciden: 1, sinRegistro: 0, sinPropuesta: 0 });
  });

  it('ocupación: de los 38 tanques físicos; por sala; un tanque; los tanques de un código (sala + tanque)', () => {
    expect(kpiOcupacion(M.salas, M.libro, SIN)).toEqual({ modo: 'salas', ocupados: 3, total: 38, pct: 7.89 });
    expect(kpiOcupacion(M.salas, M.libro, F({ sala: 'Sala 1' }))).toEqual({ modo: 'salas', ocupados: 1, total: 15, pct: 6.67 });
    expect(kpiOcupacion(M.salas, M.libro, F({ sala: 'Sala 1', tanque: 2 }))).toEqual({ modo: 'tanque', ocupados: 0, total: 1, pct: 0 });
    expect(kpiOcupacion(M.salas, M.libro, F({ sala: 'Sala 1', tanque: 1 }))).toMatchObject({ ocupados: 1, pct: 100 });
    expect(kpiOcupacion(M.salas, M.libro, F({ codigo: 'CA' }))).toEqual({ modo: 'filtro', ocupados: 2, total: 38, pct: 5.26 });
  });
});

describe('Maduración · tablero · la mortalidad (regla del ⚖️ Saldo)', () => {
  /* QA entra el 01/09 con 50♂ 50♀ y recibe 10♂ 10♀ el 15/09; QB entra el MISMO día de la foto, tecleado «qb» (el
     libro lo guarda así). El 18/09 hay 4 machos descartados: son bajas, pero no muertes. El 13/09 —el primer día del
     período de 7 días— muere una hembra. */
  const FILAS = [
    ING('2026-09-01', 'QA', 'Sala 1', 1, 50, 50),
    TQ('2026-09-10', 'Sala 1', 1, { 'Machos muertos': 5, 'Hembras muertas': 5 }),
    TQ('2026-09-13', 'Sala 1', 1, { 'Hembras muertas': 1 }),
    ING('2026-09-15', 'QA', 'Sala 1', 2, 10, 10),
    TQ('2026-09-18', 'Sala 1', 1, { 'Machos muertos': 2, 'Hembras muertas': 3, 'Machos muertos por descarte de selección': 4 }),
    ING('2026-09-19', 'qb', 'Sala 4', 1, 20, 20),
    TQ('2026-09-19', 'Sala 4', 1, { 'Hembras muertas': 2 }),
    TQ('2026-09-19', 'Sala 1', 1, { 'Machos muertos': 1 }),
    INF('2026-09-19', { Lote: 'QA', 'Tipo de tanque': 'Desove', 'Hembras que entran': 10, 'Hembras muertas': 1 }),
  ];
  const m = modeloOperativo(FILAS, { hoy: FOTO, fecha: FOTO });
  const p = periodoDe('7d', FOTO, m.fuentes);
  const serie = serieDiaria(m.fuentes, sumarDias(p.desde, -1), p.hasta);
  const partes = diasDeTanque(m.fuentes.tanques);

  it('del día: muertos ÷ (vivos de la víspera + los que ingresaron ese día), sumando los lotes', () => {
    // QA: 2 muertos de 100 vivos; QB: 2 de los 40 que entraron hoy. La mortalidad en desove cuenta (es del lote).
    expect(kpiMortalidad(serie, p, SIN, partes)).toMatchObject({ modo: 'tasa', dia: { muertos: 4, riesgo: 140, pct: 2.86 } });
  });

  it('del período: desde la VÍSPERA de su primer día; los descartes no son muertes', () => {
    // QA: 8 muertos sobre 90 vivos el 12/09 + 20 ingresados; QB: 2 sobre 40.
    expect(kpiMortalidad(serie, p, SIN, partes).periodo).toEqual({ muertos: 10, riesgo: 150, pct: 6.67 });
  });

  it('con lote, la del lote (canónico); con código, no aplica; sin la víspera en la serie, no se inventa', () => {
    expect(kpiMortalidad(serie, p, F({ lote: 'qb' }), partes)).toMatchObject({ dia: { muertos: 2, riesgo: 40, pct: 5 }, periodo: { pct: 5 } });
    expect(kpiMortalidad(serie, p, F({ codigo: 'CA' }), partes)).toEqual({ modo: 'no-aplica', ignora: [] });
    expect(kpiMortalidad(serieDiaria(m.fuentes, p.desde, p.hasta), p, SIN, partes)).toEqual({ modo: 'sin-serie', ignora: [] });
  });

  it('con sala o tanque, las muertes REGISTRADAS en la hoja Tanques, sin descartes ni mortalidad en desove', () => {
    expect(kpiMortalidad(serie, p, F({ sala: 'Sala 1' }), partes)).toEqual({ modo: 'registradas', dia: { muertos: 1 }, periodo: { muertos: 7 }, ignora: [] });
    expect(kpiMortalidad(serie, p, F({ sala: 'Sala 4', tanque: 1 }), partes)).toEqual({ modo: 'registradas', dia: { muertos: 2 }, periodo: { muertos: 2 }, ignora: [] });
    expect(kpiMortalidad(serie, p, F({ sala: 'Sala 1', tanque: 2 }), partes)).toEqual({ modo: 'registradas', dia: { muertos: 0 }, periodo: { muertos: 0 }, ignora: [] });
  });

  /* A26 (2026-11-06, usuario: «Aplicar los que se puedan»; el sexo sigue la D2 del 18-10) · la tasa es por lote: la piscina
     y la camaronera se aplican por el ORIGEN de cada lote; el estado no cabe y se DICE (`ignora`); el sexo no se aplica y lo
     dice su propia nota del gráfico, no `ignora`. Antes, con «Piscina 901», la tarjeta daba la tasa de toda la planta. */
  describe('A26 · con piscina, camaronera, estado o sexo', () => {
    const ORI = (fecha, lote, sala, tanque, n, piscina, camaronera) => ({ ...ING(fecha, lote, sala, tanque, n, n),
      'Piscina Broodstock': piscina, 'Camaronera origen': camaronera });
    const FILAS2 = [
      ORI('2026-09-01', 'PA', 'Sala 1', 1, 50, '901', 'X'),
      ORI('2026-09-01', 'PB', 'Sala 2', 1, 50, '902', 'Y'),
      TQ('2026-09-19', 'Sala 1', 1, { 'Hembras muertas': 1 }),
      TQ('2026-09-19', 'Sala 2', 1, { 'Hembras muertas': 4 }),
    ];
    const m2 = modeloOperativo(FILAS2, { hoy: FOTO, fecha: FOTO });
    const serie2 = serieDiaria(m2.fuentes, sumarDias(p.desde, -1), p.hasta);
    const partes2 = diasDeTanque(m2.fuentes.tanques);
    const Fi = (o) => normalizarFiltro(o, indiceDeFiltro(m2));

    it('la piscina y la camaronera, por el origen del lote: cada una da la tasa de SU lote', () => {
      expect(kpiMortalidad(serie2, p, Fi({}), partes2).dia).toEqual({ muertos: 5, riesgo: 200, pct: 2.5 });
      expect(kpiMortalidad(serie2, p, Fi({ piscina: '901' }), partes2)).toMatchObject({ modo: 'tasa', dia: { muertos: 1, riesgo: 100, pct: 1 }, ignora: [] });
      expect(kpiMortalidad(serie2, p, Fi({ camaronera: 'Y' }), partes2)).toMatchObject({ dia: { muertos: 4, riesgo: 100, pct: 4 } });
      expect(kpiMortalidad(serie2, p, Fi({ piscina: '999' }), partes2).dia).toEqual({ muertos: 0, riesgo: 0, pct: '' });
    });

    it('el estado no se aplica y se dice; el sexo, tampoco, pero lo dice la nota de la D2 (no va en `ignora`)', () => {
      const conEstado = kpiMortalidad(serie2, p, Fi({ estado: 'Producción' }), partes2);
      expect(conEstado.ignora).toEqual(['estado']);
      expect(conEstado.dia).toEqual({ muertos: 5, riesgo: 200, pct: 2.5 });
      const conSexo = kpiMortalidad(serie2, p, Fi({ sexo: 'hembras' }), partes2);
      expect(conSexo.ignora).toEqual([]);
      expect(conSexo.dia).toEqual({ muertos: 5, riesgo: 200, pct: 2.5 });   // los dos sexos (D2)
    });

    it('con sala: las registradas, y lo que no se aplica a un parte (lote, piscina…) se dice', () => {
      expect(kpiMortalidad(serie2, p, Fi({ sala: 'Sala 1', piscina: '902' }), partes2)).toEqual({ modo: 'registradas', dia: { muertos: 1 }, periodo: { muertos: 1 }, ignora: ['piscina'] });
      expect(kpiMortalidad(serie2, p, Fi({ sala: 'Sala 1', lote: 'PA', sexo: 'machos' }), partes2).ignora).toEqual(['lote']);
    });

    it('el gráfico aplica la misma regla que la tarjeta, y lo dice igual', () => {
      const g = graficoMortalidad(serie2, p, Fi({ piscina: '901' }), partes2);
      expect(g.series[0].datos.at(-1)).toBe(1);
      expect(g.resumen).toMatchObject({ hembras: 1, machos: 0, total: 1 });
      expect(graficoMortalidad(serie2, p, Fi({ estado: 'Producción' }), partes2).ignora).toEqual(['estado']);
      expect(graficoMortalidad(serie2, p, Fi({ sala: 'Sala 1', camaronera: 'X' }), partes2).ignora).toEqual(['camaronera']);
    });
  });
});

describe('Maduración · tablero · la reproducción del período', () => {
  const D = (fecha, lote, cg, desoves, huevos, n2, n5, noViables = 0) => ({ Fecha: fecha, Lote: lote, 'Código genético': cg, Desoves: desoves,
    'Total de huevos': huevos, N2: n2, N5: n5, 'Hembras no viables': noViables });
  const DESOVES = [
    D('2026-09-10', 'QA', 'CA', 2, 400000, 300000, 250000),          // antes del período
    D('2026-09-14', 'qa', 'ca', 3, 600000, 480000, '', 1),           // N5 pendiente
    D('2026-09-18', 'QA', 'CB', 1, 200000, '', 150000),              // N2 pendiente
    D('2026-09-19', 'QB', 'CA', 4, 800000, 640000, 700000),
    D('2026-09-20', 'QA', 'CA', 9, 900000, 900000, 900000),          // después de la foto
  ];
  const p = periodoDe('7d', FOTO, {});

  it('fertilidad sobre los huevos de los desoves CON N2, y nauplios por hembra sobre los desoves CON N5', () => {
    expect(kpiReproduccion(DESOVES, p, SIN)).toEqual({ desoves: 8, huevos: 1600000, noViables: 1, n2: 1120000, n5: 850000,
      fertilidad: 80, naupliosPorHembra: 170000, ignora: [], mix: [] });
  });

  /* 3 (2026-10-01, usuario: «la tasa de fertilidad sale 2134,82 %») · 60 de las 72 filas reales traen N2 sin «Total de
     huevos»: su N2 entraba arriba y sus huevos (ninguno) abajo. La fertilidad, sólo de los desoves con N2 Y huevos. */
  it('🔴 3 · un desove con N2 pero SIN huevos contados no entra en la fertilidad (su N2 sí en el total)', () => {
    const conN2SinHuevos = [...DESOVES, D('2026-09-16', 'QB', 'CA', 5, '', 700000, '')];
    // Antes: (1 120 000 + 700 000) ÷ 1 400 000 = 130 %. Ahora, como sin esa fila: 1 120 000 ÷ 1 400 000 = 80 %.
    expect(kpiReproduccion(conN2SinHuevos, p, SIN)).toMatchObject({ n2: 1820000, fertilidad: 80 });
  });

  it('con lote y código canónicos; la sala no se aplica a un desove y se dice', () => {
    expect(kpiReproduccion(DESOVES, p, F({ lote: 'QA' }))).toMatchObject({ desoves: 4, fertilidad: 80, naupliosPorHembra: 150000 });
    expect(kpiReproduccion(DESOVES, p, F({ lote: 'QA', codigo: 'CA' }))).toMatchObject({ desoves: 3 });
    expect(kpiReproduccion(DESOVES, p, F({ sala: 'Sala 1' }))).toMatchObject({ desoves: 8, ignora: ['sala'] });
    // Bloque 4, tarea 3 (2026-10-23, usuario) · con un tanque, también el tanque (antes sólo decía la sala).
    expect(kpiReproduccion(DESOVES, p, F({ sala: 'Sala 1', tanque: 1 }))).toMatchObject({ desoves: 8, ignora: ['sala', 'tanque'] });
  });
});

describe('Maduración · tablero · el mapa de planta', () => {
  const mapa = mapaDePlanta(M.libro, SIN);
  const celda = (sala, t, mp = mapa) => mp.salas.find((s) => s.sala === sala).tanques.find((x) => x.tanque === t);

  it('las cinco salas con sus tanques FÍSICOS, en su orden (38)', () => {
    expect(mapa.salas.map((s) => s.sala)).toEqual(SALAS_VISIBLES);
    for (const s of mapa.salas) expect(s.tanques.map((t) => t.tanque)).toEqual(MAD_TANQUES_POR_SALA[s.sala]);
    expect(mapa.salas.reduce((a, s) => a + s.tanques.length, 0)).toBe(38);
    // 0f · 3 (2026-09-25): a Estado, Vivos y Densidad se suman los ocho colores que aprobó el usuario, en tres grupos.
    expect(MODOS_MAPA.map((x) => x.clave)).toEqual(['estado', 'lote', 'codigo', 'dias', 'vivos', 'densidad', 'hm', 'carga', 'mortalidad', 'copulas', 'parte']);
    expect([...new Set(MODOS_MAPA.map((x) => x.grupo))]).toEqual(['lote', 'tanque', 'partes']);
  });

  it('el estado de un tanque es el de sus lotes EN ESA SALA; Mixto si no coinciden; vacío sin animales', () => {
    expect(celda('Sala 1', 1)).toMatchObject({ estado: 'Producción', machos: 12, hembras: 22, vivos: 34, densidad: 2.59, densidadEstado: 'bajo' });
    expect(celda('Sala 1', 1).lotes).toEqual([
      { lote: 'QA', estado: 'Producción', codigos: ['CA'], machos: 10, hembras: 20 }, { lote: 'QC', estado: 'Producción', codigos: ['CB'], machos: 2, hembras: 2 }]);
    expect(celda('Sala 2', 16)).toMatchObject({ estado: 'Mixto', vivos: 16, densidad: 0.32 });
    expect(celda('Sala 4', 1)).toMatchObject({ estado: 'Cuarentena', vivos: 16 });
    expect(celda('Sala 1', 2)).toMatchObject({ estado: ESTADO_VACIO, vivos: 0, densidad: '', densidadEstado: '' });
    expect(mapa.porEstado).toEqual({ Producción: 1, Mixto: 1, Cuarentena: 1, [ESTADO_VACIO]: 35 });
    expect(mapa.porDensidad).toEqual({ ok: 0, bajo: 3, alto: 0, sinDato: 0 });
    expect(mapa.maxVivos).toBe(34);
  });

  it('el filtro no quita tanques: marca los que casan (el tanque 1 de la Sala 4 no es el de la Sala 1)', () => {
    const conQA = mapaDePlanta(M.libro, F({ lote: 'qa' }));
    expect(conQA.salas.flatMap((s) => s.tanques.filter((t) => t.enFiltro).map((t) => t.sala + '·' + t.tanque))).toEqual(['Sala 1·1', 'Sala 2·16']);
    const t41 = mapaDePlanta(M.libro, F({ sala: 'Sala 4', tanque: 1 }));
    expect(t41.salas.flatMap((s) => s.tanques.filter((t) => t.enFiltro).map((t) => t.sala + '·' + t.tanque))).toEqual(['Sala 4·1']);
    expect(celda('Sala 1', 1, t41).enFiltro).toBe(false);
    expect(mapa.salas.every((s) => s.tanques.every((t) => t.enFiltro))).toBe(true);
  });

  /* A26 (2026-11-06, usuario) · el mapa resalta con la MISMA regla que las cifras (`posicionEnFiltro`). Antes sólo miraba
     lote y código: con una piscina, una camaronera, un estado o un sexo elegidos, resaltaba también lo que no casaba. */
  it('🔴 A26 · resalta con piscina, camaronera, sexo y estado como las cifras; un tanque vacío no casa con ellos', () => {
    const ORI = (fecha, lote, sala, tanque, machos, hembras, piscina, camaronera) => ({ ...ING(fecha, lote, sala, tanque, machos, hembras),
      'Piscina Broodstock': piscina, 'Camaronera origen': camaronera });
    const mR = modeloOperativo([
      ORI('2026-09-01', 'PA', 'Sala 1', 1, 10, 10, '901', 'X'),
      ORI('2026-09-01', 'PB', 'Sala 2', 16, 10, 0, '902', 'Y'),   // sólo machos
    ], { hoy: FOTO, fecha: FOTO });
    const Fi = (o) => normalizarFiltro(o, indiceDeFiltro(mR));
    const resaltados = (o) => mapaDePlanta(mR.libro, Fi(o)).salas.flatMap((s) => s.tanques.filter((t) => t.enFiltro).map((t) => t.sala + '·' + t.tanque));
    expect(resaltados({ piscina: '901' })).toEqual(['Sala 1·1']);
    expect(resaltados({ camaronera: 'Y' })).toEqual(['Sala 2·16']);
    expect(resaltados({ sexo: 'hembras' })).toEqual(['Sala 1·1']);
    expect(resaltados({ piscina: '999' })).toEqual([]);
    // cuadra con las cifras: los vivos de lo resaltado son los del KPI
    expect(kpiVivos(mR.libro, Fi({ piscina: '901' })).total).toBe(20);
    // sólo la ubicación: los tanques vacíos de esa sala siguen resaltados, como siempre
    expect(resaltados({ sala: 'Sala 1' }).length).toBe(MAD_TANQUES_POR_SALA['Sala 1'].length);
    expect(resaltados({ sala: 'Sala 1', piscina: '901' })).toEqual(['Sala 1·1']);
  });

  it('un tanque ocupado fuera del catálogo se enseña (marcado); uno vacío, no; un lote sin fecha de ingreso, «Sin estado»', () => {
    const m2 = modeloOperativo([
      ING('2026-09-01', 'QF', 'Sala 3', 99, 1, 1),
      ING('2026-09-01', 'QG', 'Sala 3', 98, 1, 1),
      TQ('2026-09-02', 'Sala 3', 98, { 'Machos muertos': 1, 'Hembras muertas': 1 }),
      ING('', 'QH', 'Sala 5', 7, 1, 1),
    ], { hoy: FOTO, fecha: FOTO });
    const mp = mapaDePlanta(m2.libro, SIN);
    expect(mp.salas.find((s) => s.sala === 'Sala 3').tanques.map((t) => t.tanque)).toEqual([22, 23, 24, 25, 26, 27, 99]);
    expect(celda('Sala 3', 99, mp)).toMatchObject({ fueraDeCatalogo: true, vivos: 2 });
    expect(celda('Sala 3', 22, mp).fueraDeCatalogo).toBe(false);
    expect(celda('Sala 5', 7, mp).estado).toBe(ESTADO_SIN);
    // QG se quedó sin animales: no es un lote presente.
    expect(kpiLotes(m2.libro, SIN).lotes.map((l) => l.lote)).toEqual(['QF', 'QH']);
  });
});

describe('Maduración · tablero · alertas', () => {
  const p = periodoDe('7d', FOTO, M.fuentes);

  it('hoja ≠ libro, T° y O₂ fuera del umbral en el período (los extremos, dentro) y los avisos del libro', () => {
    const a = alertas(M, p, SIN);
    expect(a.estados).toEqual([{ sala: 'Sala 1', registrado: M.salas[0].registrado, propuesto: M.salas[0].propuesto }]);
    expect(a.temperatura.porSala).toEqual([{ sala: 'Sala 1', lecturas: 4, fuera: 2, pct: 50 }, { sala: 'Sala 4', lecturas: 1, fuera: 1, pct: 100 }]);
    expect(a.temperatura.umbral).toMatchObject({ min: 28, max: 29, origen: 'bibliografía' });
    expect(a.oxigeno.porSala).toEqual([{ sala: 'Sala 1', lecturas: 3, fuera: 1, pct: 33.33 }]);
    expect(a.avisos).toMatchObject({ aplica: true, total: 2, enPeriodo: 1 });
    expect(a.avisos.porTipo).toEqual([
      { tipo: 'cierre-incompleto', etiqueta: TIPOS_AVISO['cierre-incompleto'], n: 1 }, { tipo: 'sin-ingreso', etiqueta: TIPOS_AVISO['sin-ingreso'], n: 1 }]);
    expect(a.avisos.recientes.map((x) => [x.fecha, x.tipo])).toEqual([['2026-09-16', 'sin-ingreso'], ['2026-09-01', 'cierre-incompleto']]);
    expect(a.total).toBe(5);
  });

  it('con filtro, sólo lo de lo filtrado: un aviso que no dice su sala o su lote no se atribuye', () => {
    const s1 = alertas(M, p, F({ sala: 'Sala 1' }));
    expect(s1.temperatura.porSala.map((x) => x.sala)).toEqual(['Sala 1']);
    expect(s1.avisos.total).toBe(0);
    expect(alertas(M, p, F({ sala: 'Sala 5', tanque: 9 })).avisos.total).toBe(1);
    expect(alertas(M, p, F({ sala: 'Sala 5', tanque: 8 })).avisos.total).toBe(0);
    const qb = alertas(M, p, F({ lote: 'QB' }));
    expect(qb.temperatura.porSala.map((x) => x.sala)).toEqual(['Sala 4']);
    expect(qb.estados).toEqual([]);
    expect(qb.avisos.total).toBe(0);
    const ca = alertas(M, p, F({ codigo: 'CA' }));
    expect(ca.avisos).toMatchObject({ aplica: false, total: 0 });
    expect(ca.temperatura.porSala.map((x) => x.sala)).toEqual(['Sala 1', 'Sala 4']);
  });

  it('cada tipo de aviso que el libro sabe anotar tiene su rótulo', () => {
    const libro = readFileSync(new URL('../registros/lib/mad-libro.js', import.meta.url), 'utf8');
    const tipos = [...new Set([...libro.matchAll(/anota\(fecha, '([a-z-]+)'/g)].map((x) => x[1]))];
    expect(tipos.length).toBe(13);   // 0t·9: se fue «deficit-cierre» (un cierre ya no descuenta)
    expect(Object.keys(TIPOS_AVISO).sort()).toEqual(tipos.sort());
  });
});

describe('Maduración · tablero · últimos registros y fines de cuarentena', () => {
  it('cada hoja con su rótulo de ficha; sólo las DIARIAS se marcan atrasadas, y con más de un día', () => {
    expect(Object.keys(ETIQUETA_HOJA).sort()).toEqual(MAD_OP_HOJAS.map((h) => h.clave).sort());
    // las Zonas, diarias como la Sala (tarea 2 de la ronda 9, 2026-10-27, usuario: «diaria como Salas»)
    expect(ESPERA_DIAS).toEqual({ sala: 1, tanques: 1, zonas: 1, insumos: 1 });   // + 📦 Insumos (2026-12-05, usuario)
    const u = Object.fromEntries(ultimosRegistros([
      { clave: 'sala', hoja: 'Maduración Sala', filas: 3, ultima: '2026-09-17', dias: 2, futuras: 0 },
      { clave: 'tanques', hoja: 'Maduración Tanques', filas: 3, ultima: '2026-09-18', dias: 1, futuras: 0 },
      { clave: 'ingresos', hoja: 'Maduración Ingreso', filas: 3, ultima: '2026-08-01', dias: 49, futuras: 0 },
      { clave: 'alimentacion', hoja: 'Maduración Alimentación', filas: 0, ultima: '', dias: '', futuras: 0 },
      { clave: 'zonas', hoja: 'Maduración Zonas', filas: 2, ultima: '2026-09-17', dias: 2, futuras: 0 },
      { clave: 'insumos', hoja: 'Maduración Insumos', filas: 4, ultima: '2026-09-17', dias: 2, futuras: 0 },
    ]).map((x) => [x.clave, x]));
    expect(u.zonas).toMatchObject({ etiqueta: '🌡️ Zonas (en 🏠 Salas)', atrasada: true });
    expect(u.sala).toMatchObject({ etiqueta: '🏠 Salas', atrasada: true });
    expect(u.insumos).toMatchObject({ etiqueta: '📦 Insumos', atrasada: true });
    expect(u.tanques.atrasada).toBe(false);
    expect(u.ingresos.atrasada).toBe(false);
    expect(u.alimentacion.atrasada).toBe(false);
  });

  /* 0f · 4 · aquí vivían las pruebas de `finesDeCuarentena` (la lista «sale en 7 días»), retirada con la decisión del
     usuario. Su regla del día 7 DENTRO y el 8 fuera la prueba ahora `cuarentenasDeLotes` (su campo `aviso`: QA sale en
     7 días y avisa, QB en 8 y no); la del reloj de la SALA sigue aquí, sobre la función nueva. */
  it('una cópula la termina antes; y el reloj es el de la sala, no el del último ingreso del lote', () => {
    expect(AVISO_CUARENTENA_DIAS).toBe(7);
    const m2 = modeloOperativo([
      ING('2026-09-12', 'QB', 'Sala 4', 1, 8, 8), TQ('2026-09-15', 'Sala 4', 1, { 'Cópulas': 1 }),
      ING('2026-09-10', 'QH', 'Sala 3', 22, 4, 4), ING('2026-09-18', 'QH', 'Sala 5', 7, 4, 4),
    ], { hoy: FOTO, fecha: FOTO });
    const c = cuarentenasDeLotes(m2.libro, FOTO, periodoDe('30d', FOTO, m2.fuentes), SIN);
    // QH: cada sala con SU reloj (Sala 3 desde el 10/09; Sala 5 desde el 18/09, el último ingreso del lote).
    expect(c.filter((x) => !x.terminada).map((x) => [x.lote, x.sala, x.fin, x.enDias, x.aviso])).toEqual([
      ['QH', 'Sala 3', '2026-09-25', 6, true], ['QH', 'Sala 5', '2026-10-03', 14, false]]);
    // QB: su cópula del 15/09 la terminó antes de los 15 días.
    expect(c.filter((x) => x.terminada).map((x) => [x.lote, x.sala, x.fin, x.porCopula])).toEqual([['QB', 'Sala 4', '2026-09-15', true]]);
  });
});

/* 0f · 4 (2026-09-25, usuario) · LA CUARENTENA POR LOTE Y SALA en línea de tiempo: los pares que están EN cuarentena a la
   foto y los que la TERMINARON dentro del período; al pulsar uno, sus vivos ♀/♂ en esa sala y sus bajas por día. El reloj
   es el de la sala (su ingreso ahí; una cópula ahí la termina antes: la regla de `estadoDeLote`). */
describe('Maduración · tablero · la cuarentena por lote y sala (0f · 4)', () => {
  const P30 = periodoDe('30d', FOTO, M.fuentes);
  /* · QE · Sala 3: entró el 25/08 y la terminó a los 15 días (09/09), dentro del período; bajas el 28/08.
     · QF · Sala 5: entró el 01/09 y la terminó con una CÓPULA el 05/09.
     · QG · Sala 3: la terminó el 16/08, antes del período de 30 d (desde el 21/08): no sale.
     · QH · Sala 5: se CERRÓ el 10/09, antes de su fin (16/09): no terminó la cuarentena, no sale.
     · QI · Sala 1 y QJ · Sala 2: en cuarentena a la foto (salen el 27/09 y el 03/10). */
  const PC = [
    ING('2026-08-25', 'QE', 'Sala 3', 22, 10, 10), TQ('2026-08-28', 'Sala 3', 22, { 'Machos muertos': 2, 'Hembras muertas': 1 }),
    ING('2026-09-01', 'QF', 'Sala 5', 7, 6, 6), TQ('2026-09-05', 'Sala 5', 7, { 'Cópulas': 2 }),
    ING('2026-08-01', 'QG', 'Sala 3', 23, 4, 4),
    ING('2026-09-01', 'QH', 'Sala 5', 8, 4, 4), FIN('2026-09-10', { Lote: 'QH', Tipo: 'Total', Machos: 4, Hembras: 4 }),
    ING('2026-09-12', 'QI', 'Sala 1', 2, 8, 8), ING('2026-09-18', 'QJ', 'Sala 2', 17, 3, 3),
    // · QK · Sala 1: en cuarentena según su reloj, pero se murió ENTERA el 16/09: sin animales no hay cuarentena que seguir.
    ING('2026-09-15', 'QK', 'Sala 1', 3, 2, 2), TQ('2026-09-16', 'Sala 1', 3, { 'Machos muertos': 2, 'Hembras muertas': 2 }),
  ];
  const MC = modeloOperativo(PC, { hoy: FOTO, fecha: FOTO });
  const PC30 = periodoDe('30d', FOTO, MC.fuentes);

  it('🔴 los que están EN cuarentena: su día de 15, su paso a Producción y, si sale en ≤ 7 días, el aviso', () => {
    expect(cuarentenasDeLotes(M.libro, FOTO, P30, SIN)).toEqual([
      { lote: 'QA', sala: 'Sala 2', ingreso: '2026-09-11', fin: '2026-09-26', porCopula: false, terminada: false,
        dia: 9, total: 15, enDias: 7, aviso: true, machos: 5, hembras: 5, hasta: FOTO },
      { lote: 'QB', sala: 'Sala 4', ingreso: '2026-09-12', fin: '2026-09-27', porCopula: false, terminada: false,
        dia: 8, total: 15, enDias: 8, aviso: false, machos: 8, hembras: 8, hasta: FOTO },
    ]);
  });

  it('🔴 3 (2026-10-01, usuario) · el PRIMER ingreso de cada lote, de la hoja Ingreso (el libro guarda el más reciente)', () => {
    // QA entró en la Sala 1 el 01/08 y en la Sala 2 el 11/09: el libro dice 11/09 (un segundo ingreso reinicia la cuarentena).
    expect([...M.libro.lotes.values()].find((L) => L.lote === 'QA').ingreso, 'control: el libro guarda el último').toBe('2026-09-11');
    const p = primerIngresoDeLotes(M.fuentes);
    expect(p.get('QA')).toBe('2026-08-01');
    expect(p.get('QB')).toBe('2026-09-12');
    expect(primerIngresoDeLotes({}).size).toBe(0);
    // Y pegado a la lista de cuarentenas por la clave normalizada (el libro guarda el lote tal como se tecleó).
    const l = conIngresoDelLote([{ lote: ' qa ', sala: 'Sala 2' }, { lote: 'ZZ', sala: 'Sala 1' }], M.fuentes);
    expect(l.map((x) => x.ingresoLote)).toEqual(['2026-08-01', '']);
  });

  it('🔴 y los que la TERMINARON dentro del período (por sus 15 días o por una cópula); los de antes y los cerrados, no', () => {
    const c = cuarentenasDeLotes(MC.libro, FOTO, PC30, SIN);
    expect(c.map((x) => [x.lote, x.sala, x.terminada, x.fin])).toEqual([
      ['QI', 'Sala 1', false, '2026-09-27'], ['QJ', 'Sala 2', false, '2026-10-03'],   // en cuarentena: la que antes sale, primero
      ['QE', 'Sala 3', true, '2026-09-09'], ['QF', 'Sala 5', true, '2026-09-05'],    // terminadas: la más reciente, primero
    ]);
    const qe = c.find((x) => x.lote === 'QE');
    expect(qe).toMatchObject({ porCopula: false, dia: 15, enDias: '', aviso: false, hasta: '2026-09-09' });
    const qf = c.find((x) => x.lote === 'QF');
    expect(qf).toMatchObject({ porCopula: true, dia: 4, hasta: '2026-09-05' });
  });

  it('🔴 un par en cuarentena que se quedó SIN animales no sale (su reloj sigue, pero no hay nada que seguir)', () => {
    const qk = [...MC.libro.lotes.values()].find((L) => L.lote === 'QK');
    expect(qk.salas[0], 'control: su reloj dice cuarentena y no le quedan vivos').toMatchObject({ estado: 'Cuarentena', machos: 0, hembras: 0 });
    expect(cuarentenasDeLotes(MC.libro, FOTO, PC30, SIN).map((x) => x.lote)).not.toContain('QK');
  });

  it('con «7 d» las terminadas antes del período ya no salen', () => {
    const P7 = periodoDe('7d', FOTO, MC.fuentes);
    expect(cuarentenasDeLotes(MC.libro, FOTO, P7, SIN).map((x) => x.lote)).toEqual(['QI', 'QJ']);
  });

  it('el filtro elige pares: por sala y por lote', () => {
    expect(cuarentenasDeLotes(MC.libro, FOTO, PC30, F({ sala: 'Sala 3' })).map((x) => x.lote)).toEqual(['QE']);
    expect(cuarentenasDeLotes(MC.libro, FOTO, PC30, F({ lote: 'QF' })).map((x) => x.lote)).toEqual(['QF']);
  });

  it('🔴 la curva: los vivos del lote EN ESA SALA día a día, desde su ingreso, y las bajas del día', () => {
    const serie = serieDiaria(MC.fuentes, '2026-08-24', FOTO);
    const c = curvaDeCuarentena(serie, 'QE', 'Sala 3', '2026-08-25', '2026-09-09');
    expect(c.dias[0]).toEqual({ fecha: '2026-08-25', machos: 10, hembras: 10, bajas: 0 });
    expect(c.dias.find((d) => d.fecha === '2026-08-28')).toEqual({ fecha: '2026-08-28', machos: 8, hembras: 9, bajas: 3 });
    expect(c.dias.at(-1).fecha).toBe('2026-09-09');
    expect(c.dias.reduce((s, d) => s + d.bajas, 0)).toBe(3);
    expect(c.variasSalas).toBe(false);
  });

  it('🔴 si el lote está en MÁS DE UNA SALA, las bajas son del lote entero y la curva lo dice', () => {
    const serie = serieDiaria(M.fuentes, '2026-09-10', FOTO);
    const c = curvaDeCuarentena(serie, 'QA', 'Sala 2', '2026-09-11', FOTO);
    expect(c.variasSalas).toBe(true);
    expect(c.dias[0]).toMatchObject({ fecha: '2026-09-11', machos: 5, hembras: 5 });   // los vivos, en cambio, sí son de ESA sala
  });
});

describe('Maduración · tablero · las salas', () => {
  const T = Object.fromEntries(tarjetasDeSalas(M, SIN).map((t) => [t.sala, t]));

  it('una tarjeta por sala; con filtro de sala, sólo la suya', () => {
    expect(Object.keys(T)).toEqual(SALAS_VISIBLES);
    expect(tarjetasDeSalas(M, F({ sala: 'Sala 2' })).map((t) => t.sala)).toEqual(['Sala 2']);
  });

  it('hoja y libro, ocupación, vivos y los lotes con sus días en la sala', () => {
    expect(T['Sala 1']).toMatchObject({ registrado: { estado: 'Producción', fecha: '2026-09-18' },
      propuesto: { estado: 'Desinfección - Producción agrupada' }, coinciden: false, ocupacion: { ocupados: 1, total: 15, pct: 6.67 },
      vivos: { machos: 12, hembras: 22, hm: 1.83, hmEstado: 'alto' } });   // por encima de 0,72–1,22 (el del laboratorio)
    // 0f · 6 (2026-09-25) · cada lote trae además `saldo` (mortalidad, cargas y biomasa del Saldo), probado aparte abajo.
    expect(T['Sala 1'].lotes.map(({ saldo: _saldo, ...l }) => l)).toEqual([
      { lote: 'QA', estado: 'Producción', machos: 10, hembras: 20, dias: { sala: 'Sala 1', estado: 'Producción', diasCuarentena: 15, diasProduccion: 34 } },
      { lote: 'QC', estado: 'Producción', machos: 2, hembras: 2, dias: { sala: 'Sala 1', estado: 'Producción', diasCuarentena: 15, diasProduccion: 34 } }]);
    expect(T['Sala 2'].lotes.map((l) => [l.lote, l.estado, l.dias.diasCuarentena])).toEqual([['QA', 'Cuarentena', 8], ['QD', 'Producción', 15]]);
    expect(tarjetasDeSalas(M, F({ lote: 'qa' }))[0]).toMatchObject({ vivos: { machos: 10, hembras: 20 } });
    expect(tarjetasDeSalas(M, F({ lote: 'qa' }))[0].lotes.map((l) => l.lote)).toEqual(['QA']);
  });

  it('T° y O₂ de su ÚLTIMO registro con esa variable, con sus extremos y semáforo; alcalinidad, RAS, toneladas y desinfección', () => {
    const s1 = T['Sala 1'];
    expect(s1.temp).toMatchObject({ prom: 28.5, fecha: '2026-09-18', min: 27.9, max: 29.1, estado: 'fuera' });
    expect(s1.ox).toMatchObject({ prom: 4.5, fecha: '2026-09-19', min: 4.5, max: 4.5, estado: 'ok' });
    expect(s1.alcalinidad).toEqual({ dia: { valor: 95, fecha: '2026-09-18', estado: 'bajo' }, noche: { valor: 120, fecha: '2026-09-18', estado: 'ok' } });
    expect(s1.ras).toEqual({ texto: '100%', fecha: '2026-09-18' });   // la hoja lo guarda como la fracción 1
    expect(s1.toneladas).toEqual({ valor: 5.5, fecha: '2026-09-18' });
    expect(s1.desinfeccion).toEqual({ fecha: '2026-09-12', dias: 7 });
    expect(T['Sala 3']).toMatchObject({ temp: { prom: '', estado: '' }, ras: { texto: '' }, desinfeccion: { fecha: '', dias: '' } });
  });

  it('🔑 los extremos salen del MISMO registro que el promedio del Saldo, también con dos registros el mismo día', () => {
    const m2 = modeloOperativo([
      SALA('2026-09-18', 'Sala 1', { 'Temperatura 2:00': 27, 'Temperatura 4:00': 30 }),
      SALA('2026-09-18', 'Sala 1', { 'Temperatura 14:00': 28.2 }),
      SALA('2026-09-19', 'Sala 1', { Estado: 'Producción' }),
    ], { hoy: FOTO, fecha: FOTO });
    const t = tarjetasDeSalas(m2, SIN)[0];
    const saldo = m2.resumen.salas.find((s) => s.sala === 'Sala 1').temp;
    expect(t.temp).toMatchObject({ prom: saldo.prom, fecha: saldo.fecha, min: 28.2, max: 28.2, estado: 'ok' });
    expect(lecturasDelUltimoRegistro(m2.fuentes.sala, 'Sala 1', RESUMEN_TEMPS, '2026-09-17')).toEqual({ fecha: '', lecturas: [] });
  });

  it('evaluar lecturas frente al umbral: dentro, por abajo, por arriba o por los dos lados', () => {
    expect(evaluarLecturas('temperatura', [28, 29])).toBe('ok');
    expect(evaluarLecturas('temperatura', [27.9, 28.5])).toBe('bajo');
    expect(evaluarLecturas('temperatura', [29.5])).toBe('alto');
    expect(evaluarLecturas('temperatura', [27, 30])).toBe('fuera');
    expect(evaluarLecturas('temperatura', [])).toBe('');
  });
});

/* 0f · 6 (2026-09-25, usuario) · en cada tarjeta de sala, por lote, lo del Saldo al recalcular: mortalidad acumulada y del
   último día (del LOTE entero, la del Saldo; si está en más de una sala, se dice), las cargas de SUS tanques en ESA sala
   (promedio con su rango; las del Saldo por tanque) y la biomasa de sus animales en la sala (sus vivos × sus últimos
   pesos). Todo sale de `M.resumen` (el mismo resumen que el Saldo): la tarjeta no recalcula nada. */
describe('Maduración · tablero · las salas con lo del Saldo, por lote (0f · 6)', () => {
  /* QB (Sala 4, t1, 8♂ 8♀) pesa 30 g ♂ y 40 g ♀ · QX: dos tanques en la Sala 1 (10+10 y 20+20; una hembra muerta en el
     t2 el 18/09) y uno en la Sala 5 (5+5), pesos 20 g ♂ y 30 g ♀. QA sigue sin pesos.
     Tarea 7 (ronda 6, 2026-10-24) · la carga de un tanque sale de SUS pesos (los de la ración), no de los del lote: el t7
     de la Sala 5 lleva los suyos (los mismos 20 y 30 g, el 10/09) para tener carga; el peso del LOTE sigue siendo el del
     18/09, el último día pesado, así que la biomasa no cambia. */
  const PS = [...PLANTA,
    TQ('2026-09-18', 'Sala 4', 1, { 'Peso promedio machos (g)': 30, 'Peso promedio hembras (g)': 40 }),
    ING('2026-08-01', 'QX', 'Sala 1', 2, 10, 10), ING('2026-08-01', 'QX', 'Sala 1', 3, 20, 20), ING('2026-08-01', 'QX', 'Sala 5', 7, 5, 5),
    // Dos machos muertos ANTES (10/09, Sala 5): así la mortalidad acumulada y la del último día no coinciden.
    TQ('2026-09-10', 'Sala 5', 7, { 'Machos muertos': 2, 'Peso promedio machos (g)': 20, 'Peso promedio hembras (g)': 30 }),
    TQ('2026-09-18', 'Sala 1', 2, { 'Peso promedio machos (g)': 20, 'Peso promedio hembras (g)': 30, 'Hembras muertas': 1 }),
    TQ('2026-09-18', 'Sala 1', 3, { 'Peso promedio machos (g)': 20, 'Peso promedio hembras (g)': 30 }),
  ];
  const MS = modeloOperativo(PS, { hoy: FOTO, fecha: FOTO });
  const TS = Object.fromEntries(tarjetasDeSalas(MS, SIN).map((t) => [t.sala, t]));
  const loteEn = (sala, lote) => TS[sala].lotes.find((l) => l.lote === lote);
  const delSaldo = (lote) => MS.resumen.lotes.find((L) => L.lote === lote);

  it('🔴 la biomasa es la de SUS animales en esa sala por sus últimos pesos', () => {
    expect(loteEn('Sala 4', 'QB').saldo.biomasa).toBe(0.56);                   // (8 × 40 + 8 × 30) g
    expect(loteEn('Sala 1', 'QX').saldo.biomasa, 'sólo los de la Sala 1, con la muerta descontada').toBe(1.47);   // (29 × 30 + 30 × 20) g
    expect(loteEn('Sala 5', 'QX').saldo.biomasa).toBe(0.21);                   // (5 × 30 + 3 × 20) g: dos machos murieron
  });

  /* 2026-10-25 (auditoría de las tareas 7–12, usuario: alinear las biomasas con los pesos de cada tanque) · QV está en tres
     tanques con pesos DISTINTOS: en la Sala 1, el t4 (10♂ 10♀; 20 g ♂ y 30 g ♀ el 18/09, y antes 10/15 el 15/09) y el t5
     (20♂ 20♀; 40 y 60); en la Sala 4, el t2 (10♂ 10♀; 100 y 120). Cada biomasa es la suma, tanque a tanque, de sus
     animales por el peso de referencia de ESE tanque (el último):
       Sala 1 · ♀ 10 × 30 + 20 × 60 = 1500 g · ♂ 10 × 20 + 20 × 40 = 1000 g → 2,5 kg
       el lote · y la Sala 4: ♀ + 1200 = 2700 g · ♂ + 1000 = 2000 g → 4,7 kg
     Cada regla VIEJA daba otra cifra, así que la prueba las distingue: la Sala 1 con el peso del lote entero (♀ 67,5,
     ♂ 50) saldría 3,53 kg; el Saldo, con el promedio simple de sus tanques (♀ 70, ♂ 53,33), 4,93; y el KPI, con
     todas las pesadas del período (también la del 15/09), ♀ 57 en vez de 67,5. */
  it('🔴 2026-10-25 · las tres biomasas, con los pesos de CADA tanque, cuadran entre sí y con las cargas', () => {
    const MV = modeloOperativo([...PLANTA,
      ING('2026-08-01', 'QV', 'Sala 1', 4, 10, 10), ING('2026-08-01', 'QV', 'Sala 1', 5, 20, 20), ING('2026-08-01', 'QV', 'Sala 4', 2, 10, 10),
      TQ('2026-09-15', 'Sala 1', 4, { 'Peso promedio machos (g)': 10, 'Peso promedio hembras (g)': 15 }),
      TQ('2026-09-18', 'Sala 1', 4, { 'Peso promedio machos (g)': 20, 'Peso promedio hembras (g)': 30 }),
      TQ('2026-09-18', 'Sala 1', 5, { 'Peso promedio machos (g)': 40, 'Peso promedio hembras (g)': 60 }),
      TQ('2026-09-18', 'Sala 4', 2, { 'Peso promedio machos (g)': 100, 'Peso promedio hembras (g)': 120 }),
    ], { hoy: FOTO, fecha: FOTO });
    const L = MV.resumen.lotes.find((x) => x.lote === 'QV');
    // el Saldo: su peso, ponderado por sus animales (♀ 2700 ÷ 40 = 67,5; ♂ 2000 ÷ 40 = 50), y su biomasa = vivos × peso
    expect([L.pesoHembras.valor, L.pesoMachos.valor]).toEqual([67.5, 50]);
    expect(L.biomasa.total).toBe(4.7);
    // 🏠 Salas: la de sus animales en ESA sala, con los pesos de SUS tanques de la sala
    const enSala = (s) => tarjetasDeSalas(MV, SIN).find((t) => t.sala === s).lotes.find((l) => l.lote === 'QV').saldo.biomasa;
    expect([enSala('Sala 1'), enSala('Sala 4')]).toEqual([2.5, 2.2]);
    // 2026-10-28 · con un TANQUE elegido, la de sus animales de ESE tanque con SU peso (10 × 30 + 10 × 20 g = 0,5 kg), no
    // sus vivos de ese tanque por el peso medio de sus tanques de la sala (10 × 50 + 10 × 33,3 g = 0,83 kg)
    const enT4 = tarjetasDeSalas(MV, normalizarFiltro({ sala: 'Sala 1', tanque: '4' })).find((t) => t.sala === 'Sala 1')
      .lotes.find((l) => l.lote === 'QV').saldo.biomasa;
    expect(enT4).toBe(0.5);
    // el KPI, filtrado a QV: la del lote, y cuadra con la suma de las salas
    const k = kpiBiomasa(MV, normalizarFiltro({ lote: 'QV' }), periodoDe('7d', FOTO, MV.fuentes));
    expect([k.totalKg, k.pesoHembras, k.pesoMachos]).toEqual([4.7, 67.5, 50]);
    // y las cargas de sus tres tanques (sólo suyos) × su área dan esa misma biomasa
    const deCargas = L.tanques.reduce((s, t) => s + t.cargaMetrica * areaTanqueM2(t.sala, t.tanque), 0) / 1000;
    expect(deCargas).toBeCloseTo(4.7, 1);
  });

  it('🔴 las cargas: el PROMEDIO de sus tanques en ESA sala, con el mínimo y el máximo (las del Saldo por tanque)', () => {
    const t = delSaldo('QX').tanques.filter((x) => x.sala === 'Sala 1');
    expect(t).toHaveLength(2);
    const prom = (k) => Math.round((t.reduce((s, x) => s + x[k], 0) / t.length) * 100) / 100;
    const s = loteEn('Sala 1', 'QX').saldo;
    expect(s.cargaMetrica).toEqual({ prom: prom('cargaMetrica'), min: Math.min(...t.map((x) => x.cargaMetrica)), max: Math.max(...t.map((x) => x.cargaMetrica)), n: 2 });
    expect(s.cargaVolumetrica).toEqual({ prom: prom('cargaVolumetrica'), min: Math.min(...t.map((x) => x.cargaVolumetrica)), max: Math.max(...t.map((x) => x.cargaVolumetrica)), n: 2 });
    expect(s.cargaMetrica.min < s.cargaMetrica.max, 'control: los dos tanques cargan distinto').toBe(true);
    expect(loteEn('Sala 5', 'QX').saldo.cargaMetrica.n, 'la Sala 5 cuenta sólo su tanque').toBe(1);
    // 2026-10-28 (usuario: «como la biomasa») · con UN tanque elegido, sus cargas son las de ESE tanque, no las de la sala
    const uno = t[0], r2 = (x) => Math.round(x * 100) / 100;
    const s1 = tarjetasDeSalas(MS, normalizarFiltro({ sala: 'Sala 1', tanque: String(uno.tanque) }))
      .find((x) => x.sala === 'Sala 1').lotes.find((l) => l.lote === 'QX').saldo;
    expect(s1.cargaMetrica).toEqual({ prom: r2(uno.cargaMetrica), min: uno.cargaMetrica, max: uno.cargaMetrica, n: 1 });
    expect(s1.cargaVolumetrica).toEqual({ prom: r2(uno.cargaVolumetrica), min: uno.cargaVolumetrica, max: uno.cargaVolumetrica, n: 1 });
  });

  it('🔴 la mortalidad es la del Saldo (acumulada y del último día), y se dice si el lote está en más de una sala', () => {
    const s = loteEn('Sala 1', 'QX').saldo;
    expect([s.mortAcum, s.mortDia, s.fechaDia]).toEqual([delSaldo('QX').tasaMortalidad.total, delSaldo('QX').tasaMortalidadDia.total, delSaldo('QX').fechaDia]);
    expect(s.mortDia > 0, 'control: la muerta del 18/09 está en el último día').toBe(true);
    expect(s.mortAcum !== s.mortDia, 'control: la acumulada lleva además los dos machos del 10/09').toBe(true);
    expect(s.variasSalas).toBe(true);                                            // Sala 1 y Sala 5
    expect(loteEn('Sala 4', 'QB').saldo.variasSalas).toBe(false);
  });

  it('sin ningún peso, biomasa y cargas quedan VACÍAS (un cero diría que no pesa nada)', () => {
    const s = loteEn('Sala 1', 'QA').saldo;
    expect(s.biomasa).toBe('');
    expect(s.cargaMetrica).toEqual({ prom: '', min: '', max: '', n: 0 });
    expect(s.cargaVolumetrica).toEqual({ prom: '', min: '', max: '', n: 0 });
    // y sin cifra no hay semáforo
    expect([s.cargaMetricaEstado, s.cargaVolumetricaEstado]).toEqual(['', '']);
  });

  /* 2026-10-22 (usuario) · los semáforos de la mortalidad del día y de las cargas, con el umbral que MANDA (el del
     laboratorio). QP, en la Sala 1 (13,14 m² y 5,5 t por tanque): el tanque 2 muy cargado (150♂ 150♀, 40 g y 50 g, con 10
     machos muertos el 18/09) y el 3 casi vacío (5♂ 5♀). El PROMEDIO de los dos queda dentro; el tanque 2, no.
     Tarea 7 (ronda 6) · cada tanque con SUS pesos: el 3 lleva los suyos (los mismos 40 y 50 g) para tener carga. */
  const PQ = [...PLANTA,
    ING('2026-08-01', 'QP', 'Sala 1', 2, 150, 150), ING('2026-08-01', 'QP', 'Sala 1', 3, 5, 5),
    TQ('2026-09-18', 'Sala 1', 2, { 'Peso promedio machos (g)': 40, 'Peso promedio hembras (g)': 50, 'Machos muertos': 10 }),
    TQ('2026-09-18', 'Sala 1', 3, { 'Peso promedio machos (g)': 40, 'Peso promedio hembras (g)': 50 }),
  ];
  const MQ = modeloOperativo(PQ, { hoy: FOTO, fecha: FOTO });
  const QP = tarjetasDeSalas(MQ, SIN).find((t) => t.sala === 'Sala 1').lotes.find((l) => l.lote === 'QP').saldo;
  const tope = (id) => UMBRALES[id].laboratorio.max;

  it('🔴 la mortalidad del día: manda el umbral del laboratorio, no el publicado', () => {
    const s = loteEn('Sala 1', 'QX').saldo;
    expect(s.mortDia > UMBRALES.mortalidadDiaria.bibliografia.max && s.mortDia <= tope('mortalidadDiaria'),
      `control: ${s.mortDia} % pasa del publicado y no del laboratorio`).toBe(true);
    expect(s.mortDiaEstado).toBe('ok');
    expect(QP.mortDia > tope('mortalidadDiaria'), `control: ${QP.mortDia} %`).toBe(true);
    expect(QP.mortDiaEstado).toBe('alto');
  });

  it('🔴 las cargas avisan por el tanque MÁS cargado, aunque el promedio quede dentro', () => {
    expect(QP.cargaMetrica.n).toBe(2);
    expect(QP.cargaMetrica.prom <= tope('cargaMetrica') && QP.cargaMetrica.max > tope('cargaMetrica'),
      `control: promedio ${QP.cargaMetrica.prom}, máximo ${QP.cargaMetrica.max}`).toBe(true);
    expect(QP.cargaVolumetrica.prom <= tope('cargaVolumetrica') && QP.cargaVolumetrica.max > tope('cargaVolumetrica'),
      `control: promedio ${QP.cargaVolumetrica.prom}, máximo ${QP.cargaVolumetrica.max}`).toBe(true);
    expect([QP.cargaMetricaEstado, QP.cargaVolumetricaEstado]).toEqual(['alto', 'alto']);
    const s = loteEn('Sala 1', 'QX').saldo;
    expect([s.cargaMetricaEstado, s.cargaVolumetricaEstado]).toEqual(['ok', 'ok']);
  });

  it('en el detalle de la sala, cada tanque lleva su semáforo de carga', () => {
    const d = detalleDeSala(MQ, 'Sala 1', periodoDe('7d', FOTO, MQ.fuentes), SIN, diasDeTanque(MQ.fuentes.tanques));
    const est = (n) => { const t = d.tanques.find((x) => x.tanque === n); return [t.cargaMetricaEstado, t.cargaVolumetricaEstado]; };
    expect(est(2)).toEqual(['alto', 'alto']);
    expect(est(3)).toEqual(['ok', 'ok']);
    expect(est(1), 'QA y QC sin ningún peso: sin cifra no hay semáforo').toEqual(['', '']);
  });
});

describe('Maduración · tablero · el detalle de una sala', () => {
  const FILAS = [
    ...PLANTA,
    SALA('2026-09-18', 'Sala 1', { 'Temperatura 2:00': 28.4, 'Temperatura 12:00': 27.5 }),   // segundo registro del 18
    TQ('2026-09-17', 'Sala 1', 1, { 'Peso promedio machos (g)': 30, 'Peso promedio hembras (g)': 40, 'Observaciones sanitarias': 'Animales estresados' }),
    TQ('2026-09-18', 'Sala 1', 1, { 'Peso promedio machos (g)': 32, 'Observaciones operativas': 'En recambio', Hora: '10:15' }),
    TQ('2026-09-20', 'Sala 1', 1, { 'Peso promedio machos (g)': 99, 'Peso promedio hembras (g)': 99 }),       // después de la foto
  ];
  const m = modeloOperativo(FILAS, { hoy: '2026-09-21', fecha: FOTO });
  const p = periodoDe('7d', FOTO, m.fuentes);
  const d = detalleDeSala(m, 'Sala 1', p, SIN, diasDeTanque(m.fuentes.tanques));

  it('mapa de calor día × hora, el día más reciente arriba; con dos registros el mismo día, la última lectura de cada hora', () => {
    expect(d.calor.horas).toEqual(RESUMEN_TEMPS.map((c) => c.split(' ').pop()));
    expect(d.calor.filas.map((x) => x.fecha)).toEqual(['2026-09-19', '2026-09-18', '2026-09-17', '2026-09-16', '2026-09-15', '2026-09-14', '2026-09-13']);
    const d18 = d.calor.filas[1];
    expect(d18.valores.slice(0, 6)).toEqual([28.4, 29, 27.9, 29.1, null, 27.5]);
    expect(d18.estados.slice(0, 6)).toEqual(['ok', 'ok', 'bajo', 'alto', '', 'bajo']);
    expect(d.calor.filas[0].valores.every((v) => v === null)).toBe(true);
    expect(d.calor.lecturas).toBe(5);
  });

  it('oxígeno: una serie por hora de lectura, en orden de fechas, con huecos; y su umbral', () => {
    expect(d.oxigeno.fechas[0]).toBe('2026-09-13');
    expect(d.oxigeno.series.map((s) => s.hora)).toEqual(['02:00', '04:00', '06:00', '08:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00', '22:00', '00:00']);
    expect(d.oxigeno.series[2].valores).toEqual([null, null, null, null, null, 3.9, null]);
    expect(d.oxigeno.series[8].valores).toEqual([null, null, null, null, null, null, 4.5]);
    expect(d.oxigeno.umbral).toMatchObject({ min: 4, max: null });
    expect(d.oxigeno.lecturas).toBe(3);
  });

  it('🆕 21-12 · el de varios días: el mínimo, el promedio y el máximo de cada día (con el O₂ cada 2 h, 12 líneas no se leerían)', () => {
    const vacio = [null, null, null, null, null];
    expect(d.oxigeno.minimo).toEqual([...vacio, 3.9, 4.5]);     // el 18: 06:00 = 3,9 y 12:00 = 4
    expect(d.oxigeno.promedio).toEqual([...vacio, 3.95, 4.5]);
    expect(d.oxigeno.maximo).toEqual([...vacio, 4, 4.5]);
    // fuera de orden: el mínimo no es la primera lectura ni el máximo la última
    expect(minPromMax([null, 5.2, 3.1, 4.6, null])).toEqual({ min: 3.1, prom: 4.3, max: 5.2 });
    expect(minPromMax([null, null])).toEqual({ min: null, prom: null, max: null });
  });

  it('los tanques: cargas del Saldo, últimos pesos hasta la foto y las observaciones del último parte', () => {
    expect(d.tanques.map((t) => t.tanque)).toEqual(MAD_TANQUES_POR_SALA['Sala 1']);
    const t1 = d.tanques[0];
    const saldo = m.resumen.lotes.flatMap((L) => L.tanques.filter((t) => t.sala === 'Sala 1' && t.tanque === 1)
      .map((t) => ({ lote: L.lote, cargaMetrica: t.cargaMetrica, cargaVolumetrica: t.cargaVolumetrica })));
    expect(t1.cargas).toEqual(saldo);
    expect(t1.cargas.map((c) => [c.lote, c.cargaMetrica])).toEqual([['QA', 96.19], ['QC', 96.19]]);
    // 2026-10-25 · los pesos de referencia (los de 🛢 Tanques y la carga), con su fuente; el del 20/09 queda fuera de la foto
    expect(t1.peso).toEqual({ machos: { valor: 32, fuente: 'Biometría', fecha: '2026-09-18' }, hembras: { valor: 40, fuente: 'Biometría', fecha: '2026-09-17' } });
    // 3 (2026-10-01, usuario) · con la hora de ese último parte.
    expect(t1.obs).toEqual({ fecha: '2026-09-18', hora: '10:15', sanitarias: [], operativas: ['En recambio'] });
    expect(d.tanques[1]).toMatchObject({ estado: 'Vacío', cargas: [], obs: { fecha: '' } });
    expect(d.tratamientos.map((x) => x.tipo)).toEqual(['Preventivo', 'Desinfección']);
  });

  it('🔴 auditoría de la tarea 12 (2026-10-25) · un tanque que cambió de ocupantes no enseña el peso del lote ANTERIOR', () => {
    /* El t24 de la Sala 3: RD entra el 01/09, se pesa el 05/09 (100 g ♂, 120 g ♀) y CIERRA el 08/09; RE entra el 12/09 con
       su peso de Ingreso (30 g ♂, 40 g ♀) y nadie lo pesa después. El detalle tomaba el último peso del tanque (los de
       RD); ahora, el de referencia, el mismo de 🛢 Tanques y de su carga: los de RE, de Ingreso. */
    const MD = modeloOperativo([
      ING('2026-09-01', 'RD', 'Sala 3', 24, 10, 10, 'CD'),
      TQ('2026-09-05', 'Sala 3', 24, { 'Peso promedio machos (g)': 100, 'Peso promedio hembras (g)': 120, Hora: '08:00', Parte: 1 }),
      FIN('2026-09-08', { Lote: 'RD', Tipo: 'Total', Machos: 10, Hembras: 10 }),
      { ...ING('2026-09-12', 'RE', 'Sala 3', 24, 8, 8, 'CE'), 'Peso promedio machos (g)': 30, 'Peso promedio hembras (g)': 40 },
    ], { hoy: FOTO, fecha: FOTO });
    const dd = detalleDeSala(MD, 'Sala 3', periodoDe('30d', FOTO, MD.fuentes), SIN, diasDeTanque(MD.fuentes.tanques));
    const t24 = dd.tanques.find((x) => x.tanque === 24);
    expect([t24.peso.hembras.valor, t24.peso.machos.valor]).toEqual([40, 30]);
    expect(t24.peso.hembras).toMatchObject({ fuente: 'Ingreso', fecha: '2026-09-12' });
    expect(dd.tanques.find((x) => x.tanque === 25).peso.hembras.valor, 'un tanque vacío, sin peso').toBe('');
  });

  /* 3 (2026-09-29, usuario) · «que siempre muestren la información del día»: un día, sus 12 tomas de temperatura y sus 4 de
     oxígeno sobre el MISMO eje de horas; y el último día anterior con lecturas, en TODO el registro (el 05/09 cae fuera). */
  it('3 · los días con lecturas de cada variable, en todo el registro de la sala', () => {
    expect(d.calor.diasConLectura).toEqual(['2026-09-05', '2026-09-18']);
    expect(d.oxigeno.diasConLectura).toEqual(['2026-09-18', '2026-09-19']);
  });

  it('3 · ambienteDelDia: el 18, sus tomas con su estado y el oxígeno en SUS horas del eje de la temperatura', () => {
    const a = ambienteDelDia(d, '2026-09-18');
    expect(a.horas).toEqual(d.calor.horas);
    expect(a.temp).toEqual([28.4, 29, 27.9, 29.1, null, 27.5, null, null, null, null, null, null]);
    expect(a.estados.slice(0, 6)).toEqual(['ok', 'ok', 'bajo', 'alto', '', 'bajo']);
    expect(a.ox, '06:00 → 6:00 y 12:00 → 12:00').toEqual([null, null, 3.9, null, null, 4, null, null, null, null, null, null]);
    expect([a.ultimaTemp, a.ultimaOx], 'la T° anterior, fuera del período; O₂ antes, ninguno').toEqual(['2026-09-05', '']);
  });

  it('3 · ambienteDelDia: el 19 sólo tiene O₂ (18:00); el 00:00 del oxígeno cae en el 0:00 del final', () => {
    const a = ambienteDelDia(d, '2026-09-19');
    expect(a.temp.every((v) => v === null)).toBe(true);
    expect(a.ox[8]).toBe(4.5);
    expect(a.ox.filter((v) => v !== null)).toEqual([4.5]);
    expect([a.ultimaTemp, a.ultimaOx]).toEqual(['2026-09-18', '2026-09-18']);
    const d2 = { ...d, oxigeno: { ...d.oxigeno, series: d.oxigeno.series.map((s) => ({ ...s, valores: s.valores.map(() => (s.hora === '00:00' ? 5.1 : null)) })) } };
    expect(ambienteDelDia(d2, '2026-09-19').ox, 'el 00:00, en la última hora').toEqual([...Array(11).fill(null), 5.1]);
  });

  it('🔴 punto 13 (2026-12-31) · la entrada y el ambiente, cada una en su hora, con las columnas que escribe la ficha', () => {
    const f = [...FILAS, SALA('2026-09-19', 'Sala 1', { 'Temperatura entrada 2:00': 26.5, 'Temperatura entrada 0:00': 26.1, 'Temperatura ambiente 4:00': 24.3 })];
    const mm = modeloOperativo(f, { hoy: '2026-09-21', fecha: FOTO });
    const a = ambienteDelDia(detalleDeSala(mm, 'Sala 1', periodoDe('7d', FOTO, mm.fuentes), SIN, []), '2026-09-19');
    expect(a.entrada).toEqual([26.5, ...Array(10).fill(null), 26.1]);
    expect(a.ambiente).toEqual([null, 24.3, ...Array(10).fill(null)]);
    expect(a.temp.every((v) => v === null), 'no se mezclan con la del tanque').toBe(true);
    const fuera = ambienteDelDia(d, '2026-09-01');
    expect([fuera.entrada, fuera.ambiente]).toEqual([Array(12).fill(null), Array(12).fill(null)]);
    const motor = readFileSync('public/registros/engine.js', 'utf8');
    for (const h of d.calor.horas) for (const q of ['entrada', 'ambiente']) expect(motor).toContain(`"Temperatura ${q} ${h}"`);
  });

  it('3 · ambienteDelDia: un día fuera del período, vacío', () => {
    const a = ambienteDelDia(d, '2026-09-01');
    expect([a.temp.every((v) => v === null), a.ox.every((v) => v === null), a.ultimaTemp, a.ultimaOx]).toEqual([true, true, '', '']);
  });
});

/* ── F2.3 · los cuatro extras que aprobó el usuario ─────────── */
const ING3 = (fecha, lote, sala, tanque, machos, hembras, cg, piscina, camaronera) => ({ _SheetOrigin: O,
  'Camaronera origen': camaronera, Fecha: fecha, Lote: lote, 'Código genético': cg, 'Piscina Broodstock': piscina,
  Sala: sala, Tanque: tanque, Machos: machos, Hembras: hembras });
/* LA lleva en la Sala 1 desde agosto (produce) y LB entró el 15/09 (sigue en cuarentena el 19). Pesos en dos
   tanques, para que la biomasa tenga que PESAR y no promediar a secas. */
const PLANTA3 = [
  ING3('2026-08-01', 'LA', 'Sala 1', 1, 20, 30, 'CA', 'P1', 'CX'),
  ING3('2026-09-15', 'LB', 'Sala 1', 2, 10, 0, 'CB', 'P2', 'CY'),
  TQ('2026-09-18', 'Sala 1', 1, { 'Peso promedio machos (g)': 30, 'Peso promedio hembras (g)': 40 }),
  TQ('2026-09-18', 'Sala 1', 2, { 'Peso promedio machos (g)': 25 }),
  /* LC entró el 01/09 y se CERRÓ el 10/09: su ciclo termina en el cierre, no en la foto. */
  ING3('2026-09-01', 'LC', 'Sala 1', 3, 5, 5, 'CA', 'P1', 'CX'),
  FIN('2026-09-10', { Lote: 'LC', Tipo: 'Total', Machos: 5, Hembras: 5 }),
];
const M3 = modeloOperativo(PLANTA3, { hoy: FOTO, fecha: FOTO });
const IX = indiceDeFiltro(M3);
const F3 = (o) => normalizarFiltro(o, IX);

describe('Maduración · tablero · F2.3 · los filtros nuevos', () => {
  it('el filtro vacío no filtra, y los cuatro nuevos cuentan como filtro', () => {
    expect(hayFiltro(F3({}))).toBe(false);
    for (const dim of ['estado', 'sexo', 'piscina', 'camaronera']) {
      expect(hayFiltro(F3({ [dim]: dim === 'sexo' ? 'hembras' : 'X' }))).toBe(true);
    }
    // Un sexo que no existe no se cuela como filtro.
    expect(normalizarFiltro({ sexo: 'otro' }).sexo).toBe('');
  });

  it('🔴 ESTADO: el del lote EN ESA SALA, que el libro ya dedujo', () => {
    expect(kpiVivos(M3.libro, F3({ estado: 'Producción' }))).toMatchObject({ machos: 20, hembras: 30 });
    expect(kpiVivos(M3.libro, F3({ estado: 'Cuarentena' }))).toMatchObject({ machos: 10, hembras: 0 });
    expect(kpiVivos(M3.libro, F3({ estado: 'Cerrado' }))).toMatchObject({ total: 0 });
    // Sin índice no puede saberse, y entonces NO filtra (en vez de dejarlo todo fuera en silencio).
    expect(kpiVivos(M3.libro, normalizarFiltro({ estado: 'Cuarentena' }))).toMatchObject({ total: 60 });
  });

  it('🔴 SEXO: se van las posiciones sin ese sexo, y sólo se cuenta ese sexo', () => {
    // LB no tiene hembras: su posición se va entera, y de LA sólo se cuentan las hembras.
    expect(kpiVivos(M3.libro, F3({ sexo: 'hembras' }))).toMatchObject({ machos: 0, hembras: 30, total: 30 });
    /* 🔑 Que el total salga igual no prueba que la posición se haya ido: contar sólo hembras ya da 30 con LB
       dentro. Donde SÍ se ve es en lo que cuenta POSICIONES: LB (10♂, sin hembras) deja de ser un lote y su
       tanque deja de estar ocupado. */
    expect(kpiLotes(M3.libro, F3({ sexo: 'hembras' })).total).toBe(1);
    expect(kpiLotes(M3.libro, F3({})).total).toBe(2);
    expect(kpiOcupacion(M3.salas, M3.libro, F3({ sexo: 'hembras' })).ocupados).toBe(1);
    expect(kpiOcupacion(M3.salas, M3.libro, F3({})).ocupados).toBe(2);
    expect(kpiVivos(M3.libro, F3({ sexo: 'machos' }))).toMatchObject({ machos: 30, hembras: 0, total: 30 });
    expect(kpiVivos(M3.libro, F3({}))).toMatchObject({ machos: 30, hembras: 30, total: 60 });
  });

  it('PISCINA y CAMARONERA salen del Ingreso, y son del lote', () => {
    expect(M3.filtros.piscinas).toEqual(['P1', 'P2']);
    expect(M3.filtros.camaroneras).toEqual(['CX', 'CY']);
    expect(M3.filtros.estados).toEqual(['Cuarentena', 'Producción', 'Cerrado']);
    expect(kpiVivos(M3.libro, F3({ piscina: 'P1' }))).toMatchObject({ total: 50 });
    expect(kpiVivos(M3.libro, F3({ piscina: 'P2' }))).toMatchObject({ total: 10 });
    expect(kpiVivos(M3.libro, F3({ camaronera: 'CY' }))).toMatchObject({ total: 10 });
    expect(kpiVivos(M3.libro, F3({ piscina: 'P1', camaronera: 'CY' }))).toMatchObject({ total: 0 });
  });
});

describe('Maduración · tablero · F2.3 · el período «ciclo del lote»', () => {
  it('va del ingreso del lote a la foto, o a su cierre', () => {
    expect(cicloDelLote(M3.libro, 'LA', FOTO)).toEqual({ desde: '2026-08-01', hasta: FOTO });
    expect(cicloDelLote(M3.libro, ' la ', FOTO)).toEqual({ desde: '2026-08-01', hasta: FOTO });
    expect(periodoDe('ciclo', FOTO, M3.fuentes, cicloDelLote(M3.libro, 'LA', FOTO)))
      .toEqual({ clave: 'ciclo', desde: '2026-08-01', hasta: FOTO, dias: 50 });
    /* 🔴 LC se cerró el 10/09: su ciclo NO llega a la foto. Sin mirar el cierre, daría hasta el 19 y 19 días. */
    expect(cicloDelLote(M3.libro, 'LC', FOTO)).toEqual({ desde: '2026-09-01', hasta: '2026-09-10' });
    expect(periodoDe('ciclo', FOTO, M3.fuentes, cicloDelLote(M3.libro, 'LC', FOTO)))
      .toEqual({ clave: 'ciclo', desde: '2026-09-01', hasta: '2026-09-10', dias: 10 });
  });

  it('🔴 sin lote elegido NO hay ciclo: cae en el de por defecto y lo DICE', () => {
    expect(cicloDelLote(M3.libro, '', FOTO)).toBe(null);
    expect(cicloDelLote(M3.libro, 'NO-EXISTE', FOTO)).toBe(null);
    const p = periodoDe('ciclo', FOTO, M3.fuentes, null);
    expect(p).toMatchObject({ clave: '30d', desde: '2026-08-21', hasta: FOTO, cicloSinLote: true });
    // Y los demás períodos NO llevan esa marca.
    expect(periodoDe('hoy', FOTO, M3.fuentes).cicloSinLote).toBeUndefined();
  });
});

describe('Maduración · tablero · F2.3 · las etiquetas y la biomasa', () => {
  it('las etiquetas son los filtros ACTIVOS, en el orden del catálogo', () => {
    expect(etiquetasDeFiltro(F3({}))).toEqual([]);
    expect(etiquetasDeFiltro(F3({ sala: 'Sala 1', tanque: 1, sexo: 'hembras', piscina: 'P1' })).map((e) => [e.dim, e.valor]))
      .toEqual([['sala', 'Sala 1'], ['tanque', '1'], ['sexo', '♀ Hembras'], ['piscina', 'P1']]);
    expect(DIMENSIONES_FILTRO.map((d) => d.dim)).toEqual(['sala', 'tanque', 'lote', 'codigo', 'estado', 'sexo', 'piscina', 'camaronera']);
    /* 🔑 El tanque 0 es un número válido y FALSY: si la etiqueta se preguntara «¿tiene valor?» en vez de
       «¿no es null?», desaparecería de la barra y el usuario no vería por qué no sale nada. */
    expect(etiquetasDeFiltro(F3({ sala: 'Sala 1', tanque: 0 })).map((e) => [e.dim, e.valor]))
      .toEqual([['sala', 'Sala 1'], ['tanque', '0']]);
  });

  it('🔴 la BIOMASA pesa por los animales de cada tanque, no promedia los pesos a secas', () => {
    const b = kpiBiomasa(M3, F3({}), periodoDe('30d', FOTO, M3.fuentes));
    // ♂: (30 g × 20 + 25 g × 10) ÷ 30 = 28,33 g — el promedio simple daría 27,5.
    expect(b.pesoMachos).toBe(28.33);
    expect(b.pesoHembras).toBe(40);
    expect(b.machosKg).toBe(0.85);      // 850 g
    expect(b.hembrasKg).toBe(1.2);      // 1 200 g
    expect(b.totalKg).toBe(2.05);
    expect(b.parcial).toBe(false);
  });

  it('🔴 sin peso registrado la biomasa va VACÍA, no a cero; y avisa si sólo un sexo lo trae', () => {
    const sinPeso = modeloOperativo([ING3('2026-08-01', 'LA', 'Sala 1', 1, 20, 30, 'CA', 'P1', 'CX')], { hoy: FOTO, fecha: FOTO });
    const b = kpiBiomasa(sinPeso, normalizarFiltro({}), periodoDe('30d', FOTO, sinPeso.fuentes));
    expect([b.pesoMachos, b.pesoHembras, b.totalKg]).toEqual(['', '', '']);
    // Sólo el tanque 2 tiene peso, y sólo de machos: el total existe pero es PARCIAL.
    const b2 = kpiBiomasa(M3, F3({ sala: 'Sala 1', tanque: 2 }), periodoDe('30d', FOTO, M3.fuentes));
    expect(b2.pesoHembras).toBe('');
    expect(b2.machosKg).toBe(0.25);
    expect(b2.parcial).toBe(true);
  });
});
