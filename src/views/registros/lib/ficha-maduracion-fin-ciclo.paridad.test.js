/* ============================================================
   PARIDAD · Fin de Ciclo de Maduración (Fase 4B)

   La lógica vive DOS VECES: en `ficha-maduracion-fin-ciclo.schema.js` y como bloque inline
   en `engine.js`. Esta prueba extrae el bloque REAL del monolito, lo ejecuta aislado y
   exige el mismo payload y el mismo veredicto.

   ⚠ Se traen TRES bloques: el de Fin de Ciclo usa `madIngInt` (del de Ingreso) y
   `madDesNormLote` (del de Desoves). Inyectarlos desde los módulos habría sido más cómodo
   y habría tapado justo lo que esta prueba mide.
   ============================================================ */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createContext, Script } from 'node:vm';
import { sanitizeStr } from '../../../core/trovan.js';
import { MAD_TANQUES_POR_SALA } from './ficha-maduracion-ingreso.schema.js';
import {
  MAD_FIN_SHEET,
  MAD_FIN_HEADERS,
  MAD_FIN_COLUMNS,
  MAD_FIN_TIPOS,
  MAD_FIN_MOTIVOS,
  motivoTag,
  finRowId,
  buildFinRows,
  buildFinPayload,
  validarFinCiclo,
} from './ficha-maduracion-fin-ciclo.schema.js';

const ENGINE = new URL('../../../../public/registros/engine.js', import.meta.url);
const leer = (u) => readFileSync(u, 'utf8').split('\r\n').join('\n');

function bloque(src, desde, hasta) {
  const i = src.indexOf(desde);
  if (i < 0) throw new Error('Ancla de inicio no encontrada: ' + desde.slice(0, 40));
  const j = src.indexOf(hasta, i);
  if (j < 0) throw new Error('Ancla de fin no encontrada: ' + hasta.slice(0, 40));
  return src.slice(i, j + hasta.length);
}

function motorFin() {
  const src = leer(ENGINE);
  const fin = '  return { errores: errores, avisos: avisos };\n}';
  const ing = bloque(src, 'const MAD_ING_SHEET = "Maduración Ingreso";', fin);
  const des = bloque(src, 'const MAD_DESOVE_SHEET = "Maduración Lotes";', fin);
  const cie = bloque(src, 'const MAD_FIN_SHEET = "Maduración Fin de Ciclo";', fin);
  const ctx = {
    String, Number, Object, Array, JSON, Math, Date, parseInt, parseFloat, isFinite,
    sanitizeStr, MAD_TANQUES_POR_SALA,
  };
  ctx.globalThis = ctx;
  createContext(ctx);
  new Script(
    ing + '\n' + des + '\n' + cie
    + '\n;globalThis.__api = { buildMadFinPayload, madFinBuildRows, madFinValidar,'
    + ' madFinRowId, madFinMotivoTag, MAD_FIN_HEADERS, MAD_FIN_SHEET, MAD_FIN_COLUMNS,'
    + ' MAD_FIN_TIPOS, MAD_FIN_MOTIVOS };',
  ).runInContext(ctx);
  return ctx.__api;
}

const api = motorFin();

/* Cada modelo ejerce una rama distinta. Ya pasó tres veces en este módulo que un fixture
   incompleto dejaba una regla sin ejercer y la paridad daba verde sin significar nada. */
