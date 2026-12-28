/* ============================================================
   SHELL — cabecera, menú lateral (drawer), conexión y filtro de fecha
   ============================================================ */
import { store, on, EV } from '../core/store.js';
import { refrescoManual } from '../core/refresh.js';
import { changeView, setContainer, renderCurrentView, viewUsesDateBar, viewRepaintsOnData } from './router.js';
import { destroyAllCharts } from '../core/charts.js';
import { fmtShort, parseAnyDate } from '../core/dates.js';
import { getField, F } from '../core/fields.js';
import { toast } from './toast.js';
import { rolDeEnlace, rolRecordado, recordarRol, olvidarRol, direccionSinRol } from './accesoRol.js';
import { REFRESH_INTERVAL_S } from '../config.js';
// Logo corporativo (pantalla de entrada). Vite lo resuelve a un asset con hash.
import logoUrl from '../assets/logo.png';

let els = {};

/** Punto 3 (pauta del 12-11, usuario: «Avisar hasta que llegue completo») · el aviso de una carga INCOMPLETA del libro
 *  (connectSheets manda `incompleta.faltan`: los nombres de las hojas que no llegaron, o null si no se sabe cuáles). Las
 *  nombra (hasta 6) y dice que se reintenta solo: la píldora lo sigue diciendo en cada refresco hasta que lleguen. */
export function textoCargaIncompleta(faltan) {
  const cuando = `El MCP lo reintenta solo cada ${Math.round(REFRESH_INTERVAL_S / 60)} minutos; también puedes pulsar el indicador de conexión.`;
  if (!Array.isArray(faltan) || !faltan.length) {
    return `El libro llegó incompleto (no se pudo saber qué hojas faltan). Algunas vistas pueden salir vacías o sin lo último. ${cuando}`;
  }
  const n = faltan.length;
  const nombres = faltan.slice(0, 6).join(', ') + (n > 6 ? ` y ${n - 6} más` : '');
  return `El libro llegó incompleto: ${n === 1 ? 'faltó 1 hoja' : `faltaron ${n} hojas`} (${nombres}). Las vistas que la${n === 1 ? '' : 's'} usan pueden salir vacías o sin lo último. ${cuando}`;
}

// Clave de tema en localStorage. Namespace del proyecto; NO es una clave de contrato
// de Registros (esas persisten datos de fichas), sólo preferencia visual.
const THEME_KEY = 'larv4_theme';

// Aplica el tema (claro/oscuro) al documento y sincroniza el icono del botón.
function applyTheme(dark) {
  if (dark) document.documentElement.setAttribute('data-theme', 'dark');
  else document.documentElement.removeAttribute('data-theme');
  if (els.dark) els.dark.textContent = dark ? '☀️' : '🌙';
}

