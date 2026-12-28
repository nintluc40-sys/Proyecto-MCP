// @vitest-environment happy-dom
/* 🔎 CALIDAD · 🧰 EQUIPOS · los cálculos y la vista pintada (2026-12-28), sobre filas con la forma de la hoja «Equipos AsT».
   Datos FICTICIOS: el repo es público. */
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';

const graf = vi.hoisted(() => ({ makeChart: vi.fn(() => null) }));
const toastMock = vi.hoisted(() => vi.fn());
vi.mock('../../ui/toast.js', () => ({ toast: toastMock }));
vi.mock('../../core/charts.js', () => ({ destroyAllCharts: () => {}, makeChart: graf.makeChart }));
const { store } = await import('../../core/store.js');
const { calidadView } = await import('./index.js');
const { eqaSuceso, eqaFila, EQA_HEADERS, eqaInventario, eqaResumen, eqaPuntos } = await import('../registros/lib/equipos-ast.model.js');
const { leerSucesos, atencion, porDepto, semanas, puntosQueFallan, filtrar } = await import('./equipos.data.js');

const HOY = '2026-01-21';   // miércoles
let n = 0;
const fila = (s) => ({ _SheetOrigin: 'Equipos AsT', ...Object.fromEntries(EQA_HEADERS.map((h, i) => [h, eqaFila(s)[i]])) });
const suc = (d, e = null) => eqaSuceso({ orden: ++n, id: 'EV' + n, quien: 'Asistente Z', firmo: 'Persona A', hora: '08:00', ...d }, e);
const alta = (eqId, d = {}) => suc({ registro: 'Alta', fecha: '2026-01-06', eqId, equipo: 'Tablet', codigo: 'T-' + eqId, marca: 'Marca X', depto: 'Módulo 1', encargado: 'Persona A', estado: 'Estable', adaptador: 'Bien', cable: 'Bien', ...d });
const de = (l, id) => eqaInventario(l).find((e) => e.eqId === id);
const rev = (l, id, fecha, malos = {}, estado = 'Estable') => suc({ registro: 'Revisión', fecha, eqId: id, estado, not: Object.fromEntries(Object.keys(malos).map((k) => [k, 'nota de ' + k])),
  res: { ...Object.fromEntries(eqaPuntos(de(l, id).equipo).map((p) => [p[0], 'Bien'])), ...malos } }, de(l, id));
/* A y B en Módulo 1, C en Módulo 2 (extraviada desde el alta), O oxigenómetro de Módulo 2, M microscopio sin encargado ni estado. */
function libro() {
  const l = [alta('A'), alta('B', { cable: 'Extraviado' }), alta('C', { depto: 'Módulo 2', estado: 'Extraviado' }),
    alta('O', { equipo: 'Oxigenómetro', depto: 'Módulo 2' }), alta('M', { equipo: 'Microscopio', depto: 'Algas', encargado: '', estado: '' })];
  l.push(rev(l, 'A', '2026-01-07'));
  l.push(rev(l, 'B', '2026-01-13', { golpes: 'Mal', wifi: 'Atención' }, 'Dañado'));
  l.push(rev(l, 'A', '2026-01-14', { wifi: 'Atención' }, 'Con observación'));
  l.push(rev(l, 'O', '2026-01-20'));
  l.push(suc({ registro: 'Préstamo', fecha: '2026-01-10', eqId: 'O', alcance: 'Equipo completo', destino: 'Cosecha', destinoPersona: 'Persona C', devolver: '2026-01-17' }, de(l, 'O')));
  return l;
}
const res = (l) => eqaResumen(eqaInventario(l), HOY);

