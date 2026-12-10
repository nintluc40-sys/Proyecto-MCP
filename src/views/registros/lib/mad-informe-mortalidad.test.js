// @vitest-environment happy-dom
/* MADURACIÓN · ⚖️ SALDO · 📊 INFORME DE MORTALIDAD DE REPRODUCTORES (2026-12-10, usuario).
   «una función en la ficha de Saldo, donde permita al mes (cumplido los 30 días o definir con un filtro de rango), se genere un
   informe» con la metodología y el formato del usuario (formato Yugcha). Decisiones: CON COLORES; ajustes automáticos de CIERRE DE
   TANQUE (§5.2) y PARTES REPETIDOS (§5.4); la REORGANIZACIÓN (§5.3) sólo se señala en Control; sin Excel de auditoría; mes o rango.
   Lotes «Z…», año 2030 y cifras INVENTADAS. */
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ENGINE = join(process.cwd(), 'public/registros/engine.js');
const SHELL = join(process.cwd(), 'src/views/registros/shell.html');
const VENDOR = join(process.cwd(), 'public/vendor/xlsx.full.min.js');
const EXPORTAR = ['madInfModelo', 'madInfXlsxPartes', 'madInfXlsxBytes', 'madInfStylesXml', 'madInfMesDefecto', 'madInfPeriodoError',
  'madInfPartesRepetidos', 'MAD_INF_TANQUES', 'renderMadSaldo', 'madInfMesCambio', 'madInfDescargar', 'today'];
const H = {};
const avisos = [];

beforeAll(async () => {
  if (typeof globalThis.localStorage === 'undefined') {
    const m = new Map();
    globalThis.localStorage = {
      getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)),
      removeItem: (k) => m.delete(k), clear: () => m.clear(),
      key: (i) => Array.from(m.keys())[i] ?? null, get length() { return m.size; },
    };
  }
  new Function(readFileSync(VENDOR, 'utf8'))();
  const seguridad = await import('./security.js');
  const modulos = await import('./modules.js');
  const repro = await import('./reproductivo.data.js');
  window.__rgLib = { ...seguridad, ...modulos, ...repro };
  const host = document.createElement('div');
  host.className = 'registros-app';
  host.innerHTML = readFileSync(SHELL, 'utf8');
  document.body.appendChild(host);
  const epilogo = '\n;(function(){ var H = globalThis.__ENG;\n'
    + EXPORTAR.map((n) => 'try{ H[' + JSON.stringify(n) + '] = ' + n + '; }catch(_){}').join('\n')
    + '\ntry{ H.setToast=function(f){toast=f;}; }catch(_){}\n})();';
  globalThis.__ENG = H;
  new Function('window', 'document', 'localStorage', 'globalThis', readFileSync(ENGINE, 'utf8') + epilogo)(
    window, document, globalThis.localStorage, globalThis,
  );
  H.setToast((m, t) => avisos.push([m, t]));
});

// ── datos inventados ──────────────────────────────────────────────────────────
const cen = (Fecha, sala, Tanque, Lotes, Hembras, Machos) => ({ Fecha, Sala: 'Sala ' + sala, Tanque: String(Tanque), Lotes, Hembras: String(Hembras), Machos: String(Machos) });
const tq = (Fecha, sala, Tanque, x, Hora = '08:00', Parte = '1') => ({ Fecha, Sala: 'Sala ' + sala, Tanque: String(Tanque),
  'Hembras muertas': x.mH ?? '', 'Machos muertos': x.mM ?? '', 'Hembras muertas por descarte de selección': x.dH ?? '',
  'Machos muertos por descarte de selección': x.dM ?? '', Hora, Parte });
const mov = (Fecha, so, to, sd, td, H, M, Tipo = 'Transferencia') => ({ Fecha, Tipo, 'Sala origen': 'Sala ' + so, 'Tanque origen': String(to),
  'Sala destino': 'Sala ' + sd, 'Tanque destino': String(td), Hembras: String(H), Machos: String(M) });
const ingr = (Fecha, Lote, sala, Tanque, H, M, cg, pis, pH, pM) => ({ Fecha, Lote, 'Código genético': cg, 'Piscina Broodstock': pis,
  Sala: 'Sala ' + sala, Tanque: String(Tanque), Hembras: String(H), Machos: String(M), 'Peso promedio hembras (g)': String(pH), 'Peso promedio machos (g)': String(pM) });

