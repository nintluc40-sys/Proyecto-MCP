// @vitest-environment happy-dom
/* ============================================================
   DESINFECCIÓN · LO QUE VUELVE A «—» TAMBIÉN SE CORRIGE EN LA HOJA (A10, 2026-11-06)

   LO QUE PASABA: «Registro_Desinfección» se escribe por llave (Fecha+Módulo+Tipo+Categoría+Elemento, upsert), y el envío
   sólo llevaba los elementos con estado u observación propia. Uno marcado «Sí», enviado, y vuelto a «—» después, no
   viajaba: la hoja se quedaba con su «Sí».

   AHORA (usuario: «Sin tocar el Apps Script»): se anota, por módulo y fecha, lo que viaja con contenido; si después falta,
   viaja con «—» y la fila de la hoja queda en «—». (Hasta el 2026-12-24 viajaba vacía, y el Apps Script conservaba el «Sí»:
   estas pruebas sólo miraban el envío. El último bloque lo pasa por el Apps Script REAL.) Lo que ya viajó en blanco se olvida. Por los tres caminos de envío:
   ☁️ de la ficha, 🔄 de hoy y 🔄 de los días anteriores.

   Motor REAL sobre el shell real; la red, simulada. Datos ficticios.
   ============================================================ */
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createContext, Script } from 'node:vm';

const ENGINE = join(process.cwd(), 'public/registros/engine.js');
const SHELL = join(process.cwd(), 'src/views/registros/shell.html');
const EXPORTAR = ['saveE', 'localSave', 'localSync', 'syncOneFicha', 'syncAll', '_previasEnviarFichas', 'DX_ENV_KEY', 'PRE', '_invalidateLoadE', '_lastSyncFingerprint',
  '_allAppStorageKeys'];
const H = {};
const envios = [];

const almacen = (() => {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
    clear: () => { m.clear(); },
    key: (i) => Array.from(m.keys())[i] ?? null,
    get length() { return m.size; },
  };
})();

beforeAll(async () => {
  window.__rgLib = { ...(await import('./security.js')), ...(await import('./modules.js')), ...(await import('./reproductivo.data.js')) };
  const host = document.createElement('div');
  host.className = 'registros-app';
  host.innerHTML = readFileSync(SHELL, 'utf8');
  document.body.appendChild(host);
  const epilogo = '\n;(function(){ var H = globalThis.__ENG;\n'
    + EXPORTAR.map((n) => `try{ H[${JSON.stringify(n)}] = ${n}; }catch(_){}`).join('\n')
    + '\ntry{ H.setToast=function(f){toast=f;}; }catch(_){}'
    + '\ntry{ H.setPostOnce=function(f){_postOnce=f;}; }catch(_){}'
    + '\ntry{ H.construir=buildDesinfeccionPayload; H.setCollect=function(f){ collect=f; }; }catch(_){}'
    + '\ntry{ H.setGasUrl=function(f){gasUrl=f;}; }catch(_){}'
    + '\ntry{ H.setRate=function(f){syncRateOk=f;}; }catch(_){}'
    + '\ntry{ H.setVista=function(m,t){ curMod=m; curTab=t; }; }catch(_){}\n})();';
  globalThis.__ENG = H;
  new Function('window', 'document', 'localStorage', 'globalThis', readFileSync(ENGINE, 'utf8') + epilogo)(window, document, almacen, globalThis);
  H.setToast(() => {});
  H.setPostOnce(async (b) => { envios.push(JSON.parse(JSON.stringify(b))); return 'ok'; });
  H.setGasUrl(() => 'https://script.google.com/macros/s/AKfycbPRUEBA/exec');
  H.setRate(() => true);
  globalThis.fetch = async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ ok: true }) });
});

