/* ============================================================
   ENTRY — arranque de la aplicación
   ============================================================ */
import './styles/tokens.css';
import './styles/base.css';
import './styles/app.css';
import './views/supervisor/supervisor.css';
import './views/larvicultura/larvicultura.css';
import './views/revisiones/revisiones.css';
import './views/biomolecular/biomolecular.css';
import './views/visitante/visitante.css';
import './views/algas/algas.css';
import './views/microbiologia/microbiologia.css';
import './views/maduracion/maduracion.css';


import { mountShell, aplicarRolDeArranque } from './ui/shell.js';
import { registerView, setPedirLibro } from './ui/router.js';
import { setLectorLibro } from './core/sheets.js';
import { lectorWorker } from './core/sheets.lector.js';
import { startAutoRefresh, asegurarLibro, setLibroGuardado } from './core/refresh.js';
import { cargarLibroGuardado, almacenIDB } from './core/libroGuardado.js';
import { esc } from './core/format.js';
import { vigilarVersion } from './ui/versionNueva.js';
// Las siete vistas de cada día (tarea 5, 2026-10-23) y la de 🔧 Mantenimiento (2026-10-28) se bajan AL ABRIRLAS: ver
// ui/vistaDiferida.js.
import { diferida } from './ui/vistaDiferida.js';

// Biología Molecular: carga DIFERIDA. Es de las vistas más pesadas (D3 y miles de líneas) y
// no es de uso diario; se descarga solo al abrirla, aligerando el bundle inicial.

/* D3 (sólo lo usa Biología Molecular) se carga AL ABRIRLA, no en el <head>: era un script que
   bloqueaba el primer pintado de toda la app (P3, 2026-10-01). Mismo archivo de public/vendor y
   mismo `integrity` que llevaba la etiqueta de index.html. ⚠ Si se sube de versión hay que
   RECALCULARLO (src/ui/arranque.test.js lo compara con el archivo):
     node -e "const{createHash}=require('crypto');console.log('sha384-'+createHash('sha384').update(require('fs').readFileSync(process.argv[1])).digest('base64'))" public/vendor/d3.min.js */
const D3_SRC = 'vendor/d3.min.js';
const D3_INTEGRITY = 'sha384-su5kReKyYlIFrI62mbQRKXHzFobMa7BHp1cK6julLPbnYcCW9NIZKJiTODjLPeDh';
let d3Cargando = null;
function cargarD3() {
  if (window.d3) return Promise.resolve();
  if (!d3Cargando) {
    d3Cargando = new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = new URL(D3_SRC, document.baseURI).href;
      s.integrity = D3_INTEGRITY;
      // Si no carga, se resuelve igual: la vista enseña su propio aviso («No se pudo cargar D3»)
      // y la próxima vez que se abra se vuelve a intentar.
      s.onload = () => resolve();
      s.onerror = () => { d3Cargando = null; s.remove(); resolve(); };
      document.head.appendChild(s);
    });
  }
  return d3Cargando;
}

