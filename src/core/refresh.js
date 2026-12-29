/* ============================================================
   AUTO-REFRESCO silencioso
   - Comprueba cada REFRESH_INTERVAL_S (5 min) y SÓLO con la pestaña a la vista: oculta,
     no descarga (nadie mira y gasta datos); al volver, comprueba en ese momento si ya
     tocaba.
   - Usa fingerprint para evitar re-render si no hubo cambios.
   - Con el libro leído en un Worker (P1) descarga aunque el usuario esté trabajando: no
     congela. Sin Worker (navegador sin él, o roto), no DESCARGA mientras el usuario
     interactúa o hay un overlay abierto: aunque desde la pauta 17 (2026-10-22) aquí también se lee
     primero cada hoja por su CSV, en tareas cortas, si eso no llega completo se cae al libro XLSX,
     y leerlo aquí congela la pantalla.
   - Los datos nuevos se APLICAN sólo en reposo (sin interacción reciente, sin overlay y sin
     un campo de texto con el foco). Hasta entonces quedan PENDIENTES —uno solo: el más
     nuevo sustituye al anterior— y se reintenta cada APPLY_RETRY_MS.
   - ⟳ y la píldora usan refrescoManual(): nunca dos descargas a la vez.
   - P4: la primera vez que hace falta el libro, si hay uno GUARDADO en el equipo (y no caducó),
     se enseña YA («datos de las hh:mm · actualizando…») y se revalida en el acto.
   - Consulta LIGERA (2026-10-07, punto 8): antes de bajar el libro (entonces el XLSX, ~14 MB; desde el
     2026-10-11, cada hoja por su CSV, ~1,4 MB, y el XLSX sólo si eso no llega) el ciclo pregunta la
     fecha de modificación del libro (marcaLibro.js, ~1,5 s); si es la misma que la de la última
     descarga procesada, no descarga («sin cambios»). La marca se lee ANTES de descargar y sólo
     crece, así que la recordada nunca es más nueva que lo que está en pantalla: un retraso de Drive
     cuesta, como mucho, una descarga de más, nunca un cambio perdido. Sin respuesta, se descarga.
     ⟳ y la primera carga no preguntan para SALTAR la descarga (siempre bajan); pero ⟳ y la píldora
     (2026-10-07, auditoría A2) leen la marca ANTES, esperando como mucho MARCA_MANUAL_MS, y la anotan
     si lo descargado se aplicó: sin eso, el ciclo siguiente volvía a bajar los ~14 MB sin cambios.
     A5 (2026-10-11, usuario): en los dos casos, sólo una descarga CON cambios anota la marca (ver check), y al
     APLICARSE (A32, 2026-11-06); sin cambios, el ciclo la anota a la 2.ª vez seguida con la misma marca.
   Portado de silentRefresh + _markInteracting del original; política de refresco del
   2026-09-24 (P2 del plan de carga y refresco).
   ============================================================ */
import { REFRESH_INTERVAL_S } from '../config.js';
import { store, emit, EV } from './store.js';
import {
  descargarLibro, aplicarDescarga, aplicarLibroGuardado, lecturaEnSegundoPlano, connectSheets, isDegraded,
  getLastFingerprint, hojasQueFaltan, textoDeFaltantes,
} from './sheets.js';
import { marcaDelLibro } from './marcaLibro.js';

const INTERVAL_MS = REFRESH_INTERVAL_S * 1000;
const APPLY_RETRY_MS = 2000;

let timer = null;
let applyTimer = null;
let interactingUntil = 0;
let pending = null;  // { d, ts }: descarga nueva (d = { sheets, huellas, fp }) que espera al reposo
let started = false;
// P4: mientras lo que se ve es el libro GUARDADO y aún no se ha confirmado: «de las hh:mm» / «del dd/mm hh:mm».
let datosDe = '';
// Punto 8: la marca de modificación leída ANTES de la última descarga APLICADA (null = ninguna). A32 (2026-11-06): antes
// se anotaba al quedar pendiente, y si ese pendiente no llegaba a la pantalla (⟳ lo descarta y su descarga falla), los
// ciclos siguientes decían «sin cambios» con la pantalla vieja; ahora viaja en el pendiente y se anota al aplicarlo.
let marcaVista = null;
// A32 (usuario: «A la 2.ª vez igual»): la marca de la última descarga SIN cambios. Si el ciclo siguiente trae la misma
// marca y vuelve a bajar lo mismo, la exportación ya tuvo un ciclo entero para ponerse al día: se da por vista. Antes
// (A5) no se anotaba nunca sin cambios, y tras abrir la app —la primera carga no lee la marca— se bajaba el libro cada
// 5 min hasta el primer cambio real.
let marcaSinCambios = null;
// A3 (2026-10-11, usuario): el refresco automático en curso (la promesa de check), si se pulsó ⟳ durante él y si llegó
// a bajar el libro (si no —marca sin cambios o fallo—, ⟳ descarga al terminar).
let ciclo = null;
let pedidoManual = false;
let cicloDescargo = false;

