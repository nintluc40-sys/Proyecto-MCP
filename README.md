# Sistema MCP · Dashboards de Larvicultura, Maduración y Algas

Aplicación **Vite + ES modules** que centraliza la operación de un laboratorio de
larvicultura de camarón en varias vistas/dashboards conectados **en vivo** al
Google Sheet de producción. Es la migración modular y refinada del monolito
`sistema F.html` (~17.800 líneas) a una arquitectura limpia con capa de datos
pura y testeada, sistema de diseño por tokens (tema claro/oscuro) y Chart.js
gestionado centralmente.

## Puesta en marcha

```bash
npm install        # dependencias (las de package.json)
npm run dev        # servidor de desarrollo con hot-reload  → http://localhost:5173
npm run build      # build de producción optimizado en /dist
npm run preview    # sirve el build de /dist
npm test           # Vitest (la suite entera: datos, vistas en happy-dom y el monolito de Registros)
npm run lint       # ESLint
```

> SheetJS (XLSX) y D3 se sirven desde `public/vendor/` —el mismo origen, con su `integrity`: SheetJS en
> su etiqueta de `index.html` y D3 en `src/main.js` (`cargarD3`, que lo carga al abrir Biología Molecular;
> desde el 2026-10-01)—, no desde un CDN (las versiones de npm están deprecadas/desactualizadas). El Worker de
> lectura del libro (`sheets.worker.js`) carga ese mismo archivo con `importScripts`, que no admite `integrity`: es
> del mismo origen que la página, cuya etiqueta sí lo lleva (2026-10-19). Chart.js sí
> es dependencia de npm. El gemelo `index (8)` no tiene servidor del que pedirlo: lleva SheetJS
> **incrustado**, byte a byte el de `public/vendor/` (lo vigila `verificar-xlsx-index8`).

### `npm audit` avisa de 9 (todos de desarrollo) · MEDIDO el 2026-09-21, re-medido el 2026-10-15, el 2026-10-23, el 2026-10-26, el 2026-11-02, el 2026-11-08 y el 2026-12-03

**Exposición en producción: cero** (`npm audit --omit=dev` da 0): ninguno de los paquetes señalados entra en el bundle;
`dependencies` lleva `chart.js`, `leaflet`, `three` y `qrcode-generator`, y ninguno está entre los avisos. Antes de
volver a abrir esto, esto es lo que ya se midió:

- 🆕 **2026-12-03 · de 7 a 9** (3 moderate, 3 high, 3 critical; 0 en producción), con el lockfile SIN cambios: se suman
  `ws` (high) y `cross-spawn` (critical), que npm cierra sin salto mayor, y `tinypool` pasa a critical (llega con vitest,
  que sí lo pide). Siguen `vite`, `vitest`, `vite-node`, `@vitest/mocker`, `esbuild` y `happy-dom`. No se sube nada
  (C8): se anota la medida.

- 🆕 **2026-11-08 · de 12 a 7** (3 moderate, 2 high, 2 critical; 0 en producción), con el lockfile SIN cambios: los cinco de
  eslint ya no salen (eslint 9.39.4) y quedan los seis de vite/vitest y `happy-dom`. `happy-dom` suma además dos avisos
  (GHSA-c8p4-j97h-3vg8 y GHSA-5fpq-26gf-qwcr) que npm da por arreglados en una 20 posterior, sin salto mayor; el de abajo
  (GHSA-834v-8h66-3h79) sigue pidiendo la 21. No se sube nada (decisión del usuario, C8 de la pauta del 04-11): se anota
  la medida.
- **2026-11-02 · de 7 a 12** (8 moderate, 2 high, 2 critical): a los de abajo se sumaban `eslint`, `@eslint/config-array`,
  `@eslint/eslintrc`, `@eslint-community/eslint-utils` y `minimatch`, que npm sólo cerraba con un cambio de versión mayor de
  eslint. Era la herramienta de lint, no llegaba al bundle. (El 2026-11-08 ya no salen, sin haber subido nada.)
- 🆕 **2026-10-23 · de 11 avisos a 6** con `npm audit fix` SIN `--force` (decisión del usuario): cinco subidas menores
  del lockfile —`postcss` 8.5.15 → 8.5.31, `nanoid` 3.3.12 → 3.3.20, `source-map-js` 1.2.1 → 1.2.2, `js-yaml` 4.3.0 →
  4.3.2 y `brace-expansion` 1.1.16 → 1.1.21—, sin tocar `happy-dom`, vite ni vitest. La build salió **idéntica byte a
  byte** (los 56 archivos, la misma huella). El 2026-09-21 ese mismo comando no cambiaba nada (aún no había esos
  arreglos menores).
- Seis de ellos (3 moderate, 1 high, 2 critical: `vite`, `esbuild`, `vitest`, `vite-node`, `@vitest/mocker`,
  `tinypool`) sólo se cierran con saltos MAYORES —`vite` 5 → 8 y `vitest` 2 → 5—, que es exactamente lo que la
  decisión **D-6** descartó: tres versiones mayores cada uno, con miles de pruebas y la puerta a producción encima, a
  cambio de nada en producción. Afectan al servidor de desarrollo y a la interfaz de vitest, que sólo corren en local.
- 🆕 **2026-10-26 · el SÉPTIMO, `happy-dom`** (high, GHSA-834v-8h66-3h79: el arreglo de CVE-2026-33943 quedó incompleto
  y un alias de `import` sin sanear deja que lo que se ejecuta en su DOM llegue a Node). Afecta de la 17.0.0 a la 21.0.3
  —la nuestra es la 20.10.3— y sólo lo cierra la **21.0.4**, otra versión MAYOR. Se queda (decisión del usuario, como
  D-6): `happy-dom` es sólo el entorno de las pruebas y en él no corre más contenido que el nuestro (fixtures, nunca
  HTML ajeno), y las pruebas dependen de su comportamiento MEDIDO en la 20 (el `<select>` de abajo).
- `npm update` **no es quirúrgica**: arrastraría además `happy-dom` —la versión contra la que está MEDIDO el
  comportamiento raro del `<select>` pintado con `innerHTML`, del que dependen pruebas—, `@types/node` y `undici-types`.
- ⚠⚠ **Trampa de medición, ya explicada** (2026-10-23): `npm audit fix --dry-run` (npm 11) **reescribe
  `node_modules/.package-lock.json`**, el índice interno de npm, con las versiones que INSTALARÍA, sin instalarlas.
  Desde ese momento `npm ls` dice esas versiones, el ensayo dice «up to date» y un `npm audit fix` de verdad cambia el
  lockfile pero no instala nada. Así se vio el 2026-10-15 (`npm ls` daba `js-yaml@4.3.2` con `4.3.0` instalado) y el
  2026-10-22. Para medir sin tocar nada: copiar `package.json` y `package-lock.json` a una carpeta aparte y correr allí
  `npm audit fix --package-lock-only`. Si el índice ya está falseado, se borra (npm lo rehace leyendo `node_modules`).
  Lo que instala la CI es el **lockfile** (`npm ci`), y es contra él que audita `npm audit`.

## Vistas

- **Supervisor** (👁️): Vista Ejecutiva (tarjetas por módulo/corrida) → Resumen
  Operativo del módulo → Visualización del Tanque → Análisis Biométrico LARVIA.
  Incluye navegación táctil (botón "Volver" + migas), tabla "Producción Omarsa"
  (con columna **Dens. siembra** = Σ siembra ÷ (volumen de los tanques sembrados × 1000), con el tonelaje registrado el
  día de la siembra; si ese día falta, el primero que tenga el tanque; y si no tiene ninguno, 28 t de respaldo),
  estado de despacho ("Despachado"/"Despachando" excluyendo tanques agrupados/
  descartados), las sub-vistas Despacho, OM vs Tex, Traslado y Auditoría, y modales: Comparativa de tanques, Desinfección,
  Calidad de Agua, Historial As. Téc., Mareas, Resumen del día, Biomol, **🌱 Siembras y Cosecha** (desde el KPI
  Estadío, agrupada por fecha de N5), **🦐 Chequeador** (2026-12-08; su botón sale sólo si algún chequeador escogió
  tanques del módulo: las reservas y las encuestas diarias de las hojas `Camaronera Reservas` y `Camaronera Encuestas`,
  sólo lectura, en `supervisor/chequeador.js`; la ficha que las escribe está en Registros, adonde también entra el rol
  Chequeador desde el 2026-12-18), **Microbiología** (Placa de agar + Tabla + Heatmap + Tendencias por corrida+módulo; la Placa, el Heatmap y las Tendencias
  suman UNA unidad de UFC, con selector si hay más de una, como en Microbiología —2026-12-18—; el
  análisis **EM** de Larvicultura —pH, BA y levaduras, columnas que no son de ningún patógeno— no entra
  en ésas: va en su pestaña **🧪 EM**, con el último análisis, su evolución y la tabla, sin semáforo
  porque la ficha no les da rango)
  y **Trazabilidad** (desde la tarjeta "Días proceso": descarga en PDF las
  fichas del módulo —Calidad Larvaria, PLG, Población, Parámetros, Calidad de
  Agua, Despacho y Desinfección— con la información del Google Sheet, un PDF por
  tipo; el rango Desde/Hasta se prellena con el primer y último registro).
  En el Resumen Operativo, el KPI **👤 Técnico** va en una línea: el nombre abreviado, «…» si no cabe
  y el completo en el globo.
  En el registro de **Despacho**, «Cantidad cosechada» y «Rendimiento cosecha» cuentan **sólo los tanques despachados** y dicen cuántos son; sin
  ninguno, «—» (2026-12-31, usuario; antes contaban todos, y un módulo recién sembrado daba 100 %). Los agrupados y descartados
  siguen restando con su siembra. La tabla y los gráficos, tanque a tanque, enseñan todos.
  Desde él (su KPI «Rendimiento cosecha») se abre **Traslado en ruta**
  (`supervisor/traslado.js`): los camiones de esa corrida, sus insumos y check, oxígeno, temperatura y
  actividad parada a parada, y el recorrido en un mapa cuyos filtros —**Camión** y **Paradas**, que
  encuadra las elegidas— actúan sólo sobre el mapa. El tiempo tramo a tramo va CON SIGNO: una parada
  sellada antes de la salida o después de la llegada, o una hora que retrocede, se DICE en ámbar en su
  fila (antes salía como ~22 h); «En ruta» y «Puerta a puerta» no cambian.
  El registro de **🚛 Despacho** lleva también el **🎯 Score** de calidad de postlarvas (2026-10-03,
  `supervisor/score.js`): el KPI «🎯 Score promedio» con su interpretación y una tabla con la ÚLTIMA evaluación de cada
  tanque —de cada corrida y tanque con «Todas las corridas»—, de la hoja `Registro_Score` (la ficha del AsT, en
  Registros). Y cada módulo tiene su acción **🧾 Auditoría (N)** (`supervisor/auditoria.view.js`): lee la hoja
  `Registro_Auditoria` —también la del módulo con el que una transferencia lo une, en las dos direcciones— y pinta, por
  corrida y la más reciente primero, el MISMO resumen que la ficha (`resumenAuditoria`, en `supervisor/auditoria.js`:
  copia de `audResumen` del monolito, con una prueba de paridad que ejecuta los dos) y el cruce con Datos Larvicultura
  —el sembrado del N5 y la última población de 🚛 Despacho—, sólo informativo. Las dos hojas se reconocen por su nombre
  y, sin título, por sus columnas, antes de que las reclamen Patología en Fresco o Larvicultura.
- **Larvicultura** (🦐): calidad larvaria — radar, evolución diaria, comparativa del módulo (lollipop e histograma por
  tanque), población por tanque y modales Comparar tanques/Comparar corridas/Historial/Decisión. El semáforo de **Población**
  compara la pérdida de la corrida con la de las OTRAS corridas el mismo día de cultivo (ámbar > p75, rojo > p90, con mínimos de
  5 % y 10 %; sin historia, 20 % y 40 %: `popReferencia.js`, decisión del usuario del 2026-10-30). El de **Manejo de agua**
  (`aguaSemaforo`, `status.js`) juzga sólo lo del ÚLTIMO DÍA con registro del tanque elegido (sin tanque, el promedio del módulo), dentro del rango de días
  mostrado y sin contar una fecha futura, como el Supervisor (2026-12-31, usuario; antes,
  el último valor medido, aunque fuera de días antes; el pie de la tarjeta lo sigue mostrando, con su fecha): el % de Espuma (ámbar desde 10, rojo desde 15; confirmado por el usuario el
  2026-12-03), el de Suciedad (ámbar por encima de 5, rojo por encima de 30; decisión del 2026-11-25) y el Color del agua (un
  color fuera de la paleta normal pone ámbar y no sube a rojo solo; 2026-12-03); Espuma y Suciedad en ámbar a la vez dan rojo, y
  el Recambio no se juzga. ⚠ La misma regla está escrita también en `supervisor/params.js` (`waterSemaforo`): se cambian juntas.
  La **Deformidad** no va en la escala 0–100 de las demás variables: 0–2 Óptimo · 3–5 Atención · 6–10 Alerta · >10 Crítico
  (`DEFORMIDAD_CORTES` y `larviZoneOf`, en `core/format.js`; usuario, 2026-12-03: «La del histograma, en todo»), y el Supervisor
  usa los mismos cortes (objetivo ≤ 2 %, gravedad media 3–5 %, alta > 5 %; 2026-12-04).
- **Revisiones** (🔍): hoja `Registro_Supervisión` — calidad, morfología
  cuantitativa (% Atraso / Protusión / Deformidad / No viables), treemap,
  Sankey hallazgo→acción, cobertura por supervisor y mapa de cobertura
  módulo×día (cada día clicable abre los registros).
  ⚠ **No confundir con «🔍 Revisiones del supervisor»**, sub-vista del tablero de Maduración. Fue el
  tercer par de homónimos del proyecto (tras los dos «ICL» y las dos «Fase»), y el único que se
  deshizo: la de Maduración era nueva y no había costumbre que romper. Ésta se queda así.
- **Algas** (🌿): `Lab_Algas` por sistema (Masivos/Premasivos/PBR/Fundas/Carboys y Otros —ahí cae, por ejemplo, un
  «MASIVO» sin número—),
  con filtro de módulo, curva de crecimiento conmutable
  (Líneas/Normalizado/Mini-curvas/Heatmap), parámetros fisicoquímicos, control sanitario,
  Índices del mes, biomasa, descartes por clase (`descartes.js`), cobertura, Resumen del día y export Excel por rango de fechas.
- **Visitante** (🚪): resumen mensual en lenguaje llano (supervivencia, sanidad,
  microalgas) mediante tarjetas que abren ventanas de detalle. Un mes que aún no ha terminado (el de por defecto, el
  más reciente) no se juzga: dice «⏳ Mes en curso», la supervivencia sale como parcial y lo que aún no hay dice
  «todavía» (C5, 2026-11-08, usuario: «Decir que está en curso»). Con datos de Maduración, el bloque
  **🥚 Maduración**: los nauplios (N5) producidos por lote y por sala, con las MISMAS funciones del
  tablero —un desove cuenta en las salas donde estaba su lote la víspera o ese día, así que un lote que
  se mudó cuenta en las dos y el detalle avisa de que las salas no suman el total—; el mes es el de
  calendario del desove (mientras ese mes no ha empezado —el de producción arranca unas 2 semanas antes—, el mes de
  calendario en curso, y se dice), y el módulo (`visitante/maduracion.produccion.js`) se carga diferido. Los dos
  detalles llevan la **fertilidad** (2026-10-02) con la regla del tablero —N2 ÷ huevos, sólo de los desoves
  que traen los dos; «—» si ninguno— y el de lotes dice la del mes y de cuántos desoves sale (casi
  ninguno trae sus huevos contados).
- **Biología Molecular** (🧬): heatmap/calendario/treemap/swarm/sankey, carga viral (qPCR), tipo de muestra,
  RS (el registro del día), reporte comparativo y export Excel por rango de fechas. El botón **AUD** es un modo de
  entrenamiento: sustituye los resultados por otros simulados, reversible, y lo que se ve son esas cifras (sin banner, por
  decisión del usuario; el E.D.T. de los tanques está en 👁️ Supervisor).
  En su REGISTRO, el informe ofrece dos imágenes: el gel de agarosa y las **curvas de los
  ciclos de amplificación**. Las curvas se ofrecen cuando la grilla trae qPCR **o cuando el
  método declarado es de tiempo real** (Kit Comercial IQ REAL, Reacción dúplex, Kit Comercial
  DHELIX), aunque el día salga sin un solo positivo: las columnas de Ct y Copias/μl sólo se
  rellenan con positivos, y un día limpio también hay que poder demostrarlo. El único método
  convencional del catálogo es la PCR Nested de punto final, que revela en gel y no tiene curva.
- **Microbiología** (🧫): Bacteriología con **filtros dinámicos por formato**
  (Larvicultura/Maduración/Algas/Otros), Conglomerado (niveles por patógeno, Agua vs
  Animal, carga total por patógeno, distribución por nivel), Placa de agar,
  Matriz patógeno×ubicación, tendencias y export Excel. Restyle tipo SCADA.
  Incluye el panorama **General** (tablero-scorecard por área) y **Calidad de
  Agua** (analizador multiparamétrico con WQI, doble lente Por parámetro/Por
  ubicación, y **⚗️ Ensayo** —promedio antes/después, diferencia y % de cambio de S‰, pH, calcio,
  magnesio y potasio— cuando hay parejas antes/después, p. ej. Maduración;
  el ensayo cuenta como muestra y sale en ⬇ Reporte y ⬇ Excel, sin entrar en cumplimiento ni WQI: no tiene rango). Sub-vista **Patología en fresco**: cuenta
  los análisis que lleguen; su pantalla de detalle está en «Pendiente».
  La barra de mes de General, Bacteriología y Calidad de Agua acaba, tras el último mes, en
  **📅 Todo el registro**, y una muestra SIN corrida (Maduración, Algas, Otras) va al mes de su fecha
  de muestreo (`monthIndexOfDate`: aproximado, y la barra lo dice) en vez de repetirse en todos los
  meses (2026-10-01). Calidad de Agua trae **Sulfuros** (mg/L, sin rango por defecto) en la ficha de
  Larvicultura, en la de Maduración y en los tres de agua de Maduración, y en su tablero: en la hoja es
  la columna 49, AL FINAL —el GAS añade la cabecera solo—, y Sulfato es la 48 que ya usaba Algas.
  **La auditoría de la vista** (H-002…H-016, 2026-10-03): el KPI «Σ UFC total» ya no suma los conteos AGREGADOS
  —Bact. Totales lo inflaba ×3,7— (H-002); la luminiscencia cuenta sólo con presencia o ausencia explícitas (H-016);
  alertas y reporte TXT dicen el Módulo o la Sala, no «MCIO» ni «M—» (H-009); los rangos viven en cada navegador, y
  «⚠️ Umbrales modificados en este equipo (N)», junto a «⚙️ Rangos» de Bacteriología y de Calidad de Agua (abre ese
  editor) y en un aviso de Visitante, lo dice (H-003); el Excel de Bacteriología añade al final el nivel de la VISTA,
  por patógeno y el peor de la muestra (H-010); las cabeceras de cada patógeno se calculan una vez —`meltRow`, de 624 a
  75 ms sobre la hoja real— (H-004); la carta de control es de individuos (I-MR, σ por rango móvil, en orden de fecha) y
  de UN proceso —la ubicación sin el estadío; con varios, avisa de elegir uno— (H-005); la «cinética» se rotula como
  tendencia de la suma diaria en % por día, sin tiempo de duplicación (H-007); el WQI dice sobre cuántos parámetros con
  rango se calcula (H-008); el PDF de la Placa firma con una línea por cada analista del día (H-006); las colonias van
  en escala fija de 10⁰ a 10⁷ UFC, también en la Placa del Supervisor (H-012); ejes y leyendas de todos los gráficos
  toman el color del tema (H-013); las barras de sub-vistas y de Placa/Matriz/Tendencias llevan `aria-selected`, foco itinerante y ← → Inicio Fin
  (H-014; las dos de Calidad de Agua —modo de gráfico y parámetros—, sólo `aria-selected`); y las
  fechas del rango van por `parseAnyDate`, con las cotas del % de alerta en `config.js` (H-015). El PDF de la Placa
  lleva la UNIDAD en el título de cada tabla —agua UFC/mL, animal UFC/g, hisopados y placa ambiental UFC/placa;
  Muestras externas y el Despacho de Maduración según su tipo, y sin él «UFC»— (`unidadUFC`, en `data.js`; H-011,
  2026-10-04): una tabla nunca mezcla dos unidades. Desde el 2026-12-18 la ficha de captura (Nuevo análisis, Reporte y
  PDF) rotula lo mismo, con su copia de la tabla en el motor (`micUnidadUFC`; las ata `micUnidad.test.js`).
  **Los UFC se suman POR UNIDAD** (punto 29, usuario 2026-11-25: «Un total por unidad»): el KPI es «Σ UFC por unidad», un
  total por cada unidad presente, también en el KPI de la Placa del Supervisor. Y desde el 2026-12-03 (usuario: «Todas por
  unidad») las gráficas que suman UFC —carga por patógeno, matriz Patógeno × Ubicación, tendencias y colonias de la Placa—
  suman UNA unidad: con más de una en lo filtrado aparece un selector (`data-mic-ufcu`; por omisión UFC/mL) y con una sola,
  ninguno (`porUnidad` y `unidadesDe`, en `microbiologia/data.js`). Desde el 2026-12-18, también las colonias de la Placa del
  Supervisor (`microColonies`, `supervisor/module.js`) y su «Dominante».
