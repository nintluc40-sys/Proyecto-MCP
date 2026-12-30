/* ============================================================
   MICROBIOLOGÍA · capa de datos (pura, sin DOM)
   Lee la hoja "Microbiología" del Google Sheet (la escribe la app de
   Fichas/GAS). Cada fila = 1 muestra con MUCHOS patógenos en columnas
   (tríos `(crudo) · UFC · Nivel`). Aquí se "derrite" en registros
   `(patógeno, crudo, ufc, nivel)` — insumo común del conglomerado, las
   tendencias y la Placa Petri.

   UFC = crudo × factor (ya calculado en la hoja por la app de captura).
   Nivel ya viene calculado: Mínimo · Leve · Moderado · Elevado.
   ============================================================ */
import { getField, parseNum, OBS_KEYS } from '../../core/fields.js';
import { parseAnyDate } from '../../core/dates.js';
import { isUnsafeKey } from '../../core/util.js';
import { sanitizeStr } from '../../core/trovan.js';

// ── utilidades locales ──
const isDiacritic = (c) => { const x = c.charCodeAt(0); return x >= 0x300 && x <= 0x36f; };
export const stripAccents = (s) => String(s == null ? '' : s).normalize('NFD').split('').filter((c) => !isDiacritic(c)).join('');
const fold = (s) => stripAccents(s).toLowerCase().trim();
/** "578.0" → "578"; "9.0" → "9"; "Z2"/"N5 (MB)" → tal cual. */
export function intStr(v) {
  const s = String(v == null ? '' : v).trim();
  if (s === '') return '';
  const n = Number(s);
  return (Number.isFinite(n) && Number.isInteger(n)) ? String(n) : s;
}

/* Etiqueta del módulo para la columna «Módulo/Sala».
   ⚠ NO es `'M' + modulo`: desde que CIO es una opción más de los selectores de
   Microbiología (Hisopados, los formatos de Larvicultura y las cabeceras «Módulo
   (todas)» de Bacteriología y Calidad de Agua), ese atajo producía «MCIO». La M
   sólo tiene sentido delante del 1..10 — CIO ya ES su propio nombre, que es como
   lo tratan `lib/modules.js` y el PDF de fichas del Supervisor.
   La comparación es indiferente a la caja igual que la de `sala` justo al lado, y
   devuelve la grafía canónica en mayúsculas. */
export const isCio = (m) => String(m == null ? '' : m).trim().toUpperCase() === 'CIO';
export const modLabel = (m) => (isCio(m) ? 'CIO' : 'M' + m);

/* Orden de los módulos en los filtros. ⚠ NO vale `(+a) - (+b)`: con CIO devuelve NaN,
   y NaN no significa «da igual dónde caiga» — MEDIDO el 2026-09-03, el resultado
   depende del orden de ENTRADA. La misma lista llegaba con CIO el primero o el último
   según cómo salieran los datos, así que el desplegable se reordenaba solo.
   Regla: los numerados por VALOR (10 después de 2, no antes), y lo que no es número
   al final y entre sí por texto. Determinista con cualquier entrada. */
export const cmpMod = (a, b) => {
  const na = Number(a), nb = Number(b);
  const oka = a !== '' && Number.isFinite(na);
  const okb = b !== '' && Number.isFinite(nb);
  if (oka && okb) return na - nb;
  if (oka !== okb) return oka ? -1 : 1;
  return String(a).localeCompare(String(b));
};

/* ── Agrupación de valores TECLEADOS para los filtros ──────────────────────────────
   Las columnas de contexto (Departamento, Formato, Muestra, Componente, Punto, Etapa,
   Siembra…) las escribe una persona, así que la MISMA realidad llega con grafías
   distintas. `getField` ya recorta los extremos, pero no plegaba mayúsculas, tildes ni
   espacios internos: medido, 5 filas del mismo departamento ofrecían 4 opciones y elegir
   «Larvicultura» dejaba ver 2 de las 5 muestras — pérdida silenciosa.
   `filterKey` es la clave de agrupación (solo diferencias TIPOGRÁFICAS) y `groupValues`
   elige como etiqueta la grafía MÁS FRECUENTE. Una errata de verdad («Larvicutura») es
   otra palabra: no se pliega, y debe seguir viéndose aparte. */
export const filterKey = (s) => fold(s).replace(/\s+/g, ' ').replace(/\.+$/, '').trim();

/** `values` = valores CRUDOS fila a fila (con repeticiones: la frecuencia decide la
 *  etiqueta). Devuelve [{ key, value, variants }] con `value` = grafía a mostrar. */
export function groupValues(values) {
  const byKey = new Map();
  (values || []).forEach((v) => {
    const k = filterKey(v);
    if (!k) return;
    if (!byKey.has(k)) byKey.set(k, new Map());
    const counts = byKey.get(k);
    counts.set(v, (counts.get(v) || 0) + 1);
  });
  return [...byKey.entries()].map(([key, counts]) => {
    let value = null, best = -1;
    // Empate → la primera grafía vista (orden de la hoja), por estabilidad del desplegable.
    counts.forEach((n, v) => { if (n > best) { best = n; value = v; } });
    return { key, value, variants: [...counts.keys()] };
  });
}

// ── identificación de la hoja ──
export const isMicroRow = (r) => !!r && /microbiolog/i.test(stripAccents(r._SheetOrigin || ''));
// Patología en Fresco. La sub-vista todavía no tiene tablero, pero SÍ necesita saber
// si han llegado análisis: su aviso es condicional, no una constante. Mismo estilo
// que isMicroRow (sin acentos) para que aguante grafías de la pestaña.
export const isPatRow = (r) => !!r && /patolog/i.test(stripAccents(r._SheetOrigin || ''));

/** Fecha de un análisis de Patología: «Fecha muestreo» es la columna 1 de PAT_SHEET_HEADERS; si falta, «Fecha resultados».
 *  Por getField (regla 6 de CLAUDE.md, 2026-12-21): tolera la mayúscula y no toma una celda de sólo espacios. */
export const patFecha = (r) => getField(r, ['Fecha muestreo', 'Fecha Muestreo', 'Fecha resultados', 'Fecha Resultados']);

// ── niveles (semáforo de 4 grados ya calculado en la hoja) ──
export const NIVELES = ['Mínimo', 'Leve', 'Moderado', 'Elevado'];
export const NIVEL_RANK = { 'Mínimo': 0, 'Leve': 1, 'Moderado': 2, 'Elevado': 3 };
// Colores del semáforo de 4 niveles (tokens --c-optimo/atencion/alerta/critico;
// son iguales en tema claro y oscuro, por eso se fijan aquí).
export const NIVEL_COLOR = { 'Mínimo': '#1ec86a', 'Leve': '#f5b942', 'Moderado': '#f07830', 'Elevado': '#e8303e' };
export const isAlerta = (n) => n === 'Moderado' || n === 'Elevado';

/** Normaliza el texto de Nivel a una de las 4 etiquetas canónicas ('' si desconocido). */
export function normNivel(raw) {
  const k = fold(raw);
  if (!k) return '';
  if (k.startsWith('min')) return 'Mínimo';
  if (k.startsWith('lev')) return 'Leve';
  if (k.startsWith('mod')) return 'Moderado';
  if (k.startsWith('elev')) return 'Elevado';
  return '';
}