const D1 = '2030-03-01', D2 = '2030-03-02', D3 = '2030-03-03';
const FUENTES = () => ({
  alimentacion: [
    cen('2030-02-28', 1, 1, 'ZA', 100, 80), cen('2030-02-28', 1, 2, 'ZB', 50, 40), cen('2030-02-28', 1, 5, 'ZB, ZA', 5, 5),
    cen('2030-02-28', 4, 1, 'ZC', 30, 20), cen('2030-02-28', 4, 2, 'ZC', 10, 10),
    cen(D1, 1, 1, 'ZA', 87, 74), cen(D1, 1, 1, 'ZQ', 1, 1),                  // la 2ª fila del mismo tanque y día no cuenta
    cen(D1, 1, 3, 'ZA', 10, 5), cen(D1, 1, 4, 'ZD', 20, 10), cen(D1, 1, 2, 'ZB', 50, 40), cen(D1, 4, 1, 'ZC', 29, 20),
    cen(D2, 1, 1, 'ZA', 87, 74), cen(D2, 5, 7, 'ZB', 48, 40), cen(D3, 1, 1, 'ZA', 87, 73),
  ],
  tanques: [
    tq(D1, 1, 1, { mH: 2, mM: 1, dH: 1 }), tq(D1, 4, 1, { mH: 1 }),
    tq(D2, 4, 2, { mH: 1 }),
    tq(D3, 4, 1, { mH: 1 }, '22:03', '5'), tq(D3, 4, 1, { mH: 1 }, '22:09', '6'),      // repetido: 6 min y cifras iguales
    tq(D3, 1, 1, { mM: 1 }, '10:00', '2'), tq(D3, 1, 1, { mM: 1 }, '10:30', '3'),      // 30 min: dos rondas, se suman
  ],
  movimientos: [mov(D1, 1, 1, 1, 3, 10, 5), mov(D2, 1, 2, 5, 7, 48, 40, 'Agrupación'), mov(D2, 4, 2, 5, 8, 12, 10)],
  ingresos: [ingr('2030-01-15', 'ZA', 1, 1, 100, 80, 'CG-A', 'P1', 70, 55), ingr('2030-01-20', 'ZA', 1, 6, 30, 30, 'CG-B', 'P2', 80, 60),
    ingr(D1, 'ZD', 1, 4, 20, 10, 'CG-1', 'P9', 60, 50)],
  lotes: [{ Fecha: '2030-02-10', Lote: 'ZA' }, { Fecha: '2030-02-12', Lote: 'ZA' }, { Fecha: '2030-03-05', Lote: 'ZD' }],
  cierres: [{ Fecha: D2, Lote: 'ZB', Tipo: 'Total', Motivo: 'Pedido' }, { Fecha: D1, Lote: 'ZA', Tipo: 'Parcial', Motivo: 'Descarte parcial' }],
});
const I = (s, t) => H.MAD_INF_TANQUES.findIndex((x) => x[0] === s && x[1] === t);
const fila = (M, d, s, t) => M.filas[d][I(s, t)];
const SER = (iso) => { const p = iso.split('-'); return Math.round((Date.UTC(+p[0], +p[1] - 1, +p[2]) - Date.UTC(1899, 11, 30)) / 86400000); };

describe('📊 Informe · periodo', () => {
  it('el mes por defecto es el último TERMINADO', () => {
    expect(H.madInfMesDefecto('2026-12-10')).toEqual({ desde: '2026-11-01', hasta: '2026-11-30' });
    expect(H.madInfMesDefecto('2027-01-01')).toEqual({ desde: '2026-12-01', hasta: '2026-12-31' });
    expect(H.madInfMesDefecto('2028-03-31')).toEqual({ desde: '2028-02-01', hasta: '2028-02-29' });
  });
  it('🔴 el periodo tiene que haber terminado, ir en orden y no pasar de 93 días', () => {
    expect(H.madInfPeriodoError('2026-11-01', '2026-11-30', '2026-12-01')).toBe('');
    expect(H.madInfPeriodoError('2026-11-01', '2026-12-01', '2026-12-01')).toMatch(/terminado/);
    expect(H.madInfPeriodoError('2026-11-05', '2026-11-04', '2026-12-01')).toMatch(/después/);
    expect(H.madInfPeriodoError('2026-07-31', '2026-11-01', '2026-12-01')).toMatch(/93/);
    expect(H.madInfPeriodoError('2026-08-01', '2026-11-01', '2026-12-02')).toBe('');            // 93 justos
    expect(H.madInfPeriodoError('2026-08-01', '2026-10-31', '2026-12-01')).toBe('');
    expect(H.madInfPeriodoError('', '2026-11-30', '2026-12-01')).toMatch(/Elige/);
  });
});

