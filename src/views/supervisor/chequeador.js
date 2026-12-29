/* ============================================================
   SUPERVISOR · 🦐 CHEQUEADOR — modal de la vista del módulo (2026-12-08, usuario)
   «Dentro de la vista del módulo en el MCP, en la vista de supervisor, se irá ingresando un modal nuevo denominado
   Chequeador»: el seguimiento, a lo largo del tiempo, de los tanques que cada chequeador escogió en ESTE módulo.
   Lee las dos hojas que escribe la ficha 🦐 Chequeador (módulo Camaronera de Registros):
     · «Camaronera Reservas»: quién escogió qué tanque (módulo + corrida + tanque) y si sigue activa;
     · «Camaronera Encuestas»: una fila por tanque y día, con Sí/No/% de cada ítem.
   El modelo (preguntas, columnas, lectura de filas) es el de Registros: views/registros/lib/camaronera.model.js.
   Sólo lectura: no escribe nada.
   ============================================================ */
import { store } from '../../core/store.js';
import { esc } from '../../core/format.js';
import { bindModal } from '../../ui/modal.js';
import {
  camFirmaSVG,
  CAM_SHEET_RES, CAM_SHEET_ENC, CAM_ITEMS, CAM_BLOQUES, CAM_ESTADO,
  camModLbl, camCorr, camTqLbl, camReservas, camEncuestaDesdeFila, CAM_SEMAFORO, camEncSemaforo,
} from '../registros/lib/camaronera.model.js';

export const isCamResRow = (r) => !!r && r._SheetOrigin === CAM_SHEET_RES;
export const isCamEncRow = (r) => !!r && r._SheetOrigin === CAM_SHEET_ENC;

/** Las reservas y las encuestas de un módulo (y corrida, si hay una elegida), ya leídas. */
export function chequeadorDelModulo(rows, mod, corrida) {
  const m = camModLbl(mod), c = corrida ? camCorr(corrida) : '';
  const deAqui = (x) => x.modulo === m && (!c || x.corrida === c);
  const reservas = camReservas((rows || []).filter(isCamResRow)).filter(deAqui);
  const encuestas = (rows || []).filter(isCamEncRow).map(camEncuestaDesdeFila).filter((x) => x.modulo && x.tanque && deAqui(x));
  return { reservas, encuestas };
}

/** Por chequeador: sus tanques (con la reserva) y, por tanque, sus encuestas de la más vieja a la más nueva.
 *  Entran también los tanques con encuestas cuya reserva se soltó o liberó (el seguimiento ya hecho no se pierde). */
export function chequeadorSeguimiento({ reservas, encuestas }) {
  const por = new Map();
  const tanque = (nombre, corrida, tq) => {
    if (!por.has(nombre)) por.set(nombre, new Map());
    const t = por.get(nombre), k = corrida + '|' + tq;
    if (!t.has(k)) t.set(k, { corrida, tanque: tq, reserva: null, encuestas: [] });
    return t.get(k);
  };
  reservas.forEach((r) => {
    const x = tanque(r.chequeador, r.corrida, r.tanque);
    if (!x.reserva || r.estado === CAM_ESTADO.activa) x.reserva = r;
  });
  encuestas.forEach((e) => tanque(e.chequeador, e.corrida, e.tanque).encuestas.push(e));
  return [...por.entries()].sort((a, b) => a[0].localeCompare(b[0], 'es')).map(([nombre, t]) => ({
    nombre,
    tanques: [...t.values()]
      .map((x) => ({ ...x, encuestas: x.encuestas.slice().sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0)) }))
      .sort((a, b) => (a.corrida !== b.corrida ? Number(b.corrida) - Number(a.corrida) : a.tanque - b.tanque)),
  }));
}