export function mountShell(appEl) {
  appEl.innerHTML = `
    <div class="app">
      <button class="nav-toggle" id="navToggle" title="Menú de vistas" aria-label="Abrir menú de vistas">☰</button>
      <aside class="side-drawer" id="sideDrawer" aria-label="Vistas del sistema">
        <div class="drawer-head"><span class="logo"><img class="logo-img" src="${logoUrl}" alt="" /></span><span>Vistas del sistema</span>
          <button class="drawer-x" id="drawerClose" aria-label="Cerrar menú">✕</button>
        </div>
        <nav class="drawer-nav" id="drawerNav"></nav>
        <div class="drawer-foot">
          <div class="drawer-role" id="drawerRole"></div>
          <button class="drawer-logout" id="changeRole">↩ Cambiar rol</button>
        </div>
      </aside>
      <div class="drawer-backdrop" id="drawerBackdrop"></div>
      <div class="entry-screen" id="entryScreen">
        <div class="entry-card">
          <div class="entry-logo"><img class="entry-logo-img" src="${logoUrl}" alt="Logo Omarsa" /></div>
          <h1 class="entry-title">Sistema de Monitoreo y Control Productivo Omarsa Mar Bravo</h1>
          <div class="entry-sub">Parámetros &nbsp;•&nbsp; Registros &nbsp;•&nbsp; Producción</div>
          <div class="entry-roles" id="entryRoles"></div>
        </div>
      </div>
      <header class="app-header">
        <div class="app-brand"><span class="logo"><img class="logo-img" src="${logoUrl}" alt="" /></span><span>Sistema MCP</span></div>
        <div class="grow"></div>
        <div id="dateBar" class="row gap-2 wrap"></div>
        <button class="conn-pill" id="connPill" title="Reconectar"><span class="dot"></span><span id="connLabel">Iniciando…</span></button>
        <button class="icon-btn" id="refreshBtn" title="Refrescar ahora">⟳</button>
        <button class="icon-btn" id="darkBtn" title="Cambiar tema (claro/oscuro)" aria-label="Cambiar tema claro u oscuro">🌙</button>
      </header>
      <main class="app-main"><div id="dashboardContent"></div></main>
      <div class="loader" id="loader">
        <div class="loader-box">
          <div class="spinner"></div>
          <p class="loader-msg" id="loaderMsg">Preparando el sistema…</p>
        </div>
      </div>
    </div>`;

  els = {
    app: appEl.querySelector('.app'),
    drawer: appEl.querySelector('#sideDrawer'),
    drawerNav: appEl.querySelector('#drawerNav'),
    drawerRole: appEl.querySelector('#drawerRole'),
    backdrop: appEl.querySelector('#drawerBackdrop'),
    entry: appEl.querySelector('#entryScreen'),
    entryRoles: appEl.querySelector('#entryRoles'),
    pill: appEl.querySelector('#connPill'),
    label: appEl.querySelector('#connLabel'),
    content: appEl.querySelector('#dashboardContent'),
    loader: appEl.querySelector('#loader'),
    loaderMsg: appEl.querySelector('#loaderMsg'),
    dateBar: appEl.querySelector('#dateBar'),
    dark: appEl.querySelector('#darkBtn'),
  };

  setContainer(els.content);
  renderEntryRoles();
  renderDrawer();
  bindEvents(appEl);
  // Tema persistido (localStorage): se aplica ANTES del primer render para que los
  // gráficos se instancien ya con la paleta correcta (evita un re-render al cargar).
  try { applyTheme(localStorage.getItem(THEME_KEY) === 'dark'); } catch (_) { /* storage no disponible */ }
  showEntry(); // pantalla de ingreso por rol antes de usar el sistema

  on(EV.CONN, ({ state, label, warn, incompleta }) => {
    setConnStatus(state, label);
    // Carga degradada (solo 1 hoja): avisa explícitamente en lugar de dejar todas
    // las vistas vacías en silencio. Ver `warn` en connectSheets (core/sheets.js).
    if (warn) {
      toast('Solo se cargó 1 hoja del documento. La descarga completa (todas las hojas) probablemente falló: reintenta con el indicador de conexión o publica el Sheet en la web (Archivo → Compartir → Publicar). Mientras tanto, la mayoría de vistas quedarán sin datos.', 'err', 9000);
    } else if (incompleta) {
      // Punto 3: más de 1 hoja, pero no todas (primera carga o ⟳): se nombran las que faltan
      toast(textoCargaIncompleta(incompleta.faltan), 'warn', 9000);
    }
  });
  on(EV.VIEW, renderDrawer);
  // Al cambiar de vista, la barra de fecha se muestra SÓLO si la vista la usa (D12, 2026-09-13):
  // la declara al registrarse con `usaBarraFecha`. Antes se mostraba siempre, y en seis vistas
  // se veía sin filtrar nada. EV.VIEW se emite ANTES de renderizar la nueva vista, así que la
  // vista todavía puede ocultarla en sus sub-vistas (el Supervisor lo hace).
  on(EV.VIEW, (id) => setDateBarHidden(!viewUsesDateBar(id)));
  // Con datos nuevos se repinta la vista, salvo la que declare `repintaConDatos: false`
  // (Registros: repintarla se llevaba el foco y lo tecleado). Ver viewRepaintsOnData. Es la MISMA vista: el
  // desplazamiento se queda donde estaba (punto 7, 2026-10-03; antes saltaba ARRIBA).
  // A32 (2026-11-06): antes de pintar la barra, un atajo de 7 o 30 días se re-ancla a la fecha más reciente que trae.
  on(EV.DATA, () => { reanclarAtajo(); renderDateBar(); if (viewRepaintsOnData(store.currentView)) renderCurrentView({ conservarPosicion: true }); });
}

