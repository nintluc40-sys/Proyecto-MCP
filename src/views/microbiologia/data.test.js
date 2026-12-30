import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  isMicroRow, normNivel, classifyFormato, normTipoMuestra, luminPresence,
  intStr, meltRow, rowContext, pathogenRecords, PATHOGENS, NIVEL_RANK, isAlerta,
  AGGREGATE_KEYS, areaForFormat, deptoOfFormato, FORMATO_LABEL,
  loadMicThresholds, MIC_FACTORS_KEY, unidadUFC, MIC_FORMATS, PATHOGEN_AGAR,
} from './data.js';

// Fila representativa (cabeceras reales de la hoja "Microbiología").
const baseRow = {
  _SheetOrigin: 'Microbiología',
  'Fecha muestreo': '46181', 'Corrida': '578.0', 'Departamento': 'Larvicultura',
  'Formato': 'Larvicultura · Muestra', 'Tipo de muestra': 'Agua', 'Módulo/Sala': '9.0',
  'Estadío': 'Z2', 'TQ/N°': '8.0', 'Responsable': 'Ana',
  // UFC coherentes con el área larv-agua (la vista recalcula el Nivel desde el UFC):
  // amarillas 50<1000→Mínimo · verdes 100≤150<200→Leve · totales 5000≤6000<10000→Moderado.
  'C. Amarillas (crudo)': '5', 'C. Amarillas UFC': '50',
  'C. Verdes (crudo)': '15', 'C. Verdes UFC': '150',
  'C. Totales (crudo)': '600', 'C. Totales UFC': '6000',
  'Enterobact. (crudo)': '2', 'Enterobact. UFC': '20',
  'V.Luminiscentes': 'Ausencia',
};

describe('AGGREGATE_KEYS', () => {
  it('marca los conteos agregados (C./Bact. Totales), no patógenos específicos', () => {
    expect(AGGREGATE_KEYS.has('totales')).toBe(true);
    expect(AGGREGATE_KEYS.has('bactTot')).toBe(true);
    // un patógeno específico NO es agregado
    expect(AGGREGATE_KEYS.has('para')).toBe(false);
    expect(AGGREGATE_KEYS.has('algino')).toBe(false);
  });
});

describe('isMicroRow', () => {
  it('reconoce la hoja Microbiología (con/sin tilde)', () => {
    expect(isMicroRow(baseRow)).toBe(true);
    expect(isMicroRow({ _SheetOrigin: 'Microbiologia' })).toBe(true);
  });
  it('rechaza otras hojas', () => {
    expect(isMicroRow({ _SheetOrigin: 'Lab_Algas' })).toBe(false);
    expect(isMicroRow(null)).toBe(false);
  });
});

describe('normNivel', () => {
  it('mapea a las 4 etiquetas canónicas, tolerante a tildes/caso', () => {
    expect(normNivel('Mínimo')).toBe('Mínimo');
    expect(normNivel('minimo')).toBe('Mínimo');
    expect(normNivel('LEVE')).toBe('Leve');
    expect(normNivel('Moderado')).toBe('Moderado');
    expect(normNivel('elevado')).toBe('Elevado');
  });
  it('devuelve "" si vacío o desconocido', () => {
    expect(normNivel('')).toBe('');
    expect(normNivel('raro')).toBe('');
  });
});

describe('NIVEL_RANK / isAlerta', () => {
  it('ordena de menor a mayor severidad', () => {
    expect(NIVEL_RANK['Mínimo']).toBeLessThan(NIVEL_RANK['Elevado']);
  });
  it('alerta solo en Moderado/Elevado', () => {
    expect(isAlerta('Mínimo')).toBe(false);
    expect(isAlerta('Leve')).toBe(false);
    expect(isAlerta('Moderado')).toBe(true);
    expect(isAlerta('Elevado')).toBe(true);
  });
});

