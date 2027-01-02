// @vitest-environment happy-dom
/* ============================================================
   LARVICULTURA · LO QUE SE BORRA EN UNA FICHA YA ENVIADA SE BORRA EN LA HOJA (31-12, punto 12)

   LO QUE PASABA: el Apps Script funde la fila y una celda vacía CONSERVA lo que había. Vaciar una celda y volver a enviar
   dejaba el valor viejo en la hoja, con la app diciendo «enviada». Sólo lo resolvían 📝 Blanco y Desinfección.
   AHORA (usuario: «Borrarla, preguntando antes»): se anota lo que cada ficha mandó y lo que falta viaja en `vaciar`.
   Y (usuario: «O₂ 2,5–10 y temperatura 20–40») Parámetros no guarda ni envía fuera de esos límites.

   Motor REAL y `upsertRows` REAL de GAS/Code.gs; la red, simulada. Datos ficticios.
   ============================================================ */
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createContext, Script } from 'node:vm';
import { renderParamsFicha } from '../fichas/params.render.js';
import { PARAMS_METRICS } from './ficha-params.schema.js';

const lee = (f) => readFileSync(join(process.cwd(), f), 'utf8').split('\r\n').join('\n');
const EXPORTAR = ['saveE', 'loadE', 'localSave', 'localSync', 'syncOneFicha', 'syncAll', '_previasEnviarFichas', '_invalidateLoadE', '_lastSyncFingerprint',
  '_loadSyncQueue', 'flushSyncQueue', 'LV_ENV_KEY', 'PRE', 'PAR_LIMITES', 'skey', 'saveTqNames', '_renderBlancoParams', '_enqueueSync',
  'recalcSurvivalForCorrida', 'saveCS', 'loadHist', 'saveHistList'];
const H = {}, envios = [], avisos = [], preguntas = [];
let responde = true, hojas = {};
const almacen = (() => {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); },
    clear: () => { m.clear(); }, key: (i) => Array.from(m.keys())[i] ?? null, get length() { return m.size; },
  };
})();
const gas = lee('GAS/Code.gs');
/** El envío, pasado por vaciarDeBlanco_ + upsertRows de verdad sobre una hoja en memoria. */
const subir = (b) => {
  const hoja = hojas[b.sheetName] = hojas[b.sheetName] || [b.headers.slice()];
  const esCtrl = b.sheetName.startsWith('Control_Tanque ');
  const w = {
    getMaxColumns: () => 60, getMaxRows: () => 999, insertColumnsAfter() {}, insertRowsAfter() {}, getLastColumn: () => hoja[0].length, getLastRow: () => hoja.length,
    getDataRange: () => ({ getValues: () => hoja.map((r) => r.slice()) }),
    getRange: (f, c, nf = 1, nc = 1) => {
      const ver = () => Array.from({ length: nf }, (_, i) => Array.from({ length: nc }, (_2, j) => hoja[f - 1 + i]?.[c - 1 + j] ?? ''));
      return { getValues: ver, getDisplayValues: () => ver().map((r) => r.map(String)), setNumberFormat() {}, setNumberFormats() {},
        setValues: (v) => v.forEach((r, i) => { hoja[f - 1 + i] = hoja[f - 1 + i] || []; r.forEach((x, j) => { hoja[f - 1 + i][c - 1 + j] = x; }); }) };
    },
  };
  const ctx = { w, b: JSON.parse(JSON.stringify(b)), esCtrl, Logger: { log() {} }, console };
  createContext(ctx);
  new Script(gas + '\n;fmtData=function(){};upsertRows(w, b.rows, esCtrl, vaciarDeBlanco_(b, b.rows.length));').runInContext(ctx);
};
const POST_OK = async (b) => { envios.push(JSON.parse(JSON.stringify(b))); subir(b); return 'ok'; };

