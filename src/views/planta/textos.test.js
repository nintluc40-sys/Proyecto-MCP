/* PLANTA · textos.js: lo que dicen fichas, filas, cifras, producción, «Qué atender hoy» y reproductores (compartido por
   la maqueta y 📊 Análisis). Fixtures mínimos con la forma de estado.js y cifras.js. */
import { describe, it, expect } from 'vitest';
import { fichaGrupo, fichaTanque, textoFila, cifrasDelPanel, textosProduccion, textoMes, alertasParaAtender, textoAlertasFS, reproductoresPorDias, colorGrupo, tablaDeTanques, cronogramaParaPintar, evolucionParaPintar, trazoSerie, textosNauplios } from './textos.js';
import { MNT_ESTADO } from '../mantenimiento/mantenimiento.data.js';

const HOY = { cargado: true, mesPasado: null };
const PASADO = { cargado: true, mesPasado: { mes: 'Septiembre', cierre: '2026-09-30' } };
const etapa = { key: 'cos', label: 'Cosecha', color: '#123456' };
const tq = (num, st, g) => ({ num, st, g });
function modulo(st, nT = 3) { const g = { id: 'M7', kind: 'larv', name: 'Módulo 7', short: 'M7', st, tanks: [], desove: [] }; for (let k = 1; k <= nT; k++) g.tanks.push(tq(k, st && st.tanques ? st.tanques[k] || null : null, g)); return g; }
const cultivo = (over = {}) => ({ estado: 'cultivo', corrida: '597', despachando: false, siembra: { fecha: new Date(2026, 8, 14), tanques: 3, nauplios: 9.6e6 },
  estadio: 'PL13', dias: 20, etapa, sv: 34.6, mort: 65.4, pop: 2.8e6, plg: null, od: 5.17, tmp: 33.1, tecnicos: ['Técnico A'], lotes: ['BN'],
  fresco: { label: 'hoy' }, motivos: [], cuenta: { cultivo: 2, vacio: 1, despachado: 0, fuera: 0, alerta: 2 },
  tanques: { 1: { estado: 'cultivo', nombre: 'TQ 1', estadio: 'PL13', sv: 30, pop: 1e6, od: 5, tmp: 33, alerta: true, motivos: ['Superv.'], etapa, lotes: ['BN'] },
    2: { estado: 'cultivo', nombre: 'TQ 2', estadio: 'PL13', sv: 31, pop: 1.8e6, od: 5.3, tmp: 33.2, alerta: true, motivos: ['Superv.'], etapa, lotes: ['BN'] },
    3: { estado: 'vacio' } }, ...over });
const sala = (over = {}) => ({ registrado: { estado: 'Producción', fecha: '2026-10-01' }, propuesto: { estado: 'Producción' }, coinciden: true, ocupados: 10, total: 15,
  fueraDeCatalogo: 0, hembras: 372, machos: 396, lotes: ['BN'], periodo: { bajas: 4, descartes: 1, copulas: 30 }, lecturas: { temperatura: null, oxigeno: null },
  alertaTanques: 1, alerta: false, motivos: [], reemplazo: null, tanques: {}, ...over });

describe('fichas', () => {
  it('módulo: cargando, sin datos, desinfección, despachado y en cultivo', () => {
    expect(fichaGrupo(modulo(null), { cargado: false, mesPasado: null }).rows).toEqual([['Estado', 'Cargando datos de producción…']]);
    expect(fichaGrupo(modulo(null), HOY).rows).toEqual([['Estado', 'Sin datos de producción']]);
    expect(fichaGrupo(modulo({ estado: 'desinfeccion', corrida: '602', registros: 4, ultimo: null }), HOY).rows[1]).toEqual(['Corrida', 'C602 en preparación']);
    const desp = modulo({ estado: 'despachado', corrida: '596', siembra: null, resultado: { poblacion: 3e6, superv: 70, plg: null }, ultimo: null });
    expect(fichaGrupo(desp, HOY).rows[0]).toEqual(['Estado', 'Vacío · corrida despachada']);
    expect(fichaGrupo(desp, PASADO).rows[0]).toEqual(['Estado', 'Corrida despachada']);
    const f = fichaGrupo(modulo(cultivo()), HOY);
    expect(f.kind).toBe('Módulo de larvicultura'); expect(f.name).toBe('Módulo 7');
    const r = Object.fromEntries(f.rows);
    expect(r['Estadío']).toBe('PL13 · día 20 · Cosecha');
    expect(r['Supervivencia']).toBe('34,6 %');
    expect(r['Tanques']).toBe('2 en cultivo · 1 vacío');
    expect(r['Alertas']).toBe('2 tanques');
    expect(r['Siembra']).toMatch(/· 3 tanques · 9,6 M nauplios$/);
  });
  it('módulo: «Tanques» en singular con 1 y en plural con varios (2026-10-11; decía «1 vacíos · 1 despachados»)', () => {
    const tanques = (cuenta) => Object.fromEntries(fichaGrupo(modulo(cultivo({ cuenta: { alerta: 0, ...cuenta } })), HOY).rows)['Tanques'];
    expect(tanques({ cultivo: 1, vacio: 1, despachado: 1, fuera: 1 })).toBe('1 en cultivo · 1 vacío · 1 despachado · 1 agrupado o descartado');
    expect(tanques({ cultivo: 8, vacio: 2, despachado: 3, fuera: 2 })).toBe('8 en cultivo · 2 vacíos · 3 despachados · 2 agrupados o descartados');
    expect(tanques({ cultivo: 12, vacio: 0, despachado: 0, fuera: 0 })).toBe('12 en cultivo');
  });
  it('sala y tanques (larvicultura, maduración y desove)', () => {
    const g = { id: 'S1', kind: 'mat', name: 'Maduración 1', short: 'S1', st: sala(), tanks: [], desove: [{ num: 1, desove: true }] };
    const r = Object.fromEntries(fichaGrupo(g, HOY).rows);
    expect(r['Estado']).toBe('Producción · anotado el 01/10');
    expect(r['Ocupación']).toBe('10 de 15 tanques');
    expect(r['Desove']).toBe('1 tanques · sin registro por tanque en el MCP');
    const m = modulo(cultivo());
    expect(fichaTanque(m.tanks[0], HOY).rows.at(-2)).toEqual(['Alerta', '⚠ Superv. fuera de rango']);
    expect(fichaTanque(m.tanks[2], HOY).rows).toEqual([['Estado', 'Vacío']]);
    expect(fichaTanque({ num: 2, desove: true, st: null, g }, HOY).name).toBe('Maduración 1 · desove 2');
  });
});

