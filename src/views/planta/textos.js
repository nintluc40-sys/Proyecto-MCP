/* ============================================================
   PLANTA · LOS TEXTOS DEL TABLERO (puros: ni DOM ni 3D) — T1 de la vista 📊 Análisis (2026-10-05, usuario)
   Lo que dicen las fichas, las cifras, la tarjeta de producción, «Qué atender hoy», los reproductores y las filas de
   las listas, a partir del estado que calculan estado.js y cifras.js. Vivía dentro de la escena 3D (escena.js) y se
   trajo aquí TAL CUAL para que la maqueta y 📊 Análisis digan exactamente lo mismo (decisión del usuario: «módulo
   compartido»): la escena y el análisis sólo deciden dónde y cómo se pinta. Desde la T2 (2026-10-06), también la tabla
   «Detalle por tanque» de 📊 Análisis (tablaDeTanques).
   Un «grupo» es un módulo o una sala: { id, kind: 'larv'|'mat', name, short, st, tanks: [{ num, st, g }], desove: [] };
   un tanque, { num, st, g, desove? }. `ctx` = { cargado: hay datos pintados, mesPasado: { mes, cierre } | null,
   blowers: lo de blowers.js (F3, 2026-10-29) | null }.
   ============================================================ */
import { fmtPop } from '../../core/format.js';
import { fmtShort } from '../../core/dates.js';
import { STAGE_ORDER } from '../../config.js';
import { MNT_ESTADO } from '../mantenimiento/mantenimiento.data.js';

/* ---------- Formatos ---------- */
export const fmt = (v, d = 2) => v.toLocaleString('es', { minimumFractionDigits: d, maximumFractionDigits: d });
export const pct = (v) => (v === null || v === undefined || isNaN(v)) ? '—' : fmt(v, 1) + ' %';
export const num = (v, d, u) => (v === null || v === undefined || isNaN(v)) ? '—' : fmt(v, d) + u;
export const ent = (v) => (v === '' || v === null || v === undefined || isNaN(v)) ? '—' : Math.round(Number(v)).toLocaleString('es-EC');
export const dec = (v, d) => (v === '' || v === null || v === undefined || isNaN(v)) ? '—' : fmt(Number(v), d);
export const dm = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(iso || '') ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : '—');
const msDia = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
const dos = (n) => String(n).padStart(2, '0');
/** Días de `a` a `b` (fechas ISO; 0 si son la misma), sin depender de la zona ni del horario de verano. */
export const difDias = (a, b) => Math.round((msDia(b) - msDia(a)) / 864e5);
/** La fecha ISO `n` días después de `iso`. */
export const masDias = (iso, n) => { const d = new Date(msDia(iso) + n * 864e5); return d.getUTCFullYear() + '-' + dos(d.getUTCMonth() + 1) + '-' + dos(d.getUTCDate()); };
// es-EC como fmtPop: agrupa los miles también en cuatro cifras («1.006,0 M»; 'es' daba «1006,0 M»)
export const millones = (v, d = 1) => (v / 1e6).toLocaleString('es-EC', { minimumFractionDigits: d, maximumFractionDigits: d }) + ' M';
const SEM = { ok: 'en rango', bajo: 'bajo el rango', alto: 'sobre el rango' };
export const ESTADO_TXT = { vacio: 'Vacío', despachado: 'Despachado', agrupado: 'Agrupado', descartado: 'Descartado', desinfeccion: 'Desinfección (pre-siembra)' };

/* ---------- Colores ---------- */
// Maduración: los colores del modo «Estado» del mapa de salas (operativo.css: Producción --c-bueno, Cuarentena
// --c-malo, Mixto #7e57c2, Sin estado --c-sin-dato; Vacío sin color).
export const MAD_HEX = { 'Producción': '#5cb860', 'Cuarentena': '#f2b705', 'Mixto': '#8a63c9', 'Vacío': '#d9e8ea', 'Sin estado': '#b0bec5' };
const ESTADO_SALA_HEX = (e) => /desinfec/i.test(e || '') ? '#9e9e9e' : /cuarentena/i.test(e || '') ? MAD_HEX['Cuarentena'] : /producci/i.test(e || '') ? MAD_HEX['Producción'] : 'var(--mat)';
/** El color de un módulo (su etapa) o de una sala (su estado anotado): el del rótulo, la fila y «Qué atender». */
export function colorGrupo(g) {
  const st = g.st;
  if (g.kind !== 'larv') return st ? ESTADO_SALA_HEX(st.registrado.estado) : 'var(--mat)';
  if (!st) return 'var(--larv)';
  if (st.estado === 'cultivo') return st.etapa ? st.etapa.color : 'var(--larv)';
  return st.estado === 'desinfeccion' ? '#9e9e9e' : '#b9c7cf';
}

/** El color de un tanque, el mismo que pinta su agua la maqueta (escena.js · colorTanque): en cultivo, su etapa; si no,
 *  su estado; en maduración, el estado del tanque (modo «Estado» del mapa de salas); sin datos, el agua de su lugar. */
export const ESTADO_HEX = { vacio: '#d9e8ea', despachado: '#a9bcc8', agrupado: '#5b6266', descartado: '#5b6266', desinfeccion: '#9e9e9e' };
export function colorTanque(t) {
  const st = t.st;
  if (t.g.kind === 'mat' && st) return MAD_HEX[st.estado] || MAD_HEX['Sin estado'];
  if (st && st.estado === 'cultivo') return st.etapa ? st.etapa.color : '#3f8f74';
  if (st) return ESTADO_HEX[st.estado] || ESTADO_HEX.vacio;
  return t.desove ? '#3a6fa8' : t.g.kind === 'larv' ? '#3f8f74' : '#2d6f8a';
}

/* ---------- Fichas: { kind, name, rows: [[etiqueta, valor]] } ---------- */
/** La siembra de la corrida: fecha promedio (la de la tabla Producción Omarsa), tanques sembrados y nauplios. */
function txtSiembra(sb) {
  if (!sb || !sb.fecha) return '—';
  return fmtShort(sb.fecha) + ' · ' + sb.tanques + (sb.tanques === 1 ? ' tanque' : ' tanques') + (sb.nauplios ? ' · ' + fmt(sb.nauplios / 1e6, 1) + ' M nauplios' : '');
}
/** Traslado sin despacho (2026-10-11, usuario, punto 4.1; `st.traslado` de estado.js): los días con viajes y cuántos
 *  tanques siguen sin su despacho. Sólo avisa: las cifras siguen saliendo de la ficha de Despacho. */
function txtTraslado(tr) {
  return (tr.desde === tr.hasta ? 'el ' + dm(tr.desde) : 'del ' + dm(tr.desde) + ' al ' + dm(tr.hasta))
    + ' · falta registrar el despacho de ' + tr.sinDespacho + (tr.sinDespacho === 1 ? ' tanque' : ' tanques');
}
/* ---------- El blower del módulo (F3, el cruce con 🔧 Mantenimiento; 2026-10-29, usuario) ---------- */
const minus = (s) => s.charAt(0).toLowerCase() + s.slice(1);
/** Horas como las enseña la vista 🔧 Mantenimiento (hasta dos decimales: «13,38», «2.914,12»). 2026-10-30 (auditoría): se
 *  redondeaban a enteras, y salía «venció hace 0 h», «faltan 0 h» o el mismo «faltan 100 h» para un PRÓXIMO y un AL DÍA. */
