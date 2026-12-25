import { describe, it, expect } from 'vitest';
import {
  buildReproModel, makeFilter, kpis, locationStats, femaleRanking, femaleHistory,
  neverSpawned, recoveryDistribution, stateDistribution, mortalityBreakdown, trends,
  salasOf, tanquesOf, intervalsOf, monthLabel, locKey, classifyFemale,
} from './data.js';

// ── Fixtures ──────────────────────────────────────────────
const matriz = [
  { 'Trovan ID': 'A1', 'Número': '1', 'Sala actual': 'S1', 'Tanque actual': 'T1', Estado: 'Vivo', 'Fecha ingreso': '2026-05-01', Lote: 'L1' },
  { 'Trovan ID': 'A2', 'Número': '2', 'Sala actual': 'S1', 'Tanque actual': 'T1', Estado: 'Vivo', 'Fecha ingreso': '2026-05-01' },
  { 'Trovan ID': 'A3', 'Número': '3', 'Sala actual': 'S1', 'Tanque actual': 'T2', Estado: 'Vivo', 'Fecha ingreso': '2026-05-01' },
  { 'Trovan ID': 'A4', 'Número': '4', 'Sala actual': 'S2', 'Tanque actual': 'T3', Estado: 'Muerto', 'Fecha ingreso': '2026-05-01', 'Fecha muerte': '2026-06-20' },
  { 'Trovan ID': 'A5', 'Número': '5', 'Sala actual': 'S2', 'Tanque actual': 'T3', Estado: 'Vivo', 'Fecha ingreso': '2026-05-01' }, // nunca desova
];
// ⚠ Estas filas NO llevan Sala/Tanque A PROPÓSITO: ejercitan la rama de DERIVACIÓN,
// que es el RESPALDO. Hasta el 2026-08-31 el comentario de aquí decía que así es «la
// Bitácora REAL» y que la derivación era el caso normal. Es FALSO, medido contra la hoja
// viva: sus 1.970 filas traen Sala Y Tanque (1970/1970), así que producción usa siempre
// el SNAPSHOT — y esta suite no cubría esa rama en absoluto.
// La cobertura del caso real está en el bloque «ubicación · el snapshot manda».
const bitacora = [
  { 'Trovan ID': 'A1', Fecha: '2026-06-01', Tipo: 'Desove' },   // A1 → MATRIZ T1
  { 'Trovan ID': 'A1', Fecha: '2026-06-11', Tipo: 'Desove' },
  { 'Trovan ID': 'A1', Fecha: '2026-06-16', Tipo: 'Desove' },
  { 'Trovan ID': 'A2', Fecha: '2026-06-05', Tipo: 'Desove' },   // A2 → MATRIZ T1
  { 'Trovan ID': 'A3', Fecha: '2026-06-10', Tipo: 'Desove' },   // A3 → derivado (T2, antes de su transferencia)
  { 'Trovan ID': 'A4', Fecha: '2026-06-20', Tipo: 'Mortalidad' }, // A4 → MATRIZ T3
];
const transfer = [
  { 'TR-ID': 'TR-000001', Fecha: '2026-06-18', Tipo: 'Traslado', 'Trovan ID': 'A3', 'Sala origen': 'S1', 'Tanque origen': 'T2', 'Sala destino': 'S1', 'Tanque destino': 'T2b' },
];

const model = buildReproModel(matriz, bitacora, transfer);
const all = makeFilter({});

describe('maduracion.data · modelo', () => {
  it('normaliza females, desoves, mortalidades y movimientos', () => {
    expect(model.females.length).toBe(5);
    expect(model.desoves.length).toBe(5);
    expect(model.mortalidades.length).toBe(1);
    expect(model.movimientos.length).toBe(1);
    expect(model.months).toEqual(['2026-06']);
    expect(model.dataMaxDate.getFullYear()).toBe(2026);
  });
});

describe('maduracion.data · KPIs', () => {
  it('cuenta hembras, vivas/muertas, desoves, fertilidad global', () => {
    const k = kpis(model, all);
    expect(k.totalHembras).toBe(5);
    expect(k.vivas).toBe(4);
    expect(k.muertas).toBe(1);
    expect(k.desoves).toBe(5);
    expect(k.mortalidad).toBe(1);
    expect(k.spawners).toBe(3);          // A1, A2, A3
    // 3 de 4 vivas han desovado → 75%.
    expect(Math.round(k.fertilidadGlobal)).toBe(75);
  });

  it('respeta el filtro de sala', () => {
    const k = kpis(model, makeFilter({ sala: 'S1' }));
    expect(k.desoves).toBe(5);
    expect(k.mortalidad).toBe(0);        // la mortalidad fue en S2
  });

  it('la fertilidad global NUNCA supera 100 % (numerador = vivas que han desovado, no eventos históricos)', () => {
    // T1: 3 hembras desovaron ahí; 2 murieron. Vivas en T1 = 1 (y esa desovó).
    const m2 = buildReproModel(
      [
        { 'Trovan ID': 'B1', 'Sala actual': 'S1', 'Tanque actual': 'T1', Estado: 'Vivo', 'Fecha ingreso': '2026-05-01' },
        { 'Trovan ID': 'B2', 'Sala actual': 'S1', 'Tanque actual': 'T1', Estado: 'Muerto', 'Fecha ingreso': '2026-05-01', 'Fecha muerte': '2026-06-30' },
        { 'Trovan ID': 'B3', 'Sala actual': 'S1', 'Tanque actual': 'T1', Estado: 'Muerto', 'Fecha ingreso': '2026-05-01', 'Fecha muerte': '2026-06-30' },
      ],
      [
        { 'Trovan ID': 'B1', Fecha: '2026-06-01', Tipo: 'Desove' },
        { 'Trovan ID': 'B2', Fecha: '2026-06-02', Tipo: 'Desove' },
        { 'Trovan ID': 'B3', Fecha: '2026-06-03', Tipo: 'Desove' },
      ],
      [],
    );
    const k = kpis(m2, makeFilter({ tanque: 'T1' }));
    expect(k.vivas).toBe(1);
    expect(k.fertilidadGlobal).toBe(100); // 1 viva, desovó → 100 % (con el bug daba 300 %)
    // Coincide con el complemento de neverSpawned (0 vivas sin desovar en T1).
    expect(neverSpawned(m2, makeFilter({ tanque: 'T1' })).length).toBe(0);
  });
});

