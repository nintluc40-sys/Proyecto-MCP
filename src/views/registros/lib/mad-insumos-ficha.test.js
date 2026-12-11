// @vitest-environment happy-dom
/* MADURACIÓN · 📦 INSUMOS · la ficha en el monolito (2026-12-04, usuario): por turno, uno a la vez; ➕ para un segundo uso
   del mismo producto; lo guardado vuelve de la hoja; guardar manda el turno ENTERO; el Excel saca sólo lo registrado.
   Cifras y nombres INVENTADOS. */
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MAD_INS_HEADERS, MAD_INS_CATALOGO } from './ficha-maduracion-insumos.schema.js';

const ENGINE = join(process.cwd(), 'public/registros/engine.js');
const SHELL = join(process.cwd(), 'src/views/registros/shell.html');
const EXPORTAR = ['renderMadInsumos', 'madInsGuardar', 'madInsOtroUso', 'madInsQuitarUso', 'madInsFechaChange', 'madInsTurnoChange', 'madInsExcelDia', 'madInsExcelRango', 'madInsVolverATraer', 'madInsEditar', 'madInsSucio',
  'MAD_TABS', 'TAB_META', '_madHojaPideGasNuevo', 'MAD_INS_SHEET', '_gasVersionLocal'];
const H = {};
const avisos = [];
const envios = [];
const excels = [];
let respuestaVer = null;
let hoja = null;          // filas-objeto que devuelve ?p=rows; null = no responde
let confirmar = true;
const preguntas = [];

const hoy = (() => { const n = new Date(); return n.getFullYear() + '-' + ('0' + (n.getMonth() + 1)).slice(-2) + '-' + ('0' + n.getDate()).slice(-2); })();

beforeAll(async () => {
  if (typeof globalThis.localStorage === 'undefined') {
    const m = new Map();
    globalThis.localStorage = {
      getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)),
      removeItem: (k) => m.delete(k), clear: () => m.clear(),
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
    const cuerpo = typeof respuestaVer === 'string' ? respuestaVer : JSON.stringify(respuestaVer);
    return { ok: true, status: 200, text: async () => cuerpo };
  };
  window.confirm = (m) => { preguntas.push(String(m)); return confirmar; };
  window.XLSX = {
    utils: { aoa_to_sheet: (aoa) => ({ aoa }), book_new: () => ({ hojas: [] }), book_append_sheet: (wb, ws, n) => wb.hojas.push([n, ws]) },
    writeFile: (wb, nombre) => excels.push({ nombre, aoa: wb.hojas[0][1].aoa }),
  };
});

const espera = async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0)); };
const q = (s) => document.querySelector('#fp-insumos ' + s);
const fila = (p, n = 0) => document.querySelectorAll('#fp-insumos .mins-prod[data-p="' + p + '"] .mins-fila')[n];
const pon = (p, cant, uso = '', n = 0) => {
  const f = fila(p, n);
  f.querySelector('.mins-q').value = cant; f.querySelector('.mins-u').value = uso;
  f.querySelector('.mins-q').dispatchEvent(new Event('input', { bubbles: true }));
};
async function montar() {
  const fp = document.getElementById('fp-insumos');
  fp.innerHTML = '';
  H.renderMadInsumos();
  await espera();
}

beforeEach(async () => {
  localStorage.removeItem('larv4_gas_sello_ok');
  localStorage.removeItem('larv4_syncqueue');
  localStorage.removeItem('larv4_mad_ins_log');
  avisos.length = 0; envios.length = 0; excels.length = 0; preguntas.length = 0;
  respuestaVer = { ok: true, version: H._gasVersionLocal() };
  hoja = [];
  confirmar = true;
  await montar();
});