describe('📊 Informe · el encadenado (§3, §5.1)', () => {
  const M = () => H.madInfModelo(FUENTES(), D1, D3);
  it('los 38 tanques siempre, en el orden del formato, y un día por fecha', () => {
    const m = M();
    expect(m.dias).toEqual([D1, D2, D3]);
    expect(H.MAD_INF_TANQUES).toHaveLength(38);
    expect(m.filas[D1]).toHaveLength(38);
    expect(H.MAD_INF_TANQUES.slice(0, 2)).toEqual([[1, 1], [1, 2]]);
    expect(H.MAD_INF_TANQUES[27]).toEqual([4, 1]);
    expect(H.MAD_INF_TANQUES[37]).toEqual([5, 11]);
  });
  it('🔴 el día 1 arranca en el censo del día anterior; el final suma y resta cada columna', () => {
    const v = fila(M(), D1, 1, 1);
    expect([v.h0, v.m0]).toEqual([100, 80]);
    expect([v.mH, v.mM, v.dH, v.oH, v.oM]).toEqual([2, 1, 1, 10, 5]);
    expect([v.hf, v.mf]).toEqual([87, 74]);
  });
  it('🔴 cada día arranca en el final del anterior', () => {
    const m = M();
    expect([fila(m, D2, 1, 1).h0, fila(m, D2, 1, 1).m0]).toEqual([87, 74]);
    expect([fila(m, D2, 1, 3).h0, fila(m, D2, 1, 3).m0]).toEqual([10, 5]);
  });
  it('la entrada va al tanque de destino y la siembra al de su ingreso', () => {
    const m = M();
    expect([fila(m, D1, 1, 3).iH, fila(m, D1, 1, 3).iM, fila(m, D1, 1, 3).hf]).toEqual([10, 5, 10]);
    expect([fila(m, D1, 1, 4).sH, fila(m, D1, 1, 4).sM, fila(m, D1, 1, 4).lote]).toEqual([20, 10, 'ZD']);
  });
  it('🔴 la clave es (sala, tanque): la sala 4 T1 no es la sala 1 T1', () => {
    const v = fila(M(), D1, 4, 1);
    expect([v.h0, v.m0, v.mH, v.hf]).toEqual([30, 20, 1, 29]);
  });
  it('un tanque vacío sin movimiento no tiene lote ni atributos', () => {
    const v = fila(M(), D1, 1, 9);
    expect([v.h0, v.hf, v.lote, v.a]).toEqual([0, 0, '', null]);
  });
});

describe('📊 Informe · lote y atributos (§3, §4)', () => {
  it('🔴 siembra, inicio de producción (primer desove), código, piscina y pesos', () => {
    const a = fila(H.madInfModelo(FUENTES(), D1, D3), D1, 1, 1).a;
    expect(a).toEqual({ E: '2030-01-15', F: '2030-02-10', Y: 'CG-A', Z: 'ZA', AB: 'P1', AC: 70, AD: 55 });
  });
  it('🔴 sin ingreso en el propio tanque, los del lote en cualquier tanque (únicos con «/», pesos promediados)', () => {
    const a = fila(H.madInfModelo(FUENTES(), D1, D3), D1, 1, 3).a;          // ZA llegó a T3 por traslado
    expect(a).toEqual({ E: '2030-01-15', F: '2030-02-10', Y: 'CG-A/CG-B', Z: 'ZA', AB: 'P1/P2', AC: 75, AD: 58 });
  });
  it('🔴 el inicio de producción sólo si ya llegó', () => {
    const a = fila(H.madInfModelo(FUENTES(), D1, D3), D1, 1, 4).a;
    expect([a.E, a.F, a.Y, a.AB, a.AC, a.AD]).toEqual([D1, '', 'CG-1', 'P9', 60, 50]);
  });
  it('🔴 un lote cerrado («Total» en Fin de Ciclo) sale del rótulo DESDE EL DÍA SIGUIENTE, si queda otro', () => {
    const m = H.madInfModelo(FUENTES(), D1, D3);
    expect(m.cierreLote).toEqual({ ZB: D2 });
    expect(fila(m, D2, 1, 5).lote).toBe('ZB, ZA');
    expect(fila(m, D3, 1, 5).lote).toBe('ZA');
    expect(fila(m, D3, 5, 7).lote).toBe('ZB');                      // todos cerrados: se deja el original
  });
  it('🔴 un lote que el censo vuelve a mostrar después no está cerrado', () => {
    const f = FUENTES();
    f.alimentacion.push(cen(D3, 2, 16, 'ZB', 3, 3));
    expect(H.madInfModelo(f, D1, D3).cierreLote).toEqual({});
  });
  it('«Fin de vida útil» también cierra el lote', () => {
    const f = FUENTES();
    f.cierres = [{ Fecha: D1, Lote: 'ZA', Tipo: 'Parcial', Motivo: 'Fin de vida útil' }];
    f.alimentacion = f.alimentacion.filter((r) => !(r.Fecha > D1 && /ZA/.test(r.Lotes)));
    expect(H.madInfModelo(f, D1, D3).cierreLote).toEqual({ ZA: D1 });
  });
});