describe('classifyFormato', () => {
  it('reconoce las etiquetas reales de los 16 formatos', () => {
    expect(classifyFormato('Larvicultura · Muestra')).toBe('larv-muestra');
    expect(classifyFormato('Larvicultura · Reservorios')).toBe('reservorios');
    expect(classifyFormato('Larvicultura · Placa ambiental')).toBe('placa-amb');
    expect(classifyFormato('Maduración · Principal')).toBe('mad-principal');
    expect(classifyFormato('Maduración · Agua de Mar')).toBe('agua-mar');
    expect(classifyFormato('Hisopados (despacho)')).toBe('hisopados-despacho');
    expect(classifyFormato('Algas Mensual')).toBe('algas-mensual');
  });
  it('departamento Algas: nombres nuevos y LEGADO, sin chocar con los Hisopados de planta', () => {
    // Nombres nuevos (los que escribe la app de captura a partir de ahora).
    expect(classifyFormato('Algas Hisopado')).toBe('algas');
    expect(classifyFormato('Algas Mensual')).toBe('algas-mensual');
    expect(classifyFormato('Algas Fundas y Masivos')).toBe('algas-r');
    // Nombres ANTIGUOS ya escritos en el Sheet: el histórico no se puede perder.
    expect(classifyFormato('Algas')).toBe('algas');
    expect(classifyFormato('Algas R')).toBe('algas-r');
    // "Algas Hisopado" NO debe caer en los hisopados de planta.
    expect(classifyFormato('Hisopados')).toBe('hisopados');
    expect(classifyFormato('Hisopados (despacho)')).toBe('hisopados-despacho');
  });
  /* A30 (2026-11-06, usuario: «×10 y ×5, como la ficha») · Mensual tiene su área propia, la de la ficha; los otros dos siguen en 'algas'. */
  it('Hisopado y Fundas y Masivos comparten el área "algas"; Mensual tiene la suya; los 3 viven en el departamento Algas', () => {
    ['algas', 'algas-mensual', 'algas-r'].forEach((k) => {
      expect(areaForFormat(k)).toBe(k === 'algas-mensual' ? 'algas-mensual' : 'algas');
      expect(deptoOfFormato(k)).toBe('Algas');
    });
    expect(FORMATO_LABEL.algas).toBe('Algas Hisopado');
    expect(FORMATO_LABEL['algas-r']).toBe('Algas Fundas y Masivos');
  });
  it('formatos nuevos: Agua Limpia y Mar + Maduración Despacho (sin chocar con Hisopados despacho)', () => {
    expect(classifyFormato('Agua Limpia y Mar')).toBe('agua-limpia-mar');
    expect(classifyFormato('Maduración · Despacho')).toBe('mad-desinf');
    // "Despacho" a secas (Hisopados) NO debe caer en mad-desinf.
    expect(classifyFormato('Hisopados (despacho)')).toBe('hisopados-despacho');
    // Datos antiguos con el nombre legado siguen mapeando a mad-desinf.
    expect(classifyFormato('Maduración · Desinfección')).toBe('mad-desinf');
  });
  it('Maduración · Agua (Bacteriología) → mad-agua, con ÁREA PROPIA, sin chocar con Agua de Mar/Limpia', () => {
    expect(classifyFormato('Maduración · Agua')).toBe('mad-agua');
    expect(classifyFormato('Maduracion Agua')).toBe('mad-agua');       // variante sin "·"/acento
    expect(classifyFormato('Maduración · Agua de Mar')).toBe('agua-mar');   // NO debe caer en mad-agua
    expect(classifyFormato('Agua Limpia y Mar')).toBe('agua-limpia-mar');   // NO debe caer en mad-agua
    // Antes apuntaba a 'larv-agua' (mismos números, otra área). Ya no: el editor ⚙️ Rangos
    // no podía ajustar Maduración · Agua sin arrastrar a Larvicultura · Muestra, y el área
    // que sí se llamaba 'mad-agua' gobernaba en realidad Maduración · DESPACHO.
    expect(areaForFormat('mad-agua', '')).toBe('mad-agua');
    expect(areaForFormat('mad-desinf', 'Agua del nauplio 2 antes de desinfección')).toBe('mad-despacho-agua');
    expect(areaForFormat('mad-desinf', 'Huevo antes desinfección')).toBe('mad-despacho-animal');
  });
  it('"" si vacío o no reconocido', () => {
    expect(classifyFormato('')).toBe('');
    expect(classifyFormato('Algo raro')).toBe('');
  });
});

