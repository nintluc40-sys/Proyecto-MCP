/* ============================================================
   SUPERVISOR · Registro de Despacho
   Historial de despacho por tanque (tabla) + gráficos de
   Cantidad Cosechada y Biomasa por tanque/destino.

   Cantidad Cosechada = última población registrada por tanque; en la cabecera, la de los tanques ya despachados.
   ============================================================ */
import { getters, rowsAreGrouped } from './stats.js';
import { colorFor, breadcrumb, fmtPop, kpiGlass, bindModal } from './ui.js';
import { esc } from '../../core/format.js';
import { parseAnyDate } from '../../core/dates.js';
import { getField, parseNum, sinFuturas, DESPACHO_KEYS } from '../../core/fields.js';
import { makeChart } from '../../core/charts.js';
import { natCmp } from '../../core/util.js';
import { isDespachoRow, isOutOfDispatchRow } from '../../core/prodCalendar.js';
import { toast } from '../../ui/toast.js';
import { despachoExportModalHTML, bindDespachoExport, monthOfCorrida } from './despachoExport.js';
import { store } from '../../core/store.js';
import { scoreDelModulo, scorePromedio, SCORE_COLOR } from './score.js';

const { gMod, gTnq, gCor, gFec, gPop } = getters;

// Los alias de columna viven en core/fields.js porque los comparte el Excel que se
// descarga desde el KPI "Nº despachos": una copia por módulo garantizaría que algún día
// la tabla y el archivo lean columnas distintas.
const DKEY = DESPACHO_KEYS;

const DEST_COLORS = ['#1565C0', '#2E7D32', '#E65100', '#6A1B9A', '#00838F', '#AD1457', '#F9A825', '#546E7A'];
const NO_DEST = 'Sin destino';

const byDate = (arr) => [...arr].sort((a, b) => (parseAnyDate(gFec(a)) || new Date(0)) - (parseAnyDate(gFec(b)) || new Date(0)));
// `hasDispatch` reimplementaba el MISMO criterio que `isDespachoRow` del núcleo, con las
// mismas cuatro columnas y los mismos alias (comprobado uno a uno). El propio comentario
// de core/prodCalendar.js declara que ese conjunto debe coincidir con esta vista, así que
// tener dos copias solo garantizaba que algún día divergieran y el badge "Despachado" de
// la Vista Ejecutiva dejara de cuadrar con el historial de despacho.
const hasDispatch = isDespachoRow;
const cell = (r, keys) => { const v = getField(r, keys); return v === '' ? '—' : esc(v); };