describe('filas, cifras y color', () => {
  it('la fila del módulo y de la sala', () => {
    expect(textoFila(modulo(cultivo()), HOY)).toEqual({ sub: 'C597 · PL13 · día 20', ct: '⚠ 2' });
    expect(textoFila(modulo(cultivo({ cuenta: { cultivo: 2, vacio: 1, despachado: 0, fuera: 0, alerta: 0 } })), HOY).ct).toBe('2/3');
    const g = { kind: 'mat', st: sala({ alertaTanques: 0 }) };
    expect(textoFila(g, HOY)).toEqual({ sub: 'Producción · 372 ♀ · 396 ♂', ct: '10/15' });
    // la alerta de la sala (temperatura u oxígeno) cuenta junto a la de sus tanques
    expect(textoFila({ kind: 'mat', st: sala({ alertaTanques: 1, alerta: true }) }, HOY).ct).toBe('⚠ 2');
  });
  it('las cuatro cifras; sin datos, los guiones', () => {
    const E = { resumen: { cultivo: 89, total: 112, vacio: 12, despachado: 11, desinfeccion: 0, alerta: 6 },
      mad: { resumen: { hembras: 3320, machos: 3029, ocupados: 26, tanques: 38, alertaTanques: 12, alertaSalas: 2 } } };
    const c = cifrasDelPanel(E);
    expect(c.map((x) => x.valor)).toEqual([89, 6, '6.349', 14]);
    expect(c[0].detalle).toBe('de 112 · 79 % de ocupación · 12 vacíos · 11 despachados');
    expect(c.map((x) => x.titulo)).toEqual(['tanques en cultivo', 'tanques en alerta', 'reproductores', 'alertas de maduración']);
    expect(cifrasDelPanel(null).map((x) => x.valor)).toEqual(['—', '—', '—', '—']);
  });
  it('con 1, en singular; y los agrupados o descartados también suman (auditoría C3, 2026-10-07)', () => {
    const E = { resumen: { cultivo: 1, total: 112, vacio: 1, despachado: 109, fuera: 1, desinfeccion: 0, alerta: 1 },
      mad: { resumen: { hembras: 1, machos: 0, ocupados: 1, tanques: 1, alertaTanques: 1, alertaSalas: 0 } } };
    const c = cifrasDelPanel(E);
    expect(c.map((x) => x.titulo)).toEqual(['tanque en cultivo', 'tanque en alerta', 'reproductor', 'alerta de maduración']);
    expect(c[0].detalle).toBe('de 112 · 1 % de ocupación · 1 vacío · 109 despachados · 1 agrupado o descartado');
    expect(c[2].detalle).toBe('1 ♀ · 0 ♂ · 1 de 1 tanque (100 % de ocupación)');
    expect(c[3].detalle).toBe('1 tanque (H:M o densidad) · 0 salas (temperatura u oxígeno, 7 días)');
    expect(cifrasDelPanel({ resumen: { ...E.resumen, fuera: 3, vacio: 0 } })[0].detalle).toContain('· 0 vacíos · 109 despachados · 3 agrupados o descartados');
  });
  it('el color: la etapa del módulo y el estado de la sala', () => {
    expect(colorGrupo(modulo(cultivo()))).toBe('#123456');
    expect(colorGrupo({ kind: 'mat', st: sala({ registrado: { estado: 'Cuarentena' } }) })).toBe('#f2b705');
  });
});

describe('producción del mes', () => {
  const C = { mes: 'Octubre', corridas: ['597', '601'], total: 524.6e6, despachado: 0, enCultivo: 524.6e6, modulos: 8, modulosDespachados: 0,
    supervivencia: 72.94, nauplios: { n5: 93.2e6, desoves: 483, desde: '2026-10-01', hasta: '2026-10-05' } };
  it('frente a la meta, con la barra a escala de lo mayor', () => {
    const T = textosProduccion(C, 400e6, HOY);
    expect(T.total).toBe('524,6 M'); expect(T.metaTxt).toBe('de 400 M'); expect(T.pct).toBe('131 % de la meta'); expect(T.ok).toBe(true);
    expect(T.meta).toBe((400e6 / 524.6e6 * 100) + '%'); expect(T.anchoCult).toBe('100%');
    expect(T.n5sub).toBe('nauplios N5 · 01/10 al 05/10'); expect(T.sv).toBe('72,9 %');
    expect(textosProduccion({ ...C, total: 200e6, enCultivo: 200e6 }, 400e6, HOY).ok).toBe(false);
    expect(textosProduccion(C, 450.5e6, HOY).metaTxt).toBe('de 450,5 M');
  });
  it('B1: la nota dice el Subtotal de la tabla SÓLO cuando no coincide con el despachado por módulo', () => {
    const conDesp = { ...C, despachado: 344.51e6, enCultivo: 51.62e6, total: 396.13e6 };
    expect(textosProduccion({ ...conDesp, despachadoCorridas: 344.51e6 }, 400e6, HOY).nota)
      .toBe('Lo que sigue en cultivo aún puede bajar con la supervivencia.');
    expect(textosProduccion({ ...conDesp, despachadoCorridas: 255.99e6 }, 400e6, HOY).nota)
      .toBe('Lo que sigue en cultivo aún puede bajar con la supervivencia. Despachado cuenta cada módulo terminado; '
        + 'el Subtotal de Producción Omarsa sólo suma corridas terminadas: 256,0 M.');
    expect(textosProduccion({ ...conDesp, enCultivo: 0, despachadoCorridas: 0 }, 400e6, HOY).nota)
      .toBe('Despachado cuenta cada módulo terminado; el Subtotal de Producción Omarsa sólo suma corridas terminadas: 0,0 M.');
  });
  it('sin cifras: cargando o sin corridas; el rótulo del mes', () => {
    expect(textosProduccion(null, 400e6, { cargado: false }).nota).toBe('Cargando datos…');
    expect(textosProduccion(null, 400e6, HOY).nota).toBe('Sin corridas con mes de producción');
    expect(textoMes(C)).toEqual({ mes: 'Octubre', corridas: 'corridas 597–601' });
    expect(textoMes(null)).toEqual({ mes: '—', corridas: '' });
  });
  it('18-10 (opción A): un mes que aún no empieza en calendario da los nauplios del mes en curso; la tarjeta, sólo sus fechas, y la sección N5 lo dice', () => {
    const adel = { ...C, mes: 'Noviembre', nauplios: { ...C.nauplios, desde: '2026-10-01', hasta: '2026-10-18', adelantado: { mes: 'Noviembre', empieza: '2026-11-01' } } };
    expect(textosProduccion(adel, 400e6, HOY).n5sub).toBe('nauplios N5 · 01/10 al 18/10');   // sin la nota: 2 líneas (con ella, 5)
    expect(textosNauplios({ n5: 767.1e6, dias: [], desde: '2026-10-01', hasta: '2026-10-18', adelantado: { mes: 'Noviembre', empieza: '2026-11-01' } }, 65e6, 26, HOY, null).mes.sub)
      .toBe('mes de calendario en curso (01/10 al 18/10): Noviembre empieza el 01/11 · meta del mes: 65 M por día × 26 días de producción');
  });
});

