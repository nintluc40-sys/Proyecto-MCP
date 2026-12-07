// @vitest-environment happy-dom
/* LAB. ALGAS · 🧪 INSUMOS · la ficha en el monolito (2026-12-04, usuario): pestaña al lado de la Bitácora; se teclean los días
   y lo calculado se actualiza EN SU SITIO; el Real da la diferencia; guardar manda la corrida ENTERA y pregunta si ya existe;
   «Traer lo guardado» y «⬇ Cargar» la reabren; lo tecleado sobrevive a recargar; dos Excel. Cifras y nombres INVENTADOS. */
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ALG_INS_HEADERS, ALG_INS_PRODUCTOS, algInsNuevo, algInsBuildRows } from './algas-insumos.model.js';

const ENGINE = join(process.cwd(), 'public/registros/engine.js');
const SHELL = join(process.cwd(), 'src/views/registros/shell.html');
const EXPORTAR = ['renderAlgInsumos', 'algInsGuardar', 'algInsAgregarDia', 'algInsQuitarDia', 'algInsTraerCorrida', 'algInsTraerHoja',
  'algInsCargarDeHoja', 'algInsNueva', 'algInsDosisExcel', 'algInsExcelPantalla', 'algInsExcelVariasBtn', 'algInsRevisar',
  'LAB_TABS', 'TAB_META', '_madHojaPideGasNuevo', 'ALG_INS_SHEET', '_gasVersionLocal', '_loadSyncQueue', 'ALG_INS_TECNICOS'];
const H = {};
const avisos = [];
const envios = [];
const excels = [];
let respuestaVer = null;
let hoja = null;          // filas-objeto que devuelve ?p=rows; null = no responde
let confirmar = true;
const preguntas = [];
const k = (nombre) => ALG_INS_PRODUCTOS.find((p) => p.p === nombre).k;

beforeAll(async () => {
  if (typeof globalThis.localStorage === 'undefined') {
    const m = new Map();
    globalThis.localStorage = {
      getItem: (x) => (m.has(x) ? m.get(x) : null), setItem: (x, v) => m.set(x, String(v)),
      removeItem: (x) => m.delete(x), clear: () => m.clear(),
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
    + '\ntry{ H.olvidar=function(){ _algInsEst=null; }; }catch(_){}'
    + '\ntry{ H.setToast=function(f){toast=f;}; }catch(_){}'
    + '\ntry{ H.setPost=function(f){postPayload=f;}; }catch(_){}'
    + '\ntry{ H.setGasUrl=function(f){gasUrl=f;}; }catch(_){}\n})();';
  globalThis.__ENG = H;
  new Function('window', 'document', 'localStorage', 'globalThis', readFileSync(ENGINE, 'utf8') + epilogo)(
    window, document, globalThis.localStorage, globalThis,
  );
  H.setToast((msg, tipo) => { avisos.push({ msg: String(msg), tipo: tipo || 'info' }); });
  H.setPost(async (payload) => { envios.push(JSON.parse(JSON.stringify(payload))); return true; });
  H.setGasUrl(() => 'https://script.google.com/macros/s/AKfycbPRUEBA/exec');
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.indexOf('p=rows') !== -1) {
      if (hoja === null) throw new Error('sin red');
      return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true, rows: hoja }) };
    }
    if (u.indexOf('p=ver') === -1) throw new Error('fetch inesperado: ' + url);
    if (respuestaVer === null) throw new Error('sin red');
    const cuerpo = typeof respuestaVer === 'string' ? respuestaVer : JSON.stringify(respuestaVer);
    return { ok: true, status: 200, text: async () => cuerpo };
  };
  window.confirm = (m) => { preguntas.push(String(m)); return confirmar; };
  window.XLSX = {
    utils: { aoa_to_sheet: (aoa) => ({ aoa }), book_new: () => ({ hojas: [] }), book_append_sheet: (wb, ws, n) => wb.hojas.push([n, ws]) },
    writeFile: (wb, nombre) => excels.push({ nombre, hojas: wb.hojas.map(([n, ws]) => [n, ws.aoa]) }),
  };
});