export function renderDespacho(ctx, mod) {
  const corrida = ctx.vState.corrida || null;
  const col = colorFor(ctx.allMods.indexOf(mod));
  // con las de fecha futura: el despacho sale en el historial, para verlo y corregirlo; su población no manda (punto 13, 2026-12-30)
  const rows = (ctx.larvTodas || ctx.larvCM).filter((r) => gMod(r) === mod && (!corrida || gCor(r) === corrida));
  const tanks = [...new Set(rows.map(gTnq).filter(Boolean))].sort(natCmp);

  // Última población registrada (= cantidad cosechada), población inicial,
  // destino y biomasa por tanque.
  // Mapas SIN prototipo: se indexan por nombre de tanque, que sale de la hoja. Con un
  // objeto literal, un tanque llamado "constructor" o "toString" resolvería al miembro
  // HEREDADO de Object.prototype —una función, truthy— y `lastPop[tq] || 0` acabaría
  // concatenando texto en lugar de sumar. `Object.create(null)` no tiene cadena que
  // consultar, así que la clave ausente es siempre `undefined`.
  const lastPop = Object.create(null), firstPop = Object.create(null);
  const destino = Object.create(null), biomasa = Object.create(null), grouped = Object.create(null);
  const salio = Object.create(null), fuera = Object.create(null);
  let nDespachos = 0; const plgVals = [];
  tanks.forEach((tq) => {
    const tRows = byDate(rows.filter((r) => gTnq(r) === tq));
    grouped[tq] = rowsAreGrouped(tRows); // tanque agrupado (palabra "Agrupado" en Observaciones)
    const conteos = sinFuturas(tRows); let corUlt = null;
    for (let i = conteos.length - 1; i >= 0; i--) { const p = gPop(conteos[i]); if (p !== null) { lastPop[tq] = p; corUlt = gCor(conteos[i]); break; } }
    // Población inicial = primera lectura REAL (>0), el MISMO criterio que
    // `modCorStatsCompute` (core/prodCalendar.js) y el cuadro de Siembras. Un 0 en la
    // primera lectura no es «se sembraron cero larvas», es que aún no se había contado:
    // aceptándolo, el tanque aportaba numerador pero no denominador y el «Rendimiento
    // cosecha» salía inflado —medido, 100 % (tope de un 150 %) donde correspondía 78,9 %—.
    // `lastPop` NO cambia: ahí un 0 sí es real (tanque vaciado o agrupado).
    for (let i = 0; i < conteos.length; i++) { const p = gPop(conteos[i]); if (p !== null && p > 0) { firstPop[tq] = p; break; } }
    const disp = tRows.filter(hasDispatch);
    // De la corrida de ESA última población: con «Todas las corridas», el despacho de una anterior no es el de la de ahora.
    const deUlt = tRows.filter((r) => corUlt === null || gCor(r) === corUlt);
    salio[tq] = deUlt.some(hasDispatch);
    fuera[tq] = !salio[tq] && deUlt.some(isOutOfDispatchRow);
    nDespachos += disp.length;
    disp.forEach((r) => { const pl = parseNum(r, DKEY.plgM); if (pl !== null && pl > 0) plgVals.push(pl); });
    for (let i = disp.length - 1; i >= 0; i--) { const d = getField(disp[i], DKEY.destino); if (d) { destino[tq] = d; break; } }
    const bSum = disp.reduce((acc, r) => { const b = parseNum(r, DKEY.biomasa); return acc + (b || 0); }, 0);
    if (bSum > 0) biomasa[tq] = bSum;
  });

  // KPIs de cabecera (DP1 + DP4)
  /* Punto 11 (2026-12-31, usuario: «Sólo lo despachado») · «Cantidad cosechada» y «Rendimiento cosecha» cuentan sólo los tanques
     con despacho: contaban todos, así que un módulo recién sembrado daba 100 % y llamaba cosecha a lo que seguía en los
     tanques. Los agrupados y descartados no se despachan nunca (`isOutOfDispatchRow`, el criterio de «Despachado»), pero
     su siembra sigue restando: sin ella el rendimiento subiría. Una corrida despachada entera da lo mismo que antes. */
  const despachados = tanks.filter((tq) => salio[tq]);
  const porDespachar = tanks.filter((tq) => !fuera[tq]).length;
  const cuentan = despachados.length ? tanks.filter((tq) => salio[tq] || fuera[tq]) : [];
  const cosechadaTotal = cuentan.reduce((a, tq) => a + (lastPop[tq] || 0), 0);
  const biomasaTotal = tanks.reduce((a, tq) => a + (biomasa[tq] || 0), 0);
  const popInicialTotal = cuentan.reduce((a, tq) => a + (firstPop[tq] || 0), 0);
  const plgProm = plgVals.length ? plgVals.reduce((a, b) => a + b, 0) / plgVals.length : null;
  // Rendimiento de cosecha = cantidad cosechada / población inicial × 100 (supervivencia a cosecha).
  const rendimiento = popInicialTotal > 0 ? Math.min(cosechadaTotal / popInicialTotal * 100, 100) : null;
  const fmtNum = (v, d = 0) => (v === null || v === undefined || isNaN(v)) ? '—' : Number(v).toLocaleString('es-EC', { minimumFractionDigits: d, maximumFractionDigits: d });

  /* D-4 (2026-09-20) · CON «TODAS LAS CORRIDAS» ESTAS DOS CIFRAS MEZCLAN CORRIDAS, y hasta hoy no lo
     decían. `lastPop` es la ÚLTIMA lectura de cada tanque: con varias corridas, la «Cantidad
     cosechada» es la de la última de cada tanque y deja fuera las anteriores (medido: 300 frente a
     1100). Y el «Rendimiento» la divide por `firstPop`, que es la siembra de la PRIMERA, así que
     compara dos corridas distintas — con el `Math.min(…, 100)` de arriba TAPANDO el desajuste en vez
     de enseñarlo, igual que ya disimuló el defecto de la población inicial en su día.
     🔑 Decisión del usuario (2026-09-20): NO se cambia la cifra, se DICE. Cambiarla movería números
     que la gente ya conoce; callarla deja leer como «de esta corrida» algo que no lo es. Quien
     quiera leerlas sin mezcla elige una corrida, y ahora la pantalla se lo dice. */
  const mezclaCorridas = !corrida && tanks.length > 0;
  const subTanques = tanks.length ? `${despachados.length} de ${porDespachar} tanque(s) despachados` : '';
  const conTanques = (aviso) => [subTanques, aviso].filter(Boolean).join(' · ');
  const subCosechada = conTanques(mezclaCorridas ? 'la ÚLTIMA corrida de cada tanque' : '');
  const subRendimiento = conTanques(mezclaCorridas ? 'mezcla corridas: ÷ la siembra de la primera' : '');

  // 🎯 Score de calidad de postlarvas (punto 4, 2026-10-03): la última evaluación de cada tanque (hoja Registro_Score).
  const evals = scoreDelModulo(store.globalData, mod, corrida);
  const prom = scorePromedio(evals);

  let html = breadcrumb(col.accent, [
    { label: '← Módulos', nav: 'modules' },
    { label: mod, nav: 'module', mod },
    { label: 'Despacho' },
  ]);

  html += `<div class="sv-banner" style="background:${col.bg}">
    <div class="sv-card-orb"></div>
    <div class="sv-card-tag">🚛 REGISTRO DE DESPACHO</div>
    <div class="sv-banner-name">${esc(mod)}</div>
    <div class="sv-card-sub">🔄 ${corrida ? 'Corrida: ' + esc(corrida) : 'Todas las corridas'} · ${tanks.length} tanque(s)${mezclaCorridas ? ' · ⚠ las cifras de cosecha mezclan corridas' : ''}</div>
    <div class="sv-kpi-grid sv-kpi-wide">
      ${kpiGlass('📦', 'Cantidad cosechada', fmtPop(cosechadaTotal || null), '', false, subCosechada)}
      ${kpiGlass('⚖️', 'Biomasa total', fmtNum(biomasaTotal || null, 1))}
      ${kpiGlass('🎣', 'PL/g promedio', fmtNum(plgProm, 1))}
      ${kpiGlass('🚛', 'Nº despachos', String(nDespachos), 'data-despx-open role="button" tabindex="0" title="Descargar en Excel el registro de despacho del mes"')}
      ${kpiGlass('🎯', 'Rendimiento cosecha', rendimiento === null ? '—' : fmtNum(rendimiento, 1) + '%', `data-nav="traslado" data-mod="${esc(mod)}" role="button" tabindex="0" title="Ver el traslado en ruta de esta corrida"`, false, subRendimiento)}
      ${kpiGlass('🎯', 'Score promedio', prom ? fmtNum(prom.media, 1) : '—', '', false, prom ? `${prom.interp} · ${prom.n} tanque(s)` : 'sin evaluaciones')}
    </div>
  </div>`;

  // ── Tabla: una fila por registro de despacho; tanques sin despacho se listan igual ──
  const headers = ['Fecha', 'Tanque', 'Densidad Cosechada', 'Biomasa', 'Plg (manual)', 'Cajas/Tinas', 'Destino', 'Cantidad Cosechada', 'Piscina'];
  let bodyRows = '';
  const tqCell = (tq) => `<b>${esc(tq)}</b>${grouped[tq] ? ' <span class="sv-tank-grouped" title="Tanque agrupado: pob./SV en 0; su siembra inicial sigue contando">🔗 Agrupado</span>' : ''}`;
  tanks.forEach((tq) => {
    const disp = byDate(rows.filter((r) => gTnq(r) === tq && hasDispatch(r)));
    const cosechada = fmtPop(lastPop[tq] ?? null);
    if (disp.length) {
      disp.forEach((r) => {
        bodyRows += `<tr>
          <td>${cell(r, ['Fecha', 'fecha'])}</td>
          <td>${tqCell(tq)}</td>
          <td>${cell(r, DKEY.densidad)}</td>
          <td>${cell(r, DKEY.biomasa)}</td>
          <td>${cell(r, DKEY.plgM)}</td>
          <td>${cell(r, DKEY.cajas)}</td>
          <td>${cell(r, DKEY.destino)}</td>
          <td><b>${cosechada}</b></td>
          <td>${cell(r, DKEY.piscina)}</td>
        </tr>`;
      });
    } else {
      bodyRows += `<tr class="sv-desp-empty">
        <td>—</td><td>${tqCell(tq)}</td><td>—</td><td>—</td><td>—</td><td>—</td><td>—</td>
        <td><b>${cosechada}</b></td><td>—</td>
      </tr>`;
    }
  });

  html += `<div class="sv-section-title">📋 Historial de despacho</div>
    <div class="card" style="padding:0;overflow:auto">
      <table class="sv-table sv-desp-table">
        <thead><tr>${headers.map((h) => `<th>${h}</th>`).join('')}</tr></thead>
        <tbody>${bodyRows || `<tr><td colspan="${headers.length}" class="muted" style="text-align:center;padding:20px">Sin registros.</td></tr>`}</tbody>
      </table>
    </div>`;

  // ── 🎯 Score de calidad de postlarvas: la ÚLTIMA evaluación de cada tanque (con «Todas las corridas», la de cada corrida) ──
  const scHead = (corrida ? [] : ['Corrida']).concat(['Tanque', 'Fecha', 'Score', 'Interpretación', 'Días de cultivo', 'PL/g', '% Sobrev.', 'Estrés (%)', 'Camaronera', 'Realizado por']);
  const n1 = (v) => (v === null || v === undefined ? '—' : fmtNum(v, Number.isInteger(v) ? 0 : 1));
  const scBody = evals.map((e) => `<tr class="sv-score-row">
      ${corrida ? '' : `<td>${esc(e.corrida || '—')}</td>`}
      <td><b>${e.tanque === null ? '—' : 'TQ ' + e.tanque}</b></td>
      <td>${esc(e.fechaRaw || '—')}</td>
      <td><b>${n1(e.score)}</b></td>
      <td>${e.interp ? `<span style="font-weight:700;color:${SCORE_COLOR[e.interp] || 'inherit'}">${esc(e.interp)}</span>` : '—'}</td>
      <td>${n1(e.dias)}</td><td>${n1(e.plg)}</td><td>${n1(e.sobr)}</td><td>${n1(e.estres)}</td>
      <td>${esc(e.camaronera || '—')}</td><td>${esc(e.realizado || '—')}</td>
    </tr>`).join('');
  html += `<div class="sv-section-title" style="margin-top:16px">🎯 Score de calidad de postlarvas <span class="muted" style="font-weight:600">· planilla 12C · la última evaluación de cada tanque</span></div>
    <div class="card" style="padding:0;overflow:auto">
      <table class="sv-table sv-score-table">
        <thead><tr>${scHead.map((h) => `<th>${h}</th>`).join('')}</tr></thead>
        <tbody>${scBody || `<tr><td colspan="${scHead.length}" class="muted" style="text-align:center;padding:20px">Aún no hay evaluaciones de Score para ${esc(mod)}${corrida ? ' en la corrida ' + esc(corrida) : ''}.</td></tr>`}</tbody>
      </table>
    </div>`;

  // ── Gráficos ──
  html += `<div class="sv-chart-grid" style="margin-top:16px">
    <div class="card"><div class="sv-chart-title">📦 Cantidad cosechada por tanque/destino</div><div class="sv-chart-host"><canvas id="svDespCant"></canvas></div></div>
    <div class="card"><div class="sv-chart-title">⚖️ Biomasa por tanque/destino</div><div class="sv-chart-host"><canvas id="svDespBio"></canvas></div></div>
  </div>`;

  // Modal de descarga (se abre desde el KPI "Nº despachos"). El mes preseleccionado es el
  // de la corrida activa; sin corrida elegida, el más reciente que haya en los datos.
  const expRows = ctx.larvAll || ctx.larvCM;
  const mesesDisp = [...new Set(expRows.map((r) => monthOfCorrida(gCor(r))).filter((i) => i >= 0))].sort((a, b) => a - b);
  const mesActivo = corrida !== null && monthOfCorrida(corrida) >= 0
    ? monthOfCorrida(corrida)
    : (mesesDisp.length ? mesesDisp[mesesDisp.length - 1] : -1);
  html += despachoExportModalHTML(expRows, { mIdx: mesActivo });

  const after = (root) => {
    if (root) bindDespachoExport(root, expRows, { mod, bindModal, toast });
    // Destinos presentes (+ "Sin destino" para tanques sin despacho)
    const destinos = [...new Set(tanks.map((tq) => destino[tq] || NO_DEST))];
    const colorOf = (d) => d === NO_DEST ? '#b0bec5' : DEST_COLORS[destinos.filter((x) => x !== NO_DEST).indexOf(d) % DEST_COLORS.length];

    const datasetsFor = (valueByTank) => destinos.map((d) => ({
      label: d,
      data: tanks.map((tq) => ((destino[tq] || NO_DEST) === d ? (valueByTank[tq] ?? null) : null)),
      backgroundColor: colorOf(d) + 'cc',
      borderColor: colorOf(d),
      borderWidth: 1,
      borderRadius: 4,
    }));

    const barOpts = (yFmt) => ({
      responsive: true, maintainAspectRatio: false,
      scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true, ticks: { callback: yFmt } } },
      plugins: { legend: { labels: { boxWidth: 12, font: { size: 10 } } } },
    });

    makeChart('svDespCant', {
      type: 'bar',
      data: { labels: tanks, datasets: datasetsFor(lastPop) },
      options: barOpts((v) => Number(v).toLocaleString('es-EC')),
    });
    makeChart('svDespBio', {
      type: 'bar',
      data: { labels: tanks, datasets: datasetsFor(biomasa) },
      options: barOpts((v) => Number(v).toLocaleString('es-EC')),
    });
  };

  return { html, after };
}
