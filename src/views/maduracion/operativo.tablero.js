/* ============================================================
   MADURACIÓN · OPERATIVO — lo que ENSEÑA el tablero (F1, 2026-09-19)

   Convierte el modelo de `operativo.data.js` en lo que pintan «📊 Estado actual» y «🏠 Salas», con el diseño que
   aprobó el usuario el 2026-09-19: los indicadores de la portada, el mapa de planta, las alertas, los últimos
   registros, los fines de cuarentena, las tarjetas de sala y el detalle de una sala. Módulo PURO: ni DOM ni red; la
   vista (`operativo.view.js`) sólo pinta lo que sale de aquí.

   Reglas que no se ven en las fórmulas:
   · La FOTO es el cierre del día elegido (vivos, estados, ocupación, mapa, cuarentenas). El PERÍODO acota lo que se
     acumula (mortalidad del período, desoves, lecturas fuera de rango, gráficos) y termina siempre en la foto.
   · Los FILTROS (sala → tanque, lote → código genético) se aplican a lo que los admite. Lo que no los admite lo DICE
     en vez de enseñar un cero o una cifra de otra cosa: la tasa de mortalidad es por LOTE, porque el libro lleva las
     bajas por lote; un desove es de un lote y un código, nunca de una sala o un tanque.
   · El lote y el código casan por su forma canónica (`normLote`, `normCodigoGenetico`), como en las fichas.
   · El tanque sólo significa algo con su sala: el número se repite entre salas (la 1 y la 4 tienen un tanque 1).
   · Nada que ya calcule el ⚖️ Saldo se recalcula con otra fórmula: la T° y el O₂ del último registro, la
     alcalinidad, el RAS, las toneladas, las cargas y los tratamientos salen de `resumenMaduracion`; los estados, del
     libro. Lo único que se añade al último registro son sus extremos, leídos del MISMO registro que usa el Saldo.
   ============================================================ */
import { normLote, normCodigoGenetico, esMix, lotesDeMix } from '../registros/lib/ficha-maduracion-desoves.schema.js';
import { MAD_TANQUES_POR_SALA } from '../registros/lib/ficha-maduracion-ingreso.schema.js';
import { sumarDias, ubicKey, CUARENTENA_DIAS, ESTADO_CUARENTENA, ESTADO_PRODUCCION, ESTADO_MIXTO } from '../registros/lib/mad-libro.js';
import { diasEntre, RESUMEN_TEMPS, RESUMEN_OXIGENOS } from '../registros/lib/mad-resumen.js';
import { PERIODO_DIAS, SALAS_VISIBLES, fechaDeFila, partesDePiscina, pesosDeReferencia } from './operativo.data.js';
import { cociente, proporcionHM, densidadTanque, ocupacion, fueraDeRango, diasDesdeDesinfeccion } from './operativo.indicadores.js';
import { umbralVigente, evaluar } from './operativo.umbrales.js';

const txt = (v) => (v === null || v === undefined ? '' : String(v).trim());
const esIso = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s);
const fecha10 = (v) => txt(v).slice(0, 10);
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const porNombre = (a, b) => String(a).localeCompare(String(b), 'es', { numeric: true });
/* Como `num` de mad-resumen.js: vacío → null; lo que no es un número finito → null. Tiene que ser el MISMO criterio
   para que «el registro que trae la variable» sea el mismo registro que elige el Saldo. */
const num = (v) => {
  const t = txt(v);
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
};
const ent = (v) => { const n = num(v); return n !== null && n > 0 ? n : 0; };
const vivo = (c) => c.machos > 0 || c.hembras > 0;
const enPeriodo = (f, p) => esIso(f) && f >= p.desde && f <= p.hasta;

/* ── PERÍODO ────────────────────────────────────────────────── */

/** Los períodos del selector, en su orden. «30 d» es el de por defecto (decisión del usuario, 2026-09-19). */
export const PERIODOS = [
  { clave: 'hoy', etiqueta: 'Hoy' },
  { clave: '7d', etiqueta: '7 d' },
  { clave: '30d', etiqueta: '30 d' },
  { clave: 'mes', etiqueta: 'Mes' },
  { clave: 'ciclo', etiqueta: 'Ciclo' },
  { clave: 'todo', etiqueta: 'Todo' },
  // 2026-10-03 (punto 5, usuario) · un RANGO libre: desde la fecha elegida hasta la foto (ver `periodoDe`).
  { clave: 'rango', etiqueta: 'Rango' },
];
export const PERIODO_INICIAL = '30d';

/** La primera fecha registrada en cualquiera de las hojas, sin pasar de `hasta`; '' si no hay ninguna. */
export function primeraFecha(fuentes, hasta) {
  let p = '';
  for (const [clave, filas] of Object.entries(fuentes || {})) {
    for (const r of filas || []) {
      const f = fechaDeFila(clave, r);
      if (!esIso(f) || (hasta && f > hasta)) continue;
      if (!p || f < p) p = f;
    }
  }
  return p;
}

/** El período que TERMINA en la foto (`fecha`): hoy, 7 días, 30 días, el mes de la foto, todo lo registrado o un RANGO
 *  desde `desdeRango`. Una clave desconocida es la de por defecto. `dias` cuenta los dos extremos. */
export function periodoDe(clave, fecha, fuentes, ciclo, desdeRango) {
  const hasta = txt(fecha);
  let c = clave;
  let desde;
  if (c === 'rango') {
    /* 2026-10-03 (punto 5, usuario) · el RANGO termina en la foto, como todos —así el resto del tablero no cambia: su
       «Hasta» ES la «Foto al día»—. Sin «Desde» todavía, el de por defecto (30 d) y se dice (`rangoSinDesde`); con un
       «Desde» posterior a la foto (la foto se movió atrás), un solo día y se dice (`rangoInvertido`). */
    const d = txt(desdeRango);
    if (esIso(d) && d <= hasta) return { clave: 'rango', desde: d, hasta, dias: diasEntre(d, hasta) + 1 };
    if (esIso(d)) return { clave: 'rango', desde: hasta, hasta, dias: 1, rangoInvertido: true };
    desde = sumarDias(hasta, -(PERIODO_DIAS - 1));
    return { clave: 'rango', desde, hasta, dias: diasEntre(desde, hasta) + 1, rangoSinDesde: true };
  }
  if (c === 'hoy') desde = hasta;
  else if (c === '7d') desde = sumarDias(hasta, -6);
  else if (c === 'mes') desde = hasta.slice(0, 8) + '01';
  else if (c === 'todo') desde = primeraFecha(fuentes, hasta) || hasta;
  else if (c === 'ciclo') {
    /* El CICLO es el del lote del filtro. Sin lote elegido no hay ciclo que enseñar: se cae al período de por
       defecto y SE DICE (`cicloSinLote`), en vez de fingir un rango que no significa nada. */
    if (ciclo && esIso(ciclo.desde)) return { clave: 'ciclo', desde: ciclo.desde, hasta: ciclo.hasta, dias: diasEntre(ciclo.desde, ciclo.hasta) + 1 };
    c = PERIODO_INICIAL;
    desde = sumarDias(hasta, -(PERIODO_DIAS - 1));
    return { clave: c, desde, hasta, dias: diasEntre(desde, hasta) + 1, cicloSinLote: true };
  } else { c = PERIODO_INICIAL; desde = sumarDias(hasta, -(PERIODO_DIAS - 1)); }
  return { clave: c, desde, hasta, dias: diasEntre(desde, hasta) + 1 };
}

/** El CICLO de un lote: de su ingreso a su cierre, o a la foto si sigue abierto. `null` si no hay lote elegido,
 *  si el libro no lo conoce o si no tiene fecha de ingreso. */
export function cicloDelLote(libro, lote, fecha) {
  const clave = normLote(lote || '');
  if (!clave) return null;
  for (const [k, L] of (libro && libro.lotes) || new Map()) {
    if (normLote(k) !== clave) continue;
    const desde = txt(L.ingreso);
    if (!esIso(desde)) return null;
    const fin = txt(L.cerrado);
    return { desde, hasta: esIso(fin) && fin < txt(fecha) ? fin : txt(fecha) };
  }
  return null;
}

/* ── FILTROS ────────────────────────────────────────────────── */

/* 2026-10-13 (usuario, punto 2 · etapa A) · «si escojo el lote BA y también quiero ver junto a la información del lote
   BC, pueda filtrar ambos». El lote y el código genético del filtro son LISTAS —`lotes` y `codigos`; vacía = todos— y
   lo elegido se ve JUNTO, sumado (decisión del usuario: la unión, no una comparación). Con un solo valor, todo queda
   como antes. Todo sitio que filtra por lote pasa por `loteElegido` y por código por `codigoEnFiltro`; el que sólo
   pregunta si hay uno puesto, por `hayLote` / `hayCodigo`. Lo que sólo tiene sentido con UN lote (el período «Ciclo»,
   el lote del cierre) lo toma de `loteUnico`. */
const comoLista = (v) => (Array.isArray(v) ? v : v === undefined || v === null || v === '' ? [] : [v]);
const sinRepetir = (xs) => [...new Set(xs.filter(Boolean))];
export const hayLote = (F) => !!(F && F.lotes && F.lotes.length);
export const hayCodigo = (F) => !!(F && F.codigos && F.codigos.length);
/** El lote del filtro cuando hay exactamente UNO; '' si no hay ninguno o hay varios. */
export const loteUnico = (F) => (F && F.lotes && F.lotes.length === 1 ? F.lotes[0] : '');

/* 2026-10-14 (usuario, punto 2 · etapa B) · la SALA y el TANQUE, también VARIOS a la vez: `salas` (sus nombres) y
   `tanques` (pares «sala|n»: los números se repiten entre salas). La regla es la de Lote → Código (decisión del
   usuario): dentro de una dimensión, la unión; entre las dos, ambas a la vez —con tanques marcados se ven SÓLO esos, y
   una sala marcada sin ninguno de sus tanques no suma—. Todo sitio que filtra por sala pasa por `salaElegida` y por
   tanque por `tanqueElegido`; lo que sólo tiene sentido con UNA sala (el detalle que se abre solo, la sala que heredan
   🦠/🧬), por `salaUnica`. */