describe('revisión 15-11 (B2.1) · una fecha FUTURA mal tecleada no estira la ventana', () => {
  it('la tasa de desove y las tendencias no cuentan noches ni meses que no han pasado (fechas inventadas)', () => {
    const conFutura = buildReproModel(matriz, bitacora.concat([{ 'Trovan ID': 'A2', Fecha: '2062-11-16', Tipo: 'Mortalidad' }]), transfer);
    const k0 = kpis(model, all), k1 = kpis(conFutura, all);
    expect(k0.hembrasNoche).toBeGreaterThan(0);
    expect(k1.hembrasNoche).toBeLessThan(k0.hembrasNoche * 200);   // sin el tope: decenas de miles de noches por hembra
    const fin = trends(conFutura, all, 'month').buckets.at(-1).start;
    expect(fin.getTime()).toBeLessThanOrEqual(Date.now());
    expect(trends(model, all, 'month').buckets.length).toBeGreaterThan(0);
  });
});

describe('maduracion.data · producción por ubicación', () => {
  it('agrupa por tanque con fertilidad y eficiencia', () => {
    const stats = locationStats(model, all, 'tanque');
    const t1 = stats.find((s) => s.key === 'S1 · T1');
    expect(t1.desoves).toBe(4);          // A1×3 + A2×1
    expect(t1.spawners).toBe(2);         // A1, A2
    expect(t1.hembras).toBe(2);          // ocupantes vivas T1 = A1,A2
    expect(Math.round(t1.fertilidad)).toBe(100);
    expect(t1.eficiencia).toBe(2);       // 4 desoves / 2 hembras
    // Ordenado por desoves desc → T1 primero.
    expect(stats[0].key).toBe('S1 · T1');
  });

  it('agrupa por sala', () => {
    const salas = locationStats(model, all, 'sala');
    const s1 = salas.find((s) => s.key === 'S1');
    expect(s1.desoves).toBe(5);
  });
});

describe('maduracion.data · ranking e historial de hembras', () => {
  it('ordena hembras por desoves', () => {
    const rk = femaleRanking(model, all);
    expect(rk[0].trovan).toBe('A1');
    expect(rk[0].desoves).toBe(3);
    expect(Math.round(rk[0].intervaloPromedio)).toBe(8);  // (10+5)/2 = 7.5 ≈ 8
  });

  it('historial completo de una hembra (all-time)', () => {
    const h = femaleHistory(model, 'A1');
    expect(h.totalDesoves).toBe(3);
    expect(h.intervals).toEqual([10, 5]);
    expect(h.intervaloMin).toBe(5);
    expect(h.intervaloMax).toBe(10);
    expect(h.rec.sala).toBe('S1');
  });

  it('intervalsOf calcula diferencias en días', () => {
    const d = [new Date(2026, 5, 1), new Date(2026, 5, 11), new Date(2026, 5, 16)];
    expect(intervalsOf(d)).toEqual([10, 5]);
  });
});

describe('maduracion.data · nunca desovaron', () => {
  it('lista hembras vivas sin desoves', () => {
    const never = neverSpawned(model, all);
    expect(never.map((r) => r.trovan)).toEqual(['A5']);   // A4 está muerta → excluida
  });
});

describe('maduracion.data · intervalos de recuperación', () => {
  it('agrega intervalos y arma histograma', () => {
    const rec = recoveryDistribution(model, all);
    expect(rec.intervals.sort((a, b) => a - b)).toEqual([5, 10]);
    expect(rec.hembrasConIntervalo).toBe(1);              // solo A1 tiene ≥2 desoves
    expect(rec.porDia.reduce((s, b) => s + b.n, 0)).toBe(2);
  });
});

describe('maduracion.data · distribución de estados', () => {
  it('clasifica fallecida/transferida/activa/inactiva', () => {
    const sd = stateDistribution(model, all);
    expect(sd.fallecida).toBe(1);                          // A4
    // A1, A2 y A3 desovaron en junio (dentro de ventana) → activas. A3 ADEMÁS fue
    // transferida el 18/06, pero producir pesa más que reubicar: 'activa' tiene
    // precedencia (antes salía 'transferida' y su desove desaparecía del recuento).
    expect(sd.activa).toBe(3);
    // Nadie queda como 'transferida': la única reubicada de la ventana también desovó.
    expect(sd.transferida).toBe(0);
    // A5 viva, sin desove, sin transferencia → inactiva.
    expect(sd.inactiva).toBe(1);
    expect(sd.activa + sd.inactiva + sd.transferida + sd.fallecida).toBe(5);
  });

  it("'transferida' sigue existiendo para la reubicada que NO desovó en la ventana", () => {
    const m = buildReproModel(
      [{ 'Trovan ID': 'T9', 'Sala actual': 'S1', 'Tanque actual': 'T2', Estado: 'Vivo', 'Fecha ingreso': '2026-05-01' }],
      [{ 'Trovan ID': 'T9', Fecha: '2026-06-20', Tipo: 'Mortalidad' }],   // ancla la referencia sin ser desove
      [{ 'TR-ID': 'TR-1', Fecha: '2026-06-18', Tipo: 'Traslado', 'Trovan ID': 'T9', 'Sala origen': 'S1', 'Tanque origen': 'T1', 'Sala destino': 'S1', 'Tanque destino': 'T2' }],
    );
    expect(classifyFemale(m.byTrovan.get('T9'), m, m.dataMaxDate)).toBe('transferida');
  });
});