/* 2026-12-27 · lo obligatorio, para los modelos que han de pasar o fallar por OTRA cosa. */
const DOSIS = { metabisulfito: 5, pesoPromMachos: 45, pesoPromHembras: 55 };
const MODELOS = {
  'sin metabisulfito ni pesos (cuatro errores)': { fecha: '2026-09-08', cierres: [{ lote: 'AB', tipo: 'Parcial', motivo: 'Pedido', machos: 4, hembras: 6 }] },
  'sólo hembras, sin el peso de machos (vale)': { fecha: '2026-09-08', pesoTotal: 0.3, cierres: [{ lote: 'AB', tipo: 'Parcial', motivo: 'Pedido', metabisulfito: 2, hembras: 6, pesoPromHembras: 55 }] },
  'metabisulfito y pesos en cero o ilegibles': { fecha: '2026-09-08', cierres: [{ lote: 'AB', tipo: 'Parcial', motivo: 'Pedido', metabisulfito: 0, machos: 4, hembras: 6, pesoPromMachos: '0', pesoPromHembras: 'x' }] },
  /* ⚠ La dosis lleva DECIMALES a propósito. Con un entero, una implementación que redondeara
     daría el mismo resultado y la paridad estaría verde sin significar nada: la divergencia
     «el monolito redondea la dosis» SE LE ESCAPABA hasta que este fixture cambió. Lo cazó el
     banco, no la lectura. */
  /* A16 · lo que `int` perdía o recortaba sin aviso: las dos copias lo rechazan con la misma frase. */
  'cifras malas': {
    fecha: '2026-09-08',
    cierres: [{ lote: 'AB', tipo: 'Parcial', motivo: 'Pedido', machos: '-3', hembras: '2.5', rojos: '1.5' }],
  },
  'un pedido parcial': {
    fecha: '2026-09-08',
    cierres: [{ lote: 'AB', tipo: 'Parcial', motivo: 'Pedido', metabisulfito: 12.75, fechaMetabisulfito: '2026-09-10', machos: 40, hembras: 60, observaciones: 'camión 2' }],
  },
  /* Pendiente 26 (2026-11-09) · la identidad del formulario entra en el ID de cada fila, en las DOS copias. */
  'con la identidad del formulario': {
    fecha: '2026-09-08',
    envio: 'mh3k2x9ab',
    cierres: [{ lote: 'AB', tipo: 'Parcial', motivo: 'Pedido', machos: 4, hembras: 6 }],
  },
  'un cierre TOTAL, que anota la diferencia': {
    fecha: '2026-09-08',
    cierres: [{ lote: 'AB', tipo: 'Total', motivo: 'Fin de vida útil', machos: 100, hembras: 80 }],
  },
  'mismo lote, dos motivos el mismo día': { pesoTotal: 5,
    fecha: '2026-09-08',
    cierres: [
      { lote: 'AB', tipo: 'Parcial', motivo: 'Pedido', ...DOSIS, machos: 10, hembras: 10 },
      { lote: 'AB', tipo: 'Parcial', motivo: 'Descarte parcial', ...DOSIS, machos: 5, hembras: 5 },
    ],
  },
  'duplicado: mismo lote y motivo dos veces': {
    fecha: '2026-09-08',
    cierres: [
      { lote: 'AB', tipo: 'Parcial', motivo: 'Pedido', machos: 10, hembras: 0 },
      { lote: 'ab', tipo: 'Parcial', motivo: 'Pedido', machos: 7, hembras: 0 },
    ],
  },
  'parcial sin animales (error) y total sin animales (aviso)': {
    fecha: '2026-09-08',
    cierres: [
      { lote: 'AB', tipo: 'Parcial', motivo: 'Pedido', machos: 0, hembras: 0 },
      { lote: 'BC', tipo: 'Total', motivo: 'Descarte sanitario', machos: 0, hembras: 0 },
    ],
  },
  'sin llave completa y tipo desconocido': {
    fecha: '2026-09-08',
    cierres: [
      { lote: 'AB', tipo: 'Definitivo', motivo: 'Otro', machos: 3, hembras: 3 },
      { lote: 'BC', tipo: 'Total', motivo: '', machos: 5, hembras: 5 },
      { lote: '', tipo: 'Total', motivo: 'Pedido', machos: 5, hembras: 5 },
    ],
  },
  /* ⚠ Era «un pedido SIN destino». El usuario retiró esa columna el 2026-09-08 —ningún
     reproductor vuelve a camaronera— y el aviso que este fixture ejercía se fue con ella.
     Se sustituye por el que ocupó su sitio: media pareja de metabisulfito.
     2026-09-16 (PE1.6): la dosis sin fecha ya no avisa, toma la del registro; el aviso lo ejerce ahora una fecha
     DISTINTA de la del registro sin dosis, y la de salida (la del registro) sin dosis no debe avisar ni escribirse. */
  'metabisulfito con dosis y SIN fecha (toma la del registro)': {
    fecha: '2026-09-08',
    cierres: [{ lote: 'AB', tipo: 'Parcial', motivo: 'Pedido', metabisulfito: 8, fechaMetabisulfito: '', machos: 12, hembras: 12 }],
  },
  'fecha de aplicación DISTINTA y sin dosis (error)': {
    fecha: '2026-09-08',
    cierres: [{ lote: 'AB', tipo: 'Parcial', motivo: 'Pedido', metabisulfito: '', fechaMetabisulfito: '2026-09-10', machos: 12, hembras: 12 }],
  },
  'la fecha de salida (la del registro) sin dosis': {
    fecha: '2026-09-08',
    cierres: [{ lote: 'AB', tipo: 'Parcial', motivo: 'Pedido', metabisulfito: '', fechaMetabisulfito: '2026-09-08', machos: 12, hembras: 12 }],
  },
  'sin cierres': { fecha: '2026-09-08', cierres: [] },
  'fecha inválida': { fecha: '8-9-2026', cierres: [{ lote: 'AB', tipo: 'Total', motivo: 'Pedido', machos: 1, hembras: 1 }] },
  /* D14 (2026-09-14) le dio sala al Parcial; el 2026-10-09 (usuario) se QUITÓ. Este modelo es el de un borrador de
     antes: trae salas, y los dos tienen que ignorarlas igual (ni en la fila, ni en el ID, ni en la validación). */
  'modelo con salas (de antes del 2026-10-09): se ignoran': { pesoTotal: 5,
    fecha: '2026-09-08',
    cierres: [
      { lote: 'AB', tipo: 'Parcial', motivo: 'Pedido', sala: 'Sala 1', ...DOSIS, machos: 10, hembras: 0 },
      { lote: 'AB', tipo: 'Parcial', motivo: 'Pedido', sala: 'Sala 2', ...DOSIS, machos: 4, hembras: 0 },
      { lote: 'ab', tipo: 'Parcial', motivo: 'Pedido', sala: 'Sala 2', ...DOSIS, machos: 1, hembras: 0 },
      { lote: 'AB', tipo: 'Parcial', motivo: 'Pedido', ...DOSIS, machos: 2, hembras: 0 },
      { lote: 'BC', tipo: 'Total', motivo: 'Fin de vida útil', sala: 'Sala 3', ...DOSIS, machos: 5, hembras: 5 },
      { lote: 'CD', tipo: 'Parcial', motivo: 'Otro', sala: 'Sala 9', ...DOSIS, machos: 1, hembras: 1 },
    ],
  },
  'rojos y pesos por lote, peso total: decimales, inválido, sexo que no sale y rojos de más': {
    fecha: '2026-09-08',
    pesoTotal: '12.75', registro: ' R-MFJ3K2QX7A ',
    cierres: [
      { lote: 'AB', tipo: 'Parcial', motivo: 'Pedido', machos: 10, hembras: 0, rojos: 11, pesoPromMachos: '45.25', pesoPromHembras: 'sesenta' },
      { lote: 'BC', tipo: 'Parcial', motivo: 'Pedido', machos: 3, hembras: 0, rojos: '2', pesoPromHembras: 50 },
    ],
  },
  'sin peso total, con animales (error)': { fecha: '2026-09-08', cierres: [{ lote: 'AB', tipo: 'Parcial', motivo: 'Pedido', metabisulfito: 5, machos: 4, pesoPromMachos: 45 }] },
  'peso total en cero, con animales (error)': { fecha: '2026-09-08', pesoTotal: '0', cierres: [{ lote: 'AB', tipo: 'Parcial', motivo: 'Pedido', metabisulfito: 5, hembras: 4, pesoPromHembras: 45 }] },
  'peso total inválido': { fecha: '2026-09-08', pesoTotal: 'x', cierres: [{ lote: 'AB', tipo: 'Total', motivo: 'Pedido' }] },
};

