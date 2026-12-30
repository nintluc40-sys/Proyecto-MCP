/* ============================================================
   PLANTA · estado de cada módulo y tanque (tanda 2): las reglas de la Vista Ejecutiva, en la maqueta
   Datos FICTICIOS (corridas 880–905; ningún dato real): un módulo en cultivo con un tanque de cada
   estado, uno con la corrida despachada entera, uno en desinfección y uno sin datos.
   ============================================================ */
import { describe, it, expect, beforeAll } from 'vitest';
import { store } from '../../core/store.js';
import { estadoPlanta, estadoPlantaPorPartes, cronogramaPlanta, duracionTipica } from './estado.js';
import { LARV } from './plano.js';

const L = (o) => ({ _SheetOrigin: 'Larvicultura', ...o });
const CT = (o) => ({ _SheetOrigin: 'Control_Tanque M07', ...o });
const larv = (mod, cor, tq, fecha, pob, est, extra = {}) => L({ Fecha: fecha, Corrida: cor, 'Módulo': mod, Tanque: tq, 'Población': pob, 'Estadío': est, ...extra });

let E;
beforeAll(() => {
  const filas = [
    // M07 · corrida vieja (880) que NO debe contar, y la actual (900)
    larv('M07', '880', 'TQ 9', '01/06/2026', 1000, 'PL12'),
    larv('M07', '900', 'TQ 1', '01/09/2026', 100000, 'PL6'), larv('M07', '900', 'TQ 1', '05/09/2026', 90000, 'PL8'),
    larv('M07', '900', 'TQ 2', '01/09/2026', 100000, 'PL6'), larv('M07', '900', 'TQ 2', '05/09/2026', 95000, 'PL8'),
    larv('M07', '900', 'TQ 3', '01/09/2026', 100000, 'PL6'), larv('M07', '900', 'TQ 3', '05/09/2026', 0, 'PL8', { Observaciones: 'Agrupado con TQ 1' }),
    larv('M07', '900', 'TQ 4', '01/09/2026', 100000, 'PL6'), larv('M07', '900', 'TQ 4', '05/09/2026', 80000, 'PL12', { Destino: 'Piscina 1' }),
    CT({ Fecha: '05/09/2026', Corrida: '900', 'Módulo': 'M07', Tanque: 'TQ 1', OD: 5.6, Temperatura: 32 }),
    CT({ Fecha: '05/09/2026', Corrida: '900', 'Módulo': 'M07', Tanque: 'TQ 2', OD: 2.1, Temperatura: 32 }),
    // M09 · corrida 890 despachada en sus 2 tanques reales
    larv('M09', '890', 'TQ 1', '01/09/2026', 1000, 'PL12', { Destino: 'Piscina 2' }),
    larv('M09', '890', 'TQ 2', '01/09/2026', 1000, 'PL12', { Biomasa: '10' }),
    // M03 · desinfección de la corrida 905 sin siembra todavía
    { _SheetOrigin: 'Registro_Desinfección', 'Tipo de Registro': 'Desinfección de módulo larvicultura', 'Módulo': 'M03', Corrida: '905', Fecha: '03/10/2026' },
    // CIO no está en el plano: no debe colarse en ningún módulo
    larv('CIO', '900', 'TQ 1', '05/09/2026', 500, 'Z2'),
  ];
  store.globalData = filas;
  E = estadoPlanta();
});

