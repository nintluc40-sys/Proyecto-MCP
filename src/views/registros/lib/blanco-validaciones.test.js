// @vitest-environment happy-dom
/* ============================================================
   📝 BLANCO · punto 1 de la ronda del 30-12. Datos FICTICIOS.
   Un número que no se entiende («1e») viajaba como borrado y vaciaba el valor bueno de la hoja; un 250 en un % salía como 100, las dos
   veces con «✅». Decisiones del usuario: no enviar y avisar; preguntar antes de borrar; lo que queda en la cola se da por encolado.
   ============================================================ */
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ENGINE = join(process.cwd(), 'public/registros/engine.js');
const SHELL = join(process.cwd(), 'src/views/registros/shell.html');
const EXPORTAR = ['pushHist', 'loadHist', 'histEdit', 'syncBlanco', '_blancoTomarPantalla', '_blancoEditado', 'renderBlanco', '_enqueueSync', '_loadSyncQueue'];
const H = {};
const avisos = [], envios = [], preguntas = [];
let resultado, acepta, alEnviar;

beforeAll(async () => {
  window.__rgLib = { ...(await import('./security.js')), ...(await import('./modules.js')), ...(await import('./reproductivo.data.js')) };
  const host = document.createElement('div');
  host.className = 'registros-app';
  host.innerHTML = readFileSync(SHELL, 'utf8');
  document.body.appendChild(host);
  const epilogo = '\n;(function(){ var H = globalThis.__ENG;\n'
    + EXPORTAR.map((n) => `H[${JSON.stringify(n)}] = ${n};`).join('\n')
    + '\nH.setToast=function(f){toast=f;}; H.setPost=function(f){postPayload=f;}; H.setGasUrl=function(f){gasUrl=f;};'
    + '\nH.setRate=function(f){syncRateOk=f;}; H.setSello=function(f){_madIngGasAlDia=f;};'
    + '\nH.setVista=function(m,t){ curMod=m; curTab=t; }; H.leer=function(n){ return eval(n); };\n})();';
  globalThis.__ENG = H;
  new Function('window', 'document', 'localStorage', 'globalThis', readFileSync(ENGINE, 'utf8') + epilogo)(
    window, document, globalThis.localStorage, globalThis);
  H.setToast((m) => { avisos.push(String(m)); });
  H.setPost(async (b, _url, opts) => {
    envios.push(JSON.parse(JSON.stringify(b)));
    if (alEnviar) alEnviar();
    opts.outcome = resultado;
    if (resultado === 'queued') H._enqueueSync(b, 'r-' + envios.length, 'u', opts.mark);
    return resultado === 'ok';
  });
  H.setGasUrl(() => 'https://script.google.com/macros/s/AKfycbPRUEBA/exec');
  H.setRate(() => true);
  H.setSello(async () => true);
});
beforeEach(() => {
  globalThis.localStorage.clear();
  H.leer('_blancoState = null');   // sin lo que dejó abierto el caso anterior: preguntaría por ello
  avisos.length = envios.length = preguntas.length = 0;
  resultado = 'ok'; acepta = true; alEnviar = null;
  window.confirm = globalThis.confirm = (m) => { preguntas.push(String(m)); return acepta; };
});

const REGISTRO = { fecha: '2026-11-10', corrida: '901', tec: 'Prueba', ll_0: 80, mo_0: 35, hg_3: 12 };   // números, como los guarda la ficha
const LLENO = 9, MORT = 14;
const campo = (n) => document.querySelector('#fp-blanco [name="' + n + '"]');
const teclear = (n, v) => { const c = campo(n); expect(c, 'sin campo ' + n).toBeTruthy(); c.value = v; };
// Como el navegador ante «1e»: la casilla da "" y validity.badInput = true (happy-dom no lo hace).
const noNumero = (n) => { teclear(n, ''); Object.defineProperty(campo(n), 'validity', { configurable: true, value: { badInput: true, valid: false } }); };
const cargar = (extra) => {
  H.setVista(1, 'historial');
  H.pushHist(1, 'calidad', { ...REGISTRO, ...extra });
  H.histEdit(H.loadHist(1).find((x) => x.ficha === 'calidad').id);
  expect(H.leer('_blancoState').orig).toBeTruthy();
  avisos.length = 0;
};
const aviso = () => avisos.join(' | ');
const guardado = () => H.loadHist(1).find((x) => x.ficha === 'calidad').data;

