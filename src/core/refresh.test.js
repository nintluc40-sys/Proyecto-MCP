// @vitest-environment happy-dom
/* ============================================================
   AUTO-REFRESCO · política del 2026-09-24 (P2 del plan de carga y refresco)

   🔴 LO QUE PASABA. Cada 60 s se descargaba el libro entero y, si había cambios, se repintaba la
   vista en el acto: aunque el usuario estuviera tecleando (perdía el foco), con la pestaña oculta
   (gastando datos) y con ⟳ pudiendo lanzar una segunda descarga encima de la primera.

   🔑 AHORA (decisiones del usuario): cada 5 min · con la pestaña oculta no descarga y al volver
   comprueba si ya tocaba · los datos nuevos se APLICAN sólo en reposo (sin interacción reciente,
   sin modal, sin un campo de texto con el foco) y hasta entonces quedan pendientes —el más nuevo
   sustituye al anterior— · ⟳ nunca lanza dos descargas, descarta el pendiente y aplica ya.

   La descarga se simula (descargarLibro / connectSheets / lecturaEnSegundoPlano); el resto de
   sheets.js —huellas, guarda de degradado, aplicarDescarga— es el REAL. Datos ficticios.
   P1 (2026-10-01): con el libro leído en un Worker, el ciclo descarga aunque se esté trabajando.
   ============================================================ */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

vi.mock('./sheets.js', async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, descargarLibro: vi.fn(), connectSheets: vi.fn(), lecturaEnSegundoPlano: vi.fn(() => false) };
});
// Punto 8 (2026-10-07): la consulta ligera, simulada; por defecto «no se sabe» (null) = descargar como siempre.
vi.mock('./marcaLibro.js', () => ({ marcaDelLibro: vi.fn(async () => null) }));

import {
  descargarLibro, connectSheets, lecturaEnSegundoPlano, aplicarDescarga, huellasPorHoja, dataFingerprint,
  getLastFingerprint,
} from './sheets.js';
import { startAutoRefresh, stopAutoRefresh, refrescoManual, asegurarLibro, setLibroGuardado } from './refresh.js';
import { marcaDelLibro } from './marcaLibro.js';
import { store, on, EV } from './store.js';
import { REFRESH_INTERVAL_S } from '../config.js';

const MIN = 60 * 1000;
/** Un set de DOS hojas (uno de una sola hoja sería «degradado») con un valor que distingue cada versión. */
const set = (v) => ({
  'Larvicultura M01': [{ Fecha: '01/09/2026', Tanque: 'T1', Valor: v }],
  'Larvicultura M02': [{ Fecha: '01/09/2026', Tanque: 'T2', Valor: 1 }],
});
/** Lo que devuelve descargarLibro para un set leído entero. */
const descarga = (sheets) => ({ sheets, huellas: huellasPorHoja(sheets), fp: dataFingerprint(sheets) });
const valor = () => (store.globalData.find((r) => r.Tanque === 'T1') || {}).Valor;

let oculto = false;
let datos = 0;
let etiquetas = [];
let offs = [];
const visibilidad = (o) => { oculto = o; document.dispatchEvent(new Event('visibilitychange')); };
const campo = (tipo = 'text') => {
  const el = document.createElement(tipo === 'select' ? 'select' : tipo === 'textarea' ? 'textarea' : 'input');
  if (el.tagName === 'INPUT') el.type = tipo;
  document.body.appendChild(el);
  el.focus();
  return el;
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 8, 1, 10, 0, 0));
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => oculto });
  oculto = false;
  descargarLibro.mockReset();
  connectSheets.mockReset();
  lecturaEnSegundoPlano.mockReset();
  lecturaEnSegundoPlano.mockReturnValue(false);
  marcaDelLibro.mockReset();
  marcaDelLibro.mockResolvedValue(null);
  // Lo que deja la carga inicial: el set 1 aplicado y su huella (sobre filas recién descargadas).
  store.connected = true;
  store.refreshing = false;
  aplicarDescarga(descarga(set(1)));
  datos = 0;
  etiquetas = [];
  offs = [on(EV.DATA, () => { datos++; }), on(EV.CONN, (e) => etiquetas.push(e.label))];
  startAutoRefresh();
});

afterEach(() => {
  stopAutoRefresh();
  setLibroGuardado(null);
  offs.forEach((f) => f());
  document.body.innerHTML = '';
  vi.useRealTimers();
});