// Vistas principales del sistema. Las 12 están desarrolladas (la décima, 🏭 Planta, desde el 2026-10-04; la undécima, 🔧
// Mantenimiento, desde el 2026-10-28; la duodécima, 🔎 Calidad, desde el 2026-12-28): aquí ya no queda ninguna
// «pendiente», y ninguna entrada declara esa marca. (Dentro de una vista sí puede faltar una pantalla: la de detalle de
// Microbiología · Patología en fresco espera sus primeros análisis; ver «Pendiente» en el README.)
// ⚠ Esta línea decía «(las pendientes aún no están desarrolladas)» y llevaba tiempo siendo falsa,
// exactamente igual que el respaldo que la acompañaba —el que esquivaba las vistas marcadas como
// pendientes, retirado por código muerto y explicado abajo, en el render de las pestañas—: nadie
// declaraba nunca esa marca, así que el código y el comentario describían un sistema que ya no
// existe. Si alguna vez vuelve a haber una vista a medias, se marca Y se comprueba.
// Exportado para el test de caracterización (shell.test.js).
export const MAIN_VIEWS = [
  { id: 'supervisor',   label: 'Supervisor',         icon: '👁️' },
  { id: 'larvicultura', label: 'Larvicultura',       icon: '🦐' },
  { id: 'revisiones',   label: 'Revisiones',         icon: '🔍' },
  { id: 'registros',    label: 'Registros',          icon: '📝' },
  { id: 'maduracion',   label: 'Maduración',         icon: '🥚' },
  { id: 'algas',        label: 'Algas',              icon: '🌿' },
  { id: 'microbiologia', label: 'Microbiología',     icon: '🧫' },
  { id: 'biomolecular', label: 'Biología Molecular', icon: '🧬' },
  { id: 'visitante',    label: 'Visitante',          icon: '🚪' },
  // 🔧 Mantenimiento (2026-10-28): detrás de las de producción; el rol «Mantenimiento» aterriza en ella por su `inicio`.
  { id: 'mantenimiento', label: 'Mantenimiento',     icon: '🔧' },
  // 🔎 Calidad (2026-12-28): detrás también; nadie aterriza en ella.
  { id: 'calidad',      label: 'Calidad',            icon: '🔎' },
  // Al FINAL: el orden decide dónde aterriza cada rol, y el Administrativo debe seguir entrando al Supervisor.
  { id: 'planta',       label: 'Planta',             icon: '🏭' },
];

// Roles de ingreso y vistas a las que acceden ('*' = todas).
// Exportado para el test de caracterización (shell.test.js) que fija este contrato.
export const ROLES = {
  administrativo: { label: 'Administrativo', icon: '🗝️', allow: '*' },
  tecnico:        { label: 'Técnico',        icon: '🔧', allow: ['supervisor', 'larvicultura', 'registros'] },
  supervisor:     { label: 'Supervisor',     icon: '📋', allow: ['supervisor', 'revisiones', 'registros', 'algas', 'microbiologia', 'biomolecular', 'maduracion', 'calidad'] },
  // Chequeador (2026-12-18, decisión del usuario: «Darle acceso a Registros en la app»): además de Larvicultura, 📝 Registros,
  // donde está la ficha 🦐 Chequeador (módulo Camaronera, con su PIN); antes sólo se llegaba a ella por `index (8)`. Sigue
  // aterrizando en Larvicultura, que va antes en MAIN_VIEWS.
  chequeador:     { label: 'Chequeador',     icon: '✅', allow: ['larvicultura', 'registros'] },
  visitante:      { label: 'Visitante',      icon: '🚪', allow: ['visitante'] },
  // Gerencia (2026-10-04, decisión del usuario): la vista 🏭 Planta, el tablero de producción sobre la maqueta 3D; sin clave,
  // como los demás roles. Desde el 2026-12-28, también 🔎 Calidad (decisión del 2026-12-11); `inicio`: sigue entrando a Planta.
  gerencia:       { label: 'Gerencia',       icon: '📈', allow: ['planta', 'calidad'], inicio: 'planta' },
  // Mantenimiento (2026-10-28, decisión del usuario): su vista 🔧 y 📝 Registros, para capturar desde el MCP. `inicio`: aterriza
  // en su vista, no en la primera permitida del orden de MAIN_VIEWS (sería Registros).
  mantenimiento:  { label: 'Mantenimiento',  icon: '🛠️', allow: ['mantenimiento', 'registros'], inicio: 'mantenimiento' },
};

