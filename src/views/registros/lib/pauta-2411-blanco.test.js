// @vitest-environment happy-dom
/* ============================================================
   PAUTA DEL 24-11 · punto 2, la ronda de 📝 Blanco: T8.2 + T8.3 de la revisión del 15-11. Datos FICTICIOS.
   T8.3 · Blanco reenviaba la ficha ENTERA del Historial: una corrección hecha después en la hoja volvía al valor viejo.
   T8.2 · lo que se BORRABA en Blanco no se borraba en la hoja (una celda vacía conserva lo que había) y decía «actualizado».
   Ahora viajan SÓLO las celdas cambiadas y, en `vaciar`, las borradas; el GAS vacía sólo columnas de Blanco.
   Dos mitades: el motor REAL en happy-dom (lo que sale) y el GAS REAL en una caja (lo que queda en la hoja).
   ============================================================ */
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createContext, Script } from 'node:vm';

const ENGINE = join(process.cwd(), 'public/registros/engine.js');
const SHELL = join(process.cwd(), 'src/views/registros/shell.html');
const GAS = join(process.cwd(), 'GAS/Code.gs');
const EXPORTAR = ['pushHist', 'loadHist', 'histEdit', 'syncBlanco', 'collectBlanco', '_blancoDiferencias', 'buildDatosPayload',
  '_payloadFingerprint'];
const H = {};
const avisos = [];
const envios = [];
let selloPreguntado = 0;
let selloResponde = true;

beforeAll(async () => {
  if (typeof globalThis.localStorage === 'undefined') {
    const m = new Map();
    globalThis.localStorage = {
      getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)),
      removeItem: (k) => m.delete(k), clear: () => m.clear(),
      key: (i) => Array.from(m.keys())[i] ?? null, get length() { return m.size; },
    };
  }
  window.__rgLib = { ...(await import('./security.js')), ...(await import('./modules.js')), ...(await import('./reproductivo.data.js')),
    renderCalidadFicha: (await import('../fichas/calidad.render.js')).renderCalidadFicha,
    resolveCalidadData: (await import('../fichas/calidad.data.js')).resolveCalidadData };
  const host = document.createElement('div');
  host.className = 'registros-app';
  host.innerHTML = readFileSync(SHELL, 'utf8');
  document.body.appendChild(host);
  const epilogo = '\n;(function(){ var H = globalThis.__ENG;\n'
    + EXPORTAR.map((n) => `try{ H[${JSON.stringify(n)}] = ${n}; }catch(_){}`).join('\n')
    + '\ntry{ H.setToast=function(f){toast=f;}; }catch(_){}'
    + '\ntry{ H.setPost=function(f){postPayload=f;}; }catch(_){}'
    + '\ntry{ H.setGasUrl=function(f){gasUrl=f;}; }catch(_){}'
    + '\ntry{ H.setRate=function(f){syncRateOk=f;}; }catch(_){}'
    + '\ntry{ H.setSello=function(f){_madIngGasAlDia=f;}; }catch(_){}'
    + '\ntry{ H.setVista=function(m,t){ curMod=m; curTab=t; }; }catch(_){}'
    + '\nH.leer=function(n){ return eval(n); };\n})();';
  globalThis.__ENG = H;
  new Function('window', 'document', 'localStorage', 'globalThis', readFileSync(ENGINE, 'utf8') + epilogo)(
    window, document, globalThis.localStorage, globalThis);
  H.setToast((m) => { avisos.push(String(m)); });
  H.setPost(async (b) => { envios.push(JSON.parse(JSON.stringify(b))); return true; });
  H.setGasUrl(() => 'https://script.google.com/macros/s/AKfycbPRUEBA/exec');
  H.setRate(() => true);
  H.setSello(async () => { selloPreguntado++; return selloResponde; });
});
beforeEach(() => {
  globalThis.localStorage.clear(); avisos.length = 0; envios.length = 0; selloPreguntado = 0; selloResponde = true;
  window.confirm = () => true; globalThis.confirm = window.confirm;
});

