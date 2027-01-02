# CLAUDE.md — Convenciones del proyecto

Sistema de Monitoreo y Control Productivo (Larvicultura) — dashboard modular **Vite + ES modules**,
migración del monolito `sistema F.html`. Este documento es la **fuente de estándares** del repo
(la usa la skill `review` en su eje "Standards"). Respétalas al añadir código.

## Arquitectura (resumen)

- `src/config.js` — constantes (URL del Sheet, timeouts, umbrales de semáforo, orden de estadios).
- `src/core/` — **capa de datos SIN DOM**, pura y testeable: `store`, `dates`, `fields`, `format`,
  `sheets`, `sheets.worker` y `sheets.lector` (la lectura del libro en segundo plano), `csvLector` (el
  lector de CSV propio), `libroGuardado`, `marcaLibro`, `refresh`, `charts`, `prodCalendar`,
  `proyeccion` (la proyección de población que nunca sube, A24), `aguaColor`, `trovan`, `util`.
- `src/ui/` — `router` (registro/cambio de vistas), `shell` (cabecera, drawer, roles, filtro de
  fecha), `accesoRol` (la entrada directa por enlace `?rol=`), `vistaDiferida` (el registro de una
  vista que se baja al abrirla), `versionNueva` (la franja «versión nueva») y las piezas
  transversales que tocan el DOM: `modal`, `modalEscape`, `toast`.
- `src/views/<vista>/` — cada vista es un módulo con su `index.js` orquestador y su `.css` propio
  (`clima/` no es una vista: es la pastilla 🌦 que pintan otras, sin `index.js`).
  - `src/views/planta/plano.js` es la **fuente única de los edificios**: la maqueta 3D (`escena.js`) y el
    plano de 📊 Análisis sacan de él los módulos, las salas y las áreas `OTHERS` del plano ARQ-A3 V4. Los
    detalles de la maqueta (los cortes de las vías, las rejillas, los recorridos de los caminantes, los postes
    y la mesa) llevan coordenadas propias en `escena.js`; `escena.objetos.test.js` vigila que postes,
    caminantes y mesa no pisen un tanque. Cada
    edificio lleva su color en su propia fila, y la semilla aleatoria se repone después de las áreas. Así,
    añadir o partir un área no recolorea ni mueve nada más: `plano.test.js` vigila los colores y que
    ninguna área pise a otra, y `escena.semilla.test.js`, la semilla. En `escena.js`, todo lo que el
    montaje cree ANTES del `return` (recursos de la tarjeta, escuchas del documento o de la ventana) se
    apunta en `alFallar`, para liberarlo si el montaje falla.
  ⚠ **Estas tres listas se comprueban con `ls src/core src/ui src/views`, no se leen de aquí.**
  Se dice porque caducaron las tres a la vez: `core/` llegó a nombrar 7 módulos de 11, `ui/` 2
  de 5, y el `README.md` listaba 8 vistas de 9. Es la misma lección que la cifra de `engine.js`
  de abajo, aplicada a un inventario en vez de a un número.
- `public/sw.js` + `public/manifest.webmanifest` — **la app es una PWA**, y no por comodidad: la
  vista Registros captura en campo sin señal. ⚠ El service worker es el único código del
  proyecto capaz de dejar a alguien viendo una versión **antigua** durante días sin que nadie se
  entere, así que **«desplegado» no implica «los dispositivos lo ven»**. Se prueba de verdad en
  `src/sw.test.js`, que lo carga en un ámbito falso y comprueba qué hace con cada petición.
- `public/registros/engine.js` — **DEUDA TÉCNICA**: monolito heredado embebido de
  decenas de miles de líneas (`wc -l public/registros/engine.js` da la cifra del día). No seguir su
  estilo. Su plan de retirada es `docs/analisis/10-plan-engine.md` (2026-10-28, medido: estrangular,
  no reescribir, y el gemelo `index (8)` en el MISMO cambio); `04-refactor-plan.md` sólo explica de
  dónde salió la red de pruebas.
  ⚠ Aquí vivía la cifra exacta y caducaba cada pocos días, igual que la del número de
  pruebas en `.github/workflows/deploy.yml`. Se deja el orden de magnitud —que es lo
  único que informa una decisión: «esto es un monolito, no un módulo»— y el comando.

## Reglas (qué hace bueno a este código)