describe('Equipos · los cálculos', () => {
  it('🔴 sólo lee SU hoja, sin repetir por ID, y se salta lo que no es un suceso', () => {
    const f = libro().map(fila);
    expect(leerSucesos([...f, f[0], { ...f[1], ID: 'x', _SheetOrigin: 'Otra' }, { _SheetOrigin: 'Equipos AsT', Fecha: '' }, null])).toHaveLength(f.length);
  });
  it('🔴 lo que pide atención, lo más grave primero; lo fuera de uso no sale', () => {
    const a = atencion(res(libro()));
    expect(a.map((o) => o.e.eqId)).toEqual(['B', 'O', 'A']);
    expect(a[0].motivos.map((m) => m.texto)).toEqual(['Dañado desde el 13/01/2026', 'Cable: extraviado']);
    expect(a[1].motivos[0].texto).toBe('Préstamo vencido: equipo completo en Cosecha, debía volver el 17/01/2026');
  });
  it('🔴 un equipo extraviado con el préstamo vencido no pide atención: está en «Fuera de uso»', () => {
    const l = libro();
    l.push(suc({ registro: 'Préstamo', fecha: '2026-01-10', eqId: 'C', alcance: 'Equipo completo', destino: 'Cosecha', destinoPersona: 'Persona C', devolver: '2026-01-12' }, de(l, 'C')));
    expect(res(l).fuera.map((o) => [o.e.eqId, o.x.vencidos])).toEqual([['C', 1]]);
    expect(atencion(res(l)).map((o) => o.e.eqId)).not.toContain('C');
  });
  it('🔴 por departamento: al día sobre los que cuentan, y primero quien menos lleva', () => {
    expect(porDepto(res(libro())).map((d) => [d.depto, d.alDia, d.cuentan, d.problemas])).toEqual([['Algas', 0, 1, 0], ['Módulo 1', 1, 2, 2], ['Módulo 2', 1, 1, 0]]);
  });
  it('🔴 cada semana, sobre lo que había al cerrarla; sin semanas de antes de la lista, y la de hoy va en curso', () => {
    const l = libro();
    l.push(alta('N', { fecha: '2026-01-19' }));
    const s = semanas(l, HOY, 12);
    expect(s.map((x) => [x.lunes, x.revisados, x.cuentan, x.enCurso])).toEqual([['2026-01-05', 1, 4, false], ['2026-01-12', 2, 4, false], ['2026-01-19', 1, 5, true]]);
    expect(s[1].deptos['Módulo 1']).toEqual({ cuentan: 2, revisados: 2 });
    expect(semanas(l, HOY, 2)).toHaveLength(2);
    expect(semanas([], HOY, 12)).toEqual([]);
  });
  it('🔴 un equipo que se daña del todo deja de contar DESDE esa semana, no antes', () => {
    const l = libro();
    l.push(suc({ registro: 'Edición', fecha: '2026-01-15', eqId: 'A', estado: 'De baja', detalle: 'm' }, de(l, 'A')));
    expect(semanas(l, HOY, 12).map((x) => x.cuentan)).toEqual([4, 3, 3]);
  });
  it('lo que más falla: veces, y en cuántos equipos', () => {
    const p = puntosQueFallan(libro(), '2026-01-01');
    expect(p.map((x) => [x.punto, x.atencion, x.mal, x.equipos])).toEqual([['Wifi y conexión', 2, 0, 2], ['Golpes y carcasa', 0, 1, 1]]);
    const l = libro(); l.push(rev(l, 'A', '2026-01-20', { wifi: 'Mal' }, 'Dañado'));
    expect(puntosQueFallan(l, '2026-01-01')[0], 'el mismo equipo dos veces es UN equipo').toMatchObject({ punto: 'Wifi y conexión', veces: 3, equipos: 2 });
    expect(puntosQueFallan(libro(), '2026-01-14').map((x) => x.veces)).toEqual([1]);
  });
  it('buscar no mira tildes ni mayúsculas; los filtros se suman', () => {
    const r = res(libro()), ids = (f) => filtrar(r, f).map((o) => o.e.eqId).sort();
    expect(ids({ texto: 'MODULO 2' })).toEqual(['C', 'O']);
    expect(ids({ depto: 'Módulo 2', estado: 'Extraviado' })).toEqual(['C']);
    expect(ids({ estado: 'Sin estado' })).toEqual(['M']);
  });
});