describe('Qué atender hoy y reproductores', () => {
  it('agrupa por módulo: motivo común en el renglón, distinto junto a cada tanque; y los lotes vencidos', () => {
    const m = modulo(cultivo());
    const s = { id: 'S1', kind: 'mat', name: 'Maduración 1', st: sala({ alerta: true, motivos: ['Temperatura'] }), tanks: [], desove: [] };
    s.tanks.push(tq(4, { alerta: true, motivos: ['H:M'] }, s), tq(5, { alerta: true, motivos: ['Densidad'] }, s));
    const A = alertasParaAtender([m, s], { vencidos: [{ lote: 'BQ', dias: 72, salas: [{ id: 'S1', sala: 'Sala 1' }, { id: 'S2', sala: 'Sala 2' }] }] }, HOY);
    expect(A.total).toBe(2 + 3 + 1);
    expect(A.items[0]).toMatchObject({ tipo: 'grupo', nombre: 'Módulo 7', detalle: '2 tanques · supervivencia' });
    expect(A.items[0].tanques.map((x) => x.texto)).toEqual(['1', '2']);
    expect(A.items[1].detalle).toBe('temperatura de la sala · 2 tanques');
    expect(A.items[1].tanques.map((x) => x.texto)).toEqual(['4 · H:M', '5 · densidad']);
    expect(A.items[2]).toMatchObject({ tipo: 'lote', g: s, nombre: 'Lote BQ', detalle: '72 d en producción · Salas 1 y 2' });
    expect(alertasParaAtender([], null, PASADO)).toEqual({ titulo: 'Alertas al cierre de Septiembre', total: 0, items: [], vacio: 'Sin alertas al cierre de Septiembre' });
    expect(alertasParaAtender([m], null, { cargado: false, mesPasado: null }).total).toBe(null);
  });
  it('🔴 tarea 9 (ronda 6) · el resumen de pantalla completa dice «para atender», no «alertas»: el total lleva el 🚚 y los ⏳', () => {
    /* Un módulo trasladado sin despacho (punto 4.1: suma uno en «Qué atender hoy», decisión del usuario) y un lote de más
       de 60 días: ninguno es un valor fuera de rango, así que el resumen no puede llamarlos «alertas». */
    const m = modulo(cultivo({ traslado: { desde: '2026-09-28', hasta: '2026-09-29', sinDespacho: 2 } }));
    const A = alertasParaAtender([m], { vencidos: [{ lote: 'BQ', dias: 72, salas: [{ id: 'S1', sala: 'Sala 1' }] }] }, HOY);
    expect(A.items[0].detalle, 'control: el 🚚 está en el total').toContain('🚚 trasladada');
    expect(textoAlertasFS(A.total, null)).toBe('⚠ ' + A.total + ' para atender');
    expect(textoAlertasFS(A.total, null)).not.toContain('alertas');
    expect(textoAlertasFS(3, { mes: 'Septiembre' })).toBe('⚠ 3 al cierre');
    expect(textoAlertasFS(0, null)).toBe('sin alertas');
    expect(textoAlertasFS(null, null), 'cargando: sin trozo').toBe('');
  });
  it('los días en producción frente al límite', () => {
    const P = reproductoresPorDias({ limite: 60, lotes: [{ lote: 'BN', dias: 30, salas: [{ sala: 'Sala 1' }] }, { lote: 'BQ', dias: 75, salas: [{ sala: 'Sala 2' }, { sala: 'Sala 3' }] }] }, PASADO);
    expect(P.titulo).toBe('Reproductores · días en producción al 30/09');
    expect(P.lotes.map((l) => [l.nombre, l.salas, l.dias, l.ancho, l.pasa])).toEqual([['BN', 'Sala 1', '30 d', '50%', false], ['⏳ BQ', 'Salas 2 y 3', '75 d', '100%', true]]);
    expect(reproductoresPorDias({ limite: 60, lotes: [] }, HOY).vacio).toBe('Ningún lote en producción');
    expect(reproductoresPorDias(null, HOY).vacio).toBe('Sin datos de maduración');
  });
});