const MOD = 1;
const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const HOY = iso(new Date());
const AYER = iso(new Date(Date.now() - 864e5));
const RES = 'dx_1_materiales_0';   // Tipo 1 · Materiales · «Reservorio»
const LIN = 'dx_1_materiales_1';   // Tipo 1 · Materiales · «Líneas de agua»
const BOT = 'dx_1_personal_0';     // Tipo 1 · Personal · «Botas»
const ficha = (extra) => ({ fecha: HOY, corrida: '601', ...extra });
const desinf = () => envios.filter((e) => e.sheetName === 'Registro_Desinfección');
const ultimo = () => desinf().at(-1);
/** La fila del elemento en el envío, o undefined: [Estado, Observaciones]. */
const fila = (env, elem) => { const r = env.rows.find((x) => x[5] === elem); return r && [r[6], r[7]]; };
const enviarHoy = async (data) => { H.saveE(MOD, 'desinfeccion', data, false); await H.syncOneFicha('desinfeccion'); };

const POST_OK = async (b) => { envios.push(JSON.parse(JSON.stringify(b))); return 'ok'; };
/** Google RECHAZA el envío: no llega y no se queda en la cola. */
const POST_RECHAZO = async (b) => { envios.push(JSON.parse(JSON.stringify(b))); return 'rejected'; };
/** Lo anotado como enviado con contenido, de MOD en HOY. */
const anotados = () => ((JSON.parse(almacen.getItem(H.DX_ENV_KEY) || '{}')[String(MOD)] || {})[HOY] || []);

beforeEach(() => {
  almacen.clear();
  H._invalidateLoadE();
  envios.length = 0;
  H.setPostOnce(POST_OK);
  H._lastSyncFingerprint.clear();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  globalThis.confirm = () => true;
  H.setVista(MOD, 'desinfeccion');
});
afterEach(() => { vi.useRealTimers(); });

describe('A10 · Desinfección: lo que vuelve a «—»', () => {
  it('🔴 un elemento enviado «Sí» y vuelto a «—» viaja EN BLANCO (antes no viajaba y la hoja seguía en «Sí»)', async () => {
    await enviarHoy(ficha({ [RES + '_estado']: 'Sí', [LIN + '_estado']: 'No' }));
    expect(fila(ultimo(), 'Reservorio')).toEqual(['Sí', '']);
    await enviarHoy(ficha({ [LIN + '_estado']: 'No' }));
    expect(desinf()).toHaveLength(2);
    expect(fila(ultimo(), 'Reservorio')).toEqual(['—', '—']);
    expect(fila(ultimo(), 'Líneas de agua')).toEqual(['No', '']);
    expect(ultimo().rows.find((x) => x[5] === 'Reservorio').slice(0, 2)).toEqual([HOY, 'M01']);   // la MISMA llave de la hoja
  });

  it('lo que ya viajó en blanco se olvida: el envío siguiente no lo repite', async () => {
    await enviarHoy(ficha({ [RES + '_estado']: 'Sí', [LIN + '_estado']: 'No' }));
    await enviarHoy(ficha({ [LIN + '_estado']: 'No' }));
    await enviarHoy(ficha({ [LIN + '_estado']: 'Sí' }));
    expect(fila(ultimo(), 'Reservorio')).toBeUndefined();
  });

  it('🔴 con todo vuelto a «—», se envía igual: la hoja se vacía de ese día (antes, «no se envió nada»)', async () => {
    await enviarHoy(ficha({ [RES + '_estado']: 'Sí', [BOT + '_obs']: 'Lavadas dos veces' }));
    await enviarHoy(ficha({}));
    expect(desinf()).toHaveLength(2);
    expect(fila(ultimo(), 'Reservorio')).toEqual(['—', '—']);
    expect(fila(ultimo(), 'Botas')).toEqual(['—', '—']);
  });

  it('una observación propia también es contenido: al borrarla, viaja en blanco', async () => {
    await enviarHoy(ficha({ [BOT + '_obs']: 'Lavadas dos veces' }));
    expect(fila(ultimo(), 'Botas')).toEqual(['', 'Lavadas dos veces']);
    await enviarHoy(ficha({ [LIN + '_estado']: 'Sí' }));
    expect(fila(ultimo(), 'Botas')).toEqual(['—', '—']);
  });

  it('lo de una fecha no se manda en blanco en otra', async () => {
    await enviarHoy(ficha({ fecha: AYER, [RES + '_estado']: 'Sí' }));
    await enviarHoy(ficha({ [LIN + '_estado']: 'Sí' }));
    expect(fila(ultimo(), 'Reservorio')).toBeUndefined();
  });

  it('🔴 también por 🔄 de los días ANTERIORES', async () => {
    const clave = H.PRE + 'M01_desinfeccion_' + AYER;
    const guardar = (data) => {
      almacen.setItem(clave, JSON.stringify({ mod: MOD, ficha: 'desinfeccion', date: AYER, savedAt: 1, updatedAt: Date.now(), synced: false, data }));
      H._invalidateLoadE();
    };
    guardar({ fecha: AYER, corrida: '601', [RES + '_estado']: 'Sí', [LIN + '_estado']: 'No' });
    await H._previasEnviarFichas(MOD, 'https://script.google.com/macros/s/AKfycbPRUEBA/exec');
    expect(fila(ultimo(), 'Reservorio')).toEqual(['Sí', '']);
    H._lastSyncFingerprint.clear();
    guardar({ fecha: AYER, corrida: '601', [LIN + '_estado']: 'No' });
    await H._previasEnviarFichas(MOD, 'https://script.google.com/macros/s/AKfycbPRUEBA/exec');
    expect(fila(ultimo(), 'Reservorio')).toEqual(['—', '—']);
  });

  it('🔴 y por 🔄 de hoy (syncAll)', async () => {
    H.saveE(MOD, 'desinfeccion', ficha({ [RES + '_estado']: 'Sí' }), false);
    await H.syncAll();
    expect(fila(ultimo(), 'Reservorio')).toEqual(['Sí', '']);
    H._lastSyncFingerprint.clear();
    H.saveE(MOD, 'desinfeccion', ficha({ [LIN + '_estado']: 'Sí' }), false);
    await H.syncAll();
    expect(fila(ultimo(), 'Reservorio')).toEqual(['—', '—']);
  });
});