// Cifras inventadas.
const REGISTRO = { fecha: '2026-11-10', corrida: '901', tec: 'Prueba', ll_0: '80', mo_0: '35', hg_3: '12', mo_3: '4', ll_5: '60' };
const COL = { lleno: 9, mort: 14, hongos: 15, tecnico: 28 };
const campo = (n) => document.querySelector('#fp-blanco [name="' + n + '"]');
const teclear = (n, v) => { const c = campo(n); expect(c, 'sin campo ' + n).toBeTruthy(); c.value = v; };
const cargar = () => {
  H.setVista(1, 'historial');
  H.pushHist(1, 'calidad', REGISTRO);
  const h = H.loadHist(1).find((x) => x.ficha === 'calidad');
  H.histEdit(h.id);
  expect(H.leer('_blancoState').orig, 'el registro no quedó cargado en Blanco').toBeTruthy();
};
const filaDe = (p, tq) => p.rows.findIndex((r) => r[3] === tq);

describe('📝 Blanco · sólo lo cambiado, y lo borrado se vacía (T8.2 + T8.3)', () => {
  it('🔴 un valor cambiado viaja SOLO: el resto de la fila y los tanques intactos van vacíos (T8.3)', async () => {
    cargar();
    teclear('ll_0', '70');
    await H.syncBlanco();
    expect(envios, avisos.join(' | ')).toHaveLength(1);
    const p = envios[0];
    expect(p.rows).toHaveLength(1);
    const f = p.rows[0];
    expect(f[3]).toBe('TQ 1');
    expect(String(f[COL.lleno])).toBe('70');
    expect(f[COL.mort], 'el %Mortalidad no cambió y viajaba').toBe('');
    expect(f[COL.tecnico], 'el Técnico no cambió y viajaba').toBe('');
    expect(f[0]).toBe('2026-11-10');
    expect(p.vaciar).toEqual([[]]);
    expect(selloPreguntado, 'sin nada que vaciar no hace falta el GAS nuevo').toBe(0);
    expect(avisos.join(' | ')).toMatch(/1 celda\(s\) cambiada\(s\)/);
  });

  it('🔴 un valor borrado va en «vaciar», y un tanque vaciado ENTERO va con su llave (T8.2)', async () => {
    cargar();
    teclear('mo_0', '');
    teclear('hg_3', ''); teclear('mo_3', '');
    await H.syncBlanco();
    expect(envios, avisos.join(' | ')).toHaveLength(1);
    const p = envios[0];
    const i0 = filaDe(p, 'TQ 1'), i3 = filaDe(p, 'TQ 4');
    expect(i0).toBeGreaterThanOrEqual(0);
    expect(i3, 'el tanque vaciado entero no viajó').toBeGreaterThanOrEqual(0);
    expect(p.vaciar[i0]).toEqual([COL.mort]);
    expect(p.vaciar[i3]).toEqual([COL.mort, COL.hongos]);
    expect(p.rows[i3].slice(4).every((v) => v === ''), 'la fila del tanque vaciado lleva datos').toBe(true);
    expect(filaDe(p, 'TQ 6'), 'un tanque sin cambios viajó').toBe(-1);
    expect(selloPreguntado).toBe(1);
    expect(avisos.join(' | ')).toMatch(/3 vaciada\(s\)/);
  });

  it('🔴 con algo que vaciar y un GAS que no es el de la app, NO se envía y se dice', async () => {
    selloResponde = false;
    cargar();
    teclear('mo_0', '');
    await H.syncBlanco();
    expect(envios).toHaveLength(0);
    expect(selloPreguntado).toBe(1);
    expect(avisos.join(' | ')).toMatch(/BORRA valores.*No se envió/s);
    expect(H.leer('_blancoState'), 'lo tecleado se perdió').toBeTruthy();
  });

  it('🔴 dos correcciones con las mismas filas y distinto «vaciar» no comparten huella (el dedup no se traga la segunda)', () => {
    const base = { sheetName: 'Datos Larvicultura - M01', rows: [['2026-11-10', '', 'M01', 'TQ 1']] };
    const a = H._payloadFingerprint(Object.assign({ vaciar: [[14]] }, base));
    const b = H._payloadFingerprint(Object.assign({ vaciar: [[15]] }, base));
    expect(a).toBeTruthy();
    expect(a).not.toBe(b);
    expect(H._payloadFingerprint(base), 'sin «vaciar» la huella de siempre cambió').toBe(H._payloadFingerprint({ ...base }));
  });

  it('sin cambios no sale nada, y se dice', async () => {
    cargar();
    await H.syncBlanco();
    expect(envios).toHaveLength(0);
    expect(avisos.join(' | ')).toMatch(/no hay cambios que enviar/);
  });
});

