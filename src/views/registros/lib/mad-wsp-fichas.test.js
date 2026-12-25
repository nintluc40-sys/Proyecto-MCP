// @vitest-environment happy-dom
/* MADURACIÓN · 📋 COPIAR WSP en Ingreso, Movimientos, Desoves y Tanques (2026-12-10 noche, usuario).
   Decisiones: saludo según la hora; TODOS los registros del día de la ficha, leídos de la HOJA (lo que sigue en la cola de
   este equipo se avisa); en Tanques el usuario elige los bloques (saldo vivo y días; mortalidad y descartes; cópulas;
   observaciones). Lotes, piscinas y cifras INVENTADOS. */
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ENGINE = join(process.cwd(), 'public/registros/engine.js');
const SHELL = join(process.cwd(), 'src/views/registros/shell.html');
const EXPORTAR = ['madWspSaludo', 'madWspFechaLarga', 'madWspNum', 'madWspIngreso', 'madWspMovimientos', 'madWspDesoves', 'madWspTanques',
  'madIngCopiarWsp', 'madMovCopiarWsp', 'madDesCopiarWsp', 'madTqWspPanel', 'madTqCopiarWsp', 'MAD_WSP_TQ_KEY',
  'renderMadIngreso', 'renderMadMovimientos', 'renderMadDesoves', 'renderMadTanques', 'madTanquesSalaChange', 'madWspSalasDeHoja'];
const H = {};
let avisos = [];
let copiado = null;
let hoja = [];
let pedidas = [];
let fallan = [];   // hojas que no responden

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
    + EXPORTAR.map((n) => 'try{ H[' + JSON.stringify(n) + '] = ' + n + '; }catch(_){}').join('\n')
    + '\ntry{ H.setToast=function(f){toast=f;}; }catch(_){}'
    + '\ntry{ H.setGasUrl=function(f){gasUrl=f;}; }catch(_){}\n})();';
  globalThis.__ENG = H;
  new Function('window', 'document', 'localStorage', 'globalThis', readFileSync(ENGINE, 'utf8') + epilogo)(
    window, document, globalThis.localStorage, globalThis,
  );
  H.setToast((m, t) => { avisos.push((t || 'info') + '|' + m); });
  H.setGasUrl(() => 'https://script.google.com/macros/s/AKfycbPRUEBA/exec');
  globalThis.fetch = async (url) => {
    const u = String(url);
    pedidas.push(decodeURIComponent((/sheet=([^&]*)/.exec(u) || [])[1] || ''));
    const nombre = decodeURIComponent((/sheet=([^&]*)/.exec(u) || [])[1] || '');
    if (hoja === null || fallan.includes(nombre)) throw new Error('sin red');
    const filas = (hoja && !Array.isArray(hoja)) ? (hoja[nombre] || []) : hoja;
    return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true, rows: filas }) };
  };
  Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true });
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { copiado = t; } }, configurable: true });
});

beforeEach(() => {
  localStorage.clear();
  avisos = []; copiado = null; hoja = []; pedidas = []; fallan = [];
});

const F = '2026-12-03';

describe('📋 Wsp · piezas comunes', () => {
  it('el saludo según la hora: días hasta las 11, tardes de 12 a 18, noches desde las 19', () => {
    expect([0, 6, 11, 12, 18, 19, 23].map(H.madWspSaludo)).toEqual(['Buenos días', 'Buenos días', 'Buenos días', 'Buenas tardes', 'Buenas tardes', 'Buenas noches', 'Buenas noches']);
  });
  it('la fecha larga y los números (miles con punto, decimal con coma)', () => {
    expect(H.madWspFechaLarga('2026-12-03')).toBe('3 de diciembre');
    expect(H.madWspFechaLarga('2026-01-15')).toBe('15 de enero');
    expect([H.madWspNum(3450000), H.madWspNum(790), H.madWspNum(55.25), H.madWspNum(-1200)]).toEqual(['3.450.000', '790', '55,3', '-1.200']);
  });
});