const horas = (v) => Number(v).toLocaleString('es-EC', { maximumFractionDigits: 2 });
/** Cuánto hace que venció una actividad de `proximos` (por horas o, si no, por días). */
function vencioHace(p) {
  if (p.faltanH != null && p.faltanH < 0) return 'venció hace ' + horas(-p.faltanH) + ' h';
  if (p.faltanD != null && p.faltanD < 0) return 'venció hace ' + -p.faltanD + (p.faltanD === -1 ? ' día' : ' días');
  return 'vencida';
}
function txtCambio(b) {
  const p = b.proximo;
  if (!p) return 'Sin intervalos en el plan';
  if (p.estado === MNT_ESTADO.VENCIDO) {
    const mas = b.vencidos.length - 1;
    return p.actividad + ' · ' + vencioHace(p) + (mas > 0 ? ' (y ' + mas + (mas === 1 ? ' actividad vencida más)' : ' actividades vencidas más)') : '');
  }
  // SIN DATOS: o falta el horómetro (intervalo en horas) o, con intervalo sólo en días, nunca se registró (no hay fecha desde
  // la que contar). 2026-10-30 (auditoría): decía «sin horómetro» también en el segundo caso.
  if (p.estado === MNT_ESTADO.SIN_DATOS) {
    return p.actividad + (p.intervaloH != null && p.actualH == null ? ' · sin horómetro para calcularlo' : ' · sin un trabajo registrado desde el que contar');
  }
  const falta = [p.faltanH != null && horas(p.faltanH) + ' h', p.faltanD != null && p.faltanD + (p.faltanD === 1 ? ' día' : ' días')].filter(Boolean);
  return p.actividad + ' · faltan ' + falta.join(' o ') + (p.estado === MNT_ESTADO.PROXIMO ? ' (próximo)' : '');
}
function txtNoAvanza(n) {
  // el horómetro BAJÓ entre las dos lecturas: una mal anotada (2026-10-30, auditoría: decía «sumó −476 h»)
  if (n.bajo) return 'bajó de ' + horas(n.de) + ' a ' + horas(n.a) + ' h: revisar la lectura';
  const dias = Number.isInteger(n.dias) ? String(n.dias) : fmt(n.dias, 1);
  return 'sumó ' + horas(n.sumo) + ' h en ' + (n.minimo ? 'al menos ' : '') + dias + (n.dias === 1 ? ' día' : ' días')
    + ' con el módulo en cultivo (esperadas ' + (n.minimo ? 'al menos ' : '') + '~' + ent(n.esperadas) + ')';
}
/** F3 pieza 4 (2026-11-02): la próxima parada, siempre como estimación, y si su próximo cambio cae antes o después (`proximaParada`). */
function txtParada(b) {
  const p = b.parada;
  if (p.ahora) return 'Ahora: módulo sin cultivo' + (b.vencidos.length ? ' · buen momento para lo vencido' : '');
  const cuando = p.pasada ? 'Hoy (ya pasó sus ~' + p.dias + ' días típicos, de sus últimas ' + p.n + ' corridas)'
    : '≈ ' + dm(p.fecha) + ' (estimada: ~' + p.dias + ' días, sus últimas ' + p.n + ' corridas)';
  if (b.vencidos.length) return cuando + ' · lo vencido puede hacerse en esa parada';
  const actividad = p.actividad || (b.proximo && b.proximo.actividad);   // A31 · la actividad de la que habla `cae`
  if (!p.cae || !actividad) return cuando;
  return cuando + ' · ' + minus(actividad) + (p.cae === 'antes' ? ' cae ANTES de esa parada' : ' cae después de esa parada');
}
/** Los blowers de un módulo para su ficha y «Qué atender hoy»: sólo hoy (un mes pasado se ve como estaba, sin ellos). */
const blowersDe = (g, ctx) => (ctx.cargado && !ctx.mesPasado && ctx.blowers && ctx.blowers.porModulo ? ctx.blowers.porModulo[g.id] || [] : []);
/** Las filas de la ficha: el blower (su horómetro), su próximo cambio, la próxima parada si se puede estimar y, si lo hay, el
 *  aviso de horómetro que no avanza. */
function filasDeBlower(g, ctx) {
  const out = [];
  blowersDe(g, ctx).forEach((b) => {
    const h = b.horometro;
    out.push(['🔧 Blower', b.codigo + (b.modelo ? ' · ' + b.modelo : '') + (h ? ' · ' + horas(h.h) + ' h al ' + dm(h.fecha) : ' · sin horómetro')]);
    out.push(['Próximo cambio', txtCambio(b)]);
    if (b.parada) out.push(['Próxima parada', txtParada(b)]);
    if (b.noAvanza) out.push(['⚠ Horómetro', txtNoAvanza(b.noAvanza) + ' · del ' + dm(b.noAvanza.desde) + ' al ' + dm(b.noAvanza.hasta)]);
  });
  return out;
}

