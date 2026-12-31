/* ============================================================
   LARVICULTURA · estado por sección (franjas-semáforo) + edad de
   cultivo (DOC) y estadío esperado. Funciones puras, testeables.
   Escala de calidad 0–100, MENOR = MEJOR (larviZone); la Deformidad, con la de su histograma (larviZoneOf, 03-12).
   ============================================================ */
import { getField, F } from '../../core/fields.js';
import { parseAnyDate, finDeHoy } from '../../core/dates.js';
import { larviZoneOf, larviLabel } from '../../core/format.js';
import { tankColorInfo } from '../../core/aguaColor.js';

/* Punto 8 (pauta del 12-11, usuario: «Gris "Sin datos"») · `sin`: no hay NADA que juzgar. Antes esas franjas salían en
   verde, «✅ Normal», y un tanque sin un solo registro parecía sano; el verde es para lo medido y en rango. */
const SEM = {
  verde: { icon: '✅', label: 'Normal' },
  ambar: { icon: '⚠️', label: 'Revisar' },
  rojo:  { icon: '🔴', label: 'Alerta' },
  sin:   { icon: '⚪', label: 'Sin datos' },
};
export const semMeta = (level) => SEM[level] || SEM.verde;

const ZORD = { optimo: 0, atencion: 1, alerta: 2, critico: 3, sin: -1 };

/** Diagnóstico: nivel según las zonas de las variables de calidad del estadío. */
export function diagSemaforo(last, vars) {
  const zones = vars
    .map((v) => ({ v, z: larviZoneOf(last ? last[v.key] : null, v.key) }))
    .filter((x) => x.z !== 'sin');
  if (!zones.length) return { level: 'sin', detail: 'Sin datos de calidad' };
  const crit = zones.filter((x) => x.z === 'critico').length;
  const alert = zones.filter((x) => x.z === 'alerta').length;
  const aten = zones.filter((x) => x.z === 'atencion').length;
  const level = (crit >= 1 || alert >= 2) ? 'rojo' : (alert >= 1 || aten >= 2) ? 'ambar' : 'verde';
  const peor = [...zones].sort((a, b) => ZORD[b.z] - ZORD[a.z])[0];
  const optimo = zones.filter((x) => x.z === 'optimo').length;
  const detail = `${optimo}/${zones.length} en óptimo`
    + (peor && peor.z !== 'optimo' ? ` · peor: ${peor.v.label} (${larviLabel(last[peor.v.key], peor.v.key)})` : '');
  return { level, detail };
}

/** Población: la pérdida acumulada frente a lo NORMAL de la planta ese mismo día de cultivo (`ref`, de
 *  `referenciaPoblacion`): rojo si va peor que 9 de cada 10 corridas (p90), ámbar si peor que 3 de
 *  cada 4 (p75); nunca ámbar por debajo de 5 % ni rojo por debajo de 10 % (`POP_MINIMO`: los primeros
 *  días casi nadie recuenta y lo normal es 0 %, así que un 1 % sería «peor que 9 de cada 10»).
 *  2026-10-30 (usuario: «Ajustarlo por etapa», «Sí, con mínimo 5 % y 10 %»). Antes eran 20 % / 40 %
 *  fijos, del sistema original y SIN fuente (ni laboratorio ni bibliografía): medido en el libro,
 *  la pérdida crece con los días de cultivo y, con cifras fijas, el color decía cuánto había avanzado
 *  la corrida, no si iba mal. Se quedan sólo cuando la planta no
 *  tiene historia suficiente (`ref` null). Cuando el laboratorio dé sus cifras, mandan ellas. */