describe('detalle por tanque (T2 de Análisis)', () => {
  const larv = (num, over = {}) => ({ estado: 'cultivo', nombre: 'TQ ' + num, estadio: 'PL5', sv: 80, pop: 1e6, od: 5, tmp: 30, alerta: false, motivos: [], lotes: ['BN'], ...over });
  const mad = (over = {}) => ({ estado: 'Producción', vivos: 20, hembras: 10, machos: 10, hm: 1, hmEstado: 'ok', densidad: 4, densidadEstado: 'ok', lotes: [],
    periodo: { bajas: 1, descartes: 0, copulas: 3, pctCopulas: 4.3 }, ultimoParte: '2026-10-05', alerta: false, motivos: [], ...over });
  function grupo(id, kind, tanques) { const g = { id, kind, name: id, short: id, st: {}, tanks: [], desove: [] }; Object.entries(tanques).forEach(([n, st]) => g.tanks.push(tq(+n, st, g))); return g; }
  const M1 = grupo('M1', 'larv', { 1: larv(1, { estadio: 'PL10', sv: 61, alerta: true, motivos: ['Superv.'] }), 2: larv(2, { estadio: 'PL2', sv: null }), 3: { estado: 'vacio' }, 4: larv(4, { estado: 'despachado' }) });
  const M2 = grupo('M2', 'larv', { 1: larv(1, { estadio: 'Z3', sv: 92, od: 3.2, alerta: true, motivos: ['OD'] }) });
  const S1 = grupo('S1', 'mat', { 1: mad(), 2: mad({ vivos: 0, hembras: 0, machos: 0 }),
    3: mad({ estado: 'Cuarentena', hm: 2.5, alerta: true, motivos: ['H:M'], periodo: { bajas: 4, descartes: 2, copulas: 0, pctCopulas: '' }, ultimoParte: '' }) });
  const G = [M1, M2, S1];
  const T = (area, opc = {}, ctx = HOY) => tablaDeTanques(G, area, { soloAlerta: false, k: 'tq', dir: 'asc', ...opc }, ctx);
  const tqs = (r) => r.filas.map((f) => f.celdas.tq.txt);

  it('sólo los activos (en cultivo; con reproductores), por módulo y tanque, con su resumen', () => {
    expect(tqs(T('larv'))).toEqual(['M1 · 1', 'M1 · 2', 'M2 · 1']);
    expect(T('larv').resumen).toBe('3 tanques en cultivo · 2 en alerta');
    expect(T('larv', {}, PASADO).resumen).toBe('3 tanques en cultivo · 2 en alerta (Septiembre)');
    expect(tqs(T('mat'))).toEqual(['S1 · 1', 'S1 · 3']);
    expect(T('mat').resumen).toBe('2 tanques con reproductores · 1 en alerta');
  });
  it('los textos de cada celda y la causa de la alerta marcada', () => {
    const [a, b, c] = T('larv').filas;
    expect(a.celdas.sv).toEqual({ txt: '61,0 %', v: 61, mal: true });
    expect(a.celdas.od.mal).toBe(false);
    expect(a.celdas.alerta.txt).toBe('⚠ Superv.');
    expect([b.celdas.sv.txt, b.celdas.sv.v, b.celdas.alerta.txt, b.celdas.lote.txt]).toEqual(['—', null, '', 'BN']);
    expect(c.celdas.od).toMatchObject({ txt: '3,20', mal: true });
    const [s1, s3] = T('mat').filas;
    expect([s1.celdas.cop.txt, s1.celdas.parte.txt, s1.celdas.h.txt]).toEqual(['4,3 %', '05/10', '10']);
    expect(s3.celdas.hm).toMatchObject({ txt: '2,50', mal: true });
    expect([s3.celdas.cop.txt, s3.celdas.cop.v, s3.celdas.parte.txt, s3.celdas.parte.v]).toEqual(['—', null, '—', null]);
  });
  it('ordena: el estadío en su orden biológico y, sin dato, al final en los dos sentidos', () => {
    expect(tqs(T('larv', { k: 'estadio' }))).toEqual(['M2 · 1', 'M1 · 2', 'M1 · 1']);   // Z3 < PL2 < PL10
    expect(tqs(T('larv', { k: 'estadio', dir: 'desc' }))).toEqual(['M1 · 1', 'M1 · 2', 'M2 · 1']);
    expect(tqs(T('larv', { k: 'sv' }))).toEqual(['M1 · 1', 'M2 · 1', 'M1 · 2']);   // 61, 92, sin dato
    expect(tqs(T('larv', { k: 'sv', dir: 'desc' }))).toEqual(['M2 · 1', 'M1 · 1', 'M1 · 2']);
    expect(tqs(T('mat', { k: 'parte', dir: 'desc' }))).toEqual(['S1 · 1', 'S1 · 3']);
    expect(tqs(T('mat', { k: 'alerta', dir: 'desc' }))).toEqual(['S1 · 3', 'S1 · 1']);
    expect(tqs(T('mat', { k: 'estado', dir: 'desc' }))).toEqual(['S1 · 1', 'S1 · 3']);   // Producción > Cuarentena
  });
  it('«sólo en alerta», una columna de la otra área, cargando y vacío', () => {
    expect(tqs(T('larv', { soloAlerta: true }))).toEqual(['M1 · 1', 'M2 · 1']);
    const r = T('mat', { k: 'sv', dir: 'desc' });
    expect([r.k, r.dir, tqs(r)]).toEqual(['tq', 'asc', ['S1 · 1', 'S1 · 3']]);
    expect(T('larv', {}, { cargado: false, mesPasado: null })).toMatchObject({ filas: [], vacio: 'Cargando datos de producción…' });
    expect(tablaDeTanques([grupo('M3', 'larv', { 1: { estado: 'vacio' } })], 'larv', { soloAlerta: false }, PASADO).vacio).toBe('Ningún tanque en cultivo en Septiembre.');
    expect(tablaDeTanques([grupo('M3', 'larv', { 1: larv(1) })], 'larv', { soloAlerta: true }, HOY))
      .toMatchObject({ resumen: '1 tanque en cultivo · ninguno en alerta', filas: [], vacio: 'Ningún tanque en alerta.' });
  });

  /* Punto 9b (07-10 noche): filtros y búsqueda */
  const LOTES = grupo('M3', 'larv', { 1: larv(1, { lotes: ['BM+BP+BN'] }), 2: larv(2, { lotes: ['BP'] }), 3: larv(3, { lotes: [] }) });
  it('9b · las listas salen de los ACTIVOS: grupos en el orden del plano, estadíos en el biológico, lotes sueltos', () => {
    expect(T('larv').opciones).toEqual({ grupos: [{ id: 'M1', nombre: 'M1' }, { id: 'M2', nombre: 'M2' }], etapas: ['Z3', 'PL2', 'PL10'], lotes: ['BN'] });
    expect(T('mat').opciones).toEqual({ grupos: [{ id: 'S1', nombre: 'S1' }], etapas: ['Cuarentena', 'Producción'], lotes: [] });
    expect(tablaDeTanques([LOTES], 'larv', {}, HOY).opciones.lotes).toEqual(['BM', 'BN', 'BP']);   // el compuesto, por partes
  });
  it('9b · cada filtro recorta, se suman entre sí y con «sólo en alerta», y el resumen dice cuántos se ven', () => {
    expect(tqs(T('larv', { filtro: { grupo: 'M1' } }))).toEqual(['M1 · 1', 'M1 · 2']);
    expect(T('larv', { filtro: { grupo: 'M1' } }).resumen).toBe('3 tanques en cultivo · 2 en alerta · se ven 2');
    expect(tqs(T('larv', { filtro: { etapa: 'PL10' } }))).toEqual(['M1 · 1']);
    expect(T('larv', { filtro: { etapa: 'PL10' } }).resumen).toBe('3 tanques en cultivo · 2 en alerta · se ve 1');
    expect(tqs(T('mat', { filtro: { etapa: 'Cuarentena' } }))).toEqual(['S1 · 3']);
    expect(tqs(T('larv', { soloAlerta: true, filtro: { grupo: 'M2' } }))).toEqual(['M2 · 1']);
    expect(tqs(tablaDeTanques([LOTES], 'larv', { filtro: { lote: 'BP' } }, HOY))).toEqual(['M3 · 1', 'M3 · 2']);
    expect(T('larv', { filtro: { grupo: 'M2', etapa: 'PL10' } })).toMatchObject({ filas: [], vacio: 'Ningún tanque con esos filtros.' });
    expect(T('larv').resumen).toBe('3 tanques en cultivo · 2 en alerta');   // sin filtro, como antes
  });
  it('9b · un valor que ya no está vuelve a «todos»; la búsqueda: «1», «M1», «M1 2», «m1·2», «M2-1» y lo demás por su rótulo', () => {
    const r = T('larv', { filtro: { grupo: 'M9', etapa: 'PL20', lote: 'XX' } });
    expect([r.filtro, tqs(r)]).toEqual([{ grupo: '', etapa: '', lote: '', buscar: '' }, ['M1 · 1', 'M1 · 2', 'M2 · 1']]);
    const b = (q) => tqs(T('larv', { filtro: { buscar: q } }));
    expect(b('1')).toEqual(['M1 · 1', 'M2 · 1']);
    expect(b('M1')).toEqual(['M1 · 1', 'M1 · 2']);
    expect(b('M1 2')).toEqual(['M1 · 2']);
    expect(b(' m1·2 ')).toEqual(['M1 · 2']);
    expect(b('M2-1')).toEqual(['M2 · 1']);
    expect(b('·')).toEqual(['M1 · 1', 'M1 · 2', 'M2 · 1']);
    expect(b('S1')).toEqual([]);
    expect(b('   ')).toEqual(['M1 · 1', 'M1 · 2', 'M2 · 1']);
  });
});

