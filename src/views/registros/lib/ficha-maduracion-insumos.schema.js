/* ============================================================
   REGISTROS · esquema de la ficha «Insumos» de Maduración (2026-12-04, usuario)

   Registro DIARIO de lo que se consume en cada jornada, para toda el área (sin sala: dónde se usó lo dice
   el «Uso»). Decisiones del usuario, por consulta, el 04-12:
     · por TURNO (Matutino / Nocturno), uno a la vez en la ficha;
     · UNA FILA POR USO: el mismo producto puede usarse varias veces en el mismo turno (Trilon B 840 g para
       los tanques de desove y 360 g para el reservorio), y cada uso es su propia fila;
     · «Uso» opcional; «Responsable» obligatorio, uno por turno;
     · volver a guardar un día y turno lo REEMPLAZA entero (el GAS borra las filas de esa Fecha · Turno y
       escribe las nuevas): se corrige sin duplicar;
     · el Excel saca sólo los productos con registro (son las únicas filas que existen).
   Modelo PURO — sin DOM, sin localStorage, sin red. El monolito lleva su copia inline (la paridad la ata).
   ============================================================ */

import { sanitizeStr } from '../../../core/trovan.js';

export const MAD_INS_SHEET = 'Maduración Insumos';
export const MAD_INS_TURNOS = ['Matutino', 'Nocturno'];
export const MAD_INS_TIPOS = ['Químicos', 'Utilitarios'];

/** El catálogo, en el orden en que lo dio el usuario, con su unidad. Nombres corregidos con su OK (04-12): Vitamina C,
 *  Peróxido, P24 en galones, Ácido nítrico en mL y «Treflam» (el nombre de Tratamientos). Las unidades que faltaban, también
 *  suyas: Full Calcio, Full Magnesio y Full Potasio en kg («Los tres en kg»); Bacmil, Lactosac, Lipofeed, Complex B, Aqua
 *  Booster y Garligano en L. */
export const MAD_INS_CATALOGO = [
  { p: 'Cloro líquido', u: 'mL', t: 'Químicos' },
  { p: 'Trilon B', u: 'g', t: 'Químicos' },
  { p: 'Argentine', u: 'mL', t: 'Químicos' },
  { p: 'Treflam', u: 'mL', t: 'Químicos' },
  { p: 'Agua dulce', u: 'TN', t: 'Químicos' },
  { p: 'Detergente', u: 'g', t: 'Químicos' },
  { p: 'Vitamina C', u: 'g', t: 'Químicos' },
  { p: 'Alcohol', u: 'mL', t: 'Químicos' },
  { p: 'Formol', u: 'mL', t: 'Químicos' },
  { p: 'Cooper', u: 'mL', t: 'Químicos' },
  { p: 'P24', u: 'gal', t: 'Químicos' },
  { p: 'Carbonato de calcio', u: 'g', t: 'Químicos' },
  { p: 'Thiosulfato de sodio', u: 'g', t: 'Químicos' },
  { p: 'Ácido nítrico', u: 'mL', t: 'Químicos' },
  { p: 'Agua purificada', u: 'botella', t: 'Químicos' },
  { p: 'Prokura (shrimp live)', u: 'g', t: 'Químicos' },
  { p: 'Peróxido', u: 'mL', t: 'Químicos' },
  { p: 'Full Calcio', u: 'kg', t: 'Químicos' },
  { p: 'Full Magnesio', u: 'kg', t: 'Químicos' },
  { p: 'Full Potasio', u: 'kg', t: 'Químicos' },
  { p: 'Bicarbonato', u: 'kg', t: 'Químicos' },
  { p: 'EM-1', u: 'kg', t: 'Químicos' },
  { p: 'Bacmil', u: 'L', t: 'Químicos' },
  { p: 'Lactosac', u: 'L', t: 'Químicos' },
  { p: 'Lipofeed', u: 'L', t: 'Químicos' },
  { p: 'Complex B', u: 'L', t: 'Químicos' },
  { p: 'Aqua Booster', u: 'L', t: 'Químicos' },
  { p: 'Garligano', u: 'L', t: 'Químicos' },
  { p: 'Metabisulfito', u: 'g', t: 'Químicos' },
  { p: 'Cartones', u: 'ud', t: 'Utilitarios' },
  { p: 'Fundas', u: 'ud', t: 'Utilitarios' },
  { p: 'Ligas', u: 'kg', t: 'Utilitarios' },
  { p: 'Cilindro de oxígeno', u: 'ud', t: 'Utilitarios' },
];

