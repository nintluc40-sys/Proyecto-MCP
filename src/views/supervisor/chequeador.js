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
  camModLbl, camCorr, camTqLbl, camReservas, camEncuestaDesdeFila, camEncResumen,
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
const colorSi = (n) => (n === 0 ? '#16a34a' : n <= 2 ? '#ca8a04' : n <= 4 ? '#ea580c' : '#dc2626');
function celdaResp(e, it) {
  const v = e.r[it.k];
  if (v === 'Sí') return `<b style="color:#dc2626">Sí${e.p[it.k] !== '' ? ' ' + esc(e.p[it.k]) + ' %' : ''}</b>`;
  if (v === 'No') return '<span style="color:#16a34a">No</span>';
  return v ? `<span class="muted">${esc(v)}</span>` : '—';
}
function estadoReserva(r) {
  if (!r) return '<span class="muted">sin reserva</span>';
  if (r.estado === CAM_ESTADO.activa) return `activa desde ${esc(r.fecha)}`;
  return `${esc(r.estado.toLowerCase())} el ${esc(r.cierre || '—')}${r.cerradaPor ? ' por ' + esc(r.cerradaPor) : ''}`;
}

/** La línea de tiempo de un chequeador: fechas × tanques, cada celda = cuántos «Sí» y el mayor %. */
function matrizHTML(p) {
  const fechas = [...new Set(p.tanques.flatMap((t) => t.encuestas.map((e) => e.fecha)))].sort();
  if (!fechas.length) return '<div class="muted" style="font-size:12px">Sin encuestas todavía.</div>';
  const head = `<tr><th>Tanque</th>${fechas.map((f) => `<th>${esc(f.slice(5))}</th>`).join('')}</tr>`;
  const filas = p.tanques.map((t) => {
    const porF = new Map(t.encuestas.map((e) => [e.fecha, e]));
    return `<tr><td style="white-space:nowrap"><b>${camTqLbl(t.tanque)}</b> <span class="muted">C${esc(t.corrida)}</span></td>${fechas.map((f) => {
      const e = porF.get(f);
      if (!e) return '<td class="muted" style="text-align:center">·</td>';
      const s = camEncResumen(e.e);
      return `<td style="text-align:center;color:#fff;background:${colorSi(s.si)}" title="${s.si} ítem(s) con Sí${s.max !== null ? ' · máx. ' + s.max + ' %' : ''}">${s.si}${s.max !== null ? `<br><small>${s.max}%</small>` : ''}</td>`;
    }).join('')}</tr>`;
  }).join('');
  return `<div style="overflow-x:auto"><table class="sv-table" style="font-size:12px"><thead>${head}</thead><tbody>${filas}</tbody></table></div>
    <div class="sv-modal-note">Cada celda: cuántos ítems salieron «Sí» ese día (y el mayor %). Verde = ninguno.</div>`;
}
function detalleHTML(t) {
  if (!t.encuestas.length) return '<div class="muted" style="font-size:12px">Sin encuestas.</div>';
  const filas = t.encuestas.slice().reverse().map((x) => {
    const obs = CAM_BLOQUES.map((b) => (x.e.obs[b.b] ? `${esc(b.t.replace(/^\d+\.\s*/, ''))}: ${esc(x.e.obs[b.b])}` : '')).filter(Boolean).join(' · ');
    return `<tr><td style="white-space:nowrap">${esc(x.fecha)} ${esc(x.hora)}</td>${CAM_ITEMS.map((it) => `<td>${celdaResp(x.e, it)}</td>`).join('')}<td>${esc(x.e.revisoMicro || '—')}</td><td>${obs || '—'}</td><td>${camFirmaSVG(x.e.firma, 30) || '—'}</td></tr>`;
  }).join('');
  return `<div style="overflow-x:auto"><table class="sv-table" style="font-size:11px"><thead><tr><th>Fecha</th>${CAM_ITEMS.map((it) => `<th title="${esc(it.t)}">${esc(it.c)}</th>`).join('')}<th>Revisó micro.</th><th>Observaciones</th><th>Firma</th></tr></thead><tbody>${filas}</tbody></table></div>`;
}

/** Cuerpo del modal para el estado elegido (chequeador y tanque). */
export function chequeadorCuerpoHTML(seg, sel = {}) {
  if (!seg.length) return '<div class="muted" style="padding:12px">Ningún chequeador escogió tanques de este módulo todavía.</div>';
  const quien = seg.find((p) => p.nombre === sel.nombre) || seg[0];
  const tq = quien.tanques.find((t) => t.corrida + '|' + t.tanque === sel.tanque) || quien.tanques[0];
  const optsP = seg.map((p) => `<option value="${esc(p.nombre)}"${p === quien ? ' selected' : ''}>${esc(p.nombre)} (${p.tanques.length})</option>`).join('');
  const optsT = quien.tanques.map((t) => {
    const k = t.corrida + '|' + t.tanque;
    return `<option value="${esc(k)}"${t === tq ? ' selected' : ''}>${camTqLbl(t.tanque)} · C${esc(t.corrida)} (${t.encuestas.length})</option>`;
  }).join('');
  const lista = quien.tanques.map((t) => `<li><b>${camTqLbl(t.tanque)}</b> · C${esc(t.corrida)} · ${estadoReserva(t.reserva)} · ${t.encuestas.length} encuesta(s)</li>`).join('');
  return `<div class="sv-micro-filters">
      <label class="sv-modal-datelbl">Chequeador <select class="sv-modal-select" data-cheq-quien>${optsP}</select></label>
      <label class="sv-modal-datelbl">Tanque <select class="sv-modal-select" data-cheq-tq>${optsT}</select></label>
    </div>
    <ul style="font-size:12px;margin:8px 0 12px 18px">${lista}</ul>
    <div class="sv-section-title">Seguimiento por día</div>
    ${matrizHTML(quien)}
    <div class="sv-section-title" style="margin-top:14px">Encuestas de ${camTqLbl(tq.tanque)} · C${esc(tq.corrida)}</div>
    ${detalleHTML(tq)}`;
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

/** Cablea el modal: al abrirlo pinta el primer chequeador; los dos selectores repintan el cuerpo. */
export function cablearChequeador(root, overlay, seg) {
  if (!overlay) return null;
  const body = overlay.querySelector('#svCheqBody');
  const sel = {};
  const pintar = () => { if (body) body.innerHTML = chequeadorCuerpoHTML(seg, sel); };
  overlay.addEventListener('change', (e) => {
    const t = e.target;
    if (t.matches && t.matches('[data-cheq-quien]')) { sel.nombre = t.value; sel.tanque = ''; pintar(); }
    else if (t.matches && t.matches('[data-cheq-tq]')) { sel.tanque = t.value; pintar(); }
  });
  return bindModal(root, overlay, {
    openSel: '[data-cheq-open]', closeSel: '[data-cheq-close]',
    onOpen: () => { sel.nombre = ''; sel.tanque = ''; pintar(); },
  });
}

/** Lo que necesita la vista del módulo: el seguimiento y cuántos tanques hay escogidos. */
export function chequeadorParaModulo(mod, corrida, rows = store.globalData) {
  const seg = chequeadorSeguimiento(chequeadorDelModulo(rows, mod, corrida));
  return { seg, nTanques: seg.reduce((n, p) => n + p.tanques.length, 0) };
}