1. **`core/` no toca el DOM.** Lógica de datos/cálculo va en `core/` como funciones puras y
   testeables. El DOM vive en `ui/` y `views/`.

   **Excepciones vigentes** (adaptadores de infraestructura del navegador, no lógica de
   vista). Están documentadas porque la regla lisa y llana llevaba tiempo sin cumplirse, y
   una norma que todos saben que se incumple deja de guiar:
   - `core/charts.js` — envuelve Chart.js, que necesita el `<canvas>`: `getElementById`,
     `querySelectorAll('canvas')`, `devicePixelRatio`, `getComputedStyle`.
   - `core/refresh.js` — detecta interacción del usuario para pausar el auto-refresco:
     escucha eventos en `document` y consulta `.modal-open`, `document.hidden` y `activeElement`.
   - `core/sheets.js` — usa `fetch`, `window.XLSX` (SheetJS servido desde `public/vendor/` con su `integrity`, no por CDN) y `localStorage` (caché de gids).
   - `core/sheets.lector.js` — crea el Worker (`new Worker`) y busca en `document` el `<script>`
     de SheetJS para pasarle su dirección.
   - `core/sheets.worker.js` — corre DENTRO del Worker: carga SheetJS con `importScripts` y guarda
     el libro leído en IndexedDB. Allí no hay `localStorage`: la lista de pestañas se la pasa la página.
   - `core/libroGuardado.js` — el libro guardado en IndexedDB (`almacenIDB`, inyectable).
   - `core/marcaLibro.js` — pregunta por red (`fetch`, inyectable) si el libro cambió.

   **Criterio para lo nuevo:** un módulo de `core/` solo puede tocar el navegador si es de
   esa misma naturaleza —un adaptador de una capacidad del entorno— y debe degradar sin
   romper cuando no hay DOM (los tests corren en Node sin él). Todo lo que sea leer, calcular
   o transformar datos sigue siendo puro y testeable sin navegador.
2. **Sin estado global colgado de `window`.** El estado compartido va en `core/store.js`; la
   comunicación entre módulos usa el bus de eventos (`on`/`emit`/`EV`).

   **Excepción vigente, y sólo una** (documentada por el mismo motivo que las de la regla 1:
   una norma que todos saben que se incumple deja de guiar):
   - `window.__rgLib` en `src/views/registros/index.js` — **no es estado, es el PUENTE** por el
     que el monolito `engine.js` alcanza los módulos ES nativos que renderizan las 7 fichas
     estándar. `engine.js` no es un módulo ES y no puede importarlos; `window` es el único
     canal que tienen en común. Se asigna una vez, es de sólo lectura para el monolito, y su
     retirada va atada a la del propio `engine.js`.
   ⚠ **No es decorativa: la vigila una herramienta.** `verificar-3copias-v3.mjs` (utillaje) compara
   el motor con `index (8)` función a función, y las que delegan a través de este puente las compara
   traduciendo la llamada a su contraparte en línea; sólo las de una lista cerrada (las fichas y
   utilidades de `src/core`) se comparan por nombre. Y esas, desde el 2026-10-24, por su COMPORTAMIENTO:
   `paridad-fichas-std.mjs` (utillaje) arranca los dos motores y compara lo que se ve y lo que se guarda;
   corre en `verificar-todo` y en el pre-push. Romperlo deja las fichas sin render, no da
   error de compilación y la suite no lo ve.
   - El sentido contrario, también por eso: los módulos de `registros/fichas/` reciben las funciones del motor en un parámetro
     `engine = globalThis`. Sólo LEEN funciones (y en las pruebas se les pasa otro objeto); no guardan estado.

   **Criterio para lo nuevo:** que un módulo ES exponga algo en `window` sólo se acepta para
   hablar con código que **no puede importar** (hoy, únicamente el monolito heredado). Todo lo
   demás usa `store` y el bus.
3. **Navegación por delegación de eventos.** Nada de `onclick="fn()"` inline en strings de HTML.
   Usa `addEventListener` con `data-*` y `closest()`. (El `engine.js` heredado viola esto, y también su marcado,
   `src/views/registros/shell.html`; es deuda.)
4. **Escapa SIEMPRE el contenido dinámico en `innerHTML`** con `esc()` de `core/format.js`,
   incluidos los mensajes de error (`esc(e.message)`).