describe('📦 Insumos · la pestaña y la rejilla', () => {
  it('es una pestaña de Maduración, después de Alimentación, y su hoja pide el GAS nuevo', () => {
    expect(H.MAD_TABS.indexOf('insumos')).toBe(H.MAD_TABS.indexOf('alimentacion') + 1);
    expect(H.TAB_META.insumos).toEqual(['📦', 'Insumos']);
    expect(H._madHojaPideGasNuevo('Maduración Insumos')).toBe(true);
  });
  it('un renglón por producto del catálogo, con su unidad, y el turno Matutino elegido', () => {
    const prods = [...document.querySelectorAll('#fp-insumos .mins-prod')].map((t) => t.getAttribute('data-p'));
    expect(prods).toEqual(MAD_INS_CATALOGO.map((c) => c.p));
    expect(fila('P24').textContent).toContain('(gal)');
    expect(q('.mins-turno:checked').value).toBe('Matutino');
    expect(q('#mins-origen').textContent).toContain('No hay nada guardado');
  });
});

describe('📦 Insumos · guardar', () => {
  it('🔴 el caso del usuario: ➕ da un segundo uso de Trilon B y se envían DOS filas, con turno y responsable', async () => {
    q('#mins-resp').value = 'Operario A';
    pon('Trilon B', '840', 'Limpieza tanques de desove');
    H.madInsOtroUso(fila('Trilon B').querySelector('button'));   // ➕ (el onclick del botón no ve el motor en esta caja)
    pon('Trilon B', '360', 'Limpieza del reservorio', 1);
    pon('Fundas', '20');
    await H.madInsGuardar();
    expect(envios).toHaveLength(1);
    expect(envios[0].sheetName).toBe('Maduración Insumos');
    expect(envios[0].headers).toEqual(MAD_INS_HEADERS);
    expect(envios[0].rows.map((r) => [r[0], r[1], r[2], r[4], r[6], r[7]])).toEqual([
      [hoy, 'Matutino', 'Operario A', 'Trilon B', 840, 'Limpieza tanques de desove'],
      [hoy, 'Matutino', 'Operario A', 'Trilon B', 360, 'Limpieza del reservorio'],
      [hoy, 'Matutino', 'Operario A', 'Fundas', 20, ''],
    ]);
    expect(q('#mins-origen').textContent).toContain('Guardado');
    expect(q('#mins-log').textContent).toContain('Matutino');
  });
  it('sin responsable no se envía', async () => {
    pon('Alcohol', '50');
    await H.madInsGuardar();
    expect(envios).toHaveLength(0);
    expect(q('#mins-report').textContent).toContain('Falta el responsable');
  });
  it('🔴 cambiar de turno no pierde lo tecleado del otro: cada turno se envía con lo suyo', async () => {
    q('#mins-resp').value = 'A'; pon('Formol', '5');
    H.madInsTurnoChange('Nocturno'); await espera();
    expect(fila('Formol').querySelector('.mins-q').value).toBe('');
    q('#mins-resp').value = 'B'; pon('Cloro líquido', '100');
    await H.madInsGuardar();
    H.madInsTurnoChange('Matutino'); await espera();
    expect(fila('Formol').querySelector('.mins-q').value).toBe('5');
    await H.madInsGuardar();
    expect(envios.map((p) => p.rows.map((r) => r[1] + ' ' + r[2] + ' ' + r[4]))).toEqual([['Nocturno B Cloro líquido'], ['Matutino A Formol']]);
  });
  it('con un GAS que no es el de esta app no se envía y lo tecleado se queda', async () => {
    respuestaVer = { ok: true, version: 'otro-sello' };
    q('#mins-resp').value = 'A'; pon('Alcohol', '50');
    await H.madInsGuardar();
    expect(envios).toHaveLength(0);
    expect(fila('Alcohol').querySelector('.mins-q').value).toBe('50');
  });
  it('🔴 sin poder leer la hoja, pregunta antes de reemplazar el turno; «Cancelar» no envía', async () => {
    hoja = null;
    await montar();
    expect(q('#mins-origen').textContent).toContain('No se pudo leer la hoja');
    q('#mins-resp').value = 'A'; pon('Alcohol', '50');
    confirmar = false;
    await H.madInsGuardar();
    expect(preguntas.some((p) => p.indexOf('REEMPLAZA') !== -1)).toBe(true);
    expect(envios).toHaveLength(0);
  });
});