/* ── Pintado ── */
/* 2026-12-08 (usuario): bajo el encabezado de cada pregunta, DOS casillas: la respuesta y el %. */
function celdaResp(e, it) {
  const v = e.r[it.k];
  if (v === 'Sí') return '<b style="color:#dc2626">Sí</b>';
  if (v === 'No') return '<span style="color:#16a34a">No</span>';
  return v ? `<span class="muted">${esc(v)}</span>` : '—';
}
const celdaPct = (e, it) => (e.r[it.k] === 'Sí' && e.p[it.k] !== '' ? `<b style="color:#dc2626">${esc(e.p[it.k])} %</b>` : '<span class="muted">—</span>');
function estadoReserva(r) {
  if (!r) return '<span class="muted">sin reserva</span>';
  if (r.estado === CAM_ESTADO.activa) return `activa desde ${esc(r.fecha)}`;
  return `${esc(r.estado.toLowerCase())} el ${esc(r.cierre || '—')}${r.cerradaPor ? ' por ' + esc(r.cerradaPor) : ''}`;
}
/** El «2/10» de una encuesta (Sí sobre las contestadas), con el color del semáforo. */
export function semChipHTML(e, pre = '') {
  const s = camEncSemaforo(e);
  if (!s.nivel) return `<span class="muted">${pre}—</span>`;
  return `<span data-cheq-sem="${s.nivel.k}" title="${s.si} de ${s.n} preguntas contestadas salieron «Sí» · ${s.nivel.t}" style="display:inline-block;margin:1px;padding:1px 6px;border-radius:9px;color:#fff;font-weight:700;white-space:nowrap;background:${s.nivel.col}">${pre}${s.si}/${s.n}</span>`;
}
const leyendaHTML = () => `<span class="cheq-sem-ley" style="display:inline-flex;gap:10px;flex-wrap:wrap;align-items:center;font-size:11px">${CAM_SEMAFORO.map((n) => `<span><span style="display:inline-block;width:11px;height:11px;border-radius:3px;vertical-align:-1px;background:${n.col}"></span> ${esc(n.t)}</span>`).join('')}</span>`;

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const pad = (n) => String(n).padStart(2, '0');
/** El calendario: un mes por cuadrícula (lunes a domingo); cada día, cuántas encuestas y el «2/10» de cada tanque.
 *  Tocar un día lo escoge (filtra la tabla de abajo); tocarlo otra vez, lo suelta. Una encuesta con la «Fecha» vacía o
 *  ilegible no tiene día: se dice cuántas hay (punto 9, 2026-12-28, usuario). Antes, junto a una válida, el recorrido de los
 *  meses no terminaba nunca y colgaba la página. */
