/* AsT · 🧰 EQUIPOS · el modelo del monolito y su gemelo ES son el MISMO texto (2026-12-25), como en Insumos de Algas. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const INICIO = '// ── modelo de Equipos del As. Técnico';
const FIN = '// ── fin del modelo de Equipos del As. Técnico ──';
const bloque = (ruta) => {
  const s = readFileSync(join(process.cwd(), ruta), 'utf8').split('\r\n').join('\n');
  const a = s.indexOf(INICIO), b = s.indexOf(FIN);
  if (a < 0 || b < a) throw new Error('sin el bloque del modelo: ' + ruta);
  expect(s.indexOf(INICIO, a + 1), 'el bloque aparece una sola vez en ' + ruta).toBe(-1);
  return s.slice(a, b + FIN.length);
};
describe('Equipos del AsT · paridad monolito ↔ gemelo', () => {
  it('🔴 el bloque del modelo es idéntico letra por letra', () => {
    const eng = bloque('public/registros/engine.js');
    expect(eng.length).toBeGreaterThan(5000);
    expect(eng).toBe(bloque('src/views/registros/lib/equipos-ast.model.js'));
  });
  it('el bloque no toca nada del monolito', () => {
    const mod = bloque('src/views/registros/lib/equipos-ast.model.js');
    for (const ajeno of ['escapeHtml', 'toast(', 'document.', 'localStorage', 'sanitizeStr', 'today(']) expect(mod, ajeno).not.toContain(ajeno);
  });
});