function boot() {
  const app = document.getElementById('app');

  // Página del QR de acceso de Gerencia (2026-10-05, usuario): `…/?qr=gerencia`, sin la cabecera ni la elección de rol,
  // con su propio bloque diferido (three.js, fuera de la precarga: vite.config.js). Se abre desde el panel de Planta.
  if (new URLSearchParams(location.search).get('qr') === 'gerencia') {
    app.innerHTML = '<div class="empty-state" style="padding:64px 20px">Armando el código de acceso…</div>';
    import('./views/planta/qr/index.js')
      .then((m) => m.paginaQR(app))
      .catch((e) => {
        // como Planta, fuera de la precarga: sin señal y sin haberla abierto antes, no hay bloque que cargar
        const sinRed = navigator.onLine === false || /dynamically imported module|Importing a module script failed|Unable to preload CSS/i.test(e.message || '');
        app.innerHTML = `<div class="empty-state" style="padding:48px">${sinRed ? 'El código de acceso necesita señal la primera vez que se abre (y tras cada actualización). Conéctate y vuelve a intentarlo.' : 'No se pudo abrir el código de acceso.'}<br><small class="mono">${esc(e.message)}</small></div>`;
      });
    return;
  }

  // Vistas desarrolladas
  // `usaBarraFecha: true` = la vista LEE el rango de la barra de fecha global (store.dateFrom/
  // dateTo). Sólo esas la enseñan (D12, 2026-09-13); lo vigila src/ui/dateBarVisibility.test.js.
  // Las siete de cada día, DIFERIDAS (tarea 5, ver `diferida` arriba); Mantenimiento también, más abajo.
  registerView('supervisor', diferida({ label: 'Supervisor', icon: '👁️', usaBarraFecha: true }, () => import('./views/supervisor/index.js').then((m) => m.supervisorView)));
  registerView('larvicultura', diferida({ label: 'Larvicultura', icon: '🦐' }, () => import('./views/larvicultura/index.js').then((m) => m.larviculturaView)));
  registerView('revisiones', diferida({ label: 'Revisiones', icon: '🔍', usaBarraFecha: true }, () => import('./views/revisiones/index.js').then((m) => m.revisionesView)));

  // Maduración: la entrada elige familia (📋 Operativo, diferido · 🧬 Microchips, la vista de index.js).
  registerView('maduracion', diferida({ label: 'Maduración', icon: '🥚' }, () => import('./views/maduracion/entrada.js').then((m) => m.maduracionEntrada)));
  registerView('microbiologia', diferida({ label: 'Microbiología', icon: '🧫' }, () => import('./views/microbiologia/index.js').then((m) => m.microbiologiaView)));
  registerView('algas', diferida({ label: 'Algas', icon: '🌿' }, () => import('./views/algas/index.js').then((m) => m.algasView)));
  registerView('biomolecular', {
    label: 'Biología Molecular', icon: '🧬',
    render: (root) => {
      // Placeholder mientras resuelve el import diferido (evita el pantallazo en
      // blanco entre que el router vacía el contenedor y el chunk carga/parsea).
      root.innerHTML = '<div class="empty-state" style="padding:64px 20px"><div style="font-size:40px">🧬</div><p class="muted">Cargando Biología Molecular…</p></div>';
      // Devuelve la promesa: al repintar con datos nuevos, el router sostiene el alto hasta que llega (punto 7).
      return cargarD3()
        .then(() => import('./views/biomolecular/index.js'))
        .then((m) => m.biomolecularView(root))
        .catch((e) => { root.innerHTML = `<div class="empty-state" style="padding:48px">Error al cargar Biología Molecular.<br><small class="mono">${esc(e.message)}</small></div>`; });
    },
  });
  registerView('visitante', diferida({ label: 'Visitante', icon: '🚪' }, () => import('./views/visitante/index.js').then((m) => m.visitanteView)));
  // 🔧 Mantenimiento (2026-10-28, usuario): la vista de los blowers; la ve el rol «Mantenimiento» (y Administrativo).
  registerView('mantenimiento', diferida({ label: 'Mantenimiento', icon: '🔧' }, () => import('./views/mantenimiento/index.js').then((m) => m.mantenimientoView)));

  // 🔎 Calidad (2026-12-28, usuario): hoy, los equipos del As. Técnico; la ven Supervisor, Gerencia y Administrativo.
  registerView('calidad', diferida({ label: 'Calidad', icon: '🔎' }, () => import('./views/calidad/index.js').then((m) => m.calidadView)));

  // Registros (captura) — carga DIFERIDA: la migración de Fichas es pesada y solo
  // se descarga cuando el usuario entra a la vista. `repintaConDatos: false`: un refresco
  // NO la repinta (se llevaba el foco y lo que se estaba tecleando; ver router.js).
  // `necesitaLibro: false`: abrirla no descarga el libro de Google (P3): lee lo suyo por el GAS.
  registerView('registros', {
    label: 'Registros', icon: '📝', repintaConDatos: false, necesitaLibro: false,
    render: (root) => {
      root.innerHTML = '<div class="empty-state" style="padding:64px 20px"><div style="font-size:40px">📝</div><p class="muted">Cargando Registros…</p></div>';
      import('./views/registros/index.js')
        .then((m) => m.registrosView(root))
        .catch((e) => { root.innerHTML = `<div class="empty-state" style="padding:48px">Error al cargar Registros.<br><small class="mono">${esc(e.message)}</small></div>`; });
    },
  });

  // Planta (🏭, rol Gerencia) — carga DIFERIDA: trae three.js (la maqueta 3D del laboratorio) y sólo la
  // abre gerencia, así que el resto de la app no lo descarga. `necesitaLibro: false`: la maqueta sale al
  // instante, sin el aviso de carga del router, y la propia vista pide el libro (asegurarLibro) y pinta los
  // estados al llegar. `repintaConDatos: false`: un refresco reconstruiría la escena 3D entera y perdería la
  // cámara; la vista se pone al día ella misma con EV.DATA, repintando sólo los colores (tanda 2, 2026-10-04;
  // src/ui/repintaConDatos.test.js, src/ui/arranque.test.js).
  registerView('planta', {
    label: 'Planta', icon: '🏭', repintaConDatos: false, necesitaLibro: false,
    render: (root) => {
      root.innerHTML = '<div class="empty-state" style="padding:64px 20px"><div style="font-size:40px">🏭</div><p class="muted">Cargando la maqueta del laboratorio…</p></div>';
      return import('./views/planta/index.js')
        .then((m) => m.plantaView(root))
        // Planta no va en la precarga (vite.config.js): sin señal y sin haberla abierto antes, no hay bloque que cargar.
        .catch((e) => {
          const sinRed = navigator.onLine === false || /dynamically imported module|Importing a module script failed|Unable to preload CSS/i.test(e.message || '');
          root.innerHTML = `<div class="empty-state" style="padding:48px">${sinRed ? 'La vista Planta necesita señal la primera vez que se abre (y tras cada actualización). Conéctate y vuelve a intentarlo.' : 'Error al cargar la vista Planta.'}<br><small class="mono">${esc(e.message)}</small></div>`;
        });
    },
  });

  mountShell(app);

  // El libro se lee en un Web Worker (P1, 2026-10-01): la pantalla no se congela al leerlo.
  // Sin Worker, o si no arranca, se lee aquí como siempre (core/sheets.lector.js).
  setLectorLibro(lectorWorker);

  // Conexión inicial SIN ESPERA (P3, 2026-10-01). Antes se esperaba aquí al libro con el
  // loader tapándolo todo —también la elección de rol— durante 25–35 s. Ahora la entrada
  // responde al instante y el libro se pide cuando se enseña la PRIMERA vista que lo necesita
  // (todas salvo Registros): el router pinta su aviso de carga y llama a asegurarLibro, que no
  // lanza otra descarga si ya hay una o ya está cargado.
  setPedirLibro(asegurarLibro);

  // P4 (2026-10-01): si el equipo guarda un libro de menos de 7 días, la primera vista que lo
  // necesita lo enseña AL INSTANTE —también sin señal— y se revalida por detrás. Lo escribe el
  // Worker de lectura (core/libroGuardado.js). Sin IndexedDB, como antes: se descarga.
  setLibroGuardado(() => (typeof indexedDB === 'undefined' ? Promise.resolve(null) : cargarLibroGuardado(almacenIDB())));

  // Auto-refresco SIEMPRE activo. Mientras no hay libro, el loop queda en espera (tick()
  // sale temprano mientras !store.connected) y se reanuda solo en cuanto una conexión
  // marque store.connected = true. Antes vivía dentro de `if (ok)`, así que un fallo
  // inicial lo deshabilitaba TODA la sesión aunque el usuario reconectara con el botón.
  // La huella inicial (y la de cada reconexión manual) la cachea commit() en
  // sheets.js; el loop la lee de ahí — única fuente de verdad.
  startAutoRefresh();

  // Entrada directa por el enlace de Gerencia (`?rol=gerencia`, el del QR) o por el rol que el equipo recuerda
  // (2026-10-05, usuario). Al final: las vistas, el lector y el pedido del libro ya están listos.
  aplicarRolDeArranque();
}

