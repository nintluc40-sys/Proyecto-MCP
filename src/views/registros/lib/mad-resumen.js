/* ============================================================
   MADURACIÓN · RESUMEN RÁPIDO (pestaña ⚖️ Saldo, 2026-09-15, usuario)

   «Lo actual que se tiene en maduración y cómo van todas sus variables», deducido de las hojas:
   el libro mayor (vivos, muertos, estados) + Sala (ambiente) + Tanques (pesos, mudas, cópulas) +
   Desoves + Tratamientos. Módulo PURO; el monolito lleva su copia inline y la paridad la ata.

   Definiciones (decididas por el usuario, 2026-09-15):
     · Tasa de mortalidad = muertos acumulados ÷ animales ingresados al lote × 100, por sexo y total.
     · % Mudas y % Cópulas = los del ÚLTIMO registro diario de los tanques del lote ÷ vivos de ese día
       (mudas sobre vivos totales; cópulas sobre hembras vivas), con el libro al cierre de ese día.
     · Nauplios/Hembra = N5 ÷ desoves · Tasa de fertilidad = N2 ÷ Total de huevos × 100. Las dos sólo
       sobre los desoves que YA tienen su N5 / su N2: un desove pendiente no diluye la cifra.
       2026-10-01 (usuario: «sale 2134,82 %») · la tasa, sólo de los desoves con N2 Y huevos contados: casi ninguno
       traía «Total de huevos», y su N2 entraba arriba sin sus huevos abajo.
   Confirmadas por el usuario el 2026-09-15: Δ = promedio del último registro de la sala menos el del registro
   anterior; CV = desviación estándar MUESTRAL de las lecturas del último registro ÷ su promedio × 100;
   el peso es el promedio de los tanques del lote en la última fecha con peso (🆕 2026-10-25: el de los pesos de
   referencia de sus tanques, ponderado por sus animales en cada uno; ver `peso` en resumenLotes). «Último registro» es el último
   que TRAE esa variable (H2): un registro de sólo estado no borra la T° del día anterior.
   ============================================================ */

import { construirLibro, sumarDias, ubicKey, CUARENTENA_DIAS, ESTADO_PRODUCCION, ESTADO_CUARENTENA, ESTADO_CERRADO } from './mad-libro.js';
import { MAD_TANQUES_POR_SALA, MAD_SALA_TONELADAS, areaTanqueM2 } from './ficha-maduracion-ingreso.schema.js';
import { alimPesosDeReferencia } from './ficha-maduracion-alimentacion.schema.js';
import { lotesDeMix } from './ficha-maduracion-desoves.schema.js';

export const RESUMEN_TEMPS = ['Temperatura 2:00', 'Temperatura 4:00', 'Temperatura 6:00', 'Temperatura 8:00', 'Temperatura 10:00', 'Temperatura 12:00',
  'Temperatura 14:00', 'Temperatura 16:00', 'Temperatura 18:00', 'Temperatura 20:00', 'Temperatura 22:00', 'Temperatura 0:00'];
/* El O₂, cada 2 h desde el 2026-12-21 (usuario: «como el de temperatura»): las 12 columnas, en el orden de la hora. En la hoja las
   8 nuevas van al final (las de antes no se movieron), así que el orden de aquí NO es el de la hoja: se leen por su nombre. */
export const RESUMEN_OXIGENOS = ['Oxígeno 02:00', 'Oxígeno 04:00', 'Oxígeno 06:00', 'Oxígeno 08:00', 'Oxígeno 10:00', 'Oxígeno 12:00',
  'Oxígeno 14:00', 'Oxígeno 16:00', 'Oxígeno 18:00', 'Oxígeno 20:00', 'Oxígeno 22:00', 'Oxígeno 00:00'];
export const RESUMEN_MAX_TRAT = 5;

const txt = (v) => (v === null || v === undefined ? '' : String(v).trim());
const num = (v) => {
  const t = txt(v);
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
};
const ent = (v) => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
};
const r2 = (n) => Math.round(n * 100) / 100;
const fecha10 = (v) => txt(v).slice(0, 10);
const esFecha = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v);
const loteKey = (s) => txt(s).toUpperCase().replace(/\s+/g, '');
const porNombre = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** Días entre dos fechas `YYYY-MM-DD` (b − a), en UTC. */
export function diasEntre(a, b) {
  const x = /^(\d{4})-(\d{2})-(\d{2})$/.exec(txt(a));
  const y = /^(\d{4})-(\d{2})-(\d{2})$/.exec(txt(b));
  if (!x || !y) return '';
  return Math.round((Date.UTC(+y[1], +y[2] - 1, +y[3]) - Date.UTC(+x[1], +x[2] - 1, +x[3])) / 86400000);
}

/** Lecturas de un registro, en el orden del día: promedio, última, CV (muestral) y cuántas hay. */
export function estadisticaDia(valores) {
  const v = (valores || []).map((x) => num(x)).filter((n) => n !== null);
  if (!v.length) return { n: 0, prom: '', ultima: '', cv: '' };
  const prom = v.reduce((a, b) => a + b, 0) / v.length;
  let cv = '';
  if (v.length >= 2 && prom !== 0) {
    const sd = Math.sqrt(v.reduce((a, b) => a + (b - prom) * (b - prom), 0) / (v.length - 1));
    cv = r2((sd / Math.abs(prom)) * 100);
  }
  return { n: v.length, prom: r2(prom), ultima: r2(v[v.length - 1]), cv };
}