describe('estado · módulo en cultivo (M7)', () => {
  it('usa la corrida más alta del módulo y su estadío más avanzado, con la etapa del Supervisor', () => {
    const m = E.modulos.M7;
    expect(m.estado).toBe('cultivo');
    expect(m.corrida).toBe('900');
    expect(m.estadio).toBe('PL12');
    expect(m.etapa.key).toBe('cosecha');
    expect(m.despachando).toBe(true);
  });

  it('cada tanque toma su estado: cultivo con etapa, alerta como marca, agrupado, despachado y vacío', () => {
    const t = E.modulos.M7.tanques;
    expect(t[1]).toMatchObject({ estado: 'cultivo', nombre: 'TQ 1', alerta: false });
    expect(t[1].etapa.key).toBe('crecimiento');                       // PL8 → Crecimiento
    expect(t[2]).toMatchObject({ estado: 'cultivo', alerta: true, motivos: ['OD'] });
    expect(t[2].etapa.key).toBe('crecimiento');                       // la alerta NO cambia su etapa
    expect(t[3].estado).toBe('agrupado');
    expect(t[4].estado).toBe('despachado');
    expect(t[9].estado).toBe('vacio');                                // estaba en la corrida 880, no en la actual
    expect(Object.keys(t)).toHaveLength(10);                          // M7 tiene 10 tanques en el plano
  });

  it('la cuenta del módulo cuadra con sus tanques', () => {
    expect(E.modulos.M7.cuenta).toEqual({ cultivo: 2, vacio: 6, despachado: 1, fuera: 1, alerta: 1 });
  });
});

describe('estado · siembra de la corrida (la de la tabla Producción Omarsa)', () => {
  it('fecha promedio, tanques sembrados y nauplios; la corrida vieja no cuenta', () => {
    const sb = E.modulos.M7.siembra;
    expect(sb).toMatchObject({ tanques: 4, nauplios: 400000 });
    expect(sb.fecha.getFullYear()).toBe(2026);
    expect([sb.fecha.getMonth(), sb.fecha.getDate()]).toEqual([8, 1]);
  });

  it('también en la corrida despachada', () => {
    expect(E.modulos.M9.siembra).toMatchObject({ tanques: 2, nauplios: 2000 });
  });
});

describe('estado · un mes pasado del selector (las corridas de ese mes, como el Supervisor)', () => {
  let P;
  beforeAll(() => { P = estadoPlanta(['890']); });

  it('la corrida despachada entera NO se vacía: sus tanques salen despachados, con su resultado', () => {
    const m = P.modulos.M9;
    expect(m).toMatchObject({ estado: 'despachado', corrida: '890' });
    expect([m.tanques[1].estado, m.tanques[2].estado]).toEqual(['despachado', 'despachado']);
    expect(m.resultado).toMatchObject({ poblacion: 2000 });
  });

  it('un módulo sin corrida en ese mes queda sin datos; la desinfección en curso no aplica', () => {
    expect(P.modulos.M7.estado).toBe('sin-datos');
    expect(P.modulos.M3.estado).toBe('sin-datos');
  });

  it('el corte del mes elige la corrida de ESE mes aunque el módulo tenga otras más nuevas', () => {
    const V = estadoPlanta(['880']);
    expect(V.modulos.M7).toMatchObject({ corrida: '880', estado: 'cultivo' });
    expect(V.modulos.M7.tanques[9]).toMatchObject({ estado: 'cultivo', estadio: 'PL12' });
  });
});

describe('estado · por partes (punto 5, 2026-10-06): cede el turno entre módulo y módulo y da LO MISMO', () => {
  it('hoy y un mes pasado: idéntico a estadoPlanta; cede una vez por módulo', async () => {
    let cedidas = 0;
    const ceder = () => { cedidas++; return Promise.resolve(); };
    expect(await estadoPlantaPorPartes(undefined, ceder)).toEqual(estadoPlanta());
    expect(cedidas).toBe(LARV.length);
    expect(await estadoPlantaPorPartes(['890'], ceder)).toEqual(estadoPlanta(['890']));
    expect(cedidas).toBe(2 * LARV.length);
  });
});

