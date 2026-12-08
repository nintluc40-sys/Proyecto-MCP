/* ============================================================
   🦐 CAMARONERA · EL GAS DE LA FICHA «CHEQUEADOR», DE PUNTA A PUNTA (2026-12-08)

   Se carga `GAS/Code.gs` ENTERO en una caja con los servicios de Apps Script simulados (como mad-gas-dopost.test.js) y
   se llama a `doPost` como lo haría la app. Lo que se vigila es lo que el usuario decidió y que SÓLO el servidor puede
   garantizar, porque la app y su código son públicos:
     · la clave se crea una vez, se guarda con sal en las propiedades (nunca en claro ni en el libro) y se exige siempre;
     · un tanque tiene una sola reserva activa; no se pasa a otro; soltar sólo el mismo día y sin encuestas; liberar
       sólo el supervisor;
     · una encuesta por tanque y día, con fecha y hora del servidor; sólo sobre tanques propios;
     · las dos hojas no se pueden escribir por la ruta genérica.
   ⚠ Que esto pase NO significa que el GAS esté desplegado: eso lo hace el usuario.
   ============================================================ */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createContext, Script } from 'node:vm';
import { CAM_ENC_HEADERS, CAM_RES_HEADERS, CAM_ITEMS, camEncuestaVacia, camEncuestaFila } from './camaronera.model.js';

const gasSrc = readFileSync(new URL('../../../../GAS/Code.gs', import.meta.url), 'utf8').split('\r\n').join('\n');

/* Hoja de Google falsa: filas en memoria; cada setValues se apunta. */
function hojaFalsa(filas = []) {
  const h = {
    filas, escrituras: [], formatos: [], maxRows: Math.max(filas.length, 3),
    getLastRow: () => filas.length,
    getLastColumn: () => filas.reduce((m, f) => Math.max(m, f.length), 0),
    getMaxRows: () => h.maxRows,
    insertRowsAfter(_d, n) { h.maxRows += n; },
    setFrozenRows() {},
    getDataRange: () => ({ getValues: () => filas.map((f) => f.slice()) }),
    getRange(r, c, nR = 1, nC = 1) {
      if (r + nR - 1 > h.maxRows) throw new Error('rango fuera de la hoja: fila ' + (r + nR - 1));
      return {
        getValues: () => { const out = []; for (let i = 0; i < nR; i++) { const f = filas[r - 1 + i] || []; const x = []; for (let k = 0; k < nC; k++) x.push(f[c - 1 + k] === undefined ? '' : f[c - 1 + k]); out.push(x); } return out; },
        setValues: (vals) => { h.escrituras.push(r); vals.forEach((v, i) => { const f = filas[r - 1 + i] || (filas[r - 1 + i] = []); v.forEach((x, k) => { f[c - 1 + k] = x; }); }); },
        setNumberFormat: (fmt) => { h.formatos.push([r, fmt]); },
      };
    },
  };
  return h;
}

