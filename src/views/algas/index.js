/* ============================================================
   ALGAS · Laboratorio de microalgas (hoja Lab_Algas)
   Capa de datos + barra de mes + barra de filtros (cascada) + KPIs, y los gráficos y el análisis por sistema.

   Datos (las primeras columnas de Lab_Algas; las de la hoja crecieron después): Fecha · Corrida_Larv · Modulo_Larv ·
   Área_Algas · Sistema · Lote · Dia_Proceso · Cel_ml · Protozoarios · Especie ·
   Salinidad_ppt · pH · Temperatura_C · Intensidad_Luz_% · Descartado ·
   Observaciones · Ciliados · Filamentosos · Técnico.
   ============================================================ */
import { store } from '../../core/store.js';
import { destroyAllCharts, destroyChart } from '../../core/charts.js';
import { getField, parseNum, normalizeTecnico } from '../../core/fields.js';
import { parseAnyDate, fmtShort } from '../../core/dates.js';
import { esc } from '../../core/format.js';
import { avg, natCmp } from '../../core/util.js';
import { monthIndexOfCorrida, monthLabelAt, numeroDeCorrida, mesDeCorridaOFecha } from '../../core/prodCalendar.js';
import { registerModalEscape } from '../../ui/modalEscape.js';
import { toast } from '../../ui/toast.js';
import { drawGrowth, drawGrowthBar, drawGrowthMini, drawTasa, drawProto, drawDaily, drawUsoSistema, drawModuloBiomasa, drawCellQuality, drawDispatchBars, drawSanitBars, drawDescClases, CAT_COLOR, algColor, fmtK } from './charts.js';
import { DESCARTE_CLASES, CLASE_POR_CLAVE, esDescartado, claseDescarte, conteoDescartes, desgloseTexto } from './descartes.js';
// Capa de datos de Microbiología (PURA: solo depende de core/, no arrastra su vista al
// bundle). Se usa para el Control sanitario: los análisis microbiológicos de los cultivos
// de algas (formatos del departamento Algas: Hisopado / Mensual / Fundas y Masivos).
import { isMicroRow, rowContext as micCtx, meltRow as micMelt, deptoOfFormato, isAlerta, unidadUFC, NIVEL_COLOR, NIVEL_RANK } from '../microbiologia/data.js';
import { isCalAguaRow, calCtx } from '../microbiologia/calagua.data.js';
import { climaPastillaHTML, climaModalHTML, cablearClima } from '../clima/clima.js';

// ── Acceso tolerante a las cabeceras de Lab_Algas ──
const AF = {
  fecha:        ['Fecha', 'fecha'],
  corrida:      ['Corrida_Larv', 'Corrida_larv', 'corrida_larv', 'Corrida', 'corrida'],
  modulo:       ['Modulo_Larv', 'Módulo_Larv', 'modulo_larv', 'Modulo', 'Módulo'],
  area:         ['Área_Algas', 'Area_Algas', 'área_algas', 'area_algas', 'Área', 'Area'],
  sistema:      ['Sistema', 'sistema'],
  lote:         ['Lote', 'lote'],
  dia:          ['Dia_Proceso', 'Día_Proceso', 'dia_proceso', 'Dia proceso', 'Día de proceso'],
  cel:          ['Cel_ml', 'Cel/ml', 'cel_ml', 'Cel_mL', 'Cel/mL'],
  protozoarios: ['Protozoarios', 'protozoarios'],
  especie:      ['Especie', 'especie'],
  salinidad:    ['Salinidad_ppt', 'Salinidad', 'salinidad_ppt', 'salinidad'],
  ph:           ['pH', 'PH', 'ph', 'Ph'],
  temp:         ['Temperatura_C', 'Temperatura', 'temperatura_c', 'Temp'],
  luz:          ['Intensidad_Luz_%', 'Intensidad_Luz', 'intensidad_luz_%', 'Intensidad de Luz'],
  descartado:   ['Descartado', 'descartado'],
  obs:          ['Observaciones', 'observaciones', 'Observación', 'observación'],
  ciliados:     ['Ciliados', 'ciliados'],
  filamentosos: ['Filamentosos', 'filamentosos'],
  tecnico:      ['Técnico', 'Tecnico', 'técnico', 'tecnico'],
  cel_vacias:     ['Células Vacías', 'Celulas Vacías', 'Células Vacias', 'Celulas Vacias', 'cel_vacias'],
  cel_semillenas: ['Células Semillenas', 'Celulas Semillenas', 'cel_semillenas'],
  cel_alargadas:  ['Células Alargadas', 'Celulas Alargadas', 'cel_alargadas'],
  cel_muertas:    ['Células muertas', 'Celulas muertas', 'Células en División', 'Celulas en Division', 'Células Llenas', 'Celulas Llenas', 'cel_llenas'],
  vol_despacho:   ['Volumen de Despacho', 'Volumen Despacho', 'vol_despacho'],
};

const isAlgaeRow = (r) => r && r._SheetOrigin === 'Lab_Algas';
/* Punto 11 (pauta del 12-11, usuario: «"Iso" e "IS", la misma especie») · la ficha guarda «Iso» y aquí sólo se reconocía «IS»:
   un registro «Iso» salía sin su nombre y, junto a uno «IS», como dos especies en el filtro y los conteos. Se leen como una. */
const ESPECIE_IGUAL = { IS: 'Iso', ISO: 'Iso' };
const g = (r, key) => {
  const v = getField(r, AF[key]);
  return key === 'especie' ? (ESPECIE_IGUAL[String(v || '').trim().toUpperCase()] || v) : v;
};
const num = (r, key) => parseNum(r, AF[key]);

// Filas de Lab_Algas memoizadas por identidad de store.globalData (se recalculan
// solo cuando entran datos nuevos). Evita re-filtrar en cada uso/modal.
let _algaeCache = { src: null, rows: [] };
function algaeRows() {
  if (_algaeCache.src !== store.globalData) _algaeCache = { src: store.globalData, rows: store.globalData.filter(isAlgaeRow) };
  return _algaeCache.rows;
}

// ── Categoría de sistema de cultivo (mapeo confirmado con el laboratorio) ──
// PBR · PM*→Premasivos · F/FM/FP(+dígitos)→Fundas · C#→Carboys · M#→Masivos · resto→Otros.
// 'Otros' garantiza que un sistema no contemplado sea visible (subvista + análisis)
// en lugar de desaparecer silenciosamente.
//
// ⚠ SINCRONIZAR con `algSysCat` en views/visitante/index.js — es una copia literal de esta
// función (Visitante no importa esta vista para no arrastrarla a su bundle). Si tocas una,
// TOCA LA OTRA: `views/visitante/algSysCat.sync.test.js` contrasta las dos sobre el mismo
// conjunto de entradas y falla si divergen.
//
// ⚠ 'MASIVO' (sin dígito) cae en 'Otros' porque /^M\d/ exige número. Es la regla vigente
// por decisión del laboratorio; se deja tal cual a propósito.
export const SYS_CATS = ['Masivos', 'Premasivos', 'Fundas', 'Carboys', 'PBR', 'Otros'];
/**
 * Módulos que EXISTEN en las filas dadas, acotados a una corrida si hay una elegida.
 *
 * 🔴 POR QUÉ EXISTE (usuario, 2026-09-04). La lista se construía sobre el MES entero, así
 * que elegir una corrida no la estrechaba: el desplegable ofrecía módulos sin NI UNA fila
 * en esa corrida, y escoger uno dejaba la vista vacía sin decir por qué.
 *
 * ⚠ `rows` ya viene filtrado por mes; aquí sólo se acota por corrida. Si `corrida` es
 * null —«Todas las corridas»— devuelve los del mes, que es el comportamiento de siempre.
 *
 * @param {object[]} rows filas del mes
 * @param {string|null} corrida corrida elegida, o null
 * @returns {string[]} módulos presentes, en orden natural
 */
export function modulosDisponibles(rows, corrida) {
  const dentro = (r) => !corrida || g(r, 'corrida') === corrida;
  return [...new Set(rows.filter(dentro).map((r) => g(r, 'modulo')).filter(Boolean))].sort(natCmp);
}

export function sysCat(sistema) {
  const s = String(sistema || '').trim().toUpperCase();
  if (!s) return null;
  if (s.startsWith('PBR')) return 'PBR';
  if (s.startsWith('PM')) return 'Premasivos';
  // Fundas ACOTADA: F, FM, FP con dígitos opcionales (F, FM1, FP2, F3). Antes bastaba
  // /^F/, que metía en Fundas cualquier sistema con F — FILTRO y FUCUS incluidos.
  if (/^F[MP]?\d*$/.test(s)) return 'Fundas';
  if (/^C\d/.test(s)) return 'Carboys';
  if (/^M\d/.test(s)) return 'Masivos';
  return 'Otros';
}

/* ============================================================
   Control sanitario · microbiología de los cultivos de algas
   ============================================================ */

/** Filas de Microbiología que pertenecen al departamento Algas (Hisopado/Mensual/Fundas). */
export function isMicAlgaeRow(r) {
  return isMicroRow(r) && deptoOfFormato(micCtx(r).formatoKey) === 'Algas';
}

/**
 * Sistema de cultivo desde el TEXTO descriptivo con que se registra la muestra en
 * Microbiología / Calidad de Agua. A diferencia de Lab_Algas —donde el sistema es un
 * código corto (M1/FP/C3)—, aquí llega como nombre: "Masivo 1", "Fundas producción 2",
 * "Premasivo 3 Mod 1", "PBR #2 4 días", "Carboys 3" (verificado en las hojas reales).
 * Por eso se reconoce por PALABRA CLAVE, no con `sysCat`. Premasivos ANTES que Masivos:
 * "premasivo" contiene "masivo" como subcadena. null si nada encaja.
 */