beforeAll(async () => {
  window.__rgLib = { ...(await import('./security.js')), ...(await import('./modules.js')), ...(await import('./reproductivo.data.js')), renderParamsFicha };
  const host = document.createElement('div');
  host.className = 'registros-app';
  host.innerHTML = lee('src/views/registros/shell.html');
  document.body.appendChild(host);
  const epilogo = '\n;(function(){ var H = globalThis.__ENG;\n'
    + EXPORTAR.map((n) => `try{ H[${JSON.stringify(n)}] = ${n}; }catch(_){}`).join('\n')
    + '\nH.setToast=function(f){toast=f;}; H.setPostOnce=function(f){_postOnce=f;}; H.setGasUrl=function(f){gasUrl=f;};'
    + 'H.setRate=function(f){syncRateOk=f;}; H.setVista=function(m,t){ curMod=m; curTab=t; }; H.setCorrida=function(c){ getCorr=function(){ return c; }; }; H.setSleep=function(f){ try{ _sleep=f; }catch(_){} };'
    + 'H.render=function(){ renderParams(); };\n})();';
  globalThis.__ENG = H;
  new Function('window', 'document', 'localStorage', 'globalThis', lee('public/registros/engine.js') + epilogo)(window, document, almacen, globalThis);
  H.setToast((m) => { avisos.push(String(m)); });
  H.setGasUrl(() => 'https://script.google.com/macros/s/AKfycbPRUEBA/exec');
  H.setRate(() => true);
  globalThis.fetch = async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ ok: true }) });
});

const MOD = 1;
const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const HOY = iso(new Date()), AYER = iso(new Date(Date.now() - 864e5));
const DEF = 12, RET = 13, EST = 8, POB = 6, SAL = 27, OD = 5, TC = 6, OBS = 7;
const con = (x) => ({ fecha: HOY, corrida: '901', tec: 'Prueba', ...x });
const enviar = async (f, x) => { H._lastSyncFingerprint.clear(); H.saveE(MOD, f, con(x), false); await H.syncOneFicha(f); };
const DATOS = 'Datos Larvicultura - M01', CTRL = 'Control_Tanque M01';
const celda = (col, tq = 'TQ 1') => { const r = (hojas[DATOS] || []).filter((x) => x[3] === tq); expect(r.length).toBeLessThan(2); return r[0] ? r[0][col] : undefined; };
const ctrl = (col, hora, tq = 'TQ 1') => { const r = (hojas[CTRL] || []).find((x) => x[4] === tq && x[1] === hora); return r && r[col]; };

beforeEach(() => {
  almacen.clear(); H._invalidateLoadE(); H._lastSyncFingerprint.clear();
  envios.length = avisos.length = preguntas.length = 0;
  hojas = {}; responde = true;
  H.setPostOnce(POST_OK); H.setVista(MOD, 'calidad');
  globalThis.confirm = window.confirm = (t) => { preguntas.push(String(t)); return responde; };
});

