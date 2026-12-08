// @vitest-environment happy-dom
/* 🦐 SUPERVISOR · el modal «Chequeador» de la vista del módulo (2026-12-08, usuario). Datos ficticios con la forma de las
   hojas que escribe la ficha (Camaronera Reservas / Encuestas). Se prueba la capa pura y, de punta a punta, que el
   Supervisor lo ve en SU módulo: botón con el número de tanques, modal por chequeador y tanque, y la línea de tiempo. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../core/charts.js', () => ({ makeChart: () => null, destroyChart: () => {}, destroyAllCharts: () => {}, Chart: class {} }));

import { store } from '../../core/store.js';
import { supervisorView } from './index.js';
import { chequeadorDelModulo, chequeadorSeguimiento, chequeadorCuerpoHTML } from './chequeador.js';
import { CAM_ENC_HEADERS, CAM_ITEMS, camEncuestaVacia, camEncuestaFila } from '../registros/lib/camaronera.model.js';

globalThis.requestAnimationFrame = (cb) => { cb(); return 0; };

const L = (o) => ({ _SheetOrigin: 'Larvicultura', ...o });
const RES = (tq, quien, extra = {}) => ({ _SheetOrigin: 'Camaronera Reservas', Fecha: '2026-06-02', Hora: '07:00', Chequeador: quien, 'Módulo': 'M01', Corrida: '573', Tanque: 'TQ ' + tq, Estado: 'Activa', 'Fecha de cierre': '', 'Cerrada por': '', ID: 'R|M01|573|' + tq + '|' + quien, ...extra });
function ENC(tq, fecha, quien, si = [], extra = {}) {
  const e = camEncuestaVacia();
  CAM_ITEMS.forEach((it) => { e.r[it.k] = si.includes(it.k) ? 'Sí' : 'No'; if (si.includes(it.k)) e.p[it.k] = '7'; });
  e.revisoMicro = 'Sí'; e.firma = '10,20 30,40 50,60;100,50 120,55'; e.obs.estres = extra.obs || '';
  const f = camEncuestaFila(e, { fecha, hora: '08:00', chequeador: quien, modulo: extra.modulo || 'M01', corrida: extra.corrida || '573', tanque: tq });
  return { _SheetOrigin: 'Camaronera Encuestas', ...Object.fromEntries(CAM_ENC_HEADERS.map((h, i) => [h, f[i]])) };
}
function synth() {
  const rows = [];
  ['TQ1', 'TQ2'].forEach((tq) => ['01/06/2026', '05/06/2026'].forEach((f, i) => rows.push(L({
    'Módulo': 'M01', Corrida: '573', Tanque: tq, Fecha: f, Lote: 'AB', 'Población': '900000', 'Estadío': ['N5', 'Z3'][i], 'Técnico': 'Técnico X',
  }))));
  return rows;
}
const datos = () => [
  ...synth(),
  RES(1, 'Laura Conde'), RES(2, 'Luis Méndez'), RES(5, 'Laura Conde', { Estado: 'Soltada', 'Fecha de cierre': '2026-06-02', 'Cerrada por': 'Laura Conde' }),
  RES(3, 'Laura Conde', { 'Módulo': 'M02' }),
  ENC(1, '2026-06-03', 'Laura Conde'), ENC(1, '2026-06-04', 'Laura Conde', ['necrosis', 'nado'], { obs: 'algo raro' }),
  ENC(2, '2026-06-04', 'Luis Méndez', ['lipidos']),
  ENC(3, '2026-06-04', 'Laura Conde', [], { modulo: 'M02' }),
];

describe('Chequeador · la capa pura', () => {
  it('sólo lo del módulo (y la corrida, si hay una)', () => {
    const d = chequeadorDelModulo(datos(), 'M01', null);
    expect(d.reservas.map((r) => r.tanque).sort()).toEqual([1, 2, 5]);
    expect(d.encuestas.length).toBe(3);
    expect(chequeadorDelModulo(datos(), 'M01', '574').reservas).toEqual([]);
  });
  it('por chequeador (orden alfabético) y por tanque, las encuestas de la más vieja a la más nueva', () => {
    const s = chequeadorSeguimiento(chequeadorDelModulo(datos(), 'M01', '573'));
    expect(s.map((p) => p.nombre)).toEqual(['Laura Conde', 'Luis Méndez']);
    const laura = s[0];
    expect(laura.tanques.map((t) => t.tanque)).toEqual([1, 5]);
    expect(laura.tanques[0].encuestas.map((e) => e.fecha)).toEqual(['2026-06-03', '2026-06-04']);
    expect(laura.tanques[1].reserva.estado).toBe('Soltada');
  });
  it('🔴 la línea de tiempo: cuántos «Sí» y el mayor % por día; el detalle con su % y la observación', () => {
    const s = chequeadorSeguimiento(chequeadorDelModulo(datos(), 'M01', '573'));
    const div = document.createElement('div');
    div.innerHTML = chequeadorCuerpoHTML(s, {});
    const celdas = [...div.querySelectorAll('table')[0].querySelectorAll('tbody tr')[0].querySelectorAll('td')].map((td) => td.textContent);
    expect(celdas).toEqual(['TQ 1 C573', '0', '27%']);
    expect(div.textContent).toContain('Sí 7 %');
    expect(div.textContent).toContain('Estrés: algo raro');
    expect(div.textContent).toContain('soltada el 2026-06-02 por Laura Conde');
    expect(div.querySelectorAll('svg[aria-label="Firma"]').length).toBe(2);
  });
  it('sin nadie, lo dice', () => {
    expect(chequeadorCuerpoHTML([], {})).toContain('Ningún chequeador');
  });
});

let errSpy;
beforeEach(() => {
  store.role = 'administrativo'; store.currentView = 'supervisor';
  store.dateFrom = null; store.dateTo = null;
  store.globalData = datos();
  document.body.innerHTML = '';
  errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { store.globalData = []; errSpy.mockRestore(); });
const click = (el) => el.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
function abrirModulo() {
  const root = document.createElement('div');
  document.body.appendChild(root);
  supervisorView(root);
  const card = root.querySelector('[data-nav="module"]');
  if (card) click(card);
  return root;
}

describe('Chequeador · en la vista del módulo del Supervisor', () => {
  it('🔴 el botón «🦐 Chequeador» con sus tanques; el modal abre en el primero y los selectores cambian', () => {
    const root = abrirModulo();
    const btn = root.querySelector('[data-cheq-open]');
    expect(btn, 'falta el botón').toBeTruthy();
    expect(btn.textContent).toContain('🦐 Chequeador (3)');
    click(btn);
    const modal = root.querySelector('#svCheqModal');
    expect(modal.classList.contains('sv-open')).toBe(true);
    expect(modal.textContent).toContain('Laura Conde');
    const quien = modal.querySelector('[data-cheq-quien]');
    quien.value = 'Luis Méndez';
    quien.dispatchEvent(new window.Event('change', { bubbles: true }));
    expect(modal.querySelector('#svCheqBody').textContent).toContain('TQ 2');
    expect(modal.querySelector('#svCheqBody').textContent).not.toContain('algo raro');
    click(modal.querySelector('[data-cheq-close]'));
    expect(modal.classList.contains('sv-open')).toBe(false);
  });
  it('sin reservas ni encuestas en el módulo, no hay botón ni modal', () => {
    store.globalData = synth();
    const root = abrirModulo();
    expect(root.querySelector('[data-cheq-open]')).toBe(null);
    expect(root.querySelector('#svCheqModal')).toBe(null);
  });
  it('🔴 las filas de Camaronera NO cuentan como Larvicultura (siguen siendo 2 tanques)', () => {
    const root = abrirModulo();
    expect(root.textContent).toContain('Tanques (2)');
  });
});