/* H-011 (2026-10-04, usuario) · la unidad de los UFC por tipo de muestra: agua mL · animal g · superficie placa. */
describe('unidadUFC (H-011)', () => {
  it('agua por mL, animal por gramo y superficie por placa', () => {
    expect(unidadUFC('reservorios', '')).toBe('UFC/mL');
    expect(unidadUFC('ras', '')).toBe('UFC/mL');
    expect(unidadUFC('algas-mensual', '')).toBe('UFC/mL');
    expect(unidadUFC('artemia', '')).toBe('UFC/g');
    expect(unidadUFC('mad-principal', '')).toBe('UFC/g');
    expect(unidadUFC('placa-amb', '')).toBe('UFC/placa');
    expect(unidadUFC('hisopados', '')).toBe('UFC/placa');
    expect(unidadUFC('algas', '')).toBe('UFC/placa');            // «Algas Hisopado»
  });
  it('Larvicultura · Muestra y · Despacho siguen a su ÁREA: Agua → mL; lo demás se semaforiza como animal → g', () => {
    expect(unidadUFC('larv-muestra', 'Agua')).toBe('UFC/mL');
    expect(unidadUFC('larv-muestra', 'animal')).toBe('UFC/g');   // se normaliza el tipo
    expect(unidadUFC('larv-despacho', '')).toBe('UFC/g');        // sin tipo, su área es la de animal
  });
  it('Muestras externas y el Despacho de Maduración, según su Tipo; sin él, «UFC» a secas', () => {
    expect(unidadUFC('externas', 'Agua')).toBe('UFC/mL');
    expect(unidadUFC('mad-desinf', 'Animal')).toBe('UFC/g');
    expect(unidadUFC('externas', '')).toBe('UFC');
    expect(unidadUFC('mad-desinf', '')).toBe('UFC');
  });
  it('TODO formato conocido tiene unidad con su tipo (uno nuevo obliga a decidirla); sólo EM y lo desconocido no', () => {
    const sin = Object.keys(MIC_FORMATS).filter((k) => ['Agua', 'Animal'].some((t) => unidadUFC(k, t) === 'UFC'));
    expect(sin).toEqual(['larv-em']);
    expect(unidadUFC('otros', 'Agua')).toBe('UFC');
  });
});

describe('areaForFormat', () => {
  it('mapea formato→área como las fichas (rkeyFn)', () => {
    expect(areaForFormat('larv-muestra', 'Agua')).toBe('larv-agua');
    expect(areaForFormat('larv-muestra', 'Animal')).toBe('larv-animal');
    expect(areaForFormat('mad-principal', '')).toBe('mad-reprod');
    expect(areaForFormat('ras', '')).toBe('ras-agua');
    // Los 3 formatos del departamento Algas comparten área (antes el swab iba a 'ambiental').
    expect(areaForFormat('algas', '')).toBe('algas');
    expect(areaForFormat('algas-mensual', '')).toBe('algas-mensual');   // A30 · su área propia
    expect(areaForFormat('algas-r', '')).toBe('algas');
    expect(areaForFormat('hisopados', '')).toBe('ambiental');  // los de planta siguen en ambiental
    // El hisopado de Maduración tiene área PROPIA: sus umbrales son ~10× los de 'ambiental'.
    expect(areaForFormat('mad-hisopado', '')).toBe('mad-hisopado');
    expect(areaForFormat('', '')).toBe('larv-animal');        // desconocido → defecto
  });
});

