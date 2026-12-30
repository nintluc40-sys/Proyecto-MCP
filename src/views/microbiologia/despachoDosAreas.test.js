// @vitest-environment happy-dom
/* Punto 9 (2026-12-30, usuario: «Dos juegos en el tablero») · la ficha de captura guarda los umbrales de «Maduración · Despacho» en dos áreas
   (Agua y Organismo), y el tablero sólo conocía una con otro nombre, en la MISMA clave: aviso falso de «modificados» y ajustes que no
   cruzaban. Se compara con la tabla del motor de verdad. Cifras de los umbrales de base y ajustes INVENTADOS. */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const CLAVE = 'larv4_mic_factors', SELLO = 'larv4_mic_factors_ver';
const src = readFileSync('public/registros/engine.js', 'utf8');
const ini = src.indexOf('const MIC_DR_BASE'), BASE = new Function(src.slice(ini, src.indexOf('\n};', ini) + 3) + ';return MIC_DR_BASE')();
const copia = (o) => JSON.parse(JSON.stringify(o));
const guardar = (o) => localStorage.setItem(CLAVE, JSON.stringify(o));
const guardado = () => JSON.parse(localStorage.getItem(CLAVE));
const muestra = (tipo, ufc) => ({ _SheetOrigin: 'Microbiología', Departamento: 'Maduración', Formato: 'Maduración · Despacho', 'Tipo de muestra': tipo, 'V.Totales UFC': String(ufc) });
const AGUA = 'Agua del nauplio 2 antes de desinfección', ORG = 'Huevo antes desinfección';
let D;
beforeEach(async () => { localStorage.clear(); vi.resetModules(); D = await import('./data.js'); });
const nivel = (tipo, ufc) => D.meltRow(muestra(tipo, ufc)).find((r) => r.key === 'totales').nivel;

describe('punto 9 · Maduración · Despacho, dos juegos de umbrales', () => {
  it('🔴 guardar los factores en Registros sin cambiar nada no es «modificado»', () => {
    guardar(copia(BASE));
    expect(D.umbralesModificados()).toEqual([]);
  });

  it('🔴 un umbral cambiado en Registros se aplica en el tablero, y sólo a su clase de muestra', () => {
    expect([nivel(AGUA, 600), nivel(ORG, 600)], 'de base, iguales').toEqual(['Moderado', 'Moderado']);
    const F = copia(BASE); F['mad-despacho-agua'].vtot.e = 550; guardar(F);
    expect([nivel(AGUA, 600), nivel(ORG, 600)]).toEqual(['Elevado', 'Moderado']);
    expect(D.umbralesModificados()).toEqual([{ area: 'mad-despacho-agua', param: 'vtot', campo: 'e', base: 1000, actual: 550 }]);
  });

  it('🔴 las áreas de Despacho que edita el tablero son las de la ficha, con la misma base', () => {
    const areas = D.MIC_AREAS.map((a) => a.key).filter((k) => k.startsWith('mad-despacho'));
    expect(areas).toEqual(Object.keys(BASE).filter((k) => k.startsWith('mad-despacho')));
    const thr = D.loadMicThresholds();
    areas.forEach((a) => Object.keys(BASE[a]).forEach((pk) => { const { l, m, e } = BASE[a][pk]; expect(thr[a][pk], a + ' ' + pk).toEqual({ l, m, e }); }));
  });

  it('🔴 lo ajustado en el tablero con el nombre viejo pasa a las dos; lo ya ajustado en Registros manda y el Factor no se toca', () => {
    const F = copia(BASE); F['mad-despacho-animal'].vtot.e = 700; F['mad-despacho-agua'].vtot.f = 25;
    F['mad-despacho'] = { vtot: { l: 100, m: 300, e: 900 } };
    guardar(F);
    localStorage.setItem(SELLO, JSON.stringify(['2026-07-20-algas']));
    const thr = D.loadMicThresholds();
    expect(thr['mad-despacho-agua'].vtot).toEqual({ f: 25, l: 100, m: 300, e: 900 });
    expect(thr['mad-despacho-animal'].vtot).toEqual({ f: 100, l: 100, m: 300, e: 700 });
    expect(guardado()['mad-despacho'], 'el nombre viejo desaparece').toBeUndefined();
    expect(JSON.parse(localStorage.getItem(SELLO))).toContain('2026-12-30-mad-despacho-dos');
  });

  it('sin nada en Registros, el ajuste viejo pasa igual, y sólo lo que difiere de la base', () => {
    guardar({ 'mad-despacho': { vtot: { l: 100, m: 300, e: 1000 } }, 'mad-agua': { vtot: { l: 7 } } });
    D.loadMicThresholds();
    expect(guardado()).toEqual({ 'mad-agua': { vtot: { l: 7 } }, 'mad-despacho-agua': { vtot: { m: 300 } }, 'mad-despacho-animal': { vtot: { m: 300 } } });
  });
});
