/* ============================================================
   REGISTROS · esquema de la ficha «Inf. Supervisor» (antes «Mortalidad de hembras en desove y recuperación»)

   Por fecha y LOTE, dos registros en la MISMA hoja (decisión del usuario, 2026-09-15: sin hoja nueva ni re-desplegar
   el GAS), una fila por cosa:
     · MORTALIDAD (2026-09-15): en cada tipo de tanque (Desove, Recuperación), hembras que ENTRAN y que MUEREN; el %
       se calcula. Las muertas se DESCUENTAN del saldo del lote (lo hace el libro mayor, que lee esta hoja).
     · REVISIÓN DE NAUPLIOS (2026-09-15): en cada revisión (Entrada, Lavado, Lavado 2, Postlavado), Deformidad,
       Actividad, Hongos, Salinidad y Temperatura. Una fila por revisión con algún dato, con «Revisión» rellena y «Tipo
       de tanque» vacío: el libro se salta estas filas.
   Modelo PURO; el monolito lleva su copia. Hoja por «ID» con MERGE: reenviar corrige; un texto no se vacía reenviándolo
   en blanco. ⚠ El GAS busca el ID por su CABECERA (la de la hoja o, si faltara, la del envío) y sólo sin ninguna de las
   dos cae a la última columna. Fue la última hasta el 2026-10-04: detrás va «Temperatura tanque desove» (ver abajo).
   2026-09-24 (usuario, punto 6) · CÓDIGO GENÉTICO y PISCINA BROODSTOCK, «para identificar dichos individuos». El
   código entra en la LLAVE, como en Desoves —un pool es lote + código—: el mismo lote con otro código es otro registro,
   y sin código no hay fila. La piscina es dato.
   ============================================================ */

import { sanitizeStr } from '../../../core/trovan.js';
import { normLote, normCodigoGenetico, cifraMala, cifraMalaTexto, textoMal } from './ficha-maduracion-desoves.schema.js';
// La alcalinidad es por ÁREA, y las áreas son el RAS más las salas del catálogo del Ingreso.
import { MAD_SALA_OPTS, salaTag } from './ficha-maduracion-ingreso.schema.js';

export const MAD_MORT_SHEET = 'Maduración Mortalidad Desove';
export const MAD_MORT_TIPOS = ['Desove', 'Recuperación'];
const CLAVE = { Desove: 'desove', Recuperación: 'recuperacion' };
const TAG = { Desove: 'DESOVE', Recuperación: 'RECUPERACION' };

export const MAD_NAUP_REVISIONES = ['Entrada', 'Lavado', 'Lavado 2', 'Postlavado'];
const REV_CLAVE = { Entrada: 'entrada', Lavado: 'lavado', 'Lavado 2': 'lavado2', Postlavado: 'postlavado' };
const REV_TAG = { Entrada: 'ENTRADA', Lavado: 'LAVADO', 'Lavado 2': 'LAVADO2', Postlavado: 'POSTLAVADO' };
export const MAD_NAUP_DEFORMIDAD = ['Alta', 'Media', 'Baja', 'Ausente'];
export const MAD_NAUP_ACTIVIDAD = ['Alta', 'Media', 'Baja'];
export const MAD_NAUP_HONGOS = ['Ausente', 'Presente'];
/* Fototropismo y Aireación (usuario, 2026-09-15). Llevan su PROPIA lista aunque hoy coincida con
   la de Actividad: compartir el array haría que retocar una cambiara las otras dos en silencio, y
   son tres juicios distintos del laboratorio que no tienen por qué moverse juntos. */
export const MAD_NAUP_FOTOTROPISMO = ['Alta', 'Media', 'Baja'];
/* ALCALINIDAD (usuario, 2026-09-15) · por área. El RAS va primero porque no es una sala: es el
   circuito que las alimenta, y por eso esto no cabía en `Maduración Sala`.
   2026-09-16 (usuario, PE1.5) · de DÍA y de NOCHE, cada una con su campo por área. Siguen en la MISMA
   fila del área (su ID no cambia): cada turno es una columna, así que anotar la de noche horas después
   no pisa la de día — con el MERGE del GAS, una celda vacía CONSERVA lo que hubiera. */
