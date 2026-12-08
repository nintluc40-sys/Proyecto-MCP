/* 🦐 CAMARONERA · el modelo del monolito y su gemelo ES son el MISMO texto (2026-12-08). Las pruebas del modelo y las
   vistas del MCP usan el gemelo; sin esta comparación, un cambio en engine.js podría dejarlas con otra cosa. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const INICIO = '// ── modelo de Camaronera';
const FIN = '// ── fin del modelo de Camaronera ──';
const bloque = (ruta) => {
  const s = readFileSync(join(process.cwd(), ruta), 'utf8').split('\r\n').join('\n');
  const a = s.indexOf(INICIO), b = s.indexOf(FIN);
  if (a < 0 || b < a) throw new Error('sin el bloque del modelo: ' + ruta);
  expect(s.indexOf(INICIO, a + 1), 'el bloque aparece una sola vez en ' + ruta).toBe(-1);
  return s.slice(a, b + FIN.length);
};

describe('Camaronera · paridad monolito ↔ gemelo', () => {
  it('el bloque del modelo es idéntico letra por letra', () => {
    const eng = bloque('public/registros/engine.js');
    const mod = bloque('src/views/registros/lib/camaronera.model.js');
    expect(eng.length).toBeGreaterThan(5000);
    expect(eng).toBe(mod);
  });
  it('el bloque no toca nada del monolito (se puede probar fuera de él)', () => {
    const mod = bloque('src/views/registros/lib/camaronera.model.js');
    for (const ajeno of ['escapeHtml', 'toast(', 'document.', 'localStorage', 'sanitizeStr', 'today(', 'window.']) expect(mod, ajeno).not.toContain(ajeno);
  });
});
