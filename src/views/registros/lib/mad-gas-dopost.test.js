/* ============================================================
   MADURACIÓN · `doPost` DE PUNTA A PUNTA, CON EL GAS REAL ENTERO (2026-09-13)

   Dos cosas que sólo se ven ejecutando `doPost` completo, y no sus piezas sueltas:
     1 · (V3) el GAS RECHAZA un envío con el esquema viejo antes de escribir nada.
     2 · (V2) el MERGE de las tres hojas por «ID» funciona por la ruta de verdad —enrutado
         incluido—, y no sólo llamando a `upsertAstRows` a mano como hace
         `mad-gas-merge.test.js`. Hasta hoy nunca se había ejercido así, y en producción
         tampoco: `Maduración Fin de Ciclo` no tiene todavía ni una fila.

   ── 1 · EL RIESGO DEL ESQUEMA VIEJO ────────────────────────
   Las hojas del registro operativo de Maduración cambiaron de columnas entre el 08 y el
   09-09 (Tanques perdió «Relación H:M» y ganó pesos y observaciones; «Maduración Lotes»
   pasó a ser Desoves; Fin de Ciclo perdió «Destino»). Pero el GAS escribe POR POSICIÓN:
   `upsertMadRows` copia la celda i del envío en la columna i de la hoja, sin mirar cómo se
   llama. Y siguen vivos clientes con el esquema anterior —GitHub Pages sirve `f1d9687`, y
   cualquier copia vieja de `index (8)`—.

   Un guardado de Tanques desde uno de ellos correría una columna todo lo que va detrás de
   «Tanque»: los machos muertos caerían en «Hembras muertas», la muda en «Peso promedio
   machos»… con respuesta «ok» y sin un solo síntoma, sobre datos que YA se usan en real.

   🔑 EL ARREGLO VA EN EL SERVIDOR, que es el único sitio que ve a TODOS los clientes: antes
   de escribir, compara las cabeceras del envío con las de la hoja, posición a posición, y si
   una no coincide RECHAZA sin tocar nada. El cliente viejo, ante un rechazo, no marca nada
   como sincronizado: lo tecleado se queda en el dispositivo (medido en `f1d9687`).

   ── POR QUÉ SE EJECUTA EL `Code.gs` ENTERO ─────────────────
   La guarda vive dentro de `doPost`, entre abrir la hoja y escribir. Probar la función de
   comparación suelta no diría si `doPost` la llama, ni si la llama ANTES de escribir, ni si
   el candado se suelta al rechazar. Así que se carga el GAS real completo en una caja, con
   una hoja de Google falsa que registra cada escritura.

   ⚠ Que esto pase NO significa que el GAS esté desplegado: pegarlo en Apps Script y
   publicar una versión nueva es un paso manual del usuario.
   ============================================================ */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createContext, Script } from 'node:vm';
import { MAD_DESOVE_HEADERS, buildDesoveRows } from './ficha-maduracion-desoves.schema.js';
import { MAD_INGRESO_HEADERS, buildIngresoRows } from './ficha-maduracion-ingreso.schema.js';
import { MAD_MOV_HEADERS } from './ficha-maduracion-movimientos.schema.js';
import { MAD_FIN_HEADERS, buildFinRows } from './ficha-maduracion-fin-ciclo.schema.js';
import { MAD_TRAT_HEADERS } from './ficha-maduracion-tratamientos.schema.js';
import { MAD_MORT_HEADERS } from './ficha-maduracion-mortdesove.schema.js';
import { MAD_ALIM_HEADERS } from './ficha-maduracion-alimentacion.schema.js';
import { MAD_INS_HEADERS, buildInsRows } from './ficha-maduracion-insumos.schema.js';
import { ALG_INS_HEADERS, algInsNuevo, algInsBuildRows } from './algas-insumos.model.js';   // 🧪 2026-12-04
import { EQA_HEADERS, eqaSuceso, eqaDesdeFila, buildEqaPayload } from './equipos-ast.model.js';   // 🧰 2026-12-25
import { MAD_BS_HEADERS as BS_HEADERS, buildBroodstockRows } from './ficha-maduracion-broodstock.schema.js';
import { TRASLADO_HEADERS } from './ficha-traslado.schema.js';
import { REPRO_MATRIZ_HEADERS, REPRO_EVENTO, REPRO_TRANSFER_TIPO, buildAltaBatch, buildEventBatch, buildTransferBatch, matrixIndexFromRows } from './reproductivo.data.js';
import { sanitizeStr } from '../../../core/trovan.js';   // 2026-09-28 · el saneado REAL del cliente (Traslado, de extremo a extremo)
import { isValidDate } from './security.js';

const leer = (u) => readFileSync(new URL(u, import.meta.url), 'utf8').split('\r\n').join('\n');
const gasSrc = leer('../../../../GAS/Code.gs');
const engineSrc = leer('../../../../public/registros/engine.js');

/* ── Las cabeceras ACTUALES salen de los constructores reales, no se teclean ── */
function cabecerasDelMotor(ficha) {
  const i = engineSrc.indexOf('function buildMadPayload(ficha, records){');
  const j = engineSrc.indexOf('\n}\n', i);
  const ctx = {};
  createContext(ctx);
  new Script(engineSrc.slice(i, j + 2) + '\n;globalThis.__b = buildMadPayload;').runInContext(ctx);
  return ctx.__b(ficha, []).headers;
}
const SALA = cabecerasDelMotor('salas');
const TANQUES = cabecerasDelMotor('tanques');

/* ── Los esquemas VIEJOS, copiados tal cual de los commits que los tenían ──
   Son el pasado a propósito: describen lo que todavía mandan los clientes sin actualizar. */
const TANQUES_F1D9687 = ['Fecha', 'Sala', 'Lote', 'Tanque', 'Relación H:M', 'Población inicial hembras',
  'Población inicial machos', 'Machos muertos', 'Hembras muertas',
  'Machos muertos por descarte de selección', 'Hembras muertas por descarte de selección', 'Cópulas', 'Muda'];
const LOTES_F1D9687 = ['Fecha', 'Sala', 'Fila', 'Lote', 'Historial', 'Total de nauplios', 'Total de huevos',
  'N2 por lote', 'Desoves por lote', 'No viables por lote'];
const DESOVES_58A9675 = ['Fecha', 'Lote', 'Código genético', 'Piscina Broodstock', 'Desoves', 'Total de huevos',
  'Total de nauplios', 'No viables', 'Fecha N2', 'N2', 'Fecha N5', 'N5', 'Observaciones'];
const FIN_58A9675 = ['Fecha', 'Lote', 'Tipo', 'Motivo', 'Destino', 'Machos', 'Hembras', 'Observaciones', 'ID'];
const SALA_SIN_FASE6 = SALA.slice(0, 20);

/* ── Hoja de Google falsa: guarda filas y apunta cada escritura ──
   `opts.comoSheets` (D2, 2026-09-13) imita lo que Google Sheets hace con una celda SIN formato de
   texto: «0766» se guarda como el número 766 (se pierde el cero) y «3-5» como una fecha. Es
   opcional para no cambiar lo que ya prueban los demás casos. `opts.maxRows` fija el alto.
   R2 (2026-09-17) · y «08:30» como una HORA (una fecha de 1899), que es lo que le pasaba a la Hora del
   parte de Tanques. `opts.maxCols` fija el ANCHO real: un rango que se salga revienta, como en Apps
   Script, que es lo que le pasaría a un formato puesto en una columna que la hoja no tiene. */
function hojaFalsa(filasIniciales, opts = {}) {
  const filas = filasIniciales.map((f) => f.slice());
  const escrituras = [];
  const texto = [];                                   // rangos con formato «@»: [r, c, nR, nC]
  const formatos = [];                                // TODOS los setNumberFormat, en orden: [r, c, nR, nC, formato]
  let maxRows = opts.maxRows || 1000;
  let maxCols = opts.maxCols || 60;   // 2026-12-08 · se ensancha con insertColumnsAfter, como en Apps Script
  const esTexto = (fila, col) => texto.some(([r, c, nR, nC]) => fila >= r && fila < r + nR && col >= c && col < c + nC);
  const comoGuardaSheets = (fila, col, v) => {
    if (!opts.comoSheets || typeof v !== 'string' || esTexto(fila, col)) return v;
    if (/^\d+$/.test(v)) return Number(v);
    const f = v.match(/^(\d{1,2})[-/](\d{1,2})$/);
    if (f) return new Date(Date.UTC(2026, Number(f[2]) - 1, Number(f[1])));
    const hm = v.match(/^(\d{1,2}):(\d{2})$/);
    if (hm) return new Date(Date.UTC(1899, 11, 30, Number(hm[1]), Number(hm[2])));
    return v;
  };
  const cadena = () => new Proxy({}, { get: (_t, k) => (k === 'then' ? undefined : () => cadena()) });
  const hoja = {
    filas, escrituras, texto, formatos,
    getLastRow: () => filas.length,
    getLastColumn: () => filas.reduce((m, f) => Math.max(m, f.length), 0),
    getMaxColumns: () => maxCols,
    getMaxRows: () => maxRows,
    insertRowsAfter(_despues, n) { escrituras.push('insertRows+' + n); maxRows += n; },
    insertColumnsAfter(_despues, n) { maxCols += n; },
    setFrozenRows() {},
    appendRow(v) { escrituras.push('appendRow'); filas.push(v.slice()); },
    deleteRows(r, n) { escrituras.push('deleteRows@' + r + 'x' + n); filas.splice(r - 1, n); },
    getDataRange: () => ({ getValues: () => filas.map((f) => f.slice()) }),
    getRange(r, c, nR = 1, nC = 1) {
      if (opts.maxCols && c + nC - 1 > maxCols) throw new Error('rango fuera de la hoja: columna ' + (c + nC - 1));
      const rango = {
        getValues: () => {
          const out = [];
          for (let i = 0; i < nR; i++) {
            const f = filas[r - 1 + i] || [];
            const fila = [];
            for (let k = 0; k < nC; k++) fila.push(f[c - 1 + k] === undefined ? '' : f[c - 1 + k]);
            out.push(fila);
          }
          return out;
        },
        setValues: (vals) => {
          escrituras.push('setValues@' + r);
          vals.forEach((v, i) => {
            const fila = filas[r - 1 + i] || (filas[r - 1 + i] = []);
            v.forEach((cell, k) => { fila[c - 1 + k] = comoGuardaSheets(r + i, c + k, cell); });
          });
          return cadena();
        },
        setNumberFormat: (fmt) => {
          formatos.push([r, c, nR, nC, fmt]);
          if (fmt === '@') { texto.push([r, c, nR, nC]); escrituras.push('texto@' + r + ',' + c + 'x' + nR + ',' + nC); }
          return cadena();
        },
      };
      return new Proxy(rango, { get: (t, k) => (k in t ? t[k] : () => cadena()) });
    },
  };
  return hoja;
}

/* ── El GAS real, entero, en una caja con los servicios de Apps Script simulados ── */
function gas(hojas) {
  const cache = new Map();
  // B5 (2026-10-19) · `orden` apunta tomar / flush / soltar, y `alTomar` deja simular lo que pasó MIENTRAS se esperaba el lock.
  const candado = { tomado: 0, soltado: 0, orden: [], alTomar: null, alConfirmar: null };
  let fechas = 0;                                     // llamadas a Utilities.formatDate (♻ MATRIZ)
  let zonas = 0;                                      // llamadas a Session.getScriptTimeZone (P15)
  const ctx = {
    SpreadsheetApp: {
      openById: () => ({
        getSheetByName: (n) => hojas[n] || null,
        insertSheet: (n) => (hojas[n] = hojaFalsa([])),
      }),
      flush() { candado.orden.push('flush'); if (candado.alConfirmar) candado.alConfirmar(); },   // punto 4 (30-12) · `alConfirmar` deja que falle
    },
    LockService: { getScriptLock: () => ({
      waitLock() { candado.tomado++; candado.orden.push('tomar'); if (candado.alTomar) candado.alTomar(); },
      releaseLock() { candado.soltado++; candado.orden.push('soltar'); },
    }) },
    CacheService: { getScriptCache: () => ({ get: (k) => cache.get(k) || null, put: (k, v) => cache.set(k, v) }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => null }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (s) => ({ setMimeType: () => JSON.parse(s) }) },
    Utilities: { sleep() {}, formatDate: (d) => { fechas++; return d.toISOString().slice(0, 10); } },
    Session: { getScriptTimeZone: () => { zonas++; return 'America/Guayaquil'; } },
    Logger: { log() {} },
    console: { error() {}, log() {} },
  };
  ctx.globalThis = ctx;
  createContext(ctx);
  new Script(gasSrc + '\n;globalThis.__doPost = doPost; globalThis.__doGet = doGet; globalThis.__cmp = typeof esquemaIncompatible_ === "function" ? esquemaIncompatible_ : null;').runInContext(ctx);
  let n = 0;
  const post = (payload) => ctx.__doPost({
    postData: { contents: JSON.stringify(Object.assign({ reqId: 'req-' + (n++) }, payload)) },
    parameter: { z: 'prueba-' + n },
  });
  /* Una fecha de Sheets tiene que nacer DENTRO de la caja: el GAS pregunta instanceof Date, y un Date de fuera no lo es. */
  const FechaCaja = new Script('Date').runInContext(ctx);
  return { post, cache, candado, hojas, cmp: ctx.__cmp, fechasFormateadas: () => fechas, zonasPedidas: () => zonas,
    leer: (parameter) => ctx.__doGet({ parameter }), fecha: (d) => new FechaCaja(Date.UTC(2026, 8, d)) };
}

const filaVacia = (cab) => cab.map(() => '');
const conValores = (cab, valores) => { const f = filaVacia(cab); Object.entries(valores).forEach(([h, v]) => { f[cab.indexOf(h)] = v; }); return f; };