describe('Fin de Ciclo · el monolito y el módulo declaran lo mismo', () => {
  it('la misma hoja', () => {
    expect(api.MAD_FIN_SHEET).toBe(MAD_FIN_SHEET);
  });

  it('las mismas cabeceras y el ID el ÚLTIMO', () => {
    expect(api.MAD_FIN_HEADERS).toEqual(MAD_FIN_HEADERS);
    expect(api.MAD_FIN_HEADERS[api.MAD_FIN_HEADERS.length - 1]).toBe('ID');
  });

  it('las mismas claves de columna, en el mismo orden', () => {
    expect(api.MAD_FIN_COLUMNS.map((c) => c.k)).toEqual(MAD_FIN_COLUMNS.map((c) => c.k));
  });

  it('los mismos tipos y motivos', () => {
    expect(api.MAD_FIN_TIPOS).toEqual(MAD_FIN_TIPOS);
    expect(api.MAD_FIN_MOTIVOS).toEqual(MAD_FIN_MOTIVOS);
  });
});

describe('Fin de Ciclo · el mismo payload, celda a celda', () => {
  for (const [nombre, model] of Object.entries(MODELOS)) {
    it('coincide con «' + nombre + '»', () => {
      expect(api.buildMadFinPayload(model)).toEqual(buildFinPayload(model));
    });
  }

  it('y los fixtures escriben filas DE VERDAD', () => {
    expect(buildFinRows(MODELOS['mismo lote, dos motivos el mismo día'])).toHaveLength(2);
    expect(buildFinRows(MODELOS['sin llave completa y tipo desconocido'])).toHaveLength(1);
    // Pendiente 26: el ID lleva la identidad del formulario detrás de la llave de siempre.
    const iId = MAD_FIN_HEADERS.indexOf('ID');
    expect(buildFinRows(MODELOS['con la identidad del formulario'])[0][iId]).toBe('2026-09-08-AB-PEDIDO-mh3k2x9ab');
  });
});