describe('cronograma del ciclo (T3 de Análisis): lo que se dibuja', () => {
  const g = (id) => ({ id, kind: 'larv', name: 'Módulo ' + id.slice(1), short: id, st: null, tanks: [], desove: [] });
  const G = ['M1', 'M2', 'M3', 'M4'].map(g).concat([{ id: 'S1', kind: 'mat', name: 'Maduración 1', short: 'S1', tanks: [], desove: [] }]);
  const tr = (key, label, range, desde, hasta, dias) => ({ key, label, range, color: '#000', desde, hasta, dias });
  const crono = (m1inicio = '2026-09-17') => ({ hasta: '2026-10-06', modulos: {
    M1: { tipo: 'cultivo', corrida: '900', inicio: m1inicio, fin: '2026-10-06', dias: 20, estadio: 'PL8', despacho: { desde: '2026-10-05', hasta: '2026-10-05' },
      tramos: [tr('desarrollo', 'Desarrollo', 'Z3–PL3', m1inicio, '2026-09-30', 14), tr('crecimiento', 'Crecimiento', 'PL7–PL10', '2026-10-01', '2026-10-06', 6)] },
    M2: { tipo: 'despachado', corrida: '890', inicio: '2026-09-08', fin: '2026-10-02', dias: 25, estadio: 'PL12', despacho: { desde: '2026-09-30', hasta: '2026-10-02' },
      tramos: [tr('cosecha', 'Cosecha', 'PL11+', '2026-09-08', '2026-10-02', 25)] },
    M3: { tipo: 'desinfeccion', corrida: '905', ultimo: '2026-10-03' },
    M4: { tipo: 'sin' } } });

  it('eje común desde la siembra más antigua hasta hoy, con los tramos, el despacho y la desinfección en %', () => {
    const P = cronogramaParaPintar(G, crono(), HOY);   // del 08/09 al 06/10: 29 días
    expect([P.desde, P.hasta, P.corte, P.cortePct]).toEqual(['2026-09-08', '2026-10-06', 'hoy', 98.28]);
    // la del 06/10 caería sobre «hoy»: fuera
    expect(P.marcas).toEqual([{ pct: 0, txt: '08/09' }, { pct: 24.14, txt: '15/09' }, { pct: 48.28, txt: '22/09' }, { pct: 72.41, txt: '29/09' }]);
    expect(P.filas.map((f) => f.id)).toEqual(['M1', 'M2', 'M3', 'M4']);   // sólo larvicultura, los 4 siempre
    const [m1, m2, m3, m4] = P.filas;
    expect(m1.tramos.map((t) => [t.left, t.width])).toEqual([[31.03, 48.28], [79.31, 20.69]]);
    expect(m1.tramos[0].detalle).toBe('M1 · C900 · Desarrollo (Z3–PL3) · 17/09–30/09 · 14 días');
    expect(m1.tramos[1].detalle).toBe('M1 · C900 · Crecimiento (PL7–PL10) · 01/10–06/10 · 6 días · sigue hoy');
    expect([m1.camion, m1.desp, m1.etiqueta]).toEqual([93.1, { left: 93.1, width: 6.9 }, 'día 20 · PL8 · despachando desde 05/10']);
    expect([m2.etiqueta, m2.desp, m2.tramos[0].detalle.endsWith('25 días')]).toEqual(['despachada 02/10 · C890', { left: 75.86, width: 10.34 }, true]);
    expect([m3.etiqueta, m3.desinf, m3.tramos]).toEqual(['pre-siembra (C905) · desinfección 03/10', 87.93, []]);
    expect([m4.etiqueta, m4.tramos, m4.camion]).toEqual(['sin corrida', [], null]);
  });
  it('un mes pasado dice «cierre»; una siembra de hace más de 60 días se corta; sin datos, cargando', () => {
    const P = cronogramaParaPintar(G, crono(), PASADO);
    expect([P.corte, P.filas[0].tramos[1].detalle.endsWith('· sigue al cierre')]).toEqual(['cierre', true]);
    expect(P.nota).toContain('al cierre de Septiembre');
    const V = cronogramaParaPintar(G, crono('2026-07-01'), HOY);
    expect([V.desde, V.filas[0].cortada, V.filas[0].tramos[0].left]).toEqual(['2026-08-08', true, 0]);
    expect(V.nota).toContain('Se ven los últimos 60 días.');
    expect(cronogramaParaPintar(G, null, { cargado: false, mesPasado: null }).vacio).toBe('Cargando datos de producción…');
  });
});

describe('📊 evolución de un tanque (punto 9, 07-10 noche)', () => {
  const evo = [
    { fecha: '2026-09-28', pop: 1e6, sv: 100, estadio: 'PL3', od: 5.2, tmp: 30 },
    { fecha: '2026-09-29', pop: 0.95e6, sv: 95, estadio: '', od: 5.1, tmp: 30.5 },
    { fecha: '2026-10-01', pop: 0.9e6, sv: 90, estadio: 'PL5', od: null, tmp: null },
  ];
  it('larvicultura: la corrida entera, cada serie con su primer y último dato, tramos de estadío y el corte de Control_Tanque', () => {
    const E = evolucionParaPintar('larv', { evolucion: evo }, HOY);
    expect(E).toMatchObject({ vacio: '', desde: '2026-09-28', hasta: '2026-10-01', rango: '28/09 al 01/10 · 4 días' });
    expect(E.series.map((s) => s.k)).toEqual(['sv', 'pop', 'od', 'tmp']);
    expect(E.series[0]).toMatchObject({ ini: { fecha: '2026-09-28', txt: '100,0 %' }, fin: { fecha: '2026-10-01', txt: '90,0 %' } });
    expect(E.series[2].fin).toEqual({ fecha: '2026-09-29', txt: '5,10' });
    expect(E.estadios).toEqual([{ estadio: 'PL3', desde: '2026-09-28', hasta: '2026-09-29' }, { estadio: 'PL5', desde: '2026-10-01', hasta: '2026-10-01' }]);
    expect(E.nota).toBe('OD y temperatura: sin lecturas desde el 29/09 (Control_Tanque).');
  });
  it('un mes pasado, como estaba a su cierre; sin lecturas de OD, lo dice; sin días, el aviso de cada área', () => {
    const P = evolucionParaPintar('larv', { evolucion: evo }, PASADO);   // cierre 30/09: el 01/10 no cuenta
    expect(P.hasta).toBe('2026-09-29');
    expect(P.nota).toBe('');                                              // al cierre, OD y temperatura estaban al día
    const sinOd = evo.map((d) => ({ ...d, od: null, tmp: null }));
    expect(evolucionParaPintar('larv', { evolucion: sinOd }, HOY).nota).toBe('Sin lecturas de OD ni temperatura (Control_Tanque).');
    expect(evolucionParaPintar('larv', {}, HOY).vacio).toBe('Sin registros diarios de este tanque.');
    expect(evolucionParaPintar('mat', { evolucion: [] }, HOY).vacio).toBe('Sin datos de los últimos 7 días.');
  });
  it('🔴 la supervivencia, sólo desde el 2.º conteo —al cierre, en un mes pasado—; la población sale igual (punto 12, 2026-12-30)', () => {
    const uno = [evo[0], { ...evo[1], pop: null, sv: null }];
    const sv = (E) => E.series.find((s) => s.k === 'sv'), pop = (E) => E.series.find((s) => s.k === 'pop');
    const U = evolucionParaPintar('larv', { evolucion: uno }, HOY);
    expect(sv(U)).toMatchObject({ ini: null, fin: null });
    expect(sv(U).puntos.map((p) => p.v), 'tampoco se dibuja').toEqual([null, null]);
    expect(pop(U).ini.fecha).toBe('2026-09-28');
    const dos = { evolucion: [uno[0], evo[2]] };                          // el 2.º conteo, el 01/10
    expect(sv(evolucionParaPintar('larv', dos, PASADO)).ini, 'al cierre del 30/09 aún no lo había').toBe(null);
    expect(sv(evolucionParaPintar('larv', dos, HOY))).toMatchObject({ ini: { txt: '100,0 %' }, fin: { txt: '90,0 %' } });
  });
  it('maduración: ♀, ♂, bajas y cópulas; un día sin parte no es 0', () => {
    const E = evolucionParaPintar('mat', { evolucion: [
      { fecha: '2026-09-28', hembras: 12, machos: 10, bajas: null, descartes: null, copulas: null },
      { fecha: '2026-09-29', hembras: 11, machos: 10, bajas: 1, descartes: 0, copulas: 4 },
    ] }, HOY);
    expect(E.series.map((s) => [s.titulo, s.fin && s.fin.txt])).toEqual([['♀ vivas', '11'], ['♂ vivos', '10'], ['Bajas', '1'], ['Cópulas', '4']]);
    expect(E.series[2].puntos.map((p) => p.v)).toEqual([null, 1]);
    expect(E.estadios).toEqual([]);
    expect(E.nota).toBe('Un día sin parte queda en blanco: no cuenta como 0.');
  });
  it('el trazo: x por la fecha, de mínimo (abajo) a máximo (arriba); hueco por null y por días que faltan; plano, al medio', () => {
    const p = (fecha, v) => ({ fecha, v });
    const T = trazoSerie([p('2026-10-01', 10), p('2026-10-02', 20), p('2026-10-03', null), p('2026-10-04', 15)], '2026-10-01', '2026-10-05', 104, 24, 2);
    expect(T.marcas).toEqual([{ x: 2, y: 22 }, { x: 27, y: 2 }, { x: 77, y: 12 }]);
    expect(T.d).toBe('M2 22 L27 2 M77 12');
    const sinNull = trazoSerie([p('2026-10-01', 1), p('2026-10-03', 2)], '2026-10-01', '2026-10-03', 104, 24, 2);
    expect(sinNull.d).toBe('M2 22 M102 2');                                // falta el 02/10: no se unen
    expect(trazoSerie([p('2026-10-01', 7), p('2026-10-02', 7)], '2026-10-01', '2026-10-02', 104, 24, 2).marcas.map((m) => m.y)).toEqual([12, 12]);
    expect(trazoSerie([p('2026-10-01', 7)], '2026-10-01', '2026-10-01', 104, 24, 2)).toEqual({ d: 'M52 12', marcas: [{ x: 52, y: 12 }] });
    expect(trazoSerie([p('2026-10-01', null)], '2026-10-01', '2026-10-01')).toEqual({ d: '', marcas: [] });
  });
});