// ── catálogo de patógenos (orden de presentación) ──
// `base` = prefijo exacto de las columnas de la hoja: `${base} (crudo)`,
// `${base} UFC`, `${base} Nivel`. `noNivel` = solo crudo/UFC (sin semáforo).
// `base` = prefijo exacto de columna; `fkey` = clave del parámetro en las fichas de
// Registros (para resolver los umbrales por área de MIC_DR_BASE / larv4_mic_factors).
const P = (key, label, base, fkey, opts = {}) => ({ key, label, base, fkey, noNivel: !!opts.noNivel, altBases: opts.altBases || [] });
export const PATHOGENS = [
  // Amarillos/Verdes/Totales: la hoja usa las columnas "V.Amarillos/V.Verdes/V.Totales"
  // (Vibrios). Se aceptan AMBOS nombres de columna (V.* y C.*) por compatibilidad vía
  // `altBases`; la ETIQUETA mostrada se mantiene como "C. Amarillas/Verdes/Totales".
  P('amarillos', 'C. Amarillas', 'V.Amarillos', 'vamar', { altBases: ['C. Amarillas'] }),
  P('verdes', 'C. Verdes', 'V.Verdes', 'vverd', { altBases: ['C. Verdes'] }),
  P('totales', 'C. Totales', 'V.Totales', 'vtot', { altBases: ['C. Totales'] }),
  // Orden fijo de los vibrios (2026-08), el MISMO que en los formatos de captura:
  // alginolyticus · vulnificus · parahaemolyticus. Cosmético: esta vista solo LEE, y las
  // columnas de la hoja se localizan por `base`/`altBases`, nunca por posición.
  P('algino', 'V. alginolyticus', 'V.alginolyticus', 'valg'),
  P('vulni', 'V. vulnificus', 'V.vulnificus', 'vvuln'),
  P('para', 'V. parahaemolyticus', 'V.parahaemolyticus', 'vpara'),
  P('pseudo', 'Pseudomonas', 'Pseudomonas', 'pseudo'),
  P('aero', 'Aeromonas', 'Aeromonas', 'aero'),
  P('pseudoGsp', 'Pseudomonas GSP', 'Pseudomonas GSP', 'pseudoGsp'),
  P('aeroGsp', 'Aeromonas GSP', 'Aeromonas GSP', 'aeroGsp'),
  P('bactTot', 'Bact. Totales', 'Bact.Totales', 'btot'),
  P('bactNar', 'Bact. Naranjas', 'Bact.Naranjas', 'bnar'),
  P('hongos', 'Hongos', 'Hongos', 'hongos'),
  P('entero', 'Enterobact.', 'Enterobact.', 'entero', { noNivel: true }),
  P('levaduras', 'Levaduras', 'Levaduras', 'levad', { noNivel: true }),
  P('rojas', 'Bacterias Rojas', 'Bacterias Rojas', 'brojas', { noNivel: true }),
];
export const PATHOGEN_BY_KEY = Object.fromEntries(PATHOGENS.map((p) => [p.key, p]));

// Conteos AGREGADOS (no patógenos específicos): C. Totales y Bact. Totales son
// sumas, por eso se excluyen del cálculo de "patógeno dominante" (si no, ganarían
// siempre por ser ≥ que cualquier específico). Siguen contando como nivel/colonia.
export const AGGREGATE_KEYS = new Set(['totales', 'bactTot']);

// Color de cada patógeno (colonias de la Placa Petri + leyendas). Elegidos para
// imitar el color REAL de la colonia en su agar (TCBS/CHROMagar/GSP), evitando
// que dos patógenos que pueden coincidir en una placa se confundan:
//   · C. Amarillas = amarillo CONCENTRADO (oro), para distinguirse de Aeromonas
//     (amarillo claro).                     · C. Verdes = verde.
//   · V. alginolyticus = crema · V. parahaemolyticus = malva · V. vulnificus =
//     azul turquesa (colores reales en CHROMagar Vibrio).
//   · Pseudomonas = rojo/rosado · Aeromonas = amarillo.
// Los demás conservan su color salvo choque con los anteriores (totales→pizarra por
// ser agregado y rozar el turquesa; pseudoGsp→pino y levaduras→gris para no chocar
// con verdes/turquesa; aeroGsp→violeta para separarse de la malva).
export const PATHOGEN_COLOR = {
  amarillos: '#EFB700', verdes: '#3C9A57', totales: '#78909C',
  algino: '#E8DCA8', para: '#BF87B3', vulni: '#1CB5C4',
  pseudo: '#EA4C6B', aero: '#FFDB4D', pseudoGsp: '#00796B', aeroGsp: '#7E57C2',
  bactTot: '#C8A96E', bactNar: '#FB8C00', hongos: '#8D6E63',
  entero: '#5C6BC0', levaduras: '#B0BEC5', rojas: '#C62828',
};

// Agar de cultivo por patógeno (para mostrar el "agar utilizado" en la placa del día).
// Enterobact. y Bacterias Rojas: los agares del laboratorio (usuario, 2026-10-29); hasta entonces no se listaban.
export const PATHOGEN_AGAR = {
  amarillos: 'Agar TCBS', verdes: 'Agar TCBS', totales: 'Agar TCBS',
  algino: 'CHROMagar Vibrio', para: 'CHROMagar Vibrio', vulni: 'CHROMagar Vibrio',
  pseudo: 'Agar GSP', aero: 'Agar GSP', pseudoGsp: 'Agar GSP', aeroGsp: 'Agar GSP',
  bactTot: 'Agar TSA', bactNar: 'Agar Marino', rojas: 'Agar Marino',
  entero: 'Agar MacConkey',
  hongos: 'Agar Dextrosa Sabouraud', levaduras: 'Agar Dextrosa Sabouraud',
};

// Variantes tolerantes de cabecera por patógeno (mayúsc/minúsc, con/sin espacio).
// Se prueban todas las bases del patógeno (base principal + `altBases`).
const colVariants = (base, suffix) => [`${base} ${suffix}`, `${base}${suffix}`, `${base} ${suffix}`.toLowerCase(), `${base}${suffix}`.toLowerCase()];
const basesOf = (p) => [p.base, ...(p.altBases || [])];
/* H-004 (auditoría 2026-09-25, aprobado 2026-10-03) · las listas de cabeceras de un patógeno son SIEMPRE las mismas, y
   meltRow las fabricaba de nuevo por cada fila y patógeno (todas las variantes de cada patógeno, en cada fila): medido sobre la hoja real entera,
   meltRow pasó de 829 a 113 ms. Se calculan una vez por patógeno; WeakMap, para que no crezca con otros objetos. */
const porPatogeno = (f) => { const m = new WeakMap(); return (p) => { if (!m.has(p)) m.set(p, f(p)); return m.get(p); }; };
const crudoCols = porPatogeno((p) => basesOf(p).flatMap((b) => colVariants(b, '(crudo)').concat(colVariants(b, ' (crudo)'))));
const ufcCols = porPatogeno((p) => basesOf(p).flatMap((b) => colVariants(b, 'UFC')));
const nivelCols = porPatogeno((p) => basesOf(p).flatMap((b) => colVariants(b, 'Nivel')));

// ── V.Luminiscentes (presencia / ausencia, no UFC) ──
const LUMIN_COLS = ['V.Luminiscentes', 'V.luminiscentes', 'v.luminiscentes', 'V Luminiscentes'];
/** true = presencia, false = ausencia, null = sin dato.
 *  H-016 (auditoría 2026-09-25, aprobado 2026-10-03): las palabras por su raíz («Presencia», «positivo» / «Ausencia»,
 *  «negativo») y las abreviaturas sólo EXACTAS. Antes bastaba con EMPEZAR por p, si, a o no: «Pendiente» y «sin dato»
 *  contaban como presencia —y alerta— y «no aplica» como ausencia. La captura escribe «Presencia»/«Ausencia». */
export function luminPresence(row) {
  const v = fold(getField(row, LUMIN_COLS));
  if (!v) return null;
  if (/^(pres|positiv)/.test(v) || /^(p|si|1|x|\+)$/.test(v)) return true;
  if (/^(aus|negativ)/.test(v) || /^(a|no|0|-)$/.test(v)) return false;
  return null;
}

