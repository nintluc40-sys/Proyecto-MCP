/* ============================================================
   🔎 CALIDAD · la vista del MCP (2026-12-28, usuario: «una nueva vista tal como Maduración»)

   Una entrada del menú con sus secciones. Hoy, 🧰 Equipos. Cuando existan las fichas de Calidad de Larvicultura y de
   Maduración (planteadas el 2026-12-11), entran como una fila más de SECCIONES; el selector sale solo al haber dos.
   La ven Supervisor, Gerencia y Administrativo (decisión del 2026-12-11).
   ============================================================ */
import { store } from '../../core/store.js';
import { destroyAllCharts } from '../../core/charts.js';
import { equiposView, enlazarEquipos } from './equipos.view.js';
import './calidad.css';

export const SECCIONES = [{ clave: 'equipos', etiqueta: '🧰 Equipos', pinta: equiposView, enlaza: enlazarEquipos }];
const estado = { seccion: 'equipos' };

export function calidadView(root) {
  if (!store.globalData.length) {
    root.innerHTML = '<div class="empty-state">📡 Conectando… cargando datos del sistema.</div>';
    return;
  }
  destroyAllCharts();
  const s = SECCIONES.find((x) => x.clave === estado.seccion) || SECCIONES[0];
  root.innerHTML = `<div class="cq"><div class="cq-tit">🔎 Calidad</div>${SECCIONES.length > 1
    ? `<div class="cq-chips" role="group" aria-label="Sección de Calidad">${SECCIONES.map((x) => `<button type="button" class="cq-chip${x === s ? ' is-on' : ''}" aria-pressed="${x === s}" data-cq-sec="${x.clave}">${x.etiqueta}</button>`).join('')}</div>` : ''}<div class="cq-cuerpo"></div></div>`;
  s.pinta(root.querySelector('.cq-cuerpo'), store.globalData);
  if (root._calBound) return;
  root._calBound = true;
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-cq-sec]');
    if (b) { estado.seccion = b.dataset.cqSec; calidadView(root); }
  });
  SECCIONES.forEach((x) => x.enlaza(root, () => calidadView(root), () => store.globalData));
}
