/* ============================================================
   CALENDARIO DE PRODUCCIÓN (corrida → mes) — capa pura, sin DOM
   Define el "mes interno" como un rango contiguo de corridas y agrega por
   módulo+corrida la siembra/cosecha/PL-g/supervivencia. Compartido por las
   vistas Supervisor, Larvicultura, Revisiones, Algas, Microbiología y
   Visitante (antes vivía en views/supervisor/prodOmarsa.js, lo que acoplaba
   5 vistas a un módulo de otra vista).

   Agregación por tanque del módulo+corrida:
     · Siembra  = Σ primera población REAL (>0) de cada tanque
     · Cosecha  = Σ última población registrada de cada tanque (honra el 0)
     · PL/g (manual) = promedio del último PL/g manual de cada tanque
     · PL/g (Larvia) = ídem con la columna «Plg» (biometría LARVIA, registrada a diario)
     · Supervivencia = Σ última pob. / Σ primera pob. × 100, sólo de los tanques con un conteo
       posterior al de su siembra (A22, 2026-11-06; la regla oficial, como el Supervisor)

   Mes interno definido por su corrida inicial: los de MESES_PROD y, tras el último, uno cada MONTH_SPAN corridas.
   ============================================================ */
import { store } from './store.js';
import { getField, parseNum, F, isLarviculturaRow, sinFuturas, PLGM_KEYS, PLG_KEYS } from './fields.js';
import { parseAnyDate, finDeHoy } from './dates.js';
import { natCmp } from './util.js';

// ▼▼ EDITAR AQUÍ sólo si un mes no empieza 6 corridas después del anterior: añade { label, desde: <corrida inicial> } ▼▼
// Los meses siguientes al último se generan solos (ver MONTH_SPAN, abajo); no hace falta tocar esto cada mes.
// (la corrida inicial es la de los módulos 6-7; el mes cierra con la de los módulos 9-10).
const MESES_PROD = [
  { label: 'Enero',   desde: 544 },
  { label: 'Febrero', desde: 549 },
  { label: 'Marzo',   desde: 555 },
  { label: 'Abril',   desde: 561 },
  { label: 'Mayo',    desde: 567 },
  { label: 'Junio',   desde: 573 },
];

// Auto-extensión de meses: a partir del último mes definido en MESES_PROD, los
// meses siguientes se generan automáticamente cada MONTH_SPAN corridas (patrón
// observado: +6). Así un mes nuevo (p. ej. Julio = 579) NO cae dentro del anterior
// sin tener que editar MESES_PROD. Si el patrón cambia, basta fijar el mes en MESES_PROD.
const MONTH_SPAN = 6;
const MONTH_NAMES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

// ── Memos por identidad de store.globalData ───────────────────────────────
// Este módulo lo comparten 6 vistas (Supervisor, Larvicultura, Revisiones, Algas,
// Microbiología y Visitante) y `larvRows()` re-filtraba el store ENTERO en cada llamada:
// la Vista Ejecutiva invoca modCorStats + modCorDispatched una vez por tarjeta
// (módulo × corrida), así que un render completo hacía decenas de escaneos.
// `core/sheets.js` reemplaza `store.globalData` por un array NUEVO en cada refresco, así
// que basta comparar la referencia para invalidar. Y el día (`hoy`): una fila con fecha de mañana cuenta desde mañana (punto 13).
//
// ⚠ El array de `larvRows()` pasa a estar COMPARTIDO entre todos los consumidores:
// tratarlo como INMUTABLE. Hoy todos copian antes de ordenar (`modCorStats` hace
// `.filter().sort()`, `modulesOfCorrida` hace `distinct(...).sort()`); si alguien pierde
// ese `.filter()` intermedio, un `.sort()` reordenaría el array de las 6 vistas a la vez.
// El test-guardián de prodCalendar.test.js congela esa invariante.
let _memo = { src: null, hoy: 0, larv: null, stats: new Map(), disp: new Map(), mods: new Map(), y0: undefined };
function memoRoot() {
  const hoy = finDeHoy();
  if (_memo.src !== store.globalData || _memo.hoy !== hoy) {
    _memo = { src: store.globalData, hoy, larv: null, stats: new Map(), disp: new Map(), mods: new Map(), y0: undefined };
  }
  return _memo;
}
const larvRows = () => {
  const m = memoRoot();
  if (m.larv === null) m.larv = store.globalData.filter(isLarviculturaRow);
  return m.larv;
};
const distinct = (a) => [...new Set(a.filter(Boolean))];