// ── formatos de las fichas de Registros + área de umbrales ──
// `area(tipoMuestra)` → clave de MIC_DR_BASE (réplica fiel de los `rkeyFn` de la ficha).
// ⚠ Este bloque es un PORT de `MIC_FORMATS` de public/registros/engine.js: cuando la ficha
// añada o renombre un formato, hay que traerlo aquí o sus muestras caen en la regla genérica
// que más se le parezca (así «Larvicultura · Despacho» acabó con umbrales ambientales).
// ⚠⚠ Pero NO se porta a ciegas: el área `algas` de abajo lleva los umbrales YA ESCALADOS por
// los factores de dilución vigentes. (Se medía que la hoja traía Bact. Totales de Algas Mensual
// con ×20 y el motor declara ×10; el 2026-11-06 el usuario confirmó que el laboratorio usa hoy
// ×10 y ×5, los de la ficha: Mensual pasa a su área propia, 'algas-mensual'.)
export const MIC_FORMATS = {
  'larv-muestra':       { label: 'Larvicultura · Muestra',        area: (t) => (t === 'Agua' ? 'larv-agua' : 'larv-animal') },
  // Larvicultura · Despacho: muestra de agua o animal, igual que «Larvicultura · Muestra»,
  // pero con áreas propias (larvdes-*) porque en la ficha cambian los FACTORES de dilución.
  // Los umbrales l/m/e son los mismos; aquí el factor ya viene aplicado en la columna UFC.
  'larv-despacho':      { label: 'Larvicultura · Despacho',       area: (t) => (t === 'Agua' ? 'larvdes-agua' : 'larvdes-animal') },
  reservorios:          { label: 'Larvicultura · Reservorios',    area: () => 'larv-agua' },
  'placa-amb':          { label: 'Larvicultura · Placa ambiental', area: () => 'ambiental' },
  artemia:              { label: 'Larvicultura · Artemia',        area: () => 'artemia' },
  // Larvicultura · EM: pH + conteo de BA y Levaduras. Sus parámetros (`cba`/`clev`) no están
  // en el catálogo PATHOGENS, así que no aporta ningún conteo a esta vista; se da de alta para
  // que la fila lleve su etiqueta y su departamento en vez de quedar sin clasificar. Sus valores
  // los lee `emDeFila` (abajo) para la pestaña «🧪 EM» del modal de Microbiología del Supervisor.
  'larv-em':            { label: 'Larvicultura · EM',             area: () => 'larv-em' },
  'mad-principal':      { label: 'Maduración · Principal',        area: () => 'mad-reprod' },
  // Maduración · Agua tiene ÁREA PROPIA en la ficha, hoy con los mismos umbrales que
  // 'larv-agua'. Apuntarla directamente a 'larv-agua' hacía que el editor ⚙️ Rangos no
  // pudiera ajustarla sin arrastrar de paso a todo Larvicultura · Muestra.
  'mad-agua':           { label: 'Maduración · Agua',             area: () => 'mad-agua' },
  'mad-ensayo':         { label: 'Maduración · Ensayo',           area: () => 'mad-reprod' },
  'alim-vivo':          { label: 'Maduración · Alimento vivo',    area: () => 'larv-animal' },
  ras:                  { label: 'Maduración · RAS',              area: () => 'ras-agua' },
  'mad-hisopado':       { label: 'Maduración · Hisopado',         area: () => 'mad-hisopado' },
  'agua-mar':           { label: 'Maduración · Agua de Mar',      area: () => 'larv-agua' },
  'agua-limpia-mar':    { label: 'Agua Limpia y Mar',             area: () => 'agua-limpia-mar' },
  // El Despacho de Maduración, por sus dos áreas, las de la ficha (`rkeyFn` de «mad-desinf»): lo que empieza por «Agua»
  // («Agua del huevo…») y lo demás, que es organismo («Huevo…», «Nauplio…»). NO por la de «Maduración · Agua».
  'mad-desinf':         { label: 'Maduración · Despacho',         area: (t) => (normTipoMuestra(t) === 'Agua' ? 'mad-despacho-agua' : 'mad-despacho-animal') },
  externas:             { label: 'Muestras externas',            area: () => 'larv-animal' },
  hisopados:            { label: 'Hisopados',                    area: () => 'ambiental' },
  'hisopados-despacho': { label: 'Hisopados (despacho)',         area: () => 'ambiental' },
  algas:                { label: 'Algas Hisopado',               area: () => 'algas' },
  // A30 (2026-11-06, usuario: «×10 y ×5, como la ficha») · Algas Mensual con SU área, la de la ficha de captura (Bacterias
  // totales ×10, Pseudomonas y Aeromonas ×5). Antes compartía 'algas' (×20) por la nota de arriba, y el nivel de un mismo
  // conteo podía no ser el que daba la captura.
  'algas-mensual':      { label: 'Algas Mensual',                area: () => 'algas-mensual' },
  'algas-r':            { label: 'Algas Fundas y Masivos',       area: () => 'algas' },
};
export const FORMATO_LABEL = Object.fromEntries(Object.entries(MIC_FORMATS).map(([k, v]) => [k, v.label]));
const _FMT_BY_FOLDED = Object.fromEntries(Object.entries(MIC_FORMATS).map(([k, v]) => [fold(v.label), k]));

// ── agrupación de formatos por DEPARTAMENTO (filtro Departamento → Formato) ──
export const DEPARTAMENTOS = ['Larvicultura', 'Maduración', 'Algas', 'Otros'];
export const DEPTO_FORMATS = {
  'Larvicultura': ['larv-muestra', 'larv-despacho', 'larv-em', 'reservorios', 'placa-amb', 'artemia'],
  'Maduración': ['mad-principal', 'mad-agua', 'mad-ensayo', 'alim-vivo', 'ras', 'mad-hisopado', 'agua-mar', 'agua-limpia-mar', 'mad-desinf'],
  'Algas': ['algas', 'algas-mensual', 'algas-r'],
  'Otros': ['externas', 'hisopados', 'hisopados-despacho'],
};
const _DEPTO_BY_FMT = {};
Object.entries(DEPTO_FORMATS).forEach(([d, keys]) => keys.forEach((k) => { _DEPTO_BY_FMT[k] = d; }));
/** Departamento (Larvicultura/Maduración/Otros) al que pertenece un formato. '' si desconocido. */
export function deptoOfFormato(fmtKey) { return _DEPTO_BY_FMT[fmtKey] || ''; }