export const haySala = (F) => !!(F && F.salas && F.salas.length);
export const hayTanque = (F) => !!(F && F.tanques && F.tanques.length);
/** La sala del filtro cuando hay exactamente UNA; '' si no hay ninguna o hay varias. */
export const salaUnica = (F) => (F && F.salas && F.salas.length === 1 ? F.salas[0] : '');
/** La clave de un tanque en el filtro: «Sala 1|3». El número, como número («03» y «3» son el mismo tanque). */
export const claveTanque = (sala, tanque) => sala + '|' + Number(tanque);
/** ¿Es esta sala una de las del filtro? Sin sala en el filtro, todo casa. */
export const salaElegida = (sala, F) => !haySala(F) || F.salas.includes(sala);
/** ¿Es este tanque (de esta sala) uno de los del filtro? Sin tanque en el filtro, todo casa. */
export const tanqueElegido = (sala, tanque, F) => !hayTanque(F) || F.tanques.includes(claveTanque(sala, tanque));

/* 2026-10-14 (usuario, punto 2 · etapa C) · la PISCINA y la CAMARONERA de origen, también VARIAS: `piscinas` y
   `camaroneras` (el texto del Ingreso, como antes). La unión dentro de cada una; entre las dos y con lo demás, todo a la
   vez. Siguen sin cascada entre ellas. El ORIGEN de un lote (del índice) pasa por `origenEnFiltro`. */
export const hayPiscina = (F) => !!(F && F.piscinas && F.piscinas.length);
export const hayCamaronera = (F) => !!(F && F.camaroneras && F.camaroneras.length);
/** Pauta 3.2 (2026-10-19, usuario) · ¿Casa esta «Piscina Broodstock» con la del filtro? Una PAREJA —«556/557»— cuenta
 *  como SUS DOS piscinas (`partesDePiscina`, la regla del código pareja H2): casa si comparte alguna, en forma canónica.
 *  Antes se comparaba el texto exacto y el lote de «556/557» sólo salía eligiendo la pareja. Sin piscina, todo casa. */
export function piscinaEnFiltro(piscina, F) {
  if (!hayPiscina(F)) return true;
  const delFiltro = F.piscinas.flatMap(partesDePiscina);
  return partesDePiscina(piscina).some((p) => delFiltro.includes(p));
}
/** ¿El ORIGEN de un lote (`{ piscinas, camaroneras }`, conjuntos de su Ingreso) pasa el filtro? Basta UNA de sus piscinas
 *  entre las elegidas (`piscinaEnFiltro`), y UNA de sus camaroneras. Un lote sin Ingreso no tiene origen: con el filtro
 *  puesto, no pasa. */
export function origenEnFiltro(o, F) {
  if (hayPiscina(F) && !(o && [...o.piscinas].some((p) => piscinaEnFiltro(p, F)))) return false;
  if (hayCamaronera(F) && !(o && F.camaroneras.some((x) => o.camaroneras.has(x)))) return false;
  return true;
}
/** 2026-10-15 (usuario, pauta 3.1) · ¿Pasa un DESOVE por la piscina y la camaronera del filtro? Por el ORIGEN de su lote
 *  (`origenEnFiltro`), la regla de la tabla de 🥚 Reproducción y de todo el tablero; sin índice (pruebas puras), no se
 *  aplica. Lo usan la tarjeta (`kpiReproduccion`) y su gráfico, que antes no lo aplicaban y no cuadraban con la tabla. */
export const desoveEnOrigen = (r, F) => !(F && F.indice && (hayPiscina(F) || hayCamaronera(F)))
  || (mixElegido(r, F) ? lotesDeMix(r.Lote).some((l) => origenEnFiltro(F.indice.origen.get(l), F))
    : origenEnFiltro(F.indice.origen.get(normLote(r.Lote)), F));
/** 🔀 2026-11-04 (A19) · ¿Eligió el usuario ESTE MIX en el filtro de lote? Entonces manda él: el código y el origen se miran con los
 *  suyos, porque la cascada Lote → Código ofrece su código y elegirlo dejaba el MIX a cero. */
const mixElegido = (r, F) => hayLote(F) && esMix(r.Lote) && F.lotes.includes(normLote(r.Lote));
/** 🔀 El aviso de los MIX elegidos: no son lotes con animales. La vista lo enseña junto a los filtros activos. */
export function avisoDeMixElegido(F) {
  const mix = ((F && F.lotes) || []).filter(esMix);
  return mix.length ? `${mix.join(', ')}: un MIX no tiene animales propios, así que vivos, cópulas y mortalidad no le aplican. Sus desoves, huevos, N2 y N5 sí son suyos.` : '';
}

/** ¿Está puesta esta dimensión del filtro? El lote, el código, la sala, el tanque, la piscina y la camaronera son
 *  LISTAS: una vacía no cuenta (por eso no vale el `!!F[d]` de las demás, que daría por puesta una lista vacía). */
export function dimensionActiva(F, d) {
  if (!F) return false;
  if (d === 'lote') return hayLote(F);
  if (d === 'codigo') return hayCodigo(F);
  if (d === 'sala') return haySala(F);
  if (d === 'tanque') return hayTanque(F);
  if (d === 'piscina') return hayPiscina(F);
  if (d === 'camaronera') return hayCamaronera(F);
  return !!F[d];
}

/** Pauta 14 (2026-10-22, usuario) · los filtros PUESTOS que una pieza no aplica (`aplica`: las dimensiones que sí), con
 *  su rótulo y en el orden del filtro, para DECIRLO en vez de callarlo. Es la regla de `ignoraDeCalidad`. */
const ROTULO_NO_APLICA = { sala: 'sala', tanque: 'tanque', lote: 'lote', codigo: 'código genético', estado: 'estado',
  sexo: 'sexo', piscina: 'piscina', camaronera: 'camaronera' };
export function filtrosNoAplicados(F, aplica) {
  return Object.keys(ROTULO_NO_APLICA).filter((d) => dimensionActiva(F, d) && !(aplica || []).includes(d)).map((d) => ROTULO_NO_APLICA[d]);
}

/** Un tanque del filtro tal como llega —un número, con UNA sala (la forma de siempre), o un par «sala|n»— a su clave.
 *  Sin su sala entre las del filtro no identifica nada: ''. */
function tanqueDelFiltro(t, salas) {
  const s = txt(t);
  const i = s.lastIndexOf('|');
  const sala = i < 0 ? (salas.length === 1 ? salas[0] : '') : s.slice(0, i);
  const n = i < 0 ? s : s.slice(i + 1);
  return sala && salas.includes(sala) && n !== '' && Number.isFinite(Number(n)) ? claveTanque(sala, n) : '';
}

/** El filtro con la forma con que se compara: el tanque sólo con su sala (sin ella no identifica nada); los lotes y
 *  los códigos, canónicos. Los seis llegan como un valor o como una lista. */
export function normalizarFiltro(f, indice) {
  const x = f || {};
  const salas = sinRepetir(comoLista(x.sala).map(txt));
  const F = { salas, tanques: sinRepetir(comoLista(x.tanque).map((t) => tanqueDelFiltro(t, salas))),
    lotes: sinRepetir(comoLista(x.lote).map((l) => normLote(l))), codigos: sinRepetir(comoLista(x.codigo).map((c) => normCodigoGenetico(c))),
    estado: txt(x.estado), sexo: x.sexo === 'machos' || x.sexo === 'hembras' ? x.sexo : '',
    piscinas: sinRepetir(comoLista(x.piscina).map(txt)), camaroneras: sinRepetir(comoLista(x.camaronera).map(txt)) };
  /* El ÍNDICE viaja dentro del filtro a propósito: el estado y el origen no están en una posición del libro, y
     así `posicionEnFiltro` no cambia de firma en los nueve sitios que la llaman. Sin índice, esos dos filtros
     no pueden aplicarse y se ignoran (es lo que pasa en las pruebas puras, que no lo necesitan). */
  if (indice) F.indice = indice;
  return F;
}
export const hayFiltro = (F) => !!(F && (haySala(F) || hayTanque(F) || hayLote(F) || hayCodigo(F) || F.estado || F.sexo || hayPiscina(F) || hayCamaronera(F)));

/** Lo que los filtros nuevos necesitan y una posición no lleva encima: el ESTADO del lote en cada sala (del
 *  libro) y el ORIGEN con que entró (del Ingreso). Se construye UNA vez por pintada. */
export function indiceDeFiltro(M) {
  const origen = new Map();
  for (const r of (((M && M.fuentes) || {}).ingresos || [])) {
    const k = normLote(r.Lote);
    if (!k) continue;
    const o = origen.get(k) || { piscinas: new Set(), camaroneras: new Set() };
    const pi = txt(r['Piscina Broodstock']);
    if (pi) o.piscinas.add(pi);
    const ca = txt(r['Camaronera origen']);
    if (ca) o.camaroneras.add(ca);
    origen.set(k, o);
  }
  return { origen, lotes: ((M && M.libro) || {}).lotes || new Map() };
}

/** Los filtros ACTIVOS, para enseñarlos como etiquetas quitables. Un lote, un código, una sala, un tanque, una piscina o
 *  una camaronera elegidos entre varios llevan UNA etiqueta cada uno (se quitan de uno en uno, por su `clave`). El tanque se lee «3» con una
 *  sala y «Sala 1 · T3» con varias. */
export const DIMENSIONES_FILTRO = [
  { dim: 'sala', rotulo: 'Sala' }, { dim: 'tanque', rotulo: 'Tanque' }, { dim: 'lote', rotulo: 'Lote' },
  { dim: 'codigo', rotulo: 'Código' }, { dim: 'estado', rotulo: 'Estado' }, { dim: 'sexo', rotulo: 'Sexo' },
  { dim: 'piscina', rotulo: 'Piscina' }, { dim: 'camaronera', rotulo: 'Camaronera' },
];
const SEXO_ETIQUETA = { machos: '♂ Machos', hembras: '♀ Hembras' };
const LISTA_DE = { lote: 'lotes', codigo: 'codigos', sala: 'salas', tanque: 'tanques', piscina: 'piscinas', camaronera: 'camaroneras' };
/** Un tanque del filtro («Sala 1|3»), para leerlo: su número con una sala; «Sala 1 · T3» con varias. */
export function textoDeTanque(clave, F) {
  const i = clave.lastIndexOf('|');
  return F && F.salas && F.salas.length > 1 ? `${clave.slice(0, i)} · T${clave.slice(i + 1)}` : clave.slice(i + 1);
}
export function etiquetasDeFiltro(F) {
  return DIMENSIONES_FILTRO
    .filter((d) => dimensionActiva(F, d.dim))
    .flatMap((d) => (LISTA_DE[d.dim] ? F[LISTA_DE[d.dim]].map((v) => ({ dim: d.dim, rotulo: d.rotulo, valor: d.dim === 'tanque' ? textoDeTanque(v, F) : v, clave: v }))
      : [{ dim: d.dim, rotulo: d.rotulo, valor: d.dim === 'sexo' ? SEXO_ETIQUETA[F.sexo] : String(F[d.dim]) }]));
}