/* EL RAS COMO LO ELIGE LA FICHA (usuario, 2026-09-19: «corrige el tema del RAS»). La ficha de Salas envía «No» o un
   porcentaje («10%»… «100%»), pero Google Sheets convierte el porcentaje en NÚMERO al guardarlo y `?p=rows` lo
   devuelve como la FRACCIÓN: «100%» llega como 1 y «15%» como 0,15 (medido el 2026-09-19). El Saldo enseñaba «1».
   Una fracción de 0 a 1 vuelve a su porcentaje (con dos decimales como mucho); lo demás se queda como está: «No», los
   «SI»/«NO» de antes del 2026-09-15 y un número mayor que 1, que no es ninguna opción de la ficha —inventarle un
   porcentaje sería peor que enseñarlo tal cual—. El monolito lleva su gemelo (`_madResRasTxt`) y la paridad los ata. */
export function rasComoTexto(v) {
  const t = txt(v);
  return /^\d+(\.\d+)?$/.test(t) && Number(t) <= 1 ? Math.round(Number(t) * 10000) / 100 + '%' : t;
}

const recientes = (filas) => filas.slice().sort((a, b) => porNombre(fecha10(b.Fecha), fecha10(a.Fecha))).slice(0, RESUMEN_MAX_TRAT);

/* «El ÚLTIMO registro que TRAE esa variable», que es la regla H2 de arriba, aplicada a una sola
   columna y agrupando por otra. Vale para las toneladas por sala y para la alcalinidad por área:
   las dos se registran de vez en cuando, no todos los días, y tomar «el último registro» a secas
   las dejaría en blanco en cuanto alguien guarde una fila sin ellas. */
const ultimoPor = (filas, clave, col) => {
  const m = new Map();
  (filas || []).filter((r) => txt(r[clave]) !== '' && esFecha(fecha10(r.Fecha)) && num(r[col]) !== null)
    .sort((a, b) => porNombre(fecha10(a.Fecha), fecha10(b.Fecha)))
    .forEach((r) => m.set(txt(r[clave]), { valor: num(r[col]), fecha: fecha10(r.Fecha) }));
  return m;
};

/* Las TONELADAS de una sala: lo registrado manda; si nunca se registró, el catálogo. Nunca queda
   en blanco cuando la sala es conocida, que es lo que permite estimar la carga desde el día uno. */
const toneladasDe = (tons, sala) => {
  const t = tons.get(sala);
  if (t) return t;
  const d = MAD_SALA_TONELADAS[sala];
  return { valor: d == null ? '' : d, fecha: '' };
};

/* VOLUMEN de UN tanque de la sala, en m³ (1 t de agua = 1 m³).
   🔑 LAS TONELADAS SON POR TANQUE, NO DE LA SALA ENTERA, y no es una interpretación: el Excel del
   módulo («SEPTIEMBRE 2026») trae la fórmula con su rótulo —«Carga volumetrica (kG/m3)» = biomasa
   del tanque ÷ 4,65 en la Sala 1 y ÷ 19 en la Sala 2— y cuadra al decimal con el tanque 1
   (5,43 kg ÷ 4,65 = 1,168). Repartir además las toneladas entre los tanques de la sala multiplicaba
   la carga por el número de tanques: 14,8 kg/m³ donde son 1,17.
   Sigue llamándose «PROMEDIO» porque la cifra es la misma para todos los tanques de la sala: es el
   volumen típico de uno de ellos, no el medido en ése. */
const volumenTanque = (sala, toneladas) => {
  void sala;
  return toneladas === '' ? '' : r2(toneladas);
};
const lotesDeCelda = (v) => txt(v).split(',').map(loteKey).filter(Boolean);