/* Revisión de la B (2026-11-07, usuario: «Sí, los cuatro así») · LO ENVIADO SE ANOTA DESPUÉS DE ENVIAR. Se anotaba ANTES:
   si el envío en blanco fallaba sin quedarse en la cola (rechazado, en curso, sin espacio en la cola), el equipo ya había
   olvidado el elemento, el siguiente envío no lo llevaba y la hoja se quedaba con su «Sí» para siempre. */
describe('A10 · Desinfección: el blanco que no llegó se vuelve a mandar', () => {
  it('🔴 por ☁️: un envío en blanco RECHAZADO se repite en el siguiente (antes se perdía)', async () => {
    await enviarHoy(ficha({ [RES + '_estado']: 'Sí', [LIN + '_estado']: 'No' }));
    H.setPostOnce(POST_RECHAZO);
    await enviarHoy(ficha({ [LIN + '_estado']: 'No' }));
    expect(fila(ultimo(), 'Reservorio')).toEqual(['—', '—']);   // viajó en blanco… y Google lo rechazó
    H.setPostOnce(POST_OK);
    H._lastSyncFingerprint.clear();
    await enviarHoy(ficha({ [LIN + '_estado']: 'Sí' }));
    expect(fila(ultimo(), 'Reservorio')).toEqual(['—', '—']);
  });

  it('🔴 por 🔄 de hoy (syncAll)', async () => {
    H.saveE(MOD, 'desinfeccion', ficha({ [RES + '_estado']: 'Sí' }), false);
    await H.syncAll();
    H.setPostOnce(POST_RECHAZO);
    H._lastSyncFingerprint.clear();
    H.saveE(MOD, 'desinfeccion', ficha({ [LIN + '_estado']: 'Sí' }), false);
    await H.syncAll();
    expect(anotados().some((k) => k.includes('Reservorio'))).toBe(true);   // el rechazo no lo da por corregido
    H.setPostOnce(POST_OK);
    H._lastSyncFingerprint.clear();
    H.saveE(MOD, 'desinfeccion', ficha({ [LIN + '_estado']: 'No' }), false);
    await H.syncAll();
    expect(fila(ultimo(), 'Reservorio')).toEqual(['—', '—']);
  });

  it('🔴 por 🔄 de los días ANTERIORES', async () => {
    const clave = H.PRE + 'M01_desinfeccion_' + AYER;
    const guardar = (data) => {
      almacen.setItem(clave, JSON.stringify({ mod: MOD, ficha: 'desinfeccion', date: AYER, savedAt: 1, updatedAt: Date.now(), synced: false, data }));
      H._invalidateLoadE();
    };
    const url = 'https://script.google.com/macros/s/AKfycbPRUEBA/exec';
    guardar({ fecha: AYER, corrida: '601', [RES + '_estado']: 'Sí' });
    await H._previasEnviarFichas(MOD, url);
    H.setPostOnce(POST_RECHAZO);
    H._lastSyncFingerprint.clear();
    guardar({ fecha: AYER, corrida: '601', [LIN + '_estado']: 'Sí' });
    await H._previasEnviarFichas(MOD, url);
    H.setPostOnce(POST_OK);
    H._lastSyncFingerprint.clear();
    guardar({ fecha: AYER, corrida: '601', [LIN + '_estado']: 'No' });
    await H._previasEnviarFichas(MOD, url);
    expect(fila(ultimo(), 'Reservorio')).toEqual(['—', '—']);
  });

  it('lo que se quedó en la COLA sí cuenta como enviado: el blanco no se repite', async () => {
    await enviarHoy(ficha({ [RES + '_estado']: 'Sí' }));
    expect(anotados().filter((k) => k.startsWith('['))).toHaveLength(1);
    H.setPostOnce(async (b) => { envios.push(JSON.parse(JSON.stringify(b))); return 'retry'; });   // sin señal → a la cola
    const p = enviarHoy(ficha({ [LIN + '_estado']: 'Sí' }));
    await vi.advanceTimersByTimeAsync(120000);
    await p;
    expect(fila(ultimo(), 'Reservorio')).toEqual(['—', '—']);
    expect(anotados().some((k) => k.includes('Reservorio'))).toBe(false);
    expect(anotados().some((k) => k.includes('Líneas de agua'))).toBe(true);
  });

  /* 2.ª revisión de la B (07-11) · se anota DESPUÉS del envío, y si el usuario sale del módulo mientras tanto `curMod` es
     null: se anotaba en un módulo vacío, y lo desmarcado después no viajaba en blanco. Se anota en el módulo del envío. */
  const salirAlEnviar = async (b) => { envios.push(JSON.parse(JSON.stringify(b))); H.setVista(null, 'desinfeccion'); return 'ok'; };
  it('🔴 por ☁️: salir del módulo mientras se envía no pierde lo anotado', async () => {
    await enviarHoy(ficha({ [RES + '_estado']: 'Sí' }));
    H.setPostOnce(salirAlEnviar);
    H._lastSyncFingerprint.clear();
    await enviarHoy(ficha({ [LIN + '_estado']: 'Sí' }));
    H.setPostOnce(POST_OK);
    H.setVista(MOD, 'desinfeccion');
    H._lastSyncFingerprint.clear();
    await enviarHoy(ficha({}));
    expect(fila(ultimo(), 'Líneas de agua')).toEqual(['—', '—']);
  });

  it('🔴 por 🔄 de hoy (syncAll): igual', async () => {
    H.saveE(MOD, 'desinfeccion', ficha({ [RES + '_estado']: 'Sí' }), false);
    await H.syncAll();
    H.setPostOnce(salirAlEnviar);
    H._lastSyncFingerprint.clear();
    H.saveE(MOD, 'desinfeccion', ficha({ [LIN + '_estado']: 'Sí' }), false);
    await H.syncAll();
    H.setPostOnce(POST_OK);
    H.setVista(MOD, 'desinfeccion');
    H._lastSyncFingerprint.clear();
    H.saveE(MOD, 'desinfeccion', ficha({ [BOT + '_obs']: 'Lavadas' }), false);
    await H.syncAll();
    expect(fila(ultimo(), 'Líneas de agua')).toEqual(['—', '—']);
  });
});