/** La ficha de un módulo (las cifras de su tarjeta en la Vista Ejecutiva) o, si es una sala, la de la sala. */
export function fichaGrupo(g, ctx) {
  if (g.kind !== 'larv') return fichaSala(g, ctx);
  // F3 (2026-10-29): al final de cada estado, su blower (filasDeBlower; nada mientras carga ni en un mes pasado)
  const st = g.st, kind = 'Módulo de larvicultura', f = (rows) => ({ kind, name: g.name, rows: rows.concat(filasDeBlower(g, ctx)) });
  if (!ctx.cargado) return f([['Estado', 'Cargando datos de producción…']]);
  if (!st || st.estado === 'sin-datos') return f([['Estado', 'Sin datos de producción']]);
  if (st.estado === 'desinfeccion') {
    return f([['Estado', 'Desinfección · pre-siembra'], ['Corrida', 'C' + st.corrida + ' en preparación'], ['Registros', String(st.registros)], ['Último registro', st.ultimo ? fmtShort(st.ultimo) : '—']]);
  }
  if (st.estado === 'despachado') {
    const r = st.resultado || {};
    return f([['Estado', ctx.mesPasado ? 'Corrida despachada' : 'Vacío · corrida despachada'], ['Corrida', 'C' + st.corrida + ' despachada por completo'], ['Siembra', txtSiembra(st.siembra)],
      ['Población final', fmtPop(r.poblacion)], ['Supervivencia', pct(r.superv)], ['PL/g (manual)', num(r.plg, 1, '')], ['Último dato', st.ultimo ? fmtShort(st.ultimo) : '—']]);
  }
  // singular con 1 (2026-10-11, usuario: decía «1 vacíos · 1 despachados», como el panel antes de C3)
  const c = st.cuenta, partes = [c.cultivo + ' en cultivo', c.vacio && c.vacio + (c.vacio === 1 ? ' vacío' : ' vacíos'),
    c.despachado && c.despachado + (c.despachado === 1 ? ' despachado' : ' despachados'),
    c.fuera && c.fuera + (c.fuera === 1 ? ' agrupado o descartado' : ' agrupados o descartados')].filter(Boolean);
  return f([
    ['Corrida', 'C' + st.corrida + (st.despachando ? ' · despachando' : '')],
    ...(st.traslado ? [['🚚 Trasladada', txtTraslado(st.traslado)]] : []),
    ['Siembra', txtSiembra(st.siembra)],
    ['Estadío', st.estadio + ' · día ' + st.dias + (st.etapa ? ' · ' + st.etapa.label : '')],
    ['Supervivencia', pct(st.sv)], ['Mortalidad', pct(st.mort)], ['Población', fmtPop(st.pop)],
    ['PL/g (manual)', num(st.plg, 1, '')], ['OD', num(st.od, 2, ' mg/L')], ['Temperatura', num(st.tmp, 1, ' °C')],
    ['Tanques', partes.join(' · ')],
    ['Alertas', c.alerta ? c.alerta + ' tanque' + (c.alerta !== 1 ? 's' : '') + (st.motivos.length ? ' · módulo: ' + st.motivos.join(', ') : '') : (st.motivos.length ? 'Módulo: ' + st.motivos.join(', ') : 'Ninguna')],
    ['Técnicos', st.tecnicos && st.tecnicos.length ? st.tecnicos.join(', ') : '—'],
    ['Lote', st.lotes && st.lotes.length ? st.lotes.join(' · ') : '—'],
    ['Actualizado', st.fresco ? st.fresco.label : '—'],
  ]);
}
/** Ficha de la sala: su estado registrado y el que calcula el libro, ocupación, reproductores y su semana. */
function fichaSala(g, ctx) {
  const st = g.st, kind = 'Sala de maduración', f = (rows) => ({ kind, name: g.name, rows });
  if (!ctx.cargado) return f([['Estado', 'Cargando datos de producción…']]);
  if (!st) return f([['Estado', 'Sin datos de maduración']]);
  const lec = (l, u) => l ? l.fuera + ' de ' + l.lecturas + ' lecturas fuera' + (u && u.referencia ? ' (' + u.referencia + ')' : '') : 'En rango';
  const rows = [
    ['Estado', (st.registrado.estado || '—') + (st.registrado.fecha ? ' · anotado el ' + dm(st.registrado.fecha) : '')],
    ['Calculado', (st.propuesto.estado || '—') + (st.coinciden === false ? ' · difiere de lo anotado' : '')],
    ['Ocupación', st.ocupados + ' de ' + st.total + ' tanques' + (st.fueraDeCatalogo ? ' · ' + st.fueraDeCatalogo + ' fuera del catálogo' : '')],
    ['Reproductores', ent(st.hembras) + ' ♀ · ' + ent(st.machos) + ' ♂'],
    ['Lotes', st.lotes.length ? st.lotes.join(' · ') : '—'],
    ['Últimos 7 días', ent(st.periodo.bajas) + ' bajas · ' + ent(st.periodo.descartes) + ' descartes · ' + ent(st.periodo.copulas) + ' cópulas'],
    ['Temperatura', lec(st.lecturas.temperatura, st.lecturas.umbralT)],
    ['Oxígeno', lec(st.lecturas.oxigeno, st.lecturas.umbralO)],
    ['Tanques en alerta', st.alertaTanques ? st.alertaTanques + ' (H:M o densidad fuera de rango)' : 'Ninguno'],
  ];
  if (st.reemplazo) rows.push(['Reemplazo', st.reemplazo.map((r) => '⏳ ' + r.lote + ' · ' + r.dias + ' d en producción').join(' | ') + ' (más de 60)']);
  if (g.desove.length) rows.push(['Desove', g.desove.length + ' tanques · sin registro por tanque en el MCP']);
  return f(rows);
}
/** Ficha de un tanque: de larvicultura o, en una sala, el lienzo del mapa de salas. */
export function fichaTanque(t, ctx) {
  return t.g.kind === 'larv' ? fichaTanqueLarv(t, ctx) : fichaTanqueMad(t, ctx);
}
function fichaTanqueMad(t, ctx) {
  const name = t.g.name + ' · ' + (t.desove ? 'desove ' : 'tanque ') + t.num, kind = 'Tanque de maduración', f = (rows) => ({ kind, name, rows });
  if (t.desove) return f([['Estado', 'Tanque de desove'], ['Datos', 'El MCP no lleva registro por tanque de desove']]);
  const st = t.st;
  if (!st) return f([['Estado', ctx.cargado ? 'Sin datos' : 'Cargando datos de producción…']]);
  if (!st.vivos) return f([['Estado', 'Vacío'], ['Último parte', dm(st.ultimoParte)]]);
  const p = st.periodo;
  return f([
    ['Estado', st.estado],
    ['Lotes', st.lotes.map((l) => l.lote + (l.estado ? ' · ' + l.estado : '') + (l.dias !== '' ? ' ' + l.dias + ' d' : '') + (l.codigos.length ? ' · ' + l.codigos.join('/') : '')).join(' | ')],
    ['Reproductores', ent(st.hembras) + ' ♀ · ' + ent(st.machos) + ' ♂ · ' + ent(st.vivos) + ' en total'],
    ['H:M', dec(st.hm, 2) + (SEM[st.hmEstado] ? ' · ' + SEM[st.hmEstado] : '')],
    ['Densidad', dec(st.densidad, 1) + ' animales/m²' + (SEM[st.densidadEstado] ? ' · ' + SEM[st.densidadEstado] : '')],
    ['Últimos 7 días', ent(p.bajas) + ' bajas · ' + ent(p.descartes) + ' descartes · ' + ent(p.copulas) + ' cópulas' + (p.pctCopulas !== '' && p.pctCopulas !== undefined ? ' (' + dec(p.pctCopulas, 1) + ' %)' : '')],
    ['Partes', ent(p.diasConParte) + ' de 7 días · último ' + dm(st.ultimoParte)],
    ['Alerta', st.alerta ? '⚠ ' + st.motivos.join(' y ') + ' fuera de rango' : 'Ninguna'],
  ]);
}
function fichaTanqueLarv(t, ctx) {
  const st = t.st, name = t.g.name + ' · tanque ' + t.num, kind = 'Tanque de larvicultura', f = (rows) => ({ kind, name, rows });
  if (!st) return f([['Estado', ctx.cargado ? 'Sin datos' : 'Cargando datos de producción…']]);
  if (st.estado !== 'cultivo') {
    const rows = [['Estado', ESTADO_TXT[st.estado] || st.estado]];
    if (st.nombre) rows.push(['En el registro', st.nombre], ['Estadío', st.estadio || '—'], ['Población', fmtPop(st.pop)]);
    return f(rows);
  }
  return f([
    ['Estado', 'En cultivo' + (st.etapa ? ' · ' + st.etapa.label : '')], ['En el registro', st.nombre],
    ['Estadío', st.estadio], ['Supervivencia', pct(st.sv)], ['Población', fmtPop(st.pop)],
    ['OD', num(st.od, 2, ' mg/L')], ['Temperatura', num(st.tmp, 1, ' °C')],
    ['Alerta', st.alerta ? '⚠ ' + st.motivos.join(', ') + ' fuera de rango' : 'Ninguna'],
    ['Lote', st.lotes && st.lotes.length ? st.lotes.join(' · ') : '—'],
  ]);
}

/* ---------- Fila de las listas de módulos y salas: { sub, ct } ---------- */
export function textoFila(g, ctx) {
  const st = g.st;
  if (g.kind !== 'larv') {
    if (!ctx.cargado) return { sub: 'Cargando…', ct: '' };
    if (!st) return { sub: 'Sin datos', ct: '' };
    const n = st.alertaTanques + (st.alerta ? 1 : 0);
    return { sub: (st.registrado.estado || 'Sin estado') + ' · ' + ent(st.hembras) + ' ♀ · ' + ent(st.machos) + ' ♂', ct: n ? '⚠ ' + n : st.ocupados + '/' + st.total };
  }
  if (!ctx.cargado) return { sub: 'Cargando…', ct: '' };
  if (!st || st.estado === 'sin-datos') return { sub: 'Sin datos', ct: '' };
  if (st.estado === 'desinfeccion') return { sub: 'Desinfección · C' + st.corrida, ct: '' };
  if (st.estado === 'despachado') return { sub: (ctx.mesPasado ? '' : 'Vacío · ') + 'C' + st.corrida + ' despachada' + (ctx.mesPasado && st.resultado && st.resultado.superv !== null ? ' · ' + pct(st.resultado.superv) : ''), ct: '' };
  return { sub: 'C' + st.corrida + ' · ' + st.estadio + ' · día ' + st.dias + (st.traslado ? ' · 🚚 trasladada sin despacho' : st.despachando ? ' · despachando' : ''),
    ct: st.cuenta.alerta ? '⚠ ' + st.cuenta.alerta : st.cuenta.cultivo + '/' + g.tanks.length };
}