describe('Fin de Ciclo · la misma llave', () => {
  it('mismo ID, y el motivo lo distingue', () => {
    /* 2026-11-09 (pendiente 26) · el 4.º argumento es ahora la identidad del formulario. Aquí iba «Sala 2», de cuando la
       llave llevaba sala (hasta el 2026-10-09): ningún código la pasa ya (medido con grep). */
    const casos = [
      ['2026-09-08', 'AB', 'Pedido'],
      ['2026-09-08', ' ab ', 'Descarte parcial'],
      ['2026-12-31', 'BM', 'Fin de vida útil'],
      ['2026-09-08', 'AB', 'Pedido', 'mh3k2x9ab'],
      ['2026-09-08', 'AB', 'Pedido', ''],
    ];
    for (const c of casos) expect(api.madFinRowId(...c)).toBe(finRowId(...c));
    for (const m of MAD_FIN_MOTIVOS) expect(api.madFinMotivoTag(m)).toBe(motivoTag(m));
  });
});

describe('Fin de Ciclo · el mismo veredicto', () => {
  for (const [nombre, model] of Object.entries(MODELOS)) {
    it('mismo veredicto con «' + nombre + '»', () => {
      expect(api.madFinValidar(model)).toEqual(validarFinCiclo(model));
    });
  }

  it('y los fixtures producen errores y avisos DE VERDAD', () => {
    expect(validarFinCiclo(MODELOS['duplicado: mismo lote y motivo dos veces']).errores.length).toBeGreaterThan(0);
    expect(validarFinCiclo(MODELOS['parcial sin animales (error) y total sin animales (aviso)']).errores.length).toBeGreaterThan(0);
    expect(validarFinCiclo(MODELOS['parcial sin animales (error) y total sin animales (aviso)']).avisos.length).toBeGreaterThan(0);
    expect(validarFinCiclo(MODELOS['fecha de aplicación DISTINTA y sin dosis (error)']).errores.length).toBeGreaterThan(0);
    expect(validarFinCiclo(MODELOS['sin metabisulfito ni pesos (cuatro errores)']).errores).toHaveLength(4);
    expect(validarFinCiclo(MODELOS['metabisulfito y pesos en cero o ilegibles']).errores).toHaveLength(4);
    expect(validarFinCiclo(MODELOS['sólo hembras, sin el peso de machos (vale)'])).toEqual({ errores: [], avisos: [] });
    // PE1.6 · y los dos casos de la fecha por defecto dan lo que tienen que dar, o la paridad compararía dos vacíos.
    const fechaApl = (nombre) => buildFinRows(MODELOS[nombre])[0][MAD_FIN_HEADERS.indexOf('Fecha aplicación')];
    expect(fechaApl('metabisulfito con dosis y SIN fecha (toma la del registro)')).toBe('2026-09-08');
    expect(fechaApl('la fecha de salida (la del registro) sin dosis')).toBe('');
    expect(validarFinCiclo(MODELOS['la fecha de salida (la del registro) sin dosis']).avisos).toEqual([]);
    expect(validarFinCiclo(MODELOS['sin llave completa y tipo desconocido']).avisos.length).toBeGreaterThan(0);
    // Y el caso que SÍ tiene que pasar: dos motivos distintos el mismo día conviven.
    expect(validarFinCiclo(MODELOS['mismo lote, dos motivos el mismo día']).errores).toEqual([]);
    // 2026-10-09 · las salas de un modelo viejo no cuentan: AB·Pedido sale CUATRO veces (tres duplicados), sin el error
    // del Total con sala ni el aviso de la sala desconocida, y ningún ID lleva sala.
    const conSalas = validarFinCiclo(MODELOS['modelo con salas (de antes del 2026-10-09): se ignoran']);
    expect(conSalas.errores).toHaveLength(3);
    expect(conSalas.errores.every((e) => /se cierra dos veces por «Pedido» en esta fecha/.test(e))).toBe(true);
    expect(conSalas.avisos.filter((a) => !/ese cierre no saca hembras/.test(a))).toEqual([]);
    expect(buildFinRows(MODELOS['modelo con salas (de antes del 2026-10-09): se ignoran']).map((f) => f[f.length - 1]))
      .toEqual(['2026-09-08-AB-PEDIDO', '2026-09-08-AB-PEDIDO', '2026-09-08-AB-PEDIDO', '2026-09-08-AB-PEDIDO', '2026-09-08-BC-FINDEVIDAÚTIL', '2026-09-08-CD-OTRO']);
    expect(validarFinCiclo(MODELOS['rojos y pesos por lote, peso total: decimales, inválido, sexo que no sale y rojos de más']).avisos).toHaveLength(3);
    expect(validarFinCiclo(MODELOS['peso total inválido']).avisos).toContain('El peso total no es una cifra válida y no se guardará.');
  });
});

