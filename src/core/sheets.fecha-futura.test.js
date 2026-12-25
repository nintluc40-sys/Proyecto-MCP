/* ============================================================
   PUNTO 21 (2026-12-25) · UNA FECHA FUTURA MAL TECLEADA NO MUEVE «LO MÁS RECIENTE»

   Los botones de 7 y 30 días cuentan hacia atrás desde `latestDateMs`. Un año mal tecleado en una sola fila lo llevaba
   al futuro, y los atajos quedaban vacíos en todas las vistas. Datos ficticios; el reloj va fijado.
   ============================================================ */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { applySheets } from './sheets.js';
import { store } from './store.js';

const dia = (ms) => { const d = new Date(ms); return [d.getDate(), d.getMonth() + 1, d.getFullYear()]; };
const cargar = (...fechas) => applySheets({ 'Datos Larvicultura - M01': fechas.map((Fecha) => ({ _SheetOrigin: 'Larvicultura', Fecha })) });

beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2026, 9, 26, 7, 0, 0)); });
afterEach(() => { vi.useRealTimers(); });

describe('punto 21 · las fechas posteriores a hoy', () => {
  it('🔴 no cuentan como la más reciente, y la fila se carga igual', () => {
    expect(cargar('25/10/2026', '25/10/2027', '27/10/2026')).toBe(3);
    expect(store.globalData).toHaveLength(3);
    expect(dia(store.latestDateMs)).toEqual([25, 10, 2026]);
  });

  it('las de HOY sí cuentan, también a primera hora (la fecha se lee al mediodía)', () => {
    cargar('25/10/2026', '26/10/2026');
    expect(dia(store.latestDateMs)).toEqual([26, 10, 2026]);
  });
});