/** Mapea el valor de la columna "Formato" de la hoja a la clave de formato ('' si vacío/desconocido). */
export function classifyFormato(raw) {
  const k = fold(raw);
  if (!k) return '';
  if (_FMT_BY_FOLDED[k]) return _FMT_BY_FOLDED[k];
  // Tolerancia ante variantes (sin el separador "·", etc.). Orden = de lo específico a lo general.
  // «Agua de mar y Reservorios» es el nombre NUEVO de «Agua Limpia y Mar» en la ficha. Va
  // antes de la regla de "reservorio", que si no se lo lleva a Larvicultura · Reservorios
  // —otro departamento y umbrales 10× más laxos (larv-agua vs agua-limpia-mar)—.
  if (k.includes('agua de mar') && k.includes('reservorio')) return 'agua-limpia-mar';
  if (k.includes('reservorio')) return 'reservorios';
  if (k.includes('placa') || k.includes('ambiental')) return 'placa-amb';
  if (k.includes('artemia')) return 'artemia';
  if (k.includes('alimento')) return 'alim-vivo';
  if (k.includes('agua limpia')) return 'agua-limpia-mar';
  if (k.includes('agua de mar')) return 'agua-mar';
  // "Maduración · Agua" (Bacteriología). Tras agua-limpia/agua-de-mar (ambas llevan 'mar').
  if (k.includes('maduracion') && k.includes('agua')) return 'mad-agua';
  // "Maduración · Despacho" (nuevo nombre) y "Maduración · Desinfección" (legado) → mad-desinf.
  // Debe ir ANTES de la regla genérica de "despacho" (que mapea a Hisopados despacho).
  if (k.includes('maduracion') && k.includes('despacho')) return 'mad-desinf';
  // "Larvicultura · Despacho" — el gemelo de la línea de arriba, y por el mismo motivo:
  // sin esta regla caía en la genérica de "despacho" → 'hisopados-despacho' → umbrales
  // AMBIENTALES (los de un hisopado de superficie) sobre muestras de agua/animal.
  // Medido sobre las filas reales: el Nivel recalculado contradecía en la mayoría de los
  // registros al que escribió la app de captura en la propia hoja, y siempre
  // escalando (un conteo bajo de C. Verdes: hoja «Mínimo» → tablero «Moderado»). Con las áreas
  // larvdes-* coinciden todos. En los demás formatos ya coincidían todos.
  if (k.includes('larvicultura') && k.includes('despacho')) return 'larv-despacho';
  // «Maduración · Hisopado» ANTES de la regla genérica de "hisopado": sin ella acababa en
  // 'hisopados' (departamento «Otros», umbrales `ambiental`), cuando la ficha le da área
  // propia con umbrales 10× más altos — el mismo defecto que arriba, con otro nombre.
  if (k.includes('maduracion') && k.includes('hisopado')) return 'mad-hisopado';
  if (k.includes('desinfec')) return 'mad-desinf';
  if (k.includes('ensayo')) return 'mad-ensayo';
  if (k.includes('ras')) return 'ras';
  if (k.includes('principal')) return 'mad-principal';
  if (k.includes('despacho')) return 'hisopados-despacho';
  // Los formatos del departamento Algas van ANTES de la regla genérica de "hisopado":
  // si no, "Algas Hisopado" caería en 'hisopados' (los de planta). Se conservan además
  // los nombres ANTIGUOS ("Algas", "Algas R") porque siguen escritos en el histórico
  // del Sheet: renombrar los formatos no debe perder los registros ya sincronizados.
  if (k.includes('alga')) {
    if (k.includes('mensual')) return 'algas-mensual';
    if (k.includes('funda') || k.includes('masivo') || /\balgas r\b/.test(k)) return 'algas-r';
    return 'algas'; // "Algas Hisopado" (nuevo) y "Algas" (legado)
  }
  if (k.includes('hisopado')) return 'hisopados';
  if (k.includes('externa')) return 'externas';
  if (k.includes('muestra')) return 'larv-muestra';
  return '';
}

/** Área de umbrales del formato (depende del tipo de muestra en Larvicultura). */
export function areaForFormat(fmtKey, tipoMuestra) {
  const f = MIC_FORMATS[fmtKey];
  return f ? f.area(tipoMuestra) : 'larv-animal'; // por defecto, igual que la ficha
}

/* H-011 (2026-10-04, usuario) · LA UNIDAD de los UFC según el tipo de muestra: el AGUA por mL, el ANIMAL por gramo y la
   SUPERFICIE (hisopados y placa ambiental) por placa. Decisión del usuario. La ficha de captura rotula lo mismo desde el
   2026-12-18 con su copia en el motor (`micUnidadUFC`): si cambia esta tabla, cambia aquélla (lo vigila
   registros/lib/micUnidad.test.js). Larvicultura · Muestra y · Despacho siguen a su área (Agua → mL; lo demás se semaforiza como
   animal → g); Muestras externas y el Despacho de Maduración, según su Tipo, y sin él «UFC» a secas. Un formato nuevo
   sin entrada aquí sale «UFC»: lo vigila una prueba, para que se decida su unidad al darlo de alta. */
const UNIDAD_FORMATO = {
  reservorios: 'mL', 'mad-agua': 'mL', ras: 'mL', 'agua-mar': 'mL', 'agua-limpia-mar': 'mL', 'algas-mensual': 'mL', 'algas-r': 'mL',
  artemia: 'g', 'mad-principal': 'g', 'mad-ensayo': 'g', 'alim-vivo': 'g',
  'placa-amb': 'placa', hisopados: 'placa', 'hisopados-despacho': 'placa', 'mad-hisopado': 'placa', algas: 'placa',
};
export function unidadUFC(fmtKey, tipoMuestra) {
  const t = normTipoMuestra(tipoMuestra);
  let u = UNIDAD_FORMATO[fmtKey];
  if (!u && (fmtKey === 'larv-muestra' || fmtKey === 'larv-despacho')) u = t === 'Agua' ? 'mL' : 'g';
  if (!u && (fmtKey === 'externas' || fmtKey === 'mad-desinf')) u = t === 'Agua' ? 'mL' : t === 'Animal' ? 'g' : '';
  return u ? 'UFC/' + u : 'UFC';
}

/* Punto 29 (pauta 24-11; B5.2 de la revisión del 15-11; usuario 25-11: «Un total por unidad») · «Σ UFC total» sumaba UFC/mL,
   UFC/g y UFC/placa en una sola cifra, que no es ninguna de las tres. Se suma POR UNIDAD (la de `unidadUFC`), sólo los
   patógenos específicos con UFC (fuera los agregados, como antes) y sólo las unidades con datos, en este orden.
   `records` = los de `pathogenRecords` (llevan `formatoKey` y `tipoMuestra`). Devuelve [{ unidad, ufc }]. */
const ORDEN_UNIDAD = ['UFC/mL', 'UFC/g', 'UFC/placa', 'UFC'];
export function ufcPorUnidad(records, agregados) {
  const tot = new Map();
  (records || []).forEach((r) => {
    if (!r || !(r.ufc > 0) || (agregados && agregados.has(r.key))) return;
    const u = unidadUFC(r.formatoKey, r.tipoMuestra);
    tot.set(u, (tot.get(u) || 0) + r.ufc);
  });
  return [...tot].map(([unidad, ufc]) => ({ unidad, ufc }))
    .sort((a, b) => ORDEN_UNIDAD.indexOf(a.unidad) - ORDEN_UNIDAD.indexOf(b.unidad));
}

/* Decisión del usuario (2026-12-03, «Todas por unidad») · las gráficas que SUMAN UFC (carga por patógeno, matriz
   Patógeno × Ubicación, tendencias y colonias de la placa) sumaban UFC/mL, UFC/g y UFC/placa juntos, como hacía el KPI
   antes del punto 29. Ahora cada una suma UNA unidad: si sus registros traen más de una, la elegida en el selector
   (por omisión UFC/mL, la primera del orden); con una sola, esa, y no se ve ningún selector.
   `porUnidad(records, pedida)` → { unidades, unidad, records } con `records` ya filtrados a `unidad`. */
export function unidadesDe(records) {
  const s = new Set();
  (records || []).forEach((r) => { if (r) s.add(unidadUFC(r.formatoKey, r.tipoMuestra)); });
  return [...s].sort((a, b) => ORDEN_UNIDAD.indexOf(a) - ORDEN_UNIDAD.indexOf(b));
}
export function porUnidad(records, pedida) {
  const recs = records || [];
  const unidades = unidadesDe(recs);
  if (unidades.length <= 1) return { unidades, unidad: unidades[0] || null, records: recs };
  const unidad = unidades.includes(pedida) ? pedida : unidades[0];
  return { unidades, unidad, records: recs.filter((r) => r && unidadUFC(r.formatoKey, r.tipoMuestra) === unidad) };
}

/* ── Umbrales por ÁREA × parámetro (UFC/mL) — portados de MIC_DR_BASE de las fichas.
   l/m/e = límites inferiores de Leve/Moderado/Elevado; el factor `f` ya viene
   aplicado en la columna UFC de la hoja, así que aquí solo se usan l/m/e. ── */