describe('📥 Ingreso · el mensaje', () => {
  const ING = [
    { Fecha: F, Lote: 'Q4', 'Piscina Broodstock': '901', Sala: 'Sala 4', Tanque: 1, Machos: 400, Hembras: 500, 'Peso promedio machos (g)': 50, 'Peso promedio hembras (g)': 60 },
    { Fecha: F, Lote: 'q4', 'Piscina Broodstock': '903', Sala: 'Sala 4', Tanque: 2, Machos: 100, Hembras: 500, 'Peso promedio machos (g)': 70, 'Peso promedio hembras (g)': 80 },
    { Fecha: '2026-12-02', Lote: 'Q3', 'Piscina Broodstock': '900', Sala: 'Sala 1', Tanque: 1, Machos: 9, Hembras: 9 },
    { Fecha: F, Lote: 'Q5', 'Piscina Broodstock': '905', Sala: 'Sala 2', Tanque: 7, Machos: 1, Hembras: 0 },
  ];
  it('🔴 por lote: piscinas, machos y hembras con el peso ponderado, dónde quedaron y los cruces; sólo ese día', () => {
    expect(H.madWspIngreso(ING, F, 15)).toBe('Buenas tardes, hoy 3 de diciembre ingreso de reproductores\n\n'
      + 'Piscina 901 y 903 · Lote Q4\n500 machos (54 gramos)\n1.000 hembras (70 gramos)\nDistribuidos en sala 4/1 y 4/2\n'
      + 'Lote Q4 se crea con los cruces de piscina 901 y piscina 903\n\n'
      + 'Piscina 905 · Lote Q5\n1 macho\n0 hembras\nDistribuidos en sala 2/7');
  });
  it('🔴 sin ingresos ese día: vacío', () => {
    expect(H.madWspIngreso(ING, '2026-12-05', 9)).toBe('');
  });
});

describe('🔀 Movimientos · el mensaje', () => {
  it('🔴 cada movimiento con su tipo, origen → destino, cuántos y el motivo; y el total', () => {
    const MOV = [
      { Fecha: F, Tipo: 'Traslado', 'Sala origen': 'Sala 1', 'Tanque origen': 3, 'Sala destino': 'Sala 2', 'Tanque destino': 5, Machos: 0, Hembras: 40, Motivo: 'muda' },
      { Fecha: F, Tipo: 'Selección', 'Sala origen': 'Sala 2', 'Tanque origen': 1, 'Sala destino': 'Sala 2', 'Tanque destino': 2, Machos: 12, Hembras: 1 },
      { Fecha: F, Tipo: 'Traslado', 'Sala origen': 'Sala 1', 'Tanque origen': 1, 'Sala destino': 'Sala 1', 'Tanque destino': 2, Machos: 0, Hembras: 0 },
      { Fecha: '2026-12-04', Tipo: 'Traslado', 'Sala origen': 'Sala 1', 'Tanque origen': 1, 'Sala destino': 'Sala 1', 'Tanque destino': 2, Machos: 5, Hembras: 5 },
    ];
    expect(H.madWspMovimientos(MOV, F, 8)).toBe('Buenos días, hoy 3 de diciembre movimientos de reproductores\n\n'
      + 'Traslado: sala 1/3 → sala 2/5 = 40 hembras (muda)\nSelección: sala 2/1 → sala 2/2 = 1 hembra y 12 machos\n\n'
      + 'Total = 41 hembras y 12 machos');
    expect(H.madWspMovimientos(MOV, '2026-12-01', 8)).toBe('');
  });
});

describe('🥚 Desoves · el mensaje', () => {
  it('🔴 por lote desoves y huevos (y no viables), el total; y los N2/N5 contados ese día con su fertilidad y nauplios por hembra (idea 3)', () => {
    const DES = [
      { Fecha: F, Lote: 'Q4', Desoves: 30, 'Total de huevos': 3000000, 'Hembras no viables': 2 },
      { Fecha: F, Lote: 'Q4', Desoves: 10, 'Total de huevos': 1000000 },
      { Fecha: F, Lote: 'Q5', Desoves: 1, 'Total de huevos': 120000 },
      { Fecha: '2026-12-01', Lote: 'Q3', Desoves: 8, 'Total de huevos': 1000000, 'Fecha N2': F, N2: 500000, 'Fecha N5': '2026-12-05', N5: 9 },
      { Fecha: '2026-11-29', Lote: 'Q2', Desoves: 8, 'Total de huevos': 1, 'Fecha N5': F, N5: 250000 },
    ];
    expect(H.madWspDesoves(DES, F, 20)).toBe('Buenas noches, hoy 3 de diciembre desoves\n\n'
      + 'Lote Q4 = 40 desoves · 4.000.000 huevos (2 hembras no viables)\nLote Q5 = 1 desove · 120.000 huevos\nTotal = 41 desoves · 4.120.000 huevos\n\n'
      + 'Nauplios N2:\nLote Q3 = 500.000 (fertilidad 50 %)\n\nNauplios N5:\nLote Q2 = 250.000 (31.250 por hembra)');
    expect(H.madWspDesoves(DES, '2026-12-09', 20)).toBe('');
  });
});