/* ¿El rol (por defecto, el elegido) ve esta vista? La ÚNICA regla de permisos: la usan el menú y la vista inicial
   (revisión del 08-11, usuario: una sola regla, para que no puedan discrepar). */
const roleAllows = (viewId, role = store.role) => {
  const r = ROLES[role];
  return !!r && (r.allow === '*' || r.allow.includes(viewId));
};

function renderDrawer() {
  const items = MAIN_VIEWS.filter((v) => roleAllows(v.id));
  els.drawerNav.innerHTML = items.length
    ? items.map((v) => `<button class="drawer-item ${v.id === store.currentView ? 'is-active' : ''}" data-view="${v.id}">
        <span class="di-ic">${v.icon}</span><span class="di-lb">${v.label}</span>
      </button>`).join('')
    : '<div class="empty-state" style="padding:24px">Elige un rol para comenzar.</div>';
  if (els.drawerRole) els.drawerRole.textContent = store.role ? `Rol: ${ROLES[store.role].label}` : '';
}

function renderEntryRoles() {
  els.entryRoles.innerHTML = Object.entries(ROLES).map(([k, r]) =>
    `<button class="entry-role" data-role="${k}"><span class="er-ic">${r.icon}</span><span class="er-lb">${r.label}</span></button>`).join('');
}

/**
 * La vista inicial de un rol: la que declara en `inicio` (Mantenimiento, 2026-10-28), si la permite y existe, o, si no, la
 * primera permitida en el orden de MAIN_VIEWS; null si no tiene ninguna. Todas las vistas listadas están desarrolladas y
 * registradas en main.js, así que no hay que esquivar placeholders. (Existía aquí un respaldo para vistas marcadas como
 * pendientes; ninguna entrada de MAIN_VIEWS lo declaraba nunca, así que era código inalcanzable. Si algún día se añade
 * una vista a medias, el respaldo vuelve aquí.)
 * B10 (2026-11-08, usuario) · exportada para que su prueba ejerza ESTA regla: antes llevaba una copia, que ya no
 * coincidía (seguía esquivando las pendientes).
 */
export function vistaInicialDeRol(key) {
  const r = ROLES[key];
  if (!r) return null;
  const permite = (id) => roleAllows(id, key);
  const v = (r.inicio && permite(r.inicio) && MAIN_VIEWS.find((x) => x.id === r.inicio)) || MAIN_VIEWS.find((x) => permite(x.id));
  return v ? v.id : null;
}

function selectRole(key) {
  if (!ROLES[key]) return;
  store.role = key;
  const def = vistaInicialDeRol(key);
  renderDrawer();
  hideEntry();
  if (def) changeView(def);
  else { destroyAllCharts(); els.content.innerHTML = '<div class="empty-state" style="padding:64px 20px">🔒 Tu rol aún no tiene vistas asignadas.</div>'; }
}

// `is-entry` en .app quita la pestaña ☰ y el menú mientras se ve la entrada (app.css).
function showEntry() { els.entry.classList.remove('is-hidden'); els.app.classList.add('is-entry'); }
function hideEntry() { els.entry.classList.add('is-hidden'); els.app.classList.remove('is-entry'); }