export function calendarioHTML(tanques, fechaSel = '') {
  const porDia = new Map();
  let sinFecha = 0;
  tanques.forEach((t) => t.encuestas.forEach((e) => {
    if (!/^\d{4}-(0[1-9]|1[0-2])-\d{2}$/.test(e.fecha || '')) { sinFecha++; return; }
    if (!porDia.has(e.fecha)) porDia.set(e.fecha, []);
    porDia.get(e.fecha).push({ t, e });
  }));
  const fechas = [...porDia.keys()].sort();
  const nota = sinFecha ? `<div class="sv-modal-note" data-cheq-sinfecha>⚠ ${sinFecha} encuesta(s) sin fecha legible: están en la tabla.</div>` : '';
  if (!fechas.length) return nota || '<div class="muted" style="font-size:12px">Sin encuestas todavía.</div>';
  const meses = [];
  let [y, m] = fechas[0].split('-').map(Number);
  const [yz, mz] = fechas[fechas.length - 1].split('-').map(Number);
  while (y < yz || (y === yz && m <= mz)) { meses.push([y, m]); m++; if (m > 12) { m = 1; y++; } }
  const cab = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((d) => `<div style="text-align:center;font-size:10px;font-weight:700;color:#64748b">${d}</div>`).join('');
  return meses.map(([yy, mm]) => {
    const dias = new Date(Date.UTC(yy, mm, 0)).getUTCDate();
    const hueco = (new Date(Date.UTC(yy, mm - 1, 1)).getUTCDay() + 6) % 7;   // lunes = 0
    let celdas = '<div></div>'.repeat(hueco);
    for (let d = 1; d <= dias; d++) {
      const f = `${yy}-${pad(mm)}-${pad(d)}`;
      const del = (porDia.get(f) || []).slice().sort((a, b) => a.t.tanque - b.t.tanque);
      const elegido = f === fechaSel;
      const borde = elegido ? '2px solid #0f766e' : '1px solid #e2e8f0';
      if (!del.length) { celdas += `<div data-cheq-cal="${f}" style="min-height:54px;border:${borde};border-radius:6px;padding:3px;font-size:10px;color:#94a3b8">${d}</div>`; continue; }
      celdas += `<button type="button" data-cheq-dia="${f}" title="${f} · ${del.length} encuesta(s)" style="min-height:54px;border:${borde};border-radius:6px;padding:3px;text-align:left;background:${elegido ? '#ccfbf1' : '#f0fdfa'};cursor:pointer;font:inherit">`
        + `<div style="display:flex;justify-content:space-between;font-size:10px"><b>${d}</b><span class="muted" data-cheq-n>${del.length} enc.</span></div>`
        + `<div style="font-size:10px;line-height:1.5">${del.map((x) => semChipHTML(x.e.e, camTqLbl(x.t.tanque).replace(/^TQ\s*/, 'T') + ' ')).join('')}</div></button>`;
    }
    return `<div style="margin-bottom:10px"><div style="font-weight:700;font-size:12px;color:#0f766e;margin-bottom:4px">${MESES[mm - 1]} ${yy}</div>
      <div data-cheq-mes="${yy}-${pad(mm)}" style="display:grid;grid-template-columns:repeat(7,minmax(70px,1fr));gap:3px;overflow-x:auto">${cab}${celdas}</div></div>`;
  }).join('') + '<div class="sv-modal-note">Cada día: cuántas encuestas se llenaron y, por tanque, cuántas preguntas salieron «Sí» sobre las contestadas. Toca un día para ver sólo sus encuestas.</div>' + nota;
}
/** La tabla de encuestas (de la más nueva a la más vieja): cada pregunta, «Resp.» y «%» bajo su encabezado. */
export function encuestasTablaHTML(filas, conTanque = false) {
  if (!filas.length) return '<div class="muted" style="font-size:12px">Sin encuestas.</div>';
  const c = 'style="text-align:center"';
  const head = `<tr><th rowspan="2">Fecha</th>${conTanque ? '<th rowspan="2">Tanque</th>' : ''}<th rowspan="2">Sí / contestadas</th>${CAM_ITEMS.map((it) => `<th colspan="2" ${c} title="${esc(it.t)}">${esc(it.c)}</th>`).join('')}<th rowspan="2">Revisó micro.</th><th rowspan="2">Observaciones</th><th rowspan="2">Firma</th></tr>`
    + `<tr>${CAM_ITEMS.map(() => `<th ${c}>Resp.</th><th ${c}>%</th>`).join('')}</tr>`;
  const cuerpo = filas.map(({ t, e: x }) => {
    const obs = CAM_BLOQUES.map((b) => (x.e.obs[b.b] ? `${esc(b.t.replace(/^\d+\.\s*/, ''))}: ${esc(x.e.obs[b.b])}` : '')).filter(Boolean).join(' · ');
    return `<tr><td style="white-space:nowrap">${esc(x.fecha)} ${esc(x.hora)}</td>${conTanque ? `<td style="white-space:nowrap">${camTqLbl(t.tanque)} <span class="muted">C${esc(t.corrida)}</span></td>` : ''}<td ${c}>${semChipHTML(x.e)}</td>${CAM_ITEMS.map((it) => `<td ${c}>${celdaResp(x.e, it)}</td><td ${c}>${celdaPct(x.e, it)}</td>`).join('')}<td>${esc(x.e.revisoMicro || '—')}</td><td>${obs || '—'}</td><td>${camFirmaSVG(x.e.firma, 30) || '—'}</td></tr>`;
  }).join('');
  return `<div style="overflow-x:auto"><table class="sv-table" data-cheq-tabla style="font-size:11px"><thead>${head}</thead><tbody>${cuerpo}</tbody></table></div>`;
}