export const MAD_ALC_AREAS = ['RAS'].concat(MAD_SALA_OPTS);
export const MAD_ALC_TURNOS = [['dia', 'día'], ['noche', 'noche']];
export const alcalinidadRowId = (fecha, area) =>
  sanitizeStr(fecha, 10) + '-ALC-' + (area === 'RAS' ? 'RAS' : salaTag(area));
export const MAD_NAUP_AIREACION = ['Alta', 'Media', 'Baja'];
/* Topes de AVISO, CONFIRMADOS por el usuario el 2026-09-15 (hasta entonces eran del asistente, y una
   cifra sin dueño se vuelve a discutir cada vez que aparece). Por encima, la cifra se guarda y se marca:
   casi siempre es un error de tecleo. Avisan y NO bloquean, al revés que la temperatura de Sala (D13):
   allí la cifra alimenta promedios, Δ y CV, y un 50 los envenena; aquí es una lectura suelta que se lee
   tal cual, y bloquear impediría anotar una medición rara pero real. */
export const MAD_NAUP_TEMP_MAX = 40;
export const MAD_NAUP_SAL_MAX = 60;

export const MAD_MORT_COLUMNS = [
  { h: 'Fecha', k: 'fecha' },
  { h: 'Lote', k: 'lote' },
  /* 2026-09-24 (punto 6) · DETRÁS DEL LOTE, como en Ingreso y Desoves (decisión del usuario). Se pudo porque la hoja
     no existía en producción (medido ese día): no hay filas que correr. La firma A4 del GAS se movió con ellas, en el
     mismo cambio: Fototropismo 11→13, Área 15→17, Alcalinidad día 16→18. */
  { h: 'Código genético', k: 'codigoGenetico' },
  { h: 'Piscina Broodstock', k: 'piscina' },
  { h: 'Tipo de tanque', k: 'tipo' },
  { h: 'Hembras que entran', k: 'entran' },
  { h: 'Hembras muertas', k: 'muertas' },
  { h: '% Mortalidad', k: 'pct' },
  { h: 'Revisión', k: 'revision' },
  { h: 'Deformidad', k: 'deformidad' },
  { h: 'Actividad', k: 'actividad' },
  { h: 'Hongos', k: 'hongos' },
  { h: 'Fototropismo', k: 'fototropismo' },
  { h: 'Aireación', k: 'aireacion' },
  { h: 'Salinidad', k: 'salinidad' },
  { h: 'Temperatura', k: 'temperatura' },
  /* Sólo las llevan las filas de alcalinidad, igual que «Revisión» sólo la llevan las de la
     revisión de nauplios y «Tipo de tanque» sólo las de mortalidad.
     ⚠ 2026-09-16 (PE1.5) · «Alcalinidad» pasa a «Alcalinidad día» y entra «Alcalinidad noche» detrás,
     ANTES de Observaciones e ID (entonces, el ID iba el último). La hoja no existía en producción (medido), así
     que no hay nada que migrar; y la firma A4 del GAS exige «Alcalinidad día» —en la 18 desde el
     2026-09-24—, para que una app anterior no pueda crearla con la cabecera vieja. */
  { h: 'Área', k: 'area' },
  { h: 'Alcalinidad día', k: 'alcalinidadDia' },
  { h: 'Alcalinidad noche', k: 'alcalinidadNoche' },
  { h: 'Observaciones', k: 'observaciones' },
  { h: 'ID', k: 'id' },
  /* 2026-10-04 (usuario) · la TEMPERATURA DEL TANQUE DE DESOVE, en una columna PROPIA (decisión del usuario) y DETRÁS
     del ID, como la «Guía de ingreso» de Ingreso: la hoja ya tiene filas y así no se migra ni se toca el GAS —su
     `ensureHeaders` la añade al final y `upsertAstRows` localiza el ID por su cabecera; la guarda de esquema sólo compara
     las columnas comunes—. Sólo la lleva la fila de mortalidad «Desove», y sola también la crea. */
  { h: 'Temperatura tanque desove', k: 'tempDesove' },
];
export const MAD_MORT_HEADERS = MAD_MORT_COLUMNS.map((c) => c.h);