describe('📦 Insumos · lo guardado vuelve', () => {
  const GUARDADO = () => [
    { Fecha: hoy, Turno: 'Matutino', Responsable: 'A', Tipo: 'Químicos', Producto: 'Trilon B', Unidad: 'g', Cantidad: 840, Uso: 'desove', ID: 'x1' },
    { Fecha: hoy, Turno: 'Matutino', Responsable: 'A', Tipo: 'Químicos', Producto: 'Trilon B', Unidad: 'g', Cantidad: 360, Uso: 'reservorio', ID: 'x2' },
    { Fecha: hoy, Turno: 'Nocturno', Responsable: 'B', Tipo: 'Utilitarios', Producto: 'Fundas', Unidad: 'ud', Cantidad: 10, Uso: '', ID: 'x3' },
  ];
  it('🔴 al abrir el día y turno, la rejilla trae lo de la hoja (los dos usos de Trilon B) y re-guardar reenvía el turno entero', async () => {
    hoja = GUARDADO();
    await montar();
    expect(q('#mins-resp').value).toBe('A');
    expect([0, 1].map((n) => fila('Trilon B', n).querySelector('.mins-q').value)).toEqual(['840', '360']);
    expect(q('#mins-origen').textContent).toContain('guardado en la hoja');
    H.madInsQuitarUso(fila('Trilon B', 1).querySelector('button'));   // ✖ quita el segundo uso
    await H.madInsGuardar();
    expect(envios[0].rows.map((r) => r[4] + ' ' + r[6])).toEqual(['Trilon B 840']);
  });
  it('lo que espera en la COLA manda sobre la hoja (es más nuevo)', async () => {
    hoja = GUARDADO();
    localStorage.setItem('larv4_syncqueue', JSON.stringify([{ payload: { sheetName: 'Maduración Insumos', headers: MAD_INS_HEADERS,
      rows: [[hoy, 'Matutino', 'C', 'Químicos', 'Alcohol', 'mL', 70, '', 'y']] }, reqId: 'r', url: '', ts: 1, mark: null }]));
    await montar();
    expect(q('#mins-resp').value).toBe('C');
    expect(fila('Alcohol').querySelector('.mins-q').value).toBe('70');
    expect(fila('Trilon B').querySelector('.mins-q').value).toBe('');
    expect(q('#mins-origen').textContent).toContain('cola');
  });
});