describe('🦐 nauplios N5 de maduración (punto 10, 07-10 noche)', () => {
  const lote = (l, n5, pend = 0) => ({ lote: l, desoves: 10, n5, pendientes: pend });
  const dias = [
    { fecha: '2026-10-01', desoves: 200, n5: 40e6, pendientes: 0, lotes: [lote('BN', 30e6), lote('BP', 10e6)] },
    { fecha: '2026-10-02', desoves: 0, n5: 0, pendientes: 0, lotes: [] },
    { fecha: '2026-10-03', desoves: 210, n5: 70e6, pendientes: 0, lotes: [lote('BN', 70e6)] },
    { fecha: '2026-10-04', desoves: 50, n5: 0, pendientes: 2, lotes: [lote('BN', 0, 2)] },
  ];
  const N = { n5: 110e6, dias };
  it('el mes frente a la meta diaria × los días de producción; el día, el último COMPLETO; lo pendiente se dice', () => {
    const T = textosNauplios(N, 65e6, 26, HOY, null);
    expect(T.mes).toEqual({ txt: '110,0 M', metaTxt: 'de 1.690 M', pct: '7 % de la meta del mes', ok: false, ancho: (110 / 1690 * 100) + '%',
      sub: 'meta del mes: 65 M por día × 26 días de producción' });
    expect(T.dia).toEqual({ fecha: '2026-10-03', titulo: '03/10 · último día completo', txt: '70,0 M', metaTxt: 'de 65 M', pct: '108 % de la meta diaria',
      ok: true, lotes: [{ lote: 'BN', txt: '70,0 M' }], nota: '' });
    expect(T.pendientes).toBe('Con el N5 pendiente: 04/10 (2 desoves).');
    expect(T.barras.map((b) => [b.fecha, b.alto, b.sin, b.pendiente, b.sel])).toEqual([
      ['2026-10-01', (40 / 70 * 100) + '%', false, false, false], ['2026-10-02', '0%', true, false, false],
      ['2026-10-03', '100%', false, false, true], ['2026-10-04', '0%', false, true, false],
    ]);
    expect(T.barras[3].aria).toBe('04/10: 0,0 M (2 con N5 pendiente)');
    expect([T.metaAlto, T.eje]).toEqual([(65 / 70 * 100) + '%', ['01/10', '04/10']]);
  });
  it('el día tocado manda (si tiene desoves); uno pendiente lo avisa; otra meta cambia la del mes', () => {
    expect(textosNauplios(N, 65e6, 26, HOY, '2026-10-01').dia).toMatchObject({ titulo: '01/10', pct: '62 % de la meta diaria', ok: false,
      lotes: [{ lote: 'BN', txt: '30,0 M' }, { lote: 'BP', txt: '10,0 M' }] });
    expect(textosNauplios(N, 65e6, 26, HOY, '2026-10-04').dia).toMatchObject({ lotes: [{ lote: 'BN', txt: '0,0 M · 2 pendientes' }],
      nota: 'Este día aún tiene 2 desoves sin contar su N5.' });
    expect(textosNauplios(N, 65e6, 26, HOY, '2026-10-02').dia.fecha).toBe('2026-10-03');   // sin desoves: el último completo
    const O = textosNauplios(N, 70e6, 26, HOY, null);
    expect([O.mes.metaTxt, O.mes.sub, O.dia.metaTxt]).toEqual(['de 1.820 M', 'meta del mes: 70 M por día × 26 días de producción', 'de 70 M']);
  });
  it('cargando, sin datos y un mes sin desoves', () => {
    expect(textosNauplios(null, 65e6, 26, { cargado: false, mesPasado: null }, null)).toMatchObject({ vacia: true, nota: 'Cargando datos…', dia: null, barras: [] });
    expect(textosNauplios(null, 65e6, 26, HOY, null)).toMatchObject({ vacia: true, nota: 'Sin datos de maduración en el mes.' });
    const S = textosNauplios({ n5: 0, dias: [dias[1]] }, 65e6, 26, HOY, null);
    expect([S.vacia, S.dia, S.nota, S.barras.length]).toEqual([false, null, 'Sin desoves en el mes.', 1]);
  });
});

