// @vitest-environment happy-dom
/* ============================================================
   DIAGNÓSTICO DEL 2027-01-02 · 1.4, 1.5 y 1.11. Motor REAL sobre el shell real; la red, simulada. Datos FICTICIOS.
   1.5 · lo tecleado en As Técnico mientras viaja otra supervisión se borraba sin preguntar (el formulario salía de lo guardado).
   1.4 · pegar varios pesos sobre una columna arrastrada la dejaba entera con el primero.
   1.11 · las observaciones «hasta 500 letras» se cortaban a 200 al recoger la ficha.
   ============================================================ */
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderParamsFicha } from '../fichas/params.render.js';

const lee = (f) => readFileSync(join(process.cwd(), f), 'utf8');
const H = {};
beforeAll(async () => {
  window.confirm = globalThis.confirm = () => true;
  window.__rgLib = { ...(await import('./security.js')), ...(await import('./modules.js')), ...(await import('./reproductivo.data.js')), renderParamsFicha };
  const host = document.createElement('div');
  host.className = 'registros-app';
  host.innerHTML = lee('src/views/registros/shell.html');
  document.body.appendChild(host);
  globalThis.__ENG = H;
  new Function('window', 'document', 'localStorage', 'globalThis', lee('public/registros/engine.js')
    + '\n;(function(){ var H = globalThis.__ENG; H.leer=function(n){ return eval(n); }; toast=function(){}; syncRateOk=function(){ return true; };'
    + 'gasUrl=function(){ return "https://script.google.com/macros/s/AKfycbPRUEBA/exec"; }; postPayload=function(){ return globalThis.__post(); }; })();')(
    window, document, globalThis.localStorage, globalThis);
});
beforeEach(() => { globalThis.localStorage.clear(); H.leer('_invalidateLoadE()'); });

describe('1.5 · As Técnico: teclear mientras se envía otra supervisión', () => {
  const com = () => document.querySelector('#fp-ast [name="comentario"]');
  const teclear = (v) => { com().value = v; com().dispatchEvent(new Event('input', { bubbles: true })); };
  const abrir = () => {
    H.leer('curMod=AST_MOD, curTab="ast"');
    H.leer('_astSave([{ id:"a1", ts:Date.now(), synced:false, syncedAt:null, data:{ fecha:today(), supervisor:"X" } }, { id:"a2", ts:Date.now(), synced:false, syncedAt:null, data:{ fecha:today(), supervisor:"Y" } }])');
    H.leer('_astEditing=null, renderAst()');
  };
  for (const [que, envio] of [['uno', 'syncOneAstFromList("a1")'], ['todos', 'syncAllPendingAst()']]) {
    it('🔴 enviando ' + que + ': lo tecleado sigue, sin guardar', async () => {
      abrir();
      globalThis.__post = async () => { teclear('en curso'); return true; };
      await H.leer(envio);
      expect(com().value).toBe('en curso');
      expect(H.leer('_astFormDirty')).toBe(true);
      expect(H.leer('_astRaw().find(function(r){ return r.id==="a1"; }).synced')).toBe(true);
    });
  }
  it('🔴 borrar otro registro tampoco se lo lleva; borrar el que se edita, sí limpia', () => {
    abrir(); teclear('en curso');
    H.leer('deleteAstRecord("a2")');
    expect(com().value).toBe('en curso');
    H.leer('_astFormDirty=false, editAstRecord("a1")'); teclear('corrigiendo');
    H.leer('deleteAstRecord("a1")');
    expect(com().value).toBe('');
  });
});

describe('1.4 · pegar varias celdas sobre una columna arrastrada', () => {
  const tabla = () => {
    const fp = document.getElementById('fp-tanques');
    fp.innerHTML = '<table><tbody>' + Array.from({ length: 6 }, (_, r) => '<tr><td><input type="number" data-r="' + r + '" data-c="3"></td></tr>').join('') + '</tbody></table>';
    const c = [...fp.querySelectorAll('input')];
    c.forEach((x) => x.addEventListener('input', () => { globalThis.__el = x; H.leer('_madBajarColumna(globalThis.__el, null)'); }));
    return c;
  };
  const teclea = (x, v) => { x.value = v; x.dispatchEvent(new Event('input', { bubbles: true })); };
  const pega = (x, t) => { globalThis.__ev = { clipboardData: { getData: () => t }, target: x, preventDefault() {} }; H.leer('madGridPaste(globalThis.__ev, "tanques")'); };
  it('🔴 cada fila se queda con lo suyo, y cambiar la primera después ya no pisa lo pegado', () => {
    const c = tabla();
    teclea(c[0], '30');
    expect(c.map((x) => x.value)).toEqual(['30', '30', '30', '30', '30', '30']);
    pega(c[0], '31\n32\n-\n34\n35');
    expect(c.map((x) => x.value)).toEqual(['31', '32', '30', '34', '35', '30']);
    teclea(c[0], '40');
    expect(c.slice(1, 5).map((x) => x.value)).toEqual(['32', '30', '34', '35']);
  });
  it('pegado en una columna vacía: las filas de debajo siguen vacías', () => {
    const c = tabla();
    pega(c[0], '31\n32');
    expect(c.map((x) => x.value)).toEqual(['31', '32', '', '', '', '']);
  });
});

describe('1.11 · observaciones de hasta 500 letras', () => {
  it('🔴 la de Parámetros se recoge entera; una casilla sin tope, a 200', () => {
    H.leer('curMod=1, curTab="params", renderParams()');
    const larga = 'a'.repeat(450);
    document.querySelector('#fp-params [name="obs"]').value = larga;
    expect(H.leer('collect("params", {quiet:true})').obs).toHaveLength(450);
    const x = document.createElement('input'); x.name = 'libre'; x.value = larga;
    document.getElementById('fp-params').appendChild(x);
    expect(H.leer('collect("params", {quiet:true})').libre).toHaveLength(200);
  });
});