/** 0r·4 · H2 (2026-09-28, usuario) · ¿Casa este código genético con el del filtro? Una PAREJA —«C1/C2», como la
 *  escriben los Desoves— cuenta como SUS DOS códigos, y casan si comparten alguno: con «C1/C2» entra lo de C1, lo de
 *  C2 y lo de la pareja; con «C1», también el desove de la pareja (cuenta ENTERO en cada uno de sus códigos, como el
 *  despacho en cada destino). Antes, elegir la pareja dejaba el tablero a cero: el libro lleva los códigos sueltos.
 *  Todos los sitios que filtran por código pasan por aquí. Sin código en el filtro, todo casa. Con VARIOS códigos
 *  elegidos (punto 2 · etapa A), casa con cualquiera de ellos. */
const partesDelCodigo = (c) => normCodigoGenetico(c).split('/').filter(Boolean);
export function codigoEnFiltro(codigo, F) {
  if (!hayCodigo(F)) return true;
  const delFiltro = F.codigos.flatMap(partesDelCodigo);
  return partesDelCodigo(codigo).some((c) => delFiltro.includes(c));
}
/** ¿Es este lote uno de los del filtro? Sin lote en el filtro, todo casa. */
export function loteElegido(lote, F) {
  if (!hayLote(F)) return true;
  return F.lotes.includes(normLote(lote));
}

/* 🔀 MIX (usuario, 2026-11-03: «Fila propia, sin repartir»). Sus huevos, N2 y N5 no se pueden separar, así que no es de ningún lote,
   código ni piscina: cuenta en el total de la planta y, con cualquiera de esos filtros puestos, se queda fuera de las cifras y se
   enseña aparte (`mixAparte`). El lote y el origen ya lo dejan fuera solos —su nombre no es el de ningún lote ni tiene Ingreso—;
   el código no, porque lleva los de sus lotes: de ahí `desoveEnCodigo`. Si el MIX elegido es él mismo, su código sí cuenta (`mixElegido`). */
export const desoveEnCodigo = (r, F) => codigoEnFiltro(r['Código genético'], F) && !(hayCodigo(F) && esMix(r.Lote) && !mixElegido(r, F));
/** ¿Este MIX tiene algo de lo filtrado? Con lote, código, piscina o camaronera puestos, y casando en todos los puestos. */
export function mixEnFiltro(r, F) {
  const lotes = lotesDeMix(r.Lote);
  if (!lotes.length || !(hayLote(F) || hayCodigo(F) || hayPiscina(F) || hayCamaronera(F))) return false;
  if (hayLote(F) && !lotes.some((l) => F.lotes.includes(l))) return false;
  if (hayCodigo(F) && !codigoEnFiltro(r['Código genético'], F)) return false;
  if (F.indice && (hayPiscina(F) || hayCamaronera(F)) && !lotes.some((l) => origenEnFiltro(F.indice.origen.get(l), F))) return false;
  return true;
}
/** Lo de varias filas de MIX, una entrada por MIX: lo que se enseña aparte. */
export function sumaDeMix(filas) {
  const m = new Map();
  for (const r of filas || []) {
    const lote = normLote(r.Lote);
    const a = m.get(lote) || { lote, desoves: 0, huevos: 0, n2: 0, n5: 0 };
    a.desoves += ent(r.Desoves);
    a.huevos += ent(r['Total de huevos']);
    a.n2 += ent(r.N2);
    a.n5 += ent(r.N5);
    m.set(lote, a);
  }
  return [...m.values()].sort((a, b) => (a.lote < b.lote ? -1 : a.lote > b.lote ? 1 : 0));
}
/** Los MIX del período que tienen algo de lo filtrado y por eso NO están en las cifras: se dicen aparte. */
export function mixAparte(filasDesoves, periodo, F) {
  return sumaDeMix((filasDesoves || []).filter((r) => enPeriodo(fecha10(r.Fecha), periodo) && mixEnFiltro(r, F)
    && !(loteElegido(r.Lote, F) && desoveEnOrigen(r, F) && desoveEnCodigo(r, F))));
}

/** ¿Pasa esta posición del libro (sala, tanque, lote, código genético) por el filtro? */
export function posicionEnFiltro(p, F) {
  if (!salaElegida(p.sala, F)) return false;
  if (!tanqueElegido(p.sala, p.tanque, F)) return false;
  if (!loteElegido(p.lote, F)) return false;
  if (!codigoEnFiltro(p.codigoGenetico, F)) return false;
  /* SEXO: la posición que no tiene ninguno de ese sexo se va. Y lo que se CUENTA de las que se quedan es sólo ese
     sexo (`sumarVivos`): filtrar por hembras y seguir sumando machos enseñaría una cifra que no es la pedida. */
  if (F.sexo && ent(p[F.sexo]) <= 0) return false;
  const ix = F.indice;
  if (ix) {
    if (F.estado && estadoEnSala(ix.lotes.get(p.lote), p.sala) !== F.estado) return false;
    if ((hayPiscina(F) || hayCamaronera(F)) && !origenEnFiltro(ix.origen.get(normLote(p.lote)), F)) return false;
  }
  return true;
}

function sumarVivos(posiciones, F) {
  const solo = (F || {}).sexo || '';
  let machos = 0;
  let hembras = 0;
  for (const p of posiciones) {
    if (solo !== 'hembras') machos += ent(p.machos);
    if (solo !== 'machos') hembras += ent(p.hembras);
  }
  return { machos, hembras, total: machos + hembras };
}

/** El estado de un lote DENTRO de una sala, tal como lo dejó el libro al cierre de la foto (su reloj en esa sala). */
function estadoEnSala(L, sala) {
  const S = ((L && L.salas) || []).find((s) => s.sala === sala);
  return (S && S.estado) || '';
}

/* ── LOS SEIS INDICADORES DE LA PORTADA ─────────────────────── */

/** Vivos al cierre de la foto, por sexo, y la proporción H:M con su semáforo. Admite los cuatro filtros. */
export function kpiVivos(libro, F) {
  const v = sumarVivos(libro.posiciones.filter((p) => posicionEnFiltro(p, F)), F);
  const hm = proporcionHM(v.hembras, v.machos);
  return { ...v, hm, hmEstado: evaluar('proporcionHM', hm) };
}

/** Los lotes con animales vivos en el filtro, por estado. El de un lote es el de las salas donde tiene esos
 *  animales: el de ESA sala con filtro de sala, y `Mixto` si sus salas no coinciden (la regla del libro). */
export function kpiLotes(libro, F) {
  const presentes = new Map();
  for (const p of libro.posiciones) {
    if (!vivo(p) || !posicionEnFiltro(p, F)) continue;
    if (!presentes.has(p.lote)) presentes.set(p.lote, new Set());
    presentes.get(p.lote).add(p.sala);
  }
  const cuenta = { produccion: 0, cuarentena: 0, mixto: 0, otros: 0 };
  const lotes = [];
  for (const [lote, salas] of presentes) {
    const L = libro.lotes.get(lote);
    const estados = [...new Set([...salas].map((s) => estadoEnSala(L, s)).filter(Boolean))];
    const estado = estados.length > 1 ? ESTADO_MIXTO : estados[0] || '';
    lotes.push({ lote, estado });
    if (estado === ESTADO_PRODUCCION) cuenta.produccion++;
    else if (estado === ESTADO_CUARENTENA) cuenta.cuarentena++;
    else if (estado === ESTADO_MIXTO) cuenta.mixto++;
    else cuenta.otros++;
  }
  return { total: lotes.length, ...cuenta, lotes: lotes.sort((a, b) => porNombre(a.lote, b.lote)) };
}

/** Las salas cuyo estado REGISTRADO en la hoja difiere del que PROPONE el libro (decisión del usuario: se enseñan
 *  los dos y se marca si difieren), y las que no tienen uno de los dos. Admite el filtro de sala. */
export function kpiSalas(salas, F) {
  const ss = (salas || []).filter((s) => salaElegida(s.sala, F));
  return {
    total: ss.length,
    difieren: ss.filter((s) => s.coinciden === false).length,
    coinciden: ss.filter((s) => s.coinciden === true).length,
    sinRegistro: ss.filter((s) => !s.registrado.estado).length,
    sinPropuesta: ss.filter((s) => !s.propuesto.estado).length,
  };
}

/**
 * BIOMASA del alcance del filtro: los vivos por su peso promedio, en kg. El peso es el de REFERENCIA de cada tanque
 * (`pesosDeReferencia`: el de su carga, su ración y las columnas de pesos) PESADO por los animales que el libro tiene en
 * cada tanque, que es el mismo criterio con que el Saldo saca el peso de un lote.
 * 🆕 2026-10-25 (auditoría de las tareas 7–12, usuario) · hasta entonces el peso salía de los registros de la hoja de
 * Tanques DEL PERÍODO (y lo tecleado en 🍤 Alimentación), sin mirar quién había dentro: un peso del lote anterior de un
 * tanque contaba para los animales de hoy, y la biomasa de la granja no cuadraba con la suma de carga × área. Ahora es la
 * FOTO del día, como la carga: el período ya no la cambia (`_periodo` se queda en la firma por quien la llama).
 * ⚠ Sin ningún peso registrado se devuelve VACÍO, no un cero: una biomasa inventada es peor que ninguna.
 * `parcial` avisa de que sólo un sexo trae peso, para que la pantalla no lo presente como el total.
 */