describe('📦 Insumos · Excel', () => {
  /* 2026-12-10 (usuario) · el del día sale SÓLO con los dos turnos guardados EN LA HOJA, y por producto: Producto · Unidad ·
     Matutino · Nocturno · Total. Lo de pantalla sin guardar no entra. */
  it('🔴 el del día: con los DOS turnos guardados, un renglón por insumo con Matutino, Nocturno y su Total', async () => {
    hoja = [   // Fundas primero: en el catálogo va DESPUÉS de Trilon B, así se ve que el Excel ordena por catálogo
      { Fecha: hoy, Turno: 'Nocturno', Responsable: 'B', Producto: 'Fundas', Cantidad: 10, Uso: '' },
      { Fecha: hoy, Turno: 'Matutino', Responsable: 'A', Producto: 'Trilon B', Cantidad: 840, Uso: 'desove' },
      { Fecha: hoy, Turno: 'Matutino', Responsable: 'A', Producto: 'trilon b', Cantidad: '360,5', Uso: 'reservorio' },
      { Fecha: hoy, Turno: 'Nocturno', Responsable: 'B', Producto: 'Trilon B', Cantidad: 100, Uso: '' },
      { Fecha: '2026-01-02', Turno: 'Nocturno', Responsable: 'B', Producto: 'Fundas', Cantidad: 99, Uso: '' },
    ];
    await H.madInsExcelDia();
    expect(excels).toHaveLength(1);
    expect(excels[0].nombre).toBe('Insumos_Maduracion_' + hoy + '.xlsx');
    const aoa = excels[0].aoa;
    expect(aoa[0]).toEqual(['Producto', 'Unidad', 'Matutino', 'Nocturno', 'Total']);
    expect(aoa.slice(1)).toHaveLength(2);
    const FUNDAS = 'FUNDA LARVERA (19 X 33*** ESPESOR 2.00MIC';   // los nombres del Excel (10-12)
    expect(aoa.find((f) => f[0] === 'TRILON B')).toEqual(['TRILON B', 'g', 1200.5, 100, 1300.5]);
    expect(aoa.find((f) => f[0] === FUNDAS)).toEqual([FUNDAS, 'ud', 0, 10, 10]);
    const orden = MAD_INS_CATALOGO.map((c) => c.p);
    expect(orden.indexOf('Trilon B')).toBeLessThan(orden.indexOf('Fundas'));   // el fixture ejerce algo
    expect(aoa.slice(1).map((f) => f[0])).toEqual(['TRILON B', FUNDAS]);
  });
  it('🔴 con UN solo turno guardado no sale, y dice cuál falta', async () => {
    hoja = [{ Fecha: hoy, Turno: 'Matutino', Responsable: 'A', Producto: 'Trilon B', Cantidad: 840, Uso: '' }];
    await H.madInsExcelDia();
    expect(excels).toHaveLength(0);
    expect(avisos.some((a) => a.msg.indexOf('Falta el turno Nocturno') !== -1)).toBe(true);
  });
  it('🔴 lo tecleado en pantalla SIN guardar no cuenta como turno guardado', async () => {
    hoja = [{ Fecha: hoy, Turno: 'Nocturno', Responsable: 'B', Producto: 'Fundas', Cantidad: 10, Uso: '' }];
    await montar();
    q('#mins-resp').value = 'A'; pon('Trilon B', '840', 'desove');
    await H.madInsExcelDia();
    expect(excels).toHaveLength(0);
    expect(avisos.some((a) => a.msg.indexOf('Falta el turno Matutino') !== -1)).toBe(true);
  });
  it('lo que sigue en la cola del equipo tampoco cuenta, y lo avisa', async () => {
    hoja = [{ Fecha: hoy, Turno: 'Nocturno', Responsable: 'B', Producto: 'Fundas', Cantidad: 10, Uso: '' }];
    localStorage.setItem('larv4_syncqueue', JSON.stringify([{ payload: { sheetName: 'Maduración Insumos', headers: MAD_INS_HEADERS,
      rows: [[hoy, 'Matutino', 'C', 'Químicos', 'Alcohol', 'mL', 70, '', 'y']] }, reqId: 'r', url: '', ts: 1, mark: null }]));
    await H.madInsExcelDia();
    expect(excels).toHaveLength(0);
    expect(avisos.some((a) => a.msg.indexOf('Falta el turno Matutino') !== -1 && a.msg.indexOf('cola') !== -1)).toBe(true);
  });
  it('sin poder leer la hoja no sale (el Excel del día es de lo guardado)', async () => {
    hoja = null;
    await H.madInsExcelDia();
    expect(excels).toHaveLength(0);
    expect(avisos.some((a) => a.msg.indexOf('No se pudo leer la hoja') !== -1)).toBe(true);
  });
  it('el del rango: lo de la hoja entre las dos fechas', async () => {
    hoja = [
      { Fecha: '2026-11-30', Turno: 'Matutino', Responsable: 'A', Producto: 'Formol', Cantidad: 5, Uso: '' },
      { Fecha: '2026-12-01', Turno: 'Nocturno', Responsable: 'B', Producto: 'Ligas', Cantidad: 0.5, Uso: 'cosecha' },
      { Fecha: '2026-12-09', Turno: 'Matutino', Responsable: 'A', Producto: 'Formol', Cantidad: 7, Uso: '' },
    ];
    q('#mins-desde').value = '2026-11-30'; q('#mins-hasta').value = '2026-12-08';
    await H.madInsExcelRango();
    expect(excels).toHaveLength(1);
    expect(excels[0].nombre).toBe('Insumos_Maduracion_2026-11-30_a_2026-12-08.xlsx');
    expect(excels[0].aoa.slice(1).map((f) => f[0] + ' ' + f[5] + ' ' + f[7])).toEqual(['30/11/2026 FORMOL 5', '01/12/2026 LIGAS 0.5']);
  });
  it('con la fecha borrada no intenta el Excel del día (auditoría 04-12)', async () => {
    const f = q('#mins-fecha'); f.value = ''; H.madInsFechaChange(); await espera();
    await H.madInsExcelDia();
    expect(excels).toHaveLength(0);
    expect(avisos.some((a) => a.msg.indexOf('Elige una fecha válida') !== -1)).toBe(true);
  });
  it('sin nada registrado no sale Excel (faltan los dos turnos)', async () => {
    await H.madInsExcelDia();
    expect(excels).toHaveLength(0);
    expect(avisos.some((a) => a.msg.indexOf('Faltan los turnos Matutino y Nocturno') !== -1)).toBe(true);
  });
});