export const POP_MINIMO = { ambar: 5, rojo: 10 };
export function popSemaforo(pStats, ref) {
  if (!pStats || !pStats.validTanks || !(pStats.totalInit > 0)) return { level: 'sin', detail: 'Sin población válida' };
  const loss = (pStats.totalInit - pStats.totalCurr) / pStats.totalInit * 100;
  const tanques = ` · ${pStats.validTanks} tanque(s)`;
  if (!ref) {
    const level = loss > 40 ? 'rojo' : loss > 20 ? 'ambar' : 'verde';
    return { level, detail: `Pérdida acumulada ${loss.toFixed(1)}% · sin historia suficiente: umbral fijo 20% / 40%${tanques}` };
  }
  const ambar = Math.max(ref.p75, POP_MINIMO.ambar), rojo = Math.max(ref.p90, POP_MINIMO.rojo);
  const level = loss > rojo ? 'rojo' : loss > ambar ? 'ambar' : 'verde';
  const dia = ref.dia === ref.diaCorrida ? `día ${ref.dia}` : `día ${ref.diaCorrida} (referencia del día ${ref.dia})`;
  const minimo = ref.p75 < POP_MINIMO.ambar || ref.p90 < POP_MINIMO.rojo ? ` (mínimo ${POP_MINIMO.ambar}% / ${POP_MINIMO.rojo}%)` : '';
  return { level, detail: `Pérdida acumulada ${loss.toFixed(1)}% · ${dia}: de ${ref.n} corridas, 3 de cada 4 perdían hasta ${ref.p75.toFixed(1)}% y 9 de cada 10 hasta ${ref.p90.toFixed(1)}%${minimo}${tanques}` };
}

/** Manejo de agua: nivel según el % Espuma, el % Suciedad y el Color del agua del ÚLTIMO DÍA con registro (`ult`, de `buildMgmt`).
 *  Punto 10 (2026-12-31, usuario: «Sólo el último día»): antes, el último valor medido de cada variable, aunque fuera de días antes,
 *  y el mismo tanque salía en alerta aquí y «Sin datos» en el Supervisor, que juzga sólo ese día desde el 28-12.
 *  Espuma: ámbar desde 10, rojo desde 15 (venía del sistema original sin confirmar; CONFIRMADO por el usuario el
 *  2026-12-03: «Confirmar 10 / 15»).
 *  Suciedad (punto 28, pauta 24-11; usuario 25-11: «5/15/30», «≤5 verde · 6–30 ámbar · >30 rojo»): la escala del
 *  histograma de `extra.js` (`HIST_CFG.suciedad`). Las dos en ámbar a la vez → rojo, como antes.
 *  Color (usuario 2026-12-03: «Los dos: color anómalo = ámbar»): un color que no es de la paleta normal (`tankColorInfo`,
 *  core/aguaColor.js) pone ÁMBAR; antes aquí no contaba y en el Supervisor ponía rojo. No sube a rojo por sí solo.
 *  ⚠ La misma regla está en `supervisor/params.js` (`waterSemaforo`): cambiarlas juntas. Desde el 2026-12-18 las ata
 *  `supervisor/semaforoAgua.paridad.test.js`, que se pone roja si una cambia sin la otra. */
const SUC_AMBAR = 5, SUC_ROJO = 30;   // ámbar POR ENCIMA de 5, rojo POR ENCIMA de 30
export function aguaSemaforo(ult) {
  if (!ult) return { level: 'sin', detail: 'Sin variables de manejo' };
  const esp = ult.espuma, suc = ult.suciedad, rec = ult.recambio;
  const ci = ult.color ? tankColorInfo(ult.color) : null;
  const fmt = (x) => (x == null ? '—' : x.toFixed(1) + '%');
  if (esp == null && suc == null && !ci) return { level: 'sin', detail: `Sin espuma, suciedad ni color el último día · Recambio ${fmt(rec)}` };   // el recambio no se juzga
  const espBad = esp != null && esp >= 10, sucBad = suc != null && suc > SUC_AMBAR, colorBad = !!ci && ci.level === 'warn';
  const level = ((espBad && sucBad) || (esp != null && esp >= 15) || (suc != null && suc > SUC_ROJO)) ? 'rojo'
    : (espBad || sucBad || colorBad) ? 'ambar' : 'verde';
  return { level, detail: `Espuma ${fmt(esp)} · Suciedad ${fmt(suc)} · Recambio ${fmt(rec)}${ci ? ` · Color ${ci.name}${colorBad ? ' (anómalo)' : ''}` : ''}` };
}

