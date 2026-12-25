// @vitest-environment happy-dom
/* LAB. ALGAS · 🧪 INSUMOS EN LA 📑 BITÁCORA (2026-12-21, usuario): debajo de los registros de Lab_Algas, las corridas de la hoja
   «Insumos Algas» del último mes («Las de la hoja»), cada una con ✏️ Editar, que la abre en la pestaña 🧪 Insumos con sus dosis
   guardadas («Las guardadas»: la que no trae, la del Excel de SUS módulos). Guardar la reemplaza entera, como siempre.
   Las fechas se cuentan desde HOY (la lista es «del último mes»). Cifras INVENTADAS. */
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ALG_INS_HEADERS, ALG_INS_BIT_DIAS, algInsDelUltimoMes, algInsNuevo, algInsBuildRows, algInsDesdeHoja, algInsParamsExcel,
  algInsParamsDef,
} from './algas-insumos.model.js';

/** La fecha local de hoy ± n días, en ISO (como `today()` del motor). */
const dia = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
/** Una corrida como la guardaría la ficha, en filas-objeto de la hoja. */
function filasDe(corrida, fecha, { hasta = '', modulos = ['4', '5'], params = {} } = {}) {
  const m = algInsNuevo(fecha);
  m.corrida = corrida; m.modulos = modulos; m.tecnico = 'Daniel Panchana - Michael Roca'; m.hasta = hasta;
  m.dias = [{ prod: '150', tw: '2', tn: '40' }, { prod: '90', tw: '1', tt: '1', tn: '40' }];
  m.pbrTn = '45'; m.pbrN = '6';
  Object.assign(m.params, params);
  return algInsBuildRows(m).map((r) => Object.fromEntries(ALG_INS_HEADERS.map((h, i) => [h, r[i]])));
}

describe('algInsDelUltimoMes · qué corridas ofrece la Bitácora', () => {
  const hoy = '2026-12-21';
  const r = (corrida, fecha, hasta = '') => ({ corrida, fecha, hasta });
  it('por su «Fecha hasta», o por su fecha si no tiene periodo; el borde de 30 días entra, el 31 no', () => {
    expect(ALG_INS_BIT_DIAS).toBe(30);
    const lista = [r('901', '2026-12-20'), r('902', '2026-11-21'), r('903', '2026-11-20'), r('904', '2026-10-01', '2026-12-01'),
      r('905', '2026-10-01', '2026-11-15'), r('906', '2026-12-30')];
    expect(algInsDelUltimoMes(lista, hoy).map((x) => x.corrida)).toEqual(['901', '902', '904', '906']);
  });
  it('una fecha que llega como dd/mm/aaaa también cuenta; sin fecha legible, fuera; conserva el orden', () => {
    expect(algInsDelUltimoMes([r('911', ''), r('912', '15/12/2026'), r('913', 'x'), r('910', '2026-12-01')], hoy).map((x) => x.corrida))
      .toEqual(['912', '910']);
  });
  it('otro tope de días, un «hoy» que no es fecha o sin resumen', () => {
    expect(algInsDelUltimoMes([r('920', '2026-12-10')], hoy, 7)).toEqual([]);
    expect(algInsDelUltimoMes([r('920', '2026-12-10')], 'mañana')).toEqual([]);
    expect(algInsDelUltimoMes(null, hoy)).toEqual([]);
  });
});

describe('algInsDesdeHoja · «Las guardadas»: las dosis de la corrida, y las que no trae, del Excel de SUS módulos', () => {
  it('una dosis guardada se respeta; una que no viene en la hoja es la del Excel para esos módulos, no la genérica', () => {
    const hoja = filasDe('930', '2026-12-10', { params: { 'pbr.cloro': '777' } }).filter((f) => !(f.Tipo === 'Dosis' && /Trilon/i.test(String(f.Concepto))));
    const m = algInsDesdeHoja(hoja, '930');
    expect(m.params['pbr.cloro']).toBe('777');
    const excel = algInsParamsExcel('4, 5');
    expect(excel['mas.trilon']).not.toBe(algInsParamsDef()['mas.trilon']);   // si fueran iguales, esto no probaría nada
    expect(m.params['mas.trilon']).toBe(excel['mas.trilon']);
  });
});