describe('estado · otros casos', () => {
  it('corrida despachada entera: el módulo queda vacío, con su corrida', () => {
    const m = E.modulos.M9;
    expect(m).toMatchObject({ estado: 'despachado', corrida: '890' });
    expect(Object.values(m.tanques).every((t) => t.estado === 'vacio')).toBe(true);
  });

  it('desinfección sin siembra: todo el módulo en pre-siembra', () => {
    const m = E.modulos.M3;
    expect(m).toMatchObject({ estado: 'desinfeccion', corrida: '905' });
    expect(Object.values(m.tanques).every((t) => t.estado === 'desinfeccion')).toBe(true);
  });

  it('módulo sin datos: vacío; y CIO no se cuela en ningún módulo del plano', () => {
    expect(E.modulos.M1.estado).toBe('sin-datos');
    expect(Object.values(E.modulos).map((m) => m.mod)).not.toContain('CIO');
  });

  it('el resumen suma los 112 tanques del plano', () => {
    const r = E.resumen;
    expect(r.total).toBe(112);
    expect(r.cultivo + r.vacio + r.despachado + r.fuera + r.desinfeccion).toBe(112);
    expect(r).toMatchObject({ cultivo: 2, despachado: 1, fuera: 1, alerta: 1, desinfeccion: 12 });
  });
});

describe('cronograma del ciclo (T3 de 📊 Análisis)', () => {
  it('en cultivo: de la siembra a hoy en tramos por etapa (la del estadío más avanzado de cada día), con el despacho', () => {
    const C = cronogramaPlanta(E.modulos, '2026-10-06');
    expect(C.hasta).toBe('2026-10-06');
    const m7 = C.modulos.M7;
    expect(m7).toMatchObject({ tipo: 'cultivo', corrida: '900', inicio: '2026-09-01', fin: '2026-10-06', dias: E.modulos.M7.dias, estadio: 'PL12',
      despacho: { desde: '2026-09-05', hasta: '2026-09-05' } });
    expect(m7.tramos.map((t) => [t.key, t.desde, t.hasta, t.dias])).toEqual([['transferencia', '2026-09-01', '2026-09-04', 4], ['cosecha', '2026-09-05', '2026-10-06', 32]]);
  });
  it('despachado entero: termina en su despacho; desinfección con su última fecha; sin corrida', () => {
    const C = cronogramaPlanta(E.modulos, '2026-10-06').modulos;
    expect(C.M9).toMatchObject({ tipo: 'despachado', corrida: '890', inicio: '2026-09-01', fin: '2026-09-01', dias: 1, despacho: { desde: '2026-09-01', hasta: '2026-09-01' } });
    expect(C.M9.tramos.map((t) => [t.key, t.dias])).toEqual([['cosecha', 1]]);
    expect(C.M3).toEqual({ tipo: 'desinfeccion', corrida: '905', ultimo: '2026-10-03' });
    expect(C.M1).toEqual({ tipo: 'sin' });
  });
  it('un mes pasado se ve como estaba a su cierre: las filas posteriores no cuentan', () => {
    const C = cronogramaPlanta(E.modulos, '2026-09-03').modulos;
    expect(C.M7).toMatchObject({ tipo: 'cultivo', fin: '2026-09-03', dias: 1, estadio: 'PL6', despacho: null });
    expect(C.M7.tramos.map((t) => [t.key, t.desde, t.hasta])).toEqual([['transferencia', '2026-09-01', '2026-09-03']]);
    expect(C.M3.ultimo).toBe(null);   // desinfectado DESPUÉS del cierre
    expect(cronogramaPlanta(E.modulos, '2026-08-31').modulos.M9).toEqual({ tipo: 'sin', corrida: '890' });
  });
  it('sin corridas anteriores despachadas no hay duración típica; despachado, tampoco hace falta', () => {
    const C = cronogramaPlanta(E.modulos, '2026-10-06').modulos;
    expect(C.M7.ciclo).toBe(null);
    expect(C.M9.ciclo).toBe(null);
  });
});

