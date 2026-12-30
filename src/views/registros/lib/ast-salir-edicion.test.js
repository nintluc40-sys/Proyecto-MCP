// @vitest-environment happy-dom
/* ============================================================
   📋 AS TÉCNICO · punto 2 de la ronda del 30-12. Datos FICTICIOS.
   Corrigiendo una supervisión guardada (✏️), «← Cambiar módulo» perdía lo corregido sin preguntar: en edición no hay copia ↩ y
   goBack la daba por hecha. Decisiones del usuario: guardar, salir o quedarse; y «✖ Cancelar» pregunta si se cambió algo.
   Y si la copia de lo tecleado (AsT o Traslado) no cabe en el equipo, salir pregunta, como en Larvicultura.
   ============================================================ */
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ENGINE = join(process.cwd(), 'public/registros/engine.js');
const SHELL = join(process.cwd(), 'src/views/registros/shell.html');
const H = {};
const avisos = [], preguntas = [];
let respuestas;   // una por pregunta; sin más, se acepta

beforeAll(async () => {
  window.__rgLib = { ...(await import('./security.js')), ...(await import('./modules.js')), ...(await import('./reproductivo.data.js')) };
  const host = document.createElement('div');
  host.className = 'registros-app';
  host.innerHTML = readFileSync(SHELL, 'utf8');
  document.body.appendChild(host);
  const epilogo = '\n;(function(){ var H = globalThis.__ENG;'
    + 'H.leer=function(n){ return eval(n); }; H.setToast=function(f){toast=f;}; H.setLs=function(f){ _lsSet=f || H.ls0; }; H.ls0=_lsSet;\n})();';
  globalThis.__ENG = H;
  new Function('window', 'document', 'localStorage', 'globalThis', readFileSync(ENGINE, 'utf8') + epilogo)(
    window, document, globalThis.localStorage, globalThis);
  H.setToast((m) => { avisos.push(String(m)); });
});
const abierto = () => H.leer('curMod') === 13;
beforeEach(() => {
  window.confirm = globalThis.confirm = (m) => { preguntas.push(String(m)); return respuestas.length ? respuestas.shift() : true; };
  respuestas = [];
  H.setLs(null);
  H.leer('_astEditing=null, _astFormDirty=false, _trasFormDirty=false, _trasAlVolver=null, _astAlVolver=null');
  globalThis.localStorage.clear();
  H.leer('curMod=13, document.getElementById("pin").value=PINS[13], enter()');
  preguntas.length = avisos.length = 0;
});

const DATOS = { fecha: '2026-11-10', supervisor: 'Prueba', modulo: 'M01', siembra: '1', corrida: '901', estadio: 'Z1', comentario: 'antes' };
const guardado = () => H.leer('_astRaw()')[0];
const comentario = () => document.querySelector('#fp-ast [name="comentario"]');
const corregir = (v = 'corregido') => { comentario().value = v; comentario().dispatchEvent(new Event('input', { bubbles: true })); };
const editar = () => {
  globalThis.__d = DATOS;
  H.leer('_astSave([{ id:"a1", ts:Date.now(), synced:true, syncedAt:Date.now(), data:globalThis.__d }])');
  H.leer('selTab("ast"), editAstRecord("a1")');
  expect(H.leer('_astEditing')).toBe('a1');
  expect(comentario().value).toBe('antes');
  // que la ficha sea guardable: las listas toman un valor suyo si el inventado no está
  document.querySelectorAll('#fp-ast .mad-form select[name]').forEach((s) => { if (!s.value) s.value = [...s.options].find((o) => o.value).value; });
};