/* ---------- Cifras: cuatro fichas { valor, titulo, detalle } ---------- */
export function cifrasDelPanel(E) {
  const r = E && E.resumen, rm = E && E.mad && E.mad.resumen;
  // singular con 1 (auditoría C3, 2026-10-07: decía «1 tanques», «1 vacíos»); `n` es un número o '—'
  const pl = (n, uno, varios) => (n === 1 ? uno : varios);
  const reproductores = rm ? rm.hembras + rm.machos : null, alertasMad = rm ? rm.alertaTanques + rm.alertaSalas : null;
  return [
    { valor: r ? r.cultivo : '—', titulo: pl(r && r.cultivo, 'tanque en cultivo', 'tanques en cultivo'),
      // los agrupados o descartados también cuentan, para que las partes sumen el total
      detalle: r ? 'de ' + r.total + ' · ' + Math.round(r.cultivo / r.total * 100) + ' % de ocupación · ' + r.vacio + pl(r.vacio, ' vacío', ' vacíos') + ' · ' + r.despachado + pl(r.despachado, ' despachado', ' despachados')
        + (r.fuera ? ' · ' + r.fuera + pl(r.fuera, ' agrupado o descartado', ' agrupados o descartados') : '') + (r.desinfeccion ? ' · ' + r.desinfeccion + ' en desinfección' : '') : 'Cargando datos…' },
    { valor: r ? r.alerta : '—', titulo: pl(r && r.alerta, 'tanque en alerta', 'tanques en alerta'), detalle: 'larvicultura · OD, temperatura o supervivencia fuera de rango' },
    { valor: rm ? ent(reproductores) : '—', titulo: pl(reproductores, 'reproductor', 'reproductores'),
      detalle: rm ? ent(rm.hembras) + ' ♀ · ' + ent(rm.machos) + ' ♂ · ' + rm.ocupados + ' de ' + rm.tanques + pl(rm.tanques, ' tanque', ' tanques') + ' (' + Math.round(rm.ocupados / rm.tanques * 100) + ' % de ocupación)' : (E ? 'Sin datos de maduración' : 'Cargando datos…') },
    { valor: rm ? alertasMad : '—', titulo: pl(alertasMad, 'alerta de maduración', 'alertas de maduración'),
      detalle: rm ? rm.alertaTanques + pl(rm.alertaTanques, ' tanque', ' tanques') + ' (H:M o densidad) · ' + rm.alertaSalas + pl(rm.alertaSalas, ' sala', ' salas') + ' (temperatura u oxígeno, 7 días)' : 'H:M, densidad, temperatura u oxígeno' },
  ];
}

/* ---------- Producción del mes frente a la meta ---------- */
/** Los textos y las medidas de la tarjeta. Sin cifras (C null), los guiones y la nota de carga. */
export function textosProduccion(C, meta, ctx) {
  const metaTxt = 'de ' + millones(meta, meta % 1e6 ? 1 : 0);
  if (!C) {
    return { vacia: true, metaTxt, total: '—', sv: '—', n5: '—', des: '—', desp: '—', cult: '—', pct: '', ok: false,
      nota: ctx.cargado ? 'Sin corridas con mes de producción' : 'Cargando datos…', anchoDesp: '0%', anchoCult: '0%', meta: '100%' };
  }
  const p = C.total / meta * 100, escala = Math.max(C.total, meta);
  return {
    vacia: false, metaTxt, total: millones(C.total), pct: fmt(p, 0) + ' % de la meta', ok: p >= 100,
    anchoDesp: (C.despachado / escala * 100) + '%', anchoCult: (C.enCultivo / escala * 100) + '%', meta: (meta / escala * 100) + '%',
    aria: millones(C.total) + ' de ' + millones(meta) + ': ' + millones(C.despachado) + ' despachados y ' + millones(C.enCultivo) + ' en cultivo',
    desp: 'despachado ' + millones(C.despachado) + ' · ' + C.modulosDespachados + ' de ' + C.modulos + ' módulos',
    cult: 'en cultivo ' + millones(C.enCultivo),
    sv: C.supervivencia === null ? '—' : fmt(C.supervivencia, 1) + ' %',
    n5: millones(C.nauplios.n5),
    // 18-10 (usuario, opción A del texto): con `adelantado`, aquí SÓLO las fechas (2 líneas, como cualquier mes); la nota de que
    // el mes aún no empieza va en la sección «Nauplios N5», justo debajo (con ella, este rótulo ocupaba 5 líneas)
    n5sub: 'nauplios N5' + (C.nauplios.desde ? ' · ' + dm(C.nauplios.desde) + ' al ' + dm(C.nauplios.hasta) : ''),
    des: ent(C.nauplios.desoves),
    nota: [
      C.enCultivo > 0 ? 'Lo que sigue en cultivo aún puede bajar con la supervivencia.' : '',
      // B1 (2026-10-07, usuario): sólo cuando la tabla del Supervisor da otra cifra (corridas a medio despachar)
      C.despachadoCorridas !== undefined && C.despachadoCorridas !== C.despachado
        ? 'Despachado cuenta cada módulo terminado; el Subtotal de Producción Omarsa sólo suma corridas terminadas: '
          + millones(C.despachadoCorridas) + '.'
        : '',
    ].filter(Boolean).join(' '),
  };
}
/* ---------- Nauplios N5 de maduración (punto 10 de la lista del 07-10 noche, usuario) ----------
   La sección bajo «Producción del mes», en los dos modos: el N5 del mes frente a la meta del mes (la diaria × los días de
   producción), una barra por cada día del mes con la línea de la meta diaria, y el desglose por lote de un día —el último
   COMPLETO (con desoves y sin N5 pendiente; el N5 se cuenta días después del desove) o el que se toque—. Los datos, los
   de Visitante por día (cifras.js · nauplios.dias): el N5 va en la fecha de su desove; un día con N5 pendiente se marca. */
const mill = (v) => millones(v, v % 1e6 ? 1 : 0);
/**
 * Lo que dice la sección N5: { vacia, nota, mes: { txt, metaTxt, pct, ok, ancho, sub }, barras: [{ fecha, alto, sin,
 * pendiente, sel, aria }], metaAlto, eje: [desde, hasta], dia: { fecha, titulo, txt, metaTxt, pct, ok, lotes: [{ lote, txt }],
 * nota } | null, pendientes }. `N` = cifras.nauplios; `elegido` = la fecha tocada (o null).
 */
