// @vitest-environment happy-dom
/* ============================================================
   MADURACIÓN · punto 5 de la ronda del 30-12. Datos FICTICIOS.
   Las reglas del 29-12 (límites de O₂ y temperatura; peso total obligatorio en Fin de Ciclo) se miraban en lo de PANTALLA: lo que el
   equipo guardaba de antes salía igual con ☁️ o 🔄. Decisión del usuario: retener esa fila (o ese envío) y decirlo; lo demás sale.
   Y al cambiar de pestaña, una lectura ya guardada fuera de rango no repite «NO se guardó» sin haber tecleado nada.
   ============================================================ */
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ENGINE = join(process.cwd(), 'public/registros/engine.js');
const SHELL = join(process.cwd(), 'src/views/registros/shell.html');
const H = {};
const avisos = [], envios = [];

beforeAll(async () => {
  window.__rgLib = { ...(await import('./security.js')), ...(await import('./modules.js')), ...(await import('./reproductivo.data.js')) };
  const host = document.createElement('div');
  host.className = 'registros-app';
  host.innerHTML = readFileSync(SHELL, 'utf8');
  document.body.appendChild(host);
  const epilogo = '\n;(function(){ var H = globalThis.__ENG; H.leer=function(n){ return eval(n); };'
    + 'toast=function(m){ H.aviso(String(m)); }; gasUrl=function(){ return "https://script.google.com/macros/s/AKfycbPRUEBA/exec"; };'
    + 'syncRateOk=function(){ return true; }; _madIngGasAlDia=async function(){ return true; };'
    + '_madFinConfirmarRepetidos=async function(){ return true; };'
    + '_postOnce=async function(b){ H.envio(JSON.parse(JSON.stringify(b))); return "ok"; };\n})();';
  globalThis.__ENG = H;
  H.aviso = (m) => avisos.push(m);
  H.envio = (b) => envios.push(b);
  new Function('window', 'document', 'localStorage', 'globalThis', readFileSync(ENGINE, 'utf8') + epilogo)(
    window, document, globalThis.localStorage, globalThis);
});
beforeEach(() => {
  // reloj quieto a mediodía: las grillas cambian de día a las 02:00
  const d = new Date(); d.setHours(12, 0, 0, 0);
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(d);
  globalThis.localStorage.clear();
  window.confirm = globalThis.confirm = () => true;
  H.leer('curMod=MAD_MOD, curTab="ingreso", _madGridDirty=false, _lastSyncFingerprint.clear()');
  avisos.length = envios.length = 0;
});
afterEach(() => { vi.useRealTimers(); });

const AYER = '2026-11-10';
const reg = (id, data) => ({ id, ts: 1, synced: false, syncedAt: null, data: { fecha: AYER, ...data } });
const sembrar = (ficha, regs) => globalThis.localStorage.setItem(H.leer('madKey')(ficha), JSON.stringify(regs));
const aviso = () => avisos.join(' | ');
const enviadas = (hoja) => envios.filter((e) => e.sheetName === hoja).flatMap((e) => e.rows);
const estado = (ficha) => Object.fromEntries(H.leer('loadMad')(ficha).map((r) => [r.id, r.synced]));
const zona = () => H.leer('MAD_ZONAS_FILAS')[0];

describe.each([['🔄 Sincronizar todo', 'syncAll'], ['☁️ de Salas', 'syncMadSalasGrid']])('lecturas guardadas fuera de rango · %s', (_n, fn) => {
  beforeEach(() => { if (fn === 'syncMadSalasGrid') H.leer('selTab("salas")'); avisos.length = 0; });

  it('🔴 la sala mala no sale y se dice cuál, con su día, hora y valor; la buena sí sale', async () => {
    sembrar('salas', [reg('mala', { sala: 'Sala 3', ox_06: 20, temp_06: 29 }), reg('buena', { sala: 'Sala 1', ox_06: 6, temp_06: 29 })]);
    await H.leer(fn)();
    expect(enviadas('Maduración Sala').map((r) => r[1]), aviso()).toEqual(['Sala 1']);
    expect(aviso()).toMatch(/No se envió una fila de Salas.*Sala 3 · 10\/11\/2026 · Oxígeno 6:00 = 20/);
    expect(estado('salas')).toEqual({ mala: false, buena: true });
  });

  it('🔴 mira la temperatura del agua, la de entrada y la ambiente', async () => {
    sembrar('salas', [reg('t', { sala: 'Sala 1', temp_08: 38 }), reg('e', { sala: 'Sala 2', ent_08: 3.3 }), reg('a', { sala: 'Sala 3', amb_08: 40 })]);
    await H.leer(fn)();
    expect(envios).toHaveLength(0);
    expect(aviso()).toMatch(/3 filas de Salas.*Temperatura 8:00 = 38.*Temperatura de entrada 8:00 = 3\.3.*Temperatura ambiente 8:00 = 40/);
  });

  it('🔴 y las zonas, con su tanque', async () => {
    const z = zona();
    sembrar('zonas', [reg('z', { zona: z.zona, tanque: z.tanque, ox_06: 1 })]);
    await H.leer(fn)();
    expect(envios).toHaveLength(0);
    expect(aviso()).toContain(`${z.zona} · T${z.tanque} · 10/11/2026 · Oxígeno 6:00 = 1`);
  });

  it('en los límites justos sale, y no avisa', async () => {
    sembrar('salas', [reg('x', { sala: 'Sala 1', ox_06: 2.5, ox_12: 10, temp_06: 20, temp_08: 36 })]);
    await H.leer(fn)();
    expect(enviadas('Maduración Sala')).toHaveLength(1);
    expect(aviso()).not.toMatch(/fuera de rango/);
  });
});