describe('punto 12 · borrar una celda ya enviada', () => {
  it('🔴 pregunta diciendo qué y la vacía en la hoja; lo demás sigue', async () => {
    await enviar('calidad', { df_0: 7, rt_0: 3 });
    expect(preguntas).toEqual([]);
    expect(envios[0]).not.toHaveProperty('vaciar');
    await enviar('calidad', { df_0: '', rt_0: 3 });
    expect(preguntas).toHaveLength(1);
    expect(preguntas[0]).toContain('Deformidad · TQ 1 (7)');
    expect(celda(DEF)).toBe('');
    expect(celda(RET)).toBe(3);
    await enviar('calidad', { df_0: '', rt_0: 4 });                 // ya borrado: ni pregunta ni lo repite
    expect(preguntas).toHaveLength(1);
    expect(envios.at(-1)).not.toHaveProperty('vaciar');
  });

  it('🔴 2027-01-02 · vaciar la población y la supervivencia de un tanque no borra su Lote, que sigue puesto', async () => {
    await enviar('poblacion', { po_0: 800, sv_0: 80, lt_0: 'ZX', po_1: 500, lt_1: 'ZY' });
    expect([celda(POB), celda(7)]).toEqual([800000, 'ZX']);
    await enviar('poblacion', { po_0: '', sv_0: '', lt_0: 'ZX', po_1: 500, lt_1: 'ZY' });
    expect([celda(POB), celda(7), celda(7, 'TQ 2')]).toEqual(['', 'ZX', 'ZY']);
    expect(preguntas[0]).not.toContain('Lote');
    await enviar('poblacion', { po_0: '', sv_0: '', lt_0: '', po_1: 500, lt_1: 'ZY' });   // y quitarlo de verdad sí lo borra
    expect(celda(7)).toBe('');
  });

  it('🔴 «Cancelar» no envía nada, la ficha queda pendiente y se vuelve a preguntar', async () => {
    await enviar('calidad', { df_0: 7 });
    responde = false;
    await enviar('calidad', { df_0: '', rt_0: 3 });
    expect(envios).toHaveLength(1);
    expect(celda(DEF)).toBe(7);
    expect(H.loadE(MOD, 'calidad').synced).toBe(false);
    responde = true;
    await H.syncOneFicha('calidad');
    expect(preguntas).toHaveLength(2);
    expect(celda(DEF)).toBe('');
  });

  it('🔴 el tanque vaciado ENTERO también se borra (antes: «no tiene valores»)', async () => {
    await enviar('calidad', { df_0: 7 });
    await enviar('calidad', {});
    expect(celda(DEF)).toBe('');
    expect(H.loadE(MOD, 'calidad').synced).toBe(true);
    expect(celda(28)).toBe('Prueba');                               // el Técnico no se toca
  });

  it('lo que nunca mandó este equipo no se toca, ni se pregunta', async () => {
    await enviar('calidad', { rt_0: 3 });
    hojas[DATOS][1][DEF] = 9;                                       // otra tablet
    await enviar('calidad', { rt_0: 4 });
    expect(celda(DEF)).toBe(9);
    expect(preguntas).toEqual([]);
  });

  it('🔴 quitada con 🗑 y empezada otra vez, no borra lo de la primera', async () => {
    await enviar('calidad', { df_0: 7 });
    almacen.removeItem(H.skey(MOD, 'calidad')); H._invalidateLoadE();
    await new Promise((r) => setTimeout(r, 5));
    await enviar('calidad', { df_1: 2 });
    expect(preguntas).toEqual([]);
    expect(celda(DEF)).toBe(7);
  });

  it('🔴 si otra ficha también mandó esa celda, la hoja se queda con la de esa otra', async () => {
    await enviar('poblacion', { e_0: 'PL4', po_0: 100 });
    await enviar('calidad', { e_0: 'PL5', df_0: 7 });
    await enviar('calidad', { df_0: 7 });
    expect(preguntas).toEqual([]);
    expect(celda(EST)).toBe('PL4');
    await enviar('poblacion', { po_0: 100 });                       // y al borrarla también en ésa, se vacía
    expect(celda(EST)).toBe('');
    expect(celda(POB)).toBe(100000);
  });

  it('🔴 lo borrado que quedó en la COLA no se pierde si otro envío lo sustituye antes de salir', async () => {
    await enviar('calidad', { df_0: 7, rt_0: 3 });
    H.setPostOnce(async () => 'retry');
    await enviar('calidad', { rt_0: 3 });
    expect(H._loadSyncQueue()).toHaveLength(1);
    await enviar('calidad', { rt_0: 5 });
    expect(preguntas).toHaveLength(1);                              // no se vuelve a preguntar
    H.setPostOnce(POST_OK);
    await H.flushSyncQueue();
    expect(H._loadSyncQueue()).toHaveLength(0);
    expect([celda(DEF), celda(RET)]).toEqual(['', 5]);
    hojas[DATOS][1][DEF] = 9;                                       // otra tablet lo rellena después
    await enviar('calidad', { rt_0: 6 });
    expect(celda(DEF)).toBe(9);
  }, 20000);

  it('🔴 si la cola PIERDE el envío (la hoja lo rechaza), el siguiente vuelve a llevar el borrado', async () => {
    await enviar('calidad', { df_0: 7, rt_0: 3 });
    H.setPostOnce(async () => 'retry');
    await enviar('calidad', { rt_0: 3 });
    H.setPostOnce(async () => 'rejected');
    await H.flushSyncQueue();
    expect(H._loadSyncQueue()).toHaveLength(0);
    expect(celda(DEF)).toBe(7);
    H.setPostOnce(POST_OK);
    await enviar('calidad', { rt_0: 4 });
    expect([celda(DEF), celda(RET)]).toEqual(['', 4]);
    expect(preguntas).toHaveLength(1);
  }, 20000);

  it('🔴 si el envío se rechaza, el borrado sigue pendiente', async () => {
    await enviar('calidad', { df_0: 7, rt_0: 3 });
    H.setPostOnce(async () => 'rejected');
    await enviar('calidad', { rt_0: 3 });
    H.setPostOnce(POST_OK);
    await enviar('calidad', { rt_0: 3 });
    expect(preguntas).toHaveLength(2);                              // no llegó ni quedó en la cola: se confirma otra vez
    expect(celda(DEF)).toBe('');
  });

  it('🔴 por 🔄, con varias fichas a la vez; y si se cancela, no dice que todo está sincronizado', async () => {
    await enviar('calidad', { df_0: 7 });
    await enviar('poblacion', { po_0: 100, sal_0: 30 });
    H.saveE(MOD, 'calidad', con({ rt_0: 3 }), false);
    H.saveE(MOD, 'poblacion', con({ po_0: 100 }), false);
    responde = false; avisos.length = 0;
    await H.syncAll();
    expect(celda(DEF)).toBe(7);
    expect(avisos.join('|')).not.toMatch(/No hay datos pendientes|¡Datos registrados/);
    responde = true;
    await H.syncAll();
    expect(preguntas.at(-1)).toContain('Deformidad · TQ 1 (7)');
    expect(preguntas.at(-1)).toContain('Salinidad · TQ 1 (30)');
    expect([celda(DEF), celda(SAL), celda(RET), celda(POB)]).toEqual(['', '', 3, 100000]);
  });

  it('🔴 y en lo de días anteriores', async () => {
    await enviar('calidad', { fecha: AYER, df_0: 7, rt_0: 3 });
    const k = H.skey(MOD, 'calidad'), e = JSON.parse(almacen.getItem(k)), o = almacen.getItem(H.LV_ENV_KEY);
    almacen.removeItem(k);
    almacen.setItem(H.LV_ENV_KEY, o.split('"d":"' + e.date).join('"d":"' + AYER));
    almacen.setItem(k.replace(HOY, AYER), JSON.stringify({ ...e, date: AYER, synced: false, data: { ...e.data, df_0: '' } }));
    H._invalidateLoadE(); H._lastSyncFingerprint.clear();
    await H._previasEnviarFichas(MOD, 'https://script.google.com/macros/s/AKfycbPRUEBA/exec');
    expect(preguntas).toHaveLength(1);
    expect([celda(DEF), celda(RET)]).toEqual(['', 3]);
    expect(JSON.parse(almacen.getItem(H.LV_ENV_KEY))[MOD][AYER].calidad.c).toEqual({ 'TQ 1|': { [RET]: 3 } });   // sigue anotado, sin lo borrado
  });

  it('🔴 un tanque que cambió de nombre no se vacía con el nombre viejo', async () => {
    H.saveTqNames(MOD, { 0: 'Raceway 1' });
    await enviar('calidad', { df_0: 7 });
    H.saveTqNames(MOD, { 0: 'Raceway 9' });
    await enviar('calidad', { df_0: 7 });
    expect(preguntas).toEqual([]);
    expect(celda(DEF, 'Raceway 1')).toBe(7);
  });

  it('lo anotado de una ficha que ya no está se olvida', async () => {
    await enviar('calidad', { df_0: 7 });
    almacen.removeItem(H.skey(MOD, 'calidad')); H._invalidateLoadE();
    await enviar('poblacion', { po_0: 100 });
    expect(Object.keys(JSON.parse(almacen.getItem(H.LV_ENV_KEY))[MOD][HOY])).toEqual(['poblacion']);
  });
});

