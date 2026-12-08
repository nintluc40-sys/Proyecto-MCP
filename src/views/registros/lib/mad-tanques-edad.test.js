// @vitest-environment happy-dom
/* ============================================================
   MADURACIÓN · TANQUES · la columna «Edad» (2026-12-08)

   Pedido del usuario: al lado de «Vivos», «Edad»: los días en producción de los animales del lote que están en ese
   tanque; en cuarentena, «0 (10 C)» (0 días de producción, 10 de cuarentena). Decisiones del usuario: en producción, sólo
   los días («12»); con dos lotes, uno por lote («BA 12 · BC 0 (5 C)»). El reloj es el mismo del 📋 Resumen: el del
   lote EN LA SALA del tanque, que acaba a los 15 días del ingreso o con la primera cópula si es antes. Fechas FICTICIAS,
   relativas a hoy.
   ============================================================ */
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ENGINE = join(process.cwd(), 'public/registros/engine.js');
const SHELL = join(process.cwd(), 'src/views/registros/shell.html');
const EXPORTAR = ['renderMadTanques', 'madTanquesSalaChange', '_madTanquesPintaVivos', 'MAD_TQ_VIVOS_KEY', 'today',
  'madEdadDeReloj', 'madEdadTexto', 'madRelojesDeTanque', 'madSumarDias'];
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

const hace = (n) => H.madSumarDias(H.today(), -n);
const R = (lote, ingresoHace, copulaHace = null) => ({ lote, ingreso: hace(ingresoHace), copulaDesde: copulaHace === null ? null : hace(copulaHace), cerrado: null });

describe('Edad · el cálculo', () => {
  it('🔴 en cuarentena: «0 (N C)», con N los días desde el ingreso', () => {
    expect(H.madEdadDeReloj(R('AB', 10), H.today())).toBe('0 (10 C)');
    expect(H.madEdadDeReloj(R('AB', 0), H.today())).toBe('0 (0 C)');
  });
  it('🔴 en producción, sólo los días: desde el día 15 del ingreso…', () => {
    expect(H.madEdadDeReloj(R('AB', 27), H.today())).toBe('12');
    expect(H.madEdadDeReloj(R('AB', 15), H.today())).toBe('0');
  });
  it('🔴 …o desde la primera cópula, si fue antes', () => {
    expect(H.madEdadDeReloj(R('AB', 20, 8), H.today())).toBe('8');
    expect(H.madEdadDeReloj(R('AB', 9, 2), H.today())).toBe('2');
  });
  it('sin reloj conocido, «?»', () => {
    expect(H.madEdadDeReloj({ lote: 'AB', ingreso: '', copulaDesde: null, cerrado: null }, H.today())).toBe('?');
  });
  it('🔴 un lote, sin nombre; dos, uno por lote en orden: «BA 12 · BC 0 (5 C)»', () => {
    expect(H.madEdadTexto([R('AB', 27)], H.today())).toBe('12');
    expect(H.madEdadTexto([R('BA', 27), R('BC', 5)], H.today())).toBe('BA 12 · BC 0 (5 C)');
  });
  it('🔴 el reloj es el del lote EN LA SALA del tanque, y sólo de los lotes con vivos', () => {
    const lotes = { BA: { salas: [{ sala: 'Sala 1', ingreso: hace(30), copulaDesde: null }, { sala: 'Sala 4', ingreso: hace(3), copulaDesde: null }] },
      BC: { salas: [{ sala: 'Sala 4', ingreso: hace(5), copulaDesde: null }] }, ZZ: { salas: [{ sala: 'Sala 4', ingreso: hace(40) }] } };
    const T = { sala: 'Sala 4', tanque: 2, composicion: [{ lote: 'BC', machos: 1, hembras: 0 }, { lote: 'BA', machos: 0, hembras: 3 }, { lote: 'ZZ', machos: 0, hembras: 0 }] };
    const rs = H.madRelojesDeTanque(T, lotes);
    expect(rs.map((r) => r.lote)).toEqual(['BA', 'BC']);
    expect(H.madEdadTexto(rs, H.today())).toBe('BA 0 (3 C) · BC 0 (5 C)');
  });
});