const espera = async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0)); };
const q = (s) => document.querySelector('#fp-insalgas ' + s);
const qa = (s) => [...document.querySelectorAll('#fp-insalgas ' + s)];
const txt = (id) => (document.getElementById(id) || {}).textContent;
function teclea(el, v) {
  if (el.type === 'checkbox') { el.checked = v; el.dispatchEvent(new Event('change', { bubbles: true })); return; }
  el.value = v; el.dispatchEvent(new Event('input', { bubbles: true }));
}
const dia = (i, campo, v) => teclea(q('tr[data-ains-dia="' + i + '"] [data-ains-dk="' + campo + '"]'), v);
const mod = (m) => teclea(q('[data-ains-mod="' + m + '"]'), true);
function cabecera(c = '577') {
  teclea(q('#ains-corrida'), c);
  teclea(q('#ains-tecnico'), 'John Muñoz - Nelson de la Cruz');
  mod('4'); mod('5');
}
function dias577() {
  [['150', '2', '40'], ['120', '2', '40'], ['150', '3', '75'], ['120', '2', '40']].forEach(([p, tw, tn], i) => { dia(i, 'prod', p); dia(i, 'tw', tw); dia(i, 'tn', tn); });
  dia(4, 'prod', '90'); dia(4, 'veces', '1'); dia(4, 'tw', '1'); dia(4, 'tt', '1'); dia(4, 'fundasTt', '48'); dia(4, 'tn', '40');
}
/** La 577 como la guardaría la ficha, en filas-objeto de la hoja. */
function hojaCon(corrida, ajustes = {}) {
  const m = algInsNuevo('2026-11-30');
  m.corrida = corrida; m.modulos = ['4', '5']; m.tecnico = ajustes.tecnico || 'Daniel Panchana - Michael Roca';
  m.dias = [{ prod: '150', veces: '2', tw: '2', tn: '40' }, { prod: '90', veces: '1', tw: '1', tt: '1', fundasTt: '48', tn: '40' }];
  Object.assign(m.real, ajustes.real || {});
  return algInsBuildRows(m).map((r) => Object.fromEntries(ALG_INS_HEADERS.map((h, i) => [h, r[i]])));
}
async function montar() {
  const fp = document.getElementById('fp-insalgas');
  fp.innerHTML = '';
  H.renderAlgInsumos();
  await espera();
}

beforeEach(async () => {
  for (const x of ['larv4_gas_sello_ok', 'larv4_syncqueue', 'larv4_alg_ins_log', 'larv4_alg_ins_borr']) localStorage.removeItem(x);
  avisos.length = 0; envios.length = 0; excels.length = 0; preguntas.length = 0;
  respuestaVer = { ok: true, version: H._gasVersionLocal() };
  hoja = [];
  confirmar = true;
  H.olvidar();
  await montar();
});