/** Marca interacción del usuario por `ms` (pausa el refresco). */
function markInteracting(ms = 12000) { interactingUntil = Date.now() + ms; }

function isBusy() {
  if (Date.now() < interactingUntil) return true;
  return !!document.querySelector('.modal-open');
}

/** ¿Hay un campo de TEXTO con el foco? Repintar se llevaría el foco y lo tecleado. Los
 *  desplegables, casillas y botones no cuentan: conservan el foco después de usarlos, y un
 *  tablero que se queda con un filtro enfocado (una pantalla de Visitante) no se
 *  actualizaría nunca; el rato en que se están usando ya lo cubre la ventana de interacción. */
const TEXT_TYPES = /^(text|search|number|email|tel|url|password|date|time|datetime-local|month|week)$/;
function hasTextFocus() {
  const el = document.activeElement;
  if (!el || el === document.body) return false;
  if (el.isContentEditable) return true;
  if (el.disabled || el.readOnly) return false;
  if (el.tagName === 'TEXTAREA') return true;
  return el.tagName === 'INPUT' && TEXT_TYPES.test(String(el.type || 'text').toLowerCase());
}

const onInteraction = () => markInteracting(12000);
let mm = null;
const onMouseMove = () => {
  if (!mm) { mm = setTimeout(() => { mm = null; }, 2000); markInteracting(10000); }
};
const INTERACTION_EVENTS = ['click', 'scroll', 'keydown', 'touchstart'];

const hora = () => new Date().toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' });
/** «de las 14:05» si es de hoy; «del 28/09 14:05» si no. */
function cuando(t) {
  const d = new Date(t);
  const hm = d.toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === new Date().toDateString()) return 'de las ' + hm;
  return `del ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${hm}`;
}
const etiqueta = (ts, extra = '') => `${store.sheetNames.length} hojas · ${ts}${extra}`;

/** Aplica el set pendiente si hay reposo —o ya, con `forzar`: lo pidió ⟳ (A3)—. Devuelve true si lo aplicó. */
function tryApply(forzar = false) {
  clearTimeout(applyTimer);
  applyTimer = null;
  if (!pending) return false;
  if (document.hidden) return false; // al volver a la pestaña lo reintenta onVisible()
  if (!forzar && (isBusy() || hasTextFocus())) {
    applyTimer = setTimeout(tryApply, APPLY_RETRY_MS);
    return false;
  }
  const { d, ts, extra = '', marca = null } = pending;
  pending = null;
  // aplicarDescarga fija la huella (y las de cada hoja) al APLICAR: el siguiente ciclo se
  // compara con lo que de verdad está en pantalla, no con un pendiente que quizá nunca llegó
  // a aplicarse. Y la marca, igual (A32).
  if (!aplicarDescarga(d)) return false;
  if (marca !== null) marcaVista = marca;   // A5: trae cambios, y ya están en pantalla: lo aplicado es al menos así de nuevo
  datosDe = '';
  emit(EV.DATA, { firstLoad: false, manual: forzar });   // A1: forzado = lo pidió ⟳ (A3)
  emit(EV.CONN, { state: 'connected', label: etiqueta(ts, extra) });
  return true;
}