const libro = () => ({
  posiciones: [], avisos: [], hasta: H.today(), fallos: [], recortadas: [],
  lotes: { AB: { cerrado: null, salas: [{ sala: 'Sala 1', ingreso: hace(27), copulaDesde: null }] },
    BC: { cerrado: null, salas: [{ sala: 'Sala 1', ingreso: hace(10), copulaDesde: null }] } },
  tanques: {
    'Sala 1|1': { sala: 'Sala 1', tanque: 1, machos: 12, hembras: 34, composicion: [{ lote: 'AB', codigoGenetico: 'C1', machos: 12, hembras: 34 }] },
    'Sala 1|2': { sala: 'Sala 1', tanque: 2, machos: 5, hembras: 5, composicion: [{ lote: 'BC', codigoGenetico: 'C2', machos: 5, hembras: 5 }] },
  },
});
const abrirSala = (sala) => {
  H.renderMadTanques();
  document.getElementById('mad-tanques-sala').value = sala;
  H.madTanquesSalaChange();
};
const edad = (tq) => document.querySelector('.tq-edad[data-tq="' + tq + '"]');

beforeEach(() => { localStorage.removeItem(H.MAD_TQ_VIVOS_KEY); });

describe('Edad · en la grilla de Tanques', () => {
  it('🔴 la columna «Edad» va justo detrás de «Vivos», en la cabecera y en cada fila', () => {
    abrirSala('Sala 1');
    const th = [...document.querySelectorAll('#fp-tanques thead th')].map((x) => x.textContent);
    expect(th[th.indexOf('Vivos') + 1]).toBe('Edad');
    const fila = edad(1).closest('tr');
    expect(edad(1).previousElementSibling.classList.contains('tq-vivos')).toBe(true);
    expect(fila.querySelectorAll('.tq-edad').length).toBe(1);
    expect(edad(1).textContent).toBe('—');
  });
  it('🔴 «🔄 Ver vivos» la rellena: producción en días, cuarentena «0 (10 C)» (en ámbar); un tanque sin animales, «—»', () => {
    abrirSala('Sala 1');
    H._madTanquesPintaVivos(libro());
    expect(edad(1).textContent).toBe('12');
    expect(edad(2).textContent).toBe('0 (10 C)');
    expect(edad(2).style.color).toBe('#b45309');
    expect(edad(3).textContent).toBe('—');
  });
  it('🔴 desde la referencia guardada, la edad se cuenta a HOY (no se queda en la del día que se guardó)', () => {
    abrirSala('Sala 1');
    H._madTanquesPintaVivos(libro());
    const g = JSON.parse(localStorage.getItem(H.MAD_TQ_VIVOS_KEY));
    g.tanques['Sala 1|1'].relojes[0].ingreso = hace(30);                    // como si se hubiera guardado hace 3 días
    localStorage.setItem(H.MAD_TQ_VIVOS_KEY, JSON.stringify(g));
    abrirSala('Sala 1');
    expect(edad(1).textContent).toBe('15');
  });
  it('una referencia de ANTES (sin relojes) no inventa la edad: «—» hasta el próximo 🔄', () => {
    localStorage.setItem(H.MAD_TQ_VIVOS_KEY, JSON.stringify({ ts: Date.now(), hoy: H.today(),
      tanques: { 'Sala 1|1': { machos: 12, hembras: 34, lotes: 'AB', piscinas: '' } } }));
    abrirSala('Sala 1');
    expect(document.querySelector('.tq-vivos[data-tq="1"]').textContent).toContain('AB');
    expect(edad(1).textContent).toBe('—');
  });
});