export const MAD_INS_COLUMNS = [
  { h: 'Fecha', k: 'fecha' }, { h: 'Turno', k: 'turno' }, { h: 'Responsable', k: 'responsable' }, { h: 'Tipo', k: 'tipo' },
  { h: 'Producto', k: 'producto' }, { h: 'Unidad', k: 'unidad' }, { h: 'Cantidad', k: 'cantidad' }, { h: 'Uso', k: 'uso' },
  { h: 'ID', k: 'id' },   // ⚠ el último de los de SIEMPRE, como en las demás hojas de Maduración…
  // …y «Fecha hasta» (10-12 noche) DETRÁS, para no correr el ID de las filas que ya existen. Vacía = un día; con fecha = un
  // registro de todo el periodo. El GAS reemplaza por (Fecha · Turno · Fecha hasta).
  { h: 'Fecha hasta', k: 'hasta' },
];
export const MAD_INS_HEADERS = MAD_INS_COLUMNS.map((c) => c.h);

const _norm = (s) => String(s == null ? '' : s).trim().replace(/\s+/g, ' ').toLowerCase();

/** El renglón del catálogo de un producto (sin distinguir mayúsculas ni espacios), o null. */
export function insProducto(nombre) {
  const n = _norm(nombre);
  for (let i = 0; i < MAD_INS_CATALOGO.length; i++) if (_norm(MAD_INS_CATALOGO[i].p) === n) return MAD_INS_CATALOGO[i];
  return null;
}

/** La cantidad tecleada: un número > 0 (admite la coma decimal), o null. «» → null; lo que no es número → NaN. */
export function insCantidad(v) {
  const s = String(v == null ? '' : v).trim().replace(/\s+/g, '');
  if (s === '') return null;
  const t = (s.indexOf(',') !== -1 && s.indexOf('.') === -1) ? s.replace(',', '.') : s;
  if (!/^\d+(\.\d+)?$/.test(t) && !/^\.\d+$/.test(t)) return NaN;
  return Number(t);
}

/** Una fecha de la hoja (Date, «yyyy-mm-dd…» o «dd/mm/yyyy») como «yyyy-mm-dd»; «» si no lo es. */
export function insFechaIso(v) {
  if (v instanceof Date && !isNaN(v.getTime())) {
    return v.getFullYear() + '-' + ('0' + (v.getMonth() + 1)).slice(-2) + '-' + ('0' + v.getDate()).slice(-2);
  }
  const s = String(v == null ? '' : v).trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return m[1] + '-' + m[2] + '-' + m[3];
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
  return '';
}

function _fechaValida(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s || ''))) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

const _TURNO_TAG = { Matutino: 'M', Nocturno: 'N' };
function _slug(p) {
  return String(p).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, '');
}
/** ID de la fila: fecha (y «_hasta» si es un periodo) · turno · producto · n.º del uso de ese producto en el turno (1, 2…). */
export function insId(fecha, turno, producto, n, hasta) {
  return String(fecha) + (hasta ? '_' + hasta : '') + '-' + (_TURNO_TAG[turno] || 'X') + '-' + _slug(producto) + '-' + n;
}
/** La «Fecha hasta» de una fila de la hoja, como «yyyy-mm-dd»; «» = un solo día. */
export function insHastaIso(r) { return r ? insFechaIso(r['Fecha hasta']) : ''; }
export const MAD_INS_MAX_DIAS = 31;

/** model = { fecha, turno, responsable, usos: [{ producto, cantidad, uso }] }. Una fila por uso con producto CONOCIDO y
 *  cantidad válida, en el orden del catálogo (y, dentro de un producto, en el que se teclearon). */
export function buildInsRows(model) {
  const m = model || {};
  const fecha = sanitizeStr(m.fecha, 10), turno = sanitizeStr(m.turno, 20), resp = sanitizeStr(m.responsable, 60), hasta = sanitizeStr(m.hasta, 10);
  const por = {};
  (Array.isArray(m.usos) ? m.usos : []).forEach((u) => {
    const x = u || {}, c = insProducto(x.producto), q = insCantidad(x.cantidad);
    if (!c || q === null || !(q > 0)) return;
    (por[c.p] = por[c.p] || []).push({ q, uso: sanitizeStr(x.uso, 300) });
  });
  const rows = [];
  MAD_INS_CATALOGO.forEach((c) => {
    (por[c.p] || []).forEach((u, i) => {
      rows.push([fecha, turno, resp, c.t, c.p, c.u, u.q, u.uso, insId(fecha, turno, c.p, i + 1, hasta), hasta]);
    });
  });
  return rows;
}