5. **Chart.js gestionado.** Crea gráficos con `makeChart()` y destrúyelos con `destroyAllCharts()`
   al cambiar de vista. Nunca instancies `new Chart` suelto.
6. **Acceso tolerante a columnas del Sheet** vía `getField(row, F.x)` / `parseNum(...)`. No leas
   `row['Columna']` directo: las cabeceras varían en mayúsculas/tildes.

   **Excepción vigente** (unas 240 lecturas el 2026-11-09, y crecen con el tablero; a propósito: la razón está en `maduracion/operativo.fuentes.js`): las hojas cuya
   cabecera escribe el propio sistema y se vigila, con su esquema o su script, se leen por su nombre EXACTO. Son el tablero y los
   motores de Maduración (`maduracion/operativo.*`, `maduracion/data.js`, `registros/lib/{mad-libro,mad-resumen,reproductivo.data}.js`) y las de
   «Clima» (`clima/clima.data.js`). Tolerar variantes ahí haría que el tablero y el Saldo pudieran leer columnas distintas del mismo dato.

   **Y una más, al revés** (2026-12-21, decisión del usuario: documentarla, no migrarla): `biomolecular/index.js` no usa
   `getField` porque ya es tolerante a su manera: `normalizeRows` pasa cada cabecera por `COL_ALIASES` (sin espacios ni
   mayúsculas, con o sin tilde) y la vista lee después los nombres canónicos. Migrarla sería reescribir la lectura de la hoja
   BIOMOL (miles de filas, la qPCR por patógeno ya en uso) sin ganar tolerancia. Lo nuevo de esa vista entra por `COL_ALIASES`.
7. **Fechas** siempre por `parseAnyDate()` (soporta serial Excel, dd/mm/yyyy, ISO). No uses
   `new Date(str)` directo.

   **Excepción vigente:** la regla es para lo que viene del Sheet. Una ISO que ya es del propio código o de un
   `<input type="date">` (`new Date(iso + 'T00:00:00')`, `new Date(a, m, d)`) sí puede construirse así. Y el tablero de Maduración
   convierte con `fechaIso`, a propósito: `parseAnyDate` haría fechas de lo que no es una celda de fecha (`operativo.fuentes.js`).
8. **Cada módulo abre con una cabecera** de comentario que explica su propósito (y su origen en
   el monolito si aplica). Las pruebas, cuando hay algo que explicar: no se les exige.
9. **Lo asíncrono fija su contexto ANTES del primer `await`** (2027-01-01). El usuario sigue tocando la pantalla mientras se envía: un
   flujo que después del `await` vuelve a leer el módulo, la pestaña o la ficha «de ahora» (`curMod`, `curTab`, un global que otro flujo
   estrena) puede escribir en la hoja de OTRO módulo o dar por enviado lo que no salió. Se copia a una constante al empezar
   (`const _mod = curMod`, como `syncOneFicha` y `recalcSurvivalForCorrida`), y su prueba cambia de módulo con el envío a medias.

## Skills vendorizadas

`.claude/skills/` trae las skills de `mattpocock/skills` que sirvieron de metodología para los
análisis de `docs/analisis/`; su procedencia y hash están en `skills-lock.json`.

⚠ **Hubo una SEGUNDA copia, `.agents/skills/`, byte a byte idéntica**, y las dos estaban
versionadas: 110 archivos (55 por copia, 29 skills) en un repo público, sin tocar desde julio y sin ningún
`settings.json` que cableara su hook. Se retiró la de `.agents/` el 2026-09-16. **No se re-crea el
espejo**: si alguna herramienta necesitara leerlas desde otra ruta, se resuelve con un enlace o
con su configuración, no duplicando el árbol —dos copias divergen en silencio, que es justo lo
que este repo ya vigila a mano en los tres sitios donde no le queda más remedio—.

## Tests

- **Vitest.** `npm test` (run único) o `npm run test:watch`.
- Tests co-localizados como `*.test.js` junto al módulo.
- Prioridad: `core/` (es puro y de alto valor). Prueba **comportamiento externo**, no detalles
  de implementación. Los tests de `core/*.test.js` son **caracterización**: fijan el comportamiento
  actual, incluidos quirks documentados (ver comentarios que citan D1–D6 de `docs/analisis`).