function gas({ hojas = {}, ahora = '2026-12-08T08:30:00', fijas = false } = {}) {
  const props = new Map();
  const cache = new Map();
  const reloj = { ms: Date.parse(ahora + 'Z') };
  const ctx = {
    SpreadsheetApp: {
      openById: () => ({ getSheetByName: (n) => hojas[n] || null, insertSheet: (n) => (hojas[n] = hojaFalsa([])) }),
      flush() {},
    },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    CacheService: { getScriptCache: () => ({ get: (k) => (cache.has(k) ? cache.get(k) : null), put: (k, v) => cache.set(k, v) }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (props.has(k) ? props.get(k) : null), setProperty: (k, v) => props.set(k, v) }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (s) => ({ setMimeType: () => JSON.parse(s) }) },
    Utilities: {
      sleep() {},
      getUuid: (() => { let n = 0; return () => 'sal-' + (n++); })(),
      DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
      computeDigest: (alg, txt) => Array.from(createHash(alg).update(txt, 'utf8').digest()).map((b) => (b > 127 ? b - 256 : b)),
      formatDate: (d, _tz, pat) => {
        const iso = new Date(d.getTime()).toISOString();
        const [Y, Mo, D, H, Mi, S] = [iso.slice(0, 4), iso.slice(5, 7), iso.slice(8, 10), iso.slice(11, 13), iso.slice(14, 16), iso.slice(17, 19)];
        return pat.replace('yyyy', Y).replace('MM', Mo).replace('dd', D).replace('HH', H).replace('mm', Mi).replace('ss', S);
      },
    },
    Session: { getScriptTimeZone: () => 'UTC' },
    Logger: { log() {} },
    console: { error() {}, log() {} },
  };
  ctx.globalThis = ctx;
  createContext(ctx);
  // El reloj del servidor: `new Date()` sin argumentos es «ahora» según la prueba.
  new Script('(function(){ var D = Date; globalThis.Date = function(){ return arguments.length ? new (Function.prototype.bind.apply(D, [null].concat([].slice.call(arguments))))() : new D(globalThis.__ahora()); }; globalThis.Date.prototype = D.prototype; globalThis.Date.now = function(){ return globalThis.__ahora(); }; })();').runInContext(Object.assign(ctx, { __ahora: () => reloj.ms }));
  new Script(gasSrc + '\n;globalThis.__doPost = doPost;').runInContext(ctx);
  // Las pruebas de la clave que crea cada uno corren con el modo pruebas APAGADO; el modo pruebas tiene las suyas.
  ctx.CAM_CLAVES_FIJAS = fijas;
  let n = 0;
  const post = (payload) => ctx.__doPost({ postData: { contents: JSON.stringify(payload) }, parameter: { z: 'disp-' + (n++) } });
  return { post, props, cache, hojas, reloj, avanzar: (iso) => { reloj.ms = Date.parse(iso + 'Z'); } };
}

const LAURA = 'Laura Conde', LUIS = 'Luis Méndez';
const tq = (n, modulo = 'M01', corrida = '910') => ({ modulo, corrida, tanque: n });
const encuesta = (v = 'No') => { const e = camEncuestaVacia(); CAM_ITEMS.forEach((it) => { e.r[it.k] = v; if (v === 'Sí') e.p[it.k] = '5'; }); e.revisoMicro = 'Sí'; return e; };
const filaEnc = (e, n, extra = {}) => camEncuestaFila(e, Object.assign({ fecha: '2026-01-01', hora: '00:00', chequeador: 'quien sea', modulo: 'M01', corrida: '910', tanque: n }, extra));
const conClave = (g, nombre, clave = '1234') => { expect(g.post({ cam: 'crearClave', nombre, clave }).status).toBe('ok'); return (p) => g.post(Object.assign({ nombre, clave }, p)); };
const reservas = (g) => g.hojas['Camaronera Reservas'].filas.slice(1).map((f) => Object.fromEntries(CAM_RES_HEADERS.map((h, i) => [h, f[i]])));

