// @vitest-environment happy-dom
/* 🦐 SUPERVISOR · el modal «Chequeador» de la vista del módulo (2026-12-08, usuario). Datos ficticios con la forma de las
   hojas que escribe la ficha (Camaronera Reservas / Encuestas). Se prueba la capa pura y, de punta a punta, que el
   Supervisor lo ve en SU módulo: botón con el número de tanques, modal por chequeador y tanque, y la línea de tiempo. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../core/charts.js', () => ({ makeChart: () => null, destroyChart: () => {}, destroyAllCharts: () => {}, Chart: class {} }));

import { store } from '../../core/store.js';
import { supervisorView } from './index.js';
import { chequeadorDelModulo, chequeadorSeguimiento, chequeadorCuerpoHTML, calendarioHTML } from './chequeador.js';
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
  const cuerpo = (sel = {}) => {
    const s = chequeadorSeguimiento(chequeadorDelModulo(datos(), 'M01', '573'));
    const div = document.createElement('div');
    div.innerHTML = chequeadorCuerpoHTML(s, sel);
    return div;
  };
  /* 🔴 Punto 9 (2026-12-28): con una «Fecha» vacía junto a una válida, el recorrido de los meses no terminaba y colgaba la página. */
  it('🔴 punto 9 · una encuesta sin fecha legible no cuelga el calendario: se avisa y sigue en la tabla', () => {
    const conFecha = (...fs) => {
      const s = chequeadorSeguimiento(chequeadorDelModulo([RES(1, 'Laura Conde'), ...fs.map((f) => ({ ...ENC(1, '2026-06-03', 'Laura Conde'), Fecha: f }))], 'M01', '573'));
      const div = document.createElement('div');
      div.innerHTML = chequeadorCuerpoHTML(s, {});
      return div;
    };
    const div = conFecha('2026-06-03', '', 'ayer');
    expect(div.querySelectorAll('[data-cheq-mes]').length).toBe(1);
    expect(div.querySelectorAll('[data-cheq-dia]').length).toBe(1);
    expect(div.querySelector('[data-cheq-sinfecha]').textContent).toContain('2 encuesta(s) sin fecha legible: están en la tabla');
    expect(div.querySelectorAll('[data-cheq-tabla] tbody tr').length).toBe(3);
    const solas = conFecha('');
    expect(solas.querySelector('[data-cheq-sinfecha]').textContent).toContain('1 encuesta(s)');
    expect(solas.textContent).not.toContain('Sin encuestas todavía');
    expect(conFecha('2026-06-03').querySelector('[data-cheq-sinfecha]')).toBe(null);
    // un mes que no existe tampoco se recorre
    expect(calendarioHTML([{ tanque: 1, corrida: '573', encuestas: [{ fecha: '2026-13-01' }] }])).toContain('1 encuesta(s)');
  });
  it('🔴 el calendario: un mes en cuadrícula de lunes a domingo; cada día, cuántas encuestas y el «Sí/contestadas» de cada tanque', () => {
    const div = cuerpo();
    const mes = div.querySelector('[data-cheq-mes="2026-06"]');
    expect(mes, 'junio 2026').toBeTruthy();
    expect(div.textContent).toContain('Junio 2026');
    expect(div.querySelector('[data-cheq-cal="2026-06-01"]').textContent).toBe('1');   // 1-jun-2026 es lunes: sin hueco
    expect(mes.children[7].getAttribute('data-cheq-cal')).toBe('2026-06-01');
    expect(div.querySelectorAll('[data-cheq-cal]').length + div.querySelectorAll('[data-cheq-dia]').length).toBe(30);
    const d3 = div.querySelector('[data-cheq-dia="2026-06-03"]'), d4 = div.querySelector('[data-cheq-dia="2026-06-04"]');
    expect(d3.querySelector('[data-cheq-n]').textContent).toBe('1 enc.');
    expect(d3.querySelector('[data-cheq-sem]').textContent).toBe('T1 0/12');
    expect(d3.querySelector('[data-cheq-sem]').getAttribute('data-cheq-sem')).toBe('excelente');
    expect(d4.querySelector('[data-cheq-sem]').textContent).toBe('T1 2/12');
    expect(d4.querySelector('[data-cheq-sem]').getAttribute('data-cheq-sem')).toBe('bueno');
  });
  it('🔴 la leyenda del semáforo, junto a los filtros: Excelente, Bueno, Regular y Grave con sus colores', () => {
    const ley = cuerpo().querySelector('.sv-micro-filters .cheq-sem-ley');
    const muestras = [...ley.children].map((x) => x.querySelector('span'));
    expect(ley.textContent.replace(/\s+/g, ' ').trim()).toBe('Excelente Bueno Regular Grave');
    expect(muestras.map((x) => x.style.background)).toEqual(['#2563eb', '#16a34a', '#ca8a04', '#dc2626']);
  });
  it('🔴 la tabla: bajo cada pregunta, «Resp.» y «%» en casillas separadas; el «2/12» con su color; observación y firma', () => {
    const div = cuerpo();
    const t = div.querySelector('[data-cheq-tabla]');
    const [h1, h2] = t.querySelectorAll('thead tr');
    const nec = [...h1.children].find((th) => th.textContent === 'Necrosis abundante');
    expect(nec.getAttribute('colspan')).toBe('2');
    expect([...h2.children].slice(0, 2).map((x) => x.textContent)).toEqual(['Resp.', '%']);
    expect(h2.children.length).toBe(CAM_ITEMS.length * 2);
    const fila = [...t.querySelectorAll('tbody tr')][0];                       // la más nueva: 2026-06-04 · TQ 1
    const td = [...fila.children].map((x) => x.textContent);
    expect(td.slice(0, 3)).toEqual(['2026-06-04 08:00', 'TQ 1 C573', '2/12']);
    const k = 3 + CAM_ITEMS.findIndex((it) => it.k === 'necrosis') * 2;
    expect([td[k], td[k + 1]]).toEqual(['Sí', '7 %']);
    const ko = 3 + CAM_ITEMS.findIndex((it) => it.k === 'lipidos') * 2;
    expect([td[ko], td[ko + 1]]).toEqual(['No', '—']);
    expect(div.textContent).toContain('Estrés: algo raro');
    expect(div.textContent).toContain('soltada el 2026-06-02 por Laura Conde');
    expect(t.querySelectorAll('svg[aria-label="Firma"]').length).toBe(2);
  });
  it('🔴 el filtro de un tanque deja en el calendario y en la tabla sólo ese tanque', () => {
    const todos = cuerpo();
    expect(todos.querySelector('[data-cheq-tq]').value).toBe('*');
    expect(todos.querySelectorAll('[data-cheq-tabla] tbody tr').length).toBe(2);
    const uno = cuerpo({ tanque: '573|5' });                                     // el soltado, sin encuestas
    expect(uno.querySelector('[data-cheq-dia]')).toBe(null);
    expect(uno.textContent).toContain('Sin encuestas todavía.');
    const tq1 = cuerpo({ tanque: '573|1' });
    expect(tq1.querySelectorAll('[data-cheq-dia]').length).toBe(2);
    expect([...tq1.querySelector('[data-cheq-tabla] thead tr').children].map((x) => x.textContent)).not.toContain('Tanque');
  });
  it('🔴 el filtro de UN día: la tabla sólo con ese día; el día queda marcado en el calendario', () => {
    const div = cuerpo({ fecha: '2026-06-03' });
    const filas = [...div.querySelectorAll('[data-cheq-tabla] tbody tr')];
    expect(filas.length).toBe(1);
    expect(filas[0].children[0].textContent).toBe('2026-06-03 08:00');
    expect(div.querySelector('[data-cheq-fecha]').value).toBe('2026-06-03');
    expect(div.querySelector('[data-cheq-dia="2026-06-03"]').style.border).toContain('2px');
    expect(div.querySelector('[data-cheq-dia="2026-06-04"]').style.border).toContain('1px');
    expect(div.querySelector('[data-cheq-todo]').disabled).toBe(false);
    expect(cuerpo().querySelector('[data-cheq-todo]').disabled).toBe(true);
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
    // el calendario y los filtros, dentro del modal (Luis: TQ 2 el 04-jun)
    const body = modal.querySelector('#svCheqBody');
    click(body.querySelector('[data-cheq-dia="2026-06-04"]'));
    expect(body.querySelector('[data-cheq-fecha]').value).toBe('2026-06-04');
    expect(body.querySelectorAll('[data-cheq-tabla] tbody tr').length).toBe(1);
    click(body.querySelector('[data-cheq-dia="2026-06-04"]'));                    // otra vez: lo suelta
    expect(body.querySelector('[data-cheq-fecha]').value).toBe('');
    const f = body.querySelector('[data-cheq-fecha]');
    f.value = '2026-06-05'; f.dispatchEvent(new window.Event('change', { bubbles: true }));
    expect(body.textContent).toContain('Sin encuestas.');
    click(body.querySelector('[data-cheq-todo]'));
    expect(body.querySelectorAll('[data-cheq-tabla] tbody tr').length).toBe(1);
    const quien2 = modal.querySelector('[data-cheq-quien]');                    // el cuerpo se repintó: el selector es otro
    quien2.value = 'Laura Conde'; quien2.dispatchEvent(new window.Event('change', { bubbles: true }));
    const tq = modal.querySelector('[data-cheq-tq]');
    tq.value = '573|1'; tq.dispatchEvent(new window.Event('change', { bubbles: true }));
    expect(modal.querySelector('#svCheqBody').textContent).toContain('Encuestas de TQ 1 · C573');
    modal.querySelector('[data-cheq-tq]').value = '*';
    modal.querySelector('[data-cheq-tq]').dispatchEvent(new window.Event('change', { bubbles: true }));
    expect(modal.querySelector('#svCheqBody').textContent).toContain('Encuestas de todos sus tanques');
    click(modal.querySelector('[data-cheq-close]'));
    expect(modal.classList.contains('sv-open')).toBe(false);
    // al reabrir, sin el día escogido antes
    click(modal.querySelector('#svCheqBody [data-cheq-dia="2026-06-04"]'));
    expect(modal.querySelector('[data-cheq-fecha]').value).toBe('2026-06-04');
    click(modal.querySelector('[data-cheq-close]'));
    click(btn);
    expect(modal.querySelector('[data-cheq-fecha]').value).toBe('');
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