/* ── La Bitácora, en el motor ── */
const ENGINE = join(process.cwd(), 'public/registros/engine.js');
const SHELL = join(process.cwd(), 'src/views/registros/shell.html');
const EXPORTAR = ['renderBitacora', 'bitAinsEditar', 'bitAinsLeer', 'renderAlgInsumos', 'ALG_INS_SHEET', '_loadSyncQueue'];
const H = {};
const avisos = [];
let hoja = null;          // filas-objeto que devuelve ?p=rows; null = no responde
let lecturas = 0;
let confirmar = true;
const preguntas = [];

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
    + '\ntry{ H.olvidar=function(){ _algInsEst=null; _bitAins={ hoja:null, ts:0, leyendo:false, error:false }; }; }catch(_){}'
    + '\ntry{ H.alLab=function(){ curMod=LAB_MOD; }; }catch(_){}'
    + '\ntry{ H.tab=function(){ return curTab; }; H.aBitacora=function(){ curTab="bitacora"; }; H.aOtra=function(){ curTab="algas"; }; }catch(_){}'
    + '\ntry{ H.ensucia=function(){ _algInsEst.sucio=true; }; }catch(_){}'
    + '\ntry{ H.setToast=function(f){toast=f;}; }catch(_){}'
    + '\ntry{ H.setGasUrl=function(f){gasUrl=f;}; }catch(_){}\n})();';
  globalThis.__ENG = H;
  new Function('window', 'document', 'localStorage', 'globalThis', readFileSync(ENGINE, 'utf8') + epilogo)(
    window, document, globalThis.localStorage, globalThis,
  );
  H.setToast((msg, tipo) => { avisos.push({ msg: String(msg), tipo: tipo || 'info' }); });
  H.setGasUrl(() => 'https://script.google.com/macros/s/AKfycbPRUEBA/exec');
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.indexOf('p=rows') !== -1) {
      lecturas++;
      if (hoja === null) throw new Error('sin red');
      return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true, rows: hoja }) };
    }
    throw new Error('fetch inesperado: ' + url);
  };
  window.confirm = (m) => { preguntas.push(String(m)); return confirmar; };
  H.alLab();
});

const espera = async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0)); };
const caja = () => document.getElementById('bit-ains');
async function abrirBitacora() { H.renderBitacora(); await espera(); }

beforeEach(() => {
  localStorage.clear();
  H.olvidar(); H.aBitacora();
  avisos.length = 0; preguntas.length = 0; lecturas = 0; confirmar = true;
  document.getElementById('fp-bitacora').innerHTML = '';
  document.getElementById('fp-insalgas').innerHTML = '';
  hoja = [...filasDe('941', dia(-3), { params: { 'pbr.cloro': '777' } }), ...filasDe('942', dia(-60), { hasta: dia(-10) }), ...filasDe('940', dia(-45))];
});