export function textosNauplios(N, metaDia, diasProduccion, ctx, elegido) {
  const metaMes = metaDia * diasProduccion;
  const metaTxt = 'de ' + mill(metaMes);
  const sub = 'meta del mes: ' + mill(metaDia) + ' por día × ' + diasProduccion + ' días de producción';
  const dias = (N && N.dias) || [];
  if (!ctx.cargado || !N) return { vacia: true, nota: ctx.cargado ? 'Sin datos de maduración en el mes.' : 'Cargando datos…', mes: { txt: '—', metaTxt, pct: '', ok: false, ancho: '0%', sub }, barras: [], metaAlto: '0%', eje: ['', ''], dia: null, pendientes: '' };
  const p = N.n5 / metaMes * 100;
  // 18-10 (usuario, opción A) · el mes de producción aún no empezó en calendario: son los nauplios del mes en curso, y se dice
  const adel = N.adelantado ? 'mes de calendario en curso (' + dm(N.desde) + ' al ' + dm(N.hasta) + '): ' + N.adelantado.mes + ' empieza el ' + dm(N.adelantado.empieza) + ' · ' : '';
  const mes = { txt: millones(N.n5), metaTxt, pct: fmt(p, 0) + ' % de la meta del mes', ok: p >= 100, ancho: Math.min(p, 100) + '%', sub: adel + sub };
  const conDesove = dias.filter((d) => d.desoves > 0);
  const completos = conDesove.filter((d) => !d.pendientes);
  const ultimo = completos[completos.length - 1] || null;
  const dia = conDesove.find((d) => d.fecha === elegido) || ultimo || conDesove[conDesove.length - 1] || null;
  const escala = Math.max(metaDia, ...dias.map((d) => d.n5));
  const barras = dias.map((d) => ({
    fecha: d.fecha, alto: (d.n5 / escala * 100) + '%', sin: !d.desoves, pendiente: d.pendientes > 0, sel: !!dia && d.fecha === dia.fecha,
    aria: dm(d.fecha) + ': ' + (!d.desoves ? 'sin desoves' : millones(d.n5) + (d.pendientes ? ' (' + d.pendientes + ' con N5 pendiente)' : '')),
  }));
  const pend = conDesove.filter((d) => d.pendientes > 0);
  const pendientes = pend.length ? 'Con el N5 pendiente: ' + pend.map((d) => dm(d.fecha) + ' (' + d.pendientes + (d.pendientes === 1 ? ' desove)' : ' desoves)')).join(', ') + '.' : '';
  let D = null;
  if (dia) {
    const q = dia.n5 / metaDia * 100;
    D = {
      fecha: dia.fecha, titulo: dm(dia.fecha) + (dia === ultimo && dia.fecha !== elegido ? ' · último día completo' : ''),
      txt: millones(dia.n5), metaTxt: 'de ' + mill(metaDia), pct: fmt(q, 0) + ' % de la meta diaria', ok: q >= 100,
      lotes: dia.lotes.map((l) => ({ lote: l.lote, txt: millones(l.n5) + (l.pendientes ? ' · ' + l.pendientes + ' pendiente' + (l.pendientes === 1 ? '' : 's') : '') })),
      nota: dia.pendientes ? 'Este día aún tiene ' + dia.pendientes + (dia.pendientes === 1 ? ' desove' : ' desoves') + ' sin contar su N5.' : '',
    };
  }
  return {
    vacia: false, nota: conDesove.length ? '' : 'Sin desoves en el mes.', mes, barras, metaAlto: (metaDia / escala * 100) + '%',
    eje: dias.length ? [dm(dias[0].fecha), dm(dias[dias.length - 1].fecha)] : ['', ''], dia: D, pendientes,
  };
}

/** El rótulo del mes: «Octubre» y «corridas 597–601». */
export function textoMes(C) {
  if (!C) return { mes: '—', corridas: '' };
  const cs = C.corridas;
  return { mes: C.mes, corridas: cs.length ? 'corridas ' + cs[0] + (cs.length > 1 ? '–' + cs[cs.length - 1] : '') : '' };
}

/* ---------- Qué atender hoy: las mismas alertas que las balizas y las cifras ---------- */
const MOTIVO_TXT = { 'Superv.': 'supervivencia', OD: 'OD', Temp: 'temperatura', 'H:M': 'H:M', Densidad: 'densidad', Temperatura: 'temperatura', 'Oxígeno': 'oxígeno' };
export const motivosTxt = (ms) => ms.map((m) => MOTIVO_TXT[m] || m).join(' y ');
const salasTxt = (ss) => (ss.length > 1 ? 'Salas ' : 'Sala ') + ss.map((x) => x.sala.replace('Sala ', '')).join(', ').replace(/, ([^,]+)$/, ' y $1');
/**
 * { titulo, total, items, vacio }: un ítem por módulo o sala con alertas —{ tipo: 'grupo', g, color, nombre, detalle,
 * tanques: [{ t, texto, aria }] }—, uno por lote que pasa de los 60 días —{ tipo: 'lote', g (su primera sala), nombre,
 * detalle }— y uno por blower que atender (F3) —{ tipo: 'blower', g (su módulo), nombre, detalle }—; `vacio` es el texto
 * cuando no hay nada (o mientras carga).
 */
export function alertasParaAtender(grupos, reemplazo, ctx) {
  const titulo = ctx.mesPasado ? 'Alertas al cierre de ' + ctx.mesPasado.mes : 'Qué atender hoy';
  if (!ctx.cargado) return { titulo, total: null, items: [], vacio: 'Cargando datos…' };
  const items = [];
  let total = 0;
  grupos.forEach((g) => {
    const enAlerta = g.tanks.filter((t) => t.st && t.st.alerta);
    const sala = g.kind === 'mat' && g.st && g.st.alerta ? g.st.motivos : [];
    const tras = g.kind === 'larv' && g.st && g.st.traslado;   // punto 4.1: traslado sin despacho, en el renglón del módulo
    if (!enAlerta.length && !sala.length && !tras) return;
    total += enAlerta.length + (sala.length ? 1 : 0) + (tras ? 1 : 0);
    // si todos sus tanques tienen el mismo motivo, va en el renglón; si no, junto a cada número
    const firmas = new Set(enAlerta.map((t) => t.st.motivos.join('|')));
    const comun = firmas.size === 1 ? enAlerta[0].st.motivos : null;
    const partes = [];
    if (tras) partes.push('🚚 trasladada ' + txtTraslado(tras));
    if (sala.length) partes.push(motivosTxt(sala) + ' de la sala');
    if (enAlerta.length) partes.push(enAlerta.length + (enAlerta.length === 1 ? ' tanque' : ' tanques') + (comun ? ' · ' + motivosTxt(comun) : ''));
    items.push({ tipo: 'grupo', g, color: colorGrupo(g), nombre: g.name, detalle: partes.join(' · '),
      tanques: enAlerta.sort((a, b) => a.num - b.num).map((t) => ({ t, texto: String(t.num) + (comun ? '' : ' · ' + motivosTxt(t.st.motivos)),
        aria: g.name + ', tanque ' + t.num + ': ' + motivosTxt(t.st.motivos) + ' fuera de rango' })) });
  });
  // lotes que pasan de 60 días en producción (⏳ Permanencia): tocar el renglón abre su primera sala
  ((reemplazo && reemplazo.vencidos) || []).forEach((v) => {
    total++;
    items.push({ tipo: 'lote', g: grupos.find((x) => x.id === (v.salas[0] || {}).id) || null, nombre: 'Lote ' + v.lote, detalle: v.dias + ' d en producción · ' + salasTxt(v.salas) });
  });
  // F3 (2026-10-29, usuario): un renglón 🔧 por blower con algo VENCIDO (sólo los vencidos) o con el horómetro sin avanzar
  // con su módulo en cultivo; tocarlo abre el módulo. Sólo hoy (blowersDe).
  grupos.forEach((g) => blowersDe(g, ctx).forEach((b) => {
    const partes = [];
    if (b.vencidos.length) partes.push(b.vencidos.map((p) => minus(p.actividad) + ' ' + vencioHace(p)).join(' · '));
    if (b.noAvanza) partes.push('el horómetro ' + txtNoAvanza(b.noAvanza));
    if (!partes.length) return;
    total++;
    items.push({ tipo: 'blower', g, nombre: b.codigo, detalle: g.name + ' · ' + partes.join(' · ') });
  }));
  return { titulo, total, items, vacio: total ? '' : (ctx.mesPasado ? 'Sin alertas al cierre de ' + ctx.mesPasado.mes : 'Sin alertas hoy') };
}

/** El trozo del resumen de PANTALLA COMPLETA con el total de `alertasParaAtender`. Tarea 9 de la ronda 6 (2026-10-24,
 *  usuario): decía «⚠ N alertas», y ese total suma también el 🚚 de un módulo trasladado sin despacho (punto 4.1) y los
 *  lotes ⏳ de más de 60 días, que no son valores fuera de rango: ahora dice «para atender», como «Qué atender hoy».
 *  Un mes pasado sigue «al cierre». `total` null (cargando) no lleva trozo. */
export function textoAlertasFS(total, mesPasado) {
  if (total === null || total === undefined) return '';
  return total ? '⚠ ' + total + (mesPasado ? ' al cierre' : ' para atender') : 'sin alertas';
}