- **Cifras INVENTADAS, nunca las del libro** (regla del usuario, 2026-09-18): el repo es PÚBLICO y
  lo que se publica de un commit es su árbol Y su mensaje, así que tampoco van en comentarios ni en
  mensajes. El pre-push local lo comprueba (`verificar-sin-reales.mjs`, en el utillaje).
- La CI corre con **Node 24** (`deploy.yml`) en un runner en **UTC**: la receta para reproducirla
  está en el README («La CI corre las pruebas con Node 24»).
- **happy-dom no es el navegador.** Lo que dependa de cómo arranca un formulario de verdad —el valor por defecto de un
  `<select>`, qué hace `selTab` al cambiar de pestaña, el orden en que se pinta— se mira en Chrome (una sonda sobre
  `index (8)` con Google simulado) antes de convertirlo en regla. El 2026-11-09 una regla de Algas suponía que el Área
  traía un valor por defecto; en Chrome arranca vacía, y la prueba, en happy-dom, no lo podía ver.
- **Una prueba que depende de la HORA fija el reloj**, no sólo la fecha: las grillas de Maduración cambian de día a las 02:00
  (`_madGridDiaDeLaApp`), y una suite que cruzó esa hora a mitad de prueba sembró en un día y buscó en otro (2026-12-18).
  Las de las grillas llevan `relojAMediodia()` en el `beforeEach` (`vi.useFakeTimers({ toFake: ['Date', …] })` y
  `vi.setSystemTime` a las 12:00 de hoy) y `vi.useRealTimers()` en el `afterEach`.
- **Una prueba que comprueba que algo NO pasa** («no pregunta», «no envía») comprueba también que lo demás SÍ pasó (la
  sesión se abrió, el registro llegó): si no, pasa igual cuando la función no hizo nada.

## Estilo

- ESLint plano (`eslint.config.js`): `npm run lint`, y es lo que corre la CI. Prettier (`.prettierrc.json`) es una guía para lo
  nuevo, no una obligación: casi ningún módulo lo pasa. ⚠ **No correr `npm run format` sobre el árbol:** reescribiría miles de
  líneas, mataría las anclas de los bancos de mutación y no arregla ningún fallo.
- ES modules, `const`/`let` (nunca `var`), comillas simples, sin punto y coma omitido.
- **Texto con el color de marca: `var(--c-brand-txt)`** (y `-600-txt`, `-700-txt`), no `--c-brand`
  directo, que en oscuro no se lee (2026-10-30). Lo vigila `src/styles/marcaTexto.test.js`; sus
  excepciones, contadas y con su porqué, están en la propia prueba.

## Datos / integraciones (no cambiar sin querer)

- Origen: Google Sheet. URL en `config.js`. En segundo plano (`sheets.worker.js`), primero cada hoja
  por su CSV de exportación, leído con `csvLector` y no con SheetJS (`hojasPorCsv`). Las pestañas salen
  de `/htmlview`; si no responde, de la lista que recuerda la página (`larv4_sheet_tabs`). Si no llega completo,
  el XLSX del libro entero (`fetchXlsxSheets`) y, si tampoco, el respaldo hoja a hoja
  (`respaldoPorHojas`). Sin Worker (`leerTodoAqui`, en `sheets.js`), el mismo orden: el CSV primero, y
  luego el XLSX y el respaldo.
- La vista Registros persiste en `localStorage` con claves `larv4_` y sincroniza con un Apps
  Script (GAS) desplegado. Es un **contrato externo**: no renombrar claves ni endpoints.
- `GAS/Clima.gs` es OTRO Apps Script («MCP · clima», instalado aparte, fuera de la build): escribe las
  hojas «Clima» y «Clima horas» con sus columnas (`COL_DIAS`, `COL_HORAS`), que lee `src/views/clima/`
  y por las que `detectSheetName` (`core/sheets.js`) reconoce las dos pestañas en la vía de respaldo.
  Cambiarlas es cambiar las tres puntas.
- Lo demás de fuera —Larvia (otro sistema escribe sus columnas), la predicción de INOCAR (pegada a mano) y las teselas de
  OpenStreetMap— está en el README, «Lo demás que viene de fuera (o sale fuera) del libro» (las Evidencias en Drive se
  retiraron el 2026-12-16). Las hojas de Camaronera no van por la ruta de las hojas: su camino propio (`camAccion_`) está
  en el README, «El contrato con Google Sheets», punto 6.