describe('GAS · un cliente con el ESQUEMA VIEJO no puede escribir en Maduración (V3)', () => {
  it('el fixture ejerce algo: un cliente AL DÍA sí escribe en Tanques, y en la columna correcta', () => {
    const hoja = hojaFalsa([TANQUES, conValores(TANQUES, { Fecha: '2026-09-07', Sala: 'Sala 4', Tanque: 1, Muda: 2 })]);
    const g = gas({ 'Maduración Tanques': hoja });
    const r = g.post({ sheetName: 'Maduración Tanques', headers: TANQUES,
      rows: [conValores(TANQUES, { Fecha: '2026-09-07', Sala: 'Sala 4', Tanque: 1, 'Machos muertos': 3 })] });
    expect(r.status).toBe('ok');
    expect(hoja.filas[1][TANQUES.indexOf('Machos muertos')]).toBe(3);
    expect(hoja.filas[1][TANQUES.indexOf('Muda')]).toBe(2);           // el merge conserva lo que no llegó
  });

  it('🔴 Tanques con el esquema de Pages (f1d9687) se RECHAZA y la hoja no se toca', () => {
    const hoja = hojaFalsa([TANQUES, conValores(TANQUES, { Fecha: '2026-09-07', Sala: 'Sala 4', Tanque: 1, Muda: 2 })]);
    const antes = JSON.stringify(hoja.filas);
    const g = gas({ 'Maduración Tanques': hoja });
    const r = g.post({ sheetName: 'Maduración Tanques', headers: TANQUES_F1D9687,
      rows: [['2026-09-07', 'Sala 4', 'BP', 1, '1:1', 230, 180, 3, 1, 0, 0, 5, 1]] });
    expect(r.status).toBe('error');
    expect(r.message).toContain('Esquema desactualizado');
    expect(r.message).toContain('Maduración Tanques');
    /* ⚠ 2026-09-17 · AQUÍ SE ESPERABA «columna 5», que es donde V3 veía el corrimiento («Relación H:M»
       frente a «Población inicial hembras»). Desde que Tanques tiene FIRMA, este envío no llega a V3:
       lo para antes `firmaAusente_`, que corre ANTES de abrir la hoja. Lo vigilado —se rechaza y no se
       escribe nada— es lo mismo; lo que cambia es quién lo para, y ahora lo hace más pronto y diciendo
       lo correcto («actualiza la app»), porque con firma se SABE que el viejo es el cliente. */
    // P12 (2026-09-20): era la columna 15. Al retirar las tres vacías de delante, la firma bajó a la 12.
    expect(r.message).toContain('columna 12');
    expect(r.message).toContain('Observaciones sanitarias');
    expect(r.message).toContain('Actualiza la app');
    expect(JSON.stringify(hoja.filas)).toBe(antes);
    expect(hoja.escrituras).toEqual([]);
  });

  it('🔴 Desoves con el esquema de la grilla vieja de Lotes (f1d9687) se RECHAZA', () => {
    const hoja = hojaFalsa([MAD_DESOVE_HEADERS]);
    const g = gas({ 'Maduración Lotes': hoja });
    const r = g.post({ sheetName: 'Maduración Lotes', headers: LOTES_F1D9687,
      rows: [['2026-09-07', 'Sala 4', 1, 'BP', '', 100, 200, 0, 1, 0]] });
    expect(r.status).toBe('error');
    expect(r.message).toContain('columna 7');                         // desde A4 lo para antes la firma de Lotes
    expect(hoja.filas).toHaveLength(1);
    expect(hoja.escrituras).toEqual([]);
  });

  it('🔴 un cambio al FINAL también se ve: Desoves sin «Despacho» se RECHAZA', () => {
    /* El envío lleva la firma de Lotes (A4), así que lo que mide es la guarda V3 contra la hoja: el
       único desfase es que falta «Despacho» al final. */
    const sinDespacho = MAD_DESOVE_HEADERS.filter((h) => h !== 'Despacho');
    const hoja = hojaFalsa([MAD_DESOVE_HEADERS]);
    const g = gas({ 'Maduración Lotes': hoja });
    const r = g.post({ sheetName: 'Maduración Lotes', headers: sinDespacho,
      rows: [['2026-09-07', 'BP', 'CG1', 558, 64, 1, 2, '', '', '', '', 'obs']] });
    expect(r.status).toBe('error');
    expect(r.message).toContain('columna 12');
    expect(r.message).toContain('la hoja espera «Despacho»');
    expect(hoja.escrituras).toEqual([]);
  });

  it('🔴 Fin de Ciclo CON la firma pero con columnas cruzadas se RECHAZA por la guarda V3', () => {
    const cruzada = MAD_FIN_HEADERS.map((h) => (h === 'Machos' ? 'Hembras' : h === 'Hembras' ? 'Machos' : h));
    const hoja = hojaFalsa([MAD_FIN_HEADERS]);
    const r = gas({ 'Maduración Fin de Ciclo': hoja }).post({ sheetName: 'Maduración Fin de Ciclo', headers: cruzada, rows: [filaVacia(cruzada)] });
    expect(r.status).toBe('error');
    expect(r.message).toContain('la hoja espera «Machos»');
    expect(hoja.escrituras).toEqual([]);
  });

  it('🔴 Fin de Ciclo con «Destino» (58a9675) se RECHAZA', () => {
    const hoja = hojaFalsa([MAD_FIN_HEADERS]);
    const g = gas({ 'Maduración Fin de Ciclo': hoja });
    const r = g.post({ sheetName: 'Maduración Fin de Ciclo', headers: FIN_58A9675,
      rows: [['2026-09-09', 'AB', 'Total', 'Pedido', 'Chongón', 10, 10, '', 'id1']] });
    expect(r.status).toBe('error');
    expect(r.message).toContain('columna 5');
    expect(hoja.escrituras).toEqual([]);
  });

  /* 🔴 PE1.2 (2026-09-16) · EL CASO DE PRODUCCIÓN, tal cual. Maduración Ingreso conserva su cabecera de prueba
     (col. 14 «Camarones por m2», 17 columnas; medido ese día) y la app al día manda 18. La guarda rechaza con
     razón, pero el aviso decía «Actualiza la app»: el usuario lo reportó con la app y el GAS al día. Ingreso tiene
     firma y el envío la pasa, así que la vieja es la HOJA y el aviso tiene que decirlo. */
  it('🔴 PE1.2 · Ingreso con la cabecera VIEJA de la hoja y la app al día: el aviso señala a la HOJA, no a la app', () => {
    const vieja = MAD_INGRESO_HEADERS.slice(0, 13).concat(['Camarones por m2', 'Densidad de siembra', 'Agua', 'ID']);
    expect(vieja).toHaveLength(17);
    const hoja = hojaFalsa([vieja]);
    const r = gas({ 'Maduración Ingreso': hoja }).post({ sheetName: 'Maduración Ingreso', headers: MAD_INGRESO_HEADERS, rows: [filaVacia(MAD_INGRESO_HEADERS)] });
    expect(r.status).toBe('error');
    expect(r.message).toContain('Esquema desactualizado');                       // sigue siendo rechazo de ENTORNO para la cola
    expect(r.message).toContain('la hoja espera «Camarones por m2»');
    expect(r.message).toContain('la cabecera vieja es la de la HOJA');
    expect(r.message).not.toContain('Actualiza la app');
    expect(r.message, 'la cola lo leería como «servidor ocupado» y lo reintentaría').not.toMatch(/reintenta|ocupad/i);
    expect(hoja.escrituras).toEqual([]);
  });

  /* ⚠ 2026-09-17 · ESTA PRUEBA EXIGÍA LO CONTRARIO: «sin firma (Tanques) no se sabe quién es el viejo,
     así que el aviso dice las dos cosas». Desde que las NUEVE hojas vigiladas tienen firma, ese titubeo
     ya no puede darse, y eso es lo que hay que fijar: con firma SIEMPRE se sabe de quién es el esquema
     viejo. Un cliente viejo lo para la firma («actualiza la app») y una HOJA vieja la para V3 diciendo
     que la app está bien. El mensaje a medias queda como red por si alguien añade una hoja a VIGILADO
     sin firmarla; lo que ya no puede es salir en las que hay. */
  it('🔴 PE1.2 · con firma SIEMPRE se sabe quién trae el esquema viejo: el aviso ya no titubea', () => {
    // (a) cliente viejo contra hoja al día → lo para la FIRMA, y la culpa es de la app
    const viejo = gas({ 'Maduración Tanques': hojaFalsa([TANQUES]) })
      .post({ sheetName: 'Maduración Tanques', headers: TANQUES_F1D9687, rows: [filaVacia(TANQUES_F1D9687)] });
    expect(viejo.message).toContain('Actualiza la app');
    expect(viejo.message, 'con firma no hace falta hedging').not.toContain('si ya está al día');

    // (b) app al día contra HOJA vieja → lo para V3, y dice que la vieja es la hoja
    const hojaVieja = gas({ 'Maduración Tanques': hojaFalsa([TANQUES_F1D9687]) })
      .post({ sheetName: 'Maduración Tanques', headers: TANQUES, rows: [filaVacia(TANQUES)] });
    expect(hojaVieja.message).toContain('la cabecera vieja es la de la HOJA');
    expect(hojaVieja.message).not.toContain('si ya está al día');
  });

  // 2026-10-29 · entran las 2 de Mantenimiento: las hojas firmadas se reconocen por su prefijo (el resto de cadenas de
  // MAD_ESQUEMA_FIRMA son las cabeceras), y el título ya no dice cuántas son.
  it('🔴 las hojas vigiladas están firmadas: ninguna se queda sin saber quién es el viejo', () => {
    const lista = (re) => [...(re.exec(gasSrc)[1].matchAll(/"([^"]+)"/g))].map((m) => m[1]);
    const vigiladas = lista(/var MAD_ESQUEMA_VIGILADO = \[([\s\S]*?)\];/);
    const firmadas = new Set(lista(/var MAD_ESQUEMA_FIRMA = \{([\s\S]*?)\n\};/).filter((s) => /^(Maduración|Mantenimiento|Insumos|Equipos) /.test(s)));   // 2026-12-04 · + «Insumos Algas»; 2026-12-25 · + «Equipos AsT»
    expect(vigiladas.length).toBeGreaterThanOrEqual(9);
    expect(vigiladas.filter((h) => !firmadas.has(h)), 'vigiladas sin firma').toEqual([]);
  });

  /* 2026-11-08 (usuario: «Sí, las dos») · Zonas y Broodstock entran en V3. Antes sólo tenían la firma de dos columnas: con
     ésas en su sitio, una HOJA con otra columna retocada o corrida recibía cada dato en la columna que no es, y «ok». */
  const ZONAS = ['Fecha', 'Zona', 'Tanque', ...[2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 0].map((h) => 'Temperatura ' + h + ':00'),
    'Oxígeno 06:00', 'Oxígeno 12:00', 'Oxígeno 18:00', 'Oxígeno 00:00'];
  // 📦 2026-12-04 · Insumos nace vigilada también (col. 5 = Producto).
  for (const [hoja, cab, col] of [['Maduración Zonas', ZONAS, 5], ['Maduración Broodstock', BS_HEADERS, 4], ['Maduración Insumos', MAD_INS_HEADERS, 5], ['Insumos Algas', ALG_INS_HEADERS, 7]]) {   // 🧪 y la de Algas (col. 7 = Concepto)
    it(`🔴 ${hoja}: la app al día contra una HOJA retocada (col. ${col}) no escribe, y dice que la vieja es la hoja`, () => {
      const retocada = cab.map((h, i) => (i === col - 1 ? h + ' (antes)' : h));
      const h = hojaFalsa([retocada, filaVacia(retocada)]);
      const r = gas({ [hoja]: h }).post({ sheetName: hoja, headers: cab, rows: [cab.map((_, i) => (i < 3 ? 'x' + i : ''))] });
      expect(r.status, 'el GAS escribió en una hoja con otra cabecera').toBe('error');
      expect(r.message).toContain('columna ' + col);
      expect(r.message).toContain('la cabecera vieja es la de la HOJA');
      expect(h.escrituras).toEqual([]);
    });
    it(`${hoja}: con la cabecera de la app, escribe como siempre`, () => {
      const h = hojaFalsa([cab]);
      const r = gas({ [hoja]: h }).post({ sheetName: hoja, headers: cab, rows: [cab.map((_, i) => (i < 3 ? 'x' + i : ''))] });
      expect(r.status, JSON.stringify(r)).toBe('ok');
    });
  }

  it('el rechazo NO echa en cara lo que mandó el cliente: sólo nombra la columna de la hoja', () => {
    const g = gas({ 'Maduración Tanques': hojaFalsa([TANQUES]) });
    const r = g.post({ sheetName: 'Maduración Tanques', headers: TANQUES_F1D9687, rows: [filaVacia(TANQUES_F1D9687)] });
    expect(r.message).not.toContain('Relación H:M');
  });

  /* ⚠ 2026-09-17 · ESTE CASO PASABA POR V3 y ahora lo para la FIRMA, que corre antes. Son DOS caminos de
     rechazo distintos, y los dos tienen que soltar el candado y NO marcar el reqId: si lo marcaran, el
     reintento de después de arreglar el problema se daría por hecho sin escribir nada. Se ejercen los dos
     por separado — el del cliente viejo (firma) y el de la HOJA vieja con el cliente al día (V3)—, porque
     desde que todas las hojas están firmadas un solo fixture ya no pasa por los dos. */
  for (const [via, cabEnvio, cabHoja] of [
    ['la FIRMA (cliente viejo)', TANQUES_F1D9687, TANQUES],
    ['V3 (hoja vieja, cliente al día)', TANQUES, TANQUES_F1D9687],
  ]) {
    it('al rechazar por ' + via + ' se SUELTA el candado y NO se marca el reqId', () => {
      const g = gas({ 'Maduración Tanques': hojaFalsa([cabHoja]) });
      const r = g.post({ sheetName: 'Maduración Tanques', headers: cabEnvio, rows: [filaVacia(cabEnvio)] });
      expect(r.status, 'el fixture tiene que ser rechazado de verdad').toBe('error');
      expect(g.candado.tomado).toBe(1);
      expect(g.candado.soltado).toBe(1);
      expect([...g.cache.keys()].some((k) => k.startsWith('idem_'))).toBe(false);
    });
  }
});

describe('GAS · lo que la guarda NO puede romper (V3)', () => {
  it('Sala SIN la Fase 6 (20 columnas) sigue escribiendo: le falta una columna al final, no está corrida', () => {
    const hoja = hojaFalsa([SALA, conValores(SALA, { Fecha: '2026-09-09', Sala: 'Sala 1', 'Estado por lote': 'AB: Producción' })]);
    const g = gas({ 'Maduración Sala': hoja });
    const r = g.post({ sheetName: 'Maduración Sala', headers: SALA_SIN_FASE6,
      rows: [conValores(SALA_SIN_FASE6, { Fecha: '2026-09-09', Sala: 'Sala 1', 'Temperatura 2:00': 28.8 })] });
    expect(r.status).toBe('ok');
    expect(hoja.filas[1][SALA.indexOf('Temperatura 2:00')]).toBe(28.8);
    expect(hoja.filas[1][SALA.indexOf('Estado por lote')]).toBe('AB: Producción');
  });

  it('Sala CON la Fase 6 sobre la hoja de 20 columnas escribe y crea la 21.ª', () => {
    const hoja = hojaFalsa([SALA_SIN_FASE6]);
    const g = gas({ 'Maduración Sala': hoja });
    const r = g.post({ sheetName: 'Maduración Sala', headers: SALA,
      rows: [conValores(SALA, { Fecha: '2026-09-13', Sala: 'Sala 2', 'Estado por lote': 'BP: Producción' })] });
    expect(r.status).toBe('ok');
    expect(hoja.filas[0][20]).toBe('Estado por lote');
  });

  it('una hoja que todavía NO existe se crea con las cabeceras del envío', () => {
    const hojas = {};
    const g = gas(hojas);
    const r = g.post({ sheetName: 'Maduración Fin de Ciclo', headers: MAD_FIN_HEADERS,
      rows: [MAD_FIN_HEADERS.map((h) => (h === 'ID' ? 'x1' : h === 'Fecha' ? '2026-09-13' : ''))] });
    expect(r.status).toBe('ok');
    expect(hojas['Maduración Fin de Ciclo'].filas[0]).toEqual(MAD_FIN_HEADERS);
  });

  it('Ingreso y Movimientos AL DÍA escriben', () => {
    for (const [nombre, cab] of [['Maduración Ingreso', MAD_INGRESO_HEADERS], ['Maduración Movimientos', MAD_MOV_HEADERS]]) {
      const g = gas({ [nombre]: hojaFalsa([cab]) });
      const r = g.post({ sheetName: nombre, headers: cab, rows: [cab.map((h) => (h === 'ID' ? 'x1' : h === 'Fecha' ? '2026-09-13' : ''))] });
      expect(r.status, nombre).toBe('ok');
    }
  });

  it('espacios de más o acentos en otra forma Unicode (NFD) en la hoja NO son un esquema distinto', () => {
    const cabHoja = TANQUES.map((h) => (h === 'Cópulas' ? ' Cópulas '.normalize('NFD') : h));
    const g = gas({ 'Maduración Tanques': hojaFalsa([cabHoja]) });
    const r = g.post({ sheetName: 'Maduración Tanques', headers: TANQUES,
      rows: [conValores(TANQUES, { Fecha: '2026-09-13', Sala: 'Sala 4', Tanque: 2, 'Cópulas': 4 })] });
    expect(r.status).toBe('ok');
  });

  it('una celda de cabecera EN BLANCO en la hoja no bloquea (no hay con qué comparar)', () => {
    const cabHoja = TANQUES.map((h, i) => (i === 14 ? '' : h));
    const g = gas({ 'Maduración Tanques': hojaFalsa([cabHoja]) });
    const r = g.post({ sheetName: 'Maduración Tanques', headers: TANQUES, rows: [conValores(TANQUES, { Fecha: '2026-09-13', Sala: 'Sala 4', Tanque: 3 })] });
    expect(r.status).toBe('ok');
  });

  /* ⚠⚠ 2026-09-17 · AQUÍ SE EXIGÍA QUE LA MATRIZ NO SE VIGILARA, y el motivo estaba escrito: «su esquema
     no ha cambiado y SUS CABECERAS VIVAS NO SE HAN MEDIDO: meterla aquí podría bloquear el registro
     reproductivo en campo». Era la decisión correcta con lo que se sabía. **Ya se midieron** (2026-09-17,
     contra producción): la MATRIZ tiene 1665 filas y sus 12 cabeceras vivas son IDÉNTICAS y en el mismo
     orden que las que manda la app; la Bitácora, 2227 filas y sus 6 igual; Transferencias sigue a 0.
     Con eso, el motivo para dejarlas fuera desaparece — y el riesgo de no firmarlas no: la MATRIZ también
     es posicional, y `replaceByKeyRows` casa por la POSICIÓN de sus columnas llave, así que un envío
     corrido actualizaría la fila que no es. Ahora las tres están firmadas. */
  it('🔴 la V3 sigue vigilando sólo el registro OPERATIVO, pero la FIRMA ya cubre el reproductivo', () => {
    const vigiladas = /var MAD_ESQUEMA_VIGILADO = \[([\s\S]*?)\];/.exec(gasSrc)[1];
    for (const h of ['MATRIZ', 'Bitácora', 'Transferencias']) {
      expect(vigiladas, 'el reproductivo no entra en V3').not.toContain('Maduración ' + h);
    }
    // y un envío con el esquema corrido ya NO pasa: lo para la firma, sin tocar la hoja
    const hoja = hojaFalsa([['Nº', 'Trovan', 'Sala']]);
    const r = gas({ 'Maduración MATRIZ': hoja }).post({
      sheetName: 'Maduración MATRIZ', headers: ['Número', 'Trovan ID', 'Sala actual'], rows: [[1, '0007218CCC', 'Sala 1']] });
    expect(r.status).toBe('error');
    expect(r.message).toContain('columna 6');
    expect(r.message).toContain('«Lote»');
    expect(hoja.escrituras, 'no debe tocar una hoja con 1665 filas reales').toEqual([]);
  });

  /* 🔑 Y el reproductivo tiene que seguir FUERA de V3, no sólo en la lista: con la firma pasada, una hoja
     cuya cabecera no case NO puede parar el envío. Si V3 se aplicara a todas, el registro reproductivo en
     campo se bloquearía contra una MATRIZ de 1665 filas. El fixture manda las cabeceras BUENAS (pasa la
     firma) contra una hoja con otras, que es justo lo que V3 rechazaría si la vigilara. */
  it('🔴 el fixture ejerce algo: con SUS cabeceras, la MATRIZ escribe aunque la hoja tenga otras', () => {
    const CAB = ['Número', 'Trovan ID', 'Color anillo', 'Piscina', 'Código genético', 'Lote',
      'Sala actual', 'Tanque actual', 'Estado', 'Fecha muerte', 'Fecha ingreso', 'Observaciones'];
    const hoja = hojaFalsa([['Nº', 'Trovan', 'Anillo', 'Pisc.', 'CG', 'Lt', 'Sala', 'Tq', 'Est.', 'F.M.', 'F.I.', 'Obs.']]);
    const r = gas({ 'Maduración MATRIZ': hoja }).post({ sheetName: 'Maduración MATRIZ', headers: CAB,
      rows: [conValores(CAB, { 'Trovan ID': '0007218CCC', Piscina: 'P1', 'Código genético': 'G01', Lote: 'L1' })],
      replaceKey: true, keyCols: [1, 3, 4, 5] });
    expect(r.status).toBe('ok');
  });

  /* Las otras dos del reproductivo, cada una con su propio fixture: sin esto, quitarlas de la firma no
     pondría roja ninguna prueba. Transferencias es además la que aún NO EXISTE, y por eso se comprueba
     que no llega a nacer con el esquema malo. */
  for (const [hoja, cabBuena, corrida, col, cab] of [
    ['Maduración Bitácora',
      ['Trovan ID', 'Fecha', 'Tipo', 'Sala', 'Tanque', 'Observaciones'],
      ['Trovan ID', 'Fecha', 'Sala', 'Tanque', 'Observaciones'], 'columna 3', '«Tipo»'],
    ['Maduración Transferencias',
      ['TR-ID', 'Fecha', 'Tipo', 'Trovan ID', 'Sala origen', 'Tanque origen', 'Sala destino', 'Tanque destino',
        'Mezcla', 'Lotes presentes', 'Códigos presentes', 'Piscinas presentes', 'Observaciones'],
      ['TR-ID', 'Fecha', 'Trovan ID', 'Sala origen', 'Tanque origen', 'Sala destino', 'Tanque destino',
        'Mezcla', 'Lotes presentes', 'Códigos presentes', 'Piscinas presentes', 'Observaciones'], 'columna 4', '«Trovan ID»'],
  ]) {
    it('🔴 ' + hoja + ' · un esquema CORRIDO no escribe, y la hoja no nace', () => {
      const hojas = {};
      const r = gas(hojas).post({ sheetName: hoja, headers: corrida, rows: [conValores(corrida, { Fecha: '2026-09-17' })] });
      expect(r.status).toBe('error');
      expect(r.message).toContain(col);
      expect(r.message).toContain(cab);
      expect(hojas[hoja], 'se creó con el esquema malo').toBeUndefined();
    });

    it('el fixture ejerce algo: ' + hoja + ' con SUS cabeceras escribe', () => {
      const hojas = {};
      expect(gas(hojas).post({ sheetName: hoja, headers: cabBuena, rows: [conValores(cabBuena, { Fecha: '2026-09-17' })] }).status).toBe('ok');
    });
  }

  /* 🔴 Control Broodstock (2026-09-17) · la hoja NACE con su cerrojo puesto, que es lo que el propio
     comentario del GAS reclama: una firma añadida después del desfase llega tarde por definición. Se
     firman la 2 («Piscina», la segunda mitad de la LLAVE) y la 8 («Pl/g», la columna que separa las
     postlarvas por gramo del peso en gramos — la que motivó el diseño). */
  it('🔴 Maduración Broodstock · está permitida y escribe con SUS cabeceras', () => {
    const hojas = {};
    const r = gas(hojas).post({ sheetName: 'Maduración Broodstock', headers: BS_HEADERS,
      rows: [conValores(BS_HEADERS, { 'Fecha de corte': '2026-04-19', Piscina: '815' })],
      replaceKey: true, keyCols: [0, 1] });
    expect(r.status, r.message).toBe('ok');
    expect(hojas['Maduración Broodstock']).toBeDefined();
  });

  for (const [caso, cab, col, cabEsperada] of [
    ['sin la columna «Pl/g» (un esquema anterior a ella)', BS_HEADERS.filter((h) => h !== 'Pl/g'), 'columna 8', '«Pl/g»'],
    ['con la piscina corrida', ['Fecha de corte', 'Zona'].concat(BS_HEADERS.slice(1)), 'columna 2', '«Piscina»'],
  ]) {
    it('🔴 Broodstock · rechaza ' + caso + ', y la hoja NO nace', () => {
      const hojas = {};
      const r = gas(hojas).post({ sheetName: 'Maduración Broodstock', headers: cab, rows: [conValores(cab, { 'Fecha de corte': '2026-04-19' })] });
      expect(r.status).toBe('error');
      expect(r.message).toContain(col);
      expect(r.message).toContain(cabEsperada);
      expect(hojas['Maduración Broodstock'], 'se creó con el esquema malo').toBeUndefined();
    });
  }
});

/* ── A4 (2026-09-14) · la FIRMA del esquema vigente, también con la hoja vacía ──
   La app publicada (6df4b3a) guarda Fin de Ciclo sin preguntar al GAS y con 10 columnas. Con la hoja
   vacía, V3 no tiene con qué comparar: el primer envío fijaría la cabecera vieja y bloquearía a las
   apps al día. Ingreso y Lotes quedan igual en cuanto se vacíen (paso 3 de P1). */
const FIN_6DF4B3A = ['Fecha', 'Lote', 'Tipo', 'Motivo', 'Metabisulfito (kg)', 'Fecha aplicación', 'Machos', 'Hembras', 'Observaciones', 'ID'];
const FIN_E955C72 = ['Fecha', 'Lote', 'Tipo', 'Motivo', 'Sala', 'Metabisulfito (kg)', 'Fecha aplicación', 'Machos', 'Hembras', 'Registro',
  'Peso promedio machos (g)', 'Peso promedio hembras (g)', 'Peso total machos (kg)', 'Peso total hembras (kg)', 'Observaciones', 'ID'];
/* La de D14 (2026-09-14 → 2026-10-09): con «Sala» en la 5 y «Rojos» en la 10. Es la que llevan los equipos y Pages hasta
   que se reparta y publique la versión sin «Sala» (usuario, 2026-10-09). */
const FIN_D14 = ['Fecha', 'Lote', 'Tipo', 'Motivo', 'Sala', 'Metabisulfito (kg)', 'Fecha aplicación', 'Machos', 'Hembras', 'Rojos',
  'Peso promedio machos (g)', 'Peso promedio hembras (g)', 'Registro', 'Peso total (kg)', 'Observaciones', 'ID'];
const INGRESO_6DF4B3A_PREVIO = ['Fecha', 'Lote', 'Código genético', 'Piscina Broodstock', 'Camaronera origen', 'Grupo', 'Sala', 'Tanque',
  'Machos', 'Hembras', 'Peso promedio machos (g)', 'Peso promedio hembras (g)', 'Supervivencia piscina (%)', 'Camarones por m2',
  'Densidad de siembra', 'Agua', 'ID'];

describe('GAS · A4 · una app vieja no fija la cabecera vieja en una hoja vacía', () => {
  it('🔴 Fin de Ciclo de la app publicada, con la hoja SIN crear: se rechaza y la hoja NO nace', () => {
    const hojas = {};
    const g = gas(hojas);
    const r = g.post({ sheetName: 'Maduración Fin de Ciclo', headers: FIN_6DF4B3A,
      rows: [['2026-09-15', 'BP', 'Total', 'Pedido', '', '', 10, 12, '', '2026-09-15-BP-Pedido']] });
    expect(r.status).toBe('error');
    expect(r.message).toContain('Esquema desactualizado');
    // 2026-10-09 · sin «Sala», la 5 vuelve a ser el metabisulfito (la casa); la delata la 9, donde lleva «Observaciones»
    expect(r.message).toContain('columna 9');
    expect(r.message).toContain('«Rojos»');
    expect(r.message).not.toContain('Observaciones');                  // no echa en cara lo que mandó
    expect(hojas['Maduración Fin de Ciclo']).toBeUndefined();
    expect(g.candado.soltado).toBe(g.candado.tomado);
    expect([...g.cache.keys()].some((k) => k.startsWith('idem_'))).toBe(false);
  });

  it('🔴 lo mismo con la hoja creada pero VACÍA: no escribe ni la cabecera', () => {
    const hoja = hojaFalsa([]);
    const g = gas({ 'Maduración Fin de Ciclo': hoja });
    const r = g.post({ sheetName: 'Maduración Fin de Ciclo', headers: FIN_6DF4B3A, rows: [filaVacia(FIN_6DF4B3A)] });
    expect(r.status).toBe('error');
    expect(hoja.filas).toEqual([]);
    expect(hoja.escrituras).toEqual([]);
  });

  it('🔴 Fin de Ciclo con Sala y sin «Rojos» (esquema de e955c72) se rechaza por la columna 5', () => {
    const g = gas({});
    const r = g.post({ sheetName: 'Maduración Fin de Ciclo', headers: FIN_E955C72, rows: [filaVacia(FIN_E955C72)] });
    expect(r.status).toBe('error');
    expect(r.message).toContain('columna 5');
    expect(r.message).toContain('«Metabisulfito (kg)»');
  });

  /* 2026-10-09 (usuario) · se quita «Sala». Un cliente de D14 (la copia de los equipos hasta el reparto) crearía la hoja
     con la columna vieja y desde ahí la guarda V3 rechazaría a todos los clientes al día: la firma lo impide. */
  it('🔴 Fin de Ciclo de D14 (con «Sala» y «Rojos»), con la hoja SIN crear: se rechaza por la columna 5 y la hoja NO nace', () => {
    const hojas = {};
    const r = gas(hojas).post({ sheetName: 'Maduración Fin de Ciclo', headers: FIN_D14, rows: [filaVacia(FIN_D14)] });
    expect(r.status).toBe('error');
    expect(r.message).toContain('columna 5');
    expect(r.message).toContain('«Metabisulfito (kg)»');
    expect(hojas['Maduración Fin de Ciclo']).toBeUndefined();
  });

  it('🔴 Ingreso con «Camarones por m2» y Lotes con «Total de nauplios», en hojas vacías, se rechazan', () => {
    const casos = [['Maduración Ingreso', INGRESO_6DF4B3A_PREVIO, 'columna 14'], ['Maduración Lotes', DESOVES_58A9675, 'columna 7']];
    for (const [nombre, cab, col] of casos) {
      const hoja = hojaFalsa([]);
      const r = gas({ [nombre]: hoja }).post({ sheetName: nombre, headers: cab, rows: [filaVacia(cab)] });
      expect(r.status, nombre).toBe('error');
      expect(r.message, nombre).toContain(col);
      expect(hoja.escrituras, nombre).toEqual([]);
    }
  });

  it('el fixture ejerce algo: las tres, AL DÍA y sin hoja, escriben y la crean con la cabecera vigente', () => {
    for (const [nombre, cab] of [['Maduración Ingreso', MAD_INGRESO_HEADERS], ['Maduración Lotes', MAD_DESOVE_HEADERS], ['Maduración Fin de Ciclo', MAD_FIN_HEADERS]]) {
      const hojas = {};
      const fila = cab.map((h) => (h === 'ID' ? 'x1' : h === 'Fecha' ? '2026-09-15' : h === 'Lote' ? 'BP' : h === 'Código genético' ? 'CG1' : ''));
      const r = gas(hojas).post({ sheetName: nombre, headers: cab, rows: [fila] });
      expect(r.status, nombre).toBe('ok');
      expect(hojas[nombre].filas[0], nombre).toEqual(cab);
    }
  });

  it('🔑 la firma NO es para todas: una hoja sin ella sigue naciendo con las cabeceras del envío', () => {
    // ⚠ Decía «sólo esas tres» y caducó el 2026-09-16, cuando entraron las tres nuevas. Lo que la
    // prueba ejerce de verdad —y no caduca— es que `Movimientos`, que NO está en la firma, sigue
    // naciendo de su envío: sin esto, «la firma funciona» podría significar «rechaza todo».
    const hojas = {};
    const r = gas(hojas).post({ sheetName: 'Maduración Movimientos', headers: MAD_MOV_HEADERS,
      rows: [MAD_MOV_HEADERS.map((h) => (h === 'ID' ? 'x1' : h === 'Fecha' ? '2026-09-15' : ''))] });
    expect(r.status).toBe('ok');
    expect(hojas['Maduración Movimientos'].filas[0]).toEqual(MAD_MOV_HEADERS);
  });
});

/* ── A4 · 2026-09-16 · LAS TRES HOJAS NUEVAS ENTRAN EN LA FIRMA ──────────────
   Por qué hacía falta, medido ese día: el GAS ya estaba desplegado y Pages seguía sirviendo
   `e27761b`, cuyo `Maduración Mortalidad Desove` tiene 14 columnas con «Salinidad» en la 11. El
   esquema al día tiene 18 e INSERTA Fototropismo/Aireación en la 11-12 y Área/Alcalinidad en la
   15-16: la hoja no nacería «más corta» —eso lo arregla `ensureHeaders`— sino CORRIDA, y desde ahí
   rechazaría a todas las apps al día. Las tres hojas estaban a 0 cabeceras, así que se llegó a
   tiempo.
   🔑 EL FIXTURE ESTÁ ELEGIDO PARA QUE DISTINGA: las dos cabeceras viejas de Mortalidad Desove son
   las REALES de dos clientes que existen en disco (Pages con 14 columnas y una copia anterior con
   8), no esquemas inventados. Y cada rechazo se comprueba por su COLUMNA, no sólo por «error»:
   con un `toContain('Esquema desactualizado')` a secas, mover la firma a otra columna seguiría
   dando verde. */
const MORT_14_PAGES = ['Fecha', 'Lote', 'Tipo de tanque', 'Hembras que entran', 'Hembras muertas', '% Mortalidad',
  'Revisión', 'Deformidad', 'Actividad', 'Hongos', 'Salinidad', 'Temperatura', 'Observaciones', 'ID'];
const MORT_8_PREVIO = ['Fecha', 'Lote', 'Tipo de tanque', 'Hembras que entran', 'Hembras muertas', '% Mortalidad',
  'Observaciones', 'ID'];

describe('GAS · A4 · las tres hojas NUEVAS tampoco las fija una app vieja', () => {
  /* 2026-09-24 (punto 6) · Código genético y Piscina Broodstock entraron detrás de «Lote» y corrieron la firma dos
     puestos (11→13, 15→17, 16→18): los clientes viejos se paran ahora en la 13, la primera que miran. */
  it('🔴 Mortalidad Desove con las 14 columnas que sirve Pages: rechazo en la 13 y la hoja NO nace', () => {
    const hojas = {};
    const g = gas(hojas);
    const r = g.post({ sheetName: 'Maduración Mortalidad Desove', headers: MORT_14_PAGES,
      rows: [conValores(MORT_14_PAGES, { Fecha: '2026-09-16', Lote: 'BP', ID: '2026-09-16-BP-DESOVE' })] });
    expect(r.status).toBe('error');
    expect(r.message).toContain('columna 13');
    expect(r.message).toContain('«Fototropismo»');
    expect(hojas['Maduración Mortalidad Desove']).toBeUndefined();
    expect(g.candado.soltado).toBe(g.candado.tomado);            // rechazar no deja el candado tomado
  });

  it('🔴 y con las 8 columnas de una copia anterior: también se para, sin escribir', () => {
    const hoja = hojaFalsa([]);
    const g = gas({ 'Maduración Mortalidad Desove': hoja });
    const r = g.post({ sheetName: 'Maduración Mortalidad Desove', headers: MORT_8_PREVIO, rows: [filaVacia(MORT_8_PREVIO)] });
    expect(r.status).toBe('error');
    expect(r.message).toContain('columna 13');
    expect(hoja.filas).toEqual([]);
    expect(hoja.escrituras).toEqual([]);                          // ni siquiera la fila de cabeceras
  });

  /* PE1.5 (2026-09-16) · la alcalinidad pasó a ser de día y de noche: «Alcalinidad» → «Alcalinidad día» en la 16 y
     «Alcalinidad noche» en la 17. El cliente de 18 columnas de ANTES no puede crear la hoja con la cabecera vieja. */
  /* ⚠ 2026-09-24 · se paraba en la 16 («Alcalinidad día»). Con el código genético delante, la 13 lo para antes. */
  // (2026-10-04: aquellos clientes tampoco traían la «Temperatura tanque desove», que va detrás del ID.)
  const SIN_PUNTO_6 = MAD_MORT_HEADERS.filter((h) => h !== 'Código genético' && h !== 'Piscina Broodstock' && h !== 'Temperatura tanque desove');
  it('🔴 Mortalidad Desove con las 18 columnas de ANTES de día/noche: rechazo en la 13 y la hoja NO nace', () => {
    const MORT_18_ANTES = SIN_PUNTO_6.filter((h) => h !== 'Alcalinidad noche').map((h) => (h === 'Alcalinidad día' ? 'Alcalinidad' : h));
    expect(MORT_18_ANTES).toHaveLength(18);
    const hojas = {};
    const r = gas(hojas).post({ sheetName: 'Maduración Mortalidad Desove', headers: MORT_18_ANTES,
      rows: [conValores(MORT_18_ANTES, { Fecha: '2026-09-16', 'Área': 'RAS', Alcalinidad: 120, ID: '2026-09-16-ALC-RAS' })] });
    expect(r.status).toBe('error');
    expect(r.message).toContain('columna 13');
    expect(r.message).toContain('«Fototropismo»');
    expect(hojas['Maduración Mortalidad Desove']).toBeUndefined();
  });

  /* 🔴 2026-09-24 (punto 6) · EL CLIENTE VIEJO QUE DE VERDAD EXISTE: el de 19 columnas —con día y noche, sin código
     genético—, que es el que sirve Pages hasta el push. Lleva «Salinidad» en la 13: sin la firma movida crearía la hoja
     CORRIDA dos puestos y desde ahí la guarda V3 rechazaría a todas las apps al día. */
  it('🔴 Mortalidad Desove con las 19 columnas de ANTES del código genético: rechazo en la 13 y la hoja NO nace', () => {
    expect(SIN_PUNTO_6).toHaveLength(19);
    expect(SIN_PUNTO_6[12], 'el fixture ejerce algo: el cliente viejo lleva otra cosa en la 13').toBe('Salinidad');
    const hojas = {};
    const r = gas(hojas).post({ sheetName: 'Maduración Mortalidad Desove', headers: SIN_PUNTO_6,
      rows: [conValores(SIN_PUNTO_6, { Fecha: '2026-09-24', Lote: 'BP', ID: '2026-09-24-BP-DESOVE' })] });
    expect(r.status).toBe('error');
    expect(r.message).toContain('columna 13');
    expect(r.message).toContain('«Fototropismo»');
    expect(hojas['Maduración Mortalidad Desove']).toBeUndefined();
  });

  /* 2026-09-24 (punto 6) · LA 18 SIGUE FIRMADA, y hace falta decirlo aparte: con la 13 delante, todo cliente que
     haya existido se para antes, así que ninguno de los casos de arriba distingue si la 18 está. Un cliente con el
     código genético pero con la alcalinidad de antes (una sola «Alcalinidad») crearía la hoja con esa cabecera. */
  it('🔴 la firma sigue exigiendo «Alcalinidad día» en la 18', () => {
    const cab = MAD_MORT_HEADERS.map((h) => (h === 'Alcalinidad día' ? 'Alcalinidad' : h));
    expect(cab[17], 'el fixture ejerce algo: lleva otra cosa en la 18').toBe('Alcalinidad');
    const hojas = {};
    const r = gas(hojas).post({ sheetName: 'Maduración Mortalidad Desove', headers: cab,
      rows: [conValores(cab, { Fecha: '2026-09-24', ID: 'x1' })] });
    expect(r.status).toBe('error');
    expect(r.message).toContain('columna 18');
    expect(r.message).toContain('«Alcalinidad día»');
    expect(hojas['Maduración Mortalidad Desove']).toBeUndefined();
  });

  /* 🔴 2026-09-17 · MOVIMIENTOS ES UN CERROJO PREVENTIVO. A diferencia de las otras seis, esta hoja NO ha
     cambiado nunca de columnas, así que su firma no arregla ningún desfase: existe para que, el día que cambie,
     YA ESTÉ PUESTA —una firma añadida después del desfase llega tarde por definición, que es lo que dice el
     propio comentario del GAS—. Estaba sólo en MAD_ESQUEMA_VIGILADO, que compara contra la cabecera de la
     HOJA y no actúa con la hoja vacía o sin crear: justo cuando un cliente viejo la crearía con el esquema malo.
     🔑 Se firman DOS columnas, y cada una atrapa algo distinto: la 9 una inserción anterior, la 12 una posterior.
     Los rechazos se comprueban por su COLUMNA, no por «error» a secas, o mover la firma seguiría dando verde. */
  describe('Movimientos · la firma que faltaba (cerrojo preventivo)', () => {
    const conId = (cab) => conValores(cab, { Fecha: '2026-09-17', Tipo: 'Traslado', ID: '2026-09-17-MOV-1' });
    const sin = (h) => MAD_MOV_HEADERS.filter((x) => x !== h);
    const insertando = (i, h) => { const c = MAD_MOV_HEADERS.slice(); c.splice(i, 0, h); return c; };

    it('🔴 la app AL DÍA escribe, y la hoja nace', () => {
      const hojas = {};
      const r = gas(hojas).post({ sheetName: 'Maduración Movimientos', headers: MAD_MOV_HEADERS, rows: [conId(MAD_MOV_HEADERS)] });
      expect(r.status).toBe('ok');
      expect(hojas['Maduración Movimientos']).toBeDefined();
    });

    for (const [caso, cab, col, cabEsperada] of [
      ['una columna INSERTADA a media tabla', insertando(3, 'Piscina'), 'columna 9', '«Agua destino»'],
      ['una columna que FALTA a media tabla', sin('Machos'), 'columna 9', '«Agua destino»'],
      ['«Agua destino» renombrada', MAD_MOV_HEADERS.map((h) => (h === 'Agua destino' ? 'Agua' : h)), 'columna 9', '«Agua destino»'],
      ['una inserción DESPUÉS de la 9, que sólo mueve el ID', insertando(10, 'Responsable'), 'columna 12', '«ID»'],
    ]) {
      it('🔴 rechaza ' + caso + ', y la hoja NO nace', () => {
        const hojas = {};
        const g = gas(hojas);
        const r = g.post({ sheetName: 'Maduración Movimientos', headers: cab, rows: [conId(cab)] });
        expect(r.status).toBe('error');
        expect(r.message).toContain('Esquema desactualizado');
        expect(r.message, 'la firma tiene que delatar SU columna, no una cualquiera').toContain(col);
        expect(r.message).toContain(cabEsperada);
        expect(hojas['Maduración Movimientos'], 'se creó la hoja con el esquema malo').toBeUndefined();
        expect(g.candado.soltado).toBe(g.candado.tomado);          // rechazar no deja el candado tomado
      });
    }

    it('el fixture ejerce algo: añadir AL FINAL, después del ID, NO se rechaza', () => {
      const hojas = {}, cab = MAD_MOV_HEADERS.concat(['Extra']);
      expect(gas(hojas).post({ sheetName: 'Maduración Movimientos', headers: cab, rows: [conId(cab)] }).status).toBe('ok');
    });
  });

  it('🔴 PE1.5 · la de día y, horas después, SÓLO la de noche: la misma fila con las dos (el MERGE conserva)', () => {
    const hojas = {};
    const g = gas(hojas);
    const fila = (v) => conValores(MAD_MORT_HEADERS, v);
    const id = '2026-09-16-ALC-RAS';
    expect(g.post({ sheetName: 'Maduración Mortalidad Desove', headers: MAD_MORT_HEADERS,
      rows: [fila({ Fecha: '2026-09-16', 'Área': 'RAS', 'Alcalinidad día': 120, ID: id })] }).status).toBe('ok');
    expect(g.post({ sheetName: 'Maduración Mortalidad Desove', headers: MAD_MORT_HEADERS,
      rows: [fila({ Fecha: '2026-09-16', 'Área': 'RAS', 'Alcalinidad noche': 110, ID: id })] }).status).toBe('ok');
    const hoja = hojas['Maduración Mortalidad Desove'];
    expect(hoja.filas).toHaveLength(2);                            // la cabecera y UNA fila del RAS
    const c = (h) => MAD_MORT_HEADERS.indexOf(h);
    expect([hoja.filas[1][c('Alcalinidad día')], hoja.filas[1][c('Alcalinidad noche')]]).toEqual([120, 110]);
  });

  it('🔴 Tratamientos y Alimentación: si su columna de firma se mueve o se renombra, se rechazan', () => {
    const casos = [
      ['Maduración Tratamientos', MAD_TRAT_HEADERS, 'Productos RAS', 'columna 8'],
      ['Maduración Alimentación', MAD_ALIM_HEADERS, 'Fuente del peso', 'columna 9'],
    ];
    for (const [nombre, cab, columna, esperado] of casos) {
      const roto = cab.map((h) => (h === columna ? h + ' (viejo)' : h));
      const hojas = {};
      const r = gas(hojas).post({ sheetName: nombre, headers: roto, rows: [filaVacia(roto)] });
      expect(r.status, nombre).toBe('error');
      expect(r.message, nombre).toContain(esperado);
      expect(hojas[nombre], nombre).toBeUndefined();
    }
  });

  it('el fixture ejerce algo: las tres, AL DÍA y sin hoja, escriben y la crean con su cabecera vigente', () => {
    for (const [nombre, cab] of [['Maduración Mortalidad Desove', MAD_MORT_HEADERS],
      ['Maduración Tratamientos', MAD_TRAT_HEADERS], ['Maduración Alimentación', MAD_ALIM_HEADERS]]) {
      const hojas = {};
      const fila = conValores(cab, { Fecha: '2026-09-16', ID: 'x1' });
      const r = gas(hojas).post({ sheetName: nombre, headers: cab, rows: [fila] });
      expect(r.status, nombre).toBe('ok');
      expect(hojas[nombre].filas[0], nombre).toEqual(cab);
    }
  });
});

describe('GAS · «Maduración Mortalidad Desove», la hoja nueva (2026-09-15)', () => {
  it('🔴 se permite, nace con sus cabeceras, fusiona por ID y la guarda V3 la vigila', () => {
    const hojas = {};
    const g = gas(hojas);
    /* 2026-09-24 (punto 6) · filas REALISTAS, con código y piscina como las manda la app. Hacía falta: con ellos en
       las columnas 3 y 4, la llave POSICIONAL del camino alternativo —Fecha + columnas 3 y 4, la de «Datos»— es
       (Fecha, Código, Piscina), y dos filas del mismo pool (Desove y Recuperación) se fundirían en una. Sólo el ID
       las separa, y eso es lo que se exige aquí; con filas vacías en esas columnas, MD-M2 sobrevivía. */
    const fila = (v) => conValores(MAD_MORT_HEADERS, Object.assign({ Fecha: '2026-09-15', Lote: 'BP', 'Código genético': 'CG1', 'Piscina Broodstock': '101' }, v));
    const id = '2026-09-15-BP-CG1-DESOVE';
    expect(g.post({ sheetName: 'Maduración Mortalidad Desove', headers: MAD_MORT_HEADERS,
      rows: [fila({ 'Tipo de tanque': 'Desove', 'Hembras que entran': 40, 'Hembras muertas': 3, ID: id })] }).status).toBe('ok');
    const hoja = hojas['Maduración Mortalidad Desove'];
    expect(hoja.filas[0]).toEqual(MAD_MORT_HEADERS);
    expect(g.post({ sheetName: 'Maduración Mortalidad Desove', headers: MAD_MORT_HEADERS, rows: [fila({ Observaciones: 'revisado', ID: id })] }).status).toBe('ok');
    expect(hoja.filas).toHaveLength(2);
    expect([hoja.filas[1][MAD_MORT_HEADERS.indexOf('Hembras muertas')], hoja.filas[1][MAD_MORT_HEADERS.indexOf('Observaciones')]]).toEqual([3, 'revisado']);
    // El mismo pool en los tanques de RECUPERACIÓN es OTRA fila: mismo día, lote, código y piscina, otro ID.
    expect(g.post({ sheetName: 'Maduración Mortalidad Desove', headers: MAD_MORT_HEADERS,
      rows: [fila({ 'Tipo de tanque': 'Recuperación', 'Hembras que entran': 37, 'Hembras muertas': 1, ID: '2026-09-15-BP-CG1-RECUPERACION' })] }).status).toBe('ok');
    expect(hoja.filas.map((r) => r[MAD_MORT_HEADERS.indexOf('ID')])).toEqual(['ID', id, '2026-09-15-BP-CG1-RECUPERACION']);
    const cruzada = MAD_MORT_HEADERS.map((h) => (h === 'Hembras muertas' ? 'Hembras que entran' : h === 'Hembras que entran' ? 'Hembras muertas' : h));
    const r = gas({ 'Maduración Mortalidad Desove': hojaFalsa([MAD_MORT_HEADERS]) }).post({ sheetName: 'Maduración Mortalidad Desove', headers: cruzada, rows: [filaVacia(cruzada)] });
    expect(r.message).toContain('Esquema desactualizado');
  });
});

describe('GAS · «Maduración Alimentación», la hoja nueva (2026-09-15)', () => {
  it('🔴 se permite, nace con sus cabeceras, fusiona por ID (el ID no es la última del ENVÍO corto) y la guarda V3 la vigila', () => {
    const hojas = {};
    const g = gas(hojas);
    const fila = (v) => conValores(MAD_ALIM_HEADERS, v);
    const id = '2026-09-15-S1-T1';
    expect(g.post({ sheetName: 'Maduración Alimentación', headers: MAD_ALIM_HEADERS,
      rows: [fila({ Fecha: '2026-09-15', Sala: 'Sala 1', Tanque: 1, Hembras: 33, Machos: 59, 'Total (kg/día)': 0.763, Tomas: '06:00 Krill 1', ID: id })] }).status).toBe('ok');
    const hoja = hojas['Maduración Alimentación'];
    expect(hoja.filas[0]).toEqual(MAD_ALIM_HEADERS);
    // Reenviar la misma fila corregida REEMPLAZA por ID (lo vacío conserva).
    expect(g.post({ sheetName: 'Maduración Alimentación', headers: MAD_ALIM_HEADERS, rows: [fila({ Fecha: '2026-09-15', Sala: 'Sala 1', Tanque: 1, 'Total (kg/día)': 0.8, ID: id })] }).status).toBe('ok');
    expect(hoja.filas).toHaveLength(2);
    expect([hoja.filas[1][MAD_ALIM_HEADERS.indexOf('Hembras')], hoja.filas[1][MAD_ALIM_HEADERS.indexOf('Total (kg/día)')]]).toEqual([33, 0.8]);
    // El número de tanque se repite entre salas (T1 de la Sala 1 y de la Sala 4): por ID son dos filas; una llave por
    // posición (Fecha, Tanque, Lotes) las fundiría en una.
    expect(g.post({ sheetName: 'Maduración Alimentación', headers: MAD_ALIM_HEADERS, rows: [fila({ Fecha: '2026-09-15', Sala: 'Sala 4', Tanque: 1, Hembras: 50, ID: '2026-09-15-S4-T1' })] }).status).toBe('ok');
    expect(hoja.filas.map((f) => f[MAD_ALIM_HEADERS.indexOf('ID')])).toEqual(['ID', id, '2026-09-15-S4-T1']);
    const cruzada = MAD_ALIM_HEADERS.map((h) => (h === 'Hembras' ? 'Machos' : h === 'Machos' ? 'Hembras' : h));
    const r = gas({ 'Maduración Alimentación': hojaFalsa([MAD_ALIM_HEADERS]) }).post({ sheetName: 'Maduración Alimentación', headers: cruzada, rows: [filaVacia(cruzada)] });
    expect(r.message).toContain('Esquema desactualizado');
  });
});

describe('GAS · «Maduración Tratamientos», la hoja nueva (2026-09-15)', () => {
  const fila = (valores) => conValores(MAD_TRAT_HEADERS, valores);
  it('🔴 se permite, nace con sus cabeceras y reenviar por el mismo ID FUSIONA (no duplica ni borra)', () => {
    const hojas = {};
    const g = gas(hojas);
    const id = '2026-09-15-S4-P-BC.BP';
    const r1 = g.post({ sheetName: 'Maduración Tratamientos', headers: MAD_TRAT_HEADERS,
      rows: [fila({ Fecha: '2026-09-15', Sala: 'Sala 4', Tipo: 'Preventivo', Lotes: 'BC, BP', Productos: 'Bacmil', ID: id })] });
    expect(r1.status).toBe('ok');
    const hoja = hojas['Maduración Tratamientos'];
    expect(hoja.filas[0]).toEqual(MAD_TRAT_HEADERS);
    const r2 = g.post({ sheetName: 'Maduración Tratamientos', headers: MAD_TRAT_HEADERS,
      rows: [fila({ Fecha: '2026-09-15', 'Dosis y observaciones': '2 g/L', ID: id })] });
    expect(r2.status).toBe('ok');
    expect(hoja.filas).toHaveLength(2);
    expect(hoja.filas[1][MAD_TRAT_HEADERS.indexOf('Productos')]).toBe('Bacmil');
    expect(hoja.filas[1][MAD_TRAT_HEADERS.indexOf('Dosis y observaciones')]).toBe('2 g/L');
  });

  it('🔴 la guarda V3 la vigila: columnas cruzadas contra la hoja se rechazan', () => {
    const cruzada = MAD_TRAT_HEADERS.map((h) => (h === 'Productos' ? 'Lotes' : h === 'Lotes' ? 'Productos' : h));
    const hoja = hojaFalsa([MAD_TRAT_HEADERS]);
    const r = gas({ 'Maduración Tratamientos': hoja }).post({ sheetName: 'Maduración Tratamientos', headers: cruzada, rows: [filaVacia(cruzada)] });
    expect(r.status).toBe('error');
    expect(r.message).toContain('Esquema desactualizado');
    expect(hoja.escrituras).toEqual([]);
  });
});

describe('GAS · el MERGE de las tres hojas por «ID», por la ruta de verdad de doPost (V2)', () => {
  /* El caso real que motivó el merge (2026-09-09): el cierre se registra entero y, días
     después, se vuelve a la MISMA fila sólo para anotar el metabisulfito. La ficha se vació
     al guardar, así que el segundo envío va con todo lo demás en blanco. */
  const cierre = (extra) => buildFinRows({ fecha: '2026-09-09', cierres: [Object.assign({ lote: 'AB', motivo: 'Pedido' }, extra)] });
  const celda = (hoja, h) => hoja.filas[1][MAD_FIN_HEADERS.indexOf(h)];

  it('🔴 Fin de Ciclo · completar el metabisulfito NO borra los animales del cierre', () => {
    const hojas = {};
    const g = gas(hojas);
    expect(g.post({ sheetName: 'Maduración Fin de Ciclo', headers: MAD_FIN_HEADERS,
      rows: cierre({ tipo: 'Total', machos: '120', hembras: '340', observaciones: 'Salieron por la mañana' }) }).status).toBe('ok');
    expect(g.post({ sheetName: 'Maduración Fin de Ciclo', headers: MAD_FIN_HEADERS,
      rows: cierre({ metabisulfito: '8.5', fechaMetabisulfito: '2026-09-12' }) }).status).toBe('ok');
    const hoja = hojas['Maduración Fin de Ciclo'];
    expect(hoja.filas).toHaveLength(2);                               // cabecera + UNA fila: actualiza, no duplica
    expect(celda(hoja, 'Machos')).toBe(120);
    expect(celda(hoja, 'Hembras')).toBe(340);
    expect(celda(hoja, 'Tipo')).toBe('Total');
    expect(celda(hoja, 'Observaciones')).toBe('Salieron por la mañana');
    expect(celda(hoja, 'Metabisulfito (kg)')).toBe(8.5);
    expect(celda(hoja, 'Fecha aplicación')).toBe('2026-09-12');
  });

  it('Ingreso · corregir un solo dato no vacía los conteos', () => {
    const ingreso = (comp) => buildIngresoRows({ fecha: '2026-09-13', lote: 'BP',
      composiciones: [Object.assign({ codigoGenetico: 'CG1', reparto: [{ sala: 'Sala 4', tanque: '1', machos: '', hembras: '' }] }, comp)] });
    const hojas = {};
    const g = gas(hojas);
    g.post({ sheetName: 'Maduración Ingreso', headers: MAD_INGRESO_HEADERS,
      rows: ingreso({ reparto: [{ sala: 'Sala 4', tanque: '1', machos: '180', hembras: '235', agua: 'RAS' }] }) });
    g.post({ sheetName: 'Maduración Ingreso', headers: MAD_INGRESO_HEADERS, rows: ingreso({ pesoMachos: '56' }) });
    const fila = hojas['Maduración Ingreso'].filas[1];
    expect(hojas['Maduración Ingreso'].filas).toHaveLength(2);
    expect(fila[MAD_INGRESO_HEADERS.indexOf('Machos')]).toBe(180);
    expect(fila[MAD_INGRESO_HEADERS.indexOf('Hembras')]).toBe(235);
    expect(fila[MAD_INGRESO_HEADERS.indexOf('Peso promedio machos (g)')]).toBe(56);
  });

  it('🔑 el fixture distingue: el AsT, por la MISMA función pero sin merge, SÍ reemplaza la fila', () => {
    /* Sin este contraste, las dos de arriba podrían pasar por un motivo equivocado (que el
       fake nunca borre nada). AsT y Traslado mandan el registro COMPLETO y deben REEMPLAZAR. */
    const cab = ['Fecha', 'Observaciones', 'ID'];
    const hojas = { 'Registro_Supervisión': hojaFalsa([cab]) };
    const g = gas(hojas);
    g.post({ sheetName: 'Registro_Supervisión', headers: cab, rows: [['2026-09-13', 'algo', 'a1']] });
    g.post({ sheetName: 'Registro_Supervisión', headers: cab, rows: [['2026-09-13', '', 'a1']] });
    expect(hojas['Registro_Supervisión'].filas).toHaveLength(2);
    expect(hojas['Registro_Supervisión'].filas[1][1]).toBe('');
  });
});

describe('GAS + libro · un SEGUNDO ingreso al mismo tanque, otro día, SUMA (D1, 2026-09-13)', () => {
  /* 🔴 EL DEFECTO. El ID de Ingreso no llevaba la fecha: `BP-OLF5.F2-S4-t1`. Un segundo ingreso
     del mismo lote y código genético al MISMO tanque, días después, caía en la misma fila, y el
     merge del GAS SUSTITUÍA sus conteos. El libro mayor —que suma las filas de Ingreso— perdía
     los animales del primero sin un solo síntoma.
     Se prueba por la ruta completa: el constructor real de filas → doPost → la hoja → el libro. */
  const ingreso = (fecha, machos, hembras) => buildIngresoRows({ fecha, lote: 'BP',
    composiciones: [{ codigoGenetico: 'OLF5.F2', piscina: '558', reparto: [{ sala: 'Sala 4', tanque: '1', machos, hembras, agua: 'RAS' }] }] });
  const comoObjetos = (hoja) => hoja.filas.slice(1).map((f) => Object.fromEntries(hoja.filas[0].map((h, i) => [h, f[i]])));

  it('🔴 la hoja guarda LOS DOS ingresos y el libro cuenta los animales de ambos', async () => {
    const { construirLibro } = await import('./mad-libro.js');
    const hojas = {};
    const g = gas(hojas);
    expect(g.post({ sheetName: 'Maduración Ingreso', headers: MAD_INGRESO_HEADERS, rows: ingreso('2026-08-29', '180', '235') }).status).toBe('ok');
    expect(g.post({ sheetName: 'Maduración Ingreso', headers: MAD_INGRESO_HEADERS, rows: ingreso('2026-09-13', '50', '60') }).status).toBe('ok');
    const hoja = hojas['Maduración Ingreso'];
    expect(hoja.filas).toHaveLength(3);                                  // cabecera + DOS ingresos
    const libro = construirLibro({ ingresos: comoObjetos(hoja), tanques: [] }, { hoy: '2026-09-13' });
    const T = libro.tanques.get('Sala 4|1');
    expect(T.machos).toBe(230);
    expect(T.hembras).toBe(295);
  });

  it('pero reenviar el MISMO ingreso el mismo día sigue actualizando, no duplica', () => {
    const hojas = {};
    const g = gas(hojas);
    g.post({ sheetName: 'Maduración Ingreso', headers: MAD_INGRESO_HEADERS, rows: ingreso('2026-09-13', '50', '60') });
    g.post({ sheetName: 'Maduración Ingreso', headers: MAD_INGRESO_HEADERS, rows: ingreso('2026-09-13', '55', '60') });
    expect(hojas['Maduración Ingreso'].filas).toHaveLength(2);
    expect(hojas['Maduración Ingreso'].filas[1][MAD_INGRESO_HEADERS.indexOf('Machos')]).toBe(55);
  });
});

describe('GAS · la llave de Desoves se guarda como TEXTO (D2, 2026-09-13)', () => {
  /* 🔴 EL RIESGO. «Maduración Lotes» (Desoves) se escribe por llave POSICIONAL [0,1,2] = Fecha,
     Lote y Código genético. Google Sheets convierte lo que parece un número o una fecha: un código
     «0766» se guarda como 766 y «3-5» como una fecha. Al volver a la fila —para completar N2 o N5,
     que es el uso normal— la llave leída ya no casa con la enviada y el GAS AÑADE una fila nueva:
     el desove queda partido en dos. Se prueba con una hoja que imita esa conversión.
     El arreglo fuerza el formato «@» en esas dos columnas antes de escribir, como ya se hace con
     el Trovan ID del registro reproductivo. */
  const desove = (cg, extra) => buildDesoveRows({ fecha: '2026-09-07',
    desoves: [Object.assign({ lote: 'BP', codigoGenetico: cg, piscina: '558', desoves: '64', huevos: '14440' }, extra)] });

  for (const [cg, porque] of [['0766', 'con un cero delante'], ['3-5', 'que parece una fecha']]) {
    it(`🔴 completar N2 días después sobre un código ${porque} ACTUALIZA la fila, no la duplica`, () => {
      const hoja = hojaFalsa([MAD_DESOVE_HEADERS], { comoSheets: true });
      const g = gas({ 'Maduración Lotes': hoja });
      expect(g.post({ sheetName: 'Maduración Lotes', headers: MAD_DESOVE_HEADERS, rows: desove(cg) }).status).toBe('ok');
      expect(g.post({ sheetName: 'Maduración Lotes', headers: MAD_DESOVE_HEADERS, rows: desove(cg, { fechaN2: '2026-09-08', n2: '9000' }) }).status).toBe('ok');
      expect(hoja.filas).toHaveLength(2);                                  // cabecera + UNA fila
      expect(hoja.filas[1][MAD_DESOVE_HEADERS.indexOf('Código genético')]).toBe(cg);
      expect(hoja.filas[1][MAD_DESOVE_HEADERS.indexOf('N2')]).toBe(9000000);
      expect(hoja.filas[1][MAD_DESOVE_HEADERS.indexOf('Desoves')]).toBe(64);   // y el merge conservó lo primero
    });
  }

  it('el fixture ejerce algo: la hoja imitada SÍ pierde el cero de una celda sin formato de texto', () => {
    const hoja = hojaFalsa([['A']], { comoSheets: true });
    hoja.getRange(2, 1, 1, 1).setValues([['0766']]);
    expect(hoja.filas[1][0]).toBe(766);
  });

  /* ⚠ 2026-09-17 (R2) · aquí se probaba con Tanques y decía «sólo la de Desoves tiene código en la llave». Dejó de
     ser verdad cuando la Hora del parte entró en la llave de Tanques: ahora esa columna TAMBIÉN va como texto (lo
     prueba el bloque de R2). Lo que esta prueba vigila —que el texto de Desoves no se aplique a cualquier hoja— se
     mira con Sala, que sigue sin nada que proteger. */
  it('una hoja sin texto en la llave no recibe ese formato (Sala)', () => {
    const hoja = hojaFalsa([SALA], { comoSheets: true });
    const g = gas({ 'Maduración Sala': hoja });
    g.post({ sheetName: 'Maduración Sala', headers: SALA, rows: [conValores(SALA, { Fecha: '2026-09-13', Sala: 'Sala 4', Estado: 'Producción' })] });
    expect(hoja.texto).toEqual([]);
  });

  it('si la hoja se queda corta, se amplía antes de formatear: el formato cubre lo que se escribe', () => {
    const hoja = hojaFalsa([MAD_DESOVE_HEADERS], { comoSheets: true, maxRows: 2 });
    const g = gas({ 'Maduración Lotes': hoja });
    const filas = buildDesoveRows({ fecha: '2026-09-07', desoves: ['0761', '0762', '0763'].map((cg) => ({ lote: 'BP', codigoGenetico: cg, desoves: '1' })) });
    expect(g.post({ sheetName: 'Maduración Lotes', headers: MAD_DESOVE_HEADERS, rows: filas }).status).toBe('ok');
    expect(hoja.filas.slice(1).map((f) => f[MAD_DESOVE_HEADERS.indexOf('Código genético')])).toEqual(['0761', '0762', '0763']);
  });
});

describe('GAS · R1 · Broodstock va por SU llave (Fecha de corte · Piscina) y la carga REEMPLAZA la semana', () => {
  /* 🔴 R1 (2026-09-17, noche). La hoja estaba en ALLOWED y en la firma, pero NINGUNA rama de doPost la
     enrutaba: caía al upsert de «Datos Larvicultura», con su llave Fecha · columna 3 · columna 4 —aquí Fecha de
     corte · Área · Fecha siembra— y su tope de 30 filas. La prueba de la firma no lo veía porque sólo miraba
     `status: ok`. Éstas miran la HOJA: qué filas quedan y con qué valores. */
  const HOJA_BS = 'Maduración Broodstock';
  const carga = (fechaCorte, piscinas) => buildBroodstockRows({ fechaCorte, piscinas });
  const psc = (piscina, extra) => Object.assign({ piscina, area: '0.30', fechaSiembra: '2026-03-20', cantidad: '2900',
    pesoSiembra: '21', fase: 'Pre-reproductor', peso: '45', fechaPeso: '2026-04-19', pesoPrevio: '38', sobrevivencia: '86',
    codigo: 'XPR6.F6', observacion: 'LÍNEA DE PRUEBA' }, extra);
  const col = (h) => BS_HEADERS.indexOf(h);
  const subir = (g, rows, extra) => g.post(Object.assign({ sheetName: HOJA_BS, headers: BS_HEADERS, rows }, extra));
  const deLaPiscina = (hoja, p) => hoja.filas.slice(1).filter((f) => String(f[col('Piscina')]) === p);

  it('🔴 dos piscinas de la MISMA área sembradas el MISMO día son dos filas (con la llave de «Datos» se fundían)', () => {
    const hoja = hojaFalsa([BS_HEADERS]);
    const g = gas({ [HOJA_BS]: hoja });
    expect(subir(g, carga('2026-04-19', [psc('815'), psc('817')])).status).toBe('ok');
    expect(hoja.filas.slice(1).map((f) => f[col('Piscina')])).toEqual(['815', '817']);
  });

  it('🔴 re-subir la MISMA semana REEMPLAZA la fila: lo corregido entra y lo que ahora va vacío queda vacío', () => {
    const hoja = hojaFalsa([BS_HEADERS]);
    const g = gas({ [HOJA_BS]: hoja });
    subir(g, carga('2026-04-19', [psc('815')]));
    expect(subir(g, carga('2026-04-19', [psc('815', { peso: '47', observacion: '' })])).status).toBe('ok');
    const filas = deLaPiscina(hoja, '815');
    expect(filas).toHaveLength(1);
    expect(filas[0][col('Peso actual (g)')]).toBe(47);
    expect(filas[0][col('Observación')]).toBe('');            // un MERGE habría conservado «LÍNEA DE PRUEBA»
  });

  it('🔴 re-subir UNA piscina de la semana no toca las demás: la llave es la pareja, no sólo la fecha', () => {
    const hoja = hojaFalsa([BS_HEADERS]);
    const g = gas({ [HOJA_BS]: hoja });
    subir(g, carga('2026-04-19', [psc('815'), psc('817', { area: '0.33' })]));
    subir(g, carga('2026-04-19', [psc('815', { peso: '47' })]));
    expect(deLaPiscina(hoja, '817')).toHaveLength(1);
    expect(deLaPiscina(hoja, '815')).toHaveLength(1);
  });

  it('🔴 la llave la pone el SERVIDOR: un keyCols del cliente que sólo mire la fecha no borra la piscina de al lado', () => {
    const hoja = hojaFalsa([BS_HEADERS]);
    const g = gas({ [HOJA_BS]: hoja });
    subir(g, carga('2026-04-19', [psc('815'), psc('817')]));
    subir(g, carga('2026-04-19', [psc('815', { peso: '47' })]), { replaceKey: true, keyCols: [0] });
    expect(deLaPiscina(hoja, '817')).toHaveLength(1);
  });

  it('otra fecha de corte es otra fila: la serie semanal SON las filas', () => {
    const hoja = hojaFalsa([BS_HEADERS]);
    const g = gas({ [HOJA_BS]: hoja });
    subir(g, carga('2026-04-12', [psc('815', { peso: '38', fechaPeso: '2026-04-12' })]));
    subir(g, carga('2026-04-19', [psc('815')]));
    expect(deLaPiscina(hoja, '815').map((f) => f[col('Fecha de corte')])).toEqual(['2026-04-12', '2026-04-19']);
  });

  it('🔴 una fecha de corte que Sheets ya guardó como FECHA sigue casando al re-subir', () => {
    const hojas = {};
    const g = gas(hojas);
    hojas[HOJA_BS] = hojaFalsa([BS_HEADERS, conValores(BS_HEADERS, { 'Fecha de corte': g.fecha(19), Piscina: '815', 'Peso actual (g)': 45 })]);
    expect(subir(g, carga('2026-09-19', [psc('815', { peso: '50', fechaPeso: '2026-09-19' })])).status).toBe('ok');
    const filas = deLaPiscina(hojas[HOJA_BS], '815');
    expect(filas).toHaveLength(1);
    expect(filas[0][col('Peso actual (g)')]).toBe(50);
  });

  it('🔴 una carga de más de 30 piscinas entra: su tope es el de Maduración, no el de «Datos»', () => {
    const hoja = hojaFalsa([BS_HEADERS]);
    const g = gas({ [HOJA_BS]: hoja });
    const r = subir(g, carga('2026-04-19', Array.from({ length: 31 }, (_, i) => psc(String(600 + i)))));
    expect(r.status, r.message).toBe('ok');
    expect(hoja.filas).toHaveLength(32);
  });

  it('🔴 la Piscina se guarda como TEXTO: «0553» no pierde el cero y re-subirla corrige su fila en vez de duplicarla', () => {
    const hoja = hojaFalsa([BS_HEADERS], { comoSheets: true });
    const g = gas({ [HOJA_BS]: hoja });
    subir(g, carga('2026-04-19', [psc('0553')]));
    subir(g, carga('2026-04-19', [psc('0553', { peso: '47' })]));
    const filas = deLaPiscina(hoja, '0553');
    expect(filas).toHaveLength(1);
    expect(filas[0][col('Peso actual (g)')]).toBe(47);
  });

  it('si la hoja se queda corta, se amplía antes de formatear: el texto cubre todo lo que se escribe', () => {
    const hoja = hojaFalsa([BS_HEADERS], { comoSheets: true, maxRows: 2 });
    const g = gas({ [HOJA_BS]: hoja });
    expect(subir(g, carga('2026-04-19', [psc('0553'), psc('0554'), psc('0555')])).status).toBe('ok');
    expect(hoja.filas.slice(1).map((f) => f[col('Piscina')])).toEqual(['0553', '0554', '0555']);
  });
});

describe('GAS · R2 · la HORA del parte de Tanques va en la llave, así que se guarda como TEXTO', () => {
  /* 🔴 R2 (2026-09-17, noche). Desde el parte de mortalidad la llave de Tanques es (Fecha, Sala, Tanque, Hora,
     Parte). Sheets guarda «08:30» como una HORA si la celda no es texto; madRowKey la lee entonces como una fecha
     de 1899 y ya no casa con la «08:30» que llega: cada reenvío del mismo parte AÑADÍA una fila y el libro restaba
     esa mortalidad dos veces. Se prueba con la hoja que imita la conversión. */
  const TQ = 'Maduración Tanques';
  const parte = (n, hora, extra) => conValores(TANQUES, Object.assign({ Fecha: '2026-09-17', Sala: 'Sala 5', Tanque: 7,
    'Machos muertos': 3, Hora: hora, Parte: n }, extra));
  const enviar = (g, filas, cab = TANQUES) => g.post({ sheetName: TQ, headers: cab, rows: filas });
  const c = (h) => TANQUES.indexOf(h);

  it('el fixture ejerce algo: la hoja imitada SÍ convierte «08:30» en una hora si la celda no es texto', () => {
    const hoja = hojaFalsa([['A']], { comoSheets: true });
    hoja.getRange(2, 1, 1, 1).setValues([['08:30']]);
    expect(hoja.filas[1][0]).toBeInstanceOf(Date);
  });

  it('🔴 reenviar el MISMO parte corrige su fila en vez de añadir otra', () => {
    const hoja = hojaFalsa([TANQUES], { comoSheets: true });
    const g = gas({ [TQ]: hoja });
    expect(enviar(g, [parte(1, '08:30')]).status).toBe('ok');
    expect(enviar(g, [parte(1, '08:30', { 'Machos muertos': 4 })]).status).toBe('ok');
    expect(hoja.filas, 'el reenvío duplicó el parte').toHaveLength(2);
    expect(hoja.filas[1][c('Hora')]).toBe('08:30');
    expect(hoja.filas[1][c('Machos muertos')]).toBe(4);
  });

  it('🔴 dos partes del mismo tanque y día son DOS filas: el día es la suma de sus rondas', () => {
    const hoja = hojaFalsa([TANQUES], { comoSheets: true });
    const g = gas({ [TQ]: hoja });
    enviar(g, [parte(1, '08:30')]);
    enviar(g, [parte(2, '11:00', { 'Machos muertos': 1 })]);
    expect(hoja.filas.slice(1).map((f) => [f[c('Parte')], f[c('Hora')], f[c('Machos muertos')]]))
      .toEqual([[1, '08:30', 3], [2, '11:00', 1]]);
  });

  /* 🔑 Las dos siguientes fijan POR QUÉ la llave lleva Hora Y Parte, y no sólo una de las dos: el número de parte lo
     cuenta cada dispositivo por su cuenta, así que dos teléfonos en la misma sala pueden sacar los dos su «parte 1». */
  it('🔴 dos dispositivos con su «parte 1» a distinta hora son dos filas (sin la Hora en la llave se fundirían)', () => {
    const hoja = hojaFalsa([TANQUES], { comoSheets: true });
    const g = gas({ [TQ]: hoja });
    enviar(g, [parte(1, '08:30')]);
    enviar(g, [parte(1, '09:10', { 'Machos muertos': 2 })]);
    expect(hoja.filas.slice(1).map((f) => [f[c('Hora')], f[c('Machos muertos')]])).toEqual([['08:30', 3], ['09:10', 2]]);
  });

  it('🔴 dos rondas en el MISMO minuto siguen siendo dos filas (sin el Parte en la llave se fundirían)', () => {
    const hoja = hojaFalsa([TANQUES], { comoSheets: true });
    const g = gas({ [TQ]: hoja });
    enviar(g, [parte(1, '08:30')]);
    enviar(g, [parte(2, '08:30', { 'Machos muertos': 1 })]);
    expect(hoja.filas.slice(1).map((f) => [f[c('Parte')], f[c('Machos muertos')]])).toEqual([[1, 3], [2, 1]]);
  });

  /* P12 (2026-09-20) · aquí ponía «la 17» y el 17 estaba TECLEADO. Al retirar las tres columnas
     vacías, la Hora pasó a la 14 y el GAS seguía formateando la 17: la hora se guardaba como fecha
     y cada reenvío añadía una fila. Esta prueba lo vio, pero habría pasado igual de no ser por sus
     hermanas — así que ahora la columna se DERIVA de la cabecera del motor, como el resto del
     archivo, y el número deja de poder quedarse viejo. */
  it('el texto va SÓLO en la columna de la Hora, no en el resto de la hoja', () => {
    const hoja = hojaFalsa([TANQUES], { comoSheets: true });
    const g = gas({ [TQ]: hoja });
    enviar(g, [parte(1, '08:30')]);
    const colHora = c('Hora') + 1;               // el GAS cuenta columnas desde 1
    expect(colHora, 'la cabecera del motor ya no trae «Hora»').toBeGreaterThan(0);
    expect(hoja.texto.length).toBeGreaterThan(0);
    expect(hoja.texto.every(([, col, , nC]) => col === colHora && nC === 1),
      'se formateó como texto una columna que no es la de la Hora').toBe(true);
  });

  it('si la hoja se queda corta, se amplía antes de formatear: todas las horas llegan como texto', () => {
    const hoja = hojaFalsa([TANQUES], { comoSheets: true, maxRows: 2 });
    const g = gas({ [TQ]: hoja });
    expect(enviar(g, [parte(1, '08:30'), parte(1, '08:30', { Tanque: 8 }), parte(1, '08:30', { Tanque: 9 })]).status).toBe('ok');
    expect(hoja.filas.slice(1).map((f) => f[c('Hora')])).toEqual(['08:30', '08:30', '08:30']);
  });

  /* P12 (2026-09-20) · esto decía 16 columnas, y con el esquema nuevo dejó de ejercer nada: la guarda
     compara contra la columna de la «Hora», que bajó de la 17 a la 14, y 16 ya no es «estrecha».
     Se vio porque la mutación TQ-M3 —quitar la guarda de ancho— SOBREVIVIÓ al correr el banco. La
     regla no era redundante: sigue protegiendo un getRange que reventaría en una hoja más corta que
     la Hora. Lo que se quedó viejo era el umbral del fixture, así que se baja al que hoy distingue:
     una hoja SIN «Hora» ni «Parte» son ahora 13 columnas. */
  it('🔴 un cliente ANTERIOR (13 columnas, sin Hora ni Parte) sigue escribiendo en una hoja de 13 sin reventar', () => {
    const VIEJA = TANQUES.slice(0, 13);
    const hoja = hojaFalsa([VIEJA], { comoSheets: true, maxCols: 13 });
    const g = gas({ [TQ]: hoja });
    const r = enviar(g, [conValores(VIEJA, { Fecha: '2026-09-17', Sala: 'Sala 5', Tanque: 7, 'Machos muertos': 2 })], VIEJA);
    expect(r.status, r.message).toBe('ok');
    expect(hoja.filas).toHaveLength(2);
  });
});

/* ── Calidad de Agua · la columna nueva «Sulfato» (2026-09-13) ──────────────
   La ficha de Algas manda desde hoy 48 columnas a una hoja que en producción tiene 47 (medido:
   2081 filas, terminan en «Sesión · Lote»). Lo que tiene que pasar, y sólo se ve ejecutando el
   `doPost` real: el GAS AÑADE «Sulfato» como columna 48 (`ensureHeaders`), escribe cada valor
   bajo su cabecera y NO mueve nada de lo ya escrito. Y un cliente que aún mande 47 sigue
   escribiendo bien sobre la hoja ya ensanchada. Las cabeceras salen del motor, no se teclean. */
function cabecerasCalidad() {
  const trozo = (a, z) => { const i = engineSrc.indexOf(a); return engineSrc.slice(i, engineSrc.indexOf(z, i) + z.length); };
  const ctx = {};
  createContext(ctx);
  new Script(trozo('const CAL_PARAMS = {', '\n};') + '\n' + trozo('const CAL_PARAM_ORDER = [', '];')
    + '\n' + trozo('const CAL_SHEET_HEADERS = (function(){', '})();') + '\n;globalThis.__h = CAL_SHEET_HEADERS;').runInContext(ctx);
  return ctx.__h;
}

describe('GAS · Calidad de Agua recibe la columna nueva «Sulfato» sin desalinear nada', () => {
  const CAL = cabecerasCalidad();
  const CAL_47 = CAL.slice(0, CAL.indexOf('Sulfato'));
  /* El motor de ENTONCES (2026-09-13) mandaba 48: hasta «Sulfato». Desde el 2026-10-01 manda 49 (+ «Sulfuros»): ese
     paso lo prueba el bloque siguiente. */
  const CAL_48 = CAL.slice(0, CAL.indexOf('Sulfato') + 1);
  const KEYS = [0, 2, 4, 5, CAL.indexOf('Sesión')];
  const filaCal = (cab, v) => cab.map((h) => (h in v ? v[h] : ''));

  it('el fixture ejerce algo: el motor de Sulfato mandaba 48 y la hoja de producción tenía 47', () => {
    expect(CAL_48).toHaveLength(48);
    expect(CAL_47).toHaveLength(47);
    expect(CAL_47[46]).toBe('Lote');
  });

  it('🔴 un envío de 48 añade «Sulfato» como columna 48 y cada dato cae bajo su cabecera', () => {
    const vieja = filaCal(CAL_47, { 'Fecha muestreo': '2026-09-01', Departamento: 'Algas', Formato: 'Algas',
      'Cloro libre (mg/L)': 0.3, Sesión: 's-vieja', Lote: 'L1' });
    const hoja = hojaFalsa([CAL_47.slice(), vieja.slice()]);
    const g = gas({ 'Calidad de Agua': hoja });
    const r = g.post({ sheetName: 'Calidad de Agua', headers: CAL_48, replaceKey: true, keyCols: KEYS,
      rows: [filaCal(CAL_48, { 'Fecha muestreo': '2026-09-13', Departamento: 'Algas', Formato: 'Algas',
        Muestras: 'Agua Ultrafiltrada', pH: 7.9, Magnesio: 1300, Sesión: 's-nueva', Lote: 'L7', Sulfato: 2400 })] });
    expect(r.status).toBe('ok');
    expect(hoja.filas[0]).toHaveLength(48);
    expect(hoja.filas[0][47]).toBe('Sulfato');
    expect(hoja.filas[0].slice(0, 47)).toEqual(CAL_47);              // la cabecera vieja, intacta
    expect(hoja.filas[1]).toEqual(vieja);                             // la fila vieja, intacta
    const nueva = hoja.filas[2];
    expect(nueva[CAL_48.indexOf('Sulfato')]).toBe(2400);
    expect(nueva[CAL_48.indexOf('Lote')]).toBe('L7');
    expect(nueva[CAL_48.indexOf('Sesión')]).toBe('s-nueva');
    expect(nueva[CAL_48.indexOf('pH')]).toBe(7.9);
  });

  it('un cliente que aún manda 47 columnas sigue escribiendo bien sobre la hoja ya ensanchada', () => {
    const hoja = hojaFalsa([CAL.slice()]);
    const g = gas({ 'Calidad de Agua': hoja });
    const r = g.post({ sheetName: 'Calidad de Agua', headers: CAL_47, replaceKey: true, keyCols: KEYS,
      rows: [filaCal(CAL_47, { 'Fecha muestreo': '2026-09-13', Formato: 'Maduración · Agua', Sesión: 's2', Lote: 'L2' })] });
    expect(r.status).toBe('ok');
    expect(hoja.filas[0]).toEqual(CAL);                               // no encoge ni reescribe la cabecera
    expect(hoja.filas[1][CAL.indexOf('Lote')]).toBe('L2');
    expect(hoja.filas[1][CAL.indexOf('Sulfato')] ?? '').toBe('');
  });

  it('re-enviar la MISMA sesión con Sulfato la reemplaza, no la duplica', () => {
    const hoja = hojaFalsa([CAL.slice()]);
    const g = gas({ 'Calidad de Agua': hoja });
    const envio = (s) => g.post({ sheetName: 'Calidad de Agua', headers: CAL, replaceKey: true, keyCols: KEYS,
      rows: [filaCal(CAL, { 'Fecha muestreo': '2026-09-13', Departamento: 'Algas', Formato: 'Algas', Sesión: 's3', Sulfato: s })] });
    expect(envio(100).status).toBe('ok');
    expect(envio(250).status).toBe('ok');
    expect(hoja.filas).toHaveLength(2);
    expect(hoja.filas[1][CAL.indexOf('Sulfato')]).toBe(250);
  });
});

/* 2026-10-01 (usuario) · «Sulfuros», col. 49: la hoja de producción tiene 48 (medida ese día, la última «Sulfato») y el
   motor manda 49. El GAS no cambia: `ensureHeaders` añade la cabecera y cada dato cae bajo la suya; lo escrito no se mueve;
   y una copia de la app SIN actualizar, que sigue mandando 48, escribe bien sobre la hoja ya ensanchada. */
describe('GAS · Calidad de Agua recibe la columna nueva «Sulfuros» (col. 49) sin desalinear nada', () => {
  const CAL = cabecerasCalidad();
  const CAL_48 = CAL.slice(0, CAL.indexOf('Sulfuros'));
  const KEYS = [0, 2, 4, 5, CAL.indexOf('Sesión')];
  const filaCal = (cab, v) => cab.map((h) => (h in v ? v[h] : ''));

  it('el fixture ejerce algo: el motor manda 49 y la hoja de producción tiene 48, la última «Sulfato»', () => {
    expect(CAL).toHaveLength(49);
    expect(CAL[48]).toBe('Sulfuros');
    expect(CAL_48).toHaveLength(48);
    expect(CAL_48[47]).toBe('Sulfato');
  });

  it('🔴 un envío de 49 añade «Sulfuros» como columna 49 y cada dato cae bajo su cabecera', () => {
    const vieja = filaCal(CAL_48, { 'Fecha muestreo': '2026-09-20', Departamento: 'Algas', Formato: 'Algas',
      Sesión: 's-vieja', Lote: 'L1', Sulfato: 2300 });
    const hoja = hojaFalsa([CAL_48.slice(), vieja.slice()]);
    const g = gas({ 'Calidad de Agua': hoja });
    const r = g.post({ sheetName: 'Calidad de Agua', headers: CAL, replaceKey: true, keyCols: KEYS,
      rows: [filaCal(CAL, { 'Fecha muestreo': '2026-10-01', Departamento: 'Larvicultura', Formato: 'Larvicultura',
        pH: 8.1, Sesión: 's-nueva', Lote: 'L9', Sulfato: 1200, Sulfuros: 0.05 })] });
    expect(r.status).toBe('ok');
    expect(hoja.filas[0]).toHaveLength(49);
    expect(hoja.filas[0][48]).toBe('Sulfuros');
    expect(hoja.filas[0].slice(0, 48)).toEqual(CAL_48);              // la cabecera vieja, intacta
    expect(hoja.filas[1]).toEqual(vieja);                             // la fila vieja, intacta (su Sulfato incluido)
    const nueva = hoja.filas[2];
    expect([nueva[CAL.indexOf('Sulfato')], nueva[CAL.indexOf('Sulfuros')]]).toEqual([1200, 0.05]);
    expect([nueva[CAL.indexOf('Sesión')], nueva[CAL.indexOf('Lote')], nueva[CAL.indexOf('pH')]]).toEqual(['s-nueva', 'L9', 8.1]);
  });

  it('una copia SIN actualizar (48 columnas) sigue escribiendo bien sobre la hoja ya ensanchada', () => {
    const hoja = hojaFalsa([CAL.slice()]);
    const g = gas({ 'Calidad de Agua': hoja });
    const r = g.post({ sheetName: 'Calidad de Agua', headers: CAL_48, replaceKey: true, keyCols: KEYS,
      rows: [filaCal(CAL_48, { 'Fecha muestreo': '2026-10-01', Formato: 'Maduración · Agua', Sesión: 's2', Lote: 'L2', Sulfato: 2600 })] });
    expect(r.status).toBe('ok');
    expect(hoja.filas[0]).toEqual(CAL);                               // no encoge ni reescribe la cabecera
    expect(hoja.filas[1][CAL.indexOf('Sulfato')]).toBe(2600);
    expect(hoja.filas[1][CAL.indexOf('Sulfuros')] ?? '').toBe('');
  });
});

/* ── Maduración Ingreso · «Crecimiento» y «Libras» (2026-09-13): la hoja en uso NO se corrompe ──
   Las cabeceras de producción, copiadas TAL CUAL de la hoja medida ese día (6 filas, 17
   columnas): son el pasado a propósito. El cliente nuevo manda 18 con Densidad, Agua e ID
   corridos un sitio. Con el GAS nuevo, mientras la hoja no se migre, la guarda RECHAZA sin
   escribir; tras la migración manual (README) escribe cada dato en su columna. */
const INGRESO_PRODUCCION_0913 = ['Fecha', 'Lote', 'Código genético', 'Piscina Broodstock', 'Camaronera origen',
  'Grupo', 'Sala', 'Tanque', 'Machos', 'Hembras', 'Peso promedio machos (g)', 'Peso promedio hembras (g)',
  'Supervivencia piscina (%)', 'Camarones por m2', 'Densidad de siembra', 'Agua', 'ID'];

describe('GAS · Maduración Ingreso con Crecimiento y Libras: la hoja en uso no se desalinea', () => {
  const nuevoIngreso = () => buildIngresoRows({ fecha: '2026-09-13', lote: 'BP', composiciones: [{
    codigoGenetico: 'OLF5.F2', crecimientoSemanal: '1.8', librasHectarea: '2450', densidad: '214000',
    reparto: [{ sala: 'Sala 4', tanque: '1', machos: '10', hembras: '12', agua: 'Agua de playa' }] }] });
  const filaVieja = INGRESO_PRODUCCION_0913.map((h) => ({ Fecha: '2026-08-29', Lote: 'BP', 'Camarones por m2': 21.4,
    'Densidad de siembra': 214000, Agua: 'Agua de playa', ID: 'BP-OLF5.F2-S4-t1' })[h] ?? '');

  it('el fixture ejerce algo: el cliente manda más columnas (18; 19 desde la guía del 2026-10-02; 20 desde la piscina de origen del 2026-12-08) y la hoja de producción tiene 17', () => {
    expect(MAD_INGRESO_HEADERS).toHaveLength(20);
    expect(INGRESO_PRODUCCION_0913).toHaveLength(17);
  });

  it('🔴 con la hoja SIN migrar, el envío nuevo se RECHAZA y no se escribe nada', () => {
    const hoja = hojaFalsa([INGRESO_PRODUCCION_0913.slice(), filaVieja.slice()]);
    const antes = JSON.stringify(hoja.filas);
    const g = gas({ 'Maduración Ingreso': hoja });
    const r = g.post({ sheetName: 'Maduración Ingreso', headers: MAD_INGRESO_HEADERS, rows: nuevoIngreso() });
    expect(r.status).toBe('error');
    expect(r.message).toContain('Esquema desactualizado');
    expect(r.message).toContain('columna 14');
    expect(r.message).toContain('Camarones por m2');
    expect(JSON.stringify(hoja.filas)).toBe(antes);
  });

  it('🔴 con la hoja MIGRADA (columna insertada y cabeceras renombradas) cada dato cae en su columna', () => {
    // La migración manual: se inserta una columna tras la 14, se renombran la 14 y la 15 y se
    // vacían los «Camarones por m2» viejos, que pertenecen al campo que se borró.
    const cab = MAD_INGRESO_HEADERS.slice();
    const vieja = cab.map((h) => ({ Fecha: '2026-08-29', Lote: 'BP', 'Densidad de siembra': 214000, Agua: 'Agua de playa', ID: 'BP-OLF5.F2-S4-t1' })[h] ?? '');
    const hoja = hojaFalsa([cab, vieja.slice()]);
    const g = gas({ 'Maduración Ingreso': hoja });
    const r = g.post({ sheetName: 'Maduración Ingreso', headers: MAD_INGRESO_HEADERS, rows: nuevoIngreso() });
    expect(r.status).toBe('ok');
    expect(hoja.filas[1]).toEqual(vieja);                                  // la fila vieja, intacta
    const nueva = hoja.filas[2];
    expect(nueva[cab.indexOf('Crecimiento semanal promedio')]).toBe(1.8);
    expect(nueva[cab.indexOf('Libras por hectárea promedio')]).toBe(2450);
    expect(nueva[cab.indexOf('Densidad de siembra')]).toBe(214000);
    expect(nueva[cab.indexOf('Agua')]).toBe('Agua de playa');
    expect(nueva[cab.indexOf('ID')]).toBe('2026-09-13-BP-OLF5.F2-S4-t1');
  });

  it('🔴 y un cliente VIEJO (17 columnas) no puede escribir sobre la hoja ya migrada', () => {
    const hoja = hojaFalsa([MAD_INGRESO_HEADERS.slice()]);
    const g = gas({ 'Maduración Ingreso': hoja });
    const r = g.post({ sheetName: 'Maduración Ingreso', headers: INGRESO_PRODUCCION_0913, rows: [filaVieja.slice()] });
    expect(r.status).toBe('error');
    expect(r.message).toContain('Esquema desactualizado');
    expect(hoja.filas).toHaveLength(1);
  });
});

/* ── Maduración Lotes (Desoves) · cambios del 2026-09-14: la hoja en uso NO se desalinea ──
   Las cabeceras de producción, copiadas TAL CUAL de la hoja medida ese día (1 fila, 14
   columnas; «Total de nauplios» y «No viables» vacíos en ella). El cliente nuevo manda las de
   su módulo. La columna del desfase se CALCULA comparando las dos listas: así la prueba vale
   igual con el renombrado de «No viables» y con el borrado de «Total de nauplios». */
const DESOVES_PRODUCCION_0914 = ['Fecha', 'Lote', 'Código genético', 'Piscina Broodstock', 'Desoves', 'Total de huevos',
  'Total de nauplios', 'No viables', 'Fecha N2', 'N2', 'Fecha N5', 'N5', 'Despacho', 'Observaciones'];

describe('GAS · Maduración Lotes (Desoves) con sus cambios: la hoja en uso no se desalinea', () => {
  const primerDesfase = MAD_DESOVE_HEADERS.findIndex((h, i) => h !== DESOVES_PRODUCCION_0914[i]);
  // PE1.3 (2026-09-16): las fechas de N2 y N5 ya no se teclean. Se manda un N5 para que su fecha (el día siguiente)
  // sea un valor DISTINTO de «Fecha» y delate un corrimiento de columnas. (2026-10-04: N2 = desove + 1 y N5 = N2 + 1.)
  const nuevoDesove = () => buildDesoveRows({ fecha: '2026-09-14', desoves: [{
    lote: 'BP', codigoGenetico: 'OLF5.F2', desoves: '64', hembrasNoViables: '9', n2: '9000', n5: '8000' }] });
  const filaVieja = DESOVES_PRODUCCION_0914.map((h) => ({ Fecha: '2026-09-07', Lote: 'BP', 'Código genético': 'OLF5.F2',
    Desoves: 64, 'Total de huevos': 14440000, N2: 9000000, N5: 9000000 })[h] ?? '');

  it('el fixture ejerce algo: las cabeceras del cliente ya NO son las de producción', () => {
    expect(primerDesfase).toBeGreaterThan(2);                 // la llave [0,1,2] no se mueve
    expect(MAD_DESOVE_HEADERS.slice(0, 3)).toEqual(DESOVES_PRODUCCION_0914.slice(0, 3));
  });

  it('🔴 con la hoja SIN migrar, el envío nuevo se RECHAZA y no se escribe nada', () => {
    const hoja = hojaFalsa([DESOVES_PRODUCCION_0914.slice(), filaVieja.slice()]);
    const antes = JSON.stringify(hoja.filas);
    const g = gas({ 'Maduración Lotes': hoja });
    const r = g.post({ sheetName: 'Maduración Lotes', headers: MAD_DESOVE_HEADERS, rows: nuevoDesove() });
    expect(r.status).toBe('error');
    expect(r.message).toContain('Esquema desactualizado');
    expect(r.message).toContain('columna ' + (primerDesfase + 1));
    expect(r.message).toContain(DESOVES_PRODUCCION_0914[primerDesfase]);
    expect(JSON.stringify(hoja.filas)).toBe(antes);
  });

  it('🔴 con la hoja MIGRADA cada dato cae en su columna, y la fila vieja no se toca', () => {
    const cab = MAD_DESOVE_HEADERS.slice();
    const vieja = cab.map((h) => ({ Fecha: '2026-09-07', Lote: 'BP', 'Código genético': 'OLF5.F2', Desoves: 64, 'Total de huevos': 14440000 })[h] ?? '');
    const hoja = hojaFalsa([cab, vieja.slice()]);
    const g = gas({ 'Maduración Lotes': hoja });
    const r = g.post({ sheetName: 'Maduración Lotes', headers: MAD_DESOVE_HEADERS, rows: nuevoDesove() });
    expect(r.status).toBe('ok');
    expect(hoja.filas[1]).toEqual(vieja);
    const nueva = hoja.filas[2];
    expect(nueva[cab.indexOf('Hembras no viables')]).toBe(9);
    expect(nueva[cab.indexOf('Desoves')]).toBe(64);
    expect(nueva[cab.indexOf('N2')]).toBe(9000000);
    expect(nueva[cab.indexOf('Fecha N2')]).toBe('2026-09-15');
    expect(nueva[cab.indexOf('Fecha N5')]).toBe('2026-09-16');
    expect(nueva[cab.indexOf('N5')]).toBe(8000000);
  });

  it('🔴 y un cliente VIEJO no puede escribir sobre la hoja ya migrada', () => {
    const hoja = hojaFalsa([MAD_DESOVE_HEADERS.slice()]);
    const g = gas({ 'Maduración Lotes': hoja });
    const r = g.post({ sheetName: 'Maduración Lotes', headers: DESOVES_PRODUCCION_0914, rows: [filaVieja.slice()] });
    expect(r.status).toBe('error');
    expect(r.message).toContain('Esquema desactualizado');
    expect(hoja.filas).toHaveLength(1);
  });
});

/* ── MATRIZ · UN CHIP, VARIOS INDIVIDUOS (2026-09-16) ──────────────────────────
   Decisión del usuario: «puedo usar el mismo Trovan ID mientras no se repitan Piscina, Código
   genético y Lote». La identidad de una hembra es esa CUATERNA, así que la MATRIZ se llavea por
   (Trovan · Piscina · Código genético · Lote) —madKeyCols = [1, 3, 4, 5]— y cada individuo tiene
   su propia fila sin que nadie tenga que deducir nada.

   ⚠⚠ AQUÍ HABÍA ONCE PRUEBAS QUE FIJABAN LO CONTRARIO, y se reescriben porque la regla cambió, no
   porque estuvieran mal. Probaban `llaveMatriz_`: una llave a medida que decidía por fechas y
   muertes a qué hembra del chip iba cada envío y RECHAZABA el envío entero cuando no encajaba
   («lo lleva una hembra VIVA», «tiene que ingresar DESPUÉS de esa fecha»). Esos dos rechazos son
   exactamente los que el usuario reportó, y se fueron con la función.

   🔑 LO QUE AHORA HAY QUE VIGILAR, Y POR QUÉ. Con la llave compuesta aparece un riesgo nuevo que
   antes no existía: un envío que no traiga las CUATRO columnas no casa con su fila y el upsert
   AÑADE una suelta. Le pasa a la mortalidad y al traslado, que sólo conocen el Trovan. Por eso
   las pruebas de abajo comprueban, con los constructores REALES, que esas dos llevan la identidad
   copiada de lo que leyeron — y que la hoja no gana filas. */
describe('GAS · la MATRIZ admite varios individuos por chip, y nadie pierde su fila', () => {
  const CAB = REPRO_MATRIZ_HEADERS;
  const CHIP = '0007219380';
  const fila = (o) => CAB.map((h) => (h in o ? o[h] : ''));
  const celda = (hoja, i, h) => hoja.filas[i][CAB.indexOf(h)];
  const VIEJA = { 'Número': 7, 'Trovan ID': CHIP, 'Piscina': 'P2', 'Código genético': 'G01', 'Lote': 'L12', 'Sala actual': 'S1',
    'Tanque actual': 'T1', 'Estado': 'Muerto', 'Fecha muerte': '2026-07-08', 'Fecha ingreso': '2026-01-05' };
  const NUEVA = { 'Número': 31, 'Trovan ID': CHIP, 'Piscina': 'P9', 'Código genético': 'G07', 'Lote': 'L20', 'Sala actual': 'S3',
    'Tanque actual': 'T4', 'Estado': 'Vivo', 'Fecha ingreso': '2026-08-01' };
  const alta = (fecha, extra) => buildAltaBatch([Object.assign({ trovan: CHIP, numero: '44', lote: 'L33', codigo: 'G09',
    piscina: 'P4', sala: 'S2', tanque: 'T8', fecha }, extra)], null).payload;
  /* El índice se arma con las MISMAS columnas que pide el cliente a ?p=rows (_REPRO_MATRIZ_COLS),
     que desde el 2026-09-16 incluyen la cuaterna: sin ella, la mortalidad y el traslado mandarían
     la llave a medias. Es justo lo que estas pruebas tienen que poder ver.
     ⚠ 2026-09-24 · la lista se LEE del motor: aquí iba copiada a mano (las siete de entonces) y caducó el día que
     entraron las dos fechas. Un ayudante que imita una lectura tiene que cambiar cuando la lectura cambia. */
  const COLS_DEL_CLIENTE = JSON.parse(/const _REPRO_MATRIZ_COLS = (\[[^\]]*\]);/.exec(engineSrc)[1]);
  const indiceComoElCliente = (...hembras) => matrixIndexFromRows(hembras.map((o) =>
    Object.fromEntries(COLS_DEL_CLIENTE.map((c) => [c, o[c] ?? '']))));
  const mortalidad = (fecha, ...hembras) => buildEventBatch({ ids: [CHIP], fecha, tipo: REPRO_EVENTO.MORTALIDAD,
    matrixIndex: indiceComoElCliente(...hembras) }).matriz;

  it('🔴 el alta con el chip de una MUERTA añade su fila, y la de la muerta queda INTACTA', () => {
    const hoja = hojaFalsa([CAB, fila(VIEJA)]);
    const g = gas({ 'Maduración MATRIZ': hoja });
    expect(g.post(alta('2026-07-20')).status).toBe('ok');
    expect(hoja.filas).toHaveLength(3);
    expect(hoja.filas[1]).toEqual(fila(VIEJA));
    expect(celda(hoja, 2, 'Lote')).toBe('L33');
    expect(celda(hoja, 2, 'Código genético')).toBe('G09');
    expect(celda(hoja, 2, 'Estado')).toBe('Vivo');
    expect(celda(hoja, 2, 'Fecha ingreso')).toBe('2026-07-20');
  });

  it('🔴 y con el chip de una VIVA también: antes se rechazaba el envío ENTERO', () => {
    const hoja = hojaFalsa([CAB, fila(NUEVA)]);
    const g = gas({ 'Maduración MATRIZ': hoja });
    const r = g.post(alta('2026-09-10'));
    expect(r.status).toBe('ok');
    expect(hoja.filas).toHaveLength(3);
    expect(hoja.filas[1]).toEqual(fila(NUEVA));           // la viva, intacta
    expect(celda(hoja, 2, 'Lote')).toBe('L33');
  });

  it('🔴 la FECHA ya no decide: ingresar el mismo día de la muerte de la anterior entra igual', () => {
    const hoja = hojaFalsa([CAB, fila(VIEJA)]);
    const r = gas({ 'Maduración MATRIZ': hoja }).post(alta('2026-07-08'));
    expect(r.status).toBe('ok');
    expect(hoja.filas).toHaveLength(3);
  });

  it('🔴 reenviar la MISMA cuaterna no duplica: vuelve a su fila', () => {
    const hoja = hojaFalsa([CAB, fila(VIEJA)]);
    const g = gas({ 'Maduración MATRIZ': hoja });
    expect(g.post(alta('2026-07-20')).status).toBe('ok');
    expect(g.post(alta('2026-07-20', { tanque: 'T9' })).status).toBe('ok');
    expect(hoja.filas).toHaveLength(3);
    expect(celda(hoja, 2, 'Tanque actual')).toBe('T9');
  });

  it('🔴 y cambiar UNA sola de las tres crea otra fila: el fixture distingue la cuaterna', () => {
    for (const dif of [{ piscina: 'PX' }, { codigo: 'GX' }, { lote: 'LX' }]) {
      const hoja = hojaFalsa([CAB, fila(VIEJA)]);
      const g = gas({ 'Maduración MATRIZ': hoja });
      expect(g.post(alta('2026-07-20')).status).toBe('ok');
      expect(g.post(alta('2026-07-20', dif)).status, JSON.stringify(dif)).toBe('ok');
      expect(hoja.filas, JSON.stringify(dif)).toHaveLength(4);
    }
  });

  /* 🔴 EL RIESGO NUEVO DE LA LLAVE COMPUESTA. La mortalidad y el traslado sólo conocen el Trovan:
     si su fila no llevara la piscina, el código y el lote, no casaría con ninguna y el upsert
     añadiría una fila suelta con un Trovan y una fecha de muerte. Se comprueba con el constructor
     REAL y con el índice que arma el cliente de verdad. */
  it('🔴 la mortalidad marca a SU hembra y NO añade filas', () => {
    const hoja = hojaFalsa([CAB, fila(VIEJA), fila(NUEVA)]);
    const g = gas({ 'Maduración MATRIZ': hoja });
    expect(g.post(mortalidad('2026-09-12', VIEJA, NUEVA)).status).toBe('ok');
    expect(hoja.filas).toHaveLength(3);                    // cabecera + las dos: NINGUNA nueva
    expect(celda(hoja, 2, 'Estado')).toBe('Muerto');       // la vigente (NUEVA)
    expect(celda(hoja, 2, 'Fecha muerte')).toBe('2026-09-12');
    expect(hoja.filas[1]).toEqual(fila(VIEJA));            // la otra, sin tocar
  });

  it('🔴 el traslado también va a SU fila, sin añadir ninguna', () => {
    const hoja = hojaFalsa([CAB, fila(VIEJA), fila(NUEVA)]);
    const g = gas({ 'Maduración MATRIZ': hoja });
    const t = buildTransferBatch({ fecha: '2026-09-12', tipo: REPRO_TRANSFER_TIPO.TRASLADO,
      origen: { sala: 'S3', tanque: 'T4' }, destinos: [{ sala: 'S9', tanque: 'T9', ids: [CHIP] }],
      composicion: {}, matrixIndex: indiceComoElCliente(VIEJA, NUEVA), trId: 'TR-000009' });
    expect(g.post(t.matriz).status).toBe('ok');
    expect(hoja.filas).toHaveLength(3);
    expect(celda(hoja, 2, 'Sala actual')).toBe('S9');
    expect(celda(hoja, 2, 'Tanque actual')).toBe('T9');
    expect(hoja.filas[1]).toEqual(fila(VIEJA));
  });

  it('el fixture ejerce algo: SIN la identidad, ese mismo envío ya no se escribe (V2: el chip lleva dos individuos)', () => {
    /* Control del riesgo de arriba: se manda la mortalidad a mano SIN la cuaterna, como la armaba el cliente antes
       del 2026-09-16. Hasta V2 añadía la fila suelta; desde V2 el GAS no la escribe: con DOS individuos en el chip no
       sabe a cuál va y rechaza el envío. Por eso las dos pruebas de arriba, que exigen «ok», siguen distinguiendo si
       la identidad viajó o no. */
    const hoja = hojaFalsa([CAB, fila(VIEJA), fila(NUEVA)]);
    const g = gas({ 'Maduración MATRIZ': hoja });
    const aMedias = { sheetName: 'Maduración MATRIZ', headers: CAB, keyCols: [1, 3, 4, 5],
      rows: [fila({ 'Trovan ID': CHIP, 'Estado': 'Muerto', 'Fecha muerte': '2026-09-12' })] };
    expect(g.post(aMedias).status).toBe('error');
    expect(hoja.filas).toHaveLength(3);                    // ni fila suelta ni nada tocado
  });

  /* 🔴 RD1 (2026-09-16) · CON GOOGLE CAÍDO SE TRABAJA CON LA COPIA LOCAL que dejó la última lectura buena
     (`_reproCacheSave` y `_reproCacheLoad` del motor, ejecutadas aquí tal cual). Guardaba sólo Trovan, Sala,
     Tanque y Estado: la mortalidad y el traslado salían de ella SIN la cuaterna y la hoja ganaba una fila
     suelta, mientras la hembra seguía «Vivo» en la suya. */
  const copiaDelMotor = () => {
    const i = engineSrc.indexOf('const _REPRO_MATRIZ_COLS = ');
    const j = engineSrc.indexOf('\n}\n', engineSrc.indexOf('function _reproCacheLoad(){', i));
    const guardado = {};
    const ctx = { JSON, Date, Array, localStorage: { getItem: (k) => (k in guardado ? guardado[k] : null) },
      safeSetItem: (k, v) => { guardado[k] = v; } };
    createContext(ctx);
    new Script(engineSrc.slice(i, j + 2) + '\n;globalThis.__c = { guardar: _reproCacheSave, cargar: _reproCacheLoad, COLS: _REPRO_MATRIZ_COLS };').runInContext(ctx);
    return ctx.__c;
  };

  /* Un alta repetida (la misma cuaterna de NUEVA). Con la copia de antes el alta no la veía: sin identidad en el
     índice, la cuaterna no casa con nada y el alta salía, pisando en la hoja la fila de esa hembra. */
  const altaRepetida = (idx) => buildAltaBatch([{ trovan: CHIP, piscina: 'P9', codigo: 'G07', lote: 'L20', sala: 'S2', tanque: 'T8',
    fecha: '2026-09-12' }], idx);

  it('🔴 RD1 · con la COPIA LOCAL, la mortalidad y el traslado van a SU fila sin añadir ninguna, y el alta ve la repetida', () => {
    const c = copiaDelMotor();
    c.guardar([VIEJA, NUEVA].map((o) => Object.fromEntries(c.COLS.map((h) => [h, o[h]]))));   // lo que trae ?p=rows
    const copia = c.cargar();                                                                  // …y Google no responde
    expect(copia).not.toBeNull();
    const idx = matrixIndexFromRows(copia.rows);
    const casos = [
      ['mortalidad', buildEventBatch({ ids: [CHIP], fecha: '2026-09-12', tipo: REPRO_EVENTO.MORTALIDAD, matrixIndex: idx }).matriz,
        (hoja) => expect(celda(hoja, 2, 'Estado')).toBe('Muerto')],
      ['traslado', buildTransferBatch({ fecha: '2026-09-12', tipo: REPRO_TRANSFER_TIPO.TRASLADO, origen: { sala: 'S3', tanque: 'T4' },
        destinos: [{ sala: 'S9', tanque: 'T9', ids: [CHIP] }], composicion: {}, matrixIndex: idx, trId: 'TR-000010' }).matriz,
        (hoja) => expect(celda(hoja, 2, 'Sala actual')).toBe('S9')],
    ];
    for (const [caso, envio, efecto] of casos) {
      const hoja = hojaFalsa([CAB, fila(VIEJA), fila(NUEVA)]);
      expect(gas({ 'Maduración MATRIZ': hoja }).post(envio).status, caso).toBe('ok');
      expect(hoja.filas, caso).toHaveLength(3);                     // NINGUNA fila suelta
      efecto(hoja);                                                 // en la de la hembra vigente
      expect(hoja.filas[1], caso).toEqual(fila(VIEJA));             // y la otra del chip, intacta
    }
    const alta = altaRepetida(idx);
    expect(alta.report.existentes).toEqual([CHIP]);
    expect(alta.payload).toBeNull();
  });

  it('el fixture ejerce algo: con la copia de ANTES (Trovan, Sala, Tanque y Estado), la mortalidad sale sin identidad y el alta no ve la repetida', () => {
    const deAntes = matrixIndexFromRows([VIEJA, NUEVA].map((o) => ({ 'Trovan ID': o['Trovan ID'], 'Sala actual': o['Sala actual'],
      'Tanque actual': o['Tanque actual'], 'Estado': o['Estado'] })));
    const hoja = hojaFalsa([CAB, fila(VIEJA), fila(NUEVA)]);
    const m = buildEventBatch({ ids: [CHIP], fecha: '2026-09-12', tipo: REPRO_EVENTO.MORTALIDAD, matrixIndex: deAntes }).matriz;
    // Sin identidad y con DOS individuos en el chip: desde V2 el GAS la rechaza en vez de añadir una fila suelta.
    expect(gas({ 'Maduración MATRIZ': hoja }).post(m).status).toBe('error');
    expect(hoja.filas).toHaveLength(3);
    expect(altaRepetida(deAntes).report.existentes).toEqual([]);
  });

  it('las fechas de la hoja como FECHAS de Sheets (Date) o como dd/mm/yyyy valen igual', () => {
    const conDate = Object.assign({}, VIEJA, { 'Fecha muerte': new Date(Date.UTC(2026, 6, 8)), 'Fecha ingreso': new Date(Date.UTC(2026, 0, 5)) });
    const hoja = hojaFalsa([CAB, fila(conDate)]);
    const g = gas({ 'Maduración MATRIZ': hoja });
    expect(g.post(alta('2026-07-20')).status).toBe('ok');
    expect(hoja.filas).toHaveLength(3);
  });

  /* 🔴 V2 (2026-09-18) · EL CLIENTE ANTERIOR A LA CUATERNA, contra el GAS nuevo (RD2). Lo que manda, medido en
     origin/master: la mortalidad {Trovan, Estado, Fecha muerte} y el traslado {Trovan, Sala actual, Tanque actual},
     con la llave vieja [1]. El GAS lo resuelve por el Trovan cuando sólo hay UNA fila, y lo rechaza entero cuando hay
     varias. Hoy la MATRIZ de producción tiene 1665 filas y 1665 chips: el caso de UNA es el de todos. */
  const deAntesDeLaCuaterna = (...filas) => ({ sheetName: 'Maduración MATRIZ', headers: CAB, keyCols: [1], rows: filas.map(fila) });
  const muerte = (chip, f) => ({ 'Trovan ID': chip, 'Estado': 'Muerto', 'Fecha muerte': f });

  it('🔴 V2 · la mortalidad de un cliente anterior va a la ÚNICA fila de su chip, sin añadir ninguna y sin tocar su identidad', () => {
    const hoja = hojaFalsa([CAB, fila(NUEVA)]);
    const r = gas({ 'Maduración MATRIZ': hoja }).post(deAntesDeLaCuaterna(muerte(CHIP, '2026-09-12')));
    expect(r.status).toBe('ok');
    expect(hoja.filas).toHaveLength(2);
    expect([celda(hoja, 1, 'Estado'), celda(hoja, 1, 'Fecha muerte')]).toEqual(['Muerto', '2026-09-12']);
    expect([celda(hoja, 1, 'Piscina'), celda(hoja, 1, 'Código genético'), celda(hoja, 1, 'Lote'), celda(hoja, 1, 'Número')]).toEqual(['P9', 'G07', 'L20', 31]);
  });

  it('🔴 V2 · el traslado de un cliente anterior, igual: mueve a la ÚNICA fila de su chip', () => {
    const hoja = hojaFalsa([CAB, fila(NUEVA)]);
    const r = gas({ 'Maduración MATRIZ': hoja }).post(deAntesDeLaCuaterna({ 'Trovan ID': CHIP, 'Sala actual': 'S9', 'Tanque actual': 'T9' }));
    expect(r.status).toBe('ok');
    expect(hoja.filas).toHaveLength(2);
    expect([celda(hoja, 1, 'Sala actual'), celda(hoja, 1, 'Tanque actual'), celda(hoja, 1, 'Estado'), celda(hoja, 1, 'Lote')]).toEqual(['S9', 'T9', 'Vivo', 'L20']);
  });

  it('🔴 V2 · con VARIOS individuos en el chip se rechaza el envío ENTERO, y lo dice: tampoco sale la fila buena que venía con él', () => {
    const OTRO = { 'Número': 40, 'Trovan ID': '000721AFF4', 'Piscina': 'P1', 'Código genético': 'G01', 'Lote': 'L01', 'Estado': 'Vivo' };
    const hoja = hojaFalsa([CAB, fila(VIEJA), fila(NUEVA), fila(OTRO)]);
    const r = gas({ 'Maduración MATRIZ': hoja }).post(deAntesDeLaCuaterna(muerte('000721AFF4', '2026-09-12'), muerte(CHIP, '2026-09-12')));
    expect(r.status).toBe('error');
    expect(r.message).toContain('versión ANTERIOR');
    expect(r.message).toContain('(' + CHIP + ')');
    expect(r.message).toContain('actualiza la app');
    expect(hoja.filas).toHaveLength(4);
    expect(celda(hoja, 3, 'Estado'), 'la del otro chip tampoco se escribió: el rechazo es de todo el envío').toBe('Vivo');
  });

  it('V2 · un chip que NO está en la hoja sigue como antes: su fila se añade', () => {
    const hoja = hojaFalsa([CAB, fila(NUEVA)]);
    const r = gas({ 'Maduración MATRIZ': hoja }).post(deAntesDeLaCuaterna(muerte('000721AFF4', '2026-09-12')));
    expect(r.status).toBe('ok');
    expect(hoja.filas).toHaveLength(3);
  });

  it('🔴 V2 · la guarda no toca a este cliente: con la cuaterna, dos individuos en el chip y cada envío a SU fila', () => {
    const hoja = hojaFalsa([CAB, fila(VIEJA), fila(NUEVA)]);
    expect(gas({ 'Maduración MATRIZ': hoja }).post(mortalidad('2026-09-12', VIEJA, NUEVA)).status).toBe('ok');
    expect(hoja.filas).toHaveLength(3);
    expect(celda(hoja, 2, 'Estado')).toBe('Muerto');
    // Y con UNA identidad a medias (piscina sin lote) tampoco se resuelve por el Trovan: sólo si faltan LAS TRES.
    const h2 = hojaFalsa([CAB, fila(NUEVA)]);
    expect(gas({ 'Maduración MATRIZ': h2 }).post(deAntesDeLaCuaterna({ 'Trovan ID': CHIP, 'Piscina': 'P9', 'Estado': 'Muerto' })).status).toBe('ok');
    expect(h2.filas).toHaveLength(3);
  });
});