// Señal de "despacho" de la ficha de Despacho (hoja "Datos Larvicultura"): una fila
// cuenta como despachada si trae dato en alguna de estas columnas de cosecha/salida.
// Mismo conjunto que el badge "Despachado" de la Vista Ejecutiva y la vista Despacho
// (NO incluye "Piscina": la asignación de piscina por sí sola no implica cosecha).
const DESPACHO_COLS = [
  ['Densidad cosechada', 'Densidad Cosechada', 'densidad cosechada'],
  ['Biomasa', 'biomasa'],
  ['Cajas/Tinas', 'Cajas / Tinas', 'cajas/tinas', 'Cajas-Tinas'],
  ['Destino', 'destino'],
];
export const isDespachoRow = (r) => DESPACHO_COLS.some((names) => getField(r, names) !== '');

// Tanque fuera de despacho: el operador anota "Agrupado"/"Descartado" en Observaciones
// (se unió a otro tanque o se perdió) → no llega al despacho, así que no cuenta para
// exigir la completitud del despacho de la corrida.
const OBS_KEYS = ['Observaciones', 'observaciones', 'Observación', 'observación'];
export const isOutOfDispatchRow = (r) => /agrupad|descartad/i.test(getField(r, OBS_KEYS));

/** ¿El módulo+corrida está COMPLETAMENTE despachado? = existe ≥1 tanque real (no
 *  agrupado/descartado) y TODOS los tanques reales tienen ≥1 fila con datos de la
 *  ficha de Despacho. Fuente ÚNICA del estado "Despachado" (badge de la Vista Ejecutiva
 *  y "Subtotal actual" de Producción Omarsa), para que no se contradigan entre sí. */
function fullyDispatched(rsAll) {
  const tanks = distinct(rsAll.map((r) => getField(r, F.tanque)));
  const tankRows = (tq) => rsAll.filter((r) => getField(r, F.tanque) === tq);
  const realTanks = tanks.filter((tq) => !tankRows(tq).some(isOutOfDispatchRow));
  return realTanks.length > 0 && realTanks.every((tq) => tankRows(tq).some(isDespachoRow));
}
// Clave de memo por módulo+corrida. Con JSON.stringify no puede colisionar (concatenar
// sin separador confundiría ('M1','23') con ('M12','3')).
const memoKey = (mod, cor) => JSON.stringify([mod, cor]);
/** Filas de Larvicultura de un módulo+corrida. Devuelve un array NUEVO en cada llamada:
 *  es la copia que los consumidores pueden ordenar sin tocar el array memoizado. */
const rowsOfModCor = (mod, cor) => larvRows().filter((r) => getField(r, F.modulo) === mod && getField(r, F.corrida) === cor);

export function modCorDispatched(mod, cor) {
  const m = memoRoot();
  const k = memoKey(mod, cor);
  if (!m.disp.has(k)) m.disp.set(k, fullyDispatched(rowsOfModCor(mod, cor)));
  return m.disp.get(k);
}

/** A29 (2026-11-06, usuario: «El de su primer número») · el número de una corrida tal como viene escrita: «581» → 581, y un
 *  RANGO («581-582») → su PRIMER número, la regla que ya seguía Microbiología. Antes, Algas, Revisiones y Desinfección lo
 *  leían con `+c` (NaN: ningún mes) y Visitante quitando lo que no es cifra (581582: ningún mes). Se toma la PRIMERA tira de
 *  cifras, así que «C581» sigue siendo 581, como lo leía Visitante. NaN si no lleva ninguna cifra. */
export function numeroDeCorrida(c) {
  if (typeof c === 'number') return c;
  const m = /\d+/.exec(String(c === null || c === undefined ? '' : c));
  return m ? Number(m[0]) : NaN;
}

// Revisión del 07-11 (usuario: «En la función del mes») · lee ella misma el primer número de la corrida: «581-582» es la 581
// para TODAS las llamadas (antes cada una tenía que pasarla por `numeroDeCorrida`, y el año base y el Excel de despachos no lo hacían).
export function monthIndexOfCorrida(corrida) {
  const num = numeroDeCorrida(corrida);
  if (isNaN(num)) return -1;
  let idx = -1;
  for (let i = 0; i < MESES_PROD.length; i++) if (num >= MESES_PROD[i].desde) idx = i;
  if (idx < 0) return -1;
  // Más allá del último mes definido → meses virtuales cada MONTH_SPAN corridas.
  if (idx === MESES_PROD.length - 1) {
    const extra = Math.floor((num - MESES_PROD[idx].desde) / MONTH_SPAN);
    if (extra > 0) return idx + extra;
  }
  return idx;
}

