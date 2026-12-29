// @vitest-environment happy-dom
/* ============================================================
   LABORATORIO · una celda de número con algo que no lo es (punto 2 del 28-12)

   «<0,02», «Incontable» o «++» en Microbiología, Calidad de Agua o Patología llegaban VACÍOS a la hoja, sin aviso.
   Decisión del usuario: marcar la celda y no guardar ni enviar hasta poner un número o vaciarla.
   Motor entero sobre el shell real; valores FICTICIOS.
   ============================================================ */
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ENGINE = join(process.cwd(), 'public/registros/engine.js');
const SHELL = join(process.cwd(), 'src/views/registros/shell.html');
const EXPORTAR = ['micDispatchNuevo', 'saveMicLocal', 'saveCalLocal', 'savePatLocal', '_micRaw', '_calRaw', '_patRaw', 'micTypeSet',
  'syncCal', 'syncMic', 'syncPat', '_labEnviarPendiente', 'MIC_MOD', 'today'];
const H = {};
const avisos = [];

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
    + '\nH.poner=function(n,v){ eval(n+"=v"); };\n})();';
  globalThis.__ENG = H;
  new Function('window', 'document', 'localStorage', 'globalThis', readFileSync(ENGINE, 'utf8') + epilogo)(
    window, document, globalThis.localStorage, globalThis);
  H.poner('toast', (m) => { avisos.push(String(m)); });
  H.poner('curMod', H.MIC_MOD); H.poner('curTab', 'micnuevo');
});

const FICHAS = [
  ['Microbiología', 'mic', 'mic', '[id^="mic-tb-"]', 'saveMicLocal', '_micRaw'],
  ['Calidad de Agua', 'cal', 'cal', '[id^="cal-tb-"]', 'saveCalLocal', '_calRaw'],
  ['Patología', 'pat', 'pat', '#pat-tb', 'savePatLocal', '_patRaw'],
];

describe.each(FICHAS)('%s', (_n, tipo, pre, tb, guardar, crudo) => {
  let celda;
  beforeEach(() => {
    globalThis.localStorage.clear(); avisos.length = 0;
    H.micTypeSet(tipo);
    H.micDispatchNuevo();
    document.getElementById(pre + '-fm').value = H.today();
    document.getElementById(pre + '-resp').value = 'Persona Ficticia';
    const co = document.getElementById(pre + '-corr'); if (co) co.value = '999';
    celda = document.querySelector(tb).querySelector('input[inputmode="decimal"]:not([readonly])');
  });

  it.each(['<0,02', 'Incontable', '++', '>300'])('🔴 con «%s» no guarda, marca la celda y lo dice', (v) => {
    celda.value = v;
    expect(H[guardar]()).toBe(-1);
    expect(H[crudo]()).toHaveLength(0);
    expect(celda.classList.contains('inp-bad')).toBe(true);
    expect(avisos.join(' ')).toContain(`dice «${v}»`);
    expect(avisos.join(' ')).toContain('Observaciones');
  });

  it('corregida a un número, guarda y quita la marca', () => {
    celda.value = 'Incontable'; H[guardar]();
    celda.value = '7,5';
    expect(H[guardar](), avisos.join(' ')).toBe(1);
    expect(celda.classList.contains('inp-bad')).toBe(false);
  });

  it('una raya suelta es un vacío: no impide guardar el resto', () => {
    const otra = document.querySelector(tb).querySelectorAll('input[inputmode="decimal"]:not([readonly])')[1];
    celda.value = '7,5'; otra.value = '-';
    expect(H[guardar](), avisos.join(' ')).toBe(1);
  });
});

it('🔴 al enviar tampoco sale nada a la red', async () => {
  globalThis.localStorage.clear();
  H.micTypeSet('cal'); H.micDispatchNuevo();
  document.getElementById('cal-resp').value = 'Persona Ficticia';
  document.querySelector('[id^="cal-tb-"] input[inputmode="decimal"]:not([readonly])').value = '<0,02';
  let envios = 0;
  H.poner('gasUrl', () => 'https://script.google.com/macros/s/PRUEBA/exec');
  H.poner('postPayload', async () => { envios += 1; return true; });
  await H.syncCal();
  expect(envios).toBe(0);
});

/* 28-12 (punto 5; usuario: «No enviar y avisar») · con la tabla vaciada salía lo que el equipo guardaba de ese análisis, sin decirlo. */
describe.each([['Microbiología', 'mic', '[id^="mic-tb-"]', 'saveMicLocal', '_micRaw', 'syncMic'], ['Calidad de Agua', 'cal', '[id^="cal-tb-"]', 'saveCalLocal', '_calRaw', 'syncCal'],
  ['Patología', 'pat', '#pat-tb', 'savePatLocal', '_patRaw', 'syncPat']])('punto 5 · %s con la tabla vaciada', (_n, pre, tb, guardar, crudo, enviar) => {
  const celda = () => document.querySelector(tb).querySelector('input[inputmode="decimal"]:not([readonly])');
  let sesiones;
  beforeEach(() => {
    globalThis.localStorage.clear(); avisos.length = 0; sesiones = [];
    H.micTypeSet(pre); H.micDispatchNuevo();
    document.getElementById(pre + '-fm').value = H.today();
    document.getElementById(pre + '-resp').value = 'Persona Ficticia';
    const co = document.getElementById(pre + '-corr'); if (co) co.value = '999';
    H.poner('gasUrl', () => 'https://script.google.com/macros/s/PRUEBA/exec');
    H.poner('syncRateOk', () => true);
    H.poner('_labEnviarPendiente', async (o) => { sesiones.push(...o.toSend.map((r) => r.data.sid)); });
    celda().value = '7,5';
    expect(H[guardar](), avisos.join(' ')).toBe(1);
  });

  it('🔴 no se envía, se dice y lo guardado sigue', async () => {
    celda().value = '';
    await H[enviar]();
    expect(sesiones).toEqual([]);
    expect(avisos.join(' ')).toContain('La tabla está vacía');
    expect(H[crudo]()).toHaveLength(1);
  });

  it('los demás análisis pendientes salen igual', async () => {
    const l = H[crudo](), otra = JSON.parse(JSON.stringify(l[0]));
    otra.id = 'OTRO'; otra.data.sid = 'sid-otro';
    H.poner(crudo, () => l.concat([otra]));
    try { celda().value = ''; await H[enviar](); } finally { H.poner(crudo, H[crudo]); }
    expect(sesiones).toEqual(['sid-otro']);
  });

  it('con datos en la tabla se envía como siempre', async () => {
    await H[enviar]();
    expect(sesiones).toHaveLength(1);
    expect(avisos.join(' ')).not.toContain('vacía');
  });
});