describe('Camaronera · GAS · la clave', () => {
  it('primero no hay clave; se crea una vez; con sal y sin la clave en claro', () => {
    const g = gas();
    expect(g.post({ cam: 'estado', nombre: LAURA })).toEqual({ status: 'ok', tieneClave: false, fijas: false });
    expect(g.post({ cam: 'crearClave', nombre: LAURA, clave: '0420' }).status).toBe('ok');
    expect(g.post({ cam: 'estado', nombre: LAURA }).tieneClave).toBe(true);
    const guardada = g.props.get('CAM_CLAVE_2');
    expect(guardada).toMatch(/^sal-\d+:[0-9a-f]{64}$/);
    expect(guardada).not.toContain('0420');
    expect(g.post({ cam: 'crearClave', nombre: LAURA, clave: '9999' }).message).toContain('Ya tienes clave');
  });
  it('🔴 la misma clave en dos personas no da la misma huella (la sal)', () => {
    const g = gas();
    conClave(g, LAURA, '1111'); conClave(g, LUIS, '1111');
    expect(g.props.get('CAM_CLAVE_2').split(':')[1]).not.toBe(g.props.get('CAM_CLAVE_3').split(':')[1]);
  });
  it('entrar: con la buena sí, con otra no; un nombre fuera de la lista, nunca', () => {
    const g = gas();
    conClave(g, LAURA, '0420');
    expect(g.post({ cam: 'entrar', nombre: LAURA, clave: '0420' }).status).toBe('ok');
    const mal = g.post({ cam: 'entrar', nombre: LAURA, clave: '0421' });
    expect(mal).toMatchObject({ status: 'error', message: 'Clave equivocada.', clave: true });
    expect(g.post({ cam: 'entrar', nombre: 'Intruso', clave: '0420' }).message).toBe('Chequeador no reconocido');
    expect(g.post({ cam: 'entrar', nombre: LUIS, clave: '0420' }).message).toContain('Todavía no tienes clave');
    expect(g.post({ cam: 'entrar', nombre: LAURA, clave: '42' }).message).toContain('4 dígitos');
  });
  it('🔴 tras 5 claves equivocadas se bloquea, aunque luego llegue la buena', () => {
    const g = gas();
    conClave(g, LAURA, '0420');
    for (let i = 0; i < 5; i++) g.post({ cam: 'entrar', nombre: LAURA, clave: '000' + i });
    expect(g.post({ cam: 'entrar', nombre: LAURA, clave: '0420' }).message).toContain('Demasiadas claves equivocadas');
  });
  it('acertar pone el contador a cero', () => {
    const g = gas();
    conClave(g, LAURA, '0420');
    for (let i = 0; i < 4; i++) g.post({ cam: 'entrar', nombre: LAURA, clave: '000' + i });
    expect(g.post({ cam: 'entrar', nombre: LAURA, clave: '0420' }).status).toBe('ok');
    for (let i = 0; i < 4; i++) g.post({ cam: 'entrar', nombre: LAURA, clave: '000' + i });
    expect(g.post({ cam: 'entrar', nombre: LAURA, clave: '0420' }).status).toBe('ok');
  });
});

describe('Camaronera · GAS · reservar', () => {
  it('crea la hoja con su cabecera y una fila por tanque, como texto', () => {
    const g = gas(); const laura = conClave(g, LAURA);
    const r = laura({ cam: 'reservar', tanques: [tq(1), tq('TQ 2'), tq(3, 1)] });
    expect(r.resultados.map((x) => x.estado)).toEqual(['reservado', 'reservado', 'reservado']);
    expect(g.hojas['Camaronera Reservas'].filas[0]).toEqual(CAM_RES_HEADERS);
    expect(reservas(g)[0]).toMatchObject({ Fecha: '2026-12-08', Hora: '08:30', Chequeador: LAURA, 'Módulo': 'M01', Corrida: '910', Tanque: 'TQ 1', Estado: 'Activa' });
    expect(reservas(g)[2]['Módulo']).toBe('M01');
    expect(g.hojas['Camaronera Reservas'].formatos.filter((f) => f[1] === '@').length).toBe(3);
  });
  it('🔴 un tanque ya escogido por otro NO se le da a nadie más; el propio dice «ya-tuyo»', () => {
    const g = gas(); const laura = conClave(g, LAURA); const luis = conClave(g, LUIS, '5678');
    laura({ cam: 'reservar', tanques: [tq(1)] });
    expect(luis({ cam: 'reservar', tanques: [tq(1), tq(2)] }).resultados.map((x) => x.estado)).toEqual(['ocupado', 'reservado']);
    expect(laura({ cam: 'reservar', tanques: [tq(1)] }).resultados[0].estado).toBe('ya-tuyo');
    expect(reservas(g).length).toBe(2);
  });
  it('el mismo tanque en OTRA corrida u otro módulo es otro tanque', () => {
    const g = gas(); const laura = conClave(g, LAURA); const luis = conClave(g, LUIS, '5678');
    laura({ cam: 'reservar', tanques: [tq(1)] });
    expect(luis({ cam: 'reservar', tanques: [tq(1, 'M01', '911'), tq(1, 'CIO')] }).resultados.map((x) => x.estado)).toEqual(['reservado', 'reservado']);
  });
  it('🔴 sin la clave buena no se reserva nada', () => {
    const g = gas(); conClave(g, LAURA, '1234');
    expect(g.post({ cam: 'reservar', nombre: LAURA, clave: '4321', tanques: [tq(1)] }).status).toBe('error');
    expect(g.hojas['Camaronera Reservas']).toBe(undefined);
  });
  it('tanque 13, módulo 11 o corrida con letras: inválido, no se escribe', () => {
    const g = gas(); const laura = conClave(g, LAURA);
    const r = laura({ cam: 'reservar', tanques: [tq(13), tq(1, 'M11'), tq(1, 'M01', '91a')] });
    expect(r.resultados.map((x) => x.estado)).toEqual(['invalido', 'invalido', 'invalido']);
    expect(reservas(g).length).toBe(0);
  });
  it('el supervisor no escoge tanques', () => {
    const g = gas(); const sup = conClave(g, 'Supervisor');
    expect(sup({ cam: 'reservar', tanques: [tq(1)] }).message).toContain('no escoge');
  });
  it('🔴 escribe aunque la hoja ya esté llena hasta su última fila', () => {
    const g = gas({ hojas: { 'Camaronera Reservas': hojaFalsa([CAM_RES_HEADERS.slice()]) } });
    g.hojas['Camaronera Reservas'].maxRows = 1;
    const laura = conClave(g, LAURA);
    expect(laura({ cam: 'reservar', tanques: [tq(1), tq(2)] }).resultados.map((x) => x.estado)).toEqual(['reservado', 'reservado']);
  });
});

