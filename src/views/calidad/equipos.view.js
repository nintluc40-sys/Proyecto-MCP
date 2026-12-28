/* ============================================================
   🔎 CALIDAD · 🧰 EQUIPOS · la pantalla (2026-12-28, usuario)

   Microscopios, tablets y oxigenómetros, sobre lo que la ficha 🧰 de Registros escribe en «Equipos AsT».
   🚦 Resumen (qué pide atención hoy) · 🧰 Inventario (cada equipo y su historia) · 📈 Cumplimiento (la revisión semanal) ·
   📜 Historial. Todo el cálculo, en equipos.data.js y en el modelo de la ficha; aquí sólo se pinta, con esc().
   ============================================================ */
import { makeChart } from '../../core/charts.js';
import { esc } from '../../core/format.js';
import { toast } from '../../ui/toast.js';
import { EQA_SHEET, EQA_REGISTROS, eqaInventario, eqaResumen, eqaGrupo, eqaDmy, eqaSumar, eqaNombre, eqaFrase, eqaTextoWsp, eqaExcel } from '../registros/lib/equipos-ast.model.js';
import { EQA_TIPOS, EQA_DIAS, GRUPOS, leerSucesos, deGrupos, atencion, porDepto, semanas, puntosQueFallan, filtrar, unicos, pct } from './equipos.data.js';

const vState = { tab: 'resumen', grupo: '', depto: '', estado: '', texto: '', eq: '', registro: '', dias: '30' };
const TABS = [['resumen', '🚦 Resumen'], ['inventario', '🧰 Inventario'], ['cumplimiento', '📈 Cumplimiento'], ['historial', '📜 Historial']];
const SEMANAS = 12, SEMANAS_DEPTO = 8, DIAS_FALLAN = 56, FILAS_HIST = 200;
const PERIODOS = [['7', 'Últimos 7 días'], ['30', 'Últimos 30 días'], ['90', 'Últimos 90 días'], ['', 'Todo']];

const hoyIso = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const dm = (iso) => eqaDmy(iso).slice(0, 5);
const v = (x) => (x == null || x === '' ? '—' : esc(x));
const CLASE = { Estable: 'ok', 'Con observación': 'ojo', Dañado: 'mal', 'En reparación': 'gris', Extraviado: 'gris', 'De baja': 'gris' };
const estadoHTML = (e) => `<span class="cq-est cq-est--${CLASE[e] || 'gris'}">${esc(e || 'Sin estado')}</span>`;
const nivel = (p) => (p >= 90 ? 'ok' : p >= 75 ? 'ojo' : 'mal');
const tabla = (cab, filas) => `<div class="cq-scroll"><table class="cq-tabla"><thead><tr>${cab.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${filas.join('')}</tbody></table></div>`;
const tarjeta = (tit, nota, cuerpo) => `<section class="card cq-card"><h3 class="cq-h3">${tit}</h3>${nota ? `<p class="cq-nota">${nota}</p>` : ''}${cuerpo}</section>`;
const vacio = (t) => `<div class="cq-vacio">${t}</div>`;

function modelo(rows) {
  const todos = leerSucesos(rows), grupos = vState.grupo ? [vState.grupo] : GRUPOS, hoy = hoyIso();
  // La lista de equipos no mira el futuro: un suceso con fecha posterior a hoy es un error de tecleo.
  const suc = deGrupos(todos, grupos).filter((s) => s.fecha <= hoy), inv = eqaInventario(suc);
  return { todos, suc, inv, hoy, grupos, res: eqaResumen(inv, hoy, grupos) };
}

