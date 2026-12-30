// @vitest-environment happy-dom
/* MADURACIÓN · 🏠 SALAS · LA TEMPERATURA DE ENTRADA DEL AGUA y 📋 COPIAR WSP (2026-12-10 noche, usuario).
   «Ent.»: cada 2 horas, bajo la misma hora, como «Amb.». Orden decidido: Sala · Ent. · Amb. En la hoja, 12 columnas AL FINAL
   («Temperatura entrada 2:00» … «0:00»), detrás de las de ambiente: 46 columnas y LIMITS.mad.maxCols = 52.
   «Copiar Wsp»: por sala, la última hora con temperatura del tanque; Entrada y Ambiente de esa hora; el O₂, la última
   medición; sala sin temperatura no sale; cabecera con fecha y hora; coma decimal; copia lo de pantalla y avisa.
   Arnés: el de mad-salas-amb.test.js. Cifras inventadas. */
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ENGINE = join(process.cwd(), 'public/registros/engine.js');
const SHELL = join(process.cwd(), 'src/views/registros/shell.html');
const EXPORTAR = ['renderMadSalas', '_collectSalasGrid', 'buildMadPayload', 'loadMad', 'today', 'MAD_SALA_OPTS',
  'saveMadSalasGrid', '_madSalasVaciar', 'madSalasTextoWsp', 'madSalasCopiarWsp', '_madWspPendientes', '_madWspPendientesZonas', 'MAD_ZONAS_FILAS'];
const H = {};
let avisos = [];
let copiado = null;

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
    + '\ntry{ H.setToast=function(f){toast=f;}; }catch(_){}\n})();';
  globalThis.__ENG = H;
  new Function('window', 'document', 'localStorage', 'globalThis', readFileSync(ENGINE, 'utf8') + epilogo)(
    window, document, globalThis.localStorage, globalThis,
  );
  H.setToast((m, t) => { avisos.push(t + '|' + m); });
  Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true });
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { copiado = t; } }, configurable: true });
});

beforeEach(() => {
  localStorage.clear();
  avisos = []; copiado = null;
  H.renderMadSalas();
});

const fila = (sala) => H.MAD_SALA_OPTS.indexOf(sala);
const celda = (sala, k) => document.querySelector('[name="sg_' + fila(sala) + '_' + k + '"]');
const HORAS = ['2:00', '4:00', '6:00', '8:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00', '22:00', '0:00'];
const ENT = ['ent_02', 'ent_04', 'ent_06', 'ent_08', 'ent_10', 'ent_12', 'ent_14', 'ent_16', 'ent_18', 'ent_20', 'ent_22', 'ent_00'];
const payload = (d) => H.buildMadPayload('salas', [{ data: d }]);
const pon = (sala, vals) => Object.keys(vals).forEach((k) => { celda(sala, k).value = String(vals[k]); });
const fechaGrilla = () => document.getElementById('mad-salas-fecha').value;