const MIC_DR_BASE = {
  'larv-animal': {
    vamar: { l: 1000, m: 5000, e: 10000 }, vverd: { l: 300, m: 600, e: 1000 }, vtot: { l: 1000, m: 5000, e: 10000 },
    valg: { l: 1000, m: 5000, e: 10000 }, vpara: { l: 300, m: 600, e: 1000 }, vvuln: { l: 300, m: 600, e: 1000 },
    pseudo: { l: 300, m: 600, e: 1000 }, aero: { l: 1000, m: 5000, e: 10000 },
    btot: { l: 10000, m: 100000, e: 1000000 }, bnar: { l: 1000, m: 5000, e: 10000 }, hongos: { l: 20, m: 200, e: 400 },
  },
  'larv-agua': {
    vamar: { l: 1000, m: 5000, e: 10000 }, vverd: { l: 100, m: 200, e: 300 }, vtot: { l: 1000, m: 5000, e: 10000 },
    valg: { l: 1000, m: 5000, e: 10000 }, vpara: { l: 100, m: 200, e: 300 }, vvuln: { l: 100, m: 200, e: 300 },
    pseudo: { l: 100, m: 200, e: 300 }, aero: { l: 1000, m: 5000, e: 10000 },
    btot: { l: 10000, m: 100000, e: 1000000 }, bnar: { l: 1000, m: 5000, e: 10000 }, hongos: { l: 2, m: 20, e: 40 },
  },
  // Larvicultura · Despacho — MISMOS umbrales que Larvicultura · Animal/Agua; en la ficha
  // solo cambian los factores de dilución (Animal ×200, Agua ×20), que aquí no se usan
  // porque el UFC llega ya multiplicado. Se portan como áreas propias, igual que en la
  // ficha, y con SOLO los 6 conteos que ese formato registra: así un patógeno que este
  // formato no mide no recibe nivel por la puerta de atrás.
  'larvdes-animal': {
    vamar: { l: 1000, m: 5000, e: 10000 }, vverd: { l: 300, m: 600, e: 1000 }, vtot: { l: 1000, m: 5000, e: 10000 },
    valg: { l: 1000, m: 5000, e: 10000 }, vpara: { l: 300, m: 600, e: 1000 }, vvuln: { l: 300, m: 600, e: 1000 },
  },
  'larvdes-agua': {
    vamar: { l: 1000, m: 5000, e: 10000 }, vverd: { l: 100, m: 200, e: 300 }, vtot: { l: 1000, m: 5000, e: 10000 },
    valg: { l: 1000, m: 5000, e: 10000 }, vpara: { l: 100, m: 200, e: 300 }, vvuln: { l: 100, m: 200, e: 300 },
  },
  'mad-reprod': {
    vamar: { l: 1000, m: 10000, e: 100000 }, vverd: { l: 500, m: 3000, e: 5000 }, vtot: { l: 1000, m: 10000, e: 100000 },
    valg: { l: 500, m: 3000, e: 5000 }, vpara: { l: 500, m: 3000, e: 5000 }, vvuln: { l: 500, m: 3000, e: 5000 },
    pseudo: { l: 500, m: 3000, e: 5000 }, aero: { l: 1000, m: 10000, e: 100000 },
    btot: { l: 10000, m: 100000, e: 1000000 }, bnar: { l: 100, m: 500, e: 1000 }, hongos: { l: 20, m: 200, e: 400 },
  },
  ambiental: {
    vamar: { l: 25, m: 50, e: 500 }, vverd: { l: 10, m: 30, e: 300 }, vtot: { l: 25, m: 50, e: 500 },
    valg: { l: 25, m: 50, e: 500 }, vpara: { l: 10, m: 30, e: 300 }, vvuln: { l: 10, m: 30, e: 300 },
    pseudo: { l: 10, m: 30, e: 300 }, aero: { l: 25, m: 50, e: 500 },
    pseudoGsp: { l: 10, m: 30, e: 300 }, aeroGsp: { l: 25, m: 50, e: 500 }, btot: { l: 10, m: 100, e: 500 },
  },
  artemia: {
    vamar: { l: 1000, m: 10000, e: 100000 }, vverd: { l: 500, m: 3000, e: 5000 }, vtot: { l: 1000, m: 10000, e: 100000 },
    pseudo: { l: 500, m: 3000, e: 5000 }, aero: { l: 1000, m: 10000, e: 100000 },
    btot: { l: 10000, m: 100000, e: 1000000 }, hongos: { l: 20, m: 200, e: 400 },
  },
  'ras-agua': {
    vamar: { l: 100, m: 500, e: 1000 }, vverd: { l: 50, m: 100, e: 200 }, vtot: { l: 100, m: 500, e: 1000 },
    // Los tres vibrios entran en el formato RAS el 2026-08-24. Aquí sólo van l/m/e: el
    // factor ya viene aplicado en la columna UFC de la hoja. Son los MISMOS números que
    // en la ficha de captura (área `ras-agua`), o el mismo lote saldría «Leve» en la
    // captura y «Moderado» en el tablero.
    valg: { l: 1000, m: 5000, e: 10000 }, vvuln: { l: 100, m: 200, e: 300 }, vpara: { l: 100, m: 200, e: 300 },
    pseudo: { l: 50, m: 100, e: 200 }, aero: { l: 100, m: 500, e: 1000 },
    btot: { l: 10000, m: 100000, e: 1000000 }, bnar: { l: 1000, m: 5000, e: 10000 },
  },
  // Departamento Algas (Hisopado · Fundas y Masivos; Mensual tiene la suya, abajo). Umbrales ESCALADOS por
  // el factor de dilución que aplica la app de captura (colonias ×5, Pseudomonas /
  // Aeromonas / Bacterias totales ×20): así el UFC que llega ya multiplicado conserva
  // el mismo nivel Leve/Moderado/Elevado que antes del cambio de factores.
  algas: {
    vamar: { l: 5, m: 10, e: 50 }, vverd: { l: 5, m: 10, e: 50 }, vtot: { l: 5, m: 10, e: 50 },
    pseudo: { l: 20, m: 40, e: 200 }, aero: { l: 20, m: 40, e: 200 }, btot: { l: 200, m: 2000, e: 10000 },
  },
  // A30 (2026-11-06) · Algas · Mensual: los umbrales de su área en la ficha de captura (public/registros/engine.js,
  // "algas-mensual"), con sus factores (colonias ×5, Bacterias totales ×10, Pseudomonas y Aeromonas ×5). Una misma placa
  // conserva el nivel que tenía en 'algas'; cambia sólo la escala del UFC.
  'algas-mensual': {
    vamar: { l: 5, m: 10, e: 50 }, vverd: { l: 5, m: 10, e: 50 }, vtot: { l: 5, m: 10, e: 50 },
    btot: { l: 100, m: 1000, e: 5000 }, pseudo: { l: 5, m: 10, e: 50 }, aero: { l: 5, m: 10, e: 50 },
  },
  // Maduración · DESPACHO. Se llamaba 'mad-agua', y ese nombre era una trampa: el editor
  // ⚙️ Rangos lo ofrecía como «Maduración · Agua» cuando en realidad gobierna las muestras
  // de Despacho (medido: la gran mayoría de las filas, frente a unas pocas de Maduración · Agua, que iban por
  // 'larv-agua'). Quien bajara un umbral en «Maduración · Agua» no tocaba ni una muestra de
  // Maduración · Agua y retocaba todas las de Despacho. Son DOS áreas, con los nombres de la ficha, que guarda en la misma clave:
  // con una sola («mad-despacho»), lo ajustado en un lado no llegaba al otro y el tablero decía «Umbrales modificados (24)» sin
  // haber tocado nada (punto 9, 2026-12-30, usuario). De base, iguales.
  'mad-despacho-agua': {
    vamar: { l: 100, m: 500, e: 1000 }, vverd: { l: 50, m: 100, e: 200 }, vtot: { l: 100, m: 500, e: 1000 },
    valg: { l: 100, m: 500, e: 1000 }, vpara: { l: 50, m: 100, e: 200 }, vvuln: { l: 50, m: 100, e: 200 },
    pseudo: { l: 50, m: 100, e: 200 }, aero: { l: 100, m: 500, e: 1000 },
    btot: { l: 10000, m: 100000, e: 1000000 }, bnar: { l: 100, m: 500, e: 1000 }, hongos: { l: 2, m: 20, e: 40 },
  },
  'mad-despacho-animal': {
    vamar: { l: 100, m: 500, e: 1000 }, vverd: { l: 50, m: 100, e: 200 }, vtot: { l: 100, m: 500, e: 1000 },
    valg: { l: 100, m: 500, e: 1000 }, vpara: { l: 50, m: 100, e: 200 }, vvuln: { l: 50, m: 100, e: 200 },
    pseudo: { l: 50, m: 100, e: 200 }, aero: { l: 100, m: 500, e: 1000 },
    btot: { l: 10000, m: 100000, e: 1000000 }, bnar: { l: 100, m: 500, e: 1000 }, hongos: { l: 2, m: 20, e: 40 },
  },
  // Maduración · AGUA. La ficha le da área propia; hoy sus umbrales coinciden con los de
  // 'larv-agua' (solo cambia el factor ×, que aquí no se usa). Existe para que el editor de
  // rangos pueda ajustarla sin arrastrar de paso a Larvicultura · Muestra.
  'mad-agua': {
    vamar: { l: 1000, m: 5000, e: 10000 }, vverd: { l: 100, m: 200, e: 300 }, vtot: { l: 1000, m: 5000, e: 10000 },
    valg: { l: 1000, m: 5000, e: 10000 }, vpara: { l: 100, m: 200, e: 300 }, vvuln: { l: 100, m: 200, e: 300 },
    pseudo: { l: 100, m: 200, e: 300 }, aero: { l: 1000, m: 5000, e: 10000 },
    btot: { l: 10000, m: 100000, e: 1000000 }, bnar: { l: 1000, m: 5000, e: 10000 }, hongos: { l: 2, m: 20, e: 40 },
  },
  // Maduración · Hisopado (hisopado de superficie de Maduración). Umbrales propios de la
  // ficha, ~10× por encima de los de `ambiental`. Hongos y Bact. Naranjas no se clasifican
  // en este formato (la ficha les da factor pero no umbral), así que no aparecen.
  'mad-hisopado': {
    vamar: { l: 250, m: 500, e: 5000 }, vverd: { l: 100, m: 300, e: 3000 }, vtot: { l: 250, m: 500, e: 5000 },
    pseudo: { l: 100, m: 300, e: 3000 }, btot: { l: 100, m: 1000, e: 5000 },
  },
  // Agua Limpia y Mar: mismos umbrales UFC que mad-agua (el factor ya viene aplicado en la
  // columna UFC de la hoja; aquí solo se usan l/m/e para clasificar).
  'agua-limpia-mar': {
    vamar: { l: 100, m: 500, e: 1000 }, vverd: { l: 50, m: 100, e: 200 }, vtot: { l: 100, m: 500, e: 1000 },
    valg: { l: 100, m: 500, e: 1000 }, vpara: { l: 50, m: 100, e: 200 }, vvuln: { l: 50, m: 100, e: 200 },
    pseudo: { l: 50, m: 100, e: 200 }, aero: { l: 100, m: 500, e: 1000 },
    btot: { l: 10000, m: 100000, e: 1000000 }, bnar: { l: 100, m: 500, e: 1000 }, hongos: { l: 2, m: 20, e: 40 },
  },
};