export function kpiBiomasa(M, F, _periodo) {
  const libro = (M && M.libro) || { posiciones: [] };
  const solo = (F || {}).sexo || '';
  const porTanque = new Map();
  for (const p of libro.posiciones || []) {
    if (!vivo(p) || !posicionEnFiltro(p, F)) continue;
    const uk = ubicKey(p.sala, p.tanque);
    const c = porTanque.get(uk) || { machos: 0, hembras: 0 };
    if (solo !== 'hembras') c.machos += ent(p.machos);
    if (solo !== 'machos') c.hembras += ent(p.hembras);
    porTanque.set(uk, c);
  }
  let pmNum = 0;
  let pmDen = 0;
  let phNum = 0;
  let phDen = 0;
  // Lo tecleado en 🍤 Alimentación (punto 2, 2026-10-04) sigue contando: `alimPesosDeReferencia` lo lee.
  const refs = pesosDeReferencia(M);
  for (const [uk, c] of porTanque) {
    const pm = num(((refs[uk] || {}).machos || {}).valor);
    const ph = num(((refs[uk] || {}).hembras || {}).valor);
    if (pm !== null && c.machos > 0) { pmNum += pm * c.machos; pmDen += c.machos; }
    if (ph !== null && c.hembras > 0) { phNum += ph * c.hembras; phDen += c.hembras; }
  }
  const r2 = (n) => Math.round(n * 100) / 100;
  const v = sumarVivos([...porTanque.values()]);
  const pesoM = pmDen ? pmNum / pmDen : null;
  const pesoH = phDen ? phNum / phDen : null;
  const gM = pesoM === null ? null : v.machos * pesoM;
  const gH = pesoH === null ? null : v.hembras * pesoH;
  const kg = (g) => (g === null ? '' : r2(g / 1000));
  return {
    pesoMachos: pesoM === null ? '' : r2(pesoM), pesoHembras: pesoH === null ? '' : r2(pesoH),
    machosKg: kg(gM), hembrasKg: kg(gH),
    totalKg: gM === null && gH === null ? '' : r2(((gM || 0) + (gH || 0)) / 1000),
    parcial: (gM === null) !== (gH === null),
  };
}

/** Ocupación: tanques con animales vivos de los tanques físicos. Con un tanque elegido, si está ocupado; con varios,
 *  cuántos de ELLOS tienen lo filtrado; con lote o código, los tanques que tienen animales de ESE lote o código (de los
 *  de las salas elegidas, o de toda la planta). */
export function kpiOcupacion(salas, libro, F) {
  const ss = (salas || []).filter((s) => salaElegida(s.sala, F));
  if (hayTanque(F) && F.tanques.length === 1) {
    const ocupado = libro.posiciones.some((p) => vivo(p) && posicionEnFiltro(p, F)) ? 1 : 0;
    return { modo: 'tanque', ocupados: ocupado, total: 1, pct: ocupacion(ocupado, 1) };
  }
  const total = hayTanque(F) ? F.tanques.length : ss.reduce((a, s) => a + ent(s.propuesto.total), 0);
  /* F2.3 · CUALQUIER filtro que estreche las posiciones cuenta aquí, no sólo el lote y el código: con el de
     sexo, el de estado o el de origen, la ocupación seguía enseñando la FÍSICA de la sala y contradecía a los
     vivos de al lado («30 hembras, 2 tanques ocupados» con un solo tanque con hembras). Con VARIOS tanques elegidos
     (etapa B, decisión del usuario), también: «tanques con lo filtrado», de los elegidos. */
  if (hayTanque(F) || hayLote(F) || hayCodigo(F) || F.estado || F.sexo || hayPiscina(F) || hayCamaronera(F)) {
    const con = new Set();
    for (const p of libro.posiciones) if (vivo(p) && posicionEnFiltro(p, F)) con.add(ubicKey(p.sala, p.tanque));
    return { modo: 'filtro', ocupados: con.size, total, pct: ocupacion(con.size, total) };
  }
  const ocupados = ss.reduce((a, s) => a + ent(s.propuesto.ocupados), 0);
  return { modo: 'salas', ocupados, total, pct: ocupacion(ocupados, total) };
}

/* La mortalidad entre dos cierres de la serie, con la regla del ⚖️ Saldo para la del día (mad-resumen.js ·
   «MORTALIDAD DEL DÍA»): los muertos que el libro sumó entre los dos cierres ÷ los animales EN RIESGO —los vivos al
   primer cierre más los que ingresaron entre los dos—. Para un lote y un día es exactamente la del Saldo; para varios
   lotes se suman numeradores y denominadores; para un período, el primer cierre es la víspera de su primer día.
   Se exporta (0f · 5): el gráfico de la mortalidad la usa día a día, con la misma regla que la cifra de su tarjeta. */
export function tasaEntre(a, b, lotes, pasa = null) {
  const quiere = comoLista(lotes);   // etapa A · uno o varios lotes (vacío = todos): se suman como siempre
  const A0 = a.porLote || {};
  const B0 = b.porLote || {};
  let muertos = 0;
  let riesgo = 0;
  for (const l of new Set([...Object.keys(A0), ...Object.keys(B0)])) {
    if (quiere.length && !quiere.includes(normLote(l))) continue;
    if (pasa && !pasa(normLote(l))) continue;   // A26 · la piscina y la camaronera, por el origen del lote (`loteDeLaTasa`)
    const A = A0[l] || {};
    const B = B0[l] || {};
    for (const s of ['machos', 'hembras']) {
      muertos += Math.max(0, ent((B.muertos || {})[s]) - ent((A.muertos || {})[s]));
      riesgo += ent(A[s]) + Math.max(0, ent((B.ingresados || {})[s]) - ent((A.ingresados || {})[s]));
    }
  }
  return { muertos, riesgo, pct: cociente(muertos, riesgo, 100) };
}

/**
 * La mortalidad del día de la foto y la del período. `serie` es la de `serieDiaria` desde la VÍSPERA del período.
 *  · Sin filtro o con lote: la TASA (modo 'tasa'), con la regla del Saldo.
 *  · Con sala (o tanque): la tasa no se puede repartir por sala —el libro lleva las bajas por lote—, así que se
 *    cuentan las muertes REGISTRADAS en la hoja Tanques de esa sala o ese tanque (modo 'registradas'), de todos sus
 *    lotes. No incluye la mortalidad en tanques de desove, que es del lote y no de un tanque.
 *  · Con código genético y sin sala: no aplica (el libro no lleva las bajas por código).
 * `partes`: los de `diasDeTanque`.
 */
/* A26 (2026-11-06, usuario: «Aplicar los que se puedan») · la tasa es por lote, así que la piscina y la camaronera se
   aplican por el ORIGEN de cada lote (`origenEnFiltro`, la regla de los KPIs y de 🥚 Reproducción): antes la tarjeta, su
   gráfico y el parte daban la tasa de toda la planta con «Piscina 901» elegida, sin decirlo. Sin índice (pruebas puras),
   no se aplican. El ESTADO no cabe en una tasa por lote y se DICE (`ignora`). El SEXO tampoco se aplica y no va en `ignora`:
   lo dice su propia nota del gráfico (D2, decisión del usuario del 2026-10-18, mantenida el 2026-11-06). */
export const loteDeLaTasa = (F) => (F && F.indice && (hayPiscina(F) || hayCamaronera(F))
  ? (l) => origenEnFiltro(F.indice.origen.get(normLote(l)), F) : null);
export const ignoraDeMortalidad = (F) => filtrosNoAplicados(F, haySala(F) ? ['sala', 'tanque', 'sexo'] : ['lote', 'piscina', 'camaronera', 'sexo']);

export function kpiMortalidad(serie, periodo, F, partes) {
  const ignora = ignoraDeMortalidad(F);
  if (haySala(F)) {
    let dia = 0;
    let per = 0;
    for (const d of partes || []) {
      if (!salaElegida(d.sala, F) || !tanqueElegido(d.sala, d.tanque, F) || !enPeriodo(d.fecha, periodo)) continue;
      const n = ent(d.machosMuertos) + ent(d.hembrasMuertas);
      per += n;
      if (d.fecha === periodo.hasta) dia += n;
    }
    return { modo: 'registradas', dia: { muertos: dia }, periodo: { muertos: per }, ignora };
  }
  if (hayCodigo(F)) return { modo: 'no-aplica', ignora: [] };
  const porFecha = new Map((serie || []).map((d) => [d.fecha, d]));
  const cierre = porFecha.get(periodo.hasta);
  const vispera = porFecha.get(sumarDias(periodo.hasta, -1));
  const antes = porFecha.get(sumarDias(periodo.desde, -1));
  if (!cierre || !vispera || !antes) return { modo: 'sin-serie', ignora: [] };
  const pasa = loteDeLaTasa(F);
  return { modo: 'tasa', dia: tasaEntre(vispera, cierre, F.lotes, pasa), periodo: tasaEntre(antes, cierre, F.lotes, pasa), ignora };
}

/** Los desoves del período (por su fecha de desove), con la fertilidad y los nauplios por hembra con la regla del
 *  Saldo: sólo sobre los desoves que ya tienen su N2 / su N5 —la fertilidad, desde el 2026-10-01, sólo de los que traen
 *  su N2 Y sus huevos contados—. Admite lote, código y, por el origen del lote, piscina y camaronera (`desoveEnOrigen`,
 *  2026-10-15); un desove no es de una sala, así que el filtro de sala no se aplica y se DICE (`ignora`).
 *  2026-10-19 (usuario, pauta 3.1) · tampoco el ESTADO —es el de un lote en una sala al cierre de la foto, y un desove no
 *  lo registra— ni el SEXO —un desove es siempre de hembras—: no se aplican y se DICEN, como en Broodstock. */
export function kpiReproduccion(filasDesoves, periodo, F) {
  const a = { desoves: 0, huevos: 0, noViables: 0, n2: 0, n5: 0, huevosConN2: 0, n2ConHuevos: 0, desovesConN5: 0 };
  for (const r of filasDesoves || []) {
    if (!enPeriodo(fecha10(r.Fecha), periodo)) continue;
    if (!loteElegido(r.Lote, F)) continue;
    if (!desoveEnOrigen(r, F)) continue;
    if (!desoveEnCodigo(r, F)) continue;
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
  }
  return {
    desoves: a.desoves, huevos: a.huevos, noViables: a.noViables, n2: a.n2, n5: a.n5,
    fertilidad: cociente(a.n2ConHuevos, a.huevosConN2, 100),
    naupliosPorHembra: a.desovesConN5 > 0 ? Math.round(a.n5 / a.desovesConN5) : '',
    ignora: ignoraDeDesoves(F),
    mix: mixAparte(filasDesoves, periodo, F),
  };
}
/** Lo que el filtro no puede aplicar a un desove (tarjeta y gráfico de 🥚 Reproducción): aplica el lote, el código y el
 *  origen (piscina y camaronera); la sala, el TANQUE, el estado y el sexo se DICEN, con la regla común. Bloque 4, tarea 3
 *  (2026-10-23, usuario): antes se escribía a mano y callaba el tanque. */
const APLICA_DESOVES = ['lote', 'codigo', 'piscina', 'camaronera'];
export function ignoraDeDesoves(F) {
  return filtrosNoAplicados(F, APLICA_DESOVES);
}