describe('maduracion.data · mortalidad y tendencias', () => {
  it('desglosa mortalidad por sala y tanque', () => {
    const m = mortalityBreakdown(model, all);
    expect(m.total).toBe(1);
    expect(m.porSala[0]).toEqual({ key: 'S2', n: 1 });
  });

  it('tendencias mensuales devuelven series alineadas', () => {
    const tr = trends(model, all, 'month');
    expect(tr.labels.length).toBe(tr.desoves.length);
    expect(tr.desoves.reduce((a, b) => a + b, 0)).toBe(5);
    expect(tr.mortalidad.reduce((a, b) => a + b, 0)).toBe(1);
  });

  it('la fertilidad de tendencias NUNCA supera 100 % aunque las desovadoras se hayan trasladado', () => {
    // 3 hembras desovan en T1 en junio y DESPUÉS se van a T9; en T1 solo queda X4.
    // Numerador por snapshot del evento (3) ÷ denominador por ubicación actual (1) = 300 %.
    const F = (t, tq) => ({ 'Trovan ID': t, 'Sala actual': 'S1', 'Tanque actual': tq, Estado: 'Vivo', 'Fecha ingreso': '2026-01-01' });
    const m = buildReproModel(
      [F('X1', 'T9'), F('X2', 'T9'), F('X3', 'T9'), F('X4', 'T1')],
      [
        { 'Trovan ID': 'X1', Fecha: '2026-06-05', Tipo: 'Desove' },
        { 'Trovan ID': 'X2', Fecha: '2026-06-06', Tipo: 'Desove' },
        { 'Trovan ID': 'X3', Fecha: '2026-06-07', Tipo: 'Desove' },
      ],
      ['X1', 'X2', 'X3'].map((t, i) => ({ 'TR-ID': 'TR' + i, Fecha: '2026-06-20', Tipo: 'Traslado', 'Trovan ID': t, 'Sala origen': 'S1', 'Tanque origen': 'T1', 'Sala destino': 'S1', 'Tanque destino': 'T9' })),
    );
    const tr = trends(m, makeFilter({ sala: 'S1', tanque: 'T1' }), 'month');
    tr.fertilidad.forEach((v) => expect(v).toBeLessThanOrEqual(100));
    // Las barras SÍ cuentan los 3 desoves donde ocurrieron (asimetría documentada en la
    // nota al pie del gráfico): ninguna de las que siguen en T1 desovó → 0 %.
    expect(tr.desoves.reduce((a, b) => a + b, 0)).toBe(3);
    expect(tr.fertilidad).toEqual([0]);
  });

  it('sin traslados, la fertilidad de tendencias NO cambia respecto al cálculo directo', () => {
    // Caso normal: cada desovadora sigue donde desovó → el acotado no debe alterar nada.
    const F = (t) => ({ 'Trovan ID': t, 'Sala actual': 'S1', 'Tanque actual': 'T1', Estado: 'Vivo', 'Fecha ingreso': '2026-01-01' });
    const m = buildReproModel(
      [F('N1'), F('N2'), F('N3'), F('N4')],
      [
        { 'Trovan ID': 'N1', Fecha: '2026-06-05', Tipo: 'Desove' },
        { 'Trovan ID': 'N2', Fecha: '2026-06-06', Tipo: 'Desove' },
      ],
      [],
    );
    const tr = trends(m, makeFilter({ sala: 'S1', tanque: 'T1' }), 'month');
    expect(tr.fertilidad).toEqual([50]);   // 2 desovadoras de 4 vivas
  });
});