// Revisión del 07-11 (usuario: «Sí, sólo esas dos») · los meses con datos y las corridas de un mes leían la corrida con `+c`,
// así que «581-582» no salía en la lista de meses ni en el selector de corridas (Larvicultura, Planta, Vista Ejecutiva). Ahora
// pasa entera por `monthIndexOfCorrida` (su primer número, A29) y se ordena por ese número.
/** Índices de meses (en MESES_PROD) con datos, de viejo a reciente. */
export function presentMonths() {
  const present = new Set();
  larvRows().forEach((r) => { const i = monthIndexOfCorrida(getField(r, F.corrida)); if (i >= 0) present.add(i); });
  return [...present].sort((a, b) => a - b);
}

/** Corridas (con datos) del mes, ordenadas ascendente (por su primer número; a igual número, «581» antes que «581-582»). */
export function corridasOfMonth(mIdx) {
  const set = new Set();
  larvRows().forEach((r) => { const c = getField(r, F.corrida); if (monthIndexOfCorrida(c) === mIdx) set.add(c); });
  return [...set].sort((a, b) => numeroDeCorrida(a) - numeroDeCorrida(b) || natCmp(a, b));
}

/** Módulos (con datos) de una corrida, en orden natural. Memoizado por identidad de
 *  `store.globalData`: cada llamada barría el universo de Larvicultura entero (1,7 ms
 *  medidos con 14.800 filas) y la invocan la Vista Ejecutiva —una vez por corrida del
 *  mes, en cada render—, Producción Omarsa, Visitante y el Resumen Operativo.
 *
 *  Devuelve una COPIA en cada llamada: lo caro es el barrido del store, no el `slice` de
 *  una lista de 2-4 módulos. Así el contrato no cambia al memoizar —cada consumidor sigue
 *  recibiendo su propio array— y un `.sort()` in situ de cualquiera de las 4 vistas no
 *  puede reordenarle la lista a las otras tres. */
export function modulesOfCorrida(cor) {
  const m = memoRoot();
  if (!m.mods.has(cor)) {
    m.mods.set(cor, distinct(larvRows().filter((r) => getField(r, F.corrida) === cor).map((r) => getField(r, F.modulo))).sort(natCmp));
  }
  return m.mods.get(cor).slice();
}

/** Año de calendario del mes interno 0 (el «Enero» de MESES_PROD), votado por las fechas de las filas CON corrida:
 *  cada una dice «mi año − los ciclos de 12 meses de mi mes». Primero Larvicultura, la fuente del calendario; sin
 *  ella, cualquier hoja con corrida y fecha (Microbiología, Calidad de Agua). null si no hay ninguna.
 *  Memoizado por identidad de store.globalData. */
function anioBase() {
  const m = memoRoot();
  if (m.y0 !== undefined) return m.y0;
  const votar = (filas, fecha) => {
    const votos = new Map();
    filas.forEach((r) => {
      const i = monthIndexOfCorrida(getField(r, F.corrida));
      if (i < 0) return;
      const d = parseAnyDate(getField(r, fecha));
      if (!d || isNaN(d)) return;
      const y = d.getFullYear() - Math.floor(i / 12);
      votos.set(y, (votos.get(y) || 0) + 1);
    });
    let best = null, bestN = 0;
    votos.forEach((n, y) => { if (n > bestN) { bestN = n; best = y; } });
    return best;
  };
  m.y0 = votar(larvRows(), F.fecha);
  if (m.y0 === null) m.y0 = votar(store.globalData, ['Fecha muestreo', 'Fecha de muestreo', 'Fecha']);
  return m.y0;
}

/** Mes interno de una FECHA de calendario (2026-10-01, usuario): para lo que NO tiene corrida —Maduración, Algas y
 *  Otras en Microbiología y Calidad de Agua—, el mes de su muestreo, con el mismo índice que `monthIndexOfCorrida`
 *  (el nombre de un mes interno es el de su índice % 12). -1 si la fecha no es legible o no hay año base.
 *  ⚠ Aproximado: el mes de PRODUCCIÓN de Larvicultura arranca ~2 semanas antes que el de calendario (medido el
 *  2026-10-01: «Septiembre» = muestras del 14-ago al 29-sep). */