/* ── El GAS REAL, entero, con una hoja falsa mínima ── */
function hojaFalsa(filas) {
  const cadena = () => new Proxy({}, { get: (_t, k) => (k === 'then' ? undefined : () => cadena()) });
  const hoja = {
    filas,
    getLastRow: () => filas.length,
    getLastColumn: () => filas.reduce((m, f) => Math.max(m, f.length), 0),
    getMaxColumns: () => 60, getMaxRows: () => 1000,
    insertRowsAfter() {}, insertColumnsAfter() {}, setFrozenRows() {},
    appendRow(v) { filas.push(v.slice()); },
    getDataRange: () => ({ getValues: () => filas.map((f) => f.slice()) }),
    getRange(r, c, nR = 1, nC = 1) {
      const rango = {
        getValues: () => Array.from({ length: nR }, (_, i) => Array.from({ length: nC }, (_, k) => {
          const v = (filas[r - 1 + i] || [])[c - 1 + k]; return v === undefined ? '' : v;
        })),
        getDisplayValues: () => rango.getValues().map((f) => f.map(String)),
        setValues: (vals) => {
          vals.forEach((v, i) => { const f = filas[r - 1 + i] || (filas[r - 1 + i] = []); v.forEach((x, k) => { f[c - 1 + k] = x; }); });
          return cadena();
        },
      };
      return new Proxy(rango, { get: (t, k) => (k in t ? t[k] : () => cadena()) });
    },
  };
  return hoja;
}
function gas(hojas) {
  const cache = new Map();
  const ctx = {
    SpreadsheetApp: { openById: () => ({ getSheetByName: (n) => hojas[n] || null, insertSheet: (n) => (hojas[n] = hojaFalsa([])) }), flush() {} },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    CacheService: { getScriptCache: () => ({ get: (k) => cache.get(k) || null, put: (k, v) => cache.set(k, v) }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => null }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (s) => ({ setMimeType: () => JSON.parse(s) }) },
    Utilities: { sleep() {}, formatDate: (d) => d.toISOString().slice(0, 10) },
    Session: { getScriptTimeZone: () => 'America/Guayaquil' },
    Logger: { log() {} }, console: { error() {}, log() {} },
  };
  ctx.globalThis = ctx;
  createContext(ctx);
  new Script(readFileSync(process.env.GAS_SRC || GAS, 'utf8') + '\n;globalThis.__doPost = doPost;').runInContext(ctx);
  let n = 0;
  return (payload) => ctx.__doPost({ postData: { contents: JSON.stringify(Object.assign({ reqId: 'b-' + (n++) }, payload)) }, parameter: { z: 'p' + n } });
}