describe('📑 Bitácora · 🧪 Insumos, corridas del último mes', () => {
  it('🔴 sale debajo de la Bitácora, aunque no haya registros de Lab_Algas, con las del último mes y su ✏️ Editar', async () => {
    await abrirBitacora();
    expect(document.querySelector('#fp-bitacora .bit-empty'), 'los registros de Lab_Algas siguen ahí (vacíos)').not.toBe(null);
    expect(caja().textContent).toContain('corridas del último mes');
    const filas = [...caja().querySelectorAll('tbody tr')].map((tr) => tr.cells[0].textContent);
    expect(filas).toEqual(['942', '941']);   // la 940 (sin periodo, de hace 45 días) no; la 942 entra por su «Fecha hasta»
    expect(caja().querySelectorAll('button[data-c]').length).toBe(2);
    expect(lecturas).toBe(1);
  });

  it('🔴 ✏️ Editar abre la corrida en 🧪 Insumos, con su dosis guardada; guardar la reemplazará entera', async () => {
    await abrirBitacora();
    H.bitAinsEditar('941');
    await espera();
    expect(H.tab()).toBe('insalgas');
    expect(document.querySelector('#fp-insalgas #ains-corrida').value).toBe('941');
    expect(document.querySelector('#fp-insalgas [data-ains-par="pbr.cloro"]').value).toBe('777');
    expect(document.getElementById('ains-origen').textContent).toContain('traída de la hoja');
    expect(preguntas).toEqual([]);
    expect(avisos.some((a) => /941/.test(a.msg) && /Guardar y sincronizar/.test(a.msg))).toBe(true);
  });

  it('con cambios sin guardar en la ficha, pregunta antes; si se cancela, la ficha no cambia', async () => {
    H.renderAlgInsumos(); await espera();
    const c = document.querySelector('#fp-insalgas #ains-corrida');
    c.value = '999'; c.dispatchEvent(new Event('input', { bubbles: true }));
    H.ensucia();
    await abrirBitacora();
    confirmar = false;
    H.bitAinsEditar('941');
    await espera();
    expect(preguntas.length).toBe(1);
    expect(preguntas[0]).toContain('cambios sin guardar');
    expect(document.querySelector('#fp-insalgas #ains-corrida').value).toBe('999');
    confirmar = true;
    H.bitAinsEditar('941');
    await espera();
    expect(document.querySelector('#fp-insalgas #ains-corrida').value).toBe('941');
  });

  it('un envío de esa corrida en la cola de este equipo gana a la hoja (es lo más nuevo)', async () => {
    await abrirBitacora();
    const filas = filasDe('941', dia(-3), { params: { 'pbr.cloro': '555' } });
    localStorage.setItem('larv4_syncqueue', JSON.stringify([{ payload: { sheetName: H.ALG_INS_SHEET, headers: ALG_INS_HEADERS, rows: filas.map((o) => ALG_INS_HEADERS.map((h) => o[h])) }, ts: Date.now() }]));
    expect(H._loadSyncQueue().length, 'la cola de prueba se lee').toBe(1);
    H.bitAinsEditar('941');
    await espera();
    expect(document.querySelector('#fp-insalgas [data-ains-par="pbr.cloro"]').value).toBe('555');
    expect(document.getElementById('ains-origen').textContent).toContain('en cola');
  });

  it('sin señal lo dice y no se puede editar; con 🔄 Actualizar, al volver la señal, aparecen', async () => {
    hoja = null;
    await abrirBitacora();
    expect(caja().textContent).toContain('No se pudo leer la hoja');
    expect(caja().querySelectorAll('button[data-c]').length).toBe(0);
    hoja = filasDe('941', dia(-3));
    await H.bitAinsLeer();
    expect(caja().querySelectorAll('button[data-c]').length).toBe(1);
  });

  /* 2026-12-24 (diagnóstico, punto 3) · la lista se leyó hace un momento, y otro equipo (o éste) corrigió la corrida después. */
  it('🔴 ✏️ abre lo que hay AHORA en la hoja, no la lectura de hace un rato', async () => {
    await abrirBitacora();
    hoja = filasDe('941', dia(-3), { params: { 'pbr.cloro': '888' } });
    H.bitAinsEditar('941');
    H.bitAinsEditar('941');   // dos toques seguidos: una sola lectura
    await espera();
    expect(document.querySelector('#fp-insalgas [data-ains-par="pbr.cloro"]').value).toBe('888');
    expect(lecturas).toBe(2);
  });

  it('🔴 sin señal al pulsar ✏️: lo dice y no abre la versión que puede ser vieja; al volver la señal, sí', async () => {
    await abrirBitacora();
    const antes = hoja;
    hoja = null;
    H.bitAinsEditar('941');
    await espera();
    expect(H.tab()).toBe('bitacora');
    expect(avisos.some((a) => a.tipo === 'warn' && /no se abre/.test(a.msg))).toBe(true);
    hoja = antes;
    H.bitAinsEditar('941');
    await espera();
    expect(H.tab()).toBe('insalgas');
  });

  it('si mientras se lee se va a otra pestaña, no se le saca de ella', async () => {
    await abrirBitacora();
    H.bitAinsEditar('941');
    H.aOtra();
    await espera();
    expect(H.tab()).toBe('algas');
  });

  it('volver a la Bitácora enseguida no relee la hoja; una corrida que ya no está, avisa', async () => {
    await abrirBitacora();
    await abrirBitacora();
    expect(lecturas).toBe(1);
    H.bitAinsEditar('123');
    await espera();
    expect(avisos.some((a) => /123/.test(a.msg) && a.tipo === 'warn')).toBe(true);
    expect(H.tab()).not.toBe('insalgas');
  });
});