/* ── Cabecera ── */
function kpisHTML(m) {
  const r = m.res, alDia = r.cuentan.length - r.pendientes.length, venc = r.prestados.filter((o) => o.x.vencidos).length;
  const kpi = (n, l, c = '') => `<div class="cq-kpi${c ? ' cq-kpi--' + c : ''}"><div class="cq-kpi-v">${n}</div><div class="cq-kpi-l">${l}</div></div>`;
  return `<div class="cq-kpis">${kpi(`${alDia} de ${r.cuentan.length}`, `Revisados en los últimos ${EQA_DIAS} días`, r.cuentan.length ? nivel(pct(alDia, r.cuentan.length)) : '')}`
    + kpi(r.problemas.length, 'Dañados o con observación', r.problemas.length ? 'mal' : '')
    + (m.grupos.includes('oxi') ? kpi(r.calibrar.length, `Sin calibrar en ${EQA_DIAS} días`, r.calibrar.length ? 'ojo' : '') : '')
    + kpi(r.prestados.length, `Prestados${venc ? ` · ${venc} vencido(s)` : ''}`, venc ? 'mal' : '')
    + kpi(r.fuera.length, 'En reparación o extraviados', r.fuera.length ? 'ojo' : '') + '</div>';
}
const gruposHTML = () => `<div class="cq-chips" role="group" aria-label="Tipo de equipo">${[['', 'Todos'], ...GRUPOS.map((g) => [g, EQA_TIPOS[g].ico + ' ' + EQA_TIPOS[g].nom])]
  .map(([g, l]) => `<button type="button" class="cq-chip${vState.grupo === g ? ' is-on' : ''}" aria-pressed="${vState.grupo === g}" data-eq-grupo="${g}">${l}</button>`).join('')}</div>`;
const tabsHTML = () => `<nav class="cq-tabs" role="tablist">${TABS.map(([id, l]) => `<button type="button" class="cq-tab${vState.tab === id ? ' is-on' : ''}" role="tab" aria-selected="${vState.tab === id}" data-eq-tab="${id}">${l}</button>`).join('')}</nav>`;
const equipoTd = (e) => `<td><button type="button" class="cq-link" data-eq-ver="${esc(e.eqId)}">${esc(eqaNombre(e))}</button>${e.marca ? `<span class="cq-sub">${esc(e.marca)}</span>` : ''}</td>`;
const barra = (n, de) => { const p = pct(n, de); return `<div class="cq-barra" title="${n} de ${de}"><i class="cq-b--${nivel(p)}" style="width:${p}%"></i></div><span class="cq-num">${n} de ${de}</span>`; };

/* ── 🚦 Resumen ── */
function resumenHTML(m) {
  const at = atencion(m.res), dep = porDepto(m.res), fallan = puntosQueFallan(m.suc, eqaSumar(m.hoy, -DIAS_FALLAN)).slice(0, 10);
  const fuera = m.res.fuera, prest = m.res.prestados;
  return tarjeta('Piden atención', 'Dañados, con observación, con el préstamo vencido o con el cargador incompleto. Lo más grave, arriba.', at.length
      ? tabla(['Equipo', 'Departamento', 'Encargado', 'Qué pasa', 'Última nota'], at.map((o) => `<tr>${equipoTd(o.e)}<td>${v(o.e.depto)}</td><td>${v(o.e.encargado)}</td><td class="cq-txt">${o.motivos.map((x) => esc(x.texto)).join('<br>')}</td><td class="cq-txt">${v(o.e.rev && o.e.rev.notas)}</td></tr>`))
      : vacio('Ningún equipo en uso pide atención.'))
    + tarjeta('Revisión semanal por departamento', `Equipos en uso con una revisión en los últimos ${EQA_DIAS} días. Primero, quien menos lleva.`, dep.length
      ? tabla(['Departamento', 'Al día', 'Con problemas', 'Sin calibrar'], dep.map((d) => `<tr><td><b>${esc(d.depto)}</b></td><td class="cq-td-barra">${barra(d.alDia, d.cuentan)}</td><td class="cq-num">${d.problemas || '—'}</td><td class="cq-num">${d.calibrar || '—'}</td></tr>`))
      : vacio('No hay equipos en uso.'))
    + (prest.length ? tarjeta('Prestados', '', tabla(['Equipo', 'De', 'Qué', 'Está en', 'Devolver hasta'], prest.flatMap((o) => o.x.prestamos.map((p) => `<tr>${equipoTd(o.e)}<td>${v(o.e.depto)}</td><td>${v(p.s.alcance)}</td><td>${v([p.s.destino, p.s.destinoPersona].filter(Boolean).join(' · '))}</td><td>${p.s.devolver ? eqaDmy(p.s.devolver) : 'Sin fecha'}${p.vencido ? ' <span class="cq-est cq-est--mal">Vencido</span>' : ''}</td></tr>`)))) : '')
    + (fuera.length ? tarjeta('Fuera de uso', 'No cuentan en la revisión semanal.', tabla(['Equipo', 'Departamento', 'Estado', 'Desde', 'Días'], fuera.map((o) => `<tr>${equipoTd(o.e)}<td>${v(o.e.depto)}</td><td>${estadoHTML(o.e.estado)}</td><td>${v(eqaDmy(o.e.desde))}</td><td class="cq-num">${v(o.x.diasEstado)}</td></tr>`))) : '')
    + tarjeta('Lo que más falla', `Puntos marcados «Atención» o «Mal» en las revisiones de las últimas ${DIAS_FALLAN / 7} semanas.`, fallan.length
      ? tabla(['Tipo', 'Punto', 'Atención', 'Mal', 'Equipos'], fallan.map((f) => `<tr><td>${EQA_TIPOS[f.grupo] ? EQA_TIPOS[f.grupo].ico + ' ' + EQA_TIPOS[f.grupo].nom : '—'}</td><td class="cq-txt">${esc(f.punto)}</td><td class="cq-num">${f.atencion || '—'}</td><td class="cq-num">${f.mal || '—'}</td><td class="cq-num">${f.equipos}</td></tr>`))
      : vacio('Aún no hay puntos marcados en las revisiones.'));
}

