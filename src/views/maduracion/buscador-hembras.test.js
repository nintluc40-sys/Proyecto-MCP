// @vitest-environment happy-dom
/* ============================================================
   MICROCHIPS · el buscador de hembras (punto 17 · 2026-12-25, usuario: «Filtrar y buscar por parte»)

   No filtraba al escribir, y con un código incompleto o mal escrito abría una ficha vacía que decía «no está en la MATRIZ
   (solo tiene eventos en Bitácora)». Ahora filtra al escribir; Enter abre la ficha si coincide UN chip. Datos ficticios.
   ============================================================ */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../core/charts.js', () => ({ makeChart: vi.fn(), destroyChart: () => {}, destroyAllCharts: () => {}, Chart: class {} }));

import { store } from '../../core/store.js';
import { maduracionView } from './index.js';

const MZ = (t, extra = {}) => ({ _SheetOrigin: 'Maduración MATRIZ', 'Trovan ID': t, 'Sala actual': 'S1', 'Tanque actual': 'T1', Estado: 'Vivo', 'Fecha ingreso': '2026-06-01', ...extra });
const EV = (t, fecha) => ({ _SheetOrigin: 'Maduración Bitácora', 'Trovan ID': t, Fecha: fecha, Tipo: 'Desove', Sala: 'S1', Tanque: 'T1' });
/* AB11 y AB22 desovaron; CD33 nunca (no sale en el ranking); EF44 es un chip con dos hembras, la primera ya muerta. */
const DATOS = [MZ('AB11'), MZ('AB22'), MZ('CD33'),
  MZ('EF44', { Lote: 'L1', Estado: 'Muerto', 'Fecha muerte': '2026-06-05' }), MZ('EF44', { Lote: 'L2', 'Fecha ingreso': '2026-06-08' }),
  EV('AB11', '2026-06-02'), EV('AB22', '2026-06-03'), EV('EF44', '2026-06-10')];

describe('Microchips · el buscador de hembras', () => {
  const click = (el) => el.dispatchEvent(new Event('click', { bubbles: true }));
  const caja = () => root.querySelector('#mcSearch');
  const escribe = (t) => { caja().value = t; caja().dispatchEvent(new Event('input', { bubbles: true })); };
  const enter = () => caja().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  const ranking = () => [...root.querySelectorAll('#mcRankCard .mc-trovan')].map((b) => b.textContent);
  const resultados = () => [...root.querySelectorAll('#mcSearchRes [data-mc-female]')].map((b) => b.dataset.mcFemale);
  const abierta = () => root.querySelector('#mcFemaleModal').classList.contains('sv-open');
  const titulo = () => root.querySelector('#mcFemTitle').textContent;
  let root, errSpy;
  beforeEach(() => {
    store.globalData = DATOS;
    root = document.createElement('div'); document.body.appendChild(root);
    errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    maduracionView(root);
    click(root.querySelector('[data-mc-sub="hembras"]'));
  });
  afterEach(() => {
    expect(errSpy).not.toHaveBeenCalled();
    escribe(''); click(root.querySelector('[data-mc-sub="panorama"]'));   // el estado de la vista vive la sesión
    document.body.classList.remove('modal-open'); root.remove(); errSpy.mockRestore();
  });

  it('🔴 al escribir filtra el ranking y enseña lo que coincide, sin cambiar la caja', () => {
    expect(ranking()).toHaveLength(3);
    const antes = caja();
    escribe('ab');
    expect(ranking().sort()).toEqual(['AB11', 'AB22']);
    expect(resultados()).toEqual(['AB11', 'AB22']);
    expect(root.querySelector('.mc-search-hint').textContent).toBe('2 hembra(s)');
    expect(caja(), 'la misma caja: no pierde el foco').toBe(antes);
    escribe('');
    expect([ranking().length, resultados().length]).toEqual([3, 0]);
  });

  it('🔴 Enter con una parte abre la ficha si sólo coincide un chip, aunque no esté en el ranking', () => {
    escribe('d33'); enter();
    expect(ranking()).toEqual([]);
    expect([abierta(), titulo()]).toEqual([true, '🦐 Trovan CD33']);
  });

  it('🔴 con varios no abre ninguna: quedan para elegir, y al pulsar una se abre', () => {
    escribe('AB'); click(root.querySelector('[data-mc-open-search]'));
    expect(abierta()).toBe(false);
    click(root.querySelector('#mcSearchRes [data-mc-female="AB22"]'));
    expect([abierta(), titulo()]).toEqual([true, '🦐 Trovan AB22']);
  });

  it('🔴 con ninguno lo dice, y no abre una ficha vacía', () => {
    escribe('ZZ99'); enter();
    expect(abierta()).toBe(false);
    expect(root.querySelector('#mcSearchRes').textContent).toContain('Ninguna hembra con «ZZ99»');
  });

  it('🔴 «Quitar filtros» también borra lo buscado', () => {
    const sala = root.querySelector('[data-mc-filter="sala"]');
    sala.value = sala.options[sala.options.length - 1].value; sala.dispatchEvent(new Event('change', { bubbles: true }));
    escribe('ZZ99');
    click(root.querySelector('#mcRankCard [data-mc-limpiar]'));
    expect([caja().value, ranking().length]).toEqual(['', 3]);
  });

  it('🔴 un chip reciclado abre la hembra que lo lleva ahora, y la anterior queda a mano', () => {
    escribe('44'); enter();
    expect(resultados()).toHaveLength(2);
    expect([abierta(), titulo()]).toEqual([true, '🦐 Trovan EF44']);
  });
});