describe('duracionTipica: cuánto dura un ciclo en un módulo (F3 pieza 4, 2026-11-02)', () => {
  const dma = (iso) => iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4);
  const masDias = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  /** Una corrida: su siembra y, el último día, su despacho. */
  const corrida = (cor, ini, dias, despachada = true) => [
    larv('M07', cor, 'TQ 1', dma(ini), 1000, 'PL6'),
    larv('M07', cor, 'TQ 1', dma(masDias(ini, dias - 1)), 900, 'PL12', despachada ? { Destino: 'Piscina 1' } : {}),
  ];
  // Las duraciones, de la más vieja a la más nueva: con la primera dentro, la mediana sería 20; la media de las seis, 24.
  const SEIS = [['801', '2026-01-01', 10], ['802', '2026-02-01', 20], ['803', '2026-03-01', 20], ['804', '2026-04-01', 20],
    ['805', '2026-05-01', 21], ['806', '2026-06-01', 21], ['807', '2026-07-01', 40]];
  const FILAS = SEIS.flatMap(([c, i, d]) => corrida(c, i, d));

  it('🔴 la mediana de las ÚLTIMAS seis despachadas, de su primer registro a su último despacho; con pares, redondeada', () => {
    expect(duracionTipica(FILAS, '900', '2026-10-30')).toEqual({ dias: 21, n: 6 });
  });
  it('🔴 no cuentan la corrida en curso ni las que no llegaron a despacharse', () => {
    // Tres corridas: sin el tope de seis, una de más se vería en `n` (con seis, la mediana de las últimas no se movía).
    const tres = ['2026-01-01', '2026-02-01', '2026-03-01'].flatMap((ini, i) => corrida(String(801 + i), ini, 5));
    expect(duracionTipica([...corrida('900', '2026-08-01', 40), ...tres], '900', '2026-10-30'), 'la de 40 días es la en curso').toEqual({ dias: 5, n: 3 });
    expect(duracionTipica([...corrida('808', '2026-08-01', 40, false), ...tres], '900', '2026-10-30'), 'la de 40 días no se despachó').toEqual({ dias: 5, n: 3 });
  });
  it('🔴 lo posterior a la foto no cuenta; con menos de tres, no hay con qué estimar', () => {
    expect(duracionTipica(FILAS, '900', '2026-05-30'), 'cinco corridas: 10, 20, 20, 20, 21').toEqual({ dias: 20, n: 5 });
    expect(duracionTipica(FILAS, '900', '2026-02-28'), 'sólo dos').toBe(null);
    expect(duracionTipica([], '900', '2026-10-30')).toBe(null);
  });
  it('🔴 con varios despachos, hasta el último', () => {
    const parcial = larv('M07', '807', 'TQ 2', dma('2026-07-15'), 500, 'PL12', { Destino: 'Piscina 2' });   // antes de su último, el día 40
    expect(duracionTipica([parcial, ...FILAS], '900', '2026-10-30').dias).toBe(21);
    const solo = [...corrida('1', '2026-01-01', 5), ...corrida('2', '2026-02-01', 5), larv('M07', '3', 'TQ 1', dma('2026-03-01'), 9, 'PL6'),
      larv('M07', '3', 'TQ 1', dma('2026-03-05'), 9, 'PL12', { Destino: 'P' }), larv('M07', '3', 'TQ 2', dma('2026-03-09'), 9, 'PL12', { Destino: 'P' })];
    expect(duracionTipica(solo, '900', '2026-10-30')).toEqual({ dias: 5, n: 3 });
    expect(duracionTipica([...solo, ...corrida('4', '2026-04-01', 9)], '900', '2026-10-30'), 'la del día 9 también cuenta 9').toEqual({ dias: 7, n: 4 });
  });
});