/* ── 🧰 Inventario ── */
const opciones = (l, sel, todos) => `<option value="">${todos}</option>` + l.map((x) => `<option value="${esc(x)}"${x === sel ? ' selected' : ''}>${esc(x)}</option>`).join('');
function filasInventario(m) {
  const l = filtrar(m.res, vState);
  if (!l.length) return vacio('Ningún equipo con esos filtros.');
  return tabla(['Equipo', 'Departamento', 'Ubicación', 'Encargado', 'Estado', 'Última revisión', 'Calibración', 'Cargador', 'Prestado'], l.map(({ e, x }) => {
    const oxi = eqaGrupo(e.equipo) === 'oxi', tab = eqaGrupo(e.equipo) === 'tab';
    const rev = e.rev ? `${eqaDmy(e.rev.fecha)}<span class="cq-sub">${x.dias === 0 ? 'hoy' : `hace ${x.dias} día(s)`}</span>` : 'Ninguna';
    return `<tr class="${vState.eq === e.eqId ? 'is-sel' : ''}">${equipoTd(e)}<td>${v(e.depto)}</td><td>${v(e.ubicacion)}</td><td>${v(e.encargado)}</td><td>${estadoHTML(e.estado)}</td>`
      + `<td class="${x.pendiente ? 'cq-rojo' : ''}">${rev}</td><td class="${x.calPendiente ? 'cq-rojo' : ''}">${oxi ? (e.calib ? eqaDmy(e.calib) : 'Ninguna') : '—'}</td>`
      + `<td>${tab ? (x.accesorios.length ? x.accesorios.map((a) => esc(`${a[0]}: ${a[1].toLowerCase()}`)).join('<br>') : 'Completo') : '—'}</td>`
      + `<td>${x.prestamos.map((p) => esc(`${p.s.alcance} → ${p.s.destino}`)).join('<br>') || '—'}</td></tr>`;
  }));
}
function detalleHTML(m) {
  const e = m.inv.find((x) => x.eqId === vState.eq);
  if (!e) return '';
  const h = m.suc.filter((s) => s.eqId === e.eqId).reverse();
  return `<section class="card cq-card cq-det" id="calDetalle"><div class="cq-cab"><h3 class="cq-h3">${EQA_TIPOS[eqaGrupo(e.equipo)].ico} ${esc(eqaNombre(e))} ${estadoHTML(e.estado)}</h3><button type="button" class="cq-btn" data-eq-ver="">✕ Cerrar</button></div>`
    + `<p class="cq-nota">${[e.marca, e.depto, e.ubicacion, e.encargado].filter(Boolean).map(esc).join(' · ')}</p>`
    + `<ol class="cq-linea">${h.map((s) => `<li><b>${eqaDmy(s.fecha)}${s.hora ? ' ' + esc(s.hora) : ''} · ${esc(s.registro)}</b> ${esc(eqaFrase(s))}<span class="cq-sub">${[s.quien && 'Registró: ' + s.quien, s.firmo && 'Encargado: ' + s.firmo, s.recibe && 'Recibió: ' + s.recibe].filter(Boolean).map(esc).join(' · ')}</span></li>`).join('')}</ol></section>`;
}
function inventarioHTML(m) {
  const todos = m.res.todos.map((o) => o.e);
  return detalleHTML(m) + tarjeta('Inventario', 'Toca un equipo para ver su historia. En rojo, lo que pasa de ' + EQA_DIAS + ' días.', `<div class="cq-filtros">`
    + `<input type="search" class="cq-sel" data-eq-texto placeholder="Buscar código, marca, encargado…" aria-label="Buscar equipo" value="${esc(vState.texto)}">`
    + `<select class="cq-sel" data-eq-sel="depto" aria-label="Departamento">${opciones(unicos(todos.map((e) => e.depto)), vState.depto, 'Todos los departamentos')}</select>`
    + `<select class="cq-sel" data-eq-sel="estado" aria-label="Estado">${opciones(unicos(todos.map((e) => e.estado || 'Sin estado')), vState.estado, 'Todos los estados')}</select></div>`
    + `<div id="calInv">${filasInventario(m)}</div>`);
}