function resumenSalas(filasSala, libro, filasTrat, tons, alc) {
  const porSala = new Map();
  (filasSala || []).forEach((r) => {
    const s = txt(r.Sala);
    if (!s || !esFecha(fecha10(r.Fecha))) return;
    if (!porSala.has(s)) porSala.set(s, []);
    porSala.get(s).push(r);
  });
  const nombres = new Set(porSala.keys());
  for (const T of libro.tanques.values()) if (T.machos + T.hembras > 0) nombres.add(T.sala);
  return [...nombres].sort(porNombre).map((sala) => {
    const filas = (porSala.get(sala) || []).slice().sort((a, b) => porNombre(fecha10(a.Fecha), fecha10(b.Fecha)));
    /* H2 (2026-09-15) · CADA VARIABLE SALE DEL ÚLTIMO REGISTRO QUE LA TRAE, no del último registro a secas: un
       registro con sólo el estado (el de «Proponer estado», medido en producción) dejaba la T° y el O2 en blanco, y
       uno con sólo lecturas dejaba el estado en blanco. El Δ compara con el registro anterior que también la trae. */
    const ultimaCon = (tiene) => filas.filter(tiene).pop() || null;
    const variable = (cols) => {
      const con = filas.filter((r) => cols.some((c) => num(r[c]) !== null));
      const u = con.length ? con[con.length - 1] : null;
      const f = u ? fecha10(u.Fecha) : '';
      const p = con.filter((r) => fecha10(r.Fecha) < f).pop() || null;
      const a = estadisticaDia(u ? cols.map((c) => u[c]) : []);
      const b = estadisticaDia(p ? cols.map((c) => p[c]) : []);
      return { prom: a.prom, ultima: a.ultima, cv: a.cv, delta: a.prom === '' || b.prom === '' ? '' : r2(a.prom - b.prom), fecha: f };
    };
    const conEstado = ultimaCon((r) => txt(r.Estado) !== '');
    const conRas = ultimaCon((r) => txt(r.RAS) !== '');
    const lotes = [];
    let animalesProduccion = 0;
    let animalesCuarentena = 0;
    for (const L of libro.lotes.values()) {
      const S = (L.salas || []).find((x) => x.sala === sala);
      if (!S || S.machos + S.hembras === 0) continue;
      lotes.push({ lote: L.lote, estado: S.estado, machos: S.machos, hembras: S.hembras });
      if (S.estado === ESTADO_PRODUCCION) animalesProduccion += S.machos + S.hembras;
      if (S.estado === ESTADO_CUARENTENA) animalesCuarentena += S.machos + S.hembras;
    }
    lotes.sort((a, b) => porNombre(a.lote, b.lote));
    const enProduccion = new Set(lotes.filter((l) => l.estado === ESTADO_PRODUCCION).map((l) => l.lote));
    let tanquesProduccion = 0;
    for (const T of libro.tanques.values()) {
      if (T.sala === sala && T.composicion.some((c) => (c.machos > 0 || c.hembras > 0) && enProduccion.has(c.lote))) tanquesProduccion++;
    }
    const tratamientos = recientes((filasTrat || []).filter((r) => txt(r.Sala) === sala))
      .map((r) => ({ fecha: fecha10(r.Fecha), tipo: txt(r.Tipo), area: txt(r['Área']), lotes: txt(r.Lotes), productos: txt(r.Productos), ras: txt(r['Productos RAS']) }));
    const ton = toneladasDe(tons, sala);
    /* La alcalinidad se registra en la ficha «Inf. Supervisor» POR ÁREA, y las áreas son el RAS y
       las salas: aquí sale la del área que se llama como esta sala. La del RAS va en su tarjeta.
       PE1.5 (2026-09-16): de día y de noche, cada turno con su última cifra y su fecha. */
    const alcalinidad = { dia: alc.dia.get(sala) || { valor: '', fecha: '' }, noche: alc.noche.get(sala) || { valor: '', fecha: '' } };
    return {
      sala, fecha: conEstado ? fecha10(conEstado.Fecha) : '', estado: conEstado ? txt(conEstado.Estado) : '',
      ras: conRas ? rasComoTexto(conRas.RAS) : '', fechaRas: conRas ? fecha10(conRas.Fecha) : '', lotes,
      toneladas: ton.valor, fechaToneladas: ton.fecha, volumenTanque: volumenTanque(sala, ton.valor),
      tanquesSala: (MAD_TANQUES_POR_SALA[sala] || []).length, alcalinidad,
      temp: variable(RESUMEN_TEMPS),
      ox: variable(RESUMEN_OXIGENOS),
      tanquesProduccion, animalesProduccion, animalesCuarentena, tratamientos,
    };
  });
}

function acumularDesoves(filas) {
  const m = new Map();
  (filas || []).forEach((r) => {
    const k = loteKey(r.Lote);
    if (!k) return;
    if (!m.has(k)) m.set(k, { desoves: 0, huevos: 0, noViables: 0, n2: 0, n5: 0, huevosConN2: 0, n2ConHuevos: 0, desovesConN5: 0 });
    const a = m.get(k);
    const n2 = ent(r.N2);
    const n5 = ent(r.N5);
    a.desoves += ent(r.Desoves);
    a.huevos += ent(r['Total de huevos']);
    a.noViables += ent(r['Hembras no viables']);
    a.n2 += n2;
    a.n5 += n5;
    if (n2 > 0) a.huevosConN2 += ent(r['Total de huevos']);
    if (n2 > 0 && ent(r['Total de huevos']) > 0) a.n2ConHuevos += n2;
    if (n5 > 0) a.desovesConN5 += ent(r.Desoves);
  });
  return m;
}

/* LA REVISIÓN DE NAUPLIOS de «Inf. Supervisor», del ÚLTIMO día que la tiene, por lote.
   Sus filas viven en la MISMA hoja que la mortalidad de hembras y que la alcalinidad, y las tres
   se distinguen por la columna que sólo ellas traen: «Revisión» aquí, «Tipo de tanque» en la
   mortalidad y «Área» en la alcalinidad. Mezclarlas es justo el defecto que el libro mayor tuvo
   que corregir dos veces, así que el filtro se escribe una vez y se comprueba. */
function naupliosPorLote(filas) {
  const m = new Map();
  (filas || []).filter((r) => txt(r['Revisión']) !== '' && loteKey(r.Lote) !== '' && esFecha(fecha10(r.Fecha)))
    .sort((a, b) => porNombre(fecha10(a.Fecha), fecha10(b.Fecha)))
    .forEach((r) => {
      const k = loteKey(r.Lote);
      const f = fecha10(r.Fecha);
      const a = m.get(k);
      if (!a || a.fecha !== f) m.set(k, { fecha: f, revisiones: [] });
      m.get(k).revisiones.push({
        revision: txt(r['Revisión']), deformidad: txt(r.Deformidad), actividad: txt(r.Actividad), hongos: txt(r.Hongos),
        fototropismo: txt(r.Fototropismo), aireacion: txt(r['Aireación']),
        salinidad: num(r.Salinidad) === null ? '' : num(r.Salinidad), temperatura: num(r.Temperatura) === null ? '' : num(r.Temperatura),
      });
    });
  return m;
}