- **Maduración** (🥚): una entrada con DOS familias (selector interno; abre en Operativo).
  - **📋 Operativo** — el TABLERO del registro operativo, cargado DIFERIDO. Barra de filtros común
    (período —con **Rango** (2026-10-03): desde la fecha elegida hasta la foto, que es su «Hasta»— · foto al día ·
    sala → tanque · lote → código · estado · sexo · piscina · camaronera, con los
    activos como etiquetas quitables) y sus sub-vistas (la lista viva es `SUBS`, en `operativo.view.js`).
    🔑 **Sala, tanque, lote, código, piscina y camaronera admiten VARIOS valores a la vez** (usuario, 2026-10-13/14,
    etapas A, B y C): un desplegable de casillas por dimensión y una etiqueta por valor; lo elegido se SUMA (BA + BC se
    ven juntos, no se comparan), y entre dimensiones manda la regla de siempre (Lote → Código; con tanques marcados se
    ven SÓLO esos, y una sala marcada sin ninguno de sus tanques no suma). El filtro guarda listas —`F.lotes`,
    `F.codigos`, `F.salas`, `F.tanques` (pares «sala|n»: los números se repiten entre salas), `F.piscinas`,
    `F.camaroneras`; vacía = todos— y `normalizarFiltro` acepta un valor o una lista. Estado y sexo siguen de UN valor.
    La piscina y la camaronera se aplican por el ORIGEN del lote (su Ingreso, `origenEnFiltro`), también en 🥚
    Reproducción: la tarjeta, su gráfico y la cabecera de la sub-vista suman lo mismo que su tabla (`desoveEnOrigen`;
    antes de la pauta 3.1, 2026-10-15, sumaban todos los desoves).
    Con varios: «Ciclo» pide un solo lote, Ocupación con varios tanques es «tanques con lo filtrado», el detalle de sala
    sólo se abre solo con UNA sala, y 🦠/🧬 heredan lote o sala sólo si hay UNO (🌊 no: sus filtros son propios, decisión del
    usuario de cuando pasó a sub-vista, y empieza en «Día»).
    **📊 Estado actual** (ocho indicadores —bajo el gráfico de Vivos, los vivos ♀/♂/total al INICIO del período, los
    ACTUALES (la cifra de la tarjeta) y la diferencia; bajo el de Mortalidad, los muertos ♀/♂ del período, con la regla
    de la tarjeta (2026-10-14)—; el mapa de planta, que se colorea por el lote, por el tanque o por
    sus partes —los modos viven en `MODOS_MAPA`— y abre bajo él el LIENZO del tanque pulsado; las alertas, con
    📉 Tendencias y ⏳ Permanencia; últimos registros y ⏳ **Cuarentena por lote y sala**, una barra por par con su
    fecha de ingreso —la de la sala, y la del lote si entró antes en otra—), **🏠 Salas** (tarjeta por sala y su detalle
    —con la hora de su último parte—,
    con la temperatura y el oxígeno por hora de UN día —«Día», por defecto el de la foto, con ◀ ▶— o del período
    entero —«Período»: el mapa de calor y las líneas por día—; y debajo, desde el 2026-10-27, **🌡️ Zonas de desove y
    reservorios**, lo de la hoja «Maduración Zonas» como su grilla de captura: «Día», una fila por zona y tanque con
    sus 12 tomas de temperatura y sus 12 de O₂ (4 hasta el 2026-12-21), cada una del color de su estado con los umbrales de la SALA —también en
    los reservorios—; «Período», por zona y tanque, los días con lectura, la mínima–media–máxima y cuántas tomas
    quedaron fuera; los filtros del tablero no le aplican; `operativo.zonas.js`, y en «Últimos registros» la hoja es
    diaria como la de la Sala),
    **🧬 Lotes** (tabla maestra —con el peso ♀ y ♂ de cada lote, el del ⚖️ Saldo al cierre de la foto, y desde el
    2026-10-14 en la MISMA fila: cada fecha de Ingreso con su piscina, los vivos ♀ y ♂, los muertos acumulados (sin los
    descartes) y la fertilidad, N2 y N5 del CICLO del lote, de su ingreso a la foto o a su cierre—,
    ficha de un lote —origen, CASCADA DEL CUADRE, curva de vivos y reproducción—,
    comparativa por lote, código genético o piscina —por código y por piscina, cada lote con el origen de su Ingreso:
    sus parejas «juntas» (la fila «A/B», por defecto) o «separadas» (los desoves de la pareja, enteros en cada uno y con
    «*»), con el ingreso ♀ y ♂ junto a los ingresados y la edad —por código y por piscina, el rango de la de sus
    lotes (2026-10-02; hasta ese día salía vacía)— y, debajo, **📈 Piscinas de origen** (su desempeño es esa misma comparativa, «separadas», de todo el registro):
    el Broodstock del
    último corte con los lotes que entraron de cada piscina y, al pulsarla, su ficha con el peso por semana), **💀 Bajas** (muerte natural frente a descarte,
    desglose cruzado por sala · tanque · lote, Pareto de motivos de cierre, distribución por hora, calor
    sala × día y lotes cerrados), **🔍 Revisiones del supervisor** (nauplios en sus 4 etapas, alcalinidad por área día y
    noche, mortalidad en desove y recuperación —con la temperatura del tanque de desove: la última y la media del período,
    avisando por encima de 40 °C—, y frecuencia de observaciones de tanque; desde el 2026-10-14 su historial enseña
    las revisiones del ÚLTIMO día y pliega las anteriores del período, y la sub-vista tiene un filtro PROPIO, «Lote de
    las revisiones», que sustituye al lote del tablero en la revisión de nauplios, su historial y la mortalidad en
    desove y recuperación —la alcalinidad y las observaciones siguen el tablero—), **🛢 Tanques** (tabla
    maestra de los ocupados —con el día y la HORA de su último parte, y desde el 2026-10-23 el punto de color de su
    ♀:♂, su densidad y su carga, el mismo de 🏠 Salas; la carga es UNA por tanque, la del tanque entero; desde el
    2026-10-24, la carga y su columna de pesos salen de los pesos de REFERENCIA del tanque, los de la ración: su última
    biometría con sus lotes de hoy; si no la hay, la última de esos lotes en el tanque donde estaban (desde el
    2026-10-25); y si tampoco, la de Ingreso, marcada— y, al pulsar
    una fila, su ficha:
    composición, curva de vivos, partes con su hora,
    observaciones y movimientos), **🥚 Reproducción** (totales, los desoves pendientes de N5 arriba, la tabla
    por lote —al pulsar un lote, sus N2 y N5 por destino, de más a menos N5— y «A dónde fueron», plegada con
    los tres primeros destinos y con «**Dividir el N5 de cada destino por**» lote, código genético, piscina o fecha de
    N5 (2026-10-03; lote, código y piscina tal como los dice la hoja, y lo de un desove con varios destinos, entero en
    cada uno y marcado «*»)), **🔄 Manejo** (movimientos en matriz sala → sala con su registro debajo, y los
    tratamientos: calendario sala × día, productos por área y cobertura preventiva por lote; y, desde el 2026-12-16,
    **📦 Insumos**: lo consumido de la hoja `Maduración Insumos` en el período, en totales por producto y unidad, separados en
    Químicos y Utilitarios, con la parte de cada turno y los días con registro; un registro de periodo que cae sólo en parte
    dentro del período cuenta ENTERO y se marca, y como la hoja es de toda el área ningún filtro de sala, tanque o lote le
    aplica: el bloque lo dice. Cálculo puro en `operativo.insumos.js`), **🦐 Alimentación**
    (la ración PLANIFICADA por producto frente a la agenda estándar, con cada toma juzgada con el rango de la
    ficha, y de dónde sale el peso de la ración) y **🩺 Calidad del dato** (las hojas y su calendario, los partes esperados —uno por tanque ocupado— frente
    a los registrados —cada fecha y cada celda abren la ventana de ESE día: cobertura por sala, los partes tanque a
    tanque y los de tanques que el libro tenía vacíos, marcados «no esperado»—, el estado registrado de cada sala frente al propuesto, los avisos del libro y el cruce
    con 🧬 Microchips, que marca sólo lo que no puede ser y se hace con el libro de HOY).
    📈 **Evolución** (2026-10-27; el cálculo, puro, en `operativo.evolucion.js`): una o dos variables —cada una con su
    eje— o la misma por lote o por sala (hasta 6 líneas), por día, semana (lunes a domingo) o mes de calendario, con la
    barra del tablero; variables de Reproducción, Población, Alimentación y Ambiente (sala, zonas de desove y clima).
    🔑 Cada punto sale de la MISMA función que la tarjeta de su variable: una tasa agrupada es Σ ÷ Σ (no el promedio de
    sus días), un nivel es el del último día y un flujo, la suma; lo que un filtro no separa se dice. Con el resumen de
    cada serie, la media móvil de 7 días, las marcas de movimientos y tratamientos (los preventivos de rutina, sólo en la
    lista: decisión del usuario) y ⬇ Excel de cuatro hojas, la primera la misma tabla que se ve. No se llama
    «Tendencias»: ése es el bloque de alertas de 📊 Estado actual (D-8).
    ⚠ **Lo que NO se juzga** se enseña tal cual, rotulado «sin criterio»: deformidad, actividad,
    fototropismo y aireación. Sólo llevan veredicto salinidad > 60 ‰, temperatura > 40 °C, hongos
    «Presente» y la alcalinidad — el resto no tiene fuente que lo respalde.
    🔑 **Las reglas del mapa y de las alertas nuevas** (0f · 2b y 3, decididas por el usuario el 2026-09-25):
    📉 Tendencias compara el período elegido con el anterior de igual duración y avisa desde un cambio del
    20 % con 3 registros (umbrales editables, «fuente: usuario»); ⏳ Permanencia, más de 60 días en
    producción contados desde el fin de la cuarentena. En el mapa, la mortalidad es POR DÍA DE PARTE y las
    cópulas se dividen entre las hembras del tanque ESE día (la regla del Saldo); dos lotes en un tanque van
    rayados, y dos códigos son su propia categoría (la pareja). Un dato IMPOSIBLE de los partes —más cópulas
    que hembras, o cópulas un día sin hembras en el libro— se enseña MARCADO: no se esconde ni se corrige.
    En tema claro el número de cada tanque va oscuro (≥ 4,5:1); en tema oscuro, blanco.
    🔑 **Los umbrales** (`operativo.umbrales.js`): cada cifra con su fuente; la del laboratorio manda en cuanto
    existe. Desde el 2026-10-22 la mortalidad del día y las dos cargas llevan la del laboratorio, el P90 de su
    propio registro (≤ 2,6 % por día, ≤ 640 g/m² y ≤ 1,8 kg/m³), con la publicada al lado (0,27 % por día, de Ren et
    al. 2020; 300 g/m² y 0,375 kg/m³, de AQUACOP 1979). Su semáforo va en la tarjeta de cada lote en 🏠 Salas
    (las cargas, por su tanque MÁS cargado, no por el promedio) y en la tabla de tanques del detalle de la sala.
    Y desde esa noche, con la misma regla según el sentido (un tope, el P90; un mínimo, el P10; un rango, del P10 al
    P90), la proporción H:M (0,72–1,22, por tanque) y la fertilidad (≥ 63,7 %, por lote y mes: sólo 13 lote-mes;
    re-medida el 2026-10-23, igual, y cerrada así) llevan también la del laboratorio, y la densidad, su mínimo con el
    máximo publicado (4,5–15 animales/m², por tanque: el P90 del laboratorio, 17,5, sólo pasa de 15 en tanques con dos
    lotes). La temperatura y el oxígeno se quedan con la publicada a propósito (el laboratorio ya está dentro), y la
    salinidad, la tasa de desove y los huevos y N5 por desove también, porque hoy no se juzgan en ninguna pieza.
    📈 **Los gráficos** (0q, 2026-09-27): ejes de 12 px en el color de texto del tema, barras sólidas, líneas
    rectas; en los de días, una raya marca el día y el globo va arriba a su lado (`arribaJunto`, en
    `core/charts.js`), y con «reducir movimiento» no se animan. Todos pasan por `graficoOp` (o
    `graficoDispersionOp`, los de puntos) en `operativo.view.js`.
    🦠 / 🧬 **Las dos sub-vistas del laboratorio** (pastillas de la sub-nav tras 🖨 Reportes; hasta el 2026-09-29,
    ventanas) traen **sus propios filtros** —Mes · Lote · Sala · Piscina · Sexo, sobre TODO el registro; al entrar
    empiezan con la sala, el sexo y el lote del tablero, cuya barra no enseñan porque no les aplica—:
    **🦠 Microbiología y agua** (① reproductores: al escoger un patógeno, sus UFC muestra a muestra en
    escala logarítmica, la mediana semanal y los umbrales Moderado/Elevado; ② desinfección; ③ agua y RAS por
    formato —cada uno con sus umbrales— y la calidad de agua por parámetro con su rango) y **🧬 Biomol ·
    reproductores** (prevalencia, tabla lote × patógeno sombreada, la tendencia semanal del patógeno escogido
    con sus muestras analizadas, y Maduración por tipo de muestra —Heces, Branquias, Pleópodo, Agua,
    Hisopado, de la columna «Otros»—). La piscina de una muestra es la que dice o, en Microbiología, la de su
    lote en Ingresos; una combinada («P554/556») cuenta en las dos. Las cuentas, en `operativo.laboratorio.js`.
    🌊 **Mareas** (0r, 2026-09-28), la sub-vista que sigue a 🦠 y 🧬: lo MISMO que el modal de 👁️ Supervisor, en el sitio
    —Día y Mes (la Correlación se queda en ese modal); su marcado y su cableado viven una sola vez en
    `supervisor/mareas.js` (el modal, `cablearMareas`; la sub-vista, `cablearPanelMareas`), y leen la hoja
    «Marea»— con una pestaña propia, **🦐 Cópulas**: «Ver» cópulas o desoves, cada día (cópulas ÷ hembras de los
    tanques ESE día, la regla del Saldo; o desoves por 100 ♀) frente a la amplitud de la marea y la luz de la luna,
    con la r de Pearson y su umbral (2/√n), y una tabla por fase lunar con la cantidad y el %; filtros propios (mes,
    sala, lote, código genético, fase lunar —resalta sus días— y «sólo en producción»). Sin frases de conclusión:
    las cifras se recalculan con cada parte, y las definiciones van en un ⓘ. Un día sin NINGUNA cópula (o desove)
    registrado en toda la granja es un hueco del registro: queda fuera, y se dice. La luna se dibuja con la fase que
    dice la hoja. 🗓 **Calendario** (0v, 2026-09-29), entre Mes y Cópulas y sólo en Maduración: el mes de lunes a
    domingo, cada día con su luna dibujada, su % y su marea (viva o muerta) —un día que la hoja no trae sale en gris,
    «sin dato»: nada se calcula—; al pulsar un día, su panel debajo (lecturas, amplitud, la ola y la granja ese día:
    cópulas y desoves con las reglas de 🦐 Cópulas) y «Ver en 📅 Día».
    ⚡ **🦠 y 🧬** preparan sus muestras UNA vez por carga de datos —en reposo (`requestIdleCallback`), así que
    la primera entrada ya no espera; sin él (Safari), al entrar— y un clic dentro rehace SÓLO su contenido, no
    el tablero entero.
    🔑 **Una PAREJA de códigos** («C1/C2», como la escriben los Desoves) **cuenta como sus dos** en el filtro de
    código de todo el tablero: casan si comparten alguno (`codigoEnFiltro`, en `operativo.tablero.js`). «C1» trae
    también el desove de la pareja, que cuenta ENTERO en cada uno de sus códigos, como el despacho en cada destino.
    🔑 **La fertilidad (N2 ÷ huevos) y los huevos por desove sólo cuentan los desoves con sus huevos contados**
    (2026-10-01), en el ⚖️ Saldo y en todo el tablero, comparativa incluida: muchos desoves traen N2 sin «Total de
    huevos», y su N2 entraba arriba sin sus huevos abajo —salían tasas de más del 100 %—.
  - **🧬 Microchips** — seguimiento reproductivo por Trovan ID sobre
    las hojas `Maduración MATRIZ`/`Bitácora`/`Transferencias`.
    ⚠ **Es el REPRODUCTIVO. Hay otra «Maduración» distinta** —el registro OPERATIVO, por
    conteos— que no es una vista sino un grupo de fichas de captura: ver más abajo.
    Cuatro sub-vistas —
    **Panorama** (KPIs, distribución de estados activa/inactiva/transferida/fallecida,
    tendencias de desoves/mortalidad/fertilidad, top salas y tanques), **Salas y
    Tanques** (producción, fertilidad y eficiencia por ubicación + mortalidad),
    **Hembras** (ranking por desoves, buscador de Trovan, hembras que nunca han
    desovado, distribución del intervalo de recuperación e historial completo por
    individuo) y **🩺 Calidad** (comprobaciones del registro, con su contador en la pastilla).
    Filtros de período (mes o todo) + Sala + Tanque + Lote + Código genético, en un solo sentido: desde el 2026-10-13,
    con sala o tanque elegidos, el Lote y el Código ofrecen sólo los de esa ubicación (las hembras que están HOY ahí y
    los desoves y mortalidades registrados ahí; `lotesOf`/`codigosOf`, en `src/views/maduracion/data.js`).
    *(0o y 0p, 2026-09-27: mapa de salas por bandas de tasa que filtra al pulsarlo, calendario de desoves
    tanque × día —sustituido el 2026-09-29 por «Hembras por su último desove»: las vivas de cada tanque en
    ≤ 7 · 8–21 · > 21 días desde su último desove, o que nunca desovaron—, línea de vida de cada hembra, familias, supervivencia por familia, alerta de reemplazo por
    tanque, la VENTANA de desove —no una fecha: acertar la fecha salía un 41 %—, la mortalidad tras el desove
    con su riesgo relativo y una tarjeta honesta sobre la marea, que dice si la relación va más allá del azar con los datos
    de cada momento. Las reglas, en
    `src/views/maduracion/data.js`.)*
    ♻ **Un Trovan ID es de un CHIP, no de una hembra**, así que la MATRIZ puede tener varias suyas.
    Lo que identifica a un individuo es la **cuaterna** (Trovan · Piscina · Código genético · Lote);
    la regla vive en `src/core/trovan.js` y está detallada en «Reglas vigentes», más abajo.
    *(Hasta el 2026-09-16 la regla era otra —una hembra «sucedía» a otra si la anterior había muerto
    y la nueva ingresaba después—; se retiró entera, y con ella sus dos rechazos por fechas.)*
- **Planta** (🏭, 2026-10-04/06): el tablero de producción de **Gerencia** sobre la maqueta 3D del laboratorio
  (los módulos de larvicultura y las salas de maduración a escala del plano, en su entorno). El color de cada tanque
  es su estado —larvicultura con las reglas de la Vista Ejecutiva (`supervisor/etapas.js`, compartido), maduración con
  el «Estado» del mapa de salas—, con su ficha al tocarlo, balizas de alerta y «Qué atender hoy» (que también avisa,
  como la ficha y la fila del módulo, de una corrida con viajes en `Registro_Traslado` y tanques sin su despacho:
  «🚚 trasladada … · falta registrar el despacho de N tanques», 2026-10-11; sólo avisa, el despacho sigue saliendo de
  su ficha); las cifras del mes
  (producción de «Producción Omarsa» frente a una **meta de 400 M editable** con ⚙, guardada en el equipo,
  supervivencia, nauplios y desoves) y el reemplazo de reproductores a los 60 días. Debajo de la producción, en los dos
  modos, **«Nauplios N5 · maduración»** (`planta/nauplios.js`, 2026-10-07): el N5 del mes frente a su meta —la diaria
  (**65 M editable** con ⚙, guardada en el equipo) × 26 días de producción—, una barra por día con la línea de la meta
  diaria y el desglose por lote del último día completo (o del que se toque); el N5 de cada día lo da la misma función
  de Visitante (`produccionDelMes` con `porDia`), en la fecha de su desove. El selector de mes mueve TODA la
  vista (un mes pasado, con las corridas de ese mes); un mes ya visitado no se recalcula mientras no cambien el libro
  ni el día. Un selector **«🏭 Maqueta | 📊 Análisis»**, que el equipo recuerda, cambia la maqueta por una página
  analítica SIN 3D (`planta/analisis.js`) con lo mismo: producción con su selector de mes y su meta, las cifras, «Qué
  atender hoy», módulos y salas en filas desplegables con su ficha y sus tanques, y los reproductores; debajo, tres
  secciones propias: el **plano del laboratorio** (SVG con los módulos, las salas y sus tanques en las mismas
  posiciones que la maqueta, cada tanque con el color de su ficha, su número y ⚠ si está en alerta; tocarlo da su
  ficha con «Ver en su módulo →»), el **cronograma del ciclo** (los 10 módulos en un calendario común, de su siembra a
  hoy o al despacho, en tramos por etapa —la del estadío más avanzado de cada día—, con 🚚 desde el despacho) y el
  **detalle por tanque** (una tabla con los tanques activos de Larvicultura o de Maduración, ordenable por cualquier
  columna, con «Sólo en alerta», filtros por módulo o sala, estadío o estado y lote, búsqueda por número de tanque («3»,
  «M1 3») y la causa de la alerta marcada; tocar una fila despliega debajo la EVOLUCIÓN del tanque
  —larvicultura, la corrida entera: supervivencia, población, OD, temperatura y los tramos de estadío; maduración, los 7
  días: ♀, ♂, bajas y cópulas—, en mini-gráficos propios, con «Ver en su módulo →»; la supervivencia, sólo desde el 2.º conteo, como la tabla). Un mes pasado se ve
  como estaba a su cierre. Los textos de los dos modos salen del mismo módulo puro (`planta/textos.js`), así dicen
  exactamente lo mismo, y three.js sólo se descarga en Maqueta. Cambiar de modo no rehace nada: el que se deja se
  oculta (la maqueta, en pausa) y vuelve al instante con su cámara, lo elegido y el mes. La primera vez, la maqueta se
  arma por partes —suelo y tanques, naves, entorno, vida— con «Preparando la maqueta… %»; desde el 2026-10-23, si el
  navegador lo permite (`KHR_parallel_shader_compile`), sus sombreadores se enlazan antes en segundo plano, sin congelar
  la pantalla (medido en la 1.ª visita: la cortina, de ~8 s con tirones de hasta 1 s a ~3 s sin ellos), y si no, se
  compilan de a uno por cuadro, como antes; desde el 2026-10-16 (plan A1) se arma DETRÁS de una cortina con ese % al centro (también en el
  celular) y aparece entera, con sus sombras, en un fundido: ver las piezas salir se veía como parpadeo. La maqueta baja su nitidez cuando va lenta mientras se mueve, hasta la de la pantalla normal (1×);
  con la cámara quieta 5 s vuelve a la completa, y al moverla de nuevo pasa de golpe a la que aguantó el último movimiento
  (plan A3, 2026-10-18: antes no la recuperaba nunca). Si el equipo le quita la memoria gráfica (contexto WebGL
  perdido), lo dice encima de la maqueta y, cuando el navegador la devuelve, rehace los reflejos y las sombras y sigue;
  un armado que falla libera lo que había creado, también el del QR de acceso (pauta 3.17, 2026-10-19). La página del QR
  también dice que perdió la memoria gráfica, encima del código, y mientras falte, «Descargar PNG» no baja el lienzo
  vacío y lo avisa (Tarea 27, 2026-10-22).
  🆕 **«🦐 Broodstock»** (2026-10-27, tercer botón del selector; `planta/broodstock.js`, también sin 3D): un **mapa**
  de las piscinas de Broodstock, de donde salen los reproductores. 🛰 Desde el 2026-10-28 con **aspecto de satélite**: la
  FORMA medida sobre las capturas del usuario (`planta/piscinas.js`: la fila de San Rafael inclinada, las largas de Roche
  como en la foto, el entorno de aguas, caminos y vegetación, y Niágara en su recuadro), y todo DIBUJADO por el SVG
  —texturas, la sombra del bordo sobre el agua, la luz sobre la tierra—: las capturas de Google no se usan ni se guardan.
  Las zonas **San Rafael** (12 en fila, numeradas de derecha a izquierda), **Roche** (9 en columna, de arriba
  abajo, la larga 739 y 3 largas aún sin nombre) y **Niágara** (otro sector, 5 aún sin nombre). La vista general enseña
  las tres zonas; tocar una se acerca a sus piscinas (con «← Todas las zonas») y tocar una piscina abre su **ficha**:
  fase, peso con su fecha, incremento y crecimiento, sobrevivencia, densidad, área, siembra, edad por fase, código
  genético, camaronera y piscina de origen, su desempeño como origen de lotes de Maduración y su curva de peso por
  cortes. Cada piscina lleva el agua TEÑIDA por su **fase** (Precría · Engorde · Pre-reproductor), se ve SECA si no vino
  en el último corte y oscura con borde discontinuo si aún no tiene nombre; al acercarse, las zonas vecinas se ven
  atenuadas y no se tocan, y en un celular el mapa se desplaza dentro de su caja. No calcula nada propio: es la tabla y la ficha de 🧬 Lotes de
  Maduración (`tablaDePiscinas`, `fichaDePiscina`) sobre la hoja `Maduración Broodstock`, el ÚLTIMO corte (o el del
  cierre del mes elegido en los otros modos); lo que no se ubica en el plano sale «fuera del mapa», y lo que vino en el
  corte anterior y no en éste, aparte.
  Desde el 2026-10-19 (**Plan B**) la maqueta y el plano de 📊 Análisis llevan las áreas del plano ARQ-A3 V4 con su
  nombre: los reservorios, cada uno en su compartimento; el frente en sus 10 recintos; el R.A.S. de Maduración con su
  cuarto de control; las dos naves de servicio, y entre las salas, Eclosión 1 (14 tanques), las salas de eclosión 2 y 3
  (32) y Embalaje. Los tanques de eclosión no tienen datos: en la maqueta son tanques con agua, y en el plano, círculos
  grises que no se tocan. Todas salen de `OTHERS` (`plano.js`), cada edificio con su color en su fila, y la semilla
  aleatoria se repone después de las áreas: añadir o partir una no recolorea ni mueve nada más (lo vigilan
  `plano.test.js` y `escena.semilla.test.js`). Con datos a la vista, el refresco AUTOMÁTICO no la repinta sola: sale «Hay datos nuevos (hh:mm) ·
  🔄 Actualizar» y se recalcula al tocarlo (o al cambiar de mes), con el desplazamiento y lo abierto en su sitio; al
  abrir con el libro guardado del equipo, su puesta al día se aplica sola si la vista aún no se usó (2026-10-07). Lo
  pedido con ⟳ o la píldora se pinta ya, igual que «Actualizar» (A1, 2026-10-11).
  Es del **rol Gerencia**, sin clave, que aterriza en ella y desde el 2026-12-28 ve también 🔎 Calidad; el
  enlace `…/?rol=gerencia` entra directo y el equipo lo **recuerda** hasta «Cambiar rol» (`ui/accesoRol.js`), y
  `…/?qr=gerencia` es la página con su **QR de acceso** («🔗 Compartir acceso»). Vive SÓLO en la web: **no va a
  `index (8)`** (excepción expresa a los dos destinos). `three` va FIJO en **0.128.0** y la vista queda **fuera de la
  precarga** (`ENTRADAS_FUERA_DE_PRECACHE` en `vite.config.js`): sólo la descarga quien la abre.
- **Mantenimiento** (🔧, 2026-10-28): los blowers Kaeser (BLW-01…BLW-11), a partir del Excel
  «Registro_Blowers_Kaeser» de Proyectos Mantenimiento. La **captura** es el módulo 16 de 📝 Registros («🔧 Mantenim.»,
  con su PIN): 📋 **Ronda** (lo que marca el tablero de cada equipo: horómetro, corriente, presión, temperatura) y 🔧
  **Trabajo** (una intervención: tipo, actividad del plan, horómetro, repuestos, costo, parada, estado), que escriben
  **`Mantenimiento Lecturas`** y **`Mantenimiento Trabajos`** por su ID (el último, sin merge; al corregir una ronda, el
  equipo que se vacía se ANULA: su fila va con el mismo ID, sin lecturas y «Anulada en la ficha»). La ficha técnica la llena
  el área A MANO en **`Mantenimiento Equipos`** (ubicación, su Estado —sólo «En servicio» cuenta como activo, aquí y en 🏭
  Planta; «Stand by», «En reparación» y demás salen con su Estado—, ajuste del horómetro y desde cuándo,
  referencias de lectura, plena carga) y **`Mantenimiento Plan`** (intervalo de cada actividad en horas y en días, y el
  primer cambio): el repo es público, así que series y ubicaciones no viven en el código. La **vista** la ve el rol
  **Mantenimiento** (🛠️, aterriza en ella; ve también Registros) y Administrativo: 🚦 Semáforo y próximos cambios
  (PRÓXIMO a ≤ 100 h o ≤ 7 días; lo nunca hecho, desde 0 h o desde su primer cambio), 📈 Lecturas contra la referencia
  de cada equipo (+10 % A, +15 % psi, +10 °C) con su curva, 📊 Indicadores (MTBF, MTTR, disponibilidad, % preventivo,
  mes a mes, por actividad) y 📜 Historial con su Excel. El técnico anota lo del **tablero** y la vista le suma el ajuste
  de su equipo desde su fecha (el BLW-09 lleva +333,51 h). Las cuatro hojas no mueven la «última fecha» de las vistas
  de producción. Lógica pura en `src/views/mantenimiento/mantenimiento.data.js` y, la de la ficha, en
  `src/views/registros/lib/ficha-mantenimiento.schema.js` (con su gemelo en el motor, atado por paridad).
  **En 🏭 Planta** (F3, 2026-10-29, `src/views/planta/blowers.js`): la ficha de cada módulo dice su blower —el de
  `Mantenimiento Equipos` cuya «Ubicación» nombra el módulo y cuyo Estado es «En servicio»—, su horómetro y su próximo
  cambio, con el mismo semáforo; «Qué atender hoy» suma los que tienen algo VENCIDO (los próximos, no) y los que, con el
  módulo en cultivo, sumaron menos del 80 % de 24 h por día entre su última lectura y la más reciente de al menos 24 h
  antes (sin la hora de alguna, lo mínimo que pudo pasar), o cuyo horómetro bajó. Sólo hoy: un mes pasado se ve sin ellos.
  🆕 La ficha estima también la **próxima parada** del módulo (2026-11-02; una estimación, y lo dice): su siembra + la mediana de
  sus últimas 6 corridas despachadas (hacen falta 3), y si su próximo cambio cae antes o después, proyectando el horómetro a 24 h
  por día de cultivo. Sin cultivo: «Ahora». Hoy sólo el aceite tiene intervalo; las demás actividades entran solas cuando el área
  las cargue en `Mantenimiento Plan`.
- **Calidad** (🔎, 2026-12-28): una entrada del menú con sus secciones, como Maduración; la ven Supervisor, Gerencia y
  Administrativo. Hoy tiene una, 🧰 **Equipos**: los microscopios, tablets y oxigenómetros que la ficha 🧰 de Registros
  (As. Técnico) escribe en `Equipos AsT`. 🚦 Resumen (lo que pide atención, la revisión semanal por departamento, préstamos,
  fuera de uso y lo que más falla) · 🧰 Inventario (con la historia de cada equipo) · 📈 Cumplimiento (semanas de lunes a
  domingo, sobre los equipos en uso al cerrar cada una) · 📜 Historial, con Excel y texto de WhatsApp. El estado de cada
  equipo lo calcula el MISMO modelo de la ficha (`registros/lib/equipos-ast.model.js`); aquí sólo se agrupa
  (`calidad/equipos.data.js`, puro). Una sección nueva es una fila más de `SECCIONES` en `calidad/index.js`.