/* 2026-10-27 (usuario, ronda 8 · tarea 4) · LA TASA DE CÓPULA, tarjeta de 📊 Estado actual con su gráfico (decisiones del
   usuario: «📊 Estado actual, como indicador» y «Tasa del día + acumulada»). La regla NO es nueva: es la del ⚖️ Saldo (H1 de
   mad-resumen.js) y la de 🌊 Mareas (operativo.mareas.js), y la base es la suya, `partesConHembras`: cada día, Σ cópulas de
   los partes de Tanques ÷ Σ hembras que el libro tenía en esos tanques al cierre de ese día × 100; el período, Σ ÷ Σ
   (cópulas por cada 100 hembra-días).
   · Un día en que NINGÚN tanque de la GRANJA anota cópulas es un HUECO del registro, no un cero (en la hoja nadie escribe un
     0): no entra ni en su día ni en el período, y se cuenta. Es de la granja, no del filtro: el 0 de una sala el día en que
     otras sí anotaron es un 0 de verdad.
   · El parte de un tanque sin hembras en el libro no cuenta (se cuenta aparte).
   · Aplican la sala, el tanque, el lote y el código; con lote o código cuentan ENTEROS los tanques que los tienen (una cópula
     no es de un lote: es la regla de 🌊 Mareas). Lo demás se DICE (`ignora`). */
const APLICA_COPULA = ['sala', 'tanque', 'lote', 'codigo'];
/**
 * @param {Array} base  `partesConHembras(fuentes, diasDeTanque(...))`: { fecha, sala, tanque, copulas, hembras, lotes, codigos }
 * @returns {{ tasa: number|null, copulas: number, hembras: number, dias: number, huecos: number, sinHembras: number,
 *   porDia: Map<string, {copulas: number, hembras: number}>, ignora: string[] }}  `hembras` = hembra-días del período
 */
export function kpiCopula(base, periodo, F) {
  const conRegistro = new Set((base || []).filter((b) => b.copulas > 0).map((b) => b.fecha));
  const porDia = new Map();
  const huecos = new Set();
  let sinHembras = 0;
  for (const b of base || []) {
    if (!enPeriodo(b.fecha, periodo)) continue;
    if (!conRegistro.has(b.fecha)) { huecos.add(b.fecha); continue; }
    if (!salaElegida(b.sala, F) || !tanqueElegido(b.sala, b.tanque, F)) continue;
    if (hayLote(F) && !(b.lotes || []).some((l) => loteElegido(l, F))) continue;
    if (hayCodigo(F) && !(b.codigos || []).some((c) => codigoEnFiltro(c, F))) continue;
    if (!(b.hembras > 0)) { sinHembras++; continue; }
    const o = porDia.get(b.fecha) || { copulas: 0, hembras: 0 };
    o.copulas += b.copulas;
    o.hembras += b.hembras;
    porDia.set(b.fecha, o);
  }
  let copulas = 0;
  let hembras = 0;
  for (const o of porDia.values()) { copulas += o.copulas; hembras += o.hembras; }
  return { tasa: hembras > 0 ? (copulas / hembras) * 100 : null, copulas, hembras, dias: porDia.size, huecos: huecos.size, sinHembras,
    porDia, ignora: filtrosNoAplicados(F, APLICA_COPULA) };
}

/* ── EL MAPA DE PLANTA ──────────────────────────────────────── */

export const ESTADO_VACIO = 'Vacío';
export const ESTADO_SIN = 'Sin estado';
/** Por qué se colorea el mapa. «Estado» es el de por defecto (decisión del usuario, 2026-09-19). 0f · 3
 *  (2026-09-25): ocho más, aprobados por el usuario, en tres grupos (`GRUPOS_MAPA` de operativo.mapa.js). Estado,
 *  Vivos y Densidad los pinta la vista como siempre; los nuevos, `colorDeTanque` (operativo.mapa.js). */
export const MODOS_MAPA = [
  { clave: 'estado', etiqueta: 'Estado', grupo: 'lote' },
  { clave: 'lote', etiqueta: 'Lote', grupo: 'lote' },
  { clave: 'codigo', etiqueta: 'Código', grupo: 'lote' },
  { clave: 'dias', etiqueta: 'Días', grupo: 'lote' },
  { clave: 'vivos', etiqueta: 'Vivos', grupo: 'tanque' },
  { clave: 'densidad', etiqueta: 'Densidad', grupo: 'tanque' },
  { clave: 'hm', etiqueta: 'H:M', grupo: 'tanque' },
  { clave: 'carga', etiqueta: 'Carga', grupo: 'tanque' },
  { clave: 'mortalidad', etiqueta: 'Mortalidad', grupo: 'partes' },
  { clave: 'copulas', etiqueta: 'Cópulas', grupo: 'partes' },
  { clave: 'parte', etiqueta: 'Último parte', grupo: 'partes' },
];

function celdaDeTanque(libro, sala, tanque, fueraDeCatalogo, F) {
  const T = libro.tanques.get(ubicKey(sala, tanque));
  const comp = T ? T.composicion.filter(vivo) : [];
  let machos = 0;
  let hembras = 0;
  const porLote = new Map();
  for (const c of comp) {
    machos += c.machos;
    hembras += c.hembras;
    if (!porLote.has(c.lote)) porLote.set(c.lote, { lote: c.lote, estado: estadoEnSala(libro.lotes.get(c.lote), sala), codigos: [], machos: 0, hembras: 0 });
    const x = porLote.get(c.lote);
    x.machos += c.machos;
    x.hembras += c.hembras;
    if (c.codigoGenetico && !x.codigos.includes(c.codigoGenetico)) x.codigos.push(c.codigoGenetico);
  }
  const lotes = [...porLote.values()].sort((a, b) => porNombre(a.lote, b.lote));
  const estados = [...new Set(lotes.map((l) => l.estado).filter(Boolean))];
  const estado = !comp.length ? ESTADO_VACIO : !estados.length ? ESTADO_SIN : estados.length > 1 ? ESTADO_MIXTO : estados[0];
  const densidad = comp.length ? densidadTanque(sala, tanque, machos, hembras) : '';
  const hm = proporcionHM(hembras, machos);
  /* A26 (2026-11-06, usuario) · resalta con la MISMA regla que las cifras (`posicionEnFiltro`: lote, código, sexo, estado,
     piscina y camaronera, todo en la misma posición). Antes sólo miraba lote y código, y con «Piscina 902», una camaronera,
     un estado o un sexo elegidos resaltaba también los tanques que no casaban. Un tanque vacío sólo casa con la ubicación. */
  const Fx = F || {};
  const conContenido = hayLote(Fx) || hayCodigo(Fx) || !!Fx.sexo || !!Fx.estado || hayPiscina(Fx) || hayCamaronera(Fx);
  const enFiltro = salaElegida(sala, F) && tanqueElegido(sala, tanque, F)
    && (!conContenido || comp.some((c) => posicionEnFiltro({ sala, tanque, lote: c.lote, codigoGenetico: c.codigoGenetico,
      machos: c.machos, hembras: c.hembras }, Fx)));
  return {
    sala, tanque, fueraDeCatalogo, machos, hembras, vivos: machos + hembras, hm, hmEstado: evaluar('proporcionHM', hm),
    lotes, estado, densidad, densidadEstado: evaluar('densidad', densidad), enFiltro,
  };
}

/**
 * El mapa de planta al cierre de la foto: cada sala visible con sus tanques FÍSICOS (MAD_TANQUES_POR_SALA), en su
 * orden, y detrás los que el libro tenga ocupados fuera de ese catálogo (`fueraDeCatalogo`): un tanque mal tecleado
 * no esconde animales. El estado de un tanque es el de sus lotes EN ESA SALA; si no coinciden, `Mixto`. Los filtros
 * no quitan tanques: marcan cuáles casan (`enFiltro`), para que el mapa siga siendo la planta entera.
 */
export function mapaDePlanta(libro, F) {
  const salas = SALAS_VISIBLES.map((sala) => {
    const fisicos = (MAD_TANQUES_POR_SALA[sala] || []).slice();
    const extras = [];
    for (const T of libro.tanques.values()) {
      if (T.sala === sala && !fisicos.includes(T.tanque) && T.composicion.some(vivo)) extras.push(T.tanque);
    }
    extras.sort((a, b) => a - b);
    return { sala, tanques: [...fisicos, ...extras].map((t) => celdaDeTanque(libro, sala, t, !fisicos.includes(t), F)) };
  });
  const porEstado = {};
  const porDensidad = { ok: 0, bajo: 0, alto: 0, sinDato: 0 };
  let maxVivos = 0;
  for (const s of salas) {
    for (const t of s.tanques) {
      porEstado[t.estado] = (porEstado[t.estado] || 0) + 1;
      if (t.vivos > maxVivos) maxVivos = t.vivos;
      if (t.vivos > 0) porDensidad[t.densidadEstado || 'sinDato']++;
    }
  }
  return { salas, porEstado, porDensidad, maxVivos };
}

/* ── ALERTAS ────────────────────────────────────────────────── */

/** Los avisos que produce el libro mayor (mad-libro.js · `anota`), en palabras. La prueba exige uno por cada tipo
 *  que el libro sabe anotar: un tipo nuevo sin rótulo saldría con su nombre técnico. */
export const TIPOS_AVISO = {
  'ingreso-incompleto': 'Ingreso sin lote, sala o tanque',
  'movimiento-incompleto': 'Movimiento sin origen o destino completos',
  'movimiento-circular': 'Movimiento de un tanque a sí mismo',
  'movimiento-sin-origen': 'Movimiento desde un tanque que ningún ingreso explica',
  'deficit-movimiento': 'Se movieron más animales de los que quedaban vivos',
  'cierre-incompleto': 'Cierre sin lote',
  'cierre-sin-lote': 'Cierre de un lote que el libro no tiene ahí',
  /* 0t·9 (2026-09-29): sin «deficit-cierre» — un cierre ya no descuenta, así que no puede salir «de más». */
  'diferencia-cierre': 'Diferencia de cierre',
  'mortdes-tipo': 'Tipo de tanque desconocido (mortalidad en desove)',
  'mortdes-sin-lote': 'Mortalidad en desove que ningún ingreso explica',
  'deficit-mortdes': 'Murieron más hembras en desove de las que había vivas',
  'sin-ingreso': 'Bajas en un tanque que ningún ingreso explica',
  deficit: 'Bajas de más en un tanque',
};