describe('punto 12 · el recálculo de supervivencia manda la ficha de hoy completa', () => {
  const SV = 4;
  const recalcular = async () => {
    const d = document.createElement('div'); d.id = 'cs-recalc-panel';
    document.getElementById('cs-recalc-panel')?.remove(); document.body.appendChild(d);
    H.setCorrida('901'); H.saveCS(MOD, { si_0: 2000, si_1: 4000 }); H._lastSyncFingerprint.clear();
    await H.recalcSurvivalForCorrida();
    return d.textContent;
  };
  const borrarEstadio = async () => {
    await enviar('poblacion', { po_0: 1000, e_0: 'Z1', po_1: 2000, e_1: 'Z1' });
    H.saveE(MOD, 'poblacion', con({ po_0: 1000, po_1: 2000, e_1: 'Z1' }), false);
  };

  it('🔴 lo borrado y aún sin enviar se pregunta y se borra', async () => {
    await borrarEstadio();
    expect(await recalcular()).toContain('reenviado');
    expect(preguntas).toHaveLength(1);
    expect(preguntas[0]).toContain('TQ 1 (Z1)');
    expect([celda(EST), celda(SV), celda(EST, 'TQ 2')]).toEqual(['', '50,00', 'Z1']);
    expect(H.loadE(MOD, 'poblacion').synced).toBe(true);
  });

  it('🔴 con «Cancelar» no sale, queda pendiente y el panel no dice «error»', async () => {
    await borrarEstadio(); responde = false; envios.length = 0;
    const panel = await recalcular();
    expect(envios).toEqual([]);
    expect(panel).toContain('sin enviar');
    expect(panel).not.toContain('error');
    expect(celda(EST)).toBe('Z1');
    expect(H.loadE(MOD, 'poblacion').synced).toBe(false);
  });

  it('🔴 lo que llegó por el recálculo queda anotado: borrarlo después también lo borra', async () => {
    H.saveE(MOD, 'poblacion', con({ po_0: 1000, e_0: 'Z1' }), false);
    await recalcular();
    expect([celda(EST), preguntas.length]).toEqual(['Z1', 0]);
    await enviar('poblacion', { po_0: 1000, sv_0: '50.00' });
    expect([celda(EST), preguntas.length]).toEqual(['', 1]);
  });

  it('🔴 si sólo llegó a la cola, el borrado no se olvida', async () => {
    await borrarEstadio();
    H.setPostOnce(async () => 'retry');
    expect(await recalcular()).toContain('en cola');
    const reg = JSON.parse(almacen.getItem(H.LV_ENV_KEY))[MOD][HOY].poblacion.c['TQ 1|'];
    expect(reg[EST]).toBeNull();
    expect(H._loadSyncQueue().at(-1).payload.vaciar.flat()).toContain(EST);
  }, 30000);

  it('los días anteriores siguen mandando sólo la supervivencia, sin preguntar', async () => {
    await enviar('poblacion', { fecha: AYER, po_0: 1000, e_0: 'Z1' });
    const k = H.skey(MOD, 'poblacion'); almacen.removeItem(k); H._invalidateLoadE(); envios.length = 0;
    await recalcular();
    expect(preguntas).toEqual([]);
    envios.forEach((b) => { expect(b.vaciar).toBeUndefined(); b.rows.forEach((r) => expect(r.slice(5).every((v) => v === '')).toBe(true)); });
    expect([envios.length, celda(SV), celda(EST)]).toEqual([1, '50,00', 'Z1']);
  });
});

