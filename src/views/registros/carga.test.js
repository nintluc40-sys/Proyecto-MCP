// @vitest-environment happy-dom
/* ============================================================
   REGISTROS · la carga del motor y la versión publicada (pauta 5, 2026-10-22, usuario)

   El shell de Registros (`shell.html`) va DENTRO del bundle; el motor (`engine.js`), aparte, y se carga la
   primera vez que se entra en la vista. Una pestaña abierta antes de un despliegue montaba el shell viejo con el motor
   nuevo. Se vigila:
     · con OTRO build publicado, el motor NO se carga y se pide recargar;
     · «Abrir igualmente» repone el shell y carga el motor sin volver a preguntar (decisión del usuario);
     · «Recargar» recarga;
     · con el MISMO build, o sin sellar (dev, pruebas), se carga como siempre;
     · si se cambia de vista mientras carga, el motor encuentra igual el shell en el documento (punto 6, 2026-12-30).
   Red de mentira (version.json); los <script> del motor se apuntan sin ejecutarse.
   ============================================================ */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const PROPIA = 'aaaaaaaaaaaa';
const OTRA = 'bbbbbbbbbbbb';

let publicada;   // la huella que contesta version.json
let pedidas;     // las URL pedidas a la red
let motor;       // los src de los <script> del motor que se intentaron cargar
let fetchReal;

const esperar = async () => { for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0)); };
async function montar(huella) {
  document.head.innerHTML = `<meta name="mcp-build" content="${huella}">`;
  const { registrosView } = await import('./index.js');
  const root = document.getElementById('root');
  registrosView(root);
  await esperar();
  return root;
}

