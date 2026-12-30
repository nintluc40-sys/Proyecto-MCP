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
  'syncCal', 'syncMic', 'syncPat', '_labEnviarPendiente', 'MIC_MOD', 'today', 'micTypeToggle', 'patEditSession', 'patSessionKey'];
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

/* 30-12 (punto 3; usuario: «Igual que Bacteriología») · con OTRO tipo de análisis en pantalla, 🔄 enviaba lo pendiente de Microbiología y de
   Calidad de Agua, pero de Patología no salía nada: su borrador se recogía sin filas, se vaciaba y decía «la tabla está vacía». */
describe.each([['Microbiología', 'mic', 'cal', '[id^="mic-tb-"]', 'saveMicLocal', '_micRaw', 'syncMic'],
  ['Calidad de Agua', 'cal', 'mic', '[id^="cal-tb-"]', 'saveCalLocal', '_calRaw', 'syncCal'],
  ['Patología', 'pat', 'mic', '#pat-tb', 'savePatLocal', '_patRaw', 'syncPat']])('punto 3 (30-12) · %s con otro tipo en pantalla', (_n, pre, otro, tb, guardar, crudo, enviar) => {
  const celda = (i = 0) => document.querySelector(tb).querySelectorAll('input[inputmode="decimal"]:not([readonly])')[i];
  let filas;
  beforeEach(() => {
    globalThis.localStorage.clear(); avisos.length = 0; filas = null;
    H.micTypeSet(pre); H.micDispatchNuevo();
    document.getElementById(pre + '-fm').value = H.today();
    document.getElementById(pre + '-resp').value = 'Persona Ficticia';
    const co = document.getElementById(pre + '-corr'); if (co) co.value = '999';
    H.poner('gasUrl', () => 'https://script.google.com/macros/s/PRUEBA/exec');
    H.poner('syncRateOk', () => true);
    H.poner('_labEnviarPendiente', async (o) => { filas = o.toSend.map((r) => JSON.stringify(r.data)); });
    celda().value = '7,5';
    expect(H[guardar](), avisos.join(' ')).toBe(1);
  });
  const cambiarTipo = () => { H.micTypeToggle(otro === 'mic' ? 'bact' : otro); expect(document.querySelector(tb), 'la tabla sigue montada').toBeNull(); };

  it('🔴 lo guardado se envía, y su tabla sigue con lo suyo al volver', async () => {
    cambiarTipo();
    await H[enviar]();
    expect(filas, avisos.join(' ')).toHaveLength(1);
    expect(avisos.join(' ')).not.toContain('vacía');
    expect(H[crudo]()).toHaveLength(1);
    H.micTypeToggle(pre === 'mic' ? 'bact' : pre);
    expect(celda().value.replace('.', ',')).toBe('7,5');
  });

  it('🔴 lo tecleado sin guardar también viaja', async () => {
    celda(1).value = '3,25';
    cambiarTipo();
    await H[enviar]();
    expect(filas.join(' ')).toMatch(/3[.,]25/);
  });
});

it('🔴 abrir otra Patología desde el Historial, con Bacteriología en pantalla, pregunta por la que se dejó sin guardar', () => {
  globalThis.localStorage.clear(); avisos.length = 0;
  H.micTypeSet('pat'); H.micDispatchNuevo();
  document.getElementById('pat-fm').value = H.today(); document.getElementById('pat-resp').value = 'Persona Ficticia';
  const celda = () => document.querySelector('#pat-tb input[inputmode="decimal"]:not([readonly])');
  celda().value = '7,5';
  expect(H.savePatLocal(), avisos.join(' ')).toBe(1);
  const clave = H.patSessionKey(H._patRaw()[0].data);
  celda().value = '9,5';
  H.micTypeToggle('bact');
  const preguntas = [];
  const antes = globalThis.confirm;
  globalThis.confirm = window.confirm = (m) => { preguntas.push(m); return false; };
  try { H.patEditSession(clave); } finally { globalThis.confirm = window.confirm = antes; }
  expect(preguntas).toHaveLength(1);
  H.micTypeToggle('pat');
  expect(celda().value.replace('.', ',')).toBe('9,5');
});