/* ⚠ `formatoFinal` vivía dentro del bloque de la MATRIZ que se reescribió el 2026-09-16 y se fue
   con él, aunque su único consumidor es el describe de abajo. Vuelve AQUÍ, a su lado. */
const formatoFinal = (hoja, fila, col) => {
  let f = '';
  for (const [r, c, nR, nC, fmt] of hoja.formatos) if (fila >= r && fila < r + nR && col >= c && col < c + nC) f = fmt;
  return f;
};
describe('GAS · P15 las fechas se formatean una vez por fecha distinta · P16 «Número» no queda con formato de fecha', () => {
  it('🔴 P15 · escribir en la Bitácora ya no formatea la fecha de CADA fila de la hoja', () => {
    const CAB = ['Trovan ID', 'Fecha', 'Tipo', 'Sala', 'Tanque', 'Observaciones'];
    const hoja = hojaFalsa([CAB]);
    const g = gas({ 'Maduración Bitácora': hoja });
    for (let i = 0; i < 60; i++) hoja.filas.push(['00082100' + String(i % 30).padStart(2, '0'), g.fecha(1 + (i % 3)), i % 2 ? 'Desove' : 'Mortalidad', 'S1', 'T1', '']);
    expect(g.post({ sheetName: 'Maduración Bitácora', headers: CAB, rows: [['000821AAAA', '2026-09-10', 'Desove', 'S1', 'T1', '']] }).status).toBe('ok');
    expect(g.fechasFormateadas()).toBe(3);        // 3 fechas distintas; antes, 60
    expect(g.zonasPedidas()).toBe(1);             // la zona, UNA vez; antes, 60
  });
  it('🔴 P15 · ?p=rows con columnas de fecha: una llamada por fecha distinta, y el mismo texto', () => {
    const CAB = ['Trovan ID', 'Fecha ingreso', 'Fecha muerte'];
    const hoja = hojaFalsa([CAB]);
    const g = gas({ 'Maduración MATRIZ': hoja });
    for (let i = 0; i < 50; i++) hoja.filas.push(['00082100' + String(i).padStart(2, '0'), g.fecha(1 + (i % 2)), g.fecha(20)]);
    const r = g.leer({ p: 'rows', sheet: 'Maduración MATRIZ' });
    expect(r.rows).toHaveLength(50);
    expect(r.rows[1]['Fecha ingreso']).toBe('2026-09-02');
    expect(r.rows[1]['Fecha muerte']).toBe('2026-09-20');
    expect(g.fechasFormateadas()).toBe(3);        // antes, 100
    expect(g.zonasPedidas()).toBe(1);
  });
  it('🔴 P16 · la columna «Número» de la MATRIZ termina en formato automático y el Trovan en texto, al añadir y al fusionar', () => {
    const hoja = hojaFalsa([REPRO_MATRIZ_HEADERS]);
    const g = gas({ 'Maduración MATRIZ': hoja });
    const alta = buildAltaBatch([{ trovan: '000721BC99', numero: '7', sala: 'S1', tanque: 'T1', fecha: '2026-09-10' }], null).payload;
    expect(g.post(alta).status).toBe('ok');
    expect(formatoFinal(hoja, 2, 1)).toBe('General');
    expect(formatoFinal(hoja, 2, 2)).toBe('@');
    const muerte = { sheetName: 'Maduración MATRIZ', headers: REPRO_MATRIZ_HEADERS, rows: [REPRO_MATRIZ_HEADERS.map((h) => ({ 'Trovan ID': '000721BC99', Estado: 'Muerto', 'Fecha muerte': '2026-09-12' })[h] ?? '')] };
    expect(g.post(muerte).status).toBe('ok');
    expect(hoja.filas).toHaveLength(2);           // fusionó
    expect(formatoFinal(hoja, 2, 1)).toBe('General');
  });
  it('P16 · la fecha de la columna 1 de las hojas que SÍ la llevan conserva su formato de fecha', () => {
    const hoja = hojaFalsa([TANQUES]);
    const g = gas({ 'Maduración Tanques': hoja });
    expect(g.post({ sheetName: 'Maduración Tanques', headers: TANQUES, rows: [conValores(TANQUES, { Fecha: '2026-09-13', Sala: 'Sala 4', Tanque: 1, Muda: 1 })] }).status).toBe('ok');
    expect(formatoFinal(hoja, 2, 1)).toBe('dd/mm/yyyy');
  });
});