/* ---------- Reproductores: días en producción frente al límite (60, el del tablero de Maduración) ---------- */
/** { titulo, vacio, lotes: [{ pasa, nombre, salas, dias, ancho, title }], nota } */
export function reproductoresPorDias(R, ctx) {
  const titulo = 'Reproductores · días en producción' + (ctx.mesPasado ? ' al ' + dm(ctx.mesPasado.cierre) : '');
  if (!ctx.cargado) return { titulo, vacio: 'Cargando datos…', lotes: [], nota: '' };
  if (!R || !R.lotes.length) return { titulo, vacio: R ? 'Ningún lote en producción' : 'Sin datos de maduración', lotes: [], nota: '' };
  return {
    titulo, vacio: '',
    lotes: R.lotes.map((L) => {
      const pasa = L.dias > R.limite;
      return { pasa, nombre: (pasa ? '⏳ ' : '') + L.lote, salas: (L.salas.length > 1 ? 'Salas ' : 'Sala ') + L.salas.map((x) => x.sala.replace('Sala ', '')).join(', ').replace(/, ([^,]+)$/, ' y $1'),
        dias: L.dias + ' d', ancho: Math.min(100, L.dias / R.limite * 100) + '%', title: L.lote + ': ' + L.dias + ' días en producción (reemplazo al pasar de ' + R.limite + ')' };
    }),
    nota: 'Reemplazo al pasar de ' + R.limite + ' días en producción, la regla del tablero de Maduración.',
  };
}

/* ---------- 📊 Detalle por tanque (T2 de Análisis, 2026-10-06, usuario) ----------
   Una tabla con TODOS los tanques activos del laboratorio —larvicultura: los en cultivo; maduración: los que tienen
   reproductores— para compararlos y ordenarlos por cualquier columna; «sólo en alerta» deja los que están fuera de rango.
   Las mismas cifras que la ficha del tanque (fichaTanque). Cada celda trae su texto, su valor para ordenar (null = sin
   dato: va al final en los dos sentidos) y `mal` cuando es la causa de la alerta del tanque. Los de desove no entran: el
   MCP no lleva registro por tanque de desove. */
export const COLUMNAS_TANQUES = {
  larv: [
    { k: 'tq', titulo: 'Tanque' }, { k: 'estadio', titulo: 'Estadío' }, { k: 'pop', titulo: 'Población', num: true },
    { k: 'sv', titulo: 'Superv.', num: true }, { k: 'od', titulo: 'OD (mg/L)', num: true }, { k: 'tmp', titulo: 'Temp. (°C)', num: true },
    { k: 'lote', titulo: 'Lote' }, { k: 'alerta', titulo: '⚠', aria: 'Alerta', desc: true },
  ],
  mat: [
    { k: 'tq', titulo: 'Tanque' }, { k: 'estado', titulo: 'Estado' }, { k: 'h', titulo: '♀', aria: 'Hembras', num: true },
    { k: 'm', titulo: '♂', aria: 'Machos', num: true }, { k: 'hm', titulo: 'H:M', num: true }, { k: 'dens', titulo: 'Densidad (/m²)', num: true },
    { k: 'bajas', titulo: 'Bajas 7 d', num: true }, { k: 'desc', titulo: 'Descartes 7 d', num: true },
    { k: 'cop', titulo: 'Cópulas 7 d', num: true }, { k: 'parte', titulo: 'Último parte' },
    { k: 'alerta', titulo: '⚠', aria: 'Alerta', desc: true },
  ],
};
const valorNum = (v) => (v === '' || v === null || v === undefined || isNaN(v) ? null : Number(v));
/** El estadío en su orden biológico (N → Z → M → PL): «PL10» va DESPUÉS de «PL2», no antes como en el abecedario. */
const ordenEstadio = (est) => { const i = STAGE_ORDER.indexOf(String(est || '').toUpperCase().replace(/\s+/g, '')); return i < 0 ? null : i; };
function filaDeTanque(g, t, gi) {
  const st = t.st, mot = st.motivos || [], orden = gi * 1000 + t.num;
  const c = (txt, v, mal = false) => ({ txt, v, mal });
  const celdas = { tq: c(g.short + ' · ' + t.num, orden), alerta: c(mot.length ? '⚠ ' + mot.join(', ') : '', mot.length) };
  if (g.kind === 'larv') {
    const lote = st.lotes && st.lotes.length ? st.lotes.join(' · ') : null;
    Object.assign(celdas, {
      estadio: c(st.estadio || '—', ordenEstadio(st.estadio)), pop: c(fmtPop(st.pop), valorNum(st.pop)),
      sv: c(pct(st.sv), valorNum(st.sv), mot.includes('Superv.')), od: c(num(st.od, 2, ''), valorNum(st.od), mot.includes('OD')),
      tmp: c(num(st.tmp, 1, ''), valorNum(st.tmp), mot.includes('Temp')), lote: c(lote || '—', lote),
    });
  } else {
    const p = st.periodo || {}, cop = valorNum(p.pctCopulas), parte = /^\d{4}-\d{2}-\d{2}$/.test(st.ultimoParte || '') ? st.ultimoParte : null;
    Object.assign(celdas, {
      estado: c(st.estado || '—', st.estado || null), h: c(ent(st.hembras), valorNum(st.hembras)), m: c(ent(st.machos), valorNum(st.machos)),
      hm: c(dec(st.hm, 2), valorNum(st.hm), mot.includes('H:M')), dens: c(dec(st.densidad, 1), valorNum(st.densidad), mot.includes('Densidad')),
      bajas: c(ent(p.bajas), valorNum(p.bajas)), desc: c(ent(p.descartes), valorNum(p.descartes)),
      cop: c(cop === null ? '—' : dec(cop, 1) + ' %', cop), parte: c(dm(parte), parte),
    });
  }
  return { g, t, orden, alerta: !!st.alerta, celdas };
}
/** Ordena por la columna `k` (`dir` 'asc' | 'desc'); sin dato, siempre al final; los empates, por módulo y tanque. */
export function ordenarTanques(filas, k, dir) {
  const s = dir === 'desc' ? -1 : 1;
  return filas.slice().sort((a, b) => {
    const x = a.celdas[k].v, y = b.celdas[k].v;
    if (x === null || y === null) return x === y ? a.orden - b.orden : x === null ? 1 : -1;
    const d = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'es', { numeric: true });
    return d ? d * s : a.orden - b.orden;
  });
}
/* Filtros y búsqueda (punto 9b, 07-10 noche, usuario): además de «sólo en alerta», el módulo o la sala, el estadío
   (larvicultura) o el estado (maduración), el lote y el número de tanque. Las listas salen de los tanques ACTIVOS del
   área (sólo lo que hay); un valor elegido que ya no está (otro mes, un refresco) vuelve a «todos». Un lote compuesto
   («BM+BP+BN») cuenta para cada uno de sus lotes. */
const SIN_FILTRO = { grupo: '', etapa: '', lote: '', buscar: '' };
const lotesDe = (st) => [...new Set((st.lotes || []).map((l) => (typeof l === 'string' ? l : l && l.lote) || '')
  .flatMap((l) => String(l).split('+')).map((l) => l.trim()).filter(Boolean))];
const etapaDe = (area, st) => (area === 'larv' ? st.estadio || '' : st.estado || '');
/** ¿El tanque `f` es el buscado? «3» = el tanque 3 de cualquier módulo o sala; «M1» / «S2» = ese grupo; «M1 3», «M1·3» o
 *  «m1-3» = ese tanque; cualquier otra cosa, si está en su rótulo («M1 · 3»), sin espacios ni mayúsculas. */
function esBuscado(f, q) {
  const s = q.toLowerCase().replace(/\s+/g, ' ').trim();
  const m = /^([ms])?\s*(\d+)?(?:\s*[·.\-/ ]\s*(\d+))?$/.exec(s);
  const corto = f.g.short.toLowerCase();
  if (m && m[1] && m[2] && m[3]) return corto === m[1] + m[2] && f.t.num === +m[3];
  if (m && m[1] && m[2]) return corto === m[1] + m[2];
  if (m && !m[1] && m[2] && !m[3]) return f.t.num === +m[2];
  return f.celdas.tq.txt.toLowerCase().replace(/\s+/g, '').includes(s.replace(/\s+/g, ''));
}
/** La tabla de un área ('larv' | 'mat'): { columnas, filas, resumen, vacio, k, dir, opciones, filtro }.
 *  `opc` = { soloAlerta, k, dir, filtro: { grupo, etapa, lote, buscar } }; `opciones` = { grupos: [{ id, nombre }], etapas,
 *  lotes } para las listas; `filtro`, el que se aplicó (sin los valores que ya no están). */
