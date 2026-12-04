// @vitest-environment happy-dom
/* ============================================================
   MADURACIÓN · INF. SUPERVISOR · 🔄 «Sincronizar todo» pregunta antes de SUSTITUIR el informe del día (T4.4)

   T4.4 (pauta del 24-11; usuario: «Uno al día: sustituir está bien») · un segundo Inf. Supervisor del mismo día cae en la
   fila del primero y la SUSTITUYE; ☁️ (madMortGuardar) lo pregunta antes, también por lo guardado con 💾. El diagnóstico
   del 03-12 halló que el 🔄 global (syncAll) mandaba lo guardado de Inf. Supervisor SIN esa pregunta, mientras que
   Movimientos, Ingreso, Fin de Ciclo, Tratamientos y Desoves sí pasan por la suya. Aquí: la MISMA pregunta en el 🔄,
   «Cancelar» no envía y la barra dice qué queda pendiente; «Aceptar» envía. Motor REAL; lo de alrededor con `poner`.
   Datos INVENTADOS.
   ============================================================ */
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ENGINE = join(process.cwd(), 'public/registros/engine.js');
const SHELL = join(process.cwd(), 'src/views/registros/shell.html');
const EXPORTAR = ['syncAll', 'MAD_MOD', 'MAD_MORT_HEADERS'];
const H = {};
const avisos = [];
const preguntas = [];
let enviados = [];
let respuesta = true;
let hoja = [];

beforeAll(async () => {
  if (typeof globalThis.localStorage === 'undefined') {
    const m = new Map();
    globalThis.localStorage = {
      getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)),
      removeItem: (k) => m.delete(k), clear: () => m.clear(),
      key: (i) => Array.from(m.keys())[i] ?? null, get length() { return m.size; },
    };
  }
  window.__rgLib = { ...(await import('./security.js')), ...(await import('./modules.js')), ...(await import('./reproductivo.data.js')) };
  const host = document.createElement('div');
  host.className = 'registros-app';
  host.innerHTML = readFileSync(SHELL, 'utf8');
  document.body.appendChild(host);
  const epilogo = '\n;(function(){ var H = globalThis.__ENG;\n'
    + EXPORTAR.map((n) => `try{ H[${JSON.stringify(n)}] = ${n}; }catch(_){}`).join('\n')
    + '\ntry{ H.setToast=function(f){toast=f;}; }catch(_){}'
    + '\ntry{ H.setGasUrl=function(f){gasUrl=f;}; }catch(_){}'
    + '\ntry{ H.setVista=function(m,t){ curMod=m; curTab=t; }; }catch(_){}'
    + '\nH.poner=function(n,v){ eval(n+"=v"); };\n})();';
  globalThis.__ENG = H;
  new Function('window', 'document', 'localStorage', 'globalThis', readFileSync(ENGINE, 'utf8') + epilogo)(
    window, document, globalThis.localStorage, globalThis);
  H.setToast((m) => { avisos.push(String(m)); });
  H.setGasUrl(() => 'https://script.google.com/macros/s/AKfycbPRUEBA/exec');
});

/** Una fila del Inf. Supervisor, en el orden de la hoja. */
const fila = (id, muertas) => {
  const r = H.MAD_MORT_HEADERS.map(() => '');
  const pon = (h, v) => { r[H.MAD_MORT_HEADERS.indexOf(h)] = v; };
  pon('ID', id); pon('Fecha', '2026-11-20'); pon('Lote', 'ZA'); pon('Código genético', 'TST.A1'); pon('Tipo de tanque', 'Desove');
  pon('Hembras muertas', muertas);
  return r;
};

beforeEach(() => {
  localStorage.clear();
  avisos.length = 0; preguntas.length = 0; enviados = [];
  respuesta = true; hoja = [];
  globalThis.confirm = (m) => { preguntas.push(String(m)); return respuesta; }; window.confirm = globalThis.confirm;
  H.setVista(H.MAD_MOD, 'mortdes');
  // Sólo el Inf. Supervisor tiene algo guardado con 💾; las demás fichas de formulario, nada.
  H.poner('madLocLeer', (f) => (f === 'mortdes' ? [{ id: 'l1', payload: { headers: H.MAD_MORT_HEADERS.slice(), rows: [fila('A', 3)] } }] : []));
  H.poner('_madLocEnviar', async (f) => { enviados.push(f); return { outcome: 'ok' }; });
  H.poner('_madIngGasAlDia', async () => 'sello');
  H.poner('_madHojaFresca', async () => hoja);
  H.poner('madHistLeer', () => []);
  H.poner('_madHistCorrActiva', () => null);
});
afterEach(() => { H.setVista(null, 'calidad'); });

describe('Inf. Supervisor · 🔄 global: lo guardado con 💾 pasa por el aviso «se sustituye» (T4.4)', () => {
  it('el fixture ejerce algo: sin informe de ese día en la hoja, envía sin preguntar', async () => {
    await H.syncAll();
    expect(preguntas).toEqual([]);
    expect(enviados).toEqual(['mortdes']);
  });

  it('🔴 con informe de ese día en la hoja: UNA pregunta; «Cancelar» no envía y la barra dice que queda pendiente', async () => {
    hoja = [{ ID: 'A' }];
    respuesta = false;
    await H.syncAll();
    expect(preguntas).toHaveLength(1);
    expect(preguntas[0]).toMatch(/Ya hay un Inf\. Supervisor de ese día[\s\S]*Lote ZA \(TST\.A1\)[\s\S]*SUSTITUYE/);
    expect(enviados).toEqual([]);   // sin la pregunta se enviaba
    expect(avisos.join(' ')).toMatch(/Inf\. Supervisor NO enviado/);
    expect(document.getElementById('slbl').textContent).toMatch(/Inf\. Supervisor pendiente \(¿sustituir el del día\?\)/);
  });

  it('«Aceptar» lo envía', async () => {
    hoja = [{ ID: 'A' }];
    respuesta = true;
    await H.syncAll();
    expect(preguntas).toHaveLength(1);
    expect(enviados).toEqual(['mortdes']);
  });
});