function resumenLotes(fuentes, libro, hoy) {
  const alDia = new Map();
  const libroAl = (fecha) => {
    if (!alDia.has(fecha)) alDia.set(fecha, construirLibro(fuentes, { hoy: fecha, hasta: fecha }));
    return alDia.get(fecha);
  };
  const filasTanque = (fuentes.tanques || []).filter((r) => txt(r.Sala) && ent(r.Tanque) && esFecha(fecha10(r.Fecha)));
  const desoves = acumularDesoves(fuentes.desoves);
  const trat = fuentes.tratamientos || [];
  const tons = ultimoPor(fuentes.sala, 'Sala', 'Toneladas');
  const nauplios = naupliosPorLote(fuentes.mortDesove);
  const pesosRef = alimPesosDeReferencia(fuentes, libro);   // tarea 7 (ronda 6): los pesos de cada TANQUE, para su carga
  const tasa = (m, i) => (i > 0 ? r2((m / i) * 100) : '');
  const out = [];
  for (const L of libro.lotes.values()) {
    if (L.machos + L.hembras === 0 && L.estado === ESTADO_CERRADO) continue;
    const tanques = [];
    for (const T of libro.tanques.values()) {
      if (!T.composicion.some((c) => c.lote === L.lote && (c.machos > 0 || c.hembras > 0))) continue;
      tanques.push({ sala: T.sala, tanque: T.tanque, machos: T.machos, hembras: T.hembras, relacion: T.machos > 0 ? r2(T.hembras / T.machos) : '' });
    }
    tanques.sort((a, b) => porNombre(a.sala, b.sala) || a.tanque - b.tanque);
    /* H1 (2026-09-15) · UNA FILA DE TANQUES ES DEL LOTE SI ESE DÍA EL TANQUE LO TENÍA, según el libro al cierre de
       ese día. La hoja no guarda el lote por fila y los tanques se reutilizan: con «las filas de los tanques donde está
       hoy» un lote recién entrado heredaba el peso y las mudas del lote anterior de su tanque, y el que se movió perdía
       lo pesado en su tanque de antes. Se busca de la fecha más reciente hacia atrás, sin bajar de su ingreso. */
    const candidatas = filasTanque.filter((r) => !L.ingreso || fecha10(r.Fecha) >= L.ingreso);
    const ultimoDia = (filas) => {
      const fechas = [...new Set(filas.map((r) => fecha10(r.Fecha)))].sort().reverse();
      for (const f of fechas) {
        const lib = libroAl(f);
        const del = filas.filter((r) => {
          if (fecha10(r.Fecha) !== f) return false;
          const T = lib.tanques.get(ubicKey(r.Sala, r.Tanque));
          return !!T && T.composicion.some((c) => c.lote === L.lote && (c.machos > 0 || c.hembras > 0));
        });
        if (del.length) return { fecha: f, filas: del };
      }
      return { fecha: '', filas: [] };
    };
    /* PESO PROMEDIO DEL LOTE (auditoría de las tareas 7–12, 2026-10-25, usuario: «que cuadre con su biomasa») · el de los
       pesos de REFERENCIA de sus tanques (`pesosRef`, los de su carga y su ración), ponderado por los animales del LOTE
       en cada uno: así su biomasa (vivos × peso, abajo) es la suma, tanque a tanque, de sus animales por el peso de ese
       tanque, y la de la granja cuadra con la suma de carga × área. Su fecha, la más reciente de esos pesos. Un tanque
       sin peso de un sexo no entra en el promedio de ese sexo. Hasta entonces era el promedio SIMPLE de sus tanques en su
       último día pesado: un tanque de 5 animales pesaba lo mismo que uno de 150. */
    const suyos = new Map();   // ubicKey → los animales DEL LOTE en ese tanque
    for (const T of libro.tanques.values()) {
      for (const c of T.composicion) {
        if (c.lote !== L.lote) continue;
        const k = ubicKey(T.sala, T.tanque);
        const s = suyos.get(k) || { machos: 0, hembras: 0 };
        s.machos += c.machos;
        s.hembras += c.hembras;
        suyos.set(k, s);
      }
    }
    const peso = (sexo) => {
      let suma = 0, n = 0, fecha = '';
      for (const [k, s] of suyos) {
        const p = (pesosRef[k] || {})[sexo];
        if (!p || p.valor === '' || !(s[sexo] > 0)) continue;
        suma += s[sexo] * p.valor;
        n += s[sexo];
        if (p.fecha > fecha) fecha = p.fecha;
      }
      return n ? { valor: r2(suma / n), fecha } : { valor: '', fecha: '' };
    };
    const pesoM = peso('machos');
    const pesoH = peso('hembras');
    /* CARGA POR TANQUE (usuario, 2026-09-15). Las dos son ESTIMACIONES, y conviene saber de qué. Las dos parten de
       la BIOMASA viva del tanque, (♀ × peso♀ + ♂ × peso♂) en gramos, con los pesos de REFERENCIA del TANQUE, los
       mismos que usa la ración de Alimentación (`alimPesosDeReferencia`): su última biometría de un día en que tenía
       alguno de sus lotes y, si no la hay, el peso de Ingreso. Sin ningún peso quedan VACÍAS: un cero diría «el
       tanque no pesa nada», que es falso.
       ⚠ Tarea 7 de la ronda 6 (2026-10-24, usuario): hasta entonces eran los pesos del LOTE (el promedio de todos sus
       tanques en su último día pesado). Un tanque compartido salía con una carga distinta en cada lote, y la de
       cualquier tanque no cuadraba con su propio peso (en 🛢 Tanques, con la columna de al lado). Ahora la carga es del
       tanque y es la MISMA en todos sus lotes; el peso del LOTE (`pesoMachos`, `pesoHembras`) no cambia.
         · CARGA MÉTRICA (D16, 2026-09-18) = esa biomasa ÷ el ÁREA del tanque, en g/m² (MAD_TANQUE_AREA_M2). Hasta
           entonces era la biomasa en kg a secas. Se divide la biomasa EXACTA, no los kg ya redondeados: con 5129 g
           en 13,14 m² son 390,33 g/m², y desde 5,13 kg saldrían 390,41. Sin área conocida, vacía.
         · CARGA VOLUMÉTRICA PROMEDIO = la biomasa en kg ÷ el volumen de un tanque de su sala (kg/m³). Es «promedio»
           porque las toneladas se registran POR SALA, no por tanque.
       Se calculan aquí, y no en la tarjeta, para que el PDF y la pantalla no puedan divergir. */
    tanques.forEach((t) => {
      const ref = pesosRef[ubicKey(t.sala, t.tanque)] || {};
      const ph = (ref.hembras || {}).valor, pm = (ref.machos || {}).valor;
      const g = ((ph === '' || ph === undefined) && (pm === '' || pm === undefined)) ? ''
        : t.hembras * (ph || 0) + t.machos * (pm || 0);
      const kg = g === '' ? '' : r2(g / 1000);
      const vol = volumenTanque(t.sala, toneladasDe(tons, t.sala).valor);
      const area = areaTanqueM2(t.sala, t.tanque);
      t.cargaMetrica = (g === '' || !(area > 0)) ? '' : r2(g / area);
      t.area = area;
      t.volumen = vol;
      t.cargaVolumetrica = (kg === '' || vol === '' || vol === 0) ? '' : r2(kg / vol);
    });
    const dia = ultimoDia(candidatas);
    const fDia = dia.fecha;
    let pctMudas = '';
    let pctCopulas = '';
    let muertosDia = { machos: 0, hembras: 0 };
    let tasaMortalidadDia = { machos: '', hembras: '', total: '' };
    /* Las dos observaciones de multiselección de Tanques, del ÚLTIMO día del lote. Sólo las filas
       que dicen algo: una lista de tanques con «—» es ruido que tapa a los que sí avisan. */
    const observaciones = dia.filas
      .map((r) => ({ sala: txt(r.Sala), tanque: ent(r.Tanque), sanitarias: txt(r['Observaciones sanitarias']), operativas: txt(r['Observaciones operativas']) }))
      .filter((o) => o.sanitarias !== '' || o.operativas !== '')
      .sort((a, b) => porNombre(a.sala, b.sala) || a.tanque - b.tanque);
    if (fDia) {
      const delDia = dia.filas;
      const lib = libroAl(fDia);
      const vistos = new Set();
      let vivosDia = 0;
      let hembrasDia = 0;
      delDia.forEach((r) => {
        const k = ubicKey(r.Sala, r.Tanque);
        const T = lib.tanques.get(k);
        if (vistos.has(k) || !T) return;
        vistos.add(k);
        vivosDia += T.machos + T.hembras;
        hembrasDia += T.hembras;
      });
      const mudas = delDia.reduce((a, r) => a + ent(r.Muda), 0);
      const copulas = delDia.reduce((a, r) => a + ent(r['Cópulas']), 0);
      pctMudas = vivosDia > 0 ? r2((mudas / vivosDia) * 100) : '';
      pctCopulas = hembrasDia > 0 ? r2((copulas / hembrasDia) * 100) : '';
      /* MORTALIDAD DEL DÍA (usuario, 2026-09-15). Se saca RESTANDO el libro al cierre de la
         víspera del libro al cierre de este día, y no sumando las filas de Tanques: en un tanque
         MEZCLADO las bajas son del TANQUE, y repartirlas entre sus lotes es justo lo que hace el
         libro. Sumar la fila entera se las apuntaría todas a cada lote, con un número plausible.
         El % va sobre los animales EN RIESGO ese día —vivos al cierre de la víspera + los que
         ingresaron ese mismo día—: dividirlo entre lo ingresado hace meses no significa nada. */
      const hoyL = lib.lotes.get(L.lote);
      const ayer = libroAl(sumarDias(fDia, -1)).lotes.get(L.lote);
      const dif = (a, b) => Math.max(0, (a || 0) - (b || 0));
      muertosDia = {
        machos: dif(hoyL && hoyL.muertos.machos, ayer && ayer.muertos.machos),
        hembras: dif(hoyL && hoyL.muertos.hembras, ayer && ayer.muertos.hembras),
      };
      const riesgo = {
        machos: (ayer ? ayer.machos : 0) + dif(hoyL && hoyL.ingresados.machos, ayer && ayer.ingresados.machos),
        hembras: (ayer ? ayer.hembras : 0) + dif(hoyL && hoyL.ingresados.hembras, ayer && ayer.ingresados.hembras),
      };
      tasaMortalidadDia = {
        machos: tasa(muertosDia.machos, riesgo.machos),
        hembras: tasa(muertosDia.hembras, riesgo.hembras),
        total: tasa(muertosDia.machos + muertosDia.hembras, riesgo.machos + riesgo.hembras),
      };
    }
    const dias = (L.salas || []).filter((s) => s.machos + s.hembras > 0).map((s) => {
      const q15 = sumarDias(s.ingreso, CUARENTENA_DIAS);
      const fin = s.copulaDesde && s.copulaDesde < q15 ? s.copulaDesde : q15;
      return {
        sala: s.sala, estado: s.estado,
        diasCuarentena: s.estado === ESTADO_CUARENTENA ? diasEntre(s.ingreso, hoy) : diasEntre(s.ingreso, fin),
        diasProduccion: s.estado === ESTADO_PRODUCCION ? diasEntre(fin, hoy) : 0,
      };
    });
    const d = desoves.get(loteKey(L.lote)) || { desoves: 0, huevos: 0, noViables: 0, n2: 0, n5: 0, huevosConN2: 0, n2ConHuevos: 0, desovesConN5: 0 };
    const ing = L.ingresados;
    const mu = L.muertos;
    const mort = (o) => ({ entran: o.entran, muertas: o.muertas, pct: tasa(o.muertas, o.entran) });
    /* 2026-10-13 (usuario, punto 2) · cuatro variables nuevas del lote.
         · DESCARTES DEL DÍA: como la mortalidad del día, restando el libro al cierre de la víspera (en un tanque mezclado
           los reparte el libro). Del mismo «último día» del lote.
         · BIOMASA = vivos × el último peso registrado, por sexo y en kg (los mismos pesos que la carga); sin peso, vacía.
         · ALIMENTO del último día de 🍤 Alimentación en que sus tanques lo tenían: el «Total (kg/día)» de cada tanque y sus
           productos; en un tanque con varios lotes, la parte de los animales de ESTE lote (libro al cierre de ese día).
         · DESOVES POR 100 ♀ del último día con desoves del lote = Σ desoves ÷ hembras del libro al cierre × 100, la regla
           del tablero del MCP (🌊 Mareas). */
    let descartesDia = { machos: 0, hembras: 0 };
    if (fDia) {
      const h = libroAl(fDia).lotes.get(L.lote), a = libroAl(sumarDias(fDia, -1)).lotes.get(L.lote);
      descartesDia = { machos: Math.max(0, ((h && h.descartes.machos) || 0) - ((a && a.descartes.machos) || 0)),
        hembras: Math.max(0, ((h && h.descartes.hembras) || 0) - ((a && a.descartes.hembras) || 0)) };
    }
    const kgDe = (n, p) => (p === '' ? '' : r2((n * p) / 1000));
    const biomasa = { machos: kgDe(L.machos, pesoM.valor), hembras: kgDe(L.hembras, pesoH.valor) };
    biomasa.total = biomasa.machos === '' && biomasa.hembras === '' ? '' : r2((biomasa.machos || 0) + (biomasa.hembras || 0));
    const alim = ultimoDia((fuentes.alimentacion || []).filter((r) => txt(r.Sala) && ent(r.Tanque) && esFecha(fecha10(r.Fecha))
      && num(r['Total (kg/día)']) !== null && (!L.ingreso || fecha10(r.Fecha) >= L.ingreso)));
    let alimento = { fecha: alim.fecha, productos: [], total: '' };
    if (alim.fecha) {
      const lib = libroAl(alim.fecha);
      const parte = (r) => {
        const T = lib.tanques.get(ubicKey(r.Sala, r.Tanque));
        const mio = T.composicion.filter((c) => c.lote === L.lote).reduce((a, c) => a + c.machos + c.hembras, 0);
        return T.machos + T.hembras > 0 ? mio / (T.machos + T.hembras) : 0;
      };
      const cols = productosDe(alim.filas);
      alimento = { fecha: alim.fecha,
        productos: cols.map((c) => ({ producto: c.replace(/ \(kg\/día\)$/, ''), kg: r2(alim.filas.reduce((a, r) => a + (num(r[c]) || 0) * parte(r), 0)) })).filter((p) => p.kg > 0),
        total: r2(alim.filas.reduce((a, r) => a + num(r['Total (kg/día)']) * parte(r), 0)) };
    }
    const misDesoves = (fuentes.desoves || []).filter((r) => loteKey(r.Lote) === loteKey(L.lote) && esFecha(fecha10(r.Fecha)));
    const fDes = misDesoves.map((r) => fecha10(r.Fecha)).sort().pop() || '';
    let desovesDia = { fecha: fDes, desoves: 0, hembras: 0, por100: '' };
    if (fDes) {
      const n = misDesoves.filter((r) => fecha10(r.Fecha) === fDes).reduce((a, r) => a + ent(r.Desoves), 0);
      const Lh = libroAl(fDes).lotes.get(L.lote), h = Lh ? Lh.hembras : 0;
      desovesDia = { fecha: fDes, desoves: n, hembras: h, por100: h > 0 ? r2((n / h) * 100) : '' };
    }
    out.push({
      lote: L.lote, estado: L.estado, machos: L.machos, hembras: L.hembras,
      ingresados: { machos: ing.machos, hembras: ing.hembras },
      muertos: { machos: mu.machos, hembras: mu.hembras },
      descartes: { machos: L.descartes.machos, hembras: L.descartes.hembras },
      tasaMortalidad: { machos: tasa(mu.machos, ing.machos), hembras: tasa(mu.hembras, ing.hembras), total: tasa(mu.machos + mu.hembras, ing.machos + ing.hembras) },
      muertosDia, tasaMortalidadDia,
      /* El rango del ACUMULADO: sin él, un total no dice de cuánto tiempo es y se lee como si
         fuera del día. Del ingreso del lote a la fecha de cálculo, que es lo que pidió el usuario. */
      rangoAcumulado: { desde: L.ingreso || '', hasta: hoy },
      dias, tanques,
      pesoMachos: pesoM, pesoHembras: pesoH,
      fechaDia: fDia, pctMudas, pctCopulas, observaciones,
      nauplios: nauplios.get(loteKey(L.lote)) || { fecha: '', revisiones: [] },
      desoves: {
        desoves: d.desoves, noViables: d.noViables, huevos: d.huevos, n2: d.n2, n5: d.n5,
        naupliosPorHembra: d.desovesConN5 > 0 ? Math.round(d.n5 / d.desovesConN5) : '',
        fertilidad: d.huevosConN2 > 0 ? r2((d.n2ConHuevos / d.huevosConN2) * 100) : '',
      },
      mortDesove: mort(L.mortDesove), mortRecuperacion: mort(L.mortRecuperacion),
      descartesDia, biomasa, alimento, desovesDia,   // punto 2 (2026-10-13)
      tratamientos: recientes(trat.filter((r) => txt(r.Tipo) === 'Preventivo' && lotesDeCelda(r.Lotes).indexOf(loteKey(L.lote)) !== -1))
        .map((r) => ({ fecha: fecha10(r.Fecha), sala: txt(r.Sala), productos: txt(r.Productos), ras: txt(r['Productos RAS']) })),
    });
  }
  return out.sort((a, b) => porNombre(a.lote, b.lote));
}

