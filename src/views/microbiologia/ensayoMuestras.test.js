// @vitest-environment happy-dom
/* Punto 10 (2026-12-30, usuario: «Contarlo y exportarlo») · una muestra de «Maduración · Ensayo» sólo trae valores antes/después, y la vista
   sólo miraba los parámetros generales: «Muestras» decía 0 y ⬇ Reporte y ⬇ Excel, «Sin muestras para exportar». Cifras INVENTADAS. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../core/charts.js', () => ({ makeChart: () => null, destroyChart: () => {}, destroyAllCharts: () => {}, Chart: class {} }));

import { store } from '../../core/store.js';
import { microbiologiaView } from './index.js';

if (typeof globalThis.requestAnimationFrame !== 'function') globalThis.requestAnimationFrame = (cb) => { cb(); return 0; };

const fila = (o) => ({ _SheetOrigin: 'Calidad de Agua', 'Fecha muestreo': '05/06/2026', Departamento: 'Maduración', Sala: '2', 'TQ/N°': '4', ...o });
const ENSAYO = fila({ Formato: 'Maduración · Ensayo', 'S‰ antes': 30, 'S‰ después': 34, 'Calcio antes': 300, 'Calcio después': 400 });
const GENERAL = fila({ Formato: 'Maduración', pH: '8.0', 'TQ/N°': '5' });
let root, libro;
const click = (el) => el.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
const caja = (txt) => [...root.querySelectorAll('.cal-inst')].find((b) => b.textContent.includes(txt)).textContent.replace(/\s+/g, ' ');
const abrir = (filas, sub = 'calidad') => { store.globalData = filas; root.innerHTML = ''; microbiologiaView(root); click(root.querySelector(`[data-mic-sub="${sub}"]`)); };
const excel = () => { libro = null; click(root.querySelector('[data-cal-xlsx]')); return libro; };

beforeEach(() => {
  store.role = 'administrativo'; store.currentView = 'microbiologia';
  document.body.innerHTML = ''; root = document.createElement('div'); document.body.appendChild(root);
  window.XLSX = { utils: { aoa_to_sheet: (a) => { libro = a; return {}; }, book_new: () => ({}), book_append_sheet: () => {} }, writeFile: () => {} };
});
afterEach(() => { delete window.XLSX; vi.restoreAllMocks(); });

describe('punto 10 · el Ensayo cuenta como muestra y se exporta', () => {
  it('🔴 «Muestras» lo cuenta, en Calidad de Agua y en General', () => {
    abrir([ENSAYO]);
    expect(caja('Muestras')).toMatch(/Muestras 1/);
    abrir([ENSAYO], 'general');
    expect(root.textContent, 'su área no salía').not.toContain('Sin muestras en el mes seleccionado');
    abrir([fila({ Formato: 'Maduración', Observaciones: 'sólo una nota' })], 'general');
    expect(root.textContent, 'control: sin nada medido, sigue diciéndolo').toContain('Sin muestras en el mes seleccionado');
  });

  it('🔴 el Excel lleva sus columnas antes/después con sus valores; sin ensayos, ninguna de más', () => {
    abrir([ENSAYO, GENERAL]);
    const [cab, ...filas] = excel();
    expect(cab.slice(4)).toEqual(['pH', 'S‰ antes (‰)', 'S‰ después (‰)', 'Calcio antes (mg/L)', 'Calcio después (mg/L)']);
    expect(filas.map((f) => f.slice(4)).sort()).toEqual([['', 30, 34, 300, 400], [8, '', '', '', '']]);
    abrir([GENERAL]);
    expect(excel()[0].slice(4)).toEqual(['pH']);
  });

  it('🔴 el Reporte los escribe', async () => {
    let blob = null;
    vi.spyOn(URL, 'createObjectURL').mockImplementation((b) => { blob = b; return 'blob:x'; });
    abrir([ENSAYO]);
    click(root.querySelector('[data-cal-export]'));
    const txt = await blob.text();
    expect(txt).toContain('Muestras: 1');
    expect(txt).toMatch(/S‰ después: 34/);
  });

  it('no entra en cumplimiento, severidad ni WQI: con una general en rango, las cifras son las suyas', () => {
    abrir([GENERAL]);
    const solo = ['Cumplimiento', 'Fuera de rango'].map(caja), wqi = root.querySelector('.cal-an-wqi').textContent;
    abrir([GENERAL, ENSAYO]);
    expect(['Cumplimiento', 'Fuera de rango'].map(caja)).toEqual(solo);
    expect(root.querySelector('.cal-an-wqi').textContent).toBe(wqi);
    abrir([ENSAYO]);
    expect(root.querySelector('.cal-an-wqi').textContent).toBe('—');
    expect(root.textContent, 'por parámetro remite a su pestaña').toContain('están en ⚗️ Ensayo');
  });
});