const int = (v) => {
  if (v === '' || v === null || v === undefined) return '';
  const n = parseInt(v, 10);
  return Number.isFinite(n) && n >= 0 ? n : '';
};
const dec = (v) => {
  if (v === '' || v === null || v === undefined) return '';
  const n = parseFloat(v);
  return Number.isFinite(n) && n >= 0 ? n : '';
};
const crudo = (v) => (v === null || v === undefined ? '' : String(v).trim());
const norm = (s) => crudo(s).replace(/\s+/g, ' ').toLowerCase();
/** El valor de la lista con su grafía oficial, o '' si no está (o viene vacío). */
export function opcionNauplios(lista, v) {
  const n = norm(v);
  return lista.find((o) => norm(o) === n) || '';
}

/** % de mortalidad con dos decimales; vacío sin hembras que entran. */
export function pctMortalidad(entran, muertas) {
  const e = int(entran);
  const m = int(muertas);
  return e === '' || e === 0 || m === '' ? '' : Math.round((m / e) * 10000) / 100;
}

// El código genético va en la llave desde el 2026-09-24 (punto 6): sin él, dos pools del mismo lote se pisarían.
export const mortRowId = (fecha, lote, cg, tipo) =>
  sanitizeStr(fecha, 10) + '-' + normLote(lote) + '-' + normCodigoGenetico(cg) + '-' + (TAG[tipo] || 'OTRO');
export const nauplioRowId = (fecha, lote, cg, revision) =>
  sanitizeStr(fecha, 10) + '-' + normLote(lote) + '-' + normCodigoGenetico(cg) + '-NAUP-' + (REV_TAG[revision] || 'OTRA');

const CAMPOS_NAUP = [['deformidad', 'Deformidad'], ['actividad', 'Actividad'], ['hongos', 'Hongos'],
  ['fototropismo', 'Fototropismo'], ['aireacion', 'Aireación'], ['salinidad', 'Salinidad'], ['temperatura', 'Temperatura']];
const revisionDe = (x, rev) => (x.nauplios && x.nauplios[REV_CLAVE[rev]]) || {};
const revisionConDato = (r) => CAMPOS_NAUP.some(([k]) => crudo(r[k]) !== '');

/** Una fila por (lote, tipo de tanque) con alguna cifra y una por (lote, revisión de nauplios) con algún dato. */
export function buildMortRows(model) {
  const m = model || {};
  const fecha = sanitizeStr(m.fecha, 10);
  const filas = [];
  const fila = (v) => filas.push(MAD_MORT_COLUMNS.map((col) => (v[col.k] === undefined ? '' : v[col.k])));
  (m.lotes || []).forEach((c) => {
    const x = c || {};
    const lote = normLote(x.lote);
    const codigoGenetico = normCodigoGenetico(x.codigoGenetico);
    if (!lote || !codigoGenetico) return;   // sin llave completa no hay fila que escribir (como en Desoves)
    const piscina = sanitizeStr(x.piscina, 60);
    MAD_MORT_TIPOS.forEach((tipo) => {
      const t = x[CLAVE[tipo]] || {};
      const entran = int(t.entran);
      const muertas = int(t.muertas);
      const tempDesove = tipo === 'Desove' ? dec(t.temperatura) : '';   // 2026-10-04: sola también crea la fila
      if (entran === '' && muertas === '' && tempDesove === '') return;
      fila({ fecha, lote, codigoGenetico, piscina, tipo, entran, muertas, pct: pctMortalidad(entran, muertas),
        observaciones: sanitizeStr(x.observaciones, 300), id: mortRowId(fecha, lote, codigoGenetico, tipo), tempDesove });
    });
    MAD_NAUP_REVISIONES.forEach((revision) => {
      const r = revisionDe(x, revision);
      if (!revisionConDato(r)) return;
      fila({ fecha, lote, codigoGenetico, piscina, revision, deformidad: opcionNauplios(MAD_NAUP_DEFORMIDAD, r.deformidad), actividad: opcionNauplios(MAD_NAUP_ACTIVIDAD, r.actividad),
        hongos: opcionNauplios(MAD_NAUP_HONGOS, r.hongos),
        fototropismo: opcionNauplios(MAD_NAUP_FOTOTROPISMO, r.fototropismo), aireacion: opcionNauplios(MAD_NAUP_AIREACION, r.aireacion),
        salinidad: dec(r.salinidad), temperatura: dec(r.temperatura),
        // I1 (auditoría 2026-09-15): las observaciones son del LOTE y van también aquí; con sólo la revisión se perdían.
        observaciones: sanitizeStr(x.observaciones, 300), id: nauplioRowId(fecha, lote, codigoGenetico, revision) });
    });
  });
  /* Una fila por ÁREA con algún valor, de día o de noche. Va fuera del bucle de lotes porque no es de
     ningún lote: es del día. Sin valor no se escribe fila — y con el MERGE del GAS, no escribir es CONSERVAR. */
  MAD_ALC_AREAS.forEach((area) => {
    const a = (m.alcalinidad || {})[area] || {};
    const dia = dec(a.dia);
    const noche = dec(a.noche);
    if (dia === '' && noche === '') return;
    fila({ fecha, area, alcalinidadDia: dia, alcalinidadNoche: noche, id: alcalinidadRowId(fecha, area) });
  });
  return filas;
}