describe('traslado sin despacho (punto 4.1, 2026-10-11)', () => {
  const conTraslado = (traslado, over = {}) => modulo(cultivo({ traslado, ...over }));
  it('la ficha y la fila del módulo lo dicen; un solo día y un tanque en singular', () => {
    const r = Object.fromEntries(fichaGrupo(conTraslado({ desde: '2026-10-04', hasta: '2026-10-06', sinDespacho: 2 }), HOY).rows);
    expect(r['🚚 Trasladada']).toBe('del 04/10 al 06/10 · falta registrar el despacho de 2 tanques');
    const uno = Object.fromEntries(fichaGrupo(conTraslado({ desde: '2026-10-10', hasta: '2026-10-10', sinDespacho: 1 }), HOY).rows);
    expect(uno['🚚 Trasladada']).toBe('el 10/10 · falta registrar el despacho de 1 tanque');
    expect(Object.keys(Object.fromEntries(fichaGrupo(modulo(cultivo()), HOY).rows))).not.toContain('🚚 Trasladada');
    expect(textoFila(conTraslado({ desde: '2026-10-10', hasta: '2026-10-10', sinDespacho: 1 }, { despachando: true }), HOY).sub)
      .toBe('C597 · PL13 · día 20 · 🚚 trasladada sin despacho');
  });
  it('«Qué atender»: en el renglón del módulo, junto a sus tanques en alerta, y suma uno', () => {
    const tr = { desde: '2026-10-10', hasta: '2026-10-10', sinDespacho: 12 };
    const solo = alertasParaAtender([conTraslado(tr, { tanques: {} })], null, HOY);
    expect(solo.total).toBe(1);
    expect(solo.items).toHaveLength(1);
    expect(solo.items[0]).toMatchObject({ tipo: 'grupo', nombre: 'Módulo 7', detalle: '🚚 trasladada el 10/10 · falta registrar el despacho de 12 tanques', tanques: [] });
    const conAlertas = alertasParaAtender([conTraslado(tr)], null, HOY);
    expect(conAlertas.total).toBe(3);   // 2 tanques en alerta + el aviso
    expect(conAlertas.items).toHaveLength(1);
    expect(conAlertas.items[0].detalle).toBe('🚚 trasladada el 10/10 · falta registrar el despacho de 12 tanques · 2 tanques · supervivencia');
  });
});