describe('maduracion.data · calidad del dato de origen', () => {
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const hace = (n) => iso(new Date(Date.now() - n * 86400000));
  const matriz2 = [
    { 'Trovan ID': 'Y1', 'Sala actual': 'S1', 'Tanque actual': 'T1', Estado: 'Vivo', 'Fecha ingreso': '2026-01-01' },
    { 'Trovan ID': 'Y2', 'Sala actual': 'S1', 'Tanque actual': 'T1', Estado: 'Vivo', 'Fecha ingreso': '2026-01-01' },
  ];

  it('una fecha futura (año mal tecleado) NO arrastra la ventana de actividad', () => {
    const sano = buildReproModel(matriz2, [{ 'Trovan ID': 'Y1', Fecha: hace(10), Tipo: 'Desove' }], []);
    expect(stateDistribution(sano, {}).activa).toBe(1);
    // El MISMO dato + una fila con el año tecleado como 2062: antes dataMaxDate se iba a
    // 2062, la ventana de 45 días con él, y Y1 (que desovó hace 10 días) salía inactiva.
    const conTypo = buildReproModel(matriz2, [
      { 'Trovan ID': 'Y1', Fecha: hace(10), Tipo: 'Desove' },
      { 'Trovan ID': 'Y2', Fecha: '2062-06-01', Tipo: 'Mortalidad' },
    ], []);
    expect(stateDistribution(conTypo, {}).activa).toBe(1);
    expect(conTypo.dataMaxDate.getFullYear()).toBeLessThan(2062);
    expect(conTypo.futureEvents.length).toBe(1);
    expect(conTypo.futureEvents[0].trovan).toBe('Y2');
  });

  it('el mes de un evento futuro NO se ofrece en el stepper de período', () => {
    const m = buildReproModel(matriz2, [
      { 'Trovan ID': 'Y1', Fecha: hace(10), Tipo: 'Desove' },
      { 'Trovan ID': 'Y2', Fecha: '2062-06-01', Tipo: 'Mortalidad' },
    ], []);
    expect(m.months).not.toContain('2062-06');
    expect(m.months.length).toBeGreaterThan(0);   // los meses reales siguen ahí
    // El evento no se oculta: sigue contando en "Todo el histórico".
    expect(m.mortalidades.length).toBe(1);
  });

  it('sin fechas futuras, futureEvents queda vacío', () => {
    const m = buildReproModel(matriz2, [{ 'Trovan ID': 'Y1', Fecha: hace(3), Tipo: 'Desove' }], []);
    expect(m.futureEvents).toEqual([]);
  });

  it('reporta los Trovan repetidos en MATRIZ (antes se descartaban en silencio)', () => {
    const m = buildReproModel([
      { 'Trovan ID': 'Z1', 'Sala actual': 'S1', 'Tanque actual': 'T1', Estado: 'Vivo' },
      { 'Trovan ID': 'Z1', 'Sala actual': 'S2', 'Tanque actual': 'T5', Estado: 'Vivo' },
      { 'Trovan ID': 'Z2', 'Sala actual': 'S1', 'Tanque actual': 'T1', Estado: 'Vivo' },
    ], [], []);
    expect(m.females.length).toBe(2);              // se conserva la PRIMERA de cada Trovan
    expect(m.byTrovan.get('Z1').tanque).toBe('T1');
    expect(m.duplicateTrovans).toEqual(['Z1']);
  });

  it('sin repetidos, duplicateTrovans queda vacío', () => {
    expect(model.duplicateTrovans).toEqual([]);
  });
});

describe('maduracion.data · derivación de ubicación por Trovan (Bitácora sin Sala/Tanque)', () => {
  it('sin transferencias, atribuye el desove a la ubicación de la MATRIZ', () => {
    const m = buildReproModel(
      [{ 'Trovan ID': 'B1', 'Sala actual': 'S9', 'Tanque actual': 'T9', Estado: 'Vivo' }],
      [{ 'Trovan ID': 'B1', Fecha: '2026-06-05', Tipo: 'Desove' }],
      [],
    );
    expect(m.desoves[0].sala).toBe('S9');
    expect(m.desoves[0].tanque).toBe('T9');
    const stats = locationStats(m, makeFilter({}), 'tanque');
    expect(stats[0].key).toBe('S9 · T9');
    expect(stats[0].desoves).toBe(1);
  });

  it('con transferencia, reconstruye la ubicación vigente a la fecha del evento', () => {
    // B2 vive en T-nuevo (MATRIZ), transferida de T-viejo→T-nuevo el 10/06.
    const m = buildReproModel(
      [{ 'Trovan ID': 'B2', 'Sala actual': 'S1', 'Tanque actual': 'T-nuevo', Estado: 'Vivo' }],
      [
        { 'Trovan ID': 'B2', Fecha: '2026-06-05', Tipo: 'Desove' }, // ANTES de la transferencia → T-viejo
        { 'Trovan ID': 'B2', Fecha: '2026-06-15', Tipo: 'Desove' }, // DESPUÉS → T-nuevo
      ],
      [{ 'TR-ID': 'TR-000001', Fecha: '2026-06-10', Tipo: 'Traslado', 'Trovan ID': 'B2', 'Sala origen': 'S1', 'Tanque origen': 'T-viejo', 'Sala destino': 'S1', 'Tanque destino': 'T-nuevo' }],
    );
    const byDate = [...m.desoves].sort((a, b) => a.date - b.date);
    expect(byDate[0].tanque).toBe('T-viejo');   // evento previo a la transferencia
    expect(byDate[1].tanque).toBe('T-nuevo');   // evento posterior
  });

  it('cruza el Trovan sin importar mayúsculas/minúsculas (caso mixto legado)', () => {
    // MATRIZ en mayúsculas (write-side actual) vs Bitácora/Transferencia en minúsculas
    // (fila legada antes de que la captura forzara mayúsculas). Deben cruzar igual.
    const m = buildReproModel(
      [{ 'Trovan ID': 'ABC123DEF0', 'Sala actual': 'S1', 'Tanque actual': 'T5', Estado: 'Vivo' }],
      [{ 'Trovan ID': 'abc123def0', Fecha: '2026-06-05', Tipo: 'Desove' }],
      [],
    );
    expect(m.desoves).toHaveLength(1);
    expect(m.desoves[0].sala).toBe('S1');       // ubicación derivada de la MATRIZ pese al caso distinto
    expect(m.desoves[0].tanque).toBe('T5');
    expect([...m.byTrovan.keys()]).toEqual(['ABC123DEF0']);
    expect(femaleHistory(m, 'abc123def0').totalDesoves).toBe(1); // consulta por caso mixto también resuelve
  });
});