// Umbrales efectivos = base + overrides de la vista Factores (localStorage, misma SPA).
// Caché invalidada por HUELLA: el string crudo de localStorage actúa de firma. Si la
// vista Factores reescribe el override, el cambio se refleja en el siguiente cálculo
// SIN recargar; mientras no cambie, se reutiliza la caché (el getItem por llamada es
// barato y la reconstrucción solo ocurre cuando la firma difiere).
export const MIC_FACTORS_KEY = 'larv4_mic_factors';
// Áreas de umbrales (clave de MIC_DR_BASE → etiqueta legible) para el editor de rangos.
export const MIC_AREAS = [
  { key: 'larv-animal', label: 'Larvicultura · Animal' },
  { key: 'larv-agua', label: 'Larvicultura · Agua' },
  { key: 'larvdes-animal', label: 'Larvicultura · Despacho · Animal' },
  { key: 'larvdes-agua', label: 'Larvicultura · Despacho · Agua' },
  { key: 'artemia', label: 'Artemia' },
  { key: 'ambiental', label: 'Ambiental (placas/hisopados)' },
  { key: 'mad-reprod', label: 'Maduración · Reproductores' },
  { key: 'mad-agua', label: 'Maduración · Agua' },
  { key: 'mad-despacho-agua', label: 'Maduración · Despacho · Agua' },
  { key: 'mad-despacho-animal', label: 'Maduración · Despacho · Organismo' },
  { key: 'mad-hisopado', label: 'Maduración · Hisopado' },
  { key: 'agua-limpia-mar', label: 'Agua Limpia y Mar' },
  { key: 'ras-agua', label: 'RAS · Agua' },
  { key: 'algas', label: 'Algas (Hisopado · Fundas y Masivos)' },
  { key: 'algas-mensual', label: 'Algas · Mensual' },   // A30 · su área propia, como en la ficha
];
let _thrCache = null;
let _thrRaw = null; // firma (string crudo de localStorage) del set cacheado

/* ── Migraciones de los overrides guardados (localStorage `larv4_mic_factors`) ──
   La clave la COMPARTE la app de captura y el editor de rangos persiste una copia por
   área, así que renombrar o rescalar un área deja overrides apuntando a donde no deben.
   Cada migración se aplica UNA sola vez y se anota su `id`: así añadir una nueva no
   vuelve a disparar las anteriores (antes era un único sello de versión; bumpearlo
   habría re-ejecutado el borrado de "algas" sobre ajustes ya rehechos). */