export function buildInsPayload(model) {
  return { sheetName: MAD_INS_SHEET, headers: MAD_INS_HEADERS.slice(), rows: buildInsRows(model) };
}

/** ERROR impide guardar; AVISO deja guardar. Un renglón sin cantidad ni uso se ignora. */
export function validarIns(model) {
  const m = model || {};
  const errores = [], avisos = [];
  if (!_fechaValida(m.fecha)) errores.push('Falta la fecha, o no es válida.');
  const hasta = String(m.hasta == null ? '' : m.hasta).trim();
  if (hasta) {
    if (!_fechaValida(hasta)) errores.push('La fecha «hasta» no es válida.');
    else if (_fechaValida(m.fecha) && hasta <= m.fecha) errores.push('La fecha «hasta» tiene que ser posterior a la fecha de inicio (para un solo día, déjala vacía).');
    else if (_fechaValida(m.fecha) && (Date.parse(hasta) - Date.parse(m.fecha)) / 86400000 + 1 > MAD_INS_MAX_DIAS) errores.push('El periodo pasa de ' + MAD_INS_MAX_DIAS + ' días.');
  }
  if (MAD_INS_TURNOS.indexOf(m.turno) === -1) errores.push('Elige el turno (Matutino o Nocturno).');
  if (sanitizeStr(m.responsable, 60) === '') errores.push('Falta el responsable del turno.');
  let validos = 0;
  (Array.isArray(m.usos) ? m.usos : []).forEach((u) => {
    const x = u || {}, c = insProducto(x.producto), q = insCantidad(x.cantidad), uso = sanitizeStr(x.uso, 300);
    const nombre = c ? c.p + ' (' + c.u + ')' : '«' + sanitizeStr(x.producto, 60) + '»';
    if (q === null && uso === '') return;
    if (!c) { errores.push(nombre + ' no está en el catálogo.'); return; }
    if (q === null) { errores.push(nombre + ': tiene uso pero falta la cantidad.'); return; }
    if (!(q > 0)) { errores.push(nombre + ': la cantidad «' + sanitizeStr(x.cantidad, 20) + '» no es un número mayor que 0.'); return; }
    validos++;
  });
  if (!validos && !errores.length) errores.push('No hay ningún insumo con cantidad que registrar.');
  return { errores, avisos };
}

/** Lo guardado en la hoja para un día y turno, como lo pinta la ficha: { responsable, usos }. Las filas llegan como objetos
 *  por cabecera (las de la exportación o del GAS). Sin filas de ese día y turno → null. */
export function insDesdeHoja(filas, fecha, turno, hasta) {
  const h = String(hasta || '');
  const mias = (filas || []).filter((r) => r && insFechaIso(r.Fecha) === fecha && String(r.Turno || '').trim() === turno && insHastaIso(r) === h);
  if (!mias.length) return null;
  const usos = mias.map((r) => ({ producto: String(r.Producto || '').trim(), cantidad: String(r.Cantidad == null ? '' : r.Cantidad).trim(), uso: String(r.Uso || '').trim() }));
  const resp = mias.map((r) => String(r.Responsable || '').trim()).filter(Boolean)[0] || '';
  return { responsable: resp, usos };
}

/* 2026-12-10 (usuario) · LOS NOMBRES EN EL EXCEL: «los insumos se modifiquen a estos nombres» (su lista), sólo en el Excel; la
   ficha y la hoja siguen con los de siempre. Emparejados con su OK: Cloro líquido = hipoclorito, Cilindro de oxígeno = la carga
   de Oxicamarón, Full Calcio = Full Camarón Calcium, Peróxido = el de hidrógeno 50 %, Cartones = Master Vanoni. Los que no
   están en su lista salen con su nombre. «Metabisulfito» es nuevo en el catálogo (Químicos, g; su OK). */
export const MAD_INS_EXCEL_NOMBRE = {
  'Cloro líquido': 'HIPOCLORITO DE SODIO', 'Trilon B': 'TRILON B', Argentine: 'ARGENTYNE', 'Agua dulce': 'AGUA DULCE',
  'Vitamina C': 'VITAMINA C', Formol: 'FORMOL', P24: 'CAL P24', 'Carbonato de calcio': 'CARBONATO DE CALCIO',
  'Thiosulfato de sodio': 'THIOSULFATO DE SODIO', 'Prokura (shrimp live)': 'PROKURA', 'Peróxido': 'PEROXIDO DE HIDROGENO 50% 35kg',
  'Full Calcio': 'FULL CAMARON CALCIUM', 'EM-1': 'EM 1', 'Complex B': 'COMPLEX-B FORTE', Metabisulfito: 'METABISULFITO',
  Cartones: 'MASTER VANONI 20KG SIN FRANJA', Fundas: 'FUNDA LARVERA (19 X 33*** ESPESOR 2.00MIC', Ligas: 'LIGAS',
  'Cilindro de oxígeno': 'CARGA DE OXICAMARON 10.5 MT3 X50S',
};
/** El nombre de un producto del catálogo en el Excel (el suyo si no tiene otro). */
export function insNombreExcel(p) { return Object.prototype.hasOwnProperty.call(MAD_INS_EXCEL_NOMBRE, p) ? MAD_INS_EXCEL_NOMBRE[p] : p; }