export function algSysFromText(txt) {
  const s = String(txt || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (!s.trim()) return null;
  if (/premasiv|pre-?masiv|\bpm\d/.test(s)) return 'Premasivos';
  if (/masiv/.test(s)) return 'Masivos';
  if (/\bpbr/.test(s)) return 'PBR';
  if (/carboy/.test(s)) return 'Carboys';
  if (/funda/.test(s)) return 'Fundas';
  return null;
}

/**
 * Sistema de cultivo de un análisis micro. El sistema vive en distintas columnas según
 * el formato (verificado en las hojas): "Tipo de muestra" en Fundas y Masivos, "Muestras"
 * en Calidad de Agua, "Punto de muestreo"/"Lugar" en Hisopado/Mensual. Se prueban en orden
 * de informatividad y gana la primera que dé una categoría por palabra clave. Si ninguna
 * encaja, se conserva el texto más informativo tal cual —no se fuerza a "Otros"— para no
 * perder la muestra ni mezclar sistemas distintos bajo una etiqueta genérica.
 * ⚠ El modal hace visible cuánto cae sin categoría: es el mecanismo para detectar que el
 * sistema llega en una columna aún no contemplada.
 */
export function micAlgSystem(ctx) {
  const cands = [ctx.tipoMuestra, ctx.muestras, ctx.punto, ctx.lugar, ctx.componente, ctx.variedad];
  for (const c of cands) { const cat = algSysFromText(c); if (cat) return cat; }
  return cands.find((c) => c && String(c).trim()) || ctx.ubicacion || '—';
}

// Nivel del análisis = el PEOR de sus patógenos medidos (rank más alto). '' si no midió.
function worstNivel(row) {
  let best = '', rank = -1;
  micMelt(row).forEach((p) => { const r = NIVEL_RANK[p.nivel]; if (r !== undefined && r > rank) { rank = r; best = p.nivel; } });
  return best;
}

/**
 * Modelo del Control sanitario a partir de las filas de micro-algas del mes.
 * PURA (sin DOM), exportada para test.
 * @returns {{n, analizados, enAlerta, alertPct, dominante, sistemasAfectados,
 *   bySystem:Array, pathogens:Array, matrix:{sistemas,patogenos,cell:Map}}}
 */
export function algSanitData(rows) {
  const list = rows || [];
  // El sistema se calcula UNA vez por análisis y se conserva (lo usan bySystem y la matriz).
  const analizados = list.map((r) => { const ctx = micCtx(r); return { ctx, sistema: micAlgSystem(ctx), nivel: worstNivel(r), melt: micMelt(r) }; });
  const conNivel = analizados.filter((a) => a.nivel !== '');
  const enAlerta = conNivel.filter((a) => isAlerta(a.nivel));
  const alertPct = conNivel.length ? enAlerta.length / conNivel.length * 100 : null;

  // Patógeno dominante = el que más veces aparece EN ALERTA (Moderado/Elevado).
  const patAlert = new Map();
  enAlerta.forEach((a) => a.melt.forEach((p) => { if (isAlerta(p.nivel)) patAlert.set(p.label, (patAlert.get(p.label) || 0) + 1); }));
  const dominante = [...patAlert.entries()].sort((a, b) => b[1] - a[1])[0] || null;

  // Por sistema: nº de análisis, % en alerta, peor nivel.
  const bySysMap = new Map();
  analizados.forEach((a) => {
    if (!bySysMap.has(a.sistema)) bySysMap.set(a.sistema, { sistema: a.sistema, n: 0, conNivel: 0, alerta: 0, peorRank: -1, peor: '' });
    const o = bySysMap.get(a.sistema); o.n++;
    if (a.nivel !== '') { o.conNivel++; if (isAlerta(a.nivel)) o.alerta++; const rk = NIVEL_RANK[a.nivel]; if (rk > o.peorRank) { o.peorRank = rk; o.peor = a.nivel; } }
  });
  const bySystem = [...bySysMap.values()]
    .map((o) => ({ ...o, alertPct: o.conNivel ? o.alerta / o.conNivel * 100 : null }))
    .sort((a, b) => (b.alertPct ?? -1) - (a.alertPct ?? -1) || b.n - a.n);
  const sistemasAfectados = bySystem.filter((s) => s.alerta > 0).length;

  // Por patógeno (para las barras) + matriz Sistema × Patógeno (peor nivel de cada celda).
  // Solo cuentan las mediciones CON nivel: un patógeno sin UFC no engorda ni la matriz ni
  // el ranking (si no, "medido sin dato" se leería como "presente y sano").
  const patMap = new Map(); const cell = new Map();
  conNivel.forEach((a) => a.melt.forEach((p) => {
    if (!p.nivel) return;
    if (!patMap.has(p.key)) patMap.set(p.key, { key: p.key, label: p.label, n: 0, alerta: 0, peorRank: -1, peor: '' });
    const pm = patMap.get(p.key); pm.n++; const rk = NIVEL_RANK[p.nivel];
    if (isAlerta(p.nivel)) pm.alerta++; if (rk > pm.peorRank) { pm.peorRank = rk; pm.peor = p.nivel; }
    // Celda de la matriz: peor nivel + promedio de las mediciones UFC de ese patógeno en
    // ese sistema (para el tooltip). Acumula sum/n POR UNIDAD (2026-12-25, usuario: UFC/mL y
    // UFC/placa no se promedian juntos); el promedio se calcula al cerrar.
    const ck = a.sistema + '|' + p.key;
    let cur = cell.get(ck);
    if (!cur) { cur = { rank: -1, nivel: '', porU: new Map() }; cell.set(ck, cur); }
    if (rk > cur.rank) { cur.rank = rk; cur.nivel = p.nivel; }
    if (p.ufc !== null && p.ufc !== undefined && !isNaN(p.ufc)) {
      const u = unidadUFC(a.ctx.formatoKey, a.ctx.tipoMuestra), t = cur.porU.get(u) || { sum: 0, n: 0 };
      t.sum += p.ufc; t.n++; cur.porU.set(u, t);
    }
  }));
  // Cierra cada celda con su promedio por unidad: [{ unidad, prom, n }], vacío si no hubo UFC (solo Nivel de la hoja).
  cell.forEach((c) => { c.ufc = [...c.porU].map(([unidad, t]) => ({ unidad, prom: t.sum / t.n, n: t.n })).sort((a, b) => a.unidad.localeCompare(b.unidad)); delete c.porU; });
  const pathogens = [...patMap.values()]
    .map((p) => ({ key: p.key, label: p.label, n: p.n, alerta: p.alerta, peor: p.peor, alertPct: p.n ? p.alerta / p.n * 100 : null }))
    .sort((a, b) => (b.alertPct ?? -1) - (a.alertPct ?? -1) || b.n - a.n);
  const matrix = { sistemas: bySystem.map((s) => s.sistema), patogenos: pathogens.map((p) => ({ key: p.key, label: p.label })), cell };

  return { n: list.length, analizados: conNivel.length, enAlerta: enAlerta.length, alertPct, dominante, sistemasAfectados, bySystem, pathogens, matrix };
}

// Columnas de cloro en el formato "Algas" de Calidad de Agua (mg/L). `parseNum` ya
// convierte la coma decimal ("0,01" → 0.01), así que se pasan las cabeceras tal cual.
const CLORO_PARAMS = [
  { key: 'libre', label: 'Cloro libre', cols: ['Cloro libre (mg/L)', 'Cloro libre', 'Cloro_libre'] },
  { key: 'total', label: 'Cloro total', cols: ['Cloro total (mg/L)', 'Cloro total', 'Cloro_total'] },
  { key: 'combinado', label: 'Cloro combinado', cols: ['Cloro combinado (mg/L)', 'Cloro combinado', 'Cloro_combinado'] },
];

/**
 * Modelo de cloro (Calidad de Agua de los cultivos de algas) del mes. PURA, exportada.
 * El cloro residual es tóxico para el cultivo, así que la señal sanitaria es la
 * PRESENCIA (valor > 0), no un rango óptimo. No se inventan umbrales de alerta: se
 * reporta el % de muestras con cloro libre detectable, el promedio/máx por parámetro y
 * el detalle por sistema.
 * @returns {{n, params:Array, detectPct:?number, bySystem:Array}}
 */
export function algCloroData(rows) {
  const list = rows || [];
  const params = CLORO_PARAMS.map((p) => {
    const vals = list.map((r) => parseNum(r, p.cols)).filter((v) => v !== null);
    const det = vals.filter((v) => v > 0).length;
    return { key: p.key, label: p.label, n: vals.length, avg: vals.length ? avg(vals) : null, max: vals.length ? maxOf(vals) : null, detPct: vals.length ? det / vals.length * 100 : null };
  });
  // Señal principal: % de muestras con cloro LIBRE detectable (> 0).
  const libre = list.map((r) => parseNum(r, CLORO_PARAMS[0].cols)).filter((v) => v !== null);
  const detectPct = libre.length ? libre.filter((v) => v > 0).length / libre.length * 100 : null;
  // Por sistema (mismo criterio de sistema que la microbiología: micAlgSystem sobre calCtx).
  const bySys = new Map();
  list.forEach((r) => {
    const s = micAlgSystem(calCtx(r));
    const lv = parseNum(r, CLORO_PARAMS[0].cols);
    if (!bySys.has(s)) bySys.set(s, { sistema: s, n: 0, vals: [], det: 0 });
    const o = bySys.get(s); o.n++;
    if (lv !== null) { o.vals.push(lv); if (lv > 0) o.det++; }
  });
  const bySystem = [...bySys.values()]
    .map((o) => ({ sistema: o.sistema, n: o.n, libreAvg: o.vals.length ? avg(o.vals) : null, detPct: o.vals.length ? o.det / o.vals.length * 100 : null }))
    .sort((a, b) => (b.detPct ?? -1) - (a.detPct ?? -1) || b.n - a.n);
  return { n: list.length, params, detectPct, bySystem };
}

// Nombre completo de especie (abreviaturas del laboratorio).
const ESPECIE = { TW: 'Thalassiosira weissflogii', ISO: 'Isochrysis', TT: 'Tetraselmis', CH: 'Chaetoceros' };   // las claves de la ficha (punto 11)
const especieLabel = (e) => { const k = String(e || '').trim().toUpperCase(); return ESPECIE[k] ? `${e} · ${ESPECIE[k]}` : (e || '—'); };

const isDescartado = (r) => esDescartado(g(r, 'descartado'));
/* 2026-09-26 (usuario) · la CLASE de un descarte, por sus observaciones: ver descartes.js. */
const claseDe = (r) => claseDescarte(g(r, 'descartado'), g(r, 'obs'));
const cuentaDesc = (R) => conteoDescartes(R.map(claseDe));
const dCell = (r) => { const d = parseAnyDate(g(r, 'fecha')); return d ? fmtShort(d) : esc(g(r, 'fecha') || '—'); };
/** A30 (2026-11-06) · la clave de un día: «dd/mm/aaaa», la MISMA para el día escrito de cualquier forma (y que `parseAnyDate` relee). */
const fmtDiaAlg = (d) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
const cellTxt = (v) => (v === '' || v === null || v === undefined) ? '<span class="muted">—</span>' : esc(v);

// Estado persistente entre re-render. `sub` = subvista de sistema (pestaña activa);
// `sysSel` = sistema concreto dentro de la subvista (filtra stats + gráficos).
const vState = { month: null, corrida: null, modulo: null, especie: null, area: null, sub: null, sysSel: null, growthView: 'lines' };
// Modos del gráfico de Curva de Crecimiento (conmutador junto al ⛶).
const GROWTH_MODES = [['lines', 'Líneas'], ['norm', 'Normalizado'], ['smult', 'Mini-curvas'], ['heatmap', 'Heatmap']];

// ── Índices del mes (editables) ──
// Rangos óptimos fisicoquímicos para la "estabilidad fisicoquímica" (% en rango).
const ALG_OPT_RANGES = { salinidad: [25, 35], ph: [7.5, 8.5], temp: [24, 28] };
// Umbrales del índice de contaminación combinado (Protoz.+Ciliados+Filamentosos por registro):
// < bajo = Bajo · entre bajo y alto = Medio · > alto = Alto.
const ALG_CONTAM_LEVELS = { bajo: 6, alto: 15 };

// Cierres de dibujo por gráfico (reutilizados para el render inline y el fullscreen
// estilo Supervisor). Se reasignan en cada algasView con los datos vigentes.
let fsDraw = {};
// Stats (actual/prom/mín/máx) por gráfico para el strip del fullscreen.
let fsStats = {};
// Índice del día activo en el modal "Resumen del día" (sobre TODO el histórico).
let daySumIdx = null;
const FS_TITLE = {
  growth: '📈 Curva de Crecimiento — Densidad Celular',
  tasa: '📈 Tasa de Crecimiento específica · μ (día⁻¹)',
  proto: '🦠 Protozoarios · Ciliados · Filamentosos',
  sal: '🧂 Salinidad',
  ph: '⚗️ pH',
  temp: '🌡️ Temperatura',
  luz: '💡 Intensidad de luz',
  cellq: '🔬 Calidad celular · composición por día',
  dispatch: '🚚 Volumen de Despacho por módulo',
};
const BITA_VISIBLE = 6; // observaciones visibles antes de desplegar
const REG_VISIBLE = 10; // registros visibles antes de desplegar

/* ============================================================
   Construcción de series para los gráficos
   ============================================================ */

// Mín/máx por REDUCCIÓN. `Math.min(...arr)` pasa el array como argumentos y revienta con
// RangeError ("Maximum call stack size exceeded") a partir de ~130.000 elementos (medido);
// como estos arrays llevan una entrada por FILA del período, no tienen cota, y el router
// sustituye la vista Algas entera por "Error al renderizar". No usar spread aquí.
const minOf = (a) => a.reduce((m, v) => (v < m ? v : m), a[0]);
const maxOf = (a) => a.reduce((m, v) => (v > m ? v : m), a[0]);

// Clave de día canónica 'AAAA-MM-DD' a partir de una fecha ya parseada. Es la MISMA que
// usa cellCompositionByDay y la cobertura, para que todo el módulo agrupe igual.
const covKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Serie diaria (promedio por fecha) de una variable. Agrupa por fecha PARSEADA: antes
 *  agrupaba por el TEXTO crudo, así que dos escrituras del mismo día ('2026-06-05' y
 *  '05/06/2026', ambas posibles según cómo llegue del Sheet) abrían dos puntos en el
 *  gráfico en vez de promediarse en uno. */
export function dailySeries(rows, key) {
  const byDay = new Map();
  rows.forEach((r) => {
    const d = parseAnyDate(g(r, 'fecha')); const v = num(r, key);
    if (!d || v === null) return;
    const k = covKey(d);
    if (!byDay.has(k)) byDay.set(k, []);
    byDay.get(k).push(v);
  });
  const days = [...byDay.keys()].sort();
  return { days, values: days.map((d) => { const a = byDay.get(d); return a.reduce((x, y) => x + y, 0) / a.length; }) };
}

/** Varias variables en el MISMO eje de días (promedio por fecha; null si falta).
 *  Misma clave canónica que `dailySeries` (ver su nota). */
function dailyMulti(rows, keys) {
  const dayset = new Set(); const per = {}; keys.forEach((k) => (per[k] = new Map()));
  rows.forEach((r) => {
    const d = parseAnyDate(g(r, 'fecha')); if (!d) return;
    const f = covKey(d);
    keys.forEach((k) => { const v = num(r, k); if (v !== null) { dayset.add(f); if (!per[k].has(f)) per[k].set(f, []); per[k].get(f).push(v); } });
  });
  const days = [...dayset].sort();
  const series = {};
  keys.forEach((k) => { series[k] = days.map((d) => { const a = per[k].get(d); return a ? a.reduce((x, y) => x + y, 0) / a.length : null; }); });
  return { days, series };
}

/** Separa los puntos de un mismo sistema/lote en SIEMBRAS (ciclos de cultivo).
 *  Un sistema (p. ej. un masivo) puede recultivarse dentro de la misma corrida: al
 *  resembrar, el Día de proceso vuelve a empezar. Cada reinicio abre un ciclo nuevo
 *  para NO promediar entre siembras distintas (se verían como una sola curva falsa).
 *  Señal primaria: `Dia_Proceso` que decrece (…6,7 → 1). Respaldo sin Dia_Proceso:
 *  un salto de fecha grande (> UMBRAL días) también abre ciclo. Devuelve [[pts],…]. */
const RESEED_GAP_DAYS = 14;
function splitSiembras(pts) {
  // Orden cronológico estable; con Dia_Proceso como desempate del mismo día. Las filas
  // SIN fecha van al final (no al epoch): si se colaran al inicio, su Dia_Proceso podía
  // disparar un "reinicio" falso contra la 1.ª fila con fecha (resiembra fantasma).
  const sorted = [...pts].sort((a, b) => {
    const ta = a.d ? a.d.getTime() : Infinity, tb = b.d ? b.d.getTime() : Infinity;
    return ta - tb || ((a.dia ?? 0) - (b.dia ?? 0));
  });
  const cycles = [];
  let cur = [];
  let prevDia = null, prevMs = null;
  sorted.forEach((p) => {
    const dia = (p.dia === null || p.dia === undefined || isNaN(p.dia)) ? null : p.dia;
    const ms = p.d ? p.d.getTime() : null;
    let reseed = false;
    if (cur.length) {
      // Reinicio de día de proceso (señal primaria). El salto de fecha es el RESPALDO
      // cuando el punto actual no trae Dia_Proceso comparable — antes exigía además
      // prevDia===null, que quedaba imposible tras cualquier fila con día (branch muerto).
      if (dia !== null && prevDia !== null && dia < prevDia) reseed = true;
      else if (dia === null && ms !== null && prevMs !== null
        && (ms - prevMs) / 86400000 > RESEED_GAP_DAYS) reseed = true;
    }
    if (reseed) { cycles.push(cur); cur = []; }
    cur.push(p);
    prevDia = dia; // día del punto ANTERIOR (nullable): no comparar contra un día lejano ya pasado
    if (ms !== null) prevMs = ms;
  });
  if (cur.length) cycles.push(cur);
  return cycles;
}

/** Etiqueta de DISPLAY compacta para las series de crecimiento. La AGRUPACIÓN ya está
 *  hecha por la clave completa (`l.key`); esto es PURAMENTE VISUAL y NO mezcla registros:
 *  solo omite del texto los componentes que NO distinguen ninguna serie del conjunto.
 *  El sistema se muestra siempre (ancla, nunca etiqueta vacía). Un componente se muestra
 *  si varía en el conjunto — y cuento el vacío como valor, de modo que si unas series
 *  traen Área/Especie y otras no, ese componente SÍ se muestra (distingue). Por
 *  construcción, dos series que difieran en cualquier componente muestran ese componente
 *  → etiquetas únicas. Aun así, red de seguridad: cualquier colisión revierte a `l.key`. */
function assignDisplayLabels(lotes) {
  const varies = (sel) => new Set(lotes.map((l) => sel(l.comps) || '')).size > 1;
  const showArea = varies((c) => c.area), showEsp = varies((c) => c.esp), showLote = varies((c) => c.lote);
  lotes.forEach((l) => {
    const c = l.comps;
    const parts = [];
    if (c.area && showArea) parts.push(c.area);
    parts.push(c.sis);
    if (c.esp && showEsp) parts.push(c.esp);
    if (c.lote && showLote) parts.push(`L${c.lote}`);
    l.label = parts.filter(Boolean).join(' · ') + (l.siembra ? ` · S${l.siembra}` : '');
  });
  const count = new Map();
  lotes.forEach((l) => count.set(l.label, (count.get(l.label) || 0) + 1));
  lotes.forEach((l) => { if (count.get(l.label) > 1) l.label = l.key; }); // colisión → clave única
}

/** Lotes con sus puntos (día de proceso → Cel/ml). Día = Dia_Proceso si existe,
 *  si no se deriva de la fecha relativa al primer día del lote.
 *  Clave de agrupación (`l.key`, identidad ÚNICA) = Área · Sistema · Especie · Lote: el
 *  mismo nombre de sistema en áreas/especies/lotes distintos NO se fusiona. El LOTE solo
 *  entra en la clave donde es real (Fundas: FP/FM); en el resto (Masivos/Premasivos/
 *  Carboys/PBR) la unidad es el sistema y el Lote podría traer ruido → se ignora. La
 *  etiqueta MOSTRADA (`l.label`) es una versión compacta, ver assignDisplayLabels.
 *  Cada resiembra de esa misma unidad es una serie aparte (sufijo · S2, S3…). */
export function growthByLote(rows) {
  const byLote = new Map();
  const compsByKey = new Map(); // clave → { area, sis, esp, lote }
  rows.forEach((r) => {
    const cel = num(r, 'cel'); if (cel === null) return;
    const area = String(g(r, 'area') || '').trim();
    const sis = String(g(r, 'sistema') || '').trim() || '?';
    const esp = String(g(r, 'especie') || '').trim();
    const loteRaw = String(g(r, 'lote') || '').trim();
    const lote = (sysCat(sis) === 'Fundas') ? loteRaw : ''; // Lote solo distingue en Fundas
    const key = [area, sis, esp, lote ? `L${lote}` : ''].filter(Boolean).join(' · ');
    if (!byLote.has(key)) { byLote.set(key, []); compsByKey.set(key, { area, sis, esp, lote }); }
    byLote.get(key).push({ dia: num(r, 'dia'), d: parseAnyDate(g(r, 'fecha')), cel });
  });
  const lotes = [];
  byLote.forEach((pts, key) => {
    // Divide en siembras: cada ciclo se numera solo si hay ≥2 (para no cambiar la
    // etiqueta del caso normal de una sola siembra).
    const siembras = splitSiembras(pts);
    siembras.forEach((cyclePts, ci) => {
      const times = cyclePts.map((p) => (p.d ? p.d.getTime() : null)).filter((x) => x !== null);
      const minMs = times.length ? minOf(times) : null;
      // Ancla del eje "día de proceso": un punto que trae Dia_Proceso Y fecha fija el
      // origen para los puntos SIN Dia_Proceso. Sin esto, el día real (1-based) y el
      // offset derivado (0-based desde el inicio del ciclo) colisionaban → dos fechas
      // distintas se promediaban en un solo punto y la curva/μ salían falseadas.
      let refDia = null, refMs = null;
      for (const p of cyclePts) {
        const dd = (p.dia === null || p.dia === undefined || isNaN(p.dia)) ? null : p.dia;
        if (dd !== null && p.d) { refDia = dd; refMs = p.d.getTime(); break; }
      }
      const byDay = new Map();
      cyclePts.forEach((p) => {
        let day = (p.dia === null || p.dia === undefined || isNaN(p.dia)) ? null : p.dia;
        if (day === null) {
          if (p.d && refMs !== null) day = refDia + Math.round((p.d.getTime() - refMs) / 86400000);
          else if (p.d && minMs !== null) day = Math.round((p.d.getTime() - minMs) / 86400000);
          else day = 0;
        }
        if (!byDay.has(day)) byDay.set(day, []);
        byDay.get(day).push(p.cel);
      });
      const points = [...byDay.entries()].sort((a, b) => a[0] - b[0]).map(([day, arr]) => ({ day, cel: arr.reduce((x, y) => x + y, 0) / arr.length }));
      const siembra = siembras.length > 1 ? ci + 1 : null;
      lotes.push({ key: siembra ? `${key} · S${ci + 1}` : key, comps: compsByKey.get(key), siembra, points });
    });
  });
  assignDisplayLabels(lotes); // etiqueta corta (solo visual; la agrupación ya está hecha)
  lotes.sort((a, b) => natCmp(a.key, b.key));
  // Sin tope: se grafican TODOS los lotes/sistemas del filtro. En modo Líneas la
  // leyenda en chips permite ocultar/mostrar series; los modos Mini-curvas y Heatmap
  // escalan de forma natural a muchas series (antes se recortaba a 14 y se ocultaban).
  return lotes;
}

/** Datos de la curva de crecimiento (eje día + serie por lote). */
function growthChartData(lotes) {
  const dayset = new Set(); lotes.forEach((l) => l.points.forEach((p) => dayset.add(p.day)));
  const days = [...dayset].sort((a, b) => a - b);
  const series = lotes.map((l) => { const m = new Map(l.points.map((p) => [p.day, p.cel])); return { label: l.label || l.key, data: days.map((d) => (m.has(d) ? m.get(d) : null)) }; });
  return { days, dayLabels: days.map((d) => 'Día ' + d), series };
}

// Rango (días) más allá del cual el eje de cobertura deja de ser un calendario continuo:
// señal de una fecha mal capturada (año/siglo equivocado) que estiraría el eje a miles de
// celdas. Por encima se pasa a modo `sparse` (solo días con dato) y se avisa en pantalla.
const COV_MAX_SPAN = 120;

/**
 * Eje de días de la cobertura, derivado de TODAS las fechas del conjunto (min..max).
 * El "mes" de esta vista es de PRODUCCIÓN (por corrida) y cruza meses de calendario, así
 * que anclarlo al mes de la primera fila con fecha descartaba en silencio el resto: medido,
 * el 63 % de las filas, y el resultado CAMBIABA con el orden de las filas del Sheet (11 vs
 * 19 días). Además el detalle por número de día confundía el 3 de julio con el 3 de junio.
 * @returns {{days:string[], withData:Set<string>, sparse:boolean, from:?Date, to:?Date, span:number}}
 *   `days` = claves 'AAAA-MM-DD' del eje; `withData` = las que tienen registro.
 */
export function covSpan(rows) {
  const ds = (rows || []).map((r) => parseAnyDate(g(r, 'fecha'))).filter(Boolean);
  if (!ds.length) return { days: [], withData: new Set(), sparse: false, from: null, to: null, span: 0 };
  const withData = new Set(ds.map(covKey));
  const min = new Date(minOf(ds.map((d) => d.getTime())));
  const max = new Date(maxOf(ds.map((d) => d.getTime())));
  const d0 = new Date(min.getFullYear(), min.getMonth(), min.getDate());
  const d1 = new Date(max.getFullYear(), max.getMonth(), max.getDate());
  const span = Math.round((d1 - d0) / 86400000) + 1;
  if (span > COV_MAX_SPAN) return { days: [...withData].sort(), withData, sparse: true, from: min, to: max, span };
  const days = [];
  const cur = new Date(d0);
  while (days.length < span) { days.push(covKey(cur)); cur.setDate(cur.getDate() + 1); }
  return { days, withData, sparse: false, from: min, to: max, span };
}

/** Estadísticas del período (de la subvista activa). */
export function periodStats(rows) {
  const cel = rows.map((r) => num(r, 'cel')).filter((v) => v !== null);
  const proto = rows.map((r) => num(r, 'protozoarios')).filter((v) => v !== null);
  const sal = rows.map((r) => num(r, 'salinidad')).filter((v) => v !== null);
  const ph = rows.map((r) => num(r, 'ph')).filter((v) => v !== null);
  const t = rows.map((r) => parseAnyDate(g(r, 'fecha'))).filter(Boolean).map((d) => d.getTime());
  return {
    n: rows.length,
    lotes: new Set(rows.map((r) => g(r, 'lote')).filter(Boolean)).size,
    sistemas: new Set(rows.map((r) => g(r, 'sistema')).filter(Boolean)).size,
    densMin: cel.length ? minOf(cel) : null, densAvg: avg(cel), densMax: cel.length ? maxOf(cel) : null,
    protoAvg: avg(proto), protoAlert: proto.filter((v) => v >= 5).length,
    salAvg: avg(sal), phAvg: avg(ph),
    from: t.length ? new Date(minOf(t)) : null, to: t.length ? new Date(maxOf(t)) : null,
  };
}

/** Composición celular (calidad) por día: suma de Vacías/Semillenas/Alargadas/Muertas por
 *  FECHA (asc). Devuelve {days:[Date], series:{vacias,semillenas,alargadas,muertas}, pctMuertas, n}.
 *  Solo cuenta filas con al menos uno de los 4 conteos. */
export function cellCompositionByDay(rows) {
  const byDay = new Map();
  let sumMuertas = 0, sumTot = 0;
  (rows || []).forEach((r) => {
    const d = parseAnyDate(g(r, 'fecha')); if (!d) return;
    const v = num(r, 'cel_vacias'), s = num(r, 'cel_semillenas'), a = num(r, 'cel_alargadas'), m = num(r, 'cel_muertas');
    if (v === null && s === null && a === null && m === null) return;
    const key = d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate();
    if (!byDay.has(key)) byDay.set(key, { d, vacias: 0, semillenas: 0, alargadas: 0, muertas: 0 });
    const o = byDay.get(key);
    o.vacias += v || 0; o.semillenas += s || 0; o.alargadas += a || 0; o.muertas += m || 0;
    sumMuertas += m || 0; sumTot += (v || 0) + (s || 0) + (a || 0) + (m || 0);
  });
  const entries = [...byDay.values()].sort((x, y) => x.d - y.d);
  return {
    days: entries.map((e) => e.d),
    series: {
      vacias: entries.map((e) => e.vacias),
      semillenas: entries.map((e) => e.semillenas),
      alargadas: entries.map((e) => e.alargadas),
      muertas: entries.map((e) => e.muertas),
    },
    pctMuertas: sumTot > 0 ? Math.round(sumMuertas / sumTot * 100) : null,
    n: entries.length,
  };
}

/** Litros despachados por módulo: Σ Volumen de Despacho agrupado por Modulo_Larv (orden
 *  natural) + total del período. Solo filas con volumen numérico. */
export function dispatchByModule(rows) {
  const byMod = new Map();
  let total = 0;
  (rows || []).forEach((r) => {
    const v = num(r, 'vol_despacho'); if (v === null) return;
    const m = String(g(r, 'modulo') || '').trim() || '—';
    byMod.set(m, (byMod.get(m) || 0) + v);
    total += v;
  });
  const items = [...byMod.entries()].map(([modulo, litros]) => ({ modulo, litros })).sort((a, b) => natCmp(a.modulo, b.modulo));
  return { items, total, n: items.length };
}

/** Tasa de crecimiento ESPECÍFICA por lote (μ, día⁻¹): μ = ln(Nf/N0)/días.
 *  Es el estándar en microalgas y sí considera el tiempo transcurrido (a diferencia
 *  del "% ganado" total, que para un cultivo largo da cifras enormes y poco útiles
 *  como 1016%). `meta` lleva, por barra, duplicaciones/día, tiempo de duplicación y
 *  el % total (para el tooltip). Una barra por lote/siembra. */
export function tasaChartData(lotes) {
  const out = [];
  lotes.forEach((l) => {
    if (l.points.length < 2) return; // necesita inicial y final
    const first = l.points[0], last = l.points[l.points.length - 1];
    const n0 = first.cel, nf = last.cel;
    const days = last.day - first.day;
    if (!(n0 > 0) || !(nf > 0) || !(days > 0)) return; // sin base válida o sin tiempo → no computable
    const mu = Math.log(nf / n0) / days;              // día⁻¹ (puede ser negativa)
    const dbl = mu / Math.LN2;                         // duplicaciones/día
    const tDouble = mu !== 0 ? Math.LN2 / mu : null;   // días para duplicar (null si μ=0)
    const pctTotal = (nf - n0) / n0 * 100;             // % total (referencia)
    out.push({ label: l.label || l.key, val: +mu.toFixed(3), mu, dbl, tDouble, pctTotal, days, n0, nf });
  });
  return { labels: out.map((o) => o.label), values: out.map((o) => o.val), meta: out };
}

/* ============================================================
   VISTA
   ============================================================ */
export function algasView(root) {
  if (!store.globalData.length) {
    root.innerHTML = `<div class="empty-state">📡 Conectando… cargando datos del sistema.</div>`;
    return;
  }
  destroyAllCharts();
  // Se re-renderiza por filtros/mes sin pasar por el router → limpiar overlays huérfanos.
  document.body.classList.remove('modal-open');

  const all = algaeRows();
  if (!all.length) {
    root.innerHTML = headHTML(0)
      + `<div class="empty-state">No se encontraron registros en la hoja <b>Lab_Algas</b> del Google Sheet.</div>`
      + climaModalHTML();
    bind(root);
    return;
  }

  // ── Barra de mes (corrida→mes, alineada con Supervisor/Larvicultura) ──
  //    A29 (2026-11-06) · `numeroDeCorrida`: «581-582» cuenta en el mes de la 581 (con `+c` no caía en ninguno).
  //    Punto 11 (pauta del 12-11, usuario: «Al mes de su fecha») · una fila SIN corrida va al mes de su fecha (`mesDeFila`):
  //    antes no salía en NINGÚN mes en cuanto hubiera alguna con corrida.
  const allCorridas = [...new Set(all.map((r) => g(r, 'corrida')).filter(Boolean))];
  const months = algMonthsList();
  if (vState.month == null || !months.includes(vState.month)) vState.month = months.length ? months[months.length - 1] : 0;
  const monthCorridas = allCorridas.filter((c) => monthIndexOfCorrida(numeroDeCorrida(c)) === vState.month).sort((a, b) => numeroDeCorrida(a) - numeroDeCorrida(b));
  const inMonth = (r) => !months.length || mesDeFila(r) === vState.month;

  // ── Filtros: Corrida + Módulo + Especie + Área (el SISTEMA es una subvista, no un filtro) ──
  const corridas = monthCorridas;
  if (vState.corrida && !corridas.includes(vState.corrida)) vState.corrida = null;
  // ⚠ Se calcula DESPUÉS de validar `vState.corrida` (arriba): los módulos que se ofrecen
  // dependen de la corrida elegida, no del mes entero. Ver `modulosDisponibles`.
  const modulos = modulosDisponibles(all.filter(inMonth), vState.corrida);
  if (vState.modulo && !modulos.includes(vState.modulo)) vState.modulo = null;
  const especies = [...new Set(all.filter(inMonth).map((r) => g(r, 'especie')).filter(Boolean))].sort();
  if (vState.especie && !especies.includes(vState.especie)) vState.especie = null;
  const areas = [...new Set(all.filter(inMonth).map((r) => g(r, 'area')).filter(Boolean))].sort(natCmp);
  if (vState.area && !areas.includes(vState.area)) vState.area = null;

  const baseRows = all.filter((r) => inMonth(r)
    && (!vState.corrida || g(r, 'corrida') === vState.corrida)
    && (!vState.modulo || g(r, 'modulo') === vState.modulo)
    && (!vState.especie || g(r, 'especie') === vState.especie)
    && (!vState.area || g(r, 'area') === vState.area));

  // ── Subvistas por sistema (pestañas; no es un filtro) ──
  const subsPresent = SYS_CATS.filter((c) => baseRows.some((r) => sysCat(g(r, 'sistema')) === c));
  if (!vState.sub || !subsPresent.includes(vState.sub)) { vState.sub = subsPresent[0] || null; vState.sysSel = null; }
  const rows = baseRows.filter((r) => sysCat(g(r, 'sistema')) === vState.sub);

  // ── Sistema concreto dentro de la subvista (selector junto a Estadísticas).
  //    Afina stats + los gráficos analíticos; los KPIs siguen a nivel de categoría.
  const sysOptions = [...new Set(rows.map((r) => g(r, 'sistema')).filter(Boolean))].sort(natCmp);
  if (vState.sysSel && !sysOptions.includes(vState.sysSel)) vState.sysSel = null;
  const chartRows = vState.sysSel ? rows.filter((r) => g(r, 'sistema') === vState.sysSel) : rows;

  // ── HTML ──
  let h = headHTML(baseRows.length);

  h += `<div class="alg-filters">
      <div class="alg-monthbar">
        <button class="alg-month-nav" data-month-nav="-1" ${months.indexOf(vState.month) <= 0 ? 'disabled' : ''} aria-label="Mes anterior">◀</button>
        <span class="alg-month-lbl">📅 ${esc(monthLabelAt(vState.month))}</span>
        <button class="alg-month-nav" data-month-nav="1" ${months.indexOf(vState.month) >= months.length - 1 ? 'disabled' : ''} aria-label="Mes siguiente">▶</button>
      </div>
      ${algSelect('corrida', vState.corrida, corridas, 'Todas las corridas')}
      ${algSelect('modulo', vState.modulo, modulos, 'Todos los módulos')}
      ${algSelect('especie', vState.especie, especies, 'Todas las especies')}
      ${algSelect('area', vState.area, areas, 'Todas las áreas')}
      <button class="alg-daybtn" data-alg-daysum title="Resumen diario de lo registrado en el Google Sheet">📅 Resumen del día</button>
      <button class="alg-daybtn" data-alg-indices title="Índices del mes: contaminación, estabilidad fisicoquímica y rendimiento por técnico">📊 Índices</button>
      <button class="alg-daybtn" data-alg-sanit title="Control sanitario: microbiología de los cultivos de algas (patógenos por sistema, alertas y los patógenos más problemáticos del mes)">🧫 Control sanitario</button>
    </div>`;

  // Subnav: una pestaña por sistema (Masivos/Premasivos/PBR/Fundas/Carboys).
  // role="tab" + aria-selected en cada botón: el contenedor ya era role="tablist", pero sin
  // el rol y el estado en los hijos un lector de pantalla no anuncia cuál está activa.
  h += `<div class="alg-subnav" role="tablist">${subsPresent.length
    ? subsPresent.map((c) => `<button class="alg-pill ${c === vState.sub ? 'is-active' : ''}" data-alg-sub="${esc(c)}" role="tab" aria-selected="${c === vState.sub}" style="--cat:${CAT_COLOR[c]}">${esc(c)}</button>`).join('')
    : '<span class="muted">Sin sistemas con datos en el mes.</span>'}</div>`;

  // Solo las Fundas (FP/FM) manejan Lote; en el resto el KPI/columna Lote no aplica.
  const isFunda = vState.sub === 'Fundas';

  // ── KPIs de la subvista activa ──
  const densProm = avg(rows.map((r) => num(r, 'cel')).filter((v) => v !== null));
  const protoAlert = rows.map((r) => num(r, 'protozoarios')).filter((v) => v !== null).filter((v) => v >= 5).length;
  h += `<div class="alg-kpis">
      ${kpi('📋', 'Registros', String(rows.length))}
      ${kpi('🔬', 'Densidad prom.', densProm === null ? '—' : fmtK(densProm) + ' cel/ml')}
      ${kpi('🦠', 'Protozoarios ≥ 5', `${protoAlert}`, protoAlert > 0)}
      ${isFunda ? kpi('🧫', 'Lotes', String(new Set(rows.map((r) => g(r, 'lote')).filter(Boolean)).size)) : ''}
      ${kpi('⚙️', 'Sistemas', String(new Set(rows.map((r) => g(r, 'sistema')).filter(Boolean)).size))}
      ${kpi('🗑️', 'Descartados', String(rows.filter(isDescartado).length), false, desgloseTexto(cuentaDesc(rows)))}
    </div>`;

  // ── Datos + gráficos de la subvista (afinados por el sistema elegido) ──
  const isBarCat = vState.sub === 'Fundas' || vState.sub === 'Carboys'; // sin tendencia → barras
  const isPBR = vState.sub === 'PBR';
  const catColor = CAT_COLOR[vState.sub] || '#015B76';
  const growthLotes = growthByLote(chartRows);
  const gd = growthChartData(growthLotes);
  const tasa = tasaChartData(growthLotes);
  const barLabels = growthLotes.map((l) => l.label || l.key);
  const barValues = growthLotes.map((l) => maxOf(l.points.map((p) => p.cel)));
  const proto = dailyMulti(chartRows, ['protozoarios', 'ciliados', 'filamentosos']);
  const sal = dailySeries(chartRows, 'salinidad');
  const ph = dailySeries(chartRows, 'ph');
  const temp = dailySeries(chartRows, 'temp');
  const luz = dailySeries(chartRows, 'luz');
  const stats = periodStats(chartRows);
  const cellQ = cellCompositionByDay(chartRows);
  const disp = dispatchByModule(chartRows);

  // Cierres de dibujo reutilizables (render inline + fullscreen estilo Supervisor).
  fsDraw = {
    growth: (hostId, legendId) => {
      const box = document.getElementById(hostId); if (!box) return;
      // Destruye los charts del modo previo ANTES de reemplazar el contenido: al alternar
      // Líneas/Normalizado/Mini-curvas se reemplaza el innerHTML y, sin esto, las instancias
      // Chart.js del modo anterior quedaban huérfanas en el registro (fuga hasta el próximo
      // re-render). Para heatmap (HTML sin canvas) es no-op.
      box.querySelectorAll('canvas[id]').forEach((c) => destroyChart(c.id));
      if (legendId) { const lg = document.getElementById(legendId); if (lg) lg.innerHTML = ''; }
      // Categorías sin tendencia (Fundas/Carboys) → barras, sin conmutador.
      if (isBarCat) { box.style.height = ''; box.innerHTML = `<canvas id="${hostId}_cv"></canvas>`; drawGrowthBar(`${hostId}_cv`, barLabels, barValues, catColor); return; }
      const mode = vState.growthView || 'lines';
      // Heatmap y mini-curvas son HTML/grid → la altura crece con el contenido; el
      // canvas (líneas/normalizado) usa la altura fija de la clase del host.
      box.style.height = (mode === 'heatmap' || mode === 'smult') ? 'auto' : '';
      if (mode === 'heatmap') { box.innerHTML = growthHeatmapHTML(growthLotes, gd.days); return; }
      if (mode === 'smult') { renderSmallMultiples(box, growthLotes); return; }
      box.innerHTML = `<canvas id="${hostId}_cv"></canvas>`;
      drawGrowth(`${hostId}_cv`, gd.dayLabels, gd.series, legendId, { norm: mode === 'norm' });
    },
    tasa: (cid) => drawTasa(cid, tasa.labels, tasa.values, tasa.meta),
    proto: (cid) => drawProto(cid, proto.days, proto.series.protozoarios, proto.series.ciliados, proto.series.filamentosos),
    sal: (cid) => drawDaily(cid, sal.days, sal.values, 'Salinidad', '#015B76'),
    ph: (cid) => drawDaily(cid, ph.days, ph.values, 'pH', '#739842'),
    temp: (cid) => drawDaily(cid, temp.days, temp.values, 'Temperatura', '#CA6378', ' °C'),
    luz: (cid) => drawDaily(cid, luz.days, luz.values, 'Intensidad de luz', '#A06B27', '%'),
    cellq: (cid) => drawCellQuality(cid, cellQ.days, cellQ.series),
    dispatch: (cid) => drawDispatchBars(cid, disp.items.map((x) => 'Mód ' + x.modulo), disp.items.map((x) => x.litros)),
  };

  // Stats del strip del fullscreen (mismos 4: Actual/Prom/Mín/Máx, sobre lo registrado).
  const last = (a) => (a.length ? a[a.length - 1] : null);
  const fK = (v) => fmtK(v);               // densidad cel/ml (abreviada)
  const f1 = (u) => (v) => v.toFixed(1) + u;
  const fMu = (v) => (v === null || v === undefined || isNaN(v)) ? '—' : v.toFixed(2) + ' /d';
  const growthFlat = isBarCat ? barValues.slice() : gd.series.reduce((acc, s) => acc.concat(s.data), []);
  const growthActual = isBarCat
    ? last(barValues)
    : (() => { const li = gd.days.length - 1; const v = gd.series.map((s) => s.data[li]).filter((x) => x !== null && x !== undefined); return v.length ? v.reduce((x, y) => x + y, 0) / v.length : null; })();
  fsStats = {
    growth: statStrip(growthFlat, growthActual, fK),
    tasa: statStrip(tasa.values, last(tasa.values), fMu),
    sal: statStrip(sal.values, last(sal.values), f1(' ppt')),
    ph: statStrip(ph.values, last(ph.values), f1('')),
    temp: statStrip(temp.values, last(temp.values), f1(' °C')),
    luz: statStrip(luz.values, last(luz.values), f1('%')),
  };

  const host = (id, has) => has ? `<canvas id="${id}"></canvas>` : '<div class="empty-state" style="padding:24px">Sin datos para esta subvista.</div>';

  // El acento de los gráficos sigue el color de la categoría activa (--alg-cat).
  const catVar = `--alg-cat:${catColor}`;

  // ── Franja 1 · Desarrollo algal (curva + tasa + estadísticas) ──
  h += algBand('🌱', 'Desarrollo algal', '#186447');
  h += `<div class="alg-an-row" style="${catVar}">
      <div class="card alg-chart-card alg-fs-card">${chHead('📈 Curva de Crecimiento — Densidad Celular ' + (isBarCat ? `<span class="muted">· por ${isFunda ? 'lote' : 'sistema'} (sin tendencia → barras)</span>` : '<span class="muted">· por día · línea = lote/sistema</span>'), growthLotes.length > 0 ? 'growth' : null, isBarCat ? '' : growthModeSelect())}<div class="alg-chart-host alg-host-lg" id="algGrowthHost">${growthLotes.length ? '' : '<div class="empty-state" style="padding:24px">Sin datos para esta subvista.</div>'}</div><div class="alg-legend" id="algGrowthLegend"></div></div>
      <div class="card alg-chart-card">${chHead('📊 Estadísticas del Período <span class="muted">· ' + esc(vState.sub || '') + '</span>', null, algSysSelect(sysOptions, vState.sysSel))}<div class="alg-stats">${statsHTML(stats, isFunda)}</div></div>
    </div>
    ${!isBarCat ? `<div class="alg-charts" style="${catVar}"><div class="card alg-chart-card alg-fs-card">${chHead('📈 Tasa de Crecimiento específica <span class="muted">· μ = ln(final/inicial)/días · día⁻¹</span>', tasa.values.length > 0 ? 'tasa' : null)}<div class="alg-chart-host">${host('algTasa', tasa.values.length > 0)}</div></div></div>` : ''}`;

  // ── Franja · Calidad celular (composición morfológica 100% por día) ──
  h += algBand('🔬', 'Calidad celular', '#A06B27');
  h += `<div class="alg-charts" style="${catVar}">
      <div class="card alg-chart-card alg-fs-card">${chHead('🔬 Composición celular <span class="muted">· % por día · Vacías/Semillenas/Alargadas/Muertas</span>' + (cellQ.pctMuertas != null ? ` <span style="margin-left:8px;font-size:11px;font-weight:700;color:#8A4B4B;background:color-mix(in srgb, #8A4B4B 14%, transparent);padding:1px 8px;border-radius:999px">${cellQ.pctMuertas}% muertas</span>` : ''), cellQ.days.length > 0 ? 'cellq' : null)}<div class="alg-chart-host alg-host-md">${host('algCellQ', cellQ.days.length > 0)}</div></div>
    </div>`;

  // ── Franja 2 · Parámetros fisicoquímicos (mini-gráficos compactos 4-up) ──
  h += algBand('🧪', 'Parámetros fisicoquímicos', '#015B76');
  h += `<div class="alg-charts alg-charts-mini" style="${catVar}">
      <div class="card alg-chart-card alg-fs-card">${chHead('🧂 Salinidad <span class="muted">· ppt</span>', sal.days.length > 0 ? 'sal' : null)}<div class="alg-chart-host alg-host-sm">${host('algSal', sal.days.length > 0)}</div></div>
      <div class="card alg-chart-card alg-fs-card">${chHead('⚗️ pH', ph.days.length > 0 ? 'ph' : null)}<div class="alg-chart-host alg-host-sm">${host('algPh', ph.days.length > 0)}</div></div>
      <div class="card alg-chart-card alg-fs-card">${chHead('🌡️ Temperatura <span class="muted">· °C</span>', temp.days.length > 0 ? 'temp' : null)}<div class="alg-chart-host alg-host-sm">${host('algTemp', temp.days.length > 0)}</div></div>
      ${isPBR ? `<div class="card alg-chart-card alg-fs-card">${chHead('💡 Intensidad de luz <span class="muted">· %</span>', luz.days.length > 0 ? 'luz' : null)}<div class="alg-chart-host alg-host-sm">${host('algLuz', luz.days.length > 0)}</div></div>` : ''}
    </div>`;

  // ── Franja 3 · Sanidad / Contaminación (gráfico medio + watchlist al lado) ──
  // Watchlist: sistemas de la categoría con protozoarios ≥5 o descartes (acción rápida).
  const sanMap = new Map();
  rows.forEach((r) => {
    const s = g(r, 'sistema'); if (!s) return;
    if (!sanMap.has(s)) sanMap.set(s, { proto: 0, protoMax: 0, desc: 0, protoDias: new Set() });
    const o = sanMap.get(s);
    // A30 (2026-11-06, usuario: «Contar días») · DÍAS distintos con protozoarios ≥ 5, como dice el texto: antes contaba
    // registros, y dos lotes del mismo día eran «2 días».
    const p = num(r, 'protozoarios'); if (p !== null) { if (p >= 5) { const d = parseAnyDate(g(r, 'fecha')); o.protoDias.add(d ? d.toDateString() : String(g(r, 'fecha'))); o.proto = o.protoDias.size; } if (p > o.protoMax) o.protoMax = p; }
    if (isDescartado(r)) o.desc++;
  });
  const watch = [...sanMap.entries()].map(([s, o]) => ({ s, ...o }))
    .filter((x) => x.proto > 0 || x.desc > 0)
    .sort((a, b) => (b.proto - a.proto) || (b.protoMax - a.protoMax) || (b.desc - a.desc))
    .slice(0, 8);
  const plur = (n, sing, plu) => `${n} ${n === 1 ? sing : plu}`;
  const watchHTML = watch.length
    ? `<div class="alg-watch-list">${watch.map((x) => `<div class="alg-watch-item"><span class="alg-watch-sys">${esc(x.s)}</span><span class="alg-watch-badges">${x.proto ? `<span class="alg-watch-b is-proto" title="días con protozoarios ≥ 5">🦠 ${plur(x.proto, 'día', 'días')} con protozoarios ≥ 5${x.protoMax ? ` · máx ${x.protoMax.toFixed(0)}` : ''}</span>` : ''}${x.desc ? `<span class="alg-watch-b is-desc" title="cultivos descartados">🗑️ ${plur(x.desc, 'descartado', 'descartados')}</span>` : ''}</span></div>`).join('')}</div>`
    : '<div class="alg-watch-ok">✓ Sin alertas de sanidad en el período.</div>';

  h += algBand('🦠', 'Sanidad / Contaminación', '#CA6378');
  h += `<div class="alg-sanidad-row" style="${catVar}">
      <div class="card alg-chart-card alg-fs-card">${chHead('🦠 Protozoarios · Ciliados · Filamentosos <span class="muted">· obj &lt; 5</span>', proto.days.length > 0 ? 'proto' : null)}<div class="alg-chart-host alg-host-md">${host('algProto', proto.days.length > 0)}</div></div>
      <div class="card alg-chart-card alg-watch">${chHead('⚠️ Watchlist de sanidad <span class="muted">· sistemas a vigilar</span>', null)}${watchHTML}</div>
    </div>`;

  // ── Franja · Despacho de cultivo (litros entregados por módulo) ──
  h += algBand('🚚', 'Despacho de cultivo', '#4F8DA0');
  h += `<div class="alg-charts" style="${catVar}">
      <div class="card alg-chart-card alg-fs-card">${chHead('🚚 Volumen de Despacho por módulo <span class="muted">· litros entregados</span>' + (disp.total > 0 ? ` <span style="margin-left:8px;font-size:11px;font-weight:800;color:#015B76;background:#015B7622;padding:1px 8px;border-radius:999px">💧 ${Math.round(disp.total).toLocaleString('es-EC')} L en el período</span>` : ''), disp.items.length > 0 ? 'dispatch' : null)}<div class="alg-chart-host alg-host-md">${host('algDispatch', disp.items.length > 0)}</div></div>
    </div>`;

  // ── Análisis del mes (independiente del drill-down: responde preguntas del mes) ──
  const monthRows = all.filter(inMonth);
  // ¿Qué se hace más? AGRUPADO POR CATEGORÍA (Masivos, Premasivos, Carboys…),
  // no por sistema individual, para leer el peso de cada naturaleza.
  const catCount = new Map();
  monthRows.forEach((r) => { const c = sysCat(g(r, 'sistema')); if (c && SYS_CATS.includes(c)) catCount.set(c, (catCount.get(c) || 0) + 1); });
  const uso = [...catCount.entries()].sort((a, b) => b[1] - a[1]);
  const usoLabels = uso.map((e) => e[0]);
  const usoValues = uso.map((e) => e[1]);
  const usoColors = usoLabels.map((c) => CAT_COLOR[c] || '#90A4AE');

  // Matriz Corrida × Categoría: biomasa = Σ Cel/ml (Opción 1) + nº de registros (Opción 3).
  const catsPresent = SYS_CATS.filter((c) => monthRows.some((r) => sysCat(g(r, 'sistema')) === c));
  const cellM = {}, corTot = {}, catTot = {};
  monthRows.forEach((r) => {
    const cor = g(r, 'corrida'), cat = sysCat(g(r, 'sistema')), cel = num(r, 'cel');
    if (!cor || !catsPresent.includes(cat)) return;
    const k = cor + '|' + cat;
    cellM[k] = cellM[k] || { cel: 0, n: 0 };
    cellM[k].n++;
    if (cel !== null) { cellM[k].cel += cel; corTot[cor] = (corTot[cor] || 0) + cel; catTot[cat] = (catTot[cat] || 0) + cel; }
  });
  let grand = 0; Object.values(catTot).forEach((v) => (grand += v));
  // Cada celda: Σ cel/ml (negrita) + nº de registros ("· N reg") para no confundir
  // las dos cifras (antes salía "2K·37" sin contexto).
  const mxCell = (o) => o ? `<b>${fmtK(o.cel)}</b> <span class="alg-mx-n" title="registros">· ${o.n} reg</span>` : '<span class="muted">—</span>';
  const matrixTable = `<table class="alg-table alg-matrix">
      <thead><tr><th>Corrida</th>${catsPresent.map((c) => `<th>${esc(c)}</th>`).join('')}<th>Total</th></tr></thead>
      <tbody>
        ${monthCorridas.map((cor) => `<tr><td><b>C${esc(cor)}</b></td>${catsPresent.map((c) => `<td style="text-align:right">${mxCell(cellM[cor + '|' + c])}</td>`).join('')}<td style="text-align:right"><b>${fmtK(corTot[cor] || 0)}</b></td></tr>`).join('')}
        <tr class="alg-mx-total"><td><b>Total</b></td>${catsPresent.map((c) => `<td style="text-align:right"><b>${fmtK(catTot[c] || 0)}</b></td>`).join('')}<td style="text-align:right"><b>${fmtK(grand)}</b></td></tr>
      </tbody>
    </table>`;

  // Indicadores del mes (etiquetas clicables → modales): Biomasa total, Tasa de
  // descarte, Cobertura de registro. Δ vs el mes anterior CON DATOS.
  const ms = algMonthsList();
  const prevMonth = (() => { const i = ms.indexOf(vState.month); return i > 0 ? ms[i - 1] : null; })();
  const prevMonthRows = prevMonth != null ? algMonthRows(prevMonth) : [];
  const bioNow = totalCel(monthRows), bioPrev = totalCel(prevMonthRows);
  const bioD = perDayDelta(bioNow, monthRows, bioPrev, prevMonthRows);
  const prevRef = prevMonthRef(prevMonth);
  const descNow = monthRows.length ? monthRows.filter(isDescartado).length / monthRows.length * 100 : 0;
  const descPrev = prevMonthRows.length ? prevMonthRows.filter(isDescartado).length / prevMonthRows.length * 100 : null;
  const descD = (descPrev !== null) ? descNow - descPrev : null; // puntos porcentuales
  // Cobertura sobre el eje real del mes de PRODUCCIÓN (todas las fechas, no el mes
  // calendario de la primera fila). Mismo criterio que el calendario del modal.
  const cov = covSpan(monthRows);
  const covDays = cov.withData.size;
  const covTotal = cov.days.length;
  // En modo `sparse` el eje son SOLO los días CON dato, así que covDays === covTotal y la
  // fracción se leería como cobertura PERFECTA justo cuando hay una fecha mal capturada.
  // Se omite el denominador (no hay calendario continuo contra el que medir) y se marca la
  // anomalía; el detalle —cuántos días abarca y por qué— está en el modal de Cobertura.
  const covValue = cov.sparse ? `${covDays} días` : `${covDays}${covTotal ? '/' + covTotal : ''} días`;
  const covDelta = cov.sparse ? '<span class="alg-mind-warn">⚠️ rango anómalo</span>' : '';

  h += `<div class="alg-section-title">📊 Análisis del mes <span class="muted" style="font-weight:600;font-size:12px">· ${esc(monthLabelAt(vState.month))}</span></div>
    <div class="alg-mind-row">
      ${mindCard('bio', '🧪', 'Biomasa total del mes', fmtK(bioNow) + ' cel/ml', deltaArrow(bioD, '%', prevRef + ' · por día'))}
      ${mindCard('desc', '🗑️', 'Tasa de descarte', descNow.toFixed(1) + '%', descD === null ? '' : deltaArrowPts(descD, prevRef), desgloseTexto(cuentaDesc(monthRows)))}
      ${mindCard('cov', '📅', 'Cobertura de registro', covValue, covDelta)}
    </div>
    <div class="alg-charts">
      <div class="card alg-chart-card"><div class="alg-chart-title">⚙️ ¿Qué categoría se hace más? <span class="muted">· nº de registros</span></div><div class="alg-chart-host" style="height:${Math.max(220, usoLabels.length * 34 + 40)}px">${usoLabels.length ? '<canvas id="algUso"></canvas>' : '<div class="empty-state" style="padding:24px">Sin datos del mes.</div>'}</div></div>
      <div class="card alg-chart-card"><div class="alg-chart-title">🧪 Biomasa por corrida × categoría <span class="muted">· cada celda: Σ cel/ml · n.º de registros</span></div><div class="alg-table-wrap" style="max-height:300px">${catsPresent.length ? matrixTable : '<div class="empty-state" style="padding:24px">Sin datos del mes.</div>'}</div></div>
    </div>`;

  // ── Bitácora de observaciones (plegable · recientes) ──
  const obsRows = rows.filter((r) => g(r, 'obs')).sort((a, b) => (parseAnyDate(g(b, 'fecha')) || 0) - (parseAnyDate(g(a, 'fecha')) || 0));
  // La columna Lote solo aplica a Fundas (FP/FM); fuera de ellas se omite.
  const obsHead = `<tr><th>Fecha</th><th>Sistema</th>${isFunda ? '<th>Lote</th>' : ''}<th>Día</th><th>Observación</th><th>Técnico</th></tr>`;
  const obsCells = obsRows.map((r) => `<td>${dCell(r)}</td><td><b>${cellTxt(g(r, 'sistema'))}</b></td>${isFunda ? `<td>${cellTxt(g(r, 'lote'))}</td>` : ''}<td>${cellTxt(g(r, 'dia'))}</td><td style="white-space:normal">${cellTxt(g(r, 'obs'))}</td><td>${cellTxt(g(r, 'tecnico'))}</td>`);
  h += collapsibleCard('📝', 'Bitácora de observaciones', obsHead, obsCells, BITA_VISIBLE, 'Sin observaciones para esta subvista.');

  // ── Registros (plegable · recientes) ──
  const sortedRows = [...rows].sort((a, b) => (parseAnyDate(g(b, 'fecha')) || 0) - (parseAnyDate(g(a, 'fecha')) || 0));
  const numCell = (v) => (v === null) ? '<span class="muted">—</span>' : esc(fmtK(v));
  const regCols = ['Fecha', 'Corrida', 'Sistema', 'Área', ...(isFunda ? ['Lote'] : []), 'Día', 'Cel/ml', 'Protoz.', 'Especie', 'Sal.', 'pH', 'Técnico'];
  const regHead = '<tr>' + regCols.map((x) => `<th>${x}</th>`).join('') + '</tr>';
  const regCells = sortedRows.map((r) => `<td>${dCell(r)}</td><td>${cellTxt(g(r, 'corrida'))}</td><td><b>${cellTxt(g(r, 'sistema'))}</b></td><td>${cellTxt(g(r, 'area'))}</td>${isFunda ? `<td>${cellTxt(g(r, 'lote'))}</td>` : ''}<td>${cellTxt(g(r, 'dia'))}</td><td style="text-align:right">${numCell(num(r, 'cel'))}</td><td style="text-align:center">${cellTxt(g(r, 'protozoarios'))}</td><td>${cellTxt(g(r, 'especie'))}</td><td style="text-align:right">${cellTxt(g(r, 'salinidad'))}</td><td style="text-align:right">${cellTxt(g(r, 'ph'))}</td><td>${cellTxt(g(r, 'tecnico'))}</td>`);
  const exportBtn = `<button class="alg-toggle alg-export-btn" data-alg-export title="Descargar Excel por rango de fechas">⬇️ Excel</button>`;
  h += collapsibleCard('📋', 'Registros · ' + (vState.sub || ''), regHead, regCells, REG_VISIBLE, 'Sin registros para esta subvista.', exportBtn);

  // Modal de ampliación (fullscreen) — reutiliza el patrón .sv-modal del Supervisor.
  h += algFsModalHTML();
  // Modal "Resumen del día" (digest diario del Google Sheet).
  h += algDayModalHTML();
  // Modales de los indicadores del mes (Biomasa, Tasa de descarte, Cobertura).
  h += monthModalShell('algBioModal', '🧪 Biomasa total del mes')
    + monthModalShell('algDescModal', '🗑️ Tasa de descarte')
    + monthModalShell('algCovModal', '📅 Cobertura de registro')
    + monthModalShell('algIndicesModal', '📊 Índices del mes')
    + monthModalShell('algSanitModal', '🧫 Control sanitario');
  // Modal de descarga Excel (pide rango de fechas).
  h += algExportModalHTML();
  h += climaModalHTML();   // 🌦 el de la pastilla «Hoy» de la cabecera (2026-10-27)

  root.innerHTML = h;

  // Dibujo aislado: el fallo de un gráfico no rompe los demás.
  const draw = (fn) => { try { fn(); } catch (e) { console.error('[algas] chart', e); } };
  if (growthLotes.length) draw(() => fsDraw.growth('algGrowthHost', 'algGrowthLegend'));
  if (!isBarCat && tasa.values.length) draw(() => fsDraw.tasa('algTasa'));
  if (proto.days.length) draw(() => fsDraw.proto('algProto'));
  if (sal.days.length) draw(() => fsDraw.sal('algSal'));
  if (ph.days.length) draw(() => fsDraw.ph('algPh'));
  if (temp.days.length) draw(() => fsDraw.temp('algTemp'));
  if (isPBR && luz.days.length) draw(() => fsDraw.luz('algLuz'));
  if (cellQ.days.length) draw(() => fsDraw.cellq('algCellQ'));
  if (disp.items.length) draw(() => fsDraw.dispatch('algDispatch'));
  if (usoLabels.length) draw(() => drawUsoSistema('algUso', usoLabels, usoValues, usoColors));

  bind(root);
}

/* ============================================================
   HTML helpers
   ============================================================ */
function headHTML(n) {
  return `<div class="alg-head">
      <div>
        <div class="alg-title"><span class="alg-title-ic">🌿</span> Algas · Laboratorio de microalgas</div>
        <div class="alg-sub">Cultivos por corrida y sistema · ${n} registro(s)</div>
      </div>
      ${climaPastillaHTML()}
    </div>`;
}

/** Franja divisoria de sección (acento superior, como los KPIs principales). */
function algBand(icon, label, color) {
  return `<div class="alg-band" style="border-top-color:${color}"><span class="alg-band-title">${icon} ${esc(label)}</span></div>`;
}

/** Cabecera de tarjeta de gráfico: título + (opcional) botón ⛶ de ampliación y/o
 *  un control extra a la derecha (p.ej. el selector de sistema). */
function chHead(titleHtml, fsKey, extraHtml = '') {
  const right = (extraHtml || '') + (fsKey ? `<button class="alg-fs-btn" data-alg-fs="${esc(fsKey)}" title="Ampliar gráfico" aria-label="Ampliar gráfico">⛶</button>` : '');
  return `<div class="alg-chart-head"><div class="alg-chart-title">${titleHtml}</div>${right ? `<div class="alg-chart-actions">${right}</div>` : ''}</div>`;
}

/** Selector de sistema concreto dentro de la subvista (junto a Estadísticas). */
function algSysSelect(options, value) {
  if (!options.length) return '';
  return `<select class="alg-select alg-select-sm" data-algfilter="sysSel" title="Filtrar por sistema">
      <option value="">Todos los sistemas</option>
      ${options.map((o) => `<option value="${esc(o)}" ${value === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}
    </select>`;
}

/** Conmutador del tipo de gráfico de la Curva de Crecimiento (junto al ⛶). */
function growthModeSelect() {
  return `<select class="alg-select alg-select-sm" data-algfilter="growthView" title="Tipo de gráfico de la curva">
      ${GROWTH_MODES.map(([v, l]) => `<option value="${v}" ${vState.growthView === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}
    </select>`;
}

/** Heatmap día × lote/sistema: filas = cultivo, columnas = día, color = densidad (cel/ml). */
function growthHeatmapHTML(lotes, days) {
  if (!lotes.length || !days.length) return '<div class="empty-state" style="padding:24px">Sin datos para esta subvista.</div>';
  let mx = 0; lotes.forEach((l) => l.points.forEach((p) => { if (p.cel > mx) mx = p.cel; }));
  const bg = (v) => { if (v === null || v === undefined) return ''; const t = mx ? v / mx : 0; return `background:rgba(1,91,118,${(0.12 + 0.8 * t).toFixed(2)});color:${t > 0.5 ? '#fff' : '#0a3d44'}`; };
  const head = `<tr><th class="alg-gh-rowh">Lote / Sistema</th>${days.map((d) => `<th>Día ${d}</th>`).join('')}</tr>`;
  const body = lotes.map((l) => {
    const m = new Map(l.points.map((p) => [p.day, p.cel]));
    const cells = days.map((d) => { const v = m.has(d) ? m.get(d) : null; return `<td style="${bg(v)}" title="${v === null ? 'sin dato' : fmtK(v) + ' cel/ml'}">${v === null ? '·' : fmtK(v)}</td>`; }).join('');
    return `<tr><th class="alg-gh-rowh">${esc(l.label || l.key)}</th>${cells}</tr>`;
  }).join('');
  return `<div class="alg-gh-wrap"><table class="alg-gh-table"><thead>${head}</thead><tbody>${body}</tbody></table></div>
    <div class="alg-gh-legend"><span>menor</span><span class="alg-gh-bar"></span><span>mayor densidad</span></div>`;
}

/** Small-multiples: una mini-curva por lote/sistema en una rejilla. */
function renderSmallMultiples(box, lotes) {
  if (!lotes.length) { box.innerHTML = '<div class="empty-state" style="padding:24px">Sin datos para esta subvista.</div>'; return; }
  box.innerHTML = `<div class="alg-smult">${lotes.map((l, i) => `<div class="alg-smult-cell"><div class="alg-smult-title" style="color:${algColor(i)}">${esc(l.label || l.key)}</div><div class="alg-smult-host"><canvas id="algSm_${box.id}_${i}"></canvas></div></div>`).join('')}</div>`;
  lotes.forEach((l, i) => { try { drawGrowthMini(`algSm_${box.id}_${i}`, l.points.map((p) => 'D' + p.day), l.points.map((p) => p.cel), algColor(i)); } catch (e) { console.error('[algas] smult', e); } });
}

/** HTML del modal de ampliación (un canvas grande reutilizado por todos los gráficos). */
function algFsModalHTML() {
  return `<div class="sv-modal" id="algFsModal" data-alg-fs-overlay>
    <div class="sv-modal-card lv-fs-card">
      <div class="sv-modal-head"><span class="sv-modal-title" id="algFsTitle">Gráfico</span><button class="sv-modal-x" data-alg-fs-close aria-label="Cerrar">✕</button></div>
      <div class="sv-modal-body"><div class="sv-modal-kpis" id="algFsMeta"></div><div class="lv-fs-chart" id="algFsChart"><canvas id="algFsCanvas"></canvas></div><div class="alg-legend" id="algFsLegend"></div></div>
    </div>
  </div>`;
}

/** Resumen Actual/Promedio/Mín/Máx para el strip del fullscreen (estilo Vista Tanque). */
function statStrip(arr, actual, fmt) {
  const a = arr.filter((v) => v !== null && v !== undefined && !isNaN(v));
  if (!a.length) return null;
  return { actual: (actual === null || actual === undefined || isNaN(actual)) ? null : actual, prom: a.reduce((x, y) => x + y, 0) / a.length, min: minOf(a), max: maxOf(a), fmt };
}
function fsMetaHTML(s) {
  if (!s) return '';
  const cell = (v, lbl) => `<span class="sv-modal-kpi"><b>${v === null ? '—' : s.fmt(v)}</b>${lbl}</span>`;
  return cell(s.actual, 'actual') + cell(s.prom, 'prom.') + cell(s.min, 'mín.') + cell(s.max, 'máx.');
}

function openAlgFs(root, key) {
  const overlay = root.querySelector('#algFsModal');
  if (!overlay || !fsDraw[key]) return;
  const t = root.querySelector('#algFsTitle'); if (t) t.textContent = FS_TITLE[key] || 'Gráfico';
  const meta = root.querySelector('#algFsMeta'); if (meta) meta.innerHTML = fsMetaHTML(fsStats[key]); // Actual/Prom/Mín/Máx
  const leg = root.querySelector('#algFsLegend'); if (leg) leg.innerHTML = ''; // la leyenda-chip solo la rellena la curva
  const box = root.querySelector('#algFsChart');
  destroyFsCharts(root);
  overlay.classList.add('sv-open');
  document.body.classList.add('modal-open'); // pausa el auto-refresco mientras está abierto
  if (key === 'growth') {
    // El render de crecimiento gestiona su propio contenido (canvas / mini-curvas / heatmap).
    requestAnimationFrame(() => { try { fsDraw.growth('algFsChart', 'algFsLegend'); } catch (e) { console.error('[algas] fs', e); } });
  } else {
    if (box) box.innerHTML = '<canvas id="algFsCanvas"></canvas>';
    requestAnimationFrame(() => { try { fsDraw[key]('algFsCanvas'); } catch (e) { console.error('[algas] fs', e); } });
  }
}

/** Destruye los charts que pudo crear el fullscreen (canvas único o mini-curvas). */
function destroyFsCharts(root) {
  destroyChart('algFsCanvas');
  const box = root.querySelector('#algFsChart');
  if (box) box.querySelectorAll('canvas[id]').forEach((c) => destroyChart(c.id));
}

function closeAlgFs(root) {
  const overlay = root.querySelector('#algFsModal');
  if (overlay) overlay.classList.remove('sv-open');
  document.body.classList.remove('modal-open');
  destroyFsCharts(root);
}

/* ---- Resumen del día (modal) ---- */
/** Días con registro en TODO el histórico de Lab_Algas (asc por fecha). */
function algDayIndex() {
  const byDay = new Map();
  algaeRows().forEach((r) => {
    const d = parseAnyDate(g(r, 'fecha'));
    if (!d || isNaN(d)) return;
    const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    if (!byDay.has(key)) byDay.set(key, { key, dateMs: d.getTime(), label: fmtShort(d), rows: [] });
    byDay.get(key).rows.push(r);
  });
  return [...byDay.values()].sort((a, b) => a.dateMs - b.dateMs);
}

function algDayModalHTML() {
  return `<div class="sv-modal" id="algDayModal" data-alg-day-overlay>
    <div class="sv-modal-card alg-day-card">
      <div class="sv-modal-head"><span class="sv-modal-title">📅 Resumen diario</span><button class="sv-modal-x" data-alg-day-close aria-label="Cerrar">✕</button></div>
      <div class="alg-day-nav">
        <button class="alg-month-nav" data-alg-day-nav="-1" aria-label="Día anterior">◀</button>
        <span class="alg-day-label" id="algDayLabel">—</span>
        <button class="alg-month-nav" data-alg-day-nav="1" aria-label="Día siguiente">▶</button>
      </div>
      <div class="sv-modal-body" id="algDayBody"></div>
    </div>
  </div>`;
}

function openDaySum(root) {
  const overlay = root.querySelector('#algDayModal'); if (!overlay) return;
  const days = algDayIndex();
  if (daySumIdx === null || daySumIdx < 0 || daySumIdx >= days.length) daySumIdx = days.length - 1;
  renderDaySum(root, days);
  overlay.classList.add('sv-open');
  document.body.classList.add('modal-open'); // pausa el auto-refresco mientras está abierto
}

function stepDaySum(root, dir) {
  const days = algDayIndex();
  const ni = (daySumIdx == null ? days.length - 1 : daySumIdx) + dir;
  if (ni < 0 || ni >= days.length) return;
  daySumIdx = ni;
  renderDaySum(root, days);
}

function renderDaySum(root, days) {
  const lbl = root.querySelector('#algDayLabel'); const body = root.querySelector('#algDayBody');
  const prevBtn = root.querySelector('[data-alg-day-nav="-1"]'); const nextBtn = root.querySelector('[data-alg-day-nav="1"]');
  if (lbl) lbl.textContent = days.length && daySumIdx != null ? days[daySumIdx].label : '—';
  if (prevBtn) prevBtn.disabled = !(daySumIdx > 0);
  if (nextBtn) nextBtn.disabled = !(daySumIdx < days.length - 1);
  if (body) body.innerHTML = daySummaryBody(days, daySumIdx);
}

function closeDaySum(root) {
  const overlay = root.querySelector('#algDayModal'); if (overlay) overlay.classList.remove('sv-open');
  document.body.classList.remove('modal-open');
}

/** Cuerpo del resumen de un día: KPIs + por categoría + fisicoquímicos +
 *  especies/técnicos + observaciones, con comparativa vs el día anterior. */
function daySummaryBody(days, idx) {
  if (!days.length || idx == null) return '<div class="empty-state" style="padding:30px">Sin días con registro.</div>';
  const day = days[idx];
  const prev = idx > 0 ? days[idx - 1] : null;
  const R = day.rows;

  const cels = R.map((r) => num(r, 'cel')).filter((v) => v !== null);
  const densAvg = avg(cels);
  const protoAlert = R.map((r) => num(r, 'protozoarios')).filter((v) => v !== null).filter((v) => v >= 5).length;
  const descart = R.filter(isDescartado).length;
  const sistemas = new Set(R.map((r) => g(r, 'sistema')).filter(Boolean)).size;

  const prevAvg = prev ? avg(prev.rows.map((r) => num(r, 'cel')).filter((v) => v !== null)) : null;
  const dDens = (densAvg !== null && prevAvg) ? (densAvg - prevAvg) / prevAvg * 100 : null;
  const dReg = prev ? R.length - prev.rows.length : null;
  const arrowP = (x) => x === null ? '' : x > 0 ? `<span class="alg-up">▲${Math.abs(x).toFixed(0)}%</span>` : x < 0 ? `<span class="alg-down">▼${Math.abs(x).toFixed(0)}%</span>` : '<span class="muted">=</span>';
  const arrowN = (x) => x === null ? '' : x > 0 ? `<span class="alg-up">▲${x}</span>` : x < 0 ? `<span class="alg-down">▼${Math.abs(x)}</span>` : '<span class="muted">=</span>';
  const pill = (label, val, extra = '') => `<span class="alg-day-kpi"><b>${esc(String(val))}</b>${esc(label)}${extra ? ` <span class="alg-day-delta">${extra}</span>` : ''}</span>`;

  const kpis = `<div class="alg-day-kpis">
    ${pill('registros', R.length, arrowN(dReg))}
    ${pill('sistemas', sistemas)}
    ${pill('densidad prom.', densAvg === null ? '—' : fmtK(densAvg), arrowP(dDens))}
    ${pill('protoz. ≥5', protoAlert)}
    ${pill('descartados', descart, desgloseTexto(cuentaDesc(R)))}
  </div>`;

  const catRows = SYS_CATS.map((c) => {
    const rr = R.filter((r) => sysCat(g(r, 'sistema')) === c);
    if (!rr.length) return null;
    return { c, n: rr.length, avg: avg(rr.map((r) => num(r, 'cel')).filter((v) => v !== null)) };
  }).filter(Boolean);
  const catTable = catRows.length
    ? `<table class="alg-table"><thead><tr><th>Categoría</th><th style="text-align:right">Registros</th><th style="text-align:right">Densidad prom.</th></tr></thead><tbody>${catRows.map((x) => `<tr><td><b>${esc(x.c)}</b></td><td style="text-align:right">${x.n}</td><td style="text-align:right">${x.avg === null ? '—' : fmtK(x.avg) + ' cel/ml'}</td></tr>`).join('')}</tbody></table>`
    : '<div class="muted" style="padding:8px">Sin categorías.</div>';

  const pAvg = (key) => { const a = R.map((r) => num(r, key)).filter((v) => v !== null); return a.length ? avg(a) : null; };
  const fq = [['🧂 Salinidad', pAvg('salinidad'), ' ppt'], ['⚗️ pH', pAvg('ph'), ''], ['🌡️ Temperatura', pAvg('temp'), ' °C'], ['💡 Luz', pAvg('luz'), ' %']];
  const fqHtml = `<div class="alg-day-fq">${fq.map(([lbl, v, u]) => `<div class="alg-day-fq-item"><span class="alg-day-fq-lbl">${lbl}</span><span class="alg-day-fq-val">${v === null ? '—' : v.toFixed(1) + u}</span></div>`).join('')}</div>`;

  const countBy = (key, norm) => { const m = new Map(); R.forEach((r) => { const v = norm ? norm(g(r, key)) : g(r, key); if (v) m.set(v, (m.get(v) || 0) + 1); }); return [...m.entries()].sort((a, b) => b[1] - a[1]); };
  const espChips = countBy('especie').map(([e, n]) => `<span class="alg-chip">${esc(especieLabel(e))} <b>${n}</b></span>`).join('') || '<span class="muted">—</span>';
  // Técnicos normalizados (unifica variantes de tipeo del mismo nombre).
  const tecChips = countBy('tecnico', normalizeTecnico).map(([t, n]) => `<span class="alg-chip">${esc(t)} <b>${n}</b></span>`).join('') || '<span class="muted">—</span>';

  const obs = R.filter((r) => g(r, 'obs'));
  const obsHtml = obs.length
    ? `<ul class="alg-day-obs-list">${obs.map((r) => `<li><b>${esc(g(r, 'sistema') || '—')}</b>${g(r, 'lote') ? ' · L' + esc(g(r, 'lote')) : ''}: ${esc(g(r, 'obs'))}</li>`).join('')}</ul>`
    : '<div class="muted">Sin observaciones.</div>';

  return kpis + `<div class="alg-day-grid">
    <div class="alg-day-block alg-day-block-wide"><h4 class="alg-day-h">⚙️ Por categoría</h4>${catTable}</div>
    <div class="alg-day-block"><h4 class="alg-day-h">🧪 Fisicoquímicos</h4>${fqHtml}</div>
    <div class="alg-day-block"><h4 class="alg-day-h">🦠 Especies</h4><div class="alg-chips">${espChips}</div></div>
    <div class="alg-day-block alg-day-block-wide"><h4 class="alg-day-h">🧑‍🔬 Técnicos</h4><div class="alg-chips">${tecChips}</div></div>
  </div>
  <div class="alg-day-block" style="margin-top:12px"><h4 class="alg-day-h">📝 Observaciones del día <span class="muted">· ${obs.length}</span></h4>${obsHtml}</div>`;
}

/* ---- Indicadores del mes: helpers + modales ---- */
/** Meses (índices) presentes en TODO el histórico de Lab_Algas (asc). */
/** Punto 11 · el mes de una fila: el de su corrida y, sin ella, el de su fecha (prodCalendar · mesDeCorridaOFecha). */
function mesDeFila(r) { return mesDeCorridaOFecha(g(r, 'corrida'), g(r, 'fecha')); }
function algMonthsList() {
  return [...new Set(algaeRows().map(mesDeFila).filter((i) => i >= 0))].sort((a, b) => a - b);
}
/** Filas de Lab_Algas cuyo mes (por corrida; sin ella, por fecha) es `monthIdx`. */
function algMonthRows(monthIdx) {
  return algaeRows().filter((r) => mesDeFila(r) === monthIdx);
}
// Rango de fechas [lo, hi] del mes de producción `monthIdx`, expandido a los límites de
// los meses-calendario que toca. ⚠ Las muestras de Microbiología y Calidad de Agua de
// algas NO traen corrida (verificado en las hojas reales), solo fecha, así que NO se
// pueden mapear por corrida como el resto de la vista. Se vinculan por fecha: se toma el
// rango de las filas de Lab_Algas del mes (covSpan, mismo criterio que la cobertura) y se
// expande al mes-calendario porque estos análisis son mensuales/esporádicos y no coinciden
// con los días de registro diario del cultivo — anclarlos al rango exacto los perdería.
function algMonthDateWindow(monthIdx) {
  const cov = covSpan(algMonthRows(monthIdx));
  if (!cov.from) return null;
  return {
    lo: new Date(cov.from.getFullYear(), cov.from.getMonth(), 1, 0, 0, 0),
    hi: new Date(cov.to.getFullYear(), cov.to.getMonth() + 1, 0, 23, 59, 59, 999),
  };
}
/** Filas de Microbiología de algas dentro de la ventana de fechas del mes `monthIdx`. */
function micAlgRowsOfMonth(monthIdx) {
  const w = algMonthDateWindow(monthIdx); if (!w) return [];
  return store.globalData.filter((r) => { if (!isMicAlgaeRow(r)) return false; const d = micCtx(r).fecha; return d && !isNaN(d) && d >= w.lo && d <= w.hi; });
}
/** Filas de Calidad de Agua de algas (formato "Algas", cloro) dentro de la ventana del mes. */
function calAlgRowsOfMonth(monthIdx) {
  const w = algMonthDateWindow(monthIdx); if (!w) return [];
  return store.globalData.filter((r) => { if (!isCalAguaRow(r) || !/algas/i.test(calCtx(r).depto || '')) return false; const d = calCtx(r).fecha; return d && !isNaN(d) && d >= w.lo && d <= w.hi; });
}
const totalCel = (rows) => rows.reduce((s, r) => { const v = num(r, 'cel'); return s + (v || 0); }, 0);
// (monthDaysOf eliminada: anclaba al mes-calendario de la primera fila; su papel lo
//  cumple ahora covSpan, que deriva el eje de TODAS las fechas.)

/* El mes comparado es el anterior CON DATOS, que tras una parada puede no ser el mes
   calendario previo: con datos en marzo y junio, la etiqueta «vs mes ant.» salía idéntica
   a la de una comparación mayo→junio (medido). Se NOMBRA el mes contra el que se compara,
   así que el rótulo nunca puede mentir sobre el hueco. */
const prevMonthRef = (prevIdx) => (prevIdx == null ? 'mes ant.' : monthLabelAt(prevIdx));

/** Flecha ▲▼ de variación porcentual (Δ%) con color. `ref` nombra el mes comparado. */
function deltaArrow(pct, suffix = '%', ref = 'mes ant.') {
  if (pct === null || pct === undefined || isNaN(pct)) return '';
  if (pct > 0) return `<span class="alg-up">▲ ${Math.abs(pct).toFixed(0)}${suffix} vs ${esc(ref)}</span>`;
  if (pct < 0) return `<span class="alg-down">▼ ${Math.abs(pct).toFixed(0)}${suffix} vs ${esc(ref)}</span>`;
  return `<span class="muted">= vs ${esc(ref)}</span>`;
}
/** Flecha en PUNTOS porcentuales (para la tasa de descarte). Subir descarte es malo. */
function deltaArrowPts(pts, ref = 'mes ant.') {
  if (pts === null || pts === undefined || isNaN(pts)) return '';
  if (pts > 0) return `<span class="alg-down">▲ ${Math.abs(pts).toFixed(1)} pp vs ${esc(ref)}</span>`;
  if (pts < 0) return `<span class="alg-up">▼ ${Math.abs(pts).toFixed(1)} pp vs ${esc(ref)}</span>`;
  return `<span class="muted">= vs ${esc(ref)}</span>`;
}

/* La biomasa del mes es una SUMA, así que un mes EN CURSO se comparaba contra uno completo
   y la flecha medía días transcurridos, no producción: con una productividad diaria idéntica
   (1000 cel/ml por día en ambos meses) la tarjeta anunciaba «▼ 85 %» solo porque llevaba 3
   días de 20 (medido). Y la vista ABRE en el último mes con datos, o sea justo en el mes a
   medias. La Δ se calcula sobre el PROMEDIO DIARIO —Σ cel/ml ÷ días con registro—, que sí es
   comparable; el valor grande de la tarjeta sigue siendo el total. La tasa de descarte no
   necesita esto: al ser una tasa ya era inmune al nº de días (verificado). */
function perDayDelta(nowTotal, nowRows, prevTotal, prevRows) {
  const dNow = covSpan(nowRows).withData.size, dPrev = covSpan(prevRows).withData.size;
  if (!dNow || !dPrev) return null;
  const pNow = nowTotal / dNow, pPrev = prevTotal / dPrev;
  return pPrev ? (pNow - pPrev) / pPrev * 100 : null;
}

/** Tarjeta-indicador clicable (abre su modal). */
function mindCard(key, icon, label, value, delta, sub = '') {
  return `<button class="alg-mind" data-alg-open="${key}" title="Ver detalle">
      <span class="alg-mind-ic">${icon}</span>
      <span class="alg-mind-body">
        <span class="alg-mind-lbl">${esc(label)}</span>
        <span class="alg-mind-val">${value}</span>
        ${delta ? `<span class="alg-mind-delta">${delta}</span>` : ''}
        ${sub ? `<span class="alg-mind-sub">${esc(sub)}</span>` : ''}
      </span>
      <span class="alg-mind-go">⤢</span>
    </button>`;
}

/** Cáscara de modal de mes (cabecera + cuerpo vacío que se rellena al abrir). */
function monthModalShell(id, title) {
  return `<div class="sv-modal" id="${id}" data-alg-moverlay>
    <div class="sv-modal-card alg-month-card">
      <div class="sv-modal-head"><span class="sv-modal-title">${title}</span><button class="sv-modal-x" data-alg-mclose aria-label="Cerrar">✕</button></div>
      <div class="sv-modal-body" id="${id}Body"></div>
    </div>
  </div>`;
}

function closeMonthModals(root) {
  ['algBioModal', 'algDescModal', 'algCovModal', 'algIndicesModal', 'algSanitModal'].forEach((id) => { const m = root.querySelector('#' + id); if (m) m.classList.remove('sv-open'); });
  document.body.classList.remove('modal-open');
  ['algBioCanvas', 'algDescLine', 'algDescBars', 'algSanitBars'].forEach(destroyChart);
}

/** Abre el modal de Índices del mes (contaminación · estabilidad fisicoquímica · técnico). */
function openIndices(root) {
  closeMonthModals(root); // cierra cualquier otro modal de mes antes de abrir (evita apilarlos)
  fillIndicesModal(root);
  const m = root.querySelector('#algIndicesModal');
  if (m) { m.classList.add('sv-open'); document.body.classList.add('modal-open'); }
}

/** Calcula y pinta los Índices sobre el mes activo. */
function fillIndicesModal(root) {
  const body = root.querySelector('#algIndicesModalBody'); if (!body) return;
  const R = algMonthRows(vState.month);
  if (!R.length) { body.innerHTML = '<div class="empty-state" style="padding:24px">Sin registros en el mes.</div>'; return; }

  // 1) Índice de contaminación (Protozoarios + Ciliados + Filamentosos)
  const comp = (key) => { const a = R.map((r) => num(r, key)).filter((v) => v !== null); return { avg: a.length ? avg(a) : null, max: a.length ? maxOf(a) : null, n: a.length }; };
  const comps = [['🦠 Protozoarios', comp('protozoarios')], ['🌀 Ciliados', comp('ciliados')], ['🧵 Filamentosos', comp('filamentosos')]];
  const combVals = R.map((r) => { const p = num(r, 'protozoarios'), ci = num(r, 'ciliados'), fi = num(r, 'filamentosos'); return (p === null && ci === null && fi === null) ? null : (p || 0) + (ci || 0) + (fi || 0); }).filter((v) => v !== null);
  const combAvg = combVals.length ? avg(combVals) : null;
  const protoMeas = R.map((r) => num(r, 'protozoarios')).filter((v) => v !== null);
  const protoAlertPct = protoMeas.length ? protoMeas.filter((v) => v >= 5).length / protoMeas.length * 100 : null;
  const lvl = combAvg === null ? { t: '—', c: 'var(--c-text-muted)' } : combAvg < ALG_CONTAM_LEVELS.bajo ? { t: 'Bajo', c: '#186447' } : combAvg <= ALG_CONTAM_LEVELS.alto ? { t: 'Medio', c: '#A06B27' } : { t: 'Alto', c: '#CA6378' };
  const f1 = (v, u = '') => v === null ? '—' : v.toFixed(1) + u;
  const contamCard = `<div class="alg-month-block">
      <h4 class="alg-day-h">🦠 Índice de contaminación <span class="muted">· Protozoarios + Ciliados + Filamentosos por registro</span></h4>
      <div class="alg-day-kpis">
        <span class="alg-day-kpi"><b style="color:${lvl.c}">${esc(lvl.t)}</b>nivel</span>
        <span class="alg-day-kpi"><b>${f1(combAvg)}</b>índice combinado</span>
        <span class="alg-day-kpi"><b>${f1(protoAlertPct, '%')}</b>registros protoz. ≥ 5</span>
      </div>
      <table class="alg-table"><thead><tr><th>Componente</th><th style="text-align:right">Promedio</th><th style="text-align:right">Máx.</th><th style="text-align:right">Registros</th></tr></thead>
        <tbody>${comps.map(([l, c]) => `<tr><td><b>${l}</b></td><td style="text-align:right">${f1(c.avg)}</td><td style="text-align:right">${c.max === null ? '—' : c.max.toFixed(0)}</td><td style="text-align:right">${c.n}</td></tr>`).join('')}</tbody></table>
      <div class="muted" style="font-size:11px;margin-top:8px">Niveles: &lt; ${ALG_CONTAM_LEVELS.bajo} Bajo · ${ALG_CONTAM_LEVELS.bajo}–${ALG_CONTAM_LEVELS.alto} Medio · &gt; ${ALG_CONTAM_LEVELS.alto} Alto.</div>
    </div>`;

  // 2) Estabilidad fisicoquímica (% de registros dentro de rango óptimo)
  const stab = (key, range) => { const a = R.map((r) => num(r, key)).filter((v) => v !== null); const inR = a.filter((v) => v >= range[0] && v <= range[1]).length; return { n: a.length, in: inR, pct: a.length ? inR / a.length * 100 : null, lo: range[0], hi: range[1] }; };
  const stabs = [['🧂 Salinidad', stab('salinidad', ALG_OPT_RANGES.salinidad), ' ppt'], ['⚗️ pH', stab('ph', ALG_OPT_RANGES.ph), ''], ['🌡️ Temperatura', stab('temp', ALG_OPT_RANGES.temp), ' °C']];
  const stabValid = stabs.map((s) => s[1]).filter((s) => s.pct !== null);
  const stabOverall = stabValid.length ? avg(stabValid.map((s) => s.pct)) : null;
  const stabCard = `<div class="alg-month-block">
      <h4 class="alg-day-h">🧪 Estabilidad fisicoquímica <span class="muted">· % de registros dentro de rango óptimo</span></h4>
      <div class="alg-day-kpis"><span class="alg-day-kpi"><b>${f1(stabOverall, '%')}</b>estabilidad global</span></div>
      <table class="alg-table"><thead><tr><th>Parámetro</th><th style="text-align:right">Rango óptimo</th><th style="text-align:right">En rango</th><th style="text-align:right">% estable</th></tr></thead>
        <tbody>${stabs.map(([l, s, u]) => `<tr><td><b>${l}</b></td><td style="text-align:right">${s.lo}–${s.hi}${u}</td><td style="text-align:right">${s.in}/${s.n}</td><td style="text-align:right"><b>${f1(s.pct, '%')}</b></td></tr>`).join('')}</tbody></table>
    </div>`;

  // 3) Rendimiento por técnico
  const tecMap = new Map();
  R.forEach((r) => { const t = normalizeTecnico(g(r, 'tecnico')) || '—'; if (!tecMap.has(t)) tecMap.set(t, []); tecMap.get(t).push(r); });
  const tecRows = [...tecMap.entries()].map(([t, rr]) => {
    const dens = rr.map((r) => num(r, 'cel')).filter((v) => v !== null);
    const desc = rr.filter(isDescartado).length;
    const protoA = rr.map((r) => num(r, 'protozoarios')).filter((v) => v !== null).filter((v) => v >= 5).length;
    return { t, n: rr.length, dens: dens.length ? avg(dens) : null, descPct: rr.length ? desc / rr.length * 100 : 0, protoA, desg: desgloseTexto(cuentaDesc(rr)) };
  }).sort((a, b) => b.n - a.n);
  const tecCard = `<div class="alg-month-block">
      <h4 class="alg-day-h">🧑‍🔬 Rendimiento por técnico <span class="muted">· del mes</span></h4>
      <table class="alg-table"><thead><tr><th>Técnico</th><th style="text-align:right">Registros</th><th style="text-align:right">Densidad media</th><th style="text-align:right">% descarte</th><th style="text-align:right">Protoz. ≥ 5</th></tr></thead>
        <tbody>${tecRows.map((x) => `<tr><td><b>${esc(x.t)}</b></td><td style="text-align:right">${x.n}</td><td style="text-align:right">${x.dens === null ? '—' : fmtK(x.dens) + ' cel/ml'}</td><td style="text-align:right">${x.descPct.toFixed(1)}%${x.desg ? `<div class="alg-desc-mini">${esc(x.desg)}</div>` : ''}</td><td style="text-align:right">${x.protoA}</td></tr>`).join('')}</tbody></table>
    </div>`;

  body.innerHTML = `<div class="alg-month-headline muted">${esc(monthLabelAt(vState.month))} · ${R.length} registro(s) del mes</div>${contamCard}${stabCard}${tecCard}`;
}

/** Abre el Control sanitario del mes (microbiología de los cultivos de algas). */
function openSanit(root) {
  closeMonthModals(root);
  fillSanitModal(root);
  const m = root.querySelector('#algSanitModal');
  if (m) { m.classList.add('sv-open'); document.body.classList.add('modal-open'); }
}

/** Calcula y pinta el Control sanitario sobre el mes activo (microbiología + cloro). */
function fillSanitModal(root) {
  const body = root.querySelector('#algSanitModalBody'); if (!body) return;
  const d = algSanitData(micAlgRowsOfMonth(vState.month));
  const cl = algCloroData(calAlgRowsOfMonth(vState.month));
  const headline = `<div class="alg-month-headline muted">${esc(monthLabelAt(vState.month))} · ${d.n} análisis de microbiología · ${cl.n} muestra(s) de cloro (calidad de agua)</div>`;
  if (!d.n && !cl.n) {
    body.innerHTML = headline + '<div class="empty-state" style="padding:24px">Sin control sanitario de algas en el mes.<br><span class="muted" style="font-size:12px">Microbiología: formatos Algas Hisopado / Mensual / Fundas y Masivos. Calidad de Agua: formato Algas (cloro).</span></div>';
    return;
  }
  const f1 = (v, u = '') => (v === null || v === undefined) ? '—' : v.toFixed(1) + u;
  const f2 = (v, u = '') => (v === null || v === undefined) ? '—' : v.toFixed(2) + u;
  let html = headline;

  // ── Microbiología ──
  if (d.n) {
    const alertColor = d.alertPct === null ? 'var(--c-text-muted)' : d.alertPct >= 40 ? NIVEL_COLOR['Elevado'] : d.alertPct >= 15 ? NIVEL_COLOR['Moderado'] : NIVEL_COLOR['Mínimo'];
    html += `<div class="alg-month-block">
        <h4 class="alg-day-h">🚦 Semáforo sanitario <span class="muted">· microbiología · sobre ${d.analizados} análisis con nivel medido</span></h4>
        <div class="alg-day-kpis">
          <span class="alg-day-kpi"><b style="color:${alertColor}">${f1(d.alertPct, '%')}</b>análisis en alerta</span>
          <span class="alg-day-kpi"><b>${d.dominante ? esc(d.dominante[0]) : '—'}</b>patógeno dominante</span>
          <span class="alg-day-kpi"><b>${d.sistemasAfectados}</b>sistema(s) afectado(s)</span>
          <span class="alg-day-kpi"><b>${d.enAlerta}</b>de ${d.analizados} en Moderado/Elevado</span>
        </div>
        <div class="muted" style="font-size:11px;margin-top:8px">«Alerta» = nivel Moderado o Elevado del peor patógeno de cada análisis. Cortes del %: &lt; 15 bajo · 15–40 medio · &gt; 40 alto.</div>
      </div>`;
    // Matriz Sistema × Patógeno: cada celda = peor nivel de ese patógeno en ese sistema.
    // Una columna "n" con el nº de análisis del sistema da el contexto que tenía la tabla
    // anterior sin ocultar los patógenos concretos.
    const M = d.matrix;
    const nOf = (sis) => (d.bySystem.find((s) => s.sistema === sis) || {}).n || 0;
    const matHead = `<tr><th class="alg-sanit-mh">Sistema</th><th style="text-align:right">n</th>${M.patogenos.map((p) => `<th class="alg-sanit-pcol" title="${esc(p.label)}">${esc(p.label)}</th>`).join('')}</tr>`;
    const matBody = M.sistemas.map((sis) => {
      const cells = M.patogenos.map((p) => {
        const c = M.cell.get(sis + '|' + p.key);
        if (!c) return '<td class="alg-sanit-cell alg-sanit-na">·</td>';
        // La celda SE VOLTEA al hacer clic: cara frontal = nivel; cara trasera = valor
        // (promedio de UFC de ese patógeno en ese sistema). Accesible por teclado.
        const val = c.ufc.length ? c.ufc.map((u) => esc(fmtK(u.prom) + u.unidad.replace('UFC', ''))).join('<br>') : 's/UFC';
        const detalle = c.ufc.map((u) => `${fmtK(u.prom)} ${u.unidad} (${u.n} med.)`).join(' · ');
        const aria = `${esc(sis)} · ${esc(p.label)}: ${esc(c.nivel)}${detalle ? ` · promedio ${esc(detalle)}` : ''} · clic para ver el valor`;
        return `<td class="alg-sanit-cell alg-sanit-flip" data-sanit-flip role="button" tabindex="0" aria-label="${aria}" title="clic para ver el valor" style="--niv:${NIVEL_COLOR[c.nivel]}">
          <span class="alg-flip"><span class="alg-flip-f">${esc(c.nivel.slice(0, 3))}</span><span class="alg-flip-b" title="${esc(sis)} · ${esc(p.label)} · ${esc(detalle || 'sin UFC')}">${val}</span></span></td>`;
      }).join('');
      return `<tr><th class="alg-sanit-mh">${esc(sis)}</th><td style="text-align:right">${nOf(sis)}</td>${cells}</tr>`;
    }).join('');
    const matriz = M.patogenos.length
      ? `<div class="alg-sanit-matwrap"><table class="alg-table alg-sanit-mat"><thead>${matHead}</thead><tbody>${matBody}</tbody></table></div>`
      : '<div class="empty-state" style="padding:16px">Ningún patógeno con nivel medido este mes.</div>';
    html += `<div class="alg-month-block">
        <h4 class="alg-day-h">🧫 Patógenos por sistema <span class="muted">· peor nivel de cada patógeno en cada sistema</span></h4>
        ${matriz}
        <div class="muted" style="font-size:11px;margin-top:6px">Color por nivel: <b style="color:${NIVEL_COLOR['Mínimo']}">Mín</b> · <b style="color:${NIVEL_COLOR['Leve']}">Lev</b> · <b style="color:${NIVEL_COLOR['Moderado']}">Mod</b> · <b style="color:${NIVEL_COLOR['Elevado']}">Ele</b> · «·» = sin medición.</div>
      </div>`;
    // Barras por patógeno (reemplaza la tendencia diaria, inútil con análisis esporádicos).
    html += `<div class="alg-month-block">
        <h4 class="alg-day-h">📊 Patógenos más problemáticos <span class="muted">· % de análisis del mes con ese patógeno en alerta</span></h4>
        <div class="alg-chart-host" style="height:${Math.max(180, d.pathogens.length * 30 + 50)}px">${d.pathogens.length ? '<canvas id="algSanitBars"></canvas>' : '<div class="empty-state" style="padding:20px">Ningún patógeno con nivel medido este mes.</div>'}</div>
      </div>`;
  }

  // ── Calidad de agua · Cloro ──
  if (cl.n) {
    const detColor = cl.detectPct === null ? 'var(--c-text-muted)' : cl.detectPct > 0 ? NIVEL_COLOR['Elevado'] : NIVEL_COLOR['Mínimo'];
    html += `<div class="alg-month-block">
        <h4 class="alg-day-h">💧 Calidad de agua · Cloro <span class="muted">· el cloro residual es tóxico para el cultivo, así que lo ideal es 0</span></h4>
        <div class="alg-day-kpis">
          <span class="alg-day-kpi" title="Porcentaje de muestras en las que se midió algo de cloro libre (valor mayor que 0 mg/L). Idealmente 0%: cualquier cloro residual daña las algas."><b style="color:${detColor}">${f1(cl.detectPct, '%')}</b>muestras con cloro libre presente (&gt;0)</span>
          <span class="alg-day-kpi"><b>${cl.n}</b>muestra(s) de agua</span>
        </div>
        <table class="alg-table"><thead><tr><th>Parámetro</th><th style="text-align:right">Muestras</th><th style="text-align:right">Promedio (mg/L)</th><th style="text-align:right">Máx (mg/L)</th><th style="text-align:right" title="% de muestras con valor > 0 (cloro presente)">% con presencia</th></tr></thead>
          <tbody>${cl.params.map((p) => `<tr><td><b>${esc(p.label)}</b></td><td style="text-align:right">${p.n}</td><td style="text-align:right">${f2(p.avg)}</td><td style="text-align:right">${f2(p.max)}</td><td style="text-align:right">${f1(p.detPct, '%')}</td></tr>`).join('')}</tbody></table>
        <div class="alg-day-h" style="margin-top:12px;font-size:13px">Por sistema <span class="muted">· cloro libre</span></div>
        <table class="alg-table"><thead><tr><th>Sistema</th><th style="text-align:right">Muestras</th><th style="text-align:right">Cloro libre medio</th><th style="text-align:right" title="% de muestras del sistema con cloro > 0">% con presencia</th></tr></thead>
          <tbody>${cl.bySystem.map((s) => `<tr><td><b>${esc(s.sistema)}</b></td><td style="text-align:right">${s.n}</td><td style="text-align:right">${f2(s.libreAvg)}</td><td style="text-align:right">${f1(s.detPct, '%')}</td></tr>`).join('')}</tbody></table>
      </div>`;
  }

  body.innerHTML = html;
  requestAnimationFrame(() => {
    try {
      if (d.pathogens && d.pathogens.length) {
        const labels = d.pathogens.map((p) => p.label);
        const vals = d.pathogens.map((p) => p.alertPct ?? 0);
        const colors = vals.map(sanitBarColor);
        drawSanitBars('algSanitBars', labels, vals, colors);
      }
    } catch (e) { console.error('[algas] sanit-bars', e); }
  });
}

// Rampa secuencial ORDINAL de UN solo tono (teal de la marca) para las barras de
// patógenos: es una magnitud (% en alerta), así que a más %, más oscuro. Un único hue
// evita el semáforo verde/rojo (problemático en daltonismo) y se distingue de la matriz,
// que usa los colores de NIVEL por ser una lectura de estado. Los 4 pasos están validados
// (validate_palette.js --ordinal --mode light): monótonos, bien espaciados y el más claro
// supera 2:1 sobre el fondo.
function sanitBarColor(pct) {
  const p = pct ?? 0;
  if (p >= 67) return '#014b5f';   // teal muy oscuro
  if (p >= 34) return '#146d82';   // teal oscuro
  if (p >= 12) return '#2b8ba0';   // teal medio
  return '#5ab0c2';                // teal claro (bajo / 0 %)
}

function openMonthModal(root, key) {
  closeMonthModals(root);
  const id = { bio: 'algBioModal', desc: 'algDescModal', cov: 'algCovModal' }[key];
  const overlay = id && root.querySelector('#' + id);
  if (!overlay) return;
  if (key === 'bio') fillBioModal(root);
  else if (key === 'desc') fillDescModal(root);
  else if (key === 'cov') fillCovModal(root);
  overlay.classList.add('sv-open');
  document.body.classList.add('modal-open'); // pausa el auto-refresco
}

/** Contexto del mes activo + mes anterior con datos. */
function monthCtx() {
  const ms = algMonthsList();
  const i = ms.indexOf(vState.month);
  const prev = i > 0 ? ms[i - 1] : null;
  return { now: vState.month, prev, rows: algMonthRows(vState.month), prevRows: prev != null ? algMonthRows(prev) : [] };
}

/** Biomasa: tabla comparativa POR CORRIDA (mes actual y anterior) + alga→módulo. */
function fillBioModal(root) {
  const body = root.querySelector('#algBioModalBody'); if (!body) return;
  const ctx = monthCtx();
  const sumByCorrida = (rows) => { const m = new Map(); rows.forEach((r) => { const c = g(r, 'corrida'), v = num(r, 'cel'); if (c && v !== null) m.set(c, (m.get(c) || 0) + v); }); return [...m.entries()].sort((a, b) => natCmp(a[0], b[0])); };   // punto 15 · una corrida doble («581-582») no es un número y salía en cualquier sitio
  const nowBy = sumByCorrida(ctx.rows), prevBy = sumByCorrida(ctx.prevRows);
  const nowTot = totalCel(ctx.rows), prevTot = totalCel(ctx.prevRows);
  // Misma Δ que la tarjeta que abre este modal: sobre el promedio diario y nombrando el mes
  // comparado. Con la resta de totales, el modal contradecía a su propia tarjeta.
  const d = perDayDelta(nowTot, ctx.rows, prevTot, ctx.prevRows);

  const corrTable = (title, entries, tot) => `<div class="alg-month-block">
      <h4 class="alg-day-h">${esc(title)} <span class="muted">· Total ${fmtK(tot)} cel/ml</span></h4>
      ${entries.length ? `<table class="alg-table"><thead><tr><th>Corrida</th><th style="text-align:right">Σ cel/ml</th></tr></thead><tbody>${entries.map(([c, v]) => `<tr><td><b>C${esc(c)}</b></td><td style="text-align:right">${fmtK(v)}</td></tr>`).join('')}</tbody></table>` : '<div class="muted" style="padding:8px">Sin datos.</div>'}
    </div>`;

  // Vínculo alga → módulo: Σ cel/ml por Modulo_Larv del mes actual.
  const modMap = new Map();
  ctx.rows.forEach((r) => { const mod = g(r, 'modulo'), v = num(r, 'cel'); if (mod && v !== null) modMap.set(mod, (modMap.get(mod) || 0) + v); });
  const modEntries = [...modMap.entries()].sort((a, b) => b[1] - a[1]);

  // ── Cultivos por módulo: cuántos cultivos de cada categoría abastecen cada módulo.
  //    Un "cultivo" = Sistema distinto dentro de una corrida (agrupa sus 3-4 registros).
  const cultByMod = new Map(); // módulo → categoría → Set("corrida|sistema")
  const cultDetail = new Map(); // módulo → categoría → Set(sistema) (para el tooltip)
  ctx.rows.forEach((r) => {
    const mod = g(r, 'modulo'), sis = g(r, 'sistema'), cor = g(r, 'corrida'); const cat = sysCat(sis);
    if (!mod || !sis || !cat || !SYS_CATS.includes(cat)) return;
    if (!cultByMod.has(mod)) { cultByMod.set(mod, new Map()); cultDetail.set(mod, new Map()); }
    const bc = cultByMod.get(mod), bd = cultDetail.get(mod);
    if (!bc.has(cat)) { bc.set(cat, new Set()); bd.set(cat, new Set()); }
    bc.get(cat).add((cor || '') + '|' + sis); bd.get(cat).add(sis);
  });
  const cultMods = [...cultByMod.keys()].sort(natCmp);
  const cultCats = SYS_CATS.filter((c) => cultMods.some((m) => cultByMod.get(m).has(c)));
  const cultCell = (m, c) => {
    const n = cultByMod.get(m).get(c)?.size || 0;
    if (!n) return '<span class="muted">—</span>';
    const sysList = [...cultDetail.get(m).get(c)].sort(natCmp).join(', ');
    return `<b title="${esc(sysList)}">${n}</b>`;
  };
  const cultTotal = (m) => cultCats.reduce((a, c) => a + (cultByMod.get(m).get(c)?.size || 0), 0);
  const cultTable = cultMods.length
    ? `<table class="alg-table"><thead><tr><th>Módulo</th>${cultCats.map((c) => `<th style="text-align:right">${esc(c)}</th>`).join('')}<th style="text-align:right">Total</th></tr></thead>
        <tbody>${cultMods.map((m) => `<tr><td><b>${esc(m)}</b></td>${cultCats.map((c) => `<td style="text-align:right">${cultCell(m, c)}</td>`).join('')}<td style="text-align:right"><b>${cultTotal(m)}</b></td></tr>`).join('')}</tbody></table>`
    : '<div class="muted" style="padding:8px">Sin dato de módulo (columna Modulo_Larv vacía).</div>';

  body.innerHTML = `
    <div class="alg-month-headline">Mes actual <b>${fmtK(nowTot)}</b> cel/ml ${deltaArrow(d, '%', prevMonthRef(ctx.prev) + ' · por día')}</div>
    <div class="alg-month-2col">
      ${corrTable('Mes actual', nowBy, nowTot)}
      ${corrTable('Mes anterior', prevBy, prevTot)}
    </div>
    <div class="alg-month-block">
      <h4 class="alg-day-h">🔗 Vínculo alga → módulo <span class="muted">· qué módulo de larvicultura abastece (Σ cel/ml, mes actual)</span></h4>
      <div class="alg-chart-host" style="height:${Math.max(180, modEntries.length * 30 + 40)}px">${modEntries.length ? '<canvas id="algBioCanvas"></canvas>' : '<div class="empty-state" style="padding:20px">Sin dato de módulo (columna Modulo_Larv vacía).</div>'}</div>
    </div>
    <div class="alg-month-block">
      <h4 class="alg-day-h">🧮 Cultivos por módulo <span class="muted">· nº de cultivos (sistema × corrida) de cada categoría que abastecen cada módulo · pasa el cursor para ver los sistemas</span></h4>
      <div class="alg-table-wrap" style="max-height:260px">${cultTable}</div>
    </div>`;

  if (modEntries.length) requestAnimationFrame(() => { try { drawModuloBiomasa('algBioCanvas', modEntries.map((e) => e[0]), modEntries.map((e) => e[1])); } catch (e) { console.error('[algas] bio', e); } });
}

/** Tasa de descarte: línea por día + barras por categoría. */
function fillDescModal(root) {
  const body = root.querySelector('#algDescModalBody'); if (!body) return;
  const ctx = monthCtx();
  const R = ctx.rows;
  // Por día
  const byDay = new Map();
  // A30 (2026-11-06) · por DÍA: el mismo día escrito de dos formas (`04/06/2026`, `2026-06-04`) daba dos barras.
  R.forEach((r) => { const f0 = g(r, 'fecha'); if (!f0) return; const d0 = parseAnyDate(f0); const f = d0 ? fmtDiaAlg(d0) : f0; if (!byDay.has(f)) byDay.set(f, { d: 0, t: 0, bueno: 0, nouso: 0, calidad: 0 }); const o = byDay.get(f); o.t++; const k = claseDe(r); if (k) { o.d++; o[k]++; } });
  const days = [...byDay.keys()].sort((a, b) => (parseAnyDate(a) || 0) - (parseAnyDate(b) || 0));
  /* 2026-09-26 · cada día, el % de sus registros descartados, APILADO por clase: la altura es la tasa de siempre. */
  const serieDia = Object.fromEntries(DESCARTE_CLASES.map((x) => [x.clave, days.map((k) => { const o = byDay.get(k); return o.t ? o[x.clave] / o.t * 100 : 0; })]));
  // Por categoría
  const cats = SYS_CATS.filter((c) => R.some((r) => sysCat(g(r, 'sistema')) === c));
  const catDetail = cats.map((c) => { const rr = R.filter((r) => sysCat(g(r, 'sistema')) === c); const k = cuentaDesc(rr); const d = k.total; return { c, d, t: rr.length, pct: rr.length ? d / rr.length * 100 : 0, k }; });
  const serieCat = Object.fromEntries(DESCARTE_CLASES.map((x) => [x.clave, catDetail.map((o) => (o.t ? o.k[x.clave] / o.t * 100 : 0))]));
  const kMes = cuentaDesc(R);

  const totD = R.filter(isDescartado).length, totT = R.length;
  body.innerHTML = `
    <div class="alg-month-headline">Mes: <b>${totT ? (totD / totT * 100).toFixed(1) : '0'}%</b> descartado <span class="muted">· ${totD} de ${totT} registros</span></div>
    <div class="alg-desc-clases">${DESCARTE_CLASES.map((x) => `<span class="alg-desc-clase" title="${esc(x.ayuda)}"><i style="background:${x.color}"></i>${esc(x.etiqueta)} <b>${kMes[x.clave]}</b></span>`).join('')}</div>
    <div class="alg-month-block"><h4 class="alg-day-h">📉 Tendencia diaria</h4><div class="alg-chart-host" style="height:230px">${days.length ? '<canvas id="algDescLine"></canvas>' : '<div class="empty-state" style="padding:20px">Sin datos.</div>'}</div></div>
    <div class="alg-month-2col">
      <div class="alg-month-block"><h4 class="alg-day-h">📊 Por categoría</h4><div class="alg-chart-host" style="height:220px">${cats.length ? '<canvas id="algDescBars"></canvas>' : '<div class="empty-state" style="padding:20px">Sin datos.</div>'}</div></div>
      <div class="alg-month-block"><h4 class="alg-day-h">🧾 Detalle</h4><table class="alg-table"><thead><tr><th>Categoría</th><th style="text-align:right">Desc.</th>${DESCARTE_CLASES.map((x) => `<th style="text-align:right" title="${esc(x.ayuda)}">${esc(x.corta)}</th>`).join('')}<th style="text-align:right">Total</th><th style="text-align:right">%</th></tr></thead><tbody>${catDetail.map((x) => `<tr><td><b>${esc(x.c)}</b></td><td style="text-align:right">${x.d}</td>${DESCARTE_CLASES.map((c) => `<td style="text-align:right">${x.k[c.clave]}</td>`).join('')}<td style="text-align:right">${x.t}</td><td style="text-align:right">${x.pct.toFixed(1)}%</td></tr>`).join('')}</tbody></table></div>
    </div>`;

  requestAnimationFrame(() => {
    try { if (days.length) drawDescClases('algDescLine', days, serieDia, DESCARTE_CLASES, true); } catch (e) { console.error('[algas] desc-line', e); }
    try { if (cats.length) drawDescClases('algDescBars', cats, serieCat, DESCARTE_CLASES, false); } catch (e) { console.error('[algas] desc-bars', e); }
  });
}

/** Cobertura de registro: calendario heatmap POR CATEGORÍA × días del mes. */
function fillCovModal(root) {
  const body = root.querySelector('#algCovModalBody'); if (!body) return;
  const ctx = monthCtx();
  const R = ctx.rows;
  const cov = covSpan(R);
  if (!cov.days.length) { body.innerHTML = '<div class="empty-state" style="padding:24px">Sin registros en el mes.</div>'; return; }
  const cats = SYS_CATS.filter((c) => R.some((r) => sysCat(g(r, 'sistema')) === c));
  const cnt = {}; cats.forEach((c) => (cnt[c] = new Map()));
  R.forEach((r) => {
    const c = sysCat(g(r, 'sistema')); const d = parseAnyDate(g(r, 'fecha'));
    if (!cats.includes(c) || !d) return;
    const k = covKey(d);
    cnt[c].set(k, (cnt[c].get(k) || 0) + 1);
  });
  // Etiqueta de columna: nº de día; el mes va en el title (el eje puede cruzar meses).
  const dayLabel = (k) => String(Number(k.slice(8, 10)));
  const headCells = cov.days.map((k) => `<th title="${esc(k)}">${dayLabel(k)}</th>`).join('');
  const rowsHtml = cats.map((c) => {
    const cells = cov.days.map((k) => {
      const n = cnt[c].get(k) || 0;
      // data-cov-day lleva la FECHA COMPLETA: con solo el nº de día, el detalle del "3"
      // mezclaba el 3 de julio con el 3 de junio cuando el mes de producción cruza meses.
      return n
        ? `<td class="alg-cal-on alg-cal-click" data-cov-day="${esc(k)}" role="button" tabindex="0" title="${n} reg · ${esc(k)} · clic = ver registros">${n}</td>`
        : '<td class="alg-cal-off" title="sin registro"></td>';
    }).join('');
    let tot = 0; cnt[c].forEach((n) => { tot += n; });
    return `<tr><th class="alg-cal-rowh">${esc(c)} <span class="muted">${tot}</span></th>${cells}</tr>`;
  }).join('');

  const sparseNote = cov.sparse
    ? `<div class="alg-cov-sparse">⚠️ El rango de fechas abarca ${cov.span} días (más de ${COV_MAX_SPAN}), lo que suele indicar
        una fecha mal capturada en el Sheet. Se muestran solo los días CON registro, no el calendario continuo.</div>`
    : '';
  body.innerHTML = `<div class="alg-month-headline muted">${esc(monthLabelAt(vState.month))} · ${cov.withData.size} de ${cov.days.length} días con registro · ■ con registro · □ sin registro · clic en un día = ver sus registros</div>
    ${sparseNote}
    <div class="alg-cal-wrap"><table class="alg-cal"><thead><tr><th class="alg-cal-rowh">Categoría</th>${headCells}</tr></thead><tbody>${rowsHtml}</tbody></table></div>
    <div id="algCovDayDetail" class="alg-cov-detail"></div>`;
}

/** Lista los registros de un día del mes activo (clic en el calendario de Cobertura).
 *  `dayK` es la clave completa 'AAAA-MM-DD', no el número de día. */
function renderCovDay(root, dayK) {
  const box = root.querySelector('#algCovDayDetail'); if (!box) return;
  const R = algMonthRows(vState.month);
  const day = R.filter((r) => { const dt = parseAnyDate(g(r, 'fecha')); return dt && covKey(dt) === dayK; })
    .sort((a, b) => natCmp(g(a, 'sistema'), g(b, 'sistema')));
  const cols = ['Corrida', 'Módulo', 'Sistema', 'Área', 'Lote', 'Día', 'Cel/ml', 'Protoz.', 'Especie', 'Sal.', 'pH', 'Desc.', 'Técnico'];
  const numCell = (v) => (v === null) ? '<span class="muted">—</span>' : esc(fmtK(v));
  const rowsH = day.map((r) => `<tr><td>${cellTxt(g(r, 'corrida'))}</td><td>${cellTxt(g(r, 'modulo'))}</td><td><b>${cellTxt(g(r, 'sistema'))}</b></td><td>${cellTxt(g(r, 'area'))}</td><td>${cellTxt(g(r, 'lote'))}</td><td>${cellTxt(g(r, 'dia'))}</td><td style="text-align:right">${numCell(num(r, 'cel'))}</td><td style="text-align:center">${cellTxt(g(r, 'protozoarios'))}</td><td>${cellTxt(g(r, 'especie'))}</td><td style="text-align:right">${cellTxt(g(r, 'salinidad'))}</td><td style="text-align:right">${cellTxt(g(r, 'ph'))}</td><td style="text-align:center">${claseDe(r) ? `<span title="${esc(CLASE_POR_CLAVE[claseDe(r)].ayuda)}">🗑️ ${esc(CLASE_POR_CLAVE[claseDe(r)].corta)}</span>` : ''}</td><td>${cellTxt(g(r, 'tecnico'))}</td></tr>`).join('');
  box.innerHTML = `<h4 class="alg-day-h" style="margin-top:14px">📋 Registros del ${esc(dayK)} <span class="muted">· ${day.length}</span></h4>
    <div class="alg-table-wrap" style="max-height:260px"><table class="alg-table"><thead><tr>${cols.map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rowsH || `<tr><td colspan="${cols.length}" class="muted" style="text-align:center;padding:14px">Sin registros ese día.</td></tr>`}</tbody></table></div>`;
}

/* ---- Descarga Excel de Registros (rango de fechas) ---- */
// Columnas exportadas (cabecera del Sheet → clave de acceso AF).
const ALG_EXPORT_COLS = [
  ['Fecha', 'fecha'], ['Corrida_Larv', 'corrida'], ['Modulo_Larv', 'modulo'], ['Área_Algas', 'area'],
  ['Sistema', 'sistema'], ['Lote', 'lote'], ['Dia_Proceso', 'dia'], ['Cel_ml', 'cel'],
  ['Protozoarios', 'protozoarios'], ['Especie', 'especie'], ['Salinidad_ppt', 'salinidad'], ['pH', 'ph'],
  ['Temperatura_C', 'temp'], ['Intensidad_Luz_%', 'luz'], ['Descartado', 'descartado'],
  ['Ciliados', 'ciliados'], ['Filamentosos', 'filamentosos'], ['Observaciones', 'obs'], ['Técnico', 'tecnico'],
  ['Células Vacías', 'cel_vacias'], ['Células Semillenas', 'cel_semillenas'], ['Células Alargadas', 'cel_alargadas'],
  ['Células muertas', 'cel_muertas'], ['Volumen de Despacho', 'vol_despacho'],
];

/** Filas de la categoría (subvista) activa respetando los filtros activos, SIN el mes
 *  (el rango de fechas del modal es el filtro temporal). Base para la exportación. */
function exportBaseRows() {
  return algaeRows().filter((r) =>
    sysCat(g(r, 'sistema')) === vState.sub
    && (!vState.corrida || g(r, 'corrida') === vState.corrida)
    && (!vState.modulo || g(r, 'modulo') === vState.modulo)
    && (!vState.especie || g(r, 'especie') === vState.especie)
    && (!vState.area || g(r, 'area') === vState.area));
}

const isoDate = (d) => d ? d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') : '';

function algExportModalHTML() {
  return `<div class="sv-modal" id="algExportModal" data-alg-exp-overlay>
    <div class="sv-modal-card alg-export-card">
      <div class="sv-modal-head"><span class="sv-modal-title">⬇️ Descargar Excel — Registros</span><button class="sv-modal-x" data-alg-exp-close aria-label="Cerrar">✕</button></div>
      <div class="sv-modal-body">
        <p class="muted" id="algExpScope" style="margin:0 0 12px"></p>
        <div class="alg-export-range">
          <label class="alg-export-fld">Desde <input type="date" id="algExpFrom" class="alg-select"></label>
          <label class="alg-export-fld">Hasta <input type="date" id="algExpTo" class="alg-select"></label>
        </div>
        <div id="algExpInfo" class="muted" style="margin:10px 0"></div>
        <button class="alg-daybtn" data-alg-exp-go>⬇️ Descargar Excel</button>
      </div>
    </div>
  </div>`;
}

function openExport(root) {
  const overlay = root.querySelector('#algExportModal'); if (!overlay) return;
  const base = exportBaseRows();
  const dates = base.map((r) => parseAnyDate(g(r, 'fecha'))).filter(Boolean).sort((a, b) => a - b);
  const fromEl = root.querySelector('#algExpFrom'), toEl = root.querySelector('#algExpTo');
  if (fromEl) fromEl.value = dates.length ? isoDate(dates[0]) : '';
  if (toEl) toEl.value = dates.length ? isoDate(dates[dates.length - 1]) : '';
  const scope = root.querySelector('#algExpScope');
  if (scope) scope.innerHTML = `Categoría: <b>${esc(vState.sub || '—')}</b>${vState.corrida ? ' · Corrida ' + esc(vState.corrida) : ''}${vState.modulo ? ' · Módulo ' + esc(vState.modulo) : ''}${vState.especie ? ' · ' + esc(vState.especie) : ''}${vState.area ? ' · ' + esc(vState.area) : ''} · ${base.length} registro(s) en total`;
  updateExportInfo(root);
  overlay.classList.add('sv-open');
  document.body.classList.add('modal-open');
}
function closeExport(root) { const o = root.querySelector('#algExportModal'); if (o) o.classList.remove('sv-open'); document.body.classList.remove('modal-open'); }

/** Filas a exportar según el rango de fechas elegido (inclusive). */
function exportRowsInRange(root) {
  const fromEl = root.querySelector('#algExpFrom'), toEl = root.querySelector('#algExpTo');
  const from = fromEl && fromEl.value ? new Date(fromEl.value + 'T00:00:00') : null;
  const to = toEl && toEl.value ? new Date(toEl.value + 'T23:59:59') : null;
  return exportBaseRows().filter((r) => { const d = parseAnyDate(g(r, 'fecha')); if (!d) return false; if (from && d < from) return false; if (to && d > to) return false; return true; })
    .sort((a, b) => (parseAnyDate(g(a, 'fecha')) || 0) - (parseAnyDate(g(b, 'fecha')) || 0));
}

function updateExportInfo(root) {
  const info = root.querySelector('#algExpInfo'); if (!info) return;
  info.textContent = `Se exportarán ${exportRowsInRange(root).length} registro(s) en el rango elegido.`;
}

function runExport(root) {
  const XLSX = window.XLSX;
  if (!XLSX) { toast('No se pudo cargar el componente de Excel (SheetJS).', 'err'); return; }
  const rows = exportRowsInRange(root);
  if (!rows.length) { toast('No hay registros en el rango elegido.', 'warn'); return; }
  const header = ALG_EXPORT_COLS.map((c) => c[0]);
  const aoa = [header, ...rows.map((r) => ALG_EXPORT_COLS.map(([, key]) => { const v = g(r, key); return (v === '' || v === null || v === undefined) ? '' : v; }))];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Algas');
  const fromEl = root.querySelector('#algExpFrom'), toEl = root.querySelector('#algExpTo');
  const tag = String(vState.sub || 'Algas').replace(/\s+/g, '_');
  XLSX.writeFile(wb, `Algas_${tag}_${(fromEl && fromEl.value) || 'inicio'}_a_${(toEl && toEl.value) || 'fin'}.xlsx`);
}

function algSelect(dim, value, values, placeholder) {
  return `<select class="alg-select" data-algfilter="${dim}">
      <option value="">${esc(placeholder)}</option>
      ${values.map((o) => `<option value="${esc(o)}" ${value === o ? 'selected' : ''}>${esc(dim === 'especie' ? especieLabel(o) : o)}</option>`).join('')}
    </select>`;
}

function kpi(icon, label, value, alert = false, sub = '') {
  return `<div class="alg-kpi${alert ? ' is-alert' : ''}">
      <div class="alg-kpi-label">${icon} ${esc(label)}</div>
      <div class="alg-kpi-value">${esc(value)}</div>
      ${sub ? `<div class="alg-kpi-sub">${esc(sub)}</div>` : ''}
    </div>`;
}

/** Panel "Estadísticas del Período" (lista de pares etiqueta/valor).
 *  `isFunda` = la fila "Lotes" solo se muestra en Fundas (únicas con lote). */
function statsHTML(s, isFunda = false) {
  const dens = (v) => (v === null ? '—' : fmtK(v) + ' cel/ml');
  const row = (lbl, val) => `<div class="alg-stat"><span class="alg-stat-lbl">${esc(lbl)}</span><span class="alg-stat-val">${val}</span></div>`;
  return row('Registros', s.n)
    + (isFunda ? row('Lotes', s.lotes) : '')
    + row('Sistemas', s.sistemas)
    + row('Densidad mín.', dens(s.densMin))
    + row('Densidad prom.', dens(s.densAvg))
    + row('Densidad máx.', dens(s.densMax))
    + row('Protozoarios prom.', s.protoAvg === null ? '—' : s.protoAvg.toFixed(1))
    + row('Protoz. ≥ 5', `<b style="color:${s.protoAlert > 0 ? 'var(--c-malo,#D64545)' : 'inherit'}">${s.protoAlert}</b>`)
    + row('Salinidad prom.', s.salAvg === null ? '—' : s.salAvg.toFixed(1) + ' ppt')
    + row('pH prom.', s.phAvg === null ? '—' : s.phAvg.toFixed(1))
    + row('Período', `${s.from ? fmtShort(s.from) : '—'} → ${s.to ? fmtShort(s.to) : '—'}`);
}

/** Tarjeta con tabla PLEGABLE: muestra `visibleN` filas y un botón "Ver todo".
 *  `cells` = array de HTML interno de cada fila (sin <tr>). */
function collapsibleCard(icon, title, theadHtml, cells, visibleN, emptyMsg, extraBtnHtml = '') {
  const total = cells.length;
  const cols = (theadHtml.match(/<th/g) || []).length || 1;
  const hiddenN = Math.max(0, total - visibleN);
  const body = total
    ? cells.map((c, i) => `<tr class="${i >= visibleN ? 'alg-row-hidden' : ''}">${c}</tr>`).join('')
    : `<tr><td colspan="${cols}" class="muted" style="text-align:center;padding:18px">${esc(emptyMsg || 'Sin datos.')}</td></tr>`;
  return `<div class="card alg-collap">
      <div class="alg-collap-head">
        <div class="alg-collap-title">${icon} ${esc(title)} <span class="muted" style="font-weight:600;font-size:12px">· ${total}</span></div>
        <div class="alg-collap-actions">${extraBtnHtml}${hiddenN > 0 ? `<button class="alg-toggle" data-alg-toggle aria-expanded="false">Ver todo (${total})</button>` : ''}</div>
      </div>
      <div class="alg-table-wrap" style="max-height:340px">
        <table class="alg-table"><thead>${theadHtml}</thead><tbody>${body}</tbody></table>
      </div>
    </div>`;
}

/* ============================================================
   EVENTOS (delegados, una sola vez)
   ============================================================ */
function bind(root) {
  // 🌦 Antes de la guarda: la pastilla y su modal se pintan de nuevo en cada render, la delegación de abajo no.
  cablearClima(root, root.querySelector('#climaModal'));
  if (root._algBound) return;
  root._algBound = true;

  // Escape cierra el overlay abierto (fullscreen/día/mes/export) vía su backdrop.
  registerModalEscape('.sv-modal.sv-open');

  root.addEventListener('change', (e) => {
    // Rango de fechas del modal de exportación: recalcula el conteo, no re-renderiza.
    if (e.target.id === 'algExpFrom' || e.target.id === 'algExpTo') { updateExportInfo(root); return; }
    const sel = e.target.closest('[data-algfilter]');
    if (!sel) return;
    // El conmutador de la curva solo cambia su estilo → redibuja SOLO ese gráfico
    // (antes re-renderizaba toda la vista y refrescaba los demás charts innecesariamente).
    if (sel.dataset.algfilter === 'growthView') {
      vState.growthView = sel.value || 'lines';
      if (fsDraw.growth) { try { fsDraw.growth('algGrowthHost', 'algGrowthLegend'); } catch (err) { console.error('[algas] growthView', err); } }
      return;
    }
    vState[sel.dataset.algfilter] = sel.value || null;
    algasView(root);
  });

  // Accesibilidad: los días del calendario de Cobertura (role=button) responden a Enter/Espacio.
  root.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
    const flip = e.target.closest('[data-sanit-flip]');
    if (flip) { e.preventDefault(); flip.classList.toggle('is-flipped'); return; }
    const covDay = e.target.closest('[data-cov-day]');
    if (!covDay) return;
    e.preventDefault();
    renderCovDay(root, covDay.dataset.covDay);
  });

  root.addEventListener('click', (e) => {
    // Celda de la matriz sanitaria: voltear nivel ⇄ valor (no cierra ni re-renderiza).
    const flip = e.target.closest('[data-sanit-flip]');
    if (flip) { flip.classList.toggle('is-flipped'); return; }

    // Ampliar gráfico (fullscreen estilo Supervisor)
    const fsBtn = e.target.closest('[data-alg-fs]');
    if (fsBtn) { openAlgFs(root, fsBtn.dataset.algFs); return; }
    if (e.target.closest('[data-alg-fs-close]') || e.target.matches('[data-alg-fs-overlay]')) { closeAlgFs(root); return; }

    // Resumen del día (modal)
    if (e.target.closest('[data-alg-daysum]')) { openDaySum(root); return; }
    if (e.target.closest('[data-alg-day-close]') || e.target.matches('[data-alg-day-overlay]')) { closeDaySum(root); return; }
    const dnav = e.target.closest('[data-alg-day-nav]');
    if (dnav && !dnav.disabled) { stepDaySum(root, Number(dnav.dataset.algDayNav)); return; }

    // Indicadores del mes (Biomasa / Descarte / Cobertura)
    const mind = e.target.closest('[data-alg-open]');
    if (mind) { openMonthModal(root, mind.dataset.algOpen); return; }
    if (e.target.closest('[data-alg-indices]')) { openIndices(root); return; }
    if (e.target.closest('[data-alg-sanit]')) { openSanit(root); return; }
    if (e.target.closest('[data-alg-mclose]') || e.target.matches('[data-alg-moverlay]')) { closeMonthModals(root); return; }

    // Cobertura: clic en un día del calendario → lista los registros de ese día
    const covDay = e.target.closest('[data-cov-day]');
    if (covDay) { renderCovDay(root, covDay.dataset.covDay); return; }

    // Descarga Excel de Registros (pide rango de fechas)
    if (e.target.closest('[data-alg-export]')) { openExport(root); return; }
    if (e.target.closest('[data-alg-exp-close]') || e.target.matches('[data-alg-exp-overlay]')) { closeExport(root); return; }
    if (e.target.closest('[data-alg-exp-go]')) { runExport(root); return; }

    // Pestaña de sistema (subvista) — reinicia el sistema concreto elegido
    const pill = e.target.closest('[data-alg-sub]');
    if (pill) { vState.sub = pill.dataset.algSub; vState.sysSel = null; algasView(root); return; }

    // Plegar / desplegar tablas (bitácora · registros)
    const tog = e.target.closest('[data-alg-toggle]');
    if (tog) {
      const card = tog.closest('.alg-collap'); if (!card) return;
      const exp = tog.getAttribute('aria-expanded') === 'true';
      card.querySelectorAll('.alg-row-hidden').forEach((tr) => tr.classList.toggle('alg-row-show', !exp));
      tog.setAttribute('aria-expanded', String(!exp));
      tog.textContent = exp ? `Ver todo (${card.querySelectorAll('tbody tr').length})` : 'Mostrar recientes';
      return;
    }

    // Navegación de mes (resetea la selección dependiente)
    const nav = e.target.closest('[data-month-nav]');
    if (!nav || nav.disabled) return;
    const ms = algMonthsList();   // punto 11: la MISMA lista que la barra (con los meses de las filas sin corrida)
    const ni = ms.indexOf(vState.month) + Number(nav.dataset.monthNav);
    if (ni >= 0 && ni < ms.length) {
      vState.month = ms[ni];
      vState.corrida = null; vState.modulo = null; vState.especie = null; vState.area = null; vState.sub = null; vState.sysSel = null;
      algasView(root);
    }
  });
}