/* Revisión de la B (2026-11-07) · la clave no llevaba el prefijo de la app: el respaldo no se la llevaba, y el medidor de
   espacio y la limpieza no la veían. Lo anotado con el nombre viejo pasa al nuevo. */
describe('A10 · lo anotado de Desinfección entra en el respaldo', () => {
  it('🔴 su clave es de la app: el respaldo la incluye (antes, no)', async () => {
    await enviarHoy(ficha({ [RES + '_estado']: 'Sí' }));
    expect(H.DX_ENV_KEY.startsWith(H.PRE)).toBe(true);
    expect(H._allAppStorageKeys()).toContain(H.DX_ENV_KEY);
  });

  it('🔴 lo anotado con el nombre viejo pasa al nuevo y sigue valiendo', async () => {
    await enviarHoy(ficha({ [RES + '_estado']: 'Sí' }));
    const v = almacen.getItem(H.DX_ENV_KEY);
    almacen.removeItem(H.DX_ENV_KEY);
    almacen.setItem('dx_enviado_v1', v);                 // como lo dejó la versión del 06-11
    H._lastSyncFingerprint.clear();
    await enviarHoy(ficha({ [LIN + '_estado']: 'Sí' }));
    expect(fila(ultimo(), 'Reservorio')).toEqual(['—', '—']);
    expect(almacen.getItem('dx_enviado_v1')).toBeNull();
    expect(anotados().some((k) => k.includes('Líneas de agua'))).toBe(true);
  });
});

