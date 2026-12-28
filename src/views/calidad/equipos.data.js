/* ============================================================
   🔎 CALIDAD · 🧰 EQUIPOS · los cálculos de la vista (2026-12-28, usuario). Puro: sin DOM.

   La hoja «Equipos AsT» la escribe la ficha 🧰 de Registros, una fila por SUCESO. Qué equipo hay, cómo está y qué se le
   debe lo dice el MISMO modelo de la ficha (equipos-ast.model.js): la tablet y el tablero no pueden dar cifras distintas.
   Aquí sólo se agrupa: por departamento, por semana y por punto que falla.
   ============================================================ */
import {
  EQA_SHEET, EQA_TIPOS, EQA_DIAS, EQA_FUERA, eqaDesdeFila, eqaUnir, eqaOrdenar, eqaInventario, eqaGrupo, eqaSituacion, eqaSemana, eqaSumar, eqaDmy,
} from '../registros/lib/equipos-ast.model.js';

export const GRUPOS = Object.keys(EQA_TIPOS);
const lista = (t) => String(t || '').split('·').map((x) => x.trim()).filter(Boolean);
const orden = (a, b) => a.localeCompare(b, 'es', { numeric: true });

/** Los sucesos del libro, en orden y sin repetir por ID. */
export const leerSucesos = (rows) => eqaUnir((rows || []).filter((r) => r && r._SheetOrigin === EQA_SHEET).map(eqaDesdeFila), []);

/** Los sucesos de los equipos de unos tipos. */
export const deGrupos = (sucesos, grupos) => sucesos.filter((s) => grupos.includes(eqaGrupo(s.equipo)));

/** Lo que pide atención un equipo HOY, lo más grave primero, sin contar la revisión semanal (va aparte). */
export function motivos(o) {
  const { e, x } = o, m = [];
  if (e.estado === 'Dañado') m.push({ peso: 5, texto: 'Dañado desde el ' + eqaDmy(e.desde) });
  x.prestamos.filter((p) => p.vencido).forEach((p) => m.push({ peso: 4, texto: `Préstamo vencido: ${p.s.alcance.toLowerCase()} en ${p.s.destino}, debía volver el ${eqaDmy(p.s.devolver)}` }));
  if (e.estado === 'Con observación') m.push({ peso: 3, texto: 'Con observación desde el ' + eqaDmy(e.desde) });
  if (x.cuenta) x.accesorios.forEach((a) => m.push({ peso: 2, texto: `${a[0]}: ${a[1].toLowerCase()}` }));
  return m;
}
/** Los que piden atención, por gravedad. Lo que está fuera de uso no sale: lleva su propia lista. */
export function atencion(resumen) {
  return resumen.todos.filter((o) => o.x.cuenta).map((o) => ({ ...o, motivos: motivos(o) })).filter((o) => o.motivos.length)
    .sort((a, b) => b.motivos[0].peso - a.motivos[0].peso || orden(a.e.depto || '', b.e.depto || ''));
}

/** Por departamento: cuántos cuentan, cuántos están al día, con problemas y sin calibrar. */
export function porDepto(resumen) {
  const d = {};
  resumen.cuentan.forEach(({ e, x }) => {
    const k = e.depto || 'Sin departamento', r = (d[k] = d[k] || { depto: k, cuentan: 0, alDia: 0, problemas: 0, calibrar: 0 });
    r.cuentan++;
    if (!x.pendiente) r.alDia++;
    if (x.problema) r.problemas++;
    if (x.calPendiente) r.calibrar++;
  });
  return Object.values(d).map((r) => ({ ...r, pct: pct(r.alDia, r.cuentan) })).sort((a, b) => a.pct - b.pct || orden(a.depto, b.depto));
}
export const pct = (n, de) => (de ? Math.round((n / de) * 100) : 0);

/**
 * El cumplimiento de cada semana (lunes a domingo), como lo cuenta el PDF de la ficha: los equipos que había al CERRAR esa
 * semana y no estaban fuera de uso, y de ellos cuántos tuvieron alguna revisión dentro. La semana en curso se corta en hoy.
 * No empieza antes del primer suceso: sin lista de equipos no hay nada que cumplir.
 */
export function semanas(sucesos, hoy, cuantas) {
  const l = eqaOrdenar(sucesos).filter((s) => s.fecha <= hoy);
  if (!l.length) return [];
  const primera = eqaSemana(l[0].fecha)[0], out = [];
  for (let lunes = eqaSemana(hoy)[0]; lunes >= primera && out.length < cuantas; lunes = eqaSumar(lunes, -7)) {
    const domingo = eqaSumar(lunes, 6), corte = domingo < hoy ? domingo : hoy;
    const hasta = l.filter((s) => s.fecha <= corte);
    const rev = new Set(hasta.filter((s) => s.registro === 'Revisión' && s.fecha >= lunes).map((s) => s.eqId));
    const deptos = {};
    let cuentan = 0, revisados = 0;
    eqaInventario(hasta).filter((e) => !EQA_FUERA.includes(e.estado)).forEach((e) => {
      const k = e.depto || 'Sin departamento', d = (deptos[k] = deptos[k] || { cuentan: 0, revisados: 0 });
      cuentan++; d.cuentan++;
      if (rev.has(e.eqId)) { revisados++; d.revisados++; }
    });
    out.push({ lunes, domingo, enCurso: domingo >= hoy, cuentan, revisados, pct: pct(revisados, cuentan), deptos });
  }
  return out.reverse();
}

/** Los puntos que más salen en Atención o Mal en las revisiones desde una fecha, con en cuántos equipos distintos. */
export function puntosQueFallan(sucesos, desde) {
  const p = {};
  sucesos.filter((s) => s.registro === 'Revisión' && s.fecha >= desde).forEach((s) => {
    [['atencion', 'atencion'], ['mal', 'mal']].forEach(([campo, k]) => lista(s[campo]).forEach((punto) => {
      const g = eqaGrupo(s.equipo), id = g + '|' + punto, r = (p[id] = p[id] || { grupo: g, punto, atencion: 0, mal: 0, equipos: new Set() });
      r[k]++; r.equipos.add(s.eqId);
    }));
  });
  return Object.values(p).map((r) => ({ ...r, equipos: r.equipos.size, veces: r.atencion + r.mal }))
    .sort((a, b) => b.veces - a.veces || b.mal - a.mal || orden(a.punto, b.punto));
}

/** El inventario con su situación, por los filtros de la tabla. El texto busca en código, marca, encargado, área y ubicación. */
export function filtrar(resumen, { depto = '', estado = '', texto = '' } = {}) {
  const t = plano(texto);
  return resumen.todos.filter(({ e }) => (!depto || e.depto === depto) && (!estado || (e.estado || 'Sin estado') === estado)
    && (!t || plano([e.equipo, e.marca, e.codigo, e.encargado, e.depto, e.ubicacion].join(' ')).includes(t)));
}
const plano = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
export const unicos = (l) => [...new Set(l.filter(Boolean))].sort(orden);
export { EQA_TIPOS, EQA_DIAS, eqaSituacion };