/* ── Registro_Traslado · la «Ubicación» conserva su signo (2026-09-23) ─────────────────────────
   Auditoría de LARC (40), 2026-09-22: 4 145 de 4 169 filas del Traslado tenían la latitud SIN su
   «-», porque `cleanCell` quita el «-» inicial de todo texto. Vive aquí, y no en
   `traslado-gas.test.js`, porque el saneado, el enrutado y el formato ocurren en `doPost`, y éste
   es el archivo que lo ejecuta ENTERO; aquél carga piezas sueltas. */
const TRAS = TRASLADO_HEADERS;
const UBIC = TRAS.indexOf('Ubicación') + 1;               // columna de la hoja (desde 1)
/* El texto EXACTO que escribe la app al sellar la ubicación, sacado de engine.js: si la app cambia de
   formato, el patrón del GAS tiene que cambiar con ella, y esta prueba lo dice. */
const ubicacionDeLaApp = (() => {
  // T7.10 (pauta del 24-11) · desde entonces se sella con `sellar({ …, ubicacion: … })`; la forma vieja, por si vuelve.
  const m = engineSrc.match(/ubicacion: (Number\(c\.latitude\)\.toFixed\(6\) \+ ", " \+ Number\(c\.longitude\)\.toFixed\(6\))/)
    || engineSrc.match(/set\("ubicacion", (Number\(c\.latitude\)[^;]*)\);/);
  if (!m) throw new Error('no encuentro en engine.js cómo se sella la Ubicación');
  return (lat, lon) => new Function('c', 'return ' + m[1])({ latitude: lat, longitude: lon });
})();
const filaTras = (id, valores) => conValores(TRAS, Object.assign({ Fecha: '2026-09-21', Viaje: 'V1', 'Revisión': 1, Tina: 1, ID: id }, valores));
const envioTras = (filas) => ({ sheetName: 'Registro_Traslado', headers: TRAS, rows: filas });