/** ¿Es este aviso del libro de lo filtrado? Un aviso dice su sala y tanque (o su origen y destino) o su lote; el
 *  que no dice la dimensión filtrada no se le puede atribuir, y queda fuera. Se exporta para 🩺 Calidad del dato
 *  (F6.2), que lista los avisos con la MISMA regla que las alertas de la portada. */
export function avisoEnFiltro(a, F) {
  if (haySala(F)) {
    const lugares = [[a.sala, a.tanque], [a.salaOrigen, a.tanqueOrigen], [a.salaDestino, a.tanqueDestino]];
    if (!lugares.some(([s, t]) => salaElegida(txt(s), F) && tanqueElegido(txt(s), t, F))) return false;
  }
  if (!loteElegido(a.lote, F)) return false;
  return true;
}

/** Las salas a las que se refieren las alertas de ambiente: las del filtro; con lote o código, las que tienen
 *  animales de ese lote o código (el ambiente de una sala que no los tiene no es de lo filtrado); si no, todas.
 *  Se exporta para 📉 Tendencias (operativo.tendencias.js, 0f · 2b), que avisa por sala con la MISMA regla. */
export function salasEnAlcance(libro, F) {
  if (haySala(F)) return F.salas.slice();
  if (!hayLote(F) && !hayCodigo(F)) return SALAS_VISIBLES.slice();
  const con = new Set();
  for (const p of libro.posiciones) if (vivo(p) && posicionEnFiltro(p, F)) con.add(p.sala);
  return SALAS_VISIBLES.filter((s) => con.has(s));
}

/**
 * Las alertas de la portada (diseño aprobado): salas cuya hoja difiere del libro, lecturas de temperatura y de
 * oxígeno fuera del umbral vigente en el período (con su origen: bibliografía o laboratorio) y los avisos del libro
 * al cierre de la foto, por tipo y los más recientes. Los avisos no dicen el código genético: con ese filtro, no
 * aplican (`avisos.aplica`).
 */
export function alertas(M, periodo, F) {
  const alcance = salasEnAlcance(M.libro, F);
  const estados = (M.salas || []).filter((s) => alcance.includes(s.sala) && s.coinciden === false)
    .map((s) => ({ sala: s.sala, registrado: s.registrado, propuesto: s.propuesto }));
  const ambiente = (id, columnas) => {
    const umbral = umbralVigente(id);
    const f = fueraDeRango(M.fuentes.sala, columnas, umbral, periodo.desde, periodo.hasta);
    return { umbral, porSala: alcance.filter((s) => f[s] && f[s].fuera > 0).map((s) => ({ sala: s, ...f[s] })) };
  };
  const temperatura = ambiente('temperatura', RESUMEN_TEMPS);
  const oxigeno = ambiente('oxigeno', RESUMEN_OXIGENOS);
  const aplica = !hayCodigo(F);
  const lista = aplica ? (M.libro.avisos || []).filter((a) => avisoEnFiltro(a, F)) : [];
  const porTipo = new Map();
  for (const a of lista) porTipo.set(a.tipo, (porTipo.get(a.tipo) || 0) + 1);
  const avisos = {
    aplica, total: lista.length,
    enPeriodo: lista.filter((a) => enPeriodo(a.fecha, periodo)).length,
    porTipo: [...porTipo.entries()].map(([tipo, n]) => ({ tipo, etiqueta: TIPOS_AVISO[tipo] || tipo, n }))
      .sort((a, b) => b.n - a.n || cmp(a.tipo, b.tipo)),
    recientes: lista.slice().sort((a, b) => cmp(b.fecha, a.fecha)).slice(0, 5)
      .map((a) => ({ fecha: a.fecha, tipo: a.tipo, etiqueta: TIPOS_AVISO[a.tipo] || a.tipo, texto: a.texto })),
  };
  return { estados, temperatura, oxigeno, avisos,
    total: estados.length + temperatura.porSala.length + oxigeno.porSala.length + (avisos.total > 0 ? 1 : 0) };
}

/* ── ÚLTIMOS REGISTROS Y CUARENTENAS ─────────────────────────── */

/** Cómo llama el usuario a cada hoja: el rótulo de su ficha en Registros (el monolito, `FICHA_LABELS`). */
export const ETIQUETA_HOJA = {
  ingresos: '📥 Ingreso', movimientos: '🔄 Movimientos', desoves: '🥚 Desoves', mortDesove: '📋 Inf. Supervisor',
  cierres: '🏁 Fin de Ciclo', tratamientos: '🧪 Tratamientos', alimentacion: '🍤 Alimentación', insumos: '📦 Insumos', broodstock: '📈 Broodstock',
  sala: '🏠 Salas', tanques: '🛢️ Tanques', zonas: '🌡️ Zonas (en 🏠 Salas)',
};
/** Las hojas DIARIAS y cuántos días pueden pasar sin registro antes de marcarse atrasadas: las lecturas de la Sala y
 *  los partes de los Tanques se registran cada día, y el de hoy puede no estar aún. Las demás hojas registran
 *  sucesos (un ingreso, un cierre…): que pasen días sin ellos no es un atraso. Las de las Zonas (2026-10-27, usuario:
 *  «diaria como Salas»), también: se teclean cada día con el horario de la sala. Y 📦 Insumos (2026-12-05, usuario:
 *  «sería bueno que marque atrasada»): lo consumido se anota cada día por turno. */
export const ESPERA_DIAS = { sala: 1, tanques: 1, zonas: 1, insumos: 1 };

/** La frescura de cada hoja (`frescura` del modelo, contada hasta HOY) con su rótulo y si va atrasada. */
export function ultimosRegistros(frescura) {
  return (frescura || []).map((f) => ({
    ...f, etiqueta: ETIQUETA_HOJA[f.clave] || f.hoja,
    atrasada: ESPERA_DIAS[f.clave] !== undefined && f.ultima !== '' && f.dias > ESPERA_DIAS[f.clave],
  }));
}

/** Días hacia delante en que se avisa de un fin de cuarentena (diseño aprobado: «Fin de cuarentena en 7 días»). */
export const AVISO_CUARENTENA_DIAS = 7;

/** 0f · 4 (2026-09-25, usuario) · LA CUARENTENA POR LOTE Y SALA, para su línea de tiempo: cada par (lote, sala) que está
 *  EN cuarentena a la foto —con animales— y cada uno que la TERMINÓ dentro del período. Sustituye a `finesDeCuarentena`
 *  (la lista «sale en 7 días», retirada con la decisión del usuario: su regla es aquí el campo `aviso`). El reloj es el de la sala: su
 *  ingreso ahí, y una cópula ahí la termina antes (la regla de `estadoDeLote`); un lote cerrado ANTES de su fin no la
 *  terminó y no sale. `dia` = días cumplidos (el del ingreso es el 1; en una terminada, los que duró); `aviso` = sale en
 *  los próximos `dias` (lo que decía «⏳ Fin de cuarentena en 7 días»); `hasta` = hasta dónde llega su curva. El filtro
 *  elige pares por sus posiciones, también las ya vaciadas (una terminada puede haberse ido de la sala). En cuarentena
 *  primero, la que antes sale arriba; luego las terminadas, la más reciente arriba. */
export function cuarentenasDeLotes(libro, fecha, periodo, F, dias = AVISO_CUARENTENA_DIAS) {
  const limite = sumarDias(fecha, dias);
  const enFiltro = new Set(libro.posiciones.filter((p) => posicionEnFiltro(p, F)).map((p) => p.lote + '|' + p.sala));
  const enCuar = [];
  const terminadas = [];
  for (const L of libro.lotes.values()) {
    for (const S of L.salas || []) {
      if (!esIso(S.ingreso) || !enFiltro.has(L.lote + '|' + S.sala)) continue;
      const plazo = sumarDias(S.ingreso, CUARENTENA_DIAS);
      const porCopula = esIso(S.copulaDesde) && S.copulaDesde >= S.ingreso && S.copulaDesde < plazo;
      const fin = porCopula ? S.copulaDesde : plazo;
      const base = { lote: L.lote, sala: S.sala, ingreso: S.ingreso, fin, porCopula, total: CUARENTENA_DIAS, machos: S.machos, hembras: S.hembras };
      if (S.estado === ESTADO_CUARENTENA) {
        if (!vivo(S)) continue;
        enCuar.push({ ...base, terminada: false, dia: diasEntre(S.ingreso, fecha) + 1, enDias: diasEntre(fecha, fin), aviso: fin <= limite, hasta: fecha });
      } else if (fin <= fecha && fin >= periodo.desde && !(L.cerrado && L.cerrado < fin)) {
        terminadas.push({ ...base, terminada: true, dia: diasEntre(S.ingreso, fin), enDias: '', aviso: false, hasta: fin });
      }
    }
  }
  const orden = (a, b) => porNombre(a.lote, b.lote) || porNombre(a.sala, b.sala);
  return [...enCuar.sort((a, b) => cmp(a.fin, b.fin) || orden(a, b)), ...terminadas.sort((a, b) => cmp(b.fin, a.fin) || orden(a, b))];
}

/** 3 (2026-10-01, usuario) · el PRIMER ingreso de cada lote (clave `normLote`), de la hoja Ingreso, para la línea de su
 *  cuarentena. No es `L.ingreso` del libro: ése es el MÁS RECIENTE (un segundo ingreso reinicia la cuarentena). */
export function primerIngresoDeLotes(fuentes) {
  const m = new Map();
  for (const r of (fuentes || {}).ingresos || []) {
    const k = normLote(r.Lote);
    const f = txt(r.Fecha);
    if (!k || !esIso(f)) continue;
    if (!m.has(k) || f < m.get(k)) m.set(k, f);
  }
  return m;
}
/** La lista de `cuarentenasDeLotes` con el primer ingreso de cada lote (`ingresoLote`; '' si la hoja no lo tiene). */
export function conIngresoDelLote(lista, fuentes) {
  const m = primerIngresoDeLotes(fuentes);
  return (lista || []).map((x) => ({ ...x, ingresoLote: m.get(normLote(x.lote)) || '' }));
}

/** 0f · 4 · La curva de UNA cuarentena: por día, de `desde` (su ingreso) a `hasta`, los vivos del lote EN ESA SALA
 *  (`porLoteSala` de la serie) y sus bajas del día (muertos + descartes, ♂ + ♀). El libro lleva las bajas por LOTE, no por
 *  sala: si ese lote tuvo animales en OTRA sala esos días, `variasSalas` lo dice y las bajas son del lote entero. La serie
 *  tiene que empezar la víspera de `desde`: sin ella, la baja del primer día no se puede calcular y va en cero. */