/* 2026-10-13 (usuario, punto 2) · LO DEL ÚLTIMO DÍA DE CADA SALA, para cuatro variables nuevas del ⚖️ Saldo: los partes
   que llegaron (cuántos y a qué horas), sus bajas (♂/♀ muertos y descarte), sus cópulas y mudas —con su %, la regla de los
   lotes: cópulas ÷ hembras vivas y mudas ÷ vivos de los tanques con parte, con el libro al cierre de ese día— y el
   alimento. «Último día» = el último con partes de ESA sala, como el de cada lote: sin partes hoy, el de ayer, con su
   fecha. Las bajas y las cópulas se suman fila a fila porque son de la sala entera (no hay lotes que repartir). El
   alimento sale de 🍤 Alimentación, de su último día con «Total (kg/día)» en esa sala: kg por producto (las columnas
   «… (kg/día)»), el total y la biomasa, tal como los guardó la ficha. */
const minHora = (h) => { const m = /^(\d{1,2}):(\d{2})/.exec(txt(h)); return m ? Number(m[1]) * 60 + Number(m[2]) : 9999; };
const COL_TOTAL_KG = 'Total (kg/día)';
const productosDe = (filas) => {
  const cols = [];
  filas.forEach((r) => Object.keys(r || {}).forEach((c) => { if (/ \(kg\/día\)$/.test(c) && c !== COL_TOTAL_KG && cols.indexOf(c) === -1) cols.push(c); }));
  return cols;
};
export const diaDeSalaVacio = () => ({ fecha: '', partes: 0, horas: [], machos: 0, hembras: 0, descarteMachos: 0, descarteHembras: 0,
  copulas: 0, mudas: 0, pctCopulas: '', pctMudas: '' });
