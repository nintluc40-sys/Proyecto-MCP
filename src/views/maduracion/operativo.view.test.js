// @vitest-environment happy-dom
/* ============================================================
   MADURACIÓN · OPERATIVO — la vista del tablero (F1)

   Pinta de verdad (happy-dom) con un store de filas ficticias como las del export, y recorre lo que el usuario
   aprobó: los filtros en cascada, el período y la foto, los indicadores, el mapa y sus colores, la ficha de un
   tanque, las alertas, los últimos registros, las cuarentenas, las tarjetas de sala y su detalle. Las CIFRAS las
   prueban operativo.tablero.test.js y su banco; aquí se exige que lleguen a la pantalla, que los controles hagan lo
   que dicen, y que todo lo que viene del Sheet salga escapado. Cada prueba carga los módulos de nuevo (el estado de
   la vista dura la sesión) y fija el día en el 19/09/2026.
   ============================================================ */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
/* F6 · los tipos de aviso que el libro sabe anotar: la pantalla tiene que enseñarlos TODOS. Es una constante pura. */
import { TIPOS_AVISO, ESPERA_DIAS, ETIQUETA_HOJA } from './operativo.tablero.js';

vi.mock('../../core/charts.js', () => ({
  makeChart: vi.fn(),
  destroyChart: vi.fn(),   // 0r·2 · se vigila que la pestaña «🦐 Cópulas» suelte su gráfico al cerrar
  destroyAllCharts: vi.fn(),   // 2 · se vigila que salir de 🌊 Mareas suelte sus gráficos
  Chart: class {},
}));
/* F7 · se sustituye la IMPRESIÓN, no el módulo entero: `operativo.reportes.js` toma de aquí `fnv1a`, que es el
   código verificador del parte. Mockear el módulo completo lo dejaría sin él y la prueba pasaría por el motivo
   equivocado. Imprimir de verdad no se puede: happy-dom no tiene diálogo de impresión. */
vi.mock('../supervisor/fichaPdf.js', async (original) => {
  const real = await original();
  return { ...real, printFichaDocs: vi.fn(() => true) };
});
/* 0f · 8 · «Abrir en 🦠 Microbiología» cambia de vista: aquí no hay vistas registradas, así que se vigila la LLAMADA. */
vi.mock('../../ui/router.js', async (original) => {
  const real = await original();
  return { ...real, changeView: vi.fn() };
});
/* 0r·3c · se CUENTA cuántas veces se normaliza Biomol (la precarga en reposo lo hace una vez por carga). */
vi.mock('../biomolecular/index.js', async (original) => {
  const real = await original();
  return { ...real, normalizeRows: vi.fn(real.normalizeRows) };
});
vi.mock('../microbiologia/index.js', async (original) => {
  const real = await original();
  return { ...real, microPreseleccion: vi.fn() };
});
/* 0r·3d · y cuántas veces se funden y se miden las muestras de 🦠 (su precarga en reposo lo hace una vez por carga). */
vi.mock('../microbiologia/data.js', async (original) => { const real = await original(); return { ...real, meltRow: vi.fn(real.meltRow) }; });
vi.mock('../microbiologia/calagua.data.js', async (original) => { const real = await original(); return { ...real, calMeasured: vi.fn(real.calMeasured) }; });

const O = 'Maduracion';
const ING = (fecha, lote, sala, tanque, machos, hembras, cg = 'CA') => ({ _SheetOrigin: O, 'Camaronera origen': 'X', Fecha: fecha,
  Lote: lote, 'Código genético': cg, Sala: sala, Tanque: tanque, Machos: machos, Hembras: hembras });
const TQ = (fecha, sala, tanque, extra) => ({ _SheetOrigin: O, 'Machos muertos': '', Fecha: fecha, Sala: sala, Tanque: tanque, ...extra });
const SALA = (fecha, sala, extra) => ({ _SheetOrigin: O, 'Temperatura 2:00': '', Fecha: fecha, Sala: sala, ...extra });
const TRAT = (fecha, sala, tipo) => ({ _SheetOrigin: O, 'Productos RAS': '', Fecha: fecha, Sala: sala, Tipo: tipo });
const INF = (fecha, extra) => ({ _SheetOrigin: O, 'Tipo de tanque': '', Fecha: fecha, ...extra });

/* La misma planta que operativo.tablero.test.js: QA en la Sala 1 (producción) y en la Sala 2 (cuarentena, con QD),
   QB en el tanque 1 de la Sala 4 —el mismo número que el de QA y QC en la Sala 1—. Fechas en dd/mm/aaaa, como el
   export. */
const PLANTA = [
  ING('01/08/2026', 'QA', 'Sala 1', 1, 10, 20, 'CA'),
  ING('01/08/2026', 'QC', 'Sala 1', 1, 2, 2, 'CB'),
  ING('01/08/2026', 'QD', 'Sala 2', 16, 3, 3, 'CB'),
  ING('11/09/2026', 'QA', 'Sala 2', 16, 5, 5, 'CB'),
  ING('12/09/2026', 'QB', 'Sala 4', 1, 8, 8, 'CA'),
  SALA('18/09/2026', 'Sala 1', { Estado: 'Producción', 'Temperatura 2:00': '28', 'Temperatura 4:00': '29', 'Temperatura 6:00': '27.9',
    'Temperatura 8:00': '29.1', 'Oxígeno 06:00': '3.9', 'Oxígeno 12:00': '4', RAS: '100%', Toneladas: '5.5' }),
  SALA('19/09/2026', 'Sala 1', { 'Oxígeno 18:00': '4.5' }),
  SALA('19/09/2026', 'Sala 2', { Estado: 'Mixto', 'Temperatura 2:00': '28.5' }),
  INF('18/09/2026', { 'Área': 'Sala 1', 'Alcalinidad día': '95', 'Alcalinidad noche': '120' }),
  TRAT('12/09/2026', 'Sala 1', 'Desinfección'),
  TQ('16/09/2026', 'Sala 1', 1, { 'Peso promedio machos (g)': '32', 'Observaciones operativas': 'En recambio' }),
  { _SheetOrigin: 'Larvicultura', Fecha: '18/09/2026' },
];

let root, store, makeChart, operativoView, errSpy;
async function montar(filas) {
  vi.resetModules();
  ({ store } = await import('../../core/store.js'));
  ({ makeChart } = await import('../../core/charts.js'));
  ({ operativoView } = await import('./operativo.view.js'));
  store.globalData = filas;
  operativoView(root);
}
const click = (el) => el.dispatchEvent(new Event('click', { bubbles: true }));
const cambiar = (el, v) => { el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); };
const kpi = (rotulo) => {
  const t = [...root.querySelectorAll('.mc-kpi')].find((x) => x.querySelector('.mc-kpi-lb').textContent === rotulo);
  return t ? t.querySelector('.mc-kpi-v').textContent.trim() : null;
};
const tq = (sala, n) => root.querySelector(`[data-mop-tq="${sala}|${n}"]`);
const filtro = (dim) => root.querySelector(`[data-mop-filtro="${dim}"]`);
/* Punto 2 · etapa A (2026-10-13, usuario) · el lote y el código se eligen en un desplegable de CASILLAS, varios a la vez.
   Etapa B (2026-10-14): la sala y el tanque, también (`marcar('sala', …)`, `marcar('tanque', 'Sala 1|1')`).
   `marcar(id, valores)` deja marcados EXACTAMENTE esos —como elegir en el antiguo <select>; [] = ninguno—, casilla a
   casilla y con su evento; `id` es 'lote' / 'codigo' / 'sala' / 'tanque' en la barra del tablero y 'rep-lote' /
   'rep-codigo' en la de 🖨 Reportes. Si un valor no se puede marcar (no está entre las opciones), revienta: no se da por
   elegido en silencio. */
const casillas = (id) => [...root.querySelectorAll(`[data-mop-multi="${id}"] [data-mop-multi-v]`)];
const opcionesDe = (id) => casillas(id).map((c) => c.value);
const marcados = (id) => casillas(id).filter((c) => c.checked).map((c) => c.value);
const marcar = (id, valores) => {
  const quiere = [].concat(valores);
  for (let i = 0; i < 50; i++) {
    const c = casillas(id).find((x) => x.checked !== quiere.includes(x.value));
    if (!c) break;
    c.checked = !c.checked;
    c.dispatchEvent(new Event('change', { bubbles: true }));
  }
  const hay = marcados(id);
  if (hay.length !== quiere.length || quiere.some((v) => !hay.includes(v))) throw new Error(`marcar(${id}): quedó [${hay}] y se pidió [${quiere}]`);
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 8, 19, 10, 0, 0));
  root = document.createElement('div');
  document.body.appendChild(root);
  errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
});
/* 0q·1 (2026-09-27, usuario) · TODOS los gráficos que dibuja este archivo se guardan para revisar su legibilidad al final. */
const GRAFICOS = [];
afterEach(() => {
  if (makeChart && makeChart.mock) GRAFICOS.push(...makeChart.mock.calls.map(([id, cfg]) => ({ id, cfg })));
  root.remove();
  errSpy.mockRestore();
  vi.useRealTimers();
});

describe('Maduración · operativo · 📊 Estado actual', () => {
  it('abre con la barra de filtros, los ocho indicadores, el mapa de los 38 tanques, las alertas y los registros', async () => {
    await montar(PLANTA);
    expect(root.querySelector('.mc-title').textContent).toBe('Operativo');
    expect(root.querySelector('.mc-sub').textContent).toContain('19/09/2026');
    expect(root.querySelector('[data-mop-periodo="30d"]').classList.contains('is-on')).toBe(true);
    expect(root.querySelector('.mop-f-rango').textContent).toContain('21/08 – 19/09 · 30 días');
    const fecha = root.querySelector('[data-mop-fecha]');
    expect([fecha.value, fecha.getAttribute('max')]).toEqual(['2026-09-19', '2026-09-19']);
    expect([...root.querySelectorAll('.mc-kpi-lb')].map((x) => x.textContent)).toEqual(['Vivos', 'Lotes', 'Salas', 'Ocupación', 'Mortalidad', 'Reproducción', 'Cópula', 'Biomasa']);   // 2026-10-27 · + Cópula
    expect([kpi('Vivos'), kpi('Lotes'), kpi('Salas'), kpi('Ocupación')]).toEqual(['66', '4', '1 ⚠', '3/38']);
    expect([kpi('Mortalidad'), kpi('Reproducción')]).toEqual(['día 0 %', '0 desoves']);
    expect(root.querySelectorAll('.mop-tq')).toHaveLength(38);
    expect(tq('Sala 1', 1).classList.contains('is-e-produccion')).toBe(true);
    expect(tq('Sala 2', 16).classList.contains('is-e-mixto')).toBe(true);
    expect(tq('Sala 4', 1).classList.contains('is-e-cuarentena')).toBe(true);
    expect(tq('Sala 1', 2).classList.contains('is-e-vacio')).toBe(true);
    const alertas = root.querySelector('.mop-alertas').textContent;
    expect(alertas).toContain('la hoja dice «Producción»');
    expect(alertas).toContain('28–29 °C');
    const filas = [...root.querySelectorAll('.mc-table tbody tr')];
    expect(filas).toHaveLength(12);   // 2026-10-27 · con «Maduración Zonas» (aún sin filas); 2026-12-04 · y «Maduración Insumos»
    expect(filas.find((f) => f.textContent.includes('Tanques')).classList.contains('mop-atrasada')).toBe(true);
    expect(root.textContent).toContain('pasa a Producción el 26/09');
    expect(errSpy).not.toHaveBeenCalled();
  /* 2026-09-27 · tope propio: es el PRIMER test del archivo y paga la carga en frío de operativo.view.js y de lo que importa
     (entre ello, data.js de Microchips, que crece). Solo tarda ~1,3 s; como primero de un shard con carga llegó a 4,25 s y
     falló varias veces por el tope de 5 s de vitest. No cambia lo que comprueba. */
  }, 20000);

  it('B5 · la nota de «Últimos registros» nombra TODAS las hojas diarias, Zonas incluida', async () => {
    await montar(PLANTA);
    const card = [...root.querySelectorAll('.mc-card')].find((c) => c.querySelector('.mc-card-h')?.textContent.includes('Últimos registros'));
    const nota = card.querySelector('.mc-note').textContent;
    // Las que se marcan con ⚠ son las de ESPERA_DIAS: su nombre, sin el icono ni lo de entre paréntesis.
    const diarias = Object.keys(ESPERA_DIAS).map((k) => ETIQUETA_HOJA[k].replace(/^\S+\s+/, '').replace(/\s*\(.*$/, ''));
    expect(diarias).toEqual(['Salas', 'Tanques', 'Zonas', 'Insumos']);
    for (const d of diarias) expect(nota, d).toContain(d);
  });

  it('filtros: sala → tanque en cascada (el 1 de la Sala 1 no es el de la Sala 4), lote → código, y ✕ Limpiar', async () => {
    await montar(PLANTA);
    expect(opcionesDe('tanque')).toEqual([]);   // etapa B · sin sala marcada no hay tanques que ofrecer
    expect(root.querySelector('[data-mop-multi="tanque"]').textContent).toContain('Elige antes una sala');
    expect(root.querySelector('[data-mop-limpiar]')).toBeNull();
    marcar('sala', 'Sala 1');
    expect(kpi('Vivos')).toBe('34');
    expect(opcionesDe('tanque')[0]).toBe('Sala 1|1');
    expect(opcionesDe('tanque')).toHaveLength(15);
    marcar('tanque', 'Sala 1|1');
    expect(kpi('Vivos')).toBe('34');
    expect(tq('Sala 4', 1).classList.contains('is-dim')).toBe(true);
    expect(tq('Sala 1', 1).classList.contains('is-dim')).toBe(false);
    marcar('sala', 'Sala 4');                      // otra sala: el tanque 1 de antes ya no es éste
    expect(marcados('tanque')).toEqual([]);
    click(root.querySelector('[data-mop-limpiar]'));
    expect(kpi('Vivos')).toBe('66');
    expect(marcados('sala')).toEqual([]);
    marcar('lote', 'QB');
    expect(kpi('Vivos')).toBe('16');
    expect(marcados('lote')).toEqual(['QB']);
    expect(opcionesDe('codigo')).toEqual(['CA']);
    marcar('sala', 'Sala 1');                      // cambiar de sala borra el tanque, no el lote
    expect(marcados('lote')).toEqual(['QB']);
    expect(kpi('Vivos')).toBe('0');
    expect(errSpy).not.toHaveBeenCalled();
  });

  /* Punto 2 · etapa A (2026-10-13, usuario) · «si escojo el lote BA y también quiero ver junto a la información del lote
     BC, pueda filtrar ambos». Decidido: la UNIÓN —lo elegido se ve junto, sumado—, en un desplegable de casillas. */
  it('🔴 dos lotes a la vez: las cifras son las de los dos JUNTOS, una etiqueta por lote, y se quitan de una en una', async () => {
    await montar(PLANTA);
    marcar('lote', 'QA');
    const qa = Number(kpi('Vivos'));
    marcar('lote', 'QB');
    const qb = Number(kpi('Vivos'));
    marcar('lote', ['QA', 'QB']);
    expect(Number(kpi('Vivos'))).toBe(qa + qb);
    expect(qa + qb, 'el filtro deja fuera a QC y QD').toBeLessThan(66);
    expect(root.querySelector('.mop-filtros [data-mop-multi="lote"] summary').textContent).toBe('QA, QB');
    const chips = () => [...root.querySelectorAll('[data-mop-quitar="lote"]')];
    expect(chips().map((c) => c.dataset.mopValor)).toEqual(['QA', 'QB']);
    click(chips().find((c) => c.dataset.mopValor === 'QB'));
    expect(marcados('lote')).toEqual(['QA']);
    expect(Number(kpi('Vivos'))).toBe(qa);
    click(root.querySelector('[data-mop-limpiar]'));
    expect(marcados('lote')).toEqual([]);
    expect(kpi('Vivos')).toBe('66');
    expect(errSpy).not.toHaveBeenCalled();
  });

  it('🔴 dos códigos a la vez, y el código en cascada de VARIOS lotes es la unión de los suyos', async () => {
    await montar(PLANTA);
    marcar('lote', 'QB');
    expect(opcionesDe('codigo')).toEqual(['CA']);
    marcar('lote', ['QB', 'QC']);
    expect(opcionesDe('codigo')).toEqual(['CA', 'CB']);
    // Un código que sólo lleva el SEGUNDO lote elegido se puede marcar y se queda (no se depura con el primero).
    marcar('codigo', 'CB');
    expect(marcados('codigo')).toEqual(['CB']);
    marcar('codigo', []);
    marcar('lote', []);
    marcar('codigo', 'CA');
    const ca = Number(kpi('Vivos'));
    marcar('codigo', 'CB');
    const cb = Number(kpi('Vivos'));
    marcar('codigo', ['CA', 'CB']);
    expect(Number(kpi('Vivos'))).toBe(ca + cb);
    expect([ca, cb].every((n) => n > 0 && n < 66), 'cada código deja fuera a algo').toBe(true);
    // Un código que ya no está en los lotes elegidos se descarta (y sólo ése).
    marcar('lote', 'QB');
    expect(marcados('codigo')).toEqual(['CA']);
  });

  it('🔴 la lista sigue abierta mientras se marca; un clic fuera o Escape la cierran', async () => {
    await montar(PLANTA);
    const det = () => root.querySelector('.mop-filtros [data-mop-multi="lote"]');
    expect(det().open).toBe(false);
    marcar('lote', 'QA');
    expect(det().open, 'tras marcar, se repinta ABIERTA').toBe(true);
    expect(document.activeElement && document.activeElement.value, 'el foco, en la misma casilla').toBe('QA');
    click(root.querySelector('.mc-title'));
    expect(det().open, 'un clic fuera la cierra').toBe(false);
    marcar('lote', ['QA', 'QB']);
    expect(det().open).toBe(true);
    casillas('lote')[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(det().open, 'Escape la cierra').toBe(false);
    expect(marcados('lote'), 'cerrar no cambia lo elegido').toEqual(['QA', 'QB']);
  });

  it('período y foto: «Hoy» es un día; la foto del 10/09 no ve lo posterior; una foto futura vuelve a hoy', async () => {
    await montar(PLANTA);
    click(root.querySelector('[data-mop-periodo="hoy"]'));
    expect(root.querySelector('[data-mop-periodo="hoy"]').classList.contains('is-on')).toBe(true);
    expect(root.querySelector('.mop-f-rango').textContent).toContain('19/09 – 19/09 · 1 día');
    cambiar(root.querySelector('[data-mop-fecha]'), '2026-09-10');
    expect(kpi('Vivos')).toBe('40');
    expect(root.querySelector('.mc-sub').textContent).toContain('10/09/2026');
    cambiar(root.querySelector('[data-mop-fecha]'), '2026-09-25');
    expect(root.querySelector('[data-mop-fecha]').value).toBe('2026-09-19');
    expect(kpi('Vivos')).toBe('66');
    click(root.querySelector('[data-mop-periodo="todo"]'));   // desde el 01/08: la mortalidad se sigue calculando
    expect(root.querySelector('.mop-f-rango').textContent).toContain('01/08 – 19/09');
    expect(kpi('Mortalidad')).toBe('día 0 %');
    cambiar(root.querySelector('[data-mop-fecha]'), '2026-09-12');
    click(root.querySelector('[data-mop-limpiar]'));          // ✕ Limpiar devuelve también el período y la foto
    expect(root.querySelector('[data-mop-periodo="30d"]').classList.contains('is-on')).toBe(true);
    expect(root.querySelector('[data-mop-fecha]').value).toBe('2026-09-19');
    expect(root.querySelector('[data-mop-limpiar]')).toBeNull();
  });

  it('el color del mapa: por densidad (umbral bibliográfico) y por vivos, con su leyenda', async () => {
    await montar(PLANTA);
    click(root.querySelector('[data-mop-color="densidad"]'));
    expect(tq('Sala 1', 1).classList.contains('is-d-bajo')).toBe(true);
    expect(tq('Sala 1', 2).classList.contains('is-d-vacio')).toBe(true);
    expect(root.querySelector('.mop-mapa-card .mc-legend').textContent).toContain('Por debajo');
    click(root.querySelector('[data-mop-color="vivos"]'));
    expect(tq('Sala 1', 1).getAttribute('style')).toContain('--mop-i:100%');
    expect(tq('Sala 2', 16).getAttribute('style')).toContain('--mop-i:55%');
  });

  it('un tanque abre su ficha SIN repintar; «Filtrar por este tanque» pone su sala y su número', async () => {
    await montar(PLANTA);
    const b = tq('Sala 1', 1);
    click(b);
    expect(b.isConnected).toBe(true);
    expect(b.classList.contains('is-sel')).toBe(true);
    const info = root.querySelector('.mop-tq-info').textContent.replace(/\s+/g, ' ');
    expect(info).toContain('Sala 1 · tanque 1');
    // 0f · 3: la línea de texto pasó a ser el LIENZO del tanque (sus lotes con código y estado, y lo demás).
    expect(info).toContain('QA · CA · Producción');
    click(root.querySelector('[data-mop-filtrar-tq]'));
    expect([marcados('sala'), marcados('tanque')]).toEqual([['Sala 1'], ['Sala 1|1']]);
    expect(kpi('Vivos')).toBe('34');
  });
});

/* 0f · 4 (2026-09-25, usuario) · la tarjeta ⏳ pasa a ser «⏳ Cuarentena por lote y sala»: una barra por par lote·sala EN
   cuarentena y por cada uno que la TERMINÓ en el período; los que salen en ≤ 7 días, resaltados (el aviso de antes); al
   pulsar una, sus curvas —vivos ♀/♂ en esa sala y bajas por día—. En PLANTA, QA·Sala 2 (entró el 11/09, sale el 26/09:
   aviso) y QB·Sala 4 (12/09 → 27/09); QE·Sala 3, añadida aquí, la terminó el 09/09. */
describe('Maduración · operativo · 0f · 4 · ⏳ la cuarentena por lote y sala', () => {
  const PLANTA_Q = [...PLANTA, ING('25/08/2026', 'QE', 'Sala 3', 22, 3, 6, 'CA')];   // ♂ ≠ ♀: si una serie tomara la otra, se ve
  const tarjeta = () => [...root.querySelectorAll('.mc-card')].find((c) => c.textContent.includes('⏳ Cuarentena por lote y sala'));
  const par = (k) => root.querySelector(`[data-mop-cuar="${k}"]`);

  it('🔴 una barra por par, en su orden: en cuarentena (la que antes sale, arriba) y las terminadas; el aviso resaltado', async () => {
    await montar(PLANTA_Q);
    expect(tarjeta(), 'la tarjeta ⏳ nueva').toBeTruthy();
    expect([...tarjeta().querySelectorAll('[data-mop-cuar]')].map((x) => x.dataset.mopCuar)).toEqual(['QA|Sala 2', 'QB|Sala 4', 'QE|Sala 3']);
    expect(par('QA|Sala 2').classList.contains('is-aviso'), 'sale en ≤ 7 días').toBe(true);
    expect(par('QB|Sala 4').classList.contains('is-aviso')).toBe(false);
    expect(par('QA|Sala 2').textContent).toContain('día 9 de 15');
    expect(par('QA|Sala 2').textContent).toContain('pasa a Producción el 26/09');
    expect(par('QA|Sala 2').querySelector('.mop-bar i').style.width).toBe('60%');          // 9 de 15
    expect(par('QE|Sala 3').classList.contains('is-term')).toBe(true);
    expect(par('QE|Sala 3').textContent).toContain('✓ terminada el 09/09');
    expect(errSpy).not.toHaveBeenCalled();
  });

  it('🔴 3 (2026-10-01, usuario) · cada barra dice su FECHA DE INGRESO a la sala, y la del lote cuando es otra', async () => {
    await montar(PLANTA_Q);
    // QA entró en la Sala 1 el 01/08 y en la Sala 2 el 11/09: su cuarentena de la Sala 2 corre desde el 11/09.
    expect(par('QA|Sala 2').textContent).toContain('ingreso 11/09 (lote: 01/08) · día 9 de 15');
    expect(par('QB|Sala 4').textContent).toContain('ingreso 12/09 · día 8 de 15');
    expect(par('QB|Sala 4').textContent, 'si coinciden, una sola fecha').not.toContain('lote:');
    expect(par('QE|Sala 3').textContent).toContain('ingreso 25/08 · ✓ terminada el 09/09');
  });

  it('🔴 pulsar una barra abre sus curvas: vivos ♀/♂ en esa sala desde el ingreso y las bajas del día; volver a pulsar la cierra', async () => {
    await montar(PLANTA_Q);
    expect(root.querySelector('#mopCuarCurva')).toBeNull();
    click(par('QA|Sala 2'));
    expect(par('QA|Sala 2').classList.contains('is-on')).toBe(true);
    expect(root.querySelector('#mopCuarCurva')).not.toBeNull();
    const l = makeChart.mock.calls.filter(([id]) => id === 'mopCuarCurva');
    const cfg = l[l.length - 1][1];
    expect(cfg.data.labels[0]).toBe('11/09');
    expect(cfg.data.labels.at(-1)).toBe('19/09');
    expect(cfg.data.datasets.map((d) => d.label)).toEqual(['♀ Hembras', '♂ Machos', 'Bajas del día']);
    expect(cfg.data.datasets[0].data[0], 'las hembras de QA en la Sala 2, no las del lote entero').toBe(5);
    // QA también está en la Sala 1: sus bajas son del lote entero, y se dice.
    expect(tarjeta().textContent).toContain('del lote entero');
    click(par('QA|Sala 2'));
    expect(root.querySelector('#mopCuarCurva')).toBeNull();
    // Una TERMINADA también abre sus curvas, del ingreso a su fin; y cada serie es la de su sexo.
    click(par('QE|Sala 3'));
    const lq = makeChart.mock.calls.filter(([id]) => id === 'mopCuarCurva');
    const cq = lq[lq.length - 1][1];
    expect([cq.data.labels[0], cq.data.labels.at(-1)]).toEqual(['25/08', '09/09']);
    expect([cq.data.datasets[0].data[0], cq.data.datasets[1].data[0]], '♀ y ♂ de QE').toEqual([6, 3]);
  });

  it('con el teclado también se abre (Intro), y ✕ la cierra', async () => {
    await montar(PLANTA_Q);
    par('QB|Sala 4').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(root.querySelector('#mopCuarCurva')).not.toBeNull();
    expect(tarjeta().textContent).not.toContain('del lote entero');                         // QB sólo está en la Sala 4
    click(root.querySelector('[data-mop-cuar-cerrar]'));
    expect(root.querySelector('#mopCuarCurva')).toBeNull();
  });

  it('🔑 las clases propias que pinta la tarjeta ⏳ (con un par abierto) están DEFINIDAS en su CSS', async () => {
    const { readFileSync } = await import('node:fs');
    const css = readFileSync('src/views/maduracion/operativo.css', 'utf8') + readFileSync('src/views/maduracion/maduracion.css', 'utf8');
    await montar(PLANTA_Q);
    click(par('QA|Sala 2'));
    const usadas = new Set();
    tarjeta().querySelectorAll('[class]').forEach((el) => el.classList.forEach((c) => { if (c.startsWith('mop-')) usadas.add(c); }));
    expect(usadas.has('mop-cuar-fila') && usadas.has('mop-cuar-lienzo'), 'control: la tarjeta pinta sus clases').toBe(true);
    expect([...usadas].filter((c) => !new RegExp('\\.' + c + '(?![\\w-])').test(css))).toEqual([]);
  });

  it('sin ningún par, la tarjeta lo dice', async () => {
    await montar(PLANTA.filter((r) => !(r.Lote === 'QA' && r.Sala === 'Sala 2') && r.Lote !== 'QB'));
    expect(tarjeta().textContent).toContain('Ningún lote en cuarentena ni que la haya terminado');
  });
});

/* 0f · 6 (2026-09-25, usuario) · en cada tarjeta de 🏠 Salas, un bloque por lote con lo del Saldo al recalcular: ♀/♂,
   días, mortalidad acumulada · del día, cargas volumétrica y métrica (promedio de sus tanques en la sala) y biomasa. En
   PLANTA, QB (Sala 4, 8♂ 8♀) pesa aquí 30 g ♂ y 40 g ♀; QA está en las Salas 1 y 2 y no tiene pesos. */
describe('Maduración · operativo · 0f · 6 · 🏠 Salas con lo del Saldo por lote', () => {
  const PLANTA_S = [...PLANTA, TQ('18/09/2026', 'Sala 4', 1, { 'Peso promedio machos (g)': 30, 'Peso promedio hembras (g)': 40 })];
  /* 2026-10-25 (auditoría de las tareas 7–12) · QW, en la Sala 5, no tiene ningún peso en NINGÚN sitio: es el caso «sin
     pesos». QD ya no lo es: comparte el t16 con QA, cuyos animales se pesaron en la Sala 1, y su tanque lleva ese peso. */
  const QW = ING('01/08/2026', 'QW', 'Sala 5', 9, 4, 4, 'CW');
  const abrirSalas = () => click(root.querySelector('[data-mop-sub="salas"]'));
  /* Cada lote es un bloque (no una tabla: con las cinco tarjetas en fila, la tabla escondía columnas); `data-v` nombra
     cada cifra. */
  const bloque = (sala, lote) => root.querySelector(`[data-mop-sala="${sala}"] [data-mop-sc-lote="${lote}"]`);
  const v = (sala, lote, k) => bloque(sala, lote).querySelector(`[data-v="${k}"]`).textContent;

  it('🔴 cada tarjeta lleva un bloque por lote, con todo lo del pedido', async () => {
    await montar(PLANTA_S);
    abrirSalas();
    expect([...root.querySelectorAll('[data-mop-sala="Sala 1"] [data-mop-sc-lote]')].map((b) => b.dataset.mopScLote)).toEqual(['QA', 'QC']);
    expect([...bloque('Sala 4', 'QB').querySelectorAll('[data-v]')].map((x) => x.dataset.v)).toEqual(['vivos', 'dias', 'mort', 'cvol', 'cmet', 'bio']);
    expect(bloque('Sala 4', 'QB').textContent).toContain('Mort.');
    expect(bloque('Sala 4', 'QB').textContent).toContain('Biomasa');
    expect(errSpy).not.toHaveBeenCalled();
  });

  it('🔴 con pesos: biomasa y cargas con su unidad; sin pesos, «—» (no un cero)', async () => {
    await montar([...PLANTA_S, QW]);
    abrirSalas();
    expect(v('Sala 4', 'QB', 'vivos')).toBe('8 ♀ / 8 ♂');
    expect(v('Sala 4', 'QB', 'bio')).toBe('0,56 kg');                          // (8 × 40 + 8 × 30) g
    expect(v('Sala 4', 'QB', 'cmet')).toMatch(/ g\/m²$/);
    expect(v('Sala 4', 'QB', 'cvol')).toMatch(/ kg\/m³$/);
    // Cada carga en SU sitio: la métrica va en g/m² y la volumétrica en kg/m³, así que la primera sale muy por encima.
    const n = (t) => Number(t.split(' ')[0].replace(/\./g, '').replace(',', '.'));
    expect(n(v('Sala 4', 'QB', 'cmet')) > 10 * n(v('Sala 4', 'QB', 'cvol')), `${v('Sala 4', 'QB', 'cmet')} frente a ${v('Sala 4', 'QB', 'cvol')}`).toBe(true);
    // QD (Sala 2) no tiene ningún peso propio, pero comparte el t16 con QA, cuyos machos se pesaron en la Sala 1 (32 g):
    // desde el 2026-10-25 su tanque lleva el último peso de sus lotes («Biometría del lote»), y QD sale con cifras.
    expect(v('Sala 2', 'QD', 'bio')).toBe('0,1 kg');                           // 3 ♂ × 32 g (sus ♀, sin peso)
    // QW (Sala 5) no tiene ningún peso en ningún sitio: «—», no un cero.
    expect([v('Sala 5', 'QW', 'cvol'), v('Sala 5', 'QW', 'cmet'), v('Sala 5', 'QW', 'bio')]).toEqual(['—', '—', '—']);
  });

  /* 2026-10-28 (ronda 10, auditoría) · el peso «… del lote» lleva la fecha de OTRO tanque: en el detalle de la sala se dice,
     como el de Ingreso. QD, en el t16 de la Sala 2, no tiene peso propio: el de sus machos es el de QA en la Sala 1. */
  it('🔴 el peso «… del lote» (pesado en OTRO tanque) va marcado en el detalle de la sala', async () => {
    await montar(PLANTA_S);
    abrirSalas();
    click(root.querySelector('[data-mop-sala="Sala 2"]'));
    const tr = [...root.querySelectorAll('.mop-detalle tbody tr')].find((x) => x.cells[0].textContent.trim() === '16');
    expect(tr.textContent).toMatch(/♂ 32 del lote \d\d\/\d\d/);
    expect(tr.textContent, 'sus ♀, sin peso').toMatch(/♀ —/);
  });

  it('🔴 un lote en dos salas lleva su asterisco y la nota dice que la mortalidad es del lote entero', async () => {
    await montar(PLANTA_S);
    abrirSalas();
    expect(v('Sala 1', 'QA', 'mort')).toContain('*');
    expect(root.querySelector('[data-mop-sala="Sala 1"]').textContent).toContain('Mortalidad del lote entero');
    expect(v('Sala 4', 'QB', 'mort')).not.toContain('*');
    expect(root.querySelector('[data-mop-sala="Sala 4"]').textContent).not.toContain('Mortalidad del lote entero');
  });

  it('🔑 las clases propias de los bloques están DEFINIDAS en su CSS', async () => {
    const { readFileSync } = await import('node:fs');
    const css = readFileSync('src/views/maduracion/operativo.css', 'utf8') + readFileSync('src/views/maduracion/maduracion.css', 'utf8');
    await montar(PLANTA_S);
    abrirSalas();
    const usadas = new Set();
    root.querySelectorAll('.mop-sc-saldo, .mop-sc-saldo [class]').forEach((el) => el.classList.forEach((c) => { if (c.startsWith('mop-')) usadas.add(c); }));
    expect(usadas.has('mop-sc-saldo') && usadas.has('mop-sc-lote'), 'control').toBe(true);
    expect([...usadas].filter((c) => !new RegExp('\\.' + c + '(?![\\w-])').test(css))).toEqual([]);
  });

  /* 2026-10-22 (usuario) · los semáforos de la mortalidad del día y de las cargas, con el umbral del laboratorio en el
     globo. QH en la Sala 1 (13,14 m² y 5,5 t por tanque), con 40 g ♂ y 50 g ♀ y 15 machos muertos el 18/09: el tanque 2
     (150♂ 150♀) pasa de las dos cargas, y el 3 (100♂ 100♀, 685 g/m² y 1,64 kg/m³) sólo de la métrica. QB (Sala 4)
     queda dentro de todo; QW (Sala 5) no tiene pesos (2026-10-25: antes era QD, que ahora lleva el peso de QA).
     Tarea 7 (ronda 6, 2026-10-24) · cada tanque con SUS pesos (los de la ración): el 3 lleva los suyos, los mismos. */
  const PLANTA_U = [...PLANTA_S,
    ING('01/08/2026', 'QH', 'Sala 1', 2, 150, 150), ING('01/08/2026', 'QH', 'Sala 1', 3, 100, 100),
    TQ('18/09/2026', 'Sala 1', 2, { 'Peso promedio machos (g)': '40', 'Peso promedio hembras (g)': '50', 'Machos muertos': '15' }),
    TQ('18/09/2026', 'Sala 1', 3, { 'Peso promedio machos (g)': '40', 'Peso promedio hembras (g)': '50' }),
  ];
  const puntos = (el) => [...el.querySelectorAll('.mop-dot')].map((i) => [i.classList.contains('is-alto') ? 'alto' : i.classList.contains('is-ok') ? 'ok' : '?', i.title]);

  it('🔴 la tarjeta: un punto junto a la mortalidad del día y a cada carga, con el umbral del laboratorio', async () => {
    await montar([...PLANTA_U, QW]);
    abrirSalas();
    const qh = puntos(bloque('Sala 1', 'QH'));
    expect(qh.map((p) => p[0])).toEqual(['alto', 'alto', 'alto']);
    expect(qh[0][1]).toContain('≤ 2,6 % por día, P90 de su registro (laboratorio)');
    expect(qh[1][1]).toContain('≤ 1,8 kg/m³');
    expect(qh[2][1]).toContain('≤ 640 g/m²');
    expect(puntos(bloque('Sala 4', 'QB')).map((p) => p[0])).toEqual(['ok', 'ok', 'ok']);
    expect(puntos(bloque('Sala 5', 'QW')).filter((p) => /m²|m³/.test(p[1])), 'sin pesos, las cargas no llevan punto').toEqual([]);
    expect(errSpy).not.toHaveBeenCalled();
  });

  it('🔴 la tabla de tanques del detalle: el punto de carga es el de CADA tanque', async () => {
    await montar(PLANTA_U);
    abrirSalas();
    click(root.querySelector('[data-mop-sala="Sala 1"]'));
    const fila = (n) => [...root.querySelectorAll('.mc-table-sm tbody tr')].find((tr) => tr.querySelector('td b')?.textContent === String(n));
    const cargas = (n) => puntos(fila(n)).filter((p) => /m²|m³/.test(p[1]) && !/animales/.test(p[1])).map((p) => p[0]);
    expect(cargas(2)).toEqual(['alto', 'alto']);
    expect(cargas(3), 'cada columna con SU carga').toEqual(['alto', 'ok']);
  });
});

describe('Maduración · operativo · 🏠 Salas', () => {
  it('cinco tarjetas; al pulsar una, su detalle: calor por hora, O₂, ♀/♂ por tanque y la tabla; otra vez, se cierra', async () => {
    await montar(PLANTA);
    click(root.querySelector('[data-mop-sub="salas"]'));
    const tarjetas = root.querySelectorAll('.mop-sala-card');
    expect(tarjetas).toHaveLength(5);
    const s1 = root.querySelector('[data-mop-sala="Sala 1"]').textContent;
    for (const t of ['Producción', 'Desinfección - Producción agrupada', '1/15 tanques', 'RAS100%', 'hace 7 d', 'QA · Producción']) expect(s1).toContain(t);
    expect(root.querySelector('.mop-detalle')).toBeNull();
    makeChart.mockClear();
    click(root.querySelector('[data-mop-sala="Sala 1"]'));
    expect(root.querySelector('.mop-detalle')).toBeTruthy();
    /* 3 (2026-09-29) · arranca en «Día» (el de la foto, 19/09: sólo O₂); el mapa de calor del período, en «Período». */
    expect(makeChart.mock.calls.map((c) => c[0]).sort()).toEqual(['mopOxDia', 'mopTq']);
    click(root.querySelector('[data-mop-amb-modo="periodo"]'));
    expect(root.querySelectorAll('.mop-calor tbody tr')).toHaveLength(30);
    expect(makeChart.mock.calls.map((c) => c[0])).toContain('mopOx');
    // 2026-12-21 · el O₂ de varios días: mínimo, promedio y máximo del día (no una línea por hora) y el mínimo del umbral
    const ox = makeChart.mock.calls.find((c) => c[0] === 'mopOx')[1];
    expect(ox.data.datasets.slice(0, 3).map((x) => x.label)).toEqual(['Mínimo del día', 'Promedio', 'Máximo del día']);
    expect(ox.data.datasets[3].label).toMatch(/^Mínimo /);
    const tq1 = makeChart.mock.calls.find((c) => c[0] === 'mopTq')[1];
    expect(tq1.data.labels).toHaveLength(15);
    // el mínimo del laboratorio y el máximo publicado (2026-10-22 noche), con su decimal: sin él, el mínimo decía «5»
    expect(tq1.data.datasets.map((d) => d.label)).toEqual(expect.arrayContaining(['Densidad mínima 4,5', 'Densidad máxima 15']));
    const tabla = root.querySelector('.mop-detalle .mc-table tbody').textContent;
    expect(tabla).toContain('En recambio');
    expect(root.querySelector('.mop-detalle').textContent).toContain('Vacíos: 2, 3');
    click(root.querySelector('[data-mop-sala="Sala 1"]'));
    expect(root.querySelector('.mop-detalle')).toBeNull();
    root.querySelector('[data-mop-sala="Sala 2"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(root.querySelector('.mop-detalle .mc-card-h').textContent).toContain('Sala 2');
    expect(errSpy).not.toHaveBeenCalled();
  });

  /* 2026-10-23 (latente) · el MÁXIMO también con su decimal, como el mínimo: hoy es 15 y sale igual con o sin él, así que
     se pone 17,5 sólo aquí (el catálogo que lee la vista, el mismo módulo tras `montar`); sin el decimal diría «18». */
  it('la raya de la densidad máxima sale con su decimal', async () => {
    await montar(PLANTA);
    const { UMBRALES } = await import('./operativo.umbrales.js');
    const antes = UMBRALES.densidad.laboratorio;
    UMBRALES.densidad.laboratorio = { ...antes, max: 17.5 };
    try {
      click(root.querySelector('[data-mop-sub="salas"]'));
      makeChart.mockClear();
      click(root.querySelector('[data-mop-sala="Sala 1"]'));
      const tq1 = makeChart.mock.calls.find((c) => c[0] === 'mopTq')[1];
      expect(tq1.data.datasets.map((d) => d.label)).toEqual(expect.arrayContaining(['Densidad mínima 4,5', 'Densidad máxima 17,5']));
    } finally { UMBRALES.densidad.laboratorio = antes; }
  });

  it('con filtro de sala, sólo su tarjeta y su detalle abierto', async () => {
    await montar(PLANTA);
    marcar('sala', 'Sala 2');
    click(root.querySelector('[data-mop-sub="salas"]'));
    expect([...root.querySelectorAll('.mop-sala-card')].map((c) => c.dataset.mopSala)).toEqual(['Sala 2']);
    expect(root.querySelector('.mop-detalle .mc-card-h').textContent).toContain('Sala 2');
  });

  /* D3 (auditoría del 1.1, 2026-10-18) · el detalle no sobrevive a su tarjeta: abierta la Sala 3 sin filtro, marcar las
     salas 1 y 2 la cierra (antes quedaba el detalle de la 3 bajo las tarjetas de la 1 y la 2), y no vuelve sola al quitar
     el filtro. Una sala abierta que SÍ está en el filtro sigue abierta. */
  it('una sala abierta que el filtro deja fuera se cierra; la que sigue dentro, no', async () => {
    await montar(PLANTA);
    click(root.querySelector('[data-mop-sub="salas"]'));
    click(root.querySelector('[data-mop-sala="Sala 3"]'));
    expect(root.querySelector('.mop-detalle .mc-card-h').textContent, 'control').toContain('Sala 3');
    marcar('sala', ['Sala 1', 'Sala 2']);
    expect([...root.querySelectorAll('.mop-sala-card')].map((c) => c.dataset.mopSala)).toEqual(['Sala 1', 'Sala 2']);
    expect(root.querySelector('.mop-detalle')).toBeNull();
    marcar('sala', []);
    expect(root.querySelector('.mop-detalle')).toBeNull();
    click(root.querySelector('[data-mop-sala="Sala 1"]'));
    marcar('sala', ['Sala 1', 'Sala 2']);
    expect(root.querySelector('.mop-detalle .mc-card-h').textContent).toContain('Sala 1');
    expect(errSpy).not.toHaveBeenCalled();
  });
});

/* 3 (2026-09-29, usuario) · «en los gráficos de Temperatura por hora y oxígeno por hora, marcar un filtro para ambos para
   que siempre muestren la información del día»: Día | Período y ◀ día ▶ encima de los dos; por defecto, el día de la foto.
   PLANTA · Sala 1: el 18/09, temperatura de 2:00 a 8:00 (28 · 29 · 27,9 · 29,1) y O₂ a las 06:00 (3,9) y 12:00 (4); el
   19/09 (la foto), sólo O₂ a las 18:00 (4,5). */
describe('Maduración · operativo · 🏠 Salas · la temperatura y el oxígeno de UN día (3)', () => {
  const abrirSala1 = () => { click(root.querySelector('[data-mop-sub="salas"]')); click(root.querySelector('[data-mop-sala="Sala 1"]')); };
  const ultimo = (id) => makeChart.mock.calls.filter(([x]) => x === id).pop()[1];
  const selDia = () => root.querySelector('[data-mop-amb-dia]');
  const diaElegido = () => (selDia().querySelector('option[selected]') || selDia().options[0]).value;
  const vacioDe = (i) => root.querySelectorAll('.mop-det-grid > div')[i + 1].querySelector('.empty-state');

  it('🔴 arranca en «Día», el de la foto; sin su temperatura, lo dice con la última y «Ver ese día»; su O₂, en su hora', async () => {
    await montar(PLANTA);
    abrirSala1();
    expect(root.querySelector('[data-mop-amb-modo="dia"]').getAttribute('aria-pressed')).toBe('true');
    expect(root.querySelector('.mop-calor'), 'sin el mapa de calor del período').toBeNull();
    expect(diaElegido()).toBe('2026-09-19');
    expect(selDia().options).toHaveLength(30);
    expect(vacioDe(0).textContent).toBe('Sin lecturas de temperatura el 19/09/2026. La última, el 18/09/2026. Ver ese día');
    const ox = ultimo('mopOxDia');
    expect(ox.data.labels).toEqual(['2:00', '4:00', '6:00', '8:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00', '22:00', '0:00']);
    expect(ox.data.datasets[0].data.filter((v) => v !== null)).toEqual([4.5]);
    expect(ox.data.datasets[0].data[8], 'a las 18:00').toBe(4.5);
    expect(ox.data.datasets.map((d) => d.label)).toContain('Mínimo 4 mg/L');
    expect(root.querySelectorAll('.mop-det-h')[1].textContent).toBe('💧 Oxígeno disuelto por hora');
  });

  it('🔴 «Ver ese día» y ◀ ▶ mueven el día: el 18, su temperatura toma a toma con el color de su estado', async () => {
    await montar(PLANTA);
    abrirSala1();
    click(vacioDe(0).querySelector('[data-mop-amb-ir]'));
    expect(diaElegido()).toBe('2026-09-18');
    expect(document.activeElement, 'el foco, en el selector del día').toBe(selDia());
    const t = ultimo('mopTempDia');
    expect(t.data.datasets[0].data.slice(0, 5)).toEqual([28, 29, 27.9, 29.1, null]);
    const c = t.data.datasets[0].pointBackgroundColor;
    expect([c[0] === c[1], c[2] === c[0], c[3] === c[0], c[2] === c[3]], 'dos dentro, uno por debajo, uno por encima').toEqual([true, false, false, false]);
    expect(t.data.datasets.map((d) => d.label).slice(1), 'el rango vigente, 28–29 °C').toEqual(['Mínimo 28 °C', 'Máximo 29 °C']);
    const ley = t.options.plugins.legend.labels.generateLabels({ data: t.data, isDatasetVisible: () => true });
    expect([ley[0].text, ley[0].fillStyle], 'la leyenda, del color de la LÍNEA (no del primer punto)').toEqual(['Temperatura (color de su estado)', t.data.datasets[0].backgroundColor]);
    expect(ultimo('mopOxDia').data.datasets[0].data.filter((v) => v !== null)).toEqual([3.9, 4]);
    click(root.querySelector('[data-mop-amb-dir="sig"]'));
    expect(diaElegido()).toBe('2026-09-19');
    expect(root.querySelector('[data-mop-amb-dir="sig"]').disabled, 'el día de la foto es el último').toBe(true);
    expect(document.activeElement, 'deshabilitado ▶, el foco va al selector').toBe(selDia());
    click(root.querySelector('[data-mop-amb-dir="ant"]'));
    click(root.querySelector('[data-mop-amb-dir="ant"]'));
    expect(diaElegido()).toBe('2026-09-17');
    expect(document.activeElement).toBe(root.querySelector('[data-mop-amb-dir="ant"]'));
    expect(vacioDe(1).textContent, 'O₂: nada antes del 17').toBe('Sin lecturas de oxígeno el 17/09/2026.');
  });

  it('🔴 punto 13 (2026-12-31) · Entrada y Ambiente, dos líneas más del día, sin color de estado; también sin la del tanque', async () => {
    const nota = () => root.querySelectorAll('.mop-det-grid > div')[1].querySelector('.mc-note').textContent;
    const etiquetas = () => ultimo('mopTempDia').data.datasets.map((d) => d.label);
    await montar([...PLANTA, SALA('18/09/2026', 'Sala 1', { 'Temperatura entrada 2:00': '26.5', 'Temperatura ambiente 4:00': '24.3' }),
      SALA('17/09/2026', 'Sala 1', { 'Temperatura ambiente 6:00': '23.8' })]);
    abrirSala1();
    cambiar(selDia(), '2026-09-18');
    expect(etiquetas()).toEqual(['Temperatura', 'Entrada', 'Ambiente', 'Mínimo 28 °C', 'Máximo 29 °C']);
    const [, ent, amb] = ultimo('mopTempDia').data.datasets;
    expect([ent.data[0], amb.data[1]]).toEqual([26.5, 24.3]);
    expect([ent.pointBackgroundColor, amb.pointBackgroundColor], 'no se juzgan').toEqual([undefined, undefined]);
    expect(nota()).toContain('Entrada y Ambiente no tienen rango');
    cambiar(selDia(), '2026-09-17');
    expect(vacioDe(0), 'sólo la del ambiente: se dibuja').toBeNull();
    expect(etiquetas()).toEqual(['Temperatura', 'Ambiente', 'Mínimo 28 °C', 'Máximo 29 °C']);
  });

  it('🔴 el selector elige el día; el día se queda al cambiar de sala; «Período» vuelve al mapa y a las líneas', async () => {
    await montar(PLANTA);
    abrirSala1();
    cambiar(selDia(), '2026-09-18');
    expect(diaElegido()).toBe('2026-09-18');
    click(root.querySelector('[data-mop-sala="Sala 2"]'));
    expect(root.querySelector('.mop-detalle .mc-card-h').textContent).toContain('Sala 2');
    expect(diaElegido()).toBe('2026-09-18');
    click(root.querySelector('[data-mop-amb-modo="periodo"]'));
    expect(root.querySelector('[data-mop-amb-dia]')).toBeNull();
    expect(root.querySelector('.mop-amb-ctl').textContent).toContain('30 días');
    expect(root.querySelectorAll('.mop-det-h')[1].textContent).toBe('💧 Oxígeno disuelto por hora');   // punto 26 · desde el 21-12 son hasta 12, no 4
    click(root.querySelector('[data-mop-amb-modo="dia"]'));
    expect(diaElegido(), 'y vuelve con el mismo día').toBe('2026-09-18');
  });

  it('🔑 un día fuera del período nuevo vuelve al de la foto; la última lectura fuera del período se dice, sin «Ver ese día»', async () => {
    await montar(PLANTA);
    abrirSala1();
    cambiar(selDia(), '2026-09-18');
    click(root.querySelector('[data-mop-periodo="hoy"]'));
    expect(diaElegido()).toBe('2026-09-19');
    expect(selDia().options).toHaveLength(1);
    expect([root.querySelector('[data-mop-amb-dir="ant"]').disabled, root.querySelector('[data-mop-amb-dir="sig"]').disabled]).toEqual([true, true]);
    expect(vacioDe(0).textContent).toBe('Sin lecturas de temperatura el 19/09/2026. La última, el 18/09/2026.');
    expect(vacioDe(0).querySelector('[data-mop-amb-ir]')).toBeNull();
  });

  it('🔑 0u · H2 · los dos gráficos del día dejan margen en su eje: un punto en el borde no queda pegado al marco', async () => {
    /* Visto en Chrome con datos reales: 29,0 °C sobre la raya del máximo y 4,30 mg/L arriba del todo, en el marco. */
    await montar(PLANTA);
    abrirSala1();
    click(vacioDe(0).querySelector('[data-mop-amb-ir]'));   // el 18: temperatura y oxígeno
    expect([ultimo('mopTempDia').options.scales.y.grace, ultimo('mopOxDia').options.scales.y.grace]).toEqual(['5%', '5%']);
  });

  it('🔑 sus clases están DEFINIDAS en su CSS', async () => {
    const { readFileSync } = await import('node:fs');
    const css = readFileSync('src/views/maduracion/operativo.css', 'utf8') + readFileSync('src/views/maduracion/maduracion.css', 'utf8');
    await montar(PLANTA);
    abrirSala1();
    const usadas = new Set();
    root.querySelectorAll('.mop-amb-ctl, .mop-amb-ctl [class]').forEach((el) => el.classList.forEach((c) => { if (c.startsWith('mop-')) usadas.add(c); }));
    expect(usadas.has('mop-amb-ctl') && usadas.has('mop-amb-dia'), 'control').toBe(true);
    expect([...usadas].filter((c) => !new RegExp('\\.' + c + '(?![\\w-])').test(css))).toEqual([]);
  });
});

describe('Maduración · operativo · 🏠 el detalle de una sala en el móvil (0u · H1)', () => {
  /* 0u · H1 (2026-09-29, auditoría) · en el móvil el detalle de una sala desbordaba la PÁGINA: su columna era `1fr`, cuyo
     mínimo es el de su contenido, y la tabla de tanques y los lienzos la ensanchaban (649 px en una pantalla de 390, medido
     en Chrome, en «Día» y en «Período»). Con `minmax(0, 1fr)` la columna se ajusta a la pantalla y cada tabla se desplaza
     DENTRO de su caja. happy-dom no maqueta: se vigila la regla en su CSS. */
  it('🔑 cada pista de su rejilla es minmax(0, 1fr), en escritorio y en el móvil (ninguna `1fr` suelta)', async () => {
    const { readFileSync } = await import('node:fs');
    const css = readFileSync('src/views/maduracion/operativo.css', 'utf8');
    const reglas = [...css.matchAll(/\.mop-det-grid\s*\{([^}]*)\}/g)].map((m) => (m[1].match(/grid-template-columns:\s*([^;]+)/) || [])[1]).filter(Boolean);
    expect(reglas, 'la de escritorio y la del @media').toHaveLength(2);
    for (const r of reglas) expect(r.replace(/minmax\(0,\s*1fr\)/g, '').includes('1fr'), r).toBe(false);
  });
});

describe('Maduración · operativo · bordes', () => {
  it('lo que viene del Sheet sale ESCAPADO (un lote con marcado no se interpreta, ni dentro de un atributo)', async () => {
    const malo = '"><img src=x onerror=alert(1)>';
    await montar([...PLANTA, ING('10/09/2026', malo, 'Sala 3', 22, 1, 1)]);
    expect(root.querySelector('img')).toBeNull();
    expect(tq('Sala 3', 22).getAttribute('title')).toContain(malo);
    click(root.querySelector('[data-mop-sub="salas"]'));
    click(root.querySelector('[data-mop-sala="Sala 3"]'));
    expect(root.querySelector('img')).toBeNull();
    expect(root.querySelector('.mop-detalle').textContent).toContain(malo);
  });

  it('avisa de filas que no casan con ninguna hoja y de fechas posteriores a hoy', async () => {
    await montar([...PLANTA, { _SheetOrigin: O, 'Columna desconocida': 1 }, SALA('25/09/2026', 'Sala 1', { Estado: 'Producción' })]);
    const w = [...root.querySelectorAll('.mc-warn')].map((x) => x.textContent);
    expect(w).toHaveLength(2);
    expect(w[0]).toContain('no casan con ninguna hoja');
    expect(w[1]).toContain('fecha posterior a hoy');
  });

  it('sin filas del operativo, lo dice; sin datos todavía, «Conectando»', async () => {
    await montar([{ _SheetOrigin: 'Larvicultura', Fecha: '18/09/2026' }]);
    expect(root.textContent).toContain('Sin datos del registro operativo');
    expect(root.querySelector('.empty-state').textContent).toContain('📋');   // 2026-09-27 · el emoji de Operativo (antes 🐚)
    // 2026-10-28 · el aviso sale con las hojas vacías, también «Maduración Zonas», que se registra dentro de Salas; y
    // 2026-12-18 · las doce de MAD_OP_HOJAS: también «Maduración Insumos», que el aviso no nombraba.
    expect(root.querySelector('.empty-state').textContent).toContain('Salas (con sus zonas de desove y reservorios)');
    expect(root.querySelector('.empty-state').textContent).toContain('Tanques e Insumos');
    await montar([]);
    expect(root.textContent).toContain('Conectando');
  });
});

/* ── 🧬 LOTES (F2.2) ────────────────────────────────────────── */
const CIERRE = (fecha, lote, tipo, machos, hembras) => ({ _SheetOrigin: O, 'Metabisulfito (kg)': '', Fecha: fecha,
  Lote: lote, Tipo: tipo, Machos: machos, Hembras: hembras });
const MORTD = (fecha, lote, clase, entran, muertas) => ({ _SheetOrigin: O, Fecha: fecha, Lote: lote,
  'Tipo de tanque': clase, 'Hembras que entran': entran, 'Hembras muertas': muertas });
/* La misma planta, más: 3 hembras de QA muertas en tanques de DESOVE y el cierre TOTAL de QC. */
const PLANTA_L = [...PLANTA, MORTD('15/09/2026', 'QA', 'Desove', 8, 3), CIERRE('17/09/2026', 'QC', 'Total', 2, 2)];
const abrirLotes = () => click(root.querySelector('[data-mop-sub="lotes"]'));
const filaLote = (l) => root.querySelector(`[data-mop-lote="${l}"]`);

describe('Maduración · operativo · 🧬 Lotes', () => {
  it('la sub-nav trae TODAS sus sub-vistas, fijadas aquí una a una, y Lotes abre su tabla maestra, con los cerrados dentro', async () => {
    await montar(PLANTA_L);
    expect([...root.querySelectorAll('[data-mop-sub]')].map((b) => b.textContent.trim()))
      /* D-8 (2026-09-20) · «Revisiones DEL SUPERVISOR», no «Revisiones» a secas: Larvicultura ya
         tiene una vista «🔍 Revisiones», con el mismo icono y otro significado. Que este rótulo esté
         fijado aquí es lo que impide que vuelva a colisionar sin que nadie lo note.
         F4 (2026-09-21) · entran 🛢 Tanques y 🥚 Reproducción, SEPARADAS por decisión del usuario.
         F5 (2026-09-21) · entra 🔄 Manejo, UNA para los tres temas (decisión del usuario).
         F6 (2026-09-21) · entra 🩺 Calidad del dato; Broodstock NO tiene pastilla, vive en 🧬 Lotes (decisión del usuario).
         F7 (2026-09-22) · entra 🖨 Reportes, la décima (decisión del usuario; `.mc-subnav` envuelve en el móvil).
         2 (2026-09-29) · 🦠, 🧬 y 🌊, que eran ventanas, entran al final como sub-vistas (decisión del usuario).
         6 (2026-09-29) · 🦐 Alimentación sale de 🔄 Manejo y va tras ella, con su propia pastilla (decisión del usuario).
         Tarea 2 · ronda 9 (2026-10-27) · entra 📈 Evolución (decisión del usuario; no «Tendencias», por D-8), ANTES de
         🖨 Reportes: el final de la sub-nav lo fijan dos decisiones anteriores (🦠 y 🧬 tras Reportes, 🌊 la última). */
      .toEqual(['📊 Estado actual', '🏠 Salas', '🧬 Lotes', '💀 Bajas', '🔍 Revisiones del supervisor',
        '🛢 Tanques', '🥚 Reproducción', '🔄 Manejo', '🦐 Alimentación', '🩺 Calidad del dato', '📈 Evolución', '🖨 Reportes',
        '🦠 Microbiología y agua', '🧬 Biomol', '🌊 Mareas']);
    abrirLotes();
    expect([...root.querySelectorAll('[data-mop-lote]')].map((t) => t.dataset.mopLote)).toEqual(['QA', 'QB', 'QC', 'QD']);
    // QC se cerró: sigue en la tabla, a cero y rotulado.
    const qc = filaLote('QC');
    expect(qc.textContent).toContain('Cerrado');
    expect(qc.textContent).toContain('cerrado');
  });

  it('B5 · la nota de la tabla dice que el ciclo y la edad van desde el ÚLTIMO ingreso (el libro reabre el ciclo)', async () => {
    await montar(PLANTA_L);
    abrirLotes();
    const nota = [...root.querySelectorAll('.mc-note')].find((n) => n.textContent.includes('INGRESO: cada fecha')).textContent;
    expect(nota).toContain('de su ÚLTIMO ingreso a la foto o a su cierre (un ingreso nuevo del lote abre otro ciclo');
    expect(nota).toContain('La EDAD va del último ingreso a la foto');
  });

  it('pulsar una fila abre su ficha; volver a pulsarla la cierra', async () => {
    await montar(PLANTA_L);
    abrirLotes();
    expect(root.querySelector('#mopLoteCurva')).toBeNull();
    click(filaLote('QA'));
    expect(filaLote('QA').classList.contains('is-on')).toBe(true);
    expect(root.querySelector('#mopLoteCurva')).not.toBeNull();
    expect(makeChart).toHaveBeenCalledWith('mopLoteCurva', expect.anything());
    click(filaLote('QA'));
    expect(root.querySelector('#mopLoteCurva')).toBeNull();
  });

  /* 0f · 7 (2026-09-25, usuario) · «la curva de Vivos del lote, desde la fecha del ingreso, no un mes antes». QB entró el
     12/09 y el período por defecto es de 30 d (desde el 21/08): antes, la curva traía 22 días a cero delante. */
  it('🔴 0f · 7 · la curva «Vivos del lote» empieza en el INGRESO del lote y lo dice; sus eventos son los del ciclo', async () => {
    await montar(PLANTA_L);
    abrirLotes();
    click(filaLote('QB'));
    const llamadas = makeChart.mock.calls.filter(([id]) => id === 'mopLoteCurva');
    const cfg = llamadas[llamadas.length - 1][1];
    expect(cfg.data.labels[0], 'la curva debería empezar el día del ingreso').toBe('12/09');
    expect(cfg.data.labels.at(-1)).toBe('19/09');
    expect(cfg.data.datasets[2].data.every((v) => v > 0), 'ningún día a cero antes de existir').toBe(true);
    const card = [...root.querySelectorAll('.mc-card')].find((c) => c.textContent.includes('📈 Vivos del lote'));
    expect(card.querySelector('.mc-h-note').textContent).toBe('desde el ingreso 12/09/2026');
    expect(card.textContent).toContain('Eventos del ciclo');
    expect(card.textContent).toContain('12/09 · Ingreso');
    const repro = [...root.querySelectorAll('.mc-card')].find((c) => c.textContent.includes('🥚 Reproducción'));
    expect(repro.querySelector('.mc-h-note').textContent, 'Reproducción sigue el período').toBe('30 d');
  });

  /* 2026-10-26 (ronda 7, Sesión B; diseño aprobado por el usuario) · la ficha trae 🔍 las revisiones y 🧪 los tratamientos del
     lote, en SU CICLO (como la curva) y tras 🥚 Reproducción. QB entró el 12/09 y la foto es el 19/09: lo del 10 y el 11/09
     cae dentro del período (30 d) pero FUERA de su ciclo, y lo de QA es de otro lote. Datos FICTICIOS. */
  it('🔴 la ficha trae las revisiones y los tratamientos de SU lote y de SU ciclo, tras la Reproducción', async () => {
    await montar([...PLANTA_L,
      INF('10/09/2026', { 'Revisión': 'Lavado', Lote: 'QB', Hongos: 'Ausente', Salinidad: 30, Temperatura: 28 }),
      INF('15/09/2026', { 'Revisión': 'Entrada', Lote: 'QB', Deformidad: 'Baja', Hongos: 'Ausente', Salinidad: 30, Temperatura: 28 }),
      INF('18/09/2026', { 'Revisión': 'Postlavado', Lote: 'QB', Hongos: 'Presente', Salinidad: 31, Temperatura: 28 }),
      INF('17/09/2026', { 'Revisión': 'Entrada', Lote: 'QA', Deformidad: 'Alta', Hongos: 'Ausente', Salinidad: 30, Temperatura: 28 }),
      TRATX('11/09/2026', 'Sala 4', 'Preventivo', 'Salas y tanques', 'QB', 'Formol'),
      TRATX('13/09/2026', 'Sala 4', 'Preventivo', 'Salas y tanques', 'QB', 'Cooper'),
      TRATX('17/09/2026', 'Sala 4', 'Desinfección', 'RAS y tuberías', 'QB', 'Bicarbonato'),
      TRATX('16/09/2026', 'Sala 2', 'Preventivo', 'Salas y tanques', 'QA', 'Vitamina C')]);
    abrirLotes();
    click(filaLote('QB'));
    const tarjetas = [...root.querySelectorAll('.mop-det-grid > .mc-card')];
    const titulos = tarjetas.map((c) => c.querySelector('.mc-card-h').firstChild.textContent.trim());
    const i = (t) => titulos.findIndex((x) => x.startsWith(t));
    expect(i('🔍 Revisiones del lote'), 'falta la tarjeta de revisiones').toBeGreaterThan(i('🥚 Reproducción'));
    expect(i('🧪 Tratamientos del lote'), 'falta la tarjeta de tratamientos').toBe(i('🔍 Revisiones del lote') + 1);
    expect(i('📈 Vivos del lote')).toBe(i('🧪 Tratamientos del lote') + 1);

    const rev = tarjetas[i('🔍 Revisiones del lote')];
    expect(rev.querySelector('.mc-h-note').textContent.replace(/\s+/g, ' ').trim()).toBe('2 en su ciclo · última: 18/09/2026 · Postlavado');
    // La última «Entrada» de QB es la del 15/09; con la de QA (17/09) colada, el chip diría 17/09.
    expect([...rev.querySelectorAll('.mop-chip')].map((c) => c.textContent.trim())).toContain('Entrada · 15/09');
    expect(rev.textContent).toContain('1 revisión(es) de su ciclo traen algún aviso');   // los hongos del 18/09

    const tra = tarjetas[i('🧪 Tratamientos del lote')];
    expect(tra.querySelector('.mc-h-note').textContent.trim()).toBe('2 en su ciclo');
    const prev = [...tra.querySelectorAll('.mop-sc-fila')].find((x) => x.textContent.includes('Último preventivo'));
    expect(prev.children[1].textContent.trim(), 'no el Bicarbonato del 17/09 ni el Formol del 11/09').toBe('13/09/2026 · hace 6 d · Cooper');
    expect([...tra.querySelectorAll('tbody tr')].map((tr) => tr.children[0].textContent)).toEqual(['17/09', '13/09']);
    expect(tra.textContent, 'el preventivo de OTRO lote').not.toContain('Vitamina C');
  });

  it('🔴 0f · 7 · un lote que entró ANTES del período: la curva llega hasta su ingreso (la serie es la de su ciclo, no la del período)', async () => {
    await montar(PLANTA_L);
    abrirLotes();
    click(filaLote('QD'));                                   // QD entró el 01/08; el período de 30 d empieza el 21/08
    const llamadas = makeChart.mock.calls.filter(([id]) => id === 'mopLoteCurva');
    expect(llamadas[llamadas.length - 1][1].data.labels[0]).toBe('01/08');
  });

  it('🔴 0f · 7 · abrir OTRO lote en la misma pantalla pinta SU curva, no la del anterior (la serie del ciclo se renueva)', async () => {
    await montar(PLANTA_L);
    abrirLotes();
    const primera = () => { const l = makeChart.mock.calls.filter(([id]) => id === 'mopLoteCurva'); return l[l.length - 1][1].data.labels[0]; };
    click(filaLote('QB'));
    expect(primera()).toBe('12/09');
    click(filaLote('QD'));
    expect(primera(), 'la curva de QD salió con la serie de QB').toBe('01/08');
  });

  it('🔴 la cascada CUADRA y la mortalidad en desove va como «de los cuales», no como una resta', async () => {
    await montar(PLANTA_L);
    abrirLotes();
    click(filaLote('QA'));
    const cuadre = root.querySelector('.mop-cuadre');
    const fila = (n) => [...cuadre.querySelectorAll('tbody tr')].find((t) => t.textContent.includes(n));
    expect(fila('Ingresados').textContent).toContain('40');          // 15 ♂ + 25 ♀
    expect(fila('Muertos').textContent).toContain('3');
    expect(fila('Vivos').textContent).toContain('37');
    expect(root.querySelector('.mop-cuadre-sub').textContent).toContain('de los cuales');
    expect(root.querySelector('.mop-cuadre-sub').textContent).toContain('ya contadas arriba');
    expect(root.querySelector('.mop-igual').textContent).toContain('cuadra');
    // Y la fila de la tabla NO lleva el aviso de descuadre.
    expect(filaLote('QA').querySelector('.mop-dif')).toBeNull();
  });

  it('el selector de agrupación cambia la comparativa entre lote, código genético y piscina', async () => {
    await montar(PLANTA_L);
    abrirLotes();
    expect([...root.querySelectorAll('[data-mop-agr]')].map((b) => b.dataset.mopAgr)).toEqual(['lote', 'codigo', 'piscina']);
    expect(root.querySelector('[data-mop-agr="lote"]').classList.contains('is-on')).toBe(true);
    click(root.querySelector('[data-mop-agr="codigo"]'));
    expect(root.querySelector('[data-mop-agr="codigo"]').classList.contains('is-on')).toBe(true);
    const tablas = root.querySelectorAll('.mc-table');
    const comp = tablas[tablas.length - 1];
    expect(comp.querySelector('thead').textContent).toContain('Código genético');
    /* 5 (2026-09-29) · QA entró como CA y como CB: con las parejas «juntas» (por defecto) es la fila «CA/CB», entera.
       (Hasta ese día esperaba ['CA', 'CB']: lo que hoy da «separadas».) */
    expect([...comp.querySelectorAll('tbody tr')].map((t) => t.querySelector('td').textContent.trim().split(' ')[0])).toEqual(['CA', 'CA/CB', 'CB']);
    /* 2026-10-02 (usuario) · el ingreso ♀ y ♂ junto a «Ingresados» (y suman), y la Edad, que por código salía vacía. */
    const cab = [...comp.querySelectorAll('thead th')].map((th) => th.textContent.trim());
    expect(cab.slice(1, 4)).toEqual(['Ingresados', 'Ingreso ♀', 'Ingreso ♂']);
    const num = (s) => Number(s.replace(/\./g, ''));
    for (const tr of comp.querySelectorAll('tbody tr')) {
      const td = [...tr.querySelectorAll('td')].map((d) => d.textContent.trim());
      expect(num(td[2]) + num(td[3]), td[0]).toBe(num(td[1]));
      expect(td[td.length - 1], 'la Edad de ' + td[0]).toMatch(/^\d+(–\d+)? d$/);
    }
  });

  it('🔴 5 · por código y por piscina, «Parejas: juntas | separadas»; separadas marca los desoves compartidos y lo dice', async () => {
    // QA (CA y CB) desova el 18/09: 4 desoves.
    await montar([...PLANTA_L, DES('18/09/2026', 'QA', 4, 400000)]);
    abrirLotes();
    const comp = () => { const t = root.querySelectorAll('.mc-table'); return t[t.length - 1]; };
    const filas = () => [...comp().querySelectorAll('tbody tr')].map((t) => [...t.querySelectorAll('td')].map((d) => d.textContent.trim()));
    expect(root.querySelector('[data-mop-parejas]'), 'por lote no hay parejas').toBeNull();
    click(root.querySelector('[data-mop-agr="codigo"]'));
    expect([...root.querySelectorAll('[data-mop-parejas]')].map((b) => [b.dataset.mopParejas, b.classList.contains('is-on')]))
      .toEqual([['juntas', true], ['separadas', false]]);
    // (Desoves es la 7.ª columna desde el 2026-10-02: delante entraron «Ingreso ♀» e «Ingreso ♂».)
    expect(filas().map((f) => [f[0].split(' ')[0], f[6]])).toEqual([['CA', '0'], ['CA/CB', '4'], ['CB', '0']]);
    click(root.querySelector('[data-mop-parejas="separadas"]'));
    expect(root.querySelector('[data-mop-parejas="separadas"]').classList.contains('is-on')).toBe(true);
    expect(document.activeElement, 'el foco se queda en el selector').toBe(root.querySelector('[data-mop-parejas="separadas"]'));
    expect(filas().map((f) => [f[0].split(' ')[0], f[6]])).toEqual([['CA', '4*'], ['CB', '4*']]);
    expect(comp().closest('.mc-card').textContent).toContain('* Desoves y N5 de lotes con más de un código');
    // Se queda al cambiar de agrupación y volver.
    click(root.querySelector('[data-mop-agr="lote"]'));
    click(root.querySelector('[data-mop-agr="codigo"]'));
    expect(root.querySelector('[data-mop-parejas="separadas"]').classList.contains('is-on')).toBe(true);
  });

  it('el filtro acota la tabla, y un lote que se sale del filtro suelta su ficha', async () => {
    await montar(PLANTA_L);
    abrirLotes();
    click(filaLote('QA'));
    expect(root.querySelector('#mopLoteCurva')).not.toBeNull();
    marcar('sala', 'Sala 4');
    expect([...root.querySelectorAll('[data-mop-lote]')].map((t) => t.dataset.mopLote)).toEqual(['QB']);
    expect(root.querySelector('#mopLoteCurva')).toBeNull();   // QA ya no está: su ficha tampoco
  });

  it('con un filtro que no deja ningún lote lo dice, y no revienta', async () => {
    await montar(PLANTA_L);
    abrirLotes();
    marcar('lote', 'QA');
    marcar('codigo', 'CB');
    marcar('sala', 'Sala 4');
    expect(root.querySelectorAll('[data-mop-lote]')).toHaveLength(0);
    expect(root.textContent).toContain('Ningún lote pasa el filtro');
    expect(errSpy).not.toHaveBeenCalled();
  });

  it('lo que viene del Sheet sale ESCAPADO también aquí', async () => {
    const malo = '<img src=x onerror=alert(1)>';
    await montar([...PLANTA_L, ING('05/09/2026', malo, 'Sala 3', 2, 1, 1, 'CA')]);
    abrirLotes();
    click(filaLote(malo));
    expect(root.querySelector('img')).toBeNull();
    expect(root.textContent).toContain(malo);
  });
});

/* ── F2.3 · filtros nuevos, etiquetas, ciclo y biomasa ──────── */
const ING_P = (fecha, lote, sala, tanque, machos, hembras, cg, piscina, camaronera) => ({ _SheetOrigin: O,
  'Camaronera origen': camaronera, Fecha: fecha, Lote: lote, 'Código genético': cg, 'Piscina Broodstock': piscina,
  Sala: sala, Tanque: tanque, Machos: machos, Hembras: hembras });
/* LA produce desde agosto (20♂ 30♀) y LB entró el 15/09 (10♂, sin hembras): sigue en cuarentena el 19. */
const PLANTA_F3 = [
  ING_P('01/08/2026', 'LA', 'Sala 1', 1, 20, 30, 'CA', 'P1', 'CX'),
  ING_P('15/09/2026', 'LB', 'Sala 1', 2, 10, 0, 'CB', 'P2', 'CY'),
  TQ('18/09/2026', 'Sala 1', 1, { 'Peso promedio machos (g)': '30', 'Peso promedio hembras (g)': '40' }),
  TQ('18/09/2026', 'Sala 1', 2, { 'Peso promedio machos (g)': '25' }),
];
const chips = () => [...root.querySelectorAll('[data-mop-quitar]')].map((b) => b.textContent.replace(/\s+/g, ' ').trim());

describe('Maduración · operativo · F2.3 · filtros, etiquetas, ciclo y biomasa', () => {
  it('la barra trae los cuatro filtros nuevos, con las opciones que dan los datos', async () => {
    await montar(PLANTA_F3);
    expect(filtro('estado')).not.toBeNull();
    expect([...filtro('estado').options].map((o) => o.value)).toEqual(['', 'Cuarentena', 'Producción', 'Cerrado']);
    expect([...filtro('sexo').options].map((o) => [o.value, o.textContent])).toEqual([['', 'Los dos sexos'], ['hembras', '♀ Hembras'], ['machos', '♂ Machos']]);
    expect(opcionesDe('piscina')).toEqual(['P1', 'P2']);   // etapa C · con casillas
    expect(opcionesDe('camaronera')).toEqual(['CX', 'CY']);
  });

  it('🔴 el filtro de SEXO cambia los vivos, se anuncia como etiqueta, y quitarla lo deshace', async () => {
    await montar(PLANTA_F3);
    expect(kpi('Vivos')).toBe('60');
    expect(chips()).toEqual([]);
    cambiar(filtro('sexo'), 'hembras');
    // LB no tiene hembras: se va entero, y de LA sólo se cuentan las 30 hembras.
    expect(kpi('Vivos')).toBe('30');
    expect(chips()).toEqual(['Sexo: ♀ Hembras ✕']);
    click(root.querySelector('[data-mop-quitar="sexo"]'));
    expect(kpi('Vivos')).toBe('60');
    expect(chips()).toEqual([]);
  });

  it('el filtro de ESTADO y el de ORIGEN acotan, y sus etiquetas van en el orden del catálogo', async () => {
    await montar(PLANTA_F3);
    cambiar(filtro('estado'), 'Cuarentena');
    expect(kpi('Vivos')).toBe('10');
    marcar('piscina', 'P1');
    expect(kpi('Vivos')).toBe('0');          // LB es de P2: nada cumple las dos
    expect(chips()).toEqual(['Estado: Cuarentena ✕', 'Piscina: P1 ✕']);
    click(root.querySelector('[data-mop-quitar="estado"]'));
    expect(kpi('Vivos')).toBe('50');         // sólo P1 = LA
  });

  it('🔴 el período CICLO: sin lote lo dice y no finge un rango; con lote, es el del lote', async () => {
    await montar(PLANTA_F3);
    click(root.querySelector('[data-mop-periodo="ciclo"]'));
    expect(root.querySelector('.mop-f-rango').textContent).toContain('elige un lote');
    expect(root.querySelector('.mop-f-rango').textContent).toContain('21/08 – 19/09');   // el de por defecto
    marcar('lote', 'LA');
    expect(root.querySelector('.mop-f-rango').textContent).toContain('01/08 – 19/09 · 50 días');
    expect(root.querySelector('.mop-f-rango').textContent).not.toContain('elige un lote');
    // Punto 2 · etapa A · con VARIOS lotes no hay UN ciclo: se cae al de por defecto y pide uno solo.
    const otro = opcionesDe('lote').find((l) => l !== 'LA');
    marcar('lote', ['LA', otro]);
    expect(root.querySelector('.mop-f-rango').textContent).toContain('elige un solo lote');
    expect(root.querySelector('.mop-f-rango').textContent).toContain('21/08 – 19/09');
  });

  it('🔴 la BIOMASA es uno de los indicadores, pesa por tanque, y sin pesos se queda vacía', async () => {
    await montar(PLANTA_F3);
    // ♂ (30×20 + 25×10) ÷ 30 = 28,33 g → 850 g; ♀ 30 × 40 = 1 200 g. Total 2,05 kg.
    expect(kpi('Biomasa')).toBe('2,05 kg');
    await montar([ING_P('01/08/2026', 'LA', 'Sala 1', 1, 20, 30, 'CA', 'P1', 'CX')]);
    expect(kpi('Biomasa')).toBe('—');
    expect(root.textContent).toContain('sin pesos registrados');
  });

  /* Punto 2 · etapa C (2026-10-14, usuario) · la piscina y la camaronera de origen, VARIAS a la vez, con casillas. LA es de
     P1 · CX y LB de P2 · CY. */
  it('🔴 etapa C · dos piscinas: los vivos de las dos JUNTAS; una etiqueta por valor; con la camaronera, las dos a la vez', async () => {
    await montar(PLANTA_F3);
    marcar('piscina', ['P1', 'P2']);
    expect(kpi('Vivos')).toBe('60');
    expect(chips()).toEqual(['Piscina: P1 ✕', 'Piscina: P2 ✕']);
    expect(root.querySelector('[data-mop-limpiar]'), 'con sólo el origen, también hay qué limpiar').not.toBeNull();
    marcar('camaronera', 'CY');
    expect(kpi('Vivos')).toBe('10');          // sólo LB es de CY
    click(root.querySelector('[data-mop-quitar="piscina"][data-mop-valor="P2"]'));
    expect([marcados('piscina'), marcados('camaronera'), kpi('Vivos')]).toEqual([['P1'], ['CY'], '0']);
    marcar('camaronera', ['CX', 'CY']);
    expect(kpi('Vivos')).toBe('50');
    // Con datos nuevos sin LB (la única de P2 y de CY), lo que ya no existe se suelta solo; lo demás se queda.
    marcar('piscina', ['P1', 'P2']);
    store.globalData = PLANTA_F3.filter((r) => r.Lote !== 'LB');
    operativoView(root);
    expect([opcionesDe('piscina'), marcados('piscina'), marcados('camaronera')]).toEqual([['P1'], ['P1'], ['CX']]);
    expect(chips()).toEqual(['Piscina: P1 ✕', 'Camaronera: CX ✕']);
    expect(errSpy).not.toHaveBeenCalled();
  });

  it('✕ Limpiar suelta también los cuatro filtros nuevos', async () => {
    await montar(PLANTA_F3);
    cambiar(filtro('sexo'), 'machos');
    marcar('camaronera', 'CX');
    expect(chips()).toHaveLength(2);
    click(root.querySelector('[data-mop-limpiar]'));
    expect(chips()).toEqual([]);
    expect(kpi('Vivos')).toBe('60');
  });
});

describe('Maduración · operativo · F2.3 · el sexo también manda en la tabla de lotes', () => {
  it('🔴 con filtro de SEXO la tabla enseña ESE sexo, no el total del lote, y lo rotula', async () => {
    await montar(PLANTA_F3);
    click(root.querySelector('[data-mop-sub="lotes"]'));
    const celdas = (l) => [...filaLote(l).querySelectorAll('td')].map((t) => t.textContent.trim());
    /* Punto 4 de la tanda (2026-10-14) · desde aquí los vivos van en DOS columnas (♀ 6, ♂ 7) y entra «Ingreso» (4): antes,
       ingresados en la 4 y vivos (total o el del sexo) en la 5. */
    expect(celdas('LA').slice(6, 8)).toEqual(['30', '20']);   // vivos del lote: 30 ♀ y 20 ♂
    expect(celdas('LA')[5]).toBe('50');                 // ingresados
    cambiar(filtro('sexo'), 'hembras');
    // LB no tiene hembras: se va. Y de LA se enseñan las 30 hembras, no las 50 (que es lo que dice el KPI de arriba).
    expect([...root.querySelectorAll('[data-mop-lote]')].map((t) => t.dataset.mopLote)).toEqual(['LA']);
    expect(celdas('LA').slice(5, 8)).toEqual(['30', '30', '—']);   // ingresadas, vivas y el otro sexo fuera
    expect(root.querySelector('.mop-lotes thead').textContent).toContain('♀ Ingresados');
    expect(celdas('LA')[11]).toBe('—');                  // la proporción sexual no dice nada con un solo sexo
  });

  it('la CASCADA de la ficha sigue entera con filtro de sexo: un cuadre a medias no cuadraría', async () => {
    await montar(PLANTA_F3);
    click(root.querySelector('[data-mop-sub="lotes"]'));
    cambiar(filtro('sexo'), 'hembras');
    click(filaLote('LA'));
    const cuadre = root.querySelector('.mop-cuadre');
    const fila = (n) => [...cuadre.querySelectorAll('tbody tr')].find((t) => t.textContent.includes(n));
    expect(fila('Ingresados').textContent).toContain('50');   // ♂ y ♀, enteros
    expect(fila('Vivos').textContent).toContain('50');
    expect(root.querySelector('.mop-igual').textContent).toContain('cuadra');
  });
});

describe('Maduración · operativo · 🧬 Lotes · el peso de cada lote (4)', () => {
  /* 4 (2026-09-29, usuario) · «peso promedio ♂ y ♀ junto a ♀:♂ y edad»: el del ⚖️ Saldo (el último peso de sus tanques,
     hasta la foto), en dos columnas, con su fecha en el globo; con filtro de sexo, sólo el de ese sexo. En PLANTA_F3, LA
     pesó ♀40 ♂30 el 18/09 y LB sólo ♂25. */
  const cab = () => [...root.querySelectorAll('.mop-lotes thead th')].map((t) => t.textContent.trim());
  const celdas = (l) => [...filaLote(l).querySelectorAll('td')];
  const txt = (l) => celdas(l).map((t) => t.textContent.trim());

  /* Punto 4 de la tanda (2026-10-14) · entre ♀:♂ y los pesos entran Fertilidad, N2 y N5, y antes Ingreso y un vivo más: los
     pesos pasan de la 9–10 a la 15–16. */
  /* A26 (2026-11-06, usuario: «Rotular y corregir») · las columnas dicen «Último peso» y llevan su fecha a la vista: la ficha
     del lote enseña otro número (el promedio del período) y sin la fecha parecían el mismo dato en desacuerdo. */
  it('🔴 dos columnas, Último peso ♀ y ♂, entre N5 y Edad; en gramos, con su fecha a la vista y en el globo; «—» sin peso', async () => {
    await montar(PLANTA_F3);
    click(root.querySelector('[data-mop-sub="lotes"]'));
    expect(cab().slice(11)).toEqual(['♀:♂', 'Fertilidad', 'N2', 'N5', 'Último peso ♀', 'Último peso ♂', 'Edad']);
    expect(txt('LA').slice(15, 17)).toEqual(['40 g 18/09', '30 g 18/09']);
    expect(celdas('LA')[15].getAttribute('title')).toBe('último pesaje: 18/09/2026');
    expect(txt('LB').slice(15, 17), 'LB sólo pesó machos').toEqual(['—', '25 g 18/09']);
    expect(celdas('LB')[15].getAttribute('title')).toBeNull();
    expect(root.querySelector('.mop-lotes').closest('.mc-card').querySelector('.mc-note').textContent).toContain('el del ⚖️ Saldo');
    // y la ficha dice que el suyo es OTRO dato: el promedio del período
    click(filaLote('LA'));
    const pesoFicha = [...root.querySelectorAll('.mop-sc-fila')].find((x) => x.querySelector('.mop-sc-l') && x.querySelector('.mop-sc-l').textContent === 'Peso');
    expect(pesoFicha.textContent).toContain('promedio del período');
  });

  it('🔴 con filtro de sexo, sólo el peso de ese sexo (como ♀:♂, la tabla habla de ese sexo)', async () => {
    await montar(PLANTA_F3);
    click(root.querySelector('[data-mop-sub="lotes"]'));
    cambiar(filtro('sexo'), 'hembras');
    expect(txt('LA').slice(15, 17)).toEqual(['40 g 18/09', '—']);
    cambiar(filtro('sexo'), 'machos');
    expect(txt('LA').slice(15, 17)).toEqual(['—', '30 g 18/09']);
  });
});

/* Punto 4 de la tanda del 13-10 (usuario, 2026-10-14) · en la fila del lote: «Ingreso» (cada fecha con su piscina), los vivos
   ♀ y ♂, los muertos (♀/♂ en el globo) y la fertilidad, N2 y N5 de su CICLO. Las cuentas las vigila operativo.lotes.test.js;
   aquí, que lleguen a su columna. LA entró el 01/08 desde P1; un desove suyo del 20/07 (ANTES de su ingreso) no es de su
   ciclo: con él, N2 diría 1.140.000. */
describe('Maduración · operativo · 🧬 Lotes · punto 4 · la fila del lote', () => {
  const cab = () => [...root.querySelectorAll('.mop-lotes thead th')].map((t) => t.textContent.trim());
  const celdas = (l) => [...filaLote(l).querySelectorAll('td')];
  const txt = (l) => celdas(l).map((t) => t.textContent.trim());
  const PLANTA_P4 = [...PLANTA_F3, TQ('17/09/2026', 'Sala 1', 1, { 'Machos muertos': 1, 'Hembras muertas': 2 }),
    DES('10/09/2026', 'LA', 4, 400000, { N2: 340000, N5: 300000 }), DES('20/07/2026', 'LA', 9, 900000, { N2: 800000 })];

  it('🔴 Ingreso con su piscina, ♀ y ♂ vivos, muertos con su reparto en el globo, y fertilidad, N2 y N5 del ciclo', async () => {
    await montar(PLANTA_P4);
    click(root.querySelector('[data-mop-sub="lotes"]'));
    expect(cab().slice(4, 9)).toEqual(['Ingreso', 'Ingresados', '♀ Vivos', '♂ Vivos', 'Muertos']);
    expect(txt('LA')[4]).toBe('01/08 · P1');
    expect(txt('LB')[4]).toBe('15/09 · P2');
    expect(txt('LA').slice(5, 9)).toEqual(['50', '28', '19', '3']);
    expect(celdas('LA')[8].getAttribute('title')).toBe('♀ 2 · ♂ 1');
    expect(txt('LA').slice(12, 15)).toEqual(['85 %', '340.000', '300.000']);
    expect(root.querySelector('.mop-lotes').closest('.mc-card').querySelector('.mc-note').textContent).toContain('los del CICLO del lote');
  });

  it('🔴 con filtro de sexo: el otro sexo de los vivos como «—» y los muertos de ese sexo', async () => {
    await montar(PLANTA_P4);
    click(root.querySelector('[data-mop-sub="lotes"]'));
    cambiar(filtro('sexo'), 'machos');
    expect(cab()[8]).toBe('♂ Muertos');
    expect(txt('LA').slice(6, 9)).toEqual(['—', '19', '1']);
  });
});

describe('Maduración · operativo · F2.3 · quitar la etiqueta de sala', () => {
  it('🔴 suelta también su TANQUE: si no, el 1 de la Sala 1 reaparecería como el 1 de la Sala 4', async () => {
    await montar(PLANTA);
    marcar('sala', 'Sala 1');
    marcar('tanque', 'Sala 1|1');
    expect(chips()).toEqual(['Sala: Sala 1 ✕', 'Tanque: 1 ✕']);
    click(root.querySelector('[data-mop-quitar="sala"]'));
    expect(chips()).toEqual([]);
    /* El daño no se ve al quitarla —sin sala, el tanque ya no normaliza—: se ve DESPUÉS. La Sala 4 también
       tiene un tanque 1, así que un `vOp.tanque` que sobreviviera se volvería a aplicar solo, en silencio. */
    marcar('sala', 'Sala 4');
    expect(chips()).toEqual(['Sala: Sala 4 ✕']);
    expect(marcados('tanque')).toEqual([]);
  });
});

/* Punto 2 · etapa B (2026-10-14, usuario) · la sala y el tanque, VARIOS a la vez y con casillas. La regla, la de Lote →
   Código (decisión del usuario): la unión dentro de cada una; con tanques marcados se ven SÓLO esos. En PLANTA, la Sala 1
   tiene 34 vivos (todos en su T1), la Sala 2 16 (T16) y la Sala 4 16 (en su T1: el mismo número que el de la Sala 1). */
describe('Maduración · operativo · etapa B · varias salas y varios tanques', () => {
  const ocupacion = () => [...root.querySelectorAll('.mc-kpi')].find((x) => x.querySelector('.mc-kpi-lb').textContent === 'Ocupación').textContent.replace(/\s+/g, ' ');
  it('🔴 dos salas: las cifras de las dos JUNTAS; sus tanques se leen «Sala 1 · T1»; una etiqueta por valor, y se quitan de una en una', async () => {
    await montar(PLANTA);
    marcar('sala', ['Sala 1', 'Sala 4']);
    expect(kpi('Vivos')).toBe('50');
    expect(opcionesDe('tanque')).toHaveLength(15 + 6);
    expect(opcionesDe('tanque').slice(14, 16)).toEqual(['Sala 1|15', 'Sala 4|1']);
    const rotulo = (v) => casillas('tanque').find((c) => c.value === v).closest('label').textContent.trim();
    expect(rotulo('Sala 4|1')).toBe('Sala 4 · T1');
    marcar('tanque', ['Sala 1|1', 'Sala 4|1']);
    expect(kpi('Vivos')).toBe('50');
    expect(chips()).toEqual(['Sala: Sala 1 ✕', 'Sala: Sala 4 ✕', 'Tanque: Sala 1 · T1 ✕', 'Tanque: Sala 4 · T1 ✕']);
    expect(ocupacion()).toContain('2/2');
    expect(ocupacion()).toContain('tanques con lo filtrado');
    click(root.querySelector('[data-mop-quitar="sala"][data-mop-valor="Sala 4"]'));   // se va la sala Y su tanque
    expect(chips()).toEqual(['Sala: Sala 1 ✕', 'Tanque: 1 ✕']);
    expect([marcados('sala'), marcados('tanque'), kpi('Vivos')]).toEqual([['Sala 1'], ['Sala 1|1'], '34']);
    expect(ocupacion()).toContain('tanque ocupado');
    marcar('sala', ['Sala 1', 'Sala 4']);   // su tanque se fue de verdad: volver a marcar la Sala 4 no lo trae marcado
    expect(marcados('tanque')).toEqual(['Sala 1|1']);
    marcar('sala', 'Sala 1');
    click(root.querySelector('[data-mop-quitar="tanque"][data-mop-valor="Sala 1|1"]'));
    expect([marcados('sala'), marcados('tanque')]).toEqual([['Sala 1'], []]);
    expect(errSpy).not.toHaveBeenCalled();
  });

  /* Observación 8 (auditoría del 1.1, 2026-10-18) · el lector de pantalla: sin nada marcado, el rótulo de «todos»; con algo
     marcado, la dimensión y TODO lo marcado (la vista abrevia «+N»). Antes anunciaba «Todas las salas» con salas marcadas. */
  it('el desplegable anuncia lo marcado («Sala: Sala 1, Sala 4»), no «Todas las salas»', async () => {
    await montar(PLANTA);
    const anuncio = (id) => root.querySelector(`[data-mop-multi="${id}"] summary`).getAttribute('aria-label');
    expect(anuncio('sala')).toBe('Todas las salas');
    marcar('sala', ['Sala 1', 'Sala 4']);
    expect(anuncio('sala')).toBe('Sala: Sala 1, Sala 4');
    marcar('tanque', ['Sala 1|1', 'Sala 1|2', 'Sala 4|1']);
    expect(root.querySelector('[data-mop-multi="tanque"] summary').textContent, 'la vista abrevia').toBe('Sala 1 · T1, Sala 1 · T2 +1');
    expect(anuncio('tanque')).toBe('Tanque: Sala 1 · T1, Sala 1 · T2, Sala 4 · T1');
    marcar('sala', []);
    expect(anuncio('sala')).toBe('Todas las salas');
  });

  it('🔴 como Lote → Código: con tanques marcados se ven SÓLO esos; una sala sin ninguno de sus tanques no suma', async () => {
    await montar(PLANTA);
    marcar('sala', ['Sala 1', 'Sala 2']);
    expect(kpi('Vivos')).toBe('50');
    marcar('tanque', 'Sala 1|1');
    expect(kpi('Vivos')).toBe('34');
    expect(tq('Sala 2', 16).classList.contains('is-dim')).toBe(true);
    expect(tq('Sala 1', 1).classList.contains('is-dim')).toBe(false);
    expect(tq('Sala 4', 1).classList.contains('is-dim')).toBe(true);
  });

  it('🔴 con varias salas el detalle de 🏠 Salas no se abre solo (con UNA, sí); «Filtrar por este tanque» deja sólo ése', async () => {
    await montar(PLANTA);
    marcar('sala', ['Sala 1', 'Sala 2']);
    click(root.querySelector('[data-mop-sub="salas"]'));
    expect([...root.querySelectorAll('.mop-sala-card')].map((c) => c.dataset.mopSala)).toEqual(['Sala 1', 'Sala 2']);
    expect(root.querySelector('.mop-detalle')).toBeNull();
    marcar('sala', 'Sala 2');
    expect(root.querySelector('.mop-detalle .mc-card-h').textContent).toContain('Sala 2');
    click(root.querySelector('[data-mop-sub="estado"]'));
    marcar('sala', ['Sala 1', 'Sala 2']);
    click(tq('Sala 1', 1));
    click(root.querySelector('[data-mop-filtrar-tq]'));
    expect([marcados('sala'), marcados('tanque')]).toEqual([['Sala 1'], ['Sala 1|1']]);
    expect(errSpy).not.toHaveBeenCalled();
  });
});

/* ── F3 · 💀 Bajas y 🔍 Revisiones ──────────────────────────── */
/* La hoja de Fin de Ciclo, cuya firma es «Metabisulfito (kg)». */
const CIERRE3 = (fecha, extra) => ({ _SheetOrigin: O, 'Metabisulfito (kg)': '', Fecha: fecha, ...extra });
const PLANTA_B = [
  ING('01/09/2026', 'LA', 'Sala 1', 1, 100, 100),
  TQ('10/09/2026', 'Sala 1', 1, { Hora: '06:00', Parte: 1, 'Machos muertos': 10, 'Hembras muertas': 6,
    'Machos muertos por descarte de selección': 4, 'Hembras muertas por descarte de selección': 2,
    'Observaciones operativas': 'En recambio' }),
  TQ('11/09/2026', 'Sala 1', 1, { Hora: '18:30', Parte: 2, 'Machos muertos': 2, 'Hembras muertas': 1 }),
  /* Las tres clases de fila del Inf. Supervisor, en la misma hoja. */
  INF('18/09/2026', { 'Revisión': 'Postlavado', Lote: 'LA', Deformidad: 'Media', Actividad: 'Baja',
    Hongos: 'Presente', Fototropismo: 'Baja', 'Aireación': 'Media', Salinidad: 65, Temperatura: 41 }),
  INF('17/09/2026', { 'Tipo de tanque': 'Desove', Lote: 'LA', 'Hembras que entran': 30, 'Hembras muertas': 3 }),
  INF('18/09/2026', { 'Área': 'Sala 1', 'Alcalinidad día': 95, 'Alcalinidad noche': 120 }),
  CIERRE3('15/09/2026', { Lote: 'LA', Tipo: 'Parcial', Motivo: 'Pedido', Machos: 10, Hembras: 10, 'Metabisulfito (kg)': 2 }),
];
const abrir = (sub) => click(root.querySelector('[data-mop-sub="' + sub + '"]'));
const card = (titulo) => [...root.querySelectorAll('.mc-card')]
  .find((c) => (c.querySelector('.mc-card-h') || { textContent: '' }).textContent.includes(titulo));

describe('Maduración · operativo · 💀 Bajas', () => {
  it('🔴 0u · H6 · por lote DICE las bajas de un tanque sin lote en el libro (por eso faltan ahí y por sala no)', async () => {
    // Un parte en Sala 1 · t9, donde nunca entró nadie: 1 hembra muerta que el libro no puede dar a ningún lote.
    await montar([...PLANTA_B, TQ('16/09/2026', 'Sala 1', 9, { Hora: '06:30', Parte: 1, 'Hembras muertas': 1 })]);
    abrir('bajas');
    const tarjeta = () => [...root.querySelectorAll('.mc-card')].find((c) => c.textContent.includes('💀 Bajas del período'));
    expect(tarjeta().textContent, 'por sala no aplica').not.toContain('ningún lote');
    click(root.querySelector('[data-mop-agrb="lote"]'));
    const t = tarjeta().textContent.replace(/\s+/g, ' ');
    expect(t).toContain('1 baja registrada en un tanque donde el libro no tenía ningún lote');
    expect(t).toContain('Sala 1 · tanque 9 el 16/09');
  });

  it('🔴 la tabla cruzada separa muerte natural de descarte, y el total los SUMA', async () => {
    await montar(PLANTA_B);
    abrir('bajas');
    const fila = [...root.querySelectorAll('.mop-cruz tbody tr')][0];
    const c = [...fila.querySelectorAll('td')].map((t) => t.textContent.trim());
    // Sala 1 · natural 12 ♂ / 7 ♀ = 19 · descarte 4 ♂ / 2 ♀ = 6 · total 25
    expect(c.slice(0, 8)).toEqual(['Sala 1', '12', '7', '19', '4', '2', '6', '25']);
    expect(root.querySelector('.mop-cruz thead').textContent).toContain('Muerte natural');
    expect(root.querySelector('.mop-cruz thead').textContent).toContain('Descarte de selección');
    expect(card('Bajas del período').textContent).toContain('DISJUNTAS');
  });

  it('el selector de agrupación cambia entre sala, tanque y lote', async () => {
    await montar(PLANTA_B);
    abrir('bajas');
    expect([...root.querySelectorAll('[data-mop-agrb]')].map((b) => b.dataset.mopAgrb)).toEqual(['sala', 'tanque', 'lote']);
    expect(root.querySelector('[data-mop-agrb="sala"]').classList.contains('is-on')).toBe(true);
    click(root.querySelector('[data-mop-agrb="lote"]'));
    const fila = [...root.querySelectorAll('.mop-cruz tbody tr')][0];
    expect(fila.querySelector('td').textContent).toContain('LA');
    // Por lote entran también las 3 hembras muertas desovando, y se dicen aparte.
    expect(fila.textContent).toContain('3 en desove');
    expect(card('Bajas del período').textContent).toContain('repartidas por el libro');
  });

  it('🔴 la distribución por hora agrupa por hora entera y marca el pico', async () => {
    await montar(PLANTA_B);
    abrir('bajas');
    const h = card('Bajas por hora');
    expect(h.textContent).toContain('06:00');
    expect(h.textContent).toContain('18:00');
    expect(h.querySelector('.mop-pico').textContent).toContain('06:00');   // 22 bajas frente a 3
  });

  it('el mapa de calor distingue el hueco del cero, y los motivos traen su metabisulfito', async () => {
    await montar(PLANTA_B);
    abrir('bajas');
    const cal = card('Bajas por sala y día');
    expect(cal.querySelectorAll('.mop-calor tbody tr')).toHaveLength(1);
    // su escala de intensidad va acotada a su tabla (operativo.css): sin la clase, pintaría el mapa de temperatura
    expect(cal.querySelector('table.mop-calor').classList.contains('mop-bajas-cal')).toBe(true);
    const celdas = [...cal.querySelectorAll('.mop-calor tbody td')];
    expect(celdas.filter((t) => t.textContent.trim() === '').length).toBeGreaterThan(20);  // los días sin parte
    expect(cal.textContent).toContain('no se registró ningún parte');
    const m = card('Motivos de Fin de Ciclo');
    expect(m.textContent).toContain('Pedido');
    expect(m.textContent).toContain('2 kg');
  });

  it('los lotes cerrados traen su cierre, y se dice que la diferencia no se recalcula', async () => {
    await montar(PLANTA_B);
    abrir('bajas');
    const c = card('Lotes cerrados');
    const fila = c.querySelector('tbody tr');
    expect(fila.textContent).toContain('LA');
    expect(fila.textContent).toContain('Parcial');
    expect(c.textContent).toContain('no se recalcula');
    // 0t·9: lo que salió es lo REGISTRADO, y la tarjeta lo dice: no se resta del libro.
    expect(c.textContent.replace(/\s+/g, ' ')).toContain('«Salieron» es lo registrado en Fin de Ciclo: no se resta del libro');
  });

  it('🔴 0t·9 · la ficha del lote NO resta lo registrado en Fin de Ciclo: lo dice aparte, y la cascada cuadra', async () => {
    await montar(PLANTA_B);
    abrir('lotes');
    click(filaLote('LA'));
    const cuadre = root.querySelector('.mop-cuadre');
    const filas = [...cuadre.querySelectorAll('tbody tr')].map((t) => t.textContent.replace(/\s+/g, ' ').trim());
    expect(filas.some((t) => t.includes('Salidas'))).toBe(false);
    const tarjeta = cuadre.closest('.mc-card').textContent.replace(/\s+/g, ' ');
    expect(tarjeta).toContain('Registrado en Fin de Ciclo: 20 (10 ♂ · 10 ♀) en 1 cierre');
    expect(tarjeta).toContain('no se resta');
    expect(tarjeta).not.toContain('pidió');
    expect(root.querySelector('.mop-igual').textContent).toContain('cuadra');
  });

  it('sin bajas en el período lo dice y no revienta', async () => {
    await montar([ING('01/09/2026', 'LA', 'Sala 1', 1, 100, 100)]);
    abrir('bajas');
    expect(root.textContent).toContain('Ninguna baja registrada');
    expect(root.textContent).toContain('Ningún lote se cerró');
    expect(errSpy).not.toHaveBeenCalled();
  });
});

describe('Maduración · operativo · 🔍 Revisiones', () => {
  it('🔴 el semáforo marca lo que tiene regla y DICE que lo demás no la tiene', async () => {
    await montar(PLANTA_B);
    abrir('revisiones');
    const sems = [...root.querySelectorAll('.mop-sem')];
    const de = (etq) => sems.find((x) => x.querySelector('.mop-sem-l').textContent === etq);
    // Hongos «Presente», salinidad 65 (> 60) y temperatura 41 (> 40): los tres marcados.
    expect(de('Hongos').classList.contains('is-malo')).toBe(true);
    expect(de('Salinidad').classList.contains('is-malo')).toBe(true);
    expect(de('Temperatura').classList.contains('is-malo')).toBe(true);
    // Deformidad y las otras tres cualitativas: su valor, SIN veredicto.
    expect(de('Deformidad').classList.contains('is-malo')).toBe(false);
    expect(de('Deformidad').textContent).toContain('Media');
    expect(de('Deformidad').textContent).toContain('sin criterio');
    expect(de('Hongos').textContent).not.toContain('sin criterio');
    expect(card('Revisión de nauplios').textContent).toContain('una escala inventada sería peor que ninguna');
  });

  it('las cuatro etapas se enseñan, y las que no tienen revisión se ven vacías', async () => {
    await montar(PLANTA_B);
    abrir('revisiones');
    const chips = [...card('Revisión de nauplios').querySelectorAll('.mop-chip')];
    expect(chips.map((c) => c.textContent.trim().split(' ·')[0])).toEqual(['Entrada', 'Lavado', 'Lavado 2', 'Postlavado']);
    expect(chips[0].classList.contains('is-e-vacio')).toBe(true);        // sin Entrada
    expect(chips[3].classList.contains('is-e-vacio')).toBe(false);       // con Postlavado
  });

  it('la alcalinidad enseña día y noche por área, y el RAS se rotula como circuito', async () => {
    await montar(PLANTA_B);
    abrir('revisiones');
    const a = card('Alcalinidad por área');
    expect(a.textContent).toContain('circuito');
    const s1 = [...a.querySelectorAll('tbody tr')].find((t) => t.textContent.includes('Sala 1'));
    expect(s1.textContent).toContain('95');
    expect(s1.textContent).toContain('120');
    expect(a.textContent).toContain('no borra la del día');
    expect(a.querySelector('.mc-h-note').textContent, 'el rótulo dice el rango y de dónde sale').toContain('120–150 mg/L CaCO₃ · laboratorio');
  });

  it('🔴 la mortalidad en desove se enseña y se DICE que no se suma a Bajas', async () => {
    await montar(PLANTA_B);
    abrir('revisiones');
    const m = card('Mortalidad en desove y recuperación');
    expect(m.textContent).toContain('Desove');
    expect(m.textContent).toContain('Recuperación');
    expect(m.textContent).toContain('No se suman a');
    const des = [...m.querySelectorAll('tbody tr')].find((t) => t.textContent.includes('Desove'));
    expect([...des.querySelectorAll('td')].map((t) => t.textContent.trim()).slice(0, 4)).toEqual(['Desove', '30', '3', '10 %']);
  });

  it('las observaciones se cuentan y el historial marca las revisiones con aviso', async () => {
    await montar(PLANTA_B);
    abrir('revisiones');
    expect(card('Observaciones de tanque').textContent).toContain('En recambio');
    const hist = card('Historial de revisiones');
    expect(hist.querySelectorAll('tbody tr')).toHaveLength(1);
    expect(hist.querySelector('tbody tr').classList.contains('mop-atrasada')).toBe(true);
    expect(hist.querySelector('[data-mop-rev-antes]'), 'todas son del último día: no hay desplegable').toBeNull();
  });

  /* Punto 5 de la tanda del 13-10 (usuario, 2026-10-14) · a la vista, sólo las revisiones del ÚLTIMO día; las anteriores del
     período, en un desplegable plegado que sigue abierto si se repinta. */
  it('🔴 punto 5 · el historial enseña el último día y pliega las anteriores; abierto, sigue abierto al repintar', async () => {
    await montar([...PLANTA_B,
      INF('18/09/2026', { 'Revisión': 'Entrada', Lote: 'LA', Hongos: 'Ausente', Salinidad: 30, Temperatura: 28 }),
      INF('16/09/2026', { 'Revisión': 'Entrada', Lote: 'LA', Hongos: 'Ausente', Salinidad: 31, Temperatura: 28 }),
      INF('12/09/2026', { 'Revisión': 'Lavado', Lote: 'LA', Hongos: 'Presente', Salinidad: 30, Temperatura: 28 })]);
    abrir('revisiones');
    const hist = () => card('Historial de revisiones');
    const fechas = (cont) => [...cont.querySelectorAll(':scope > .mc-tablewrap tbody tr')].map((t) => t.cells[0].textContent);
    expect(fechas(hist()), 'las dos del 18/09, a la vista').toEqual(['18/09/2026', '18/09/2026']);
    expect(hist().querySelector('.mc-h-note').textContent).toContain('último día 18/09/2026 (2) · 4 en');
    const d = hist().querySelector('[data-mop-rev-antes]');
    expect(d.open, 'plegado al llegar').toBe(false);
    expect(d.querySelector('summary').textContent).toBe('Ver las 2 anteriores del período');
    expect(fechas(d), 'las anteriores, de la más reciente a la más antigua').toEqual(['16/09/2026', '12/09/2026']);
    expect(d.querySelectorAll('tbody tr.mop-atrasada'), 'el aviso de hongos se marca también dentro').toHaveLength(1);
    click(d.querySelector('summary'));
    expect(hist().querySelector('[data-mop-rev-antes]').open).toBe(true);
    cambiar(filtro('sexo'), 'hembras');                     // repinta la sub-vista
    expect(hist().querySelector('[data-mop-rev-antes]'), 'control: de verdad se repintó (otro nodo)').not.toBe(d);
    expect(hist().querySelector('[data-mop-rev-antes]').open, 'sigue abierto tras repintar').toBe(true);
    const abierto = hist().querySelector('[data-mop-rev-antes]');
    click(abierto.querySelector('summary'));
    cambiar(filtro('sexo'), '');
    expect(hist().querySelector('[data-mop-rev-antes]'), 'control: de verdad se repintó').not.toBe(abierto);
    expect(hist().querySelector('[data-mop-rev-antes]').open, 'cerrado, sigue cerrado').toBe(false);
  });

  /* Punto 6 de la tanda del 13-10 (usuario, 2026-10-14) · el filtro PROPIO de 🔍 Revisiones, por lote: elegido, sustituye al
     lote del tablero en la revisión de nauplios, su historial y la mortalidad en desove/recuperación; la alcalinidad y las
     observaciones siguen el tablero; «los del tablero» es lo de siempre; se entra siempre con «los del tablero». */
  it('🔴 punto 6 · el lote propio filtra revisiones, historial y mortalidad en desove, y nada más', async () => {
    await montar([...PLANTA_B,
      INF('19/09/2026', { 'Revisión': 'Entrada', Lote: 'LB', Hongos: 'Ausente', Salinidad: 30, Temperatura: 28 }),
      INF('18/09/2026', { 'Tipo de tanque': 'Desove', Lote: 'LB', 'Hembras que entran': 20, 'Hembras muertas': 5 })]);
    abrir('revisiones');
    const sel = () => root.querySelector('[data-mop-rev-lote]');
    const lotesHist = () => [...card('Historial de revisiones').querySelectorAll('tbody tr')].map((t) => t.cells[1].textContent);
    const desove = () => [...card('Mortalidad en desove y recuperación').querySelectorAll('tbody tr')].find((t) => t.textContent.includes('Desove'))
      .querySelectorAll('td');
    const alc = () => card('Alcalinidad').textContent;
    expect([...sel().options].map((o) => [o.value, o.textContent])).toEqual([['', 'Todos'], ['LA', 'LA'], ['LB', 'LB']]);
    expect(lotesHist().sort(), 'control: sin lote propio, los dos').toEqual(['LA', 'LB']);
    expect([desove()[1].textContent, desove()[2].textContent], 'control: los dos lotes').toEqual(['50', '8']);
    const alcAntes = alc();
    cambiar(sel(), 'LB');
    expect(lotesHist()).toEqual(['LB']);
    expect([desove()[1].textContent, desove()[2].textContent], 'sólo LB').toEqual(['20', '5']);
    expect(alc(), 'la alcalinidad sigue el tablero').toBe(alcAntes);
    expect(card('Observaciones de tanque').textContent, 'las observaciones también').toContain('En recambio');
    expect(document.activeElement, 'el foco vuelve al selector').toBe(sel());
    // Con un lote en el tablero, «los del tablero» lo dice; y el propio lo SUSTITUYE.
    marcar('lote', 'LA');
    expect(sel().options[0].textContent).toBe('Los del tablero (LA)');
    expect(lotesHist(), 'el propio (LB) manda sobre el del tablero (LA)').toEqual(['LB']);
    cambiar(sel(), '');
    expect(lotesHist(), 'sin propio, el del tablero').toEqual(['LA']);
    cambiar(sel(), 'LB');
    abrir('lotes');
    abrir('revisiones');
    expect(sel().value, 'se entra con «los del tablero»').toBe('');
  });

  it('sin revisiones lo dice', async () => {
    await montar([ING('01/09/2026', 'LA', 'Sala 1', 1, 10, 10)]);
    abrir('revisiones');
    expect(root.textContent).toContain('Ninguna revisión registrada');
  });

  /* ⚠ Un `it` por montaje: `montar` reimporta el módulo, pero `root` es el mismo nodo y ya lleva
     `_mopBound`, así que un segundo `bind` no engancha nada y los clics irían al estado ANTERIOR. */
  it('lo que viene del Sheet sale escapado también aquí', async () => {
    const malo = '<img src=x onerror=alert(1)>';
    await montar([...PLANTA_B, INF('19/09/2026', { 'Revisión': 'Entrada', Lote: malo, Hongos: 'Ausente' })]);
    abrir('revisiones');
    expect(root.querySelector('img')).toBeNull();
    expect(root.textContent).toContain(malo);
  });
});

/* ══════════════════════════════════════════════════════════════════════════════
   F4 · 🛢 TANQUES y 🥚 REPRODUCCIÓN (2026-09-21)
   Las CIFRAS las prueban operativo.tanques.test.js, operativo.reproduccion.test.js y sus bancos; aquí se exige
   que lleguen a la pantalla, que los controles hagan lo que dicen y que lo del Sheet salga escapado.
   ══════════════════════════════════════════════════════════════════════════════ */
const DES = (fecha, lote, desoves, huevos, extra) => ({ _SheetOrigin: O, Fecha: fecha, Lote: lote,
  'Código genético': 'CA', Desoves: desoves, 'Total de huevos': huevos, 'Hembras no viables': 0,
  'Fecha N2': '', N2: '', 'Fecha N5': '', N5: '', Despacho: '', ...extra });
const MOV = (fecha, so, to, sd, td, machos, hembras) => ({ _SheetOrigin: O, Fecha: fecha, Tipo: 'Transferencia',
  'Sala origen': so, 'Tanque origen': to, 'Sala destino': sd, 'Tanque destino': td, Machos: machos,
  Hembras: hembras, 'Agua destino': 'Playa', Motivo: 'Redistribución', ID: fecha + to + td });

const PLANTA_F4 = [
  ...PLANTA,
  TQ('19/09/2026', 'Sala 1', 1, { 'Machos muertos': '2', Hora: '08:00', Parte: '1',
    'Observaciones operativas': 'Aireación normal', 'Observaciones sanitarias': 'Animales maduros' }),
  TQ('19/09/2026', 'Sala 1', 1, { 'Hembras muertas': '1', Hora: '14:40', Parte: '2',
    'Observaciones operativas': 'Aireación normal' }),
  TQ('19/09/2026', 'Sala 1', 1, { 'Cópulas': '3' }),
  MOV('17/09/2026', 'Sala 1', '1', 'Sala 2', '16', 1, 0),
  DES('12/09/2026', 'QA', 4, 400000, { 'Fecha N2': '12/09/2026', N2: 300000, 'Fecha N5': '13/09/2026',
    N5: 200000, Despacho: 'Tabasca, Hisenor' }),
  DES('16/09/2026', 'QA', 2, 200000, { 'Fecha N5': '17/09/2026' }),
];
const abrirTanques = () => click(root.querySelector('[data-mop-sub="tanques"]'));
const filaTq = (k) => root.querySelector('[data-mop-tqf="' + k + '"]');

describe('Maduración · operativo · 🛢 Tanques', () => {
  it('abre su tabla maestra con los tanques OCUPADOS y sus cifras', async () => {
    await montar(PLANTA_F4);
    abrirTanques();
    const filas = [...root.querySelectorAll('[data-mop-tqf]')].map((t) => t.dataset.mopTqf);
    expect(filas).toContain('Sala 1|1');
    expect(filas.length).toBeGreaterThan(0);
    expect(filaTq('Sala 1|1').textContent).toContain('compartido');
  });

  /* 3 (2026-10-01, usuario) · «al lado de Últ. Parte, una columna de hora para saber cuál es el último parte»: el 19/09 el
     tanque 1 tiene partes a las 08:00 y a las 14:40, y uno sin hora (que no la borra). */
  it('🔴 3 · junto a «Últ. parte», la HORA del último parte de ese día', async () => {
    await montar(PLANTA_F4);
    abrirTanques();
    const th = [...root.querySelectorAll('.mop-tanques thead th')].map((x) => x.textContent.trim());
    expect(th.slice(-2)).toEqual(['Últ. parte', 'Hora']);
    expect([...filaTq('Sala 1|1').cells].map((c) => c.textContent.trim()).slice(-2)).toEqual(['19/09', '14:40']);
  });

  /* Tarea 12 (ronda 6, 2026-10-24, usuario) · la columna de pesos enseña los de REFERENCIA del tanque (los de su carga y su
     ración); si son de Ingreso —el tanque no tiene biometría con sus lotes de hoy—, la celda lo marca y el globo dice de
     dónde sale cada sexo. QZ entra el 10/09 en el t22 de la Sala 3 con 30 g ♂ y 40 g ♀ y nadie lo pesa después.
     Auditoría (2026-10-25): el detalle de la sala en 🏠 Salas enseña el MISMO peso, también marcado. */
  it('🔴 tarea 12 · el peso de Ingreso va marcado y el globo dice de dónde sale (y 🏠 Salas da el mismo)', async () => {
    await montar([...PLANTA_F4, { ...ING('10/09/2026', 'QZ', 'Sala 3', 22, 6, 6, 'CZ'), 'Peso promedio machos (g)': '30', 'Peso promedio hembras (g)': '40' }]);
    abrirTanques();
    const th = [...root.querySelectorAll('.mop-tanques thead th')].map((x) => x.textContent.trim());
    const celda = (k) => filaTq(k).cells[th.indexOf('Peso ♀/♂ (g)')];
    expect(celda('Sala 3|22').textContent).toContain('ingreso');
    expect(celda('Sala 3|22').getAttribute('title')).toBe('♀: Ingreso del 10/09 · ♂: Ingreso del 10/09');
    // el contraste: el t1 de la Sala 1 tiene biometría de ♂ (16/09) y ninguna de ♀; sin Ingreso, sin marca
    expect(celda('Sala 1|1').textContent).not.toContain('ingreso');
    expect(celda('Sala 1|1').getAttribute('title')).toBe('♀: sin peso · ♂: Biometría del 16/09');
    // 2026-10-28 · y la nota de la tabla dice las TRES fuentes, también la de en medio («… del lote»)
    expect(root.querySelector('.mop-tanques').closest('.mc-card').querySelector('.mc-note').textContent)
      .toMatch(/biometría con sus lotes de\s+hoy; si no la hay, la última de esos lotes en el tanque donde estaban/);
    // 🏠 Salas, el detalle de la Sala 3: el t22 con los mismos pesos, de Ingreso
    click(root.querySelector('[data-mop-sub="salas"]'));
    click(root.querySelector('[data-mop-sala="Sala 3"]'));
    const tr = [...root.querySelectorAll('.mop-detalle tbody tr')].find((x) => x.cells[0].textContent.trim() === '22');
    expect(tr.textContent).toMatch(/♂ 30.*ingreso 10\/09/s);
    expect(tr.textContent).toMatch(/♀ 40.*ingreso 10\/09/s);
  });

  /* Bloque 4, tarea 2 (2026-10-23, usuario) · ♀:♂, Dens. y Carga llevan su punto de color, el MISMO que el detalle de
     la sala en 🏠 Salas da a ese tanque (H:M, Densidad y Carga métrica), con el umbral en su título. */
  it('🔴 bloque 4 · 2 · ♀:♂, densidad y carga llevan su punto, del mismo color que en 🏠 Salas', async () => {
    const color = (td) => { const d = td.querySelector('.mop-dot'); return d ? [...d.classList].find((c) => c.startsWith('is-')) : ''; };
    await montar(PLANTA_F4);
    abrirTanques();
    const th = [...root.querySelectorAll('.mop-tanques thead th')].map((x) => x.textContent.trim());
    const enTanques = ['♀:♂', 'Dens.', 'Carga'].map((r) => color(filaTq('Sala 1|1').cells[th.indexOf(r)]));
    expect(enTanques.every(Boolean), enTanques.join(' · ')).toBe(true);
    expect(filaTq('Sala 1|1').querySelector('.mop-dot').getAttribute('title')).toContain('0,72–1,22');   // el umbral de la H:M
    click(root.querySelector('[data-mop-sub="salas"]'));
    click(root.querySelector('[data-mop-sala="Sala 1"]'));
    const tr = [...root.querySelectorAll('.mop-detalle tbody tr')].find((x) => x.cells[0].textContent.trim() === '1');
    expect([4, 5, 6].map((i) => color(tr.cells[i]))).toEqual(enTanques);   // H:M, Densidad /m², Carga métrica
  });

  const ultimoParteEnSala1 = async (filas) => {
    await montar(filas);
    click(root.querySelector('[data-mop-sub="salas"]'));
    click(root.querySelector('[data-mop-sala="Sala 1"]'));
    return [...root.querySelectorAll('.mop-detalle tbody tr')].find((tr) => tr.cells[0].textContent.trim() === '1').lastElementChild.textContent;
  };
  it('🔴 3 · en 🏠 Salas, el «Último parte» de cada tanque lleva su hora', async () => {
    expect(await ultimoParteEnSala1(PLANTA_F4)).toContain('19/09 · 14:40');
  });
  it('3 · …y si ese parte no la trae, lo dice', async () => {
    expect(await ultimoParteEnSala1(PLANTA), 'su último parte, el 16/09, es de antes de la columna «Hora»').toContain('16/09 · sin hora');
  });

  it('pulsar una fila abre su ficha; volver a pulsarla la cierra', async () => {
    await montar(PLANTA_F4);
    abrirTanques();
    expect(root.querySelector('.mop-ficha')).toBeNull();
    click(filaTq('Sala 1|1'));
    const f = root.querySelector('.mop-ficha');
    expect(f).not.toBeNull();
    expect(f.textContent).toContain('Tanque 1');
    click(filaTq('Sala 1|1'));
    expect(root.querySelector('.mop-ficha')).toBeNull();
  });

  it('🔑 la ficha enseña los partes CON SU HORA, y el que no la trae va al final y se rotula', async () => {
    await montar(PLANTA_F4);
    abrirTanques();
    click(filaTq('Sala 1|1'));
    const t = root.querySelector('.mop-ficha').textContent;
    expect(t).toContain('08:00');
    expect(t).toContain('14:40');
    /* ⚠ La CELDA del parte sin hora, no el texto de toda la ficha: la nota al pie también dice «sin hora»,
       así que buscarlo en el texto entero NO distinguía que la celda se quedara muda. Lo delató la mutación
       V43 de su banco, que sobrevivía. */
    const filas = [...root.querySelectorAll('.mop-partes tbody tr')];
    expect(filas[0].cells[0].textContent.trim()).toBe('08:00');
    expect(filas[2].cells[0].textContent.trim()).toBe('sin hora');
    expect(t).toContain('no se les inventa');
  });

  it('la ficha trae composición, observaciones y movimientos', async () => {
    await montar(PLANTA_F4);
    abrirTanques();
    click(filaTq('Sala 1|1'));
    const t = root.querySelector('.mop-ficha').textContent;
    expect(t).toContain('Composición');
    expect(t).toContain('Aireación normal');
    expect(t).toContain('Movimientos del período');
    expect(t).toContain('Sala 2');
  });

  it('🔑 con filtro de lote la fila avisa y la composición que queda fuera se marca, sin esconderla', async () => {
    await montar(PLANTA_F4);
    abrirTanques();
    marcar('lote', 'QA');
    click(filaTq('Sala 1|1'));
    const ficha = root.querySelector('.mop-ficha');
    expect(ficha.textContent).toContain('QC');
    expect(ficha.querySelector('tr.mop-fuera')).not.toBeNull();
    expect(ficha.textContent).toContain('fuera del filtro');
    expect(root.textContent).toContain('tanque ENTERO');
  });

  it('un tanque elegido que ya no pasa el filtro pierde su ficha', async () => {
    await montar(PLANTA_F4);
    abrirTanques();
    click(filaTq('Sala 1|1'));
    expect(root.querySelector('.mop-ficha')).not.toBeNull();
    marcar('sala', 'Sala 4');
    expect(root.querySelector('.mop-ficha')).toBeNull();
  });

  it('🔑 si la foto no tiene partes, apunta a dónde SÍ los hay', async () => {
    await montar(PLANTA_F4);
    abrirTanques();
    cambiar(root.querySelector('[data-mop-fecha]'), '2026-09-18');
    click(filaTq('Sala 1|1'));
    const t = root.querySelector('.mop-ficha').textContent;
    expect(t).toContain('Sin partes en la foto de este día');
    /* El último parte que la foto del 18 VE es el del 16 — los del 19 son futuro y una foto nunca lo ve—,
       y decirlo evita que la sección sea un callejón que dice «no hay» sin decir dónde mirar. */
    expect(t).toContain('16/09/2026');
    expect(t).not.toContain('19/09/2026');
  });

  it('lo que viene del Sheet sale ESCAPADO', async () => {
    const malo = '<img src=x onerror=alert(1)>';
    await montar([...PLANTA_F4, TQ('19/09/2026', 'Sala 1', 1, { Hora: '20:00', Parte: '3',
      'Observaciones operativas': malo })]);
    abrirTanques();
    click(filaTq('Sala 1|1'));
    expect(root.querySelector('img')).toBeNull();
    expect(root.textContent).toContain(malo);
  });
});

const abrirRepro = () => click(root.querySelector('[data-mop-sub="reproduccion"]'));

describe('Maduración · operativo · 🥚 Reproducción', () => {
  it('abre con sus totales, los PENDIENTES arriba y la tabla por lote', async () => {
    await montar(PLANTA_F4);
    abrirRepro();
    expect(kpi('Desoves')).toBe('6');
    expect(kpi('Pendientes de N5')).toBe('1');
    const t = root.textContent;
    expect(t).toContain('Pendientes de N5');
    expect(t).toContain('Por lote');
    // ⚠ «75 %», no «75,00 %»: nf() no pone decimales de más (regla ya anotada del proyecto).
    expect(t).toContain('75 %');
  });

  it('🔑 dice que N5 no se compara con N2, y por qué', async () => {
    await montar(PLANTA_F4);
    abrirRepro();
    expect(root.textContent).toContain('N5 no se compara con N2');
  });

  it('🔑 el pendiente sale con su espera y explica la regla', async () => {
    await montar(PLANTA_F4);
    abrirRepro();
    const t = root.textContent;
    expect(t).toContain('SIN CIFRA de N5');
    expect(t).toContain('cero es una medición');
    expect(root.querySelector('.mop-pend-tarde')).not.toBeNull();
  });

  it('B5 · la nota dice cuándo TOCA el N5 como lo calcula la tabla: sin «Fecha N2», dos días después del desove', async () => {
    await montar(PLANTA_F4);
    abrirRepro();
    const fila = root.querySelector('.mop-pend-tarde');
    expect(fila.cells[0].textContent.trim()).toBe('16/09/2026');
    expect(fila.cells[6].textContent.trim(), 'desove del 16/09 sin «Fecha N2»: el N5 tocaba el 18/09').toBe('18/09');
    const nota = [...root.querySelectorAll('.mc-note')].find((n) => n.textContent.includes('SIN CIFRA de N5')).textContent.replace(/\s+/g, ' ');
    expect(nota).toContain('(el siguiente a su «Fecha N2»; sin ella, dos días después del desove)');
    expect(nota).not.toContain('(el siguiente al desove)');
  });

  it('🔑 un desove con DOS destinos cuenta en los dos, y se avisa de que no suman', async () => {
    await montar(PLANTA_F4);
    abrirRepro();
    const t = root.textContent;
    expect(t).toContain('Tabasca');
    expect(t).toContain('Hisenor');
    expect(t).toContain('NO suman el total');
  });

  it('sin pendientes, lo dice en vez de dejar la tarjeta vacía', async () => {
    await montar([...PLANTA, DES('12/09/2026', 'QA', 4, 400000, { N2: 300000, N5: 200000 })]);
    abrirRepro();
    expect(root.textContent).toContain('todos los desoves del período tienen ya su cifra de N5');
  });

  it('el filtro de sala se ignora aquí, y se dice', async () => {
    await montar(PLANTA_F4);
    abrirRepro();
    marcar('sala', 'Sala 1');
    expect(root.textContent).toContain('no puede separarse por sala');
  });
});

/* ══════════════════════════════════════════════════════════════════════════════
   F5 · 🔄 MANEJO (2026-09-21)
   Las CIFRAS las prueban operativo.manejo.test.js y su banco; aquí se exige que lleguen a la pantalla con lo que
   el usuario decidió —tres bloques; la matriz con animales y (movimientos); el registro entero debajo; la ración
   rotulada PLANIFICADA y cada toma juzgada con el rango de la ficha—, que cada hoja diga lo que NO puede filtrar
   con SU motivo, y que lo del Sheet salga escapado.
   ══════════════════════════════════════════════════════════════════════════════ */
const ALIMV = (fecha, sala, tanque, lotes, kg, tomas, fuente = 'Biometría') => ({ _SheetOrigin: O, 'Fuente del peso': fuente,
  Fecha: fecha, Sala: sala, Tanque: tanque, Lotes: lotes, 'Biomasa total (kg)': '100', ...kg, Tomas: tomas });
const TRATX = (fecha, sala, tipo, area, lotes, productos) => ({ _SheetOrigin: O, 'Productos RAS': '', Fecha: fecha,
  Sala: sala, Tipo: tipo, 'Área': area, Lotes: lotes, Productos: productos });

/* Sobre la planta de F4 (que ya trae S1·1 → S2·16 el 17/09 y la desinfección de la Sala 1 del 12/09):
   · un movimiento DENTRO de la Sala 1 (su diagonal) y otro S2 → S4 con observaciones;
   · dos raciones: el 18/09 con una toma de Krill al 2,5 % (fuera de 0,25–2) y Calamar justo en el 2 % (dentro);
   · un preventivo a QA el 15/09. QB, QC y QD no reciben ninguno. */
const PLANTA_F5 = [
  ...PLANTA_F4,
  MOV('18/09/2026', 'Sala 1', '1', 'Sala 1', '2', 2, 2),
  { ...MOV('19/09/2026', 'Sala 2', '16', 'Sala 4', '1', 0, 3), Motivo: 'Anillado', Observaciones: 'Con red nueva' },
  ALIMV('18/09/2026', 'Sala 1', 1, 'QA', { 'Calamar (kg/día)': '2', 'Krill (kg/día)': '1' }, '07:00 Krill 2.5; 08:30 Calamar 2'),
  ALIMV('19/09/2026', 'Sala 1', 1, 'QA', { 'Calamar (kg/día)': '2' }, '08:30 Calamar 2', 'Ingreso'),
  TRATX('15/09/2026', 'Sala 1', 'Preventivo', 'Salas y tanques', 'QA', 'Bacmil'),
];
const abrirManejo = () => click(root.querySelector('[data-mop-sub="manejo"]'));
const abrirAlimentacion = () => click(root.querySelector('[data-mop-sub="alimentacion"]'));   // 6 (2026-09-29)
const plano = (el) => el.textContent.replace(/\s+/g, ' ').trim();

describe('Maduración · operativo · 🔄 Manejo', () => {
  /* 6 (2026-09-29, usuario) · la alimentación tiene su sub-vista: Manejo se quedó con DOS bloques (eran tres).
     2026-12-16 (usuario: «Dentro de 🔄 Manejo») · y suma 📦 Insumos, el tercero, tras los tratamientos. */
  it('🔴 abre con sus TRES bloques, en el orden aprobado (la alimentación, en 🦐 Alimentación)', async () => {
    await montar(PLANTA_F5);
    abrirManejo();
    const h = [...root.querySelectorAll('.mc-card-h')].map((x) => x.textContent);
    expect(h).toHaveLength(3);
    expect(h[0]).toContain('🔄 Movimientos');
    expect(h[1]).toContain('🧪 Tratamientos');
    expect(h[2]).toContain('📦 Insumos');
    expect(root.textContent).not.toContain('ración PLANIFICADA');
    expect(errSpy).not.toHaveBeenCalled();
  });

  /* 📦 Insumos (2026-12-16) · las CIFRAS las prueba operativo.insumos.test.js; aquí, que lleguen a la pantalla como decidió el
     usuario —por tipo, con su unidad y los dos turnos; el periodo que se sale del período, entero y marcado—, que diga
     que no filtra por sala ni lote, y que lo del Sheet salga escapado. */
  const INSV = (fecha, turno, producto, unidad, cantidad, hasta = '', tipo = 'Químicos') => ({ _SheetOrigin: O, Fecha: fecha,
    Turno: turno, Responsable: 'R', Tipo: tipo, Producto: producto, Unidad: unidad, Cantidad: cantidad, Uso: '', ID: fecha + turno + producto,
    'Fecha hasta': hasta });
  const PLANTA_INS = [...PLANTA_F5,
    INSV('18/09/2026', 'Matutino', 'Trilon B', 'g', '70'),
    INSV('18/09/2026', 'Nocturno', 'Trilon B', 'g', '30'),
    INSV('2026-08-01', 'Matutino', 'Fundas', 'ud', '40', '2026-09-19', 'Utilitarios'),
    INSV('19/09/2026', 'Matutino', '<b>Inventado</b>', 'kg', '2'),
  ];

  it('🔴 📦 Insumos: por tipo, cada producto con su total, su unidad y los dos turnos', async () => {
    await montar(PLANTA_INS);
    abrirManejo();
    const card = [...root.querySelectorAll('.mc-card')].find((c) => c.querySelector('.mc-card-h').textContent.includes('📦 Insumos'));
    expect(card).toBeTruthy();
    expect([...card.querySelectorAll('h5')].map((x) => x.textContent.split(' ')[0])).toEqual(['Químicos', 'Utilitarios']);
    const fila = [...card.querySelectorAll('tbody tr')].find((tr) => tr.cells[0].textContent.includes('Trilon B'));
    expect([...fila.cells].map((c) => c.textContent.trim())).toEqual(['Trilon B', '100', 'g', '70', '30', '2', '1']);
    expect(plano(card)).toContain('4 registro(s)');
    expect(errSpy).not.toHaveBeenCalled();
  });

  it('🔴 📦 un periodo que empieza fuera del período cuenta ENTERO y se marca', async () => {
    await montar(PLANTA_INS);
    abrirManejo();
    const fundas = [...root.querySelectorAll('.mop-insumos tbody tr')].find((tr) => tr.cells[0].textContent.includes('Fundas'));
    expect(fundas.cells[1].textContent.trim()).toBe('40');
    expect(fundas.cells[0].textContent).toContain('⚠ periodo');
    expect(plano(root)).toContain('se cuentan ENTEROS');
  });

  it('🔴 📦 lo del Sheet sale escapado y lo de fuera del catálogo se marca', async () => {
    await montar(PLANTA_INS);
    abrirManejo();
    const fila = [...root.querySelectorAll('.mop-insumos tbody tr')].find((tr) => tr.cells[0].textContent.includes('Inventado'));
    expect(fila.querySelector('b b'), 'el <b> del Sheet no se interpreta').toBeNull();
    expect(fila.cells[0].textContent).toContain('<b>Inventado</b>');
    expect(fila.cells[0].textContent).toContain('fuera del catálogo');
  });

  it('🔴 📦 con un filtro de sala o de lote, dice que no puede aplicarlo y por qué', async () => {
    await montar(PLANTA_INS);
    abrirManejo();
    marcar('sala', 'Sala 1');
    expect(plano(root)).toContain('Un insumo no puede separarse por sala');
    expect(plano(root)).toContain('La hoja de Insumos es de toda el área');
  });

  it('🔴 6 · 🦐 Alimentación, tras 🔄 Manejo: su bloque y sólo él, con la barra del tablero', async () => {
    await montar(PLANTA_F5);
    const subs = [...root.querySelectorAll('.mc-subnav [data-mop-sub]')].map((b) => b.dataset.mopSub);
    expect(subs.slice(subs.indexOf('manejo'), subs.indexOf('manejo') + 2)).toEqual(['manejo', 'alimentacion']);
    abrirAlimentacion();
    expect(root.querySelector('[data-mop-sub="alimentacion"]').classList.contains('is-on')).toBe(true);
    const h = [...root.querySelectorAll('.mc-card-h')].map((x) => x.textContent);
    expect(h).toHaveLength(1);
    expect(h[0]).toContain('🦐 Alimentación · ración PLANIFICADA');
    expect(root.querySelector('.mop-filtros [data-mop-multi="lote"]'), 'sigue los filtros del tablero').not.toBeNull();
    // …y los recibe: con un código genético, dice que su hoja no lo registra (como hacía dentro de Manejo).
    marcar('codigo', 'CA');
    expect(plano(root)).toContain('La hoja de Alimentación dice sus lotes, no sus códigos genéticos.');
    expect(errSpy).not.toHaveBeenCalled();
  });

  it('🔑 la matriz: cada celda dice ANIMALES y (movimientos), y la diagonal es DENTRO de la sala', async () => {
    await montar(PLANTA_F5);
    abrirManejo();
    const m = root.querySelector('.mop-matriz');
    const cols = [...m.querySelectorAll('thead th')].map((th) => th.textContent);
    const celda = (o, d) => [...m.querySelectorAll('tbody tr')].find((tr) => tr.cells[0].textContent === o).cells[cols.indexOf(d)];
    expect(cols.slice(1)).toEqual(['Sala 1', 'Sala 2', 'Sala 4']);
    expect(plano(celda('Sala 1', 'Sala 2'))).toBe('1 (1)');
    expect(plano(celda('Sala 2', 'Sala 4'))).toBe('3 (1)');
    expect(plano(celda('Sala 1', 'Sala 1'))).toBe('⟳ 4 (1)');
    expect(plano(celda('Sala 4', 'Sala 1'))).toBe('—');
    // El motivo que no está en el catálogo se MARCA en el reparto, no se disimula.
    expect(root.querySelector('.mop-repartos').textContent).toContain('fuera del catálogo');
  });

  it('el registro va ENTERO debajo de la matriz, del más reciente al más antiguo', async () => {
    await montar(PLANTA_F5);
    abrirManejo();
    const filas = [...root.querySelectorAll('.mop-registro tbody tr')];
    expect(filas.map((tr) => tr.cells[0].textContent)).toEqual(['19/09/2026', '18/09/2026', '17/09/2026']);
    expect(filas[0].textContent).toContain('Con red nueva');
  });

  it('🔑 la ración se rotula PLANIFICADA y se juzga cada TOMA: la de fuera se dice con su hora, y la del tope no', async () => {
    await montar(PLANTA_F5);
    abrirAlimentacion();   // 6 · antes, dentro de 🔄 Manejo
    expect(root.textContent).toContain('ración PLANIFICADA');
    expect(kpi('Tomas fuera de rango')).toBe('1');
    const d = plano(root.querySelector('.mop-tomas-fuera'));
    expect(d).toContain('Krill al 2,5 % a las 07:00 del 18/09/2026 en Sala 1');
    const fila = (p) => [...root.querySelectorAll('.mop-alim tbody tr')].find((tr) => tr.cells[0].textContent === p);
    expect(fila('Krill').classList.contains('mop-fuera-rango')).toBe(true);
    expect(fila('Calamar').classList.contains('mop-fuera-rango')).toBe(false);   // 2 % es el tope, no fuera
  });

  it('tratamientos: el día sin tratamiento va VACÍO, y un lote sin preventivo dice «ninguno» sin inventar días', async () => {
    await montar(PLANTA_F5);
    abrirManejo();
    const s1 = [...root.querySelectorAll('.mop-trat tbody tr')].find((tr) => tr.cells[0].textContent === 'Sala 1');
    const tds = [...s1.querySelectorAll('td')];
    expect(tds.filter((td) => td.classList.contains('is-trat'))).toHaveLength(2);   // el 12 y el 15
    expect(tds.some((td) => td.textContent === '0')).toBe(false);                   // vacío, nunca un cero
    const cob = [...root.querySelectorAll('.mop-cob tbody tr')];
    const lote = (l) => cob.find((tr) => tr.cells[0].textContent === l);
    expect(plano(lote('QA').cells[2])).toBe('4 d');
    expect(lote('QB').textContent).toContain('ninguno');
    expect(plano(lote('QB').cells[2])).toBe('—');
    expect(lote('QB').classList.contains('mop-cob-no')).toBe(true);
  });

  it('🔑 el filtro de TANQUE no llega a los tratamientos, y se dice con SU motivo', async () => {
    await montar(PLANTA_F5);
    abrirManejo();
    marcar('sala', 'Sala 1');
    marcar('tanque', 'Sala 1|1');
    const t = plano(root);
    expect(t).toContain('Un tratamiento no puede separarse por tanque');
    expect(t).toContain('se registra por sala y área');
  });

  it('🔑 el filtro de LOTE no llega a los movimientos, y se dice con SU motivo, no con el de Tanques', async () => {
    await montar(PLANTA_F5);
    abrirManejo();
    marcar('lote', 'QA');
    const t = plano(root);
    expect(t).toContain('Un movimiento no puede separarse por lote');
    expect(t).toContain('La hoja de Movimientos no registra el lote');
    expect(t).not.toContain('Una fila de Tanques dice su sala');
  });

  it('sin movimientos ni raciones, cada bloque lo DICE en vez de quedarse en blanco (6 · las raciones, en su sub-vista)', async () => {
    await montar(PLANTA);
    abrirManejo();
    expect(plano(root)).toContain('Ningún movimiento registrado en el período');
    abrirAlimentacion();
    expect(plano(root)).toContain('Ninguna ración registrada en el período');
  });

  it('lo que viene del Sheet sale ESCAPADO', async () => {
    const malo = '<img src=x onerror=alert(1)>';
    await montar([...PLANTA_F5,
      { ...MOV('19/09/2026', 'Sala 1', '1', 'Sala 2', '16', 1, 0), Motivo: malo, Observaciones: malo },
      TRATX('19/09/2026', 'Sala 1', 'Preventivo', malo, 'QA', malo)]);
    abrirManejo();
    expect(root.querySelector('img')).toBeNull();
    expect(root.textContent).toContain(malo);
  });
});

/* ══════════════════════════════════════════════════════════════════════════════
   F6 (2026-09-21) · 📈 PISCINAS DE ORIGEN (en 🧬 Lotes) y 🩺 CALIDAD DEL DATO
   Lo que el usuario decidió y la pantalla tiene que DECIR: Broodstock vive DENTRO de Lotes, debajo de la
   comparativa, como tabla del último corte con su ficha; Calidad del dato es UNA sub-vista con sus cinco bloques
   en el orden aprobado, y el cruce con 🧬 Microchips marca sólo lo que no puede ser, con el libro de HOY.
   ══════════════════════════════════════════════════════════════════════════════ */
const BSV = (corte, piscina, extra) => ({ _SheetOrigin: O, 'Pl/g': '', 'Fecha de corte': corte, Piscina: piscina, ...extra });
/* Sobre la planta de F4: QE entra de la piscina 9701 y QF de la PZ99, que ninguna carga nombra. Broodstock: la 9701
   en los dos cortes (en el último con su sobrevivencia en FRACCIÓN), la 9702 sólo en el anterior y la 9703 sólo en
   el último, con una fase que no es del catálogo. */
const PLANTA_F6 = [
  ...PLANTA_F4,
  ING_P('05/09/2026', 'QE', 'Sala 3', 5, 6, 6, 'CE', '9701', 'CX'),
  ING_P('06/09/2026', 'QF', 'Sala 3', 6, 2, 2, 'CF', 'PZ99', 'CX'),
  BSV('12/09/2026', '9701', { 'Fase actual': 'Engorde', 'Peso actual (g)': '12', 'Código genético': 'CE', Camaronera: 'CX' }),
  BSV('12/09/2026', '9702', { 'Fase actual': 'Engorde', 'Peso actual (g)': '10' }),
  BSV('19/09/2026', '9701', { 'Fase actual': 'Pre-reproductor', 'Peso actual (g)': '15', 'Incremento última semana (g)': '3',
    'Sobrevivencia estimada (%)': '0.9', 'Código genético': 'CE', Camaronera: 'CX', 'Observación': 'Cosecha parcial' }),
  BSV('19/09/2026', '9703', { 'Fase actual': 'Maternidad', 'Peso actual (g)': '8' }),
];
const filaPiscina = (x) => root.querySelector(`[data-mop-piscina="${x}"]`);

describe('Maduración · operativo · 📈 Piscinas de origen (en 🧬 Lotes)', () => {
  it('🔴 5 · un lote de DOS piscinas: sus desoves, enteros en cada una y marcados «*», y la nota lo dice', async () => {
    // QE entra también de la 9703 y desova 2 el 15/09: por su LOTE, cuentan en las dos (la columna ya no suma).
    await montar([...PLANTA_F6, ING_P('07/09/2026', 'QE', 'Sala 3', 5, 1, 1, 'CE', '9703', 'CX'), DES('15/09/2026', 'QE', 2, 200000)]);
    abrirLotes();
    const desovesDe = (x) => filaPiscina(x).querySelectorAll('td')[11].textContent.trim();
    expect([desovesDe('9701'), desovesDe('9703')]).toEqual(['2*', '2*']);
    const nota = plano(root.querySelector('.mop-piscinas'));
    expect(nota).toContain('enteros en cada una');
    expect(nota).not.toContain('las enseña por separado');   // la comparativa ya une «P 12» y «P12»
  });

  it('va DEBAJO de la comparativa, con el último corte y una fila por piscina de ese corte', async () => {
    await montar(PLANTA_F6);
    abrirLotes();
    const h = [...root.querySelectorAll('.mc-card-h')].map((x) => x.textContent);
    const iComp = h.findIndex((t) => t.includes('📊 Comparativa'));
    const iBs = h.findIndex((t) => t.includes('📈 Piscinas de origen'));
    expect(iComp).toBeGreaterThan(-1);
    expect(iBs).toBeGreaterThan(iComp);
    expect(h[iBs]).toContain('último corte 19/09/2026');
    expect([...root.querySelectorAll('[data-mop-piscina]')].map((r) => r.dataset.mopPiscina)).toEqual(['9701', '9703']);
    expect(plano(filaPiscina('9701'))).toContain('QE');
    expect(errSpy).not.toHaveBeenCalled();
  });

  it('marca la sobrevivencia que no puede ser un porcentaje y la fase fuera del catálogo; lista las ausentes y las sin carga', async () => {
    await montar(PLANTA_F6);
    abrirLotes();
    const dif = filaPiscina('9701').querySelector('.mop-dif');
    expect(dif.textContent).toContain('⚠');
    expect(dif.getAttribute('title')).toContain('fracción');
    expect(plano(filaPiscina('9703'))).toContain('fuera del catálogo');
    const t = plano(root.querySelector('.mop-piscinas'));
    expect(t).toContain('No vinieron en el último corte');
    expect(t).toContain('9702');
    expect(t).toContain('PZ99');
  });

  it('pulsar una piscina abre su ficha con el peso por semana; volver a pulsarla la cierra; también con el teclado', async () => {
    await montar(PLANTA_F6);
    abrirLotes();
    expect(root.querySelector('#mopPiscinaCurva')).toBeNull();
    click(filaPiscina('9701'));
    expect(filaPiscina('9701').classList.contains('is-on')).toBe(true);
    expect(root.querySelector('#mopPiscinaCurva')).not.toBeNull();
    const llamada = makeChart.mock.calls.find((c) => c[0] === 'mopPiscinaCurva');
    expect(llamada[1].data.datasets[0].data).toEqual([12, 15]);
    const ficha = plano(root.querySelector('.mop-bs-ficha'));
    expect(ficha).toContain('Piscina 9701');
    expect(ficha).toContain('Cosecha parcial');
    expect(ficha).toContain('del lote ENTERO');
    click(filaPiscina('9701'));
    expect(root.querySelector('.mop-bs-ficha')).toBeNull();
    filaPiscina('9701').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(root.querySelector('.mop-bs-ficha')).not.toBeNull();
  });

  it('la ficha no sobrevive a su fila; la sala no le aplica, se DICE, y «Limpiar» la cierra', async () => {
    await montar(PLANTA_F6);
    abrirLotes();
    click(filaPiscina('9701'));
    marcar('lote', 'QB');   // QB no entró de ninguna piscina: la tabla se vacía y la ficha con ella
    expect(root.querySelector('.mop-bs-ficha')).toBeNull();
    marcar('lote', []);
    expect(root.querySelector('.mop-bs-ficha')).toBeNull();   // y no vuelve sola
    click(filaPiscina('9701'));
    marcar('sala', 'Sala 1');
    expect(root.querySelector('.mop-bs-ficha')).not.toBeNull();
    expect(plano(root.querySelector('.mop-piscinas'))).toContain('Una piscina de Broodstock no puede separarse por sala');
    click(root.querySelector('[data-mop-limpiar]'));
    expect(root.querySelector('.mop-bs-ficha')).toBeNull();
  });

  it('sin ninguna carga de Broodstock, lo DICE', async () => {
    await montar(PLANTA_F4);
    abrirLotes();
    expect(plano(root.querySelector('.mop-piscinas'))).toContain('Todavía no hay ninguna carga de 📈 Broodstock');
  });

  it('lo que viene del Sheet sale ESCAPADO', async () => {
    const malo = '<img src=x onerror=alert(1)>';
    await montar([...PLANTA_F6, BSV('19/09/2026', 'PZ1', { 'Fase actual': malo, 'Observación': malo, Camaronera: malo })]);
    abrirLotes();
    click(filaPiscina('PZ1'));
    expect(root.querySelector('img')).toBeNull();
    expect(root.textContent).toContain(malo);
  });
});

/* 🩺 · el registro reproductivo de las pruebas: tres hembras de QA con chip en su tanque (S1·1), una de QB donde el
   libro no tiene a QB (S4·2), dos de un lote que el operativo no conoce, y un desove de la primera en la Sala 3. */
const MTZ = (n, lote, sala, tanque, estado = 'Vivo') => ({ _SheetOrigin: 'Maduración MATRIZ', 'Trovan ID': 'FAKE' + String(n).padStart(6, '0'),
  'Código genético': 'CA', Lote: lote, Piscina: 'PZ1', 'Sala actual': sala, 'Tanque actual': tanque, Estado: estado, 'Fecha ingreso': '01/08/2026' });
const BIT = (n, fecha, tipo, sala, tanque) => ({ _SheetOrigin: 'Maduración Bitácora', 'Trovan ID': 'FAKE' + String(n).padStart(6, '0'),
  Fecha: fecha, Tipo: tipo, Sala: sala, Tanque: tanque });
const REPRO = [
  MTZ(1, 'QA', 'Sala 1', 'Tanque 1'), MTZ(2, 'QA', 'Sala 1', 'Tanque 1'), MTZ(3, 'QA', 'Sala 1', 'Tanque 1'),
  MTZ(4, 'QB', 'Sala 4', 'Tanque 2'), MTZ(5, 'QX', 'Sala 5', 'Tanque 1'), MTZ(6, 'QX', 'Sala 5', 'Tanque 1'),
  BIT(1, '15/09/2026', 'Desove', 'Sala 3', 'Tanque 3'),
];
/* La Sala 4 dice «Producción» el 19/09 y el libro la propone en cuarentena (QB entró el 12/09). */
const PLANTA_F6C = [...PLANTA_F4, SALA('19/09/2026', 'Sala 4', { Estado: 'Producción' }), ...REPRO];
const abrirCalidad = () => click(root.querySelector('[data-mop-sub="calidad"]'));
const filaDe = (sel, texto) => [...root.querySelectorAll(sel + ' tbody tr')].find((tr) => tr.cells[0].textContent.includes(texto));
const celdaDelDia = (tabla, fila, dia) => {
  const dias = [...root.querySelectorAll(tabla + ' thead th')].map((th) => th.textContent);
  return filaDe(tabla, fila).cells[dias.indexOf(dia)];
};

describe('Maduración · operativo · 🩺 Calidad del dato', () => {
  it('abre con sus cinco bloques, en el orden aprobado', async () => {
    await montar(PLANTA_F6C);
    abrirCalidad();
    const h = [...root.querySelectorAll('.mc-card-h')].map((x) => x.textContent);
    expect(h).toHaveLength(5);
    expect(h[0]).toContain('📋 Las hojas y su calendario');
    expect(h[1]).toContain('📝 Partes esperados frente a registrados');
    expect(h[2]).toContain('🏠 Estado registrado frente al propuesto');
    expect(h[3]).toContain('📒 Avisos del libro');
    expect(h[4]).toContain('🔗 El cruce con 🧬 Microchips');
    expect(errSpy).not.toHaveBeenCalled();
  });

  it('🔑 las hojas cuentan las filas SIN FECHA; el calendario marca los huecos desde que la hoja empezó, y hoy va «en curso»', async () => {
    await montar([...PLANTA_F6C, DES('31/02/2026', 'QA', 1, 1000)]);
    abrirCalidad();
    expect(plano(filaDe('.mop-hojas', 'Desoves').cells[4])).toBe('1');
    // Tanques empezó el 16/09 y no tiene nada el 17 ni el 18: dos huecos. El 15 no lo es, y va vacío, nunca un cero.
    expect(celdaDelDia('.mop-cal-hojas', 'Tanques', '17/09').classList.contains('is-hueco')).toBe(true);
    expect(celdaDelDia('.mop-cal-hojas', 'Tanques', '16/09').classList.contains('is-reg')).toBe(true);
    expect(celdaDelDia('.mop-cal-hojas', 'Tanques', '15/09').className).toBe('');
    expect(celdaDelDia('.mop-cal-hojas', 'Tanques', '15/09').textContent).toBe('');
    expect(plano(filaDe('.mop-cal-hojas', 'Tanques').cells[0])).toContain('2 hueco(s)');
    const hoy = [...root.querySelectorAll('.mop-cal-hojas thead th')].find((th) => th.textContent === '19/09');
    expect(hoy.classList.contains('is-curso')).toBe(true);
  });

  it('🔴 punto 14 · los días que cubre un Insumo con «Fecha hasta» salen con «↔», no como huecos', async () => {
    const ins = (f, hasta) => ({ _SheetOrigin: O, Fecha: f, 'Fecha hasta': hasta, Turno: 'Día', Tipo: 'Otros', Producto: 'X', Unidad: 'kg', Cantidad: 1, Uso: '' });
    await montar([...PLANTA_F6C, ins('15/09/2026', '17/09/2026')]);
    abrirCalidad();
    const c = (d) => celdaDelDia('.mop-cal-hojas', 'Insumos', d);
    expect([c('15/09'), c('16/09'), c('17/09'), c('18/09')].map((x) => [x.textContent, x.className])).toEqual([['1', 'is-reg'], ['↔', 'is-reg'], ['↔', 'is-reg'], ['', 'is-hueco']]);
    expect(c('16/09').getAttribute('title')).toContain('cubierto por un registro de varios días');
    expect(plano(filaDe('.mop-cal-hojas', 'Insumos').cells[0])).toContain('1 hueco(s)');
  });

  it('🔑 los partes: un tanque ocupado sin parte se ve en su día, con la sala sin registro marcada; hoy no se cuenta', async () => {
    await montar(PLANTA_F6C);
    abrirCalidad();
    const s4 = celdaDelDia('.mop-cob-cal', 'Sala 4', '18/09');
    expect(plano(s4)).toBe('0/1');
    expect(s4.classList.contains('is-nada')).toBe(true);
    expect(s4.classList.contains('is-sin-sala')).toBe(true);
    expect(celdaDelDia('.mop-cob-cal', 'Sala 1', '19/09').classList.contains('is-curso')).toBe(true);
    expect(plano(root)).toContain('18/09/2026 · Sala 4 · t1');
  });

  it('una sala cuyo estado registrado difiere del propuesto se MARCA', async () => {
    await montar(PLANTA_F6C);
    abrirCalidad();
    const s4 = filaDe('.mop-estados', 'Sala 4');
    expect(s4.classList.contains('mop-difieren')).toBe(true);
    expect(plano(s4)).toContain('Difieren');
    expect(root.querySelectorAll('.mop-estados tbody tr')).toHaveLength(5);
  });

  /* Revisión en navegador de la tanda 0d (2026-09-25, usuario) · el «Estado por lote» PROPUESTO se calculaba desde el
     punto 3 de 0d (el de «🔄 Proponer estado» de Salas) y no se enseñaba en ninguna parte: va debajo del estado de cada
     lado, el registrado (lo tecleado en la hoja) y el propuesto por el libro. */
  it('🔴 debajo de cada estado va su «Estado por lote»: el registrado y el propuesto por el libro', async () => {
    const PLANTA = [...PLANTA_F4, SALA('19/09/2026', 'Sala 4', { Estado: 'Producción', 'Estado por lote': 'QB: Producción' }), ...REPRO];
    await montar(PLANTA);
    abrirCalidad();
    const s4 = filaDe('.mop-estados', 'Sala 4');
    expect(plano(s4.cells[1]), 'el registrado').toContain('QB: Producción');
    expect(plano(s4.cells[3]), 'el propuesto (QB entró el 12/09: en cuarentena)').toContain('QB: Cuarentena');
    const s1 = filaDe('.mop-estados', 'Sala 1');
    expect(plano(s1.cells[1]), 'sin «Estado por lote» registrado no se inventa nada').not.toMatch(/:/);
  });

  it('🔑 los avisos del libro: todos sus tipos aunque vayan a cero; con el código genético, no aplican', async () => {
    await montar(PLANTA_F6C);
    abrirCalidad();
    expect(root.querySelectorAll('.mop-av-tipos tbody tr')).toHaveLength(Object.keys(TIPOS_AVISO).length);
    marcar('codigo', 'CA');
    expect(plano(root)).toContain('Los avisos del libro no dicen el código genético');
    expect(root.querySelector('.mop-av-tipos')).toBeNull();
  });

  it('🔑 el cruce marca sólo lo que no puede ser: la de QB donde el libro no tiene a QB, y el desove fuera de su tanque (V6)', async () => {
    await montar(PLANTA_F6C);
    abrirCalidad();
    const d = [...root.querySelectorAll('.mop-cruce-disc tbody tr')];
    expect(d).toHaveLength(1);
    expect(plano(d[0])).toContain('QB');
    expect(plano(d[0])).toContain('donde el libro no tiene su lote');
    const ev = [...root.querySelectorAll('.mop-cruce-ev tbody tr')];
    expect(ev).toHaveLength(1);
    expect(plano(ev[0])).toContain('FAKE000001');
    expect(plano(ev[0])).toContain('Sala 3 · 3');
    expect(plano(ev[0])).toContain('Sala 1 · 1');
    const t = plano(root);
    expect(t).toContain('no todas llevan chip');
    expect(t).toContain('QX');
  });

  it('🔑 con la foto en otro día, el cruce usa el libro de HOY y lo DICE', async () => {
    await montar(PLANTA_F6C);
    abrirCalidad();
    cambiar(root.querySelector('[data-mop-fecha]'), '2026-09-10');
    const t = plano(root);
    expect(t).toContain('el cruce usa el libro de hoy');
    // El 10/09 el libro aún no conocía a QB; el de hoy sí: QB está en los dos registros, no «fuera».
    expect(filaDe('.mop-cruce-lotes', 'QB')).toBeTruthy();
  });

  it('sin registro reproductivo, lo DICE', async () => {
    await montar(PLANTA_F4);
    abrirCalidad();
    expect(plano(root)).toContain('no tiene ninguna hembra con chip');
  });

  /* En una prueba APARTE: montar dos veces sobre el mismo root deja puestos los manejadores del primer montaje, y
     el clic pintaría con los datos de aquél. */
  it('lo que viene del Sheet sale ESCAPADO', async () => {
    /* El lote de la MATRIZ se lee en su forma canónica (mayúsculas, sin espacios): el valor malo ya la tiene, o la
       prueba compararía otro texto y no probaría nada. */
    const malo = '<IMG/SRC=X/ONERROR=ALERT(1)>';
    await montar([...PLANTA_F6C, MTZ(9, malo, 'Sala 5', 'Tanque 1')]);
    abrirCalidad();
    expect(root.querySelector('img')).toBeNull();
    expect(root.textContent).toContain(malo);
  });
});

/* ── 🖨 REPORTES (F7.1, 2026-09-22) ─────────────────────────────
   Las CIFRAS del parte las prueban operativo.reportes.test.js y su banco; aquí se exige que llegue a la pantalla,
   que la vista previa sea el documento que se imprime, que el día mueva la foto (decisión del usuario) y que los
   dos botones exporten EXACTAMENTE lo que se está viendo. */
const abrirReportes = () => click(root.querySelector('[data-mop-sub="reportes"]'));
/* El ÚLTIMO aviso: los toasts viven en document.body, que NO se limpia entre pruebas (sólo se quita `root`).
   Mirando el primero se leería el de la prueba anterior y ésta pasaría —o fallaría— por otra cosa. */
const ultimoToast = () => [...document.querySelectorAll('.app-toast')].pop().textContent;

describe('Maduración · operativo · 🖨 Reportes', () => {
  it('la pastilla abre el panel: el día es la FOTO, con sus acciones y la vista previa del documento', async () => {
    await montar(PLANTA);
    abrirReportes();
    expect([...root.querySelectorAll('[data-mop-rep]')].map((b) => b.textContent.trim()))
      .toEqual(['📄 Parte diario', '🗓 Semanal por lote', '🏁 Cierre de lote', '📈 Broodstock']);
    const dia = root.querySelector('.mop-rep-dia [data-mop-fecha]');
    expect([dia.value, dia.getAttribute('max')]).toEqual(['2026-09-19', '2026-09-19']);
    expect(plano(root.querySelector('.mop-rep-dia'))).toContain('es la foto del tablero');
    expect(root.querySelector('[data-mop-rep-pdf]')).toBeTruthy();
    expect(root.querySelector('[data-mop-rep-xlsx]')).toBeTruthy();
    const doc = root.querySelector('.mop-rep-prev').getAttribute('srcdoc');
    expect(doc).toContain('Maduración · Parte diario');
    expect(doc).toContain('sábado, 19/09/2026');
    expect(doc).toContain('@page { size: A4 portrait');
    expect(doc).toContain('día en curso');            // la foto es HOY: el registro del día no está cerrado
    /* 🔑 La vista tiene que pasarle la serie desde la VÍSPERA: la mortalidad del día es la resta de dos cierres.
       Con la serie empezando en el propio día no habría cifra y el parte diría «sin serie» sin que nadie lo note. */
    expect(doc).toContain('Mortalidad del día');
    expect(doc).not.toContain('sin serie');
  });

  it('🔑 el día del parte MUEVE la foto del tablero (decisión del usuario: papel y pantalla, el mismo día)', async () => {
    await montar(PLANTA);
    abrirReportes();
    cambiar(root.querySelector('.mop-rep-dia [data-mop-fecha]'), '2026-09-18');
    expect(root.querySelector('.mop-rep-prev').getAttribute('srcdoc')).toContain('viernes, 18/09/2026');
    click(root.querySelector('[data-mop-sub="estado"]'));
    expect(root.querySelector('.mc-sub').textContent).toContain('18/09/2026');
  });

  it('🔑 lo que se exporta es lo que se VE: con filtro, el parte sale marcado como FILTRADO', async () => {
    await montar(PLANTA);
    marcar('sala', 'Sala 2');
    abrirReportes();
    const doc = root.querySelector('.mop-rep-prev').getAttribute('srcdoc');
    expect(doc).toContain('PARTE FILTRADO — Sala 2');
    expect(plano(root.querySelector('.mop-rep-alcance'))).toContain('PARTE FILTRADO — Sala 2');
    click(root.querySelector('[data-mop-rep-pdf]'));
    const { printFichaDocs } = await import('../supervisor/fichaPdf.js');
    expect(printFichaDocs).toHaveBeenCalledTimes(1);
    const [docs] = printFichaDocs.mock.calls[0];
    expect(docs).toHaveLength(1);
    expect(docs[0].fileName).toBe('Parte_diario_2026-09-19_filtrado');
    expect(docs[0].page).toContain('PARTE FILTRADO — Sala 2');
    expect(docs[0].page).toContain('Generado el');      // el sello se pone al EXPORTAR, no al pintar
  });

  it('el Excel baja una hoja por bloque, con el nombre del parte', async () => {
    await montar(PLANTA);
    abrirReportes();
    const hojas = [];
    window.XLSX = {
      utils: { book_new: () => ({}), aoa_to_sheet: (aoa) => aoa, book_append_sheet: (wb, ws, nombre) => hojas.push(nombre) },
      writeFile: vi.fn(),
    };
    click(root.querySelector('[data-mop-rep-xlsx]'));
    expect(hojas).toEqual(['Resumen', 'Bajas', 'Reproducción', 'Movimientos', 'Tratamientos', 'Registro', 'Avisos']);
    expect(window.XLSX.writeFile.mock.calls[0][1]).toBe('Parte_diario_2026-09-19.xlsx');
    expect(ultimoToast()).toContain('7 hojas');
    delete window.XLSX;
  });

  it('🔑 sin SheetJS no rompe: lo dice y no descarga nada', async () => {
    await montar(PLANTA);
    abrirReportes();
    delete window.XLSX;
    click(root.querySelector('[data-mop-rep-xlsx]'));
    expect(ultimoToast()).toContain('SheetJS');
    expect(errSpy).not.toHaveBeenCalled();
  });

  /* F7.2 · los otros dos reportes desde la misma barra. */
  it('🗓 el semanal enseña UNA PÁGINA POR LOTE y su rango de siete días', async () => {
    await montar(PLANTA);
    abrirReportes();
    click(root.querySelector('[data-mop-rep="semanal"]'));
    const doc = root.querySelector('.mop-rep-prev').getAttribute('srcdoc');
    expect(doc).toContain('Maduración · Semanal por lote');
    expect(doc).toContain('13/09 – 19/09/2026');
    /* 🔑 Y la CURVA empieza el 13, no la víspera de la foto: la vista tiene que armar el semanal con la serie de
       la SEMANA. Mirando sólo la cabecera, una serie de un día pasaba desapercibida (lo cazó la mutación V102). */
    expect(doc).toContain('rp-pie-b">13/09 <b>');
    expect(doc.match(/class="rp-page"/g).length).toBeGreaterThan(1);   // QA, QB, QC y QD están vivos
    expect(doc).toContain('Página 1 de');
    expect(root.querySelector('[data-mop-rep-lote]')).toBeNull();      // el semanal no pide lote
  });

  it('🏁 el cierre pide el LOTE y lo cambia sin tocar el filtro del tablero', async () => {
    await montar(PLANTA);
    abrirReportes();
    click(root.querySelector('[data-mop-rep="cierre"]'));
    const sel = root.querySelector('[data-mop-rep-lote]');
    expect([...sel.options].map((o) => o.value)).toEqual(['QA', 'QB', 'QC', 'QD']);
    expect(root.querySelector('.mop-rep-prev').getAttribute('srcdoc')).toContain('Lote QA');
    cambiar(sel, 'QB');
    expect(root.querySelector('.mop-rep-prev').getAttribute('srcdoc')).toContain('Lote QB');
    expect(marcados('lote')).toEqual([]);                              // el filtro del tablero no se ha movido
  });

  /* 0r·4 (2026-09-28, usuario) · el diario y el semanal ofrecen en SU barra el «Lote → Código genético» del tablero.
     Son los MISMOS filtros —el mismo estado y el mismo manejador—, como el día del parte mueve la foto (F7.1·8): el
     reporte hereda los filtros (F7.1·6) y no puede haber dos que discrepen. */
  it('🔴 el diario y el semanal llevan Lote y Código genético en su barra, y SON los filtros del tablero', async () => {
    await montar(PLANTA);
    abrirReportes();
    const barra = () => root.querySelector('.mop-rep-barra');
    expect(barra().querySelector('[data-mop-multi="rep-lote"]'), 'el desplegable va en SU barra').not.toBeNull();
    expect(opcionesDe('rep-lote')).toEqual(['QA', 'QB', 'QC', 'QD']);
    expect(plano(barra())).toContain('son los filtros del tablero');
    marcar('rep-lote', 'QB');
    expect(opcionesDe('rep-codigo'), 'el código, en cascada: QB sólo lleva CA').toEqual(['CA']);
    marcar('rep-lote', 'QA');
    expect(marcados('lote'), 'el tablero se mueve con él').toEqual(['QA']);
    expect(root.querySelector('.mop-rep-prev').getAttribute('srcdoc')).toContain('PARTE FILTRADO — Lote QA');
    expect(opcionesDe('rep-codigo'), 'el código, en cascada del lote').toEqual(['CA', 'CB']);
    marcar('rep-codigo', 'CB');
    expect(marcados('codigo')).toEqual(['CB']);
    expect(plano(root.querySelector('.mop-rep-alcance'))).toContain('CB');
    click(root.querySelector('[data-mop-rep="semanal"]'));
    expect(marcados('rep-lote'), 'el semanal enseña el mismo filtro').toEqual(['QA']);
    const doc = root.querySelector('.mop-rep-prev').getAttribute('srcdoc');
    expect(doc.match(/class="rp-page"/g), 'el semanal: sólo la página de QA').toHaveLength(1);
    expect(doc).toContain('Lote QA');
  });

  it('🔑 el cierre (con su propio lote) y el Broodstock no los llevan', async () => {
    await montar(PLANTA);
    abrirReportes();
    click(root.querySelector('[data-mop-rep="cierre"]'));
    expect(root.querySelector('.mop-rep-barra [data-mop-multi]')).toBeNull();
    click(root.querySelector('[data-mop-rep="broodstock"]'));
    expect(root.querySelector('.mop-rep-barra [data-mop-multi]')).toBeNull();
    click(root.querySelector('[data-mop-rep="diario"]'));
    expect(root.querySelector('.mop-rep-barra [data-mop-multi]'), 'control: el diario sí los lleva').not.toBeNull();
  });

  it('🔑 el cierre de un lote ABIERTO lo dice, y su curva empieza en el ingreso, no en la víspera de la foto', async () => {
    await montar(PLANTA);
    abrirReportes();
    click(root.querySelector('[data-mop-rep="cierre"]'));
    const doc = root.querySelector('.mop-rep-prev').getAttribute('srcdoc');
    expect(doc).toContain('EN CURSO — el lote sigue abierto');
    expect(doc).toContain('⚖ Cascada del cuadre');
    /* 🔑 El ciclo empieza en el ÚLTIMO ingreso del lote, no en el primero: QA entró el 01/08 en la Sala 1 y el
       11/09 en la Sala 2, y el libro reinicia el reloj del lote con cada ingreso nuevo (mad-libro: al llegar un
       ingreso posterior se rehace `ingreso` y se borra `cerrado`). El cierre usa esa misma definición, que es la
       del período «Ciclo» del tablero: dos definiciones distintas de la vida de un lote es lo que hay que evitar. */
    expect(doc).toContain('11/09/2026 → 19/09/2026');
    /* 🔑 Y la CURVA arranca ahí, no en la víspera de la foto: la serie del cierre tiene que llegar al ingreso.
       La cabecera sale del libro y no lo distinguía (lo cazó la mutación V100). */
    expect(doc).toContain('rp-pie-b">11/09 <b>');
  });

  it('🔑 todas las clases propias que pinta el panel están DEFINIDAS en su CSS', async () => {
    /* La auditoría del 22-09 encontró el selector de lote con `mop-f-sel`, una clase que no existe en ninguna
       hoja: se pintaba sin estilo y ninguna prueba lo veía. Esto vigila la FAMILIA, no ese caso. */
    const { readFileSync } = await import('node:fs');
    /* Las rutas van desde la raíz del repo: vitest corre con ella de cwd, y bajo Vite `import.meta.url` no es file://. */
    const css = readFileSync('src/views/maduracion/operativo.css', 'utf8') + readFileSync('src/views/maduracion/maduracion.css', 'utf8');
    await montar(PLANTA);
    abrirReportes();
    click(root.querySelector('[data-mop-rep="cierre"]'));        // así aparece también el selector de lote
    const usadas = new Set();
    root.querySelectorAll('[class]').forEach((el) => el.classList.forEach((c) => { if (c.startsWith('mop-')) usadas.add(c); }));
    expect(usadas.size).toBeGreaterThan(4);
    expect([...usadas].filter((c) => !new RegExp('\\.' + c + '(?![\\w-])').test(css))).toEqual([]);
    expect(root.querySelector('[data-mop-rep-lote]').className).toBe('mc-select');   // igual que los otros filtros
  });

  /* F7.3 · el Broodstock, que lee el PERÍODO del tablero (los otros tres no). */
  it('📈 el Broodstock: resumen + una página por piscina, y su serie sigue al período del tablero', async () => {
    await montar(PLANTA_F6);
    abrirReportes();
    click(root.querySelector('[data-mop-rep="broodstock"]'));
    const doc = root.querySelector('.mop-rep-prev').getAttribute('srcdoc');
    expect(doc).toContain('Maduración · Broodstock');
    expect(doc).toContain('último corte');
    expect(doc.match(/class="rp-page"/g).length).toBeGreaterThan(1);   // resumen + al menos una piscina
    expect(doc).toContain('📈 Las piscinas en el corte del');
    expect(doc).toContain('⚠ Avisos del Broodstock');
    /* 🔑 Con «Hoy» la serie se estrecha: el reporte sigue al período de arriba, no lleva uno propio. */
    click(root.querySelector('[data-mop-periodo="hoy"]'));
    click(root.querySelector('[data-mop-sub="reportes"]'));
    const corto = root.querySelector('.mop-rep-prev').getAttribute('srcdoc');
    expect(corto).toContain('serie 19/09 – 19/09/2026');
  });

  it('🔑 lo que se descarga es el reporte ELEGIDO, no siempre el diario', async () => {
    await montar(PLANTA);
    abrirReportes();
    click(root.querySelector('[data-mop-rep="cierre"]'));
    const hojas = [];
    window.XLSX = {
      utils: { book_new: () => ({}), aoa_to_sheet: (aoa) => aoa, book_append_sheet: (wb, ws, nombre) => hojas.push(nombre) },
      writeFile: vi.fn(),
    };
    click(root.querySelector('[data-mop-rep-xlsx]'));
    expect(hojas).toEqual(['Resumen', 'Cascada', 'Origen', 'Curva', 'Eventos', 'Reproducción']);
    expect(window.XLSX.writeFile.mock.calls[0][1]).toBe('Cierre_lote_QA_2026-09-19.xlsx');
    expect(ultimoToast()).toContain('cierre de lote');
    delete window.XLSX;
  });
});

/* 0f · 2b (2026-09-25) · 📉 Tendencias y ⏳ Permanencia DENTRO de la tarjeta de Alertas. Las cifras las prueba
   operativo.tendencias.test.js (con su banco); aquí, que llegan a la pantalla, que el total de la tarjeta las cuenta,
   que lo que viene del Sheet sale escapado y que «✓ Sin alertas» sigue saliendo cuando no hay nada. Una planta
   pequeña, con fechas como las del export: TA produce desde su cópula del 20/07 (61 días al 19/09) y, con «7 d», su
   sala produce menos, muere más por tanque y día, y sus huevos por desove caen. */
describe('Maduración · operativo · 0f · 2b · 📉 Tendencias y ⏳ Permanencia en la tarjeta de Alertas', () => {
  const dmy = (iso) => iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4);
  const ingT = (fecha, lote, sala, tanque, machos, hembras, cg, piscina) => ({ _SheetOrigin: O, 'Camaronera origen': 'CX', Fecha: dmy(fecha),
    Lote: lote, 'Código genético': cg, 'Piscina Broodstock': piscina, Sala: sala, Tanque: tanque, Machos: machos, Hembras: hembras });
  const tqT = (fecha, sala, tanque, extra) => ({ _SheetOrigin: O, 'Machos muertos': '', Fecha: dmy(fecha), Sala: sala, Tanque: tanque, ...extra });
  const desT = (fecha, lote, desoves, huevos, n2, n5) => ({ _SheetOrigin: O, Fecha: dmy(fecha), Lote: lote, 'Código genético': 'CA',
    Desoves: desoves, 'Total de huevos': huevos, N2: n2, N5: n5 });
  const PLANTA_T = (lote = 'TA') => [
    ingT('2026-07-16', lote, 'Sala 1', 1, 10, 20, 'CA', 'P1'),
    ingT('2026-07-16', lote, 'Sala 1', 2, 10, 20, 'CA', 'P1'),
    ingT('2026-09-10', 'TC', 'Sala 4', 1, 20, 8, 'CA', 'P3'),
    tqT('2026-07-20', 'Sala 1', 1, { 'Cópulas': 1 }),
    ...['2026-09-10', '2026-09-11', '2026-09-12'].flatMap((f) => [1, 2].map((t) => tqT(f, 'Sala 1', t, { 'Machos muertos': 1, 'Cópulas': 3 }))),
    tqT('2026-09-13', 'Sala 1', 1, { 'Machos muertos': 2, 'Cópulas': 3 }),
    tqT('2026-09-14', 'Sala 1', 1, { 'Machos muertos': 2, 'Cópulas': 3 }),
    tqT('2026-09-13', 'Sala 1', 2, { 'Machos muertos': 2, 'Cópulas': 3 }),
    ...['2026-09-07', '2026-09-09', '2026-09-11'].map((f) => desT(f, lote, 2, 200000, 160000, 300000)),
    desT('2026-09-14', lote, 2, 140000, 126000, 200000),
    desT('2026-09-17', lote, 2, 140000, 126000, ''),
  ];
  const tarjeta = () => root.querySelector('.mop-alertas');
  const cabecera = () => tarjeta().querySelector('.mc-h-note').textContent;

  it('con «7 d»: los dos bloques, sus líneas, y el total de la tarjeta los cuenta', async () => {
    await montar(PLANTA_T());
    click(root.querySelector('[data-mop-periodo="7d"]'));
    const t = tarjeta();
    const tend = [...t.querySelectorAll('.mop-tendencias li')].map((li) => li.textContent);
    expect(t.textContent).toContain('📉 Tendencias');
    expect(t.textContent).toContain('7 d frente a los 7 días anteriores (06/09 – 12/09)');
    expect(tend).toEqual([
      '🦐 N5 por desove: 150.000 → 100.000 (−33 %) · bajan TA (−33 %).',
      '🥚 Sala 1 produce menos: 6 → 4 desoves (−33 %).',
      '💀 Más mortalidad en Sala 1: 1 → 2 bajas por tanque y día (+100 %).',
      '🧬 TA: huevos por desove 100.000 → 70.000 (−30 %).',
    ]);
    const perm = [...t.querySelectorAll('.mop-permanencia li')].map((li) => li.textContent);
    expect(perm).toEqual(['⏳ TA lleva 61 días en producción en Sala 1 · piscina P1 · código CA.']);
    expect(t.textContent).toContain('más de 60 días en producción');
    expect(cabecera()).toBe('7 d · 5');
    expect(t.querySelector('.mop-ok')).toBeNull();
    expect(t.querySelector('.mc-note').textContent).toContain('con un cambio del 20 % o más y al menos 3 registros');
    expect(t.querySelector('.mc-note').getAttribute('title')).toContain('Usuario: decisión del 2026-09-25');
    expect(errSpy).not.toHaveBeenCalled();
  });

  it('si el N5 del conjunto NO baja pero el de un lote sí, la línea dice ese lote con sus cifras', async () => {
    /* TF (sin ingreso) sube de 100 000 a 300 000 por desove: el conjunto pasa de 133.333 a 200.000 (+50 %). */
    const TF = [...['2026-09-06', '2026-09-08', '2026-09-10'].map((f) => desT(f, 'TF', 1, 100000, 80000, 100000)),
      ...['2026-09-15', '2026-09-16'].map((f) => desT(f, 'TF', 1, 100000, 80000, 300000))];
    await montar([...PLANTA_T(), ...TF]);
    click(root.querySelector('[data-mop-periodo="7d"]'));
    const n5 = [...tarjeta().querySelectorAll('.mop-tendencias li')].find((li) => li.textContent.includes('N5'));
    expect(n5.textContent).toBe('🦐 N5 por desove: baja en TA 150.000 → 100.000 (−33 %).');
  });

  it('con «30 d» el anterior no tiene datos: no hay Tendencias, pero la Permanencia sigue; la nota dice con qué compara', async () => {
    await montar(PLANTA_T());
    const t = tarjeta();
    expect(t.querySelector('.mop-tendencias')).toBeNull();
    expect(t.querySelectorAll('.mop-permanencia li')).toHaveLength(1);
    expect(cabecera()).toBe('30 d · 1');
    expect(t.querySelector('.mc-note').textContent).toContain('frente a los 30 días anteriores (22/07 – 20/08)');
  });

  /* Tarea 6 · ronda 5 (2026-10-23, usuario; pauta 14) · lo que 📉 Tendencias no separa se DICE bajo la nota, sólo con los
     filtros puestos (y con período anterior, como la nota «Tendencias: frente a…»: lo hay siempre que el período tiene
     fechas). Tres pruebas cortas: montar el tablero roza el tope de tiempo. */
  it('🔴 pauta 14 · con un lote, la tarjeta dice que la mortalidad de la sala no lo separa', async () => {
    await montar(PLANTA_T());
    click(root.querySelector('[data-mop-periodo="7d"]'));
    marcar('lote', 'TA');
    const t = plano(tarjeta());
    expect(t).toContain('⚠ En 📉 Tendencias, la mortalidad de cada sala no puede separarse por lote: son las bajas de todos sus tanques (o de los elegidos). Una fila de Tanques dice su sala y su tanque, pero no de qué lote era cada animal.');
    expect(t, 'los desoves sí son del lote').not.toContain('los desoves y las cópulas');
    expect(t).not.toContain('las cópulas no se comparan');
  });
  it('🔴 pauta 14 · con una sala, los desoves y las cópulas; con un código, también las cópulas', async () => {
    await montar(PLANTA_T());
    click(root.querySelector('[data-mop-periodo="7d"]'));
    marcar('sala', 'Sala 1');
    expect(plano(tarjeta())).toContain('⚠ En 📉 Tendencias, los desoves y las cópulas no pueden separarse por sala: ese filtro sólo elige los lotes, y de ellos cuentan enteros.');
    expect(plano(tarjeta()), 'la sala sí la aplica la mortalidad').not.toContain('la mortalidad de cada sala no puede');
    marcar('sala', []);
    marcar('codigo', 'CA');
    expect(plano(tarjeta())).toContain('⚠ En 📉 Tendencias, las cópulas no se comparan con el código genético');
  });
  it('🔴 pauta 14 · sin filtro no dice nada, aunque haya tendencias; con sólo el sexo, sin el motivo del lote', async () => {
    await montar(PLANTA_T());
    click(root.querySelector('[data-mop-periodo="7d"]'));
    expect(tarjeta().querySelector('.mop-tendencias')).not.toBeNull();
    expect(plano(tarjeta())).not.toContain('En 📉 Tendencias');
    cambiar(filtro('sexo'), 'hembras');
    expect(plano(tarjeta())).toContain('la mortalidad de cada sala no puede separarse por sexo: son las bajas de todos sus tanques (o de los elegidos).');
    expect(plano(tarjeta()), 'el sexo sí está en el parte').not.toContain('no de qué lote era cada animal');
  });

  it('con un lote sin nada que avisar (TC, en cuarentena), «✓ Sin alertas en el período»', async () => {
    await montar(PLANTA_T());
    click(root.querySelector('[data-mop-periodo="7d"]'));
    marcar('lote', 'TC');
    const t = tarjeta();
    expect(t.querySelector('.mop-tendencias')).toBeNull();
    expect(t.querySelector('.mop-permanencia')).toBeNull();
    expect(t.querySelector('.mop-ok').textContent).toBe('✓ Sin alertas en el período.');
    expect(cabecera()).toBe('7 d · 0');
  });

  it('lo que viene del Sheet sale ESCAPADO: un lote con marcado es texto, no HTML', async () => {
    await montar(PLANTA_T('<img src=x onerror=alert(1)>'));
    click(root.querySelector('[data-mop-periodo="7d"]'));
    const t = tarjeta();
    expect(t.querySelector('img')).toBeNull();
    expect(t.querySelector('.mop-permanencia li').textContent).toContain('<img src=x onerror=alert(1)> lleva 61 días');
    expect(t.querySelector('.mop-tendencias').textContent).toContain('<img src=x onerror=alert(1)>: huevos por desove');
  });
});

/* 0f · 3 (2026-09-25) · el mapa de planta: once colores en tres grupos y el LIENZO del tanque pulsado. Las cifras las
   prueba operativo.mapa.test.js (con su banco); aquí, que llegan a la pantalla, que el lienzo se abre y se cierra SIN
   repintar, que «🛢 Abrir en Tanques» lleva a la ficha y que lo del Sheet sale escapado. La misma planta pequeña que
   la prueba pura, con fechas como las del export. */
describe('Maduración · operativo · 0f · 3 · el mapa de planta: colores y lienzo', () => {
  const dmy = (iso) => iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4);
  const ingM = (fecha, lote, sala, tanque, machos, hembras, cg) => ({ _SheetOrigin: O, 'Camaronera origen': 'CX', Fecha: dmy(fecha),
    Lote: lote, 'Código genético': cg, 'Piscina Broodstock': 'P1', Sala: sala, Tanque: tanque, Machos: machos, Hembras: hembras });
  const tqM = (fecha, sala, tanque, extra) => ({ _SheetOrigin: O, 'Machos muertos': '', Fecha: dmy(fecha), Sala: sala, Tanque: tanque, ...extra });
  const PLANTA_M = (lote = 'MA') => [
    ingM('2026-07-01', lote, 'Sala 1', 1, 10, 20, 'CA'),
    ingM('2026-08-20', 'MB', 'Sala 1', 2, 10, 10, 'CB'),
    ingM('2026-09-12', 'MD', 'Sala 4', 2, 4, 4, 'CA'),
    ingM('2026-07-01', 'ME', 'Sala 4', 2, 2, 2, 'CB'),
    ...['2026-09-13', '2026-09-14', '2026-09-15', '2026-09-16', '2026-09-17', '2026-09-18'].map((f) => tqM(f, 'Sala 1', 1, { 'Machos muertos': 1, 'Cópulas': 4 })),
    tqM('2026-09-14', 'Sala 1', 2, { 'Machos muertos': 2, 'Cópulas': 3 }),
    tqM('2026-09-15', 'Sala 1', 2, { 'Machos muertos': 2, 'Cópulas': 3 }),
    tqM('2026-09-19', 'Sala 4', 2, {}),
  ];
  const lienzo = () => root.querySelector('.mop-tq-info .mop-lienzo');
  const texto = (el) => el.textContent.replace(/\s+/g, ' ');

  it('once colores en tres grupos; los nuevos pintan el tanque, su globo y su leyenda', async () => {
    await montar(PLANTA_M());
    expect([...root.querySelectorAll('.mop-colores-g')].map((g) => g.querySelector('.mop-nota').textContent)).toEqual(['Del lote', 'Del tanque', 'De los partes']);
    expect(root.querySelectorAll('[data-mop-color]')).toHaveLength(11);
    click(root.querySelector('[data-mop-color="lote"]'));
    expect(tq('Sala 1', 1).classList.contains('is-cat')).toBe(true);
    expect(tq('Sala 1', 1).getAttribute('style')).toMatch(/^--mop-c:#/);
    expect(tq('Sala 4', 2).classList.contains('is-varios')).toBe(true);
    expect(texto(root.querySelector('.mop-mapa-card .mc-legend'))).toContain('Varios lotes 1');
    click(root.querySelector('[data-mop-color="mortalidad"]'));
    expect(tq('Sala 1', 2).getAttribute('style')).toBe('--mop-i:100%');
    expect(tq('Sala 1', 2).getAttribute('title')).toContain('· 2 bajas por día de parte');
    click(root.querySelector('[data-mop-color="parte"]'));
    expect(tq('Sala 4', 2).classList.contains('is-p-hoy')).toBe(true);
    expect(tq('Sala 1', 2).classList.contains('is-p-semana')).toBe(true);
    click(root.querySelector('[data-mop-color="dias"]'));
    expect(tq('Sala 1', 1).classList.contains('is-pr60')).toBe(true);
    expect(root.querySelector('[data-mop-color="dias"]').getAttribute('aria-pressed')).toBe('true');
    expect(errSpy).not.toHaveBeenCalled();
  });

  it('pulsar un tanque abre su LIENZO bajo el mapa sin repintar; ✕ lo cierra', async () => {
    await montar(PLANTA_M());
    const b = tq('Sala 1', 1);
    click(b);
    expect(b.isConnected).toBe(true);
    const l = lienzo();
    expect(texto(l)).toContain('Sala 1 · tanque 1');
    expect(texto(l)).toContain('MA · CA · Producción 65 d');
    expect(texto(l)).toContain('H:M 5');
    expect(texto(l)).toContain('6 bajas · 0 descartes · 24 cópulas (20 %) · 6 día(s) con parte · último parte 18/09/2026');
    expect(l.querySelector('svg.mop-curva polyline')).not.toBeNull();
    expect(l.querySelector('[data-mop-filtrar-tq="Sala 1|1"]')).not.toBeNull();
    expect(l.querySelector('[data-mop-abrir-tq="Sala 1|1"]')).not.toBeNull();
    click(l.querySelector('[data-mop-tq-cerrar]'));
    expect(lienzo()).toBeNull();
    expect(root.querySelector('.mop-tq.is-sel')).toBeNull();
    expect(root.querySelector('.mop-tq-info').textContent).toContain('Pulsa un tanque');
    expect(b.isConnected).toBe(true);
  });

  it('«🛢 Abrir en Tanques» lleva a la ficha completa de ese tanque', async () => {
    await montar(PLANTA_M());
    click(tq('Sala 1', 2));
    click(lienzo().querySelector('[data-mop-abrir-tq]'));
    expect(root.querySelector('[data-mop-sub="tanques"]').classList.contains('is-on')).toBe(true);
    expect(texto(root.querySelector('.mop-ficha .mc-card-h'))).toContain('🛢 Sala 1 · Tanque 2');
  });

  it('un tanque vacío: el lienzo lo dice y no ofrece abrirlo', async () => {
    await montar(PLANTA_M());
    click(tq('Sala 1', 3));
    expect(texto(lienzo())).toContain('Vacío al cierre del 19/09/2026');
    expect(lienzo().querySelector('[data-mop-abrir-tq]')).toBeNull();
    expect(lienzo().querySelector('svg')).toBeNull();
  });

  it('lo que viene del Sheet sale ESCAPADO en el lienzo, el globo y la leyenda', async () => {
    await montar(PLANTA_M('<img src=x onerror=alert(1)>'));
    click(root.querySelector('[data-mop-color="lote"]'));
    click(tq('Sala 1', 1));
    const card = root.querySelector('.mop-mapa-card');
    expect(card.querySelector('img')).toBeNull();
    expect(texto(lienzo())).toContain('<img src=x onerror=alert(1)> · CA');
    expect(texto(card.querySelector('.mc-legend'))).toContain('<img src=x onerror=alert(1)> 1');
  });

  it('los datos IMPOSIBLES de los partes se DICEN (decisión del usuario, 2026-09-25): más cópulas que hembras y cópulas sin hembras', async () => {
    // MB (10 ♀) suma 40 cópulas más el 16/09 → 46 ÷ 30 hembras-día > 100 %; el tanque 3 de la Sala 1 está VACÍO y tiene un parte con 2.
    await montar([...PLANTA_M(), tqM('2026-09-16', 'Sala 1', 2, { 'Cópulas': 40 }), tqM('2026-09-17', 'Sala 1', 3, { 'Cópulas': 2 })]);
    click(root.querySelector('[data-mop-color="copulas"]'));
    expect(tq('Sala 1', 2).classList.contains('is-imposible')).toBe(true);
    expect(tq('Sala 1', 2).getAttribute('title')).toContain('⚠ más cópulas que hembras');
    expect(texto(root.querySelector('.mop-mapa-card .mc-legend'))).toContain('Más cópulas que hembras 1');
    click(tq('Sala 1', 2));
    expect(texto(lienzo())).toMatch(/46 cópulas \([\d,]+ % ⚠ más cópulas que hembras\)/);
    click(tq('Sala 1', 3));
    expect(texto(lienzo())).toContain('Vacío al cierre');
    expect(texto(lienzo())).toContain('· ⚠ 2 cópulas en días sin hembras en el libro');
    expect(errSpy).not.toHaveBeenCalled();
  });

  it('🔑 CONTRASTE (decisión del usuario, 2026-09-25): en tema claro ningún tanque lleva el número BLANCO salvo la paleta oscura, y las escalas van TOPADAS', async () => {
    /* Medido en Chrome: con el número blanco, 20 de los 26 tanques ocupados de «Estado» quedaban bajo 3:1. La regla vive
       en operativo.css (`--mop-num` y los topes); esto vigila que nadie la deshaga al añadir un color. El contraste real
       lo mide la revisión en Chrome (`validar-p3.mjs`). */
    const { readFileSync } = await import('node:fs');
    const css = readFileSync('src/views/maduracion/operativo.css', 'utf8');
    const reglas = [...css.matchAll(/([^{}]*\.mop-tq[^{}]*)\{([^}]*)\}/g)].map((m) => ({ sel: m[1].trim().split('\n').pop().trim(), dec: m[2] }));
    expect(reglas.length).toBeGreaterThan(20);   // miró de verdad
    const blancas = reglas.filter((r) => /color:\s*#fff\b/.test(r.dec) && !/data-theme="dark"/.test(r.sel)).map((r) => r.sel);
    expect(blancas).toEqual(['.mop-tq.is-cat.is-tx-cla']);
    const escalas = reglas.filter((r) => /var\(--mop-i\b/.test(r.dec) && /color:\s*var\(--mop-num\)/.test(r.dec));
    expect(escalas.length).toBeGreaterThanOrEqual(5);
    for (const r of escalas) expect(/min\(var\(--mop-i[^)]*\), var\(--mop-tope-|var\(--c-bueno\)/.test(r.dec), r.sel).toBe(true);
    expect(css).toMatch(/\.mop-mapa-card \{ --mop-num: var\(--c-text\);/);
    expect(css).toMatch(/\[data-theme="dark"\] \.mop-mapa-card \{ --mop-num: #fff;/);
  });
});

/* 0f · 5 (2026-09-25, usuario) · cada tarjeta de KPI se pulsa y su gráfico se abre DEBAJO de las tarjetas (Salas, como
   tabla). Las cifras de cada gráfico las ata operativo.kpis.test.js a las de su tarjeta; aquí, que lleguen a la pantalla:
   el lienzo correcto, su último punto igual a la tarjeta que se ve, y que se cierre, se abra con el teclado y siga
   abierto al cambiar un filtro. */
describe('Maduración · operativo · 0f · 5 · el gráfico de cada KPI', () => {
  const tarjeta = (clave) => root.querySelector(`[data-mop-kpi="${clave}"]`);
  const panel = () => root.querySelector('.mop-kpi-lienzo');
  const ultimoGrafico = () => { const l = makeChart.mock.calls.filter(([id]) => id === 'mopKpiCurva'); return l.length ? l[l.length - 1][1] : null; };
  const numero = (s) => Number(String(s).replace(/[^0-9]/g, ''));

  it('🔴 las tarjetas se pulsan, en su orden; ninguna abierta al llegar', async () => {
    await montar(PLANTA);
    expect([...root.querySelectorAll('.mc-kpis [data-mop-kpi]')].map((x) => x.dataset.mopKpi))
      .toEqual(['vivos', 'lotes', 'salas', 'ocupacion', 'mortalidad', 'reproduccion', 'copula', 'biomasa']);   // 2026-10-27 · + copula
    expect(tarjeta('vivos').getAttribute('role')).toBe('button');
    expect(tarjeta('vivos').getAttribute('aria-pressed')).toBe('false');
    expect(panel()).toBeNull();
  });

  it('🔴 Vivos: su curva debajo de las tarjetas, y el total del último día ES la cifra de la tarjeta; volver a pulsar la cierra', async () => {
    await montar(PLANTA);
    click(tarjeta('vivos'));
    expect(tarjeta('vivos').classList.contains('is-on')).toBe(true);
    expect(tarjeta('vivos').getAttribute('aria-pressed')).toBe('true');
    expect(root.querySelector('.mc-kpis').nextElementSibling, 'justo debajo de las tarjetas').toBe(panel());
    expect(panel().querySelector('#mopKpiCurva')).not.toBeNull();
    const cfg = ultimoGrafico();
    expect(cfg.data.datasets.map((d) => d.label)).toEqual(['♀ Hembras', '♂ Machos', 'Total']);
    expect(cfg.data.labels.at(-1)).toBe('19/09');
    expect(cfg.data.datasets[2].data.at(-1)).toBe(numero(kpi('Vivos')));
    click(tarjeta('vivos'));
    expect(panel()).toBeNull();
  });

  /* 2026-10-27 (usuario, ronda 8 · tarea 4) · la tasa de cópula: su tarjeta, su gráfico (tasa del día con puntos y
     acumulada) y sus notas; la acumulada del último día ES la cifra de la tarjeta (las cuentas, en operativo.copula.test.js). */
  it('🔴 Cópula: la tarjeta da la tasa y su gráfico la del día y la acumulada, que termina en la cifra de la tarjeta', async () => {
    await montar([...PLANTA, TQ('19/09/2026', 'Sala 1', 1, { 'Cópulas': '3' }), TQ('18/09/2026', 'Sala 1', 1, { 'Cópulas': '1' })]);
    const v = kpi('Cópula');
    expect(v).toMatch(/^\d+,\d{2} %$/);
    click(tarjeta('copula'));
    expect(panel().querySelector('#mopKpiCurva')).not.toBeNull();
    expect(panel().textContent).toContain('Tasa de cópula');
    expect(panel().textContent).toContain('la regla del ⚖️ Saldo y de 🌊 Mareas');
    const cfg = ultimoGrafico();
    expect(cfg.data.datasets.map((d) => d.label)).toEqual(['Tasa del día (%)', 'Acumulada del período (%)']);
    expect([cfg.data.datasets[0].pointRadius, cfg.data.datasets[1].pointRadius]).toEqual([2.5, 0]);
    expect(cfg.data.labels.at(-1)).toBe('19/09');
    expect(cfg.data.datasets[1].data.at(-1).toFixed(2).replace('.', ',') + ' %').toBe(v);
  });

  it('Cópula, sin ninguna cópula anotada: «—» y el gráfico dice que no hay', async () => {
    await montar(PLANTA);
    expect(kpi('Cópula')).toBe('—');
    click(tarjeta('copula'));
    expect(panel().querySelector('canvas')).toBeNull();
    expect(panel().textContent).toMatch(/huecos del registro|Sin partes de Tanques/);
  });

  it('🔴 Lotes: las barras del último día suman los lotes de la tarjeta; se abre OTRA tarjeta y cambia el gráfico', async () => {
    await montar(PLANTA);
    click(tarjeta('vivos'));
    click(tarjeta('lotes'));
    expect(tarjeta('vivos').classList.contains('is-on')).toBe(false);
    const cfg = ultimoGrafico();
    expect(cfg.data.datasets.map((d) => d.label)).toEqual(['Cuarentena', 'Producción', 'Mixto', 'Sin estado']);
    expect(cfg.options.scales.y.stacked).toBe(true);
    expect(cfg.data.datasets.reduce((a, d) => a + d.data.at(-1), 0)).toBe(numero(kpi('Lotes')));
  });

  it('🔴 Salas: una TABLA registrado/propuesto, sin lienzo', async () => {
    await montar(PLANTA);
    click(tarjeta('salas'));
    expect(panel().querySelector('canvas')).toBeNull();
    const fila = [...panel().querySelectorAll('tbody tr')].find((tr) => tr.cells[0].textContent === 'Sala 2');
    expect(fila.cells[1].textContent).toBe('Mixto');
    expect(panel().querySelector('[data-situacion="sin-registro"]'), 'la Sala 3 no tiene registro').not.toBeNull();
  });

  it('🔑 el estado registrado viene del Sheet: sale ESCAPADO', async () => {
    await montar([...PLANTA, SALA('19/09/2026', 'Sala 3', { Estado: '<img src=x onerror=alert(1)>' })]);
    click(tarjeta('salas'));
    expect(panel().querySelector('img')).toBeNull();
    expect(panel().textContent).toContain('<img src=x');
  });

  it('🔴 sigue abierto al cambiar un filtro, y lo dice: con sala, la mortalidad son muertes REGISTRADAS; con código, los vivos no aplican', async () => {
    await montar(PLANTA);
    click(tarjeta('mortalidad'));
    expect(ultimoGrafico().data.datasets[0].label).toBe('Tasa del día (%)');
    marcar('sala', 'Sala 1');
    expect(tarjeta('mortalidad').classList.contains('is-on')).toBe(true);
    expect(ultimoGrafico().data.datasets[0].label).toBe('Muertes del día (registradas)');
    expect(panel().textContent).toContain('REGISTRADAS en la hoja Tanques');
    marcar('sala', []);
    click(tarjeta('vivos'));
    marcar('codigo', 'CA');
    expect(panel().querySelector('canvas')).toBeNull();
    expect(panel().textContent).toContain('no guarda los vivos día a día');
  });

  it('con el teclado también se abre (Intro), y ✕ lo cierra', async () => {
    await montar(PLANTA);
    tarjeta('reproduccion').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(ultimoGrafico().data.datasets.map((d) => d.label)).toEqual(['Desoves', 'N5']);
    expect(ultimoGrafico().data.datasets.map((d) => d.yAxisID), 'N5 en su propio eje: son cientos de miles donde los desoves son unidades').toEqual(['y', 'y2']);
    expect(ultimoGrafico().data.datasets[1].tension, 'cifras de cada día: línea recta, sin inventar valores entre días').toBe(0);
    click(root.querySelector('[data-mop-kpi-cerrar]'));
    expect(panel()).toBeNull();
    expect(tarjeta('reproduccion').classList.contains('is-on')).toBe(false);
  });

  /* Punto 3 de la tanda del 13-10 (usuario, 2026-10-14) · bajo la curva de Vivos y la de Mortalidad, su fila de cifras.
     Las cuentas las ata operativo.kpis.test.js a las tarjetas; aquí, que lleguen: debajo del lienzo, «Actual» = la tarjeta,
     la diferencia con su signo, el sexo que el filtro deja fuera como «—» y los muertos que suman. */
  const fila = (clave) => panel().querySelector(`.mop-kpi-resumen tr[data-fila="${clave}"]`);
  const cifras = (tr) => [...tr.cells].slice(1).map((c) => c.textContent.trim());
  it('🔴 punto 3 · Vivos: inicio, actual (= la tarjeta) y diferencia, debajo de la curva', async () => {
    await montar(PLANTA);
    click(tarjeta('vivos'));
    expect(panel().querySelector('.mc-chart').nextElementSibling.classList.contains('mop-kpi-resumen'), 'justo debajo del gráfico').toBe(true);
    expect([...panel().querySelectorAll('.mop-kpi-resumen thead th')].map((th) => th.textContent)).toEqual(['', '♀ Hembras', '♂ Machos', 'Total']);
    expect(fila('actual').cells[0].textContent).toBe('Actual · 19/09');
    expect(numero(cifras(fila('actual'))[2])).toBe(numero(kpi('Vivos')));
    const [ini, act, dif] = ['inicio', 'actual', 'diferencia'].map((k) => cifras(fila(k)));
    const conSigno = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toLocaleString('es-EC');
    for (let i = 0; i < 3; i++) expect(dif[i], 'diferencia ' + i).toBe(conSigno(numero(act[i]) - numero(ini[i])));
    expect(dif.some((d) => /^[+−]/.test(d)), 'control: en el período hay alguna diferencia').toBe(true);
    cambiar(filtro('sexo'), 'hembras');
    expect(cifras(fila('actual'))[1], 'los machos no están en el filtro: «—», no 0').toBe('—');
    expect(cifras(fila('actual'))[0]).toBe(cifras(fila('actual'))[2]);
  });

  it('🔴 punto 3 · Mortalidad: los muertos ♀/♂ del período, con y sin sala; los demás gráficos, sin fila', async () => {
    /* Pauta 1.5 (2026-10-19, usuario): PLANTA no tiene muertes en el período y esta fila comprobaba 0 + 0 = 0. QB está SOLO
       en el tanque 1 de la Sala 4: su parte del 18/09 (♀ 3, ♂ 2: distintos, para ver si se cruzan) va entero a su lote. */
    await montar([...PLANTA, TQ('18/09/2026', 'Sala 4', 1, { Hora: '06:30', Parte: 1, 'Machos muertos': 2, 'Hembras muertas': 3 })]);
    click(tarjeta('mortalidad'));
    const suman = () => { const [h, m, t] = cifras(fila('muertos')).map(numero); expect(h + m).toBe(t); return t; };
    expect(fila('muertos').cells[0].textContent).toMatch(/^Muertos · \d\d\/\d\d–19\/09$/);
    expect(ultimoGrafico().data.datasets[0].label, 'sin sala: la TASA del Saldo').toBe('Tasa del día (%)');
    expect(cifras(fila('muertos')).map(numero), 'sin sala, los del libro: ♀ 3 y ♂ 2').toEqual([3, 2, 5]);
    suman();
    marcar('sala', 'Sala 4');
    expect(panel().textContent).toContain('REGISTRADAS en la hoja Tanques');
    expect(cifras(fila('muertos')).map(numero), 'con sala, los partes').toEqual([3, 2, 5]);
    expect(suman()).toBe(ultimoGrafico().data.datasets[1].data.at(-1));
    marcar('sala', 'Sala 1');
    expect(cifras(fila('muertos')).map(numero), 'control: las muertes son de la Sala 4').toEqual([0, 0, 0]);
    click(tarjeta('lotes'));
    expect(panel().querySelector('.mop-kpi-resumen')).toBeNull();
  });

  /* D2 (auditoría del 1.1, 2026-10-18, usuario: opción b) · el filtro de sexo no llega a la mortalidad (tarjeta, gráfico y
     fila cuentan los dos): con Sexo elegido el panel lo DICE y las cifras no cambian; sin Sexo, no hay nota; Vivos, tampoco. */
  it('D2 · Mortalidad con Sexo: la nota de que no se separa por sexo, con las mismas cifras', async () => {
    await montar([...PLANTA, TQ('18/09/2026', 'Sala 1', 1, { Hora: '06:30', Parte: 1, 'Machos muertos': 2, 'Hembras muertas': 3 })]);
    click(tarjeta('mortalidad'));
    marcar('sala', 'Sala 1');   // con sala, los partes: ese día, ♀ 3 y ♂ 2
    const NOTA = 'La mortalidad no se separa por sexo';
    expect(panel().textContent).not.toContain(NOTA);
    const antes = cifras(fila('muertos'));
    expect(antes.map(numero), 'control: hay muertos de los dos sexos').toEqual([3, 2, 5]);
    cambiar(filtro('sexo'), 'hembras');
    expect(panel().textContent).toContain(NOTA);
    expect(cifras(fila('muertos'))).toEqual(antes);
    click(tarjeta('vivos'));
    expect(panel().textContent).not.toContain(NOTA);
  });

  /* A26 (2026-11-06, usuario: «Aplicar los que se puedan») · la mortalidad no se aplica al ESTADO (la tasa es por lote): la
     tarjeta y su gráfico lo DICEN, con las mismas cifras. Las notas de un desove («un desove no lo registra») no salen aquí. */
  it('A26 · Mortalidad con Estado: la tarjeta y el gráfico dicen «sin filtro de estado», y las cifras no cambian', async () => {
    await montar(PLANTA);
    click(tarjeta('mortalidad'));
    const valor = () => tarjeta('mortalidad').querySelector('.mc-kpi-v').textContent;
    const sub = () => tarjeta('mortalidad').querySelector('.mc-kpi-sub').textContent;
    const antes = valor();
    expect(sub()).not.toContain('sin filtro de');
    cambiar(filtro('estado'), 'Producción');
    expect(sub()).toContain('sin filtro de estado');
    expect(valor()).toBe(antes);
    expect(panel().textContent).toContain('La mortalidad no se separa por estado: ese filtro no se aplica.');
    expect(panel().textContent).not.toContain('un desove no lo registra');
  });

  /* Pauta 3.1 (2026-10-19, usuario: «decirlo») · 🥚 Reproducción no aplica el Estado ni el Sexo (un desove no lleva estado
     y es siempre de hembras): la tarjeta lo dice en su rótulo y su gráfico con una nota por filtro; las cifras no cambian. */
  it('3.1 · Reproducción con Estado y Sexo: la tarjeta y su gráfico lo DICEN, con las mismas cifras', async () => {
    await montar(PLANTA);
    click(tarjeta('reproduccion'));
    const NE = 'el filtro de estado no se aplica';
    const NS = 'el filtro de sexo no se aplica';
    const valor = () => tarjeta('reproduccion').querySelector('.mc-kpi-v').textContent;
    const sub = () => tarjeta('reproduccion').querySelector('.mc-kpi-sub').textContent;
    const antes = valor();
    expect(sub()).not.toContain('sin filtro de');
    expect(panel().textContent).not.toContain(NE);
    expect(panel().textContent).not.toContain(NS);
    cambiar(filtro('estado'), 'Cuarentena');
    expect(sub()).toContain('sin filtro de estado');
    expect(panel().textContent).toContain(NE);
    expect(panel().textContent).not.toContain(NS);
    cambiar(filtro('sexo'), 'machos');
    expect(sub()).toContain('sin filtro de estado, sexo');
    expect(panel().textContent).toContain(NS);
    expect(valor()).toBe(antes);
  });

  it('🔑 sus clases están DEFINIDAS en el CSS', async () => {
    const { readFileSync } = await import('node:fs');
    const css = readFileSync('src/views/maduracion/operativo.css', 'utf8');
    for (const sel of ['.mc-kpi.is-clic', '.mc-kpi.is-on', '.mop-kpi-lienzo', '.mop-kpi-resumen']) expect(css.includes(sel + ' '), sel).toBe(true);
  });
});

/* 0f · 8 (2026-09-26, usuario) · lo que el laboratorio mide de Maduración. Las CUENTAS las vigila
   operativo.laboratorio.test.js; aquí, que lleguen: los tres bloques, Biomol cargado al abrirlo, los filtros del tablero
   al entrar, el enlace y el escapado. 2 (2026-09-29, usuario) · eran dos ventanas; son dos sub-vistas más, sin la barra
   de filtros del tablero (traen la suya). */
describe('Maduración · operativo · 0f · 8 · 🦠 / 🧬 lo del laboratorio', () => {
  const MIC = (fecha, formato, extra = {}) => ({ _SheetOrigin: 'Microbiología', 'Fecha muestreo': fecha, Departamento: 'Maduración', Formato: formato, ...extra });
  const LAB = [
    MIC('15/09/2026', 'Maduración · Principal', { 'Tipo de muestra': 'Hepatopáncreas', 'Módulo/Sala': 'Sala 1', 'TQ/N°': '1', Sexo: 'Hembras', 'V.Totales UFC': '20000' }),
    MIC('16/09/2026', 'Maduración · Principal', { 'Tipo de muestra': 'Hepatopáncreas', 'Módulo/Sala': 'Sala 2', 'TQ/N°': '16', Sexo: 'Machos', 'V.Totales UFC': '500' }),
    MIC('14/09/2026', 'Maduración · Principal', { 'Tipo de muestra': 'Hepatopáncreas', 'TQ/N°': 'Piscina 556', Sexo: 'Hembras', 'V.Totales UFC': '500' }),
    MIC('16/09/2026', 'Maduración · Despacho', { 'Tipo de muestra': 'Huevo antes desinfección', 'V.Totales UFC': '600' }),
    MIC('17/09/2026', 'Maduración · RAS', { Componente: '<img src=x onerror=alert(1)>', 'V.Totales Nivel': 'Elevado' }),
    { _SheetOrigin: 'Calidad de Agua', 'Fecha muestreo': '17/09/2026', Departamento: 'Maduración', Formato: 'Maduración · RAS', Componente: 'Colector', pH: '9' },
    { _SheetOrigin: 'Biomol', Fecha: '15/09/2026', Lugar: 'Sala 1', Tanque: 'Tq 1', Piscina: 'P557', 'Estadío': 'Reproductores', Sexo: 'Hembra', IHHNV: 'Positivo', WSSV: 'Negativo' },
    { _SheetOrigin: 'Biomol', Fecha: '16/09/2026', Lugar: 'Chongón', Piscina: 'P553', 'Estadío': 'Reproductores', Sexo: 'Macho', IHHNV: 'Negativo' },
  ];
  const modal = () => root.querySelector('[data-mop-lab-panel]');
  const boton = (k) => root.querySelector(`.mc-subnav [data-mop-sub="${k}"]`);

  it('🔴 2 · dos pastillas más de la sub-nav, tras 🖨 Reportes; ni botones de ventana ni ventana', async () => {
    await montar([...PLANTA, ...LAB]);
    expect([...root.querySelectorAll('.mc-subnav [data-mop-sub]')].slice(-4).map((b) => b.textContent))
      .toEqual(['🖨 Reportes', '🦠 Microbiología y agua', '🧬 Biomol', '🌊 Mareas']);
    expect(root.querySelector('[data-mop-lab], [data-mareas-open], [aria-haspopup="dialog"]'), 'los botones de antes').toBeNull();
    expect(modal()).toBeNull();
    click(boton('micro'));
    expect(modal().dataset.mopLabTipo).toBe('micro');
    expect(boton('micro').classList.contains('is-on')).toBe(true);
    expect([root.querySelector('.sv-modal, [role="dialog"]'), document.body.classList.contains('modal-open')], 'sin velo ni fondo quieto').toEqual([null, false]);
    operativoView(root);
    expect(modal().dataset.mopLabTipo, 'otra pintada (un dato nuevo) la deja a la vista').toBe('micro');
    click(boton('biomol'));
    expect(modal().dataset.mopLabTipo).toBe('biomol');
    click(boton('tanques'));
    expect(modal(), 'otra sub-vista').toBeNull();
  });

  it('🔴 2 · 🦠, 🧬 y 🌊 no enseñan la barra de filtros del tablero ni sus etiquetas: traen las suyas', async () => {
    await montar([...PLANTA, ...LAB]);
    marcar('sala', 'Sala 2');
    expect([!!root.querySelector('.mop-filtros'), !!root.querySelector('.mop-chips')], 'control: en 📊 están').toEqual([true, true]);
    for (const k of ['micro', 'biomol', 'mareas']) {
      click(boton(k));
      expect([root.querySelector('.mop-filtros'), root.querySelector('.mop-chips')], k).toEqual([null, null]);
    }
    click(boton('bajas'));
    expect([!!root.querySelector('.mop-filtros'), marcados('sala')], 'vuelve, con lo elegido').toEqual([true, ['Sala 2']]);
  });

  it('🔴 Micro y agua: los tres bloques con sus cifras, en una tarjeta como las demás sub-vistas', async () => {
    await montar([...PLANTA, ...LAB]);
    click(boton('micro'));
    expect([...modal().querySelectorAll('.mop-lab-bloque h4')].map((h) => h.textContent.slice(0, 2))).toEqual(['① ', '② ', '③ ']);
    expect(modal().querySelector('.mop-lab-kpi').textContent).toContain('3 muestras · 1 en alerta');
    expect(modal().querySelector('.mop-lab-2 .mop-lab-fuera').textContent, 'la piscina de origen, aparte').toContain('Piscina 556 fuera de las salas');
    expect(modal().querySelector('.mop-lab-ult').textContent, 'un lugar, no «TQ Piscina»').not.toContain('TQ Piscina');
    expect(modal().querySelector('.mop-lab-des tbody tr').textContent).toContain('1 · 1 en alerta');
    expect(modal().querySelector('.mop-lab-cal tbody tr').textContent).toContain('Colector');
    expect(modal().matches('.mc-body > .mc-card')).toBe(true);
    expect(modal().querySelector('.mop-labf').getAttribute('aria-label')).toBe('Filtros de esta vista');
  });

  it('🔴 sigue los filtros del tablero y dice el que no puede aplicar', async () => {
    await montar([...PLANTA, ...LAB]);
    marcar('sala', 'Sala 2');
    click(boton('micro'));
    expect(modal().querySelector('.mop-lab-kpi').textContent).toContain('1 muestras · 0 en alerta');
    const des = modal().querySelectorAll('.mop-lab-bloque')[1];
    expect(des.textContent).toContain('No se aplica aquí: sala');
  });

  it('🔴 Biomol: se carga al abrirlo, y enseña la prevalencia, las salas (lo de fuera, aparte) y los positivos', async () => {
    await montar([...PLANTA, ...LAB]);
    click(boton('biomol'));
    expect(modal().textContent).toContain('Cargando Biología Molecular');
    await vi.waitFor(() => expect(root.querySelector('.mop-lab-prev')).not.toBeNull());
    expect(modal().querySelector('.mop-lab-prev tbody tr').textContent).toContain('IHHNV');
    expect(modal().querySelector('.mop-lab-fuera').textContent).toContain('Chongón');
    expect(modal().querySelector('.mop-lab-posit tbody tr').textContent).toContain('Sala 1 · Tq 1');
    expect(makeChart.mock.calls.some(([id]) => id === 'mopLabTend'), 'la tendencia semanal').toBe(true);
  });

  it('🔴 «Abrir en 🦠 Microbiología» cambia de vista; al volver, 🦠 sigue a la vista', async () => {
    await montar([...PLANTA, ...LAB]);
    const { changeView } = await import('../../ui/router.js');
    click(boton('micro'));
    click(root.querySelector('[data-mop-lab-abrir-micro]'));
    expect(changeView).toHaveBeenLastCalledWith('microbiologia');
    operativoView(root);
    expect(modal().dataset.mopLabTipo).toBe('micro');
    const { microPreseleccion } = await import('../microbiologia/index.js');
    expect(microPreseleccion, 'llega con Maduración elegido').toHaveBeenLastCalledWith({ sub: 'bacteriologia', depto: 'Maduración' });
  });

  it('🔑 lo que viene del Sheet sale ESCAPADO', async () => {
    await montar([...PLANTA, ...LAB]);
    click(boton('micro'));
    expect(modal().querySelector('img')).toBeNull();
    expect(modal().textContent).toContain('<img src=x');
  });

  it('🔑 las clases propias de 🦠 y 🧬 están DEFINIDAS en su CSS', async () => {
    const { readFileSync } = await import('node:fs');
    const css = readFileSync('src/views/maduracion/operativo.css', 'utf8') + readFileSync('src/views/maduracion/maduracion.css', 'utf8');
    await montar([...PLANTA, ...LAB]);
    const usadas = new Set();
    const junta = () => root.querySelectorAll('[class]').forEach((el) => el.classList.forEach((c) => { if (c.startsWith('mop-lab')) usadas.add(c); }));
    click(boton('micro')); junta();
    click(boton('biomol'));
    await vi.waitFor(() => expect(root.querySelector('.mop-lab-prev')).not.toBeNull());
    junta();
    expect(usadas.size > 10, 'control: las sub-vistas pintan sus clases').toBe(true);
    expect([...usadas].filter((c) => !new RegExp('\\.' + c + '(?![\\w-])').test(css))).toEqual([]);
  });
});

/* «De paso» (2026-09-26, usuario) · en la ficha del lote: un ingreso en varios tanques es UN evento, con sus tanques; y
   el % de cópulas y muda es POR DÍA (regla del Saldo), y lo dice. */
describe('Maduración · operativo · «de paso» · la ficha del lote', () => {
  const PLANTA_K = [...PLANTA, ING('13/09/2026', 'QK', 'Sala 3', 22, 5, 5), ING('13/09/2026', 'QK', 'Sala 3', 23, 4, 6),
    TQ('15/09/2026', 'Sala 3', 22, { 'Cópulas': 2 }), TQ('16/09/2026', 'Sala 3', 22, { 'Cópulas': 1 })];

  it('🔴 el ingreso en dos tanques sale UNA vez, con los tanques y los animales sumados', async () => {
    await montar(PLANTA_K);
    abrirLotes();
    click(filaLote('QK'));
    const card = [...root.querySelectorAll('.mc-card')].find((c) => c.textContent.includes('📈 Vivos del lote'));
    const ingresos = [...card.querySelectorAll('li')].filter((li) => li.textContent.includes('Ingreso'));
    expect(ingresos.map((li) => li.textContent)).toEqual(['13/09 · Ingreso · 2 tanques · ♀ 11 ♂ 9']);
  });

  it('🔴 cópulas: las del período y el % POR DÍA de sus hembras —(2 + 1) ÷ (5 + 5) = 30 %, no 3 ÷ 11—', async () => {
    await montar(PLANTA_K);
    abrirLotes();
    click(filaLote('QK'));
    const repro = [...root.querySelectorAll('.mc-card')].find((c) => c.textContent.includes('🥚 Reproducción'));
    const fila = [...repro.querySelectorAll('.mop-sc-fila')].find((f) => f.textContent.startsWith('Cópulas'));
    expect(fila.textContent).toBe('Cópulas3 en el período · 30 % de sus hembras por día');
    expect(repro.textContent).toContain('El % es POR DÍA de parte');
  });
});

/* ============================================================
   0q·1 (2026-09-27, usuario) · la legibilidad de TODOS los gráficos de Operativo

   «Se ven borrosos, transparentosos, y no se aprecian las cantidades de los ejes», como en Microchips. Medido en Chrome:
   ejes, títulos y leyendas a 10 px en gris claro #78909c, rejilla al 16 %, barras al 55–60 % (desoves, mortalidad del
   día, bajas, ♀/♂ por tanque, libres) y curvas (tension .25) que inventan valores entre días (la de Vivos, una caída antes
   del 13/09 que no está en los datos). Decisión del usuario: ejes 12 px en el color de texto del tema, títulos 11 px,
   leyendas 12 px, rejilla al 30 %, barras sólidas, líneas rectas. Esta prueba barre la configuración de TODOS los
   gráficos que dibuja este archivo (y abre la ficha del tanque, que ninguna otra prueba dibuja).
   ============================================================ */
describe('Maduración · operativo · los gráficos se leen', () => {
  it('la ficha del tanque dibuja su curva', async () => {
    await montar(PLANTA);
    click(root.querySelector('[data-mop-sub="tanques"]'));
    click(root.querySelector('[data-mop-tqf="Sala 1|1"]'));
    expect(makeChart.mock.calls.some(([id]) => id === 'mopTanqueCurva')).toBe(true);
  });

  it('0q·5a/5b/5c · la ventana de Microbiología dibuja sus tres gráficos (①, ③ micro y ③ calidad)', async () => {
    await montar([...PLANTA, ...LAB5, ...AGUA5, ...CAL5]);
    click(root.querySelector('[data-mop-sub="micro"]'));
    expect(makeChart.mock.calls.some(([id]) => id === 'mopMicPat')).toBe(true);
    expect(makeChart.mock.calls.some(([id]) => id === 'mopAguaPat')).toBe(true);
    expect(makeChart.mock.calls.some(([id]) => id === 'mopCalPar')).toBe(true);
  });

  it('0r·2 · la pestaña 🦐 Cópulas del modal de Mareas dibuja su gráfico', async () => {
    await montar([...PLANTA, ...COP_MAREA]);
    click(root.querySelector('[data-mop-sub="mareas"]'));
    click(root.querySelector('[data-mareas-panel] [data-mareamode="copulas"]'));
    expect(makeChart.mock.calls.some(([id]) => id === 'mopMarCop')).toBe(true);
  });

  it('0q·3 · el reparto de un lote por destino dibuja su gráfico', async () => {
    await montar(PLANTA_Q3);
    abrirRepro();
    click(root.querySelector('[data-mop-rlote="QA"]'));
    expect(makeChart.mock.calls.some(([id]) => id === 'mopReproDest')).toBe(true);
  });

  it('se abren los KPI: cada uno dibuja SU gráfico, y Salas, que no es una curva, su tabla', async () => {
    await montar([...PLANTA, TQ('19/09/2026', 'Sala 1', 1, { 'Cópulas': '3' })]);   // sin una cópula anotada, Cópula sólo da su nota
    const claves = [...root.querySelectorAll('[data-mop-kpi]')].map((x) => x.dataset.mopKpi);
    expect(claves.length).toBe(8);   // 2026-10-27 · + Cópula
    const curvas = () => makeChart.mock.calls.filter(([id]) => id === 'mopKpiCurva').length;
    for (const k of claves) {
      const antes = curvas();
      click(root.querySelector(`[data-mop-kpi="${k}"]`));
      if (k === 'salas') expect(curvas(), 'Salas no dibuja una curva').toBe(antes);
      else expect(curvas(), `${k} dibuja su curva`).toBe(antes + 1);
    }
  });

  it('🔴 los quince gráficos (3 · y los dos del día de una sala), y todos con ejes a 12 px en un color que no es el gris claro; títulos a 11 px; leyenda a 12 px', () => {
    const ids = [...new Set(GRAFICOS.map((g) => g.id))].sort();
    expect(ids).toEqual(['mopAguaPat', 'mopCalPar', 'mopCuarCurva', 'mopKpiCurva', 'mopLabTend', 'mopLoteCurva', 'mopMarCop', 'mopMicPat', 'mopOx', 'mopOxDia', 'mopPiscinaCurva', 'mopReproDest', 'mopTanqueCurva', 'mopTempDia', 'mopTq']);
    for (const { id, cfg } of GRAFICOS) {
      for (const [eje, sc] of Object.entries(cfg.options.scales || {})) {
        expect(sc.ticks.font.size, `${id}.${eje}`).toBeGreaterThanOrEqual(12);
        expect(String(sc.ticks.color).toLowerCase(), `${id}.${eje}`).not.toBe('#78909c');
        if (sc.title && sc.title.display) expect(sc.title.font.size, `${id}.${eje} título`).toBeGreaterThanOrEqual(11);
      }
      const ley = cfg.options.plugins && cfg.options.plugins.legend;
      if (ley && ley.labels) expect(ley.labels.font.size, `${id} leyenda`).toBeGreaterThanOrEqual(12);
    }
  });

  it('🔴 rejilla al 30 %, barras SÓLIDAS y líneas RECTAS', () => {
    const alfa = (c) => { const m = /rgba\([^)]*,\s*([\d.]+)\)/.exec(String(c)); if (m) return Number(m[1]); return /^#[0-9a-f]{8}$/i.test(String(c)) ? parseInt(String(c).slice(7), 16) / 255 : 1; };
    for (const { id, cfg } of GRAFICOS) {
      for (const [eje, sc] of Object.entries(cfg.options.scales || {})) if (sc.grid && sc.grid.color) expect(alfa(sc.grid.color), `${id}.${eje} rejilla`).toBeGreaterThanOrEqual(0.3);
      for (const d of cfg.data.datasets) {
        const esBarra = d.type === 'bar' || (!d.type && cfg.type === 'bar');
        if (esBarra) for (const c of [].concat(d.backgroundColor)) expect(alfa(c), `${id} · ${d.label}`).toBe(1);
        else expect(d.tension || 0, `${id} · ${d.label}`).toBe(0);
      }
      /* Con barras sólidas, una línea DETRÁS de ellas desaparece (medido: la de N5 en Reproducción): en un gráfico mixto,
         las líneas se dibujan encima (en Chart.js, menor `order` = encima). */
      const barras = cfg.data.datasets.filter((d) => d.type === 'bar' || (!d.type && cfg.type === 'bar')), lineas = cfg.data.datasets.filter((d) => d.type === 'line');
      if (barras.length && lineas.length) expect(Math.max(...lineas.map((d) => d.order || 0)), `${id}: las líneas encima de las barras`).toBeLessThan(Math.min(...barras.map((d) => d.order || 0)));
    }
  });

  it('🔑 el color de los ejes sigue al TEMA (lo lee de --c-text al dibujar)', async () => {
    document.documentElement.style.setProperty('--c-text', '#abcdef');
    try {
      await montar(PLANTA);
      click(root.querySelector('[data-mop-kpi="vivos"]'));
      const l = makeChart.mock.calls.filter(([id]) => id === 'mopKpiCurva');
      expect(l[l.length - 1][1].options.scales.x.ticks.color).toBe('#abcdef');
    } finally { document.documentElement.style.removeProperty('--c-text'); }
  });
});

/* ============================================================
   0q·2 (2026-09-27, usuario) · el MOVIMIENTO de los gráficos de Operativo

   «El gráfico del KPI de reproducción, al pasar por desoves o N5, se buggea». Medido en Chrome con datos reales: en modo
   «index» el globo se colocaba en la altura MEDIA de la barra y del punto, que cambia mucho de un día al siguiente (07/09:
   134 desoves y 40 M de N5; 08/09: 0 y 0): saltaba ~100 px arriba y abajo, cambiaba de lado su pico y cada salto se animaba
   400 ms, siempre detrás del ratón y TAPANDO el día leído; el punto y el globo anteriores tardaban 400 ms en borrarse; y
   cada filtro volvía a hacer crecer el gráfico desde cero durante 1 s. Además (defecto de 0q·1): `order: 1` en las barras
   dio la vuelta a la leyenda y al globo («N5 · Desoves»). Decisión del usuario, para los OCHO gráficos: una raya vertical
   marca el día y el globo va ARRIBA, a su lado (sólo se mueve de lado); el resaltado al pasar es inmediato; el globo se
   desliza en 120 ms; el dibujo al abrir o filtrar, 400 ms; y nada con «reducir movimiento».
   ============================================================ */
describe('Maduración · operativo · los gráficos se mueven bien', () => {
  it('🔴 los quince: globo arriba junto a la raya del día (menos los de dispersión), sin transición al pasar, globo en ≤ 150 ms, dibujo en ≤ 400 ms', () => {
    const ids = [...new Set(GRAFICOS.map((g) => g.id))].sort();
    expect(ids).toEqual(['mopAguaPat', 'mopCalPar', 'mopCuarCurva', 'mopKpiCurva', 'mopLabTend', 'mopLoteCurva', 'mopMarCop', 'mopMicPat', 'mopOx', 'mopOxDia', 'mopPiscinaCurva', 'mopReproDest', 'mopTanqueCurva', 'mopTempDia', 'mopTq']);
    for (const { id, cfg } of GRAFICOS) {
      const o = cfg.options;
      if (id === 'mopMicPat' || id === 'mopAguaPat' || id === 'mopCalPar') {   // 0q·5a/5b/5c · dispersión: el punto más cercano, sin raya ni globo arriba (su eje no es de días)
        expect(o.interaction, id).toEqual({ mode: 'nearest', intersect: true });
        expect(o.transitions.active.animation.duration, id).toBe(0);
        expect(o.animation.duration, id).toBeLessThanOrEqual(400);
        expect((cfg.plugins || []).map((p) => p.id), id).not.toContain('mopGuiaDia');
        continue;
      }
      expect(o.interaction, id).toEqual({ mode: 'index', intersect: false });
      expect(o.plugins.tooltip.position, id).toBe('arribaJunto');
      expect(o.plugins.tooltip.caretSize, id).toBe(0);
      expect(o.plugins.tooltip.animation.duration, id).toBeLessThanOrEqual(150);
      expect(o.transitions.active.animation.duration, id).toBe(0);
      expect(o.animation.duration, id).toBeGreaterThan(0);
      expect(o.animation.duration, id).toBeLessThanOrEqual(400);
      expect((cfg.plugins || []).map((p) => p.id), id).toContain('mopGuiaDia');
    }
  });

  it('🔴 la leyenda y el globo, en el orden de los DATOS (no en el de dibujo, que `order` cambia)', () => {
    expect(GRAFICOS.length).toBeGreaterThan(7);
    for (const { id, cfg } of GRAFICOS) {
      const { legend, tooltip } = cfg.options.plugins;
      const items = () => [{ datasetIndex: 1 }, { datasetIndex: 0 }, { datasetIndex: 2 }];
      expect(items().sort(legend.labels.sort).map((i) => i.datasetIndex), id + ' leyenda').toEqual([0, 1, 2]);
      expect(items().sort(tooltip.itemSort).map((i) => i.datasetIndex), id + ' globo').toEqual([0, 1, 2]);
    }
  });

  it('🔴 la raya del día: en la x del día activo, de arriba abajo del área de datos; sin día activo, nada', () => {
    const guia = GRAFICOS[0].cfg.plugins.find((p) => p.id === 'mopGuiaDia');
    const ctx = { save: vi.fn(), restore: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn(), setLineDash: vi.fn() };
    const chart = (activos) => ({ ctx, chartArea: { top: 12, bottom: 210, left: 40, right: 600 }, tooltip: { getActiveElements: () => activos } });
    guia.afterDatasetsDraw(chart([{ element: { x: 123 } }, { element: { x: 123 } }]));
    expect(ctx.moveTo).toHaveBeenCalledWith(123, 12);
    expect(ctx.lineTo).toHaveBeenCalledWith(123, 210);
    expect(ctx.stroke).toHaveBeenCalledTimes(1);
    expect(ctx.save).toHaveBeenCalledTimes(1);
    expect(ctx.restore).toHaveBeenCalledTimes(1);
    guia.afterDatasetsDraw(chart([]));
    guia.afterDatasetsDraw({ ctx, chartArea: { top: 0, bottom: 1 }, tooltip: null });
    expect(ctx.stroke).toHaveBeenCalledTimes(1);
  });

  it('🔑 con «reducir movimiento» en el sistema, ni dibujo animado ni globo animado', async () => {
    const mm = vi.spyOn(window, 'matchMedia').mockImplementation((q) => ({ matches: /reduce/.test(q), media: q, addEventListener() {}, removeEventListener() {} }));
    try {
      await montar(PLANTA);
      click(root.querySelector('[data-mop-kpi="vivos"]'));
      const l = makeChart.mock.calls.filter(([id]) => id === 'mopKpiCurva');
      expect(l[l.length - 1][1].options.animation).toBe(false);
    } finally { mm.mockRestore(); }
  });
});

/* ============================================================
   0q·3 (2026-09-27, usuario) · 🥚 Reproducción: «A dónde fueron» PLEGABLE, y por lote, sus N2 y N5 por destino

   (a) «A dónde fueron» como lista desplegable. Medido en Chrome: 13 destinos, 573 px de alto. Decisión del usuario: la
   tarjeta empieza PLEGADA con su título y una línea (cuántos destinos y los tres primeros); pulsar el título la despliega
   con la lista de siempre; y recuerda cómo se dejó (la sesión, como el resto del estado de la vista).
   ============================================================ */
const PLANTA_Q3 = [...PLANTA_F4,
  DES('14/09/2026', 'QA', 3, 300000, { 'Fecha N2': '14/09/2026', N2: 1200000, 'Fecha N5': '15/09/2026', N5: 1500000, Despacho: 'Mar Bravo M07' }),
  DES('15/09/2026', 'QA', 1, 100000, { 'Fecha N2': '15/09/2026', N2: 90000, 'Fecha N5': '16/09/2026', N5: 50000, Despacho: 'SanLab' }),
];
const destinos = () => root.querySelector('details[data-mop-dest]');
describe('Maduración · operativo · 🥚 A dónde fueron, plegable', () => {
  it('🔴 empieza PLEGADA y su resumen dice cuántos destinos y los tres primeros', async () => {
    await montar(PLANTA_Q3);
    abrirRepro();
    const d = destinos();
    expect(d).not.toBeNull();
    expect(d.open).toBe(false);
    const s = d.querySelector('summary').textContent.replace(/\s+/g, ' ');
    expect(s).toContain('A dónde fueron');
    expect(s).toContain('4 destinos');
    expect(s).toContain('Mar Bravo M07 1,5 M');
    expect(s).toContain('Tabasca 200.000');
    expect(s).toContain('Hisenor 200.000');
    expect(s).not.toContain('SanLab');
    expect(s).toContain('…');
    // la lista de siempre sigue dentro
    expect(d.querySelectorAll('.mop-obs-f').length).toBe(4);
    expect(d.textContent).toContain('NO suman el total');
  });

  it('🔴 pulsar el título la despliega, lo RECUERDA al repintar, y volver a pulsar la pliega', async () => {
    await montar(PLANTA_Q3);
    abrirRepro();
    click(destinos().querySelector('summary'));
    expect(destinos().open).toBe(true);
    marcar('sala', 'Sala 1');           // repinta la vista entera
    expect(destinos().open).toBe(true);
    click(destinos().querySelector('summary'));
    expect(destinos().open).toBe(false);
    marcar('sala', []);
    expect(destinos().open).toBe(false);
  });

  it('🔑 con tres destinos o menos, el resumen no pone «…»', async () => {
    await montar(PLANTA_F4);
    abrirRepro();
    const s = destinos().querySelector('summary').textContent;
    expect(s).toContain('2 destinos');
    expect(s).not.toContain('…');
  });

  it('🔑 sin ningún destino anotado, la tarjeta lo dice y no hay nada que plegar', async () => {
    await montar([...PLANTA, DES('12/09/2026', 'QA', 4, 400000, { N2: 300000, N5: 200000 })]);
    abrirRepro();
    expect(destinos()).toBeNull();
    expect(root.textContent).toContain('Ningún desove del período tiene destino anotado');
  });
});

/* ============================================================
   0q·3 (b) · «Por lote»: pulsar una fila despliega, debajo, un gráfico de N2 y N5 por destino, de más a menos N5.
   Decisión del usuario: barras VERTICALES N2 y N5 una al lado de otra (el estilo y el movimiento de los demás); un
   desove con varios destinos cuenta ENTERO en cada uno y el globo dice cuánto de la barra es compartido. Las cifras las
   prueba operativo.reproduccion.test.js; aquí, que lleguen a la pantalla y que la fila se abra y cierre.
   ============================================================ */
const filaRepro = (l) => root.querySelector(`[data-mop-rlote="${l}"]`);
const reparto = () => makeChart.mock.calls.filter(([id]) => id === 'mopReproDest');
describe('Maduración · operativo · 🥚 Por lote: el reparto por destino', () => {
  it('🔴 las filas se pueden pulsar y empiezan cerradas, sin gráfico', async () => {
    await montar(PLANTA_Q3);
    makeChart.mockClear();   // el mock guarda las llamadas de las pruebas anteriores
    abrirRepro();
    const f = filaRepro('QA');
    expect(f).not.toBeNull();
    expect(f.getAttribute('role')).toBe('button');
    expect(f.getAttribute('tabindex')).toBe('0');
    expect(f.getAttribute('aria-expanded')).toBe('false');
    expect(root.querySelector('.mop-rlote-det')).toBeNull();
    expect(reparto().length).toBe(0);
  });

  it('🔴 al pulsarla, debajo, N2 y N5 por destino de más a menos N5, y el globo dice lo compartido', async () => {
    await montar(PLANTA_Q3);
    abrirRepro();
    click(filaRepro('QA'));
    expect(filaRepro('QA').getAttribute('aria-expanded')).toBe('true');
    const det = root.querySelector('.mop-rlote-det');
    expect(det).not.toBeNull();
    expect(det.previousElementSibling).toBe(filaRepro('QA'));
    expect(det.querySelector('canvas#mopReproDest')).not.toBeNull();
    const l = reparto();
    const cfg = l[l.length - 1][1];
    expect(cfg.data.labels).toEqual(['Mar Bravo M07', 'Tabasca', 'Hisenor', 'SanLab']);
    const [n2, n5] = cfg.data.datasets;
    expect(n2.label).toBe('N2');
    expect(n5.label).toBe('N5');
    expect(n2.data).toEqual([1200000, 300000, 300000, 90000]);
    expect(n5.data).toEqual([1500000, 200000, 200000, 50000]);
    const pie = (d, i) => d.tooltip.callbacks.afterLabel({ dataIndex: i });
    expect(pie(n5, 1)).toBe('de ellos, 200.000 de desoves con varios destinos');
    expect(pie(n2, 2)).toBe('de ellos, 300.000 de desoves con varios destinos');
    expect(pie(n5, 0)).toBe('');
    const t = det.textContent;
    expect(t).toContain('QA');
    expect(t).toContain('NO suman');
    expect(t).toContain('1 registro(s) de desove sin destino');
  });

  /* A28 (2026-11-06, usuario: «Ancho mínimo a Destinos») · a 800 px la columna Destinos se quedaba en 72 px y partía cada
     nombre palabra a palabra (filas de 330–400 px, medido en Chrome). La celda lleva su ancho mínimo y cada destino va ENTERO.
     Aquí, el marcado y la regla; la altura real se mide en Chrome (happy-dom no maqueta). */
  it('🔴 A28 · Destinos con ancho mínimo y cada destino entero (sin partir su nombre)', async () => {
    await montar(PLANTA_Q3);
    abrirRepro();
    const td = filaRepro('QA').cells[9];
    expect(td.classList.contains('mop-rlote-dest')).toBe(true);
    const nombres = [...td.querySelectorAll('.mop-rlote-d')].map((s) => s.textContent);
    expect([...nombres].sort()).toEqual(['Hisenor', 'Mar Bravo M07', 'SanLab', 'Tabasca']);   // uno por destino, entero
    expect(td.textContent).toBe(nombres.join(' · '));                                          // el texto, el de siempre
    expect(root.querySelector('.mop-rlote-wrap thead th:last-child').classList.contains('mop-rlote-dest')).toBe(true);
    const { readFileSync } = await import('node:fs');
    const css = readFileSync('src/views/maduracion/operativo.css', 'utf8');
    expect(css).toMatch(/\.mc-table \.mop-rlote-dest \{ min-width: 320px; \}/);   // 320, elegido tras medir 220 (5–6 líneas)
    expect(css).toMatch(/\.mop-rlote-d \{ white-space: nowrap; \}/);
  });

  /* A26 (2026-11-06, usuario) · con un código elegido, el gráfico usa los MISMOS desoves que la fila (que ya iba con el
     filtro, pauta 11): un desove de QA con otro código y otro destino no sale. */
  it('🔴 A26 · con un código elegido, el gráfico desplegado es el de los desoves de ese código, como su fila', async () => {
    await montar([...PLANTA_Q3, DES('16/09/2026', 'QA', 2, 200000, { 'Código genético': 'CB', N2: 100000, N5: 90000, Despacho: 'Incamar' })]);
    abrirRepro();
    click(filaRepro('QA'));
    let l = reparto();
    expect(l[l.length - 1][1].data.labels, 'control: sin filtro, Incamar sale').toContain('Incamar');
    marcar('codigo', ['CA']);
    if (filaRepro('QA').getAttribute('aria-expanded') !== 'true') click(filaRepro('QA'));
    l = reparto();
    expect(l[l.length - 1][1].data.labels).toEqual(['Mar Bravo M07', 'Tabasca', 'Hisenor', 'SanLab']);
  });

  it('🔴 volver a pulsarla la cierra; y con el teclado (Enter) se abre', async () => {
    await montar(PLANTA_Q3);
    abrirRepro();
    click(filaRepro('QA'));
    click(filaRepro('QA'));
    expect(root.querySelector('.mop-rlote-det')).toBeNull();
    expect(filaRepro('QA').getAttribute('aria-expanded')).toBe('false');
    const f = filaRepro('QA');
    f.focus();
    f.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(root.querySelector('.mop-rlote-det')).not.toBeNull();
  });

  it('🔑 un lote cuyo único desove no tiene destino lo dice en vez de dibujar un gráfico vacío', async () => {
    await montar([...PLANTA, DES('12/09/2026', 'QA', 4, 400000, { N2: 300000, N5: 200000 })]);
    makeChart.mockClear();
    abrirRepro();
    click(filaRepro('QA'));
    expect(root.querySelector('.mop-rlote-det').textContent).toContain('Ningún desove de este lote tiene destino anotado');
    expect(reparto().length).toBe(0);
  });
});

describe('Maduración · operativo · 🥚 el reparto de un lote cabe en el móvil', () => {
  /* Medido en Chrome a 390 px: la fila desplegada vive DENTRO del desplazamiento horizontal de la tabla (10 columnas,
     ~800 px), así que el gráfico tomaba el ancho de la TABLA y se veía cortado. Se ancla al ancho VISIBLE de su caja:
     la caja es un contenedor de consultas y el reparto, pegajoso a la izquierda, mide 100cqw menos el relleno. */
  it('🔴 el reparto va en su caja anclada, dentro de una tabla que es contenedor', async () => {
    await montar(PLANTA_Q3);
    abrirRepro();
    click(filaRepro('QA'));
    expect(root.querySelector('.mc-tablewrap.mop-rlote-wrap .mop-rlote-det .mop-rlote-in canvas#mopReproDest')).not.toBeNull();
    const { readFileSync } = await import('node:fs');
    const css = readFileSync('src/views/maduracion/operativo.css', 'utf8');
    expect(css).toContain('.mop-rlote-wrap { container-type: inline-size; }');
    expect(css).toContain('.mop-rlote-in { position: sticky; left: 12px; width: calc(100cqw - 24px); }');
  });
});

describe('Maduración · operativo · 🥚 Reproducción: lo que el navegador haría por su cuenta', () => {
  it('🔴 el clic en el título de «A dónde fueron» anula el plegado NATIVO (si no, el navegador lo daría la vuelta otra vez)', async () => {
    await montar(PLANTA_Q3);
    abrirRepro();
    const ev = new MouseEvent('click', { bubbles: true, cancelable: true });
    destinos().querySelector('summary').dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(true);
    expect(destinos().open).toBe(true);
  });

  it('🔴 un lote desplegado que el filtro quita de la tabla se SUELTA: al quitar el filtro vuelve cerrado', async () => {
    await montar(PLANTA_Q3);
    abrirRepro();
    click(filaRepro('QA'));
    expect(opcionesDe('lote')).toContain('QB');
    marcar('lote', 'QB');
    expect(filaRepro('QA')).toBeNull();
    marcar('lote', []);
    expect(filaRepro('QA').getAttribute('aria-expanded')).toBe('false');
    expect(root.querySelector('.mop-rlote-det')).toBeNull();
  });
});

/* ============================================================
   0q·4 (2026-09-27, usuario) · 🩺 «Partes esperados frente a registrados»: pulsar una FECHA (o una celda) abre una
   ventana con ese día. Decisión del usuario: el encabezado de cada fecha y cada celda sala × día la abren (la celda, ya
   centrada en su sala); dentro, la cobertura de cada sala y sus partes tanque a tanque; ◀ ▶ para el día anterior y el
   siguiente sin cerrar; y cada tanque lleva a su ficha en 🛢 Tanques. Las cifras las prueba operativo.calidad.test.js.
   ============================================================ */
const MALO_Q4 = '<img src=x onerror=alert(1)>';
const PLANTA_Q4 = [...PLANTA_F6C,
  TQ('18/09/2026', 'Sala 1', 1, { 'Hembras muertas': '2', 'Machos muertos': '1', 'Cópulas': '4', 'Observaciones sanitarias': MALO_Q4 }),
  TQ('18/09/2026', 'Sala 1', 5)];   // el t5 está vacío en el libro: su parte no se esperaba
const ventanaDia = () => root.querySelector('.mop-dia.sv-open');
const botonDia = (iso) => root.querySelector(`.mop-cob-cal thead [data-mop-dia="${iso}"]`);
const seccion = (s) => [...ventanaDia().querySelectorAll('[data-mop-dia-sala]')].find((x) => x.dataset.mopDiaSala === s);
describe('Maduración · operativo · 🩺 la ventana de un día del calendario de partes', () => {
  it('🔴 cada fecha del encabezado es un BOTÓN; pulsarla abre la ventana del día con cada sala y sus partes', async () => {
    await montar(PLANTA_Q4);
    abrirCalidad();
    expect(ventanaDia()).toBeNull();
    const b = botonDia('2026-09-18');
    expect(b.tagName).toBe('BUTTON');
    click(b);
    const v = ventanaDia();
    expect(v).not.toBeNull();
    expect(v.querySelector('.sv-modal-title').textContent).toContain('18/09/2026');
    expect(v.contains(document.activeElement)).toBe(true);
    const s1 = plano(seccion('Sala 1'));
    expect(s1).toContain('1 de 1 tanque(s) con parte');
    const t1 = seccion('Sala 1').querySelector('tbody tr');
    expect(plano(t1.cells[0])).toContain('1');
    expect([plano(t1.cells[2]), plano(t1.cells[3]), plano(t1.cells[5])]).toEqual(['2', '1', '4']);
    expect(s1).toContain('registro de Sala: ✓ sí');
    const t5 = [...seccion('Sala 1').querySelectorAll('tbody tr')].find((tr) => plano(tr.cells[0]).startsWith('t5'));
    expect(plano(t5.cells[0])).toBe('t5 no esperado');
    expect(plano(t1.cells[0])).toBe('t1');
    expect(plano(seccion('Sala 4'))).toContain('registro de Sala: ✗ NO');
    expect(plano(seccion('Sala 4'))).toContain('0 de 1 tanque(s) con parte');
    expect(plano(seccion('Sala 4'))).toContain('Falta el parte del t1');
    expect(plano(seccion('Sala 4'))).toContain('Ningún parte registrado');
  });

  it('🔴 lo del Sheet sale ESCAPADO dentro de la ventana', async () => {
    await montar(PLANTA_Q4);
    abrirCalidad();
    click(botonDia('2026-09-18'));
    expect(ventanaDia().querySelector('img')).toBeNull();
    expect(ventanaDia().textContent).toContain(MALO_Q4);
  });

  it('🔴 una CELDA abre el día centrado en su sala, y «Todas las salas» enseña las demás', async () => {
    await montar(PLANTA_Q4);
    abrirCalidad();
    click(celdaDelDia('.mop-cob-cal', 'Sala 4', '18/09'));
    expect([...ventanaDia().querySelectorAll('[data-mop-dia-sala]')].map((x) => x.dataset.mopDiaSala)).toEqual(['Sala 4']);
    click(ventanaDia().querySelector('[data-mop-dia-todas]'));
    expect(ventanaDia().querySelectorAll('[data-mop-dia-sala]').length).toBeGreaterThan(1);
  });

  it('🔴 ◀ ▶ recorren los días sin cerrar; en el último, ▶ no hace nada', async () => {
    await montar(PLANTA_Q4);
    abrirCalidad();
    click(botonDia('2026-09-18'));
    click(ventanaDia().querySelector('[data-mop-dia-dir="ant"]'));
    expect(ventanaDia().querySelector('.sv-modal-title').textContent).toContain('17/09/2026');
    expect(document.activeElement).toBe(ventanaDia().querySelector('[data-mop-dia-dir="ant"]'));
    click(ventanaDia().querySelector('[data-mop-dia-dir="sig"]'));
    click(ventanaDia().querySelector('[data-mop-dia-dir="sig"]'));
    expect(ventanaDia().querySelector('.sv-modal-title').textContent).toContain('19/09/2026');
    expect(plano(ventanaDia())).toContain('EN CURSO');
    expect(ventanaDia().querySelector('[data-mop-dia-dir="sig"]').disabled).toBe(true);
  });

  it('🔴 se cierra con ✕, con el velo y con Escape', async () => {
    await montar(PLANTA_Q4);
    abrirCalidad();
    click(botonDia('2026-09-18'));
    click(ventanaDia().querySelector('[data-mop-dia-cerrar]'));
    expect(ventanaDia()).toBeNull();
    click(botonDia('2026-09-18'));
    click(ventanaDia());
    expect(ventanaDia()).toBeNull();
    click(botonDia('2026-09-18'));
    expect(document.body.classList.contains('modal-open')).toBe(true);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(ventanaDia()).toBeNull();
    expect(document.body.classList.contains('modal-open')).toBe(false);
  });

  it('🔴 un tanque de la ventana lleva a su ficha en 🛢 Tanques', async () => {
    await montar(PLANTA_Q4);
    abrirCalidad();
    click(botonDia('2026-09-18'));
    click(ventanaDia().querySelector('[data-mop-dia-tq="Sala 1|1"]'));
    expect(ventanaDia()).toBeNull();
    expect(root.querySelector('[data-mop-sub="tanques"]').classList.contains('is-on')).toBe(true);
    expect(root.querySelector('[data-mop-tqf="Sala 1|1"]').getAttribute('aria-pressed')).toBe('true');
  });
});

/* ============================================================
   0q·5a (2026-09-27, usuario) · 🦠 la ventana de Microbiología: sus PROPIOS filtros y las CANTIDADES del patógeno elegido

   Decisiones del usuario: la ventana tiene su barra —Mes, Lote, Sala, Piscina, Sexo— sobre TODO el registro, y empieza
   con la sala, el sexo y el lote del tablero; la piscina es la de la muestra o, si no, la de su lote (Ingresos); y al
   escoger un patógeno (su fila), sus UFC muestra a muestra, la mediana semanal y los umbrales Moderado y Elevado, en
   escala logarítmica con las muestras de 0 UFC en la raya «0». Las cuentas, en operativo.laboratorio.test.js.
   ============================================================ */
const MIC5 = (fecha, extra = {}) => ({ _SheetOrigin: 'Microbiología', 'Fecha muestreo': fecha, Departamento: 'Maduración', Formato: 'Maduración · Principal',
  'Tipo de muestra': 'Hepatopáncreas', ...extra });
const MALO_Q5 = '"><img src=x onerror=alert(1)>';
const LAB5 = [
  MIC5('15/09/2026', { 'Módulo/Sala': 'Sala 1', 'TQ/N°': '1', Sexo: 'Hembras', Lote: 'QA', 'V.Totales UFC': '20000', 'V.alginolyticus UFC': '8000' }),
  MIC5('16/09/2026', { 'Módulo/Sala': 'Sala 2', 'TQ/N°': '16', Sexo: 'Machos', 'V.Totales UFC': '500', 'V.alginolyticus UFC': '0' }),
  MIC5('14/09/2026', { 'TQ/N°': 'Piscina 556', Sexo: 'Hembras', 'V.Totales UFC': '500' }),
  MIC5('10/07/2026', { 'Módulo/Sala': 'Sala 1', Sexo: 'Hembras', Lote: MALO_Q5, 'V.Totales UFC': '200000' }),
  { ...ING('01/08/2026', 'QA', 'Sala 3', 30, 1, 1), 'Piscina Broodstock': '557' },
];
const vistaLab = () => root.querySelector('[data-mop-lab-panel]');
const abrirMicro = () => click(root.querySelector('[data-mop-sub="micro"]'));
const selLab = (d) => vistaLab().querySelector(`[data-mop-labf="${d}"]`);
const kpiRep = () => vistaLab().querySelector('.mop-lab-kpi').textContent;
const micPat = () => { const l = makeChart.mock.calls.filter(([id]) => id === 'mopMicPat'); return l.length ? l[l.length - 1][1] : null; };
describe('Maduración · operativo · 🦠 la ventana de Microbiología con sus filtros y sus cantidades (0q·5a)', () => {
  it('🔴 su barra de filtros —Mes, Lote, Sala, Piscina, Sexo— y TODO el registro: la muestra de julio cuenta', async () => {
    await montar([...PLANTA, ...LAB5]);
    abrirMicro();
    expect([...vistaLab().querySelectorAll('[data-mop-labf]')].map((s) => s.dataset.mopLabf)).toEqual(['mes', 'lote', 'sala', 'piscina', 'sexo']);
    expect(kpiRep()).toContain('4 muestras');
    expect([...selLab('mes').options].map((o) => o.textContent)).toEqual(['Todo el registro', 'julio 2026', 'septiembre 2026']);
    expect(vistaLab().querySelector('.mop-lab-per').textContent).toContain('no los del tablero');
  });

  it('🔴 empieza con la sala y el sexo del tablero', async () => {
    await montar([...PLANTA, ...LAB5]);
    marcar('sala', 'Sala 2');
    abrirMicro();
    // ⚠ happy-dom lee mal el `value` de un <select> pintado con innerHTML: se lee la opción marcada.
    expect(selLab('sala').querySelector('option[selected]').value).toBe('Sala 2');
    expect(kpiRep()).toContain('1 muestras');
  });

  it('🔴 punto 2 · etapa A · hereda el lote del tablero sólo si hay UNO (su filtro es de un solo lote)', async () => {
    await montar([...PLANTA, ...LAB5]);
    marcar('lote', 'QA');
    abrirMicro();
    expect(selLab('lote').querySelector('option[selected]').value).toBe('QA');
    click(root.querySelector('[data-mop-sub="estado"]'));
    marcar('lote', ['QA', 'QB']);
    abrirMicro();
    expect(selLab('lote').querySelector('option[selected]'), 'con dos, empieza sin lote').toBeNull();
  });

  it('🔴 punto 2 · etapa B · y la sala, también sólo si hay UNA', async () => {
    await montar([...PLANTA, ...LAB5]);
    marcar('sala', ['Sala 1', 'Sala 2']);
    abrirMicro();
    expect(selLab('sala').querySelector('option[selected]'), 'con dos, empieza sin sala').toBeNull();
    click(root.querySelector('[data-mop-sub="estado"]'));
    marcar('sala', 'Sala 2');
    abrirMicro();
    expect(selLab('sala').querySelector('option[selected]').value).toBe('Sala 2');
  });

  it('🔑 2 · pulsar 🦠 estando en 🦠 no borra sus filtros; salir y volver a entrar, sí (empieza con el tablero)', async () => {
    await montar([...PLANTA, ...LAB5]);
    abrirMicro();
    cambiar(selLab('sala'), 'Sala 1');
    abrirMicro();
    expect(selLab('sala').querySelector('option[selected]').value).toBe('Sala 1');
    click(root.querySelector('[data-mop-sub="estado"]'));
    abrirMicro();
    expect(selLab('sala').querySelector('option[selected]'), 'el tablero no tiene sala').toBeNull();
  });

  it('🔴 el mes recorta, y el foco se queda en su select; «Quitar filtros» vuelve a todo', async () => {
    await montar([...PLANTA, ...LAB5]);
    abrirMicro();
    cambiar(selLab('mes'), '2026-07');
    expect(kpiRep()).toContain('1 muestras');
    expect(document.activeElement).toBe(selLab('mes'));
    click(vistaLab().querySelector('[data-mop-labf-limpiar]'));
    expect(kpiRep()).toContain('4 muestras');
  });

  it('🔴 la piscina: la de la muestra o la de su lote; en el despacho y el agua no se aplica, y se dice', async () => {
    await montar([...PLANTA, ...LAB5]);
    abrirMicro();
    expect([...selLab('piscina').options].map((o) => o.value)).toEqual(['', 'Piscina 556', 'Piscina 557']);
    cambiar(selLab('piscina'), 'Piscina 557');
    expect(kpiRep()).toContain('1 muestras');          // la de QA, por su ingreso
    expect(vistaLab().querySelectorAll('.mop-lab-bloque')[1].textContent).toContain('No se aplica aquí: piscina');
    expect(vistaLab().querySelectorAll('.mop-lab-bloque')[0].textContent).toContain('no dicen su piscina');
  });

  it('🔴 un patógeno se ESCOGE (su fila) y dibuja sus cantidades: log, mediana semanal, umbrales y el «0»', async () => {
    await montar([...PLANTA, ...LAB5]);
    abrirMicro();
    const fila = vistaLab().querySelector('[data-mop-micpat="algino"]');
    expect(fila.getAttribute('role')).toBe('button');
    click(fila);
    expect(vistaLab().querySelector('[data-mop-micpat="algino"]').getAttribute('aria-pressed')).toBe('true');
    expect(document.activeElement).toBe(vistaLab().querySelector('[data-mop-micpat="algino"]'));
    expect(vistaLab().querySelector('.mop-micpat-graf h5').textContent).toContain('V. alginolyticus');
    const cfg = micPat();
    expect(cfg.type).toBe('scatter');
    expect(cfg.options.scales.y.type).toBe('logarithmic');
    expect(cfg.data.datasets.map((d) => d.label)).toEqual(['Muestras', 'Mediana semanal', 'Moderado', 'Elevado']);
    const [mu, me, mo, el] = cfg.data.datasets;
    expect(mu.data.map((p) => [p.ufc, p.y])).toEqual([[8000, 8000], [0, 1]]);
    expect(cfg.options.scales.y.ticks.callback(1)).toBe('0');
    expect(cfg.options.scales.y.ticks.callback(1000)).toBe('1.000');
    expect(cfg.options.scales.y.ticks.callback(2000)).toBe('');
    expect(me.data).toHaveLength(1);
    expect([mo.data[0].y, el.data[0].y]).toEqual([3000, 5000]);
    const lab = cfg.options.plugins.tooltip.callbacks.label;
    expect(lab({ dataset: mu, raw: mu.data[1] })).toBe('0 UFC · Mínimo');
    expect(lab({ dataset: me, raw: me.data[0] })).toBe('mediana 4.000 UFC · 2 muestra(s)');
    // La leyenda de «Muestras» en gris neutro (sus puntos van del color de su nivel: el primero no la representa).
    const ley = cfg.options.plugins.legend.labels.generateLabels({ data: cfg.data, isDatasetVisible: (i) => i !== 3 });
    expect(ley.map((x) => [x.text, x.fillStyle, x.hidden, x.datasetIndex])).toEqual([
      ['Muestras (color de su nivel)', '#90a4ae', false, 0], ['Mediana semanal', me.backgroundColor, false, 1], ['Moderado', mo.backgroundColor, false, 2], ['Elevado', el.backgroundColor, true, 3]]);
    expect(ley.every((x) => x.fontColor === cfg.options.plugins.legend.labels.color), 'el texto de la leyenda sigue al tema (visto en Chrome, oscuro)').toBe(true);
  });

  it('🔴 con el teclado (Intro) también se escoge; y por defecto va el primero de la tabla', async () => {
    await montar([...PLANTA, ...LAB5]);
    abrirMicro();
    const primero = vistaLab().querySelector('.mop-lab-pat tbody tr');
    expect(primero.getAttribute('aria-pressed')).toBe('true');
    const otro = [...vistaLab().querySelectorAll('[data-mop-micpat]')].find((r) => r !== primero);
    otro.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(vistaLab().querySelector(`[data-mop-micpat="${otro.dataset.mopMicpat}"]`).getAttribute('aria-pressed')).toBe('true');
  });

  it('🔑 lo que viene del Sheet sale ESCAPADO también en los filtros', async () => {
    await montar([...PLANTA, ...LAB5]);
    abrirMicro();
    expect(vistaLab().querySelector('img')).toBeNull();
    // El lote llega normalizado (sin espacios, en mayúsculas): su valor tiene que llegar ENTERO a la opción.
    const malo = MALO_Q5.toUpperCase().replace(/\s+/g, '');
    expect([...selLab('lote').options].map((o) => o.value)).toContain(malo);
    expect([...selLab('lote').options].map((o) => o.textContent)).toContain(malo);
  });

  it('🔑 con «reducir movimiento», el gráfico de cantidades no se anima', async () => {
    const mm = vi.spyOn(window, 'matchMedia').mockImplementation((q) => ({ matches: /reduce/.test(q), media: q, addEventListener() {}, removeEventListener() {} }));
    try {
      await montar([...PLANTA, ...LAB5]);
      abrirMicro();
      expect(micPat().options.animation).toBe(false);
    } finally { mm.mockRestore(); }
  });
});

/* ============================================================
   0q·5b (2026-09-27, usuario) · 🦠 ③ Agua y RAS: las CANTIDADES por formato

   Los formatos de agua tienen umbrales DISTINTOS: pastillas de formato (el Hisopado, uno más), un filtro de Componente
   cuando el formato los tiene (RAS) y, como en ①, la tabla de patógenos que se escoge y su gráfico con los umbrales de
   ESE formato. Las cuentas, en operativo.laboratorio.test.js.
   ============================================================ */
const MICA5 = (fecha, formato, extra = {}) => ({ _SheetOrigin: 'Microbiología', 'Fecha muestreo': fecha, Departamento: 'Maduración', Formato: formato, ...extra });
const AGUA5 = [
  MICA5('10/09/2026', 'Maduración · RAS', { Componente: 'Colector', 'V.Totales UFC': '800' }),
  MICA5('11/09/2026', 'Maduración · RAS', { Componente: 'Salida UV', 'V.Totales UFC': '50', 'Aeromonas UFC': '10' }),
  MICA5('12/09/2026', 'Maduración · RAS', { Componente: 'Colector', 'V.Totales UFC': '1200' }),
  MICA5('12/09/2026', 'Maduración · Agua', { 'Aeromonas UFC': '20000' }),
  MICA5('13/09/2026', 'Maduración · Hisopado', { 'V.Totales UFC': '100' }),
];
const cantAgua = () => vistaLab().querySelector('.mop-agua-cant');
const aguaPat = () => { const l = makeChart.mock.calls.filter(([id]) => id === 'mopAguaPat'); return l.length ? l[l.length - 1][1] : null; };
const umbralesDe = (cfg) => cfg.data.datasets.filter((d) => d.label === 'Moderado' || d.label === 'Elevado').map((d) => d.data[0].y);
describe('Maduración · operativo · 🦠 ③ Agua y RAS: las cantidades por formato (0q·5b)', () => {
  it('🔴 pastillas de formato (con sus muestras), el primero elegido; Componente en RAS; su tabla y su gráfico con los umbrales de RAS', async () => {
    await montar([...PLANTA, ...AGUA5]);
    abrirMicro();
    const p = [...cantAgua().querySelectorAll('[data-mop-aguafmt]')];
    expect(p.map((b) => [b.dataset.mopAguafmt, b.textContent.replace(/\s+/g, ' ').trim(), b.getAttribute('aria-pressed')])).toEqual([
      ['ras', 'RAS 3', 'true'], ['mad-agua', 'Agua 1', 'false'], ['mad-hisopado', 'Hisopado 1', 'false']]);
    expect([...cantAgua().querySelector('[data-mop-aguacomp]').options].map((o) => o.value)).toEqual(['', 'Colector', 'Salida UV']);
    expect([...cantAgua().querySelectorAll('[data-mop-aguapat]')].map((r) => r.dataset.mopAguapat)).toEqual(['totales', 'aero']);
    expect(cantAgua().querySelector('.mop-lab-kpi').textContent).toContain('3 muestras con cifra');
    expect(umbralesDe(aguaPat())).toEqual([500, 1000]);
    expect(cantAgua().textContent).toContain('umbrales de Maduración · RAS');
  });

  it('🔴 otro formato: sin Componente si no los tiene, y los umbrales de SU área; el foco se queda en su pastilla', async () => {
    await montar([...PLANTA, ...AGUA5]);
    abrirMicro();
    click(cantAgua().querySelector('[data-mop-aguafmt="mad-agua"]'));
    expect(cantAgua().querySelector('[data-mop-aguafmt="mad-agua"]').getAttribute('aria-pressed')).toBe('true');
    expect(document.activeElement).toBe(cantAgua().querySelector('[data-mop-aguafmt="mad-agua"]'));
    expect(cantAgua().querySelector('[data-mop-aguacomp]')).toBeNull();
    expect([...cantAgua().querySelectorAll('[data-mop-aguapat]')].map((r) => r.dataset.mopAguapat)).toEqual(['aero']);
    expect(umbralesDe(aguaPat())).toEqual([5000, 10000]);
  });

  it('🔴 el Componente recorta la tabla y el gráfico, y el foco se queda en su select', async () => {
    await montar([...PLANTA, ...AGUA5]);
    abrirMicro();
    cambiar(cantAgua().querySelector('[data-mop-aguacomp]'), 'Colector');
    expect([...cantAgua().querySelectorAll('[data-mop-aguapat]')].map((r) => r.dataset.mopAguapat)).toEqual(['totales']);
    expect(cantAgua().querySelector('.mop-lab-kpi').textContent).toContain('2 muestras con cifra');
    expect(document.activeElement).toBe(cantAgua().querySelector('[data-mop-aguacomp]'));
  });

  it('🔴 un patógeno se escoge con el ratón o con Intro, y el foco se queda en su fila', async () => {
    await montar([...PLANTA, ...AGUA5]);
    abrirMicro();
    click(cantAgua().querySelector('[data-mop-aguapat="aero"]'));
    expect(cantAgua().querySelector('[data-mop-aguapat="aero"]').getAttribute('aria-pressed')).toBe('true');
    expect(document.activeElement).toBe(cantAgua().querySelector('[data-mop-aguapat="aero"]'));
    expect(cantAgua().querySelector('.mop-micpat-graf h5').textContent).toContain('Aeromonas');
    cantAgua().querySelector('[data-mop-aguapat="totales"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(cantAgua().querySelector('[data-mop-aguapat="totales"]').getAttribute('aria-pressed')).toBe('true');
  });

  it('🔑 los filtros de la ventana también valen aquí: un mes sin agua deja el bloque sin cantidades', async () => {
    await montar([...PLANTA, ...AGUA5, ...LAB5]);
    abrirMicro();
    cambiar(selLab('mes'), '2026-07');
    expect(cantAgua()).toBeNull();
    expect(makeChart.mock.calls.filter(([id]) => id === 'mopAguaPat').length).toBeGreaterThan(0);   // (antes, con septiembre, sí se dibujó)
  });
});

/* ============================================================
   0q·5c (2026-09-27, usuario) · 🦠 ③ Calidad de agua: los VALORES de un parámetro, su rango y su tendencia semanal

   Al escoger un parámetro (su fila; primero el que más sale de rango), sus valores (verde dentro, rojo fuera, gris sin
   rango), la mediana semanal y las rayas del mínimo y el máximo; y un Grupo, «Todos» por defecto (el rango es el mismo
   para todos). Las cuentas, en operativo.laboratorio.test.js.
   ============================================================ */
const CALQ = (fecha, extra) => ({ _SheetOrigin: 'Calidad de Agua', 'Fecha muestreo': fecha, Departamento: 'Maduración', ...extra });
const CAL5 = [
  CALQ('10/09/2026', { Formato: 'Maduración · RAS', Componente: 'Colector', pH: '9', Alcalinidad: '130' }),
  CALQ('12/09/2026', { Formato: 'Maduración · RAS', Componente: 'Colector', pH: '8', Alcalinidad: '135', Nitrito: '0.1' }),
  CALQ('14/09/2026', { Formato: 'Maduración · Agua', Sala: 'Sala 2', pH: '7', Alcalinidad: '100' }),
  CALQ('15/09/2026', { Formato: 'Maduración · RAS', Componente: 'Salida UV', Alcalinidad: '140', 'S‰': '32', Nitrito: '0' }),
];
const calPar = () => vistaLab().querySelector('.mop-cal-par');
const grafCal = () => { const l = makeChart.mock.calls.filter(([id]) => id === 'mopCalPar'); return l.length ? l[l.length - 1][1] : null; };
const etiquetas = (cfg) => cfg.data.datasets.map((d) => d.label);
describe('Maduración · operativo · 🦠 ③ calidad de agua por parámetro (0q·5c)', () => {
  it('🔴 la tabla de parámetros (el que más sale de rango primero) y su gráfico: valores, mediana semanal y las dos rayas del rango', async () => {
    await montar([...PLANTA, ...CAL5]);
    abrirMicro();
    expect([...calPar().querySelectorAll('[data-mop-calpar]')].map((r) => r.dataset.mopCalpar)).toEqual(['ph', 'alc', 'nitrito', 'sal']);
    expect(calPar().querySelector('[data-mop-calpar="ph"]').getAttribute('aria-pressed')).toBe('true');
    expect(calPar().querySelector('[data-mop-calpar="sal"]').textContent).toContain('sin rango');
    expect(calPar().querySelector('.mop-lab-kpi').textContent.replace(/\s+/g, ' ')).toContain('3 muestras · mediana 8 · de 7 a 9 · 2 fuera de rango');
    const cfg = grafCal();
    expect(cfg.options.scales.y.type || 'linear').toBe('linear');
    expect(etiquetas(cfg)).toEqual(['Muestras', 'Mediana semanal', 'Mínimo', 'Máximo']);
    const [mu, , mi, ma] = cfg.data.datasets;
    expect([mi.data[0].y, ma.data[0].y]).toEqual([7.5, 8.5]);
    // El eje abarca los valores y el rango, con un 5 % de margen: de 7 a 9 → 6,9 a 9,1.
    expect([cfg.options.scales.y.min, cfg.options.scales.y.max].map((v) => Math.round(v * 100) / 100)).toEqual([6.9, 9.1]);
    expect(mu.data.map((p) => p.y)).toEqual([9, 8, 7]);
    expect(mu.pointBackgroundColor).toEqual(['#e8303e', '#1ec86a', '#e8303e']);
    expect(cfg.options.plugins.tooltip.callbacks.label({ dataset: mu, raw: mu.data[0] })).toBe('9 · FUERA del rango');
  });

  it('🔴 un parámetro con un solo límite dibuja sólo esa raya; y el foco se queda en su fila', async () => {
    await montar([...PLANTA, ...CAL5]);
    abrirMicro();
    click(calPar().querySelector('[data-mop-calpar="nitrito"]'));
    expect(document.activeElement).toBe(calPar().querySelector('[data-mop-calpar="nitrito"]'));
    expect(etiquetas(grafCal())).toEqual(['Muestras', 'Mediana semanal', 'Máximo']);
    // Visto en Chrome (TAN): el margen del eje no baja de 0 si ningún valor es negativo.
    expect(grafCal().options.scales.y.min).toBe(0);
  });

  it('🔴 sin rango: puntos grises, sin rayas, y la leyenda lo dice', async () => {
    await montar([...PLANTA, ...CAL5]);
    abrirMicro();
    click(calPar().querySelector('[data-mop-calpar="sal"]'));
    const cfg = grafCal();
    expect(etiquetas(cfg)).toEqual(['Muestras', 'Mediana semanal']);
    expect(cfg.data.datasets[0].pointBackgroundColor).toEqual(['#90a4ae']);
    const ley = cfg.options.plugins.legend.labels.generateLabels({ data: cfg.data, isDatasetVisible: () => true });
    expect(ley[0].text).toBe('Muestras (sin rango)');
  });

  it('🔴 el Grupo recorta la tabla y el gráfico, y el foco se queda en su select; con el teclado también se escoge', async () => {
    await montar([...PLANTA, ...CAL5]);
    abrirMicro();
    expect([...calPar().querySelector('[data-mop-calgrupo]').options].map((o) => o.value)).toEqual(['', 'Colector', 'Sala 2', 'Salida UV']);
    cambiar(calPar().querySelector('[data-mop-calgrupo]'), 'Colector');
    expect(document.activeElement).toBe(calPar().querySelector('[data-mop-calgrupo]'));
    expect(calPar().querySelector('[data-mop-calpar="ph"]').cells[1].textContent).toBe('2');
    calPar().querySelector('[data-mop-calpar="alc"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(calPar().querySelector('[data-mop-calpar="alc"]').getAttribute('aria-pressed')).toBe('true');
  });
});

/* ============================================================
   0q·6 (2026-09-27, usuario) · 🧬 Biomol · reproductores: sus PROPIOS filtros, la prevalencia POR LOTE y la tendencia de
   UN patógeno con sus muestras

   La misma barra que Microbiología sobre todo el registro; una tabla lote × patógeno sombreada por su %; y la tendencia
   semanal del patógeno escogido en la tabla de prevalencia (por defecto el más prevalente): barras de muestras analizadas
   y la línea del % de positivos, con las semanas de menos de 5 muestras en hueco («pocas muestras»).
   ============================================================ */
const BIOR = (fecha, lugar, extra = {}) => ({ _SheetOrigin: 'Biomol', Fecha: fecha, Lugar: lugar, 'Estadío': 'Reproductores', Piscina: 'P557', Sexo: 'Hembra', Tanque: 'Tq 1', ...extra });
const BIO6 = [
  BIOR('01/09/2026', 'Sala 3', { 'Código': 'Lote BN', Piscina: 'P554/556', IHHNV: 'Positivo', WSSV: 'Negativo' }),
  BIOR('02/09/2026', 'Sala 3', { 'Código': 'Lote BN', Sexo: 'Macho', IHHNV: 'Negativo' }),
  BIOR('09/09/2026', 'Sala 1', { 'Código': 'Lote BO', Piscina: 'P553', IHHNV: 'Negativo', EHP: 'Positivo' }),
  BIOR('10/09/2026', 'Sala 1', { 'Código': 'Lote BO', Piscina: 'P553', IHHNV: 'Negativo' }),
  BIOR('16/09/2026', 'Chongón', { Piscina: '', IHHNV: 'Positivo' }),
  BIOR('05/07/2026', 'Sala 3', { 'Código': 'Lote BN', IHHNV: 'Positivo' }),
];
const abrirBiomol = async () => {
  click(root.querySelector('[data-mop-sub="biomol"]'));
  await vi.waitFor(() => expect(root.querySelector('[data-mop-lab-panel] [data-mop-labf]')).not.toBeNull());
};
const tendBio = () => { const l = makeChart.mock.calls.filter(([id]) => id === 'mopLabTend'); return l.length ? l[l.length - 1][1] : null; };
describe('Maduración · operativo · 🧬 Biomol: sus filtros, por lote y la tendencia de un patógeno (0q·6)', () => {
  it('🔴 la barra de filtros de la ventana, sobre TODO el registro (la de julio entra)', async () => {
    await montar([...PLANTA, ...BIO6]);
    await abrirBiomol();
    expect([...vistaLab().querySelectorAll('[data-mop-labf]')].map((s) => s.dataset.mopLabf)).toEqual(['mes', 'lote', 'sala', 'piscina', 'sexo']);
    expect(kpiRep()).toContain('6 muestras');
    expect([...selLab('mes').options].map((o) => o.textContent)).toEqual(['Todo el registro', 'julio 2026', 'septiembre 2026']);
    expect(vistaLab().querySelector('.mop-lab-per').textContent).toContain('combinada');
    expect(vistaLab().textContent).not.toContain('con los filtros del tablero');
  });

  it('🔴 empieza con la sala del tablero; la piscina combinada cuenta en las dos', async () => {
    await montar([...PLANTA, ...BIO6]);
    marcar('sala', 'Sala 1');
    await abrirBiomol();
    expect(selLab('sala').querySelector('option[selected]').value).toBe('Sala 1');
    expect(kpiRep()).toContain('2 muestras');
    cambiar(selLab('sala'), '');
    cambiar(selLab('piscina'), 'Piscina 556');
    expect(kpiRep()).toContain('1 muestras');
  });

  it('🔴 A27 · la tabla por piscina agrupa como el filtro: la combinada en sus dos filas, y lo dice', async () => {
    await montar([...PLANTA, ...BIO6]);
    await abrirBiomol();
    const h = [...vistaLab().querySelectorAll('h5.mop-lab-h5')].find((x) => x.textContent.startsWith('Por piscina de origen'));
    expect(h.textContent).toContain('una combinada («P554/556») cuenta en las dos');
    const filas = [...h.nextElementSibling.querySelectorAll('tbody tr')].map((tr) => [tr.cells[0].textContent.trim(), tr.cells[1].textContent.trim()]);
    expect(filas).toEqual([['(sin piscina)', '1'], ['Piscina 553', '2'], ['Piscina 554', '1'], ['Piscina 556', '1'], ['Piscina 557', '2']]);
  });

  it('🔴 la prevalencia por lote: lote × patógeno, cada celda sombreada por su %; la muestra sin lote, aparte', async () => {
    await montar([...PLANTA, ...BIO6]);
    await abrirBiomol();
    const filas = [...vistaLab().querySelectorAll('.mop-bio-lotes tbody tr')];
    expect(filas.map((tr) => [tr.cells[0].textContent, tr.cells[1].textContent])).toEqual([['BN', '3'], ['BO', '2'], ['(sin lote)', '1']]);
    const ihhnv = [...vistaLab().querySelectorAll('.mop-bio-lotes thead th')].findIndex((th) => th.textContent === 'IHHNV');
    expect(filas[0].cells[ihhnv].textContent).toBe('2/3');
    expect(filas[0].cells[ihhnv].classList.contains('mop-bio-p4')).toBe(true);
    expect(filas[1].cells[ihhnv].textContent).toBe('0/2');
    expect(filas[1].cells[ihhnv].classList.contains('mop-bio-p0')).toBe(true);
  });

  it('🔴 la tendencia es de UN patógeno (por defecto el más prevalente): barras de muestras y la línea del %, con «pocas muestras» en hueco', async () => {
    await montar([...PLANTA, ...BIO6]);
    await abrirBiomol();
    expect(vistaLab().querySelector('[data-mop-biopat="EHP"]').getAttribute('aria-pressed')).toBe('true');
    click(vistaLab().querySelector('[data-mop-biopat="IHHNV"]'));
    expect(document.activeElement).toBe(vistaLab().querySelector('[data-mop-biopat="IHHNV"]'));
    expect(vistaLab().textContent).toContain('Tendencia semanal · IHHNV');
    const cfg = tendBio();
    expect(cfg.data.datasets.map((d) => d.label)).toEqual(['Muestras analizadas', '% positivos']);
    expect(cfg.data.labels[0]).toBe('29/06');
    expect(cfg.data.labels.at(-1)).toBe('14/09');
    const [n, p] = cfg.data.datasets;
    const i = cfg.data.labels.indexOf('31/08');
    expect([n.data[i], p.data[i]]).toEqual([2, 50]);
    expect(p.pointBackgroundColor[i]).toBe('transparent');
    expect(p.data[cfg.data.labels.indexOf('06/07')]).toBe(null);
    expect(p.tooltip.callbacks.label({ dataIndex: i, raw: 50 })).toBe('% positivos: 50 % (1 de 2) · pocas muestras');
    expect(cfg.options.scales.y2.position).toBe('right');
    expect([n.yAxisID, p.yAxisID], 'las muestras en su eje (derecha); el %, de 0 a 100').toEqual(['y2', 'y']);
  });

  it('🔴 con el teclado (Intro) también se escoge el patógeno', async () => {
    await montar([...PLANTA, ...BIO6]);
    await abrirBiomol();
    vistaLab().querySelector('[data-mop-biopat="IHHNV"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(vistaLab().querySelector('[data-mop-biopat="IHHNV"]').getAttribute('aria-pressed')).toBe('true');
  });
});

/* ============================================================
   0q·7 (2026-09-27, usuario) · 🧬 Biomol: Maduración POR TIPO DE MUESTRA

   En la ventana de Biomol, una tabla tipo × patógeno (Heces, Branquias, Pleópodo, Agua, Hisopado; los que aún no tienen
   muestras, dichos) y una franja semanal con las muestras de cada tipo y cuántas salieron positivas; con los filtros de la
   ventana. Las cuentas, en operativo.laboratorio.test.js (y las reglas del tejido, en biomolecular/tejidos.test.js).
   ============================================================ */
const BIO7 = [
  BIOR('15/09/2026', 'Sala 3', { 'Código': 'Lote BN', Otros: 'Branquias', IHHNV: 'Positivo' }),
  BIOR('22/09/2026', 'Sala 4', { 'Estadío': '', Otros: 'Heces', BP: 'Positivo', EHP: 'Negativo' }),
  BIOR('22/09/2026', 'Chongón', { Otros: 'Pleópodo', IHHNV: 'Negativo' }),
  BIOR('22/09/2026', 'Sala 3', { Otros: 'Calamar (Funda en uso)', IHHNV: 'Negativo' }),
];
const tejidos = () => vistaLab().querySelector('.mop-bio-tejidos');
const franja = () => vistaLab().querySelector('.mop-bio-franja');
describe('Maduración · operativo · 🧬 Biomol por tipo de muestra (0q·7)', () => {
  it('🔴 la tabla tipo × patógeno: los cinco tipos; el que no tiene muestras lo dice; las celdas, sombreadas', async () => {
    await montar([...PLANTA, ...BIO7]);
    await abrirBiomol();
    const filas = [...tejidos().querySelectorAll('tbody tr')];
    expect(filas.map((tr) => tr.cells[0].textContent)).toEqual(['Heces', 'Branquias', 'Pleópodo', 'Agua', 'Hisopado']);
    const cols = [...tejidos().querySelectorAll('thead th')].map((th) => th.textContent);
    expect(cols).toEqual(['Tipo de muestra', 'Muestras', 'IHHNV', 'BP', 'EHP']);
    expect(filas[0].cells[1].textContent).toBe('1');
    expect(filas[0].cells[cols.indexOf('BP')].textContent).toBe('1/1');
    expect(filas[0].cells[cols.indexOf('BP')].classList.contains('mop-bio-p4')).toBe(true);
    expect(filas[1].cells[cols.indexOf('IHHNV')].textContent).toBe('1/1');
    expect(filas[3].textContent).toContain('aún sin muestras');
  });

  it('🔴 la franja semanal: las semanas, los tipos con muestras, y «muestras · positivas»', async () => {
    await montar([...PLANTA, ...BIO7]);
    await abrirBiomol();
    expect([...franja().querySelectorAll('thead th')].map((th) => th.textContent)).toEqual(['Semana', 'Heces', 'Branquias', 'Pleópodo']);
    const filas = [...franja().querySelectorAll('tbody tr')];
    expect(filas.map((tr) => tr.cells[0].textContent)).toEqual(['14/09', '21/09']);
    expect(filas[1].cells[1].textContent.replace(/\s+/g, ' ').trim()).toBe('1 · 1 +');
    expect(filas[1].cells[3].textContent.trim()).toBe('1');
    expect(filas[0].cells[1].textContent.trim()).toBe('—');
  });

  it('🔴 sigue los filtros de la ventana: con la Sala 4, sólo las heces', async () => {
    await montar([...PLANTA, ...BIO7]);
    await abrirBiomol();
    cambiar(selLab('sala'), 'Sala 4');
    const filas = [...tejidos().querySelectorAll('tbody tr')];
    expect(filas[0].cells[1].textContent).toBe('1');
    expect(filas[1].textContent).toContain('aún sin muestras');
  });

  it('🔑 sin ninguna muestra de tejido, lo dice', async () => {
    await montar([...PLANTA, ...BIO6]);
    await abrirBiomol();
    expect(tejidos()).toBeNull();
    expect(vistaLab().textContent).toContain('Aún no hay muestras de Heces, Branquias, Pleópodo, Agua ni Hisopado');
  });
});

/* 0r·1 (2026-09-28, usuario) · 🌊 Mareas de Larvicultura, en el tablero: junto a 🦠 y 🧬, con sus vistas y el MISMO código
   (supervisor/mareas.js). El tablero se repinta entero en cada clic: no debe perder lo elegido. 2 (2026-09-29, usuario) ·
   era un modal; es una sub-vista más. */
describe('Maduración · operativo · 🌊 Mareas, como en Larvicultura (0r·1)', () => {
  const MAR = (fecha, fase, ilum, tipo) => ({ _SheetOrigin: 'Marea', Fecha: fecha, 'Fase Lunar': fase, '%Iluminación': ilum, 'Tipo de Marea': tipo,
    'Pleamar 1': '03:10', 'Altura P1 (m)': '2.1', 'Bajamar 1': '09:20', 'Altura B1 (m)': '0.3',
    'Pleamar 2': '15:30', 'Altura P2 (m)': '2.0', 'Bajamar 2': '21:40', 'Altura B2 (m)': '0.4' });
  /* Dos días ANTES de hoy (19/09): entra en el último, y sin el reloj en marcha del día de hoy. */
  const MAREA = [MAR('17/09/2026', 'Cuarto creciente', '48', 'Muerta'), MAR('18/09/2026', '<img src=x onerror=alert(1)>', '58', 'Muerta')];
  const modal = () => root.querySelector('[data-mareas-panel]');
  const boton = () => root.querySelector('.mc-subnav [data-mop-sub="mareas"]');
  const modo = (m) => modal().querySelector(`[data-mareamode="${m}"]`);
  const dia = () => modal().querySelector('[data-marea-daysel] option[selected]').value;

  it('🔴 2 · 🌊 Mareas es la última pastilla de la sub-nav; su contenido, en el sitio (sin ventana) y sólo en ella', async () => {
    await montar([...PLANTA, ...MAREA]);
    expect([...root.querySelectorAll('.mc-subnav [data-mop-sub]')].pop()).toBe(boton());
    expect(modal()).toBeNull();
    click(boton());
    expect(boton().classList.contains('is-on')).toBe(true);
    expect(modal().closest('.mc-body > .mc-card'), 'en una tarjeta, como las demás sub-vistas').not.toBeNull();
    expect([root.querySelector('#svMareasModal, .sv-modal, [data-mareas-close]'), document.body.classList.contains('modal-open')]).toEqual([null, false]);
    click(root.querySelector('[data-mop-sub="tanques"]'));
    expect(modal()).toBeNull();
  });

  it('🔴 entra en Día (el último día con marea: ola, luna y lecturas); Mes cambia el cuerpo; SIN Correlación; lo del Sheet, escapado', async () => {
    await montar([...PLANTA, ...MAREA]);
    click(boton());
    /* Día y Mes, de Larvicultura; 0r·2 añadió «🦐 Cópulas» (sus pruebas, más abajo). 1-A (2026-09-28, usuario): «Correlación»
       se quita en Maduración («eso lo veo más para Larvicultura»); Larvicultura la conserva. 0v·1 (2026-09-29, usuario):
       «🗓 Calendario» entre Mes y Cópulas (sus pruebas, más abajo). */
    expect([...modal().querySelectorAll('[data-mareamode]')].map((b) => b.dataset.mareamode)).toEqual(['dia', 'mes', 'cal', 'copulas']);
    expect(modo('dia').classList.contains('is-active')).toBe(true);
    expect(modal().querySelector('.sv-marea-grid .sv-marea-wave')).not.toBeNull();
    expect(modal().querySelectorAll('.sv-marea-table tbody tr')).toHaveLength(4);
    expect(dia()).toBe('2026-09-18');
    expect(modal().querySelector('img')).toBeNull();
    expect(modal().querySelector('.sv-marea-moon-name').textContent).toBe('<img src=x onerror=alert(1)>');
    click(modo('mes'));
    expect(modal().querySelectorAll('.sv-marea-stat')).toHaveLength(6);
    expect(makeChart.mock.calls.map(([id]) => id)).toEqual(expect.arrayContaining(['mareaTrendChart', 'mareaDonutChart']));
    expect(modo('corr'), 'Maduración no lleva «Correlación»').toBeNull();
    const { mareasModalHTML } = await import('../supervisor/mareas.js');
    expect(mareasModalHTML(), 'Larvicultura sí').toContain('data-mareamode="corr"');
  });

  it('🔴 lo elegido sigue ahí aunque el tablero se repinte (otra pintada de la vista, como la de un dato nuevo)', async () => {
    await montar([...PLANTA, ...MAREA]);
    click(boton());
    click(modal().querySelector('[data-marea-day="2026-09-17"]'));
    expect(dia()).toBe('2026-09-17');
    operativoView(root);
    expect(dia(), 'el repintado no le cambia el día').toBe('2026-09-17');
    click(modo('mes'));
    operativoView(root);
    expect(modo('mes').classList.contains('is-active')).toBe(true);
    expect(modal().querySelectorAll('.sv-marea-stat')).toHaveLength(6);
    click(boton());
    expect(modo('mes').classList.contains('is-active'), 'pulsar la pastilla en la que ya se está no lo borra').toBe(true);
  });

  it('🔴 2 · salir suelta sus gráficos; al volver a entrar empieza en Día', async () => {
    await montar([...PLANTA, ...MAREA]);
    click(boton());
    click(modo('mes'));
    const { destroyAllCharts } = await import('../../core/charts.js');
    destroyAllCharts.mockClear();
    click(root.querySelector('[data-mop-sub="bajas"]'));
    expect(destroyAllCharts).toHaveBeenCalled();
    click(boton());
    expect(modo('dia').classList.contains('is-active')).toBe(true);
    expect(modal().querySelector('.sv-marea-grid')).not.toBeNull();
    expect(dia()).toBe('2026-09-18');
  });

  it('🔑 sin la hoja Marea, lo dice (y no se rompe)', async () => {
    await montar(PLANTA);
    click(boton());
    expect(modal().textContent).toContain('No hay datos de mareas cargados');
  });

  it('🔑 2 · con el día de HOY, el reloj de la ola sigue en marcha también fuera de una ventana', async () => {
    vi.useRealTimers();   // el reloj de beforeEach sólo finge la fecha: se rehace con los intervalos
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
    vi.setSystemTime(new Date(2026, 8, 19, 10, 0, 0));
    await montar([...PLANTA, ...MAREA, MAR('19/09/2026', 'Cuarto creciente', '60', 'Muerta')]);
    click(boton());
    expect(dia()).toBe('2026-09-19');
    const ola = () => modal().querySelector('#mareaWaveHost');
    ola().innerHTML = 'X';
    vi.advanceTimersByTime(60000);
    expect(ola().innerHTML, 'al minuto, la ola se vuelve a dibujar').not.toBe('X');
  });
});

/* 0r·2 (2026-09-28, usuario) · la pestaña «🦐 Cópulas» del modal de Mareas: las cópulas de los partes de Tanques frente a la
   marea y la fase lunar, con la regla del Saldo (Σ cópulas ÷ Σ hembras del libro al cierre del día), TODO el registro y sus
   filtros propios (sala y «sólo en producción»). Las cifras las prueba operativo.mareas.test.js; aquí, que lleguen.
   · 15/09 (Viva, Luna nueva): Sala 1 · 1 (22 ♀) 2 cópulas; Sala 2 · 16 (8 ♀: QA llegó el 11/09, en cuarentena) 0.
   · 16/09 (Viva, Creciente): Sala 1 · 1 el parte de PLANTA, sin cópulas; Sala 4 · 1 (8 ♀ de QB, en cuarentena) 1.
   · 17/09 (Muerta, Creciente): Sala 1 · 1, 3 cópulas.
   · 18/09 (Muerta): el parte de Sala 1 · 1 SIN cópulas y ninguno más: hueco del registro, fuera (y se dice). */
const MAR_COP = (fecha, fase, ilum, tipo, amp) => ({ _SheetOrigin: 'Marea', Fecha: fecha, 'Fase Lunar': fase, '%Iluminación': ilum,
  'Tipo de Marea': tipo, 'Amplitud (m)': amp, 'Pleamar 1': '03:10', 'Altura P1 (m)': '2.1', 'Bajamar 1': '09:20', 'Altura B1 (m)': '0.3' });
const COP_MAREA = [
  TQ('15/09/2026', 'Sala 1', 1, { 'Cópulas': '2' }),
  TQ('15/09/2026', 'Sala 2', 16, { 'Cópulas': '0' }),
  TQ('16/09/2026', 'Sala 4', 1, { 'Cópulas': '1' }),
  TQ('17/09/2026', 'Sala 1', 1, { 'Cópulas': '3' }),
  TQ('18/09/2026', 'Sala 1', 1, { 'Cópulas': '' }),
  MAR_COP('15/09/2026', 'Luna nueva', '2', 'Viva', '2.0'),
  MAR_COP('16/09/2026', 'Creciente', '8', 'Viva', '1.9'),
  MAR_COP('17/09/2026', 'Creciente', '15', 'Muerta', '1.2'),
  MAR_COP('18/09/2026', 'Cuarto creciente', '22', 'Muerta', '1.1'),
];
describe('Maduración · operativo · 🦐 cópulas × marea × luna, en 🌊 Mareas (0r·2)', () => {
  const modal = () => root.querySelector('[data-mareas-panel]');
  const entrar = () => click(root.querySelector('.mc-subnav [data-mop-sub="mareas"]'));
  const abrirCop = () => {
    entrar();
    click(modal().querySelector('[data-mareamode="copulas"]'));
  };
  const chips = () => [...modal().querySelectorAll('.mop-marcop-cifras .sv-marea-stat')].map((c) =>
    [c.querySelector('.sv-marea-stat-l').textContent, c.querySelector('.sv-marea-stat-v').textContent, (c.querySelector('.sv-marea-stat-s') || { textContent: '' }).textContent]);
  const prod = () => modal().querySelector('[data-mop-marcop="prod"]');
  const sala = () => modal().querySelector('[data-mop-marcop="sala"]');
  const selCop = (k) => modal().querySelector(`[data-mop-marcop="${k}"]`);
  /* 1-A · lo que antes decía la nota (definiciones y lo que se deja fuera) va ahora en el ⓘ. */
  const info = () => modal().querySelector('.mop-marcop-info').textContent;
  const marcar = (v) => { prod().checked = v; prod().dispatchEvent(new Event('change', { bubbles: true })); };

  it('🔴 la pestaña va tras «Mes» y sólo en Maduración (Larvicultura no la tiene; 1-A · Maduración, sin «Correlación»)', async () => {
    await montar([...PLANTA, ...COP_MAREA]);
    entrar();
    /* 0v·1 · «🗓 Calendario» va entre Mes y Cópulas. */
    expect([...modal().querySelectorAll('[data-mareamode]')].map((b) => b.dataset.mareamode)).toEqual(['dia', 'mes', 'cal', 'copulas']);
    expect(modal().querySelector('[data-mareamode="copulas"]').textContent).toBe('🦐 Cópulas');
    const { mareasModalHTML } = await import('../supervisor/mareas.js');
    expect(mareasModalHTML()).not.toContain('copulas');
  });

  it('🔴 toda la granja: Viva y Muerta (Σ ÷ Σ), las r con su umbral; los meses de arriba no aplican', async () => {
    await montar([...PLANTA, ...COP_MAREA]);
    abrirCop();
    expect(modal().querySelector('[data-mareamode="copulas"]').classList.contains('is-active')).toBe(true);
    expect(chips()[0], '(2 + 0 + 0 + 1) ÷ (22 + 8 + 22 + 8)').toEqual(['Marea viva', '5,0 %', '2 días']);
    expect(chips()[1], 'el 18/09, hueco, no cuenta').toEqual(['Marea muerta', '13,6 %', '1 día']);
    expect(info()).toContain('1 día sin ninguna cópula registrada en la granja (hueco del registro), fuera');
    expect([chips()[2][0], chips()[2][2]]).toEqual(['r con la amplitud', 'umbral ±1,15']);
    expect([chips()[3][0], chips()[3][2]]).toEqual(['r con la iluminación', 'umbral ±1,15']);
    /* 1-A (2026-09-28, usuario) · ninguna frase de conclusión: las cifras se recalculan con cada parte. */
    expect([modal().querySelector('.mop-marcop-lectura'), modal().querySelector('.mop-marcop-nota')]).toEqual([null, null]);
    expect(modal().querySelector('.mop-marcop').textContent).not.toMatch(/Posible relación|ruido|confírmalo|Pocos días/);
    expect([...modal().querySelectorAll('[data-marea-month]')].every((b) => b.disabled), 'los meses, inertes').toBe(true);
    expect(modal().querySelector('.mop-marcop .mop-lab-per').textContent).toContain('3 días');
    const fases = [...modal().querySelectorAll('.mop-marcop-fases tbody tr')];
    expect([...modal().querySelectorAll('.mop-marcop-fases thead th')].map((th) => th.textContent)).toEqual(['Fase lunar', 'Días', 'Cópulas', '% de cópulas']);
    expect(fases.map((tr) => tr.cells[0].textContent)).toEqual(['Luna nueva', 'Creciente', 'Cuarto creciente', 'Gibosa creciente', 'Luna llena', 'Gibosa menguante', 'Cuarto menguante', 'Menguante']);
    expect([...fases[0].cells].slice(1).map((c) => c.textContent)).toEqual(['1', '2', '6,7 %']);
    expect([...fases[1].cells].slice(1).map((c) => c.textContent), '1-A · la cantidad antes del %').toEqual(['2', '4', '7,7 %']);
    expect(fases[2].cells[3].textContent, 'el Cuarto creciente sólo tenía el hueco').toBe('—');
    const g = makeChart.mock.calls.filter(([id]) => id === 'mopMarCop').pop()[1];
    expect(g.data.labels).toEqual(['15/09', '16/09', '17/09']);
    expect(g.data.datasets[0].data.map((v) => Math.round(v * 100) / 100)).toEqual([6.67, 3.33, 13.64]);
    expect(g.data.datasets[1].data).toEqual([2, 1.9, 1.2]);
    expect(g.data.datasets[0].backgroundColor, 'oscuras con marea viva, claras con muerta').toEqual(['#00838f', '#00838f', '#80cbc4']);
  });

  it('🔴 con datos nuevos (otra pintada del tablero con otro libro), la pestaña cuenta de nuevo; al pasar a «Día» suelta su gráfico', async () => {
    await montar([...PLANTA, ...COP_MAREA]);
    abrirCop();
    expect(chips()[1][1]).toBe('13,6 %');
    store.globalData = [...PLANTA, ...COP_MAREA, TQ('17/09/2026', 'Sala 4', 1, { 'Cópulas': '5' })];
    operativoView(root);
    expect(chips()[1], 'el 17/09: (3 + 5) ÷ (22 + 8)').toEqual(['Marea muerta', '26,7 %', '1 día']);
    const { destroyChart } = await import('../../core/charts.js');
    destroyChart.mockClear();
    click(modal().querySelector('[data-mareamode="dia"]'));
    expect(destroyChart.mock.calls.map(([id]) => id)).toContain('mopMarCop');
  });

  it('🔴 sus filtros: «sólo en producción» y la sala; lo que dejan fuera se dice; siguen tras un repintado', async () => {
    await montar([...PLANTA, ...COP_MAREA]);
    abrirCop();
    marcar(true);
    /* Fuera la Sala 2 el 15/09 (QA, en cuarentena en esa sala). La Sala 4 el 16/09 SÍ cuenta: la cópula de QB ese día termina su
       cuarentena (regla del libro: la primera cópula). (2 + 0 + 1) ÷ (22 + 22 + 8). */
    expect(chips()[0]).toEqual(['Marea viva', '5,8 %', '2 días']);
    expect(info()).toContain('1 parte de un tanque con algún lote fuera de producción, fuera');
    expect(prod().hasAttribute('checked')).toBe(true);
    operativoView(root);
    expect(modal().querySelector('[data-mareamode="copulas"]').classList.contains('is-active'), 'el repintado no la cambia').toBe(true);
    expect([prod().hasAttribute('checked'), chips()[0][1]]).toEqual([true, '5,8 %']);
    marcar(false);
    expect([...sala().options].map((o) => o.value)).toEqual(['', 'Sala 1', 'Sala 2', 'Sala 4']);
    cambiar(sala(), 'Sala 2');
    expect(sala().querySelector('option[selected]').value).toBe('Sala 2');
    expect(chips()[0]).toEqual(['Marea viva', '0,0 %', '1 día']);
    expect(chips()[1]).toEqual(['Marea muerta', '—', '0 días']);
  });

  it('🔑 al volver a entrar en 🌊: en Día y sin los filtros de la pestaña', async () => {
    await montar([...PLANTA, ...COP_MAREA]);
    abrirCop();
    cambiar(sala(), 'Sala 1');
    marcar(true);
    click(root.querySelector('.mc-subnav [data-mop-sub="estado"]'));
    entrar();
    expect(modal().querySelector('[data-mareamode="dia"]').classList.contains('is-active')).toBe(true);
    click(modal().querySelector('[data-mareamode="copulas"]'));
    expect([prod().hasAttribute('checked'), (sala().querySelector('option[selected]') || sala().options[0]).value]).toEqual([false, '']);
  });

  /* 2 · en dos pruebas: la sub-nav la cablea la PRIMERA vista montada en un `root`, así que un segundo `montar` en el mismo
     `root` seguiría pulsando la del módulo anterior (con sus datos). */
  it('🔑 sin partes con hembras, lo dice', async () => {
    await montar([...PLANTA.filter((r) => !('Machos muertos' in r)), ...COP_MAREA.filter((r) => r._SheetOrigin === 'Marea')]);
    abrirCop();
    expect(modal().querySelector('.mop-marcop-vacio').textContent).toBe('Sin días con cópulas y marea con estos filtros.');
    expect(modal().querySelector('#mopMarCop')).toBeNull();
  });

  it('🔑 sin hoja Marea, el aviso de 🌊', async () => {
    await montar([...PLANTA, ...COP_MAREA.filter((r) => r._SheetOrigin !== 'Marea')]);
    abrirCop();
    expect(modal().textContent).toContain('No hay datos de mareas cargados');
  });

  it('🔴 1-A · Mes, Lote, Código genético y Fase lunar filtran; la fase RESALTA sus días y su fila', async () => {
    await montar([...PLANTA, ...COP_MAREA]);
    abrirCop();
    expect([...selCop('mes').options].map((o) => o.value)).toEqual(['', '2026-09']);
    expect([...selCop('lote').options].map((o) => o.value)).toEqual(['', 'QA', 'QB', 'QC', 'QD']);
    expect([...selCop('codigo').options].map((o) => o.value)).toEqual(['', 'CA', 'CB']);
    cambiar(selCop('lote'), 'QB');
    expect(chips()[0], 'sólo la Sala 4 el 16/09: 1 ÷ 8').toEqual(['Marea viva', '12,5 %', '1 día']);
    expect(chips()[1]).toEqual(['Marea muerta', '—', '0 días']);
    cambiar(selCop('lote'), '');
    cambiar(selCop('codigo'), 'CA');
    expect(chips()[0], 'los tanques con CA: (2 + 0 + 1) ÷ (22 + 22 + 8)').toEqual(['Marea viva', '5,8 %', '2 días']);
    expect(selCop('codigo').querySelector('option[selected]').value).toBe('CA');
    cambiar(selCop('codigo'), '');
    cambiar(selCop('fase'), 'Creciente');
    expect(modal().querySelector('.mop-marcop-fase-on').cells[0].textContent).toBe('Creciente');
    const g = makeChart.mock.calls.filter(([id]) => id === 'mopMarCop').pop()[1];
    expect(g.data.datasets[0].backgroundColor, 'la Luna nueva del 15/09, apagada').toEqual(['#dfe5e8', '#00838f', '#80cbc4']);
    cambiar(selCop('mes'), '2026-09');
    expect(modal().querySelector('.mop-marcop .mop-lab-per').textContent).toMatch(/^Septiembre 2026 · 3 días/);
  });

  it('🔴 1-A · «Ver: Desoves»: los desoves por 100 ♀ por fase, con los mismos filtros', async () => {
    await montar([...PLANTA, ...COP_MAREA, DES('16/09/2026', 'QB', 1, 1000)]);
    abrirCop();
    cambiar(selCop('var'), 'desoves');
    expect([...modal().querySelectorAll('.mop-marcop-fases thead th')].map((th) => th.textContent)).toEqual(['Fase lunar', 'Días', 'Desoves', 'Desoves por 100 ♀']);
    expect(chips()[0], 'el 16/09: 1 ÷ (22 + 8 + 8) × 100').toEqual(['Marea viva', '2,6', '1 día']);
    cambiar(selCop('lote'), 'QB');
    const creciente = [...modal().querySelectorAll('.mop-marcop-fases tbody tr')].find((tr) => tr.cells[0].textContent === 'Creciente');
    expect([...creciente.cells].slice(1).map((c) => c.textContent), '1 ÷ 8 × 100').toEqual(['1', '1', '12,5']);
    const g = makeChart.mock.calls.filter(([id]) => id === 'mopMarCop').pop()[1];
    expect(g.data.datasets[0].label).toBe('Desoves por 100 ♀');
    expect(info()).toContain('Desoves por 100 ♀ del día');
  });
});

/* 0v·1 (2026-09-29, usuario) · 🗓 el CALENDARIO lunar de 🌊 Mareas (sólo Maduración, entre «📈 Mes» y «🦐 Cópulas», con los
   meses de arriba): el mes de lunes a domingo, cada día con su luna dibujada, su % y su marea (viva/muerta); sin fila en
   «Marea», gris «sin dato» (nada calculado); al pulsar un día, su panel DEBAJO (sin ventana): luna grande, lecturas,
   amplitud, la ola y la granja ese día (cópulas y desoves, con las reglas de 🦐 Cópulas), y «Ver en 📅 Día». Las cifras
   de la granja las prueba operativo.mareas.test.js; aquí, que lleguen. COP_MAREA: marea del 15 al 18/09; hoy, el 19. */
describe('Maduración · operativo · 🗓 el calendario lunar de 🌊 Mareas (0v·1)', () => {
  const panel = () => root.querySelector('[data-mareas-panel]');
  const entrar = () => click(root.querySelector('.mc-subnav [data-mop-sub="mareas"]'));
  const abrirCal = () => { entrar(); click(panel().querySelector('[data-mareamode="cal"]')); };
  const celda = (key) => panel().querySelector(`[data-marea-cal-dia="${key}"]`);
  const det = () => panel().querySelector('.sv-marea-caldet');
  const elegida = () => [...panel().querySelectorAll('[data-marea-cal-dia][aria-pressed="true"]')].map((b) => b.dataset.mareaCalDia);

  it('🔴 la pestaña va entre «📈 Mes» y «🦐 Cópulas», sólo en Maduración; los meses de arriba mandan', async () => {
    await montar([...PLANTA, ...COP_MAREA]);
    entrar();
    expect(panel().querySelector('[data-mareamode="cal"]').textContent).toBe('🗓 Calendario');
    const { mareasModalHTML } = await import('../supervisor/mareas.js');
    expect(mareasModalHTML(), 'Larvicultura no la tiene').not.toContain('data-mareamode="cal"');
    click(panel().querySelector('[data-mareamode="cal"]'));
    expect(panel().querySelector('[data-mareamode="cal"]').classList.contains('is-active')).toBe(true);
    expect(panel().querySelector('.sv-marea-cal')).not.toBeNull();
    expect(panel().querySelector('.sv-marea-mbtn.is-on').disabled, 'el mes no está inerte').toBe(false);
  });

  it('🔴 el mes de lunes a domingo: cada día con su luna, su % y su marea; sin fila, gris «sin dato»; hoy, marcado', async () => {
    await montar([...PLANTA, ...COP_MAREA]);
    abrirCal();
    expect([...panel().querySelectorAll('.sv-marea-cal-sem')].map((x) => x.textContent)).toEqual(['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']);
    const cuadros = [...panel().querySelectorAll('.sv-marea-cal > :not(.sv-marea-cal-sem)')];
    expect(cuadros).toHaveLength(35);
    expect(cuadros[0].classList.contains('sv-marea-cal-v'), 'el lunes 31/08 es de otro mes').toBe(true);
    expect(cuadros[1].querySelector('.sv-marea-cal-n').textContent).toBe('1');
    expect(panel().querySelectorAll('[data-marea-cal-dia]')).toHaveLength(4);
    expect(panel().querySelectorAll('.sv-marea-cal-d.is-sin')).toHaveLength(26);
    const d15 = celda('2026-09-15');
    expect([d15.tagName, d15.getAttribute('type')]).toEqual(['BUTTON', 'button']);
    expect(d15.classList.contains('is-viva')).toBe(true);
    expect(celda('2026-09-17').classList.contains('is-muerta')).toBe(true);
    expect(d15.querySelector('.sv-marea-cal-n').textContent).toBe('15');
    expect(d15.querySelector('svg.sv-marea-moon').getAttribute('width')).toBe('30');
    expect(d15.querySelector('.sv-marea-cal-p').textContent).toBe('2 %');
    expect(d15.querySelector('.sv-marea-cal-f').textContent).toBe('Nueva');
    /* Visto en Chrome (390 px): «C. creciente» y «C. menguante» no caben en una celda de ~39 px y pisaban la de al lado; en
       el móvil el CSS enseña su forma corta (`data-corto`). «Nueva» y «Llena» caben: no la llevan. */
    const f18 = celda('2026-09-18').querySelector('.sv-marea-cal-f');
    expect([f18.textContent, f18.dataset.corto]).toEqual(['C. creciente', 'C. crec.']);
    expect(d15.querySelector('.sv-marea-cal-f').hasAttribute('data-corto')).toBe(false);
    expect(celda('2026-09-16').querySelector('.sv-marea-cal-f'), 'Creciente no es una fase principal').toBeNull();
    expect(d15.getAttribute('aria-label')).toBe('15 de septiembre de 2026: Luna nueva, 2 % de iluminación, marea viva');
    const hoy = panel().querySelector('.sv-marea-cal-d.is-hoy');
    expect([hoy.classList.contains('is-sin'), hoy.querySelector('.sv-marea-cal-n').textContent]).toEqual([true, '19']);
    expect(hoy.textContent).toContain('sin dato');
    expect(hoy.querySelector('svg'), 'sin fila, ninguna luna (nada calculado)').toBeNull();
    const ids = [...panel().querySelectorAll('svg [id]')].map((x) => x.id);
    expect(new Set(ids).size, 'ningún id repetido entre las lunas').toBe(ids.length);
    expect(panel().querySelector('.sv-marea-cal-nota').textContent)
      .toBe('La hoja «Marea» llega hasta el 18/09/2026: los días siguientes salen en gris hasta que se carguen en ella.');
    expect([...panel().querySelectorAll('.sv-marea-cal-ley > span')].map((x) => x.textContent))
      .toEqual(['Marea viva', 'Marea muerta', 'Sin dato en la hoja', 'Hoy']);
  });

  it('🔴 pulsar un día abre su panel debajo: luna, lecturas, amplitud, ola y la granja ese día; «Ver en 📅 Día» va a ese día', async () => {
    /* + un parte del 15/09 en un tanque que el libro tiene VACÍO (Sala 3 · 22): sus cópulas no cuentan, y se dice. */
    await montar([...PLANTA, ...COP_MAREA, DES('15/09/2026', 'QA', 3, 3000), TQ('15/09/2026', 'Sala 3', 22, { 'Cópulas': '1' })]);
    abrirCal();
    expect(elegida(), 'entra en el último día con marea (hoy no tiene)').toEqual(['2026-09-18']);
    expect(det().querySelector('.sv-marea-caldet-granja').textContent, 'el 18/09 nadie registró cópulas').toContain('hueco del registro');
    click(celda('2026-09-15'));
    expect(elegida()).toEqual(['2026-09-15']);
    expect(document.activeElement, 'el foco se queda en el día pulsado').toBe(celda('2026-09-15'));
    expect(det().querySelector('.sv-marea-caldet-t').textContent).toBe('15/09/2026 · Luna nueva · 2 % · Marea viva');
    expect(det().querySelector('svg.sv-marea-moon').getAttribute('width')).toBe('108');
    expect([...det().querySelectorAll('.sv-marea-caldet-ev li')].map((li) => li.textContent))
      .toEqual(['▲ Pleamar 03:10 · 2,10 m', '▼ Bajamar 09:20 · 0,30 m']);
    expect(det().querySelector('.sv-marea-caldet-amp').textContent).toBe('Amplitud 2,00 m');
    expect(det().querySelector('.sv-marea-wave')).not.toBeNull();
    const granja = det().querySelector('.sv-marea-caldet-granja').textContent;
    expect(granja, '3 ÷ (22 + 8 + 8) × 100').toContain('Desoves: 3 (7,9 por 100 ♀)');
    expect(granja, '2 ÷ (22 + 8)').toContain('Cópulas: 6,7 % (2 de 30 ♀ · 2 partes) · 1 parte sin hembras en el libro no cuenta');
    expect(det().closest('.sv-modal, [role="dialog"]'), 'sin ventana').toBeNull();
    click(det().querySelector('[data-marea-ver-dia]'));
    expect(panel().querySelector('[data-mareamode="dia"]').classList.contains('is-active')).toBe(true);
    expect(panel().querySelector('[data-marea-daysel] option[selected]').value).toBe('2026-09-15');
  });

  it('🔴 otro mes de arriba, su calendario; el día elegido pasa a ese mes', async () => {
    await montar([...PLANTA, ...COP_MAREA, MAR_COP('30/08/2026', 'Luna llena', '100', 'Viva', '2.1')]);
    abrirCal();
    click(panel().querySelector('[data-marea-month="2026-08"]'));
    expect(panel().querySelectorAll('.sv-marea-cal > .sv-marea-cal-v'), 'agosto empieza en sábado y acaba en lunes').toHaveLength(5 + 6);
    expect(panel().querySelectorAll('[data-marea-cal-dia]')).toHaveLength(1);
    expect(elegida()).toEqual(['2026-08-30']);
    expect(det().querySelector('.sv-marea-caldet-t').textContent).toBe('30/08/2026 · Luna llena · 100 % · Marea viva');
    expect(celda('2026-08-30').querySelector('.sv-marea-cal-f').textContent).toBe('Llena');
  });

  it('🔴 lo elegido sigue ahí aunque el tablero se repinte', async () => {
    await montar([...PLANTA, ...COP_MAREA]);
    abrirCal();
    click(celda('2026-09-16'));
    operativoView(root);
    expect(panel().querySelector('[data-mareamode="cal"]').classList.contains('is-active')).toBe(true);
    expect(elegida()).toEqual(['2026-09-16']);
  });

  it('🔑 lo del Sheet, escapado (la fase va en el rótulo y el título del día y en su panel; con comillas, no se sale del atributo)', async () => {
    const MALO = '"><img src=x onerror=alert(1)>';
    await montar([...PLANTA, MAR_COP('18/09/2026', MALO, '58', 'Muerta', '1.1')]);
    abrirCal();
    expect(panel().querySelector('img')).toBeNull();
    expect(celda('2026-09-18').getAttribute('aria-label')).toContain(MALO);
    expect(celda('2026-09-18').getAttribute('title')).toContain(MALO);
    expect(det().querySelector('.sv-marea-caldet-t').textContent).toContain(MALO);
  });

  it('🔑 en el móvil no ensancha la página: las siete columnas del mes son minmax(0, 1fr) (la lección de 0u · H1)', async () => {
    const { readFileSync } = await import('node:fs');
    const css = readFileSync('src/views/supervisor/supervisor.css', 'utf8');   // desde la raíz del repo, como las demás
    expect(css).toMatch(/\.sv-marea-cal \{[^}]*grid-template-columns: repeat\(7, minmax\(0, 1fr\)\)/);
    expect(css).toMatch(/\.sv-marea-caldet-g \{ grid-template-columns: minmax\(0, 1fr\);/);
    /* el bloque @media del calendario (de su primera regla a la llave que lo cierra): el nombre corto de la fase */
    const desde = css.slice(css.indexOf('.sv-marea-cal-d, .sv-marea-cal-v { min-height: 64px; }'));
    const movil = desde.slice(0, desde.indexOf('\n}'));
    expect(movil).toContain('.sv-marea-cal-f[data-corto] { font-size: 0; }');
    expect(movil).toContain('.sv-marea-cal-f[data-corto]::after { content: attr(data-corto);');
  });
});

/* 0r·3b (2026-09-28, usuario) · «la ventana congela»: con 🦠 o 🧬 a la vista, lo que se pulsa en ellas es SUYO. Se rehace
   SÓLO su contenido: la sub-nav y su propia tarjeta se quedan (y con ellas el foco y el desplazamiento); sus gráficos se
   sueltan y se vuelven a dibujar. Entrar y salir rehacen todo. 2 (2026-09-29) · antes, la ventana y su overlay. */
describe('Maduración · operativo · 🦠 🧬 un clic en su sub-vista rehace sólo su contenido (0r·3b)', () => {
  it('🔴 filtros, patógeno, formato, parámetro y «Quitar filtros» de 🦠: la sub-nav y la tarjeta son las MISMAS; el contenido, nuevo', async () => {
    await montar([...PLANTA, ...LAB5, ...AGUA5, ...CAL5]);
    abrirMicro();
    const nav = root.querySelector('.mc-subnav'), ov = vistaLab();
    const mismo = (etq) => { expect(root.querySelector('.mc-subnav'), etq + ' · la sub-nav').toBe(nav); expect(vistaLab(), etq + ' · la tarjeta').toBe(ov); };
    cambiar(selLab('sala'), 'Sala 1');
    mismo('filtro');
    expect(kpiRep(), 'y el cuerpo sí cambió: de 4 muestras a las 2 de la Sala 1').toContain('2 muestras');
    expect(document.activeElement, 'el foco, en su select').toBe(selLab('sala'));
    click(vistaLab().querySelector('[data-mop-labf-limpiar]'));
    mismo('quitar filtros');
    click(vistaLab().querySelectorAll('[data-mop-micpat]')[1]);
    mismo('patógeno');
    const fmt = vistaLab().querySelectorAll('[data-mop-aguafmt]')[1];
    if (fmt) { click(fmt); mismo('formato de agua'); }
    const par = vistaLab().querySelectorAll('[data-mop-calpar]')[1];
    if (par) { click(par); mismo('parámetro de calidad'); }
  });

  it('🔴 al rehacer su contenido suelta sus gráficos antes de dibujarlos otra vez', async () => {
    await montar([...PLANTA, ...LAB5, ...AGUA5, ...CAL5]);
    abrirMicro();
    const { destroyChart } = await import('../../core/charts.js');
    destroyChart.mockClear();
    const antes = makeChart.mock.calls.length;
    cambiar(selLab('sala'), 'Sala 1');
    expect(destroyChart.mock.calls.map(([id]) => id)).toEqual(expect.arrayContaining(['mopMicPat', 'mopAguaPat', 'mopCalPar', 'mopLabTend']));
    expect(makeChart.mock.calls.slice(antes).map(([id]) => id)).toContain('mopMicPat');
  });

  it('🔴 también en 🧬: su filtro y su patógeno no rehacen el tablero', async () => {
    await montar([...PLANTA, ...BIO6]);
    await abrirBiomol();
    const nav = root.querySelector('.mc-subnav'), ov = vistaLab();
    cambiar(selLab('sala'), 'Sala 1');
    expect([root.querySelector('.mc-subnav'), vistaLab()]).toEqual([nav, ov]);
    click(vistaLab().querySelectorAll('[data-mop-biopat]')[0]);
    expect([root.querySelector('.mc-subnav') === nav, vistaLab() === ov]).toEqual([true, true]);
  });

  it('🔑 entrar, salir y pasar de 🦠 a 🧬 sí rehacen la vista (la pastilla marcada)', async () => {
    await montar([...PLANTA, ...LAB5]);
    const pastilla = (k) => root.querySelector(`.mc-subnav [data-mop-sub="${k}"]`);
    abrirMicro();
    const nav = root.querySelector('.mc-subnav');
    expect(pastilla('micro').classList.contains('is-on')).toBe(true);
    click(pastilla('biomol'));
    expect([root.querySelector('.mc-subnav') === nav, vistaLab().dataset.mopLabTipo]).toEqual([false, 'biomol']);
    expect([pastilla('micro').classList.contains('is-on'), pastilla('biomol').classList.contains('is-on')]).toEqual([false, true]);
    click(pastilla('estado'));
    expect(vistaLab()).toBeNull();
    expect(pastilla('biomol').classList.contains('is-on')).toBe(false);
  });
});

/* 0r·3c (2026-09-28, usuario) · 🧬 se prepara en REPOSO: cuando el tablero queda quieto (requestIdleCallback) se trae su
   paquete y se normalizan sus filas, una vez por carga de datos; así la primera apertura no espera (medido: 1,3 s en un
   equipo de campo). Donde no hay requestIdleCallback (Safari, y este entorno de pruebas) se carga al abrir, como antes. */
describe('Maduración · operativo · 🧬 se prepara en reposo (0r·3c)', () => {
  it('🔴 con el tablero quieto se normaliza UNA vez por carga, y la ventana abre ya con los datos (sin «Cargando»)', async () => {
    const ric = vi.fn((cb) => { setTimeout(cb, 0); return 1; });
    window.requestIdleCallback = ric;
    try {
      await montar([...PLANTA, ...BIO6]);
      const { normalizeRows } = await import('../biomolecular/index.js');
      normalizeRows.mockClear();   // el espía arrastra las llamadas de las pruebas anteriores
      // Dos tareas en reposo por carga: la de 🦠 (0r·3d) y ésta.
      expect(ric).toHaveBeenCalledTimes(2);
      operativoView(root);
      expect(ric, 'otra pintada con la misma carga: no se vuelve a programar').toHaveBeenCalledTimes(2);
      await vi.waitFor(() => expect(normalizeRows).toHaveBeenCalledTimes(1));
      click(root.querySelector('[data-mop-sub="biomol"]'));
      expect(vistaLab().textContent).not.toContain('Cargando');
      expect(vistaLab().querySelector('[data-mop-labf]')).not.toBeNull();
      expect(normalizeRows, 'abrirla no vuelve a normalizar').toHaveBeenCalledTimes(1);
    } finally { delete window.requestIdleCallback; }
  });

  it('🔑 con datos nuevos se vuelve a preparar; si la vista ya no está, la precarga no hace nada', async () => {
    const pendientes = [];
    window.requestIdleCallback = vi.fn((cb) => { pendientes.push(cb); return 1; });
    try {
      await montar([...PLANTA, ...BIO6]);
      const { normalizeRows } = await import('../biomolecular/index.js');
      normalizeRows.mockClear();   // el espía arrastra las llamadas de las pruebas anteriores
      store.globalData = [...PLANTA, ...BIO6];
      operativoView(root);
      expect(window.requestIdleCallback, 'otra carga, otra precarga (la de 🦠 y ésta, en cada una)').toHaveBeenCalledTimes(4);
      root.remove();
      pendientes.forEach((cb) => cb());
      await new Promise((r) => setTimeout(r, 30));
      expect(normalizeRows, 'la vista se fue: nada').not.toHaveBeenCalled();
    } finally { delete window.requestIdleCallback; }
  });

  it('🔑 sin requestIdleCallback, nada en reposo: se carga al abrirla, como antes', async () => {
    await montar([...PLANTA, ...BIO6]);
    const { normalizeRows } = await import('../biomolecular/index.js');
    normalizeRows.mockClear();
    await new Promise((r) => setTimeout(r, 30));
    expect(normalizeRows).not.toHaveBeenCalled();
    click(root.querySelector('[data-mop-sub="biomol"]'));
    expect(vistaLab().textContent).toContain('Cargando');
  });
});

/* 0r·3d (2026-09-28, usuario) · 🦠 también se prepara en REPOSO, como 🧬: con el tablero quieto se funden sus muestras y
   se mide su calidad de agua con los rangos de este equipo, una vez por carga de datos; así su primera apertura sólo
   maqueta (medido antes: 0,49 s en un PC y 2,5–3,6 s en un equipo de campo). Es una tarea en reposo APARTE de la de 🧬. */
describe('Maduración · operativo · 🦠 se prepara en reposo (0r·3d)', () => {
  it('🔴 en reposo se prepara UNA vez por carga, y abrir 🦠 ya no funde ni mide nada', async () => {
    const pendientes = [];
    window.requestIdleCallback = vi.fn((cb) => { pendientes.push(cb); return 1; });
    try {
      await montar([...PLANTA, ...LAB5, ...AGUA5, ...CAL5]);
      const { meltRow } = await import('../microbiologia/data.js');
      const { calMeasured } = await import('../microbiologia/calagua.data.js');
      meltRow.mockClear();   // los espías arrastran las llamadas de las pruebas anteriores
      calMeasured.mockClear();
      operativoView(root);
      expect(window.requestIdleCallback, 'otra pintada con la misma carga: no se vuelve a programar (🦠 y 🧬)').toHaveBeenCalledTimes(2);
      pendientes.splice(0).forEach((cb) => cb());
      await new Promise((r) => setTimeout(r, 30));
      const fundidas = meltRow.mock.calls.length;
      const medidas = calMeasured.mock.calls.length;
      expect(fundidas, 'se funden en reposo').toBeGreaterThan(0);
      expect(medidas, 'y se mide su calidad de agua').toBeGreaterThan(0);
      abrirMicro();
      expect(vistaLab().querySelector('.mop-lab-kpi')).not.toBeNull();
      expect(meltRow, 'abrir 🦠 no funde nada').toHaveBeenCalledTimes(fundidas);
      expect(calMeasured, 'ni mide nada').toHaveBeenCalledTimes(medidas);
    } finally { delete window.requestIdleCallback; }
  });

  it('🔑 con datos nuevos se prepara la carga NUEVA (la vieja, no); si la vista ya no está, nada', async () => {
    const pendientes = [];
    window.requestIdleCallback = vi.fn((cb) => { pendientes.push(cb); return 1; });
    try {
      await montar([...PLANTA, ...LAB5]);
      const { meltRow } = await import('../microbiologia/data.js');
      meltRow.mockClear();
      const nueva = [...PLANTA, ...LAB5.map((r) => ({ ...r }))];   // filas nuevas: se distinguen de las de la carga vieja
      store.globalData = nueva;
      operativoView(root);
      pendientes.splice(0).forEach((cb) => cb());
      await new Promise((r) => setTimeout(r, 30));
      expect(meltRow).toHaveBeenCalled();
      expect(meltRow.mock.calls.every(([r]) => nueva.includes(r)), 'sólo las de la carga nueva').toBe(true);
      meltRow.mockClear();
      store.globalData = [...nueva];
      operativoView(root);
      root.remove();
      pendientes.splice(0).forEach((cb) => cb());
      await new Promise((r) => setTimeout(r, 30));
      expect(meltRow, 'la vista se fue: nada').not.toHaveBeenCalled();
    } finally { delete window.requestIdleCallback; }
  });

  it('🔑 sin requestIdleCallback, nada en reposo: se prepara al abrirla, como antes', async () => {
    await montar([...PLANTA, ...LAB5]);
    const { meltRow } = await import('../microbiologia/data.js');
    meltRow.mockClear();
    await new Promise((r) => setTimeout(r, 30));
    expect(meltRow).not.toHaveBeenCalled();
    abrirMicro();
    expect(meltRow).toHaveBeenCalled();
  });
});

/* ============================================================
   Punto 5 (2026-10-03, usuario) · 📅 el período «Rango» y «Dividir el N5 de cada destino por»

   (a) «Rango»: un período más, desde una fecha elegida hasta la foto (su «Hasta» ES la «Foto al día»), así que todo el
       tablero sigue leyendo el período como siempre.
   (b) En «A dónde fueron», el N5 de cada destino se divide por lote, código genético, piscina o fecha de N5; lo de
       desoves con varios destinos sigue entero en cada uno y se marca «*».
   ============================================================ */
describe('Maduración · operativo · punto 5 · 📅 el período «Rango»', () => {
  it('🔴 «Rango» trae su «Desde» (sin elegir, los 30 d de siempre y lo dice) y el «Hasta» es la foto', async () => {
    await montar(PLANTA_F4);
    expect(root.querySelector('[data-mop-desde]')).toBeNull();
    click(root.querySelector('[data-mop-periodo="rango"]'));
    const desde = root.querySelector('[data-mop-desde]');
    expect(desde).not.toBeNull();
    expect(desde.value).toBe('2026-08-21');
    expect(root.querySelector('.mop-f-rango').textContent).toContain('elige el «Desde»');
    expect(root.querySelector('.mop-filtros').textContent).toContain('Hasta (foto al día)');
  });

  it('🔴 elegir el «Desde» mueve el período, y el tablero lo usa (aquí, el despacho del 12/09 queda fuera)', async () => {
    await montar(PLANTA_F4);
    click(root.querySelector('[data-mop-periodo="rango"]'));
    cambiar(root.querySelector('[data-mop-desde]'), '2026-09-14');
    expect(root.querySelector('.mop-f-rango').textContent).toContain('14/09 – 19/09 · 6 días');
    expect(root.querySelector('.mop-f-rango').textContent).not.toContain('elige el «Desde»');
    abrirRepro();
    expect(root.textContent).toContain('Ningún desove del período tiene destino anotado');
  });

  it('✕ Limpiar vuelve a «30 d» y suelta el «Desde»', async () => {
    await montar(PLANTA_F4);
    click(root.querySelector('[data-mop-periodo="rango"]'));
    cambiar(root.querySelector('[data-mop-desde]'), '2026-09-14');
    click(root.querySelector('[data-mop-limpiar]'));
    expect(root.querySelector('[data-mop-desde]')).toBeNull();
    expect(root.querySelector('[data-mop-periodo="30d"]').classList.contains('is-on')).toBe(true);
    click(root.querySelector('[data-mop-periodo="rango"]'));
    expect(root.querySelector('[data-mop-desde]').value, 'el «Desde» de antes no vuelve').toBe('2026-08-21');
  });
});

describe('Maduración · operativo · punto 5 · dividir el N5 de cada destino', () => {
  it('🔴 por defecto no divide; «Lote» pone bajo cada destino sus lotes con su N5 (y «*» lo compartido) sin plegar la tarjeta', async () => {
    await montar(PLANTA_Q3);
    abrirRepro();
    click(destinos().querySelector('summary'));
    expect(destinos().querySelectorAll('.mop-dest-parte').length).toBe(0);
    click(destinos().querySelector('[data-mop-dest-div="lote"]'));
    expect(destinos().open).toBe(true);
    expect(destinos().querySelector('[data-mop-dest-div="lote"]').getAttribute('aria-pressed')).toBe('true');
    const partes = [...destinos().querySelectorAll('.mop-dest-parte')].map((e) => e.textContent.replace(/\s+/g, ' ').trim());
    expect(partes.length).toBe(4);                                   // un lote (QA) bajo cada uno de los 4 destinos
    expect(partes.filter((t) => t.startsWith('QA *'))).toHaveLength(2);   // Tabasca e Hisenor: el desove compartido
    expect(partes).toContain('QA 1.500.000');                        // Mar Bravo M07
  });

  it('🔴 «Fecha de N5» divide por el día de N5; «—» vuelve a no dividir', async () => {
    await montar(PLANTA_Q3);
    abrirRepro();
    click(destinos().querySelector('summary'));
    click(destinos().querySelector('[data-mop-dest-div="fechaN5"]'));
    const partes = [...destinos().querySelectorAll('.mop-dest-parte')].map((e) => e.textContent.replace(/\s+/g, ' ').trim());
    expect(partes).toContain('15/09 1.500.000');
    expect(partes).toContain('16/09 50.000');
    click(destinos().querySelector('[data-mop-dest-div=""]'));
    expect(destinos().querySelectorAll('.mop-dest-parte').length).toBe(0);
  });
});

/* Pauta 14 (2026-10-22, usuario) · «filtros que se callan»: el mapa de calor, los cierres, la alcalinidad y la mortalidad
   en desove no decían nada, y Manejo callaba el estado, el sexo, la piscina y la camaronera. El motivo de cada hoja sale
   sólo si explica algo de lo ignorado: con sólo el sexo, «no registra el lote» no viene a cuento. */
describe('Maduración · operativo · pauta 14 · lo que no se aplica se dice en pantalla', () => {
  // Tres pruebas cortas en vez de una: montar el tablero y pintar tres sub-vistas seguidas rozaba el tope de tiempo.
  const conSexo = async (sub) => { await montar(PLANTA_B); cambiar(filtro('sexo'), 'hembras'); sub(); return plano(root); };
  it('🔴 con sólo el sexo, 💀 Bajas: el mapa de calor, los motivos y los lotes cerrados lo dicen (sin el motivo de Fin de Ciclo)', async () => {
    const t = await conSexo(() => abrir('bajas'));
    expect(plano(card('Bajas por sala y día'))).toContain('El mapa de bajas por sala y día no puede separarse por sexo');
    expect(plano(card('Motivos de Fin de Ciclo'))).toContain('Un cierre de Fin de Ciclo no puede separarse por sexo');
    expect(plano(card('Lotes cerrados'))).toContain('Un cierre de Fin de Ciclo no puede separarse por sexo');
    expect(t, 'el motivo de Fin de Ciclo habla de la sala y el tanque, no del sexo').not.toContain('La hoja de Fin de Ciclo se registra por lote');
  });
  it('🔴 con sólo el sexo, 🔍 Revisiones: la alcalinidad y la mortalidad en desove lo dicen', async () => {
    await conSexo(() => abrir('revisiones'));
    expect(plano(card('Alcalinidad por área'))).toContain('La alcalinidad no puede separarse por sexo');
    expect(plano(card('Mortalidad en desove y recuperación'))).toContain('La mortalidad en desove y recuperación no puede separarse por sexo');
  });
  it('🔴 con sólo el sexo, 🔄 Manejo lo dice, sin el motivo del lote', async () => {
    const t = await conSexo(abrirManejo);
    expect(t).toContain('Un movimiento no puede separarse por sexo');
    expect(t, 'el motivo de Movimientos es el del lote').not.toContain('La hoja de Movimientos no registra el lote');
  });

  it('sin ningún cierre, las dos tarjetas vacías lo dicen igual', async () => {
    await montar(PLANTA_F3);
    cambiar(filtro('sexo'), 'hembras');
    abrir('bajas');
    expect(plano(card('Motivos de Fin de Ciclo'))).toContain('Ningún lote se cerró');
    expect(plano(card('Motivos de Fin de Ciclo'))).toContain('Un cierre de Fin de Ciclo no puede separarse por sexo');
    expect(plano(card('Lotes cerrados'))).toContain('Un cierre de Fin de Ciclo no puede separarse por sexo');
  });

  it('con una sala, los cierres lo dicen CON su motivo', async () => {
    await montar(PLANTA_B);
    marcar('sala', 'Sala 1');
    abrir('bajas');
    expect(plano(root)).toContain('Un cierre de Fin de Ciclo no puede separarse por sala: ese filtro no se ha aplicado aquí. La hoja de Fin de Ciclo se registra por lote');
  });
});

/* 🔀 2026-11-03 (usuario: «Fila propia, sin repartir»). Las cifras las prueba operativo.mix.test.js; aquí, que se VEAN. */
describe('Maduración · operativo · 🔀 un MIX en pantalla', () => {
  const MIX = 'MIX(QA,QB)';
  const PLANTA_MIX = [...PLANTA,
    DES('18/09/2026', 'QA', 2, 200000, { 'Fecha N5': '19/09/2026', N5: '80000' }),
    DES('19/09/2026', MIX, 4, 700000, { 'Código genético': 'CA/CB', 'Fecha N5': '19/09/2026', N5: '300000' }),
  ];

  it('🔴 sin filtro: el total lo cuenta, va en su propia fila, y la tabla explica por qué', async () => {
    await montar(PLANTA_MIX);
    abrirRepro();
    expect(kpi('Desoves')).toBe('6');
    expect(plano(root)).toContain(MIX);
    expect(plano(root)).toContain('va en su propia fila y no suma a ninguno de sus lotes');
    expect(plano(root)).not.toContain('Además, con este filtro');
  });

  it('🔴 con un lote suyo: las cifras son sólo las del lote, y el MIX se dice aparte', async () => {
    await montar(PLANTA_MIX);
    abrirRepro();
    marcar('lote', 'QA');
    expect(kpi('Desoves')).toBe('2');
    const t = plano(root);
    expect(t).toContain('Además, con este filtro: ' + MIX + ' · 4 desove(s)');
    expect(t).toContain('No suman aquí');
    expect(t).not.toContain('va en su propia fila');
  });

  it('🔴 elegir el propio MIX enseña sus cifras, y no lo repite aparte', async () => {
    await montar(PLANTA_MIX);
    abrirRepro();
    marcar('lote', MIX);
    expect(kpi('Desoves')).toBe('4');
    expect(plano(root)).not.toContain('Además, con este filtro');
  });

  it('🔴 la tarjeta de Reproducción del Estado actual avisa de lo que queda fuera', async () => {
    await montar(PLANTA_MIX);
    marcar('lote', 'QA');
    expect(plano(root)).toContain('🔀 + 4 en MIX');
    marcar('lote', []);
    expect(plano(root)).not.toContain('en MIX');
  });

  it('🔴 🧬 Lotes: no es una fila de animales, y la ficha de quien participó lo dice', async () => {
    await montar(PLANTA_MIX);
    abrirLotes();
    expect([...root.querySelectorAll('[data-mop-lote]')].map((x) => x.dataset.mopLote)).not.toContain(MIX);
    click(filaLote('QB'));
    expect(plano(root)).toContain('Además participó en: ' + MIX);
    click(filaLote('QB'));
    click(filaLote('QD'));
    expect(plano(root)).not.toContain('Además participó en');
  });

  /* A19 (2026-11-04) · lo que los módulos puros ya devuelven tiene que llegar a la pantalla: si no se pinta, la nota no existe. */
  it('🔴 elegir el MIX avisa de que no tiene animales propios; un lote, no', async () => {
    await montar(PLANTA_MIX);
    marcar('lote', MIX);
    expect(plano(root)).toContain(MIX + ': un MIX no tiene animales propios');
    marcar('lote', 'QA');
    expect(plano(root)).not.toContain('no tiene animales propios');
  });

  it('🔴 📊 Comparativa: dice el MIX, que no va en ninguna fila', async () => {
    await montar(PLANTA_MIX);
    abrirLotes();
    const t = plano(root);
    expect(t).toContain('Además, en el período: ' + MIX + ' · 4 desove(s)');
  });

  const REVS = [
    INF('18/09/2026', { 'Revisión': 'Entrada', Lote: 'QB', Hongos: 'Ausente', Salinidad: 30, Temperatura: 28 }),
    INF('19/09/2026', { 'Revisión': 'Postlavado', Lote: MIX, Hongos: 'Presente', Salinidad: 30, Temperatura: 28 }),
    INF('19/09/2026', { 'Tipo de tanque': 'Desove', Lote: MIX, 'Hembras que entran': 30, 'Hembras muertas': 9 }),
  ];

  it('🔴 🔍 Revisiones con un lote suyo: «la última» es del lote, y la del MIX y su aviso se dicen aparte', async () => {
    await montar([...PLANTA_MIX, ...REVS]);
    abrir('revisiones');
    marcar('lote', 'QB');
    const t = plano(root);
    expect(t).toContain('última: 18/09/2026 · Entrada · lote QB');
    expect(t).toContain('Además, 1 revisión(es) de ' + MIX + ', en el historial');
    expect(t).toContain('🔴 1 trae(n) algún aviso');
    expect(t).not.toContain('revisión(es) del período traen algún aviso');
  });

  it('🔴 🔍 Revisiones de un lote sin ninguna propia: lo dice, y no calla las de su MIX', async () => {
    await montar([...PLANTA_MIX, ...REVS]);
    abrir('revisiones');
    marcar('lote', 'QA');
    const t = plano(root);
    expect(t).toContain('Ninguna revisión registrada');
    expect(t).toContain('Además, 1 revisión(es) de ' + MIX + ', en el historial');
  });

  it('🔴 la ficha del lote cuenta sólo las suyas, y dice las del MIX', async () => {
    await montar([...PLANTA_MIX, ...REVS]);
    abrirLotes();
    click(filaLote('QB'));
    const t = plano(root);
    expect(t).toContain('1 en su ciclo');
    expect(t).toContain('Además, 1 revisión(es) de ' + MIX);
  });

  it('🔴 🥚 Mortalidad en desove: con un lote suyo, las del MIX van aparte; sin filtro, están en la tabla', async () => {
    await montar([...PLANTA_MIX, ...REVS]);
    abrir('revisiones');
    expect(plano(root)).not.toContain('Aparte, en ' + MIX);
    marcar('lote', 'QB');
    expect(plano(root)).toContain('Aparte, en ' + MIX + ': 30 ♀ entran, 9 mueren');
  });

  it('🔴 🩺 el cruce con 🧬 Microchips dice el MIX de sus lotes', async () => {
    await montar([...PLANTA_MIX, ...REPRO]);
    abrirCalidad();
    expect(plano(root)).toContain('La hoja de Desoves, además, en MIX de estos lotes: ' + MIX + ' · 4 desove(s)');
  });

  describe('🌊 Mareas: con un lote suyo dice lo que deja fuera', () => {
    const panel = () => root.querySelector('[data-mareas-panel]');
    const entrar = async (dia) => {
      await montar([...PLANTA_MIX, MAR_COP(dia, 'Creciente', '8', 'Viva', '1.9')]);
      click(root.querySelector('.mc-subnav [data-mop-sub="mareas"]'));
      click(panel().querySelector('[data-mareamode="copulas"]'));
    };
    const elegir = (k, v) => { const s = panel().querySelector(`[data-mop-marcop="${k}"]`); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); };
    it('🔴 con días que comparar', async () => {
      await entrar('19/09/2026');
      elegir('var', 'desoves');
      expect(plano(panel())).not.toContain('No incluye');
      elegir('lote', 'QA');
      expect(panel().querySelector('.mop-marcop-vacio')).toBeNull();
      expect(plano(panel())).toContain('No incluye ' + MIX + ' (4 desove(s))');
    });
    it('🔴 y sin ninguno: la pantalla vacía no lo calla', async () => {
      await entrar('01/09/2026');
      elegir('var', 'desoves');
      elegir('lote', 'QA');
      expect(panel().querySelector('.mop-marcop-vacio')).not.toBeNull();
      expect(plano(panel())).toContain('No incluye ' + MIX + ' (4 desove(s))');
    });
  });
});