describe('📊 Informe · cierre de tanque (§5.2)', () => {
  it('🔴 el saldo que queda al vaciar el tanque pasa a Mortalidad y el tanque cierra en 0', () => {
    const m = H.madInfModelo(FUENTES(), D1, D3);
    const v = fila(m, D2, 1, 2);
    expect([v.oH, v.oM, v.mH, v.mM, v.hf, v.mf, v.cierre]).toEqual([48, 40, 2, 0, 0, 0, [2, 0]]);
    expect(m.ajustes.filter((a) => a.tipo === 'Cierre de tanque' && a.s === 1)).toEqual([
      { fecha: D2, s: 1, t: 2, lote: 'ZB', tipo: 'Cierre de tanque', H: 2, M: 0 }]);
  });
  it('🔴 con saldo NEGATIVO se resta de la mortalidad del día (y luego del descarte); lo que no alcanza queda negativo', () => {
    const m = H.madInfModelo(FUENTES(), D1, D3);
    const v = fila(m, D2, 4, 2);
    expect([v.mH, v.hf, v.mf, v.cierre]).toEqual([0, -2, 0, [-3, 0]]);
    expect(m.neg).toEqual([{ fecha: D2, s: 4, t: 2, lote: 'ZC', H: -2, M: 0 }, { fecha: D3, s: 4, t: 2, lote: 'ZC', H: -2, M: 0 }]);
  });
  it('el saldo negativo sale del DESCARTE cuando la mortalidad no alcanza', () => {
    const f = FUENTES();
    f.tanques.push(tq(D2, 4, 2, { dH: 5 }, '09:00', '2'));
    const v = fila(H.madInfModelo(f, D1, D3), D2, 4, 2);                // 10 − 12 − 1 − 5 = −8: −1 de mortalidad, −5 de descarte
    expect([v.mH, v.dH, v.hf]).toEqual([0, 0, -2]);
  });
  it('🔴 no hay cierre si el censo vuelve a mostrar el MISMO lote en los 3 días siguientes', () => {
    const f = FUENTES();
    f.alimentacion.push(cen('2030-03-05', 1, 2, 'ZB', 2, 0));
    const v = fila(H.madInfModelo(f, D1, D3), D2, 1, 2);
    expect([v.mH, v.hf, v.cierre]).toEqual([0, 2, undefined]);
  });
  it('el censo de OTRO lote en esos días no cuenta: el tanque se cierra igual', () => {
    const f = FUENTES();
    f.alimentacion.push(cen(D3, 1, 2, 'ZK', 9, 9));
    expect(fila(H.madInfModelo(f, D1, D3), D2, 1, 2).cierre).toEqual([2, 0]);
  });
  it('🔴 a los 4 días ya no cuenta', () => {
    const f = FUENTES();
    f.alimentacion.push(cen('2030-03-06', 1, 2, 'ZB', 2, 0));
    expect(fila(H.madInfModelo(f, D1, D3), D2, 1, 2).cierre).toEqual([2, 0]);
  });
  it('🔴 no hay cierre si ese día también ENTRAN animales', () => {
    const f = FUENTES();
    f.movimientos.push(mov(D2, 3, 22, 1, 2, 1, 0));
    expect(fila(H.madInfModelo(f, D1, D3), D2, 1, 2).cierre).toBeUndefined();
  });
  it('🔴 no hay cierre sin salida (sólo mortalidad)', () => {
    const v = fila(H.madInfModelo(FUENTES(), D1, D3), D1, 4, 1);
    expect(v.cierre).toBeUndefined();
  });
});

describe('📊 Informe · partes repetidos (§5.4)', () => {
  it('🔴 el segundo parte igual a ≤ 20 min no se suma; a 30 min son dos rondas y se suman', () => {
    const m = H.madInfModelo(FUENTES(), D1, D3);
    expect(fila(m, D3, 4, 1).mH).toBe(1);
    expect(fila(m, D3, 1, 1).mM).toBe(2);
    expect(m.repetidos).toEqual([{ fecha: D3, s: 4, horaA: '22:03', horaB: '22:09', tanques: [{ t: 1, H: 1, M: 0 }] }]);
    expect(m.ajustes.filter((a) => a.tipo === 'Parte repetido excluido')).toEqual([
      { fecha: D3, s: 4, t: 1, lote: 'ZC', tipo: 'Parte repetido excluido', H: -1, M: 0, horaA: '22:03', horaB: '22:09' }]);
  });
  it('con cifras distintas en un tanque común no es repetido', () => {
    const f = FUENTES();
    f.tanques.push(tq(D3, 4, 2, { mH: 1 }, '22:03', '5'), tq(D3, 4, 2, { mH: 2 }, '22:09', '6'));
    expect(H.madInfModelo(f, D1, D3).repetidos).toEqual([]);
  });
  it('a 21 minutos ya no es repetido', () => {
    const f = FUENTES();
    f.tanques = f.tanques.map((r) => (r.Hora === '22:09' ? { ...r, Hora: '22:24' } : r));
    expect(H.madInfModelo(f, D1, D3).repetidos).toEqual([]);
  });
  it('dos partes en cero no son repetidos (la suma tiene que pasar de 0)', () => {
    const r = H.madInfPartesRepetidos([
      { i: 0, fecha: D1, s: 2, t: 16, mH: 0, mM: 0, dH: 0, dM: 0, hora: '07:00', parte: '1' },
      { i: 1, fecha: D1, s: 2, t: 16, mH: 0, mM: 0, dH: 0, dM: 0, hora: '07:05', parte: '2' }]);
    expect(r.casos).toEqual([]);
  });
  it('de otra sala u otro día no son repetidos', () => {
    const base = { mH: 1, mM: 0, dH: 0, dM: 0 };
    const r = H.madInfPartesRepetidos([
      { i: 0, fecha: D1, s: 2, t: 16, ...base, hora: '07:00', parte: '1' }, { i: 1, fecha: D1, s: 3, t: 16, ...base, hora: '07:05', parte: '2' },
      { i: 2, fecha: D2, s: 2, t: 16, ...base, hora: '07:05', parte: '3' }]);
    expect(r.casos).toEqual([]);
  });
});