export const alimentoVacio = () => ({ fecha: '', productos: [], total: '', biomasa: '' });
export function resumenDiaSalas(fuentes) {
  const f = fuentes || {};
  const alDia = new Map();
  const libroAl = (fecha) => { if (!alDia.has(fecha)) alDia.set(fecha, construirLibro(f, { hoy: fecha, hasta: fecha })); return alDia.get(fecha); };
  const porSala = (filas) => {
    const m = new Map();
    (filas || []).forEach((r) => {
      const s = txt(r && r.Sala);
      if (!s || !ent(r.Tanque) || !esFecha(fecha10(r.Fecha))) return;
      if (!m.has(s)) m.set(s, []);
      m.get(s).push(r);
    });
    return m;
  };
  const ultimas = (filas) => { const fe = filas.map((r) => fecha10(r.Fecha)).sort().pop() || ''; return { fecha: fe, filas: filas.filter((r) => fecha10(r.Fecha) === fe) }; };
  const out = new Map();
  const entrada = (s) => { if (!out.has(s)) out.set(s, { dia: diaDeSalaVacio(), alimento: alimentoVacio() }); return out.get(s); };
  for (const [sala, filas] of porSala(f.tanques)) {
    const d = ultimas(filas), lib = libroAl(d.fecha);
    const suma = (col) => d.filas.reduce((a, r) => a + ent(r[col]), 0);
    const partes = new Set(), horas = new Set(), vistos = new Set();
    let vivos = 0, hembras = 0;
    d.filas.forEach((r) => {
      partes.add(txt(r.Hora) + '|' + txt(r.Parte));
      if (txt(r.Hora)) horas.add(txt(r.Hora));
      const k = ubicKey(r.Sala, r.Tanque), T = lib.tanques.get(k);
      if (vistos.has(k) || !T) return;
      vistos.add(k); vivos += T.machos + T.hembras; hembras += T.hembras;
    });
    const copulas = suma('Cópulas'), mudas = suma('Muda');
    entrada(sala).dia = { fecha: d.fecha, partes: partes.size, horas: [...horas].sort((a, b) => minHora(a) - minHora(b)),
      machos: suma('Machos muertos'), hembras: suma('Hembras muertas'),
      descarteMachos: suma('Machos muertos por descarte de selección'), descarteHembras: suma('Hembras muertas por descarte de selección'),
      copulas, mudas, pctCopulas: hembras > 0 ? r2((copulas / hembras) * 100) : '', pctMudas: vivos > 0 ? r2((mudas / vivos) * 100) : '' };
  }
  for (const [sala, filas] of porSala((f.alimentacion || []).filter((r) => num(r[COL_TOTAL_KG]) !== null))) {
    const d = ultimas(filas);
    const productos = productosDe(d.filas).map((c) => ({ producto: c.replace(/ \(kg\/día\)$/, ''), kg: r2(d.filas.reduce((a, r) => a + (num(r[c]) || 0), 0)) }))
      .filter((p) => p.kg > 0);
    const bio = d.filas.filter((r) => num(r['Biomasa total (kg)']) !== null);
    entrada(sala).alimento = { fecha: d.fecha, productos, total: r2(d.filas.reduce((a, r) => a + num(r[COL_TOTAL_KG]), 0)),
      biomasa: bio.length ? r2(bio.reduce((a, r) => a + num(r['Biomasa total (kg)']), 0)) : '' };
  }
  return out;
}