describe('GAS · Registro_Traslado · la Ubicación conserva su signo (LARC 40)', () => {
  it('🔴 la latitud NEGATIVA llega entera a la hoja, al añadir y al reescribir la fila', () => {
    const u = ubicacionDeLaApp(-2.2135, -80.9791);
    expect(u).toBe('-2.213500, -80.979100');
    const hoja = hojaFalsa([TRAS]);
    const g = gas({ Registro_Traslado: hoja });
    expect(g.post(envioTras([filaTras('v1-c1-r1-t1', { 'Ubicación': u, Latitud: -2.2135, Longitud: -80.9791 })])).status).toBe('ok');
    expect(hoja.filas[1][UBIC - 1]).toBe('-2.213500, -80.979100');
    expect(g.post(envioTras([filaTras('v1-c1-r1-t1', { 'Ubicación': ubicacionDeLaApp(-2.3, -80.1) })])).status).toBe('ok');
    expect(hoja.filas).toHaveLength(2);                   // reescribió su fila, no añadió otra
    expect(hoja.filas[1][UBIC - 1]).toBe('-2.300000, -80.100000');
  });
  it('🔴 la columna se pone como texto «@» ANTES de escribir, y cubre la fila escrita', () => {
    const hoja = hojaFalsa([TRAS]);
    const g = gas({ Registro_Traslado: hoja });
    expect(g.post(envioTras([filaTras('v1-c1-r1-t1', { 'Ubicación': ubicacionDeLaApp(-2.2135, -80.9791) })])).status).toBe('ok');
    const iTexto = hoja.escrituras.findIndex((e) => e.startsWith('texto@2,' + UBIC + 'x'));
    const iValores = hoja.escrituras.findIndex((e) => e.startsWith('setValues@'));
    expect(iTexto).toBeGreaterThanOrEqual(0);
    expect(iTexto).toBeLessThan(iValores);
    expect(formatoFinal(hoja, 2, UBIC)).toBe('@');
  });
  it('🔴 lo que NO es exactamente «número, número» se sigue saneando como siempre', () => {
    const casos = [
      ['=HYPERLINK("x")', 'HYPERLINK("x")'],
      ['-2+3', '2+3'],
      ['@-2.213500, -80.979100', '2.213500, -80.979100'],
      ['-2.213500,-80.979100', '2.213500,-80.979100'],                // sin el espacio que pone la app
      ['-2.213500, -80.979100, -1', '2.213500, -80.979100, -1'],
      ['-2.213500, -80.979100\n=1+1', '2.213500, -80.979100\n=1+1'],
      ['sin señal', 'sin señal'],
    ];
    const hoja = hojaFalsa([TRAS]);
    const g = gas({ Registro_Traslado: hoja });
    expect(g.post(envioTras(casos.map(([bruto], i) => filaTras('v1-c1-r' + i + '-t1', { 'Ubicación': bruto })))).status).toBe('ok');
    expect(hoja.filas.slice(1).map((f) => f[UBIC - 1])).toEqual(casos.map(([, esperado]) => esperado));
  });
  it('🔴 sólo la Ubicación: las demás columnas de texto del Traslado se sanean igual que antes', () => {
    const hoja = hojaFalsa([TRAS]);
    const g = gas({ Registro_Traslado: hoja });
    expect(g.post(envioTras([filaTras('v1-c1-r1-t1', { Lugar: '-2.213500, -80.979100', Observaciones: '-sin novedad' })])).status).toBe('ok');
    expect(hoja.filas[1][TRAS.indexOf('Lugar')]).toBe('2.213500, -80.979100');
    expect(hoja.filas[1][TRAS.indexOf('Observaciones')]).toBe('sin novedad');
  });
  it('🔴 de extremo a extremo: el payload REAL del cliente (engine.js, saneado real) llega a la hoja con su «-»', () => {
    // 2026-09-28 · lo que faltaba: las pruebas de arriba le dan al GAS el texto de la app SIN pasar por el
    // constructor del cliente, y éste le quitaba el «-» (sanitizeStr) antes de enviarlo: 0 de 236 filas con
    // signo en producción desde el 27-09.
    const ini = engineSrc.indexOf('const TRAS_REC_KEY   = "larv4_tras_records";');
    const fin = '  return { sheetName: TRAS_SHEET, headers: TRAS_HEADERS.slice(), rows: rows };\n}';
    const ctx = { String, Number, Object, Array, JSON, Math, Date, parseFloat, isFinite, Set, RPRE: 'larv4_recov_', sanitizeStr };
    ctx.globalThis = ctx;
    createContext(ctx);
    new Script(engineSrc.slice(ini, engineSrc.indexOf(fin, ini) + fin.length) + '\n;globalThis.__tras = buildTrasPayload;').runInContext(ctx);
    const viaje = { id: 'tvextremo01', data: { fecha: '2026-09-28', corrida: '600', modulo: 'M01', camaronera: 'Puná 1',
      salinidad: '', horaSalida: '20:30', horaLlegada: '06:00', insumos: [], check: [], controlador: '', chequeador: '', recepcion: '',
      camiones: [{ placa: 'GSA-1147', tinasOff: [] }],
      revisiones: [{ hora: '20:30', lugar: 'Peaje 1', lat: -2.2135, lon: -80.9791, precision: 12, ubicacion: ubicacionDeLaApp(-2.2135, -80.9791),
        horaRegistro: '2026-09-28T20:30:07', obs: '', camiones: [{ tinas: { 1: { o2: 7.5, temp: 26, act: 'Normal', alim: 'Artemia' } } }] }] } };
    const hoja = hojaFalsa([TRAS]);
    expect(gas({ Registro_Traslado: hoja }).post(ctx.__tras([viaje])).status).toBe('ok');
    const escritas = hoja.filas.slice(1).map((f) => f[UBIC - 1]);
    expect(escritas.length).toBeGreaterThan(0);
    escritas.forEach((x) => expect(x).toBe('-2.213500, -80.979100'));
  });
});