describe('auto-refresco · intervalo', () => {
  it('comprueba cada 5 minutos, no cada 60 s', async () => {
    expect(REFRESH_INTERVAL_S).toBe(300);
    descargarLibro.mockResolvedValue(descarga(set(1)));
    await vi.advanceTimersByTimeAsync(5 * MIN - 1000);
    expect(descargarLibro).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1000);
    expect(descargarLibro).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(5 * MIN);
    expect(descargarLibro).toHaveBeenCalledTimes(2);
  });

  it('sin cambios no emite EV.DATA y la píldora lo dice', async () => {
    descargarLibro.mockResolvedValue(descarga(set(1)));
    await vi.advanceTimersByTimeAsync(5 * MIN);
    expect(datos).toBe(0);
    expect(etiquetas.at(-1)).toMatch(/sin cambios/);
  });

  it('con cambios y en reposo los aplica UNA vez y fija la huella de lo aplicado', async () => {
    descargarLibro.mockResolvedValue(descarga(set(2)));
    const cargas = [];
    offs.push(on(EV.DATA, (d) => cargas.push(d)));
    await vi.advanceTimersByTimeAsync(5 * MIN);
    expect(datos).toBe(1);
    expect(cargas).toEqual([{ firstLoad: false, manual: false }]);   // A1: el automático no es «a mano» (Planta avisa)
    expect(valor()).toBe(2);
    expect(getLastFingerprint()).toBe(dataFingerprint(set(2)));
    await vi.advanceTimersByTimeAsync(30 * 1000);
    expect(datos).toBe(1);
  });

  it('SIN Worker, si el usuario está trabajando al tocar, salta el ciclo (leer aquí congela)', async () => {
    descargarLibro.mockResolvedValue(descarga(set(1)));
    await vi.advanceTimersByTimeAsync(5 * MIN - 1000);
    document.dispatchEvent(new Event('keydown'));
    await vi.advanceTimersByTimeAsync(1000);
    expect(descargarLibro).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(5 * MIN);
    expect(descargarLibro).toHaveBeenCalledTimes(1);
  });
});

describe('auto-refresco · con el libro leído en un Worker (P1)', () => {
  it('descarga aunque el usuario esté trabajando, y aplica al quedar en reposo', async () => {
    lecturaEnSegundoPlano.mockReturnValue(true);
    descargarLibro.mockResolvedValue(descarga(set(2)));
    await vi.advanceTimersByTimeAsync(5 * MIN - 1000);
    document.dispatchEvent(new Event('keydown'));
    await vi.advanceTimersByTimeAsync(1000);
    expect(descargarLibro).toHaveBeenCalledTimes(1);
    expect(datos).toBe(0);
    expect(etiquetas.at(-1)).toMatch(/datos nuevos en espera/);
    await vi.advanceTimersByTimeAsync(12 * 1000);
    expect(datos).toBe(1);
    expect(valor()).toBe(2);
  });

  it('si la descarga falla, conserva los datos y la píldora lo dice', async () => {
    descargarLibro.mockRejectedValue(new Error('No se pudo leer el libro en segundo plano.'));
    await vi.advanceTimersByTimeAsync(5 * MIN);
    expect(datos).toBe(0);
    expect(valor()).toBe(1);
    expect(etiquetas.at(-1)).toMatch(/sin actualizar/);
    expect(store.refreshing).toBe(false);
    descargarLibro.mockResolvedValue(descarga(set(3)));
    await vi.advanceTimersByTimeAsync(5 * MIN);
    expect(datos).toBe(1); // se reintenta en el siguiente ciclo
  });
});

