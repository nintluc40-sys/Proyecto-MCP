// @vitest-environment happy-dom
/* MADURACIÓN · 🏠 SALAS · LA TEMPERATURA AMBIENTE (2026-12-10, usuario).
   «a lado de cada hora … otra columna denominada: Amb.»: el usuario registra la temperatura de la sala y a su lado la del
   ambiente, cada 2 horas. En la hoja «Maduración Sala», 12 columnas nuevas AL FINAL («Temperatura ambiente 2:00» … «0:00»):
   la llave del GAS es posicional [0,1] y añadir al final no mueve nada. Mismo rango que la de la sala (20–36 °C): fuera de él
   se marca y no se guarda. Con ellas la hoja tiene 34 columnas y el tope del GAS (LIMITS.mad.maxCols) sube a 40.
   Arnés: el de mad-salas-toneladas.test.js. Cifras inventadas. */
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ENGINE = join(process.cwd(), 'public/registros/engine.js');
const SHELL = join(process.cwd(), 'src/views/registros/shell.html');
const EXPORTAR = ['renderMadSalas', '_collectSalasGrid', 'buildMadPayload', 'loadMad', 'today', '_madGridDiaDeLaApp',
  'madSalaToneladasDef', 'MAD_SALA_OPTS', 'saveMadSalasGrid', '_madSalasVaciar'];
const H = {};

beforeAll(async () => {
  if (typeof globalThis.localStorage === 'undefined') {
    const m = new Map();
    globalThis.localStorage = {
      getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)),
      removeItem: (k) => m.delete(k), clear: () => m.clear(),
      key: (i) => Array.from(m.keys())[i] ?? null, get length() { return m.size; },
    };
  }
  const seguridad = await import('./security.js');
  const modulos = await import('./modules.js');
  const repro = await import('./reproductivo.data.js');
  window.__rgLib = { ...seguridad, ...modulos, ...repro };

  const host = document.createElement('div');
  host.className = 'registros-app';
  host.innerHTML = readFileSync(SHELL, 'utf8');
  document.body.appendChild(host);

  const epilogo = '\n;(function(){ var H = globalThis.__ENG;\n'
    + EXPORTAR.map((n) => 'try{ H[' + JSON.stringify(n) + '] = ' + n + '; }catch(_){}').join('\n')
    + '\ntry{ H.setToast=function(f){toast=f;}; }catch(_){}\n})();';
  globalThis.__ENG = H;
  new Function('window', 'document', 'localStorage', 'globalThis', readFileSync(ENGINE, 'utf8') + epilogo)(
    window, document, globalThis.localStorage, globalThis,
  );
  H.setToast(() => {});
});

/* 2026-12-18 · el reloj, QUIETO a mediodía de hoy. La grilla cambia de día a las 02:00 (`_madGridDiaDeLaApp`): una suite que
   pasó por esa hora (01:53–02:03 UTC) la cruzó a mitad de una prueba, que sembró en un día y buscó en el otro. */
const relojAMediodia = () => {
  const d = new Date();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0, 0));
};

beforeEach(() => {
  relojAMediodia();
  localStorage.clear();
  H.renderMadSalas();                               // grilla limpia, del día
});
afterEach(() => { vi.useRealTimers(); });

/* Las filas van en el orden de MAD_SALA_OPTS: Sala 1 es la 0. */
const fila = (sala) => H.MAD_SALA_OPTS.indexOf(sala);
const celda = (sala, k) => document.querySelector('[name="sg_' + fila(sala) + '_' + k + '"]');
const HORAS = ['2:00', '4:00', '6:00', '8:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00', '22:00', '0:00'];
const AMB = ['amb_02', 'amb_04', 'amb_06', 'amb_08', 'amb_10', 'amb_12', 'amb_14', 'amb_16', 'amb_18', 'amb_20', 'amb_22', 'amb_00'];
const payload = (d) => H.buildMadPayload('salas', [{ data: d }]);

describe('🏠 Salas · Amb. · en la grilla', () => {
  it('🔴 al lado de CADA hora va su Amb., en la misma fila y con su cabecera', () => {
    const tr = celda('Sala 1', 'temp_02').closest('tr');
    const tds = Array.from(tr.children);
    AMB.forEach((k) => {
      const t = k.replace('amb_', 'temp_');
      const iT = tds.findIndex((td) => td.querySelector('[name$="_' + t + '"]'));
      expect(tds.findIndex((td) => td.querySelector('[name$="_' + k + '"]')), k).toBe(iT + 2);   // entre las dos, la Ent. (10-12 noche)
    });
    const ths = Array.from(document.querySelectorAll('#fp-salas thead tr')[1].children).map((t) => t.textContent.trim());
    expect(ths.filter((t) => t === 'Amb.'), JSON.stringify(ths)).toHaveLength(12);
    expect(ths[ths.indexOf('02:00') + 2], JSON.stringify(ths)).toBe('Amb.');
    expect(ths[ths.indexOf('00:00') + 2]).toBe('Amb.');
  });
  it('🔴 el grupo de arriba cubre las 24 (sala y Amb.): las dos filas de la cabecera casan', () => {
    const f0 = document.querySelectorAll('#fp-salas thead tr')[0];
    const g = Array.from(f0.children).find((t) => /Temperatura/.test(t.textContent));
    expect(Number(g.getAttribute('colspan'))).toBe(36);   // sala, Ent. y Amb.
    const tr = celda('Sala 1', 'temp_02').closest('tr');
    const anchoCab = Array.from(f0.children).reduce((n, t) => n + (Number(t.getAttribute('colspan')) || 1), 0);
    expect(anchoCab).toBe(tr.children.length);
    expect(document.querySelectorAll('#fp-salas thead tr')[1].children.length).toBe(tr.children.length);
  });
  it('🔴 `data-c` único y en el orden que se ve: la Amb. sigue a su hora y los O₂ van detrás (el pegado y las flechas)', () => {
    const tr = celda('Sala 1', 'ras').closest('tr');
    const cs = Array.from(tr.querySelectorAll('[data-c]')).map((el) => Number(el.getAttribute('data-c')));
    expect(new Set(cs).size).toBe(cs.length);
    expect(cs).toEqual([...cs].sort((a, b) => a - b));
    expect(cs).toEqual(cs.map((_c, i) => i));   // sin huecos
    AMB.forEach((k) => expect(Number(celda('Sala 1', k).getAttribute('data-c')), k)
      .toBe(Number(celda('Sala 1', k.replace('amb_', 'temp_')).getAttribute('data-c')) + 2));
  });
  it('la celda es numérica, del mismo rango que la de la sala', () => {
    const c = celda('Sala 3', 'amb_14');
    expect(c.type).toBe('number');
    expect(c.min).toBe(celda('Sala 3', 'temp_14').min);
    expect(c.max).toBe(celda('Sala 3', 'temp_14').max);
  });
});