describe('🛢️ Tanques · el mensaje por bloques', () => {
  const LIBRO = {
    tanques: {
      'Sala 2|3': { sala: 'Sala 2', tanque: 3, machos: 20, hembras: 30, composicion: [{ lote: 'Q1', codigoGenetico: 'X', machos: 20, hembras: 30 }] },
      'Sala 4|1': { sala: 'Sala 4', tanque: 1, machos: 10, hembras: 12, composicion: [{ lote: 'Q4', codigoGenetico: 'X', machos: 10, hembras: 12 }] },
      'Sala 2|1': { sala: 'Sala 2', tanque: 1, machos: 0, hembras: 0, composicion: [{ lote: 'Q0', codigoGenetico: 'X', machos: 0, hembras: 0 }] },
    },
    lotes: {
      Q1: { salas: [{ sala: 'Sala 2', ingreso: '2026-11-01', copulaDesde: '2026-11-10' }] },
      Q4: { salas: [{ sala: 'Sala 4', ingreso: '2026-11-28', copulaDesde: null }] },
    },
  };
  const TQ = [
    { Fecha: F, Sala: 'Sala 2', Tanque: 3, 'Hembras muertas': 2, 'Machos muertos': 1, 'Cópulas': 15, 'Observaciones sanitarias': 'Necrosis' },
    { Fecha: F, Sala: 'Sala 2', Tanque: 3, 'Hembras muertas': 1, 'Hembras muertas por descarte de selección': 4, 'Cópulas': 5 },
    { Fecha: F, Sala: 'Sala 4', Tanque: 1, 'Cópulas': 7, 'Observaciones operativas': 'Cambio de agua' },
    { Fecha: '2026-12-02', Sala: 'Sala 4', Tanque: 1, 'Hembras muertas': 50, 'Cópulas': 50 },
  ];
  it('🔴 saldo vivo por sala y tanque, con el lote y sus días (producción o cuarentena); los vacíos no salen', () => {
    expect(H.madWspTanques(LIBRO, TQ, F, 9, { saldo: true })).toBe('Buenos días\n\nSaldo vivo al 3 de diciembre:\n'
      + 'Sala 2 = 30 hembras · 20 machos\n  T3 Q1: 30 ♀ · 20 ♂ · 23 días de producción\n'
      + 'Sala 4 = 12 hembras · 10 machos\n  T1 Q4: 12 ♀ · 10 ♂ · cuarentena 5 días\n'
      + 'Total = 42 hembras · 30 machos');
  });
  it('🔴 mortalidad y descartes por sala y tanque (machos y hembras), sumando los partes del día', () => {
    expect(H.madWspTanques(LIBRO, TQ, F, 9, { mort: true })).toBe('Buenos días\n\nMortalidad de hoy 3 de diciembre:\n'
      + 'Sala 2 = muertas 3 ♀ · muertos 1 ♂ · descarte 4 ♀ · total 8 (ayer 0 ↑)\n  T3 Q1: muertas 3 ♀ · muertos 1 ♂ · descarte 4 ♀\n'
      + 'Total = muertas 3 ♀ · muertos 1 ♂ · descarte 4 ♀ · total 8 (ayer 50 ↓)');
    expect(H.madWspTanques(LIBRO, TQ, '2026-12-09', 9, { mort: true })).toMatch(/Sin mortalidad registrada$/);
    expect(H.madWspTanques(LIBRO, TQ, '2026-12-04', 9, { mort: true })).toContain('Sin mortalidad registrada (ayer 8)');
  });
  it('🔴 la pesca (cópulas) por sala, por lote y el total, con el % sobre las hembras vivas del día y el de ayer (ideas 1 y 2)', () => {
    expect(H.madWspTanques(LIBRO, TQ, F, 21, { cop: true })).toBe('Buenas noches\n\nPesca de hoy 3 de diciembre (copuladas):\n'
      + 'Sala 2 = 20 hembras (67 % de 30 ♀) (ayer 0 ↑)\nSala 4 = 7 hembras (58 % de 12 ♀) (ayer 50 ↓)\nPor lote:\n'
      + 'Q1 = 20 hembras (67 %) (ayer 0 ↑)\nQ4 = 7 hembras (58 %) (ayer 50 ↓)\nTotal = 27 hembras (64 % de 42 ♀) (ayer 50 ↓)');
    expect(H.madWspTanques(LIBRO, TQ, '2026-12-04', 21, { cop: true })).toContain('Sin cópulas registradas (ayer 27)');
    const igual = TQ.concat([{ Fecha: '2026-12-02', Sala: 'Sala 2', Tanque: 3, 'Cópulas': 20 }]);
    expect(H.madWspTanques(LIBRO, igual, F, 21, { cop: true })).toContain('Sala 2 = 20 hembras (67 % de 30 ♀) (ayer 20 =)');
    const sinVivas = { tanques: {}, lotes: {} };
    expect(H.madWspTanques(sinVivas, TQ, F, 21, { cop: true })).toContain('Sala 2 = 20 hembras (ayer 0 ↑)');
  });
  it('🔴 las observaciones, por tanque y de qué tipo', () => {
    expect(H.madWspTanques(LIBRO, TQ, F, 9, { obs: true })).toBe('Buenos días\n\nObservaciones de hoy 3 de diciembre:\n'
      + 'Sala 2 T3 → sanitaria: Necrosis\nSala 4 T1 → operativa: Cambio de agua');
  });
  const SAL = [
    { Fecha: F, Sala: 'Sala 3', 'Temperatura 14:00': 20 },
    { Fecha: F, Sala: 'Sala 1', 'Temperatura 2:00': 28, 'Temperatura 14:00': 29.5, 'Temperatura entrada 14:00': 27, 'Temperatura ambiente 14:00': 31, 'Oxígeno 12:00': 5.2 },
    { Fecha: F, Sala: 'Sala 3', 'Temperatura 14:00': '28,4' },
    { Fecha: '2026-12-02', Sala: 'Sala 2', 'Temperatura 14:00': 30 },
  ];
  it('🔴 la hoja de Salas se lee como la grilla: la última fila de cada sala ese día, con sus columnas de hora', () => {
    const d = H.madWspSalasDeHoja(SAL, F);
    expect(d.map((x) => [x.sala, x.temp_02, x.temp_14, x.ent_14, x.amb_14, x.ox_12, x.ox_06])).toEqual([
      ['Sala 1', 28, 29.5, 27, 31, 5.2, ''], ['Sala 3', '', 28.4, '', '', '', '']]);
  });
  it('🔴 idea 4 · «Temperaturas de Salas» y «Desoves» en el mismo mensaje (el día completo)', () => {
    const DES = [{ Fecha: F, Lote: 'Q4', Desoves: 3, 'Total de huevos': 300000 }];
    const t = H.madWspTanques(LIBRO, TQ, F, 15, { sal: true, des: true }, { salas: SAL, desoves: DES });
    expect(t).toBe('Buenas tardes\n\nTemperaturas de módulos · 03/12 · 14:00\n\nSala 1:\nEntrada: 27\nTanques: 29,5\nAmbiente: 31\nOxígeno: 5,2\n\nSala 3:\nTanques: 28,4\n\n'
      + 'Desoves de hoy 3 de diciembre:\nLote Q4 = 3 desoves · 300.000 huevos\nTotal = 3 desoves · 300.000 huevos');
    expect(H.madWspTanques(LIBRO, TQ, '2026-12-05', 15, { sal: true, des: true }, { salas: SAL, desoves: DES }))
      .toBe('Buenas tardes\n\nTemperaturas de módulos: sin registros guardados\n\nDesoves de hoy 5 de diciembre:\nSin desoves registrados');
  });
  it('🔴 25-12 (punto 57) · «Temperaturas de Salas» lleva también las áreas extras de la hoja de Zonas, como el de 🏠 Salas', () => {
    const ZON = [
      { Fecha: F, Zona: 'Torre', Tanque: '', 'Temperatura 14:00': '27,9', 'Oxígeno 04:00': 6.1 },
      { Fecha: F, Zona: 'Colector 1 (RAS)', Tanque: '', 'Temperatura 14:00': 28.8 },
      { Fecha: F, Zona: 'RAS', Tanque: '', 'Temperatura 14:00': 11 },                  // la de antes no pisa a la de hoy
      { Fecha: F, Zona: 'Reservorio 3', Tanque: '', 'Temperatura 14:00': 28.1 },       // la de antes, sola, sale con el nombre de hoy
      { Fecha: '2026-12-02', Zona: 'Reservorio 1', Tanque: '', 'Temperatura 14:00': 30 },
    ];
    expect(H.madWspTanques(LIBRO, TQ, F, 15, { sal: true }, { salas: SAL, zonas: ZON }))
      .toMatch(/Tanques: 28,4\n\nÁreas extras: \(C; O2\)\nColector 1 \(RAS\): 28,8; —\nColector 3 \(RAS\): 28,1; —\nTorre: 27,9; 6,1$/);
  });
  it('🔴 varios bloques a la vez, en su orden; ninguno = vacío', () => {
    const t = H.madWspTanques(LIBRO, TQ, F, 9, { obs: true, des: true, cop: true, saldo: true, mort: true, sal: true }, { salas: SAL, desoves: [] });
    const pos = ['Temperaturas de módulos', 'Saldo vivo', 'Mortalidad', 'Pesca', 'Desoves de hoy', 'Observaciones'].map((x) => t.indexOf(x));
    expect(pos[0]).toBeGreaterThan(0);
    expect(pos).toEqual(pos.slice().sort((a, b) => a - b));
    expect(H.madWspTanques(LIBRO, TQ, F, 9, {})).toBe('');
  });
});