describe('H5 (01-01) · el recálculo de supervivencia se queda con el módulo donde empezó', () => {
  /** Dos días en M01; `aMitad` corre justo después del primer envío, como si se cerrara el cuadro y se tocara otra cosa. */
  const aMedias = async (aMitad) => {
    await enviar('poblacion', { po_0: 1000, e_0: 'Z1' });
    H.saveE(MOD, 'poblacion', con({ po_0: 1000 }), false);
    H.saveHistList(MOD, [...H.loadHist(MOD).filter((h) => h.ficha !== 'poblacion'),
      { ficha: 'poblacion', fecha: AYER, id: 'x1', ts: Date.now(), data: con({ fecha: AYER, po_0: 1500 }) }]);
    const d = document.createElement('div'); d.id = 'cs-recalc-panel';
    document.getElementById('cs-recalc-panel')?.remove(); document.body.appendChild(d);
    H.setCorrida('901'); H.saveCS(MOD, { si_0: 2000 }); H._lastSyncFingerprint.clear(); envios.length = 0;
    let hecho = false;
    H.setPostOnce(async (b) => { const r = await POST_OK(b); if (!hecho) { hecho = true; await aMitad(d); } return r; });
    await H.recalcSurvivalForCorrida();
    return d;
  };

  it.each([['otro módulo', 2], ['ninguno', null]])('🔴 al pasar a %s, todo sigue yendo a M01', async (_n, m) => {
    const panel = await aMedias((d) => { H.setVista(m, 'calidad'); d.textContent = 'cuadro del otro'; });
    expect(envios.map((b) => [b.sheetName, b.rows[0][0], b.rows[0][2]])).toEqual([[DATOS, AYER, 'M01'], [DATOS, HOY, 'M01']]);
    expect(preguntas).toHaveLength(1);
    expect(preguntas[0]).toContain('M01');
    expect(hojas[DATOS].find((r) => r[0] === HOY)[EST]).toBe('');
    expect(panel.textContent).toBe('cuadro del otro');
    expect(H._loadSyncQueue()).toEqual([]);
    H.setVista(MOD, 'calidad');
    expect(H.loadE(MOD, 'poblacion').synced).toBe(true);
    expect(H.loadE(2, 'poblacion')).toBeNull();
  });

  it('🔴 lo corregido en la ficha con los envíos a medias queda pendiente', async () => {
    await aMedias(async () => {
      await new Promise((ok) => { setTimeout(ok, 5); });
      H.saveE(MOD, 'poblacion', con({ po_0: 1200 }), false);
    });
    expect(envios.at(-1).rows[0][POB]).toBe(1000000);
    expect(H.loadE(MOD, 'poblacion').synced).toBe(false);
  });

  it('🔴 otro recálculo empezado a medias no mezcla los días ni los estados', async () => {
    let otro;
    await aMedias(() => {
      H.setVista(2, 'calidad');
      H.saveE(2, 'poblacion', con({ po_0: 700 }), false); H.saveCS(2, { si_0: 1000 });
      otro = H.recalcSurvivalForCorrida();
    });
    await otro;
    const de = (n) => envios.filter((b) => b.sheetName === n).map((b) => [b.rows[0][0], b.rows[0][4]]);
    expect(de(DATOS)).toEqual([[AYER, '75,00'], [HOY, '50,00']]);
    expect(de('Datos Larvicultura - M02')).toEqual([[HOY, '70,00']]);
  });
});