it('🔴 con todo retenido, 🔄 no dice «no hay datos pendientes» ni «registrados»', async () => {
  sembrar('salas', [reg('mala', { sala: 'Sala 3', ox_06: 20 })]);
  await H.leer('syncAll')();
  expect(aviso()).not.toMatch(/No hay datos pendientes|Datos registrados/);
  expect(document.getElementById('slbl').textContent).toMatch(/Salas pendiente \(lectura fuera de rango\)/);
});

describe('cambiar de pestaña con una lectura vieja fuera de rango', () => {
  const HOY = () => H.leer('_madGridDiaDeLaApp')();
  const ox = () => document.querySelector('#fp-salas [name="sg_0_ox_06"]');
  beforeEach(() => {
    sembrar('salas', [{ ...reg('v', { sala: H.leer('MAD_SALA_OPTS')[0], ox_06: 20, temp_06: 29 }), data: { fecha: HOY(), sala: H.leer('MAD_SALA_OPTS')[0], ox_06: 20, temp_06: 29 } }]);
    H.leer('selTab("salas")');
    expect(ox().value).toBe('20');
    avisos.length = 0;
  });
  it('🔴 sin tocar nada, no avisa y el valor sigue guardado', () => {
    H.leer('selTab("tanques")');
    expect(aviso()).not.toMatch(/fuera de rango/);
    expect(H.leer('loadMad')('salas')[0].data.ox_06).toBe(20);
  });
  it('🔴 lo que se teclea ahora fuera de rango sí avisa', () => {
    ox().value = '25'; H.leer('_madGridDirty=true');
    H.leer('selTab("tanques")');
    expect(aviso()).toMatch(/25 mg\/L está fuera de rango.*NO se guardó/);
  });
  it('💾 a mano sigue bloqueando la que ya estaba', () => {
    expect(H.leer('saveMadSalasGrid')()).toBe(-1);
    expect(aviso()).toMatch(/20 mg\/L está fuera de rango.*Corrige/);
  });
});

describe('Fin de Ciclo guardado con 💾 sin su peso total', () => {
  const CAB = () => H.leer('MAD_FIN_HEADERS');
  const fila = (o) => CAB().map((h) => (h in o ? o[h] : ''));
  const envio = (id, filas) => ({ id, ts: 1, fecha: AYER, filas: filas.length, payload: { sheetName: 'Maduración Fin de Ciclo', headers: CAB().slice(), rows: filas.map((o, i) => fila({ Fecha: AYER, Tipo: 'Parcial', Motivo: 'Descarte', ID: id + i, ...o })) } });
  const sinPeso = () => envio('viejo', [{ Lote: 'AA', Machos: 4, Hembras: 3 }, { Lote: 'BB', Machos: 1, Hembras: 0 }]);
  const conPeso = () => envio('bueno', [{ Lote: 'CC', Machos: 2, Hembras: 2, 'Peso total (kg)': 0.3 }]);
  const sembrarFin = (...l) => H.leer('madLocGuardar')('fin', l);
  const guardados = () => H.leer('madLocLeer')('fin');
  const iP = () => CAB().indexOf('Peso total (kg)');

  it.each(['syncAll', '_madLocEnviar'])('🔴 %s: el que no lo lleva se queda y se dice; los demás salen', async (fn) => {
    sembrarFin(sinPeso(), conPeso());
    if (fn === 'syncAll') await H.leer('syncAll')(); else await H.leer('_madLocEnviar')('fin', true);
    expect(enviadas('Maduración Fin de Ciclo').map((r) => r[1])).toEqual(['CC']);
    expect(guardados().map((e) => e.id)).toEqual(['viejo']);
    expect(aviso()).toMatch(/1 Fin de Ciclo guardado\(s\) sin el peso total/);
  });

  it('🔴 si sólo queda ése, 🔄 no dice que está todo ni que falló', async () => {
    sembrarFin(sinPeso());
    await H.leer('syncAll')();
    expect(envios).toHaveLength(0);
    expect(aviso()).not.toMatch(/No hay datos pendientes|Datos registrados|Error en|No fue posible/);
    expect(document.getElementById('slbl').textContent).toMatch(/falta el peso total/);
  });

  it('un cierre sin animales no lo necesita: sale', async () => {
    sembrarFin(envio('total', [{ Lote: 'DD', Tipo: 'Total' }]));
    await H.leer('_madLocEnviar')('fin', true);
    expect(envios).toHaveLength(1);
  });

  it('🔴 «⚖️ Peso total» lo pone en todas sus filas (con coma decimal) y entonces sale', async () => {
    sembrarFin(sinPeso(), conPeso());
    const caja = document.createElement('div');
    caja.innerHTML = H.leer('_madLocHTML')('fin');
    expect([...caja.querySelectorAll('.mad-loc-peso')].map((b) => b.dataset.id)).toEqual(['viejo']);
    window.prompt = globalThis.prompt = () => '5,76';
    H.leer('madFinPonerPeso')('viejo');
    expect(guardados()[0].payload.rows.map((r) => r[iP()])).toEqual([5.76, 5.76]);
    await H.leer('_madLocEnviar')('fin', true);
    expect(envios).toHaveLength(2);
    expect(guardados()).toHaveLength(0);
  });

  it.each(['', '0', 'abc', '1.234,5', '-3', null])('🔴 «%s» no vale: no cambia nada', (v) => {
    sembrarFin(sinPeso());
    window.prompt = globalThis.prompt = () => v;
    H.leer('madFinPonerPeso')('viejo');
    expect(guardados()[0].payload.rows.map((r) => r[iP()])).toEqual(['', '']);
  });
});