describe('📊 Informe · reorganización (§5.3: se AJUSTA al censo; decisión del 10-12 tras ver noviembre)', () => {
  // T1 tenía 50 ♀; la agrupación de 10 a T2 está en el censo (T1 20, T2 30) pero Movimientos no trae el resto.
  const REORG = () => ({
    alimentacion: [cen('2030-02-28', 4, 1, 'ZC', 50, 0), cen(D1, 4, 1, 'ZC', 20, 0), cen(D1, 4, 2, 'ZC', 30, 0)],
    tanques: [], movimientos: [mov(D1, 4, 1, 4, 2, 10, 0, 'Agrupación')], ingresos: [], lotes: [], cierres: [],
  });
  it('🔴 se detecta: traslados dentro de la sala y balance lejos del censo sin que la sala pierda animales', () => {
    const m = H.madInfModelo(REORG(), D1, D1);
    expect(m.reorg.map((x) => [x.t, x.hf, x.cH, x.dH, x.lote])).toEqual([[1, 40, 20, 20, 'ZC'], [2, 10, 30, -20, 'ZC']]);
  });
  it('🔴 y los traslados del día pasan a ser el NETO que lleva al censo (salida o entrada), anotado en Control', () => {
    const m = H.madInfModelo(REORG(), D1, D1);
    const t1 = fila(m, D1, 4, 1), t2 = fila(m, D1, 4, 2);
    expect([t1.oH, t1.iH, t1.hf, t2.oH, t2.iH, t2.hf]).toEqual([30, 0, 20, 0, 30, 30]);
    expect(t1.reorg).toEqual({ H: -30, M: 0, oH: 20, oM: 0 });
    expect(m.ajustes).toEqual([
      { fecha: D1, s: 4, t: 1, tipo: 'Reorganización de sala', H: -30, M: 0, lote: 'ZC' },
      { fecha: D1, s: 4, t: 2, tipo: 'Reorganización de sala', H: 30, M: 0, lote: 'ZC' }]);
  });
  it('🔴 el censo aún no trae las TRANSFERENCIAS del día: se suman al objetivo', () => {
    const f = REORG();
    f.movimientos.push(mov(D1, 4, 2, 4, 1, 5, 0));
    const m = H.madInfModelo(f, D1, D1);
    expect([fila(m, D1, 4, 1).hf, fila(m, D1, 4, 2).hf]).toEqual([25, 25]);
  });
  it('🔴 sin censo ese día en la sala, el del día siguiente tal cual', () => {
    const f = REORG();
    f.alimentacion = [cen('2030-02-28', 4, 1, 'ZC', 50, 0), cen(D2, 4, 1, 'ZC', 20, 0), cen(D2, 4, 2, 'ZC', 30, 0)];
    f.movimientos.push(mov(D1, 4, 2, 4, 1, 5, 0));
    const m = H.madInfModelo(f, D1, D1);
    expect([fila(m, D1, 4, 1).hf, fila(m, D1, 4, 2).hf]).toEqual([20, 30]);
  });
  it('🔴 no se aplica el cierre en esos tanques (su saldo no es mortalidad)', () => {
    const m = H.madInfModelo(REORG(), D1, D1);
    expect([fila(m, D1, 4, 1).cierre, fila(m, D1, 4, 1).mH]).toEqual([undefined, 0]);
    expect(m.ajustes.filter((a) => a.tipo === 'Cierre de tanque')).toEqual([]);
  });
  it('🔴 un tanque que el censo ya no muestra cuenta como vacío y queda en 0 (nunca negativo)', () => {
    const f = REORG();
    f.alimentacion = [cen('2030-02-28', 4, 1, 'ZC', 50, 0), cen(D1, 4, 2, 'ZC', 50, 0)];
    f.movimientos = [mov(D1, 4, 1, 4, 2, 10, 0)];
    const m = H.madInfModelo(f, D1, D1);
    expect(m.reorg.map((x) => [x.t, x.cH, x.dH])).toEqual([[1, 0, 40], [2, 50, -40]]);
    expect([fila(m, D1, 4, 1).hf, fila(m, D1, 4, 2).hf, m.neg]).toEqual([0, 60, []]);
  });
  it('diferencias de 10 o menos no se tocan', () => {
    const f = REORG();
    f.alimentacion = [cen('2030-02-28', 4, 1, 'ZC', 50, 0), cen(D1, 4, 1, 'ZC', 30, 0), cen(D1, 4, 2, 'ZC', 20, 0)];
    const m = H.madInfModelo(f, D1, D1);
    expect([m.reorg, fila(m, D1, 4, 1).oH, fila(m, D1, 4, 2).iH]).toEqual([[], 10, 10]);   // diferencias de ±10: lo de la hoja
  });
  it('si la sala PIERDE animales no es reorganización', () => {
    const f = REORG();
    f.alimentacion = [cen('2030-02-28', 4, 1, 'ZC', 50, 0), cen(D1, 4, 1, 'ZC', 20, 0), cen(D1, 4, 2, 'ZC', 10, 0)];
    expect(H.madInfModelo(f, D1, D1).reorg).toEqual([]);
  });
  it('sin traslados dentro de la sala no se toca', () => {
    const f = REORG();
    f.movimientos = [mov(D1, 4, 1, 5, 7, 10, 0)];
    expect(H.madInfModelo(f, D1, D1).reorg).toEqual([]);
  });
  it('🔴 en el Excel: los traslados ajustados en amarillo con comentario', () => {
    const x = H.madInfXlsxPartes(H.madInfModelo(REORG(), D1, D1), {}), s = x.partes['xl/worksheets/sheet1.xml'];
    expect([estiloR(s, 'Q32'), estiloR(s, 'S33'), estiloR(s, 'Q33')]).toEqual([46, 46, 28]);
    expect(x.partes['xl/comments1.xml']).toContain('<comment ref="Q32"');
    expect(x.partes['xl/comments1.xml']).toContain('Reorganización de la sala: los traslados de este día se calcularon con el censo (20 H / 0 M');
    expect(x.partes['xl/worksheets/sheet2.xml']).toContain('Reorganizaciones ajustadas al censo');
  });
});
const estiloR = (xml, ref) => { const m = new RegExp('<c r="' + ref + '" s="(\\d+)"').exec(xml); return m ? +m[1] : null; };