/**
 * El resumen entero. `fuentes`: las del libro (ingresos, movimientos, tanques, cierres, mortDesove) más
 * `sala`, `desoves` y `tratamientos`, filas tal como las devuelve `?p=rows`. `opts.hoy`: fecha de cálculo.
 */
/* 🔀 A18 (2026-11-04, usuario: «Con su fila y en el total») · un MIX no tiene animales, así que `resumenLotes` no lo recorre y sus desoves no salían en ningún sitio:
   el Saldo sumaba menos que la hoja. Va aparte, y sólo si alguno de sus lotes sigue en el Saldo. Gemelo: `_madResMix`, en el motor. */
function resumenMix(fuentes, lotes) {
  const desoves = acumularDesoves(fuentes.desoves);
  const nauplios = naupliosPorLote(fuentes.mortDesove);
  const enSaldo = new Set((lotes || []).map((L) => loteKey(L.lote)));
  return [...desoves.keys()].filter((k) => lotesDeMix(k).some((l) => enSaldo.has(l))).sort().map((k) => {
    const d = desoves.get(k);
    return { lote: k, desoves: { desoves: d.desoves, noViables: d.noViables, huevos: d.huevos, n2: d.n2, n5: d.n5,
      naupliosPorHembra: d.desovesConN5 > 0 ? Math.round(d.n5 / d.desovesConN5) : '',
      fertilidad: d.huevosConN2 > 0 ? r2((d.n2ConHuevos / d.huevosConN2) * 100) : '' },
    nauplios: nauplios.get(k) || { fecha: '', revisiones: [] } };
  });
}
export function resumenMaduracion(fuentes, opts) {
  const f = fuentes || {};
  const hoy = txt((opts || {}).hoy);
  const libro = construirLibro(f, { hoy });
  const diaSalas = resumenDiaSalas(f);
  const ras = recientes((f.tratamientos || []).filter((r) => txt(r['Productos RAS']) !== '' || txt(r['Área']) === 'RAS y tuberías'))
    .map((r) => ({ fecha: fecha10(r.Fecha), sala: txt(r.Sala), tipo: txt(r.Tipo), productos: txt(r['Área']) === 'RAS y tuberías' ? txt(r.Productos) : txt(r['Productos RAS']) }));
  const tons = ultimoPor(f.sala, 'Sala', 'Toneladas');
  /* La alcalinidad de «Inf. Supervisor» es POR ÁREA, y sus áreas son el RAS y las cinco salas: la
     de cada sala va a su tarjeta y la del RAS a la suya, que es donde se mira el agua del sistema. */
  const alc = { dia: ultimoPor(f.mortDesove, 'Área', 'Alcalinidad día'), noche: ultimoPor(f.mortDesove, 'Área', 'Alcalinidad noche') };
  const lotes = resumenLotes(f, libro, hoy);
  return { hoy, hasta: libro.hasta, avisos: libro.avisos.length,
    // punto 2 (2026-10-13) · cada sala, con lo de su último día (resumenDiaSalas)
    salas: resumenSalas(f.sala, libro, f.tratamientos, tons, alc).map((s) => Object.assign(s, { dia: diaDeSalaVacio(), alimento: alimentoVacio() }, diaSalas.get(s.sala) || {})),
    lotes, mix: resumenMix(f, lotes),
    ras, rasAlcalinidad: { dia: alc.dia.get('RAS') || { valor: '', fecha: '' }, noche: alc.noche.get('RAS') || { valor: '', fecha: '' } } };
}