/* 2026-10-02 (usuario) · «GUÍA DE INGRESO», la columna 19 de `Maduración Ingreso`, DETRÁS DEL ID.
   La hoja de producción tiene 18 (la última, ID) y no se migra: el GAS alarga la cabecera solo. Lo que cambia en el
   GAS, y por qué:
   · el ID deja de ser la última columna. `upsertAstRows` lo localiza por la cabecera de la HOJA y, si ésta falta, ya
     no cae a «la última columna» —que ahora sería la guía: cada envío AÑADIRÍA una fila, el defecto del AsT del
     08-15— sino a la posición del ID en la cabecera del ENVÍO;
   · la guía es TEXTO libre: se le da formato «@» antes de escribir (localizada por la cabecera del envío, no por un
     número de columna), o Sheets guardaría «000123» como 123 y «3-5» como una fecha.
   Y un equipo con la versión anterior (18 columnas) sigue escribiendo: le falta el final, no está corrido. */
describe('GAS · Maduración Ingreso con «Guía de ingreso» detrás del ID (2026-10-02)', () => {
  const ING19 = MAD_INGRESO_HEADERS;
  const ING18 = ING19.slice(0, ING19.indexOf('Guía de ingreso'));   // la cabecera de la hoja de producción hoy
  const GUIA = ING19.indexOf('Guía de ingreso');
  const fila = (cab, v) => conValores(cab, Object.assign({ Fecha: '2026-10-02', Lote: 'BQ', 'Código genético': 'OLF5.F2',
    'Crecimiento semanal promedio': 1.5, Sala: 'Sala 4', Tanque: 1, Machos: 10, Hembras: 12, ID: 'ING-BQ-1' }, v));
  const post = (g, cab, filas) => g.post({ sheetName: 'Maduración Ingreso', headers: cab, rows: filas });

  it('🔴 la hoja de producción (18) recibe 19: alarga la cabecera, ACTUALIZA por ID y no duplica', () => {
    const hoja = hojaFalsa([ING18, fila(ING18, { Machos: 5 })]);
    const g = gas({ 'Maduración Ingreso': hoja });
    expect(post(g, ING19, [fila(ING19, { Machos: 10, 'Guía de ingreso': '001-002-000123' })]).status).toBe('ok');
    expect(hoja.filas).toHaveLength(2);
    expect(hoja.filas[0]).toEqual(ING19);
    expect(hoja.filas[1][ING19.indexOf('Machos')]).toBe(10);
    expect(hoja.filas[1][GUIA]).toBe('001-002-000123');
  });

  it('🔴 con la cabecera del ID EN BLANCO, empareja por el ID del ENVÍO, no por la última columna (la guía)', () => {
    const hoja = hojaFalsa([ING19.map((h) => (h === 'ID' ? '' : h)), fila(ING19, { Machos: 5, 'Guía de ingreso': 'G-VIEJA' })]);
    const g = gas({ 'Maduración Ingreso': hoja });
    expect(post(g, ING19, [fila(ING19, { Machos: 10, 'Guía de ingreso': 'G-NUEVA' })]).status).toBe('ok');
    expect(hoja.filas, 'con «la última columna» de respaldo la guía nueva no casaba y AÑADÍA otra fila').toHaveLength(2);
    expect(hoja.filas[1][ING19.indexOf('Machos')]).toBe(10);
    expect(hoja.filas[1][GUIA]).toBe('G-NUEVA');
  });

  it('un equipo SIN actualizar (18 columnas) sobre la hoja de 19 actualiza su fila y CONSERVA la guía', () => {
    const hoja = hojaFalsa([ING19, fila(ING19, { Machos: 5, 'Guía de ingreso': 'G-1' })]);
    const g = gas({ 'Maduración Ingreso': hoja });
    expect(post(g, ING18, [fila(ING18, { Machos: 7 })]).status).toBe('ok');
    expect(hoja.filas).toHaveLength(2);
    expect(hoja.filas[1][ING19.indexOf('Machos')]).toBe(7);
    expect(hoja.filas[1][GUIA]).toBe('G-1');
  });

  it('🔴 la guía se guarda como TEXTO: «000123» y «3-5» no se convierten (como haría Sheets sin formato)', () => {
    const hoja = hojaFalsa([ING18], { comoSheets: true });
    const g = gas({ 'Maduración Ingreso': hoja });
    expect(post(g, ING19, [fila(ING19, { 'Guía de ingreso': '000123' }),
      fila(ING19, { Tanque: 2, ID: 'ING-BQ-2', 'Guía de ingreso': '3-5' })]).status).toBe('ok');
    expect(hoja.filas.slice(1).map((f) => f[GUIA])).toEqual(['000123', '3-5']);
  });
});