describe('maduracion.data · robustez con datos como los reales', () => {
  it('acepta fechas dd/mm/yyyy (formato del Sheet) en todas las series', () => {
    const m = buildReproModel(
      [{ 'Trovan ID': 'C1', 'Sala actual': 'S1', 'Tanque actual': 'T1', Estado: 'Vivo', 'Fecha ingreso': '01/05/2026' }],
      [
        { 'Trovan ID': 'C1', Fecha: '01/06/2026', Tipo: 'Desove' },
        { 'Trovan ID': 'C1', Fecha: '15/06/2026', Tipo: 'Desove' },
      ],
      [],
    );
    expect(m.months).toEqual(['2026-06']);
    const h = femaleHistory(m, 'C1');
    expect(h.intervals).toEqual([14]);          // 01→15 de junio
    const tr = trends(m, makeFilter({}), 'month');
    expect(tr.desoves.reduce((a, b) => a + b, 0)).toBe(2);
  });

  it('cuenta eventos de una hembra que está en Bitácora pero NO en la MATRIZ', () => {
    const m = buildReproModel(
      [],                                                    // sin altas
      [{ 'Trovan ID': 'X9', Fecha: '2026-06-01', Tipo: 'Desove' }],
      [],
    );
    const k = kpis(m, makeFilter({}));
    expect(k.desoves).toBe(1);                   // el desove se cuenta
    expect(k.totalHembras).toBe(0);              // pero no está en la población (MATRIZ)
    // Sin ubicación derivable → agrupa bajo "—".
    const stats = locationStats(m, makeFilter({}), 'tanque');
    expect(stats[0].key).toBe('—');
    // El ranking sí la lista.
    expect(femaleRanking(m, makeFilter({}))[0].trovan).toBe('X9');
  });

  it('degrada sin lanzar cuando faltan hojas (arrays vacíos)', () => {
    const m = buildReproModel([], [], []);
    expect(kpis(m, makeFilter({})).totalHembras).toBe(0);
    expect(trends(m, makeFilter({}), 'month').labels).toEqual([]);
    expect(stateDistribution(m, makeFilter({}))).toEqual({ activa: 0, inactiva: 0, transferida: 0, fallecida: 0 });
  });
});

describe('maduracion.data · utilidades de dominio', () => {
  it('lista salas y tanques presentes (cascada)', () => {
    expect(salasOf(model)).toEqual(['S1', 'S2']);
    // Lista tanques con hembras/eventos en la sala (no destinos históricos de transferencia).
    expect(tanquesOf(model, 'S1').sort()).toEqual(['T1', 'T2']);
  });
  /* Pauta 10 (2026-10-22, usuario) · un tanque es sala + número. «Tanque 1» sin sala juntaba el de la Sala 1 y el de la
     Sala 4: el desplegable lo daba una vez y el filtro comparaba sólo el número. */
  it('🔴 sin sala no hay tanques que elegir, y un tanque sin sala no filtra (no junta dos tanques físicos)', () => {
    const m = buildReproModel([
      { 'Trovan ID': 'P1', 'Sala actual': 'Sala 1', 'Tanque actual': 'Tanque 1', Estado: 'Vivo', 'Fecha ingreso': '2026-05-01' },
      { 'Trovan ID': 'P2', 'Sala actual': 'Sala 4', 'Tanque actual': 'Tanque 1', Estado: 'Vivo', 'Fecha ingreso': '2026-05-01' },
      { 'Trovan ID': 'P3', 'Sala actual': 'Sala 4', 'Tanque actual': 'Tanque 2', Estado: 'Vivo', 'Fecha ingreso': '2026-05-01' },
    ], [], []);
    expect(tanquesOf(m, null)).toEqual([]);
    expect(tanquesOf(m, 'Sala 4')).toEqual(['Tanque 1', 'Tanque 2']);
    expect(makeFilter({ tanque: 'Tanque 1' }).tanque).toBeNull();
    expect(kpis(m, makeFilter({ tanque: 'Tanque 1' })).vivas).toBe(3);                    // sin sala: todas, no 2 de 2 salas
    expect(kpis(m, makeFilter({ sala: 'Sala 4', tanque: 'Tanque 1' })).vivas).toBe(1);   // sala + número: el suyo
  });
  it('monthLabel y locKey formatean', () => {
    expect(monthLabel('2026-06')).toBe('junio 2026');
    expect(locKey('S1', 'T1')).toBe('S1 · T1');
    expect(locKey('', '')).toBe('— · —');
  });
});