describe('📊 Informe · el resumen del periodo y Control', () => {
  it('🔴 el resumen suma cada columna de los días y empata con el último día', () => {
    const m = H.madInfModelo(FUENTES(), D1, D3);
    const r = m.resumen[I(1, 1)];
    expect([r.h0, r.m0, r.mH, r.mM, r.dH, r.oH, r.hf, r.mf]).toEqual([100, 80, 2, 3, 1, 10, 87, 72]);
    expect(r.lotes).toEqual(['ZA']);
    expect(r.ultCenso).toEqual({ fecha: D3, cH: 87, cM: 73, hf: 87, mf: 72 });
    const fin = m.filas[D3].reduce((a, v) => a + v.hf, 0);
    expect(m.tot.hf).toBe(fin);
    expect(m.tot.h0 + m.tot.sH - m.tot.mH - m.tot.oH + m.tot.iH - m.tot.dH).toBe(m.tot.hf);
  });
});

// ── el Excel ──────────────────────────────────────────────────────────────────
const celda = (xml, ref) => { const m = new RegExp('<c r="' + ref + '"[^>]*?(?:/>|>[\\s\\S]*?</c>)').exec(xml); return m ? m[0] : null; };
const estilo = (xml, ref) => { const c = celda(xml, ref); return c ? +(/ s="(\d+)"/.exec(c) || [])[1] : null; };
const formula = (xml, ref) => {
  const c = celda(xml, ref); const m = c && /<f>([^<]*)<\/f>/.exec(c);
  return m ? m[1].replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&') : null;
};
const valor = (xml, ref) => { const c = celda(xml, ref); const m = c && /<v>([^<]*)<\/v>|<t[^>]*>([^<]*)<\/t>/.exec(c); return m ? (m[1] ?? m[2]) : null; };