describe('punto 12 · Parámetros', () => {
  it('🔴 borra la lectura de su hora, y sólo ésa', async () => {
    await enviar('params', { 'od_0_02:00': 5.1, 'tc_0_02:00': 32, 'od_0_04:00': 5.2 });
    await enviar('params', { 'tc_0_02:00': 32, 'od_0_04:00': 5.2 });
    expect(preguntas[0]).toContain('OD · TQ 1 · 02:00 (5.1)');
    expect([ctrl(OD, '02:00'), ctrl(TC, '02:00'), ctrl(OD, '04:00')]).toEqual(['', 32, 5.2]);
  });

  it('la observación del turno que cambia de fila no se cuenta como borrada; borrarla, sí', async () => {
    await enviar('params', { obs: 'Nota', 'od_1_02:00': 5 });
    await enviar('params', { obs: 'Nota', 'od_0_02:00': 5, 'od_1_02:00': 5 });
    expect(preguntas).toEqual([]);
    await enviar('params', { 'od_0_02:00': 5, 'od_1_02:00': 5 });
    expect(preguntas).toHaveLength(1);
    expect([ctrl(OBS, '02:00'), ctrl(OBS, '02:00', 'TQ 2')]).toEqual(['', '']);
  });

  it('🔴 límites: las casillas de la ficha y de Blanco llevan los del motor', () => {
    expect(PARAMS_METRICS.map((m) => [m.code, m.lo, m.hi])).toEqual(Object.entries(H.PAR_LIMITES).map(([k, l]) => [k, ...l]));
    const caja = document.createElement('div');
    H._renderBlancoParams(caja, {}, {}, '', '', HOY, 'Parámetros');
    const dos = document.createElement('div');
    dos.innerHTML = renderParamsFicha({ times: ['02:00'], tankCount: 1 });
    [caja, dos].forEach((c) => {
      const lim = (n) => { const i = c.querySelector(`[name="${n}_0_02:00"]`); return [i.min, i.max]; };
      expect(lim('od')).toEqual(['2.5', '10']);
      expect(lim('tc')).toEqual(['20', '40']);
    });
  });

  it('🔴 un 55 no se guarda ni se envía, y se dice cuál es; 2,5 y 10 sí', async () => {
    H.setVista(MOD, 'params'); H.render();
    const pon = (n, v) => { document.querySelector(`#fp-params [name="${n}"]`).value = v; };
    pon('corrida', '901'); pon('tec', 'Prueba'); pon('od_0_02:00', '55');
    await H.localSync('params'); H.localSave('params');
    expect(envios).toEqual([]);
    expect(H.loadE(MOD, 'params')).toBeNull();
    expect(avisos[0]).toContain('OD · TQ 1 · 02:00');
    pon('od_0_02:00', '2.5'); pon('od_0_04:00', '10');
    await H.localSync('params');
    expect([ctrl(OD, '02:00'), ctrl(OD, '04:00')]).toEqual([2.5, 10]);
  });

  it('🔴 lo guardado fuera de límites antes de tenerlos no sale por 🔄', async () => {
    H.saveE(MOD, 'params', con({ 'od_0_02:00': 5, 'tc_0_02:00': 333 }), false);
    await H.syncAll();
    expect(envios).toEqual([]);
    expect(avisos.join('|')).toMatch(/fuera de rango.*°C · TQ 1 · 02:00 = 333/);
  });

  it('🔴 ni por «☁️ Enviarlas», el de un día anterior', async () => {
    const k = H.skey(MOD, 'params');
    H.saveE(MOD, 'params', con({ fecha: AYER, 'od_0_02:00': 55 }), false);
    const e = JSON.parse(almacen.getItem(k)); almacen.removeItem(k);
    almacen.setItem(k.replace(HOY, AYER), JSON.stringify({ ...e, date: AYER })); H._invalidateLoadE();
    await H._previasEnviarFichas(MOD, 'https://script.google.com/macros/s/AKfycbPRUEBA/exec');
    expect(envios).toEqual([]);
    expect(avisos.join('|')).toMatch(/OD · TQ 1 · 02:00 = 55/);
  });
});
