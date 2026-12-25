// @vitest-environment happy-dom
/* OBSERVACIONES HASTA 500 (2026-12-25, diagnóstico, punto 9; usuario: «Hasta 500 letras»). Se cortaban a 200 al enviar, sin
   aviso: la casilla dejaba escribir más. Aquí, el envío REAL de cada ficha y que ninguna casilla de observaciones quede sin
   tope. La observación por tanque de Calidad de Agua sigue en 200 (decisión del 15-10). Motor real; datos ficticios. */
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ENGINE = join(process.cwd(), 'public/registros/engine.js');
const SHELL = join(process.cwd(), 'src/views/registros/shell.html');
const EXPORTAR = ['buildControlPayload', 'buildDesinfeccionPayload', 'buildDatosPayload', 'buildMicPayload', 'buildPatPayload', '_dxCatTable',
  'patRowHtml', 'DESINF_TYPES', 'PTIMES'];
const H = {};
const src = readFileSync(ENGINE, 'utf8');

beforeAll(async () => {
  window.__rgLib = { ...(await import('./security.js')), ...(await import('./modules.js')), ...(await import('./reproductivo.data.js')) };
  const host = document.createElement('div');
  host.className = 'registros-app';
  host.innerHTML = readFileSync(SHELL, 'utf8');
  document.body.appendChild(host);
  const m = new Map();
  const almacen = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); },
    clear: () => m.clear(), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; } };
  globalThis.__ENG = H;
  new Function('window', 'document', 'localStorage', 'globalThis', src + '\n;(function(){ var H = globalThis.__ENG;\n'
    + EXPORTAR.map((n) => `H[${JSON.stringify(n)}] = ${n};`).join('\n') + '\nvar _le = loadE; H.conFichas = function(f){ loadE = f || _le; };\n})();')(window, document, almacen, globalThis);
});

const LARGA = 'ñ'.repeat(600);
const F = '2026-12-20';
const col = (p, n) => p.rows[0][p.headers.indexOf(n)];

describe('el envío lleva 500 letras, no 200', () => {
  it('🔴 Parámetros y Desinfección (por elemento y generales)', () => {
    const c = H.buildControlPayload(1, { fecha: F, corrida: '601', ['od_0_' + H.PTIMES[0]]: '5', obs: LARGA });
    expect(String(c.rows[0].at(-1))).toHaveLength(500);
    const d = H.buildDesinfeccionPayload(1, { fecha: F, corrida: '601', dx_1_materiales_0_obs: LARGA,
      ['dx_' + H.DESINF_TYPES.find((t) => t.obsGen).n + '_obsgen']: LARGA });
    expect(d.rows.map((r) => r[7].length)).toEqual([500, 500]);
  });

  it('🔴 Microbiología y Patología', () => {
    const mic = H.buildMicPayload([{ id: 'x', data: { fechaMuestreo: F, corrida: '601', formato: 'larvas', obs: LARGA } }]);
    expect(mic.rows[0].filter((v) => String(v).startsWith('ñ')).map((v) => v.length)).toEqual([500]);
    const pat = H.buildPatPayload([{ id: 'x', data: { fechaMuestreo: F, corrida: '601', muestra: 'A', obs: LARGA } }]);
    expect(pat.rows[0].filter((v) => String(v).startsWith('ñ')).map((v) => v.length)).toEqual([500]);
  });

  it('la de por tanque de Calidad de Agua sigue en 200', () => {
    const p = H.buildDatosPayload(1, ['calagua'], { dataByFicha: { calagua: { fecha: F, corrida: '601', cm_0: '3', ob_0: LARGA } }, fecha: F });
    expect(col(p, 'Observaciones')).toHaveLength(200);
  });
});