describe('🔧 F3 · el blower del módulo en su ficha y en «Qué atender hoy» (2026-10-29, usuario)', () => {
  const aceite = (estado, over = {}) => ({ actividad: 'Cambio de aceite', estado, faltanH: null, faltanD: null, ...over });
  const VENCIDO = aceite(MNT_ESTADO.VENCIDO, { faltanH: -13.38 });
  const blower = (over = {}) => ({ codigo: 'BLW-07', modelo: 'FB 441 C', horometro: { h: 513.38, fecha: '2026-10-22' }, proximo: VENCIDO,
    vencidos: [VENCIDO], noAvanza: null, ...over });
  const conBlowers = (ctx, ...bs) => ({ ...ctx, blowers: { porModulo: { M7: bs } } });
  const filasBlower = (g, ctx) => fichaGrupo(g, ctx).rows.filter(([k]) => /Blower|Próximo cambio|Horómetro/.test(k));
  const NO_AVANZA = { desde: '2026-10-17', hasta: '2026-10-22', sumo: 50, esperadas: 120, dias: 5 };

  it('la ficha del módulo termina con su blower y su próximo cambio, en cualquier estado del módulo', () => {
    const ctx = conBlowers(HOY, blower());
    const esperadas = [['🔧 Blower', 'BLW-07 · FB 441 C · 513,38 h al 22/10'], ['Próximo cambio', 'Cambio de aceite · venció hace 13,38 h']];
    expect(fichaGrupo(modulo(cultivo()), ctx).rows.slice(-2)).toEqual(esperadas);
    expect(fichaGrupo(modulo(null), ctx).rows).toEqual([['Estado', 'Sin datos de producción'], ...esperadas]);
    const desp = modulo({ estado: 'despachado', corrida: '596', siembra: null, resultado: { poblacion: 3e6, superv: 70, plg: null }, ultimo: null });
    expect(fichaGrupo(desp, ctx).rows.slice(-2)).toEqual(esperadas);
  });
  it('el próximo cambio: vencido (por horas o días, y cuántas más), próximo, al día, sin horómetro y sin plan', () => {
    const txt = (b) => Object.fromEntries(filasBlower(modulo(cultivo()), conBlowers(HOY, blower(b))))['Próximo cambio'];
    expect(txt({ vencidos: [VENCIDO, aceite(MNT_ESTADO.VENCIDO, { actividad: 'Limpieza general', faltanD: -3 })] }))
      .toBe('Cambio de aceite · venció hace 13,38 h (y 1 actividad vencida más)');
    expect(txt({ proximo: aceite(MNT_ESTADO.VENCIDO, { faltanD: -1 }) })).toBe('Cambio de aceite · venció hace 1 día');
    expect(txt({ proximo: aceite(MNT_ESTADO.PROXIMO, { faltanH: 16.65 }), vencidos: [] })).toBe('Cambio de aceite · faltan 16,65 h (próximo)');
    expect(txt({ proximo: aceite(MNT_ESTADO.AL_DIA, { faltanH: 2914.12, faltanD: 40 }), vencidos: [] })).toBe('Cambio de aceite · faltan 2.914,12 h o 40 días');
    expect(txt({ proximo: aceite(MNT_ESTADO.SIN_DATOS, { intervaloH: 3000, actualH: null }), vencidos: [] })).toBe('Cambio de aceite · sin horómetro para calcularlo');
    expect(txt({ proximo: null, vencidos: [] })).toBe('Sin intervalos en el plan');
    expect(Object.fromEntries(filasBlower(modulo(cultivo()), conBlowers(HOY, blower({ horometro: null }))))['🔧 Blower']).toBe('BLW-07 · FB 441 C · sin horómetro');
  });
  it('🔴 auditoría 30-10 · las horas con sus decimales, como la vista 🔧 (decía «venció hace 0 h», «faltan 0 h» y el mismo «faltan 100 h» para dos estados)', () => {
    const txt = (p) => Object.fromEntries(filasBlower(modulo(cultivo()), conBlowers(HOY, blower({ proximo: p, vencidos: p.estado === MNT_ESTADO.VENCIDO ? [p] : [] }))))['Próximo cambio'];
    expect(txt(aceite(MNT_ESTADO.VENCIDO, { faltanH: -0.3 }))).toBe('Cambio de aceite · venció hace 0,3 h');
    expect(txt(aceite(MNT_ESTADO.PROXIMO, { faltanH: 0.3 }))).toBe('Cambio de aceite · faltan 0,3 h (próximo)');
    expect(txt(aceite(MNT_ESTADO.PROXIMO, { faltanH: 99.6 }))).toBe('Cambio de aceite · faltan 99,6 h (próximo)');
    expect(txt(aceite(MNT_ESTADO.AL_DIA, { faltanH: 100.4 }))).toBe('Cambio de aceite · faltan 100,4 h');
  });
  it('🔴 auditoría 30-10 · «sin datos» con intervalo sólo en días y nunca hecha: no es «sin horómetro»', () => {
    const p = { actividad: 'Limpieza general', estado: MNT_ESTADO.SIN_DATOS, intervaloH: null, intervaloD: 30, actualH: 200, faltanH: null, faltanD: null };
    expect(Object.fromEntries(filasBlower(modulo(cultivo()), conBlowers(HOY, blower({ proximo: p, vencidos: [] }))))['Próximo cambio'])
      .toBe('Limpieza general · sin un trabajo registrado desde el que contar');
  });
  it('🔴 F3 pieza 4 · la próxima parada, siempre como estimación, y si el cambio cae antes o después', () => {
    const AL_DIA = aceite(MNT_ESTADO.AL_DIA, { faltanH: 300 });
    const txt = (b) => Object.fromEntries(fichaGrupo(modulo(cultivo()), conBlowers(HOY, blower(b))).rows)['Próxima parada'];
    const P = { fecha: '2026-11-10', pasada: false, dias: 21, n: 6 };
    const EST = '≈ 10/11 (estimada: ~21 días, sus últimas 6 corridas)';
    expect(txt({ proximo: AL_DIA, vencidos: [], parada: { ...P, cae: 'despues' } })).toBe(EST + ' · cambio de aceite cae después de esa parada');
    expect(txt({ proximo: AL_DIA, vencidos: [], parada: { ...P, cae: 'antes' } })).toBe(EST + ' · cambio de aceite cae ANTES de esa parada');
    expect(txt({ proximo: null, vencidos: [], parada: { ...P, cae: null } }), 'sin plan, sólo la fecha').toBe(EST);
    expect(txt({ parada: { ...P, cae: null } }), 'con algo vencido').toBe(EST + ' · lo vencido puede hacerse en esa parada');
    expect(txt({ proximo: AL_DIA, vencidos: [], parada: { ...P, pasada: true, fecha: '2026-10-29', cae: 'despues' } }))
      .toBe('Hoy (ya pasó sus ~21 días típicos, de sus últimas 6 corridas) · cambio de aceite cae después de esa parada');
    expect(txt({ parada: { ahora: true } })).toBe('Ahora: módulo sin cultivo · buen momento para lo vencido');
    expect(txt({ proximo: AL_DIA, vencidos: [], parada: { ahora: true } })).toBe('Ahora: módulo sin cultivo');
    expect(txt({ parada: null }), 'sin con qué estimar, no sale la fila').toBeUndefined();
  });

  it('A31 · el aviso nombra la actividad de la que habla la parada (puede no ser la más urgente del blower)', () => {
    const SIN = { actividad: 'Limpieza general', estado: MNT_ESTADO.SIN_DATOS, intervaloH: null, intervaloD: 30, actualH: 200, faltanH: null, faltanD: null };
    const txt = (b) => Object.fromEntries(fichaGrupo(modulo(cultivo()), conBlowers(HOY, blower(b))).rows)['Próxima parada'];
    const P = { fecha: '2026-11-10', pasada: false, dias: 21, n: 6 };
    expect(txt({ proximo: SIN, vencidos: [], parada: { ...P, cae: 'antes', actividad: 'Cambio de aceite' } }))
      .toBe('≈ 10/11 (estimada: ~21 días, sus últimas 6 corridas) · cambio de aceite cae ANTES de esa parada');
  });
  it('el horómetro que no avanza sale en la ficha, con el tramo', () => {
    expect(filasBlower(modulo(cultivo()), conBlowers(HOY, blower({ noAvanza: NO_AVANZA }))).at(-1))
      .toEqual(['⚠ Horómetro', 'sumó 50 h en 5 días con el módulo en cultivo (esperadas ~120) · del 17/10 al 22/10']);
    const minimo = { ...NO_AVANZA, esperadas: 96, dias: 4, minimo: true, sumo: 10 };
    expect(filasBlower(modulo(cultivo()), conBlowers(HOY, blower({ noAvanza: minimo }))).at(-1))
      .toEqual(['⚠ Horómetro', 'sumó 10 h en al menos 4 días con el módulo en cultivo (esperadas al menos ~96) · del 17/10 al 22/10']);
  });
  it('🔴 auditoría 30-10 · si el horómetro BAJÓ, la ficha y «Qué atender» lo dicen como lectura a revisar (decía «sumó −476 h»)', () => {
    const bajo = { desde: '2026-10-21', hasta: '2026-10-22', sumo: -476, esperadas: 24, dias: 1, minimo: false, bajo: true, de: 1500, a: 1024 };
    expect(filasBlower(modulo(cultivo()), conBlowers(HOY, blower({ noAvanza: bajo }))).at(-1))
      .toEqual(['⚠ Horómetro', 'bajó de 1.500 a 1.024 h: revisar la lectura · del 21/10 al 22/10']);
    const it1 = alertasParaAtender([modulo(cultivo())], null, conBlowers(HOY, blower({ proximo: null, vencidos: [], noAvanza: bajo }))).items.at(-1);
    expect(it1.detalle).toBe('Módulo 7 · el horómetro bajó de 1.500 a 1.024 h: revisar la lectura');
  });
  it('mientras carga, en un mes pasado o sin hojas de Mantenimiento, la ficha no dice nada del blower', () => {
    expect(filasBlower(modulo(cultivo()), conBlowers(PASADO, blower()))).toEqual([]);
    expect(fichaGrupo(modulo(null), conBlowers({ cargado: false, mesPasado: null }, blower())).rows).toEqual([['Estado', 'Cargando datos de producción…']]);
    expect(filasBlower(modulo(cultivo()), HOY)).toEqual([]);
    expect(filasBlower(modulo(cultivo()), { ...HOY, blowers: { porModulo: { M3: [blower()] } } }), 'el de otro módulo').toEqual([]);
  });
  it('«Qué atender hoy»: un renglón 🔧 por blower VENCIDO o con el horómetro parado (sólo hoy); los próximos, no', () => {
    const m = modulo(cultivo());
    const A = alertasParaAtender([m], null, conBlowers(HOY, blower()));
    expect(A.total).toBe(2 + 1);
    expect(A.items.at(-1)).toEqual({ tipo: 'blower', g: m, nombre: 'BLW-07', detalle: 'Módulo 7 · cambio de aceite venció hace 13,38 h' });
    const ambos = alertasParaAtender([m], null, conBlowers(HOY, blower({ noAvanza: NO_AVANZA }))).items.at(-1);
    expect(ambos.detalle).toBe('Módulo 7 · cambio de aceite venció hace 13,38 h · el horómetro sumó 50 h en 5 días con el módulo en cultivo (esperadas ~120)');
    const soloParado = alertasParaAtender([m], null, conBlowers(HOY, blower({ proximo: aceite(MNT_ESTADO.AL_DIA, { faltanH: 900 }), vencidos: [], noAvanza: NO_AVANZA })));
    expect(soloParado.total).toBe(3);
    const proximo = alertasParaAtender([m], null, conBlowers(HOY, blower({ proximo: aceite(MNT_ESTADO.PROXIMO, { faltanH: 16.65 }), vencidos: [] })));
    expect(proximo.total, 'un próximo no va a «Qué atender»').toBe(2);
    expect(proximo.items.some((it) => it.tipo === 'blower')).toBe(false);
    const pasado = alertasParaAtender([m], null, conBlowers(PASADO, blower()));
    expect(pasado.items.some((it) => it.tipo === 'blower'), 'un mes pasado se ve como estaba, sin blowers').toBe(false);
    expect(textoAlertasFS(A.total, null)).toBe('⚠ 3 para atender');
  });
});
