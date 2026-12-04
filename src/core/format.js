/* ============================================================
   FORMATO + SEMÁFOROS
   Lógica de clasificación portada fielmente del original.
   ============================================================ */
import { THRESHOLDS } from '../config.js';

export function pct(num, dec = 1) {
  if (num === null || num === undefined || isNaN(num)) return '—';
  return num.toFixed(dec) + '%';
}

/** Población entera con separador de miles es-EC; "—" para nulo/NaN/negativo.
 *  `isNaN` es imprescindible: `NaN < 0` es false, así que sin esa guarda un NaN
 *  se colaba hasta `Math.round(NaN).toLocaleString()` y se pintaba el texto "NaN".
 *  A32 (2026-11-06, usuario: «Mostrar 0»): el 0 se ve «0». Antes daba «—», como un tanque sin dato, y un tanque
 *  vaciado o agrupado (población 0 de verdad: el código usa null para «sin dato») no se distinguía. Las sumas que
 *  quieren «—» con 0 ya lo piden con `|| null`. */
export function fmtPop(v) {
  return (v === null || v === undefined || isNaN(v) || v < 0) ? '—' : Math.round(v).toLocaleString('es-EC');
}

const inRange = ([a, b], v) => v >= a && v <= b;
const inAny = (ranges, v) => ranges.some((r) => inRange(r, v));

/* Sin dato = null, undefined o NaN. Los tres semáforos de abajo y `wqiBand` deciden
   por comparaciones (`>=`, `inRange`), y TODAS son false frente a NaN: sin esta guarda
   un valor no numérico caía al peor nivel ('grave' / 'critico') y pintaba una alarma
   roja donde no hay medición. `larviZone` ya lo hacía así; esto cierra la clase entera.
   Hoy no llega NaN (parseNum devuelve null, avg lo filtra y survival protege la
   división), así que ningún valor mostrado cambia: es una red para lo que venga. */
const noData = (v) => v === null || v === undefined || isNaN(v);

/* ---- Semáforo Supervivencia (mayor = mejor) ---- */
export function svLevel(v) {
  if (noData(v)) return 'sin';
  const t = THRESHOLDS.sv;
  if (v >= t.excelente) return 'excelente';
  if (v >= t.bueno) return 'bueno';
  if (v >= t.malo) return 'malo';
  return 'grave';
}

/* ---- Semáforo Oxígeno disuelto ---- */
export function odLevel(v) {
  if (noData(v)) return 'sin';
  const t = THRESHOLDS.od;
  if (inRange(t.optimo, v)) return 'excelente';
  if (inAny(t.bueno, v)) return 'bueno';
  if (inAny(t.malo, v)) return 'malo';
  return 'grave';
}

/* ---- Semáforo Temperatura ---- */
export function tmpLevel(v) {
  if (noData(v)) return 'sin';
  const t = THRESHOLDS.tmp;
  if (inRange(t.optimo, v)) return 'excelente';
  if (inAny(t.bueno, v)) return 'bueno';
  if (inAny(t.malo, v)) return 'malo';
  return 'grave';
}

const LEVEL_COLOR = {
  excelente: 'var(--c-excelente)',
  bueno: 'var(--c-bueno)',
  malo: 'var(--c-malo)',
  grave: 'var(--c-grave)',
  sin: 'var(--c-sin-dato)',
};
const LEVEL_LABEL = {
  excelente: 'Excelente', bueno: 'Bueno', malo: 'Regular', grave: 'Grave', sin: 'Sin datos',
};
export const levelColor = (lvl) => LEVEL_COLOR[lvl] || LEVEL_COLOR.sin;
export const levelLabel = (lvl) => LEVEL_LABEL[lvl] || LEVEL_LABEL.sin;

