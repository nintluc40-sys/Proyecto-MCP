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
  'renderMadIngreso', 'renderMadMovimientos', 'renderMadDesoves', 'renderMadTanques', 'madTanquesSalaChange'];
const H = {};
let avisos = [];
let copiado = null;
let hoja = [];
let pedidas = [];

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
    if (hoja === null) throw new Error('sin red');
    return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true, rows: hoja }) };
  };
  Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true });
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { copiado = t; } }, configurable: true });
});

beforeEach(() => {
  localStorage.clear();
  avisos = []; copiado = null; hoja = []; pedidas = [];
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
  it('🔴 por lote desoves y huevos (y no viables), el total; y los N2/N5 contados ese día', () => {
    const DES = [
      { Fecha: F, Lote: 'Q4', Desoves: 30, 'Total de huevos': 3000000, 'Hembras no viables': 2 },
      { Fecha: F, Lote: 'Q4', Desoves: 10, 'Total de huevos': 1000000 },
      { Fecha: F, Lote: 'Q5', Desoves: 1, 'Total de huevos': 120000 },
      { Fecha: '2026-12-01', Lote: 'Q3', Desoves: 8, 'Total de huevos': 1, 'Fecha N2': F, N2: 500000, 'Fecha N5': '2026-12-05', N5: 9 },
      { Fecha: '2026-11-29', Lote: 'Q2', Desoves: 8, 'Total de huevos': 1, 'Fecha N5': F, N5: 250000 },
    ];
    expect(H.madWspDesoves(DES, F, 20)).toBe('Buenas noches, hoy 3 de diciembre desoves\n\n'
      + 'Lote Q4 = 40 desoves · 4.000.000 huevos (2 hembras no viables)\nLote Q5 = 1 desove · 120.000 huevos\nTotal = 41 desoves · 4.120.000 huevos\n\n'
      + 'Nauplios N2:\nLote Q3 = 500.000\n\nNauplios N5:\nLote Q2 = 250.000');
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
      + 'Sala 2 = muertas 3 ♀ · muertos 1 ♂ · descarte 4 ♀\n  T3 Q1: muertas 3 ♀ · muertos 1 ♂ · descarte 4 ♀\n'
      + 'Total = muertas 3 ♀ · muertos 1 ♂ · descarte 4 ♀');
    expect(H.madWspTanques(LIBRO, TQ, '2026-12-09', 9, { mort: true })).toContain('Sin mortalidad registrada');
  });
  it('🔴 la pesca (cópulas) por sala, por lote y el total, como el ejemplo del usuario', () => {
    expect(H.madWspTanques(LIBRO, TQ, F, 21, { cop: true })).toBe('Buenas noches\n\nPesca de hoy 3 de diciembre (copuladas):\n'
      + 'Sala 2 = 20 hembras\nSala 4 = 7 hembras\nPor lote:\nQ1 = 20 hembras\nQ4 = 7 hembras\nTotal = 27 hembras');
  });
  it('🔴 las observaciones, por tanque y de qué tipo', () => {
    expect(H.madWspTanques(LIBRO, TQ, F, 9, { obs: true })).toBe('Buenos días\n\nObservaciones de hoy 3 de diciembre:\n'
      + 'Sala 2 T3 → sanitaria: Necrosis\nSala 4 T1 → operativa: Cambio de agua');
  });
  it('🔴 varios bloques a la vez, en su orden; ninguno = vacío', () => {
    const t = H.madWspTanques(LIBRO, TQ, F, 9, { obs: true, cop: true, saldo: true, mort: true });
    expect(['Saldo vivo', 'Mortalidad', 'Pesca', 'Observaciones'].map((s) => t.indexOf(s))).toEqual(
      ['Saldo vivo', 'Mortalidad', 'Pesca', 'Observaciones'].map((s) => t.indexOf(s)).slice().sort((a, b) => a - b));
    expect(t.indexOf('Saldo vivo')).toBeGreaterThan(0);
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
  it('🔴 Tanques: el panel con los 4 bloques (por defecto mortalidad y cópulas); lo elegido se recuerda; sin ninguno no copia', async () => {
    conSala();
    const btn = document.querySelector('[onclick="madTqWspPanel()"]');
    expect(btn).not.toBe(null);
    H.madTqWspPanel();
    const cajas = () => Array.from(document.querySelectorAll('#tq-wsp-panel .tq-wsp-b'));
    expect(cajas().map((c) => [c.value, c.checked])).toEqual([['saldo', false], ['mort', true], ['cop', true], ['obs', false]]);
    cajas().forEach((c) => { c.checked = false; });
    expect(await H.madTqCopiarWsp()).toBe(null);
    expect(avisos.at(-1)).toMatch(/Marca al menos un bloque/);
    cajas()[3].checked = true;
    hoja = null;   // sin red: no hay libro → no copia, pero lo elegido ya quedó
    expect(await H.madTqCopiarWsp()).toBe(null);
    expect(copiado).toBe(null);
    expect(JSON.parse(localStorage.getItem(H.MAD_WSP_TQ_KEY))).toEqual({ saldo: false, mort: false, cop: false, obs: true });
    H.madTqWspPanel();   // cerrar
    expect(document.getElementById('tq-wsp-panel').innerHTML).toBe('');
    H.madTqWspPanel();   // y abrir
    expect(cajas().map((c) => c.checked)).toEqual([false, false, false, true]);
  });
});