async function check() {
  store.refreshing = true;
  cicloDescargo = false;
  emit(EV.CONN, { state: 'refreshing', label: datosDe ? etiqueta('datos ' + datosDe, ' · actualizando…') : 'Actualizando…' });
  try {
    // Punto 8: si Google dice que el libro no cambió desde la última descarga procesada, no se baja.
    // Un pendiente que espera al reposo se conserva (es de esa misma descarga).
    const marca = await marcaDelLibro();
    if (marca !== null && marca === marcaVista) {
      emit(EV.CONN, { state: 'connected', label: etiqueta(hora(), pending ? ' · datos nuevos en espera' : ' · sin cambios') });
      return;
    }
    // A32: lo pendiente ya es de esta misma marca: bajarlo otra vez traería lo mismo.
    if (marca !== null && pending && pending.marca === marca) {
      emit(EV.CONN, { state: 'connected', label: etiqueta(hora(), ' · datos nuevos en espera') });
      return;
    }
    const d = await descargarLibro();
    const ts = hora();
    // Un libro sin ninguna hoja con filas es una descarga FALLIDA —sin señal, el XLSX y el CSV de
    // respaldo no traen nada—: se conservan los datos y se dice, como cualquier otro fallo (antes
    // entraba como «datos nuevos en espera» y la píldora se quedaba diciéndolo; medido el 01-10).
    if (!Object.keys(d.huellas || {}).length) throw new Error('El libro llegó vacío.');
    cicloDescargo = true;   // A3: un ⟳ pulsado durante el ciclo se responde con ESTA descarga
    // Descarga degradada (menos hojas que el set bueno ya cargado): conserva los
    // datos previos y NO actualiza la huella, para reintentar el set completo en el
    // próximo ciclo. Sin esto, un refresco transitorio dejaba la UI en 1 sola hoja
    // hasta que el usuario refrescaba a mano.
    // A4 (2026-10-11, usuario): sólo si alguna hoja NO LLEGÓ (descarga incompleta); con la lista de hojas completa, la
    // que falta se vació o se borró y se aplica. Las dos cosas las dice la píldora (antes, el descarte era en silencio).
    // Punto 3 (pauta del 12-11, usuario: «Avisar hasta que llegue completo») · mientras la DESCARGA llegue incompleta, la
    // píldora lo dice en cada ciclo (textoDeFaltantes mira también sus `faltantes`), no sólo cuando trae menos que lo
    // aplicado: tras una primera carga incompleta, lo aplicado ya no tiene esas hojas y antes salía «sin cambios».
    const faltan = hojasQueFaltan(d.sheets);
    if (isDegraded(d.sheets, d.completo)) {
      emit(EV.CONN, { state: 'connected', label: etiqueta(datosDe ? 'datos ' + datosDe : ts, textoDeFaltantes(d, faltan, false)) });   // punto 16
      return;
    }
    // A5 (2026-10-11, usuario): la marca (la de ANTES de bajar) se anota si lo descargado trae cambios, al APLICARLO
    // (tryApply). Si la marca se movió pero la exportación aún no trae lo escrito (Google puede servirla atrasada),
    // anotarla a la primera haría decir «sin cambios» a los ciclos siguientes hasta la próxima escritura; por eso, sin
    // cambios, sólo a la 2.ª vez seguida con la misma marca (A32, usuario: «A la 2.ª vez igual»).
    if (d.fp === getLastFingerprint()) {
      pending = null; // lo que está en pantalla ya es lo último: un pendiente anterior sobra
      clearTimeout(applyTimer);
      applyTimer = null;
      datosDe = ''; // lo guardado ERA lo último
      if (marca !== null) {
        if (marca === marcaSinCambios) marcaVista = marca;
        else marcaSinCambios = marca;
      }
      emit(EV.CONN, { state: 'connected', label: etiqueta(ts, ' · sin cambios' + (d.completo === false ? textoDeFaltantes(d) : '')) });
    } else {
      pending = { d, ts, extra: textoDeFaltantes(d, faltan, true), marca };
      if (!tryApply(pedidoManual)) emit(EV.CONN, { state: 'connected', label: etiqueta(ts, ' · datos nuevos en espera') });
    }
  } catch (_) {
    // Conserva los datos previos y lo dice (antes la píldora se quedaba en «Actualizando…»).
    emit(EV.CONN, { state: 'connected', label: `${store.sheetNames.length} hojas · ${datosDe ? 'datos ' + datosDe + ' · ' : ''}sin actualizar (se reintenta)` });
  } finally {
    store.refreshing = false;
    pedidoManual = false;
    ciclo = null;
    schedule();
  }
}

function tick() {
  timer = null;
  if (document.hidden) return; // el bucle se para; onVisible() lo reanuda
  if (!store.connected || store.refreshing || (isBusy() && !lecturaEnSegundoPlano())) { schedule(); return; }
  ciclo = check();
}

function schedule(ms = INTERVAL_MS) {
  clearTimeout(timer);
  timer = setTimeout(tick, ms);
}

/** Al volver a la pestaña: aplica lo pendiente y, si el bucle se paró estando oculta, comprueba
 *  ya. Parado (sin temporizador ni descarga en curso) sólo puede estar porque el ciclo tocó con la
 *  pestaña oculta: ya pasó el intervalo. Si no tocó, su temporizador sigue en pie y no se adelanta. */
function onVisible() {
  if (document.hidden) return;
  tryApply();
  if (!timer && !store.refreshing) tick();
}

// A2: lo más que espera ⟳ a la marca antes de descargar (la consulta tarda ~1,5–4 s; en frío, hasta ~20 s).
const MARCA_MANUAL_MS = 4000;
/** La marca del libro, o null si no llega en `ms` (o falla): nunca retrasa más que eso. */
function marcaConTope(ms) {
  return new Promise((listo) => {
    const t = setTimeout(() => listo(null), ms);
    marcaDelLibro().then((m) => { clearTimeout(t); listo(m); }, () => { clearTimeout(t); listo(null); });
  });
}