describe('Camaronera · GAS · soltar y liberar', () => {
  it('el dueño la suelta el mismo día; entonces otro la puede tomar', () => {
    const g = gas(); const laura = conClave(g, LAURA); const luis = conClave(g, LUIS, '5678');
    const id = laura({ cam: 'reservar', tanques: [tq(1)] }).resultados[0].id;
    expect(laura({ cam: 'soltar', id }).status).toBe('ok');
    expect(reservas(g)[0]).toMatchObject({ Estado: 'Soltada', 'Fecha de cierre': '2026-12-08', 'Cerrada por': LAURA, ID: id, Chequeador: LAURA });
    expect(luis({ cam: 'reservar', tanques: [tq(1)] }).resultados[0].estado).toBe('reservado');
  });
  it('🔴 al día siguiente ya no se suelta', () => {
    const g = gas(); const laura = conClave(g, LAURA);
    const id = laura({ cam: 'reservar', tanques: [tq(1)] }).resultados[0].id;
    g.avanzar('2026-12-09T07:00:00');
    expect(laura({ cam: 'soltar', id }).message).toContain('Sólo se suelta el día');
    expect(reservas(g)[0].Estado).toBe('Activa');
  });
  it('🔴 con encuestas ya no se suelta, ni el mismo día', () => {
    const g = gas(); const laura = conClave(g, LAURA);
    const id = laura({ cam: 'reservar', tanques: [tq(1)] }).resultados[0].id;
    expect(laura({ cam: 'encuesta', headers: CAM_ENC_HEADERS, rows: [filaEnc(encuesta(), 1)] }).status).toBe('ok');
    expect(laura({ cam: 'soltar', id }).message).toContain('ya tiene encuestas');
  });
  it('🔴 nadie suelta la de otro (no se transfiere)', () => {
    const g = gas(); const laura = conClave(g, LAURA); const luis = conClave(g, LUIS, '5678');
    const id = laura({ cam: 'reservar', tanques: [tq(1)] }).resultados[0].id;
    expect(luis({ cam: 'soltar', id }).message).toBe('Ese tanque no es tuyo.');
    expect(luis({ cam: 'liberar', id }).message).toContain('Sólo el supervisor');
  });
  it('el supervisor libera cualquiera, cualquier día; dos veces no', () => {
    const g = gas(); const laura = conClave(g, LAURA); const sup = conClave(g, 'Supervisor', '9999');
    const id = laura({ cam: 'reservar', tanques: [tq(1)] }).resultados[0].id;
    laura({ cam: 'encuesta', headers: CAM_ENC_HEADERS, rows: [filaEnc(encuesta(), 1)] });
    g.avanzar('2026-12-20T10:00:00');
    expect(sup({ cam: 'liberar', id }).status).toBe('ok');
    expect(reservas(g)[0]).toMatchObject({ Estado: 'Liberada', 'Fecha de cierre': '2026-12-20', 'Cerrada por': 'Supervisor' });
    expect(sup({ cam: 'liberar', id }).message).toContain('ya no está activa');
  });
});