/* ── 📈 Cumplimiento ── */
function cumplimientoHTML(m) {
  const s = semanas(m.suc, m.hoy, SEMANAS), ult = s.slice(-SEMANAS_DEPTO), deps = unicos(ult.flatMap((x) => Object.keys(x.deptos)));
  if (!s.length) return vacio('Aún no hay equipos en la hoja.');
  const cab = (x) => `${dm(x.lunes)}<span class="cq-sub">${x.enCurso ? 'en curso' : 'al ' + dm(x.domingo)}</span>`;
  return tarjeta('Equipos revisados cada semana', 'De lunes a domingo, sobre los equipos que había en uso al cerrar esa semana. La semana en curso aún puede subir.', '<div class="cq-graf"><canvas id="calSemChart"></canvas></div>')
    + tarjeta('Por departamento', 'Revisados de los que tocaban, semana a semana.', tabla(['Departamento', ...ult.map(cab)], deps.map((d) => `<tr><td><b>${esc(d)}</b></td>${ult.map((x) => {
      const c = x.deptos[d];
      return c ? `<td class="cq-num"><span class="cq-est cq-est--${x.enCurso && c.revisados < c.cuentan ? 'gris' : nivel(pct(c.revisados, c.cuentan))}">${c.revisados}/${c.cuentan}</span></td>` : '<td class="cq-num">—</td>';
    }).join('')}</tr>`)));
}
function dibujarCumplimiento(root, m) {
  const cv = root.querySelector('#calSemChart'), s = semanas(m.suc, m.hoy, SEMANAS);
  if (!cv) return;
  const color = { ok: '#1ec86a', ojo: '#f5b942', mal: '#e8303e' };
  makeChart(cv, { type: 'bar', data: { labels: s.map((x) => dm(x.lunes) + (x.enCurso ? ' (en curso)' : '')), datasets: [
    { label: '% revisado', data: s.map((x) => x.pct), backgroundColor: s.map((x) => (x.enCurso ? '#90a4ae' : color[nivel(x.pct)])), maxBarThickness: 46 },
  ] }, options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true, max: 100, ticks: { callback: (n) => n + ' %' } } },
    plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `${s[c.dataIndex].revisados} de ${s[c.dataIndex].cuentan} equipos (${s[c.dataIndex].pct} %)` } } } } });
}

/* ── 📜 Historial ── */
const delPeriodo = (m) => m.suc.filter((s) => (!vState.dias || s.fecha > eqaSumar(m.hoy, -vState.dias)) && (!vState.registro || s.registro === vState.registro)).reverse();
function historialHTML(m) {
  const l = delPeriodo(m);
  return tarjeta('Historial', `${l.length} registro(s)${l.length > FILAS_HIST ? `; se enseñan los ${FILAS_HIST} últimos y el Excel los lleva todos` : ''}.`, `<div class="cq-filtros">`
    + `<select class="cq-sel" data-eq-sel="dias" aria-label="Periodo">${PERIODOS.map(([d, t]) => `<option value="${d}"${d === vState.dias ? ' selected' : ''}>${t}</option>`).join('')}</select>`
    + `<select class="cq-sel" data-eq-sel="registro" aria-label="Qué se registró">${opciones(EQA_REGISTROS, vState.registro, 'Todos los registros')}</select></div>`
    + (l.length ? tabla(['Fecha', 'Registro', 'Equipo', 'Departamento', 'Qué', 'Registró', 'Encargado', 'Recibió'], l.slice(0, FILAS_HIST).map((s) => `<tr><td>${eqaDmy(s.fecha)}<span class="cq-sub">${esc(s.hora || '')}</span></td><td>${esc(s.registro)}</td>${equipoTd(s)}<td>${v(s.depto)}</td><td class="cq-txt">${v(eqaFrase(s))}</td><td>${v(s.quien)}</td><td>${v(s.firmo)}</td><td>${v(s.recibe)}</td></tr>`))
      : vacio('Nada en ese periodo.')));
}