describe('As Técnico · salir corrigiendo una supervisión', () => {
  it('🔴 Aceptar guarda la corrección en SU registro, pendiente de enviar, y sale', () => {
    editar(); corregir();
    H.leer('goBack()');
    expect(preguntas).toHaveLength(1);
    expect(preguntas[0]).toMatch(/NO has guardado los cambios/);
    expect(guardado().data.comentario, avisos.join(' | ')).toBe('corregido');
    expect([guardado().id, guardado().synced]).toEqual(['a1', false]);
    expect(H.leer('_astRaw()')).toHaveLength(1);
    expect(document.getElementById('rgApp').classList.contains('on')).toBe(false);
  });

  it('🔴 Cancelar y Cancelar se queda, con lo corregido y aún en edición', () => {
    editar(); corregir();
    respuestas = [false, false];
    H.leer('goBack()');
    expect(preguntas).toHaveLength(2);
    expect(abierto()).toBe(true);
    expect(document.getElementById('rgApp').classList.contains('on')).toBe(true);
    expect(comentario().value).toBe('corregido');
    expect(H.leer('_astEditing')).toBe('a1');
  });

  it('Cancelar y Aceptar sale sin guardar: el registro queda como estaba', () => {
    editar(); corregir();
    respuestas = [false, true];
    H.leer('goBack()');
    expect(document.getElementById('rgApp').classList.contains('on')).toBe(false);
    expect([guardado().data.comentario, guardado().synced]).toEqual(['antes', true]);
  });

  it('🔴 si no se puede guardar (falta el comentario), no sale: dice por qué y vuelve a la ficha con lo corregido', () => {
    editar(); corregir('');
    H.leer('selTab("traslado")');
    H.leer('goBack()');
    expect(avisos.join(' | ')).toMatch(/Comentario matutino es obligatorio/);
    expect(document.getElementById('rgApp').classList.contains('on')).toBe(true);
    expect(H.leer('curTab')).toBe('ast');
    expect(comentario().value).toBe('');
    expect(guardado().data.comentario).toBe('antes');
  });

  it('en edición sin cambiar nada, no pregunta y sale', () => {
    editar();
    H.leer('goBack()');
    expect(preguntas).toHaveLength(0);
    expect(document.getElementById('rgApp').classList.contains('on')).toBe(false);
  });
});

describe('As Técnico · «✖ Cancelar» la edición', () => {
  it('🔴 con algo corregido pregunta; quien dice que no, sigue editando', () => {
    editar(); corregir();
    respuestas = [false];
    H.leer('cancelAstEdit()');
    expect(preguntas).toHaveLength(1);
    expect(H.leer('_astEditing')).toBe('a1');
    expect(comentario().value).toBe('corregido');
    H.leer('cancelAstEdit()');
    expect(H.leer('_astEditing')).toBeNull();
  });
  it('sin cambios, no pregunta', () => {
    editar();
    H.leer('cancelAstEdit()');
    expect(preguntas).toHaveLength(0);
    expect(H.leer('_astEditing')).toBeNull();
  });
});

describe('As Técnico y Traslado · la copia de lo tecleado no cabe', () => {
  const sinSitio = () => H.setLs((k, v) => (/astform|tras/i.test(k) ? false : H.ls0(k, v)));
  it('🔴 supervisión nueva: salir pregunta; quien dice que no, se queda con lo tecleado', () => {
    H.leer('selTab("ast")'); corregir('nuevo');
    sinSitio(); respuestas = [false];
    H.leer('goBack()');
    expect(preguntas[0]).toMatch(/No hay espacio en este equipo/);
    expect(document.getElementById('rgApp').classList.contains('on')).toBe(true);
    expect(comentario().value).toBe('nuevo');
  });
  it('🔴 traslado tecleado: también pregunta', () => {
    H.leer('selTab("traslado")');
    H.leer('_trasFormDirty=true'); globalThis.__t = { camaronera: 'X', corrida: '901' };
    H.leer('collectTraslado=function(){ return globalThis.__t; }');
    sinSitio(); respuestas = [false];
    H.leer('goBack()');
    expect(preguntas[0]).toMatch(/No hay espacio en este equipo/);
    expect(document.getElementById('rgApp').classList.contains('on')).toBe(true);
  });
  it('si cabe, no pregunta y deja su copia', () => {
    globalThis.__t = null;
    H.leer('selTab("ast")'); corregir('nuevo');
    H.leer('goBack()');
    expect(preguntas).toHaveLength(0);
    expect(H.leer('loadAstRecovery()').data.comentario).toBe('nuevo');
  });
});
