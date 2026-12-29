/* ============================================================
   SUPERVISOR · Visualización del Tanque (KPIs + series temporales)
   ============================================================ */
import { tankStats, getters } from './stats.js';
import { avg as mean } from '../../core/util.js';
import { colorFor, fmt1, fmt2, fmtPop, kpiGlass, breadcrumb, bindModal } from './ui.js';
import { svLevel, odLevel, tmpLevel, levelColor, levelLabel, esc } from '../../core/format.js';
import { parseAnyDate } from '../../core/dates.js';
import { makeChart, destroyChart } from '../../core/charts.js';
import { getField, F } from '../../core/fields.js';
import { buildParamSection, iclSeries, paramAlerts, morphHeatmap } from './params.js';
import { diasDesde, proyeccionSinSubir } from '../../core/proyeccion.js';
import { tankColorInfo } from '../../core/aguaColor.js';
import { THRESHOLDS } from '../../config.js';
// Rejilla horaria de Control_Tanque. Vivía aquí y la importaban module/moduleTrends/
// trazabilidad, de modo que esta sub-vista hacía de librería de las otras tres.
import { STD_HRS, HR_LABELS, normHr } from './horas.js';

const { gFec, gOD, gTmp, gPop, gSal } = getters;
const gHora = (r) => getField(r, F.hora);
const gColor = (r) => getField(r, ['Color', 'color', 'COLOR']);
const gStage = (r) => getField(r, ['Estadío', 'Estadio', 'estadío', 'estadio']);

// Objetivo de supervivencia del gráfico: el MISMO corte del semáforo del sistema
// (THRESHOLDS.sv.bueno). Estaba cableado a 60 mientras el semáforo corta en 70, así que un
// tanque al 65 % recibía «✓ objetivo» en el tooltip del gráfico y, tres líneas más arriba,
// el punto amarillo «Regular» del semáforo: dos veredictos opuestos en la misma pantalla.
const SV_TARGET = THRESHOLDS.sv.bueno;

const TANK_METRICS = {
  od:  { icon: '💧', label: 'OD por hora', unit: ' mg/L', color: '#1E88E5', get: gOD, band: [5, 7] },
  tmp: { icon: '🌡️', label: 'Temperatura por hora', unit: ' °C', color: '#F4511E', get: gTmp, band: [31, 33] },
};

// Umbrales del ICL por estadío (mayor = mejor).
//
// RECALIBRADOS el 2026-07-23 sobre 6.942 días-tanque (M01–M10, 391 series
// módulo×corrida×tanque). Antes: larv 260/180 · postl 260/170.
//
// POR QUÉ: al pasar el Estrés a su escala real (`scale: 10` en params.js — era la
// única variable 0–10 sumada en crudo junto a quince porcentajes 0–100), el ICL bajó
// en 9× el estrés de cada día. Los umbrales seguían calibrados con la fórmula
// anterior, así que la clasificación se desplazó sin que cambiara ni un dato:
// 1.031 de 6.942 días-tanque (14,9 %) quedaban en la banda equivocada y los "Óptimo"
// de Post-Larva caían del 66,4 % al 52,4 %.
//
// CRITERIO: conservar el REPARTO de la calibración original, que es como se
// eligieron los valores la primera vez. Se mide qué proporción dejaba cada umbral
// por debajo con la fórmula vieja y se toma el umbral que deja esa misma proporción
// con la nueva. Restaura Post-L a 66,7 / 28,0 / 5,4 (era 66,4 / 28,2 / 5,4).
//
// ⚠ Esto NO deshace el cambio: el reparto TOTAL se conserva pero cambia QUIÉN está
// en cada banda — 700 días-tanque (10,1 %) se reclasifican respecto al original, y
// los que se mueven tienen un estrés medio de 2,3/10 frente a 1,8/10 de los que no.
// Es justo el efecto que se buscaba.
//
// MUESTRA: la banda se aplica POR TANQUE, según su estadío más reciente
// (`getLatestStage`, ver stageClass más abajo), así que la serie ENTERA de un tanque
// que hoy está en PL se juzga con `postl`, incluidos sus días larvales. Por eso
// `postl` tiene n=6.923 y está bien determinada, mientras que los tanques que siguen
// en estadío larval son raros en un corte (n=19): `larv` NO se pudo medir así.
// Se derivó de los 2.700 días en estadío larval, y se contrastó aplicando a 260/180
// el desplazamiento medido en Post-Larva (−17 / −12) → 243/168. Ambas rutas dan
// att=168; el opt difiere en 5 puntos y se usa el medido.
//
// Reproducible: cargar `iclSeries` real bajo happy-dom y recalcular con un export de
// la hoja "Datos Larvicultura". Ajustables aquí si cambian los datos/bibliografía.
export const ICL_BANDS = {
  larv:  { opt: 238, att: 168 },
  postl: { opt: 243, att: 158 },
};

function dailySeries(rows, valFn) {
  const map = new Map();
  rows.forEach((r) => {
    const f = gFec(r); const v = valFn(r);
    if (!f || v === null) return;
    if (!map.has(f)) map.set(f, []);
    map.get(f).push(v);
  });
  const entries = [...map.entries()].sort((a, b) =>
    (parseAnyDate(a[0]) || new Date(0)) - (parseAnyDate(b[0]) || new Date(0)));
  return {
    labels: entries.map((e) => e[0]),
    values: entries.map((e) => e[1].reduce((a, b) => a + b, 0) / e[1].length),
  };
}

function lastByDay(rows, valFn) {
  const map = new Map();
  [...rows].sort((a, b) => (parseAnyDate(gFec(a)) || 0) - (parseAnyDate(gFec(b)) || 0))
    .forEach((r) => { const f = gFec(r); const v = valFn(r); if (f && v !== null) map.set(f, v); });
  return { labels: [...map.keys()], values: [...map.values()] };
}

/** Regresión isótona NO creciente (algoritmo Pool Adjacent Violators): el mejor ajuste
 *  por mínimos cuadrados que nunca sube. Cada bloque promedia los puntos que violarían
 *  la monotonía; la media de los bloques es no creciente de izquierda a derecha. */
export function isotonicDecreasing(vals) {
  const blocks = []; // { sum, cnt } · media = sum/cnt
  for (const v of vals) {
    let b = { sum: v, cnt: 1 };
    while (blocks.length && blocks[blocks.length - 1].sum / blocks[blocks.length - 1].cnt < b.sum / b.cnt) {
      const p = blocks.pop();
      b = { sum: p.sum + b.sum, cnt: p.cnt + b.cnt };
    }
    blocks.push(b);
  }
  const out = [];
  blocks.forEach((b) => { const m = b.sum / b.cnt; for (let i = 0; i < b.cnt; i++) out.push(m); });
  return out;
}
/** Envolvente monótona decreciente conservando la posición de los huecos: la Población
 *  es una estimación manual con picos; como la mortalidad no se revierte, la tendencia
 *  real solo puede descender desde lo sembrado hasta el último registro.
 *  `cap` (opcional) ancla la serie: ningún valor supera el tope ANTES de la isótona, así
 *  la curva nunca arranca por encima de lo sembrado aunque haya un pico temprano. */