export function tablaDeTanques(grupos, area, opc, ctx) {
  const columnas = COLUMNAS_TANQUES[area], col = columnas.find((x) => x.k === opc.k) || columnas[0];
  const k = col.k, dir = col.k === opc.k && opc.dir === 'desc' ? 'desc' : 'asc';   // otra área sin esa columna: por tanque
  const base = { columnas, filas: [], resumen: '', k, dir, opciones: { grupos: [], etapas: [], lotes: [] }, filtro: { ...SIN_FILTRO, buscar: (opc.filtro && opc.filtro.buscar) || '' } };
  if (!ctx.cargado) return { ...base, vacio: 'Cargando datos de producción…' };
  const activo = area === 'larv' ? (st) => st.estado === 'cultivo' : (st) => st.vivos > 0;
  const todas = [];
  grupos.forEach((g, gi) => { if (g.kind === area) g.tanks.forEach((t) => { if (t.st && activo(t.st)) todas.push(filaDeTanque(g, t, gi)); }); });
  const que = area === 'larv' ? 'en cultivo' : 'con reproductores', enAlerta = todas.filter((f) => f.alerta).length;
  if (!todas.length) return { ...base, vacio: 'Ningún tanque ' + que + (ctx.mesPasado ? ' en ' + ctx.mesPasado.mes : '') + '.' };
  const resumen = ent(todas.length) + (todas.length === 1 ? ' tanque ' : ' tanques ') + que + ' · '
    + (enAlerta ? ent(enAlerta) + ' en alerta' : 'ninguno en alerta') + (ctx.mesPasado ? ' (' + ctx.mesPasado.mes + ')' : '');
  // las listas: lo que hay entre los activos (grupos en el orden del plano; estadíos en el biológico; lotes y estados, natural)
  const grupoIds = [...new Set(todas.map((f) => f.g.id))];
  const opciones = {
    grupos: grupoIds.map((id) => { const g = todas.find((f) => f.g.id === id).g; return { id, nombre: g.name }; }),
    etapas: [...new Set(todas.map((f) => etapaDe(area, f.t.st)).filter(Boolean))].sort((a, b) => (area === 'larv'
      ? (ordenEstadio(a) ?? 999) - (ordenEstadio(b) ?? 999) || a.localeCompare(b) : a.localeCompare(b, 'es'))),
    lotes: [...new Set(todas.flatMap((f) => lotesDe(f.t.st)))].sort((a, b) => a.localeCompare(b, 'es', { numeric: true })),
  };
  const pedido = { ...SIN_FILTRO, ...(opc.filtro || {}) };
  const filtro = {
    grupo: grupoIds.includes(pedido.grupo) ? pedido.grupo : '', etapa: opciones.etapas.includes(pedido.etapa) ? pedido.etapa : '',
    lote: opciones.lotes.includes(pedido.lote) ? pedido.lote : '', buscar: String(pedido.buscar || ''),
  };
  let visibles = opc.soloAlerta ? todas.filter((f) => f.alerta) : todas;
  if (!visibles.length) return { ...base, resumen, opciones, filtro, vacio: 'Ningún tanque en alerta.' };
  const conFiltro = !!(filtro.grupo || filtro.etapa || filtro.lote || filtro.buscar.trim());
  if (filtro.grupo) visibles = visibles.filter((f) => f.g.id === filtro.grupo);
  if (filtro.etapa) visibles = visibles.filter((f) => etapaDe(area, f.t.st) === filtro.etapa);
  if (filtro.lote) visibles = visibles.filter((f) => lotesDe(f.t.st).includes(filtro.lote));
  if (filtro.buscar.trim()) visibles = visibles.filter((f) => esBuscado(f, filtro.buscar));
  const resumenF = conFiltro ? resumen + ' · se ' + (visibles.length === 1 ? 've 1' : 'ven ' + ent(visibles.length)) : resumen;
  if (!visibles.length) return { ...base, resumen: resumenF, opciones, filtro, vacio: 'Ningún tanque con esos filtros.' };
  return { ...base, resumen: resumenF, opciones, filtro, vacio: '', filas: ordenarTanques(visibles, k, dir) };
}

/* ---------- 📊 Evolución de un tanque (punto 9 de la lista del 07-10 noche, usuario) ----------
   Lo que se despliega bajo la fila de un tanque del «Detalle por tanque» (los datos, estado.js · `evolucion`): larvicultura,
   la corrida entera (supervivencia, población, OD, temperatura y los tramos de estadío); maduración, los 7 días de las
   columnas «7 d» (♀, ♂, bajas y cópulas). Un mes pasado, como estaba a su CIERRE (los días posteriores no cuentan). Cada
   serie con su primer y último valor; la supervivencia, sólo desde el 2.º conteo, como la tabla (A22; punto 12, 2026-12-30); el eje es el CALENDARIO (un día sin registro deja hueco, no se junta). */
const SERIES_EVO = {
  larv: [
    { k: 'sv', titulo: 'Supervivencia', f: pct }, { k: 'pop', titulo: 'Población', f: fmtPop },
    { k: 'od', titulo: 'OD (mg/L)', f: (v) => num(v, 2, '') }, { k: 'tmp', titulo: 'Temp. (°C)', f: (v) => num(v, 1, '') },
  ],
  mat: [
    { k: 'hembras', titulo: '♀ vivas', f: ent }, { k: 'machos', titulo: '♂ vivos', f: ent },
    { k: 'bajas', titulo: 'Bajas', f: ent }, { k: 'copulas', titulo: 'Cópulas', f: ent },
  ],
};
const hay = (v) => v !== null && v !== undefined && !isNaN(v);
/**
 * { vacio, rango, desde, hasta, series: [{ k, titulo, puntos: [{ fecha, v }], ini, fin }], estadios: [{ estadio, desde,
 * hasta }], nota } de la evolución del tanque `st` del área `area` (`ini`/`fin`: { fecha, txt } del primer y el último dato).
 */
export function evolucionParaPintar(area, st, ctx) {
  const cierre = ctx && ctx.mesPasado ? ctx.mesPasado.cierre : null;
  const dias = ((st && st.evolucion) || []).filter((d) => !cierre || d.fecha <= cierre);
  if (!dias.length) {
    return { vacio: area === 'larv' ? 'Sin registros diarios de este tanque.' : 'Sin datos de los últimos 7 días.', series: [], estadios: [], nota: '' };
  }
  const desde = dias[0].fecha, hasta = dias[dias.length - 1].fecha, n = difDias(desde, hasta) + 1;
  const series = SERIES_EVO[area].map(({ k, titulo, f }) => {
    const puntos = dias.map((d) => ({ fecha: d.fecha, v: hay(d[k]) ? Number(d[k]) : null }));
    // con sólo el conteo de siembra (al cierre, en un mes pasado) aún no se ha medido: ni un 100 %
    if (k === 'sv' && puntos.filter((p) => p.v !== null).length < 2) puntos.forEach((p) => { p.v = null; });
    const con = puntos.filter((p) => p.v !== null), ext = (p) => (p ? { fecha: p.fecha, txt: f(p.v) } : null);
    return { k, titulo, puntos, ini: ext(con[0]), fin: ext(con[con.length - 1]) };
  });
  const estadios = [];
  if (area === 'larv') {
    dias.forEach((d) => {
      const prev = estadios[estadios.length - 1];
      if (!d.estadio) { if (prev) prev.hasta = d.fecha; return; }   // un día sin estadío sigue con el anterior
      if (prev && prev.estadio === d.estadio) prev.hasta = d.fecha;
      else estadios.push({ estadio: d.estadio, desde: d.fecha, hasta: d.fecha });
    });
  }
  let nota = '';
  if (area === 'larv') {
    const od = series.find((s) => s.k === 'od').fin, tmp = series.find((s) => s.k === 'tmp').fin;
    const ult = [od, tmp].filter(Boolean).map((x) => x.fecha).sort().pop();
    nota = !ult ? 'Sin lecturas de OD ni temperatura (Control_Tanque).'
      : ult < hasta ? 'OD y temperatura: sin lecturas desde el ' + dm(ult) + ' (Control_Tanque).' : '';
  } else if (dias.some((d) => d.bajas === null)) nota = 'Un día sin parte queda en blanco: no cuenta como 0.';
  return { vacio: '', desde, hasta, rango: dm(desde) + ' al ' + dm(hasta) + ' · ' + n + (n === 1 ? ' día' : ' días'), series, estadios, nota };
}
const r1 = (v) => Math.round(v * 10) / 10;
/**
 * El trazo de una serie en un lienzo de `ancho` × `alto` (unidades del SVG): x por la FECHA entre `desde` y `hasta`, y
 * de su mínimo (abajo) a su máximo (arriba); una serie plana va por el medio. `d` corta en los huecos (null) y
 * `marcas` son los puntos con dato. Puro.
 */