describe('📋 Wsp · el botón de cada ficha', () => {
  const conSala = () => { H.renderMadTanques(); document.getElementById('mad-tanques-sala').value = 'Sala 1'; H.madTanquesSalaChange(); };
  const ponFecha = (id, v) => { let el = document.getElementById(id); if (!el) { el = document.createElement('input'); el.id = id; document.body.appendChild(el); } el.value = v; };
  it('🔴 cada ficha tiene su botón «📋 Copiar Wsp»', () => {
    H.renderMadIngreso(); H.renderMadMovimientos(); H.renderMadDesoves(); conSala();
    for (const f of ['madIngCopiarWsp()', 'madMovCopiarWsp()', 'madDesCopiarWsp()', 'madTqWspPanel()']) {
      expect(document.querySelector('[onclick="' + f + '"]'), f).not.toBe(null);
    }
  });
  it('🔴 Ingreso lee SU hoja, copia el mensaje del día de la ficha y avisa de lo que sigue en la cola', async () => {
    ponFecha('mi-fecha', F);
    hoja = [{ Fecha: F, Lote: 'Q4', 'Piscina Broodstock': '901', Sala: 'Sala 4', Tanque: 1, Machos: 4, Hembras: 5 }];
    localStorage.setItem('larv4_syncqueue', JSON.stringify([{ payload: { sheetName: 'Maduración Ingreso', rows: [[F, 'Q9'], ['2026-12-01', 'Q8']] } },
      { payload: { sheetName: 'Maduración Movimientos', rows: [[F, 'Traslado'], [F, 'Traslado']] } }]));
    const t = await H.madIngCopiarWsp();
    expect(pedidas).toEqual(['Maduración Ingreso']);
    expect(copiado).toBe(t);
    expect(t).toContain('Lote Q4');
    expect(avisos.at(-1)).toMatch(/^warn\|📋 Copiado.*1 fila\(s\) del 2026-12-03 siguen en la cola/);
  });
  it('🔴 sin red no copia nada y lo dice; un día sin registros, tampoco', async () => {
    ponFecha('mv-fecha', F);
    hoja = null;
    expect(await H.madMovCopiarWsp()).toBe(null);
    expect(copiado).toBe(null);
    expect(avisos.at(-1)).toMatch(/^err\|No se pudo leer la hoja «Maduración Movimientos»/);
    hoja = [];
    ponFecha('md-fecha', F);
    expect(await H.madDesCopiarWsp()).toBe('');
    expect(pedidas.at(-1)).toBe('Maduración Lotes');
    expect(copiado).toBe(null);
    expect(avisos.at(-1)).toMatch(/No hay desoves guardados en la hoja el 2026-12-03/);
  });
  it('🔴 Tanques: la caja con los 6 bloques (por defecto mortalidad y cópulas); lo elegido se recuerda; sin ninguno no copia', async () => {
    conSala();
    const btn = document.querySelector('[onclick="madTqWspPanel()"]');
    expect(btn).not.toBe(null);
    H.madTqWspPanel();
    const cajas = () => Array.from(document.querySelectorAll('#tq-wsp-panel .tq-wsp-b'));
    expect(cajas().map((c) => [c.value, c.checked])).toEqual([['sal', false], ['saldo', false], ['mort', true], ['cop', true], ['des', false], ['obs', false]]);
    cajas().forEach((c) => { c.checked = false; });
    expect(await H.madTqCopiarWsp()).toBe(null);
    expect(avisos.at(-1)).toMatch(/Marca al menos un bloque/);
    cajas()[5].checked = true;
    hoja = null;   // sin red: no hay libro → no copia, pero lo elegido ya quedó
    expect(await H.madTqCopiarWsp()).toBe(null);
    expect(copiado).toBe(null);
    expect(JSON.parse(localStorage.getItem(H.MAD_WSP_TQ_KEY))).toEqual({ sal: false, saldo: false, mort: false, cop: false, des: false, obs: true });
    H.madTqWspPanel();   // cerrar
    expect(document.getElementById('tq-wsp-panel').innerHTML).toBe('');
    H.madTqWspPanel();   // y abrir
    expect(cajas().map((c) => c.checked)).toEqual([false, false, false, false, false, true]);
  });
});