describe('auto-refresco · pestaña oculta', () => {
  it('oculta no descarga; al volver tras ≥ 5 min comprueba en ese momento', async () => {
    descargarLibro.mockResolvedValue(descarga(set(1)));
    visibilidad(true);
    await vi.advanceTimersByTimeAsync(20 * MIN);
    expect(descargarLibro).not.toHaveBeenCalled();
    visibilidad(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(descargarLibro).toHaveBeenCalledTimes(1);
  });

  it('al volver ANTES de que toque no adelanta la comprobación', async () => {
    descargarLibro.mockResolvedValue(descarga(set(1)));
    await vi.advanceTimersByTimeAsync(1 * MIN);
    visibilidad(true);
    await vi.advanceTimersByTimeAsync(1 * MIN);
    visibilidad(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(descargarLibro).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(3 * MIN);
    expect(descargarLibro).toHaveBeenCalledTimes(1);
  });

  it('lo pendiente no se aplica con la pestaña oculta, sino al volver', async () => {
    const el = campo();
    descargarLibro.mockResolvedValue(descarga(set(2)));
    await vi.advanceTimersByTimeAsync(5 * MIN);
    expect(datos).toBe(0);
    visibilidad(true);
    el.blur();
    await vi.advanceTimersByTimeAsync(1 * MIN);
    expect(datos).toBe(0);
    visibilidad(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(datos).toBe(1);
  });
});

describe('auto-refresco · aplicar sólo en reposo', () => {
  it('si el usuario trabaja DURANTE la descarga, queda pendiente y se aplica al quedar en reposo (un solo EV.DATA)', async () => {
    let entregar;
    descargarLibro.mockImplementation(() => new Promise((r) => { entregar = r; }));
    await vi.advanceTimersByTimeAsync(5 * MIN);
    expect(descargarLibro).toHaveBeenCalledTimes(1);
    document.dispatchEvent(new Event('click'));
    entregar(descarga(set(2)));
    await vi.advanceTimersByTimeAsync(0);
    expect(datos).toBe(0);
    expect(etiquetas.at(-1)).toMatch(/datos nuevos en espera/);
    await vi.advanceTimersByTimeAsync(10 * 1000);
    expect(datos).toBe(0);
    await vi.advanceTimersByTimeAsync(4 * 1000);
    expect(datos).toBe(1);
    expect(valor()).toBe(2);
    await vi.advanceTimersByTimeAsync(1 * MIN);
    expect(datos).toBe(1);
  });

  it('un campo de texto con el foco lo retiene; al soltarlo se aplica', async () => {
    const el = campo('text');
    descargarLibro.mockResolvedValue(descarga(set(2)));
    await vi.advanceTimersByTimeAsync(5 * MIN);
    await vi.advanceTimersByTimeAsync(1 * MIN);
    expect(datos).toBe(0);
    expect(valor()).toBe(1);
    el.blur();
    await vi.advanceTimersByTimeAsync(2000);
    expect(datos).toBe(1);
  });

  it('también retienen un textarea y un campo numérico; un desplegable NO (conserva el foco tras elegir)', async () => {
    descargarLibro.mockResolvedValueOnce(descarga(set(2))).mockResolvedValueOnce(descarga(set(3))).mockResolvedValueOnce(descarga(set(4)));
    const ta = campo('textarea');
    await vi.advanceTimersByTimeAsync(5 * MIN + 10 * 1000); // ciclo de las 5:00 → pendiente
    expect(datos).toBe(0);
    ta.blur();
    await vi.advanceTimersByTimeAsync(2000);
    expect(datos).toBe(1);
    const num = campo('number');
    await vi.advanceTimersByTimeAsync(5 * MIN); // ciclo de las 10:00 → pendiente
    expect(descargarLibro).toHaveBeenCalledTimes(2);
    expect(datos).toBe(1);
    num.blur();
    await vi.advanceTimersByTimeAsync(2000);
    expect(datos).toBe(2);
    campo('select');
    await vi.advanceTimersByTimeAsync(5 * MIN); // ciclo de las 15:00 → se aplica con el desplegable enfocado
    expect(descargarLibro).toHaveBeenCalledTimes(3);
    expect(datos).toBe(3);
    expect(valor()).toBe(4);
  });

  it('un pendiente más nuevo sustituye al anterior: se aplica sólo el último', async () => {
    const el = campo();
    descargarLibro.mockResolvedValueOnce(descarga(set(2))).mockResolvedValueOnce(descarga(set(3)));
    await vi.advanceTimersByTimeAsync(5 * MIN);
    await vi.advanceTimersByTimeAsync(5 * MIN);
    expect(descargarLibro).toHaveBeenCalledTimes(2);
    expect(datos).toBe(0);
    el.blur();
    await vi.advanceTimersByTimeAsync(2000);
    expect(datos).toBe(1);
    expect(valor()).toBe(3);
  });

  it('si la hoja vuelve a lo que ya está aplicado, el pendiente se descarta', async () => {
    const el = campo();
    descargarLibro.mockResolvedValueOnce(descarga(set(2))).mockResolvedValueOnce(descarga(set(1)));
    await vi.advanceTimersByTimeAsync(10 * MIN);
    expect(etiquetas.at(-1)).toMatch(/sin cambios/);
    el.blur();
    await vi.advanceTimersByTimeAsync(1 * MIN);
    visibilidad(true);
    visibilidad(false); // volver a la pestaña reintenta lo pendiente: no debe quedar nada
    await vi.advanceTimersByTimeAsync(0);
    expect(datos).toBe(0);
    expect(valor()).toBe(1);
  });

  it('un libro vacío (sin señal: ni XLSX ni CSV traen nada) es un FALLO: no aplica y la píldora dice «sin actualizar»', async () => {
    const el = campo(); // con trabajo en curso, antes quedaba «en espera» para siempre (Chrome, 01-10)
    descargarLibro.mockResolvedValue(descarga({}));
    await vi.advanceTimersByTimeAsync(5 * MIN);
    el.blur();
    await vi.advanceTimersByTimeAsync(10 * 1000);
    expect(datos).toBe(0);
    expect(valor()).toBe(1);
    expect(etiquetas.some((e) => /en espera/.test(e))).toBe(false);
    expect(etiquetas.at(-1)).toMatch(/sin actualizar/);
  });

  it('una descarga degradada (menos hojas) no aplica ni toca la huella', async () => {
    const huella = getLastFingerprint();
    descargarLibro.mockResolvedValue(descarga({ 'Larvicultura M01': [{ Fecha: '01/09/2026', Tanque: 'T1', Valor: 7 }] }));
    await vi.advanceTimersByTimeAsync(5 * MIN);
    expect(datos).toBe(0);
    expect(valor()).toBe(1);
    expect(getLastFingerprint()).toBe(huella);
    expect(etiquetas.at(-1)).toMatch(/· faltó 1 hoja \(se reintenta\)$/);   // A4: ya no en silencio
  });

  it('A4 (2026-10-11): con la lista de hojas COMPLETA, la hoja que falta se vació o se borró: se aplica y se dice', async () => {
    descargarLibro.mockResolvedValue({ ...descarga({ 'Larvicultura M01': [{ Fecha: '01/09/2026', Tanque: 'T1', Valor: 7 }] }), completo: true });
    await vi.advanceTimersByTimeAsync(5 * MIN);
    expect(datos).toBe(1);
    expect(valor()).toBe(7);
    expect(store.sheetNames).toEqual(['Larvicultura M01']);
    expect(etiquetas.at(-1)).toMatch(/^1 hojas · .* · 1 hoja vacía o borrada$/);
  });
});

/* 🔴 PUNTO 3 (pauta del 12-11) · LO QUE PASABA. Tras una primera carga incompleta (lo aplicado ya no tiene esas hojas), el
   refresco comparaba sólo contra lo aplicado: si volvía a llegar sin ellas, decía «sin cambios» y nadie se enteraba.
   🔑 AHORA (usuario: «Avisar hasta que llegue completo»): mientras la DESCARGA llegue incompleta, la píldora lo dice en
   cada refresco; cuando llegan todas, desaparece. */
describe('punto 3 · mientras la descarga llegue incompleta, la píldora lo sigue diciendo', () => {
  it('sin cambios pero incompleta → «sin cambios · faltó 1 hoja (se reintenta)»; completa → ya no', async () => {
    descargarLibro.mockResolvedValue({ ...descarga(set(1)), completo: false, faltantes: ['Larvicultura M03'] });
    await vi.advanceTimersByTimeAsync(5 * MIN);
    expect(datos).toBe(0);
    expect(etiquetas.at(-1)).toMatch(/^2 hojas · .* · sin cambios · faltó 1 hoja \(se reintenta\)$/);
    descargarLibro.mockResolvedValue({ ...descarga(set(1)), completo: false, faltantes: null });
    await vi.advanceTimersByTimeAsync(5 * MIN);
    expect(etiquetas.at(-1)).toMatch(/· sin cambios · llegó incompleto \(se reintenta\)$/);
    descargarLibro.mockResolvedValue({ ...descarga(set(1)), completo: true, faltantes: [] });
    await vi.advanceTimersByTimeAsync(5 * MIN);
    expect(etiquetas.at(-1)).toMatch(/^2 hojas · .* · sin cambios$/);
  });

  it('con cambios e incompleta → se aplica y lo dice; la que falta no se da por «vacía o borrada»', async () => {
    descargarLibro.mockResolvedValue({ ...descarga(set(2)), completo: false, faltantes: ['Larvicultura M03'] });
    await vi.advanceTimersByTimeAsync(5 * MIN);
    expect(datos).toBe(1);
    expect(valor()).toBe(2);
    expect(etiquetas.at(-1)).toMatch(/^2 hojas · .* · faltó 1 hoja \(se reintenta\)$/);
  });

  it('degradada (trae menos que lo aplicado) e incompleta: nombra también las que ella misma dice que no llegaron', async () => {
    descargarLibro.mockResolvedValue({ ...descarga({ 'Larvicultura M01': [{ Fecha: '01/09/2026', Tanque: 'T1', Valor: 7 }] }), completo: false, faltantes: ['Larvicultura M02', 'Larvicultura M03'] });
    await vi.advanceTimersByTimeAsync(5 * MIN);
    expect(datos).toBe(0);
    expect(etiquetas.at(-1)).toMatch(/· faltaron 2 hojas \(se reintenta\)$/);   // M02 (aplicada) y M03, sin contarla dos veces
  });
});

describe('asegurarLibro · con un libro GUARDADO en el equipo (P4)', () => {
  const guardado = (v, t = Date.now()) => ({ ...descarga(set(v)), t });
  beforeEach(() => { store.connected = false; store.sheetNames = []; });

  it('lo enseña YA («datos de las hh:mm · actualizando…») y lo revalida en el acto', async () => {
    setLibroGuardado(async () => guardado(5));
    let entregar;
    descargarLibro.mockImplementation(() => new Promise((r) => { entregar = r; }));
    await asegurarLibro();
    expect(store.connected).toBe(true);
    expect(valor()).toBe(5);
    expect(datos).toBe(1);
    expect(etiquetas.at(-1)).toMatch(/datos de las \d\d:\d\d[^·]* · actualizando…$/);
    expect(descargarLibro).toHaveBeenCalledTimes(1);
    expect(connectSheets).not.toHaveBeenCalled();
    entregar(descarga(set(5)));
    await vi.advanceTimersByTimeAsync(0);
    expect(etiquetas.at(-1)).toMatch(/sin cambios/);
    expect(datos).toBe(1);
    // Confirmado que lo guardado era lo último, el siguiente ciclo ya no dice «datos de…».
    descargarLibro.mockResolvedValue(descarga(set(5)));
    etiquetas = [];
    await vi.advanceTimersByTimeAsync(5 * MIN);
    expect(etiquetas[0]).toBe('Actualizando…');
  });

  it('si la hoja cambió desde que se guardó, lo nuevo se aplica EN REPOSO (regla de P2)', async () => {
    setLibroGuardado(async () => guardado(5));
    descargarLibro.mockResolvedValue(descarga(set(6)));
    const el = campo();
    await asegurarLibro();
    await vi.advanceTimersByTimeAsync(0);
    expect(valor()).toBe(5);
    expect(etiquetas.at(-1)).toMatch(/datos nuevos en espera/);
    el.blur();
    await vi.advanceTimersByTimeAsync(2000);
    expect(valor()).toBe(6);
    expect(datos).toBe(2);
    // Aplicado lo nuevo, la píldora deja de decir «datos de…» también en el ciclo siguiente.
    etiquetas = [];
    await vi.advanceTimersByTimeAsync(5 * MIN);
    expect(etiquetas[0]).toBe('Actualizando…');
  });

  it('si la revalidación falla, se sigue viendo lo guardado y la píldora dice de cuándo es', async () => {
    setLibroGuardado(async () => guardado(5, new Date(2026, 7, 28, 9, 30).getTime()));
    descargarLibro.mockRejectedValue(new Error('sin señal'));
    await asegurarLibro();
    await vi.advanceTimersByTimeAsync(0);
    expect(valor()).toBe(5);
    expect(etiquetas.at(-1)).toMatch(/datos del 28\/08 09:30[^·]* · sin actualizar/);
  });

  /* 🔴 Punto 16 (2026-12-28): una descarga que se descarta por incompleta deja en pantalla lo guardado, y la píldora
     decía la hora del intento, como si fuera lo último. */
  const incompleta = (v) => ({ ...descarga({ 'Larvicultura M01': [{ Fecha: '01/09/2026', Tanque: 'T1', Valor: v }] }), completo: false });
  it('🔴 punto 16 · si la revalidación llega incompleta y se descarta, la píldora sigue diciendo de cuándo es', async () => {
    setLibroGuardado(async () => guardado(5, new Date(2026, 7, 28, 9, 30).getTime()));
    descargarLibro.mockResolvedValue(incompleta(7));
    await asegurarLibro();
    await vi.advanceTimersByTimeAsync(0);
    expect(valor()).toBe(5);
    expect(etiquetas.at(-1)).toMatch(/^2 hojas · datos del 28\/08 09:30[^·]* · faltó 1 hoja \(se reintenta\)$/);
  });
  it('🔴 punto 16 · ⟳ descartado conserva «datos del…»; el que se aplica, ya no', async () => {
    setLibroGuardado(async () => guardado(5, new Date(2026, 7, 28, 9, 30).getTime()));
    descargarLibro.mockRejectedValue(new Error('sin señal'));
    await asegurarLibro();
    await vi.advanceTimersByTimeAsync(0);
    connectSheets.mockImplementation(async (o) => { o.alDescartar(); return true; });
    await refrescoManual();
    expect(connectSheets.mock.calls[0][0].datosDe).toMatch(/^del 28\/08 09:30/);
    connectSheets.mockResolvedValue(true);
    await refrescoManual();
    expect(connectSheets.mock.calls[1][0].datosDe, 'tras el descartado').toMatch(/^del 28\/08 09:30/);
    await refrescoManual();
    expect(connectSheets.mock.calls[2][0].datosDe, 'tras el que llegó').toBe('');
  });

  it('sin nada guardado (o si leerlo falla), se descarga como siempre', async () => {
    connectSheets.mockResolvedValue(true);
    setLibroGuardado(async () => null);
    await asegurarLibro();
    expect(connectSheets).toHaveBeenCalledTimes(1);
    connectSheets.mockClear();
    setLibroGuardado(async () => { throw new Error('IndexedDB'); });
    await asegurarLibro();
    expect(connectSheets).toHaveBeenCalledTimes(1);
  });

  it('mientras se lee lo guardado, otra petición no lanza nada', async () => {
    let soltar;
    setLibroGuardado(() => new Promise((r) => { soltar = r; }));
    const p = asegurarLibro();
    expect(asegurarLibro()).toBeNull();
    soltar(null);
    connectSheets.mockResolvedValue(true);
    await p;
    expect(connectSheets).toHaveBeenCalledTimes(1);
  });
});

describe('asegurarLibro (P3: la primera descarga, al entrar en una vista que lo necesita)', () => {
  it('con el libro ya cargado no hace nada', async () => {
    expect(asegurarLibro()).toBeNull();
    expect(connectSheets).not.toHaveBeenCalled();
  });

  it('sin libro lo pide UNA vez aunque se entre en varias vistas mientras baja', async () => {
    store.connected = false;
    let terminar;
    connectSheets.mockImplementation(() => new Promise((r) => { terminar = r; }));
    const p = asegurarLibro();
    expect(p).not.toBeNull();
    expect(asegurarLibro()).toBeNull();
    expect(await refrescoManual()).toBeNull(); // ⟳ tampoco lanza otra
    expect(connectSheets).toHaveBeenCalledTimes(1);
    terminar(true);
    expect(await p).toBe(true);
    expect(store.refreshing).toBe(false);
  });
});

describe('auto-refresco · ⟳ (refrescoManual)', () => {
  it('con una descarga en curso no lanza otra: durante el ciclo automático lo espera y lo dice (A3); con otra a mano, nada', async () => {
    let soltar;
    descargarLibro.mockImplementation(() => new Promise((r) => { soltar = r; }));
    await vi.advanceTimersByTimeAsync(5 * MIN);
    expect(store.refreshing).toBe(true);
    const p = refrescoManual();
    await vi.advanceTimersByTimeAsync(0);
    expect(connectSheets).not.toHaveBeenCalled();
    expect(etiquetas.at(-1)).toMatch(/tu ⟳ se atiende al terminar/);
    soltar(descarga(set(1)));
    expect(await p).toBe(true);
    expect(connectSheets).not.toHaveBeenCalled();   // le respondió la descarga del ciclo
    connectSheets.mockImplementation(() => new Promise(() => {}));
    refrescoManual();                               // una a mano que no termina
    await vi.advanceTimersByTimeAsync(0);
    expect(await refrescoManual()).toBeNull();
    expect(connectSheets).toHaveBeenCalledTimes(1);
  });

  it('A3 (2026-10-11): ⟳ durante el ciclo automático con cambios: se aplican al terminar SIN esperar al reposo', async () => {
    let soltar;
    descargarLibro.mockImplementation(() => new Promise((r) => { soltar = r; }));
    await vi.advanceTimersByTimeAsync(5 * MIN);
    campo('text');                                  // un campo con el foco retendría lo nuevo en un ciclo normal
    const cargas = [];
    offs.push(on(EV.DATA, (d) => cargas.push(d)));
    const p = refrescoManual();
    await vi.advanceTimersByTimeAsync(0);
    soltar(descarga(set(2)));
    expect(await p).toBe(true);
    expect(valor()).toBe(2);
    expect(datos).toBe(1);
    expect(cargas).toEqual([{ firstLoad: false, manual: true }]);   // A1: Planta lo pinta ya
  });

  it('A3: si ese ciclo no llegó a bajar el libro (misma marca), al terminar descarga como cualquier ⟳', async () => {
    marcaDelLibro.mockResolvedValue(100);
    descargarLibro.mockResolvedValue(descarga(set(2)));
    await vi.advanceTimersByTimeAsync(5 * MIN);       // con cambios: la marca 100 queda vista (A5)
    let contestar;
    marcaDelLibro.mockImplementationOnce(() => new Promise((r) => { contestar = r; }));
    await vi.advanceTimersByTimeAsync(5 * MIN);       // el ciclo siguiente espera a la consulta
    connectSheets.mockResolvedValue(true);
    const p = refrescoManual();
    await vi.advanceTimersByTimeAsync(0);
    contestar(100);                                   // la misma marca: el ciclo no descarga
    expect(await p).toBe(true);
    expect(descargarLibro).toHaveBeenCalledTimes(1);
    expect(connectSheets).toHaveBeenCalledTimes(1);   // lo descargó ⟳
  });

  it('descarta el pendiente, descarga YA aunque haya foco y reprograma el ciclo', async () => {
    const el = campo();
    descargarLibro.mockResolvedValue(descarga(set(2)));
    await vi.advanceTimersByTimeAsync(5 * MIN);
    expect(datos).toBe(0);
    connectSheets.mockResolvedValue(true);
    expect(await refrescoManual()).toBe(true);
    expect(connectSheets).toHaveBeenCalledTimes(1);
    expect(store.refreshing).toBe(false);
    el.blur();
    await vi.advanceTimersByTimeAsync(1 * MIN);
    visibilidad(true);
    visibilidad(false); // volver a la pestaña reintenta lo pendiente: no debe quedar nada
    await vi.advanceTimersByTimeAsync(0);
    expect(datos).toBe(0); // el pendiente (set 2) se descartó: lo manual manda
    const antes = descargarLibro.mock.calls.length;
    await vi.advanceTimersByTimeAsync(4 * MIN - 1000);
    expect(descargarLibro.mock.calls.length).toBe(antes);
    await vi.advanceTimersByTimeAsync(1000);
    expect(descargarLibro.mock.calls.length).toBe(antes + 1);
  });

  it('mientras corre lo manual, el ciclo automático no descarga', async () => {
    let terminar;
    connectSheets.mockImplementation(() => new Promise((r) => { terminar = r; }));
    descargarLibro.mockResolvedValue(descarga(set(1)));
    await vi.advanceTimersByTimeAsync(4 * MIN);
    const p = refrescoManual();
    await vi.advanceTimersByTimeAsync(10 * MIN);
    expect(descargarLibro).not.toHaveBeenCalled();
    terminar(true);
    await p;
    expect(store.refreshing).toBe(false);
  });
});

describe('auto-refresco · consulta ligera antes de descargar (punto 8, 2026-10-07)', () => {
  it('con la misma marca que la última descarga procesada NO descarga y dice «sin cambios»; con otra, descarga', async () => {
    marcaDelLibro.mockResolvedValue(100);
    descargarLibro.mockResolvedValue(descarga(set(4)));
    await vi.advanceTimersByTimeAsync(5 * MIN);   // 1.er ciclo: aún no hay marca vista → descarga (con cambios: A5)
    expect(descargarLibro).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(5 * MIN);   // la misma marca → no descarga
    expect(descargarLibro).toHaveBeenCalledTimes(1);
    expect(etiquetas.at(-1)).toMatch(/sin cambios/);
    marcaDelLibro.mockResolvedValue(200);
    descargarLibro.mockResolvedValue(descarga(set(2)));
    await vi.advanceTimersByTimeAsync(5 * MIN);   // cambió → descarga y aplica
    expect(descargarLibro).toHaveBeenCalledTimes(2);
    expect(valor()).toBe(2);
  });

  it('sin respuesta (null) descarga siempre, como antes', async () => {
    descargarLibro.mockResolvedValue(descarga(set(1)));
    await vi.advanceTimersByTimeAsync(10 * MIN);
    expect(marcaDelLibro).toHaveBeenCalledTimes(2);
    expect(descargarLibro).toHaveBeenCalledTimes(2);
  });

  it('una descarga fallida o degradada NO fija la marca: el ciclo siguiente vuelve a descargar', async () => {
    marcaDelLibro.mockResolvedValue(100);
    descargarLibro.mockRejectedValueOnce(new Error('sin red'));
    await vi.advanceTimersByTimeAsync(5 * MIN);
    descargarLibro.mockResolvedValueOnce(descarga({ 'Larvicultura M01': [{ Fecha: '01/09/2026', Tanque: 'T1', Valor: 7 }] }));
    await vi.advanceTimersByTimeAsync(5 * MIN);
    descargarLibro.mockResolvedValue(descarga(set(2)));
    await vi.advanceTimersByTimeAsync(5 * MIN);
    expect(descargarLibro).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(5 * MIN);   // ésta sí se procesó (y trajo cambios: A5): la marca quedó vista
    expect(descargarLibro).toHaveBeenCalledTimes(3);
  });

  it('A5 (2026-10-11): una descarga SIN cambios no anota la marca a la primera (exportación atrasada): el ciclo siguiente vuelve a descargar y trae lo escrito', async () => {
    marcaDelLibro.mockResolvedValue(100);
    descargarLibro.mockResolvedValue(descarga(set(1)));   // la marca se movió, pero lo exportado aún es lo aplicado
    await vi.advanceTimersByTimeAsync(5 * MIN);
    expect(etiquetas.at(-1)).toMatch(/sin cambios/);
    descargarLibro.mockResolvedValue(descarga(set(2)));   // ya llegó lo escrito
    await vi.advanceTimersByTimeAsync(5 * MIN);           // la misma marca: como no se anotó, descarga otra vez
    expect(descargarLibro).toHaveBeenCalledTimes(2);
    expect(valor()).toBe(2);
    await vi.advanceTimersByTimeAsync(5 * MIN);           // ahora sí, anotada: no descarga
    expect(descargarLibro).toHaveBeenCalledTimes(2);
  });

  it('A32 (usuario: «A la 2.ª vez igual»): con la misma marca y nada nuevo, se descarga dos veces y no más', async () => {
    marcaDelLibro.mockResolvedValue(100);                 // p. ej. tras abrir la app: la primera carga no leyó la marca
    descargarLibro.mockResolvedValue(descarga(set(1)));   // lo exportado es lo que ya está en pantalla
    await vi.advanceTimersByTimeAsync(5 * MIN);
    await vi.advanceTimersByTimeAsync(5 * MIN);
    expect(descargarLibro).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(15 * MIN);          // antes, una descarga más cada 5 min, sin fin
    expect(descargarLibro).toHaveBeenCalledTimes(2);
    expect(etiquetas.at(-1)).toMatch(/sin cambios/);
    marcaDelLibro.mockResolvedValue(200);                 // una escritura de verdad
    descargarLibro.mockResolvedValue(descarga(set(3)));
    await vi.advanceTimersByTimeAsync(5 * MIN);
    expect(descargarLibro).toHaveBeenCalledTimes(3);
    expect(valor()).toBe(3);
  });

  it('A32: la marca se anota al APLICAR: si ⟳ descarta lo pendiente y su descarga falla, el ciclo siguiente vuelve a bajarlo (no dice «sin cambios» con la pantalla vieja)', async () => {
    marcaDelLibro.mockResolvedValue(100);
    const el = campo('text');   // un campo con el foco retiene lo nuevo
    descargarLibro.mockResolvedValue(descarga(set(2)));
    await vi.advanceTimersByTimeAsync(5 * MIN);
    expect(etiquetas.at(-1)).toMatch(/datos nuevos en espera/);
    connectSheets.mockResolvedValue(false);   // ⟳ descarta el pendiente y su descarga falla
    await refrescoManual();
    expect(valor()).toBe(1);
    el.blur();
    await vi.advanceTimersByTimeAsync(5 * MIN);
    expect(descargarLibro).toHaveBeenCalledTimes(2);
    expect(valor()).toBe(2);
  });

  it('si al saltar la descarga hay un pendiente, se conserva y la píldora lo sigue diciendo', async () => {
    marcaDelLibro.mockResolvedValue(100);
    const el = campo('text');   // un campo con el foco retiene lo nuevo
    descargarLibro.mockResolvedValue(descarga(set(2)));
    await vi.advanceTimersByTimeAsync(5 * MIN);
    expect(etiquetas.at(-1)).toMatch(/datos nuevos en espera/);
    await vi.advanceTimersByTimeAsync(5 * MIN);   // la misma marca: no descarga y el pendiente sigue
    expect(descargarLibro).toHaveBeenCalledTimes(1);
    expect(etiquetas.at(-1)).toMatch(/datos nuevos en espera/);
    el.blur();
    await vi.advanceTimersByTimeAsync(3 * 1000);
    expect(valor()).toBe(2);
  });

  it('⟳ descarga siempre, pero anota la marca leída ANTES: el ciclo siguiente, sin cambios, no baja nada (auditoría A2)', async () => {
    marcaDelLibro.mockResolvedValue(100);
    connectSheets.mockImplementation(async () => { aplicarDescarga(descarga(set(3))); return true; });
    await refrescoManual();
    expect(marcaDelLibro).toHaveBeenCalledTimes(1);
    expect(connectSheets).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(5 * MIN);
    expect(descargarLibro).not.toHaveBeenCalled();
    expect(etiquetas.at(-1)).toMatch(/sin cambios/);
  });

  it('si lo que bajó ⟳ NO se aplicó (set degradado), la marca no se anota: el ciclo siguiente descarga', async () => {
    marcaDelLibro.mockResolvedValue(100);
    connectSheets.mockResolvedValue(true);   // «conectado» sin aplicar nada (store.globalData no cambia)
    descargarLibro.mockResolvedValue(descarga(set(1)));
    await refrescoManual();
    await vi.advanceTimersByTimeAsync(5 * MIN);
    expect(descargarLibro).toHaveBeenCalledTimes(1);
  });

  it('⟳ espera la marca como mucho 4 s: si no llega, descarga igual y no la anota', async () => {
    marcaDelLibro.mockImplementationOnce(() => new Promise(() => {}));   // la consulta no contesta
    connectSheets.mockImplementation(async () => { aplicarDescarga(descarga(set(3))); return true; });
    const p = refrescoManual();
    await vi.advanceTimersByTimeAsync(3900);
    expect(connectSheets).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(await p).toBe(true);
    expect(connectSheets).toHaveBeenCalledTimes(1);
    marcaDelLibro.mockResolvedValue(100);
    descargarLibro.mockResolvedValue(descarga(set(3)));
    await vi.advanceTimersByTimeAsync(5 * MIN);   // sin marca anotada: descarga
    expect(descargarLibro).toHaveBeenCalledTimes(1);
  });

  it('la primera carga (asegurarLibro) no lee la marca', async () => {
    setLibroGuardado(null);
    store.connected = false;
    connectSheets.mockResolvedValue(true);
    await asegurarLibro();
    expect(connectSheets).toHaveBeenCalledTimes(1);
    expect(marcaDelLibro).not.toHaveBeenCalled();
  });
});