- **Registros**: fichas de captura (estrangulamiento gradual del monolito
  `public/registros/engine.js`) que escriben al Sheet vía Google Apps Script.
  Incluye el **registro operativo de Maduración**, que tiene su propia sección aquí abajo
  por ser lo único del sistema que además CALCULA.
  Los comentarios matutino y vespertino de la supervisión del AsT viajan hasta **500 caracteres** —el tope del GAS— y su
  casilla no deja escribir más (hasta el 2026-12-24 se cortaban a 200 al GUARDAR). Desde el
  2026-12-25 también llegan a 500, con su casilla topada, las observaciones de Parámetros, Desinfección, Microbiología, Calidad de
  Agua del laboratorio y Patología (las de Maduración siguen en 300, ya con tope visible); la observación por tanque de Calidad de Agua (col. 47 de Datos Larvicultura) sigue en
  **200**, también con la casilla topada: antes lo que pasaba de 200 se cortaba al enviar sin aviso (2026-10-15, pauta 3.1).
  En el módulo **AsT** (As Técnico), junto a la supervisión, Traslado y Mareas, está **🎯 Score** (2026-10-02): la
  planilla «CONTROL DE CALIDAD POST - LARVAS - 12C» por tanque (1–12) —cada uno de sus 13 criterios, un toque entre
  sus 5 puntos; el Score es su suma (máx. 100) y la interpretación sale de los tramos de la planilla (95 · 85 · 70)—.
  Escribe en la hoja **`Registro_Score`**, una fila por tanque con los PUNTOS de cada criterio y un ID fijo (fecha ·
  módulo · corrida · tanque) el último: reenviar una evaluación la CORRIGE (el GAS la upserta sin merge). Un tanque
  sólo sale con sus 13 criterios, y lo marcado se guarda al instante en el equipo. «🧹 Vaciar TQ n» borra SÓLO el
  tanque en pantalla (decisión del usuario, 2026-10-04; «🗑 Nueva evaluación» vacía la entera) y «📄 PDF» imprime la
  evaluación en pantalla: A4 horizontal, una fila por tanque evaluado, con observaciones y firmas. «✏️ Abrir» pregunta si
  hay algo sin guardar, y una evaluación nueva con la llave de otra guardada pregunta antes de reemplazarla, diciendo qué
  tanques se perderían o cambiarían (decisión del usuario, 2026-11-04), y también los datos de la evaluación entera
  —observaciones, laboratorio, camaronera, quién la hizo y quién la revisó— que cambian o se vacían (2026-11-05: «Contarlas
  también»). Igual en 🧾 Auditoría, por sus filas, sus observaciones y quién registra; en 🔧 Mantenimiento sólo «✏️ Abrir»
  pregunta, porque cada ronda y trabajo lleva su propio ID, también con una ronda abierta y vaciada entera (anularía sus equipos).
  Desde el 2026-11-09 (pendiente 12, «Sólo si hay algo sin guardar»), «✏️» pregunta igual en las sesiones de Microbiología,
  Calidad de Agua y Patología (el borrador de «Nuevo análisis» lleva la huella de lo último guardado o abierto, así que vale
  también tras recargar), en el historial y la Bitácora de Lab. Algas (cuenta lo que no está en el historial; no la fecha, la
  corrida, el módulo ni el técnico, que se quedan tras «📋 Agregar») y en la supervisión del AsT.
  Y **🧰 Equipos** (2026-12-25): microscopios, tablets y oxigenómetros del laboratorio, una tarjeta por equipo. **Revisión**
  semanal con lista fija por tipo (Bien / Atención / Mal, nota si no está bien; la ficha sugiere el estado), **Trabajo**
  (pilas, membrana, mica, calibración…; varios a la vez desde el 2026-12-27, en «Trabajo» separados por « · »), **Traslado** definitivo, **Préstamo** con fecha de devolución (del equipo o sólo de su
  cargador), **Devolución** y **Edición** con motivo. En rojo, lo que pasa de 7 días sin revisar o sin calibrar; extraviado, en
  reparación y de baja van aparte. Escribe en **`Equipos AsT`**, UNA FILA POR SUCESO (34 columnas, ID el último, upsert sin
  merge), y **el inventario sale de aplicar los sucesos en orden**: cada uno cambia sólo lo que dice su columna «Cambia», así
  dos tablets no se pisan. La primera lista se pega en la hoja (el repo es público: ni encargados ni códigos aquí; sólo, por decisión del
  usuario, los tres nombres de «Quién lo registra», `EQA_QUIENES`). El NOMBRE del encargado (y el de quien recibe) es obligatorio
  y la firma dibujada, opcional (2026-12-27): la columna «Firmó» lleva el nombre, haya o no dibujo. Firmas y
  fotos se quedan en la tablet, para el PDF de la semana; también Excel y Copiar Wsp. El modelo está idéntico en
  `src/views/registros/lib/equipos-ast.model.js` (`equipos-ast.paridad.test.js`). Lo que pasaría de las 500 letras que caben en
  una celda (las notas de los puntos, o el motivo con los cambios) no se guarda, y la ficha dice cuántas sobran (2026-12-28).
  Y **🧾 Auditoría** (2026-10-03): las planillas «AUDITORIAS (MES) Cxxx» de una corrida y su módulo como ficha —la
  **siembra** (origen, guía, cantidad, toneladas del tanque, lote, código genético y el ingreso de reproductores: su
  fecha y sus guías, tecleados), la **transferencia** origen → destino (cantidad, estadío, PL/g y % de larvas pequeñas)
  y la **cosecha** por partida con su despacho (camaronera, piscinas, guías de remisión y de despacho, cantidad real y
  **facturada**: el 90 % se PROPONE y se puede teclear otra, que queda marcada ★; tinas y placa)—. Escribe en la hoja
  **`Registro_Auditoria`**, UNA FILA POR EVENTO con su «Tipo» (Siembra · Transferencia · Cosecha), 29 columnas y un ID
  fijo el último (upsert sin merge); la corrida, los tanques, las piscinas, las guías y la placa van como TEXTO. El
  resumen se CALCULA y no se guarda: densidades con las toneladas de cada tanque, sobrevivencias, días, subtotales por
  siembra y despacho por camaronera (PL/g ponderado; camiones = placas distintas). Con transferencia, la cosecha de los
  destinos se atribuye a sus orígenes **en proporción a lo transferido**, rotulada «≈» (las planillas repartían a partes
  iguales); un tanque sembrado que además recibe atribuye toda su cosecha a sus orígenes (caso anotado: en las planillas
  los destinos eran tanques vacíos). Cambiar una celda pone al día lo calculado EN SU SITIO, sin rehacer la tabla
  —rehacerla perdía el Tab y el clic siguiente—. Como `Registro_Score`, la hoja la crea el GAS con su primer envío.
  Desde el 2026-10-04/05 (usuario) cada tabla se **pega como en Excel** —desde la celda elegida, añadiendo filas—: sin
  títulos, por el ORDEN de sus columnas; con su fila de títulos, **por NOMBRE** (los de la ficha, la cabecera de la hoja
  o los de las planillas AUDITORIAS), así que el bloque de una planilla se pega tal cual en cada tabla y cada una toma lo
  suyo. Se entienden las fechas como las copia Excel de las planillas («21-dic-25», «2-ene»: sin año, la más reciente no
  futura) y las listas con sus formas (1ra → 1ª, M3 → M03); lo no reconocido queda vacío y se avisa, y la Partida se
  recalcula. Enter y las flechas recorren cada tabla; «🧹 Vaciar» borra UNA tabla («🗑 Nueva auditoría», la entera) y
  «📄 PDF» imprime las tablas con filas, el resumen calculado, observaciones y firmas.
  🗂 **El histórico (F3, escrito el 2026-10-05):** las planillas de enero a mayo —29 auditorías, una por corrida y
  módulo— se importaron a `Registro_Auditoria` con el importador del utillaje (`f3-importar-auditorias.mjs`, que construye
  las filas con las funciones de la ficha y comprueba cada corrida contra la planilla y el MCP). Se reconocen por
  «Registrado por» = **«Importación F3»** y la planilla de origen en Observaciones; lo calculado no se importó (lo
  recalculan la ficha y el MCP) y el despacho, que va por guía y mezcla tanques, no se atribuye. Junio queda fuera
  hasta que sus planillas estén terminadas (la 573, hasta corregir sus fechas de siembra).

### Maduración · el registro OPERATIVO

> ⚠⚠ **No confundirlo con «Microchips».** Conviven dos «Maduración» y registran cosas
> distintas: aquélla sigue **individuos** con microchip Trovan y es una vista de lectura;
> ésta cuenta **animales** por sala/tanque/lote y es captura. No comparten hojas ni código.

Fichas de captura más una vista derivada (Saldo), todas dentro del módulo Maduración
de Registros. **Su interfaz vive ÚNICAMENTE en `public/registros/engine.js`** (y en su gemelo
autónomo `Music\index (8).html`), porque ese monolito no tiene módulos ES.
⚠ Ojo al buscarlo: la CAPTURA de este registro no tiene carpeta nativa. En **`src/views/maduracion/`**
están los dos TABLEROS de Maduración —el del reproductivo (🧬 Microchips) y, desde el 2026-09-19, el de
este registro (📋 Operativo, los `operativo.*.js`)—, que LEEN estas hojas y no escriben en ellas. *(Aquí
decía que esa carpeta «NO es esto» y que no había carpeta nativa para el operativo: era cierto antes del
tablero.)* Lo que sí tiene gemelo probado en
`src/views/registros/lib/` es el CÁLCULO: los esquemas de cada ficha y el libro mayor, con
una prueba de paridad que exige que las dos implementaciones coincidan y que ningún export
del módulo se quede sin contraparte en el monolito.

> ⚠ **La lista de abajo NO se cuenta de memoria.** Aquí ponía «seis fichas» y llevaba tres
> tandas siendo falso: Tratamientos, Inf. Supervisor y Alimentación entraron sin que nadie
> tocara esta frase, y la auditoría del 2026-09-15 se encontró una ficha entera —Alimentación,
> con su hoja y su capacidad del GAS— sin una sola mención en este archivo. El inventario
> vivo es **`MAD_TABS` en `engine.js`**; esta tabla es su explicación, no su fuente.

| Ficha | Hoja | Grano |
|---|---|---|
| 📥 **Ingreso** | `Maduración Ingreso` | (fecha, lote, composición, sala, tanque) y su **envío** (desde el 2026-11-09, como Movimientos: el mismo día pueden entrar dos guías del mismo lote y código al mismo tanque, y antes la segunda sustituía los conteos de la primera; antes de enviar se pregunta «¿Ingreso REPETIDO?»; las filas de antes conservan el ID sin envío) |
| ⚖️ **Saldo** | *(derivada)* | vista del libro mayor y resumen por sala y lote —con, desde el 2026-10-13, variables nuevas: por sala, su último día con partes (cuántos y a qué horas, bajas, cópulas y mudas con su %) y el alimento de su último día; por lote, descartes del día, biomasa, alimento (en tanques compartidos, por animales), huevos y N2, y desoves por 100 ♀—; sus PDF («🖨 PDF de todo» y el de cada sala o lote) en **tres presentaciones**, elegidas en ⚙️ Variables (usuario, 2026-10-04 y 2026-10-13): la **estándar** en tarjetas, la **tabulada** «como el Último parte» (por sala, su franja y la tabla de sus tanques con su total —un tanque de dos lotes es UNA fila—; los lotes en tablas por tema; totales sólo de lo que se suma, los % en «—»; A4 horizontal) y la **Administrativa**, como los reportes del MCP (A4 vertical; indicadores «del día» = el día más reciente de las salas del alcance; tablas compactas; discrepancias del libro; código verificador `MAD-SAL-AAAAMMDD-XXXXXX` por huella del contenido; firma «Responsable del turno»)—, y «🖨 Último parte»: el PDF del último parte de mortalidad registrado en cada sala (la ronda de hora más tardía de la fecha, con todos sus tanques y los vivos del libro); no escribe |
| 🔄 **Movimientos** | `Maduración Movimientos` | el **tramo** origen → destino y su **envío** (desde el 2026-11-04: el mismo día y la misma ruta pueden moverse animales más de una vez; las filas de antes conservan el ID sin envío) |
| 🥚 **Desoves** | `Maduración Lotes` | (fecha, lote, código genético) |
| 📋 **Inf. Supervisor** | `Maduración Mortalidad Desove` | (fecha, lote, código genético): mortalidad ♀ + una fila por revisión de nauplios |
| 🏁 **Fin de Ciclo** | `Maduración Fin de Ciclo` | (fecha, lote, motivo) y su **envío** (desde el 2026-11-09, como Movimientos: dos cierres del mismo lote y motivo el mismo día ya no se pisan; antes de enviar se pregunta «¿Cierre REPETIDO?»; las filas de antes conservan el ID sin envío) · Registro y sus pesos |
| 🧪 **Tratamientos** | `Maduración Tratamientos` | una fila por tarjeta: preventivo por lote o desinfección por área, y su **envío** (desde el 2026-11-09, como Movimientos: dos preventivos a los mismos lotes, o dos desinfecciones de la misma área, el mismo día ya no se pisan; antes de enviar se pregunta «¿Tratamiento REPETIDO?»; las filas de antes conservan el ID sin envío) |
| 🍤 **Alimentación** | `Maduración Alimentación` | (fecha, sala, tanque): agenda de tomas y ración calculada |
| 📦 **Insumos** | `Maduración Insumos` | (fecha, turno, producto, n.º de uso): lo consumido en cada turno, una fila por uso —el mismo producto puede ir dos veces con usos distintos—; volver a guardar un turno lo **reemplaza** entero (el GAS borra las filas de esa Fecha · Turno · Fecha hasta); 📊 Excel del día y de un rango, sólo con lo registrado (usuario, 2026-12-04). Sin 💾 ni 📜: lo guardado se trae de la cola o de la hoja; desde el 2026-12-10, ✏️ en la lista «Registrado desde este dispositivo» para editar un registro guardado (reemplaza ese día y turno) y una **«Fecha hasta»** opcional, en una columna DETRÁS del ID: vacía, un día; con fecha, un registro de todo el periodo. En el tablero es hoja DIARIA (se marca atrasada tras un día sin registro; un registro de periodo la deja al día hasta su «Fecha hasta», sin pasar de hoy: 2026-12-18) y se resume en 🔄 Manejo |
| 📈 **Broodstock** | `Maduración Broodstock` | (fecha de corte, piscina): la carga SEMANAL del Excel del área |
| 🦐 **Reproductivo** | `Maduración MATRIZ` · `Maduración Bitácora` · `Maduración Transferencias` | en la MATRIZ, un individuo con su cuaterna (Trovan · Piscina · Código genético · Lote); en la Bitácora y Transferencias, un evento por fila |
| 📷 **Fotos y Videos** | *(en el dispositivo)* | lo que se adjunta en el equipo: se borra solo a las 24 h |
| 🏠 **Salas** · 🛢️ **Tanques** | `Maduración Sala` · `Maduración Zonas` · `Maduración Tanques` | la grilla diaria; en Salas, también las zonas de desove y los reservorios: (fecha, zona, tanque), un reservorio sin tanque (2026-10-27); en Tanques, cada ronda de mortalidad es un **parte** con su hora |
| 📜 **Historial** | *(lo enviado desde ESTE equipo)* | cada envío de las fichas de formulario y de Salas/Tanques (con sus zonas, que van con el día de Salas): revisarlo, 📄 PDF, 🗑 y ✏️ corregirlo (ver «Las fichas de Maduración»); no escribe por sí mismo |

**Todas guardan un BORRADOR POR FECHA en el dispositivo (2026-09-15).** Salas y Tanques ya lo
hacían por ser grillas —su lista local lleva la fecha dentro de cada fila—; desde esa fecha las
siete fichas de formulario también. Se guardan hasta **30 FECHAS** por ficha (`MAD_BORR_MAX`), no 30 días: no
caducan con el tiempo; al guardar la 31.ª se olvida la fecha más antigua. Es lo tecleado en
ESE dispositivo, no lo que hay en la hoja. (📈 Broodstock no lleva borrador: no se teclea, se carga
un archivo que sigue en el equipo de quien lo sube.)

🔴 **Y la FECHA con algo tecleado (2026-09-24, decisión del usuario).** Cambiar la fecha escondía lo
tecleado bajo la anterior —«se borra todo»—, y en las siete fichas el borrador sólo se guardaba al
cambiar la fecha (no al cambiar de pestaña, como aquí se decía) y no volvía al abrirlas: recargar la
app lo perdía. Desde ese día, en las siete fichas y en las grillas de Salas y Tanques:
- lo tecleado se guarda **al teclear** y vuelve **al abrir** la ficha; una ficha sin tocar no se
  guarda nunca (pisaría el borrador de su día);
- al cambiar la fecha, si lo de pantalla es **trabajo nuevo** (su día no tenía nada guardado al
  abrirlo) y el día elegido tampoco tiene nada, **se lleva** al elegido; si no, **se pregunta**
  (Aceptar lo lleva; Cancelar lo deja en su día y enseña el elegido); sin teclear nada, la fecha
  enseña lo guardado de cada día, como antes;
- en las grillas, lo **ya enviado no se mueve** (la hoja lo tiene con su fecha), **ni lo que espera en la cola** ni lo
  que 🔄 está enviando en ese momento, que saldrá con la suya (2026-11-05, usuario: «No mover»): se dice y se queda en su
  día, con lo tecleado; en Tanques la ronda
  llevada es un **parte de ese día** —los partes cerrados son otras rondas y no cuentan como
  conflicto— y conserva la hora con que se abrió.

🔴 **Y la fecha que puso la APP en las grillas se renueva sola (2026-09-30, decisión del usuario).**
Salas y Tanques se pintan con la fecha que ya tiene su campo (un repintado no pierde el día elegido),
y con la app abierta de un día para otro la ronda de la mañana acababa guardada con la fecha de ayer.
Desde ese día, la fecha que puso la app —no la que alguien eligió— pasa a **hoy** al repintar la
grilla o al volver a la app, **desde las 02:00**: la lectura de las 0:00 de Salas, que se teclea
pasada la medianoche, sigue yendo al día que termina; por lo mismo, si la app se **abre o se
recarga** entre las 00:00 y las 02:00, la grilla arranca en el día que termina. No se mueve nada a
medio teclear; y en Tanques, un parte que quedó **abierto** del día anterior (el 🔄 lo envía sin
cerrarlo) se **cierra** al renovar —lo no enviado sigue pendiente, con su fecha y su hora—, para que
la ronda de la mañana no se escriba encima de la de la noche. Una fecha elegida a mano se respeta, y
la grilla dice **«⚠ no es hoy»** mientras su fecha no sea la de hoy.

🆕 **«Hoy» frente a la hora de internet (2026-10-15, usuario, pauta 2.12-B).** «Hoy» sale del reloj del equipo, y con
su DÍA mal puesto la grilla abría en ese día sin marcar nada. Con la app servida por HTTPS (Pages: el MCP y el
`index (8)` de los equipos), la cabecera `Date` de un HEAD al propio sitio da la hora real (`_relojMedir`, en
`engine.js`): a los 3 s de abrir y al volver a la app, como mucho cada 10 min; menos de 2 min de diferencia es ruido. Si
el día del equipo no es el real, **«⚠ no es hoy»** decide con el real y su título lo dice (`_madGridNoEsHoyHTML`); si el
reloj va desfasado **5 min o más**, un aviso —una vez por sesión— pide corregir la fecha y la hora del equipo. En
`file://` y en localhost no se mide y todo sigue como antes. ⚠ La CSP de `index (8)` lleva `'self'` en `connect-src`:
sin él, el HEAD se bloquea (happy-dom no aplica la CSP, las pruebas no lo ven).

En **🛢️ Tanques**, los pesos ♂ y ♀ **bajan por su columna**: al teclear uno se copia a las filas
de abajo que tengan animales vivos. Las observaciones sanitarias y operativas bajan igual (desde el
2026-10-28, también sólo a las filas con vivos; antes bajaban a todas). En Inf. Supervisor bajan la salinidad y la
temperatura de la Revisión de nauplios (allí, a todas las filas de abajo) y, desde el 2026-11-03, sus cinco variables
—Deformidad, Actividad, Hongos, Fototropismo y Aireación—, **que bajan sólo desde Entrada**, aunque Entrada esté vacía y se
elija en otra revisión. Se envía lo que se ve: una revisión que no se hizo se vacía a mano, y queda vacía aunque luego cambie
Entrada. Lo vigilan `mad-naup-baja.test.js` y su banco `mutar-mad-naup-baja`.
**Cambiar una fila que tenía el valor copiado sólo cambia ESA fila**: se marca en amarillo, no baja,
y las de abajo conservan el primer valor; corregir la primera arrastra sus copias, no las marcadas
(usuario, 2026-09-24). Lo que ya estaba —guardado, pegado o de antes de repintar— no se pisa nunca:
la bajada sólo rellena filas vacías o copias. Cada ronda de mortalidad
del día es un **PARTE** con su número y su **hora**, que pone el sistema al abrirlo y es la misma para
todos sus tanques: guardar otra vez el mismo parte no lo duplica, y el último del día se puede reabrir.
Sólo el último, sin otro abierto y desde el dispositivo que lo registró: uno anterior se corrige en la
hoja (decisión del usuario, 2026-09-18).
La hora va en la llave del GAS, así que se guarda como TEXTO (Sheets convierte «08:30» en una hora).
*(2026-09-30, usuarios: «partes duplicados en la hoja».)* El número de parte lo cuenta **cada dispositivo**
(y la app de Pages e `index (8)` son dos, aunque los dos se abran por HTTPS), así que la misma ronda dada desde dos llega con
dos partes. Antes de enviar Tanques (☁️ o 🔄), la app lee la hoja fresca y, si el mismo tanque ya tiene
las mismas bajas —o las mismas cópulas y muda— en **otro** parte de la última hora, **pregunta**;
«Cancelar» lo deja pendiente sin borrar nada. «↩ Recuperar» ya no reinyecta lo guardado, y una fila
enviada no vuelve a pendiente si no cambió. En `index (8)` como archivo sólo se puede leer por el GAS,
que tarda ~35 s: con el tope de 15 s el aviso no llega a salir y se envía como antes.
*(2026-09-30, noche, decisión del usuario.)* En la grilla, **borrar una cifra la corrige**: en el parte que se
está pintando, una celda vaciada se guarda vaciada —las de conteo (muertes, descartes, cópulas, muda) como
**0**, que corrige también en la hoja un parte ya enviado; pesos y observaciones, vacíos (en un parte ya
enviado, la hoja conserva el valor anterior: se corrige allí)—; antes, tras un autoguardado, la cifra
borrada se seguía enviando. Y **«🗑 Borrar sala» borra sólo lo NO enviado**: lo enviado se conserva y su
parte, si seguía abierto, se cierra; la numeración sigue, y para corregirlo está «✏️ Reabrir el parte».
*(2026-10-01, auditoría de Maduración.)* Si el parte que pinta la grilla **ya se envió** (el 🔄 lo envía sin
cerrarlo), la grilla lo **avisa**: lo que se teclee lo corrige; para una ronda nueva, 💾 primero. Y en
**🏠 Salas**, borrar una lectura también la corrige; si esa fila ya estaba en la hoja, la app avisa de que
allí sigue (el GAS no vacía celdas) para borrarla a mano.
En **🏠 Salas**, la columna `RAS` dice **en qué porcentaje** usa el RAS esa sala (`No`, `10%` …
`100%`); lo que falta hasta el 100 es agua de playa y no se anota.
*(2026-12-21.)* En **🏠 Salas** el **oxígeno se toma cada 2 horas**, como la temperatura (02:00 … 00:00), en
las salas y en las zonas de desove y reservorios. En las hojas `Maduración Sala` y `Maduración Zonas`, las
cuatro columnas de antes (`Oxígeno 06:00`, `12:00`, `18:00`, `00:00`) **no se movieron**: las ocho nuevas van al
final (Sala, 54 columnas; Zonas, 27), porque las llaves son por posición. Por eso el GAS subió
`LIMITS.mad.maxCols` a 60. En pantalla y en el PDF van en el orden de la hora; el tablero las lee por su
nombre, y en el detalle de una sala, «Período» dibuja el **mínimo, el promedio y el máximo** de cada día. Las
zonas suman **Reservorio 3** (bajo el 2) y **Torre** (bajo RAS), por área y sin tanque, como los reservorios.
*(2026-12-22.)* **📋 Copiar Wsp** (en 🏠 Salas) copia lo que está en pantalla. Por sala, va la última hora con
temperatura del tanque, con su Entrada y su Ambiente, y el último O₂ del día. Debajo va **«Áreas extras: (C; O2)»**:
Playa, Colector 1 (RAS), Reservorio 1 y 2, Colector 3 (RAS) y Torre, en ese orden, una línea por área con «temperatura; oxígeno». Se toman con la
misma regla que las salas; si su hora no es la de la cabecera, va al lado, y la lectura que falta sale «—». El área
Ambiente y los tanques de las salas de desove no salen. El aviso dice qué sala o área no está guardada o sincronizada, y
(2026-12-25) qué temperatura u oxígeno está fuera de rango y por eso no va en el mensaje: un O₂ que no esté entre 2,5 y 10
mg/L tampoco se guarda, como la temperatura que no esté entre 20 y 36 °C (límites del 2026-12-29, usuario; antes, 0–20 y 0–40),
en las salas, las zonas de desove y los reservorios. El 📋 Copiar Wsp de 🛢 Tanques, con
«Temperaturas de Salas» marcado, lleva las mismas áreas extras, leídas de la hoja «Maduración Zonas».
La temperatura de **entrada** y la del **ambiente** se ven en el tablero, en el detalle de cada sala: dos líneas más en
«Temperatura por hora» del día, sin semáforo porque no tienen rango (2026-12-31, usuario; antes, en ningún tablero).
**📋 Copiar Wsp de 📥 Ingreso, 🔀 Movimientos y 🥚 Desoves** (`madIngCopiarWsp`, `madMovCopiarWsp`, `madDesCopiarWsp`): al revés que el
de Salas, no copian la pantalla, sino lo que hay en la HOJA de la fecha de la ficha; sin conexión no copian nada, y si quedan filas de ese
día en la cola del equipo, el aviso dice cuántas no salen. Ingreso va por lote (piscinas, machos y hembras con su peso promedio, dónde
quedaron); Movimientos, uno por línea con su motivo y el total; Desoves, por lote, con los N2 y N5 contados ese día, su fertilidad (N2 ÷
huevos) y los nauplios por hembra (N5 ÷ desoves). El de 🛢 Tanques deja marcar qué bloques lleva y recuerda la última elección.
**📊 Informe de mortalidad en Excel** (en ⚖️ Saldo, `madInfDescargar`): un mes o un rango de hasta 93 días que ya haya terminado; propone el
último mes completo. Trae una tabla por día, el resumen del periodo y la hoja «Control», que dice los ajustes que hizo (tanques que se
vacían, partes repetidos, reorganizaciones de sala) y compara el cierre con el último censo.
*(2026-12-22.)* En las zonas, **Reservorio 3** pasó a llamarse **Colector 3 (RAS)** y **RAS**, **Colector 1 (RAS)**,
cada una en su puesto; la fila **Ambiente** se quitó de la grilla. La hoja no se tocó: lo guardado con «RAS» se lee
como «Colector 1 (RAS)» y lo guardado con «Reservorio 3» (el 22-12 por la mañana, desde una tablet aún sin
actualizar), como «Colector 3 (RAS)», en el tablero y en lo guardado en el equipo (si así quedan dos filas del mismo día,
se juntan en una). Los días de «Ambiente» siguen saliendo en el tablero, al final. El GAS no cambia: no conoce los
nombres de las zonas.

**🍤 Alimentación** es la única ficha que no registra lo ocurrido sino lo que hay que dar: por
sala se define una agenda de tomas (hora · alimento · % de biomasa) y la ración sale de
`biomasa (♀+♂) × % ÷ 100`, con los animales del libro mayor y el peso de la biometría de
Tanques del lote en ese tanque (si no hay, la última de esos lotes en el tanque donde estaban —desde el
2026-10-25: un lote movido lleva su peso—; si tampoco, del Ingreso ponderado; y siempre se puede teclear
a mano). Esos mismos pesos de referencia son los de la carga de cada tanque, las columnas de pesos de 🛢 Tanques
y 🏠 Salas, el peso del lote en el Saldo (ponderado por sus animales en cada tanque) y las biomasas del tablero. La agenda se comparte por la columna `Tomas` de la última fila de la sala, así que
un dispositivo que lee la hoja adopta la del resto salvo que tenga cambios sin guardar.
Como las demás, sólo envía al **GAS de esta app** (compara el sello): sin él calcula pero no envía.

**📈 Broodstock** es la única ficha de **carga masiva**: no se teclea, se elige el Excel semanal del
área. El lector va **por cabecera, no por posición** —la plantilla de julio no tiene «Camaronera» y la
de septiembre sí: por posición, el código genético acabaría en «Camaronera» sin un error—. La fecha de
corte es la de **A3** (no el nombre de la hoja); del bloque de pesos salen el ÚLTIMO peso con la fecha
de su columna y el de la columna anterior, que da el incremento de **una** semana; la sobrevivencia en
fracción pasa a %, y un «120.pl» son **Pl/g**, no gramos. Densidad, días, edad, incremento y crecimiento
se RECALCULAN. Un libro trae una hoja por semana: se marca sólo la más reciente (el histórico de julio
**no se carga**: decisión del usuario). Subir otra vez la misma semana **reemplaza** las filas de las
piscinas que vienen con datos; las que no vienen, o vienen sin datos productivos, **ni se borran ni se
suben**. Decisiones del usuario del 2026-09-18:
- Las **notas de debajo de la tabla** van a la **Observación de las piscinas que nombran** (por número
  entero y sólo piscinas de esa tabla; a una piscina sin datos, no). Se leen sólo en el ancho de la tabla:
  los libros de julio traen a la derecha bloques auxiliares de cálculo que no son notas.
- El origen de julio con la camaronera pegada («902 ch», «903ch») se separa en **piscina de origen** y
  **camaronera** (`MAD_BS_SUFIJO_CAMARONERA`: «ch» = Chongón). No pisa una camaronera que venga en su
  columna, y un sufijo que no esté en la tabla no se adivina. El área ya trae las dos columnas por separado
  (comprobado en la hoja el 2026-10-28: ningún origen con «ch»); el puente se conserva como red (usuario, `6fa1eff`).
- Una última columna de pesos distinta del corte **se avisa**, no bloquea.
- Sube el Excel **cualquiera que entre al módulo de Maduración**.

**El Saldo estima la carga de cada tanque:** la **métrica en g/m²** —la biomasa (♀ + ♂ con los pesos de
referencia del tanque, los de la ración) entre el ÁREA del tanque (`MAD_TANQUE_AREA_M2`: una por sala, y la Sala 5 tanque a tanque)— y la
**volumétrica en kg/m³**, entre las toneladas de un tanque de su sala. Sin área o sin pesos, vacía.
(La Sala 5 lleva 13 t en todos sus tanques, también en los de 27 m²: confirmado por el usuario el 2026-09-18.)

