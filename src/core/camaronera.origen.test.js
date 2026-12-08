/* 🦐 Camaronera (2026-12-08) · las dos hojas de la ficha Chequeador tienen su origen, por nombre y por columnas. Sin estas
   reglas, por columnas (Módulo, Corrida, Tanque) las reclamaba Larvicultura y sus filas entraban en los tableros como tanques. */
import { describe, it, expect } from 'vitest';
import { classifyOrigin, detectSheetName } from './sheets.js';
import { CAM_SHEET_RES, CAM_SHEET_ENC, CAM_RES_HEADERS, CAM_ENC_HEADERS } from '../views/registros/lib/camaronera.model.js';

const filaDe = (cab) => Object.fromEntries(cab.map((h) => [h, '1']));

describe('Camaronera · origen', () => {
  it('por nombre', () => {
    expect(classifyOrigin(CAM_SHEET_RES)).toBe('Camaronera Reservas');
    expect(classifyOrigin(CAM_SHEET_ENC)).toBe('Camaronera Encuestas');
    expect(classifyOrigin(' camaronera encuestas ')).toBe('Camaronera Encuestas');
  });
  it('🔴 por columnas, lo mismo que por nombre (y no Larvicultura)', () => {
    expect(detectSheetName([filaDe(CAM_RES_HEADERS)], 0)).toBe('Camaronera Reservas');
    expect(detectSheetName([filaDe(CAM_ENC_HEADERS)], 0)).toBe('Camaronera Encuestas');
  });
  it('las firmas necesitan sus dos columnas', () => {
    expect(detectSheetName([filaDe(CAM_ENC_HEADERS.filter((h) => h !== 'Revisé microbiología'))], 0)).not.toBe('Camaronera Encuestas');
    expect(detectSheetName([filaDe(CAM_RES_HEADERS.filter((h) => h !== 'Cerrada por'))], 0)).not.toBe('Camaronera Reservas');
  });
});