beforeEach(() => {
  vi.resetModules();   // `host` y la promesa de carga son del módulo: cada prueba, uno nuevo
  document.body.innerHTML = '<div id="root"></div>';
  publicada = PROPIA;
  pedidas = [];
  motor = [];
  fetchReal = globalThis.fetch;
  globalThis.fetch = async (url) => {
    pedidas.push(String(url));
    if (String(url).includes('version.json')) return { ok: true, json: async () => ({ build: publicada }) };
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const anadir = document.head.appendChild.bind(document.head);
  /* No se ejecuta: basta con saber que se pidió. Pero se da por CARGADO (su `onload`), como el navegador: hasta el 16-12 el
     motor iba detrás de `qrcode.js` (`cargarMotor`), y sin ese aviso la prueba nunca veía pedir `engine.js` (B10, 2026-11-08). */
  vi.spyOn(document.head, 'appendChild').mockImplementation((el) => {
    if (el.tagName === 'SCRIPT') { motor.push(el.getAttribute('src')); setTimeout(() => el.onload && el.onload(), 0); return el; }
    return anadir(el);
  });
});
afterEach(() => { globalThis.fetch = fetchReal; vi.restoreAllMocks(); });

const versionPedida = () => pedidas.filter((u) => u.includes('version.json')).length;
/** Lo que se pidió del motor, sin la base: ['engine.js'] si se cargó (`qrcode.js` se retiró con Evidencias, 16-12). */
const motorPedido = () => motor.map((src) => String(src).replace(/^.*registros\//, ''));

// Importar la vista (con `resetModules`, una vez por prueba) cuesta segundos: con la máquina cargada, los 5 s de vitest
// darían un rojo falso.
describe('Registros · pauta 5 · el motor no se mezcla con el de otro build', { timeout: 30000 }, () => {
  it('🔴 con OTRO build publicado, el motor NO se carga y se pide recargar', async () => {
    publicada = OTRA;
    const root = await montar(PROPIA);
    expect(versionPedida(), 'control: preguntó por la versión publicada').toBe(1);
    expect(motor, 'cargó el motor de otro build').toEqual([]);
    expect(root.textContent).toContain('Hay una versión nueva de la app');
    expect(root.querySelector('[data-rg-version="recargar"]')).toBeTruthy();
    expect(root.querySelector('#pin'), 'el shell no debe quedar montado sin su motor').toBe(null);
  });

  it('🔴 «Abrir igualmente» repone el shell y carga el motor, sin volver a preguntar', async () => {
    publicada = OTRA;
    const root = await montar(PROPIA);
    root.querySelector('[data-rg-version="abrir"]').click();
    await esperar();
    expect(root.querySelector('#pin'), 'el shell vuelve').toBeTruthy();
    expect(motorPedido(), 'el motor: engine.js, y nada más').toEqual(['engine.js']);
    expect(versionPedida()).toBe(1);
  });

  it('🔴 «Recargar» recarga la página', async () => {
    publicada = OTRA;
    const reload = vi.spyOn(window.location, 'reload').mockImplementation(() => {});
    const root = await montar(PROPIA);
    root.querySelector('[data-rg-version="recargar"]').click();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('con el MISMO build, el motor se carga como siempre', async () => {
    const root = await montar(PROPIA);
    expect(versionPedida()).toBe(1);
    expect(motorPedido(), 'el motor: engine.js, y nada más').toEqual(['engine.js']);
    expect(root.querySelector('#pin')).toBeTruthy();
    expect(root.textContent).not.toContain('Hay una versión nueva');
  });

  it('sin sellar (dev, pruebas), ni pregunta: el motor se carga como siempre', async () => {
    publicada = OTRA;
    await montar('sin-sellar');
    expect(versionPedida()).toBe(0);
    expect(motorPedido(), 'el motor: engine.js, y nada más').toEqual(['engine.js']);
  });
});

describe('Registros · punto 6 (30-12) · cambiar de vista mientras carga el motor', { timeout: 30000 }, () => {
  let script;   // el <script> del motor, que «llega» cuando la prueba lo dice
  beforeEach(() => {
    script = null;
    document.head.appendChild.mockImplementation((el) => { script = el; motor.push(el.getAttribute('src')); return el; });
  });
  /** Lo que hace el router al cambiar de vista: vacía el contenedor. */
  const cambiarDeVista = async () => {
    document.getElementById('root').innerHTML = '<p>otra vista</p>';
    await esperar();
  };

  it('🔴 el motor arranca con el shell en el documento, oculto, y al volver está entero en la vista', async () => {
    const root = await montar(PROPIA);
    expect(script, 'control: el motor está de camino').toBeTruthy();
    const app = root.querySelector('.registros-app');
    await cambiarDeVista();
    expect(document.querySelector('.registros-app .main'), 'el motor no encontraría .main').toBeTruthy();
    expect(document.querySelector('#mod-grid'), 'ni la rejilla de módulos').toBeTruthy();
    expect(app.parentElement.style.display, 'se vería encima de la otra vista').toBe('none');
    expect(root.textContent, 'la otra vista sigue').toBe('otra vista');

    script.onload();
    await esperar();
    expect(document.querySelector('.registros-app'), 'ya cargado, no se queda en la página').toBe(null);
    expect(document.body.children.length, 'ni deja su caja').toBe(1);

    const { registrosView } = await import('./index.js');
    registrosView(root);
    expect(root.firstElementChild, 'vuelve el MISMO host').toBe(app);
    expect(motor.length, 'el motor se pide una sola vez').toBe(1);
  });

  it('🔴 volver ANTES de que llegue: el host se ve en la vista y ahí se queda', async () => {
    const root = await montar(PROPIA);
    const app = root.querySelector('.registros-app');
    await cambiarDeVista();
    const { registrosView } = await import('./index.js');
    registrosView(root);
    script.onload();
    await esperar();
    expect(root.firstElementChild).toBe(app);
    expect(document.body.children.length).toBe(1);
  });

  it('si el motor falla con otra vista abierta, no queda nada y al volver se reintenta', async () => {
    const root = await montar(PROPIA);
    await cambiarDeVista();
    script.onerror();
    await esperar();
    expect(document.body.children.length).toBe(1);
    const { registrosView } = await import('./index.js');
    registrosView(root);
    await esperar();
    expect(motor.length, 'se vuelve a pedir').toBe(2);
    expect(root.querySelector('#mod-grid')).toBeTruthy();
  });
});