describe('maduracion.data · fechas imposibles en las hojas de origen', () => {
  // El día 32 no existe: `new Date` lo desbordaba al 1 de FEBRERO, así que el desove se
  // contabilizaba en el mes siguiente y el aviso de "fechas futuras" no lo cazaba, porque
  // una fecha desbordada no queda en el futuro.
  const mtz = [
    { 'Trovan ID': 'B1', 'Sala actual': 'S1', 'Tanque actual': 'T1', Estado: 'Vivo', 'Fecha ingreso': '01/01/2026' },
    { 'Trovan ID': 'B2', 'Sala actual': 'S1', 'Tanque actual': 'T1', Estado: 'Vivo', 'Fecha ingreso': '01/01/2026' },
  ];
  const bit = [
    { 'Trovan ID': 'B1', Fecha: '20/01/2026', Tipo: 'Desove' },
    { 'Trovan ID': 'B1', Fecha: '32/01/2026', Tipo: 'Desove' },   // imposible
    { 'Trovan ID': 'B2', Fecha: '10/02/2026', Tipo: 'Desove' },
  ];

  it('el desove con día imposible NO se cuenta en el mes siguiente', () => {
    const m = buildReproModel(mtz, bit, []);
    expect(m.desoves.map((d) => d.date.getMonth())).toEqual([0, 1]);   // enero y febrero
    const t = trends(m, makeFilter({}), 'month');
    // Antes: [1, 2] — el desove de "32 de enero" engordaba febrero.
    expect(t.desoves).toEqual([1, 1]);
  });

  it('la fila descartada se REPORTA en vez de desaparecer en silencio', () => {
    const m = buildReproModel(mtz, bit, []);
    expect(m.invalidDates).toHaveLength(1);
    expect(m.invalidDates[0]).toMatchObject({ hoja: 'Bitácora', trovan: 'B1', fecha: '32/01/2026' });
    // Y sigue sin ser un "evento futuro": son dos avisos distintos y no deben confundirse.
    expect(m.futureEvents).toHaveLength(0);
  });

  it('recoge también las fechas imposibles de MATRIZ y de Transferencias', () => {
    const m = buildReproModel(
      [{ 'Trovan ID': 'C1', 'Sala actual': 'S1', Estado: 'Vivo', 'Fecha ingreso': '31/02/2026' }],
      [],
      [{ 'TR-ID': 'TR-1', 'Trovan ID': 'C1', Fecha: '15/13/2026', 'Sala destino': 'S2' }],
    );
    expect(m.invalidDates.map((b) => b.hoja).sort()).toEqual(['MATRIZ', 'Transferencias']);
  });

  it('sin fechas imposibles, invalidDates queda vacío', () => {
    expect(buildReproModel(mtz, [bit[0], bit[2]], []).invalidDates).toEqual([]);
  });
});

describe('maduracion.data · la fila «—» de eventos sin ubicación resoluble', () => {
  // XXX9 aparece en Bitácora pero NO en la MATRIZ, así que su desove no tiene ubicación y
  // cae en la fila «—». El guard que evita crear filas fantasma dejaba fuera del denominador
  // a las hembras vivas sin tanque, así que esa fila salía SIEMPRE al 100 % de fertilidad.
  const mtz = [
    { 'Trovan ID': 'D1', 'Sala actual': 'S1', 'Tanque actual': 'T1', Estado: 'Vivo' },
    { 'Trovan ID': 'D2', 'Sala actual': 'S1', 'Tanque actual': '', Estado: 'Vivo' },
    { 'Trovan ID': 'D3', 'Sala actual': 'S1', 'Tanque actual': '', Estado: 'Vivo' },
  ];
  const bit = [
    { 'Trovan ID': 'D1', Fecha: '10/01/2026', Tipo: 'Desove' },
    { 'Trovan ID': 'XXX9', Fecha: '11/01/2026', Tipo: 'Desove' },
  ];

  it('cuenta también a las hembras vivas sin ubicar en su denominador', () => {
    const fila = locationStats(buildReproModel(mtz, bit, []), makeFilter({}), 'tanque').find((r) => r.key === '—');
    expect(fila).toBeTruthy();
    expect(fila.spawners).toBe(1);
    expect(fila.hembras).toBe(3);          // la desovadora + las 2 vivas sin tanque
    expect(fila.fertilidad).toBeCloseTo(100 / 3, 6);   // antes: 100 %
  });

  it('un tanque real no cambia: la corrección no se derrama sobre el resto', () => {
    const fila = locationStats(buildReproModel(mtz, bit, []), makeFilter({}), 'tanque').find((r) => r.key === 'S1 · T1');
    expect(fila.hembras).toBe(1);
    expect(fila.fertilidad).toBe(100);
  });

  it('sin eventos sin ubicación NO se inventa la fila «—»', () => {
    // Las mismas hembras sin tanque, pero ya sin el evento huérfano: el guard debe seguir
    // evitando la fila fantasma, que era su propósito original.
    const stats = locationStats(buildReproModel(mtz, [bit[0]], []), makeFilter({}), 'tanque');
    expect(stats.map((r) => r.key)).toEqual(['S1 · T1']);
  });
});

/* ── ♻ MICROCHIPS RECICLADOS (2026-09-14) ──────────────────────────────────────
   Desde que el alta admite el microchip de una hembra muerta, un Trovan ID es de un CHIP y la
   MATRIZ puede tener varias hembras suyas. Si el tablero siguiera contando chips, la nueva heredaría
   los desoves, el lote y el código de la anterior, y las dos contarían como una sola hembra.
   La hembra NUEVA va ARRIBA en la hoja a propósito: el orden de la hoja no puede decidir. */