/* ── Excel y WhatsApp ── */
function descargarExcel(m) {
  const XLSX = window.XLSX;
  if (!XLSX) { toast('Exportación no disponible: SheetJS (XLSX) no se cargó. Revisa tu conexión y recarga la página.', 'err'); return; }
  const wb = XLSX.utils.book_new();
  Object.entries(eqaExcel(m.inv, m.suc, m.hoy, '', m.hoy)).forEach(([n, a]) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(a), n));
  XLSX.writeFile(wb, 'Equipos_' + m.hoy + '.xlsx');
  toast(`📊 Excel descargado: ${m.inv.length} equipo(s) y ${m.suc.length} registro(s).`, 'ok', 4000);
}
async function copiarWsp(m) {
  try { await navigator.clipboard.writeText(eqaTextoWsp(m.inv, m.hoy, m.grupos)); toast('📋 Copiado: pégalo en WhatsApp.', 'ok', 3000); }
  catch (_) { toast('El navegador no dejó copiar.', 'err'); }
}

const SECCION = { resumen: resumenHTML, inventario: inventarioHTML, cumplimiento: cumplimientoHTML, historial: historialHTML };

/** Pinta la sección en su contenedor. `rows` = las filas del libro. */
export function equiposView(root, rows) {
  const m = modelo(rows);
  if (!m.todos.length) {
    root.innerHTML = `<div class="cq-aviso">Aún no hay nada en la hoja «${EQA_SHEET}». La escribe la ficha 🧰 Equipos de 📝 Registros (As. Técnico).</div>`;
    return;
  }
  root.innerHTML = `<div class="cq-cab"><h2 class="cq-h2">🧰 Equipos</h2><span class="cq-acciones"><button type="button" class="cq-btn" data-eq-accion="wsp">📋 Copiar Wsp</button><button type="button" class="cq-btn" data-eq-accion="excel">📊 Excel</button></span></div>`
    + gruposHTML() + kpisHTML(m) + tabsHTML() + `<div class="cq-seccion">${SECCION[vState.tab](m)}</div>`;
  if (vState.tab === 'cumplimiento') dibujarCumplimiento(root, m);
}

/** Los eventos, por delegación en la raíz de la vista. `repintar` vuelve a llamar a la vista entera; `filas`, las del libro. */
export function enlazarEquipos(root, repintar, filas) {
  root.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-eq-tab],[data-eq-grupo],[data-eq-ver],[data-eq-accion]');
    if (!b || !root.contains(b)) return;
    const d = b.dataset;
    if (d.eqAccion) { const m = modelo(filas()); if (d.eqAccion === 'excel') descargarExcel(m); else copiarWsp(m); return; }
    if (d.eqTab) vState.tab = d.eqTab;
    // Otro tipo: los filtros del anterior podrían dejar la tabla vacía sin que se vea por qué.
    if (d.eqGrupo !== undefined) Object.assign(vState, { grupo: d.eqGrupo, depto: '', estado: '', eq: '' });
    if (d.eqVer !== undefined) { vState.eq = d.eqVer; if (d.eqVer) vState.tab = 'inventario'; }
    repintar();
    if (d.eqVer) root.querySelector('#calDetalle')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  });
  root.addEventListener('change', (ev) => {
    const s = ev.target.closest('[data-eq-sel]');
    if (!s) return;
    vState[s.dataset.eqSel] = s.value;
    repintar();
  });
  // Al teclear sólo cambia la tabla: repintar entero quitaría el foco del buscador.
  root.addEventListener('input', (ev) => {
    if (!ev.target.matches('[data-eq-texto]')) return;
    vState.texto = ev.target.value;
    root.querySelector('#calInv').innerHTML = filasInventario(modelo(filas()));
  });
}