describe('ninguna casilla de observaciones deja escribir más de lo que se guarda', () => {
  it('🔴 las del motor llevan su tope', () => {
    const casillas = src.match(/<(?:textarea|input)\b[^>]*(?:-obs\b|_obs"|name="obs"|mt-dosis|data-k="obs")[^>]*>?/g)
      .filter((t) => !/type="(?:date|checkbox)"/.test(t) && !/Notas adicionales/.test(t));   // Población: esa nota no viaja (punto 54)
    expect(casillas.length).toBeGreaterThan(9);
    expect(casillas.filter((t) => !/maxlength/.test(t))).toEqual([]);
    const pat = H.patRowHtml(0, {});
    expect(pat).toMatch(/name="pat_0_obs" maxlength="500"/);
    expect(pat).toMatch(/name="pat_0_lote" maxlength="200"/);
  });

  it('🔴 y las de los módulos de pintado', () => {
    [readFileSync('src/views/registros/fichas/params.render.js', 'utf8'), readFileSync('src/views/registros/fichas/desinfeccion.render.js', 'utf8')]
      .forEach((s) => expect(s).toMatch(/<textarea name="[^"]*obs[^"]*" maxlength="500"/));
  });
});

/* 2026-12-25 (diagnóstico, punto 54; usuario: «Enviar el Estadío y rotular») */
describe('lo que se llena y no llegaba a la hoja', () => {
  const envio = (dataByFicha) => H.buildDatosPayload(1, Object.keys(dataByFicha), { dataByFicha, fecha: F });
  const peso = { fecha: F, corrida: '601', pg_0: '210', e_0: 'PL9' };
  it('🔴 el Estadío de Peso viaja si ninguna otra ficha lo trae, y no pisa al de las demás', () => {
    expect(col(envio({ plg: peso }), 'Estadío')).toBe('PL9');
    expect(col(envio({ plg: peso, poblacion: { fecha: F, corrida: '601', po_0: '4300', e_0: 'PL8' } }), 'Estadío')).toBe('PL8');
  });
  it('🔴 enviando Peso SOLA, no pisa el Estadío que otra ficha de ese día ya tiene aquí; sí en 📝 Blanco', () => {
    const otra = (d) => H.conFichas((m, f) => (f === 'plg' ? { data: peso } : f === 'calidad' ? { data: d } : null));
    const sola = (o) => H.buildDatosPayload(1, ['plg'], o);
    try {
      otra({ fecha: F, e_0: 'PL10' });
      expect(col(sola(), 'Estadío')).toBe('');              // vacío: la hoja conserva el de Calidad
      expect(col(sola(), 'Plg')).toBe('210');
      expect(col(sola({ dataByFicha: { plg: peso }, blanco: true }), 'Estadío')).toBe('PL9');
      otra({ fecha: '2026-12-19', e_0: 'PL8' });            // de otro día: no cuenta
      expect(col(sola(), 'Estadío')).toBe('PL9');
      otra({ fecha: F, e_0: '' });
      expect(col(sola(), 'Estadío')).toBe('PL9');
    } finally { H.conFichas(null); }
  });
  it('el Estadío solo, sin ningún peso, no crea una fila', () => {
    expect(envio({ plg: { fecha: F, corrida: '601', e_0: 'PL9' } }).rows).toEqual([]);
  });
  it('🔴 las casillas que no viajan lo dicen en su rótulo', () => {
    const leer = (f) => readFileSync('src/views/registros/' + f, 'utf8');
    const no = ' · no va a la hoja';
    ['calidad', 'despacho', 'poblacion'].forEach((f) => expect(leer('lib/ficha-' + f + '.schema.js')).toContain("'Hora" + no + "'"));
    ['plg', 'poblacion', 'calagua'].forEach((f) => expect(leer('lib/ficha-' + f + '.schema.js')).toContain("'N° Siembra" + no + "'"));
    expect(leer('fichas/poblacion.render.js')).toContain('Observaciones' + no);
    expect(src.split(no + '</label>').length - 1).toBe(10);   // 📝 Blanco (9) y las de Calidad de Agua del laboratorio
  });
});