**El libro mayor** (`src/views/registros/lib/mad-libro.js` + su gemelo inline) responde
*«¿cuántos animales hay vivos ahora en cada tanque y en cada lote?»*. Nadie teclea un saldo:
se DEDUCE de `+ ingreso − bajas ± movimientos − la diferencia de un cierre Total`: lo que declara
🏁 Fin de Ciclo es sólo registro, porque esos animales ya salen por las bajas (muertos y descartes)
de los partes de 🛢 Tanques. El objetivo no es que la
cifra cuadre siempre, sino que **cuando no cuadre se vea el mismo día**. Con la opción
`hasta`, el libro se construye **al cierre de un día**: es lo que usa «🔄 Proponer estado» de
Salas, que propone —y al guardar escribe— el estado de la fecha elegida en la ficha.
Una sala **sin animales** es `Desinfección`, y en «Estado por lote» dice sólo
`sin ingreso - Desinfección`; una en producción con los animales **agrupados** en la mitad de sus
tanques o menos es `Desinfección - Producción agrupada` en las dos columnas; si no, el desglose
por lote (usuario, 2026-09-14 y 2026-09-24). Son estados de la SALA, nunca de un lote. Una sala que
el libro **no conoce** no se toca: sus dos columnas se quedan como estaban.
«🔄 Ver saldo de los orígenes» de Movimientos y «🔄 Ver vivos» de Tanques dicen lo mismo de cada
tanque —una sola función escribe las dos celdas—: **el lote o lotes que lo ocupan, delante de las
cifras** —`AB · 12♂ 34♀ · 46`; mezclado, `BA+BC · …`, el nombre de la columna «Lote(s)» del
Saldo— (usuario, 2026-09-24). Un tanque vaciado no lo ocupa nadie: `0♂ 0♀ · 0`.
Detrás de los lotes, **la piscina de origen** (usuario, 2026-11-09): `AB+AC (101,101) · 12♂ 34♀ · 46`, una por
lote y en su orden, aunque se repita; un lote con dos piscinas en el tanque, unidas por «/» (`AB+AC (101/102,103)`).
Sale del Ingreso por **lote y código genético** (`madPiscinasDeTanque`), porque un mismo lote puede venir de dos
piscinas y el libro sigue a cada tanque por lote y código; la que el Ingreso no conoce sale `?`. La referencia
guardada la lleva; una guardada antes de este cambio enseña los lotes solos hasta el próximo 🔄.
🔒 **En Tanques, un tanque SIN ANIMALES se bloquea** (usuario, 2026-10-04): con la referencia de vivos que haya —la de 🔄 o
la última guardada en el equipo, aunque sea de otro día—, un tanque con 0 vivos o «sin ingreso» va en rojo y con sus casillas
deshabilitadas; tras un ingreso o una transferencia, 🔄 Ver vivos con cantidad lo habilita. Sin desbloqueo a mano; sólo en la
fecha de hoy (también entre las 00:00 y las 02:00, el día de trabajo de la grilla); un tanque que ya trae cifras no se
bloquea (va en ámbar, avisado); y sin referencia o con el libro incompleto no se bloquea nada (`_madTqAplicarBloqueo`).
📊 **«Partes del día · todas las salas»** (usuario, 2026-10-13): tras 🔄 Ver vivos, debajo de la grilla de Tanques, cada
parte que llegó a la hoja ese día —sala, parte, hora y tanques— con sus seis cifras (muertos, descarte, cópulas y muda),
el total de cada sala con cuántos partes se enviaron y el total del día, como el «Resumen general» de Alimentación. Sale
de las mismas filas que acaba de leer el libro y la fecha es la de la grilla; lo de este dispositivo sin enviar se avisa
aparte; 🖨 PDF con la misma tabla.

🔑 Dos reglas que explican casi todo el diseño y no se deducen del código:

- **Es cronológico, no una suma.** En un tanque mezclado la mortalidad se reparte entre sus
  lotes en proporción a los vivos **de ese día**, así que el peso de hoy depende del
  resultado de ayer. Aplanar por tipo da números plausibles y equivocados.
- **Movimientos y Desoves no dicen de qué lote salió cada animal, y es deliberado.** En un
  tanque mezclado nadie lo sabe, y las copuladas de un desove se juntan en un pool de varios
  tanques. Lo deduce el libro; inventarlo sería registrar lo que no se midió.
- **La cuarentena es de cada SALA (2026-09-14).** Un lote puede estar en varias salas —en
  tanques distintos, salvo mezcla o agrupación— y una sala tener varios lotes. Cada (lote, sala)
  lleva su reloj: el ingreso lo reinicia en su sala, la cópula lo rompe en su sala y el cierre es
  del lote entero. Lo que se mueve a otra sala lleva su reloj; si el lote ya estaba allí, manda la
  cuarentena que termina más tarde. El Saldo da `Mixto` a un lote cuyas salas no coinciden y dice
  el estado de cada una. **Dos lotes en un mismo tanque sólo por mezcla o agrupación (D13):** con
  el libro leído, Ingreso marca en ámbar los tanques con otro lote vivo y Revisar/Guardar lo avisan,
  igual que Movimientos con un tramo de tipo Transferencia hacia un tanque con otro lote (aviso, no error;
  al corregir una Transferencia ya guardada no cuenta la fila que el envío reemplaza).
  **La capacidad de un tanque (2026-10-23, usuario):** su área × 15 animales/m², la densidad máxima del semáforo del
  tablero, sin tabla aparte (`capacidadTanque`). Revisar/Guardar del Ingreso avisan si lo que entra la pasa y, con el libro
  leído, si la pasa sumando lo ya vivo de OTROS lotes (`avisosDeCapacidad`; aviso, no error). ⚖️ Repartir sigue por conteo.
  **Un cierre es siempre del lote entero**, esté en una o en varias salas: la columna «Sala» que D14
  le dio al Parcial (2026-09-14) se quitó el 2026-10-09 (usuario: «un lote puede estar en distintas
  salas y al final se agrupan»), de la ficha, de la llave, del libro y de la firma del GAS, antes de
  que la hoja existiera. **Ningún cierre resta lo que declara**: el Total cierra el lote y anota
  como **diferencia** lo que el libro aún tenga tras los partes del día, y el cuadre de 🧬 Lotes lo
  enseña aparte («Registrado en Fin de Ciclo», fuera de la resta). Los **pesos** (promedio y total de machos y hembras) son del registro entero —se
  pesan juntos todos los lotes— y se escriben iguales en cada fila con el mismo **«Registro»** (un
  identificador por formulario): para no multiplicarlos, se leen una vez por Registro.

⚠ **Las llaves del GAS mandan sobre el diseño de estas hojas.** `Maduración Sala`,
`Tanques` y `Lotes` se identifican por POSICIÓN (`[0,1]`, `[0,1,2,13,14]` —Fecha, Sala, Tanque,
Hora y Parte— y `[0,1,2]`), igual que `Broodstock` (`[0,1]`, Fecha de corte · Piscina, que además
REEMPLAZA en vez de fundir) y `Zonas` (`[0,1,2]`, Fecha · Zona · Tanque, desde el 2026-10-27), así que mover una columna de las primeras destruye datos en cada
sincronización; `Ingreso`, `Movimientos` y `Fin de Ciclo` van por la columna `ID`, que el GAS
localiza por su cabecera.
✅ **P12 (2026-09-20): `Maduración Tanques` YA NO conserva las tres columnas vacías.** Durante meses
llevó `Lote` y las dos `Población inicial` viajando en blanco porque quitarlas habría corrido la
llave; se retiraron **en el mismo cambio** que bajó `madKeyCols` de `[0,1,3,16,17]` a `[0,1,2,13,14]`,
movió la firma de la columna 15 a la 12 y el formato de la `Hora` de la 17 a la 14. El cliente y el
`Code.gs` emiten las **15**, y el 2026-09-21 se desplegó el GAS y se recortó la hoja: comprobado después,
la cabecera es la del código, los datos no se corrieron y la `Hora` sigue siendo texto. Cómo está hoy
lo dice `estado-maduracion.mjs`. 🔑 La cifra de esta línea es la del código: `madKeyCols` en `GAS/Code.gs`.

🛡 **Y como se escriben por posición, el GAS comprueba el esquema antes de escribir.** En las
hojas del registro operativo y en las dos de 🔧 Mantenimiento que escribe la app (`MAD_ESQUEMA_VIGILADO`; éstas, desde el
2026-10-29, porque pueden nacer de pegar a mano los `.tsv` de la importación; también en `Insumos Algas` y `Equipos AsT`, desde que nacieron; y Zonas y Broodstock desde el 2026-11-08,
GAS `a1873bf5f9c9`, que hasta entonces sólo tenían su firma de dos columnas), si una cabecera del envío no coincide con la de la hoja en
su misma posición, `doPost` responde «Esquema desactualizado» y **no toca nada**. Existe porque
estas hojas cambiaron de columnas y siguen vivos clientes con el esquema anterior: sin la
guarda, un guardado de Tanques desde uno de ellos corría una columna todo lo que va detrás de
«Tanque» con respuesta «ok». Que el envío traiga **menos** columnas no es un desfase (le falta
el final, no está corrida). Lo prueba `mad-gas-dopost.test.js`, que ejecuta el `Code.gs`
entero con una hoja de Google simulada.

### 🧪 Lab. Algas · Insumos por corrida (2026-12-04)

Pestaña **🧪 Insumos** del módulo Lab. Algas, al lado de la 📑 Bitácora. Lleva a la app el libro «ALGAS Químicos.xlsx»:
de los **días de entrega** (fundas de producción, masivos Tw y Tt, premasivos y sus toneladas) y las
**dosis** (vienen las del Excel y se cambian por corrida) calcula lo previsto de **Cepas, Fundas, Masivos, Premasivos y
PBR** (Premasivos desde el 2026-12-10: la fórmula de masivos con las mismas dosis por tonelada, en su propio bloque; el
Total suma los cinco), y compara las últimas corridas de la hoja (⬇ Cargar trae cualquiera). Desde el 2026-12-07 no hay
«Real» ni diferencia (el Excel no los tiene): la columna «Real» sigue en la hoja, vacía, para no cambiar el GAS; el PBR va
con UNA casilla de toneladas por corrida, y una corrida nueva arranca con las dosis de la última guardada de los mismos
módulos. Desde el 2026-12-10, el «Sulfato de hierro» es **Cloruro férrico**, dos productos: G.A. en Cepas y G.T. en Fundas
(lo guardado antes se lee según su bloque). Desde el 2026-12-25, **grado técnico (G.T.) y grado puro (G.A.)** van separados en las
dosis de Fundas y en los totales y los Excel: nitrato, fosfato, metasilicato y cloruro férrico son G.A. en Cepas y G.T. en lo demás, y
las vitaminas, G.A.; y Fundas tiene dosis nuevas (nitrato y fosfato en soluciones separadas, thiosulfato por funda y un adicional del
10 % en cada solución, en vez de 200 mL fijos). Una corrida guardada con las dosis de antes se reabre con su fórmula
(`algInsEsDeAntes`); una nueva toma las de ahora (`algInsParamsAlDia`). Desde el 2026-12-11 la corrida tiene un **periodo opcional**: la Fecha es el
inicio y **«Fecha hasta»** el final, en una columna nueva DETRÁS del ID que el GAS añade solo. 📊 Excel de la corrida
(Resumen + una hoja por bloque) y de varias corridas. Se guarda en **`Insumos Algas`**: una fila por dato (días, dosis y
resultados), llave = Corrida —volver a guardarla la **reemplaza** entera—. Lo tecleado vive en un borrador del dispositivo
hasta empezar otra corrida.
**No sale en ningún tablero, a propósito** (2026-12-31, usuario: «Esperar a validarla»): la vista Algas la enseñará cuando la ficha
lleve unas corridas en uso real.
**Corregir una corrida ya guardada** (2026-12-21): la 📑 Bitácora lista, debajo de los registros de Lab_Algas, las corridas
de la hoja del **último mes** (`algInsDelUltimoMes`: su «Fecha hasta», o su Fecha, a 30 días o menos), de cualquier equipo
—se leen de la hoja, así que necesita señal—. **✏️ Editar** vuelve a leer la hoja (2026-12-24: sin señal no abre) y la abre en 🧪 Insumos con sus dosis guardadas (la que no trae, la
del Excel de sus módulos) y Guardar la reemplaza entera; si esa corrida tiene un envío en la cola del equipo, se abre ése.
El modelo vive en `public/registros/engine.js` y, idéntico, en `src/views/registros/lib/algas-insumos.model.js`
(`algas-insumos.paridad.test.js` exige que sean el mismo texto). Las reglas que se apartan del Excel las decidió el
usuario (Cepas con el llenado de cada frasco; días variables; metasilicato sólo en la parte Tw; matrices enteras; y, desde
el 2026-12-07, las dosis de masivos × las toneladas de PBR de la corrida, en vez de las toneladas aparte para la
desinfección del primer diseño): están en la cabecera del modelo, con la fecha de cada cambio.

## Arquitectura

> Este árbol es una **guía de lectura**, no un inventario. La lista viva sale de
> `ls src/core src/ui src/views` — se comprueba en segundos y no caduca. *(Se advierte
> porque caducó: llegó a listar 8 vistas de 9, 7 módulos de `core/` de 11 y 2 de `ui/` de 5,
> y omitía entera la PWA.)*

```
src/
  main.js                  Entry: registra vistas, monta el shell y arranca el refresco (el libro se pide al elegir rol)
  config.js                URL del Sheet, timeouts, umbrales de semáforo, orden de estadios
  styles/                  tokens.css (diseño + tema oscuro) · base.css · app.css
  core/                    ── Capa de datos (sin DOM, reutilizable y testeable) ──
    store.js               Estado central + bus de eventos
    dates.js               parseAnyDate (serial Excel, dd/mm/yyyy, ISO) + formato es-EC
    fields.js              Acceso tolerante a cabeceras, estadio, mortalidad derivada
    format.js              Formato numérico + semáforos
    sheets.js              Motor Google Sheets: cada hoja por su CSV primero; el libro XLSX y el
                           respaldo hoja a hoja, si no llega completo; clasificación de pestañas
    sheets.worker.js       La descarga y la lectura del libro (y su respaldo) en un Web Worker
    sheets.lector.js       El cliente de ese Worker (lo registra main.js); sin él, se lee en la página
    csvLector.js           Lector propio del CSV de exportación (el algoritmo de SheetJS, sin el libro)
    libroGuardado.js       El último libro leído, en IndexedDB: abre al instante y caduca a los 7 días
    marcaLibro.js          ¿Cambió el libro desde la última descarga? (la consulta ligera, otro GAS)
    refresh.js             Auto-refresco silencioso con fingerprint e inactividad
    charts.js              Registro central de Chart.js + destrucción gestionada
    prodCalendar.js        Calendario de producción: el «mes interno» como rango de corridas
    proyeccion.js          La proyección de población y supervivencia, UNA regla: por días y sin subir nunca (A24)
    aguaColor.js           Color del agua → tono, clasificación y mensaje (espejo de la ficha)
    trovan.js              Identidad de un Trovan ID — definición ÚNICA (escritura y lectura)
    util.js                Helpers puros compartidos (avg, natCmp, fmtPct)
  ui/
    router.js              Registro y conmutación de vistas
    shell.js               Cabecera, menú lateral (drawer), roles, filtro de fecha global, loader
    modal.js               Diálogos accesibles compartidos (role/aria, foco atrapado)
    modalEscape.js         Cierre con Escape, uniforme para todas las vistas
    toast.js               Aviso efímero no bloqueante (sustituye a window.alert)
    accesoRol.js           Rol por enlace (`?rol=gerencia`) y el rol RECORDADO en el equipo
    versionNueva.js        La franja «versión nueva» cuando lo publicado es otro build (`version.json`)
    vistaDiferida.js       El registro de una vista que se baja AL ABRIRLA (`diferida`)
  views/
    supervisor/            Ejecutiva · módulo · tanque · larvia · despacho · traslado · omtex · compareTanks
    larvicultura/          Radar, evolución, heatmap, registros, ICL, ranking, modales
    revisiones/            Calidad, morfología, treemap, Sankey, cobertura
    algas/                 Subvistas por sistema, curva, fisicoquímicos, índices, export
    visitante/             Resumen mensual en lenguaje llano + microalgas + producción de Maduración
    biomolecular/          D3 (heatmap/treemap/swarm/sankey/E.D.T.) + reporte + export
    microbiologia/         data.js (capa pura) · index.js · petri.js (placa de agar SVG)
    maduracion/            🧬 Microchips (el REPRODUCTIVO, por Trovan) y el TABLERO del registro
                           OPERATIVO (operativo.*) · ⚠ sus FICHAS de captura NO están aquí: ver engine.js
    planta/                🏭 Gerencia: maqueta 3D (escena.js, three.js) · 📊 Análisis sin 3D (analisis.js) ·
                           🦐 Broodstock, el mapa de sus piscinas (broodstock.js, con su plano piscinas.js) ·
                           textos (lo que dicen ambos) · meta · plano · estado · cifras · qr/ (acceso)
    registros/             Fichas nativas (lib/ + fichas/) sobre el motor engine.js
                           lib/ tiene los esquemas y el LIBRO MAYOR de Maduración, con su
                           prueba de paridad contra el gemelo inline del monolito
    clima/                 🌦 La pastilla «Hoy» y su modal Día/Mes (clima.js), de las hojas del script de
                           clima (clima.data.js, puro); la pintan Supervisor, Larvicultura, Algas y Maduración
    calidad/               🔎 Sus secciones (index.js) · 🧰 Equipos: equipos.view.js y equipos.data.js (puro)
    mantenimiento/         🔧 Los blowers: semáforo, lecturas, indicadores e historial (mantenimiento.data.js,
                           puro); su ficha de captura está en engine.js (módulo 16 de 📝 Registros)
  sw.test.js               Ejerce las reglas de enrutado de public/sw.js en un ámbito falso
public/
  registros/engine.js      Monolito heredado de las fichas (se estrangula gradualmente)
                           ⚠ ÚNICO sitio donde vive la INTERFAZ del registro operativo de
                           Maduración (todas sus fichas: la lista viva es MAD_TABS). Su
                           cálculo sí tiene gemelo en src/
  vendor/                  SheetJS y D3, servidos desde aquí (no por CDN)
  sw.js                    Service worker: la app arranca y captura SIN CONEXIÓN
  manifest.webmanifest     PWA instalable (standalone) + icons/ 192 · 512 · maskable
GAS/
  Code.gs                  El GAS del Registro (las fichas escriben por él; su sello, GAS_VERSION)
  Clima.gs                 «MCP · clima», un Apps Script APARTE: escribe «Clima» y «Clima horas» (su sello, CLIMA_VERSION)
  ConsultaLigera.gs        «MCP · consulta ligera», otro APARTE: la fecha de modificación del libro (ver «Consulta ligera»)
```

### La PWA no es un adorno: es lo que permite capturar en campo

La vista **Registros** se usa de noche y en carretera, donde no hay señal. `public/sw.js`
sirve el shell desde caché y la cola de sincronización se vacía al recuperar cobertura.
Dos consecuencias que conviene tener presentes al desplegar:

- **El service worker es el único código del proyecto capaz de dejar a alguien viendo una
  versión ANTIGUA durante días sin que nadie se entere.** Por eso se prueba de verdad
  (`src/sw.test.js` lo carga en un ámbito falso y comprueba qué hace con cada petición).
  «Está desplegado» y «los dispositivos lo ven» **no son la misma afirmación**.
- Los `assets/` de Vite llevan hash, así que no pueden escribirse a mano en el precache:
  el worker los deduce leyendo el `index.html` que acaba de guardar (`assetsDelShell`).
  Gracias a eso la app arranca sin conexión **a la primera carga, no a la segunda**.
- Los bloques **diferidos** (Registros, Biología Molecular, el tablero de Maduración, el Worker
  de lectura del libro y, desde el 2026-10-23, las siete vistas de cada día —`ui/vistaDiferida.js`: la
  pantalla de roles bajaba 1 053,7 kB de JavaScript y ahora 255,6—, más 🔧 Mantenimiento desde el 2026-10-28) no salen en `index.html`: el build escribe la lista de TODO `assets/`
  en `precache-assets.json` (`vite.config.js · listaDePrecache`) y el worker los guarda también
  al instalarse (`assetsDelBuild`, 2026-10-01). Sin eso, tras un despliegue, un equipo que no
  abriera Registros con red no podía abrirlo sin señal. La lista sale del bundle DEFINITIVO (`generateBundle` con
  `order: 'post'`, 2026-10-03): antes se escribía antes de que `vite:css-post` borrara los trozos de sólo-CSS, y
  anunciaba un `leaflet-*.js` que no existía (404 en Pages). Y la build FALLA si el bloque de un `import('./views/…')`
  de `main.js` (salvo Planta y el QR) no está en esa lista (`vite.config.js · vistasEnLaPrecarga`, 2026-10-24): una
  fusión de Rollup o una exclusión mal escrita ya no la deja fuera en silencio.
- **La instalación tiene tope: 3 min** (`TOPE_INSTALACION`, 2026-10-01). El navegador da por
  fallida una instalación que pasa de 5 min y BORRA el registro: con señal pésima el equipo se
  quedaba sin modo sin conexión (medido en la app publicada; reproducido en local con una descarga
  colgada: sin registro a los 306 s). Al cumplirse, se cortan las descargas en vuelo —todas las
  peticiones de la instalación llevan esa señal: después no sale ninguna más— y se instala con lo
  guardado; lo que falte lo guarda el `fetch` cuando se pida con red. Además pide con
  `cache: 'no-cache'`: revalida con el ETag (304) lo que la página acaba de bajar en vez de
  repetirlo (medido en local, sin compresión, a 40 KB/s: 2,9 MB en vez de 5,2), y no vuelve a
  pedir los `assets/` que ya guardó un intento anterior.
- **Una pestaña o una PWA abierta se entera de la versión nueva** (B1, 2026-10-19). Antes seguía con el código con
  el que se abrió hasta recargar, y una PWA en el celular casi nunca se recarga. El build sella su huella en tres sitios
  (`vite.config.js`, plugin `mcp-huella-build`): la `<meta name="mcp-build">` de `index.html`, la línea `BUILD` de
  `sw.js` —así `sw.js` cambia con cada build y el navegador instala el nuevo, con sus bloques— y `version.json`. La
  página (`ui/versionNueva.js`) pregunta por `version.json` al volver a primer plano, al recuperar la red y cada 30 min;
  si es otro build, una franja lo dice con «Recargar» y ×. **No recarga sola**: Registros puede tener algo a medio
  escribir. ⚠ Si falta la `<meta>` o la línea `BUILD`, `vite build` falla a propósito. Dos builds del mismo código
  salen idénticos byte a byte. `index (8)` no tiene nada de esto: una pestaña abierta no se entera de un reparto nuevo,
  y se queda así (decisión del usuario, 2026-10-22).
  Y el motor de Registros no se mezcla con el de otro build (pauta 5, 2026-10-22). `engine.js` va aparte del bundle, que
  trae el shell de la vista: una pestaña abierta antes de un despliegue montaba el shell viejo con el motor nuevo. Antes
  de cargarlo por primera vez, Registros pregunta por `version.json` (como mucho 3 s). Si lo publicado es otro build, no
  lo carga: pide recargar, y «Abrir igualmente» lo carga tal cual. Y el service worker revalida lo «red primero»
  (`no-cache`): Pages sirve todo con `max-age=600`, y en los 10 min siguientes a un despliegue el navegador daba el
  `engine.js` viejo sin preguntar (comprobado en Chrome con un servidor como Pages). Con `no-cache` el navegador pregunta
  con su ETag: si no cambió, la respuesta es un 304 sin cuerpo.

## Flujo de datos (Google Sheets)