describe('📦 Insumos · ✏️ editar un registro del historial (10-12 noche)', () => {
  const ayer = (() => { const d = new Date(Date.now() - 86400000); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); })();
  it('🔴 cada fila del historial lleva su lápiz con el día y el turno', async () => {
    q('#mins-resp').value = 'Operario A';
    pon('Fundas', '20');
    await H.madInsGuardar();
    const b = q('#mins-log button[onclick^="madInsEditar"]');
    expect(b).not.toBe(null);
    expect([b.getAttribute('data-f'), b.getAttribute('data-t'), b.textContent]).toEqual([hoy, 'Matutino', '✏️']);
  });
  it('🔴 abre ese día y turno ARRIBA con lo guardado en la hoja (aunque sea de otro día y turno que el de pantalla)', async () => {
    hoja = [{ Fecha: ayer, Turno: 'Nocturno', Responsable: 'Operario B', Tipo: 'Químicos', Producto: 'Formol', Unidad: 'mL', Cantidad: 250, Uso: 'baño', ID: 'x' }];
    expect(H.madInsEditar(ayer, 'Nocturno')).toBe(true);
    await espera();
    expect(q('#mins-fecha').value).toBe(ayer);
    expect(q('.mins-turno:checked').value).toBe('Nocturno');
    expect(q('#mins-resp').value).toBe('Operario B');
    expect(fila('Formol').querySelector('.mins-q').value).toBe('250');
    expect(q('#mins-origen').textContent).toContain('Es lo guardado en la hoja');
  });
  it('🔴 y al guardar reemplaza ESE día y turno', async () => {
    hoja = [{ Fecha: ayer, Turno: 'Nocturno', Responsable: 'Operario B', Tipo: 'Químicos', Producto: 'Formol', Unidad: 'mL', Cantidad: 250, Uso: '', ID: 'x' }];
    H.madInsEditar(ayer, 'Nocturno');
    await espera();
    pon('Formol', '300');
    await H.madInsGuardar();
    expect(envios.at(-1).rows.map((r) => [r[0], r[1], r[4], r[6]])).toEqual([[ayer, 'Nocturno', 'Formol', 300]]);
  });
  it('🔴 con cambios sin guardar arriba, pregunta; si dice que no, no toca nada', async () => {
    pon('Fundas', '20');
    H.madInsSucio();                      // lo que hace el oninput de la celda (el atributo no ve el motor en esta caja)
    confirmar = false;
    expect(H.madInsEditar(ayer, 'Nocturno')).toBe(false);
    expect(preguntas.at(-1)).toMatch(/cambios sin guardar/);
    expect([q('#mins-fecha').value, fila('Fundas').querySelector('.mins-q').value]).toEqual([hoy, '20']);
  });
  it('una fecha o turno que no valen no abren nada', () => {
    expect([H.madInsEditar('2026-13-40', 'Matutino'), H.madInsEditar(ayer, 'Tarde')]).toEqual([false, false]);
  });
});