describe('estado · evolución de cada tanque en cultivo (punto 9, 07-10 noche)', () => {
  it('un registro por día: la población del día, la supervivencia contra la primera REAL, el estadío y OD/temperatura del día', () => {
    expect(E.modulos.M7.tanques[1].evolucion).toEqual([
      { fecha: '2026-09-01', pop: 100000, sv: 100, estadio: 'PL6', od: null, tmp: null },
      { fecha: '2026-09-05', pop: 90000, sv: 90, estadio: 'PL8', od: 5.6, tmp: 32 },
    ]);
    // la última supervivencia es la del tanque en la tabla (tankStats)
    const t2 = E.modulos.M7.tanques[2];
    expect(t2.evolucion[t2.evolucion.length - 1].sv).toBeCloseTo(t2.sv, 9);
  });
  it('🔴 un 0 anotado ANTES de la siembra no es una supervivencia; uno posterior, sí (punto 12, 2026-12-30)', () => {
    const antes = store.globalData;
    try {
      store.globalData = [larv('M07', '900', 'TQ 1', '01/09/2026', 0, 'PL6'), larv('M07', '900', 'TQ 1', '02/09/2026', 1000, 'PL6'), larv('M07', '900', 'TQ 1', '04/09/2026', 0, 'PL7')];
      expect(estadoPlanta().modulos.M7.tanques[1].evolucion.map((d) => [d.pop, d.sv])).toEqual([[0, null], [1000, 100], [0, 0]]);
    } finally { store.globalData = antes; }
  });
  it('sólo los tanques en cultivo la llevan', () => {
    const t = E.modulos.M7.tanques;
    expect(t[3].estado).toBe('agrupado'); expect(t[3].evolucion).toBeUndefined();
    expect(t[4].estado).toBe('despachado'); expect(t[4].evolucion).toBeUndefined();
  });
});

describe('estado · traslado sin despacho (punto 4.1, 2026-10-11): sólo avisa, las cifras siguen saliendo del despacho', () => {
  const TR = (mod, cor, fecha) => ({ _SheetOrigin: 'Registro_Traslado', Fecha: fecha, Viaje: 'v-' + fecha, Corrida: cor, 'Módulo': mod, Placa: 'AAA-0000', 'Revisión': '1', Tina: '1' });
  it('con viajes de SU corrida y tanques sin despacho: días del traslado y cuántos faltan; nada en lo demás ni en un mes pasado', () => {
    const antes = store.globalData;
    try {
      store.globalData = [
        // M05 · corrida 902 trasladada del 04 al 06/10 con un tanque ya despachado y dos sin despacho
        larv('M05', '902', 'TQ 1', '01/10/2026', 100000, 'PL10'), larv('M05', '902', 'TQ 2', '01/10/2026', 100000, 'PL10'),
        larv('M05', '902', 'TQ 3', '01/10/2026', 100000, 'PL10', { Destino: 'Piscina 3' }),
        TR('M05', '902', '06/10/2026'), TR('M05', '902', '04/10/2026'), TR('M05', '902', '05/10/2026'),
        // M07 · en cultivo con un traslado de su corrida VIEJA (880): no cuenta
        larv('M07', '900', 'TQ 1', '01/10/2026', 100000, 'PL6'), TR('M07', '880', '01/06/2026'),
        // M09 · despachada entera y trasladada: ya está despachada, sin aviso
        larv('M09', '890', 'TQ 1', '01/10/2026', 1000, 'PL12', { Destino: 'Piscina 2' }), TR('M09', '890', '02/10/2026'),
      ];
      const H = estadoPlanta();
      expect(H.modulos.M5.estado).toBe('cultivo');
      expect(H.modulos.M5.traslado).toEqual({ desde: '2026-10-04', hasta: '2026-10-06', sinDespacho: 2 });
      expect(H.modulos.M5.cuenta).toMatchObject({ cultivo: 2, despachado: 1 });   // las cifras, como sin el aviso
      expect(H.modulos.M7.traslado).toBe(null);
      expect(H.modulos.M9.estado).toBe('despachado'); expect(H.modulos.M9.traslado).toBeUndefined();
      expect(estadoPlanta(['902']).modulos.M5.traslado).toBe(null);                // mes pasado: como a su cierre
      // 30-10 · el cronograma lo lleva, para el horómetro del blower (blowers.js: «Hasta el último traslado»)
      const C = cronogramaPlanta(H.modulos, '2026-10-06').modulos;
      expect(C.M5.traslado).toEqual({ desde: '2026-10-04', hasta: '2026-10-06', sinDespacho: 2 });
      expect(C.M7.traslado).toBe(null);
    } finally { store.globalData = antes; }
  });
});