describe('Camaronera · GAS · la encuesta', () => {
  it('se guarda con la fecha, la hora y el nombre DEL SERVIDOR, no los que manda la app', () => {
    const g = gas(); const laura = conClave(g, LAURA);
    laura({ cam: 'reservar', tanques: [tq(4)] });
    const r = laura({ cam: 'encuesta', headers: CAM_ENC_HEADERS, rows: [filaEnc(encuesta('Sí'), 4, { fecha: '2025-01-01', chequeador: LUIS })] });
    expect(r).toMatchObject({ status: 'ok', fecha: '2026-12-08', hora: '08:30' });
    const f = g.hojas['Camaronera Encuestas'].filas;
    expect(f[0]).toEqual(CAM_ENC_HEADERS);
    const o = Object.fromEntries(CAM_ENC_HEADERS.map((h, i) => [h, f[1][i]]));
    expect(o).toMatchObject({ Fecha: '2026-12-08', Hora: '08:30', Chequeador: LAURA, Tanque: 'TQ 4', 'Cromatóforos expandidos': 'Sí', 'Cromatóforos expandidos %': 5, ID: 'E|2026-12-08|M01|910|4' });
  });
  it('🔴 el mismo día la reemplaza; al día siguiente es otra fila', () => {
    const g = gas(); const laura = conClave(g, LAURA);
    laura({ cam: 'reservar', tanques: [tq(4)] });
    laura({ cam: 'encuesta', headers: CAM_ENC_HEADERS, rows: [filaEnc(encuesta('No'), 4)] });
    g.avanzar('2026-12-08T17:00:00');
    expect(laura({ cam: 'encuesta', headers: CAM_ENC_HEADERS, rows: [filaEnc(encuesta('Sí'), 4)] }).resultados[0].estado).toBe('reemplazada');
    const f = g.hojas['Camaronera Encuestas'].filas;
    expect(f.length).toBe(2);
    expect(f[1][CAM_ENC_HEADERS.indexOf('Hora')]).toBe('17:00');
    g.avanzar('2026-12-09T08:00:00');
    expect(laura({ cam: 'encuesta', headers: CAM_ENC_HEADERS, rows: [filaEnc(encuesta('No'), 4)] }).resultados[0].estado).toBe('guardada');
    expect(g.hojas['Camaronera Encuestas'].filas.length).toBe(3);
  });
  it('🔴 sobre un tanque que no es suyo (o soltado) no escribe', () => {
    const g = gas(); const laura = conClave(g, LAURA); const luis = conClave(g, LUIS, '5678');
    laura({ cam: 'reservar', tanques: [tq(4)] });
    const r = luis({ cam: 'encuesta', headers: CAM_ENC_HEADERS, rows: [filaEnc(encuesta(), 4), filaEnc(encuesta(), 5)] });
    expect(r.resultados.map((x) => x.estado)).toEqual(['no-es-tuyo', 'no-es-tuyo']);
    expect(g.hojas['Camaronera Encuestas'].filas.length).toBe(1);
  });
  it('varios tanques a la vez (el «copiar»)', () => {
    const g = gas(); const laura = conClave(g, LAURA);
    laura({ cam: 'reservar', tanques: [tq(4), tq(5), tq(1, 'CIO')] });
    const r = laura({ cam: 'encuesta', headers: CAM_ENC_HEADERS, rows: [filaEnc(encuesta(), 4), filaEnc(encuesta(), 5), filaEnc(encuesta(), 1, { modulo: 'CIO' })] });
    expect(r.resultados.map((x) => x.estado)).toEqual(['guardada', 'guardada', 'guardada']);
  });
  it('🔴 una app con otras preguntas (otra cabecera) no puede escribir en la hoja', () => {
    const g = gas(); const laura = conClave(g, LAURA);
    laura({ cam: 'reservar', tanques: [tq(4)] });
    laura({ cam: 'encuesta', headers: CAM_ENC_HEADERS, rows: [filaEnc(encuesta(), 4)] });
    const vieja = CAM_ENC_HEADERS.filter((h) => h !== 'Nado errático' && h !== 'Nado errático %');
    const fila = filaEnc(encuesta(), 4).filter((_v, i) => !['Nado errático', 'Nado errático %'].includes(CAM_ENC_HEADERS[i]));
    expect(laura({ cam: 'encuesta', headers: vieja, rows: [fila] }).message).toContain('Esquema desactualizado');
  });
  it('una fórmula tecleada en la observación no llega como fórmula', () => {
    const g = gas(); const laura = conClave(g, LAURA);
    laura({ cam: 'reservar', tanques: [tq(4)] });
    const e = encuesta(); e.obs.estres = '=IMPORTXML("x")';
    laura({ cam: 'encuesta', headers: CAM_ENC_HEADERS, rows: [filaEnc(e, 4)] });
    expect(g.hojas['Camaronera Encuestas'].filas[1][CAM_ENC_HEADERS.indexOf('Obs. Estrés')]).toBe('IMPORTXML("x")');
  });
});