/* 2026-12-24 (diagnóstico, punto 1) · LO QUE QUEDA EN LA HOJA, con el `upsertMadRows` REAL de GAS/Code.gs. */
describe('Desinfección: lo borrado se corrige de verdad en la hoja', () => {
  const gas = readFileSync(join(process.cwd(), 'GAS/Code.gs'), 'utf8').split('\r\n').join('\n');
  let hoja;
  const subir = (b) => {
    if (!hoja) hoja = [b.headers.slice()];
    const w = {
      getMaxColumns: () => 50, getMaxRows: () => 999, insertColumnsAfter() {}, getLastColumn: () => hoja[0].length, getLastRow: () => hoja.length,
      getDataRange: () => ({ getValues: () => hoja.map((r) => r.slice()), getDisplayValues: () => hoja.map((r) => r.map(String)) }),
      getRange: (f, c, nf = 1, nc = 1) => ({
        getValues: () => Array.from({ length: nf }, (_, i) => Array.from({ length: nc }, (_2, j) => hoja[f - 1 + i]?.[c - 1 + j] ?? '')),
        setValues: (v) => v.forEach((r, i) => { hoja[f - 1 + i] = hoja[f - 1 + i] || []; r.forEach((x, j) => { hoja[f - 1 + i][c - 1 + j] = x; }); }),
        setNumberFormat() {}, setNumberFormats() {},
      }),
    };
    const ctx = { w, filas: b.rows.map((r) => r.slice()), Logger: { log() {} }, console };
    createContext(ctx);
    new Script(gas + '\n;fmtData=function(){};upsertMadRows(w, filas, [0,1,3,4,5]);').runInContext(ctx);
  };
  const enHoja = (elem) => { const r = hoja.filter((x) => x[5] === elem); expect(r).toHaveLength(1); return r[0].slice(6, 9); };
  beforeEach(() => { hoja = null; H.setPostOnce(async (b) => { await POST_OK(b); subir(b); return 'ok'; }); });
  const LLENO = { [RES + '_estado']: 'Sí', [RES + '_obs']: 'Con cloro', [RES + '_fec']: HOY };

  it('🔴 desmarcar: la hoja deja de decir «Sí» (antes lo conservaba)', async () => {
    await enviarHoy(ficha(LLENO));
    expect(enHoja('Reservorio').slice(0, 2)).toEqual(['Sí', 'Con cloro']);
    await enviarHoy(ficha({ [LIN + '_estado']: 'No' }));
    expect(enHoja('Reservorio').slice(0, 2)).toEqual(['—', '—']);
    expect(enHoja('Líneas de agua')[0]).toBe('No');
  });

  it('🔴 borrar sólo la observación, o sólo el estado, también se corrige', async () => {
    await enviarHoy(ficha(LLENO));
    await enviarHoy(ficha({ [RES + '_estado']: 'Sí' }));
    expect(enHoja('Reservorio').slice(0, 2)).toEqual(['Sí', '—']);
    await enviarHoy(ficha({ [RES + '_obs']: 'Pendiente' }));
    expect(enHoja('Reservorio').slice(0, 2)).toEqual(['—', 'Pendiente']);
  });

  it('🔴 y sólo la fecha del elemento, en los que la llevan', async () => {
    await enviarHoy(ficha(LLENO));
    expect(enHoja('Reservorio')[2]).toBe(HOY);
    await enviarHoy(ficha({ [RES + '_estado']: 'Sí', [RES + '_obs']: 'Con cloro' }));
    expect(enHoja('Reservorio')).toEqual(['Sí', 'Con cloro', '—']);
    await enviarHoy(ficha({}));
    expect(enHoja('Reservorio').slice(0, 2)).toEqual(['—', '—']);
  });

  it('volver a marcarlo lo deja como se marcó, y lo que nunca tuvo observación no lleva «—»', async () => {
    await enviarHoy(ficha({ [RES + '_estado']: 'Sí' }));
    await enviarHoy(ficha({}));
    await enviarHoy(ficha({ [RES + '_estado']: 'No' }));
    expect(fila(ultimo(), 'Reservorio')).toEqual(['No', '']);
    expect(enHoja('Reservorio')[0]).toBe('No');
  });

  it('lo anotado por la versión anterior (sin las celdas) también se corrige al desmarcar', async () => {
    await enviarHoy(ficha({ [RES + '_estado']: 'Sí' }));
    const o = JSON.parse(almacen.getItem(H.DX_ENV_KEY));
    o[MOD][HOY] = o[MOD][HOY].filter((k) => k.startsWith('['));
    almacen.setItem(H.DX_ENV_KEY, JSON.stringify(o));
    await enviarHoy(ficha({}));
    expect(enHoja('Reservorio').slice(0, 2)).toEqual(['—', '—']);
  });
});