describe('🏠 Salas · Ent. · en la grilla', () => {
  it('🔴 bajo CADA hora: Sala · Ent. · Amb., con sus cabeceras', () => {
    const tds = Array.from(celda('Sala 1', 'temp_02').closest('tr').children);
    const pos = (k) => tds.findIndex((td) => td.querySelector('[name$="_' + k + '"]'));
    ENT.forEach((k) => {
      expect(pos(k), k).toBe(pos(k.replace('ent_', 'temp_')) + 1);
      expect(pos(k.replace('ent_', 'amb_')), k).toBe(pos(k) + 1);
    });
    const ths = Array.from(document.querySelectorAll('#fp-salas thead tr')[1].children).map((t) => t.textContent.trim());
    expect(ths.filter((t) => t === 'Ent.')).toHaveLength(12);
    expect(ths.slice(ths.indexOf('02:00'), ths.indexOf('02:00') + 3)).toEqual(['02:00', 'Ent.', 'Amb.']);
  });
  it('🔴 `data-c` sigue el orden que se ve, sin huecos (pegado y flechas): Ent. justo tras su hora', () => {
    const tr = celda('Sala 1', 'ras').closest('tr');
    const cs = Array.from(tr.querySelectorAll('[data-c]')).map((el) => Number(el.getAttribute('data-c')));
    expect(cs).toEqual(cs.map((_c, i) => i));
    ENT.forEach((k) => expect(Number(celda('Sala 1', k).getAttribute('data-c')), k)
      .toBe(Number(celda('Sala 1', k.replace('ent_', 'temp_')).getAttribute('data-c')) + 1));
    expect(Number(celda('Sala 1', 'ox_02').getAttribute('data-c'))).toBe(40);   // el O₂ cada 2 h (21-12): la primera, a las 02:00
  });
  it('🔴 las cabeceras de hora dicen «HH:00» (salían «02:»), en Salas y en Zonas, temperatura y O₂', () => {
    const horas = (sel) => Array.from(document.querySelectorAll(sel + ' thead tr:last-child th'))
      .map((t) => t.textContent.trim()).filter((t) => /^\d/.test(t));
    const temp = ['02', '04', '06', '08', '10', '12', '14', '16', '18', '20', '22', '00'].map((h) => h + ':00');
    const ox = temp;   // 2026-12-21 · el O₂, a las mismas horas que la temperatura
    expect(horas('#fp-zonas')).toEqual(temp.concat(ox));
    const sala = Array.from(celda('Sala 1', 'ras').closest('table').querySelectorAll('thead tr:last-child th'))
      .map((t) => t.textContent.trim()).filter((t) => /^\d/.test(t));
    expect(sala).toEqual(temp.concat(ox));
  });
  it('la celda es numérica, del mismo rango que la de la sala', () => {
    expect([celda('Sala 3', 'ent_14').type, celda('Sala 3', 'ent_14').min, celda('Sala 3', 'ent_14').max])
      .toEqual(['number', celda('Sala 3', 'temp_14').min, celda('Sala 3', 'temp_14').max]);
  });
});

describe('🏠 Salas · Ent. · lo que se guarda', () => {
  it('🔴 se guarda en su clave, como número; sola también es un registro', () => {
    pon('Sala 4', { ent_22: '29.4' });
    const r = H._collectSalasGrid();
    expect(r.map((x) => [x.sala, x.ent_22])).toEqual([['Sala 4', 29.4]]);
  });
  it('🔴 fuera de rango no se guarda: se marca y se dice que es la de ENTRADA de esa hora', () => {
    pon('Sala 1', { ent_10: '294', temp_10: '28' });
    const r = H._collectSalasGrid();
    expect(r[0].ent_10).toBe('');
    expect(celda('Sala 1', 'ent_10').classList.contains('inp-bad')).toBe(true);
    expect(r.fueraDeRango).toEqual([{ sala: 'Sala 1', hora: 'Temperatura de entrada 10:00', valor: '294', igual: false }]);
  });
  it('🔴 lo guardado vuelve al repintar y, borrado en pantalla, se guarda borrado', () => {
    pon('Sala 5', { ent_00: '27.5' });
    H.saveMadSalasGrid();
    H.renderMadSalas();
    expect(celda('Sala 5', 'ent_00').value).toBe('27.5');
    celda('Sala 5', 'ent_00').value = '';
    expect(H._madSalasVaciar()).toBe(1);
    expect(H.loadMad('salas').find((x) => x.data.sala === 'Sala 5').data.ent_00).toBe('');
  });
});