/* 2026-12-08 (usuario) · «Piscina origen» de Ingreso, AL FINAL (detrás de la guía) y como TEXTO: «19-20» no puede volverse
   una fecha. La hoja de producción tiene hoy 19 columnas (hasta la guía) y su ancho real acaba ahí: el GAS tiene que
   ensancharla ANTES de darle formato, o el formato no llega a la columna nueva y la primera escritura ya se convierte. */
describe('GAS · Maduración Ingreso con «Piscina origen» al final (2026-12-08)', () => {
  const ING20 = MAD_INGRESO_HEADERS;
  const ING19 = ING20.slice(0, ING20.indexOf('Piscina origen'));
  const PO = ING20.indexOf('Piscina origen');
  const fila = (cab, v) => conValores(cab, Object.assign({ Fecha: '2026-12-08', Lote: 'BR', 'Código genético': 'CG9',
    Sala: 'Sala 4', Tanque: 1, Machos: 10, Hembras: 12, ID: 'ING-BR-1' }, v));
  const post = (g, cab, filas) => g.post({ sheetName: 'Maduración Ingreso', headers: cab, rows: filas });

  it('el fixture ejerce algo: la columna es la 20, la última, detrás de la guía', () => {
    expect(PO).toBe(19);
    expect(ING19[ING19.length - 1]).toBe('Guía de ingreso');
  });
  it('🔴 la hoja de 19 (y 19 de ancho) recibe 20: se ensancha y «19-20» y «555» se guardan como TEXTO', () => {
    const hoja = hojaFalsa([ING19], { comoSheets: true, maxCols: 19 });
    const g = gas({ 'Maduración Ingreso': hoja });
    const r = post(g, ING20, [fila(ING20, { 'Piscina origen': '19-20' }), fila(ING20, { Tanque: 2, ID: 'ING-BR-2', 'Piscina origen': '555' })]);
    expect(r.status, r.message).toBe('ok');
    expect(hoja.filas[0]).toEqual(ING20);
    expect(hoja.filas.slice(1).map((f) => f[PO])).toEqual(['19-20', '555']);
  });
  it('un equipo SIN actualizar (19) en una hoja de 20 actualiza su fila y CONSERVA la piscina de origen', () => {
    const hoja = hojaFalsa([ING20, fila(ING20, { Machos: 5, 'Piscina origen': '19-20' })]);
    const g = gas({ 'Maduración Ingreso': hoja });
    expect(post(g, ING19, [fila(ING19, { Machos: 7 })]).status).toBe('ok');
    expect(hoja.filas).toHaveLength(2);
    expect(hoja.filas[1][ING20.indexOf('Machos')]).toBe(7);
    expect(hoja.filas[1][PO]).toBe('19-20');
  });
});

/* 2026-10-04 (usuario) · Inf. Supervisor: la «Temperatura tanque desove» en columna PROPIA, la 22, DETRÁS del ID (como la
   guía de Ingreso): la hoja de producción tiene 21 y filas; con el GAS de hoy, sin tocarlo, se alarga y no se migra. */
describe('GAS · Maduración Mortalidad Desove con «Temperatura tanque desove» detrás del ID (2026-10-04)', () => {
  const MORT22 = MAD_MORT_HEADERS;
  const MORT21 = MORT22.slice(0, MORT22.indexOf('Temperatura tanque desove'));   // la cabecera de la hoja de producción hoy
  const TEMP = MORT22.indexOf('Temperatura tanque desove');
  const fila = (cab, v) => conValores(cab, Object.assign({ Fecha: '2026-10-04', Lote: 'BQ', 'Código genético': 'CG1',
    'Tipo de tanque': 'Desove', 'Hembras que entran': 20, 'Hembras muertas': 1, ID: '2026-10-04-BQ-CG1-DESOVE' }, v));
  const post = (g, cab, filas) => g.post({ sheetName: 'Maduración Mortalidad Desove', headers: cab, rows: filas });

  it('el fixture ejerce algo: la columna es la 22, la última, y el ID queda en la 21', () => {
    expect(MORT21).toHaveLength(21);
    expect(MORT21[20]).toBe('ID');
    expect(TEMP).toBe(21);
  });

  it('🔴 la hoja de producción (21) recibe 22: alarga la cabecera, ACTUALIZA por ID y no duplica', () => {
    const hoja = hojaFalsa([MORT21, fila(MORT21, { 'Hembras muertas': 0 })]);
    const g = gas({ 'Maduración Mortalidad Desove': hoja });
    expect(post(g, MORT22, [fila(MORT22, { 'Temperatura tanque desove': 28.5 })]).status).toBe('ok');
    expect(hoja.filas).toHaveLength(2);
    expect(hoja.filas[0]).toEqual(MORT22);
    expect(hoja.filas[1][MORT22.indexOf('Hembras muertas')]).toBe(1);
    expect(hoja.filas[1][TEMP]).toBe(28.5);
  });

  it('🔴 con la cabecera del ID EN BLANCO, empareja por el ID del ENVÍO, no por la última columna (la temperatura)', () => {
    const hoja = hojaFalsa([MORT22.map((h) => (h === 'ID' ? '' : h)), fila(MORT22, { 'Temperatura tanque desove': 27 })]);
    const g = gas({ 'Maduración Mortalidad Desove': hoja });
    expect(post(g, MORT22, [fila(MORT22, { 'Temperatura tanque desove': 29 })]).status).toBe('ok');
    expect(hoja.filas, 'con «la última columna» de respaldo la temperatura nueva no casaba y AÑADÍA otra fila').toHaveLength(2);
    expect(hoja.filas[1][TEMP]).toBe(29);
  });

  it('un equipo SIN actualizar (21 columnas) sobre la hoja de 22 actualiza su fila y CONSERVA la temperatura', () => {
    const hoja = hojaFalsa([MORT22, fila(MORT22, { 'Hembras muertas': 0, 'Temperatura tanque desove': 28 })]);
    const g = gas({ 'Maduración Mortalidad Desove': hoja });
    expect(post(g, MORT21, [fila(MORT21, { 'Hembras muertas': 2 })]).status).toBe('ok');
    expect(hoja.filas).toHaveLength(2);
    expect(hoja.filas[1][MORT22.indexOf('Hembras muertas')]).toBe(2);
    expect(hoja.filas[1][TEMP]).toBe(28);
  });
});

/* 2026-10-02 (usuario) · 🎯 SCORE del AsT: la hoja nueva «Registro_Score», una fila por tanque, por su ID (el último),
   SIN merge —como el AsT y Traslado: reenviar una evaluación corregida la sustituye entera— y la «Corrida» como TEXTO
   (localizada por la cabecera del envío). La cabecera sale del MOTOR, no se teclea aquí. */
function cabecerasDelScore() {
  const i = engineSrc.indexOf('const SCORE_CRITERIOS = [');
  const fin = '["Observaciones","Realizado por","Revisado por","ID"]);';
  const j = engineSrc.indexOf(fin, i);
  const ctx = {};
  createContext(ctx);
  new Script(engineSrc.slice(i, j + fin.length) + '\n;globalThis.__h = SCORE_HEADERS;').runInContext(ctx);
  return ctx.__h;
}
describe('GAS · Registro_Score (🎯 Score del AsT, 2026-10-02)', () => {
  const SC = cabecerasDelScore();
  const fila = (v) => conValores(SC, Object.assign({ Fecha: '2026-10-02', 'Módulo': 'M03', Corrida: '598', Tanque: 1,
    Actividad: 8, Score: 88, 'Interpretación': 'Buena calidad', ID: 'SC-2026-10-02-M03-598-t1' }, v));
  const post = (g, filas) => g.post({ sheetName: 'Registro_Score', headers: SC, rows: filas });

  it('el fixture viene del motor: 29 columnas, con la Corrida y el ID al final', () => {
    expect(SC).toHaveLength(29);
    expect(SC[28]).toBe('ID');
    expect(SC).toContain('Corrida');
  });

  it('🔴 la hoja está permitida y NACE con su cabecera; reenviar CORRIGE la fila del tanque (no duplica, no funde)', () => {
    const hojas = {};
    const g = gas(hojas);
    expect(post(g, [fila({}), fila({ Tanque: 2, ID: 'SC-2026-10-02-M03-598-t2', Score: 100, 'Observaciones': 'ok' })]).status).toBe('ok');
    const h = hojas['Registro_Score'];
    expect(h.filas[0]).toEqual(SC);
    expect(h.filas).toHaveLength(3);
    expect(post(g, [fila({ Tanque: 2, ID: 'SC-2026-10-02-M03-598-t2', Score: 90 })]).status).toBe('ok');
    expect(h.filas).toHaveLength(3);
    expect(h.filas[2][SC.indexOf('Score')]).toBe(90);
    expect(h.filas[2][SC.indexOf('Observaciones')], 'sin merge: la corrección la sustituye entera').toBe('');
  });

  it('🔴 la Corrida se guarda como TEXTO (Sheets convertiría «0598» en 598)', () => {
    const hoja = hojaFalsa([SC], { comoSheets: true });
    const g = gas({ 'Registro_Score': hoja });
    expect(post(g, [fila({ Corrida: '0598' })]).status).toBe('ok');
    expect(hoja.filas[1][SC.indexOf('Corrida')]).toBe('0598');
  });

  it('se puede leer con ?p=rows', () => {
    const g = gas({ 'Registro_Score': hojaFalsa([SC, fila({})]) });
    const r = g.leer({ p: 'rows', sheet: 'Registro_Score' });
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0].Score).toBe(88);
  });
});

/* 2026-10-03 (usuario) · 🧾 AUDITORÍA del AsT: la hoja nueva «Registro_Auditoria», una fila por EVENTO (Siembra,
   Transferencia o Cosecha), por su ID (el último), SIN merge, y la corrida, los tanques, las piscinas, las guías y la
   placa como TEXTO (localizados por la cabecera del envío). La cabecera sale del MOTOR. */
function cabecerasDeAuditoria() {
  const i = engineSrc.indexOf('const AUD_HEADERS = [');
  const fin = '"Tinas","Placa","Observaciones","Registrado por","ID"];';
  const j = engineSrc.indexOf(fin, i);
  const ctx = {};
  createContext(ctx);
  new Script(engineSrc.slice(i, j + fin.length) + '\n;globalThis.__h = AUD_HEADERS;').runInContext(ctx);
  return ctx.__h;
}
describe('GAS · Registro_Auditoria (🧾 Auditoría del AsT, 2026-10-03)', () => {
  const AU = cabecerasDeAuditoria();
  const fila = (v) => conValores(AU, Object.assign({ Tipo: 'Cosecha', Corrida: '901', 'Módulo': 'M04', Tanque: '1', Fecha: '2026-03-22',
    Cantidad: 3290000, Partida: 1, Camaronera: 'Cachugrán', 'Piscina(s)': '96', 'Guía de remisión': '2001', ID: 'AU-C-901-M04-t1-p1' }, v));
  const post = (g, filas) => g.post({ sheetName: 'Registro_Auditoria', headers: AU, rows: filas });

  it('el fixture viene del motor: 29 columnas, «Tipo» la primera y el ID la última', () => {
    expect(AU).toHaveLength(29);
    expect(AU[0]).toBe('Tipo');
    expect(AU[28]).toBe('ID');
  });

  it('🔴 la hoja está permitida y NACE con su cabecera; reenviar CORRIGE la fila del evento (no duplica, no funde)', () => {
    const hojas = {};
    const g = gas(hojas);
    expect(post(g, [fila({}), fila({ Tipo: 'Siembra', Partida: '', ID: 'AU-S-901-M04-t1-s1', Cantidad: 7000000, Observaciones: 'ok' })]).status).toBe('ok');
    const h = hojas['Registro_Auditoria'];
    expect(h.filas[0]).toEqual(AU);
    expect(h.filas).toHaveLength(3);
    expect(post(g, [fila({ Tipo: 'Siembra', Partida: '', ID: 'AU-S-901-M04-t1-s1', Cantidad: 6300000 })]).status).toBe('ok');
    expect(h.filas).toHaveLength(3);
    expect(h.filas[2][AU.indexOf('Cantidad')]).toBe(6300000);
    expect(h.filas[2][AU.indexOf('Observaciones')], 'sin merge: la corrección la sustituye entera').toBe('');
  });

  it('🔴 la corrida, las piscinas y las guías se guardan como TEXTO (Sheets haría de «3-5» una fecha y de «0598» un número)', () => {
    const hoja = hojaFalsa([AU], { comoSheets: true });
    const g = gas({ 'Registro_Auditoria': hoja });
    expect(post(g, [fila({ Corrida: '0598', 'Piscina(s)': '3-5', 'Guía de remisión': '002001', 'Guía de despacho': '003001' })]).status).toBe('ok');
    const f = hoja.filas[1];
    expect([f[AU.indexOf('Corrida')], f[AU.indexOf('Piscina(s)')], f[AU.indexOf('Guía de remisión')], f[AU.indexOf('Guía de despacho')]])
      .toEqual(['0598', '3-5', '002001', '003001']);
  });

  it('se puede leer con ?p=rows', () => {
    const g = gas({ 'Registro_Auditoria': hojaFalsa([AU, fila({})]) });
    const r = g.leer({ p: 'rows', sheet: 'Registro_Auditoria' });
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0].Tipo).toBe('Cosecha');
  });
});

describe('GAS · B5 · la carrera de doPost: un envío no puede escribir dos veces lo mismo (2026-10-19)', () => {
  /* 🔴 B5 (2026-10-19, usuario). Medido en Control_Tanque: 945 parejas de filas repetidas, 926 a menos de 200 filas de su
     gemela y TODAS con una llave que casa —el upsert las habría fusionado si hubiera visto la de arriba—. Dos huecos:
     la marca del reqId se miraba ANTES de esperar el lock (un reintento del mismo envío, con el primero aún escribiendo,
     la pasaba) y el lock se soltaba sin SpreadsheetApp.flush() (el siguiente podía leer la hoja sin lo recién escrito).
     El arnés no puede intercalar dos ejecuciones: `alTomar` simula lo que pasó MIENTRAS se esperaba el lock. */
  const TQ = 'Maduración Tanques';
  const parte = () => conValores(TANQUES, { Fecha: '2026-10-19', Sala: 'Sala 5', Tanque: 7, 'Machos muertos': 3, Hora: '08:30', Parte: 1 });

  it('el fixture ejerce algo: sin marca, el mismo envío SÍ escribe su fila', () => {
    const hoja = hojaFalsa([TANQUES]);
    const g = gas({ [TQ]: hoja });
    expect(g.post({ sheetName: TQ, headers: TANQUES, rows: [parte()], reqId: 'R-B5' }).status).toBe('ok');
    expect(hoja.filas).toHaveLength(2);
  });

  it('🔴 el reintento que llega mientras el primero escribe: con el lock tomado ve su marca y NO escribe', () => {
    const hoja = hojaFalsa([TANQUES]);
    const g = gas({ [TQ]: hoja });
    g.candado.alTomar = () => { g.cache.set('idem_R-B5', '1'); };   // el primero terminó mientras éste esperaba
    const r = g.post({ sheetName: TQ, headers: TANQUES, rows: [parte()], reqId: 'R-B5' });
    expect(r).toMatchObject({ status: 'ok', dedup: true, appended: 0 });
    expect(hoja.filas, 'el reintento escribió otra vez').toHaveLength(1);
    expect(hoja.escrituras.filter((e) => e.startsWith('setValues'))).toEqual([]);
    expect(g.candado.soltado, 'y suelta el lock').toBe(g.candado.tomado);
  });

  it('🔴 lo escrito se compromete (flush) ANTES de soltar el lock; también al salir por la marca', () => {
    const g = gas({ [TQ]: hojaFalsa([TANQUES]) });
    g.post({ sheetName: TQ, headers: TANQUES, rows: [parte()], reqId: 'R-B5a' });
    expect(g.candado.orden.slice(-2)).toEqual(['flush', 'soltar']);
    g.candado.alTomar = () => { g.cache.set('idem_R-B5b', '1'); };
    g.post({ sheetName: TQ, headers: TANQUES, rows: [parte()], reqId: 'R-B5b' });
    expect(g.candado.orden.slice(-2)).toEqual(['flush', 'soltar']);
  });

  it('otro reqId (otro equipo) con el lock tomado SÍ escribe: la marca no tapa envíos distintos', () => {
    const hoja = hojaFalsa([TANQUES]);
    const g = gas({ [TQ]: hoja });
    g.candado.alTomar = () => { g.cache.set('idem_OTRO', '1'); };
    expect(g.post({ sheetName: TQ, headers: TANQUES, rows: [parte()], reqId: 'R-B5c' }).dedup).toBeUndefined();
    expect(hoja.filas).toHaveLength(2);
  });
});

describe('GAS · punto 4 (2026-12-30, usuario) · «ok» sólo cuando la hoja confirmó lo escrito', () => {
  /* Google aplica lo escrito al confirmar (flush). Si eso fallaba, el error se callaba en el finally: «ok», la marca puesta y la hoja sin la
     fila; el reintento, descartado por la marca. La hoja falsa deshace lo escrito cuando la confirmación falla. Cifras INVENTADAS. */
  const TQ = 'Maduración Tanques';
  const envio = (reqId) => ({ sheetName: TQ, headers: TANQUES, reqId, rows: [conValores(TANQUES, { Fecha: '2030-09-07', Sala: 'Sala 4', Tanque: 1, 'Machos muertos': 3 })] });
  const queFalla = (g, hoja) => { const antes = hoja.filas.map((f) => f.slice()); g.candado.alConfirmar = () => { hoja.filas.splice(0, hoja.filas.length, ...antes.map((f) => f.slice())); throw new Error('Service Spreadsheets failed'); }; };

  it('🔴 si la confirmación falla, contesta error, no marca el envío, suelta el lock y el reintento escribe', () => {
    const hoja = hojaFalsa([TANQUES]);
    const g = gas({ [TQ]: hoja });
    queFalla(g, hoja);
    expect(g.post(envio('R-4'))).toEqual({ status: 'error', message: 'Error interno. Intenta de nuevo.' });
    expect(hoja.filas, 'el fixture ejerce algo: la hoja no la tiene').toHaveLength(1);
    expect(g.cache.has('idem_R-4')).toBe(false);
    expect(g.leer({ p: 'verify', reqId: 'R-4' }).processed, 'y ?p=verify no lo da por hecho').toBe(false);
    expect(g.candado.soltado).toBe(g.candado.tomado);
    g.candado.alConfirmar = null;
    expect(g.post(envio('R-4'))).toMatchObject({ status: 'ok', appended: 1 });
    expect(hoja.filas).toHaveLength(2);
  });

  it('lo que va bien sigue igual: «ok», marcado, y el reintento no escribe otra vez', () => {
    const hoja = hojaFalsa([TANQUES]);
    const g = gas({ [TQ]: hoja });
    expect(g.post(envio('R-4b'))).toMatchObject({ status: 'ok', appended: 1 });
    expect(g.cache.get('idem_R-4b')).toBe('1');
    expect(g.post(envio('R-4b')).dedup).toBe(true);
    expect(hoja.filas).toHaveLength(2);
  });
});