export function buildMortPayload(model) {
  return { sheetName: MAD_MORT_SHEET, headers: MAD_MORT_HEADERS.slice(), rows: buildMortRows(model) };
}

/** ERROR: sin fecha, lote y código repetidos, datos sin lote, lote sin código genético (2026-09-24), muertas sin las que entran, más muertas que las que entran, un valor
    fuera de su lista o una cifra que no es cifra. AVISO: muertas sin anotar, revisión a medias, T° o salinidad altas. */
export function validarMort(model) {
  const m = model || {};
  const errores = [];
  const avisos = [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(m.fecha || ''))) errores.push('La fecha no es válida.');
  const vistos = new Set();
  let filas = 0;
  (m.lotes || []).forEach((c, i) => {
    const x = c || {};
    const lote = normLote(x.lote);
    const cg = normCodigoGenetico(x.codigoGenetico);
    const conCifras = MAD_MORT_TIPOS.filter((tipo) => {
      const t = x[CLAVE[tipo]] || {};
      return int(t.entran) !== '' || int(t.muertas) !== '' || (tipo === 'Desove' && crudo(t.temperatura) !== '');
    });
    const conRevision = MAD_NAUP_REVISIONES.filter((rev) => revisionConDato(revisionDe(x, rev)));
    const mal = textoMal(x);
    if (mal.length) { errores.push(...mal); return; }
    // A16 · antes que nada: con «-3», `conCifras` diría que no hay ninguna cifra. Un negativo no es «sin cifra».
    let malas = false;
    MAD_MORT_TIPOS.forEach((tipo) => {
      const t = x[CLAVE[tipo]] || {};
      const donde = (lote || 'el registro ' + (i + 1)) + ' (tanques de ' + (tipo === 'Desove' ? 'desove' : 'recuperación') + ')';
      [['entran', 'las hembras que entran'], ['muertas', 'las muertas']].forEach(([k, que]) => {
        if (cifraMala(t[k])) { malas = true; errores.push(cifraMalaTexto(donde, que, t[k], false)); }
      });
    });
    if (malas) return;
    // 28-12 (punto 16; usuario: «Pedir el lote») · con sólo una observación se descartaba sin decirlo.
    if (!lote && !conCifras.length && !conRevision.length && sanitizeStr(x.observaciones, 200)) { errores.push('El registro ' + (i + 1) + ' trae una observación sin lote: escribe el lote o borra la observación.'); return; }
    if (!lote && !conCifras.length && !conRevision.length) return;
    if (!lote) { errores.push('Falta el lote del registro ' + (i + 1) + '.'); return; }
    if (!conCifras.length && !conRevision.length) { errores.push('El lote ' + lote + ' no trae ninguna cifra ni revisión de nauplios.'); return; }
    // 2026-09-24 (punto 6): el código es parte de la llave. Sin él no hay fila; repetido con el MISMO lote, se pisaría.
    if (!cg) { errores.push('Falta el código genético del lote ' + lote + ' (registro ' + (i + 1) + ').'); return; }
    if (vistos.has(lote + '|' + cg)) errores.push('El lote ' + lote + ' con código ' + cg + ' aparece dos veces en esta fecha: escribiría las mismas filas. Súmalos.');
    vistos.add(lote + '|' + cg);
    const quien = lote + ' · ' + cg;   // en los mensajes: el mismo lote puede traer dos códigos
    conCifras.forEach((tipo) => {
      const t = x[CLAVE[tipo]] || {};
      const e = int(t.entran);
      const mu = int(t.muertas);
      const donde = tipo === 'Desove' ? 'desove' : 'recuperación';
      if ((e === '' || e === 0) && mu !== '' && mu > 0) errores.push('En ' + quien + ' (tanques de ' + donde + ') hay muertas pero no las hembras que entran: sin ellas no hay porcentaje.');
      else if (e !== '' && mu !== '' && mu > e) errores.push('En ' + quien + ' (tanques de ' + donde + ') mueren más hembras (' + mu + ') de las que entran (' + e + ').');
      // `e !== ''`: con sólo la temperatura (2026-10-04) no hay hembras de las que avisar; antes, sin muertas, siempre había entran.
      if (mu === '' && e !== '') avisos.push('En ' + quien + ' (tanques de ' + donde + ') no se anotaron muertas: se guarda como 0 % sólo si escribes 0.');
      if (tipo === 'Desove' && crudo(t.temperatura) !== '') {
        const v = dec(t.temperatura);
        if (v === '') errores.push('En ' + quien + ' (tanques de desove) la temperatura no es una cifra válida.');
        else if (v > MAD_NAUP_TEMP_MAX) avisos.push('En ' + quien + ' (tanques de desove) la temperatura (' + v + ') pasa de ' + MAD_NAUP_TEMP_MAX + ': revisa que esté bien escrita.');
      }
      filas++;
    });
    conRevision.forEach((rev) => {
      const r = revisionDe(x, rev);
      const et = 'En ' + quien + ' (nauplios · ' + rev + ')';
      [['deformidad', 'Deformidad', MAD_NAUP_DEFORMIDAD], ['actividad', 'Actividad', MAD_NAUP_ACTIVIDAD], ['hongos', 'Hongos', MAD_NAUP_HONGOS],
        ['fototropismo', 'Fototropismo', MAD_NAUP_FOTOTROPISMO], ['aireacion', 'Aireación', MAD_NAUP_AIREACION]].forEach(([k, nombre, lista]) => {
        if (crudo(r[k]) !== '' && !opcionNauplios(lista, r[k])) errores.push(et + ' «' + crudo(r[k]) + '» no es un valor de ' + nombre + ' (' + lista.join(', ') + ').');
      });
      [['salinidad', 'la salinidad', MAD_NAUP_SAL_MAX], ['temperatura', 'la temperatura', MAD_NAUP_TEMP_MAX]].forEach(([k, nombre, max]) => {
        if (crudo(r[k]) === '') return;
        const v = dec(r[k]);
        if (v === '') errores.push(et + ' ' + nombre + ' no es una cifra válida.');
        else if (v > max) avisos.push(et + ' ' + nombre + ' (' + v + ') pasa de ' + max + ': revisa que esté bien escrita.');
      });
      const faltan = CAMPOS_NAUP.filter(([k]) => crudo(r[k]) === '').map(([, nombre]) => nombre);
      if (faltan.length) avisos.push(et + ' faltan: ' + faltan.join(', ') + '.');
      filas++;
    });
  });
  /* Se exige que sea una cifra y nada más: el usuario no dio un rango plausible, y un tope
     inventado aquí sería una cifra sin dueño de las que este proyecto ya ha tenido que retirar. */
  let alcalinidades = 0;
  MAD_ALC_AREAS.forEach((area) => {
    const a = (m.alcalinidad || {})[area] || {};
    MAD_ALC_TURNOS.forEach(([k, turno]) => {
      const crudoV = crudo(a[k]);
      if (crudoV === '') return;
      if (dec(crudoV) === '') errores.push('La alcalinidad de ' + turno + ' de ' + area + ' no es una cifra válida.');
      else alcalinidades++;
    });
  });
  /* ⚠ La alcalinidad CUENTA: es del día y no de un lote, así que un día en el que sólo se anota
     ella es un registro perfectamente válido. Sin sumarla aquí moriría en la guarda de abajo. */
  if (!filas && !alcalinidades && !errores.length) errores.push('No hay ningún registro que guardar.');
  return { errores, avisos };
}
