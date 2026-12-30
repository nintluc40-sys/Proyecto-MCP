// @vitest-environment happy-dom
/* ============================================================
   🧬 BIOMOL · punto 11 de la ronda del 30-12. Datos FICTICIOS.
   «← Cambiar módulo» con la grilla tecleada sin guardar sólo dejaba la copia ↩, que caduca a la hora, sin decirlo.
   Decisión del usuario: guardar, salir o quedarse, como en Maduración y As Técnico.
   ============================================================ */
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ENGINE = join(process.cwd(), 'public/registros/engine.js');
const SHELL = join(process.cwd(), 'src/views/registros/shell.html');
const H = {};
const preguntas = [];
let respuestas;

beforeAll(async () => {
  window.__rgLib = { ...(await import('./security.js')), ...(await import('./modules.js')), ...(await import('./reproductivo.data.js')) };
  const host = document.createElement('div');
  host.className = 'registros-app';
  host.innerHTML = readFileSync(SHELL, 'utf8');
  document.body.appendChild(host);
  globalThis.__ENG = H;
  new Function('window', 'document', 'localStorage', 'globalThis', readFileSync(ENGINE, 'utf8')
    + '\n;(function(){ var H = globalThis.__ENG; H.leer=function(n){ return eval(n); }; toast=function(){}; H.ls0=_lsSet; H.setLs=function(f){ _lsSet=f || H.ls0; }; })();')(
    window, document, globalThis.localStorage, globalThis);
});
const dentro = () => document.getElementById('rgApp').classList.contains('on');
const celda = () => document.querySelector('#fp-biomol [name="bg_1_codigo"]');
const guardadas = () => H.leer('_bioRaw()');
beforeEach(() => {
  window.confirm = globalThis.confirm = (m) => { preguntas.push(String(m)); return respuestas.length ? respuestas.shift() : true; };
  respuestas = [];
  H.setLs(null);
  H.leer('_bioGridDirty=false');
  globalThis.localStorage.clear();
  H.leer('curMod=15, document.getElementById("pin").value=PINS[15], enter()');
  preguntas.length = 0;
});
const teclear = () => { const c = celda(); expect(c, 'sin celda').toBeTruthy(); c.value = 'M-1'; H.leer('_bioDirty()'); return c; };

describe('Biomol · salir con la grilla sin guardar', () => {
  it('🔴 Aceptar guarda en el equipo, pendiente de enviar, y sale', () => {
    teclear();
    H.leer('goBack()');
    expect(preguntas).toHaveLength(1);
    expect(preguntas[0]).toMatch(/Biomol SIN GUARDAR/);
    expect(guardadas()).toHaveLength(1);
    expect(guardadas()[0].synced).toBe(false);
    expect(dentro()).toBe(false);
  });
  it('🔴 Cancelar y Cancelar se queda, con lo tecleado', () => {
    const c = teclear();
    respuestas = [false, false];
    H.leer('goBack()');
    expect(dentro()).toBe(true);
    expect(c.value).toBe('M-1');
    expect(guardadas()).toHaveLength(0);
  });
  it('Cancelar y Aceptar sale sin guardar, y deja la copia ↩', () => {
    teclear();
    respuestas = [false, true];
    H.leer('goBack()');
    expect(dentro()).toBe(false);
    expect(guardadas()).toHaveLength(0);
    expect(H.leer('loadBioRecovery()').rows).toHaveLength(1);
  });
  it('🔴 si no cabe al guardar, pregunta antes de perderlo; quien dice que no, se queda', () => {
    teclear();
    H.setLs(() => false);
    respuestas = [true, false];
    H.leer('goBack()');
    expect(preguntas[1]).toMatch(/No hay espacio/);
    expect(dentro()).toBe(true);
  });
  it('sin nada tecleado no pregunta', () => {
    H.leer('goBack()');
    expect(preguntas).toHaveLength(0);
    expect(dentro()).toBe(false);
  });
});