describe('maduracion.data · ♻ un chip reciclado son hembras distintas', () => {
  const CHIP = '0007219380';
  const VIEJA = { 'Trovan ID': CHIP, Lote: 'L12', 'Código genético': 'G01', 'Sala actual': 'S1', 'Tanque actual': 'T1',
    Estado: 'Muerto', 'Fecha ingreso': '2026-01-05', 'Fecha muerte': '2026-07-08' };
  const NUEVA = { 'Trovan ID': CHIP, Lote: 'L20', 'Código genético': 'G07', 'Sala actual': 'S3', 'Tanque actual': 'T4',
    Estado: 'Vivo', 'Fecha ingreso': '2026-08-01' };
  const ANTERIOR = CHIP + '·2026-01-05';
  const BIT = [
    { 'Trovan ID': CHIP, Fecha: '2026-06-01', Tipo: 'Desove', Sala: 'S1', Tanque: 'T1' },
    { 'Trovan ID': CHIP, Fecha: '20/06/2026', Tipo: 'Desove', Sala: 'S1', Tanque: 'T1' },   // del store: dd/mm/yyyy
    { 'Trovan ID': CHIP, Fecha: '2026-07-08', Tipo: 'Mortalidad', Sala: 'S1', Tanque: 'T1' },
    { 'Trovan ID': CHIP, Fecha: '2026-08-10', Tipo: 'Desove', Sala: 'S3', Tanque: 'T4' },
  ];
  const m = buildReproModel([NUEVA, VIEJA], BIT, []);

  it('🔴 son DOS hembras y NO un Trovan repetido: la que lleva hoy el chip se llama como él', () => {
    expect(m.females).toHaveLength(2);
    expect(m.duplicateTrovans).toEqual([]);
    expect(m.byTrovan.get(CHIP).lote).toBe('L20');
    expect(m.byTrovan.get(ANTERIOR).lote).toBe('L12');
    expect(m.byTrovan.get(ANTERIOR).chip).toBe(CHIP);
  });

  it('🔴 cada evento es de la hembra que había ingresado en su fecha, con SU lote y SU código', () => {
    expect(m.desoves.map((e) => [e.trovan, e.lote, e.codigo])).toEqual([
      [ANTERIOR, 'L12', 'G01'], [ANTERIOR, 'L12', 'G01'], [CHIP, 'L20', 'G07']]);
    expect(m.mortalidades.map((e) => e.trovan)).toEqual([ANTERIOR]);
  });

  it('🔴 los indicadores cuentan hembras, no chips', () => {
    const k = kpis(m, all);
    expect(k.totalHembras).toBe(2);
    expect(k.vivas).toBe(1);
    expect(k.muertas).toBe(1);
    expect(k.spawners).toBe(2);
    expect(femaleHistory(m, CHIP).totalDesoves).toBe(1);
    expect(femaleHistory(m, ANTERIOR).totalDesoves).toBe(2);
    expect(femaleRanking(m, all).map((r) => [r.trovan, r.desoves])).toEqual([[ANTERIOR, 2], [CHIP, 1]]);
  });

  it('🔴 la hembra nueva que aún no desovó sale en «nunca han desovado», aunque la anterior sí desovara', () => {
    const sinNuevo = buildReproModel([NUEVA, VIEJA], BIT.slice(0, 3), []);
    expect(neverSpawned(sinNuevo, all).map((r) => r.trovan)).toEqual([CHIP]);
  });

  it('el filtro por lote alcanza los eventos de la hembra correcta', () => {
    expect(kpis(m, makeFilter({ lote: 'L12' })).desoves).toBe(2);
    expect(kpis(m, makeFilter({ lote: 'L20' })).desoves).toBe(1);
  });

  it('una transferencia es de la hembra de su fecha', () => {
    const tr = buildReproModel([NUEVA, VIEJA], [], [
      { 'TR-ID': 'TR-000001', Fecha: '2026-03-01', Tipo: 'Traslado', 'Trovan ID': CHIP, 'Sala origen': 'S1', 'Tanque origen': 'T0', 'Sala destino': 'S1', 'Tanque destino': 'T1' },
      { 'TR-ID': 'TR-000009', Fecha: '2026-08-05', Tipo: 'Traslado', 'Trovan ID': CHIP, 'Sala origen': 'S2', 'Tanque origen': 'T8', 'Sala destino': 'S3', 'Tanque destino': 'T4' },
    ]);
    expect(tr.movByTrovan.get(ANTERIOR).map((x) => x.trId)).toEqual(['TR-000001']);
    expect(tr.movByTrovan.get(CHIP).map((x) => x.trId)).toEqual(['TR-000009']);
  });

  it('un evento SIN Sala/Tanque deriva la ubicación de la hembra de su fecha, no de la de hoy', () => {
    const d = buildReproModel([NUEVA, VIEJA], [{ 'Trovan ID': CHIP, Fecha: '2026-06-01', Tipo: 'Desove' }], []);
    expect([d.desoves[0].sala, d.desoves[0].tanque]).toEqual(['S1', 'T1']);
  });

  /* 🔑 2026-09-16 · ESTA PRUEBA DECÍA LO CONTRARIO, y se reescribe porque cambió la regla: la
     identidad es la CUATERNA (Trovan · Piscina · Código genético · Lote), así que dos hembras VIVAS
     del mismo chip en lotes distintos son dos individuos, no un dato repetido. Dejarlas marcadas
     como duplicadas habría llenado esta vista de avisos falsos en cuanto el alta las admitiera. */
  it('🔴 dos hembras VIVAS con el mismo chip YA NO son un repetido: son dos, y cuentan las dos', () => {
    const otraViva = Object.assign({}, NUEVA, { 'Fecha ingreso': '2026-09-01', Lote: 'L99' });
    const r = buildReproModel([otraViva, NUEVA], [], []);
    expect(r.duplicateTrovans).toEqual([]);
    expect(r.females).toHaveLength(2);
  });

  it('🔴 y el repetido DE VERDAD —la misma cuaterna dos veces— se sigue avisando', () => {
    /* El fixture distingue: es el caso de arriba con el MISMO lote en las dos filas. */
    const clonada = Object.assign({}, NUEVA, { 'Fecha ingreso': '2026-09-01' });
    const r = buildReproModel([clonada, NUEVA], [], []);
    expect(r.duplicateTrovans).toEqual([CHIP]);
    expect(r.females).toHaveLength(1);
  });

  it('🔴 con las fechas de la MATRIZ como las trae el store (dd/mm/yyyy) sale exactamente lo mismo', () => {
    // El store del tablero lee el XLSX con dateNF 'dd/mm/yyyy': comparar esas fechas como TEXTO pondría
    // «01/08/2026» antes que «05/01/2026» y encadenaría a las hembras al revés.
    const store = (o) => Object.assign({}, o, { 'Fecha ingreso': o['Fecha ingreso'].split('-').reverse().join('/'),
      'Fecha muerte': o['Fecha muerte'] ? o['Fecha muerte'].split('-').reverse().join('/') : '' });
    const s = buildReproModel([store(NUEVA), store(VIEJA)], BIT, []);
    expect(s.duplicateTrovans).toEqual([]);
    expect(s.desoves.map((e) => [e.trovan, e.lote])).toEqual(m.desoves.map((e) => [e.trovan, e.lote]));
    expect(s.byTrovan.get(CHIP).lote).toBe('L20');
  });

  /* 🔑 2026-09-16 · también se reescribe: las FECHAS dejaron de decidir quién es quién. Una hembra
     que ingresa el mismo día de la muerte de la anterior es otro individuo si su cuaterna lo es. */
  it('🔴 la FECHA ya no decide: ingresar el mismo día de la muerte de la anterior no la hace repetida', () => {
    const mismoDia = Object.assign({}, NUEVA, { 'Fecha ingreso': '2026-07-08' });
    const r = buildReproModel([VIEJA, mismoDia], [], []);
    expect(r.duplicateTrovans).toEqual([]);
    expect(r.females).toHaveLength(2);
  });
});