describe('🏠 Salas · el O₂ cada 2 h (2026-12-21, usuario: «como el de temperatura»)', () => {
  const OX = ['ox_02', 'ox_04', 'ox_06', 'ox_08', 'ox_10', 'ox_12', 'ox_14', 'ox_16', 'ox_18', 'ox_20', 'ox_22', 'ox_00'];
  it('🔴 en la grilla, una celda por hora (02:00 … 00:00), seguidas y del rango del O₂ (2,5–10)', () => {
    const cs = OX.map((k) => Number(celda('Sala 2', k).getAttribute('data-c')));
    expect(cs).toEqual(cs.map((_c, i) => cs[0] + i));
    OX.forEach((k) => expect([celda('Sala 2', k).min, celda('Sala 2', k).max], k).toEqual(['2.5', '10']));
  });
  it('🔴 se guarda lo tecleado a una hora nueva, y en la hoja va a su columna', () => {
    pon('Sala 2', { ox_04: 5.7, ox_20: 4.6, ox_06: 5.2 });
    expect(H.saveMadSalasGrid()).toBeGreaterThan(0);
    const d = H.loadMad('salas').find((x) => x.data.sala === 'Sala 2').data;
    expect([d.ox_04, d.ox_20, d.ox_06]).toEqual([5.7, 4.6, 5.2]);
    const p = payload(d);
    expect(p.rows[0]).toHaveLength(p.headers.length);
    expect(['Oxígeno 04:00', 'Oxígeno 20:00', 'Oxígeno 06:00'].map((c) => p.rows[0][p.headers.indexOf(c)])).toEqual([5.7, 4.6, 5.2]);
  });
  it('🔴 en la hoja: las 4 de antes NO se mueven y las 8 nuevas van AL FINAL, en el orden de la hora', () => {
    const p = payload({ fecha: '2026-12-21', sala: 'Sala 2' });
    expect(p.headers.slice(15, 19)).toEqual(['Oxígeno 06:00', 'Oxígeno 12:00', 'Oxígeno 18:00', 'Oxígeno 00:00']);
    expect(p.headers.slice(46)).toEqual(['02', '04', '08', '10', '14', '16', '20', '22'].map((h) => 'Oxígeno ' + h + ':00'));
  });
  it('📋 Copiar Wsp: el O₂ es la ÚLTIMA medición del día, también a una hora nueva', () => {
    const t = H.madSalasTextoWsp([{ sala: 'Sala 1', temp_14: 28, ox_06: 5, ox_16: 4.4 }]).texto;
    expect(t).toContain('Oxígeno: 4,4');
    expect(t).not.toContain('Oxígeno: 5');
  });
});

describe('🏠 Salas · Ent. · en la hoja «Maduración Sala»', () => {
  it('🔴 12 columnas AL FINAL, detrás de las de ambiente; lo de antes no se mueve', () => {
    const p = payload({ fecha: '2026-12-10', sala: 'Sala 2' });
    expect(p.headers.slice(34, 46)).toEqual(HORAS.map((h) => 'Temperatura entrada ' + h));
    expect(p.headers.slice(22, 34)).toEqual(HORAS.map((h) => 'Temperatura ambiente ' + h));
    expect(p.headers.slice(0, 2)).toEqual(['Fecha', 'Sala']);
    expect(p.headers).toHaveLength(54);   // + las 8 de O₂ nuevas (21-12), detrás
  });
  it('🔴 cada valor en su columna, con el ancho de la cabecera', () => {
    const d = { fecha: '2026-12-10', sala: 'Sala 2', amb_02: 31 };
    ENT.forEach((k, i) => { d[k] = 20 + i; });
    const p = payload(d);
    expect(p.rows[0]).toHaveLength(p.headers.length);
    HORAS.forEach((h, i) => expect(p.rows[0][p.headers.indexOf('Temperatura entrada ' + h)], h).toBe(20 + i));
    expect(p.rows[0][p.headers.indexOf('Temperatura ambiente 2:00')]).toBe(31);
  });
  it('🔴 cabe en el tope del GAS, en las DOS copias (Code.gs y la que lleva el motor)', () => {
    const tope = (txt) => Number(txt.match(/mad:\s*\{ maxRows: \d+, maxCols: (\d+) \}/)[1]);
    const gs = tope(readFileSync(join(process.cwd(), 'GAS/Code.gs'), 'utf8'));
    expect([gs, tope(readFileSync(ENGINE, 'utf8'))]).toEqual([60, 60]);
    expect(payload({ fecha: '2026-12-10', sala: 'Sala 2' }).headers.length).toBeLessThanOrEqual(gs);
  });
});