/* 2026-12-10 (usuario) · EL EXCEL DEL DÍA, por producto: «se descargue y permita su descarga cuando se tenga relleno y guardado
   los registros de ambos turnos de un día» y «solo saldrán los insumos con el valor total de la jornada matutina y nocturna en
   dos columnas a lado y al final de las mismas una diciendo total». Decisiones del usuario: guardado = EN LA HOJA (lo que sigue
   en la cola de un equipo no cuenta); columnas Producto · Unidad · Matutino · Nocturno · Total. Un turno «guardado» es uno con
   al menos un insumo con cantidad ese día. `faltan`: los turnos que no lo están (con alguno, no hay Excel). */
export const MAD_INS_EXCEL_DIA_CAB = ['Producto', 'Unidad', ...MAD_INS_TURNOS, 'Total'];
export function insExcelDiaFilas(filas, fecha) {
  const orden = {};
  MAD_INS_CATALOGO.forEach((c, i) => { orden[c.p] = i; });
  const por = {}, claves = [], con = {};
  (filas || []).forEach((r) => {
    if (!r || insFechaIso(r.Fecha) !== fecha || insHastaIso(r)) return;   // un registro de periodo no es de un día
    const t = MAD_INS_TURNOS.indexOf(String(r.Turno || '').trim()), q = insCantidad(r.Cantidad);
    if (t === -1 || q === null || !(q > 0)) return;
    con[t] = true;
    const c = insProducto(r.Producto), p = c ? c.p : String(r.Producto || '').trim(), u = c ? c.u : String(r.Unidad || '').trim(), k = p + '|' + u;
    if (!por[k]) { por[k] = { p, u, o: c ? orden[c.p] : 999, q: MAD_INS_TURNOS.map(() => 0) }; claves.push(k); }
    por[k].q[t] += q;
  });
  const r3 = (x) => Math.round(x * 1000) / 1000;
  const out = claves.map((k) => por[k]).sort((a, b) => (a.o - b.o) || (a.p < b.p ? -1 : a.p > b.p ? 1 : 0))
    .map((x) => [insNombreExcel(x.p), x.u, ...x.q.map(r3), r3(x.q.reduce((a, b) => a + b, 0))]);
  return { faltan: MAD_INS_TURNOS.filter((_t, i) => !con[i]), filas: out };
}

/** Lo que va al Excel: sólo filas con cantidad, ordenadas por fecha, turno y catálogo. Entran filas-objeto (la hoja). */
export const MAD_INS_EXCEL_CAB = ['Fecha', 'Fecha hasta', 'Turno', 'Responsable', 'Tipo', 'Producto', 'Unidad', 'Cantidad', 'Uso'];
export function insExcelFilas(filas, desde, hasta) {
  const orden = {};
  MAD_INS_CATALOGO.forEach((c, i) => { orden[c.p] = i; });
  const out = [];
  (filas || []).forEach((r, i) => {
    if (!r) return;
    const f = insFechaIso(r.Fecha), q = insCantidad(r.Cantidad);
    if (!f || q === null || !(q > 0)) return;
    const h = insHastaIso(r);
    if ((desde && (h || f) < desde) || (hasta && f > hasta)) return;   // un periodo entra si se cruza con el rango
    const c = insProducto(r.Producto);
    out.push({ i, f, t: MAD_INS_TURNOS.indexOf(String(r.Turno || '').trim()), o: c ? orden[c.p] : 999,
      fila: [f, h, String(r.Turno || '').trim(), String(r.Responsable || '').trim(), c ? c.t : String(r.Tipo || '').trim(),
        c ? insNombreExcel(c.p) : String(r.Producto || '').trim(), c ? c.u : String(r.Unidad || '').trim(), q, String(r.Uso || '').trim()] });
  });
  out.sort((a, b) => (a.f < b.f ? -1 : a.f > b.f ? 1 : (a.t - b.t) || (a.o - b.o) || (a.i - b.i)));
  return out.map((x) => x.fila);
}