describe('Fin de Ciclo · la ficha tiene DÓNDE pintarse', () => {
  const shell = leer(new URL('../shell.html', import.meta.url));
  const src = leer(ENGINE);

  it('el shell declara su panel y el motor lo busca por el mismo id', () => {
    expect(shell).toContain('id="fp-fin"');
    expect(src).toContain('document.getElementById("fp-fin")');
    expect(src).toContain('if(t==="fin") renderMadFinCiclo();');
    expect(src).toContain('fin:      ["🏁","Fin de Ciclo"]');
  });

  it('cada pestaña de Maduración sigue teniendo su panel', () => {
    /* El defecto A1 de la Fase 1: `buildTabs` crea el BOTÓN, no el contenedor. Sin el div,
       la pestaña aparece y el render sale por su primera línea sin pintar nada. */
    const m = src.match(/const MAD_TABS\s+= \[([^\]]*)\];/);
    const tabs = m[1].split(',').map((s) => s.trim().replace(/^"|"$/g, ''));
    expect(tabs.filter((t) => !shell.includes('id="fp-' + t + '"'))).toEqual([]);
  });

  it('no se re-pinta si ya está montado, y avisa de qué hace un cierre Total', () => {
    expect(src).toContain('if(fp.querySelector("#mf-cards")) return;');
    expect(src).toContain('function madFinTipoChange(');
    // La diferencia entre Total y Parcial no es evidente leyendo dos palabras: se dice.
    expect(src).toContain('se anotará como <b>diferencia</b>');
  });

  it('un envío ENCOLADO deja rastro, como en las otras tres fichas', () => {
    expect(src).toContain('function madFinLogAnota(');
    expect(src).toContain('madFinLogAnota(model.fecha, payload.rows.length, "cola", _envio)');
  });

  it('🔴 el DESTINO sale de DESTINO_OPTS, no de una copia', () => {
    // Las camaroneras ya viven en un sitio; una segunda lista se desincroniza.
    expect(src).toContain('madIngCamaroneraOpts("")+\'</select></label>\'');
  });
});