const MIC_FACTORS_VER_KEY = 'larv4_mic_factors_ver';
const MIC_MIGRATIONS = [
  {
    // El editor persiste una copia COMPLETA de la base, así que quien hubiera guardado
    // alguna vez tendría congelados los umbrales de "algas" SIN escalar por el factor de
    // dilución y no vería los nuevos. Se borra solo esa área; el resto se conserva.
    id: '2026-07-20-algas',
    run: (o) => { if (o.algas) { delete o.algas; return true; } return false; },
  },
  /* ⛔ RETIRADA (2026-08-17) — NO volver a añadirla. Existió una migración
     `2026-08-16-mad-despacho` que MOVÍA el override de 'mad-agua' a 'mad-despacho', porque
     en ESTA vista el área que se llamaba 'mad-agua' gobernaba en realidad Despacho.

     El problema: `larv4_mic_factors` NO es nuestro. Lo comparte la app de captura
     (public/registros/engine.js), que vive en el mismo origen y donde 'mad-agua' SIEMPRE
     ha sido «Maduración · Agua» de verdad —tiene un formato que resuelve a ella y sus
     áreas de Despacho son otras dos, 'mad-despacho-agua' y 'mad-despacho-animal'—.
     Aplicar aquí un renombrado NUESTRO sobre un almacén COMPARTIDO reasignaba a Despacho
     (muchas filas) unos factores que el técnico había fijado para Agua (unas pocas), y de paso
     los hacía desaparecer para la app de captura, que no conoce 'mad-despacho'.

     Decisión del usuario: retirarla. Hoy las dos apps coinciden en que 'mad-agua' es
     «Maduración · Agua», así que un override guardado con ese nombre ya no es ambiguo y se
     queda donde está. El id queda RESERVADO: no reutilizarlo, porque hay sellos en
     circulación que lo declaran aplicado. */
  {
    // Punto 9 (2026-12-30, usuario) · 'mad-despacho' era un área SÓLO de este tablero: lo ajustado en ella pasa a las dos de la
    // ficha. Lo que allí ya estuviera ajustado (distinto de la base) manda, y el Factor (×) no se toca.
    id: '2026-12-30-mad-despacho-dos',
    run: (o) => {
      const viejo = o['mad-despacho'];
      if (!viejo) return false;
      ['mad-despacho-agua', 'mad-despacho-animal'].forEach((area) => {
        Object.keys(viejo).forEach((pk) => {
          const base = MIC_DR_BASE[area][pk];
          if (!base) return;
          ['l', 'm', 'e'].forEach((c) => {
            const v = (viejo[pk] || {})[c], suyo = ((o[area] || {})[pk] || {})[c];
            if (v == null || mismoUmbral(v, base[c]) || (suyo != null && !mismoUmbral(suyo, base[c]))) return;
            o[area] = o[area] || {};
            o[area][pk] = { ...o[area][pk], [c]: v };
          });
        });
      });
      delete o['mad-despacho'];
      return true;
    },
  },
];
/** Migraciones ya aplicadas. Tolera el sello ANTIGUO (una sola cadena) de la versión previa. */
function micAppliedMigrations() {
  let v = null;
  try { v = localStorage.getItem(MIC_FACTORS_VER_KEY); } catch (_) { return []; }
  if (!v) return [];
  try { const a = JSON.parse(v); return Array.isArray(a) ? a : [String(v)]; } catch (_) { return [String(v)]; }
}
let _micFactMigrated = false;
function micMigrateFactors() {
  try {
    if (typeof localStorage === 'undefined') return;
    const hechas = micAppliedMigrations();
    const pendientes = MIC_MIGRATIONS.filter((m) => !hechas.includes(m.id));
    if (!pendientes.length) return;
    const raw = localStorage.getItem(MIC_FACTORS_KEY);
    if (raw) {
      const o = JSON.parse(raw);
      if (o && typeof o === 'object') {
        let tocado = false;
        pendientes.forEach((m) => { if (m.run(o)) tocado = true; });
        if (tocado) localStorage.setItem(MIC_FACTORS_KEY, JSON.stringify(o));
      }
    }
    localStorage.setItem(MIC_FACTORS_VER_KEY, JSON.stringify(MIC_MIGRATIONS.map((m) => m.id)));
  } catch (_) { /* sin localStorage o ilegible → se usan las bases */ }
}

export function loadMicThresholds() {
  if (!_micFactMigrated) { _micFactMigrated = true; micMigrateFactors(); }
  let raw = null;
  try { raw = (typeof localStorage !== 'undefined') ? localStorage.getItem(MIC_FACTORS_KEY) : null; }
  catch (_) { raw = null; }
  if (_thrCache && raw === _thrRaw) return _thrCache;

  const out = JSON.parse(JSON.stringify(MIC_DR_BASE));
  try {
    if (raw) {
      const o = JSON.parse(raw);
      if (o && typeof o === 'object') {
        // Guard de claves peligrosas (isUnsafeKey en core/util.js). Aquí la fusión
        // tiene DOS niveles y era peor: con área "__proto__", `out[ak]` devolvía
        // Object.prototype y el bucle interno ESCRIBÍA DENTRO → contaminaba el prototipo
        // GLOBAL, afectando a cualquier objeto de la app, no solo a los umbrales.
        Object.keys(o).forEach((ak) => {
          if (isUnsafeKey(ak)) return;
          out[ak] = out[ak] || {};
          Object.keys(o[ak] || {}).forEach((pk) => {
            if (isUnsafeKey(pk)) return;
            out[ak][pk] = Object.assign({}, out[ak][pk] || {}, o[ak][pk] || {});
          });
        });
      }
    }
  } catch (_) { /* override ilegible → solo base */ }
  _thrCache = out;
  _thrRaw = raw;
  return out;
}

/** Dos umbrales son el mismo número (vacío = sin umbral). Exportada para la de Calidad de Agua. */
export function mismoUmbral(a, b) {
  const n = (x) => (x === null || x === undefined || String(x).trim() === '' ? null : Number(x));
  const x = n(a), y = n(b);
  return x === y || (Number.isNaN(x) && Number.isNaN(y));
}
/** H-003 (auditoría 2026-09-25, aprobado 2026-10-03) · los límites de nivel (l/m/e) de ESTE equipo que no son los de
 *  base: [{ area, param, campo, base, actual }]. El Factor (×) que la app de captura guarda en la misma clave no cuenta:
 *  el MCP lee las UFC de la hoja y no lo usa. */
export function umbralesModificados() {
  const efect = loadMicThresholds();
  const out = [];
  for (const area of Object.keys(efect)) {
    for (const param of Object.keys(efect[area] || {})) {
      for (const campo of ['l', 'm', 'e']) {
        const base = ((MIC_DR_BASE[area] || {})[param] || {})[campo];
        const actual = (efect[area][param] || {})[campo];
        if (!mismoUmbral(base, actual)) out.push({ area, param, campo, base: base ?? null, actual: actual ?? null });
      }
    }
  }
  return out;
}

const CODE_NIVEL = { v: 'Mínimo', y: 'Leve', o: 'Moderado', r: 'Elevado' };
/** Clasifica UFC con umbrales {l,m,e} (réplica de micLvl de la ficha). null si sin umbral. */
function micLvlCode(ufc, r) {
  if (!r || !isFinite(ufc) || r.l == null) return null;
  if (ufc < r.l) return 'v';
  const m = (r.m == null) ? Infinity : r.m;
  const e = (r.e == null) ? Infinity : r.e;
  if (ufc < m) return 'y';
  if (ufc < e) return 'o';
  return 'r';
}

/* ── R7 (usuario, 2026-09-16) · EL ANALISTA, EN UNA SOLA GRAFÍA ──────────────────────
   El campo de captura es texto LIBRE (su datalist sólo sugiere), y la misma persona acabó escrita
   de dos formas: medido en «Calidad de Agua», dos apellidos repartidos entre la grafía con tilde y
   la sin tilde, la mayoría sin ella. Así, cualquier recuento por analista partía a la persona en dos
   y el PDF de la placa llegaba a firmar dos veces a la misma persona, con y sin tilde.

   🔑 DECISIÓN DEL USUARIO: la forma correcta es CON TILDE. Desde el 2026-09-16 la captura ya
   guarda así (`micAnalistaCanon` en el monolito), pero eso sólo alcanza a lo NUEVO: las filas que
   ya están en la hoja se pliegan AQUÍ, al leerlas, y por eso no hace falta migrar nada.
   ⚠ Un nombre que no esté en el catálogo se devuelve tal cual, sin tocar: el laboratorio contrata
   gente, y convertir a un analista nuevo en otro sería peor que tener dos grafías.
   ⚠⚠ Este catálogo es GEMELO del `MIC_ANALISTAS` del monolito. Si divergen, la captura escribiría
   una forma y el tablero plegaría a otra — que es exactamente el defecto que esto arregla. Lo
   comprueba `analistaGrafia.test.js` (en esta carpeta) leyendo el motor. */
export const MIC_ANALISTAS = ['Macías', 'Ramírez', 'Espinoza', 'Cayra', 'Chumo'];
/* ⚠ Se usa el MISMO `sanitizeStr` que el monolito, no un `.trim()` parecido: si uno recortara a
   200 caracteres o quitara los `=+-@` del principio y el otro no, las dos mitades devolverían
   cosas distintas para el mismo nombre y la paridad de abajo sería mentira. */