export function monthIndexOfDate(d) {
  if (!d || isNaN(d)) return -1;
  const y0 = anioBase();
  if (y0 === null) return -1;
  const i = (d.getFullYear() - y0) * 12 + d.getMonth();
  return i >= 0 ? i : -1;
}

/** Punto 11 (pauta del 12-11, usuario: «Al mes de su fecha») · el mes interno de una fila: el de su CORRIDA y, si la corrida
 *  no da mes (vacía o sin número: la ficha de Algas deja guardar sin ella), el de su FECHA. Es la regla que ya seguía
 *  Microbiología; aquí, una sola para Algas y Visitante (antes una fila sin corrida no salía en NINGÚN mes de las dos).
 *  `fecha`: texto o Date (parseAnyDate acepta los dos). -1 si ninguna de las dos da mes. */
export function mesDeCorridaOFecha(corrida, fecha) {
  const m = monthIndexOfCorrida(corrida);
  return m >= 0 ? m : monthIndexOfDate(parseAnyDate(fecha));
}

/** El mes de CALENDARIO de un mes interno, del día 1 al último, en `aaaa-mm-dd`: el inverso de `monthIndexOfDate`
 *  (2026-10-01, la producción de Maduración en Visitante, que va por la fecha del desove). null si el índice no vale
 *  o no hay año base. */
export function calendarRangeOfMonth(mIdx) {
  if (!Number.isInteger(mIdx) || mIdx < 0) return null;
  const y0 = anioBase();
  if (y0 === null) return null;
  const y = y0 + Math.floor(mIdx / 12);
  const m = mIdx % 12;
  const p2 = (n) => String(n).padStart(2, '0');
  return { desde: `${y}-${p2(m + 1)}-01`, hasta: `${y}-${p2(m + 1)}-${p2(new Date(y, m + 1, 0).getDate())}` };
}

/** Nombre del mes sin desambiguar (secuencia Enero…Diciembre, cíclica). */
function monthNameAt(mIdx) {
  if (MESES_PROD[mIdx]) return MESES_PROD[mIdx].label;
  const lastIdx = MESES_PROD.length - 1;
  const lastNameIdx = MONTH_NAMES.indexOf(MESES_PROD[lastIdx].label);
  if (lastNameIdx < 0 || mIdx < 0) return `Mes ${mIdx + 1}`;
  return MONTH_NAMES[(lastNameIdx + (mIdx - lastIdx)) % 12];
}

/** Etiqueta del mes. Para meses virtuales (auto-extensión) continúa la secuencia
 *  de nombres desde el último mes definido (Junio → Julio → … → Diciembre → Enero).
 *
 *  A partir del 13.º mes interno (mIdx ≥ 12) los NOMBRES SE REPITEN: sin más contexto,
 *  dos "Enero" de años distintos quedaban indistinguibles en el navegador ◀▶ de las
 *  7 vistas que usan esta etiqueta. Desde ahí se añade el año del mes de CALENDARIO que
 *  le da el nombre —el de `calendarRangeOfMonth`: año base + ciclos de 12—; si no hay año
 *  base se cae al número de ciclo, que al menos los distingue. Los meses 0–11 conservan
 *  su etiqueta exacta de siempre.
 *  ⚠ A32 (2026-11-06): antes era el año que más se repetía en las fechas de las corridas
 *  del propio mes. El mes de producción arranca ~2 semanas antes que el de calendario, así
 *  que el «Enero» de la corrida 615 (filas de diciembre de 2026) salía «Enero 2026» hasta
 *  que sus filas de enero fueran mayoría. */
export function monthLabelAt(mIdx) {
  const name = monthNameAt(mIdx);
  if (mIdx < 12) return name;
  const y0 = anioBase();
  return y0 === null ? `${name} (ciclo ${Math.floor(mIdx / 12) + 1})` : `${name} ${y0 + Math.floor(mIdx / 12)}`;
}

/** La VENTANA de Maduración de un mes interno: las fechas de las que salen sus nauplios y desoves. Es la regla de
 *  Visitante y de Planta, y vive sólo aquí (2026-10-22, pauta 28: estaba escrita dos veces). Es su mes de calendario
 *  (`calendarRangeOfMonth`). Pero el mes de producción arranca ~2 semanas antes que el de calendario de su nombre: mientras
 *  éste no haya empezado (2026-10-18, usuario, opción A), es el mes de calendario EN CURSO, el de `hoy`, del día 1 al
 *  último, y se dice (`adelantado`: el mes elegido y el día en que empieza). Antes, esas 2 semanas de cada mes, la
 *  Maduración del mes por defecto salía en cero o no salía. `hoy` en `aaaa-mm-dd`. Sin mes de calendario (índice que no
 *  vale o sin año base): `{ ventana: null, adelantado: null }`. */