export function monotoneDown(values, cap) {
  const idx = [], vals = [];
  values.forEach((v, i) => { if (v !== null && v !== undefined && !isNaN(v)) { idx.push(i); vals.push(cap != null ? Math.min(v, cap) : v); } });
  const out = values.slice();
  // Con menos de dos puntos no hay monotonía que imponer, pero el TOPE sí sigue valiendo:
  // antes se devolvían los valores crudos y un tanque con una sola lectura podía dibujarse
  // por encima de lo sembrado, que es justo lo que `cap` existe para impedir.
  if (vals.length < 2) { idx.forEach((i, k) => { out[i] = vals[k]; }); return out; }
  const fit = isotonicDecreasing(vals);
  idx.forEach((i, k) => { out[i] = fit[k]; });
  return out;
}

// Estado del modo "Normalizar" (envolvente monótona) de Población/Supervivencia. Solo
// se reinicia al cambiar de tanque (no en cada render): así un auto-refresco de refresh.js
// del MISMO tanque conserva el toggle en vez de apagarlo en silencio.
let _svNorm = false;
let _svNormTank = null;

export function renderTank(ctx, mod, tq) {
  const _tkey = mod + '·' + tq;
  if (_svNormTank !== _tkey) { _svNorm = false; _svNormTank = _tkey; } // nuevo tanque → crudo
  const corrida = ctx.vState.corrida || null;
  const col = colorFor(ctx.allMods.indexOf(mod));
  const s = tankStats(ctx, mod, tq, corrida);

  // Filas que pertenecen A ESTE TANQUE. `tankStats` incluye a propósito en `lRows` las filas
  // de Larvicultura SIN tanque asignado (registros a nivel de MÓDULO), porque sus variables
  // de calidad —% Actividad, Estrés, Espuma…— son del módulo entero y sirven de referencia
  // para el tanque. Pero hay dos magnitudes que NO admiten esa lectura:
  //   · POBLACIÓN — `survival()` sí filtra por tanque, así que el KPI «Pob. actual» excluía
  //     esas filas mientras el gráfico de Población las incluía: el último punto de la curva
  //     podía ser una población de módulo y contradecir al KPI de arriba en la misma pantalla.
  //   · OBSERVACIONES — una anotación sin tanque se listaba como historial de CADA tanque del
  //     módulo, así que el mismo texto aparecía repetido en todos y el recuento del botón
  //     atribuía a un tanque observaciones que no eran suyas.
  // Ambas son hechos POR TANQUE y se acotan aquí. El diagnóstico por parámetros y el color
  // de agua siguen leyendo `s.lRows` a propósito (ahí el dato de módulo sí representa).
  // A24 (2026-11-07, usuario: «Sí, los tres») · el ICL ya NO: con las filas de módulo, el ICL del tanque no era el que
  // usan el módulo (su comparativa de tanques, module.js) y OM vs Tex, que lo calculan sobre las filas del tanque; con
  // los mismos datos daba otra cifra. Ahora, las del tanque (`ownRows`), como allí.
  const ownRows = s.lRows.filter((r) => getField(r, F.tanque) === tq);

  // Color del agua del tanque (último valor con dato), con su día: el semáforo de Agua sólo juzga el del último (punto 12).
  const colorInfo = (() => {
    const rs = [...s.lRows].sort((a, b) => (parseAnyDate(gFec(a)) || 0) - (parseAnyDate(gFec(b)) || 0));
    for (let i = rs.length - 1; i >= 0; i--) { const c = gColor(rs[i]); if (c) return { ...tankColorInfo(c), fecha: gFec(rs[i]) }; }
    return null;
  })();

  // Diagnóstico por parámetros (se adapta al estadío del tanque)
  const stageClass = /^PL/i.test(s.estadio || '') ? 'postl' : 'larv';
  // Filas de TODO el módulo (misma corrida) → overlay "promedio del módulo" en fullscreen (TQ1).
  const modRows = ctx.larvWin.filter((r) => getField(r, F.modulo) === mod && (!corrida || getField(r, F.corrida) === corrida));
  const param = buildParamSection(s.lRows, stageClass, modRows, colorInfo);

  // ICL diario (índice compuesto) + banda de referencia según estadío
  const icl = iclSeries(ownRows);   // A24 · las filas del tanque (ver arriba)
  const iclBand = ICL_BANDS[stageClass] || ICL_BANDS.larv;
  let lastIcl = null;
  for (let i = icl.values.length - 1; i >= 0; i--) { if (icl.values[i] !== null && icl.values[i] !== undefined) { lastIcl = icl.values[i]; break; } }
  const fmtIcl = (v) => (v === null || v === undefined) ? '—' : String(Math.round(v));

  // Observaciones registradas para este tanque (col. "Observaciones" de Larvicultura),
  // más recientes primero. Respeta el filtro de corrida vigente (s.lRows ya viene filtrado).
  const OBS_KEYS = ['Observaciones', 'observaciones', 'Observación', 'observación'];
  const obsRows = [...ownRows]
    .filter((r) => getField(r, OBS_KEYS))
    .sort((a, b) => (parseAnyDate(gFec(b)) || 0) - (parseAnyDate(gFec(a)) || 0));

  let html = breadcrumb(col.accent, [
    { label: '← Módulos', nav: 'modules' },
    { label: mod, nav: 'module', mod },
    { label: tq },
  ]);

  html += `<div class="sv-banner" style="background:${col.bg}">
    <div class="sv-card-orb"></div>
    <div class="sv-card-tag">VISUALIZACIÓN DEL TANQUE</div>
    <div class="sv-banner-name">${esc(mod)} — ${esc(tq)}</div>
    <div class="sv-card-sub">🦐 ${esc(s.estadio || '—')}${s.lotes.length ? ' · 📦 ' + esc(s.lotes.join(', ')) : ''}</div>
    <div class="sv-kpi-grid sv-kpi-wide">
      ${kpiGlass('📈', 'Supervivencia', fmt1(s.sv, '%'))}
      ${kpiGlass('💧', 'OD', fmt2(s.od, ' mg/L'), 'data-tankmetric="od" role="button" tabindex="0" title="Ver OD por hora (12 tomas del día)"')}
      ${kpiGlass('🌡️', 'Temperatura', fmt1(s.tmp, '°C'), 'data-tankmetric="tmp" role="button" tabindex="0" title="Ver Temperatura por hora (12 tomas del día)"')}
      ${kpiGlass('🧂', 'Salinidad', fmt1(s.sal, ' ppt'))}
      ${kpiGlass('👥', 'Pob. actual', fmtPop(s.pop))}
      ${kpiGlass('👥', 'Pob. inicial', fmtPop(s.popFirst))}
      ${/* El tooltip declara la ESCALA a propósito: la vista Larvicultura muestra otro
            índice, su «ICL-Q», que también se llama Índice de Calidad Larvaria pero se
            calcula distinto (100 − promedio ponderado, 0–100) y para el mismo tanque y día
            da otra cifra —medido: 94,85 allí frente a 262 aquí—. Sin la aclaración, los dos
            números parecen comparables. La fórmula completa y las bandas están en el modal
            que abre este KPI. */''}
      ${kpiGlass('🧪', 'ICL', fmtIcl(lastIcl), 'data-iclopen role="button" tabindex="0" title="Ver ICL diario. Índice COMPUESTO del Supervisor: suma de variables favorables menos desfavorables, en escala propia (óptimo ≥ 238 en larva, ≥ 243 en post-larva). NO es el ICL-Q 0–100 de la vista Larvicultura, que se calcula de otra forma."')}
      ${colorInfo ? `<div class="sv-kpi-glass sv-color-kpi" title="${esc(colorInfo.message)}">
        <div class="sv-kpi-label">🎨 Color de agua</div>
        <div class="sv-kpi-value"><span class="sv-color-swatch" style="background:${colorInfo.hex}"></span>${esc(colorInfo.name)}</div>
        <div class="sv-color-msg ${colorInfo.level === 'warn' ? 'is-warn' : 'is-ok'}">${esc(colorInfo.message)}</div>
      </div>` : ''}
    </div>
  </div>`;

  const semaforos = [
    ['Supervivencia', svLevel(s.sv)], ['Oxígeno', odLevel(s.od)], ['Temperatura', tmpLevel(s.tmp)],
  ];
  html += `<div class="sv-semrow">${semaforos.map(([l, lvl]) =>
    `<span class="sv-legend-item"><span class="sv-dot" style="background:${levelColor(lvl)}"></span>${l}: <b>${levelLabel(lvl)}</b></span>`).join('')}</div>`;

  // Aviso de tanque agrupado: su población/SV quedan en 0 (sus animales se unieron a
  // otro tanque), pero su siembra inicial sigue contando en los totales del módulo.
  if (s.grouped) {
    html += `<div class="sv-grouped-note">🔗 <b>Tanque agrupado</b> — se registró población y supervivencia en 0 (sus animales se agruparon con otro tanque). Su siembra inicial sigue contando en los totales del módulo.</div>`;
  } else if (s.discarded) {
    html += `<div class="sv-discarded-note">🗑️ <b>Tanque descartado</b> — se registró población y supervivencia en 0 porque la producción se perdió, no por un problema sanitario en curso. Queda fuera del recuento de alertas y del despacho; su siembra inicial sigue contando en los totales del módulo.</div>`;
  }

  // TQ4 · Botón de alertas del día (abre modal con parámetros fuera de rango)
  const alerts = paramAlerts(s.lRows, stageClass);
  html += `<div class="sv-actions" style="margin:0 0 14px">
    <button class="sv-action-btn sv-alert-btn ${alerts.length ? 'has-alerts' : 'no-alerts'}" data-alerts-open>⚠️ Alertas del último día${alerts.length ? ` (${alerts.length})` : ' · 0'}</button>
    <button class="sv-action-btn" data-obshist-open>📜 Historial${obsRows.length ? ` (${obsRows.length})` : ''}</button>
    <button class="sv-action-btn" data-morphmap-open>🔬 Mapa morfológico</button>
    <button class="sv-action-btn" data-forecast-open>🔮 Pronóstico SV/Pob</button>
    <button class="sv-action-btn" data-nav="larvia" data-mod="${esc(mod)}" data-tank="${esc(tq)}">🔬 Análisis Biométrico LARVIA</button>
  </div>`;

  const chartCard = (key, title, canvasId, note, norm) => `<div class="card">
      <div class="sv-chart-cardhead">
        <div class="sv-chart-title" style="margin:0">${title}</div>
        <div class="sv-chart-actions">
          ${/* `data-svnorm` va SIN valor a propósito: el toggle es ÚNICO para Población y
                Supervivencia (comparten `_svNorm`) y el manejador enciende los dos botones a
                la vez. Llevaba la clave del gráfico, que nadie leía: prometía una
                granularidad por gráfico que no existe. */''}
          ${norm ? `<button class="lv-fs-btn sv-norm-btn${_svNorm ? ' is-active' : ''}" data-svnorm aria-pressed="${_svNorm}" title="Normalizar: tendencia descendente sin picos (afecta a Población y Supervivencia)" aria-label="Normalizar ${esc(title)}">📉 Normalizar</button>` : ''}
          <button class="lv-fs-btn" data-svfs="${key}" title="Ampliar gráfico" aria-label="Ampliar ${esc(title)}">⛶</button>
        </div>
      </div>
      <div class="sv-chart-host"><canvas id="${canvasId}"></canvas></div>
      ${note ? `<div class="sv-chart-note">${note}</div>` : ''}
    </div>`;
  html += `<div class="sv-chart-grid">
    ${chartCard('env', '💧🌡️ Oxígeno y Temperatura', 'svTankEnv')}
    ${chartCard('pop', '👥 Población', 'svTankPop', 'ℹ️ La población es una <b>estimación manual</b> (extrapolación), por lo que pueden aparecer días con picos o saltos bruscos entre registros. Usa <b>📉 Normalizar</b> para ver la tendencia descendente sin picos.', true)}
  </div>`;
  html += `<div class="sv-chart-grid">
    ${chartCard('sv', '📈 Supervivencia', 'svTankSv', '', true)}
    ${chartCard('sal', '🧂 Salinidad', 'svTankSal')}
  </div>`;

  // ── Diagnóstico por parámetros (debajo de OD/Temp, Población, Superv. y Salinidad) ──
  html += param.html;

  // Fechas con tomas horarias (para el modal OD/Temperatura por hora)
  const hourlyDates = [...new Set(s.tRows.map(gFec).filter(Boolean))]
    .sort((a, b) => (parseAnyDate(a) || 0) - (parseAnyDate(b) || 0));
  const dateOpts = hourlyDates.map((f, i) => `<option value="${esc(f)}"${i === hourlyDates.length - 1 ? ' selected' : ''}>${esc(f)}</option>`).join('');
  html += `<div class="sv-modal" id="svTankModal" data-tankmodal>
    <div class="sv-modal-card">
      <div class="sv-modal-head">
        <span class="sv-modal-title" id="svTankModalTitle">💧 OD por hora</span>
        <button class="sv-modal-x" data-tankmodal-close aria-label="Cerrar">✕</button>
      </div>
      <div class="sv-modal-body">
        <div class="sv-modal-controls">
          <label class="sv-modal-datelbl">📅 Fecha
            <select id="svTankModalDate" class="sv-modal-select">${dateOpts || '<option>—</option>'}</select>
          </label>
          <span class="sv-modal-ref" id="svTankModalRef"></span>
        </div>
        <div class="sv-modal-kpis" id="svTankModalKpis"></div>
        <div class="sv-chart-host" style="height:330px">${hourlyDates.length ? '<canvas id="svTankHourly"></canvas>' : '<div class="empty-state">Sin tomas horarias registradas para este tanque.</div>'}</div>
        <div class="sv-modal-note">Eje X: 12 tomas cada 2 h (2 AM → 12 AM). Franja verde = rango de referencia.</div>
      </div>
    </div>
  </div>`;

  // Modal ICL diario
  html += `<div class="sv-modal" id="svIclModal" data-iclmodal>
    <div class="sv-modal-card lv-fs-card">
      <div class="sv-modal-head">
        <span class="sv-modal-title">🧪 ICL · Índice de Calidad Larvaria (diario)</span>
        <button class="sv-modal-x" data-iclclose aria-label="Cerrar">✕</button>
      </div>
      <div class="sv-modal-body">
        <div class="sv-modal-kpis" id="svIclMeta"></div>
        <div class="lv-fs-chart">${icl.values.some((v) => v !== null) ? '<canvas id="svIclCanvas"></canvas>' : '<div class="empty-state">Sin datos suficientes para calcular el ICL.</div>'}</div>
        <div class="sv-modal-note">ICL = (SV + %Actividad + Int.Lleno + Lípidos) − (Vacío + Semilleno + Deformidad + Estrés × 10 + Retraso + Necrosis + Hongos + No Viables + Opacidad + Flácidez + Canibalismo + Parásitos). El Estrés se anota de 0 a 10 y los demás en %: por eso se multiplica por 10. El tooltip muestra las variables que más restan ese día.</div>
      </div>
    </div>
  </div>`;

  // Modal Historial de observaciones del tanque
  // Se construye al ABRIR el modal, no en el render: es una lista completa (una tarjeta
  // por observación de toda la corrida) que la mayoría de visitas al tanque nunca llega
  // a mirar. El botón ya muestra el recuento sin necesidad del marcado.
  // El estadío de cada tarjeta es el de SU PROPIA fila, no el del tanque hoy: antes se
  // anteponía `s.estadio` (el más reciente del tanque) y toda la bitácora salía rotulada
  // con el estadío actual, de modo que una observación de mayo tomada en Z3 aparecía como
  // «PL8». Si la fila no trae estadío, no se inventa: se deja en blanco.
  const obsListHTML = () => obsRows.length
    ? `<div class="sv-hist-count">${obsRows.length} observación(es)</div>` + obsRows.map((r) => `
        <div class="sv-hist-item">
          <span class="sv-hist-date">${esc(gFec(r) || '—')}</span>
          <div class="sv-hist-meta">${esc(gStage(r) || '')}${getField(r, F.corrida) ? ' · C' + esc(getField(r, F.corrida)) : ''}</div>
          <p class="sv-hist-text">${esc(getField(r, OBS_KEYS))}</p>
        </div>`).join('')
    : '<div class="empty-state">Sin observaciones registradas para este tanque.</div>';
  html += `<div class="sv-modal" id="svObsModal" data-obsmodal>
    <div class="sv-modal-card">
      <div class="sv-modal-head">
        <span class="sv-modal-title">📜 Historial de observaciones — ${esc(mod)} · ${esc(tq)}</span>
        <button class="sv-modal-x" data-obshist-close aria-label="Cerrar">✕</button>
      </div>
      <div class="sv-modal-body"><div class="sv-hist-list" data-obshist-body></div></div>
    </div>
  </div>`;

  // Modal de alertas del día (TQ4)
  const alertListHTML = alerts.length
    ? `<div class="sv-alert-summary">${alerts.length} parámetro(s) fuera de rango el último día con registro.</div>`
      + alerts.map((a) => `<div class="sv-alert-item sev-${a.sev}">
          <span class="sv-alert-sev">${a.sev === 'alta' ? '🔴 Alta' : '🟠 Media'}</span>
          <div class="sv-alert-body">
            <div class="sv-alert-name">${esc(a.label)} <b>${esc(a.fmt)}</b> <span class="sv-alert-obj">objetivo ${esc(a.obj)}</span></div>
            <div class="sv-alert-hint">${esc(a.hint)}</div>
          </div>
        </div>`).join('')
    : '<div class="sv-alert-ok">✅ Sin alertas — todos los parámetros con umbral del último día están en rango.</div>';
  html += `<div class="sv-modal" id="svAlertModal" data-alertmodal>
    <div class="sv-modal-card">
      <div class="sv-modal-head">
        <span class="sv-modal-title">⚠️ Alertas del último día — ${esc(mod)} · ${esc(tq)}</span>
        <button class="sv-modal-x" data-alerts-close aria-label="Cerrar">✕</button>
      </div>
      <div class="sv-modal-body"><div class="sv-alert-list">${alertListHTML}</div></div>
    </div>
  </div>`;

  // Modal de ampliación (fullscreen) reutilizable para los 4 gráficos del tanque.
  html += `<div class="sv-modal" id="svChartFsModal" data-chartfs-overlay>
    <div class="sv-modal-card lv-fs-card">
      <div class="sv-modal-head">
        <span class="sv-modal-title" id="svChartFsTitle">Gráfico</span>
        <button class="sv-modal-x" data-svfs-close aria-label="Cerrar">✕</button>
      </div>
      <div class="sv-modal-body"><div class="lv-fs-chart"><canvas id="svChartFsCanvas"></canvas></div></div>
    </div>
  </div>`;

  // ── Modal: Mapa morfológico (heatmap de parámetros por día, con rango de fechas) ──
  const heatMap = morphHeatmap(s.lRows, stageClass);
  const heatOpts = (sel) => heatMap.days.map((d, i) => `<option value="${i}"${i === sel ? ' selected' : ''}>${esc(d)}</option>`).join('');
  html += `<div class="sv-modal" id="svMorphModal" data-morphmodal>
    <div class="sv-modal-card sv-modal-wide">
      <div class="sv-modal-head">
        <span class="sv-modal-title">🔬 Mapa morfológico — ${esc(mod)} · ${esc(tq)}</span>
        <button class="sv-modal-x" data-morphmodal-close aria-label="Cerrar">✕</button>
      </div>
      <div class="sv-modal-body">
        <div class="sv-modal-controls">
          <label class="sv-modal-datelbl">📅 Desde
            <select id="svMorphFrom" class="sv-modal-select">${heatOpts(0)}</select>
          </label>
          <label class="sv-modal-datelbl">Hasta
            <select id="svMorphTo" class="sv-modal-select">${heatOpts(Math.max(0, heatMap.days.length - 1))}</select>
          </label>
        </div>
        <div class="sv-morph-wrap" id="svMorphTable"></div>
        <div class="sv-modal-note">Cada celda = valor medio del día. 🟩 en rango · 🟥 fuera de rango · gris = sin umbral / sin dato. Filtra por rango de fechas.</div>
      </div>
    </div>
  </div>`;

  // ── Modal: Pronóstico (regresión lineal) de Supervivencia y Población a 7 días ──
  html += `<div class="sv-modal" id="svForecastModal" data-forecastmodal>
    <div class="sv-modal-card sv-modal-wide">
      <div class="sv-modal-head">
        <span class="sv-modal-title">🔮 Pronóstico SV / Población (7 días) — ${esc(mod)} · ${esc(tq)}</span>
        <button class="sv-modal-x" data-forecast-close aria-label="Cerrar">✕</button>
      </div>
      <div class="sv-modal-body">
        <div class="sv-modal-kpis" id="svForecastKpis"></div>
        <div class="sv-chart-host" style="height:300px"><canvas id="svForecastChart"></canvas></div>
        <div class="sv-modal-note">Proyección por <b>regresión lineal</b> sobre la tendencia diaria. Línea punteada = estimación a 7 días; es referencial y supone que la tendencia se mantiene.</div>
      </div>
    </div>
  </div>`;

  const after = (root) => {
    try { param.draw(root); } catch (e) { console.error('[tank] param', e); }
    const od = dailySeries(s.tRows, gOD);
    const tmp = dailySeries(s.tRows, gTmp);
    const pop = lastByDay(ownRows, gPop);
    // Supervivencia diaria consistente con el KPI y la definición del sistema:
    // población del día / población inicial × 100 (en vez de la columna cruda
    // "Supervivencia", que podía estar dispersa y dejar el gráfico vacío).
    // Sin supervivencia en el KPI (sólo el conteo de siembra, A22) tampoco la hay aquí: la gráfica decía 100 % junto a
    // un «—». Desde el 2.º conteo la línea arranca en el 100 % de la siembra (2026-12-28, usuario).
    const sv = {
      labels: pop.labels,
      values: s.sv !== null
        ? pop.values.map((p) => Math.min((p / s.popFirst) * 100, 100))
        : pop.values.map(() => null),
    };
    const sal = dailySeries([...s.tRows, ...s.lRows], gSal);
    // Estadío por fecha (para los tooltips de Población/Supervivencia/Salinidad): última
    // lectura no vacía del día en las filas de larvicultura del tanque. El tooltip lo
    // muestra debajo de la fecha (afterTitle) y antes del valor.
    const stageByDate = new Map();
    [...s.lRows].sort((a, b) => (parseAnyDate(gFec(a)) || 0) - (parseAnyDate(gFec(b)) || 0))
      .forEach((r) => { const f = gFec(r); const st = gStage(r); if (f && st) stageByDate.set(f, st); });
    const stageTip = (items) => { const st = items && items[0] ? stageByDate.get(items[0].label) : null; return st ? 'Estadío: ' + st : ''; };
    // Banda objetivo de Supervivencia: zona verde ≥ SV_TARGET + línea de umbral (TQ3).
    const svBandPlugin = {
      id: 'svSvBand',
      beforeDatasetsDraw(chart) {
        const y = chart.scales.y, ca = chart.chartArea; if (!y || !ca) return;
        const py = y.getPixelForValue(SV_TARGET); if (isNaN(py)) return;
        const cx = chart.ctx; cx.save();
        cx.fillStyle = 'rgba(46,125,50,.10)';
        cx.fillRect(ca.left, ca.top, ca.right - ca.left, Math.max(0, py - ca.top));
        cx.strokeStyle = 'rgba(46,125,50,.6)'; cx.lineWidth = 1; cx.setLineDash([4, 3]);
        cx.beginPath(); cx.moveTo(ca.left, py); cx.lineTo(ca.right, py); cx.stroke();
        cx.restore();
      },
    };

    // Builders (config fresca cada vez → válida tanto en la grilla como en fullscreen).
    const cfgs = {
      env: () => {
        // Eje UNIFICADO por fecha: OD y Temp pueden tener días distintos (un día con
        // OD pero sin Temp, o viceversa). Mapear por fecha —no por posición— evita que
        // la Temperatura se pinte contra la fecha equivocada cuando las coberturas difieren.
        const odMap = new Map(od.labels.map((l, i) => [l, od.values[i]]));
        const tmpMap = new Map(tmp.labels.map((l, i) => [l, tmp.values[i]]));
        const labels = [...new Set([...od.labels, ...tmp.labels])]
          .sort((a, b) => (parseAnyDate(a) || 0) - (parseAnyDate(b) || 0));
        return {
          type: 'line',
          data: { labels, datasets: [
            { label: 'OD (mg/L)', data: labels.map((l) => (odMap.has(l) ? odMap.get(l) : null)), borderColor: '#1E88E5', backgroundColor: 'rgba(30,136,229,.1)', tension: .3, yAxisID: 'y', fill: true, pointRadius: 2, spanGaps: true },
            { label: 'T° (°C)', data: labels.map((l) => (tmpMap.has(l) ? tmpMap.get(l) : null)), borderColor: '#F4511E', backgroundColor: 'rgba(244,81,30,.08)', tension: .3, yAxisID: 'y1', pointRadius: 2, spanGaps: true },
          ] },
          options: { responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
            scales: { y: { position: 'left', title: { display: true, text: 'OD' } }, y1: { position: 'right', title: { display: true, text: 'T°' }, grid: { drawOnChartArea: false } }, x: { ticks: { maxRotation: 45, autoSkip: true, maxTicksLimit: 8 } } },
            plugins: { legend: { labels: { boxWidth: 12 } } } },
        };
      },
      pop: () => {
        const data = _svNorm ? monotoneDown(pop.values, (s.popFirst && s.popFirst > 0) ? s.popFirst : null) : pop.values;
        const fmtInt = (v) => Number(Math.round(v)).toLocaleString('es-EC');
        return {
          type: 'line',
          data: { labels: pop.labels, datasets: [{ label: _svNorm ? 'Población (normalizada)' : 'Población', data, borderColor: '#3949AB', backgroundColor: 'rgba(57,73,171,.12)', tension: _svNorm ? .2 : .3, fill: true, pointRadius: 2 }] },
          options: { responsive: true, maintainAspectRatio: false, scales: { y: { ticks: { callback: (v) => Number(v).toLocaleString('es-EC') } }, x: { ticks: { maxRotation: 45, autoSkip: true, maxTicksLimit: 8 } } },
            plugins: { legend: { display: false }, tooltip: { callbacks: { afterTitle: stageTip, afterLabel: (c) => (_svNorm && pop.values[c.dataIndex] != null ? 'registro: ' + fmtInt(pop.values[c.dataIndex]) : '') } } } },
        };
      },
      sv: () => {
        const data = _svNorm ? monotoneDown(sv.values, 100) : sv.values;
        const raw1 = (v) => (v == null ? '' : (Math.round(v * 10) / 10) + '%');
        return {
          type: 'line',
          data: { labels: sv.labels, datasets: [{ label: _svNorm ? 'Supervivencia normalizada (%)' : 'Supervivencia (%)', data, borderColor: '#2E7D32', backgroundColor: 'rgba(46,125,50,.12)', tension: _svNorm ? .2 : .3, fill: true, pointRadius: 2 }] },
          options: { responsive: true, maintainAspectRatio: false, scales: { y: { suggestedMin: 50, suggestedMax: 100, ticks: { callback: (v) => v + '%' } }, x: { ticks: { maxRotation: 45, autoSkip: true, maxTicksLimit: 8 } } },
            plugins: { legend: { display: false }, tooltip: { callbacks: { afterTitle: stageTip, afterLabel: (c) => (c.parsed.y == null ? '' : (c.parsed.y >= SV_TARGET ? `✓ ≥ ${SV_TARGET}% objetivo` : `! < ${SV_TARGET}% objetivo`) + (_svNorm && sv.values[c.dataIndex] != null ? ' · registro: ' + raw1(sv.values[c.dataIndex]) : '')) } } } },
          plugins: [svBandPlugin],
        };
      },
      sal: () => ({
        type: 'line',
        data: { labels: sal.labels, datasets: [{ label: 'Salinidad (ppt)', data: sal.values, borderColor: '#00838F', backgroundColor: 'rgba(0,131,143,.12)', tension: .3, fill: true, pointRadius: 2 }] },
        options: { responsive: true, maintainAspectRatio: false, scales: { y: { ticks: { callback: (v) => v + ' ppt' } }, x: { ticks: { maxRotation: 45, autoSkip: true, maxTicksLimit: 8 } } }, plugins: { legend: { display: false }, tooltip: { callbacks: { afterTitle: stageTip } } } },
      }),
    };
    const cfgTitle = { env: '💧🌡️ Oxígeno y Temperatura', pop: '👥 Población', sv: '📈 Supervivencia', sal: '🧂 Salinidad' };
    makeChart('svTankEnv', cfgs.env());
    makeChart('svTankPop', cfgs.pop());
    makeChart('svTankSv', cfgs.sv());
    makeChart('svTankSal', cfgs.sal());

    // Fullscreen de los 4 gráficos
    let fsKey = null;
    const fsOverlay = root.querySelector('#svChartFsModal');
    if (fsOverlay) {
      const titleEl = fsOverlay.querySelector('#svChartFsTitle');
      bindModal(root, fsOverlay, {
        openSel: '[data-svfs]', closeSel: '[data-svfs-close]',
        onOpen: (b) => { const key = b.dataset.svfs; if (!cfgs[key]) return; fsKey = key; if (titleEl) titleEl.textContent = cfgTitle[key]; requestAnimationFrame(() => makeChart('svChartFsCanvas', cfgs[key]())); },
        // Los modales de esta vista redibujan SIEMPRE al abrir, así que destruir aquí no
        // deja el canvas vacío y evita que la instancia siga viva en el registro de
        // Chart.js hasta el siguiente destroyAllCharts del router.
        onClose: () => destroyChart('svChartFsCanvas'),
      });
    }

    // Modo "Normalizar" (envolvente monótona) de Población y Supervivencia. El botón vive
    // en ambas tarjetas y comparte estado: al alternarlo se redibujan las dos series (y el
    // fullscreen si muestra una de ellas).
    root.querySelectorAll('[data-svnorm]').forEach((b) => b.addEventListener('click', () => {
      _svNorm = !_svNorm;
      root.querySelectorAll('[data-svnorm]').forEach((x) => { x.classList.toggle('is-active', _svNorm); x.setAttribute('aria-pressed', String(_svNorm)); });
      makeChart('svTankPop', cfgs.pop());
      makeChart('svTankSv', cfgs.sv());
      if (fsOverlay && fsOverlay.classList.contains('sv-open') && (fsKey === 'pop' || fsKey === 'sv')) makeChart('svChartFsCanvas', cfgs[fsKey]());
    }));

    // ── Modal: ICL diario ──
    const iclOverlay = root.querySelector('#svIclModal');
    if (iclOverlay && icl.values.some((v) => v !== null)) {
      const metaEl = root.querySelector('#svIclMeta');
      const drawIcl = () => {
        const present = icl.values.filter((v) => v !== null && v !== undefined);
        const avg = mean(present);
        const r1 = (v) => (v === null || v === undefined ? '—' : String(Math.round(v)));
        if (metaEl) metaEl.innerHTML = `<span class="sv-modal-kpi"><b>${r1(lastIcl)}</b>actual</span>`
          + `<span class="sv-modal-kpi"><b>${r1(avg)}</b>prom.</span>`
          + `<span class="sv-modal-kpi"><b>${present.length ? r1(Math.min(...present)) : '—'}</b>mín.</span>`
          + `<span class="sv-modal-kpi"><b>${present.length ? r1(Math.max(...present)) : '—'}</b>máx.</span>`
          + `<span class="sv-modal-kpi">Óptimo ≥ ${iclBand.opt} · Crítico < ${iclBand.att} <span style="color:var(--c-text-muted)">(${stageClass === 'postl' ? 'Post-Larva' : 'Larva'})</span></span>`;
        // Rango Y incluyendo los umbrales para que la franja sea visible
        const lo = Math.min(...(present.length ? present : [iclBand.att]), iclBand.att);
        const hi = Math.max(...(present.length ? present : [iclBand.opt]), iclBand.opt);
        const pad = Math.max((hi - lo) * 0.12, 8);
        const yMin = lo - pad, yMax = hi + pad;
        const bandPlugin = {
          id: 'svIclBand',
          beforeDatasetsDraw(chart) {
            const y = chart.scales.y, ca = chart.chartArea; if (!y || !ca) return;
            const ctx = chart.ctx; ctx.save();
            const w = ca.right - ca.left;
            const pOpt = y.getPixelForValue(iclBand.opt), pAtt = y.getPixelForValue(iclBand.att);
            ctx.fillStyle = 'rgba(30,200,106,.10)'; ctx.fillRect(ca.left, ca.top, w, Math.max(0, pOpt - ca.top));
            ctx.fillStyle = 'rgba(245,185,66,.12)'; ctx.fillRect(ca.left, pOpt, w, Math.max(0, pAtt - pOpt));
            ctx.fillStyle = 'rgba(232,48,62,.10)'; ctx.fillRect(ca.left, pAtt, w, Math.max(0, ca.bottom - pAtt));
            ctx.strokeStyle = 'rgba(120,144,156,.7)'; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
            [iclBand.opt, iclBand.att].forEach((v) => { const p = y.getPixelForValue(v); ctx.beginPath(); ctx.moveTo(ca.left, p); ctx.lineTo(ca.right, p); ctx.stroke(); });
            ctx.restore();
          },
        };
        makeChart('svIclCanvas', {
          type: 'line',
          data: { labels: icl.days, datasets: [{ label: 'ICL', data: icl.values, borderColor: '#00695C', backgroundColor: 'rgba(0,105,92,.12)', tension: .3, fill: true, pointRadius: 4, pointHoverRadius: 6, spanGaps: true, borderWidth: 2.5 }] },
          options: {
            responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
            scales: { x: { ticks: { maxRotation: 45, autoSkip: true, maxTicksLimit: 12 }, grid: { display: false } }, y: { min: yMin, max: yMax, title: { display: true, text: 'ICL' } } },
            plugins: {
              legend: { display: false },
              tooltip: {
                callbacks: {
                  title: (it) => icl.days[it[0].dataIndex],
                  afterTitle: (it) => { const st = icl.stages[it[0].dataIndex]; return st ? 'Estadío: ' + st : ''; },
                  label: (c) => 'ICL: ' + (c.parsed.y === null ? '—' : Math.round(c.parsed.y)),
                  afterBody: (it) => {
                    const neg = icl.negByDay[it[0].dataIndex] || [];
                    if (!neg.length) return '';
                    return ['', 'Variables que más restan:'].concat(neg.slice(0, 4).map((n) => `  ▼ ${n.label}: ${n.val.toFixed(1)}`));
                  },
                },
              },
            },
          },
          plugins: [bandPlugin],
        });
      };
      bindModal(root, iclOverlay, {
        openSel: '[data-iclopen]', closeSel: '[data-iclclose]', keyboard: true,
        onOpen: () => requestAnimationFrame(drawIcl),
        onClose: () => destroyChart('svIclCanvas'),
      });
    }

    // ── Modal: Historial de observaciones del tanque ──
    bindModal(root, root.querySelector('#svObsModal'), {
      openSel: '[data-obshist-open]', closeSel: '[data-obshist-close]',
      // Relleno diferido y una sola vez: `bindModal` ejecuta `onOpen` ANTES de colocar el
      // foco, así que los enlaces de la lista ya existen cuando se calcula la trampa de Tab.
      onOpen: () => {
        const body = root.querySelector('[data-obshist-body]');
        if (body && !body.dataset.filled) { body.innerHTML = obsListHTML(); body.dataset.filled = '1'; }
      },
    });

    // ── Modal: Alertas del día (TQ4) ──
    bindModal(root, root.querySelector('#svAlertModal'), {
      openSel: '[data-alerts-open]', closeSel: '[data-alerts-close]',
    });

    // ── Modal: OD / Temperatura por hora (12 tomas del día) ──
    const overlay = root.querySelector('#svTankModal');
    if (overlay) {
      let curMetric = 'od';
      let curDate = hourlyDates.length ? hourlyDates[hourlyDates.length - 1] : null;
      const titleEl = root.querySelector('#svTankModalTitle');
      const refEl = root.querySelector('#svTankModalRef');
      const kpisEl = root.querySelector('#svTankModalKpis');
      const dateSel = root.querySelector('#svTankModalDate');

      const hourSeries = (cfg, date) => STD_HRS.map((std) => {
        const vals = s.tRows.filter((r) => gFec(r) === date && normHr(gHora(r)) === std).map(cfg.get).filter((v) => v !== null);
        return vals.length ? +(vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2) : null;
      });

      const drawHourly = () => {
        const cfg = TANK_METRICS[curMetric];
        const data = hourSeries(cfg, curDate);
        const present = data.filter((v) => v !== null);
        kpisEl.innerHTML = present.length
          ? [['Prom.', present.reduce((a, b) => a + b, 0) / present.length], ['Mín.', Math.min(...present)], ['Máx.', Math.max(...present)], ['Tomas', present.length]]
              .map(([l, v], i) => `<span class="sv-modal-kpi"><b>${i === 3 ? v : (+v).toFixed(2) + cfg.unit}</b><span>${l}</span></span>`).join('')
          : '<span class="sv-modal-kpi muted">Sin tomas registradas este día</span>';
        const band = cfg.band;
        const bandPlugin = {
          id: 'svRefBand',
          beforeDatasetsDraw(chart) {
            const y = chart.scales.y, ca = chart.chartArea; if (!y || !ca) return;
            const top = y.getPixelForValue(Math.max(...band)), bot = y.getPixelForValue(Math.min(...band));
            const ctx = chart.ctx; ctx.save();
            ctx.fillStyle = 'rgba(56,142,60,.13)'; ctx.fillRect(ca.left, Math.min(top, bot), ca.right - ca.left, Math.abs(bot - top));
            ctx.strokeStyle = 'rgba(56,142,60,.5)'; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
            ctx.beginPath(); ctx.moveTo(ca.left, top); ctx.lineTo(ca.right, top); ctx.moveTo(ca.left, bot); ctx.lineTo(ca.right, bot); ctx.stroke();
            ctx.restore();
          },
        };
        const allv = present.concat(band);
        let yMin = Math.min(...allv), yMax = Math.max(...allv);
        const pad = Math.max((yMax - yMin) * 0.18, 0.3); yMin -= pad; yMax += pad;
        makeChart('svTankHourly', {
          type: 'line',
          data: { labels: HR_LABELS, datasets: [{ label: cfg.label, data, borderColor: cfg.color, backgroundColor: cfg.color + '22', borderWidth: 2.5, tension: .3, pointRadius: 5, pointHoverRadius: 7, spanGaps: true, fill: false }] },
          options: {
            responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
            scales: { y: { min: yMin, max: yMax, title: { display: true, text: cfg.label } }, x: { grid: { display: false }, ticks: { font: { weight: '700' } } } },
            plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `${cfg.label}: ${c.parsed.y === null ? '—' : c.parsed.y + cfg.unit}` } } },
          },
          plugins: [bandPlugin],
        });
      };

      const openHourly = (metric) => {
        curMetric = metric;
        const cfg = TANK_METRICS[metric];
        titleEl.textContent = `${cfg.icon} ${cfg.label}`;
        refEl.innerHTML = `Rango ref.: <b>${cfg.band[0]}–${cfg.band[1]}${cfg.unit}</b>`;
        drawHourly();
      };
      bindModal(root, overlay, {
        openSel: '[data-tankmetric]', closeSel: '[data-tankmodal-close]', keyboard: true,
        onOpen: (chip) => openHourly(chip.dataset.tankmetric),
        onClose: () => destroyChart('svTankHourly'),
      });
      if (dateSel) dateSel.addEventListener('change', () => { curDate = dateSel.value; drawHourly(); });
    }
    // ── Modal: Mapa morfológico (heatmap por día con rango de fechas) ──
    const morphOverlay = root.querySelector('#svMorphModal');
    if (morphOverlay) {
      const tableEl = root.querySelector('#svMorphTable');
      const fromSel = root.querySelector('#svMorphFrom');
      const toSel = root.querySelector('#svMorphTo');
      const renderHeat = (fromIdx, toIdx) => {
        const lo = Math.min(fromIdx, toIdx), hi = Math.max(fromIdx, toIdx);
        const days = heatMap.days.slice(lo, hi + 1);
        if (!heatMap.rows.length || !days.length) {
          tableEl.innerHTML = '<div class="sv-modal-kpi muted">Sin datos morfológicos en el rango.</div>';
          return;
        }
        let h = '<table class="sv-morph-tbl"><thead><tr><th class="sv-morph-rowh">Parámetro</th>';
        days.forEach((d) => { h += `<th>${esc(d)}</th>`; });
        h += '</tr></thead><tbody>';
        heatMap.rows.forEach((r) => {
          h += `<tr><td class="sv-morph-rowh">${esc(r.label)}</td>`;
          r.cells.slice(lo, hi + 1).forEach((c) => {
            const cls = c.val === null ? 'is-na' : c.ok === true ? 'is-ok' : c.ok === false ? 'is-bad' : 'is-neu';
            h += `<td class="sv-morph-cell ${cls}">${esc(c.txt)}</td>`;
          });
          h += '</tr>';
        });
        tableEl.innerHTML = h + '</tbody></table>';
      };
      bindModal(root, morphOverlay, {
        openSel: '[data-morphmap-open]', closeSel: '[data-morphmodal-close]',
        onOpen: () => renderHeat(+fromSel.value, +toSel.value),
      });
      fromSel?.addEventListener('change', () => renderHeat(+fromSel.value, +toSel.value));
      toSel?.addEventListener('change', () => renderHeat(+fromSel.value, +toSel.value));
    }

    // ── Modal: Pronóstico (regresión lineal) SV/Población a 7 días ──
    const fcOverlay = root.querySelector('#svForecastModal');
    if (fcOverlay) {
      const kpisEl = root.querySelector('#svForecastKpis');
      const drawForecast = () => {
        // Mismas filas que el gráfico de Población del tanque (`ownRows`): el pronóstico
        // extrapola la población DE ESTE TANQUE, así que no puede partir de un histórico que
        // incluya poblaciones registradas a nivel de módulo.
        const fdays = [...new Set(ownRows.map(gFec).filter(Boolean))].sort((a, b) => (parseAnyDate(a) || 0) - (parseAnyDate(b) || 0));
        const popv = fdays.map((d) => { const rs = ownRows.filter((r) => gFec(r) === d); for (let i = rs.length - 1; i >= 0; i--) { const v = gPop(rs[i]); if (v !== null && v !== undefined) return v; } return null; });
        // SV pop-based (coherente con el KPI y el gráfico de Supervivencia).
        const svv = popv.map((p) => (p !== null && s.sv !== null) ? Math.min((p / s.popFirst) * 100, 100) : null);
        const H = 7;
        const lastSv = [...svv].reverse().find((v) => v != null);
        // Ni la SUPERVIVENCIA ni la POBLACIÓN pueden crecer: no hay natalidad en el cultivo.
        // Es la misma regla física que aplica la proyección del módulo (`rate = Math.min(b, 0)`
        // en moduleTrends.js): con el ruido del registro manual la recta puede salir con
        // pendiente positiva y el pronóstico prometería una recuperación imposible, rotulada
        // además «↗ subiendo». Si el ajuste sube se proyecta PLANO desde el último dato real
        // —no desde el valor ajustado—, que es lo más que cabe afirmar.
        //
        // ⚠ La regla tiene que aplicarse a las DOS, y no sólo a SV, porque aquí `svv` se
        // DERIVA de `popv` (ver arriba: p / popFirst × 100). Son la misma magnitud escalada,
        // así que sus pendientes comparten signo SIEMPRE: aplanando sólo una, el modal
        // enseñaba dos cifras incompatibles de lo mismo: con series reales de pendiente
        // positiva, el KPI «SV +7d» podía decir 90 % mientras «Pob. +7d» implicaba 100 %.
        // Un repunte en el HISTÓRICO sigue siendo plausible (la población es una estimación
        // manual y la vista lo advierte); lo que no cabe es proyectarlo hacia adelante.
        // A24 (2026-11-07, usuario: «Sí, los tres») · la regla vive ahora en core/proyeccion.js, compartida con
        // Larvicultura, y la recta va por DÍAS de calendario (antes, por número de registro).
        // Revisión de la B (07-11) · y parte del ÚLTIMO DÍA DEL GRÁFICO (`xs` de `fdays`), como antes y como Larvicultura,
        // aunque ese día no traiga conteo: si partiera del último conteo, «+7d» se quedaría corto.
        const xs = diasDesde(fdays);
        const svF = proyeccionSinSubir(xs, svv, H, xs[xs.length - 1]);
        const popF = proyeccionSinSubir(xs, popv, H, xs[xs.length - 1]);
        const futLabels = Array.from({ length: H }, (_, k) => `+${k + 1}d`);
        const labels = [...fdays, ...futLabels];
        const histLen = fdays.length;
        const pad = (arr) => [...arr, ...Array(H).fill(null)];
        const clampPct = (v) => Math.max(0, Math.min(100, v)); // SV no puede salir de 0–100%
        const clampPos = (v) => Math.max(0, v);                // Población no puede ser negativa
        const fcArr = (fc, clamp) => {
          const a = Array(labels.length).fill(null);
          if (!fc || histLen < 1) return a;
          a[histLen - 1] = clamp(fc.desde);
          fc.future.forEach((y, k) => { a[histLen + k] = clamp(y); });
          return a;
        };
        makeChart('svForecastChart', {
          type: 'line',
          data: { labels, datasets: [
            { label: 'SV histórico (%)', data: pad(svv), borderColor: '#2E7D32', backgroundColor: 'rgba(46,125,50,.1)', yAxisID: 'y', tension: .3, pointRadius: 2, spanGaps: true, fill: true },
            { label: 'SV proyección', data: fcArr(svF, clampPct), borderColor: '#2E7D32', borderDash: [5, 4], yAxisID: 'y', pointRadius: 0, spanGaps: true },
            { label: 'Pob. histórica', data: pad(popv), borderColor: '#3949AB', backgroundColor: 'rgba(57,73,171,.08)', yAxisID: 'y1', tension: .3, pointRadius: 2, spanGaps: true },
            { label: 'Pob. proyección', data: fcArr(popF, clampPos), borderColor: '#3949AB', borderDash: [5, 4], yAxisID: 'y1', pointRadius: 0, spanGaps: true },
          ] },
          options: {
            responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
            scales: {
              y: { position: 'left', title: { display: true, text: 'SV %' }, ticks: { callback: (v) => v + '%' } },
              y1: { position: 'right', title: { display: true, text: 'Población' }, grid: { drawOnChartArea: false }, ticks: { callback: (v) => Number(v).toLocaleString('es-EC') } },
              x: { ticks: { maxRotation: 45, autoSkip: true, maxTicksLimit: 10 } },
            },
            plugins: { legend: { labels: { boxWidth: 12 } } },
          },
        });
        const lastPop = [...popv].reverse().find((v) => v != null);
        const trend = (slope) => slope == null ? '—' : slope > 0.05 ? '↗ subiendo' : slope < -0.05 ? '↘ bajando' : '→ estable';
        kpisEl.innerHTML = [
          ['SV hoy', lastSv != null ? lastSv.toFixed(1) + '%' : '—'],
          ['SV +7d', svF ? clampPct(svF.future[H - 1]).toFixed(1) + '%' : '—'],
          ['Tend. SV', svF ? trend(svF.slope) : '—'],
          ['Pob. hoy', lastPop != null ? Math.round(lastPop).toLocaleString('es-EC') : '—'],
          ['Pob. +7d', popF ? Math.round(clampPos(popF.future[H - 1])).toLocaleString('es-EC') : '—'],
        ].map(([l, v]) => `<span class="sv-modal-kpi"><b>${esc(String(v))}</b><span>${esc(l)}</span></span>`).join('');
      };
      bindModal(root, fcOverlay, {
        openSel: '[data-forecast-open]', closeSel: '[data-forecast-close]',
        onOpen: () => requestAnimationFrame(drawForecast),
        onClose: () => destroyChart('svForecastChart'),
      });
    }
  };

  return { html, after };
}