describe('📋 Copiar Wsp · el mensaje', () => {
  const F = '2026-12-10';
  it('🔴 por sala, la ÚLTIMA hora con temperatura del tanque; Entrada y Ambiente de esa hora; O₂ el último', () => {
    const m = H.madSalasTextoWsp([
      { sala: 'Sala 2', temp_12: 28.5, ent_12: 29, amb_12: 30, temp_14: 28.9, ent_14: 29.5, amb_14: 29.2, ent_16: 31, ox_06: 5.6, ox_12: 5.2 },
      { sala: 'Sala 3', temp_14: 28.9, ent_14: 29.4, amb_14: 29.2, ox_06: 5.4 },
    ], F);
    expect(m.texto).toBe('Temperaturas de módulos · 10/12 · 14:00\n\n'
      + 'Sala 2:\nEntrada: 29,5\nTanques: 28,9\nAmbiente: 29,2\nOxígeno: 5,2\n\n'
      + 'Sala 3:\nEntrada: 29,4\nTanques: 28,9\nAmbiente: 29,2\nOxígeno: 5,4');
    expect(m.salas).toEqual(['Sala 2', 'Sala 3']);
  });
  it('🔴 las 00:00 son la última hora del día (no la primera)', () => {
    const m = H.madSalasTextoWsp([{ sala: 'Sala 4', temp_02: 27, temp_00: 28 }], F);
    expect(m.texto).toBe('Temperaturas de módulos · 10/12 · 00:00\n\nSala 4:\nTanques: 28');
  });
  it('🔴 salas a horas distintas: la hora va al lado de cada sala, no en la cabecera', () => {
    const m = H.madSalasTextoWsp([{ sala: 'Sala 2', temp_14: 28 }, { sala: 'Sala 5', temp_12: 27.5 }], F);
    expect(m.texto).toBe('Temperaturas de módulos · 10/12\n\nSala 2 (14:00):\nTanques: 28\n\nSala 5 (12:00):\nTanques: 27,5');
  });
  it('🔴 una sala sin temperatura del tanque no sale (aunque tenga Amb., Ent. u O₂); sin ninguna, mensaje vacío', () => {
    expect(H.madSalasTextoWsp([{ sala: 'Sala 1', amb_14: 30, ent_14: 29, ox_06: 5 }, { sala: 'Sala 2', temp_14: 28 }], F).salas).toEqual(['Sala 2']);
    expect(H.madSalasTextoWsp([{ sala: 'Sala 1', amb_14: 30 }], F)).toEqual({ texto: '', salas: [], areas: [] });
  });
});