/* ---- Semáforo Larvicultura / Calidad Larvaria (escala 0–100, menor = mejor) ---- */
export function larviZone(v) {
  if (v === null || v === undefined || isNaN(v)) return 'sin';
  if (v <= 25) return 'optimo';
  if (v <= 50) return 'atencion';
  if (v <= 75) return 'alerta';
  return 'critico';
}
/* Decisión del usuario (2026-12-03, «La del histograma, en todo») · la DEFORMIDAD (clave 'def') no se juzga en la escala
   0–100: un 8 % salía «Óptimo» en el Diagnóstico y «Alerta» en el histograma. Manda la escala del histograma, la que el
   usuario confirmó el 2026-07-23: 0–2 Óptimo · 3–5 Atención · 6–10 Alerta · >10 Crítico (`HIST_CFG.deformidad` de
   larvicultura/extra.js la lee de aquí). Las demás variables siguen con 0–100. El Supervisor la usa también
   desde el 04-12 (usuario: «Igual que Larvicultura»): objetivo ≤ 2 % y gravedad media 3–5 %, alta > 5 % (`params.js`; antes «< 5»). */
export const DEFORMIDAD_CORTES = [2, 5, 10];
/** La zona de una variable de calidad: la Deformidad con su escala; las demás, `larviZone`. */
export function larviZoneOf(v, key) {
  if (key !== 'def') return larviZone(v);
  if (v === null || v === undefined || isNaN(v)) return 'sin';
  const [a, b, c] = DEFORMIDAD_CORTES;
  return v <= a ? 'optimo' : v <= b ? 'atencion' : v <= c ? 'alerta' : 'critico';
}
// Paleta unificada "Acuícola" (ver views/larvicultura/palette.js · SEM).
const LARVI_COLOR = {
  optimo: '#2E9E5B', atencion: '#F4B740', alerta: '#EF7D3B', critico: '#E0413E', sin: '#cfd8dc',
};
const LARVI_LABEL = {
  optimo: 'Óptimo', atencion: 'Atención', alerta: 'Alerta', critico: 'Crítico', sin: '—',
};
/* `key` (opcional): la clave de la variable, para que la Deformidad use su escala (ver `larviZoneOf`). Sin ella, 0–100. */
export const larviColor = (v, key) => LARVI_COLOR[larviZoneOf(v, key)];
export const larviBg = (v, key) => {
  const z = larviZoneOf(v, key);
  const map = {
    optimo: 'rgba(46,158,91,.12)', atencion: 'rgba(244,183,64,.16)',
    alerta: 'rgba(239,125,59,.16)', critico: 'rgba(224,65,62,.16)', sin: 'rgba(207,216,220,.2)',
  };
  return map[z];
};
export const larviLabel = (v, key) => LARVI_LABEL[larviZoneOf(v, key)];

/* ---- Banda del WQI · calidad de agua (escala 0–100, MAYOR = mejor) ----
   Definición única compartida por Microbiología, Supervisor y Visitante: antes
   vivía copiada en las tres vistas y los umbrales estaban además disueltos en
   los anchos de arco del medidor de Visitante, donde ningún grep los hallaba.
   `sev` son tokens de CSS; quien necesite hex (un <canvas> no resuelve var())
   mapea desde `sev` en su propia capa de presentación. */
export function wqiBand(wqi) {
  if (noData(wqi)) return { sev: 'sin-rango', label: 'Sin datos' };
  const t = THRESHOLDS.wqi;
  if (wqi >= t.optimo) return { sev: 'optimo', label: 'Óptimo' };
  if (wqi >= t.vigilancia) return { sev: 'vigilancia', label: 'Vigilancia' };
  if (wqi >= t.deficiente) return { sev: 'fuera', label: 'Deficiente' };
  return { sev: 'critico', label: 'Crítico' };
}

/** Tramos contiguos de las bandas del WQI, ascendentes de 0 a 100.
 *  Existe para que un medidor pueda pintar sus zonas SIN volver a escribir los
 *  umbrales: derivarlos aquí es lo que impide que las zonas de color y la
 *  etiqueta de la aguja se desincronicen al mover un corte. */
export function wqiSpans() {
  const t = THRESHOLDS.wqi;
  return [
    { sev: 'critico', from: 0, to: t.deficiente },
    { sev: 'fuera', from: t.deficiente, to: t.vigilancia },
    { sev: 'vigilancia', from: t.vigilancia, to: t.optimo },
    { sev: 'optimo', from: t.optimo, to: 100 },
  ];
}

/** Escapa texto para inserción segura en HTML. */
export function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