describe('normTipoMuestra', () => {
  it('canoniza Agua/Animal', () => {
    expect(normTipoMuestra('agua')).toBe('Agua');
    expect(normTipoMuestra('Animal')).toBe('Animal');
    expect(normTipoMuestra('')).toBe('');
  });
});

describe('luminPresence', () => {
  it('detecta presencia/ausencia/sin dato', () => {
    expect(luminPresence({ 'V.Luminiscentes': 'Presencia' })).toBe(true);
    expect(luminPresence({ 'V.Luminiscentes': 'Ausencia' })).toBe(false);
    expect(luminPresence({ 'V.Luminiscentes': '' })).toBe(null);
  });
  // H-016 (2026-10-03): antes bastaba con EMPEZAR por p / si / a / no.
  it('sólo cuenta presencia o ausencia EXPLÍCITAS: «Pendiente», «sin dato» o «no aplica» son sin dato', () => {
    for (const v of ['Pendiente', 'sin dato', 'no aplica', 'agua', 'pos']) {
      expect(luminPresence({ 'V.Luminiscentes': v }), v).toBe(null);
    }
    for (const v of ['presencia', 'PRESENTE', 'Positivo', 'P', 'Sí', '1', 'x', '+']) {
      expect(luminPresence({ 'V.Luminiscentes': v }), v).toBe(true);
    }
    for (const v of ['ausencia', 'Negativo', 'A', 'No', '0', '-']) {
      expect(luminPresence({ 'V.Luminiscentes': v }), v).toBe(false);
    }
  });
});

describe('intStr', () => {
  it('limpia el ".0" de enteros del XLSX y conserva texto', () => {
    expect(intStr('578.0')).toBe('578');
    expect(intStr('9.0')).toBe('9');
    expect(intStr('Z2')).toBe('Z2');
    expect(intStr('N5 (MB)')).toBe('N5 (MB)');
    expect(intStr('')).toBe('');
  });
});

describe('meltRow', () => {
  it('produce un registro por patógeno con dato y preserva el UFC de la hoja', () => {
    const recs = meltRow(baseRow);
    const keys = recs.map((r) => r.key);
    expect(keys).toContain('amarillos');
    expect(keys).toContain('totales');
    expect(keys).toContain('entero');
    const tot = recs.find((r) => r.key === 'totales');
    expect(tot.crudo).toBe(600);
    expect(tot.ufc).toBe(6000);
  });
  it('RECALCULA el nivel desde el UFC con los umbrales del área (larv-agua)', () => {
    const by = Object.fromEntries(meltRow(baseRow).map((r) => [r.key, r]));
    expect(by.amarillos.nivel).toBe('Mínimo');  // 50 < 1000
    expect(by.verdes.nivel).toBe('Leve');       // 100 ≤ 150 < 200
    expect(by.totales.nivel).toBe('Moderado');  // 5000 ≤ 6000 < 10000
  });
  it('respaldo: sin UFC usa el Nivel escrito en la hoja', () => {
    const row = {
      _SheetOrigin: 'Microbiología', Formato: 'Larvicultura · Muestra', 'Tipo de muestra': 'Agua',
      'C. Amarillas (crudo)': '3', 'C. Amarillas Nivel': 'Elevado',
    };
    const am = meltRow(row).find((r) => r.key === 'amarillos');
    expect(am.ufc).toBe(null);
    expect(am.nivel).toBe('Elevado');
  });
  it('los patógenos sin medir se omiten', () => {
    const keys = meltRow(baseRow).map((r) => r.key);
    expect(keys).not.toContain('hongos'); // no presente en baseRow
  });
  it('los patógenos noNivel no traen nivel', () => {
    const ent = meltRow(baseRow).find((r) => r.key === 'entero');
    expect(ent.nivel).toBe('');
    expect(ent.ufc).toBe(20);
  });
});