export const CHEQ_TODOS = '*';
/** Cuerpo del modal para el estado elegido: chequeador, tanque (o todos, por defecto) y un día (vacío = todos). */
export function chequeadorCuerpoHTML(seg, sel = {}) {
  if (!seg.length) return '<div class="muted" style="padding:12px">Ningún chequeador escogió tanques de este módulo todavía.</div>';
  const quien = seg.find((p) => p.nombre === sel.nombre) || seg[0];
  const uno = quien.tanques.find((t) => t.corrida + '|' + t.tanque === sel.tanque) || null;
  const tanques = uno ? [uno] : quien.tanques;
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(sel.fecha || '') ? sel.fecha : '';
  const optsP = seg.map((p) => `<option value="${esc(p.nombre)}"${p === quien ? ' selected' : ''}>${esc(p.nombre)} (${p.tanques.length})</option>`).join('');
  const optsT = `<option value="${CHEQ_TODOS}"${uno ? '' : ' selected'}>Todos los tanques</option>` + quien.tanques.map((t) => {
    const k = t.corrida + '|' + t.tanque;
    return `<option value="${esc(k)}"${t === uno ? ' selected' : ''}>${camTqLbl(t.tanque)} · C${esc(t.corrida)} (${t.encuestas.length})</option>`;
  }).join('');
  const lista = quien.tanques.map((t) => `<li><b>${camTqLbl(t.tanque)}</b> · C${esc(t.corrida)} · ${estadoReserva(t.reserva)} · ${t.encuestas.length} encuesta(s)</li>`).join('');
  const filas = tanques.flatMap((t) => t.encuestas.filter((e) => !fecha || e.fecha === fecha).map((e) => ({ t, e })))
    .sort((a, b) => (a.e.fecha !== b.e.fecha ? (a.e.fecha < b.e.fecha ? 1 : -1) : a.t.tanque - b.t.tanque));
  const titulo = (uno ? `Encuestas de ${camTqLbl(uno.tanque)} · C${esc(uno.corrida)}` : 'Encuestas de todos sus tanques') + (fecha ? ` · ${esc(fecha)}` : '');
  return `<div class="sv-micro-filters" style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between">
      <span style="display:inline-flex;flex-wrap:wrap;gap:10px;align-items:center">
        <label class="sv-modal-datelbl">Chequeador <select class="sv-modal-select" data-cheq-quien>${optsP}</select></label>
        <label class="sv-modal-datelbl">Tanque <select class="sv-modal-select" data-cheq-tq>${optsT}</select></label>
        <label class="sv-modal-datelbl">Día <input type="date" class="sv-modal-select" data-cheq-fecha value="${esc(fecha)}"></label>
        <button type="button" class="sv-modal-select" data-cheq-todo${fecha ? '' : ' disabled'}>Todos los días</button>
      </span>
      ${leyendaHTML()}
    </div>
    <ul style="font-size:12px;margin:8px 0 12px 18px">${lista}</ul>
    <div class="sv-section-title">Seguimiento por día</div>
    ${calendarioHTML(tanques, fecha)}
    <div class="sv-section-title" style="margin-top:14px">${titulo}</div>
    ${encuestasTablaHTML(filas, !uno)}`;
}

/** El overlay, cerrado; lo abre `[data-cheq-open]`. */
export function chequeadorModalHTML(mod) {
  return `<div class="sv-modal" id="svCheqModal" data-cheqmodal>
    <div class="sv-modal-card lv-fs-card">
      <div class="sv-modal-head">
        <span class="sv-modal-title">🦐 Chequeador — ${esc(mod)}</span>
        <button class="sv-modal-x" data-cheq-close aria-label="Cerrar">✕</button>
      </div>
      <div class="sv-modal-body" id="svCheqBody"></div>
    </div>
  </div>`;
}

/** Cablea el modal: al abrirlo pinta el primer chequeador con todos sus tanques; los filtros y el calendario repintan. */
export function cablearChequeador(root, overlay, seg) {
  if (!overlay) return null;
  const body = overlay.querySelector('#svCheqBody');
  const sel = {};
  const pintar = () => { if (body) body.innerHTML = chequeadorCuerpoHTML(seg, sel); };
  overlay.addEventListener('change', (e) => {
    const t = e.target;
    if (!t.matches) return;
    if (t.matches('[data-cheq-quien]')) { sel.nombre = t.value; sel.tanque = ''; pintar(); }
    else if (t.matches('[data-cheq-tq]')) { sel.tanque = t.value === CHEQ_TODOS ? '' : t.value; pintar(); }
    else if (t.matches('[data-cheq-fecha]')) { sel.fecha = t.value || ''; pintar(); }
  });
  overlay.addEventListener('click', (e) => {
    const dia = e.target.closest && e.target.closest('[data-cheq-dia]');
    if (dia) { const f = dia.getAttribute('data-cheq-dia'); sel.fecha = sel.fecha === f ? '' : f; pintar(); return; }
    if (e.target.closest && e.target.closest('[data-cheq-todo]')) { sel.fecha = ''; pintar(); }
  });
  return bindModal(root, overlay, {
    openSel: '[data-cheq-open]', closeSel: '[data-cheq-close]',
    onOpen: () => { sel.nombre = ''; sel.tanque = ''; sel.fecha = ''; pintar(); },
  });
}

/** Lo que necesita la vista del módulo: el seguimiento y cuántos tanques hay escogidos. */
export function chequeadorParaModulo(mod, corrida, rows = store.globalData) {
  const seg = chequeadorSeguimiento(chequeadorDelModulo(rows, mod, corrida));
  return { seg, nTanques: seg.reduce((n, p) => n + p.tanques.length, 0) };
}