describe('Camaronera · GAS · la ruta genérica no toca sus hojas', () => {
  it('🔴 un envío normal a «Camaronera Reservas» o «Encuestas» se rechaza', () => {
    for (const sheetName of ['Camaronera Reservas', 'Camaronera Encuestas']) {
      const g = gas();
      const r = g.post({ sheetName, headers: CAM_RES_HEADERS, rows: [['2026-12-08', '08:00', LAURA, 'M01', '910', 'TQ 1', 'Activa', '', '', 'x']] });
      expect(r.status).toBe('error');
      expect(r.message).toContain('Camaronera');
      expect(g.hojas[sheetName]).toBe(undefined);
    }
  });
  it('pero se pueden LEER (están en la lista de hojas)', () => {
    expect(gasSrc).toMatch(/\n {2}"Camaronera Reservas", "Camaronera Encuestas"\n\];/);
  });
});

describe('Camaronera · GAS · 🧪 modo pruebas (claves fijas, 2026-12-08)', () => {
  it('🔴 el Code.gs que se despliega lo trae ENCENDIDO (pedido del usuario para probar el circuito)', () => {
    expect(gasSrc).toMatch(/^var CAM_CLAVES_FIJAS = true;$/m);
  });
  it('cada nombre entra con su número ×4 y con otra no; sin crear nada', () => {
    const g = gas({ fijas: true });
    const tabla = [['Jesús Delgado', '1111'], ['Darwin Rodríguez', '2222'], ['Laura Conde', '3333'], ['Luis Méndez', '4444'], ['Angel Tómala', '5555'], ['Supervisor', '6666']];
    for (const [nombre, clave] of tabla) {
      const e = g.post({ cam: 'estado', nombre });
      expect(e.tieneClave).toBe(true);
      expect(e.fijas).toBe(true);
      expect(g.post({ cam: 'entrar', nombre, clave }).status, nombre).toBe('ok');
    }
    expect(g.post({ cam: 'entrar', nombre: 'Laura Conde', clave: '1111' }).message).toBe('Clave equivocada.');
    expect(g.post({ cam: 'crearClave', nombre: 'Laura Conde', clave: '0420' }).message).toContain('Modo pruebas');
    expect(g.props.size).toBe(0);
  });
  it('🔴 la clave fija sirve para todo el circuito: reservar y encuestar', () => {
    const g = gas({ fijas: true });
    const r = g.post({ cam: 'reservar', nombre: 'Laura Conde', clave: '3333', tanques: [{ modulo: 'M01', corrida: '910', tanque: 4 }] });
    expect(r.status).toBe('ok');
    expect(g.post({ cam: 'reservar', nombre: 'Luis Méndez', clave: '3333', tanques: [{ modulo: 'M01', corrida: '910', tanque: 5 }] }).status).toBe('error');
  });
  it('🔴 los 5 fallos siguen bloqueando, también con claves fijas', () => {
    const g = gas({ fijas: true });
    for (let i = 0; i < 5; i++) g.post({ cam: 'entrar', nombre: 'Luis Méndez', clave: '0000' });
    expect(g.post({ cam: 'entrar', nombre: 'Luis Méndez', clave: '4444' }).message).toContain('espera 15 minutos');
  });
  it('apagado, las fijas no abren nada', () => {
    const g = gas({ fijas: false });
    expect(g.post({ cam: 'entrar', nombre: 'Jesús Delgado', clave: '1111' }).status).toBe('error');
  });
});