0. **Arranque sin espera** (2026-10-01): la pantalla de roles responde al instante; el libro se
   pide al entrar en la PRIMERA vista que lo necesita (todas salvo Registros, que declara
   `necesitaLibro: false` y lee lo suyo por el GAS) y, mientras llega, esa vista enseña un aviso
   de carga —o el fallo, con ⟳— (`router.js · viewNeedsBook`, `refresh.js · asegurarLibro`).
   SheetJS va con `defer` y D3 se carga al abrir Biología Molecular (`main.js · cargarD3`).
   Mientras se ve la entrada no hay pestaña ☰ ni menú lateral (`.app.is-entry`, en `shell.js`).
   **Libro guardado en el equipo** (P4, 2026-10-01): el Worker deja el último libro leído en
   IndexedDB (`core/libroGuardado.js`: sólo las hojas que cambiaron, meta en la misma
   transacción; sólo un libro que llegó COMPLETO —por el CSV de exportación de cada hoja o todo por XLSX—, ver el paso 1) y la primera
   vista que lo necesita lo enseña AL INSTANTE —medido: 0,6 s en vez de
   23 s, también sin señal— con «datos de las hh:mm · actualizando…», y se revalida en el acto
   (aplica en reposo). **Caduca a los 7 días** (decisión del usuario): más viejo, no se usa y se
   borra. Una descarga que llega vacía (sin señal) cuenta como fallo: se conservan los datos.
   **La primera carga dice cómo va** (2026-10-03): el Worker cuenta lo que baja y avisa cuando empieza a leer, y el
   aviso de carga y la píldora lo enseñan (`textoProgreso`, en `core/sheets.js`: «Descargando las hojas… 12 de 44» por el
   CSV de cada hoja —desde el 2026-10-11— o, por el XLSX entero, «Descargando el libro… 7,7 MB» → «Leyendo el libro (13,1 MB)…»), con la explicación de que la primera vez en un equipo tarda y después abre al
   instante con lo guardado. Los refrescos no avisan.
   **Sin congelar al llegar los datos** (2026-10-06): el Worker envía cada hoja que cambió en su PROPIO mensaje
   (`{ id, hoja, filas }` y al final `{ id, ok, orden, huellas }`; `sheets.worker.js · responder`) y el lector las junta
   en `cambiadas` (SIEMPRE, vacía si no cambió ninguna: sin ella, cada refresco sin cambios fallaba —corregido el 07-10—).
   La página deserializa cada mensaje al leerlo, y con todas en uno solo eran ~600 ms seguidos en
   escritorio (×4 en celular). 🏭 Planta, además, calcula por partes cediendo el turno (producción, cada módulo,
   maduración, cronograma) y pinta al acabar; desde el 2026-10-07, con datos ya a la vista, sólo AVISA y recalcula al
   tocar «Actualizar» (en celular ×4 el recálculo eran ~4 s de los ~8 s de bloqueo de cada refresco). Medido: la tarea más larga al llegar los datos, 1,78 → 0,28 s en escritorio
   y ~8,9 → ~1,2 s en celular ×4.
   **Consulta ligera antes de cada refresco** (2026-10-07): el ciclo de 5 min pregunta primero la fecha de modificación
   del libro en Drive (`core/marcaLibro.js`, `CONSULTA_CAMBIOS` en `config.js`) y, si es la misma que la de la última
   descarga procesada, no vuelve a descargar el libro. La da un Apps Script APARTE, «MCP · consulta ligera» (NO es el GAS del
   Registro: no toca su sello ni `index (8)`), implementado como aplicación web («Ejecutar como: yo», «Cualquier
   usuario») con la cuenta dueña del libro. La marca se lee ANTES de descargar y sólo crece: un retraso de Drive cuesta
   como mucho una descarga de más, nunca un cambio perdido. Sin respuesta en 25 s (Apps Script arranca en frío a veces:
   medido hasta 19 s) o con una respuesta rara, se descarga como siempre; ⟳ y la primera carga no
   preguntan para saltar la descarga, pero ⟳ (y la píldora) leen la marca antes —esperando como mucho 4 s— y la anotan si
   lo bajado se aplicó, así el ciclo siguiente no repite la descarga sin cambios (2026-10-07). Si hubiera que recrear el
   script, su código completo está en **`GAS/ConsultaLigera.gs`** (2026-11-08, usuario: «Sí, como archivo en GAS/»;
   antes iba copiado aquí): pegarlo tal cual EN SU PROPIO proyecto —nunca junto a `Code.gs`: los dos declaran `SS_ID` y `doGet`— e
   implementarlo como aplicación web con esos permisos. Contesta
   `{ ok: true, mod: <fecha de modificación del libro, en ms> }` o `{ ok: false, error }`.

   **🌦 Clima: otro Apps Script APARTE, «MCP · clima»** (2026-10-27; código en `GAS/Clima.gs`, prueba
   `core/clima-gas.test.js`). Tampoco es el GAS del Registro: no toca su `GAS_VERSION`, su `ALLOWED` ni `index (8)`, y se
   despliega por su cuenta. Tiene **su propio sello**, `CLIMA_VERSION` (2026-11-08, usuario: «En el código y en su
   registro»): la huella del resto del archivo, que exige `core/clima-version.test.js`; cada pasada lo escribe en el
   registro de ejecuciones y `probar` lo dice primero, así que comparándolo con el del repo se sabe si lo instalado es
   lo de aquí. Las hojas no lo llevan. Escribe en el libro dos hojas que el MCP lee como lee «Marea»: **«Clima horas»** (una fila
   por hora) y **«Clima»** (una por día: «Registro», el resumen de sus horas, y «Pronóstico», los 3 días siguientes).
   Cada hora toma la MEJOR fuente que la tenga (decisión del usuario): **1.** lo **observado** en el aeropuerto de Salinas
   (METAR **SESA**, a ~3 km; NOAA/AWC, dominio público), de 06 a 18 h y sin la lluvia en mm; AWC guarda sólo 15 días, y
   lo anterior sale del archivo METAR de la **IEM** (Iowa Environmental Mesonet, Iowa State University; dominio público):
   el MISMO METAR por el MISMO camino (2026-10-28: con el historial sólo de NASA, el máximo del día salía ~4 °C por debajo
   de lo observado, medido en 988 horas del 01/08 al 12/10); **2.** **MET Noruega**
   (malla de ~9 km, CC BY 4.0): cada pasada guarda las horas que quedan del día, así que cada hora acaba con lo que MET
   dijo de ella a ≤ 3 h vista; **3.** **NASA POWER**, sólo para el historial desde el 01/08/2026, los huecos y la
   radiación: su malla es GRUESA (½° × ⅝°; nubes y radiación a 1°) y, en las horas comunes con SESA, daba **2,5 °C menos
   y 7 puntos más de humedad** (medido el 27-10), así que nunca pisa a las otras. La lluvia: MET y, si no, NASA; la
   nubosidad: SESA > MET > NASA (la de NASA llega ~3 meses tarde); sensación térmica, niebla y UV, sólo MET; la radiación,
   sólo NASA (la diaria a ~8 días). Cada fila dice de dónde vino cada grupo («Fuente», «Fuente lluvia», «Fuente
   nubosidad»), y una cifra del día sólo existe si las 24 horas tienen esa variable (con las 13 horas diurnas del
   aeropuerto, la «media» salía 2–3 °C alta). Activadores: `cadaTresHoras` (METAR + MET) y `nocturno` hacia las 02:30
   (METAR de 48 h, sin MET; NASA —las horas desde el primer día con hueco, la radiación diaria desde el primero sin ella,
   y nunca más de 120 días atrás— y el archivo de la IEM de hace 3 a 5 días, éste sólo para las horas que no tienen
   observación de SESA); una pasada sin cambios no escribe (esta consulta ligera vería un cambio), y una
   fuente caída no impide guardar las otras, pero la ejecución termina en error para que Apps Script avise. Casi cada
   pasada de 3 h trae algo nuevo (MET rehace su pronóstico), así que esta consulta ligera verá el libro cambiado y cada
   equipo abierto hará una descarga más cada 3 h (aceptado). En el MCP (`core/sheets.js`), las dos hojas tienen su origen
   propio («Clima» y «Clima horas», por el nombre o por sus columnas) y, como «Marea», **no cuentan para la fecha más
   reciente** (`applySheets`): el pronóstico la llevaría al futuro y «Clima horas», que se escribe cada 3 h, la dejaría
   siempre en hoy aunque el último registro del laboratorio fuera de ayer. **Instalar**
   (con la cuenta dueña del libro): script.google.com → Nuevo proyecto → pegar `GAS/Clima.gs` → ⚙ Zona horaria
   «(GMT-05:00) Guayaquil» → ejecutar `probar` (pide las fuentes sin escribir) y luego `instalar` (crea las hojas,
   carga el historial y deja los dos activadores; repetirla no duplica nada). Lo instalado ANTES del 2026-10-28: pegar el
   código nuevo y ejecutar UNA vez `rellenarObservado` (trae lo observado del archivo de la IEM; repetirla no cambia
   nada). Cualquier cambio posterior: basta con pegar el código, sin volver a instalar (los activadores llaman a las
   funciones por su nombre). Una hoja que exista VACÍA —un tiempo de espera de Google a mitad de crearla la dejó así el 27-10— recibe su
   cabecera en la pasada siguiente; una con otras columnas no se toca. La zona del PROYECTO es la del activador
   nocturno; la del LIBRO puede ser otra (el del MCP está en «America/Los_Angeles», medido el 27-10): una celda de fecha
   guarda una hora de pared en la zona del libro, así que «Fecha» se escribe como el día de Ecuador y «Actualizado» con
   la hora de Ecuador en esa zona, y se releen igual (`fechaACelda_`, `actACelda_` y sus inversas). La calidad del aire
   quedó FUERA (decisión del usuario: ninguna fuente gratuita para empresa la da por coordenada a un Apps Script).
   **En pantalla** (`views/clima/`, decisiones del usuario del 27-10): una pastilla **«🌦 Hoy»** en 👁️ Supervisor (en
   el módulo, junto a 🌊 Mareas), 🦐 Larvicultura, 🌿 Algas y 🥚 Maduración (la barra Operativo/Microchips) con la hora
   más reciente que ya llegó —temperatura · humedad · viento; la hora y la fuente en la ayuda—, SÓLO el dato (sin
   semáforo: no hay umbrales del laboratorio). Si lo último escrito («Actualizado», no la hora del dato: con el script
   parado, las horas que quedan del día siguen ahí) tiene más de 6 h, avisa «sin actualizar desde…»; sin hojas de clima,
   no aparece. Al pulsarla, un modal como el de 🌊 Mareas: **Día** (los indicadores del día —o, sin sus 24 horas,
   «incompleto (N de 24 h)»—, la curva por horas con lo que queda de hoy discontinuo, las franjas de 6 h, el pronóstico
   de 3 días y las horas con su fuente) y **Mes** (la tendencia de mínima, media, máxima y lluvia, y los días). Las
   horas son de Ecuador (UTC − 5), no las del equipo.

   **Red atascada** (2026-10-07): los tiempos máximos (`FETCH_TIMEOUT_MS`, `XLSX_TIMEOUT_MS`) cubren sólo hasta las
   cabeceras; el CUERPO se corta si pasan `SIN_DATOS_MS` (30 s) sin recibir nada (`sheets.js · cuerpoDe/textoDe`) y entran
   los reintentos y el respaldo. Antes, con la red atascada a mitad, la carga esperaba para siempre en «0,5 MB». Una red
   lenta que avanza no se corta. En la primera carga, el aviso dice «la red no avanza, reintento 2 de 3», el intento en
   curso y «probando hoja por hoja… 12 de 43».
   **Red colgada en la primera carga** (2026-10-07, A1): el lector ya no corta el Worker a los 165 s pase lo que pase,
   sino cuando lleva `SILENCIO_MS` (120 s) sin oír nada de él (`sheets.lector.js`); el Worker late cada 10 s mientras
   atiende (`sheets.worker.js · atender`), así que sólo calla si se traba en algo síncrono. Si no le llegó NADA (ni el
   libro ni ninguna hoja del respaldo) contesta «sin-datos», y la página NO repite la cadena: el aviso dice «No llegó
   ningún dato de Google (¿sin conexión?).» con ⟳ para reintentar. Medido con la red colgada y un equipo nuevo: se rinde a
   los 262 s (antes 7,2 min, ~17 min con las pestañas en caché, y acababa en «Sin datos en las hojas.»).
1. **Cada hoja por su CSV de exportación** (2026-10-11, punto 4.2-B; `sheets.js · hojasPorCsv`, en el Worker): las
   pestañas salen de `/htmlview` (0,2–4,8 s según el momento, medido el 2026-10-19; desde ese día —carga lenta D— la
   página recuerda la lista de la lectura anterior y se la pasa al Worker, que no tiene localStorage: la primera tanda
   sale mientras llega `/htmlview`, que sigue mandando —una pestaña borrada se tira, una nueva se pide, el nombre es el
   suyo—, y si `/htmlview` falla se lee con la recordada en vez de bajar el libro entero) y cada hoja se pide por
   `export?format=csv&gid=` (16 a la vez, `CSV_A_LA_VEZ`: 6 hasta
   el 2026-10-15, 10 hasta el 2026-10-18 —con 10, en el PC 4,6 → 3,2 s, con 4G lento simulado 25 → 22 s y con 3G
   79 → 72 s—; 16 porque Google ya no sirve la exportación «en caliente»: 44 hojas 16,3 → 13,5 s, sin errores; con 44 a
   la vez Google contesta 429; el CSV sólo se abandona si falla la primera tanda ENTERA, contando hojas y no intentos;
   ~1,4 MB comprimidos las 44 frente a los 14,5 MB del XLSX), se lee sin adivinar tipos y con las MISMAS opciones de
   filas que el XLSX —desde el 2026-10-19 (carga lenta C) con un lector propio, `core/csvLector.js`, que da lo mismo que
   SheetJS (44 hojas reales y 60 000 CSV al azar idénticos) en bastante menos tiempo: las 44, en Node en el PC,
   2,7 → 1,2 s; en el Worker de Chrome 2,2–2,7 → 1,5–1,8 s y la fase CSV 5,3–5,5 → 4,6 s; antes, con SheetJS, que se
   sigue cargando para el respaldo XLSX—, y `valorDeCsv` pasa el formato regional del libro (coma decimal, punto de
   miles) a la forma del XLSX. Medido con
   el libro real: mismas filas y claves en las 44 hojas, 99,998 % de celdas idénticas (difieren 32 celdas con separador
   de miles, que el XLSX dejaba como «7,400,000.0» y se leían 7,4, y 24 redondeos en los que el CSV da lo que se ve en
   Sheets); lectura ~2 s frente a 12–16 s; primera carga en PC 17,7 s frente a 32,7 s. La hoja cuyo CSV no llega (o trae
   menos filas que lo aplicado) va por su XLSX; sin pestañas, con alguna sin nombre, con el formato regional cambiado o
   si falla la primera tanda entera sin ninguna hoja, se lee el libro entero como antes; y sólo se usa si llegó
   COMPLETO (si no, el libro entero y el respaldo; como último recurso, lo parcial).
   Sin Worker (`leerTodoAqui`: el Worker roto o caído en la primera carga) la página sigue el MISMO orden desde el
   2026-10-22 (pauta 17). Antes empezaba por el libro entero: un bloque de 12,6 s de SheetJS con la pantalla congelada,
   en cada refresco con cambios. Por CSV son 0,9 s, repartidos en una tarea por hoja de 0,12 s como mucho (medido ese
   día en el PC con el libro real entero).
   Si no, `connectSheets()` descarga el libro **completo** vía `export?format=xlsx`
   (1 petición, todas las hojas), con reintento y backoff. Si falla, el **respaldo** pide CADA hoja
   por su XLSX (`export?format=xlsx&gid=`; los `gid` salen de `/htmlview`) y sólo la que no llegue,
   por su CSV (`respaldoPorHojas`): el de EXPORTACIÓN y, sólo si tampoco llega, gviz. 🔴 **gviz es el último recurso
   desde el 2026-10-01**: con un FILTRO puesto en
   la hoja —el laboratorio los deja a menudo—, gviz da sólo las filas visibles (el CSV de EXPORTACIÓN no: medido el 09 y
   el 11-10; medido en gviz:
   Datos M03, 20 de 1 579), y ese recorte pisaba el libro bueno sin avisar; el XLSX de una hoja las
   da todas, igual que el libro entero. Desde el 2026-10-22 (B4), una hoja que llega por gviz con MENOS filas que la
   aplicada cuenta como que no llegó: no la pisa, y la píldora dice que faltó. Y desde ese día (B3) los números llegan
   igual por los tres caminos: el XLSX quita la coma de miles a las celdas NUMÉRICAS (SheetJS las da a la inglesa,
   «1,061», y se leían 1,061) y gviz pasa por `valorDeCsv`, con la misma guarda de formato regional que el CSV de
   exportación. El respaldo lo hace el Worker (en la
   página, cada hoja grande por XLSX congelaba ~1,3 s), y el libro sólo se guarda en el equipo si ninguna hoja vino por CSV
   ni faltó ninguna. Comprobado en Chrome el 2026-10-06 contra lo publicado, con el libro entero
   bloqueado en el Worker: el respaldo pide cada hoja por su XLSX y ninguna por gviz.
   Desde el 2026-10-07 (A1) el Worker no tiene un tope fijo: con la red lenta, el respaldo termina mientras avance (el
   2026-10-06, con el tope de 165 s, se cortó con 31 de 43 hojas leídas). Si se traba (calla 120 s), en un refresco se
   conservan los datos que había y en la primera carga sale el error, sin repetir la lectura en la página.
   **El XLSX se descarga y se lee en un Web Worker** (`core/sheets.worker.js`, clásico, con
   `importScripts` del SheetJS de `public/vendor`; lectura `dense`): la pantalla no se
   congela (medido el 2026-10-01 con el libro real: 21 s → 0,9 s al abrir y 12 s → 0 en cada
   refresco). El Worker calcula la huella de cada hoja y sólo devuelve las que cambiaron
   respecto a lo aplicado (`planDelta` / `fundirDelta` en `core/sheets.js`). Si no arranca, se
   lee en el hilo principal como antes (`core/sheets.lector.js`); si se cae con datos ya
   cargados, se conservan y se reintenta en el siguiente ciclo. Si no carga SheetJS, desde el
   2026-10-22 (pauta 18) lee igual cada hoja por su CSV, que no lo necesita: si llega completo,
   vale y el libro se guarda; si no, contesta `sin-xlsx` y la lectura pasa a la página (antes lo
   contestaba sin probar el CSV). Y sin SheetJS nadie descarga el libro entero, que no podría
   leer (eran tres descargas de 14,5 MB): se va directo al respaldo, que lee cada hoja por su CSV.
2. Cada fila se etiqueta con `_SheetOrigin` (Larvicultura, Control_Tanque,
   Maduracion, `Lab_Algas`, `Registro_Supervision`, `Biomol`, `Microbiología`…) y
   se sella el `Módulo` desde el nombre de pestaña.
   ⚠ Cuando el `gid` llega sin título, el origen se deduce de las CABECERAS
   (`detectSheetName`). Una hoja que no case cae a `Hoja<N>` y su vista se queda **vacía sin
   dar error**: ya pasó, y por eso la firma de Maduración admite «sala» **o** «código
   genético» — la hoja de Desoves no tiene columna `Sala`, porque un desove es de un lote y
   un código, nunca de un tanque.
3. Se aplanan a `store.globalData` y se emite `EV.DATA`; las vistas se
   re-renderizan reactivamente.
4. `startAutoRefresh()` comprueba cada **5 min** (`REFRESH_INTERVAL_S`) comparando un
   *fingerprint* (no re-renderiza si no hubo cambios). Con la pestaña oculta no descarga; al
   volver comprueba si ya tocaba. Con el Worker descarga aunque el usuario esté
   trabajando (sin Worker, no descarga mientras interactúa: leer aquí congela) y los datos nuevos se **aplican sólo en reposo**: sin interacción
   reciente, sin modal y sin un campo de texto con el foco; hasta entonces quedan pendientes
   («datos nuevos en espera» en la píldora). Registros no se repinta nunca por un refresco
   (`repintaConDatos: false`). ⟳ y la píldora refrescan a mano y nunca lanzan dos descargas
   a la vez (`refrescoManual`). Correcciones del 2026-10-11 (punto 4.2-A): ⟳ con lo mismo que ya está aplicado no aplica
   ni emite `EV.DATA` («· sin cambios», A2); ⟳ durante el refresco automático lo espera, lo dice («tu ⟳ se atiende al
   terminar») y aplica lo que traiga sin esperar al reposo —si ese ciclo no bajó el libro, descarga— (A3); una descarga
   con hojas de menos sólo se descarta si alguna NO LLEGÓ (`isDegraded(sheets, completo)`: el libro entero, o el respaldo
   con todas sus pestañas, es la lista de verdad, y la hoja que falta se vació o se borró y se aplica); las dos cosas las
   dice la píldora (A4); la marca de la consulta ligera sólo se anota tras una descarga CON cambios (A5); y `EV.DATA` lleva
   `manual` (⟳, la píldora) para que Planta lo pinte ya (A1).
   Al aplicar datos nuevos, la vista **se queda donde estaba** (2026-10-03, `router.js · renderCurrentView({
   conservarPosicion })`): el contenedor sostiene su alto mientras se repinta —si el `render` devuelve una promesa, como
   Maduración o Biología Molecular con su segundo paso, hasta que se cumple— y el desplazamiento vuelve a su sitio; antes
   la página encogía y saltaba ARRIBA (medido en Maduración: 731 → 0). Igual con el tema 🌙 y con los atajos de fecha
   («Todo», «30 días», «7 días»). Cambiar de vista sí empieza arriba.

### Lo demás que viene de fuera (o sale fuera) del libro

Lo que el libro no explica por sí solo. Sólo lo que ya se puede decir en público.

- **Larvia** (`app.larvia.ai`, otro sistema). Las columnas «ID de Análisis» → «Pigmentación» de `Datos Larvicultura` (AD–AK) las escribe
  ese sistema, no esta app: las fichas las envían vacías y el GAS las conserva (`buildDatosPayload`). La sub-vista 🔬 LARVIA de 👁️ Supervisor las
  lee, y sólo enlaza a cada análisis (`larvia.js`): la página es de Larvia, con su acceso; no hay API.
- **INOCAR.** La predicción de mareas no llega sola: se pega a mano en la ficha 🌊 Mareas del módulo As Técnico, que escribe la hoja `Marea`
  (con filas futuras, por eso no mueve la «última fecha»).
- **OpenStreetMap.** Las teselas del mapa de 🚚 Traslado (Leaflet, `trasladoMapa.js`), sin clave. El service worker no las guarda: sin red, el
  mapa sale sin fondo. `index (8)` no tiene este mapa.
- ~~**Evidencias** (fotos desde un QR a Drive)~~ → **RETIRADAS el 2026-12-16** (usuario: «Eliminar Evidencias de la app»). Nunca se
  subió ninguna: la hoja `Evidencias` no llegó a nacer (medido ese día). Se fueron con ellas `?p=ev`, `?p=evlist`, `evReceive` y la
  escritura en Drive del GAS, el token del portal, la galería, `registros/qrcode.js` (sólo lo usaba el QR del portal) y, en `index (8)`,
  Drive en su `img-src`. La pestaña Fotos de Larvicultura (M01–M10 y CIO) vuelve a ser la de todos: fotos y videos EN EL EQUIPO, que
  se borran solos a las 24 h. La carpeta de Drive no se tocó. `_evJson` se queda en el GAS: la usan `?p=ver` y `?p=rows`.
- **`?p=verify`.** Tras un envío cortado, la cola pregunta al GAS si ese envío ya entró, para no repetirlo.

## Testing y calidad

- **Vitest** (`npm test`): la capa de datos (`core/*`, `supervisor/stats`, `microbiologia/data`,
  las fichas de Registros…) y el monolito `public/registros/engine.js`, que se arranca entero en
  happy-dom sobre el shell real. **ESLint flat v9** (`npm run lint` = `eslint .`, lo que corre la CI: todo el repo,
  también `public/sw.js`, las auditorías de `scripts/` y los `*.config.js`, con sus globales; fuera, `public/registros/`
  y `public/vendor/`. Hasta el 2026-11-15 era `eslint src` y lo demás no se revisaba nunca: punto 34 de la pauta del
  12-11, `src/lintAlcance.test.js`). **Prettier** va aparte, con `npm run format`: no lo corre ni `lint` ni la CI.
- ⚠ **La CI corre las pruebas con Node 24** (`deploy.yml`; hasta el 2026-09-19, con Node 20), no con el
  Node de tu equipo, y happy-dom no se comporta igual en todas las versiones: el 2026-09-18 una prueba en
  verde aquí tumbó la CI —y con ella el despliegue— porque su simulación del `localStorage` no
  interceptaba en Node 20. Antes de un push, la suite con el Node de la CI de verdad:
  `TZ=UTC npx -y -p node@24 -- node node_modules/vitest/vitest.mjs run`.
- **Bancos de mutación** (fuera del repo, en `Documents\_herramientas-traslado`). Una prueba en
  verde no dice que vigile nada: cada regla que importa tiene su banco, que reintroduce el defecto
  a propósito y exige que alguna prueba se ponga roja. Cada banco se corre con `node mutar-<tema>.mjs`.
  🔴 **Escriben en el archivo mientras corren y lo restauran al salir. Tras cualquier corrida,
  `git status`** — y antes de correr uno, copiar a un lado los archivos que toca: un corte de
  corriente a media corrida no deja el archivo mutado, lo deja **a ceros** (pasó el 2026-09-16).
- **`node verificar-todo.mjs`** (mismo sitio) corre todos los invariantes de la carpeta: la paridad
  repo ↔ `index (8)` función a función, los estilos, el marcado, las tres copias del GAS, las anclas
  de todos los bancos y sus guardas de banderas.
- ⚠ **Las cifras de pruebas, de funciones y de líneas no se anotan aquí**: las dice cada herramienta
  al correr. Un número escrito en un README caduca sin avisar.
- **Convenciones del repo:** ver `CLAUDE.md`. El flujo es consultivo (proponer → aprobar →
  implementar quirúrgico → validar lint/tests/build → revisión visual), un cambio por commit.

### Los DOS destinos

Todo cambio de Registros va a **dos** sitios: este repo y `C:\Users\Usuario\Music\index (8).html`,
el monolito gemelo *standalone* (misma app, mismo GAS, mismas claves `larv4_`), que **no está en
este repo**: se versiona aparte, en el suyo de `Music` (desde el 2026-09-20; sin remoto y sin conversión
de fin de línea, porque su sha1 es su identidad). Lo que los mantiene juntos no es la disciplina
sino los verificadores, y para portar
hay herramienta: `portar-engine-a-index8.mjs` deriva los bloques del `git diff` de `engine.js` y los
aplica al gemelo; `portar-code-gs-a-plantillas.mjs` hace lo propio con `GAS/Code.gs` y las dos
plantillas `GAS()`. Copiar a mano es lo que los separa. ⚠ Con `--contexto` bajo, un bloque que INSERTA
se ancla sólo en lo de alrededor: el portador se niega si la mitad de sus líneas ya están en el
destino, porque una vez insertó un bloque dos veces.