describe('📋 Copiar Wsp · las áreas extras (2026-12-22, usuario)', () => {
  const F = '2026-12-20';
  const Z = (zona, lect) => ({ fecha: F, zona, tanque: '', ...lect });
  it('🔴 el mensaje del ejemplo: las salas y debajo «Áreas extras: (C; O2)», con sus nombres y en su orden', () => {
    const m = H.madSalasTextoWsp([
      { sala: 'Sala 1', temp_20: 29.6, ent_20: 30.3, amb_20: 26.8, ox_20: 5.1 },
      { sala: 'Sala 2', temp_20: 29.4, ent_20: 30.2, amb_20: 26.8, ox_18: 5.3 },
    ], F, [
      Z('Torre', { temp_20: 29.5, ox_20: 5.5 }),          // en la grilla va antes que Agua de playa: en el mensaje, al final
      Z('Reservorio 1', { temp_20: 29.1, ox_20: 5.6 }),
      Z('Agua de playa', { temp_20: 28.7, ox_20: 5.8 }),
      Z('Colector 3 (RAS)', { temp_20: 29.8, ox_20: 5.3 }),   // 22-12: antes «Reservorio 3», en su puesto (tras los reservorios)
      Z('Colector 1 (RAS)', { temp_20: 30.5, ox_20: 5.2 }),   // 22-12: antes «RAS» («Ras»), en su puesto (tras Playa)
    ]);
    expect(m.texto).toBe('Temperaturas de módulos · 20/12 · 20:00\n\n'
      + 'Sala 1:\nEntrada: 30,3\nTanques: 29,6\nAmbiente: 26,8\nOxígeno: 5,1\n\n'
      + 'Sala 2:\nEntrada: 30,2\nTanques: 29,4\nAmbiente: 26,8\nOxígeno: 5,3\n\n'
      + 'Áreas extras: (C; O2)\nPlaya: 28,7; 5,8\nColector 1 (RAS): 30,5; 5,2\nReservorio 1: 29,1; 5,6\nColector 3 (RAS): 29,8; 5,3\nTorre: 29,5; 5,5');
    expect(m.areas).toEqual(['Playa', 'Colector 1 (RAS)', 'Reservorio 1', 'Colector 3 (RAS)', 'Torre']);
  });
  it('🔴 como en las salas: la ÚLTIMA hora de temperatura y el último O₂; otra hora, al lado; lo que falta, «—»', () => {
    const m = H.madSalasTextoWsp([{ sala: 'Sala 3', temp_20: 29 }], F, [
      Z('Reservorio 2', { temp_16: 28.2, temp_18: 28.4, ox_06: 5.9, ox_16: 5.3 }),   // su última hora es 18:00; su último O₂, el de las 16:00
      Z('Colector 3 (RAS)', { temp_20: 28.8 }),                          // sin O₂
      Z('Torre', { ox_20: 5.7 }),                                         // sin temperatura
    ]);
    expect(m.texto.split('\n\n').pop()).toBe('Áreas extras: (C; O2)\nReservorio 2 (18:00): 28,4; 5,3\nColector 3 (RAS): 28,8; —\nTorre: —; 5,7');
  });
  it('🔴 sólo las 6 áreas: ni Ambiente ni los tanques de las salas de desove; un área sin lecturas no sale', () => {
    const m = H.madSalasTextoWsp([{ sala: 'Sala 3', temp_20: 29 }], F, [
      Z('Ambiente', { temp_20: 26, ox_20: 6 }),
      { fecha: F, zona: 'Sala desove (masivos)', tanque: 2, temp_20: 29.9, ox_20: 5 },
      { fecha: F, zona: 'Torre', tanque: 1, temp_20: 30 },            // con tanque no es el área
      Z('Colector 1 (RAS)', {}),
      Z('RAS', { temp_20: 30 }),                                      // el nombre de antes no es un área del mensaje
    ]);
    expect(m.areas).toEqual([]);
    expect(m.texto).not.toContain('Áreas extras');
  });
  it('🔴 sin salas, salen las áreas, y la cabecera lleva su hora', () => {
    const m = H.madSalasTextoWsp([], F, [Z('Torre', { temp_22: 29.5, ox_22: 5.5 })]);
    expect(m.texto).toBe('Temperaturas de módulos · 20/12 · 22:00\n\nÁreas extras: (C; O2)\nTorre: 29,5; 5,5');
    expect(m.salas).toEqual([]);
  });
  it('🔴 salas a horas distintas: la cabecera no lleva hora y cada área lleva la suya', () => {
    const m = H.madSalasTextoWsp([{ sala: 'Sala 2', temp_14: 28 }, { sala: 'Sala 5', temp_12: 27.5 }], F, [Z('Torre', { temp_14: 29 })]);
    expect(m.texto.startsWith('Temperaturas de módulos · 20/12\n')).toBe(true);
    expect(m.texto).toContain('\nTorre (14:00): 29; —');
  });
});