describe('Calidad · la vista', () => {
  let root;
  const pintar = (l) => { store.globalData = l.map(fila); calidadView(root); };
  const clic = (sel) => root.querySelector(sel).click();
  const tab = (t) => clic(`[data-eq-tab="${t}"]`);
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2026, 0, 21, 9));
    document.body.innerHTML = '<div id="r"></div>'; root = document.getElementById('r'); graf.makeChart.mockClear(); toastMock.mockClear();
    pintar(libro()); clic('[data-eq-grupo=""]'); tab('resumen');
  });
  afterEach(() => vi.useRealTimers());

  it('sin el libro, espera; sin la hoja, dice de dónde sale', () => {
    store.globalData = []; calidadView(root);
    expect(root.textContent).toContain('Conectando');
    store.globalData = [{ _SheetOrigin: 'Otra' }]; calidadView(root);
    expect(root.textContent).toContain('Aún no hay nada en la hoja «Equipos AsT»');
  });
  it('🔴 los contadores: 2 de 4 al día, 2 con problemas, 1 préstamo vencido y 1 fuera de uso', () => {
    expect([...root.querySelectorAll('.cq-kpi')].map((k) => k.textContent)).toEqual(['2 de 4Revisados en los últimos 7 días', '2Dañados o con observación', '0Sin calibrar en 7 días', '1Prestados · 1 vencido(s)', '1En reparación o extraviados']);
  });
  it('🔴 elegir un tipo cambia todo, también los contadores; sin oxigenómetros no se habla de calibrar', () => {
    clic('[data-eq-grupo="tab"]');
    expect(root.querySelector('.cq-kpi').textContent).toContain('1 de 2');
    expect(root.textContent).not.toContain('Sin calibrar en');
    expect(root.textContent).not.toContain('Cosecha');
  });
  it('🔴 tocar un equipo abre su historia, de lo último a lo primero, y se cierra', () => {
    clic('[data-eq-ver="A"]');
    const li = [...root.querySelectorAll('.cq-linea li')].map((x) => x.textContent);
    expect(li).toHaveLength(3);
    expect(li[0]).toContain('14/01/2026 08:00 · Revisión');
    expect(li[0]).toContain('Wifi y conexión: nota de wifi');
    expect(li[2]).toContain('Alta');
    clic('.cq-det [data-eq-ver=""]');
    expect(root.querySelector('.cq-linea')).toBeNull();
  });
  it('🔴 el buscador filtra sin perder el foco', () => {
    tab('inventario');
    const i = root.querySelector('[data-eq-texto]');
    i.focus(); i.value = 't-b'; i.dispatchEvent(new Event('input', { bubbles: true }));
    expect(root.querySelectorAll('#calInv tbody tr')).toHaveLength(1);
    expect(document.activeElement).toBe(i);
    i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true }));
  });
  it('cumplimiento: el gráfico lleva una barra por semana y la tabla, los departamentos', () => {
    tab('cumplimiento');
    const c = graf.makeChart.mock.calls.at(-1)[1];
    expect(c.data.datasets[0].data).toEqual([25, 50, 25]);
    expect(root.textContent).toContain('en curso');
    const mod1 = [...root.querySelectorAll('.cq-tabla tbody tr')].find((r) => r.textContent.startsWith('Módulo 1'));
    expect([...mod1.querySelectorAll('.cq-est')].map((x) => x.textContent)).toEqual(['1/2', '2/2', '0/2']);
  });
  it('historial: el periodo y el tipo de registro recortan la lista', () => {
    tab('historial');
    const pon = (k, val) => { const s = root.querySelector(`[data-eq-sel="${k}"]`); s.value = val; s.dispatchEvent(new Event('change', { bubbles: true })); };
    pon('dias', '7');
    expect(root.querySelectorAll('.cq-tabla tbody tr')).toHaveLength(1);
    pon('dias', ''); pon('registro', 'Préstamo');
    expect(root.querySelector('.cq-tabla tbody').textContent).toContain('Equipo completo → Cosecha');
    pon('registro', '');
  });
  it('🔴 nada de la hoja sale como HTML', () => {
    pintar([alta('X', { codigo: '<img src=x>', depto: '<b>d</b>', encargado: '<i>e</i>', estado: 'Dañado' })]);
    for (const t of ['resumen', 'inventario', 'cumplimiento', 'historial']) { tab(t); expect(root.querySelector('img, td b b, td i:not([class])'), t).toBeNull(); }
  });
  it('🔴 repintar no duplica los eventos: un clic, un Excel, con todos los registros', () => {
    pintar(libro()); pintar(libro());
    const hojas = {}; const escribe = vi.fn();
    window.XLSX = { utils: { aoa_to_sheet: (a) => a, book_new: () => ({}), book_append_sheet: (w, a, nom) => { hojas[nom] = a; } }, writeFile: escribe };
    clic('[data-eq-accion="excel"]');
    expect(escribe).toHaveBeenCalledTimes(1);
    expect([hojas.Inventario.length, hojas.Historial.length]).toEqual([6, 11]);
  });
  it('un suceso con fecha futura no cuenta', () => {
    const l = libro(); l.push(rev(l, 'M', '2026-02-01'));
    pintar(l);
    expect(root.querySelector('.cq-kpi').textContent).toContain('2 de 4');
  });
});