/* 🔴 2026-09-22 · EL CHIP NO PASA A LA NUEVA HASTA LA MUERTE DE LA ANTERIOR. La fecha de ingreso es la del LOTE: el lote
   del 29-08 recibió chips de hembras que murieron del 06 al 10-09, y «la de ingreso más reciente» ponía esas muertes en
   las nuevas, VIVAS (también en el cruce de 🩺 Calidad del dato). Arriba la anterior muere ANTES del ingreso de la
   nueva, y ahí las dos reglas dan lo mismo: por eso no se veía. */
describe('maduracion.data · ♻ el chip no pasa a la nueva hasta la muerte de la anterior', () => {
  const CHIP = '0007219380';
  const ANT = { 'Trovan ID': CHIP, Lote: 'L12', 'Código genético': 'G01', 'Sala actual': 'S1', 'Tanque actual': 'T13',
    Estado: 'Muerto', 'Fecha ingreso': '2026-06-27', 'Fecha muerte': '2026-09-06' };
  const NUEVA = { 'Trovan ID': CHIP, Lote: 'L20', 'Código genético': 'G07', 'Sala actual': 'S4', 'Tanque actual': 'T3',
    Estado: 'Vivo', 'Fecha ingreso': '2026-08-29' };
  const m = buildReproModel([ANT, NUEVA], [
    { 'Trovan ID': CHIP, Fecha: '2026-09-06', Tipo: 'Mortalidad', Sala: 'S1', Tanque: 'T13' },
    { 'Trovan ID': CHIP, Fecha: '2026-09-07', Tipo: 'Desove', Sala: 'S4', Tanque: 'T3' },
  ], []);
  it('🔴 la muerte de la anterior es suya aunque la nueva hubiera ingresado antes; lo del día siguiente, de la nueva', () => {
    expect(m.mortalidades.map((e) => [e.trovan, e.lote])).toEqual([[CHIP + '·2026-06-27', 'L12']]);
    expect(m.desoves.map((e) => [e.trovan, e.lote])).toEqual([[CHIP, 'L20']]);
  });

  /* 🔴 7b (usuario, 2026-09-24) · «el sistema no debe atribuirle desoves a un organismo muerto». El DÍA de la muerte
     sólo es suya la mortalidad; el desove y el traslado de ese día son de la nueva, viva. Es el caso real que la sonda
     de transferencias tenía por conocido (desove de la nueva el 10-09, el día en que murió la anterior). */
  const mismoDia = buildReproModel([ANT, NUEVA], [
    { 'Trovan ID': CHIP, Fecha: '2026-09-06', Tipo: 'Mortalidad', Sala: 'S1', Tanque: 'T13' },
    { 'Trovan ID': CHIP, Fecha: '2026-09-06', Tipo: 'Desove', Sala: 'S4', Tanque: 'T3' },
  ], [
    { 'TR-ID': 'TR-000501', Fecha: '2026-09-06', Tipo: 'Traslado', 'Trovan ID': CHIP, 'Sala origen': 'S4', 'Tanque origen': 'T3',
      'Sala destino': 'S4', 'Tanque destino': 'T5' },
  ]);
  it('🔴 7b · el día de esa muerte: la mortalidad, de la anterior; el desove y el traslado, de la nueva', () => {
    expect(mismoDia.mortalidades.map((e) => [e.trovan, e.lote])).toEqual([[CHIP + '·2026-06-27', 'L12']]);
    expect(mismoDia.desoves.map((e) => [e.trovan, e.lote])).toEqual([[CHIP, 'L20']]);
    expect(mismoDia.movimientos.map((e) => e.trovan)).toEqual([CHIP]);
  });
});