describe('📝 Blanco · un valor malo no sale', () => {
  it('🔴 «1e» no se envía como borrado: avisa, marca la casilla y la corrección sigue ahí', async () => {
    cargar();
    noNumero('mo_0'); teclear('ll_0', '70');
    await H.syncBlanco();
    expect(envios).toHaveLength(0);
    expect(preguntas, 'preguntó por un borrado que no es').toHaveLength(0);
    expect(aviso()).toMatch(/no es un número que se entienda.*Blanco no se envió/);
    expect(campo('mo_0').classList.contains('inp-bad')).toBe(true);
    expect(campo('ll_0').value).toBe('70');
  });

  it('🔴 250 en un % no sale recortado a 100: avisa; corregido, sale y se quita el rojo', async () => {
    cargar();
    teclear('ll_0', '250');
    await H.syncBlanco();
    expect(envios).toHaveLength(0);
    expect(aviso()).toMatch(/fuera de rango: 250 \(permitido 0 a 100\)/);
    expect(campo('ll_0').classList.contains('inp-bad')).toBe(true);
    teclear('ll_0', '-1');
    await H.syncBlanco();
    expect(envios, 'un valor por debajo del mínimo salió').toHaveLength(0);
    teclear('ll_0', '25');
    await H.syncBlanco();
    expect(String(envios[0].rows[0][LLENO])).toBe('25');
  });

  it('un valor antiguo fuera de rango, sin tocar, no impide corregir otra casilla ni viaja', async () => {
    cargar({ ll_0: 140 });
    teclear('mo_0', '30');
    await H.syncBlanco();
    expect(envios, aviso()).toHaveLength(1);
    expect(String(envios[0].rows[0][MORT])).toBe('30');
    expect(envios[0].rows[0][LLENO]).toBe('');
  });

  it('🔴 al cambiar de pestaña con «1e», la casilla conserva el valor que tenía y se dice', () => {
    cargar();
    noNumero('mo_0');
    expect(H._blancoEditado(), 'con sólo un «1e» tecleado, salir no preguntaría').toBe(true);
    teclear('ll_0', '70');
    H._blancoTomarPantalla();
    H.renderBlanco();
    expect(campo('mo_0').value).toBe('35');
    expect(campo('ll_0').value).toBe('70');
    expect(aviso()).toMatch(/se deja el valor que tenía/);
  });
});

describe('📝 Blanco · borrar en la hoja se confirma', () => {
  it('🔴 pregunta diciendo qué se borra; Cancelar no envía y deja lo tecleado', async () => {
    cargar();
    teclear('mo_0', ''); teclear('hg_3', '');
    acepta = false;
    await H.syncBlanco();
    expect(envios).toHaveLength(0);
    expect(preguntas).toHaveLength(1);
    expect(preguntas[0]).toMatch(/BORRAR 2 valor\(es\)/);
    expect(preguntas[0]).toMatch(/· TQ 1\n.*· TQ 4/);
    expect(H.leer('_blancoState')).toBeTruthy();
    acepta = true;
    await H.syncBlanco();
    expect(envios).toHaveLength(1);
    expect(envios[0].vaciar.flat()).toHaveLength(2);
  });

  it('cambiar sin borrar no pregunta, y sale', async () => {
    cargar();
    teclear('ll_0', '70');
    await H.syncBlanco();
    expect(preguntas).toHaveLength(0);
    expect(envios).toHaveLength(1);
  });
});

describe('📝 Blanco · sin señal', () => {
  it('🔴 en la cola: lo dice, Blanco se vacía y el Historial guarda la corrección', async () => {
    cargar();
    resultado = 'queued';
    teclear('ll_0', '70');
    await H.syncBlanco();
    expect(aviso()).toMatch(/está en la cola y saldrá sola/);
    expect(H.leer('_blancoState')).toBeNull();
    expect(H._blancoEditado()).toBe(false);
    expect(String(guardado().ll_0)).toBe('70');
  });

  it('🔴 una segunda corrección del mismo día no expulsa de la cola a la primera, y van en orden', async () => {
    cargar();
    resultado = 'queued';
    teclear('ll_0', '70');
    await H.syncBlanco();
    H.histEdit(H.loadHist(1).find((x) => x.ficha === 'calidad').id);
    teclear('mo_0', '30');
    await H.syncBlanco();
    const q = H._loadSyncQueue().map((x) => x.payload.rows[0]);
    expect(q).toHaveLength(2);
    expect([String(q[0][LLENO]), q[0][MORT]]).toEqual(['70', '']);
    expect([q[1][LLENO], String(q[1][MORT])]).toEqual(['', '30']);
  });

  it('🔴 si no quedó en la cola ni salió, la corrección sigue en Blanco y el Historial no cambia', async () => {
    cargar();
    resultado = 'error';
    teclear('ll_0', '70');
    await H.syncBlanco();
    expect(H.leer('_blancoState')).toBeTruthy();
    expect(String(guardado().ll_0)).toBe('80');
  });

  it('🔴 otro registro abierto mientras se enviaba no se cierra, y la corrección se anota en SU módulo', async () => {
    for (const r of ['ok', 'queued']) {
      globalThis.localStorage.clear();
      cargar();
      resultado = r;
      teclear('ll_0', '70');
      const otro = { ficha: 'calidad', histId: 'x', data: { fecha: '2026-11-11' } };
      globalThis.__otro = otro;
      alEnviar = () => { H.setVista(2, 'blanco'); H.leer('_blancoState = globalThis.__otro'); };
      await H.syncBlanco();
      expect(H.leer('_blancoState'), r).toBe(otro);
      expect(String(guardado().ll_0), r).toBe('70');
      expect(H.loadHist(2), r).toHaveLength(0);
      alEnviar = null; H.leer('_blancoState = null');
    }
  });
});
