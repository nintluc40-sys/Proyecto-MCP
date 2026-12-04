/* LAB. ALGAS · 🧪 INSUMOS · el modelo del monolito y su gemelo ES son el MISMO texto (2026-12-04). Las pruebas del modelo
   corren sobre el gemelo; sin esta comparación, un cambio en engine.js podría dejarlas probando otra cosa. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const INICIO = '// ── modelo de Insumos de Algas';
const FIN = '// ── fin del modelo de Insumos de Algas ──';
const bloque = (ruta) => {
  const s = readFileSync(join(process.cwd(), ruta), 'utf8').split('\r\n').join('\n');
  const a = s.indexOf(INICIO), b = s.indexOf(FIN);
  if (a < 0 || b < a) throw new Error('sin el bloque del modelo: ' + ruta);
  expect(s.indexOf(INICIO, a + 1), 'el bloque aparece una sola vez en ' + ruta).toBe(-1);
  return s.slice(a, b + FIN.length);
};

describe('Insumos de Algas · paridad monolito ↔ gemelo', () => {
  it('el bloque del modelo es idéntico letra por letra', () => {
    const eng = bloque('public/registros/engine.js');
    const mod = bloque('src/views/registros/lib/algas-insumos.model.js');
    expect(eng.length).toBeGreaterThan(5000);
    expect(eng).toBe(mod);
  });
  it('el bloque no toca nada del monolito (se puede probar fuera de él)', () => {
    const mod = bloque('src/views/registros/lib/algas-insumos.model.js');
    for (const ajeno of ['escapeHtml', 'toast(', 'document.', 'localStorage', 'sanitizeStr', 'today(']) expect(mod, ajeno).not.toContain(ajeno);
  });
});