const grafiaPlana = (s) =>
  sanitizeStr(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
/** Nombre del analista en su grafía canónica; lo que no está en el catálogo se respeta. */
export function canonAnalista(v) {
  const plano = grafiaPlana(v);
  if (!plano) return '';
  return MIC_ANALISTAS.find((a) => grafiaPlana(a) === plano) || sanitizeStr(v ?? '');
}

// ── contexto de columnas (acceso tolerante) ──
const CF = {
  fecha: ['Fecha muestreo', 'Fecha de muestreo', 'fecha muestreo', 'Fecha'],
  corrida: ['Corrida', 'corrida'],
  responsable: ['Responsable', 'responsable'],
  departamento: ['Departamento', 'departamento'],
  formato: ['Formato', 'formato'],
  tipoMuestra: ['Tipo de muestra', 'Tipo muestra', 'tipo de muestra'],
  moduloSala: ['Módulo/Sala', 'Modulo/Sala', 'módulo/sala', 'Módulo', 'Modulo'],
  estadio: ['Estadío', 'Estadio', 'estadío', 'estadio'],
  tq: ['TQ/N°', 'TQ/N', 'TQ/Nº', 'TQ', 'tq/n°'],
  reservorio: ['Tanque/Reservorio', 'Reservorio', 'tanque/reservorio'],
  etapa: ['Etapa', 'etapa'],
  // Definición ÚNICA en core/fields.js: esta copia privada perdía «observación»
  // (minúscula con tilde) y esa observación desaparecía del PDF de placas.
  obs: OBS_KEYS,
  // Contexto propio de los formatos de Maduración / Otras / Algas.
  sexo: ['Sexo', 'sexo'],
  componente: ['Componente', 'componente'],
  punto: ['Punto de muestreo', 'punto de muestreo', 'Punto'],
  origen: ['Origen/Tipo', 'Origen', 'origen/tipo', 'origen'],
  laboratorio: ['Laboratorio (MB)', 'Laboratorio', 'laboratorio'],
  raceways: ['Raceways', 'raceways'],
  tanques: ['Tanques', 'tanques'],
  lugar: ['Lugar', 'lugar'],
  variedad: ['Variedad', 'variedad'],
  dias: ['Días', 'Dias', 'días', 'dias'],
  especie: ['Especie', 'especie'],
  siembra: ['Siembra', 'siembra'],
  muestras: ['Muestras', 'muestras'],
  carro: ['Carro', 'carro'],
  tina: ['Tina', 'tina'],
};

/** Tipo de muestra canónico: 'Agua' | 'Animal' | '' (otros se conservan tal cual). */
export function normTipoMuestra(raw) {
  const k = fold(raw);
  if (!k) return '';
  if (k.startsWith('agua')) return 'Agua';
  if (k.startsWith('anim')) return 'Animal';
  return String(raw).trim();
}

/** Contexto (no-patógeno) de una fila de Microbiología. */
export function rowContext(row) {
  const modSala = getField(row, CF.moduloSala);
  const isSala = /sala/i.test(modSala);
  const modulo = isSala ? '' : intStr(modSala);
  const sala = isSala ? modSala.trim() : '';
  const tq = intStr(getField(row, CF.tq));
  const reservorio = intStr(getField(row, CF.reservorio));
  const sexo = getField(row, CF.sexo);
  const componente = getField(row, CF.componente);
  const punto = getField(row, CF.punto);
  const origen = getField(row, CF.origen);
  const lugar = getField(row, CF.lugar);
  const muestras = getField(row, CF.muestras);
  const carro = getField(row, CF.carro);
  const tina = getField(row, CF.tina);
  // Ubicación/“dónde-qué” legible, adaptada al contexto propio de cada formato.
  const loc = reservorio ? ('R' + reservorio)
    : tq ? ('T' + tq)
    : (componente || punto || lugar || origen || muestras
      || [carro && ('Carro ' + carro), tina && ('Tina ' + tina)].filter(Boolean).join(' / '));
  const ubicacion = sexo ? (loc ? (loc + ' · ' + sexo) : sexo) : loc;
  return {
    fecha: parseAnyDate(getField(row, CF.fecha)),
    fechaRaw: getField(row, CF.fecha),
    corrida: intStr(getField(row, CF.corrida)),
    responsable: canonAnalista(getField(row, CF.responsable)),   // R7 · una sola grafía
    departamento: getField(row, CF.departamento),
    formato: getField(row, CF.formato),
    formatoKey: classifyFormato(getField(row, CF.formato)),
    tipoMuestra: normTipoMuestra(getField(row, CF.tipoMuestra)),
    modulo, sala,
    modSalaLabel: modulo ? modLabel(modulo) : sala, // etiqueta para la columna Módulo/Sala
    estadio: getField(row, CF.estadio),
    tq, reservorio, ubicacion,
    sexo, componente, punto, origen, lugar, muestras, carro, tina,
    laboratorio: getField(row, CF.laboratorio),
    raceways: getField(row, CF.raceways),
    tanques: getField(row, CF.tanques),
    variedad: getField(row, CF.variedad),
    dias: getField(row, CF.dias),
    especie: getField(row, CF.especie),
    siembra: getField(row, CF.siembra),
    etapa: getField(row, CF.etapa),
    obs: getField(row, CF.obs),
    lumin: luminPresence(row),
  };
}

/** Valores de una muestra «Larvicultura · EM» (2026-09-30, usuario: pestaña propia en el modal de
 *  Microbiología del Supervisor). Son las columnas que la ficha escribe al FINAL de la hoja
 *  (`buildMicPayload` de engine.js): pH tal cual y los conteos de BA y Levaduras como crudo + UFC
 *  (UFC = conteo × factor del área «larv-em»). Sin rango en la ficha (`noRange`): no hay nivel.
 *  `parseNum` acepta coma o punto («4,6» y «3.96» conviven en la hoja). */
export function emDeFila(row) {
  return {
    ph: parseNum(row, ['pH', 'PH', 'ph']),
    baCrudo: parseNum(row, ['Conteo BA (crudo)', 'Conteo BA(crudo)']),
    baUfc: parseNum(row, ['Conteo BA UFC', 'Conteo BAUFC']),
    levCrudo: parseNum(row, ['Conteo Lev. (crudo)', 'Conteo Lev.(crudo)']),
    levUfc: parseNum(row, ['Conteo Lev. UFC', 'Conteo Lev.UFC']),
    resultados: parseAnyDate(getField(row, ['Fecha resultados', 'Fecha de resultados', 'fecha resultados'])),
  };
}

/** "Derrite" una fila ancha en N registros, uno por patógeno con dato.
 *  El Nivel se RECALCULA desde el UFC con los umbrales por área (mismos rangos que
 *  la ficha); si no hay UFC, cae al Nivel escrito en la hoja como respaldo. */
export function meltRow(row) {
  const out = [];
  const area = areaForFormat(classifyFormato(getField(row, CF.formato)), normTipoMuestra(getField(row, CF.tipoMuestra)));
  const aThr = loadMicThresholds()[area] || {};
  for (const p of PATHOGENS) {
    const ufc = parseNum(row, ufcCols(p));
    const crudo = parseNum(row, crudoCols(p));
    let nivel = '';
    if (ufc !== null) { const code = micLvlCode(ufc, aThr[p.fkey]); if (code) nivel = CODE_NIVEL[code]; }
    if (!nivel && !p.noNivel) nivel = normNivel(getField(row, nivelCols(p))); // respaldo: Nivel de la hoja
    if (ufc === null && crudo === null && !nivel) continue; // patógeno no medido en este formato
    out.push({ key: p.key, label: p.label, crudo, ufc, nivel });
  }
  return out;
}

/** Registros planos (1 por patógeno por fila) con el contexto fusionado. */
export function pathogenRecords(rows) {
  const recs = [];
  (rows || []).forEach((row) => {
    const ctx = rowContext(row);
    meltRow(row).forEach((m) => recs.push({ ...ctx, ...m }));
  });
  return recs;
}