describe('📊 Informe · el Excel (§6)', () => {
  const X = () => H.madInfXlsxPartes(H.madInfModelo(FUENTES(), D1, D3), { hoy: '2030-04-02' });
  it('nombre y hoja: rango → fechas; mes entero → «Mes Año»', () => {
    const x = X();
    expect(x.hoja).toBe('1-mar a 3-mar 2030');
    expect(x.nombre).toBe('Informe Mortalidad Reproductores Maduracion - 2030-03-01 a 2030-03-03.xlsx');
    const mes = H.madInfXlsxPartes(H.madInfModelo(FUENTES(), '2030-02-01', '2030-02-28'), {});
    expect(mes.hoja).toBe('Febrero 2030');
    expect(mes.nombre).toBe('Informe Mortalidad Reproductores Maduracion - Febrero 2030.xlsx');
    expect(mes.partes['xl/worksheets/sheet1.xml']).toContain('RESUMEN DEL MES · FEBRERO 2030 (1-feb al 28-feb)');
  });
  it('🔴 una tabla cada 44 filas: fecha, título combinado, totales con SUM', () => {
    const s = X().partes['xl/worksheets/sheet1.xml'];
    expect(valor(s, 'F2')).toBe(String(SER(D1)));
    expect(valor(s, 'F46')).toBe(String(SER(D2)));
    expect(valor(s, 'K2')).toBe('HOJA DE REPORTE DEL MOVIMIENTO DIARIO DE ADULTOS EN MADURACIÓN');
    expect(s).toContain('<mergeCell ref="K2:X2"/>');
    expect(s).toContain('<mergeCell ref="Y3:Y4"/>');
    expect(s).toContain('<mergeCell ref="D43:F43"/>');
    expect(valor(s, 'D43')).toBe('TOTALES EN PRODUCCION');
    expect(formula(s, 'W43')).toBe('SUM(W5:W42)');
  });
  it('🔴 fórmulas: balance final, edad, DO y el balance actual del día siguiente', () => {
    const s = X().partes['xl/worksheets/sheet1.xml'];
    expect(formula(s, 'W5')).toBe('I5+K5-M5+O5-Q5+S5-U5');
    expect(formula(s, 'X5')).toBe('J5+L5-N5+P5-R5+T5-V5');
    expect(valor(s, 'W5')).toBe('87');
    expect(valor(s, 'I5')).toBe('100');
    expect(formula(s, 'I5')).toBeNull();
    expect(formula(s, 'I49')).toBe('W5');
    expect(formula(s, 'G5')).toBe('IF(E5>0,$F$2-E5,"")');
    expect(valor(s, 'G5')).toBe(String(SER(D1) - SER('2030-01-15')));
    expect(valor(s, 'H5')).toBe(String(SER(D1) - SER('2030-02-10')));
    expect(valor(s, 'H8')).toBe('0');                                   // T4: sin producción aún → −(fecha − siembra) = 0
  });
  it('🔴 los movimientos en 0 van vacíos', () => {
    const s = X().partes['xl/worksheets/sheet1.xml'];
    expect(valor(s, 'K5')).toBeNull();
    expect(valor(s, 'M5')).toBe('2');
  });
  it('🔴 colores del formato por sala (D, Z y Mortalidad)', () => {
    const s = X().partes['xl/worksheets/sheet1.xml'];
    // filas: sala 1 desde la 5, sala 2 desde la 20, sala 3 desde la 26, sala 4 desde la 32, sala 5 desde la 38
    expect([estilo(s, 'D5'), estilo(s, 'D20'), estilo(s, 'D26'), estilo(s, 'D32'), estilo(s, 'D38')]).toEqual([40, 40, 26, 24, 40]);
    expect([estilo(s, 'Z5'), estilo(s, 'Z13'), estilo(s, 'Z32'), estilo(s, 'Z38')]).toEqual([43, 19, 47, 31]);   // con lote: «reducir»
    expect([estilo(s, 'M5'), estilo(s, 'M20'), estilo(s, 'M26'), estilo(s, 'M32')]).toEqual([16, 21, 21, 20]);
  });
  it('🔴 el ajuste va en amarillo con comentario: cierre y parte repetido', () => {
    const x = X(), s = x.partes['xl/worksheets/sheet1.xml'];
    expect(estilo(s, 'M50')).toBe(50);                                 // sala 1, T2, 2-mar: cierre
    expect(valor(s, 'M50')).toBe('2');
    expect(estilo(s, 'M120')).toBe(52);                                // sala 4, T1, 3-mar: parte repetido
    expect(x.notas).toBe(2);
    expect(x.partes['xl/comments1.xml']).toContain('<comment ref="M50"');
    expect(x.partes['xl/comments1.xml']).toContain('Incluye el saldo al cierre del tanque no registrado en las hojas: 2 H / 0 M.');
    expect(x.partes['xl/comments1.xml']).toContain('Se excluyó el parte repetido de las 22:09 (igual al de las 22:03)');
    expect(x.partes['xl/drawings/vmlDrawing1.vml']).toContain('<x:Row>119</x:Row><x:Column>12</x:Column>');
    expect(s).toContain('<legacyDrawing r:id="rId2"/>');
    expect(x.partes['[Content_Types].xml']).toContain('/xl/comments1.xml');
  });
  it('sin ajustes no hay comentarios ni dibujo', () => {
    const f = FUENTES();
    f.alimentacion.push(cen('2030-03-04', 1, 2, 'ZB', 2, 0));
    f.movimientos = f.movimientos.filter((r) => r['Sala origen'] !== 'Sala 4');
    f.tanques = f.tanques.filter((r) => r.Hora !== '22:09');
    const x = H.madInfXlsxPartes(H.madInfModelo(f, D1, D3), {});
    expect(x.notas).toBe(0);
    expect(x.partes['xl/comments1.xml']).toBeUndefined();
    expect(x.partes['xl/worksheets/sheet1.xml']).not.toContain('legacyDrawing');
  });
  it('🔴 resumen: balance del día 1, suma de los días, % de mortalidad y empate', () => {
    const s = X().partes['xl/worksheets/sheet1.xml'];
    expect(valor(s, 'K134')).toBe('RESUMEN DEL PERIODO (1-mar al 3-mar 2030)');
    expect(formula(s, 'I137')).toBe('I5');
    expect(formula(s, 'N137')).toBe('N5+N49+N93');
    expect(valor(s, 'N137')).toBe('3');
    expect(estilo(s, 'N137')).toBe(54);
    expect(formula(s, 'AE137')).toBe('IF((I137+K137+O137+S137)>0,M137/(I137+K137+O137+S137),"")');
    expect(valor(s, 'AE137')).toBe(String(2 / 100));
    expect(formula(s, 'W176')).toBe('W131');
    expect(formula(s, 'W177')).toBe('W175-W176');
    expect(valor(s, 'W177')).toBe('0');
    expect(valor(s, 'D179')).toMatch(/^% Mort\. = Mortalidad ÷ \(Balance al 1-mar/);
  });
  it('impresión: un salto por tabla, área D2:AF hasta la nota, rojo en los negativos', () => {
    const x = X(), s = x.partes['xl/worksheets/sheet1.xml'];
    expect(s).toContain('<rowBreaks count="3" manualBreakCount="3"><brk id="45" max="16383" man="1"/><brk id="89" max="16383" man="1"/><brk id="133" max="16383" man="1"/></rowBreaks>');
    expect(x.partes['xl/workbook.xml']).toContain("'1-mar a 3-mar 2030'!$D$2:$AF$179");
    expect(s).toContain('<conditionalFormatting sqref="W2:X176">');
    expect(s).toContain('<pageSetup orientation="landscape" fitToHeight="0"/>');
  });
  it('🔴 Control: ajustes, total de cierres, reorganización y negativos', () => {
    const c = X().partes['xl/worksheets/sheet2.xml'];
    expect(c).toContain('Parte repetido excluido');
    expect(c).toContain('Total cierres');
    expect(c).toContain('ZB cerrado el 2-mar');
    expect(c).toContain('hay 2 (ver abajo).');
    expect(c).toContain('Reorganizaciones ajustadas al censo');
    expect(c).toContain('>Ninguna<');
    expect(c).toContain('leídas el 2030-04-02');
  });
  it('los estilos son los del formato: 104, con el amarillo FFF2CC y el rojo de los negativos', () => {
    const st = H.madInfStylesXml();
    expect(st).toContain('<cellXfs count="104">');
    expect(st).toContain('<fgColor rgb="FFFFF2CC"/>');
    expect(st).toContain('<dxf><font><b/><color rgb="FF9C0006"/></font><fill><patternFill patternType="solid"><fgColor rgb="FFFFC7CE"/>');
    expect(st).toContain('<numFmt numFmtId="165" formatCode="#,##0;\\-#,##0;"/>');
  });
  it('🔴 el .xlsx se abre: hojas, valores y fórmulas', () => {
    const x = X(), b = H.madInfXlsxBytes(x.partes, window.XLSX);
    const wb = window.XLSX.read(b, { type: 'array', cellFormula: true });
    expect(wb.SheetNames).toEqual(['1-mar a 3-mar 2030', 'Control']);
    const s = wb.Sheets[wb.SheetNames[0]];
    expect(s.F2.v).toBe(SER(D1));
    expect(s.W5.v).toBe(87);
    expect(s.W5.f).toBe('I5+K5-M5+O5-Q5+S5-U5');
    expect(s.Y5.v).toBe('CG-A');
    expect(H.madInfXlsxBytes(x.partes, {})).toBeNull();
  });
});

describe('📊 Informe · en la ficha de Saldo', () => {
  it('🔴 propone el último mes terminado y el mes elegido llena desde–hasta', () => {
    H.renderMadSaldo();
    const def = H.madInfMesDefecto(H.today());
    expect(document.getElementById('ms-inf-mes').value).toBe(def.desde.slice(0, 7));
    expect([document.getElementById('ms-inf-desde').value, document.getElementById('ms-inf-hasta').value]).toEqual([def.desde, def.hasta]);
    document.getElementById('ms-inf-mes').value = '2028-02';
    H.madInfMesCambio();
    expect([document.getElementById('ms-inf-desde').value, document.getElementById('ms-inf-hasta').value]).toEqual(['2028-02-01', '2028-02-29']);
  });
  it('🔴 un periodo sin terminar no se pide: avisa y no lee nada', async () => {
    H.renderMadSaldo();
    document.getElementById('ms-inf-desde').value = H.madInfMesDefecto(H.today()).desde;
    document.getElementById('ms-inf-hasta').value = H.today();
    avisos.length = 0;
    await H.madInfDescargar();
    expect(avisos).toHaveLength(1);
    expect(avisos[0][0]).toMatch(/terminado/);
  });
});
