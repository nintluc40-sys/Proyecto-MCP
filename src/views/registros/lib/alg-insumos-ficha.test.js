// @vitest-environment happy-dom
/* LAB. ALGAS · 🧪 INSUMOS · la ficha en el monolito (2026-12-04, usuario): pestaña al lado de la Bitácora; se teclean los días
   y lo calculado se actualiza EN SU SITIO; guardar manda la corrida ENTERA y pregunta si ya existe; «Traer lo guardado» y
   «⬇ Cargar» la reabren; lo tecleado sobrevive a recargar; dos Excel. 07-12: sin Real; PBR (toneladas y fotobiorreactores)
   por corrida; KPI de fundas de producción; 🧹 Vaciar; las dosis llegan al marcar los módulos. Cifras INVENTADAS. */
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ALG_INS_HEADERS, ALG_INS_PRODUCTOS, algInsNuevo, algInsBuildRows, algInsParamsDef } from './algas-insumos.model.js';

const ENGINE = join(process.cwd(), 'public/registros/engine.js');
const SHELL = join(process.cwd(), 'src/views/registros/shell.html');
const EXPORTAR = ['renderAlgInsumos', 'algInsGuardar', 'algInsAgregarDia', 'algInsQuitarDia', 'algInsTraerCorrida', 'algInsTraerHoja',
  'algInsCargarDeHoja', 'algInsNueva', 'algInsDosisExcel', 'algInsExcelPantalla', 'algInsExcelVariasBtn', 'algInsRevisar',
  'LAB_TABS', 'TAB_META', '_madHojaPideGasNuevo', 'ALG_INS_SHEET', '_gasVersionLocal', '_loadSyncQueue', 'ALG_INS_TECNICOS', 'algInsVaciar'];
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
  dia(4, 'prod', '90'); dia(4, 'tw', '1'); dia(4, 'tt', '1'); dia(4, 'tn', '40');
}
const pbr = (tn, n) => { teclea(q('#ains-pbrTn'), tn); teclea(q('#ains-pbrN'), n); };
/** La 577 como la guardaría la ficha, en filas-objeto de la hoja. */
function hojaCon(corrida, ajustes = {}) {
  const m = algInsNuevo('2026-11-30');
  m.corrida = corrida; m.modulos = ['4', '5']; m.tecnico = ajustes.tecnico || 'Daniel Panchana - Michael Roca';
  m.dias = [{ prod: '150', tw: '2', tn: '40' }, { prod: '90', tw: '1', tt: '1', tn: '40' }];
  m.pbrTn = ajustes.pbrTn || '45'; m.pbrN = '6';
  if (ajustes.hasta) m.hasta = ajustes.hasta;
  Object.assign(m.params, ajustes.params || {});
  return algInsBuildRows(m).map((r) => Object.fromEntries(ALG_INS_HEADERS.map((h, i) => [h, r[i]])));
}
async function montar() {
  const fp = document.getElementById('fp-insalgas');
  fp.innerHTML = '';
  H.renderAlgInsumos();
  await espera();
}