/* ── Service worker (T4b, 2026-08-25) ────────────────────────
   Da a la app arranque SIN CONEXIÓN, que es su caso real: los chequeadores trabajan
   de noche y en carretera. La cola de sincronización ya guardaba lo que no se podía
   enviar, pero si la app no cargaba no había nada que encolar.

   ⚠ SÓLO en producción. En desarrollo, un service worker cacheando delante del
   servidor de Vite hace que los cambios «no se vean» y se persigan fantasmas.

   ⚠ Se registra DESPUÉS de arrancar y sin `await`: su instalación descarga varios
   megas (engine.js, xlsx, d3) y bloquear el arranque con eso dejaría la primera
   visita mirando una pantalla vacía. Si falla, la app funciona igual — se pierde el
   modo sin conexión, no la app. Por eso el fallo se traga en silencio: no hay nada
   que el usuario pueda hacer al respecto.

   La estrategia por tipo de archivo, y por qué NO es cache-first para todo, está
   explicada en `public/sw.js`.

   B1 (2026-10-19) · y desde aquí se vigila si hay VERSIÓN NUEVA (`ui/versionNueva.js`): una pestaña o una PWA
   abierta no se enteraba nunca de un despliegue. Va aunque no haya service worker: avisar de recargar no depende de él. */
function registrarSW() {
  if (!import.meta.env.PROD) return;
  window.addEventListener('load', () => {
    let registro = null;
    vigilarVersion({ registro: () => registro });
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    // Ruta RELATIVA al documento: en GitHub Pages la app vive bajo /Proyecto-MCP/, y
    // una ruta absoluta ('/sw.js') apuntaría a la raíz del dominio y daría 404.
    navigator.serviceWorker.register('./sw.js').then((r) => { registro = r; }).catch(() => {});
  });
}

boot();
registrarSW();
