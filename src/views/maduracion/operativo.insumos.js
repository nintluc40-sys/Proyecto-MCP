/* ============================================================
   MADURACIÓN · OPERATIVO — 📦 INSUMOS en 🔄 Manejo (2026-12-16)

   Lo consumido de la hoja «Maduración Insumos» (la ficha 📦 Insumos de Registros) en el período del tablero. Hasta hoy
   el tablero sólo la usaba para marcarla «atrasada» (`ESPERA_DIAS.insumos`); ningún bloque enseñaba lo consumido.
   Módulo PURO: ni DOM ni red.

   Decisiones del usuario (16-12), sin re-preguntar:
     · VA DENTRO DE 🔄 MANEJO, como un bloque más tras Movimientos y Tratamientos: Manejo es «lo que se le HACE a la
       planta», y la sub-nav no crece.
     · TOTALES POR PRODUCTO, con su unidad, separados en Químicos y Utilitarios, con la parte de cada turno
       (Matutino / Nocturno) y cuántos días tienen registro.
     · UN REGISTRO DE UN PERIODO («Fecha hasta», desde el 10-12) que cae sólo EN PARTE dentro del período del tablero se
       cuenta ENTERO y se MARCA: no se inventa cómo se gastó día a día (repartirlo supondría que se gastó parejo).

   🔑 Se suma por PRODUCTO Y UNIDAD, no por producto: si un mismo producto llegara con dos unidades (la del catálogo
   cambió alguna vez, o la fila trae otra), sumarlas daría un número sin sentido. Cada unidad va en su renglón, marcado.
   🔑 La hoja es de TODA el área: no dice sala, tanque ni lote. Ningún filtro del tablero le aplica (DIMENSIONES
   `insumos: []`), y lo que esté puesto se devuelve en `ignora` para que el bloque lo DIGA, como los demás.
   ============================================================ */
import {
  MAD_INS_CATALOGO, MAD_INS_TIPOS, MAD_INS_TURNOS, insProducto, insCantidad, insFechaIso, insHastaIso,
} from '../registros/lib/ficha-maduracion-insumos.schema.js';
import { sumarDias } from '../registros/lib/mad-libro.js';
import { filtrosNoAplicados } from './operativo.tablero.js';

const txt = (v) => String(v == null ? '' : v).trim();
const r3 = (n) => Math.round(n * 1000) / 1000;
/* Los turnos son los de la ficha (`MAD_INS_TURNOS`, 2026-12-18): aquí había una copia de la lista. */
const ORDEN = new Map(MAD_INS_CATALOGO.map((c, i) => [c.p, i]));

/** Lo que el filtro no puede aplicar aquí: TODO lo que esté puesto (la hoja no dice sala, tanque ni lote). */
export function ignoraDeInsumos(F) {
  return filtrosNoAplicados(F, []);
}

/** Los días de [desde, hasta] (ISO, ambos incluidos). Tope de 400 por si una fila trae un periodo absurdo. */
function diasDe(desde, hasta) {
  const out = [];
  for (let d = desde, n = 0; d <= hasta && n < 400; d = sumarDias(d, 1), n++) out.push(d);
  return out;
}

/**
 * Los insumos del período: un renglón por producto y unidad, agrupados por tipo.
 * @param fuentes  el modelo del tablero (`fuentes.insumos`: las filas de «Maduración Insumos», por su cabecera)
 * @param periodo  { desde, hasta } en ISO, o null = todo
 * @param F        el filtro del tablero (sólo para decir lo que no se aplica)
 */
export function insumosDelPeriodo(fuentes, periodo, F) {
  const filas = (fuentes && fuentes.insumos) || [];
  const p = periodo && periodo.desde && periodo.hasta ? periodo : null;
  const por = new Map();
  const diasConRegistro = new Set();
  let registros = 0, parciales = 0, sinFecha = 0, sinCantidad = 0;
  for (const r of filas) {
    const fecha = insFechaIso(r.Fecha);
    if (!fecha) { sinFecha++; continue; }
    const hastaFila = insHastaIso(r);
    const fin = hastaFila && hastaFila > fecha ? hastaFila : fecha;
    if (p && (fecha > p.hasta || fin < p.desde)) continue;   // no toca el período
    const q = insCantidad(r.Cantidad);
    if (q === null || !(q > 0)) { sinCantidad++; continue; }
    const cat = insProducto(r.Producto);
    const producto = cat ? cat.p : txt(r.Producto) || '(sin producto)';
    const unidad = txt(r.Unidad) || (cat ? cat.u : '');
    const tipo = (cat && cat.t) || (MAD_INS_TIPOS.includes(txt(r.Tipo)) ? txt(r.Tipo) : 'Otros');
    const clave = producto + '|' + unidad;
    let x = por.get(clave);
    if (!x) {
      x = { producto, unidad, tipo, total: 0, turnos: Object.fromEntries(MAD_INS_TURNOS.map((t) => [t, 0])), sinTurno: 0, registros: 0,
        dias: new Set(), parciales: 0, enCatalogo: !!cat, unidadDelCatalogo: cat ? cat.u : '' };
      por.set(clave, x);
    }
    x.total += q;
    x.registros++;
    registros++;
    const turno = txt(r.Turno);
    if (MAD_INS_TURNOS.includes(turno)) x.turnos[turno] += q; else x.sinTurno += q;
    // Los días con registro: los del registro que caen DENTRO del período (un periodo cuenta todos los suyos).
    const desdeD = p && fecha < p.desde ? p.desde : fecha;
    const hastaD = p && fin > p.hasta ? p.hasta : fin;
    for (const d of diasDe(desdeD, hastaD)) { x.dias.add(d); diasConRegistro.add(d); }
    if (p && (fecha < p.desde || fin > p.hasta)) { x.parciales++; parciales++; }
  }
  const productos = [...por.values()].map((x) => ({
    producto: x.producto, unidad: x.unidad, tipo: x.tipo, enCatalogo: x.enCatalogo,
    otraUnidad: x.enCatalogo && x.unidad !== x.unidadDelCatalogo,
    total: r3(x.total), matutino: r3(x.turnos.Matutino), nocturno: r3(x.turnos.Nocturno), sinTurno: r3(x.sinTurno),
    registros: x.registros, dias: x.dias.size, parciales: x.parciales,
  })).sort((a, b) => {
    const oa = ORDEN.has(a.producto) ? ORDEN.get(a.producto) : 1e6, ob = ORDEN.has(b.producto) ? ORDEN.get(b.producto) : 1e6;
    return oa - ob || (a.producto < b.producto ? -1 : a.producto > b.producto ? 1 : 0) || (a.unidad < b.unidad ? -1 : 1);
  });
  const tipos = [...MAD_INS_TIPOS, 'Otros'];
  const porTipo = tipos.map((tipo) => ({ tipo, productos: productos.filter((x) => x.tipo === tipo) })).filter((g) => g.productos.length);
  return { productos, porTipo, registros, dias: diasConRegistro.size, parciales, sinFecha, sinCantidad, ignora: ignoraDeInsumos(F) };
}