export function curvaDeCuarentena(serie, lote, sala, desde, hasta) {
  const clave = lote + '|' + sala;
  const suma = (o) => ent((o || {}).machos) + ent((o || {}).hembras);
  const acumuladas = (d) => { const L = ((d && d.porLote) || {})[lote]; return L ? suma(L.muertos) + suma(L.descartes) : 0; };
  const dias = [];
  let variasSalas = false;
  let previo = null;
  for (const d of serie || []) {
    if (d.fecha > hasta) break;
    if (d.fecha < desde) { previo = d; continue; }
    const v = (d.porLoteSala || {})[clave] || { machos: 0, hembras: 0 };
    if (Object.entries(d.porLoteSala || {}).some(([k, x]) => k !== clave && k.startsWith(lote + '|') && vivo(x))) variasSalas = true;
    dias.push({ fecha: d.fecha, machos: v.machos, hembras: v.hembras, bajas: previo ? Math.max(0, acumuladas(d) - acumuladas(previo)) : 0 });
    previo = d;
  }
  return { dias, variasSalas };
}

/* ── LAS SALAS ──────────────────────────────────────────────── */

/** El registro que trae alguna de estas lecturas: el ÚLTIMO de la sala hasta `hasta`, con el criterio del Saldo
 *  (resumenMaduracion · H2: cada variable sale del último registro que la TRAE). Sus lecturas, en su orden. */
export function lecturasDelUltimoRegistro(filasSala, sala, columnas, hasta) {
  const con = (filasSala || [])
    .filter((r) => txt(r.Sala) === sala && esIso(fecha10(r.Fecha)) && (!hasta || fecha10(r.Fecha) <= hasta) && columnas.some((c) => num(r[c]) !== null))
    .sort((a, b) => cmp(fecha10(a.Fecha), fecha10(b.Fecha)));
  const u = con.length ? con[con.length - 1] : null;
  return u ? { fecha: fecha10(u.Fecha), lecturas: columnas.map((c) => ({ columna: c, valor: num(u[c]) })) } : { fecha: '', lecturas: [] };
}

/** Una serie de lecturas frente a su umbral: 'ok' si todas están dentro, 'bajo' o 'alto' si alguna se sale por ese
 *  lado, 'fuera' si se sale por los dos; '' sin lecturas o sin umbral. */
export function evaluarLecturas(id, valores) {
  const e = (valores || []).map((v) => evaluar(id, v)).filter(Boolean);
  if (!e.length) return '';
  const bajo = e.includes('bajo');
  const alto = e.includes('alto');
  return bajo && alto ? 'fuera' : bajo ? 'bajo' : alto ? 'alto' : 'ok';
}

function variableDeSala(filasSala, sala, columnas, id, R, hasta) {
  const u = lecturasDelUltimoRegistro(filasSala, sala, columnas, hasta);
  const valores = u.lecturas.map((l) => l.valor).filter((v) => v !== null);
  return {
    prom: R ? R.prom : '', delta: R ? R.delta : '', cv: R ? R.cv : '', fecha: R ? R.fecha : u.fecha,
    min: valores.length ? Math.min(...valores) : '', max: valores.length ? Math.max(...valores) : '',
    lecturas: u.lecturas, estado: evaluarLecturas(id, valores),
  };
}

/** 0f · 6 (2026-09-25, usuario) · Lo del Saldo al recalcular para UN lote en UNA sala, de su fila del resumen (`L`, el
 *  mismo que el Saldo: aquí no se recalcula nada) y de sus vivos en la sala (`l`): la mortalidad acumulada y la del
 *  último día (las del LOTE entero —el libro no las lleva por sala—; `variasSalas` lo avisa), las cargas de SUS tanques
 *  en ESA sala (promedio con mínimo y máximo) y la biomasa de sus animales en la sala por sus últimos pesos (la de los
 *  tanques contaría dos veces un tanque que comparte con otro lote). Sin ningún peso, biomasa y cargas vacías.
 *  🆕 2026-10-25 (auditoría de las tareas 7–12, usuario) · esos pesos son los de REFERENCIA de cada tanque donde está
 *  (`pesosDeReferencia`, los de su carga), ponderados por SUS animales en cada uno: antes, el peso medio del lote entero.
 *  🆕 2026-10-28 · y los de las MISMAS posiciones que sus vivos (`F`, el filtro de la tarjeta): con un tanque elegido, la
 *  biomasa multiplicaba sus vivos en ese tanque por el peso medio de TODOS sus tanques de la sala. Y las cargas, las de
 *  los tanques ELEGIDOS (usuario: «como la biomasa»): con un tanque, la suya, no el promedio de toda la sala. */
function saldoDeLoteEnSala(L, sala, l, M, F) {
  const r2 = (n) => Math.round(n * 100) / 100;
  const resume = (vals) => {
    const v = vals.filter((x) => x !== '' && x !== null && x !== undefined && isFinite(x));
    return v.length ? { prom: r2(v.reduce((s, x) => s + x, 0) / v.length), min: Math.min(...v), max: Math.max(...v), n: v.length }
      : { prom: '', min: '', max: '', n: 0 };
  };
  if (!L) {
    return { mortAcum: '', mortDia: '', mortDiaEstado: '', fechaDia: '', variasSalas: false, cargaMetrica: resume([]), cargaMetricaEstado: '',
      cargaVolumetrica: resume([]), cargaVolumetricaEstado: '', biomasa: '' };
  }
  const tanques = (L.tanques || []).filter((t) => t.sala === sala && (!F || tanqueElegido(t.sala, t.tanque, F)));
  const refs = pesosDeReferencia(M);
  const suyas = (((M || {}).libro || {}).posiciones || [])
    .filter((p) => p.lote === l.lote && p.sala === sala && vivo(p) && (!F || posicionEnFiltro(p, F)));
  const pesoEnSala = (sexo) => {   // el promedio de los pesos de sus tanques en la sala, ponderado por SUS animales
    let s = 0, n = 0;
    for (const p of suyas) {
      const v = ((refs[ubicKey(p.sala, p.tanque)] || {})[sexo] || {}).valor;
      if (v === '' || v === undefined || !(ent(p[sexo]) > 0)) continue;
      s += ent(p[sexo]) * v;
      n += ent(p[sexo]);
    }
    return n ? s / n : '';
  };
  const pH = pesoEnSala('hembras');
  const pM = pesoEnSala('machos');
  const mortDia = (L.tasaMortalidadDia || {}).total;
  /* 2026-10-22 (usuario) · los semáforos de la mortalidad del día y de las cargas. El de las cargas mira CADA tanque, no
     el promedio: un tanque pasado de carga avisa aunque el promedio de la sala quede dentro. */
  return {
    mortAcum: (L.tasaMortalidad || {}).total, mortDia, mortDiaEstado: evaluar('mortalidadDiaria', mortDia), fechaDia: L.fechaDia || '',
    variasSalas: (L.dias || []).length > 1,
    cargaMetrica: resume(tanques.map((t) => t.cargaMetrica)),
    cargaMetricaEstado: evaluarLecturas('cargaMetrica', tanques.map((t) => t.cargaMetrica)),
    cargaVolumetrica: resume(tanques.map((t) => t.cargaVolumetrica)),
    cargaVolumetricaEstado: evaluarLecturas('cargaVolumetrica', tanques.map((t) => t.cargaVolumetrica)),
    biomasa: (pH === '' || pH === undefined) && (pM === '' || pM === undefined) ? '' : r2((l.hembras * (pH || 0) + l.machos * (pM || 0)) / 1000),
  };
}

/**
 * Una tarjeta por sala visible (sólo las del filtro, si lo hay): el estado registrado y el propuesto, la ocupación,
 * los vivos del filtro con su H:M, la T° y el O₂ del último registro (promedio del Saldo y extremos de ese mismo
 * registro, con su semáforo), la alcalinidad de día y de noche, el RAS, las toneladas, los días desde la última
 * desinfección, los lotes presentes con sus días de cuarentena o producción en la sala, y sus tratamientos recientes.
 */
export function tarjetasDeSalas(M, F) {
  const salas = SALAS_VISIBLES.filter((s) => salaElegida(s, F));
  const desinf = diasDesdeDesinfeccion(M.fuentes.tratamientos, salas, M.fecha);
  const diasDeLote = new Map((M.resumen.lotes || []).map((L) => [L.lote, L.dias || []]));
  const saldoDe = new Map((M.resumen.lotes || []).map((L) => [L.lote, L]));   // 0f · 6
  const vacioVF = { valor: '', fecha: '' };
  return salas.map((sala) => {
    const E = (M.salas || []).find((x) => x.sala === sala)
      || { registrado: { estado: '', fecha: '', porLote: '' }, propuesto: { estado: '', porLote: '', ocupados: 0, total: 0, conocida: false }, coinciden: null, desfaseDias: '' };
    const R = (M.resumen.salas || []).find((x) => x.sala === sala) || null;
    const pos = M.libro.posiciones.filter((p) => p.sala === sala && vivo(p) && posicionEnFiltro(p, F));
    const v = sumarVivos(pos, F);
    const hm = proporcionHM(v.hembras, v.machos);
    const porLote = new Map();
    for (const p of pos) {
      if (!porLote.has(p.lote)) porLote.set(p.lote, { lote: p.lote, estado: estadoEnSala(M.libro.lotes.get(p.lote), sala), machos: 0, hembras: 0 });
      porLote.get(p.lote).machos += p.machos;
      porLote.get(p.lote).hembras += p.hembras;
    }
    const alc = R ? R.alcalinidad : { dia: vacioVF, noche: vacioVF };
    return {
      sala, registrado: E.registrado, propuesto: E.propuesto, coinciden: E.coinciden, desfaseDias: E.desfaseDias,
      ocupacion: { ocupados: E.propuesto.ocupados, total: E.propuesto.total, pct: ocupacion(E.propuesto.ocupados, E.propuesto.total) },
      vivos: { ...v, hm, hmEstado: evaluar('proporcionHM', hm) },
      temp: variableDeSala(M.fuentes.sala, sala, RESUMEN_TEMPS, 'temperatura', R && R.temp, M.fecha),
      ox: variableDeSala(M.fuentes.sala, sala, RESUMEN_OXIGENOS, 'oxigeno', R && R.ox, M.fecha),
      alcalinidad: {
        dia: { ...alc.dia, estado: evaluar('alcalinidad', alc.dia.valor) },
        noche: { ...alc.noche, estado: evaluar('alcalinidad', alc.noche.valor) },
      },
      // El RAS ya viene como lo eligió la ficha («100%», no la fracción 1 que guarda la hoja): `rasComoTexto` del resumen.
      ras: R ? { texto: R.ras, fecha: R.fechaRas } : { texto: '', fecha: '' },
      toneladas: R ? { valor: R.toneladas, fecha: R.fechaToneladas } : { valor: '', fecha: '' },
      desinfeccion: desinf[sala],
      lotes: [...porLote.values()].sort((a, b) => porNombre(a.lote, b.lote))
        .map((l) => ({ ...l, dias: (diasDeLote.get(l.lote) || []).find((d) => d.sala === sala) || null,
          saldo: saldoDeLoteEnSala(saldoDe.get(l.lote), sala, l, M, F) })),
      tratamientos: R ? R.tratamientos : [],
    };
  });
}