/** Refresco pedido a mano (⟳ y la píldora): descarga y aplica YA, aunque haya un campo con
 *  el foco —lo pidió el usuario—. No arranca si ya hay una descarga en curso (devuelve
 *  null); descarta el pendiente y reprograma el siguiente ciclo automático.
 *  `conMarca` (⟳ y la píldora; la primera carga pasa false): lee la marca ANTES de descargar (ver la cabecera) y la
 *  anota sólo si lo descargado se APLICÓ —`store.globalData` cambia de referencia—; un set degradado que se descarta no. */
export async function refrescoManual({ conMarca = true } = {}) {
  if (store.refreshing) {
    // A3 (2026-10-11, usuario): ⟳ durante el refresco AUTOMÁTICO ya no se pierde en silencio (antes shell.js lo ignoraba):
    // la píldora lo dice, lo que traiga ese ciclo se aplica al terminar SIN esperar al reposo y, si el ciclo no llegó a
    // bajar el libro (marca sin cambios o fallo), se descarga entonces como cualquier ⟳. Con otra descarga a mano en
    // curso, nada (null): nunca dos a la vez.
    if (!ciclo) return null;
    pedidoManual = true;
    emit(EV.CONN, { state: 'refreshing', label: 'Actualizando… · tu ⟳ se atiende al terminar' });
    await ciclo;
    return cicloDescargo ? true : refrescoManual({ conMarca });
  }
  store.refreshing = true;
  pending = null;
  clearTimeout(applyTimer);
  applyTimer = null;
  clearTimeout(timer);
  timer = null;
  try {
    const marca = conMarca ? await marcaConTope(MARCA_MANUAL_MS) : null;
    const datosAntes = store.globalData;
    let descartada = false;
    const ok = await connectSheets({ datosDe, alDescartar: () => { descartada = true; } });
    if (ok) {
      if (!descartada) datosDe = '';   // punto 16: descartada por incompleta, se sigue viendo lo guardado
      if (marca !== null && store.globalData !== datosAntes) marcaVista = marca;
    }
    return ok;
  } finally {
    store.refreshing = false;
    if (started) schedule();
  }
}

// P4: de dónde sale el libro guardado en el equipo (main.js registra libroGuardado.js); sin él,
// la primera vez siempre se descarga.
let _guardado = null;
export function setLibroGuardado(fn) { _guardado = fn; }
let asegurando = false;

/** Primera carga del libro (P3, 2026-10-01): la pide el router cuando enseña una vista sin datos.
 *  No hace nada si ya está cargado, si hay una descarga en curso o si ya se está buscando lo
 *  guardado. P4: si hay un libro GUARDADO en el equipo y no caducó, se aplica YA y se revalida
 *  en el acto (aplica en reposo, como cualquier refresco); si no, se descarga (refrescoManual,
 *  para que ⟳ no pueda lanzar otra a la vez). */
export function asegurarLibro() {
  if (store.connected || store.refreshing || asegurando) return null;
  if (!_guardado) return refrescoManual({ conMarca: false });
  asegurando = true;
  return (async () => {
    let g = null;
    try { g = await _guardado(); } catch (_) { g = null; }
    asegurando = false;
    if (store.connected || store.refreshing) return null;
    if (g && aplicarLibroGuardado(g)) {
      datosDe = cuando(g.t);
      ciclo = check();
      return true;
    }
    return refrescoManual({ conMarca: false });
  })();
}

/** Arranca el loop. La huella inicial vive en sheets.js (la siembra commit()
 *  en la carga inicial), así que aquí no hay estado que sembrar. */
export function startAutoRefresh() {
  if (started) return;
  started = true;
  INTERACTION_EVENTS.forEach((ev) => document.addEventListener(ev, onInteraction, true));
  document.addEventListener('mousemove', onMouseMove, true);
  document.addEventListener('visibilitychange', onVisible);
  schedule();
}

/** Para el loop y suelta sus escuchas (las pruebas lo usan para empezar cada caso de cero). */
export function stopAutoRefresh() {
  started = false;
  clearTimeout(timer);
  clearTimeout(applyTimer);
  clearTimeout(mm);
  timer = applyTimer = mm = null;
  pending = null;
  interactingUntil = 0;
  datosDe = '';
  marcaVista = null;
  marcaSinCambios = null;
  asegurando = false;
  ciclo = null;
  pedidoManual = false;
  cicloDescargo = false;
  INTERACTION_EVENTS.forEach((ev) => document.removeEventListener(ev, onInteraction, true));
  document.removeEventListener('mousemove', onMouseMove, true);
  document.removeEventListener('visibilitychange', onVisible);
}