describe('📋 Wsp · la caja de Tanques lee Salas y Desoves sólo si están marcadas (idea 4)', () => {
  const conSala = () => { H.renderMadTanques(); document.getElementById('mad-tanques-sala').value = 'Sala 1'; H.madTanquesSalaChange(); };
  const marca = (vals) => { if (!document.getElementById('tq-wsp-panel').innerHTML) H.madTqWspPanel(); document.querySelectorAll('#tq-wsp-panel .tq-wsp-b').forEach((c) => { c.checked = vals.includes(c.value); }); };
  it('🔴 con Salas y Desoves marcadas lee sus hojas y las pone en el mensaje; sin marcar, no las pide', async () => {
    conSala();
    document.getElementById('mad-tanques-fecha').value = F;
    hoja = { 'Maduración Sala': [{ Fecha: F, Sala: 'Sala 1', 'Temperatura 14:00': 29 }], 'Maduración Lotes': [{ Fecha: F, Lote: 'Q4', Desoves: 2, 'Total de huevos': 9 }] };
    marca(['sal', 'des']);
    const t = await H.madTqCopiarWsp();
    expect(t).toContain('Temperaturas de módulos · 03/12 · 14:00\n\nSala 1:\nTanques: 29');
    expect(t).toContain('Desoves de hoy 3 de diciembre:\nLote Q4 = 2 desoves');
    expect(copiado).toBe(t);
    expect(pedidas).toContain('Maduración Sala');
    expect(pedidas).toContain('Maduración Zonas');
    expect(pedidas).toContain('Maduración Lotes');
    pedidas = [];
    marca(['mort']);
    expect(await H.madTqCopiarWsp()).toContain('Mortalidad de hoy');
    expect(pedidas).not.toContain('Maduración Sala');
    expect(pedidas).not.toContain('Maduración Lotes');
  });
  it('🔴 si la hoja de Desoves no responde, no copia nada y lo dice', async () => {
    conSala();
    document.getElementById('mad-tanques-fecha').value = F;
    hoja = {};
    fallan = ['Maduración Lotes'];
    marca(['cop', 'des']);
    expect(await H.madTqCopiarWsp()).toBe(null);
    expect(copiado).toBe(null);
    expect(avisos.at(-1)).toMatch(/^err\|No se pudo leer la hoja «Maduración Lotes»/);
  });
  it('🔴 avisa de lo que sigue en la cola de Tanques y de las hojas marcadas', async () => {
    conSala();
    document.getElementById('mad-tanques-fecha').value = F;
    hoja = {};
    localStorage.setItem('larv4_syncqueue', JSON.stringify([
      { payload: { sheetName: 'Maduración Lotes', rows: [[F, 'Q4']] } },
      { payload: { sheetName: 'Maduración Tanques', rows: [[F, 'Sala 1'], [F, 'Sala 1']] } }]));
    marca(['cop', 'des']);
    await H.madTqCopiarWsp();
    expect(avisos.at(-1)).toMatch(/cola de este equipo, sin llegar a la hoja \(2 de Tanques, 1 de Desoves\)/);
  });
});