const horaDe = (columna) => columna.split(' ').pop();
/* Punto 13 (2026-12-31, usuario: «En el detalle de la sala») · la temperatura del agua de ENTRADA y la del AMBIENTE se anotan
   en 🏠 Salas cada 2 h y ningún tablero las enseñaba. Las mismas horas que la del tanque; sin umbral, porque no hay un rango. */
const TEMPS_ENTRADA = RESUMEN_TEMPS.map((c) => c.replace('Temperatura', 'Temperatura entrada'));
const TEMPS_AMBIENTE = RESUMEN_TEMPS.map((c) => c.replace('Temperatura', 'Temperatura ambiente'));

/**
 * El detalle de una sala en el período: el mapa de calor de la temperatura (día × hora, el día más reciente arriba),
 * las lecturas diarias de oxígeno (hasta 12, cada 2 horas), y sus tanques con la composición, H:M, densidad, las cargas del Saldo, los
 * pesos de referencia (los de su carga; desde el 2026-10-25) y las observaciones del último parte. Si una sala tiene dos registros el mismo día, cada lectura es
 * la última que la trae. El ambiente es de la SALA: el filtro de lote o de tanque no lo cambia, sólo marca tanques.
 * `partes`: los de `diasDeTanque`.
 */
export function detalleDeSala(M, sala, periodo, F, partes) {
  const porDia = new Map();
  for (const r of M.fuentes.sala || []) {
    if (txt(r.Sala) !== sala) continue;
    const f = fecha10(r.Fecha);
    if (!porDia.has(f)) porDia.set(f, []);
    porDia.get(f).push(r);
  }
  const valorDelDia = (f, c) => {
    let v = null;
    for (const r of porDia.get(f) || []) { const n = num(r[c]); if (n !== null) v = n; }
    return v;
  };
  const dias = [];
  for (let d = periodo.hasta; esIso(d) && d >= periodo.desde; d = sumarDias(d, -1)) dias.push(d);
  const filasCalor = dias.map((f) => {
    const valores = RESUMEN_TEMPS.map((c) => valorDelDia(f, c));
    return { fecha: f, valores, estados: valores.map((v) => (v === null ? '' : evaluar('temperatura', v))),
      entrada: TEMPS_ENTRADA.map((c) => valorDelDia(f, c)), ambiente: TEMPS_AMBIENTE.map((c) => valorDelDia(f, c)) };
  });
  const asc = dias.slice().reverse();
  const series = RESUMEN_OXIGENOS.map((c) => ({ columna: c, hora: horaDe(c), valores: asc.map((f) => valorDelDia(f, c)) }));
  /* 2026-12-21 (usuario: «Mínimo, promedio y máximo») · con el O₂ cada 2 h, una línea por hora serían doce: el gráfico de varios
     días dibuja el mínimo, el promedio y el máximo de cada día (null el día sin lecturas). `series` sigue: la usa el de UN día. */
  const delDia = asc.map((_, i) => minPromMax(series.map((s) => s.valores[i])));
  const resumenDia = { minimo: delDia.map((x) => x.min), promedio: delDia.map((x) => x.prom), maximo: delDia.map((x) => x.max) };
  const contar = (listas) => listas.reduce((a, l) => a + l.filter((v) => v !== null).length, 0);

  const cargas = new Map();
  for (const L of M.resumen.lotes || []) {
    for (const t of L.tanques || []) {
      if (t.sala !== sala) continue;
      const k = t.sala + '|' + t.tanque;
      if (!cargas.has(k)) cargas.set(k, []);
      cargas.get(k).push({ lote: L.lote, cargaMetrica: t.cargaMetrica, cargaVolumetrica: t.cargaVolumetrica });
    }
  }
  const partesSala = (partes || []).filter((d) => d.sala === sala && esIso(d.fecha) && d.fecha <= M.fecha)
    .sort((a, b) => cmp(a.fecha, b.fecha));
  /* Los pesos de cada tanque: los de REFERENCIA (`pesosDeReferencia`, los de su carga, su ración y 🛢 Tanques). Auditoría
     de la tarea 12 de la ronda 6 (2026-10-25, usuario): aquí se tomaba el último peso del tanque —sus partes y lo
     tecleado en 🍤 Alimentación (punto 2, 2026-10-04)— SIN mirar quién había dentro; en un tanque que cambió de ocupantes
     era el del lote ANTERIOR, y con el libro real 2 tanques salían con otro peso que en 🛢 Tanques. Lo de Alimentación
     sigue contando: `alimPesosDeReferencia` lo lee con `pesosDeAlimentacion`. */
  const pesosRef = pesosDeReferencia(M);
  const vacioPeso = { valor: '', fuente: '', fecha: '' };
  const mapa = mapaDePlanta(M.libro, F).salas.find((s) => s.sala === sala) || { tanques: [] };
  const R = (M.resumen.salas || []).find((x) => x.sala === sala) || null;
  /* 3 · los días de TODO el registro con alguna lectura de cada variable, en orden: `ambienteDelDia` dice el último cuando
     el día elegido no tiene ninguna. */
  const conLectura = (cols) => [...porDia.keys()].filter((f) => esIso(f) && cols.some((c) => valorDelDia(f, c) !== null)).sort(cmp);
  return {
    sala,
    calor: { horas: RESUMEN_TEMPS.map(horaDe), filas: filasCalor, umbral: umbralVigente('temperatura'), lecturas: contar(filasCalor.map((x) => x.valores)),
      diasConLectura: conLectura(RESUMEN_TEMPS) },
    oxigeno: { fechas: asc, series, ...resumenDia, umbral: umbralVigente('oxigeno'), lecturas: contar(series.map((x) => x.valores)),
      diasConLectura: conLectura(RESUMEN_OXIGENOS) },
    densidad: umbralVigente('densidad'),
    tanques: mapa.tanques.map((c) => {
      const ultimo = partesSala.filter((x) => x.tanque === c.tanque).pop() || null;
      const cs = cargas.get(sala + '|' + c.tanque) || [];
      return {
        ...c,
        cargas: cs,
        cargaMetricaEstado: evaluarLecturas('cargaMetrica', cs.map((x) => x.cargaMetrica)),
        cargaVolumetricaEstado: evaluarLecturas('cargaVolumetrica', cs.map((x) => x.cargaVolumetrica)),
        peso: { machos: ((pesosRef[ubicKey(sala, c.tanque)] || {}).machos) || vacioPeso,
          hembras: ((pesosRef[ubicKey(sala, c.tanque)] || {}).hembras) || vacioPeso },
        // 3 (2026-10-01, usuario) · `hora`: la del último parte de ese día ('' si ninguno la trae).
        obs: ultimo ? { fecha: ultimo.fecha, hora: txt(ultimo.ultimaHora), sanitarias: ultimo.obsSanitarias, operativas: ultimo.obsOperativas }
          : { fecha: '', hora: '', sanitarias: [], operativas: [] },
      };
    }),
    tratamientos: R ? R.tratamientos : [],
  };
}

/** Los minutos del día de una hora «H:MM» o «HH:MM» (el «0:00» de la temperatura y el «00:00» del oxígeno son la misma). */
const minutosDe = (h) => { const [a, b] = String(h).split(':').map(Number); return a * 60 + (b || 0); };
/**
 * 3 (2026-09-29, usuario) · el ambiente de UN día en el detalle de una sala («que siempre muestren la información del día»):
 * sus 12 tomas de temperatura con su estado, las de entrada y ambiente (sin estado), y sus lecturas de oxígeno (hasta 12), sobre el MISMO eje de horas —el de la
 * temperatura, 2:00 … 0:00; el oxígeno, hasta el 21-12-2026, sólo en 6:00, 12:00, 18:00 y 0:00—. Un día fuera del período del detalle, vacío.
 * `ultimaTemp` / `ultimaOx`: el último día ANTERIOR con alguna lectura de cada una (en todo el registro de la sala), para
 * decirlo cuando éste no tiene ninguna.
 * @param {object} d      lo de `detalleDeSala`
 * @param {string} fecha  AAAA-MM-DD
 */
/** El mínimo, el promedio (a 2 decimales) y el máximo de las lecturas de un día; null sin ninguna (los null no cuentan). */
export function minPromMax(valores) {
  const v = (valores || []).filter((x) => x !== null && x !== undefined && Number.isFinite(x));
  if (!v.length) return { min: null, prom: null, max: null };
  return { min: Math.min(...v), prom: Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100, max: Math.max(...v) };
}

export function ambienteDelDia(d, fecha) {
  const horas = d.calor.horas;
  const fila = d.calor.filas.find((f) => f.fecha === fecha);
  const i = d.oxigeno.fechas.indexOf(fecha);
  const ox = horas.map(() => null);
  for (const s of d.oxigeno.series) {
    const k = horas.findIndex((h) => minutosDe(h) === minutosDe(s.hora));
    if (k >= 0 && i >= 0) ox[k] = s.valores[i];
  }
  const anterior = (dias) => (dias || []).filter((f) => f < fecha).pop() || '';
  return {
    fecha, horas, ox,
    temp: fila ? fila.valores : horas.map(() => null),
    estados: fila ? fila.estados : horas.map(() => ''),
    entrada: fila ? fila.entrada : horas.map(() => null),
    ambiente: fila ? fila.ambiente : horas.map(() => null),
    ultimaTemp: anterior(d.calor.diasConLectura),
    ultimaOx: anterior(d.oxigeno.diasConLectura),
  };
}