describe('🏠 Salas · Amb. · lo que se guarda', () => {
  it('🔴 la Amb. tecleada se guarda en su clave, como número', () => {
    celda('Sala 2', 'temp_06').value = '28.4';
    celda('Sala 2', 'amb_06').value = '31.2';
    const d = H._collectSalasGrid().find((x) => x.sala === 'Sala 2');
    expect(d.temp_06).toBe(28.4);
    expect(d.amb_06).toBe(31.2);
  });
  it('🔴 una sala con SÓLO temperatura ambiente también es un registro', () => {
    celda('Sala 4', 'amb_22').value = '26';
    const r = H._collectSalasGrid();
    expect(r.map((x) => x.sala)).toEqual(['Sala 4']);
    expect(r[0].amb_22).toBe(26);
  });
  it('🔴 fuera de rango no se guarda: se marca la celda y se dice que es la AMBIENTE de esa hora', () => {
    celda('Sala 1', 'amb_10').value = '289';
    celda('Sala 1', 'temp_10').value = '28';
    const r = H._collectSalasGrid();
    expect(r[0].amb_10).toBe('');
    expect(celda('Sala 1', 'amb_10').classList.contains('inp-bad')).toBe(true);
    expect(r.fueraDeRango).toEqual([{ sala: 'Sala 1', hora: 'Temperatura ambiente 10:00', valor: '289', igual: false }]);
  });
  it('lo guardado vuelve a la celda al repintar', () => {
    celda('Sala 5', 'amb_00').value = '24.5';
    H.saveMadSalasGrid();
    H.renderMadSalas();
    expect(celda('Sala 5', 'amb_00').value).toBe('24.5');
  });
  it('🔴 una Amb. borrada en pantalla se guarda borrada (como la de la sala)', () => {
    celda('Sala 5', 'amb_00').value = '24.5';
    H.saveMadSalasGrid();
    H.renderMadSalas();
    celda('Sala 5', 'amb_00').value = '';
    expect(H._madSalasVaciar()).toBe(1);
    const g = H.loadMad('salas').find((x) => x.data.sala === 'Sala 5');
    expect(g.data.amb_00).toBe('');
  });
});

describe('🏠 Salas · Amb. · en la hoja «Maduración Sala»', () => {
  it('🔴 12 columnas nuevas AL FINAL, una por hora y en el orden de las de la sala; lo de antes no se mueve', () => {
    const p = payload({ fecha: '2026-12-10', sala: 'Sala 2' });
    expect(p.headers.slice(22, 34)).toEqual(HORAS.map((h) => 'Temperatura ambiente ' + h));
    expect(p.headers.slice(3, 15)).toEqual(HORAS.map((h) => 'Temperatura ' + h));
    expect(p.headers.slice(0, 2)).toEqual(['Fecha', 'Sala']);
    expect(p.headers[21]).toBe('Toneladas');
    expect(p.headers).toHaveLength(54);   // detrás, las 12 de entrada (10-12 noche) y las 8 de O₂ nuevas (21-12)
  });
  it('🔴 cada valor en su columna, y la fila tiene el ancho de la cabecera', () => {
    const d = { fecha: '2026-12-10', sala: 'Sala 2', temp_02: 28 };
    AMB.forEach((k, i) => { d[k] = 20 + i; });
    const p = payload(d);
    expect(p.rows[0]).toHaveLength(p.headers.length);
    HORAS.forEach((h, i) => expect(p.rows[0][p.headers.indexOf('Temperatura ambiente ' + h)], h).toBe(20 + i));
    expect(p.rows[0][p.headers.indexOf('Temperatura 2:00')]).toBe(28);
  });
  it('sin Amb. las columnas viajan vacías', () => {
    const p = payload({ fecha: '2026-12-10', sala: 'Sala 2', temp_02: 28 });
    expect(p.rows[0].slice(22, 34)).toEqual(Array(12).fill(''));
  });
  it('🔴 cabe en el tope del GAS: más ancho, el GAS rechaza el envío entero', () => {
    const gs = readFileSync(join(process.cwd(), 'GAS/Code.gs'), 'utf8');
    const tope = Number(gs.match(/mad:\s*\{ maxRows: \d+, maxCols: (\d+) \}/)[1]);
    expect(payload({ fecha: '2026-12-10', sala: 'Sala 2' }).headers.length).toBeLessThanOrEqual(tope);
    expect(tope).toBe(60);
  });
});