beforeEach(async () => {
  for (const x of ['larv4_gas_sello_ok', 'larv4_syncqueue', 'larv4_alg_ins_log', 'larv4_alg_ins_borr', 'larv4_alg_ins_dosis']) localStorage.removeItem(x);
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
  it('abre con 5 días (sólo fundas de producción, masivos y toneladas), el PBR de la corrida y las dosis del Excel', () => {
    expect(qa('#ains-dias tr[data-ains-dia]')).toHaveLength(5);
    expect(qa('tr[data-ains-dia="0"] [data-ains-dk]').map((x) => x.getAttribute('data-ains-dk'))).toEqual(['prod', 'tw', 'tt', 'tn', 'pm', 'tnPm']);   // 10-12: + premasivos
    expect(q('#ains-pbrTn').value).toBe('');
    expect(q('#ains-pbrN').value).toBe('');
    expect(q('[data-ains-par="cep.vol1"]').value).toBe('0.75');
    expect(q('[data-ains-par="mas.nitrato"]').value).toBe('50');
    expect(q('[data-ains-par="pbr.prolineA"]').value).toBe('2');
    expect(q('[data-ains-par="pbr.tnDes"]')).toBe(null);
    expect(q('[data-ains-real]')).toBe(null);
    expect(qa('#ains-tot').length && document.querySelector('#fp-insalgas thead').textContent).not.toContain('Real');
    expect(qa('[data-ains-mod]').map((x) => x.getAttribute('data-ains-mod'))).toEqual(['CIO', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10']);
  });
});

describe('Lab. Algas · 🧪 Insumos · lo calculado, en su sitio', () => {
  it('al teclear un día salen sus matrices y fundas, y los totales por bloque', () => {
    const inp = q('tr[data-ains-dia="0"] [data-ains-dk="prod"]');
    dia(0, 'prod', '150'); dia(0, 'tw', '2'); dia(0, 'tn', '40');
    expect(txt('ains-mat-0')).toBe('22');
    expect(txt('ains-fun-0')).toBe('172');   // es el único día, o sea el último: matrices 1 vez
    dia(1, 'prod', '120');
    expect(txt('ains-fun-0')).toBe('194');   // ya no es el último: 2 veces
    expect(txt('ains-fun-1')).toBe('138');
    expect(txt('ains-t-' + k('Cloro') + '-Masivos')).toBe((2800).toLocaleString('es-EC'));
    expect(q('tr[data-ains-dia="0"] [data-ains-dk="prod"]')).toBe(inp);   // la casilla no se repinta (no pierde el foco)
    expect(q('#ains-tarjetas').textContent).toContain('Cultivo de cepas');
  });
  it('una dosis cambiada cambia el total', () => {
    dia(0, 'tn', '10');
    teclea(q('[data-ains-par="mas.cloro"]'), '80');
    expect(txt('ains-t-' + k('Cloro') + '-Masivos')).toBe('800');
  });
  it('el PBR de la corrida: toneladas × todas las dosis y Proline por fotobiorreactor; y las tarjetas', () => {
    dia(0, 'prod', '100'); dia(1, 'prod', '96');
    pbr('45', '6');
    expect(txt('ains-t-' + k('Trilon B') + '-PBR')).toBe('900');                  // 20 g/Tn × 45 Tn
    expect(txt('ains-t-' + k('Proline A') + '-PBR')).toBe('12');                  // 2 L × 6
    expect(txt('ains-t-' + k('Proline B') + '-calc')).toBe('12');
    const tj = q('#ains-tarjetas').textContent;
    expect(tj).toContain('Fundas de producción196');
    expect(tj).toContain('45 Tn');
    expect(tj).toContain('6 fotobiorreactores');
    expect(tj).not.toContain('Real');
  });
  it('🧹 Vaciar borra los días y el PBR (preguntando) y deja la corrida, el técnico, los módulos y las dosis', async () => {
    cabecera('600'); await espera(); dias577(); pbr('45', '6');
    teclea(q('[data-ains-par="fun.ml1"]'), '13');
    confirmar = false; H.algInsVaciar();
    expect(q('tr[data-ains-dia="0"] [data-ains-dk="prod"]').value).toBe('150');
    confirmar = true; H.algInsVaciar();
    expect(preguntas).toHaveLength(2);
    expect(qa('#ains-dias tr[data-ains-dia]')).toHaveLength(5);
    expect(qa('#ains-dias [data-ains-dk]').every((x) => x.value === '')).toBe(true);
    expect(q('#ains-pbrTn').value).toBe('');
    expect(q('#ains-corrida').value).toBe('600');
    expect(q('#ains-tecnico').value).toBe('John Muñoz - Nelson de la Cruz');
    expect(q('[data-ains-mod="5"]').checked).toBe(true);
    expect(q('[data-ains-par="fun.ml1"]').value).toBe('13');
    H.algInsVaciar();   // ya vacía: no pregunta
    expect(preguntas).toHaveLength(2);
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
  it('↺ devuelve las dosis del Excel de los módulos marcados', async () => {
    teclea(q('[data-ains-par="cep.vol2"]'), '1.8');
    mod('9'); mod('10'); await espera();
    expect(q('[data-ains-par="mas.cloro"]').value).toBe('70');   // tocada una dosis, marcar módulos ya no las cambia
    H.algInsDosisExcel();
    expect(q('[data-ains-par="cep.vol2"]').value).toBe('1.6');
    expect(q('[data-ains-par="mas.cloro"]').value).toBe('40');
  });
  it('dosis al marcar los módulos: sin nada guardado, las del Excel para esos módulos', async () => {
    mod('4'); mod('5'); await espera();
    expect(q('[data-ains-par="mas.vitc"]').value).toBe('9');
    expect(q('[data-ains-par="pbr.cloro"]').value).toBe('500');
    expect(txt('ains-dosis-de')).toContain('del Excel (corrida 607, módulos 4, 5)');
  });
  it('dosis al marcar los módulos: las de la corrida guardada más alta de esos módulos en la hoja', async () => {
    hoja = [...hojaCon('600', { params: { 'mas.cloro': '55' } }), ...hojaCon('590', { params: { 'mas.cloro': '66' } })];
    teclea(q('#ains-corrida'), '612');
    mod('4'); mod('5'); await espera();
    expect(q('[data-ains-par="mas.cloro"]').value).toBe('55');
    expect(txt('ains-dosis-de')).toContain('de la corrida 600');
  });
  it('dosis al marcar los módulos: las de la última guardada DESDE ESTE DISPOSITIVO, aunque la hoja no responda', async () => {
    cabecera('601'); await espera(); dias577();
    teclea(q('[data-ains-par="mas.cloro"]'), '40');
    await H.algInsGuardar(); await espera();
    expect(envios).toHaveLength(1);
    hoja = null;
    H.algInsNueva(); await espera();
    expect(q('[data-ains-par="mas.cloro"]').value).toBe('70');
    mod('4'); mod('5'); await espera();
    expect(q('[data-ains-par="mas.cloro"]').value).toBe('40');
    expect(txt('ains-dosis-de')).toContain('de la corrida 601');
    mod('3');   // otros módulos: «3, 4, 5» no tiene nada guardado ni en el Excel
    expect(q('[data-ains-par="mas.cloro"]').value).toBe('70');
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
    expect(envios[0].rows.find((r) => r[4] === 'Resultado' && r[5] === 'Total' && r[6] === 'Cloro')[8]).toBe(3750 + 16450 + 500);   // sin toneladas de PBR
    expect(envios[0].rows.every((r) => r[9] === '')).toBe(true);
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
  it('«Traer lo guardado» rellena la ficha desde la hoja: módulos, días, PBR y dosis', async () => {
    hoja = hojaCon('577', { params: { 'mas.cloro': '44' } });
    teclea(q('#ains-corrida'), '577');
    confirmar = true;
    await H.algInsTraerCorrida(); await espera();
    expect(q('#ains-tecnico').value).toBe('Daniel Panchana - Michael Roca');
    expect(q('[data-ains-mod="4"]').checked).toBe(true);
    expect(q('[data-ains-mod="3"]').checked).toBe(false);
    expect(qa('#ains-dias tr[data-ains-dia]')).toHaveLength(2);
    expect(q('tr[data-ains-dia="1"] [data-ains-dk="tt"]').value).toBe('1');
    expect(q('#ains-pbrTn').value).toBe('45');
    expect(q('#ains-pbrN').value).toBe('6');
    expect(q('[data-ains-par="mas.cloro"]').value).toBe('44');
    expect(txt('ains-dosis-de')).toContain('guardadas con la corrida 577');
    expect(q('#ains-origen').textContent).toContain('traída de la hoja');
    mod('3'); await espera();   // reabierta: sus dosis son las suyas, marcar módulos no las cambia
    expect(q('[data-ains-par="mas.cloro"]').value).toBe('44');
    teclea(q('[data-ains-mod="3"]'), false);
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
  /* 2026-12-24 (diagnóstico, punto 4) · quedaba como «guardado»: traer después otra corrida lo borraba sin preguntar. */
  it('🔴 y lo tecleado sigue SIN GUARDAR: traer otra corrida pregunta antes de reemplazarlo', async () => {
    hoja = hojaCon('577');
    teclea(q('#ains-corrida'), '999'); dia(0, 'prod', '33');
    confirmar = true;
    await H.algInsTraerCorrida(); await espera();
    expect(q('#ains-origen').textContent).toContain('Con cambios sin guardar');
    preguntas.length = 0;
    confirmar = false;
    H.algInsCargarDeHoja('577'); await espera();
    expect(preguntas).toHaveLength(1);
    expect(q('tr[data-ains-dia="0"] [data-ains-dk="prod"]').value).toBe('33');
    confirmar = true;
    await H.algInsTraerCorrida(); await espera();   // 999 sigue sin estar; y una traída de verdad sí queda limpia
    H.algInsCargarDeHoja('577'); await espera();
    expect(q('#ains-origen').textContent).toContain('traída de la hoja');
  });
  it('el tablero compara las corridas de la hoja y ⬇ Cargar trae una', async () => {
    hoja = [...hojaCon('577'), ...hojaCon('580', { pbrTn: '90' })];
    await H.algInsTraerHoja(); await espera();
    const cab = qa('#ains-comp thead th').map((th) => th.textContent);
    expect(cab[1]).toContain('580');
    expect(cab[2]).toContain('577');
    expect(q('#ains-comp').textContent).toContain('Proline A');
    expect(q('#ains-comp').textContent).not.toContain('Real');
    H.algInsCargarDeHoja('580'); await espera();
    expect(q('#ains-corrida').value).toBe('580');
    expect(q('#ains-pbrTn').value).toBe('90');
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

/* 2026-12-10 (usuario) · PREMASIVOS en la ficha: sus dos columnas detrás de «Toneladas de masivos», su columna en Totales al lado
   de Masivos, su tarjeta, y las dosis de masivos (sin bloque propio en ⚗️ Dosis). */
describe('Lab. Algas · 🧪 Insumos · Premasivos', () => {
  it('🔴 columnas en Días de entrega y en Totales, y la tarjeta', () => {
    const th = [...document.querySelectorAll('#fp-insalgas table')[0].querySelectorAll('thead th')].map((x) => x.textContent);
    expect(th.slice(th.indexOf('Toneladas de masivos'), th.indexOf('Toneladas de masivos') + 3)).toEqual(['Toneladas de masivos', 'Premasivos', 'Toneladas de premasivos']);
    const thT = [...q('#ains-tot').closest('table').querySelectorAll('thead th')].map((x) => x.textContent);
    expect(thT).toEqual(['Producto', 'Unidad', 'Cepas', 'Fundas', 'Masivos', 'Premasivos', 'PBR', 'Total']);
    dia(0, 'prod', '70'); dia(0, 'tn', '10'); dia(0, 'pm', '2'); dia(0, 'tnPm', '4');
    expect(txt('ains-t-' + k('Cloro') + '-Masivos')).toBe('700');
    expect(txt('ains-t-' + k('Cloro') + '-Premasivos')).toBe('280');
    expect(q('#ains-tarjetas').textContent).toContain('Premasivos');
    expect(q('#ains-tarjetas').textContent).toContain('4 Tn');
  });
  it('🔴 las dosis: sin bloque «Premasivos» vacío; el de Masivos dice que vale para los dos', () => {
    const titulos = [...document.querySelectorAll('#ains-dosis-box div[style*="font-weight:700"]')].map((x) => x.textContent);
    expect(titulos).toContain('Masivos y premasivos (G.T.)');
    expect(titulos).not.toContain('Premasivos');
    teclea(q('[data-ains-par="mas.cloro"]'), '50');
    dia(0, 'tnPm', '4');
    expect(txt('ains-t-' + k('Cloro') + '-Premasivos')).toBe('200');
  });
});

describe('Lab. Algas · 🧪 Insumos · Excel', () => {
  it('el de la corrida: Resumen y una hoja por bloque, con su número en el nombre', async () => {
    cabecera(); dias577();
    H.algInsExcelPantalla();
    expect(excels).toHaveLength(1);
    expect(excels[0].nombre).toBe('Insumos Algas - corrida 577.xlsx');
    expect(excels[0].hojas.map(([n]) => n)).toEqual(['Resumen', 'Cepas', 'Fundas', 'Masivos', 'Premasivos', 'PBR']);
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

describe('Lab. Algas · 🧪 Insumos · las dosis que se recuerdan (auditoría 07-12)', () => {
  const CACHE = 'larv4_alg_ins_dosis';
  const conCloro = (c) => ({ ...algInsParamsDef(), 'mas.cloro': c });
  const ponCache = (o) => localStorage.setItem(CACHE, JSON.stringify(o));
  const cache = () => JSON.parse(localStorage.getItem(CACHE) || '{}');
  it('guardar una corrida más vieja no pisa las dosis recordadas de una más nueva de esos módulos; una más nueva, sí', async () => {
    ponCache({ '4, 5': { corrida: '610', params: conCloro('33') } });
    cabecera('600'); await espera(); dias577();
    await H.algInsGuardar(); await espera();
    expect(envios).toHaveLength(1);
    expect(cache()['4, 5'].corrida).toBe('610');
    expect(cache()['4, 5'].params['mas.cloro']).toBe('33');
    H.algInsNueva(); await espera();
    cabecera('620'); await espera(); dias577();
    teclea(q('[data-ains-par="mas.cloro"]'), '41');
    await H.algInsGuardar(); await espera();
    expect(envios).toHaveLength(2);
    expect(cache()['4, 5']).toMatchObject({ corrida: '620', params: { 'mas.cloro': '41' } });
  });
  it('hoja y dispositivo recuerdan corridas distintas: gana la MÁS ALTA (aquí, la del dispositivo)', async () => {
    hoja = hojaCon('600', { params: { 'mas.cloro': '55' } });
    ponCache({ '4, 5': { corrida: '605', params: conCloro('33') } });
    teclea(q('#ains-corrida'), '612');
    mod('4'); mod('5'); await espera();
    expect(q('[data-ains-par="mas.cloro"]').value).toBe('33');
    expect(txt('ains-dosis-de')).toContain('de la corrida 605');
  });
  it('hoja y dispositivo recuerdan corridas distintas: gana la MÁS ALTA (aquí, la de la hoja)', async () => {
    hoja = hojaCon('600', { params: { 'mas.cloro': '55' } });
    ponCache({ '4, 5': { corrida: '590', params: conCloro('33') } });
    teclea(q('#ains-corrida'), '612');
    mod('4'); mod('5'); await espera();
    expect(q('[data-ains-par="mas.cloro"]').value).toBe('55');
    expect(txt('ains-dosis-de')).toContain('de la corrida 600');
  });
});

/* Auditoría del 10-12 · lo guardado en el equipo ANTES del Cloruro férrico trae la dosis con la clave del sulfato
   («fun.g.sulfatoFe»): el borrador y las dosis recordadas por módulos la pasan a la del Cloruro férrico de Fundas. */
// Las dosis de Fundas hasta el 25-12, y las que entonces no existían.
const FUNDAS_ANTES = { 'fun.ml1': '12', 'fun.extra': '200', 'fun.g.nitrato': '440', 'fun.g.fosfato': '15', 'fun.g.cloruroFeGT': '20', 'fun.g.metales': '2', 'fun.thioDia': '100' };
const FUNDAS_NUEVAS = ['fun.extraPct', 'fun.g.thio', 'fun.mlThio', 'fun.mlFos'];
const dosisDeAntes = (mas = {}) => { const p = { ...algInsParamsDef(), ...FUNDAS_ANTES, ...mas }; for (const x of FUNDAS_NUEVAS) delete p[x]; return p; };
describe('Lab. Algas · 🧪 Insumos · grado técnico y grado puro (25-12, «Luis.xlsx»)', () => {
  const par = (x) => { const i = q('[data-ains-par="' + x + '"]'); return i && i.value; };
  const borr = (o, params) => localStorage.setItem('larv4_alg_ins_borr', JSON.stringify({ m: { corrida: '620', modulos: ['3'], tecnico: '', fecha: '2026-12-20', dias: [{ prod: '70' }], params }, cargadaDe: '', origen: 'nuevo', sucio: true, dosisAuto: false, dosisDe: 'cambiadas a mano', ...o }));
  const abrir = async () => { H.olvidar(); await montar(); await espera(); };
  it('🔴 los grados se rotulan en las dosis de Fundas y en los totales; las casillas de antes no salen', () => {
    const rot = (s) => [...document.querySelectorAll('#fp-insalgas ' + s + ' [data-ains-grado]')].map((x) => x.textContent);
    expect(rot('#ains-dosis-box')).toEqual(['Grado técnico (G.T.)', 'Grado puro (G.A.)']);
    expect(rot('#ains-tot')).toEqual(['Grado técnico (G.T.)', 'Grado puro (G.A.)', 'Otros']);
    expect([par('fun.extraPct'), par('fun.extra'), par('fun.thioDia')]).toEqual(['10', null, null]);
  });
  it('🔴 un borrador con las dosis de antes que puso la ficha pasa a las nuevas; tocadas a mano, se respetan y se avisa', async () => {
    borr({ dosisAuto: true }, dosisDeAntes({ 'mas.cloro': '66' }));
    await abrir();
    expect([par('fun.g.nitrato'), par('fun.extra'), par('mas.cloro')]).toEqual(['200', null, '66']);
    borr({}, dosisDeAntes({ 'fun.ml1': '13' }));
    await abrir();
    expect([par('fun.g.nitrato'), par('fun.ml1'), par('fun.mlFos'), par('fun.extra'), par('fun.extraPct')]).toEqual(['440', '13', '13', '200', '0']);
    expect(txt('ains-dosis-de')).toContain('anterior al cambio de Fundas del 25-12');
  });
  it('🔴 el de una corrida reabierta sigue con las suyas, sin aviso; ↺ las cambia por las nuevas y no vuelven', async () => {
    borr({ cargadaDe: '620', dosisDe: 'las guardadas con la corrida 620' }, dosisDeAntes());
    await abrir();
    expect(par('fun.extra')).toBe('200');
    expect(txt('ains-dosis-de')).toContain('las guardadas con la corrida 620');
    H.algInsDosisExcel();
    expect([par('fun.extra'), par('fun.thioDia'), par('fun.extraPct'), par('fun.g.nitrato')]).toEqual([null, null, '10', '200']);
    H.algInsRevisar();   // toma la pantalla otra vez
    expect(Object.keys(JSON.parse(localStorage.getItem('larv4_alg_ins_borr')).m.params)).not.toContain('fun.extra');
  });
  it('🔴 una corrida nueva hereda las dosis de la última de sus módulos, menos las de Fundas que cambiaron', async () => {
    localStorage.setItem('larv4_alg_ins_dosis', JSON.stringify({ '3': { corrida: '611', params: dosisDeAntes({ 'mas.cloro': '66', 'fun.g.metales': '9' }) } }));
    mod('3'); await espera();
    expect([par('mas.cloro'), par('fun.g.nitrato'), par('fun.g.metales'), par('fun.extra')]).toEqual(['66', '200', '1', null]);
    expect(txt('ains-dosis-de')).toContain('de la corrida 611 (módulos 3), con las dosis nuevas de Fundas');
  });
});

describe('Lab. Algas · 🧪 Insumos · dosis guardadas con la clave del sulfato (auditoría 10-12)', () => {
  const conSulfato = (v) => { const p = { ...algInsParamsDef(), 'fun.g.sulfatoFe': v }; delete p['fun.g.cloruroFeGT']; return p; };
  it('🔴 un borrador de antes: su dosis del sulfato pasa al Cloruro férrico (G.T.) de Fundas', async () => {
    localStorage.setItem('larv4_alg_ins_borr', JSON.stringify({ m: { corrida: '616', modulos: ['3'], tecnico: '', fecha: '2026-12-09',
      dias: [{ prod: '70' }], params: conSulfato('25') }, cargadaDe: '', origen: 'nuevo', sucio: true, dosisAuto: false, dosisDe: 'cambiadas a mano' }));
    H.olvidar(); await montar(); await espera();
    expect(q('[data-ains-par="fun.g.cloruroFeGT"]').value).toBe('25');
  });
  it('🔴 las dosis recordadas por módulos de antes: igual', async () => {
    localStorage.setItem('larv4_alg_ins_dosis', JSON.stringify({ '3': { corrida: '611', params: conSulfato('27') } }));
    teclea(q('#ains-corrida'), '612');
    mod('3'); await espera();
    expect(q('[data-ains-par="fun.g.cloruroFeGT"]').value).toBe('27');
  });
});

describe('Lab. Algas · 🧪 Insumos · borradores de antes del 07-12 (auditoría)', () => {
  const ANTES = { 'mas.thio': '9', 'mas.vitc': '3', 'mas.trilon': '15', 'mas.nitrato': '70', 'pbr.sodpol': '3', 'pbr.muriatico': '4', 'pbr.cloro': '500', 'pbr.thio': '50' };
  /** Un borrador como lo guardaba la ficha de antes: sin «dosisAuto», con Real, «veces», «fundasTt» y las dos toneladas de PBR. */
  const borradorViejo = ({ modulos = [], cargadaDe = '', params = {} } = {}) => {
    const p = { ...algInsParamsDef(), ...FUNDAS_ANTES, ...ANTES, 'pbr.tn': '12.5', 'pbr.tnDes': '3', ...params };
    for (const k of ['fun.veces', 'fun.vecesUlt', 'fun.sinSilUlt', 'pbr.prolineA', 'pbr.prolineB', ...FUNDAS_NUEVAS]) delete p[k];
    localStorage.setItem('larv4_alg_ins_borr', JSON.stringify({
      m: { corrida: '615', modulos, tecnico: '', fecha: '2026-12-06', dias: [{ prod: '120', veces: '2', fundasTt: '' }], params: p, real: { cloro: '9' } },
      cargadaDe, origen: cargadaDe ? 'hoja' : 'nuevo', sucio: true,
    }));
  };
  const abrir = async () => { H.olvidar(); await montar(); await espera(); };
  it('con las dosis sin tocar y módulos marcados: pasa a las de ahora para esos módulos, y lo tecleado se queda', async () => {
    borradorViejo({ modulos: ['9', '10'] });
    await abrir();
    expect(q('[data-ains-par="mas.cloro"]').value).toBe('40');
    expect(q('[data-ains-par="mas.thio"]').value).toBe('6');
    expect(q('[data-ains-par="pbr.thio"]').value).toBe('248');
    expect(q('[data-ains-par="pbr.prolineA"]').value).toBe('2');
    expect(txt('ains-dosis-de')).toContain('corrida 608');
    expect(q('#ains-corrida').value).toBe('615');
    expect(q('tr[data-ains-dia="0"] [data-ains-dk="prod"]').value).toBe('120');
    expect(JSON.parse(localStorage.getItem('larv4_alg_ins_borr')).dosisAuto).toBe(true);   // ya no se vuelve a convertir
  });
  it('con las dosis sin tocar y sin módulos: las de ahora, y al marcar los módulos llegan las suyas', async () => {
    borradorViejo();
    await abrir();
    expect(q('[data-ains-par="mas.nitrato"]').value).toBe('50');
    mod('4'); mod('5'); await espera();
    expect(q('[data-ains-par="mas.vitc"]').value).toBe('9');
  });
  it('con alguna dosis tocada: se respetan todas, se avisa, y marcar módulos no las cambia', async () => {
    borradorViejo({ modulos: ['9', '10'], params: { 'mas.cloro': '80' } });
    await abrir();
    expect(q('[data-ains-par="mas.cloro"]').value).toBe('80');
    expect(q('[data-ains-par="mas.thio"]').value).toBe('9');
    expect(txt('ains-dosis-de')).toContain('borrador anterior');
    mod('3'); await espera();
    expect(q('[data-ains-par="mas.cloro"]').value).toBe('80');
  });
  it('el de una corrida reabierta de la hoja se deja como estaba (son las dosis con que se guardó)', async () => {
    borradorViejo({ modulos: ['9', '10'], cargadaDe: '615' });
    await abrir();
    expect(q('[data-ains-par="mas.cloro"]').value).toBe('70');
    expect(q('[data-ains-par="mas.thio"]').value).toBe('9');
  });
});

describe('Lab. Algas · 🧪 Insumos · periodo de la corrida (11-12)', () => {
  const hasta = () => q('#ains-fecha-hasta');
  it('la casilla «hasta» está junto a la Fecha, vacía, y sin periodo no dice días', () => {
    expect(hasta()).toBeTruthy();
    expect(hasta().type).toBe('date');
    expect(hasta().value).toBe('');
    expect(hasta().closest('label').textContent).toContain('opcional');
    expect(q('#ains-periodo').textContent).toBe('');
  });
  it('al poner las dos fechas dice los días del periodo, contando el inicio y el final, y se va al vaciarla', () => {
    teclea(q('#ains-fecha'), '2026-12-08');
    teclea(hasta(), '2026-12-20');
    expect(q('#ains-periodo').textContent).toBe('(13 días)');
    teclea(q('#ains-fecha'), '2026-12-10');
    expect(q('#ains-periodo').textContent).toBe('(11 días)');
    teclea(hasta(), '');
    expect(q('#ains-periodo').textContent).toBe('');
  });
  it('se guarda en cada fila, detrás del ID, y sobrevive a recargar', async () => {
    cabecera(); dias577();
    teclea(q('#ains-fecha'), '2026-12-08'); teclea(hasta(), '2026-12-20');
    H.olvidar(); await montar();
    expect(hasta().value).toBe('2026-12-20');
    expect(q('#ains-periodo').textContent).toBe('(13 días)');
    await H.algInsGuardar(); await espera();
    expect(envios).toHaveLength(1);
    expect(envios[0].headers.slice(10)).toEqual(['ID', 'Fecha hasta']);
    expect(envios[0].rows.every((r) => r[11] === '2026-12-20')).toBe(true);
  });
  it('una fecha «hasta» antes de la de inicio no deja guardar', async () => {
    cabecera(); dias577();
    teclea(q('#ains-fecha'), '2026-12-08'); teclea(hasta(), '2026-12-01');
    await H.algInsGuardar(); await espera();
    expect(envios).toHaveLength(0);
    expect(q('#ains-report').textContent).toContain('posterior a la fecha de inicio');
  });
  it('«Traer lo guardado» trae el periodo; el tablero lo muestra bajo cada corrida', async () => {
    hoja = [...hojaCon('577', { hasta: '2026-12-12' }), ...hojaCon('580')];
    teclea(q('#ains-corrida'), '577');
    await H.algInsTraerCorrida(); await espera();
    expect(hasta().value).toBe('2026-12-12');
    expect(q('#ains-periodo').textContent).toBe('(13 días)');
    await H.algInsTraerHoja(); await espera();
    const cab = qa('#ains-comp thead th').map((th) => th.textContent);
    expect(cab[1]).toBe('58030/11/2026⬇ Cargar');
    expect(cab[2]).toBe('57730/11 – 12/12⬇ Cargar');
  });
  it('si ya está en la hoja, la pregunta dice su periodo', async () => {
    hoja = hojaCon('577', { hasta: '2026-12-12' });
    cabecera(); dias577();
    confirmar = false;
    await H.algInsGuardar(); await espera();
    expect(preguntas[0]).toContain('fecha 30/11 – 12/12');
  });
  it('🧹 Vaciar y 🆕 Corrida nueva: Vaciar deja el periodo; la corrida nueva lo quita', async () => {
    cabecera(); dias577();
    teclea(q('#ains-fecha'), '2026-12-08'); teclea(hasta(), '2026-12-20');
    await H.algInsVaciar(); await espera();
    expect(hasta().value).toBe('2026-12-20');
    await H.algInsNueva(); await espera();
    expect(hasta().value).toBe('');
    expect(q('#ains-periodo').textContent).toBe('');
  });
  it('el Excel de la corrida lleva «Fecha hasta» en el Resumen', async () => {
    cabecera(); dias577();
    teclea(q('#ains-fecha'), '2026-12-08'); teclea(hasta(), '2026-12-20');
    H.algInsExcelPantalla();
    const res = excels[0].hojas.find(([n]) => n === 'Resumen')[1];
    expect(res.find((r) => r[0] === 'Fecha hasta')).toEqual(['Fecha hasta', '20/12/2026']);
  });
});

/* 2027-01-02 (diagnóstico 1.12) */
describe('1.12 · lo tecleado mientras «Traer lo guardado» lee la hoja', () => {
  const traer = async (respuesta) => {
    H.olvidar(); localStorage.clear(); await montar();
    hoja = hojaCon('577'); respuestaVer = null; confirmar = true;
    teclea(q('#ains-corrida'), '577');
    const p = H.algInsTraerCorrida();
    confirmar = respuesta;
    dia(0, 'prod', '999');
    await p; await espera();
    const v = q('tr[data-ains-dia="0"] [data-ains-dk="prod"]').value;
    confirmar = true; return v;
  };
  it('🔴 «Cancelar» conserva lo de pantalla; «Aceptar» trae lo guardado', async () => {
    expect(await traer(false)).toBe('999');
    expect(await traer(true)).toBe('150');
  });
});