export function ventanaDeMaduracion(mIdx, hoy) {
  const rango = calendarRangeOfMonth(mIdx);
  if (!rango || rango.desde <= hoy) return { ventana: rango, adelantado: null };
  const ultimo = new Date(+hoy.slice(0, 4), +hoy.slice(5, 7), 0).getDate();
  return {
    ventana: { desde: hoy.slice(0, 8) + '01', hasta: hoy.slice(0, 8) + String(ultimo).padStart(2, '0') },
    adelantado: { mes: monthLabelAt(mIdx), empieza: rango.desde },
  };
}

/** Agrega por tanque la siembra/cosecha/PL-g/supervivencia de un módulo+corrida.
 *  Memoizado: la Vista Ejecutiva lo llama una vez por tarjeta y varias vistas repiten la
 *  misma consulta dentro del mismo render. El objeto devuelto se COMPARTE: no mutarlo. */
export function modCorStats(mod, cor) {
  const m = memoRoot();
  const k = memoKey(mod, cor);
  if (!m.stats.has(k)) m.stats.set(k, modCorStatsCompute(mod, cor));
  return m.stats.get(k);
}
/** Tonelaje utilizable: un valor que no sea un número positivo cuenta como "sin medir". */
const tonOk = (v) => (v !== null && v > 0 ? v : null);