describe('📋 Copiar Wsp · el botón', () => {
  const zon = (nombre) => H.MAD_ZONAS_FILAS.findIndex((f) => f.zona === nombre && f.tanque === '');
  const ponZ = (nombre, vals) => Object.keys(vals).forEach((k) => {
    document.querySelector('#fp-zonas [name="zg_' + zon(nombre) + '_' + k + '"]').value = String(vals[k]);
  });
  it('🔴 copia también las áreas extras de PANTALLA, y avisa si no están guardadas', async () => {
    pon('Sala 3', { temp_08: '28.1' });
    ponZ('Torre', { temp_08: '29.3', ox_08: '5.4' });
    ponZ('Colector 1 (RAS)', { temp_08: '30.1' });
    const m = await H.madSalasCopiarWsp();
    expect(copiado).toBe(m.texto);
    expect(copiado).toContain('Áreas extras: (C; O2)\nColector 1 (RAS): 30,1; —\nTorre: 29,3; 5,4');
    expect(avisos.at(-1)).toMatch(/1 sala\(s\) y 2 área\(s\) extra.*Sala 3, Colector 1 \(RAS\), Torre sin guardar/);
    H.saveMadSalasGrid();
    await H.madSalasCopiarWsp();
    expect(avisos.at(-1)).toMatch(/Sala 3, Colector 1 \(RAS\), Torre sin sincronizar/);
    expect(avisos.at(-1)).not.toMatch(/sin guardar/);
    ponZ('Torre', { ox_08: '5.6' });   // cambiada en pantalla tras guardar
    await H.madSalasCopiarWsp();
    expect(avisos.at(-1)).toMatch(/Torre sin guardar/);
    expect(avisos.at(-1)).toMatch(/Sala 3, Colector 1 \(RAS\) sin sincronizar/);
  });
  /* 2026-12-25 (diagnóstico, punto 60) · 55 por 5.5 se guardaba y se enviaba como 20. */
  it('🔴 un O₂ fuera de rango no se recorta a 20: se dice, no se guarda y no va en el mensaje (Salas y Zonas)', async () => {
    pon('Sala 3', { temp_08: '28.1', ox_06: '5.3', ox_08: '55' });
    ponZ('Torre', { ox_06: '5.4', ox_08: '61' });
    avisos.length = 0;
    expect(H.saveMadSalasGrid()).toBe(-1);
    expect(avisos.at(-1)).toContain('Sala 3 · Oxígeno 8:00: 55 mg/L está fuera de rango (permitido 2.5 a 10 mg/L). Y 1 celda(s) más');
    const celda = document.querySelector('#fp-zonas [name="zg_' + zon('Torre') + '_ox_08"]');
    expect(celda.classList.contains('inp-bad')).toBe(true);
    await H.madSalasCopiarWsp();
    expect(copiado).toContain('Oxígeno: 5,3');
    expect(copiado).not.toMatch(/\b(20|55|61)\b(?!\/)/);
    expect(avisos.at(-1)).toContain('Sala 3, oxígeno 8:00 (55); Torre, oxígeno 8:00 (61)');
    pon('Sala 3', { ox_08: '5.5' }); ponZ('Torre', { ox_08: '10' });   // el tope mismo vale
    expect(H.saveMadSalasGrid()).not.toBe(-1);
    expect(celda.classList.contains('inp-bad')).toBe(false);
  });
  /* 2026-12-25 (diagnóstico, punto 8) */
  it('🔴 una temperatura fuera de rango no va en el mensaje, y se dice cuál (antes salía la hora anterior, en silencio)', async () => {
    pon('Sala 3', { temp_12: '28.1', temp_14: '289' });
    ponZ('Torre', { temp_08: '291' });
    document.querySelector('#fp-zonas [name="zg_' + H.MAD_ZONAS_FILAS.findIndex((f) => f.tanque !== '') + '_temp_08"]').value = '299';   // no es del mensaje
    await H.madSalasCopiarWsp();
    expect(copiado).toContain('Tanques: 28,1');
    expect(avisos.at(-1)).toContain('Fuera de rango, NO va en el mensaje: Sala 3, temperatura 14:00 (289); Torre, temperatura 8:00 (291)');
    expect(avisos.at(-1)).not.toContain('299');
    pon('Sala 3', { temp_12: '', temp_14: '289' });
    await H.madSalasCopiarWsp();
    expect(avisos.at(-1)).toMatch(/No hay temperaturas.*Sala 3, temperatura 14:00 \(289\)/);
  });
  it('🔴 está en la ficha y copia lo de PANTALLA', async () => {
    expect(document.getElementById('sal-wsp-btn').getAttribute('onclick')).toBe('madSalasCopiarWsp()');
    pon('Sala 3', { temp_08: '28.1', ent_08: '29', amb_08: '27.4', ox_06: '5.3' });
    const m = await H.madSalasCopiarWsp();
    expect(copiado).toBe(m.texto);
    expect(copiado).toContain('Sala 3:\nEntrada: 29\nTanques: 28,1\nAmbiente: 27,4\nOxígeno: 5,3');
  });
  it('🔴 sin guardar → copia igual y AVISA cuál', async () => {
    pon('Sala 3', { temp_08: '28.1' });
    await H.madSalasCopiarWsp();
    expect(copiado).toContain('Sala 3:');
    expect(avisos.at(-1)).toMatch(/^warn\|.*Sala 3 sin guardar/);
  });
  it('🔴 guardada pero sin sincronizar → avisa «sin sincronizar»; cambiada tras guardar → «sin guardar»', async () => {
    pon('Sala 3', { temp_08: '28.1' });
    H.saveMadSalasGrid();
    await H.madSalasCopiarWsp();
    expect(avisos.at(-1)).toMatch(/Sala 3 sin sincronizar/);
    expect(avisos.at(-1)).not.toMatch(/sin guardar/);
    celda('Sala 3', 'temp_08').value = '28.4';
    await H.madSalasCopiarWsp();
    expect(avisos.at(-1)).toMatch(/Sala 3 sin guardar/);
  });
  it('🔴 guardada y sincronizada → sin aviso', async () => {
    pon('Sala 3', { temp_08: '28.1' });
    H.saveMadSalasGrid();
    const L = H.loadMad('salas').map((r) => ({ ...r, synced: true }));
    localStorage.setItem(Object.keys(localStorage).find((k) => localStorage.getItem(k) === JSON.stringify(H.loadMad('salas'))), JSON.stringify(L));
    expect(H._madWspPendientes(H._collectSalasGrid(), fechaGrilla())).toEqual({ sinGuardar: [], sinSync: [] });
    await H.madSalasCopiarWsp();
    expect(avisos.at(-1)).toMatch(/^ok\|📋 Copiado para WhatsApp: 1 sala/);
  });
  it('🔴 lo guardado de OTRO día no cuenta como guardado', () => {
    pon('Sala 3', { temp_08: '28.1' });
    H.saveMadSalasGrid();
    const clave = Object.keys(localStorage).find((k) => localStorage.getItem(k) === JSON.stringify(H.loadMad('salas')));
    const L = H.loadMad('salas').map((r) => ({ ...r, synced: true, data: { ...r.data, fecha: '2026-01-01' } }));
    localStorage.setItem(clave, JSON.stringify(L));
    expect(H._madWspPendientes(H._collectSalasGrid(), fechaGrilla())).toEqual({ sinGuardar: ['Sala 3'], sinSync: [] });
  });
  it('nada que copiar → no copia y lo dice', async () => {
    await H.madSalasCopiarWsp();
    expect(copiado).toBe(null);
    expect(avisos.at(-1)).toMatch(/No hay temperaturas de sala ni lecturas de las áreas extras/);
  });
});