describe('rowContext', () => {
  it('extrae y limpia el contexto', () => {
    const c = rowContext(baseRow);
    expect(c.corrida).toBe('578');
    expect(c.modulo).toBe('9');
    expect(c.tipoMuestra).toBe('Agua');
    expect(c.estadio).toBe('Z2');
    expect(c.ubicacion).toBe('T8');
    expect(c.formatoKey).toBe('larv-muestra');
    expect(c.lumin).toBe(false);
  });
  it('ubicación usa Reservorio cuando existe', () => {
    const c = rowContext({ ...baseRow, 'TQ/N°': '', 'Tanque/Reservorio': '3' });
    expect(c.ubicacion).toBe('R3');
  });

  /* CIO es un módulo más en los selectores de Microbiología, pero NO es un número: su
     etiqueta no puede salir del `'M' + modulo` que sirve para el 1..10, o se lee «MCIO».
     Las dos aserciones van JUNTAS a propósito — sola, la de CIO la aprobaría un cambio
     que devolviera el módulo crudo siempre y rompiera el M9. */
  it('CIO se etiqueta CIO, y los numerados siguen llevando la M', () => {
    expect(rowContext({ ...baseRow, 'Módulo/Sala': 'CIO' }).modSalaLabel).toBe('CIO');
    expect(rowContext({ ...baseRow, 'Módulo/Sala': '9.0' }).modSalaLabel).toBe('M9');
  });
  it('CIO llega entero al contexto: intStr no lo convierte ni lo vacía', () => {
    expect(rowContext({ ...baseRow, 'Módulo/Sala': 'CIO' }).modulo).toBe('CIO');
  });
  it('«Sala …» sigue ganando sobre el módulo, y no se confunde con CIO', () => {
    const c = rowContext({ ...baseRow, 'Módulo/Sala': 'Sala 2' });
    expect(c.modulo).toBe('');
    expect(c.modSalaLabel).toBe('Sala 2');
  });
});

describe('pathogenRecords', () => {
  it('aplana varias filas fusionando el contexto', () => {
    const recs = pathogenRecords([baseRow, baseRow]);
    expect(recs.length).toBe(meltRow(baseRow).length * 2);
    expect(recs[0].corrida).toBe('578');
    expect(recs[0]).toHaveProperty('label');
  });
  it('ignora entradas vacías sin reventar', () => {
    expect(pathogenRecords([]).length).toBe(0);
  });
});