> ⚠ **Ninguna prueba del repo puede DEPENDER de `index (8).html`.** En GitHub Actions el checkout no
> tiene `Music\`, así que un `readFileSync` a secas sobre él revienta el paso «Pruebas» y arrastra al
> deploy. La suite vigila el repo; la paridad con el gemelo la vigilan los verificadores, que corren en
> la máquina donde ese archivo existe. Si una prueba necesita mirarlo —lo hace `analistaGrafia.test.js`—,
> lo lee con `try/catch` y se SALTA visiblemente (`it.skip`) cuando no está.

## El contrato con Google Sheets: sello, firma, cola y lectura

Escribir en las hojas de Maduración no es un `POST` cualquiera. Hay tres cerrojos, y conviene
entender qué protege cada uno antes de tocarlos.

### 1 · El SELLO (`GAS_VERSION`) — «¿el servidor es el de esta app?»

`GAS_VERSION` es la **huella de `GAS/Code.gs`**: si el archivo cambia y el sello no, `gas-version.test.js`
falla y dice cuál poner. Vive en **tres copias** que tienen que rendir idénticas (`Code.gs` y las
plantillas `GAS()` de `engine.js` e `index (8)`), porque lo que el usuario pega en Apps Script sale
de la app.

Antes de enviar, las fichas de Maduración que escriben por posición o en hojas nuevas preguntan a
`?p=ver` y **comparan el sello** con el suyo (la lista viva es `_madHojaPideGasNuevo` en `engine.js`;
no se copia aquí porque ya caducó una vez: decía «seis» y hoy son más, Tanques y Broodstock incluidas).
No basta con que el GAS conteste: eso sólo medía «está vivo».
Desde el 2026-09-24 (punto 2a · C, decisión del usuario) **el «sí» se recuerda 30 min** en el dispositivo,
también al recargar, para ESE GAS y ESTA versión de la app: con el GAS de producción tardando 3–45 s en
contestar, preguntar en cada envío mandaba casi todo a la cola. Sólo se recuerda el «sí», y un envío
rechazado por su entorno (esquema, hoja no permitida…) lo olvida; entre medias protege la firma.

> 🔒 **Es un fallo seguro, no un error.** Tocar `Code.gs` y no re-desplegar deja esas fichas
> **sin enviar**: calculan, guardan en el dispositivo y lo avisan. Lo mismo si `?p=ver` no contesta.
> Nada se pierde: la cola no caduca (desde el 2026-11-05), y se entregan solas en cuanto se re-despliega.
> Aun así no conviene dejar pasar días entre publicar el cliente y re-desplegar el GAS: lo que llega tarde
> puede pisar una corrección hecha entre medias.

⚙ Config → **«🔗 Probar conexión»** es quien dice si el sello entró, sin escribir nada.

🔑 **El sello ata los ENVÍOS, no las LECTURAS** (3.15 b, 2026-10-12): el ⚖️ Saldo lee «Maduración Mortalidad Desove» y
su resumen lee «Maduración Tratamientos» SIEMPRE, sin preguntar a `?p=ver`; sólo una respuesta «Hoja no permitida» (un
GAS que de verdad no conoce la hoja) las da por vacías. Hasta ese día, con el sello del GAS distinto del de la app, las
daba por vacías sin pedirlas —un atajo de cuando eran hojas nuevas— y el Saldo descuadraba (medido el 09-10 en un
tanque real).

### 2 · La FIRMA (`MAD_ESQUEMA_FIRMA`) — «¿el CLIENTE trae el esquema de hoy?»

Un cliente viejo que cree una hoja le fija la cabecera equivocada **para siempre**, y desde ahí el
GAS rechaza a todos los clientes al día. La firma lo impide: cada hoja declara una o varias columnas
que **sólo tiene el esquema actual**, y un envío que no las traiga no escribe — **aunque la hoja esté
vacía o no exista**, que es justo cuando el daño se hace.

| Hoja | Columnas firmadas |
|---|---|
| Maduración Ingreso | 14 `Crecimiento semanal promedio` |
| Maduración Lotes (Desoves) | 7 `Hembras no viables` |
| Maduración Fin de Ciclo | 5 `Metabisulfito (kg)` · 9 `Rojos` |
| Maduración Mortalidad Desove | 13 `Fototropismo` · 17 `Área` · 18 `Alcalinidad día` |
| Maduración Tratamientos | 8 `Productos RAS` |
| Maduración Alimentación | 9 `Fuente del peso` |
| Maduración Insumos | 7 `Cantidad` |
| Insumos Algas | 9 `Valor` |
| Maduración Movimientos | 9 `Agua destino` · 12 `ID` |
| Maduración Sala | 20 `RAS` |
| Maduración Tanques | 12 `Observaciones sanitarias` |
| Maduración MATRIZ | 6 `Lote` · 11 `Fecha ingreso` |
| Maduración Bitácora | 3 `Tipo` · 5 `Tanque` |
| Maduración Transferencias | 4 `Trovan ID` · 12 `Piscinas presentes` |
| Maduración Zonas | 3 `Tanque` · 19 `Oxígeno 00:00` |
| Maduración Broodstock | 2 `Piscina` · 8 `Pl/g` |
| Mantenimiento Trabajos | 2 `Equipo` · 17 `ID` |
| Mantenimiento Lecturas | 3 `Equipo` · 10 `ID` |
| Equipos AsT | 6 `Código` · 34 `ID` |

> 🔑 **Movimientos no ha cambiado nunca de columnas**: su firma no arregla ningún desfase, es el
> cerrojo puesto ANTES de necesitarlo — una firma añadida después del desfase llega tarde por
> definición. Firma dos posiciones porque no hay ninguna columna «nueva» que delate al cliente
> viejo: la 9 caza una inserción anterior y la 12 una posterior.
> ✅ **`Maduración Sala` y `Maduración Tanques` tienen firma** (la tabla de arriba), además de la guarda
> V3, que compara contra la cabecera de la HOJA y no actúa si la hoja está vacía: la firma sí.

⚠⚠ **Si una columna firmada cambia de nombre o de sitio, `MAD_ESQUEMA_FIRMA` se actualiza EN EL
MISMO CAMBIO**, o la firma rechazará a los clientes al día.

### 3 · El ORDEN: GAS → `push` → repartir `index (8)` → Probar conexión

*(Hasta el 2026-09-25 este título decía «`push` → GAS», que era el orden de ANTES del sello y de la firma.)*

**Lo deciden el SELLO y la FIRMA, y los dos protegen en ESE orden.** Con el GAS nuevo desplegado, una
copia anterior de la app —Pages antes del push, o un `index (8)` sin repartir— ve un sello que no es el
suyo y NO escribe las fichas selladas (`_madHojaPideGasNuevo`): calcula, lo guarda en el dispositivo y
lo dice. Y si lo intentara, la firma del GAS nuevo rechaza a un cliente con el esquema viejo, también con
la hoja vacía o sin crear. Al revés —push antes que GAS— no se protege nada: la copia nueva espera en la
cola, pero las viejas y el GAS viejo siguen casando y escribiendo con el esquema anterior.

El caso que lo hace urgente: `Maduración Mortalidad Desove` pasó de 14 a 21 columnas **insertando**
(Fototropismo/Aireación en la 11-12, Área/Alcalinidad en la 15-16, la alcalinidad partida en día 16
y noche 17, y el 2026-09-24 Código genético/Piscina Broodstock en la 3-4, que corren todo dos puestos).
Mientras siga desplegado el GAS anterior, una copia vieja que envíe Inf. Supervisor crea esa hoja con su
cabecera antigua, y el GAS nuevo rechazará después a TODOS los clientes al día hasta vaciarla **con su
fila 1**. ⚠ **Hoy esa hoja EXISTE, con la cabecera al día y datos de producción: NO se vacía nunca.**
Justo antes de publicar, `estado-maduracion.mjs` tiene que dar su cabecera EXACTA (la 22.ª columna,
«Temperatura tanque desove», se añadió al final, que es inocuo). Si no la diera, se para y se decide; no
se vacía.

Añadir **al final**, en cambio, es inocuo: `ensureHeaders` alarga la cabecera que falte y «el envío trae
menos columnas» no cuenta como desfase. Por eso da igual quién cree `Maduración Sala` o `Maduración Tanques`.

Y al re-desplegar, dos detalles: en Apps Script hay que publicar una **versión nueva** del Web App
(guardar sin publicar no cambia lo que sirve), y el `Code.gs` se copia del repo o de una app AL DÍA:
una copia antigua de la app lleva dentro un GAS viejo.

### 4 · La cola, y qué pasó con CADA envío

Un envío que no puede salir entra en la cola con su **marca** (`madlog:<ficha>` + su id). Al
entregarse, la cola la reconcilia y el registro «Registrado desde este dispositivo» de esa ficha
enseña **📶 en cola**, **✅ enviado** o **⚠ no llegó**. El estado es de cada envío, no de la cola
entera.

Desde el 2026-09-24 (punto 2a, correcciones A y B, decisiones del usuario):
- **La cola se reintenta SOLA** mientras tenga algo: cada 60 s con la app a la vista y con red,
  espaciándose ×2 hasta 5 min si no avanza, y de vuelta a 60 s en cuanto algo llega. Es silenciosa
  con lo que espera: lo dice el indicador de la cabecera, que **cuenta la cola** («N en cola») y ya no
  dice «Todo sincronizado» con envíos esperando. Desde el 2026-11-05 tampoco con algo sin enviar en el
  módulo, lo pida quien lo pida: la cabecera y el aviso al cerrar cuentan lo mismo (`_pendientesDelModulo`),
  también las fichas de días anteriores, y la baldosa de As Técnico cuenta sus cuatro listas.
- **Nada sale sin avisar**: lo que la cola tira al llegar a su tope de 50 se avisa diciendo qué hoja y de
  cuándo. **Lo que espera no caduca** (desde el 2026-11-05: a los 7 días se descartaba, y un formulario
  no tiene otra copia): se sigue intentando hasta que llegue o la hoja lo rechace por sus datos.
  Contrapartida aceptada: un envío que llega días después puede pisar una corrección hecha a mano entre
  medias, y por eso lo que llega con más de 7 días también se avisa.
- **Vaciarla no pierde nada**: al terminar se relee la cola y sólo se quita lo que ese vaciado
  resolvió; lo que se guardó, se purgó o se sustituyó mientras tanto se respeta.
- **Lo que se pisa con algo que ya espera respeta el ORDEN** (pauta del 04-11, A1 y A4): un envío que toca registros
  de algo que espera en la cola —o de su misma hoja, si las marcas no dicen qué registros tocan (formularios y envíos
  sin marca)— no sale directo: entra DETRÁS y se vacía la cola, esperando como mucho 45 s; si no sale, queda «en cola».
  Al vaciarse, lo que se pisaría con un envío trabado tampoco se intenta antes que él (`_colaSolapa`, `_colaSePisan`).
- **🗑 no quita lo que espera en la cola** (2026-11-14, usuario: «No dejar quitarlo»; antes, desde el 08-11, se preguntaba
  e invitaba a quitarlo). En Score, Auditoría, Mantenimiento, 🧰 Equipos y Traslado (y en el historial de Lab. Algas), si espera en la cola la versión de AHORA o una
  ANTERIOR (corregida después de encolarse), 🗑 no la quita, no pregunta y dice por qué (`_quitarNoEnviado`,
  `QUITAR_EN_COLA`): la cola aún descarta —por su tope, o si la hoja lo rechaza— y entonces no quedaría otra copia, y con
  una versión anterior lo cambiado después se perdería. Si no espera nada, pregunta, porque se perdería. Score, Auditoría y
  Mantenimiento llevan la versión en su llave (`id@ts`); Traslado, en el sello de su marca (`_colaVersionEnCola`). Lo mismo
  en el 📜 Historial de Maduración (un envío en la cola no ha llegado, y desde ahí se ve y se corrige) y en 📋 Desoves
  pendientes (un envío con ese desove, o su corrección, en la cola). Lo vigilan `borrar-en-cola.test.js`, las pruebas B5
  de esas fichas y el banco `mutar-borrar-en-cola`.

Y desde el 2026-10-04 (auditoría final de la sincronización, decisiones del usuario) **lo no enviado no se pierde
sin avisar**:
- **Sin espacio, un envío no se da por «en cola».** Si no cabe en el almacenamiento —o el navegador acepta el
  guardado sin hacerlo, como en el modo privado de algunos: se comprueba LEYENDO tras escribir—, primero se vacía la
  cola y, si ya no se pisa con nada, sale directo; sólo si eso tampoco puede, el envío da **error** con su motivo y lo
  tecleado se queda en pantalla. Antes decía «📶 en cola», vaciaba el formulario y se perdía.
- **Y si el equipo no puede GUARDAR la ficha** (pauta del 04-11, A6): ☁️ de 🛢 Tanques y las fichas de Larvicultura
  envían lo que hay en pantalla (usuario: «enviar lo de pantalla»). En Tanques, si llega a la hoja o queda en la cola,
  la grilla se limpia y avisa de que el equipo no guardó copia, y lo que guardaba de esos registros se retira (si no, un envío
  posterior escribiría lo viejo encima); si no llega, lo tecleado sigue en pantalla. En Larvicultura (las 7 fichas del
  módulo, Desinfección incluida), igual desde el 2026-11-09 (usuario: «Como en Tanques»; hasta ese día ☁️ armaba el envío
  con la copia GUARDADA, vieja o ninguna, y le ponía a ella la marca de enviada): viaja lo de pantalla, sin marca; si llega
  o queda en la cola, se quita la copia de HOY de esa ficha y se avisa; si no, se queda como estaba. La ficha sigue en
  pantalla. Desde el 2026-11-12 (punto 38, usuario: «Enviar en siete») hacen lo mismo 🏠 Salas y 🌡️ Zonas, Biomol, Mareas
  y As Técnico (el registro que no se pudo guardar conserva su ID para que reintentar ☁️ corrija su fila y no añada otra;
  tras enviarse, el formulario queda en blanco). En cambio, Microbiología, Calidad, Patología, Traslado, Score, Auditoría,
  Mantenimiento y 🧰 Equipos **no envían** sin guardar: su envío se apoya en lo guardado (la sesión del análisis —sin espacio, la que
  se lee es la del análisis ANTERIOR y enviar lo sustituiría en la hoja; usuario: «Sólo el aviso»—, qué camiones o filas
  ya llegaron, qué hay que anular). Su aviso (`SIN_ESPACIO_NO_ENVIA`) lo dice —«NO se guardó ni se envió»— y lleva a
  «🧹 Liberar espacio» en ⚙ Config; antes, cinco avisos mandaban a un ☁️ que se detenía por lo mismo.
- **Mientras ☁️ envía, no se teclea** (`_madGridBloqueada`, `engine.js`): las grillas de 🏠 Salas y 🛢 Tanques (04-11, usuario:
  «Bloquear la grilla») y, desde el 2026-11-09, los **siete formularios** de Maduración —Ingreso, Movimientos, Desoves, Fin
  de Ciclo, Tratamientos, Inf. Supervisor y Alimentación— (usuario: «Bloquear mientras envía»). Se vacían al TERMINAR, tras
  leer la hoja (hasta 15 s) y vaciar la cola (hasta 45 s), y lo tecleado en esa espera se borraba sin viajar. Al terminar
  —llegue, quede en la cola o la rechacen— el panel se suelta.
- **Biomol, As Técnico (supervisión) y Traslado CONSERVAN lo no enviado.** A las 48 h sólo se retira lo ya
  enviado, contadas desde su envío (como ya hacían Score, Auditoría y Microbiología); lo pendiente se queda hasta
  enviarlo o borrarlo. Las fotos de un viaje caducan con su viaje.
- **Cambiar de pestaña no borra lo tecleado** (2026-11-12, usuario: «Que siga ahí»). As Técnico y Traslado se repintaban
  al entrar en su pestaña desde lo GUARDADO: un dato tecleado, o un camión recién dado de alta con su medición,
  desaparecía al ir a 🌊 Mareas y volver. Ahora la ficha vuelve como se dejó, sin guardar ni enviar nada
  (`_astTrasAlSalir`, `_astPintarAlVolver`, `_trasPintarAlVolver`); «← Cambiar módulo» sí la suelta (deja su «↩ Recuperar»).
  De la misma familia: en Lab. Algas, 🗑 de una fila, «🗑 Vaciar todo» y el 🔄 de arriba cambian el historial sin borrar
  la ficha (`_algRepintarConservando`); «← Cambiar módulo» deja en Larvicultura y en Algas la copia de «↩ Recuperar» con
  lo tecleado, como ya hacían As Técnico, Traslado, Biomol y Maduración (antes, sólo la del autoguardado de cada minuto);
  y una grilla de Maduración que no se pudo guardar por un error inesperado pregunta antes de dejarla, como sin espacio
  (`MAD_GRID_ERROR`). Lo vigilan `pestanas-conservan.test.js` y el banco `mutar-pestanas-conservan`.
- **La coma decimal** (2026-11-12). En Microbiología, Calidad de Agua y Patología —y en sus Factores y rangos— las celdas son
  de texto, y con un teclado en español «7,5» se leía como 7 al calcular, colorear y ENVIAR (`parseFloat`). Ahora las lee
  `_labNum` (usuario: «Coma y punto»): un separador suelto, coma o punto, es siempre el decimal («1.250» mg/L sigue siendo
  1,25); con los dos, el último es el decimal y el otro el de miles; repetido, son miles. La celda muestra lo tecleado. En
  🏠 Salas, 🌡️ Zonas y 🛢 Tanques, pegar «28,5» desde Excel dejaba la celda vacía (el navegador no lo acepta en una celda
  numérica): se pega con las reglas del pegado de Larvicultura (`_stdNumPegado`) y se avisa de lo que no sea un número. Y un
  CONTEO de 🛢 Tanques que no es un entero de 0 en adelante («2,7», «-3») ya no se guarda como 2,7 o 0: se marca y se dice,
  como la temperatura fuera de rango de 🏠 Salas (con 💾 o ☁️ no se guarda nada; al cambiar de sala, fecha o pestaña se
  guarda el resto) y lo ya guardado de esa celda no se toca. Lo ya ENVIADO con la coma cortada sigue así en la hoja: no se
  distingue de un dato entero, y se corrige allí si se sabe cuál fue. Lo vigilan `lab-coma-decimal.test.js`,
  `mad-coma-decimal.test.js` y el banco `mutar-coma-decimal`.
- **Fechas que no existen** (2026-11-13). En un campo de fecha, 30/02 o 31/11 tecleados se VEN escritos pero el campo vale
  vacío (`validity.badInput`; medido en Chrome). Las fichas de Larvicultura los guardaban así y el envío tomaba la fecha de
  otra ficha o la de HOY; desde 📝 Blanco, la corrección de un día pasado pisaba la fila de hoy de esos tanques. Ahora 💾 y ☁️
  no guardan ni envían una ficha (ni Blanco) sin una fecha que exista, y lo dicen (usuario: «Bloquear y decirlo»;
  `_fechaFichaError`). Score, Mantenimiento y Traslado dicen «la fecha no existe» en vez de «falta la fecha», y Score y
  Auditoría exigen un día real. En 🌊 Mareas (texto) ☁️ no envía si alguna fila tiene una fecha que no existe («31/02», que
  salía como «2026-02-31») o que no se entiende (que salía como texto), y dice cuáles (usuario: «Bloquear las dos»). Lo
  vigilan `fechas-imposibles.test.js` y el banco `mutar-fechas-imposibles`.
- **📝 Blanco, «↩ Recuperar» y el autoguardado** (2026-11-13). Blanco armaba su envío guardando la corrección ENCIMA de la
  ficha de HOY y restaurándola después: sin espacio viajaba la ficha de hoy como si fuera la corrección, y si la restauración
  no cabía, la ficha de hoy se quedaba con la corrección. Ahora el envío se arma con lo de pantalla y no escribe nada
  (`buildDatosPayload(…, { dataByFicha })`). «↩ Recuperar» de Larvicultura, Biomol y Microbiología no miraba si guardaba:
  borraba la copia y decía «✅ recuperado». Ahora, sin espacio, no se toca nada y se dice qué hacer, con el aviso de
  Maduración (usuario: «Como en Maduración»; `_avisoRecuperarSinEspacio`). Y el autoguardado de cada minuto copiaba toda
  ficha con algo en pantalla —la fecha y la hora de una ficha recién abierta cuentan— y, en Biomol y Maduración, la grilla
  guardada: al volver a entrar tras cerrar sin guardar, la copia de lo tecleado se perdía en un minuto. Ahora copia sólo lo
  TECLEADO sin guardar (usuario: «Sí, sólo lo tecleado»): en Larvicultura, por ficha (`_fichasTecleadas`; al guardarla, su
  copia se suelta), en Lab. Algas lo que falta agregar, y en Biomol y Maduración su marca de «sin guardar». Lo vigilan
  `recuperar-blanco-sin-espacio.test.js`, `pestanas-conservan.test.js` y el banco `mutar-recuperar-blanco`.
- **Lo que se borra en una ficha de Larvicultura ya enviada se borra en la hoja, preguntando antes** (2026-12-31). El Apps Script conserva
  lo que había en una celda que llega vacía: se vaciaba, se volvía a enviar y la hoja seguía igual, con la app diciendo «enviada».
  Ahora el equipo anota lo que mandó cada ficha (`_lvPlan`, clave `larv_enviado_v1`) y lo que falta viaja en `vaciar`, como en Blanco,
  tras decir qué valores se borran; con «Cancelar» no sale nada y la ficha queda pendiente. Sólo borra lo que mandó ese equipo con esa
  misma ficha (quitada con 🗑 y empezada otra, no borra lo de la primera) y, si otra ficha suya también mandó la celda, la hoja se
  queda con el valor de ésa. Vale para ☁️, 🔄 y lo de días anteriores. **Parámetros**: un OD fuera de 2,5–10 o una temperatura fuera de
  20–40 °C no se guarda ni se envía, tampoco desde Blanco ni lo guardado de antes (`PAR_LIMITES`; usuario). Lo vigila `larv-borrar-celdas.test.js`.
  El **recálculo de supervivencia** (al cambiar la Cantidad Sembrada) manda la ficha de hoy con la misma pregunta, y desde el 2027-01-01 se queda
  con el módulo donde empezó: antes, cambiar de módulo con los envíos a medias mandaba los días que faltaban a la hoja del otro.
- **📝 Blanco no envía un número malo, y borrar se confirma** (2026-12-30, punto 1). Un «1e» llegaba vacío y viajaba como borrado: vaciaba
  el valor bueno de la hoja; un valor fuera de rango salía recortado al límite. Ahora la casilla se marca y no se envía (usuario: «No enviar
  y avisar»); un valor antiguo fuera de rango, sin tocar, no impide corregir otro. Antes de vaciar celdas de la hoja se pregunta cuáles, y lo
  que queda en la cola se da por encolado: Blanco se vacía y el Historial guarda la corrección. Una corrección que BORRA sigue sin
  encolarse si no se confirma el GAS. Lo vigila `blanco-validaciones.test.js`.
- **Salir de un módulo con algo a medias pregunta** (2026-12-30, puntos 2 y 11; usuario: «Guardar, salir o quedarse»): corrigiendo una
  supervisión del As. Técnico (✏️) y con la grilla de Biomol sin guardar, como ya hacían las grillas de Maduración. «✖ Cancelar» la
  edición también pregunta si se cambió algo, y si la copia de lo tecleado (As. Técnico o Traslado) no cabe en el equipo, se dice antes de
  salir. Lo vigilan `ast-salir-edicion.test.js` y `biomol-salir.test.js`.
- **🔄 envía Patología con otro tipo de análisis en pantalla** (2026-12-30, punto 3; usuario: «Igual que Bacteriología»): su borrador se
  recogía sin filas, no salía nada y decía «la tabla está vacía». Lo vigila `lab-no-numeros.test.js`.
- **Los límites valen también para lo YA guardado** (2026-12-30, punto 5; usuario: «Retener y avisar»). Los de O₂ y temperatura y el peso
  total de Fin de Ciclo sólo se miraban en pantalla. Ahora, al enviar, la fila de Salas o Zonas con una lectura fuera de rango se queda y se
  dice cuál; lo demás sale. Un Fin de Ciclo guardado sin su peso también se queda: se le pone con «⚖️ Peso total», en la lista de lo guardado.
  Lo vigila `mad-retener-guardado.test.js`.
- **«☁️ Enviarlas» pide la corrida o el técnico que falte** (2026-12-30, punto 7; usuario: «Pedir el dato y enviar»): se toma el de otra ficha de
  ese día o se pregunta, todo antes del primer envío, y queda puesto en la ficha. Cancelar deja ese día sin enviar. Lo vigila
  `pendientes-dias-anteriores.test.js`.
- **Corregir un desove con una N2 o N5 que no existe se bloquea** (2026-12-30, punto 8), como en el alta: la corrección se enviaba sin esa
  fecha y decía «registrada». Lo vigila `mad-desoves-corregir.test.js`.
- **Laboratorio envía en lotes** (2026-11-14). Microbiología, Calidad de Agua y Patología mandaban todo lo pendiente en un
  envío, y la hoja rechaza ENTERO uno de más de 300 filas (`LIMITS.<hoja>.maxRows` del GAS): tras unos días sin conexión, nada
  llegaba nunca. Ahora se reparte por SESIONES en envíos que caben (usuario: «Repartir por sesiones»; `_labEnviarPendiente`,
  `_labLotes`, `LAB_MAX_FILAS`), como Traslado con sus viajes: una sesión no se parte nunca, porque la hoja reemplaza por sesión y
  el segundo envío borraría lo del primero. Una sesión que sola pasa del límite no se envía y se dice; si un envío falla, lo
  enviado queda enviado y se dice cuántas sesiones quedan; sin señal, cada lote va a la cola con su marca. 🧬 Biomol: un día
  heredado (de antes de los análisis separados) va entero, porque la hoja reemplaza el día, y con más de 200 filas
  (`BIO_MAX_FILAS`) no se envía y se dice (usuario: «Avisar antes de enviar»). Lo vigilan `lab-lotes.test.js` (con los límites
  leídos de `GAS/Code.gs`) y el banco `mutar-lab-lotes`.
- **Pegar en una grilla lo que no cabe** (2026-11-14). El pegado desde Excel (`madGridPaste`) escribía cada celda en su sitio y
  saltaba, sin decir nada, lo que caía fuera: 60 filas pegadas en 🌊 Mareas (abre con 30) dejaban 30 fuera. Ahora (usuario:
  «Mareas crece; todas avisan») Mareas se agranda sola hasta que quepa (máximo 400 filas), guardando antes su borrador con
  cada fila EN SU SITIO (`_mareaGridEnSuSitio`: el de siempre compacta las filas vacías y lo pegado caería junto a la fila
  equivocada); si el borrador no se puede guardar, no crece. Lo que aun así no cabe —y en Biomol, Salas y Tanques, que no crecen
  solas: Biomol crece GUARDANDO— no se pega y un aviso dice cuántas filas o columnas quedaron fuera. En 🏠 Salas
  no avisaba hasta el 2026-12-25 (contaba como suyas las celdas de Zonas, que vive dentro); desde entonces también se dice qué
  valores no están en una lista desplegable. Lo vigilan `pegar-grilla.test.js`, `mad-zonas.test.js` y el banco `mutar-pegar-grilla`.
- **Una fecha posterior a hoy no se guarda ni se envía** (2026-11-14). Sólo Laboratorio y el reproductivo la rechazaban; las
  demás fichas la aceptaban, y un año mal tecleado dejaba los datos en un día que todavía no ha llegado. Ahora (usuario:
  «Bloquear, como Laboratorio») la fecha principal de cada ficha —Larvicultura y 📝 Blanco, los siete formularios de
  Maduración (también en «Revisar»), Algas, As Técnico, Score, Mantenimiento, Auditoría (cada siembra, transferencia y
  cosecha) y Traslado— no puede ser posterior a hoy, el del dispositivo: no se guarda, no se envía y se dice por qué. En las
  grillas de Salas, Tanques y Biomol no se puede elegir: la fecha vuelve a la que había. Quedan fuera las fechas futuras por
  naturaleza (las predicciones de 🌊 Mareas, N2/N5 de Desoves, la próxima parada de Mantenimiento) y la corrección de un
  desove ya enviado, cuya fecha no se edita. La regla es `_fechaPosterior`; la vigilan `fecha-futura.test.js` y el banco
  `mutar-fecha-futura`.
- **Importar un respaldo ya no sobrescribe sin la copia de antes** (2026-11-14). ⚙ Config → 📤 Importar descarga primero
  una copia de lo que hay en el equipo, pero la app sólo PIDE esa descarga: el navegador puede bloquearla o cancelarse, y
  aun así sobrescribía. Ahora (usuario: «Preguntar si la copia está») pregunta si la copia está en Descargas, nombrando el
  archivo, y sin un «sí» no toca nada; 📥 Exportar todo dice qué archivo bajó y que se revise en Descargas, en vez de
  «exportado». Medido en Chrome: con la pregunta abierta, la descarga empieza y termina. Lo vigilan `respaldo.test.js` y el
  banco `mutar-respaldo-copia`.
- **Lo que quedaba sin bloquear mientras se envía** (2026-11-15). Desde la pendiente 25 (usuario: «Bloquear mientras
  envía») los siete formularios de Maduración bloquean su panel mientras ☁️ espera a la red; seguían sin hacerlo ☁️ Guardar
  corrección de un desove (espera a que se vacíe la cola), ☁️ del Control Broodstock y los cuatro envíos del reproductivo
  (📋 Procesar registro, ➕ Registrar todos, 🔄 Procesar transferencia, ✅ Registrar con la elegida), que esperan a leer la
  MATRIZ. Un segundo toque mandaba lo mismo dos veces y lo tecleado en la espera se borraba sin haber viajado. Ahora los
  seis se envuelven en `_madGridBloqueada`, como los demás. Lo vigilan `bloqueo-al-enviar.test.js` y el banco
  `mutar-bloqueo-al-enviar`.
- **Un borrador o un ✏️ de Maduración vuelve sin lo viejo que no se tecleó** (2026-11-15). Un borrador y la copia para ✏️
  Editar son el panel tal como estaba: al traerlos volvían el cuadro ℹ️ de ayuda de entonces (el de Inf. Supervisor no
  enseñaba su texto nuevo), la lista 💾 y el registro de envíos, el resultado de 🔍 Revisar y, en Desoves, los totales y
  los pendientes. Ahora `_madPanelRestaurar` pone la ayuda de la versión en uso, repinta la lista, el registro y los
  pendientes, y quita el 🔍 viejo (usuario: «Quitarlo al abrir»). Y al cambiar de día, la fecha de SÓLO LECTURA de una
  corrección ya no toma la del día elegido: se habría guardado como fila nueva de otro día. Lo vigilan
  `mad-restaurar-panel.test.js` y el banco `mutar-mad-restaurar-panel`.
- **🔧 Mantenimiento: la ficha siguiente sigue al reloj** (2026-11-15). Al guardar una ronda o un trabajo, el siguiente se
  prepara en ese momento, y salía con la fecha (y en la ronda, la hora) del guardado anterior si se hacía horas o días
  después. Ahora (usuario: «Que siga al reloj») una ficha EN BLANCO toma, al abrirla, la fecha y la hora de ahora; en
  cuanto se anota algo, o se cambian la fecha o la hora a mano (la marca `_aMano`, que no viaja a la hoja), se respeta lo
  puesto, y una guardada abierta con ✏️ conserva la suya. Lo vigilan `mnt-ficha-al-reloj.test.js` y el banco
  `mutar-mnt-al-reloj`.
- **Larvicultura y Lab. Algas: lo de días anteriores.** Se guardan por día y la app lee los de hoy, así que lo no
  enviado dejaba de verse a medianoche y la limpieza lo borraba. Ahora la limpieza no lo toca y, al abrir el módulo,
  un aviso dice qué quedó y de qué día, con **«☁️ Enviarlas»** (cada ficha a su hoja con SU fecha: las de Datos de un
  mismo día, un envío por fecha) y **«🗑 Descartarlas»**. Si sólo queda eso, 🔄 lo dice en vez de «No hay datos pendientes».
- **🔄 envía cada cosa con SU fecha** (2026-11-05). En Larvicultura, un envío por fecha, de la más vieja a la más nueva, y
  **sólo con lo pendiente**: antes, una Calidad de ayer junto a la Población de hoy se escribía en la fila de hoy, y lo ya
  enviado volvía a viajar sin ir en la marca, así que desde la cola podía escribir un valor viejo encima de una corrección.
  Cada envío se arma justo antes de salir, con su marca, para que lo guardado mientras sale el anterior viaje en el suyo.
  En Biomol, 🔄 envía también los análisis pendientes de OTROS días (usuario: «Enviar todo») y vuelve al que estaba en
  pantalla; pasado el tope de 15 envíos por minuto, lo que queda se dice una vez y se envía en el siguiente 🔄.
- **Lo que se QUITA también se corrige en la hoja** (A10, 2026-11-06; usuario: «Sin tocar el Apps Script»). El Apps
  Script escribe por llave y no borra, así que lo que dejaba de viajar se quedaba en la hoja como estaba.
  **Desinfección:** se anota, por módulo y fecha, lo que viajó con contenido (`larv4_dx_enviado_v1`, 60 días); un
  elemento que vuelve a «—» sin observación propia viaja **con «—»** (por ☁️, 🔄 de hoy y 🔄 de días anteriores), y
  con todo vuelto a «—» se envía igual: la hoja queda en «—». Hasta el 2026-12-24 viajaba vacío, y el Apps Script
  conserva lo que había cuando una celda llega vacía: la hoja seguía en «Sí». Desde entonces también se corrige al borrar
  **sólo** el estado, la observación o la fecha del elemento. Lo ya corregido se olvida, y se anota sólo
  cuando el envío **llega o queda en la cola**: si se rechaza, el siguiente lo vuelve a llevar. El MCP no carga
  esas filas sin contenido (`filaDesinfVacia`, `src/core/sheets.js`): un módulo con todo desmarcado no sale «en
  desinfección» ni imprime páginas de «—» (revisión del 07-11).
  Y al cambiar la **fecha** de una ficha ya enviada pregunta si es una corrección (2026-12-28): si lo es, el envío del día bueno
  lleva también las filas del día equivocado, en «—»; si no, se quedan los dos días.
  **Microbiología, Calidad de Agua y Patología:** guardar OTRA fecha o corrida de una sesión ya guardada pregunta
  (usuario: «Preguntar cada vez»): **corrección** —lo viejo sale del historial y, si llegó a la hoja, su sesión se
  sustituye allí, en el mismo envío, por UNA fila con «⛔ ANULADA · pasó al …» en Responsable, con su clave exacta—,
  **otro análisis** —sesión nueva; lo viejo se queda— o **cancelar**. No se reemplaza «por sesión»: el número de sesión
  sólo cambia con 🧹 y un análisis reutilizado otro día la comparte (usuario: «Sí, así»). Las anulaciones esperan en
  `larv4_lab_anular_v1` hasta salir con el siguiente envío de su hoja; la corrección y su anulación se guardan
  **juntas o ninguna** (usuario: «Todo o nada»): sin espacio, el análisis sigue como estaba. Las dos claves llevan el
  prefijo de la app, así que entran en el respaldo; lo guardado con su nombre viejo pasa al nuevo (revisión del 07-11).
  El sistema no carga las filas «⛔ ANULADA»
  (`filaAnulada`, `src/core/sheets.js`). Las sesiones heredadas (sin número) siguen como antes.
  «Llegó a la hoja» (2026-11-14, punto 5 de la pauta del 12-11) es haber llegado ALGUNA VEZ: también si después se volvió
  a guardar con 💾 (sus registros se rehacen «sin enviar» y heredan `enHoja`) o si su envío espera en la cola; antes, en
  esos dos casos no se anulaba y la hoja quedaba con el análisis dos veces. El envío que lleva las anulaciones va marcado
  también con sus claves, para que la cola no lo deje adelantar a la sesión vieja. Y 🗑 de una corrección que no salió
  retira su anulación pendiente: la hoja conserva la fecha vieja, como promete el aviso (usuario: «Se queda como estaba»).
  Lo vigilan `lab-correccion-llego.test.js` y el banco `mutar-lab-correccion-llego`.
  En esas tres fichas (2026-12-28), un resultado que no es un número («Incontable») se marca en rojo y no se guarda ni se envía;
  y con la tabla vaciada no se envía nada de ese análisis, y se avisa (también en Biomol): antes salía lo viejo.
  **🎯 Score:** un tanque ya enviado que se vacía (🧹, siguiendo con la misma evaluación) viaja **anulado**: el mismo ID,
  sin puntos y «⛔ ANULADA · tanque vaciado» en Interpretación. Cambiar la fecha, el módulo o la corrida de la evaluación
  abierta pregunta: **corrección** (sus filas enviadas viajan anuladas, «pasó al …», y la de antes sale del dispositivo),
  **otra evaluación** (se queda) o **cancelar**. Sólo se anula lo que llegó a la hoja (`enviados` de cada evaluación; lo
  que espera, en `anular`). Una evaluación NUEVA que cae sobre una enviada no la toca (A9: lo que falta sigue en la
  hoja). Tras recargar la página, la app no sabe qué evaluación se continúa (A9): para anular, ábrela con ✏️.
  **🧾 Auditoría** (2026-12-28, usuario: «Anularla como en Score»): las filas de una auditoría enviada que se corrigen o se quitan
  viajan **anuladas**, con su mismo ID y «⛔ ANULADA · …» en Tipo; al cambiar su corrida o su módulo pregunta como el Score.
- **Reproductivo · elegir la hembra:** si el envío falla de verdad, los microchips elegidos **siguen** en la lista
  para reintentar (entregado o en cola, salen como antes).

Y en el **registro reproductivo** (punto 2a · E, decisiones del usuario) cada acción —un desove o una
mortalidad, un alta, un traslado, elegir la hembra— da **un solo aviso** al terminar: el resultado y, detrás,
lo que requiere atención (naranja; rojo si no se registró nada). Lo que va pasando se lee en la línea junto a
su botón, que se borra al terminar, y sus dos envíos (MATRIZ y Bitácora o Transferencias) no avisan por su
cuenta (`postPayload` con `sinAvisos`): se resumen en ese aviso. El resto de fichas avisa como siempre.

Y **un mismo envío no se escribe dos veces** (B5, 2026-10-19). Cada envío lleva su `reqId`, y el GAS lo marca al
escribirlo, y la marca dura 10 min: un reintento con esa marca contesta «ok» sin escribir. Desde la pauta del 04-11
(A5, usuario: «Solo en la app») el `reqId` es `sesión.n~huella`: un reintento —también desde la cola— y el mismo
contenido enviado dos veces seguidas conservan el suyo; pero un contenido que VUELVE después de otro distinto (28 → 29
→ 28), o tras recargar la página, lleva otro y se escribe de nuevo. No duplica filas: las hojas reemplazan por su llave.
Pero la marca se miraba ANTES de esperar
el candado, y un reintento que llegaba mientras el primero seguía escribiendo (el cliente corta a los 40 s) entraba
después y escribía otra vez: así salieron las parejas repetidas de `Control_Tanque` medidas ese día. Ahora
`doPost` vuelve a mirar la marca con el candado tomado y compromete lo escrito (`SpreadsheetApp.flush()`) antes de
soltarlo. Las parejas que ya están en la hoja son datos: no las toca.

Y **«ok» sólo se contesta cuando la hoja confirmó lo escrito** (punto 4, 2026-12-30, usuario: «Confirmar antes de decir ok»).
Ese `flush` callaba su error: si Google fallaba justo ahí, la app daba por enviado lo que la hoja no tenía, y la marca
descartaba el reintento. Ahora se confirma ANTES de marcar el envío; si falla, contesta «Error interno. Intenta de nuevo.»,
que la app trata como pasajero (el envío queda en cola), y el reintento escribe. En Camaronera (`camAccion_`), que no
tiene cola, el error se dice en pantalla.

### 5 · La LECTURA de Registros: por la exportación de Google, con el GAS de respaldo

Desde el 2026-09-24 (punto 2a · D, decisiones del usuario) todo lo que Registros lee de una hoja —el
registro reproductivo y los botones de Maduración (🔄 Recalcular, Ver saldo, Ver vivos, Proponer estado,
📥 Cargar…)— pasa primero por la **exportación directa del libro** (`_reproFetchSheet` → `_exportLeerHoja`
en `engine.js`), también justo después de guardar, y el GAS (`?p=rows`) queda de **respaldo**. Medido ese
día contra producción: el GAS tardaba de 17 a 140 s por hoja y fallaba a menudo; la exportación, de 0,4 a 5 s.

- **El XLSX de la hoja** (desde el 2026-09-29, 0v·2): `export?format=xlsx&gid=` —el `gid` lo da `/htmlview`—
  trae UNA hoja con todas sus filas y el tipo de cada celda, y se lee con el SheetJS de la página, como la da el
  GAS (fechas «yyyy-MM-dd», números y booleanos con su tipo, el texto tal cual, sin filas vacías). Hasta ese día
  eran dos exportaciones combinadas —gviz, con tipos pero que deja en blanco lo minoritario de una columna que
  mezcla números y texto, y el CSV—, y 🔴 **con un filtro puesto en la hoja gviz sólo da las filas visibles**: el
  emparejamiento se descuadraba y todo caía al GAS (pasó con MATRIZ, Bitácora y Tanques). Medido ese día: las
  hojas comparadas, iguales al GAS celda a celda, en 0,5–1,8 s cada una. gviz queda sólo para saber si existe una hoja
  que no está en la lista (por un nombre que no existe devuelve otra hoja sin avisar).
- **Lo que no se sabe imitar, o no es la hoja, se lee por el GAS, como antes**: un libro que no es de UNA hoja
  con ese nombre desde A1, una hora sola o una fecha anterior al 1-3-1900, un error (#N/A), una cabecera que es
  fecha, una página sin SheetJS, un fallo o 20 s sin respuesta. Una hoja que no existe se da por vacía, como la
  da el GAS.
- **Lo que se lee por el GAS se reintenta según POR QUÉ falló** (`_reproFetchSheet`). Sin red, no se reintenta
  (y no se culpa a Google). Un corte («Failed to fetch»): hasta 4 intentos, con esperas de 1,5 · 3 · 6 s, y
  ninguno nuevo pasados 30 s (1c, 2026-09-22). Un fallo de **ENTREGA** de Google: también hasta 4, con su propio
  tope de **90 s** (punto 5, 2026-10-01; `_reproEsEntrega`, `_REPRO_ENTREGA_TOPE_MS`). Medido ese día: el GAS se
  ejecuta siempre (`/exec` → 302); lo que falla a ratos es el segundo salto, en el que Google ENTREGA la respuesta
  (`script.googleusercontent.com`): un 404, 429 o 5xx, o una página en vez de datos, que suele llegar tras
  20–40 s. Es puntual en cada petición, así que insistir sí lo arregla, y por eso «no respondió en 30 s» cuenta
  también como fallo de entrega (decisión del usuario, que cambia la del 1c). Un 403 o un error del propio GAS
  siguen con 2 intentos. Comprobado en Chrome el 2026-10-06 con `index (8)` como archivo y los fallos
  provocados: un 404, una página de Google y un 404 sin cabecera CORS (que el navegador ve como un corte) se
  reintentan y la lectura llega; cuatro seguidos acaban en «Google respondió HTTP 404». Ese día, además, la
  primera lectura de la MATRIZ tardó más de 30 s en las dos corridas, y fue el reintento el que la trajo.
  🔑 Importa sobre todo sin HTTPS: `index (8)` abierto como archivo (las sondas; los equipos lo abren por HTTPS desde el
  2026-10-12, y entonces leen por la exportación, como el MCP) lee SIEMPRE por
  aquí (ver el punto siguiente). `?p=ver` y el aviso de ronda repetida de Tanques (`_madTqHojaFresca`) hacen UN
  intento a propósito.
- **Sólo con el GAS de producción y desde una página https**: el libro que se exporta es el que escribe ese
  GAS, y Google no deja leer la exportación a una página abierta como archivo. En `index (8)`, además, su
  CSP tiene que permitir `https://docs.google.com` y `https://*.googleusercontent.com`.