/* 28-12 (punto 7; usuario: «Preguntar si es corrección») · la fecha es parte de la llave: al corregirla después de enviar, las filas del
   día equivocado se quedaban en la hoja y contaban los dos días. */
describe('punto 7 · Desinfección: la fecha corregida después de enviar', () => {
  const D3 = iso(new Date(Date.now() - 2 * 864e5));
  const preguntas = [];
  let responde;
  const poner = (data) => { H.setCollect(() => data); H._lastSyncFingerprint.clear(); };
  const enviar = async (data) => { poner(data); await H.localSync('desinfeccion'); };
  const guardar = (data) => { poner(data); H.localSave('desinfeccion'); };
  const de = (env, dia) => env.rows.filter((r) => r[0] === dia).map((r) => [r[5], r[6], r[7]]);
  beforeEach(() => { preguntas.length = 0; responde = true; globalThis.confirm = window.confirm = (t) => { preguntas.push(String(t)); return responde; }; });

  it('🔴 si es corrección, el envío lleva el día bueno y vacía el equivocado; el siguiente ya no lo repite', async () => {
    await enviar(ficha({ fecha: AYER, [RES + '_estado']: 'Sí', [BOT + '_obs']: 'Nota' }));
    await enviar(ficha({ [RES + '_estado']: 'Sí', [BOT + '_obs']: 'Nota' }));
    expect(preguntas).toHaveLength(1);
    expect(de(ultimo(), HOY)).toEqual([['Reservorio', 'Sí', ''], ['Botas', '', 'Nota']]);
    expect(de(ultimo(), AYER).sort()).toEqual([['Botas', '—', '—'], ['Reservorio', '—', '—']]);
    expect(almacen.getItem(H.DX_ENV_KEY)).not.toContain('_corr');   // cumplida, se olvida
    await enviar(ficha({ [RES + '_estado']: 'No' }));
    expect(de(ultimo(), AYER)).toEqual([]);
    expect(preguntas).toHaveLength(1);
  });

  it('el envío de OTRO día no lleva la corrección pendiente', async () => {
    await enviar(ficha({ fecha: AYER, [RES + '_estado']: 'Sí' }));
    guardar(ficha({ [RES + '_estado']: 'Sí' }));
    const p = H.construir(MOD, ficha({ fecha: D3, [LIN + '_estado']: 'Sí' }));
    expect(p.rows.map((r) => r[0])).toEqual([D3]);
  });

  it('si son dos días distintos, no se toca el anterior', async () => {
    responde = false;
    await enviar(ficha({ fecha: AYER, [RES + '_estado']: 'Sí' }));
    await enviar(ficha({ [RES + '_estado']: 'Sí' }));
    expect(preguntas).toHaveLength(1);
    expect(de(ultimo(), AYER)).toEqual([]);
  });

  it('sin haber enviado, cambiar la fecha no pregunta', () => {
    guardar(ficha({ fecha: AYER, [RES + '_estado']: 'Sí' }));
    guardar(ficha({ [RES + '_estado']: 'Sí' }));
    expect(preguntas).toEqual([]);
  });

  it('🔴 guardada sin enviar y cambiada otra vez, sigue al último día', async () => {
    await enviar(ficha({ fecha: AYER, [RES + '_estado']: 'Sí' }));
    guardar(ficha({ [RES + '_estado']: 'Sí' }));
    await enviar(ficha({ fecha: D3, [RES + '_estado']: 'Sí' }));
    expect(preguntas).toHaveLength(1);
    expect(de(ultimo(), AYER)).toEqual([['Reservorio', '—', '—']]);
  });

  it('🔴 si se vuelve a la fecha de antes, no se vacía nada', async () => {
    await enviar(ficha({ fecha: AYER, [RES + '_estado']: 'Sí' }));
    guardar(ficha({ [RES + '_estado']: 'Sí' }));
    await enviar(ficha({ fecha: AYER, [RES + '_estado']: 'Sí' }));
    expect(de(ultimo(), AYER)).toEqual([['Reservorio', 'Sí', '']]);
  });

  it('🔴 corregida la fecha, si después se registra de verdad aquel día no se vacía al volver al otro', async () => {
    await enviar(ficha({ fecha: AYER, [RES + '_estado']: 'Sí' }));
    await enviar(ficha({ [RES + '_estado']: 'Sí' }));
    responde = false;
    await enviar(ficha({ fecha: AYER, [LIN + '_estado']: 'Sí' }));
    await enviar(ficha({ [RES + '_estado']: 'No' }));
    expect(de(ultimo(), AYER)).toEqual([]);
  });

  it('🔴 si el envío se rechaza, el día equivocado se vuelve a mandar', async () => {
    await enviar(ficha({ fecha: AYER, [RES + '_estado']: 'Sí' }));
    H.setPostOnce(POST_RECHAZO);
    await enviar(ficha({ [RES + '_estado']: 'Sí' }));
    H.setPostOnce(POST_OK);
    await enviar(ficha({ [RES + '_estado']: 'Sí' }));
    expect(de(ultimo(), AYER)).toEqual([['Reservorio', '—', '—']]);
    expect(preguntas).toHaveLength(1);
  });
});