describe('GAS · «vaciar» de 📝 Blanco (T8.2)', () => {
  const HOJA = 'Datos Larvicultura - M01';
  const cab = () => H.buildDatosPayload(1, ['calidad'], { dataByFicha: { calidad: REGISTRO } });
  const fila = (vals) => { const f = new Array(49).fill(''); Object.keys(vals).forEach((c) => { f[c] = vals[c]; }); return f; };

  it('🔴 vacía la celda pedida, escribe la cambiada y conserva el resto; nunca vacía llaves, Técnico ni el otro sistema', () => {
    const p = cab();
    const existente = fila({ 0: '2026-11-10', 1: '901', 2: 'M01', 3: 'TQ 1', [COL.lleno]: 80, [COL.mort]: 35, [COL.hongos]: 9, [COL.tecnico]: 'Prueba', 30: 'otro' });
    const hoja = hojaFalsa([p.headers.slice(), existente]);
    const post = gas({ [HOJA]: hoja });
    const r = post({ sheetName: HOJA, headers: p.headers,
      rows: [fila({ 0: '2026-11-10', 2: 'M01', 3: 'TQ 1', [COL.lleno]: 70 })],
      vaciar: [[COL.mort, 0, 3, COL.tecnico, 30]] });
    expect(r.status, r.message).toBe('ok');
    const f = hoja.filas[1];
    expect(f[COL.lleno]).toBe(70);
    expect(f[COL.mort], 'el borrado no se vació').toBe('');
    expect(f[COL.hongos], 'una celda que no viajó se perdió').toBe(9);
    expect([f[0], f[3], f[COL.tecnico], f[30]]).toEqual(['2026-11-10', 'TQ 1', 'Prueba', 'otro']);
    expect(hoja.filas).toHaveLength(2);
  });

  it('🔴 una fila que sólo trae llave y «vaciar», y que la hoja no tiene, NO se añade', () => {
    const p = cab();
    const hoja = hojaFalsa([p.headers.slice()]);
    const post = gas({ [HOJA]: hoja });
    const r = post({ sheetName: HOJA, headers: p.headers, rows: [fila({ 0: '2026-11-10', 2: 'M01', 3: 'TQ 4' })], vaciar: [[COL.mort]] });
    expect(r.status, r.message).toBe('ok');
    expect(hoja.filas, 'se añadió una fila vacía').toHaveLength(1);
  });

  it('🔴 un «vaciar» que no casa fila a fila con el envío no vacía nada', () => {
    const p = cab();
    const hoja = hojaFalsa([p.headers.slice(), fila({ 0: '2026-11-10', 2: 'M01', 3: 'TQ 1', [COL.mort]: 35 })]);
    const post = gas({ [HOJA]: hoja });
    const r = post({ sheetName: HOJA, headers: p.headers, rows: [fila({ 0: '2026-11-10', 2: 'M01', 3: 'TQ 1', [COL.lleno]: 70 })],
      vaciar: [[COL.mort], [COL.mort]] });
    expect(r.status, r.message).toBe('ok');
    expect(hoja.filas[1][COL.lleno], 'el envío no se escribió').toBe(70);
    expect(hoja.filas[1][COL.mort]).toBe(35);
  });

  it('sin «vaciar» (los demás envíos), una celda vacía sigue conservando lo que había', () => {
    const p = cab();
    const hoja = hojaFalsa([p.headers.slice(), fila({ 0: '2026-11-10', 2: 'M01', 3: 'TQ 1', [COL.mort]: 35 })]);
    const post = gas({ [HOJA]: hoja });
    const r = post({ sheetName: HOJA, headers: p.headers, rows: [fila({ 0: '2026-11-10', 2: 'M01', 3: 'TQ 1', [COL.lleno]: 70 })] });
    expect(r.status, r.message).toBe('ok');
    expect(hoja.filas[1][COL.mort]).toBe(35);
    expect(hoja.filas[1][COL.lleno]).toBe(70);
  });

  it('🔴 en Control_Tanque vacía el OD borrado de esa hora y deja la Temperatura', () => {
    const HC = 'Control_Tanque M01';
    const cabC = ['Fecha', 'Hora', 'Corrida', 'Módulo', 'Tanque', 'OD', 'Temperatura', 'Observacion'];
    const hoja = hojaFalsa([cabC.slice(), ['2026-11-10', '08:00', '901', 'M01', 'TQ 1', 5.1, 28.2, 'nota']]);
    const post = gas({ [HC]: hoja });
    const r = post({ sheetName: HC, headers: cabC, rows: [['2026-11-10', '08:00', '', 'M01', 'TQ 1', '', '', '']], vaciar: [[5, 3]] });
    expect(r.status, r.message).toBe('ok');
    expect(hoja.filas[1]).toEqual(['2026-11-10', '08:00', '901', 'M01', 'TQ 1', '', 28.2, 'nota']);
  });
});