describe('PATHOGENS catalog', () => {
  it('tiene claves únicas', () => {
    const keys = PATHOGENS.map((p) => p.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

/* 2026-10-29 · el «🧪 Agar utilizado» de la placa del día (Microbiología y el modal del Supervisor) sale de esta tabla: un
   patógeno sin agar no sale ahí aunque tenga colonias. Enterobact. y Bacterias Rojas no lo tenían hasta que el usuario dio
   el del laboratorio. */
describe('PATHOGEN_AGAR · el agar de cada patógeno', () => {
  it('Enterobact. crece en Agar MacConkey y Bacterias Rojas en Agar Marino (usuario, 2026-10-29)', () => {
    expect(PATHOGEN_AGAR.entero).toBe('Agar MacConkey');
    expect(PATHOGEN_AGAR.rojas).toBe('Agar Marino');
    expect(PATHOGEN_AGAR.bactNar).toBe('Agar Marino');
  });

  it('todo patógeno del catálogo tiene su agar, y la tabla no nombra ninguno que no exista', () => {
    const keys = PATHOGENS.map((p) => p.key);
    expect(keys.filter((k) => !PATHOGEN_AGAR[k])).toEqual([]);
    expect(Object.keys(PATHOGEN_AGAR).filter((k) => keys.indexOf(k) === -1)).toEqual([]);
  });
});

describe('Vibrios Amarillos/Verdes/Totales: acepta V.* (hoja actual) y C.* (compatibilidad)', () => {
  it('lee los conteos desde las columnas V.Amarillos/V.Verdes/V.Totales', () => {
    const vRow = {
      _SheetOrigin: 'Microbiología', 'Formato': 'Larvicultura · Muestra', 'Tipo de muestra': 'Agua',
      'V.Amarillos (crudo)': '5', 'V.Amarillos UFC': '50',
      'V.Verdes (crudo)': '15', 'V.Verdes UFC': '150',
      'V.Totales (crudo)': '600', 'V.Totales UFC': '6000',
    };
    const byKey = Object.fromEntries(meltRow(vRow).map((x) => [x.key, x]));
    expect(byKey.amarillos.ufc).toBe(50);
    expect(byKey.verdes.ufc).toBe(150);
    expect(byKey.totales.ufc).toBe(6000);
  });
  it('sigue leyendo las columnas C.* antiguas (compatibilidad)', () => {
    const cRow = { _SheetOrigin: 'Microbiología', 'Formato': 'Larvicultura · Muestra', 'Tipo de muestra': 'Agua', 'C. Totales (crudo)': '600', 'C. Totales UFC': '6000' };
    const t = meltRow(cRow).find((x) => x.key === 'totales');
    expect(t.ufc).toBe(6000);
  });
});

describe('loadMicThresholds · guard de claves peligrosas', () => {
  let store0;
  beforeEach(() => {
    store0 = {};
    globalThis.localStorage = {
      getItem: (k) => (k in store0 ? store0[k] : null),
      setItem: (k, v) => { store0[k] = String(v); },
      removeItem: (k) => { delete store0[k]; },
    };
  });
  afterEach(() => {
    delete globalThis.localStorage;
    // Red de seguridad: si el guard fallara, no contaminar el resto de la suite.
    delete Object.prototype.contaminado;
  });

  it('un área "__proto__" NO escribe en Object.prototype (contaminación GLOBAL)', () => {
    // La fusión tiene DOS niveles: out['__proto__'] devolvía Object.prototype y el bucle
    // interno escribía DENTRO, así que cualquier objeto de la app heredaba la clave.
    store0[MIC_FACTORS_KEY] = '{"__proto__": {"contaminado": {"leve": 999}}}';
    loadMicThresholds();
    expect(({}).contaminado).toBeUndefined();
    expect('contaminado' in {}).toBe(false);
  });

  it('un parámetro "__proto__" dentro de un área real no crea umbrales fantasma', () => {
    // Este caso no contamina el prototipo GLOBAL (solo el del sub-objeto del área), pero sí
    // hacía que `thr.larvicultura.contaminado` devolviera un umbral que nadie configuró.
    store0[MIC_FACTORS_KEY] = '{"larvicultura": {"__proto__": {"contaminado": {"leve": 1}}}}';
    const thr = loadMicThresholds();
    expect(thr.larvicultura).toBeTruthy();
    expect(thr.larvicultura.contaminado).toBeUndefined();
    expect(({}).contaminado).toBeUndefined();
  });

  it('los overrides legítimos siguen aplicándose', () => {
    const base = loadMicThresholds();
    const area = Object.keys(base)[0];
    const param = Object.keys(base[area])[0];
    store0[MIC_FACTORS_KEY] = JSON.stringify({ [area]: { [param]: { leve: 12345 } } });
    const thr = loadMicThresholds();
    expect(thr[area][param].leve).toBe(12345);
  });
});

/* A30 (2026-11-06, usuario: «×10 y ×5, como la ficha») · Algas Mensual se clasifica con SU área ('algas-mensual', la de la
   ficha de captura): Pseudomonas ×5 → 10 UFC es Moderado (2 colonias). Con la de Hisopado ('algas', ×20) sería Mínimo. */
describe('A30 · Algas Mensual con su área propia', () => {
  const fila = (formato) => ({ _SheetOrigin: 'Microbiología', Formato: formato, 'Pseudomonas UFC': '10' });
  it('10 UFC de Pseudomonas: Moderado en Mensual, Mínimo en Hisopado', () => {
    const nivel = (formato) => (meltRow(fila(formato)).find((r) => r.key === 'pseudo') || {}).nivel;
    expect(nivel('Algas Mensual')).toBe('Moderado');
    expect(nivel('Algas Hisopado')).toBe('Mínimo');
  });
});
