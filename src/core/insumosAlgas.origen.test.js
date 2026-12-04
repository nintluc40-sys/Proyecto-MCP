/* 🧪 «Insumos Algas» (2026-12-04) · su origen propio, por nombre y por columnas. Sin estas reglas, por NOMBRE caía en Lab_Algas
   (la regla de «algas») y llenaba las vistas de cultivo de filas de dosis; por COLUMNAS, «Corrida» y «Módulos» la daban a otra hoja.
   Las cabeceras reales de producción (detectSheetName.test.js) siguen clasificándose igual con estas reglas. */
import { describe, it, expect } from 'vitest';
import { classifyOrigin, detectSheetName } from './sheets.js';
import { ALG_INS_SHEET, ALG_INS_HEADERS } from '../views/registros/lib/algas-insumos.model.js';

const filaDe = (cab) => Object.fromEntries(cab.map((h) => [h, '1']));

describe('Insumos Algas · origen', () => {
  it('por nombre: su origen, no el de Lab_Algas (que sigue siendo suyo)', () => {
    expect(classifyOrigin(ALG_INS_SHEET)).toBe('Insumos Algas');
    expect(classifyOrigin('  insumos algas ')).toBe('Insumos Algas');
    expect(classifyOrigin('Lab_Algas')).toBe('Lab_Algas');
    expect(classifyOrigin('Bitácora Lab. Algas')).toBe('Lab_Algas');
    expect(classifyOrigin('Maduración Insumos')).toBe('Maduracion');
  });
  it('por columnas, lo mismo que por nombre', () => {
    expect(detectSheetName([filaDe(ALG_INS_HEADERS)], 0)).toBe(classifyOrigin(ALG_INS_SHEET));
  });
  it('la firma es «Bloque» + «Concepto»: sin una de las dos, ya no es ella', () => {
    expect(detectSheetName([filaDe(ALG_INS_HEADERS.filter((h) => h !== 'Concepto'))], 0)).not.toBe('Insumos Algas');
    expect(detectSheetName([filaDe(ALG_INS_HEADERS.filter((h) => h !== 'Bloque'))], 0)).not.toBe('Insumos Algas');
  });
});