/* 2026-10-28 (usuario, ronda 10, tarea 4) · 🔧 MANTENIMIENTO: las dos hojas nuevas, «Mantenimiento Trabajos» y
   «Mantenimiento Lecturas», por su ID (el último) y SIN merge —reenviar una ronda o un trabajo corregido lo sustituye—,
   con las HORAS como TEXTO y nacidas con su firma. Los envíos salen del MODELO REAL del motor (su bloque de engine.js,
   gemelo de ficha-mantenimiento.schema.js): si la cabecera del cliente y la firma del GAS no casan, esto lo ve. */
function modeloDeMantenimiento() {
  const desde = 'const MNT_TRAB_SHEET = "Mantenimiento Trabajos";';
  const i = engineSrc.indexOf(desde);
  const j = engineSrc.indexOf('/* ── fin del modelo de Mantenimiento ── */', i);
  if (i < 0 || j < 0) throw new Error('no se encontró el modelo de Mantenimiento en engine.js');
  const ctx = { sanitizeStr, isValidDate };   // A16 · `_mntEsDia` pide un día real, con la del motor
  createContext(ctx);
  new Script(engineSrc.slice(i, j) + '\n;globalThis.__m = { MNT_TRAB_HEADERS, MNT_LECT_HEADERS, buildMntTrabajoPayload, buildMntRondaPayload };')
    .runInContext(ctx);
  return ctx.__m;
}
describe('GAS · 🔧 Mantenimiento · Trabajos y Lecturas (2026-10-28)', () => {
  const MN = modeloDeMantenimiento();
  const trabajo = (v) => ({ id: 'MT-2026-10-21-a', fecha: '2026-10-21', equipo: 'BLW-03', tipo: 'Preventivo',
    actividad: 'Cambio de aceite', horometro: '927,30', estado: 'Completado', ...v });
  const ronda = (equipos, v) => ({ id: 'MR-2026-10-22-b', fecha: '2026-10-22', hora: '08:05', tecnico: 'Técnico A', equipos, ...v });
  const postT = (g, data) => g.post(MN.buildMntTrabajoPayload([{ data }]));
  const postR = (g, data) => g.post(MN.buildMntRondaPayload([{ data }]));
  const cT = (h) => MN.MNT_TRAB_HEADERS.indexOf(h);
  const cL = (h) => MN.MNT_LECT_HEADERS.indexOf(h);

  it('el fixture viene del motor: 17 y 10 columnas, el ID el último', () => {
    expect(MN.MNT_TRAB_HEADERS).toHaveLength(17);
    expect(MN.MNT_LECT_HEADERS).toHaveLength(10);
    expect(MN.MNT_TRAB_HEADERS.at(-1)).toBe('ID');
    expect(MN.MNT_LECT_HEADERS.at(-1)).toBe('ID');
  });

  it('🔴 Trabajos: permitida, NACE con su cabecera y reenviar CORRIGE la fila (sin duplicar y sin merge)', () => {
    const hojas = {};
    const g = gas(hojas);
    expect(postT(g, trabajo({ observaciones: 'Horómetro ESTIMADO' })).status).toBe('ok');
    expect(postT(g, trabajo({ id: 'MT-2026-10-21-b', actividad: 'Cambio de bandas', repuestos: 'Bandas', cantidad: '4' })).status).toBe('ok');
    const h = hojas['Mantenimiento Trabajos'];
    expect(h.filas[0]).toEqual(MN.MNT_TRAB_HEADERS);
    expect(h.filas).toHaveLength(3);
    expect(postT(g, trabajo({ horometro: '930' })).status).toBe('ok');
    expect(h.filas).toHaveLength(3);
    expect(h.filas[1][cT('Horómetro (h)')]).toBe(930);
    expect(h.filas[1][cT('Observaciones')], 'sin merge: la corrección la sustituye entera').toBe('');
    expect(h.filas[2][cT('Cantidad')]).toBe(4);
  });

  it('🔴 Lecturas: una fila por equipo; reenviar la MISMA ronda corrige sus filas', () => {
    const hojas = {};
    const g = gas(hojas);
    expect(postR(g, ronda({ 'BLW-02': { horometro: '1028,42', presion: '4' }, 'BLW-09': { horometro: '534,51' } })).status).toBe('ok');
    const h = hojas['Mantenimiento Lecturas'];
    expect(h.filas).toHaveLength(3);
    expect(postR(g, ronda({ 'BLW-02': { horometro: '1030', presion: '4' }, 'BLW-09': { horometro: '534,51', corriente: '61' } }, { hora: '09:00' })).status).toBe('ok');
    expect(h.filas, 'otra hora, la MISMA ronda: el ID no cambia').toHaveLength(3);
    expect(h.filas[1][cL('Horómetro (h)')]).toBe(1030);
    expect(h.filas[2][cL('Corriente (A)')]).toBe(61);
    expect(h.filas[2][cL('ID')]).toBe('MR-2026-10-22-b-BLW-09');
  });

  it('🔴 las HORAS se guardan como TEXTO (Sheets convertiría «08:05» en una hora de 1899)', () => {
    const lect = hojaFalsa([MN.MNT_LECT_HEADERS], { comoSheets: true });
    const trab = hojaFalsa([MN.MNT_TRAB_HEADERS], { comoSheets: true });
    const g = gas({ 'Mantenimiento Lecturas': lect, 'Mantenimiento Trabajos': trab });
    expect(postR(g, ronda({ 'BLW-01': { horometro: '1' } })).status).toBe('ok');
    expect(lect.filas[1][cL('Hora')]).toBe('08:05');
    expect(postT(g, trabajo({ horaInicio: '08:00', horaFin: '09:30' })).status).toBe('ok');
    expect(trab.filas[1][cT('Hora inicio')]).toBe('08:00');
    expect(trab.filas[1][cT('Hora fin')]).toBe('09:30');
    expect(trab.filas[1][cT('Parada (h)')]).toBe(1.5);
  });

  it('🔴 nacen con su FIRMA: un envío con la cabecera corrida no crea la hoja ni escribe', () => {
    const hojas = {};
    const g = gas(hojas);
    const p = MN.buildMntTrabajoPayload([{ data: trabajo() }]);
    const corrida = ['Unidad'].concat(p.headers);
    const r = g.post({ sheetName: p.sheetName, headers: corrida, rows: p.rows.map((f) => [''].concat(f)) });
    expect(r.status).toBe('error');
    expect(r.message).toContain('Esquema desactualizado');
    expect(hojas['Mantenimiento Trabajos']).toBeUndefined();
  });

  /* 2026-10-29 (usuario, ronda 12, Sesión A, tarea 3: «Sí, vigilarlas») · y la HOJA: las dos pueden nacer de pegar a mano
     los .tsv de la importación. Con una cabecera pegada corrida (aquí, sin «Tipo» / sin «Hora»), un envío al día ya no
     escribe cada dato en otra columna: se rechaza sin tocar la hoja y el aviso dice que lo viejo es la HOJA. */
  it('🔴 vigiladas: una HOJA con la cabecera corrida para el envío y no se toca', () => {
    for (const [p, cab] of [
      [MN.buildMntTrabajoPayload([{ data: trabajo() }]), MN.MNT_TRAB_HEADERS.filter((h) => h !== 'Tipo')],
      [MN.buildMntRondaPayload([{ data: ronda({ 'BLW-01': { horometro: '1' } }) }]), MN.MNT_LECT_HEADERS.filter((h) => h !== 'Hora')],
    ]) {
      const hoja = hojaFalsa([cab]);
      const r = gas({ [p.sheetName]: hoja }).post(p);
      expect(r.status, p.sheetName).toBe('error');
      expect(r.message).toContain('Esquema desactualizado');
      expect(r.message).toContain('la cabecera vieja es la de la HOJA');
      expect(hoja.escrituras, p.sheetName + ': no escribe nada').toEqual([]);
      expect(hoja.filas, p.sheetName).toEqual([cab]);
    }
  });

  it('«Mantenimiento Equipos» (la ficha técnica, a mano) NO se puede escribir desde fuera', () => {
    const g = gas({});
    expect(g.post({ sheetName: 'Mantenimiento Equipos', headers: ['Código'], rows: [['BLW-01']] }).message).toBe('Hoja no permitida');
  });

  it('se pueden leer con ?p=rows', () => {
    const g = gas({ 'Mantenimiento Trabajos': hojaFalsa([MN.MNT_TRAB_HEADERS, MN.buildMntTrabajoPayload([{ data: trabajo() }]).rows[0]]) });
    const r = g.leer({ p: 'rows', sheet: 'Mantenimiento Trabajos' });
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0].Equipo).toBe('BLW-03');
  });
});

/* 2026-12-25 (usuario: «Nueva ficha.xlsx») · 🧰 EQUIPOS del As. Técnico: «Equipos AsT», una fila por suceso, por su ID y sin merge. */
describe('GAS · 🧰 Equipos AsT (2026-12-25)', () => {
  const iC = EQA_HEADERS.indexOf('Código'), iD = EQA_HEADERS.indexOf('Departamento');
  const alta = (d) => eqaSuceso({ registro: 'Alta', fecha: '2026-01-05', hora: '08:05', id: 'EV1', eqId: 'EQ1', orden: 1, quien: 'Q', equipo: 'Microscopio', codigo: '44348', depto: '117', estado: 'Estable', ...d }, null);
  it('🔴 nace con su cabecera; corregir un suceso lo sustituye y otro se añade', () => {
    const hojas = {}, g = gas(hojas);
    expect(g.post(buildEqaPayload([alta({ detalle: 'a' })])).status).toBe('ok');
    expect(g.post(buildEqaPayload([alta({ id: 'EV2', eqId: 'EQ2', codigo: 'B' })])).status).toBe('ok');
    expect(g.post(buildEqaPayload([alta({ codigo: '9' })])).status).toBe('ok');
    const h = hojas['Equipos AsT'];
    expect(h.filas[0]).toEqual(EQA_HEADERS);
    expect(h.filas).toHaveLength(3);
    expect(String(h.filas[1][iC])).toBe('9');
    expect(h.filas[1][EQA_HEADERS.indexOf('Detalle')], 'sin merge').toBe('');
  });
  it('🔴 códigos, áreas y horas quedan como TEXTO, tal cual', () => {
    const h = hojaFalsa([EQA_HEADERS], { comoSheets: true });
    expect(gas({ 'Equipos AsT': h }).post(buildEqaPayload([alta({ codigo: '0813' })])).status).toBe('ok');
    expect([h.filas[1][iC], h.filas[1][iD], h.filas[1][1]]).toEqual(['0813', '117', '08:05']);
  });
  it('🔴 firmada y vigilada: con la cabecera de la hoja corrida no escribe nada', () => {
    const cab = EQA_HEADERS.filter((x) => x !== 'Marca'), h = hojaFalsa([cab]);
    const r = gas({ 'Equipos AsT': h }).post(buildEqaPayload([alta()]));
    expect(r.status).toBe('error');
    expect(r.message).toContain('la cabecera vieja es la de la HOJA');
    expect(h.escrituras).toEqual([]);
  });
  it('se puede leer con ?p=rows, y vuelve al mismo suceso', () => {
    const s = alta();
    const r = gas({ 'Equipos AsT': hojaFalsa([EQA_HEADERS, buildEqaPayload([s]).rows[0]]) }).leer({ p: 'rows', sheet: 'Equipos AsT' });
    expect(eqaDesdeFila(r.rows[0])).toEqual(s);
  });
});

/* T8.7 (revisión del 15-11; pauta del 24-11) · upsertRows y upsertMadRows fusionaban cada fila contra lo que había ANTES en la hoja:
   con dos filas de la MISMA llave en un envío, la segunda borraba lo que sólo traía la primera. Ahora la segunda parte de la primera. */
describe('T8.7 · dos filas de la misma llave en un envío no se pisan', () => {
  it('🔴 Maduración Lotes (upsertMadRows): las dos aportan lo suyo a la fila existente', () => {
    const H_ = MAD_DESOVE_HEADERS;
    const hoja = hojaFalsa([H_, conValores(H_, { Fecha: '2026-09-07', Lote: 'BP', 'Código genético': 'CG1', Desoves: 5 })]);
    const g = gas({ 'Maduración Lotes': hoja });
    const r = g.post({ sheetName: 'Maduración Lotes', headers: H_, rows: [
      conValores(H_, { Fecha: '2026-09-07', Lote: 'BP', 'Código genético': 'CG1', 'Total de huevos': 100 }),
      conValores(H_, { Fecha: '2026-09-07', Lote: 'BP', 'Código genético': 'CG1', 'Hembras no viables': 3 }),
    ] });
    expect(r.status).toBe('ok');
    const fila = hoja.filas[1], col = (h) => fila[H_.indexOf(h)];
    expect([col('Desoves'), col('Total de huevos'), col('Hembras no viables')]).toEqual([5, 100, 3]);
  });
});

/* ── 📦 Insumos de Maduración (2026-12-04, usuario) · REEMPLAZO por (Fecha · Turno) ──
   Decisión del usuario: volver a guardar un día y turno lo CORRIGE sin duplicar. El cliente manda el turno ENTERO; el GAS
   borra las filas de esa (Fecha · Turno) y escribe las nuevas. El otro turno y los otros días no se tocan. Cifras inventadas. */
describe('GAS · 📦 Maduración Insumos', () => {
  const envio = (turno, usos, fecha = '2026-09-04') => ({ sheetName: 'Maduración Insumos', headers: MAD_INS_HEADERS,
    rows: buildInsRows({ fecha, turno, responsable: 'R', usos }) });
  const enHoja = (h) => h.filas.slice(1).map((f) => [String(f[0]).slice(0, 10), f[1], f[4], f[6], f[7]]);

  it('🔴 está permitida y NACE con sus cabeceras; dos usos del mismo producto son dos filas', () => {
    const hojas = {};
    const r = gas(hojas).post(envio('Matutino', [{ producto: 'Trilon B', cantidad: '840', uso: 'desove' }, { producto: 'Trilon B', cantidad: '360', uso: 'reservorio' }]));
    expect(r.status, r.message).toBe('ok');
    expect(hojas['Maduración Insumos'].filas[0]).toEqual(MAD_INS_HEADERS);
    expect(enHoja(hojas['Maduración Insumos'])).toEqual([
      ['2026-09-04', 'Matutino', 'Trilon B', 840, 'desove'], ['2026-09-04', 'Matutino', 'Trilon B', 360, 'reservorio']]);
  });

  it('🔴 re-guardar el turno lo REEMPLAZA entero (un uso quitado desaparece); el otro turno y el otro día se quedan', () => {
    const g = gas({});
    g.post(envio('Matutino', [{ producto: 'Trilon B', cantidad: '840' }, { producto: 'Trilon B', cantidad: '360' }, { producto: 'Fundas', cantidad: '20' }]));
    g.post(envio('Nocturno', [{ producto: 'Cloro líquido', cantidad: '100' }]));
    g.post(envio('Matutino', [{ producto: 'Formol', cantidad: '5' }], '2026-09-05'));
    const r = g.post(envio('Matutino', [{ producto: 'Trilon B', cantidad: '900', uso: 'corregido' }]));
    expect(r.status, r.message).toBe('ok');
    expect(enHoja(g.hojas['Maduración Insumos']).sort()).toEqual([
      ['2026-09-04', 'Matutino', 'Trilon B', 900, 'corregido'],
      ['2026-09-04', 'Nocturno', 'Cloro líquido', 100, ''],
      ['2026-09-05', 'Matutino', 'Formol', 5, ''],
    ].sort());
  });

  it('la fecha que Sheets guardó como FECHA casa con la del envío (no se duplica el turno)', () => {
    const g = gas({});
    const hoja = hojaFalsa([MAD_INS_HEADERS, [g.fecha(4), 'Matutino', 'R', 'Químicos', 'Alcohol', 'mL', 50, '', 'x']]);
    g.hojas['Maduración Insumos'] = hoja;
    const r = g.post(envio('Matutino', [{ producto: 'Alcohol', cantidad: '60' }]));
    expect(r.status, r.message).toBe('ok');
    expect(hoja.filas.slice(1).map((f) => f[6])).toEqual([60]);
  });

  // 2026-12-10 noche (usuario) · el registro de PERIODO («Fecha hasta», columna 9) es aparte de los de cada día.
  it('🔴 un periodo no pisa el día que empieza igual, y re-guardar el periodo lo reemplaza sólo a él', () => {
    const g = gas({});
    g.post(envio('Matutino', [{ producto: 'Formol', cantidad: '5' }]));
    const per = (cant) => ({ sheetName: 'Maduración Insumos', headers: MAD_INS_HEADERS,
      rows: buildInsRows({ fecha: '2026-09-04', hasta: '2026-09-09', turno: 'Matutino', responsable: 'R', usos: [{ producto: 'Formol', cantidad: cant }] }) });
    expect(g.post(per('40')).status).toBe('ok');
    expect(g.post(per('45')).status).toBe('ok');
    const filas = g.hojas['Maduración Insumos'].filas.slice(1).map((f) => [String(f[0]).slice(0, 10), String(f[9] == null ? '' : f[9]).slice(0, 10), f[6]]);
    expect(filas.sort()).toEqual([['2026-09-04', '', 5], ['2026-09-04', '2026-09-09', 45]].sort());
    // y re-guardar el día no toca el periodo
    g.post(envio('Matutino', [{ producto: 'Formol', cantidad: '6' }]));
    expect(g.hojas['Maduración Insumos'].filas.slice(1).map((f) => f[6]).sort()).toEqual([45, 6].sort());
  });
  it('🔴 la hoja que ya existe con 9 columnas (la de producción) gana la cabecera «Fecha hasta» con el primer periodo', () => {
    const g = gas({});
    g.post({ sheetName: 'Maduración Insumos', headers: MAD_INS_HEADERS.slice(0, 9),
      rows: buildInsRows({ fecha: '2026-09-04', turno: 'Matutino', responsable: 'R', usos: [{ producto: 'Formol', cantidad: '5' }] }).map((r) => r.slice(0, 9)) });
    expect(g.hojas['Maduración Insumos'].filas[0]).toEqual(MAD_INS_HEADERS.slice(0, 9));
    expect(g.post({ sheetName: 'Maduración Insumos', headers: MAD_INS_HEADERS,
      rows: buildInsRows({ fecha: '2026-09-04', hasta: '2026-09-09', turno: 'Matutino', responsable: 'R', usos: [{ producto: 'Formol', cantidad: '40' }] }) }).status).toBe('ok');
    const h = g.hojas['Maduración Insumos'].filas;
    expect(h[0]).toEqual(MAD_INS_HEADERS);
    expect(h.slice(1).map((f) => [f[6], String(f[9] == null ? '' : f[9]).slice(0, 10)]).sort()).toEqual([[40, '2026-09-09'], [5, '']].sort());
  });
  it('🔴 un envío de 9 columnas (un equipo sin actualizar) reemplaza su día como siempre, sin tocar el periodo', () => {
    const g = gas({});
    g.post({ sheetName: 'Maduración Insumos', headers: MAD_INS_HEADERS,
      rows: buildInsRows({ fecha: '2026-09-04', hasta: '2026-09-09', turno: 'Matutino', responsable: 'R', usos: [{ producto: 'Formol', cantidad: '40' }] }) });
    g.post(envio('Matutino', [{ producto: 'Formol', cantidad: '5' }]));
    const viejo = (cant) => ({ sheetName: 'Maduración Insumos', headers: MAD_INS_HEADERS.slice(0, 9),
      rows: buildInsRows({ fecha: '2026-09-04', turno: 'Matutino', responsable: 'R', usos: [{ producto: 'Formol', cantidad: cant }] }).map((r) => r.slice(0, 9)) });
    expect(g.post(viejo('7')).status).toBe('ok');
    expect(g.hojas['Maduración Insumos'].filas.slice(1).map((f) => f[6]).sort()).toEqual([40, 7].sort());
  });

  it('🔴 una cabecera sin «Cantidad» en la 7 se rechaza y la hoja NO nace', () => {
    const hojas = {};
    const cab = MAD_INS_HEADERS.filter((h) => h !== 'Unidad');
    const r = gas(hojas).post({ sheetName: 'Maduración Insumos', headers: cab, rows: [cab.map(() => 'x')] });
    expect(r.status).toBe('error');
    expect(r.message).toContain('columna 7');
    expect(hojas['Maduración Insumos']).toBeUndefined();
  });
});

describe('GAS · 🧪 Insumos Algas (Lab. Algas, 2026-12-04)', () => {
  const corrida = (c, prod = '150', tecnico = 'R') => {
    const m = algInsNuevo('2026-12-04');
    m.corrida = c; m.modulos = ['4']; m.tecnico = tecnico;
    m.dias = [{ prod, veces: '2', tw: '2', tn: '40' }];
    return { sheetName: 'Insumos Algas', headers: ALG_INS_HEADERS, rows: algInsBuildRows(m) };
  };
  const cols = (h) => h.filas.slice(1);
  const prodDe = (h, c) => cols(h).filter((f) => String(f[0]) === c && f[4] === 'Día' && f[6] === 'Fundas de producción').map((f) => f[8]);

  it('🔴 está permitida y NACE con sus cabeceras; la corrida entera son sus filas', () => {
    const hojas = {};
    const e = corrida('577');
    const r = gas(hojas).post(e);
    expect(r.status, r.message).toBe('ok');
    expect(hojas['Insumos Algas'].filas[0]).toEqual(ALG_INS_HEADERS);
    expect(cols(hojas['Insumos Algas'])).toHaveLength(e.rows.length);
  });

  it('🔴 re-guardar una corrida la REEMPLAZA entera; las otras corridas se quedan', () => {
    const g = gas({});
    g.post(corrida('577', '150'));
    g.post(corrida('578', '90'));
    const r = g.post(corrida('577', '120', 'Corrige'));
    expect(r.status, r.message).toBe('ok');
    const h = g.hojas['Insumos Algas'];
    expect(prodDe(h, '577')).toEqual([120]);
    expect(prodDe(h, '578')).toEqual([90]);
    expect(cols(h).filter((f) => String(f[0]) === '577').every((f) => f[2] === 'Corrige')).toBe(true);
    expect(cols(h)).toHaveLength(corrida('577', '120').rows.length + corrida('578', '90').rows.length);
  });

  it('🔴 la Corrida va como TEXTO: «0577» no pierde el cero y vuelve a casar al re-guardar', () => {
    const hoja = hojaFalsa([ALG_INS_HEADERS], { comoSheets: true });
    const g = gas({ 'Insumos Algas': hoja });
    expect(g.post(corrida('0577', '150')).status).toBe('ok');
    expect(g.post(corrida('0577', '120')).status).toBe('ok');
    expect(new Set(cols(hoja).map((f) => f[0]))).toEqual(new Set(['0577']));
    expect(prodDe(hoja, '0577')).toEqual([120]);
  });

  it('🔴 25-12 · la Corrida y los Módulos quedan como TEXTO: ningún formato de fecha los pisa después (la 610 salía 01/09/1901)', () => {
    const g = gas({});
    expect(g.post(corrida('610')).status).toBe('ok');
    expect(g.post(corrida('610', '120')).status).toBe('ok');
    const h = g.hojas['Insumos Algas'];
    const ultimo = (col) => h.formatos.filter(([, c, , nC]) => col >= c && col < c + nC).pop()[4];
    expect([ultimo(1), ultimo(2)]).toEqual(['@', '@']);
    expect(prodDe(h, '610')).toEqual([120]);
  });

  it('🔴 una cabecera sin «Valor» en la 9 se rechaza y la hoja NO nace', () => {
    const hojas = {};
    const cab = ALG_INS_HEADERS.filter((h) => h !== 'Unidad');
    const r = gas(hojas).post({ sheetName: 'Insumos Algas', headers: cab, rows: [cab.map(() => 'x')] });
    expect(r.status).toBe('error');
    expect(r.message).toContain('columna 9');
    expect(hojas['Insumos Algas']).toBeUndefined();
  });
});