- **La confirmación de un chip dudoso** (1a) sigue leyendo por el GAS.
- ⚠ **Depende de que el libro siga compartido «cualquiera con el enlace»**, como el tablero: si se
  restringe, todo vuelve a leerse por el GAS, con la espera de antes.

### 6 · Camaronera: su propio camino, sin cola ni sello (2026-12-08)

La ficha **🦐 Chequeador** (módulo Camaronera de Registros) no escribe por la ruta de las hojas. Sus dos hojas,
`Camaronera Reservas` y `Camaronera Encuestas`, sólo se escriben por `camAccion_` (`GAS/Code.gs`), al que el `doPost`
entrega todo envío que trae `cam`: `reservar`, `soltar`, `liberar` o `encuesta`. Por la ruta genérica se RECHAZAN
(«las de Camaronera se escriben sólo desde su ficha»), aunque estén en `ALLOWED`.
- **Quién**: un nombre de la lista del GAS (`CAM_NOMBRES`, la misma de la app más el «Supervisor»), sin contraseña
  (decisión del usuario); el token compartido del `doPost` sigue siendo la única llave. El GAS comprueba que el nombre
  exista y que el tanque sea suyo; un tanque tiene como mucho una reserva activa, el dueño la suelta sólo el día en que
  la marcó y sin encuestas, y después sólo el «Supervisor» la libera.
- **La encuesta**: una por tanque y día, con la firma dibujada (sin ella no se guarda); la fecha y la hora las pone el
  GAS, y volver a mandarla ese día la reemplaza.
- **Sin cola**: el cliente envía al momento (`_camPost`, `engine.js`) y dice si no hubo red. Lo tecleado de una
  encuesta se queda en un borrador del dispositivo hasta guardarse (la de otro día sale arriba, para usarla hoy o descartarla). No pasa por el sello: no es una hoja posicional de
  Maduración.
- **Quién lo lee**: el modal 🦐 Chequeador del 👁️ Supervisor, sólo lectura. La capacidad `camaronera` de `?p=ver` la
  anuncia, aunque hoy ningún cliente lee `caps`: la única compuerta que la app mira es el sello.

## Reglas vigentes (lo que no es obvio leyendo el código)

### Identidad en el registro reproductivo

- **Un individuo es una CUATERNA: Trovan · Piscina · Código genético · Lote.** El mismo chip entra
  tantas veces como haga falta mientras esas tres no se repitan a la vez; ni el estado de la anterior
  ni las fechas deciden. El único rechazo es que esa cuaterna ya exista.
- 🔴 **Por eso TODO envío a la MATRIZ tiene que traer las cuatro columnas.** La mortalidad y el
  traslado sólo conocen el Trovan: copian el resto de lo que ya leyeron. Si una faltara, la fila no
  casaría con la suya y el upsert **añadiría una suelta** en vez de actualizar.
- 🛡 **Y el GAS se defiende de un cliente ANTERIOR a la cuaterna** (V2), que manda la mortalidad y el
  traslado con sólo el Trovan: una fila sin Piscina, Código ni Lote se resuelve por su Trovan si la hoja
  tiene **una** fila con él; con **varias**, se rechaza el envío entero y se dice que se actualice la app.
- **Sin la MATRIZ no se arma nada.** Ni eventos ni traslados: con Google caído se trabaja sobre la
  copia local, que guarda **la misma proyección que se le pide al GAS** y anota cuáles; una copia a
  la que le falte alguna de esas columnas no se usa.
- **El TR-ID no se repite** (A11, 2026-11-06; usuario: «Releer y no repetir»). Antes de numerar un traslado se
  **relee** «Maduración Transferencias», y el número es uno más que el MAYOR entre esa lectura, la del tablero y el
  último que dio el equipo (`larv4_mad_trseq`, que nunca retrocede y se reserva al enviar). Antes valía la lectura
  vieja y el contador sólo contaba sin ninguna: dos traslados seguidos podían sacar el mismo número (los repetidos
  de la hoja los corrige el usuario). Si la relectura falla, el número sale de lo que tenía, pero esa lectura vieja
  no vuelve a la caché: el Saldo la da por no leída y la pide (revisión del 07-11).
- **Un chip con DOS hembras vivas: el SISTEMA no elige; elige el USUARIO** (D17, R5). El evento sólo
  trae el Trovan, así que apuntarlo a una sería una convención — y sin las columnas de fecha (que la
  lectura no pidió hasta el 2026-09-24) el desempate caería en «la de más abajo en la hoja». Así que el
  evento y el TRASLADO se rechazan y el informe ofrece las dos, por su cuaterna, para registrar con la
  elegida (el traslado conserva su TR-ID). El alta ya avisa cuando el chip lo lleva una viva. Medido en
  producción el 2026-09-17: ningún chip con más de una hembra; cinco días después ya había chips con dos, todos
  de un mismo lote.
- 🔴 **Un chip reciclado es de la hembra que lo llevaba ESE día: la de ingreso más reciente, pero no antes
  de que muera la anterior.** La fecha de ingreso es la del LOTE, no la del chip: el lote del 29-08 recibió
  chips de hembras que murieron del 06 al 10-09. Un evento o traslado con fecha ANTERIOR a esa muerte no es
  de la nueva: no se envía y no la toca. **El DÍA de esa muerte sólo es de la que murió su mortalidad**; un
  desove o un traslado de ese día es de la nueva, viva, si ya había ingresado (usuario, 2026-09-24: «el
  sistema no debe atribuirle desoves a un organismo muerto»; caso real: un desove del 10-09, el día en que murió la anterior).
  Cada llamada a `individuoEnFecha` dice si el evento es mortalidad. 🔴 Para eso la lectura **pide
  «Fecha ingreso» y «Fecha muerte»** desde el 2026-09-24: `index (8)`, sin el store del tablero, no las
  tenía, y una mortalidad atrasada de la anterior iba a la nueva —viva— y la marcaba muerta. (Dejaron de
  pedirse el 09-14 porque costaban 10×; P15 las abarató y, medido, cuestan lo mismo.) Una copia local sin
  ellas ya no se usa. Sólo con una fecha en BLANCO no se puede comprobar: el evento va a la vigente con
  aviso, y la Consulta no parte el chip en hembras.
- **Ninguna fecha posterior a hoy** en el alta, el evento ni el traslado (2026-09-22: un alta grabada con
  29-09 en vez de 29-08 dejó a 67 hembras sin poder registrar nada en el MCP).

### Cuarentena

- **La cuarentena es de cada (lote, sala)**, no del lote: un lote puede estar en varias salas y una
  sala tener varios lotes. El ingreso reinicia el reloj **en su sala**, la cópula lo rompe **en su
  sala**, y el cierre sigue siendo del lote entero.
- **Lo que se mueve lleva su reloj.** La sala destino, si el lote no estaba, lo hereda; si ya estaba,
  manda **la cuarentena que termina más tarde**. Unos animales en cuarentena no dejan de estarlo por
  llegar a una sala que produce, y a la inversa la sala sigue en la suya. *(Revisado y ratificado el
  2026-09-17: la alternativa —que mandara el reloj del destino— permitiría «lavar» la cuarentena
  moviendo animales a una sala más adelantada, que es lo que la cuarentena existe para impedir.)*

### Las fichas de Maduración

- **Cada ficha guarda un borrador POR FECHA** (hasta 30 fechas, que no caducan: con la 31.ª se olvida la más
  antigua), al teclear, y lo trae al abrirse. Al cambiar
  la fecha con algo tecleado, lo tecleado **se lleva** al día elegido o se pregunta (2026-09-24: ver
  «La FECHA con algo tecleado», arriba). Se guarda el panel, no un modelo, así que una ficha que cambia
  después deja borradores con campos que ya no existen: `_madBorrAdaptar` los adapta al traerlos.
- **💾 Guardar local, separado de ☁️.** 💾 guarda el envío **ya construido** en el dispositivo sin
  tocar la red (no lo tecleado: reconstruirlo podría dar otras filas). ☁️ envía primero lo guardado
  —lo más viejo antes— y después lo de pantalla; si lo guardado falla de verdad se para ahí.
  Vive en `larv4_mad_loc_<ficha>`, **no caduca**, y con 30 sin enviar 💾 se niega.
  ⚠ Un guardado que se hizo con un esquema anterior (la hoja ganó una columna en medio después)
  **ya no se puede enviar**: se detecta en el cliente, se dice, y la lista lo marca en rojo para que
  🗑 sea lo evidente. No se descarta solo — es trabajo que hay que volver a registrar.
- **Desoves · las fechas de N2 y N5 salen automáticas, pero se pueden editar.** Desde el 2026-10-04
  (usuario): **N2 es el día siguiente al desove y N5 el día siguiente al N2** —también si la N2 se
  tecleó: la N5 sin fijar la sigue en el acto—. Vienen puestas y **siguen** a la del desove hasta que
  alguien las toque, y entonces quedan **fijadas** (fondo amarillo, como la fecha de aplicación de Fin
  de Ciclo); una N5 fijada no la mueve la N2. Lo ya escrito en la hoja no se toca. Un borrador de antes
  del cambio pone al día sus fechas de oficio sin fijar (salvo en un ✏️ Completar, donde la N2 viene de
  la hoja). El aviso «N2 ANTERIOR al desove» compara con la **fecha del desove** (un N2 contado ese mismo
  día no avisa). En el tablero (🥚 Reproducción), el N5 pendiente se espera el día siguiente a la
  «Fecha N2» de la hoja, o dos días después del desove si no la trae.
  Cada una se escribe **sólo junto a su cifra**, y el candado «N5 exige N2» mira la CIFRA, no la fecha
  —que viene puesta de oficio en todas—. Una fecha tecleada se valida como **día real**: `2026-02-31`
  pasa el patrón y no existe.
- **Desoves · pendientes (sin N5) · «🗑 Eliminar»** (usuario, 2026-10-04), junto a «✏️ Completar»: quita
  el desove **de este dispositivo, no de la hoja**. Lo guardado aquí se borra y la llave se **oculta** en
  este equipo (una fila de la hoja volvería a salir en cada lectura); en los demás equipos sigue saliendo.
  Pide confirmación; «👁 Mostrar ocultos (N)» y «↩ Volver a mostrar» lo recuperan (lo que aún no estaba en
  la hoja leída no se puede recuperar desde aquí, y se avisa). Volver a guardar ese desove en este equipo lo
  des-oculta. Los ocultos se podan solos cuando la hoja trae ese desove completo. Sólo interfaz: el cálculo de pendientes (motor y gemelo) no cambia.
- **Desoves · pendientes (sin N5) · totales del día** (usuario, 2026-10-09): al pulsar «🔄 Leer la hoja», encima
  de la lista (en `#md-pend-tot`, aparte de `#md-pend`) sale «Totales del día (todos los lotes)»: una fila por
  **fecha de desove** con la suma de sus lotes —desoves, huevos, hembras no viables, N2 y N5; huevos, N2 y N5 en
  miles— para revisar las cantidades finales del día. Suma **todos** los lotes de ese día, también los ya
  completos (un pendiente no tiene N5: sumar sólo la lista daría el N5 siempre vacío). Días: los que aún tienen
  algún lote sin N5 («⏳ N5 en n» / «⏳ N2/N5 en n») y el más reciente ya completo («✅»). Es la hoja con lo de
  este dispositivo encima, como la lista (lo ocultado con 🗑 cuenta: sigue en la hoja), y «📱 n» dice cuántos lotes
  del día llevan una cifra que la hoja leída aún no tiene. Sin la hoja leída (o si la relectura falla) no sale: le
  faltarían los lotes de los demás equipos. Motor `madDesTotalesDia` y gemelo `desovesTotalesPorDia`; los dos
  fusionan con la misma función que la lista (`madDesFundidos` / `desovesFundidos`).
- **Desoves · «⚠ ¿Desove REPETIDO?»** (H1 de la auditoría del 2026-10-13): la llave del GAS lleva la Fecha, así que
  el mismo desove enviado con una fecha y reenviado con la del día de al lado deja DOS filas (pasó el 08/09-10 y el
  11/12-10). Antes de enviar —en el ☁️ de la ficha, con lo de pantalla y lo guardado con 💾, y en el 🔄 global—, cada
  fila que va a CREAR una llave nueva se compara con la hoja recién leída y con el resto del envío: mismo lote y
  código, día anterior o siguiente, mismos desoves y huevos (> 0). Si casa, se pregunta: «Cancelar» no envía nada de
  Desoves; «Aceptar» envía y recuerda que la fila de la otra fecha hay que BORRARLA a mano en la hoja (la app no
  borra filas). Si la hoja no se puede leer, se envía como antes. Motor `madDesRepetidos` y gemelo `desovesRepetidos`
  (con su paridad); la lectura fresca es `_madHojaFresca`, la misma del aviso de ronda repetida de Tanques.
- **Desoves · «📥 Cargar»** (usuario, 2026-09-24), al lado de «✕ Quitar»: lista lo que está en
  **producción** a la fecha del desove —cada composición del Ingreso con vivos en una sala donde su
  lote produce— y un toque rellena lote, código genético y piscina **a la vez**, para que no se
  crucen. Una **pareja** del Ingreso (mismo «Grupo») es UNA opción, con códigos y piscinas unidos por
  «/» en el orden del grupo, como ya se escribía a mano (`AB · CG1/CG2 · 101/102`). Se toca, no se
  arrastra (arrastrar no funciona en pantallas táctiles). Usa la última lectura del libro, con
  «🔄 Releer»; no sale al completar un desove, cuya llave no cambia.
- **Desoves · ✏️ en el historial de 36 h** (usuario, 2026-09-24): a la izquierda de cada desove, lo
  abre para **corregirlo**, con la llave (fecha, lote, código) fija, como ✏️ Completar. Si ya llegó a la
  hoja **sólo viaja lo que cambió** —lo demás va vacío y el MERGE conserva lo que la hoja tenga, también lo
  que otro dispositivo completara después—, así que **vaciar un campo no lo borra** de la hoja (se
  avisa); si sigue **en cola**, se corrige **el envío pendiente en su sitio**, con huella nueva (con la
  vieja el GAS lo daría por escrito); si **no llegó**, se envía completo. La fila dice «✏️ corregido
  hh:mm» y conserva su hora. Una llave equivocada se corrige borrando esa fila en la hoja y registrando
  el desove de nuevo: la app no borra filas. **Lo que espera en la cola no sale del historial de 36 h**, por viejo que sea
  (2026-11-14, usuario: «Como el Historial»): antes, pasadas las 36 h, ✏️ desde el 📜 lo daba por llegado y mandaba sólo lo
  cambiado, que podía llegar antes que el original y quedar pisado por él.
  ⚠ Y la fecha de un desove que se completa o se corrige es su **llave**: traer su borrador no la mueve
  al día en que se tecleó (hasta el 2026-09-24 la movía, y el guardado iba a una fila nueva de hoy).
- **Fin de Ciclo · lo obligatorio** (2026-12-27, usuario): sin metabisulfito (kg) mayor que 0, o sin el peso promedio de cada
  sexo que sale, el cierre no se guarda ni se envía. El peso del sexo que ese cierre no saca no se pide.
  Desde el 2026-12-29 (usuario) tampoco sin el **peso total (kg)** de lo que sale, mayor que 0: es uno solo para todos los lotes
  del registro, y sin él no sale ninguno. Si ningún cierre saca animales, no se pide.
- **Fin de Ciclo · la fecha de aplicación** sale igual que la del registro y la sigue salvo que se
  cambie a mano. Mismo mecanismo `data-fijo`.
- **Inf. Supervisor** (`Maduración Mortalidad Desove`) lleva TRES cosas en la misma hoja: mortalidad
  de hembras, revisión de nauplios (una fila por revisión) y **alcalinidad por área, de día y de
  noche** — en la MISMA fila del área, así que anotar la de noche horas después no pisa la de día.
  ⚠ Fototropismo y Aireación llevan su PROPIA lista de valores aunque hoy coincida con la de
  Actividad: compartir el array haría que retocar una cambiara las otras dos en silencio.
  Cada registro lleva **Código genético y Piscina Broodstock** detrás del lote (usuario, 2026-09-24),
  con el mismo «📥 Cargar» de Desoves. El código es parte de la **llave**, como en Desoves —un pool es
  lote + código—: el mismo lote con otro código es otro registro, y sin código no se guarda.
  Un registro con sólo una observación pide el lote (2026-12-28); antes se descartaba sin decirlo.
  En «Tanques de desove», junto a las hembras, la **temperatura del tanque de desove** (usuario, 2026-10-04): va en su
  columna PROPIA, **«Temperatura tanque desove», la 22, DETRÁS del ID** —como la «Guía de ingreso»—, así que la hoja no
  se migra y el GAS no cambia (la añade `ensureHeaders`, el ID se localiza por su cabecera y la guarda de esquema sólo
  compara las columnas comunes). Sola también crea la fila de Desove; una que no es cifra es error y por encima de 40 °C
  avisa. Un borrador guardado antes del cambio recupera el campo al abrirse.
- **Ingreso · «Guía de ingreso»** (usuario, 2026-10-02): texto libre y opcional, UNA por ingreso (junto a la
  Fecha y el Lote), repetida en todas sus filas. En la hoja es la columna 19, **DETRÁS del ID**, a propósito:
  añadida al final, la hoja de producción no se migra —el GAS alarga la cabecera solo— y un equipo sin
  actualizar sigue escribiendo (le falta el final; el merge conserva la guía). Dos consecuencias en el GAS:
  la columna se escribe como texto «@» (localizada por la cabecera del envío; si no, Sheets guardaría
  «000123» como 123) y, como el ID ya no es la última, `upsertAstRows` lo busca por la cabecera de la hoja
  y, si ésta faltara, por la del ENVÍO —no por «la última columna», que sería la guía y duplicaría filas—.
- **Tanques · las observaciones son de multiselección** y llegan a la hoja **en el orden del
  catálogo**, no en el de marcado: si no, contarlas después sería imposible.
- **Salas · «Toneladas»** son las de CADA tanque, y el valor por defecto **se pre-rellena, no se
  impone**: manda lo que hay en la celda, un 0 incluido, y un defecto que nadie tecleó no cuenta como
  registro. Mandan las cifras del catálogo, no las del Excel de un módulo concreto.
- **Los pesos ♂/♀ del tanque, desde Tanques o desde Alimentación** (usuario, 2026-10-04). Un peso tecleado A MANO
  en 🍤 Alimentación —los «Manual» de «Fuente del peso», ya en su hoja— cuenta como peso del tanque **donde se usa
  el peso**: la ración al leer (fuente «Alimentación <fecha>»), el ⚖️ Saldo (peso del lote y carga; lee también esa
  hoja y, si aún no existe, sigue sin aviso) y, en el MCP, el resumen, el KPI de biomasa, los pesos de los lotes y
  los últimos pesos de Tanques y del detalle de sala. **El mismo día, sexo a sexo, manda 🛢 Tanques.** Los partes del
  día no cambian. Pieza común `madPesosDeAlimentacion` (motor) ↔ `pesosDeAlimentacion` (`mad-libro.js`), con
  paridad. Reenviar Alimentación el mismo día tras releer no pierde el peso tecleado.