describe('📦 Insumos · fecha DESDE–HASTA: un registro de todo el periodo (10-12 noche)', () => {
  const dia = (n) => { const d = new Date(Date.now() - n * 86400000); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); };
  const periodo = async (desde, hasta) => { q('#mins-fecha').value = desde; q('#mins-fecha-hasta').value = hasta; H.madInsFechaChange(); await espera(); };
  it('🔴 con «hasta», el envío lleva la fecha hasta en cada fila (columna 10) y el historial dice el periodo', async () => {
    await periodo(dia(5), dia(1));
    q('#mins-resp').value = 'Operario A';
    pon('Formol', '40', 'semana');
    await H.madInsGuardar();
    expect(envios.at(-1).headers.at(-1)).toBe('Fecha hasta');
    expect(envios.at(-1).rows.map((r) => [r[0], r[9], r[6]])).toEqual([[dia(5), dia(1), 40]]);
    expect(q('#mins-log').textContent).toContain(dia(5) + ' al ' + dia(1));
    expect(q('#mins-log button[onclick^="madInsEditar"]').getAttribute('data-h')).toBe(dia(1));
    expect(q('#mins-log button[onclick^="madInsEditar"]').getAttribute('onclick')).toContain('this.dataset.h');
  });
  it('🔴 trae de la hoja lo del PERIODO, no lo del día que empieza igual', async () => {
    hoja = [
      { Fecha: dia(5), Turno: 'Matutino', Responsable: 'X', Producto: 'Formol', Cantidad: 5, Uso: '' },
      { Fecha: dia(5), Turno: 'Matutino', Responsable: 'Y', Producto: 'Formol', Cantidad: 40, Uso: '', 'Fecha hasta': dia(1) },
    ];
    await periodo(dia(5), dia(1));
    expect([q('#mins-resp').value, fila('Formol').querySelector('.mins-q').value]).toEqual(['Y', '40']);
    await periodo(dia(5), '');
    expect([q('#mins-resp').value, fila('Formol').querySelector('.mins-q').value]).toEqual(['X', '5']);
  });
  it('🔴 lo del DÍA que espera en la cola no se toma por el periodo', async () => {
    localStorage.setItem('larv4_syncqueue', JSON.stringify([{ payload: { sheetName: 'Maduración Insumos', headers: MAD_INS_HEADERS,
      rows: [[dia(5), 'Matutino', 'Z', 'Químicos', 'Formol', 'mL', 7, '', 'id', '']] } }]));
    await periodo(dia(5), dia(1));
    expect(fila('Formol').querySelector('.mins-q').value).toBe('');
    await periodo(dia(5), '');
    expect(fila('Formol').querySelector('.mins-q').value).toBe('7');
  });
  it('🔴 una «hasta» futura no se guarda', async () => {
    await periodo(dia(2), dia(-1));
    q('#mins-resp').value = 'Operario A';
    pon('Formol', '40');
    await H.madInsGuardar();
    expect(envios).toHaveLength(0);
  });
  it('🔴 el ✏️ de un periodo lo reabre con su «hasta»', async () => {
    hoja = [{ Fecha: dia(5), Turno: 'Nocturno', Responsable: 'Y', Producto: 'Fundas', Cantidad: 9, Uso: '', 'Fecha hasta': dia(2) }];
    expect(H.madInsEditar(dia(5), 'Nocturno', dia(2))).toBe(true);
    await espera();
    expect([q('#mins-fecha').value, q('#mins-fecha-hasta').value, fila('Fundas').querySelector('.mins-q').value]).toEqual([dia(5), dia(2), '9']);
  });
  it('🔴 el Excel del día no espera a los periodos ni los suma', async () => {
    hoja = [
      { Fecha: hoy, Turno: 'Matutino', Responsable: 'A', Producto: 'Formol', Cantidad: 5, Uso: '' },
      { Fecha: hoy, Turno: 'Nocturno', Responsable: 'B', Producto: 'Formol', Cantidad: 40, Uso: '', 'Fecha hasta': dia(-3) },
    ];
    localStorage.setItem('larv4_syncqueue', JSON.stringify([{ payload: { sheetName: 'Maduración Insumos', headers: MAD_INS_HEADERS,
      rows: [[hoy, 'Nocturno', 'Z', 'Químicos', 'Formol', 'mL', 7, '', 'id', dia(-2)]] } }]));
    await H.madInsExcelDia();
    expect(excels).toHaveLength(0);
    const av = avisos.find((a) => a.msg.indexOf('Falta el turno Nocturno') !== -1);
    expect(av).toBeTruthy();
    expect(av.msg).not.toContain('en la cola');   // un periodo en la cola no es «el día» que falta
  });
});