function openDrawer() { els.drawer.classList.add('is-open'); els.backdrop.classList.add('is-open'); }
function closeDrawer() { els.drawer.classList.remove('is-open'); els.backdrop.classList.remove('is-open'); }

function setConnStatus(state, label) {
  els.pill.className = 'conn-pill is-' + state;
  els.label.textContent = label;
}

// Frases rotativas del loader: la carga inicial (descarga de Sheets) puede tardar,
// así que se muestran mensajes tranquilizadores que van cambiando para que la espera
// se sienta activa y el usuario no se impaciente.
const LOADER_MSGS = [
  'Preparando el sistema para que tu experiencia sea especializada…',
  'Sincronizando los datos de producción…',
  'Ordenando módulos, corridas y tanques…',
  'Afinando los indicadores del tablero…',
  'Casi listo — gracias por tu paciencia…',
];
let _loaderTimer = null;

/**
 * Entrada directa por enlace (2026-10-05, usuario): `…/?rol=gerencia` (el enlace del QR de acceso) elige el rol sin la
 * pantalla de roles, lo recuerda en el equipo y limpia la dirección; sin enlace, el rol recordado (también al abrir desde
 * el ícono de inicio). La llama main.js al final del arranque, con las vistas y el lector del libro ya listos. Sin enlace
 * ni rol recordado no hace nada: la pantalla de roles queda como siempre.
 */
export function aplicarRolDeArranque() {
  const enlace = rolDeEnlace(location.search);
  if (enlace) {
    recordarRol(enlace);
    try { history.replaceState(history.state, '', direccionSinRol(location.href)); } catch (_) { /* la dirección queda como vino */ }
  }
  const rol = enlace || rolRecordado();
  if (rol && ROLES[rol]) selectRole(rol);
}

export function showLoader(on) {
  els.loader.classList.toggle('is-active', !!on);
  clearInterval(_loaderTimer);
  _loaderTimer = null;
  if (!on || !els.loaderMsg) return;
  // Arranca en la primera frase y va rotando mientras el loader siga visible.
  let i = 0;
  els.loaderMsg.textContent = LOADER_MSGS[0];
  _loaderTimer = setInterval(() => {
    i = (i + 1) % LOADER_MSGS.length;
    els.loaderMsg.textContent = LOADER_MSGS[i];
  }, 2600);
}

// Oculta/muestra la barra de fecha global. La usa la Vista Ejecutiva del Supervisor,
// cuyo periodo lo define su navegador de meses (allí los presets 7/30/Todo no aplican).
// Se restablece a visible en cada cambio de vista (EV.VIEW) para no "arrastrar" el
// ocultamiento a otras vistas; el Supervisor lo re-aplica en cada render si procede.
export function setDateBarHidden(hidden) {
  if (els.dateBar) els.dateBar.classList.toggle('is-datebar-hidden', !!hidden);
}

function bindEvents(appEl) {
  appEl.querySelector('#navToggle').addEventListener('click', () => {
    els.drawer.classList.contains('is-open') ? closeDrawer() : openDrawer();
  });
  appEl.querySelector('#drawerClose').addEventListener('click', closeDrawer);
  els.backdrop.addEventListener('click', closeDrawer);
  els.drawerNav.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-view]');
    if (btn) { changeView(btn.dataset.view); closeDrawer(); }
  });
  els.entryRoles.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-role]');
    if (btn) selectRole(btn.dataset.role);
  });
  // «Cambiar rol» también olvida el rol que el equipo recordaba por el enlace de Gerencia (accesoRol.js)
  appEl.querySelector('#changeRole').addEventListener('click', () => { olvidarRol(); closeDrawer(); showEntry(); });
  // ⟳ y la píldora: refresco a mano. Nunca lanza dos descargas a la vez; durante el refresco automático, refrescoManual
  // lo atiende al terminar ese ciclo (A3, 2026-10-11, usuario: antes aquí se ignoraba en silencio).
  const manual = async () => {
    showLoader(true);
    try { await refrescoManual(); } finally { showLoader(false); }
  };
  els.pill.addEventListener('click', manual);
  appEl.querySelector('#refreshBtn').addEventListener('click', manual);
  els.dark.addEventListener('click', () => {
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    applyTheme(!dark);
    try { localStorage.setItem(THEME_KEY, dark ? 'light' : 'dark'); } catch (_) { /* storage no disponible */ }
    renderCurrentView({ conservarPosicion: true });   // la misma vista con otros colores: no salta arriba (usuario, 2026-10-03)
  });
  // Escape cierra el drawer cuando está abierto (no la pantalla de ingreso por rol,
  // que es una compuerta obligatoria sin la que el sistema no puede usarse).
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && els.drawer.classList.contains('is-open')) closeDrawer();
  });
}