export function trazoSerie(puntos, desde, hasta, ancho = 160, alto = 40, margen = 4) {
  const vals = puntos.filter((p) => p.v !== null).map((p) => p.v);
  if (!vals.length) return { d: '', marcas: [] };
  let min = Math.min(...vals), max = Math.max(...vals);
  if (min === max) { min -= 1; max += 1; }
  const total = difDias(desde, hasta);
  const x = (f) => (total ? margen + difDias(desde, f) / total * (ancho - 2 * margen) : ancho / 2);
  const y = (v) => margen + (max - v) / (max - min) * (alto - 2 * margen);
  let d = '', abierto = false, previa = null;
  const marcas = [];
  puntos.forEach((p) => {
    if (p.v === null) { abierto = false; return; }
    if (previa && difDias(previa, p.fecha) > 1) abierto = false;   // faltan días entre los dos: hueco
    const X = r1(x(p.fecha)), Y = r1(y(p.v));
    d += (abierto ? ' L' : (d ? ' M' : 'M')) + X + ' ' + Y;
    abierto = true; previa = p.fecha;
    marcas.push({ x: X, y: Y });
  });
  return { d, marcas };
}

/* ---------- 📊 Cronograma del ciclo (T3 de Análisis, 2026-10-06, usuario) ----------
   Lo que se dibuja del cronograma (estado.js · cronogramaPlanta): un eje de fechas COMÚN —de la siembra más antigua de lo
   que se ve hasta hoy (o el cierre del mes elegido), como mucho los últimos VENTANA_CRONO días— y una fila por módulo (los
   10, siempre) con sus tramos de etapa en %, el despacho (🚚 en el primero y rayado desde él), la marca gris de la
   desinfección, la etiqueta del final («día 22 · PL8», «despachada 02/10»…) y el detalle de cada tramo. */
export const VENTANA_CRONO = 60;
export function cronogramaParaPintar(grupos, crono, ctx) {
  if (!ctx.cargado || !crono) return { vacio: ctx.cargado ? 'Sin datos de larvicultura.' : 'Cargando datos de producción…', filas: [], marcas: [] };
  const hasta = crono.hasta, larv = grupos.filter((g) => g.kind === 'larv');
  const inicios = larv.map((g) => crono.modulos[g.id]).flatMap((c) => (!c ? [] : c.inicio ? [c.inicio] : c.ultimo ? [c.ultimo] : []));
  let desde = inicios.length ? inicios.reduce((a, b) => (a < b ? a : b)) : masDias(hasta, -27);
  if (difDias(desde, hasta) > VENTANA_CRONO - 1) desde = masDias(hasta, -(VENTANA_CRONO - 1));
  const total = difDias(desde, hasta) + 1, r2 = (v) => Math.round(v * 100) / 100;
  const pos = (iso) => Math.max(0, Math.min(total, difDias(desde, iso))) / total * 100;   // el comienzo del día, en %
  const ancho = (a, b) => Math.max(0, pos(masDias(b, 1)) - pos(a));
  const medio = (iso) => r2(pos(iso) + 50 / total);
  const marcas = [], paso = total > 49 ? 14 : 7;
  for (let d = 0; d < total; d += paso) marcas.push({ pct: r2(pos(masDias(desde, d))), txt: dm(masDias(desde, d)) });
  const filas = larv.map((g) => {
    const c = crono.modulos[g.id] || { tipo: 'sin' };
    const f = { g, id: g.id, short: g.short, tipo: c.tipo, corrida: c.corrida || null, tramos: [], desp: null, camion: null, desinf: null, cortada: false };
    if (c.tipo === 'sin') { f.etiqueta = 'sin corrida'; f.aria = g.name + ': sin corrida'; return f; }
    const C = 'C' + c.corrida;
    if (c.tipo === 'desinfeccion') {
      f.etiqueta = 'pre-siembra (' + C + ')' + (c.ultimo ? ' · desinfección ' + dm(c.ultimo) : '');
      if (c.ultimo && c.ultimo >= desde) f.desinf = medio(c.ultimo);
      f.aria = g.name + ': ' + f.etiqueta; return f;
    }
    f.cortada = c.inicio < desde;
    const desdeDe = (iso) => (iso < desde ? desde : iso);
    f.tramos = c.tramos.filter((t) => t.hasta >= desde).map((t, i, arr) => ({
      key: t.key, color: t.color, left: r2(pos(desdeDe(t.desde))), width: r2(ancho(desdeDe(t.desde), t.hasta)),
      detalle: g.short + ' · ' + C + ' · ' + t.label + (t.range ? ' (' + t.range + ')' : '') + ' · ' + dm(t.desde) + '–' + dm(t.hasta) + ' · '
        + t.dias + (t.dias === 1 ? ' día' : ' días') + (c.tipo === 'cultivo' && i === arr.length - 1 ? (ctx.mesPasado ? ' · sigue al cierre' : ' · sigue hoy') : ''),
    }));
    if (c.despacho && c.fin >= desde) {
      f.desp = { left: r2(pos(desdeDe(c.despacho.desde))), width: r2(ancho(desdeDe(c.despacho.desde), c.fin)) };
      if (c.despacho.desde >= desde) f.camion = r2(pos(c.despacho.desde));
    }
    f.etiqueta = c.tipo === 'despachado' ? 'despachada ' + dm(c.despacho.hasta) + ' · ' + C
      : 'día ' + c.dias + (c.estadio ? ' · ' + c.estadio : '') + (c.despacho ? ' · despachando desde ' + dm(c.despacho.desde) : '');
    f.aria = g.name + ', ' + C + ': ' + f.etiqueta;
    return f;
  });
  const cortePct = medio(hasta);
  return {
    // una marca pegada a la de «hoy»/«cierre» se le montaría encima (medido en el celular): se omite
    vacio: '', desde, hasta, marcas: marcas.filter((m) => m.pct < cortePct - 12), filas, corte: ctx.mesPasado ? 'cierre' : 'hoy', cortePct,
    nota: 'Cada barra va de la siembra ' + (ctx.mesPasado ? 'al cierre de ' + ctx.mesPasado.mes : 'a hoy') + ' (o al despacho), por etapa: la del estadío más '
      + 'avanzado de cada día.' + (difDias(desde, hasta) + 1 >= VENTANA_CRONO ? ' Se ven los últimos ' + VENTANA_CRONO + ' días.' : '') + ' Toca un tramo para su detalle.',
  };
}
