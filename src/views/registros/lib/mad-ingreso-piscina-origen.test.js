// @vitest-environment happy-dom
/* ============================================================
   MADURACIÓN · INGRESO · «Piscina origen» (2026-12-08)

   Pedido del usuario: junto a «Camaronera origen», un campo para escribir las piscinas que forman el origen del lote
   («555», «19-20»). Decisiones del usuario: en la hoja, la ÚLTIMA columna (detrás de la guía; nada que migrar), y
   OPCIONAL. Es de la composición, como la camaronera. Se ejerce la ficha REAL del motor.
   ============================================================ */
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MAD_INGRESO_HEADERS } from './ficha-maduracion-ingreso.schema.js';

const ENGINE = join(process.cwd(), 'public/registros/engine.js');
const SHELL = join(process.cwd(), 'src/views/registros/shell.html');
const EXPORTAR = ['madIngReiniciar', '_madIngRepHTML', 'madIngCollect', 'buildMadIngresoPayload', 'MAD_ING_HEADERS', '_madBorrAdaptar'];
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
    + EXPORTAR.map((n) => `try{ H[${JSON.stringify(n)}] = ${n}; }catch(_){}`).join('\n')
    + '\ntry{ H.setToast=function(f){toast=f;}; }catch(_){}\n})();';
  globalThis.__ENG = H;
  new Function('window', 'document', 'localStorage', 'globalThis', readFileSync(ENGINE, 'utf8') + epilogo)(
    window, document, globalThis.localStorage, globalThis,
  );
  H.setToast(() => {});
});

const q = (s) => document.querySelector('#fp-ingreso ' + s);
/* Como en mad-ingreso-agua.test.js: la fila REAL del motor, parseada dentro de una tabla (happy-dom). */
const filaTanque = (sala, tanque) => {
  const t = document.createElement('table');
  t.innerHTML = '<tbody>' + H._madIngRepHTML(sala, tanque) + '</tbody>';
  return t.querySelector('tr');
};
const conDosTanques = () => {
  document.getElementById('mi-fecha').value = '2026-10-02';
  document.getElementById('mi-lote').value = 'BQ';
  q('.mi-cg').value = 'OLF5.F2';
  for (const t of [1, 2]) {
    const tr = filaTanque('Sala 4', t);
    q('.mi-reps').appendChild(tr);
    tr.querySelector('.mi-machos').value = '10';
    tr.querySelector('.mi-hembras').value = '12';
  }
};
const PO = MAD_INGRESO_HEADERS.indexOf('Piscina origen');

beforeEach(() => { H.madIngReiniciar(); });

describe('Ingreso · «Piscina origen»', () => {
  it('el motor declara las MISMAS 20 cabeceras que el módulo, con la piscina de origen la última', () => {
    expect(H.MAD_ING_HEADERS).toEqual(MAD_INGRESO_HEADERS);
    expect(PO).toBe(19);
  });

  it('🔴 el campo va en la composición, justo detrás de «Camaronera origen», y es de texto', () => {
    const el = q('.mi-piscina-origen');
    expect(el).not.toBeNull();
    expect(el.type).toBe('text');
    expect(el.closest('label').textContent).toContain('Piscina origen');
    expect(el.closest('label').previousElementSibling.textContent).toContain('Camaronera origen');
    expect(el.getAttribute('placeholder')).toBe('555 o 19-20');
  });

  it('🔴 lo tecleado llega a las filas de la composición, en la última columna, tal cual', () => {
    conDosTanques();
    q('.mi-piscina-origen').value = '19-20';
    const p = H.buildMadIngresoPayload(H.madIngCollect());
    expect(p.headers).toEqual(MAD_INGRESO_HEADERS);
    expect(p.rows).toHaveLength(2);
    expect(p.rows.map((r) => r[PO])).toEqual(['19-20', '19-20']);
    expect(p.rows.every((r) => r.length === MAD_INGRESO_HEADERS.length)).toBe(true);
  });

  it('opcional: sin piscina de origen las filas se escriben igual, con la celda vacía; y «🗑 vaciar» la borra', () => {
    conDosTanques();
    expect(H.buildMadIngresoPayload(H.madIngCollect()).rows.map((r) => r[PO])).toEqual(['', '']);
    q('.mi-piscina-origen').value = '555';
    H.madIngReiniciar();
    expect(q('.mi-piscina-origen').value).toBe('');
  });
});

/* Auditoría del 08-12 · un borrador (o un envío del 📜 Historial) guardado ANTES de esta versión trae el HTML de la ficha
   sin el campo: al restaurarlo, _madBorrAdaptar se lo devuelve, vacío, en cada composición y detrás de la camaronera. */
describe('Ingreso · un borrador de ANTES recupera el campo', () => {
  it('🔴 sin el campo, se le añade uno por composición, detrás de «Camaronera origen», y se puede llenar y enviar', () => {
    conDosTanques();
    const fp = document.getElementById('fp-ingreso');
    fp.querySelectorAll('.mi-piscina-origen').forEach((el) => el.closest('label').remove());   // como un borrador viejo
    expect(q('.mi-piscina-origen')).toBeNull();
    H._madBorrAdaptar('ingreso', fp, '2026-12-08');
    const campos = fp.querySelectorAll('.mi-comp .mi-piscina-origen');
    expect(campos.length).toBe(fp.querySelectorAll('.mi-comp').length);
    expect(campos[0].closest('label').previousElementSibling.textContent).toContain('Camaronera origen');
    campos[0].value = '19-20';
    expect(H.buildMadIngresoPayload(H.madIngCollect()).rows.map((r) => r[PO])).toEqual(['19-20', '19-20']);
  });
  it('un borrador que YA lo trae no se toca (ni se duplica ni pierde lo tecleado)', () => {
    conDosTanques();
    q('.mi-piscina-origen').value = '555';
    const fp = document.getElementById('fp-ingreso');
    H._madBorrAdaptar('ingreso', fp, '2026-12-08');
    expect(fp.querySelectorAll('.mi-piscina-origen').length).toBe(fp.querySelectorAll('.mi-comp').length);
    expect(q('.mi-piscina-origen').value).toBe('555');
  });
});