/* ---- Filtro de fecha global (presets por mes/año + rango) ---- */
function renderDateBar() {
  // Sólo importa si HAY alguna fecha: `.some()` para en la primera en vez de parsear las
  // ~200 000 filas en cada carga y cada refresco.
  const hayFechas = store.globalData.some((r) => { const d = parseAnyDate(getField(r, F.fecha)); return d && !isNaN(d); });
  if (!hayFechas) { els.dateBar.innerHTML = ''; return; }

  const presets = [
    { id: 'all', label: 'Todo' },
    { id: '30', label: '30 días' },
    { id: '7', label: '7 días' },
  ];
  // Deriva qué preset está activo a partir del rango real (sin estado extra): así
  // los botones "7/30 días" SÍ se resaltan al elegirlos (antes sólo "Todo" podía
  // marcarse y los demás nunca reflejaban la selección).
  let active = 'all';
  if (store.dateFrom && store.dateTo) {
    const days = Math.round((store.dateTo - store.dateFrom) / 86400000) + 1;
    active = days === 7 ? '7' : days === 30 ? '30' : 'custom';
  } else if (store.dateFrom || store.dateTo) {
    active = 'custom';
  }
  els.dateBar.innerHTML = `<span class="chip">📅 ${dateRangeLabel()}</span>` +
    presets.map((p) => `<button class="pill-btn ${active === p.id ? 'is-active' : ''}" data-preset="${p.id}">${p.label}</button>`).join('');

  els.dateBar.querySelectorAll('[data-preset]').forEach((b) =>
    b.addEventListener('click', () => applyPreset(b.dataset.preset)));
}

// Etiqueta del rango de fecha activo (local; no confundir con rangeLabel de core/dates.js).
function dateRangeLabel() {
  if (!store.dateFrom && !store.dateTo) return 'Todos los datos';
  if (store.dateFrom && store.dateTo) return `${fmtShort(store.dateFrom)} – ${fmtShort(store.dateTo)}`;
  return store.dateFrom ? 'Desde ' + fmtShort(store.dateFrom) : 'Hasta ' + fmtShort(store.dateTo);
}

/* El atajo elegido ('7' o '30'; null = «Todo»). A32 (2026-11-06): el rango se fijaba UNA vez, al pulsar, y con un día
   nuevo de datos (el refresco) «7 días» seguía siendo la semana de antes, sin el día nuevo, aunque el botón siguiera
   resaltado. Ahora EV.DATA lo re-ancla a la fecha más reciente (`reanclarAtajo`). */
let atajo = null;

function fijarRango() {
  if (!atajo) { store.dateFrom = null; store.dateTo = null; return; }
  const days = +atajo;
  const to = store.latestDateMs ? new Date(store.latestDateMs) : new Date();
  const from = new Date(to); from.setDate(from.getDate() - days + 1);
  store.dateFrom = from; store.dateTo = to;
}

/** Con datos nuevos: si sigue puesto un atajo y la fecha más reciente cambió, el rango la sigue. */
function reanclarAtajo() {
  if (!atajo || !store.dateFrom || !store.dateTo || !store.latestDateMs) return;
  if (store.dateTo.getTime() !== store.latestDateMs) fijarRango();
}

function applyPreset(id) {
  atajo = id === 'all' ? null : id;
  fijarRango();
  renderDateBar();
  renderCurrentView({ conservarPosicion: true });   // la misma vista con otro rango: no salta arriba (usuario, 2026-10-03)
}