/* ---- Edad de cultivo (DOC) + estadío esperado ----
   CRONOGRAMA real del laboratorio: UN estadío por día desde N5 = día 1
   (N5·Z1·Z2·Z3·M1·M2·M3 = días 1–7; PL1 = día 8, PLk = día 7+k).
   ⚠ 2026-09-21 · decía «ajustable a los tiempos reales del laboratorio en la validación», y esa
   validación no se ha hecho: este cronograma es el del sistema original, un estadío por día, y
   nadie lo ha contrastado con los tiempos reales. Se usa para decir qué estadío se ESPERA, no para
   corregir el observado, así que no falsea ningún dato; pero es un supuesto, no una medición. */
const STAGE_RANK = { N: 0, Z1: 1, Z2: 2, Z3: 3, M1: 4, M2: 5, M3: 6 };
const CRONO = [
  { upto: 1, stage: 'N5' }, { upto: 2, stage: 'Z1' }, { upto: 3, stage: 'Z2' },
  { upto: 4, stage: 'Z3' }, { upto: 5, stage: 'M1' }, { upto: 6, stage: 'M2' }, { upto: 7, stage: 'M3' },
];

/** Estadío esperado para un DOC dado (PL crece 1/día a partir del día 8). */
export function expectedStage(doc) {
  if (doc == null || isNaN(doc)) return null;
  for (const c of CRONO) if (doc <= c.upto) return c.stage;
  return 'PL' + Math.max(1, doc - 7);
}

/** Rango ordinal de un estadío (para comparar adelanto/atraso). */
export function stageRank(s) {
  if (!s) return -1;
  const u = String(s).toUpperCase().replace(/\s+/g, '');
  if (STAGE_RANK[u] != null) return STAGE_RANK[u];
  const pl = u.match(/^PL0*(\d+)/);
  if (pl) return 7 + Number(pl[1]);
  if (u.startsWith('PL')) return 8;
  if (u.startsWith('Z')) return 1;
  if (u.startsWith('M')) return 4;
  if (u.startsWith('N')) return 0;
  return -1;
}

/** DOC (días de cultivo), estadío actual y esperado, y si va adelantado/atrasado. Sin las fechas posteriores a hoy. */
export function cultivoInfo(rows) {
  const hoy = finDeHoy();
  let min = null, max = null;
  rows.forEach((r) => {
    const d = parseAnyDate(getField(r, F.fecha)); if (!d || d.getTime() > hoy) return;
    if (min === null || d < min) min = d;
    if (max === null || d > max) max = d;
  });
  if (!min || !max) return null;
  const doc = Math.round((max - min) / 86400000) + 1; // inclusivo (día 1 = siembra)
  let stage = '';
  const recent = rows.filter((r) => { const d = parseAnyDate(getField(r, F.fecha)); return d && d.getTime() === max.getTime(); });
  // Punto 18 (2026-12-25, usuario: «El más avanzado») · con los tanques en estadíos distintos, la regla del Supervisor
  // (`getLatestStage`); antes salía el de la primera fila de la hoja.
  recent.forEach((r) => { const s = getField(r, F.estadio); if (s && (!stage || stageRank(s) > stageRank(stage))) stage = s; });
  const esperado = expectedStage(doc);
  const diff = stageRank(stage) - stageRank(esperado);
  const status = (stageRank(stage) < 0) ? 'sin' : diff > 0 ? 'adelantado' : diff < 0 ? 'atrasado' : 'en_tiempo';
  return { doc, stage, esperado, status };
}