- **📜 Historial** (usuario, 2026-10-04; 60 días hasta el 2026-11-03): lo enviado desde ESTE equipo en los últimos
  **7 días** (hasta 200 POR ficha) de las siete fichas de formulario y de Salas/Tanques (de sus propios registros); Broodstock, fuera.
  **Lo que sigue en la cola se queda**, por viejo que sea, con su copia para Editar (2026-11-05), salvo sin espacio
  (abajo). Cada
  envío —directo, en cola o desde 💾— guarda sus filas: se revisa, se imprime (📄) y se borra (🗑, sólo del
  equipo). **✏️ Editar** abre la ficha tal como se envió, en corrección (fecha FIJA y aviso), en los últimos
  **10** envíos de cada ficha (Alimentación, 3), y en lo que siga en la cola; guardar —con ☁️ o con 💾— reescribe las MISMAS filas (mismo ID) y
  avisa antes si cambió la llave. Desoves usa su propia corrección (sólo viaja lo cambiado). Un reenvío con las mismas filas
  SUSTITUYE a su entrada («🔁 reenviado»). Sin espacio se suelta primero la copia de la MATRIZ (ver «El espacio del
  navegador»), luego las copias para Editar y, al final, la mitad más vieja del Historial; **lo que espera en la cola no se
  suelta nunca, ni su entrada ni su copia para Editar** (2026-11-14, usuario: «No se tocan nunca»; antes se soltaba todo y el
  envío llegaba, pero ya no se podía corregir desde ✏️), y los envíos de la cola en sí tampoco. Y sólo se hace sitio para lo
  NECESARIO (las fichas, las grillas, la cola): la copia del autoguardado de cada minuto y la referencia de vivos de 🛢 Tanques,
  si no caben, no se guardan y no sueltan nada (usuario: «No, sólo lo necesario»; antes, con el equipo lleno y una grilla
  tecleada, cada minuto la copia recortaba el Historial a la mitad hasta tres veces). La copia de la SALIDA del módulo sí se
  hace sitio con lo ya enviado: entonces es lo único que guarda lo tecleado. Lo vigilan `purgas-cola.test.js` y el banco
  `mutar-purgas-cola`.
- **🧹 El espacio del navegador** (usuario, 2026-11-03: 7 días, «Sola, con indicador y botón»). El navegador da a cada SITIO
  ~5,24 millones de caracteres (medido en Chrome), e `index (8)` y el MCP están en el mismo sitio, así que los comparten; las
  demás apps publicadas en esa misma dirección también gastan de ahí. Salas, Tanques y Zonas no caducaban, y las tablets
  dejaron de poder guardar. Ahora un registro de esas tres listas se va del equipo cuando **ya se envió, su fecha es de hace
  más de 7 días y se envió hace más de 7 días**; lo pendiente no se borra nunca. En el libro sigue: en el equipo se pierde
  abrirlo con ✏️ y su PDF, y una corrección posterior se hace en la hoja. Corre sola al entrar en Maduración y al faltar
  espacio. ⚙ Config enseña cuánto se usa y en qué, y **🧹 Liberar espacio** lo hace a mano; la copia de la MATRIZ, sólo si se
  acepta (2026-11-05, usuario: «Preguntar»), porque sin ella y sin red el reproductivo no registra traslados ni eventos. Si falta espacio, lo primero que se
  suelta es la copia de la MATRIZ (`larv4_mad_matriz`, ~16 %), que se vuelve a bajar; guardarla, en cambio, nunca borra nada
  para hacerse sitio. Si aun así no cabe, 💾 lo dice y **lo tecleado sigue en pantalla**: antes la grilla se repintaba desde
  lo guardado y lo borraba. La regla la vigilan `mad-espacio.test.js` y su banco `mutar-mad-espacio`.
- **🔀 MIX: un desove de varios lotes** (usuario, 2026-11-03). Las copuladas de tanques de lotes distintos se juntan al desovar y
  sus huevos, N2 y N5 ya no se pueden separar. En Desoves e Inf. Supervisor, **📥 Cargar** trae una opción fija **MIX (-,-)**:
  pregunta qué lotes participan, dos o más, y rellena el lote —`MIX(BN,BO)`, en orden fijo: la misma mezcla, la misma llave—, los
  códigos y las piscinas. Escrito a mano se ordena solo (`mix(bo, bn)` es `MIX(BN,BO)`), y uno sin cerrar o de más de 40
  caracteres, o un código de más de 200 o una piscina de más de 60, es un error (2026-11-04). Dos códigos del MISMO lote no son
  un MIX: queda ese lote con los códigos juntos, porque las cifras sí son suyas. En la hoja es una fila más: el GAS no cambia. En
  el **saldo**, las hembras muertas de un MIX se reparten entre sus lotes según las hembras vivas de cada uno, la regla de un
  tanque mezclado, y el 📊 Saldo lo enseña con su tarjeta y su fila, que suma al total, mientras alguno de sus lotes siga en él
  («Con su fila y en el total»). En la **vista** va en su propia fila y sin repartir: cuenta en el total de la planta —también en
  la Tasa de desove, sobre las hembras de sus lotes— y no suma a ninguno de sus lotes, códigos ni piscinas; con uno de esos
  filtros puestos se queda fuera de las cifras y se dice aparte («🔀 Además…»), salvo si el elegido es el propio MIX, que se sigue
  ofreciendo en el filtro con su aviso. La ficha y los reportes de cada lote dicen en qué MIX participó, con sus cifras. Con una
  sala, cuenta en las salas de sus lotes. No tiene fila en 🧬 Lotes, que es de animales, y 🛢 Tanques no cambia. Lo vigilan
  `mad-mix.test.js`, `operativo.mix.test.js` y su banco `mutar-mad-mix`. **Límite sabido:** las reglas están probadas con
  datos de prueba y un MIX inyectado en Chrome. En la hoja ya hay MIX reales (2026-12-25): falta contrastar con ellos lo que enseña la vista.
- **Los botones lentos leen en PARALELO.** Medido contra el GAS vivo: 13,5 s → 3,4 s.

### Otras que han costado caras

- **Nada de lo tecleado se pierde porque otra cosa termine** (diagnóstico del 2027-01-02). Un envío, un recálculo o una lectura tardan,
  y mientras tanto se sigue escribiendo o se cambia de módulo. Reglas que quedaron fijadas:
  - 🔄 se queda con el módulo donde se pulsó (`_syncAllCuerpo`, `_mod`), y Parámetros sin corrida propia viaja con la de otra ficha de hoy;
  - As Técnico, Biomol y Población no repintan desde lo guardado si hay algo tecleado (`_astRepintarConservando`, `_tecleado` en
    `syncBioGrid`, `rcPob`); «Traer lo guardado» de Insumos de Algas pregunta si se tecleó durante la lectura;
  - ✏️ de una sesión de Microbiología abre UNA corrida: las demás del mismo análisis van en `meta.hermanas` y no se anulan;
  - pegar varias celdas en una grilla de Maduración no «baja» la primera: cada fila se queda con lo suyo y el resto, como estaba;
  - lo que no llegó se dice: un día recalculado sin llegar queda marcado en el Historial (`svPend`), un traslado sin paradas no se da por
    enviado, y una transferencia igual a otra ya registrada se pregunta (y exige sala y tanque de destino).
- **Población / Supervivencia = 0 es un valor REAL** (tanque vaciado o agrupado): se honra el 0 en
  vez de arrastrar el valor previo.
- **La supervivencia del módulo, UNA regla** (A22, 2026-11-06; usuario, C4): Σ último conteo ÷ Σ siembra (primer
  conteo > 0), tope 100 %; el 0 cuenta como 0; con siembra escalonada, cada día sólo los tanques ya sembrados; y un
  tanque entra sólo con un conteo POSTERIOR al de su siembra (no se da por 100 % lo no medido; «Pob. actual» sí lo
  cuenta). La aplican el KPI del Supervisor (`survival`), la curva (`moduleSvPopSeries`), el relleno del ICL
  (`svPopByDay`), la tarjeta «Supervivencia» y Comparar corridas de Larvicultura (desde el 2026-12-25; promediaban la
  columna de la hoja), su Score por tanque y la curva de OM vs Tex (desde el 2026-12-28), Visitante y Comparar Tanques del Supervisor (desde el 2026-12-29) y la columna «Superv.» de cada módulo en Producción Omarsa (`modCorStats`; el «% Superv. corrida», el
  Subtotal y el Total, no: dividen la cosecha entre la siembra de todos los tanques); lo vigila `supervisor/supervivencia-regla.test.js` con los
  mismos datos. Antes, con los mismos datos, daban cifras distintas. La tabla de Siembras
  mide otra cosa a propósito, hasta el TRASLADO (sin el despacho, para «A cosechar»): «Superv. al traslado».
- **Microbiología:** los niveles se RECALCULAN desde el UFC con los umbrales por área × parámetro.
- **El analista, en una sola grafía, CON tilde.** La captura canoniza al guardar y el tablero pliega
  al leer, así que las filas ya escritas **no se migran**. Un nombre fuera del catálogo se respeta.
- **Biomol:** el tope del cliente y el del GAS **no pueden ser el mismo número**; la prueba exige la
  desigualdad, no el valor.
- **Un tope de espera a `?p=ver` tiene que contar con el arranque en frío de Apps Script.** Medido:
  2,5–4,9 s en caliente, 10,8 s la primera llamada.
- **Traslado · la Ubicación lleva su «-».** El saneado anti-fórmulas del texto (`sanitizeStr` en el cliente,
  `cleanCell` en el GAS) quita el «-» inicial, y la latitud de Ecuador es negativa. Las coordenadas van por su
  vía numérica, y la Ubicación «lat, lon» por la suya: tal cual SÓLO si es exactamente «número, número» —el
  mismo patrón en el cliente (`trasUbicacion` / `celdaUbicacion`) y en el GAS (`ubicacionConSigno_`)—. Arreglar
  sólo el GAS no bastó: el cliente la saneaba en DOS sitios (al enviar y al pasar la pantalla al registro), y el
  segundo sólo lo vio un navegador real.
- **`inset` no existe en los navegadores viejos** (llega con Chrome 87 / Safari 14.1): allí una capa a pantalla
  completa con `inset:0` sale como una caja arriba a la izquierda (le pasó a la entrada el 2026-10-01). Con
  `target: 'es2019'` a secas, esbuild lo deja pasar —y hasta junta los cuatro lados en `inset:0`—, así que
  desde el 2026-10-02 el build declara navegadores (`build.cssTarget`, `CSS_NAVEGADORES` en `vite.config.js`)
  y esbuild TRADUCE todo `inset` del CSS de `src/` a los cuatro lados (medido: además sólo añade prefijos).
  Lo que el build no toca se escribe ya con los cuatro lados: los estilos en el código (`style="…"`),
  `engine.js` —que se publica tal cual— y el CSS de Registros, que tiene que seguir igual que el de
  `index (8)`. Lo vigila `src/sinInset.test.js` (y `entryScreen.test.js`, las tres capas de la shell).

## Pendiente

> **Qué recoge esta lista, y qué no** (2026-10-26, decisión del usuario: «cada una con su papel»). Sólo lo pendiente
> del CÓDIGO y del DESPLIEGUE: lo que necesita quien lea o publique este repo. La lista de trabajo completa —las
> decisiones del usuario, lo de campo, lo que está en vigilancia y en qué orden se aborda cada cosa— vive en el punto
> de guardado de la memoria del proyecto, que no se versiona; y la seguridad, en un documento aparte, fuera del repo:
> éste es PÚBLICO, así que aquí sólo va lo que ya se puede decir en público. Lo que se cierra sale de aquí (a «Hecho y
> vigilado», abajo): dos listas que repiten lo mismo acaban divergiendo, y ésta ya había divergido de la pauta.
>
> Lo que depende del despliegue **se comprueba contra el despliegue**, no se lee de aquí. Esta lista
> ya ha estado equivocada dos veces por describir un estado en vez de apuntar dónde mirarlo.
> 🔍 Para medir el estado real: `node estado-maduracion.mjs` (sólo lectura). Ése y los demás guiones que este README
> nombra sin ruta (`verificar-todo`, `paridad-fichas-std`, `pages-vs-dist`, `tras-despliegue`…) no están en el repo:
> son del utillaje local, que vive fuera del repo, en la máquina desde la que se publica.

**Bloquea producción**

1. 🔴 **El token compartido** (la S1 del documento de seguridad). `SHARED_TOKEN` está vacío: la escritura sobre las hojas de producción
   sigue siendo anónima. Se activa desde el panel de Apps Script (Propiedades del script), sin tocar
   código: el código que lo lee ya está desplegado. ⚠ El orden importa: primero el token en ⚙ Config
   de TODOS los dispositivos y después la propiedad; al revés, nadie puede escribir. «Bloquea» dice lo GRAVE
   que es, no cuándo se hace: el momento lo fija la lista de trabajo (hoy, con el resto de la seguridad, al final).

**Por validar en producción**

2. **Estrenar lo desplegado.** Si el GAS desplegado es el del repo NO se lee de aquí: esta línea lo afirmó
   «desde el 2026-09-21» y caducó el 24, cuando la firma nueva cambió el sello. 🔑 El sello del
   día tampoco —esta línea citó dos sellos que caducaron el mismo día—: lo dicen `?p=ver` y
   `estado-maduracion.mjs`. Falta que lo desplegado se use de verdad:
   - Las hojas que aún no existen nacen con su primer envío y tienen que nacer con la cabecera actual.
     Cuáles existen ya, y con cuántas columnas, lo dice `estado-maduracion.mjs` para las de Maduración, no esta
     lista; `Mantenimiento Trabajos` y `Lecturas`, `Registro_Score`, `Patología en Fresco`, `Insumos Algas`, `Equipos AsT` y las dos de
     Camaronera (`Camaronera Reservas` y `Encuestas`) no las mira: se ven con `?p=rows` del GAS (`Mantenimiento Equipos`
     y `Plan` no: no están en `ALLOWED`, se editan a mano y se leen por la exportación).
   - En cada dispositivo, recargar la app y pasar ⚙ Config → «🔗 Probar conexión»: tiene que mostrar
     ese sello. Una copia de `index (8)` con OTRO sello no envía las fichas selladas —calcula, guarda
     en el dispositivo y lo dice— y se sustituye por la actual.
     ⚠⚠ **Ese sello es necesario pero NO suficiente, y conviene saber por qué** (medido el 2026-09-20).
     El sello es la huella de `GAS/Code.gs`, así que **todas** las copias hechas entre dos cambios de
     `Code.gs` enseñan el mismo y pasan «Probar conexión» igual, aunque a una le falte código: así
     estuvieron los tres `index (8)` de Music con `55acbff1b746` durante dos días. Lo que prueba es
     que la app habla con ESTE GAS; no prueba que sea la build de hoy.
     🔑 **La única identidad fiable de una copia es su sha1**, y la app no lo enseña por ningún sitio:
     se compara con `sha1sum` tras copiarla. ⚠ **El sha1 del día NO se escribe aquí** —caducó una vez,
     el 2026-09-20, cuando esta línea siguió diciendo `2e806a50…` después de que P12 dejara la copia
     buena en otro sha1, y quien la siguiera habría dado por buena la build ANTERIOR—. Se pregunta:
     `git -C "C:/Users/Usuario/Music" log --oneline -1` y `sha1sum "index (8).html"`.
   - En un TELÉFONO real, con su red: la lectura del libro hoja a hoja, la 2.ª apertura con lo guardado, la franja de
     versión nueva, las vistas que se bajan al abrirlas y la maqueta de Planta. Todo eso está probado en un equipo de
     escritorio (`tras-despliegue`), no en un celular.

**Abierto**

3. **Microbiología · Patología en fresco** espera a que los usuarios estrenen su hoja (nace con su primer envío).
   Mientras no haya ninguna, la vista lo dice tal cual (y cómo nace la hoja); cuando lleguen filas, las CUENTA y dice
   dónde verlas («La pantalla de detalle aún no existe: por ahora se consultan en la hoja…», `patologiaAvisoHTML` en
   `microbiologia/index.js`; punto 28 de la pauta del 12-11, «Sólo el texto, por ahora»): su pantalla de detalle está
   por hacer, cuando haya análisis reales con los que diseñarla.
4. **Deuda técnica.** `public/registros/engine.js` sigue siendo un monolito (`wc -l` da la cifra). Su plan de retirada
   es [`docs/analisis/10-plan-engine.md`](docs/analisis/10-plan-engine.md) (2026-10-28): la anatomía medida, lo que no se
   puede romper, la decisión sobre el gemelo `index (8)` (generarlo desde el repo o seguir a mano) y las tajadas en orden
   de riesgo; el de `04-refactor-plan.md` y el del artifact del 2026-08-11 caducaron. De la misma familia, los módulos más
   grandes: `maduracion/operativo.view.js`, `microbiologia/index.js`, `biomolecular/index.js` y `supervisor/module.js`.
5. ~~**Lo que el diagnóstico del 2026-11-09 dejó abierto en el código**~~ → CERRADO el 2026-12-16 (ver «Hecho y vigilado»).
6. ~~**La ficha de captura de Microbiología y su PDF rotulan «UFC/mL» para todo**~~ → CERRADO el 2026-12-18 (ver «Hecho y
   vigilado»).

## Hecho y vigilado

Lo que salía en «Pendiente» y ya no es un pendiente: o se cerró, o es una salvaguarda que sigue en pie. Se conserva
aquí porque explica POR QUÉ las cosas son como son.

**Hecho, y comprobado**

- ✅ **«Pendiente 6», cerrado el 2026-12-18** (usuario: «La unidad de cada formato»): la captura de Microbiología —la ayuda del
  Nuevo análisis, el Reporte y el PDF— rotula los UFC con la unidad de cada formato junto a su nombre (agua por mL, animal
  por gramo, superficie por placa), con la misma tabla que el tablero: `micUnidadUFC` en `engine.js` e `index (8)`, atada a
  `unidadUFC` de `microbiologia/data.js` por `micUnidad.test.js`. Sólo el rótulo: el valor no cambia.

- ✅ **«Pendiente 5» (del diagnóstico del 2026-11-09), cerrado el 2026-12-16** al leerlo contra el código:
  - los dos comentarios que «no decían la verdad» ya la decían: la cabecera de `safeSetItem` cuenta las SIETE estrategias
    (corregida el 03-12) y la nota de Ingreso dice que `madIngRowId` SÍ lleva el código genético; el tercero, el de `Code.gs`
    que decía que la cola «caduca», se corrigió ese día (sello nuevo: se publica con el próximo despliegue del GAS);
  - **el respaldo** (`exportBackup`) sigue sin poder saber si la descarga llegó —ningún navegador lo dice, y Chrome en Android
    no tiene un «guardar como» que lo confirme—, pero el riesgo que importaba ya está cubierto desde el punto 26 (2026-11-14,
    usuario: «Preguntar si la copia está»): exportar dice «revisa que esté en Descargas» y no «exportado», e importar no
    sobrescribe nada sin que se confirme que la copia está. Revisado el 2026-12-16: no hay más que hacer en el código.

- ✅ **Tres que seguían en «Pendiente 5» y ya estaban cerrados** (los sacó de ahí el diagnóstico del 2026-12-03, leyendo el
   código):
   - **Inf. Supervisor**: un borrador o un ✏️ ya vuelve con la ayuda de ahora, no con el recuadro viejo (`1b18242`, punto 7
     de la pauta del 12-11; lo vigila `mad-restaurar-panel.test.js`).
   - **El nombre del TXT de Microbiología** con la fecha local ya tiene su prueba (`eaa14ce`, `nombreTxt.test.js`).
   - **Dos equipos, el mismo envío en menos de 10 min**: decidido y hecho (punto 24 de la pauta del 24-11, usuario: «Que la
     app lo diga», `07fe6cb`): el «ok» sin escribir llega como `dedup` y la app dice que ese envío ya había llegado, en vez
     de un ✅ sin más.

- ✅ **El vaciado (2026-09-20) y P12 (2026-09-21).** Se retiraron del documento todas las hojas de
   Maduración salvo las del reproductivo —`MATRIZ` y `Bitácora` siguen ahí, con sus miles de filas— y el
   registro se está estrenando. Y `Maduración Tanques` quedó en sus 15 columnas: se re-desplegó
   `GAS/Code.gs` (P12, `1006532`: `madKeyCols` de `[0,1,3,16,17]` a `[0,1,2,13,14]`) y se borraron de la
   hoja `Lote` y las dos `Población inicial`, que estaban vacías en todas las filas. Comprobado después:
   la cabecera es la del código, los datos no se corrieron y la `Hora` sigue siendo texto —si volviera a
   ser una hora de Sheets, la llave dejaría de casar y cada reenvío duplicaría el parte—.
   🔑 Cuántas filas tiene hoy, y si la cabecera sigue siendo la del código, **no se lee de aquí**: lo dice
   `estado-maduracion.mjs`, que mira también `Tanques` y `Sala`.
- ✅ **Un parte de Tanques REENVIADO corrige su fila, no añade otra** (la llave de P12, `[0,1,2,13,14]`: Fecha, Sala,
   Tanque, Hora y Parte). **Validado** (re-medido el 2026-10-26 sobre la hoja entera): ninguna llave repetida; las filas
   sin «Parte» que se contaron el 15-10 ya no están. (Estuvo en «Pendiente» con su ✅ hasta el 2026-10-29.)

**Salvaguardas que siguen en pie**

- **Paridad · lo que `verificar-3copias-v3` sólo compara por NOMBRE** entre `engine.js` e `index (8)`. Desde el
  2026-09-22 saca las funciones con un parser y compara las que delegan en `__rgLib` TRADUCIENDO la llamada
  (`window.__rgLib.x` ↔ `_reproX`): tienen que salir iguales. Sólo quedan por nombre las de su lista cerrada
  `SOLO_POR_NOMBRE` —las siete fichas estándar, utilidades de una línea de `src/core` y la lectura del store—;
  cuántas son lo dice él al correr («sólo por nombre»). (Hasta ese día toda función que delegara pasaba sin mirarla,
  y así divergió la Consulta del reproductivo.) ✅ **Y desde el 2026-10-24 eso ya no queda sin vigilar** (era el
  punto P10 de la pauta de trabajo, no el percentil): `paridad-fichas-std` (utillaje) arranca los dos motores y compara el COMPORTAMIENTO de las 7 fichas y
  de esas utilidades —lo que se ve y lo que se guarda—, con sus diferencias visuales conocidas registradas aparte;
  corre en la batería completa y, desde el 2026-10-26, en el pre-push. Las contrapartes EN LÍNEA de la librería del
  reproductivo no las compara él: las ejecuta `paridad-repro-reciclaje`, sobre los mismos casos que el módulo.
- **El tablero de Maduración: COMPLETO (Fase 0 y F1–F7).** Están sus sub-vistas —de
   📊 Estado actual a 🖨 Reportes, y detrás Microbiología y agua, Biomol y Mareas: 15 el 2026-10-29; la lista viva
   es `SUBS`—, con los filtros, el período «ciclo del lote»,
   las etiquetas de filtros activos y el KPI de biomasa, y el Broodstock dentro de 🧬 Lotes.
   🖨 **Reportes** (F7, 2026-09-22) trae los CUATRO del plan. **F7.1**, el **parte diario de UNA página**, en pantalla, en PDF y en Excel
   (`operativo.reportes.js`). 🔑 No calcula cifras propias: llama a las mismas funciones puras del tablero con
   un período de **un día**, para que el papel no pueda contradecir a la pantalla. Reglas cerradas con el
   usuario: el parte es el **día de la foto** y **hereda los filtros**, que se IMPRIMEN en la cabecera
   («⚠ PARTE FILTRADO — Sala 2»); el día se cambia desde el panel y **mueve la foto del tablero**; las tablas
   caben en una hoja y dicen «**+ N más** (total N)» al recortar, mientras el **Excel lleva las filas
   completas, una hoja por bloque**; el PDF se imprime con la maquinaria del Supervisor (`printFichaDocs`:
   iframe oculto, sin pop-ups) y lleva **código verificador del CONTENIDO** —el sello de generación queda
   FUERA del hash, así que dos impresiones del mismo parte dan el mismo código—. La vista previa es ese mismo
   documento, dentro de un iframe.
   🆕 **F7.2** añade dos reportes más en la misma barra: el **semanal por lote** —los siete días que terminan en la
   foto (el período «7 d» del tablero, no la semana natural) con **una página por lote**: los que tienen vivos más
   los que **cerraron dentro de la semana**— y el **cierre de lote**, que cubre la **vida** del lote
   (`cicloDelLote`: de su ÚLTIMO ingreso a su cierre, o a la foto) con la **cascada del cuadre** y el rótulo
   «EN CURSO» si sigue abierto. Las curvas se dibujan con un SVG en línea (un PDF se imprime en un iframe sin
   librerías cargadas) y cada página del documento lleva **su propio** código verificador.
   🆕 **F7.3 cierra F7** con el reporte de **Broodstock**: una página de resumen con la tabla del **último corte**
   y sus dos avisos (la piscina que dejó de cargar y la que el Ingreso nombra sin Broodstock), y **una página por
   piscina** con su curva de peso, sus cortes, los lotes que salieron de ella y sus observaciones. ⚠ Es el único
   reporte que sigue el **período del tablero** (los otros tres llevan el suyo), y una **sobrevivencia que no puede
   ser un porcentaje se imprime como vino y marcada**, igual que en pantalla.
   🆕 **0r·4** (2026-09-28): el diario y el semanal llevan en SU barra el «Lote → Código genético» del tablero —los
   MISMOS filtros, como el día del parte: no puede haber dos que discrepen—, y en el parte diario las bajas, que van
   por tanque, **dicen** que no se filtran por lote ni por código genético.
   ⚠ Se desarrolla con fixtures FICTICIOS, y se contrasta con `auditar-tablero-mad-real.mjs` y
   `medir-tablero-mad-real.mjs` (utillaje). 🔑 Desde el 2026-09-20 esas dos **cuentan cuántas
   comprobaciones ejercitaron dato y cuántas salieron verdes EN VACÍO**, y nombran las hojas sin
   ninguna fila: tras el vaciado daban «todo en ok» sobre cero, que es un verde que no prueba nada.
   Cuánto cubre hoy el contraste **no se lee de aquí**: lo dicen ellas al correr.
   ✅ **Y que alguna salga EN VACÍO no es un defecto del tablero** (decisión del usuario,
   2026-09-21): una hoja que aún no tiene filas no da con qué contrastar (cuáles, lo dice `estado-maduracion.mjs`).
   Cada pieza se contrasta **cuando su hoja reciba sus primeras filas**, no antes — y el censo sigue diciéndolo en
   crudo a propósito, para que ese verde sobre cero no se confunda nunca con una prueba. (Aquí decía «que hoy salgan
   muchas»: era el estreno del registro, en septiembre; el 2026-10-26 el contraste con el libro real dio una sola en
   vacío, la de las salas 4A/4B, que ya no existen.)
- **La CI sigue sin poder vigilar `index (8)`** —`deploy.yml` corre lint, vitest, auditorías y build, y
   ninguna de las cuatro ve un archivo que no está en el repo—, pero desde el 2026-09-20 **ya no depende
   de acordarse**: un hook `pre-push` corre `node verificar-todo.mjs --copias` (las que comparan
   repo ↔ `index (8)` —funciones, constantes, estilos, marcado, SheetJS, plantillas del GAS, sintaxis,
   que esté versionado y, desde el 2026-10-26, el COMPORTAMIENTO de las 7 fichas estándar
   (`paridad-fichas-std`, sin su autoprueba, que es lenta y se queda en la batería completa)—, unos
   segundos; **cuántas son lo dice ella al correr**: aquí ponía «seis» y eran ocho desde que entraron
   `verificar-constantes` y `verificar-index8-git`, y «~1,8 s» hasta la paridad de las fichas) y
   **para el push** si divergen. Falla CERRADO: si falta el utillaje o falta `index (8)`, también para y
   lo dice. Salida deliberada: `git push --no-verify`.
   🔑 Y desde el 2026-09-21 hace una segunda pregunta, porque este repo es PÚBLICO: `verificar-sin-reales.mjs`
   mira el rango EXACTO que se empuja —las líneas añadidas por cada commit y sus mensajes— y **para el push**
   si se va a publicar un dato real (textos del Excel de Broodstock, sus variantes o Trovan de la MATRIZ). Lo
   que ya estaba publicado avisa sin bloquear, y nunca imprime el valor. **No va en la CI, a propósito**
   (2026-10-22, usuario): la CI corre DESPUÉS del push, cuando el árbol y los mensajes ya están publicados en
   GitHub —sólo podría frenar Pages—, y necesitaría los datos reales que vigila. Su caché de Trovan se renueva
   sola si tiene más de 7 días.
   ⚠ El hook vive en `.git/hooks/`, que **no se versiona**: es local a esta máquina, igual que
   `index (8)`. Quien clone el repo en otro sitio no lo tiene — y allí tampoco hay `index (8)` que
   comparar. La lógica sí está versionada, en el utillaje.