function modCorStatsCompute(mod, cor) {
  const rsAll = rowsOfModCor(mod, cor);
  // punto 13 (2026-12-30) · las cifras, sin las filas de fecha futura; «despachado» (abajo) sí las mira: el despacho existe
  const deHoy = sinFuturas(rsAll);
  const tanks = distinct(rsAll.map((r) => getField(r, F.tanque)));
  let firstSum = 0, lastSum = 0, hasFirst = false, hasLast = false, nSie = 0;
  // A22 (2026-11-06, usuario; C4) · la SUPERVIVENCIA, sólo de los tanques con un conteo posterior al de su siembra
  // («No, hasta su 2.º conteo»): un tanque recién sembrado no se da por 100 %. Siembra y cosecha siguen sumando todos.
  let svNum = 0, svDen = 0;
  // Tonelaje (m³) de los tanques SEMBRADOS, para la densidad de siembra. Se acumula lo
  // registrado (`tonSum`) y se cuentan aparte los tanques sin dato (`tonSin`), en lugar de
  // rellenarlos aquí con un valor de respaldo: cuánto vale un tanque sin medir es una
  // decisión de presentación y vive en la vista, no en esta capa.
  let tonSum = 0, tonSin = 0;
  const plgs = [];      // PL/g (manual), columna «Plg (manual)»
  const plgLarvias = []; // PL/g (Larvia), columna «Plg»
  const sieTimes = []; // fecha (ms) de la siembra de cada tanque → fecha promedio del módulo
  tanks.forEach((tq) => {
    const rs = deHoy.filter((r) => getField(r, F.tanque) === tq)
      .sort((a, b) => (parseAnyDate(getField(a, F.fecha)) || 0) - (parseAnyDate(getField(b, F.fecha)) || 0));
    let first = null, last = null, plg = null, plgL = null, firstDate = null, lastDate = null;
    // Tonelaje del tanque: el registrado EL DÍA EN QUE SE SEMBRÓ (`tonSie`), que es el
    // volumen que corresponde a una densidad DE SIEMBRA. Si ese día concreto vino vacío se
    // usa el primer tonelaje que el tanque tenga (`tonAny`): recurrir al valor de respaldo
    // teniendo una medición real del mismo tanque sería peor estimación que aprovecharla.
    let tonSie = null, tonAny = null;
    // Siembra = primera población REAL (>0). Cosecha = última población registrada,
    // honrando el 0 (tanque vaciado/agrupado): así no se arrastra el valor anterior.
    rs.forEach((r) => {
      // Un tonelaje de 0 (o negativo) no es una medición, es una celda a medio llenar: se
      // trata como ausencia. Filtrarlo AQUÍ y solo aquí deja un único sitio del que depende
      // el comportamiento —si se repartiera en varios guardas, ninguno sería comprobable
      // por separado y la protección se pudriría sin que nadie lo notara.
      const t = tonOk(parseNum(r, F.toneladas));
      if (tonAny === null) tonAny = t;                          // `rs` va ordenado por fecha
      const p = parseNum(r, F.poblacion); if (p === null || p < 0) return;
      if (p > 0 && first === null) { first = p; firstDate = parseAnyDate(getField(r, F.fecha)); tonSie = t; }
      last = p; lastDate = parseAnyDate(getField(r, F.fecha));
    });
    if (first !== null && last !== null && firstDate && lastDate && !isNaN(firstDate) && !isNaN(lastDate) && lastDate > firstDate) {
      svNum += last; svDen += first;
    }
    for (let i = rs.length - 1; i >= 0; i--) { const v = parseNum(rs[i], PLGM_KEYS); if (v !== null && v > 0) { plg = v; break; } }
    // PL/g (Larvia): MISMA regla que el manual —la ÚLTIMA lectura >0 del tanque— pero sobre
    // la columna «Plg», que se registra a diario. Se toma la última y no el promedio de los
    // días porque el PL/g DESCIENDE conforme crece la larva: promediar el ciclo entero daría
    // una talla que no corresponde a ningún momento real y no cuadraría con el KPI
    // «PL/g (Larvia)» del Resumen Operativo, que ya resume por el último de cada tanque
    // (`lastAvgByTank` en views/supervisor/stats.js).
    for (let i = rs.length - 1; i >= 0; i--) { const v = parseNum(rs[i], PLG_KEYS); if (v !== null && v > 0) { plgL = v; break; } }
    if (first !== null) {
      firstSum += first; hasFirst = true; nSie++;
      if (firstDate && !isNaN(firstDate)) sieTimes.push(firstDate.getTime());
      // Solo cuentan los tanques SEMBRADOS: son los que aportan al volumen de la densidad.
      // `tonSie`/`tonAny` ya vienen normalizados por `tonOk`, así que aquí basta con null.
      const ton = tonSie !== null ? tonSie : tonAny;
      if (ton !== null) tonSum += ton; else tonSin++;
    }
    if (last !== null) { lastSum += last; hasLast = true; }
    if (plg !== null) plgs.push(plg);
    if (plgL !== null) plgLarvias.push(plgL);
  });
  const siembra = hasFirst ? firstSum : null;
  const cosecha = hasLast ? lastSum : null;
  const plg = plgs.length ? plgs.reduce((a, b) => a + b, 0) / plgs.length : null;
  const plgLarvia = plgLarvias.length ? plgLarvias.reduce((a, b) => a + b, 0) / plgLarvias.length : null;
  // cosecha === 0 es válido (tanque vaciado/agrupado) → superv 0, no null.
  // A22 · sobre los tanques con un 2.º conteo (svNum/svDen); con todos ya contados, es cosecha ÷ siembra como antes.
  const superv = svDen > 0 ? Math.min(svNum / svDen * 100, 100) : null;
  // despachado = el módulo+corrida ya tiene ≥1 registro con datos de la ficha de Despacho.
  const despachado = rsAll.some(isDespachoRow);
  // despachadoFull = TODOS los tanques reales despachados (mismo criterio que el badge
  // "Despachado" de las tarjetas); es el que usa el "Subtotal actual" de Prod. Omarsa.
  const despachadoFull = fullyDispatched(rsAll);
  // siembraFecha = fecha PROMEDIO de siembra del módulo: se toma la fecha de la primera
  // población real de cada tanque y se promedian. Los tanques de un módulo no siempre se
  // siembran el mismo día, así que una sola fecha no representaría al conjunto.
  const siembraFecha = sieTimes.length
    ? new Date(Math.round(sieTimes.reduce((a, b) => a + b, 0) / sieTimes.length))
    : null;
  // nSie = nº de tanques con siembra. tonSum = m³ registrados de esos tanques; tonSin = los
  // que no traían tonelaje. Se cumple siempre `tonSin ≤ nSie`, y con la columna vacía
  // `tonSin === nSie`, que es lo que devuelve la densidad al volumen fijo de antes.
  // svNum/svDen, los sumandos de `superv`: quien junte módulos (Visitante) suma estos, no los porcentajes.
  return { siembra, cosecha, plg, plgLarvia, superv, svNum, svDen, nSie, tonSum, tonSin, siembraFecha, despachado, despachadoFull };
}