describe('Lab. Algas · 🧪 Insumos · la pestaña', () => {
  it('va justo después de la Bitácora, con su panel, y su hoja espera al GAS de esta app', () => {
    expect(H.LAB_TABS).toEqual(['algas', 'bitacora', 'insalgas', 'fotos']);
    expect(H.TAB_META.insalgas).toEqual(['🧪', 'Insumos']);
    expect(document.getElementById('fp-insalgas')).not.toBe(null);
    expect(H._madHojaPideGasNuevo(H.ALG_INS_SHEET)).toBe(true);
  });
  it('abre con 5 días, «veces» en 2 y las dosis del Excel', () => {
    expect(qa('#ains-dias tr[data-ains-dia]')).toHaveLength(5);
    expect(q('tr[data-ains-dia="0"] [data-ains-dk="veces"]').value).toBe('2');
    expect(q('[data-ains-par="cep.vol1"]').value).toBe('0.75');
    expect(q('[data-ains-par="pbr.tnDes"]').value).toBe('3');
    expect(qa('[data-ains-mod]').map((x) => x.getAttribute('data-ains-mod'))).toEqual(['CIO', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10']);
  });
});

describe('Lab. Algas · 🧪 Insumos · lo calculado, en su sitio', () => {
  it('al teclear un día salen sus matrices y fundas, y los totales por bloque', () => {
    const inp = q('tr[data-ains-dia="0"] [data-ains-dk="prod"]');
    dia(0, 'prod', '150'); dia(0, 'tw', '2'); dia(0, 'tn', '40');
    expect(txt('ains-mat-0')).toBe('22');
    expect(txt('ains-fun-0')).toBe('194');
    expect(txt('ains-t-' + k('Cloro') + '-Masivos')).toBe((2800).toLocaleString('es-EC'));
    expect(q('tr[data-ains-dia="0"] [data-ains-dk="prod"]')).toBe(inp);   // la casilla no se repinta (no pierde el foco)
    expect(q('#ains-tarjetas').textContent).toContain('Cultivo de cepas');
  });
  it('una dosis cambiada cambia el total', () => {
    dia(0, 'tn', '10');
    teclea(q('[data-ains-par="mas.cloro"]'), '80');
    expect(txt('ains-t-' + k('Cloro') + '-Masivos')).toBe('800');
  });
  it('el Real da la diferencia con su color', () => {
    dia(0, 'tn', '10');   // Trilon B: 15 g/Tn × 10 + 3 × 15 del PBR = 195 g
    teclea(q('[data-ains-real="' + k('Trilon B') + '"]'), '200');
    expect(document.getElementById('ains-t-' + k('Trilon B') + '-dif').getAttribute('data-ains-nivel')).toBe('ok');
    teclea(q('[data-ains-real="' + k('Trilon B') + '"]'), '230');   // +18 %: ámbar (más de 10, hasta 25)
    expect(document.getElementById('ains-t-' + k('Trilon B') + '-dif').getAttribute('data-ains-nivel')).toBe('medio');
    teclea(q('[data-ains-real="' + k('Trilon B') + '"]'), '300');
    const el = document.getElementById('ains-t-' + k('Trilon B') + '-dif');
    expect(el.getAttribute('data-ains-nivel')).toBe('alto');
    expect(el.textContent).toContain('+105');
  });
  it('➕ agrega un día y 🗑 lo quita (preguntando si tiene datos)', () => {
    H.algInsAgregarDia();
    expect(qa('#ains-dias tr[data-ains-dia]')).toHaveLength(6);
    dia(5, 'prod', '70');
    confirmar = false; H.algInsQuitarDia(5);
    expect(qa('#ains-dias tr[data-ains-dia]')).toHaveLength(6);
    confirmar = true; H.algInsQuitarDia(5);
    expect(qa('#ains-dias tr[data-ains-dia]')).toHaveLength(5);
    expect(preguntas).toHaveLength(2);
  });
  it('↺ devuelve las dosis del Excel', () => {
    teclea(q('[data-ains-par="cep.vol2"]'), '1.8');
    H.algInsDosisExcel();
    expect(q('[data-ains-par="cep.vol2"]').value).toBe('1.6');
  });
  it('Técnico es una lista cerrada con las 6 duplas; se elige y vuelve con el borrador', async () => {
    expect(q('#ains-tecnico').tagName).toBe('SELECT');
    const ops = qa('#ains-tecnico option').map((o) => o.value);
    expect(ops).toEqual([''].concat(H.ALG_INS_TECNICOS));
    expect(ops).toHaveLength(7);
    teclea(q('#ains-tecnico'), 'John Muñoz - Nelson de la Cruz');
    H.olvidar(); await montar();
    expect(q('#ains-tecnico').value).toBe('John Muñoz - Nelson de la Cruz');
  });
  it('un técnico que no está en la lista (corrida vieja) se ve marcado, escrito como texto, y guardar pide una dupla', async () => {
    hoja = hojaCon('577', { tecnico: '<img src=x onerror=alert(1)>' });
    teclea(q('#ains-corrida'), '577');
    confirmar = true;
    await H.algInsTraerCorrida(); await espera();
    expect(q('#ains-tecnico').value).toBe('<img src=x onerror=alert(1)>');
    expect(qa('#ains-tecnico option').map((o) => o.textContent)[1]).toBe('<img src=x onerror=alert(1)> (no está en la lista)');
    expect(document.querySelector('#fp-insalgas img')).toBe(null);
    await H.algInsGuardar(); await espera();
    expect(q('#ains-report').textContent).toContain('no es una de las duplas de la lista');
    expect(envios).toHaveLength(0);
  });
});

describe('Lab. Algas · 🧪 Insumos · guardar', () => {
  it('con errores no envía nada y los dice', async () => {
    dia(0, 'prod', '150');
    await H.algInsGuardar();
    expect(envios).toHaveLength(0);
    expect(q('#ains-report').textContent).toContain('Falta el número de corrida');
  });
  it('una corrida nueva se envía ENTERA a «Insumos Algas», sin preguntar, y queda en el registro del dispositivo', async () => {
    cabecera(); dias577();
    await H.algInsGuardar(); await espera();
    expect(preguntas).toHaveLength(0);
    expect(envios).toHaveLength(1);
    expect(envios[0].sheetName).toBe('Insumos Algas');
    expect(envios[0].rows.every((r) => r[0] === '577' && r[1] === '4, 5')).toBe(true);
    expect(envios[0].rows.find((r) => r[4] === 'Resultado' && r[5] === 'Total' && r[6] === 'Cloro')[8]).toBe(20910);
    expect(q('#ains-origen').textContent).toContain('guardada en la hoja');
    expect(q('#ains-log').textContent).toContain('577');
  });
  it('si la corrida YA está en la hoja y no se trajo, pregunta antes de reemplazarla', async () => {
    hoja = hojaCon('577', { tecnico: 'Quien la guardó' });
    cabecera(); dias577();
    confirmar = false;
    await H.algInsGuardar(); await espera();
    expect(envios).toHaveLength(0);
    expect(preguntas[0]).toContain('YA está guardada');
    expect(preguntas[0]).toContain('Quien la guardó');
  });
  it('sin poder leer la hoja, también pregunta', async () => {
    hoja = null;
    cabecera(); dias577();
    confirmar = false;
    await H.algInsGuardar(); await espera();
    expect(envios).toHaveLength(0);
    expect(preguntas[0]).toContain('No se pudo comprobar');
  });
  it('contra un GAS que no es el de esta app no envía, y lo tecleado se queda', async () => {
    respuestaVer = { ok: true, version: 'otrosello00' };
    cabecera(); dias577();
    await H.algInsGuardar(); await espera();
    expect(envios).toHaveLength(0);
    expect(q('#ains-report').textContent).toContain('no es el de esta app');
    expect(q('#ains-corrida').value).toBe('577');
  });
  it('sin confirmar el GAS va a la cola, y «Traer lo guardado» la trae DE LA COLA', async () => {
    respuestaVer = null;
    cabecera('590'); dias577();
    await H.algInsGuardar(); await espera();
    expect(envios).toHaveLength(0);
    expect(H._loadSyncQueue().some((it) => it.payload && it.payload.sheetName === 'Insumos Algas')).toBe(true);
    dia(0, 'prod', '1');
    await H.algInsTraerCorrida(); await espera();
    expect(q('#ains-origen').textContent).toContain('en cola');
    expect(q('tr[data-ains-dia="0"] [data-ains-dk="prod"]').value).toBe('150');
  });
});

describe('Lab. Algas · 🧪 Insumos · reabrir, tablero y borrador', () => {
  it('«Traer lo guardado» rellena la ficha desde la hoja: módulos, días, dosis y Real', async () => {
    hoja = hojaCon('577', { real: { [k('Cloro')]: '4000' } });
    teclea(q('#ains-corrida'), '577');
    confirmar = true;
    await H.algInsTraerCorrida(); await espera();
    expect(q('#ains-tecnico').value).toBe('Daniel Panchana - Michael Roca');
    expect(q('[data-ains-mod="4"]').checked).toBe(true);
    expect(q('[data-ains-mod="3"]').checked).toBe(false);
    expect(qa('#ains-dias tr[data-ains-dia]')).toHaveLength(2);
    expect(q('tr[data-ains-dia="1"] [data-ains-dk="fundasTt"]').value).toBe('48');
    expect(q('[data-ains-real="' + k('Cloro') + '"]').value).toBe('4000');
    expect(q('#ains-origen').textContent).toContain('traída de la hoja');
    // traída: guardarla otra vez ya no pregunta
    await H.algInsGuardar(); await espera();
    expect(preguntas.filter((p) => p.includes('YA está guardada'))).toHaveLength(0);
    expect(envios).toHaveLength(1);
  });
  it('una corrida que no está: lo dice y deja la pantalla', async () => {
    hoja = hojaCon('577');
    teclea(q('#ains-corrida'), '999'); dia(0, 'prod', '33');
    await H.algInsTraerCorrida(); await espera();
    expect(avisos.some((a) => a.msg.includes('no está guardada'))).toBe(true);
    expect(q('tr[data-ains-dia="0"] [data-ains-dk="prod"]').value).toBe('33');
  });
  it('el tablero compara las corridas de la hoja y ⬇ Cargar trae una', async () => {
    hoja = [...hojaCon('577'), ...hojaCon('580', { real: { [k('Cloro')]: '5000' } })];
    await H.algInsTraerHoja(); await espera();
    const cab = qa('#ains-comp thead th').map((th) => th.textContent);
    expect(cab[1]).toContain('580');
    expect(cab[2]).toContain('577');
    expect(q('#ains-comp').textContent).toContain('5.000');
    H.algInsCargarDeHoja('580'); await espera();
    expect(q('#ains-corrida').value).toBe('580');
    expect(q('[data-ains-real="' + k('Cloro') + '"]').value).toBe('5000');
  });
  it('lo tecleado sobrevive a recargar (borrador del dispositivo)', async () => {
    cabecera('612'); dia(0, 'prod', '140');
    H.olvidar(); await montar();
    expect(q('#ains-corrida').value).toBe('612');
    expect(q('tr[data-ains-dia="0"] [data-ains-dk="prod"]').value).toBe('140');
    expect(q('#ains-origen').textContent).toContain('sin guardar');
  });
  it('🆕 Corrida nueva pregunta si hay cambios y vacía la ficha', async () => {
    cabecera('612');
    confirmar = false; H.algInsNueva();
    expect(q('#ains-corrida').value).toBe('612');
    confirmar = true; H.algInsNueva(); await espera();
    expect(q('#ains-corrida').value).toBe('');
  });
});

describe('Lab. Algas · 🧪 Insumos · Excel', () => {
  it('el de la corrida: Resumen y una hoja por bloque, con su número en el nombre', async () => {
    cabecera(); dias577();
    H.algInsExcelPantalla();
    expect(excels).toHaveLength(1);
    expect(excels[0].nombre).toBe('Insumos Algas - corrida 577.xlsx');
    expect(excels[0].hojas.map(([n]) => n)).toEqual(['Resumen', 'Cepas', 'Fundas', 'Masivos', 'PBR']);
  });
  it('sin días no saca nada', () => {
    H.algInsExcelPantalla();
    expect(excels).toHaveLength(0);
    expect(avisos.some((a) => a.msg.includes('ningún día'))).toBe(true);
  });
  it('el de varias corridas: lee la hoja y respeta el rango', async () => {
    hoja = [...hojaCon('577'), ...hojaCon('580'), ...hojaCon('600')];
    teclea(q('#ains-desde'), '578'); teclea(q('#ains-hasta'), '590');
    await H.algInsExcelVariasBtn(); await espera();
    expect(excels).toHaveLength(1);
    expect(excels[0].nombre).toBe('Insumos Algas - corridas 578 a 590.xlsx');
    const aoa = excels[0].hojas[0][1];
    expect(aoa[0][0]).toBe('Corrida');
    expect(new Set(aoa.slice(1).map((r) => r[0]))).toEqual(new Set(['580']));
  });
});
