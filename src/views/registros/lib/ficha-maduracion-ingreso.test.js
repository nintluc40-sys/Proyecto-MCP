import { describe, it, expect } from 'vitest';
import {
  MAD_INGRESO_SHEET,
  MAD_INGRESO_COLUMNS,
  MAD_INGRESO_HEADERS,
  MAD_SALA_OPTS,
  MAD_TANQUES_POR_SALA,
  AGUA_OPTS,
  AGUA_DEFECTO,
  normLote,
  normCodigoGenetico,
  salaTag,
  ingresoRowId,
  buildIngresoRows,
  buildIngresoPayload,
  validarIngreso,
  sumaReparto,
  repartirParejo,
  repartirRespetando,
  MAD_DENSIDAD_MAX_M2,
  capacidadTanque,
  avisosDeCapacidad,
} from './ficha-maduracion-ingreso.schema.js';
import { umbralVigente } from '../../maduracion/operativo.umbrales.js';

/* Modelo base VÁLIDO. Cada prueba parte de aquí y rompe UNA cosa, para que el rojo
   señale esa cosa y no un fixture mal montado. */
const base = () => ({
  fecha: '2026-09-08',
  lote: 'AB',
  composiciones: [
    {
      codigoGenetico: 'CG01',
      piscina: 'P-12',
      camaronera: 'Camaronera Norte',
      machos: 300,
      hembras: 600,
      pesoMachos: 34.5,
      pesoHembras: 41.2,
      supervivencia: 78.4,
      crecimientoSemanal: 1.8,
      librasHectarea: 2450,
      densidad: 9.5,
      reparto: [
        { sala: 'Sala 1', tanque: 1, machos: 150, hembras: 300, agua: 'RAS' },
        { sala: 'Sala 1', tanque: 2, machos: 150, hembras: 300, agua: 'RAS' },
      ],
    },
  ],
});

const col = (h) => MAD_INGRESO_HEADERS.indexOf(h);

describe('Ingreso a Maduración · la hoja y sus columnas', () => {
  it('las cabeceras se DERIVAN de las columnas, no se declaran aparte', () => {
    expect(MAD_INGRESO_HEADERS).toEqual(MAD_INGRESO_COLUMNS.map((c) => c.h));
  });

  it('son 20 columnas: el ID en la 18 y, DETRÁS, «Guía de ingreso» (2026-10-02) y «Piscina origen» (2026-12-08)', () => {
    /* Eran 16 hasta el 2026-09-08; entró «Grupo». El 2026-09-13 «Camarones por m2» se cambió
       por «Crecimiento semanal promedio» y entró «Libras por hectárea promedio». El 2026-10-02
       entró «Guía de ingreso» AL FINAL, detrás del ID (decisión del usuario): así la hoja de
       producción no se migra —el GAS alarga la cabecera solo— y el ID NO se mueve de la 18. El
       ID ya no es la última: el GAS lo localiza por su CABECERA y, si ésta faltara, por la del
       ENVÍO (no por «la última columna», que ahora sería la guía: en AsT eso ya costó caro). */
    expect(MAD_INGRESO_HEADERS).toHaveLength(20);
    expect(col('ID')).toBe(17);
    expect(col('Guía de ingreso')).toBe(18);
    expect(MAD_INGRESO_HEADERS[MAD_INGRESO_HEADERS.length - 1]).toBe('Piscina origen');
    const po = MAD_INGRESO_COLUMNS.find((x) => x.h === 'Piscina origen');
    expect(po.grain, 'una por composición, como la Camaronera origen').toBe('composicion');
    expect(po.num, 'texto libre: «19-20»').toBeFalsy();
    const g = MAD_INGRESO_COLUMNS.find((x) => x.h === 'Guía de ingreso');
    expect(g.grain, 'una guía por ingreso, como la Fecha y el Lote').toBe('lote');
    expect(g.num, 'texto libre: ceros a la izquierda y guiones').toBeFalsy();
  });

  it('🔴 la guía va IGUAL en todas las filas del ingreso, como texto (ceros y guiones intactos)', () => {
    const filas = buildIngresoRows({ ...base(), guiaIngreso: ' 001-002-000123 ' });
    expect(filas).toHaveLength(2);
    expect(filas.map((f) => f[col('Guía de ingreso')])).toEqual(['001-002-000123', '001-002-000123']);
    expect(buildIngresoRows({ ...base(), guiaIngreso: '000123' })[0][col('Guía de ingreso')]).toBe('000123');
    expect(buildIngresoRows(base())[0][col('Guía de ingreso')], 'opcional: sin guía, la celda va vacía').toBe('');
  });

  it('🔴 2026-09-13 · «Camarones por m2» ya no existe; en su sitio va el crecimiento y detrás las libras', () => {
    /* Pedido del usuario. El ORDEN es parte del dato: la hoja se escribe por posición. Crecimiento
       ocupa la posición que tenía Camarones por m2 y Libras va justo detrás, antes de Densidad,
       Agua e ID. La hoja de producción hay que migrarla a mano (ver README). */
    expect(col('Camarones por m2')).toBe(-1);
    expect(MAD_INGRESO_HEADERS.slice(12, 18)).toEqual(['Supervivencia piscina (%)', 'Crecimiento semanal promedio',
      'Libras por hectárea promedio', 'Densidad de siembra', 'Agua', 'ID']);
    for (const k of ['crecimientoSemanal', 'librasHectarea']) {
      const c = MAD_INGRESO_COLUMNS.find((x) => x.k === k);
      expect(c, k).toBeTruthy();
      expect(c.grain).toBe('composicion');
      expect(c.num).toBe(true);
    }
  });

  it('«Grupo» acompaña al código genético, no lo sustituye', () => {
    /* La razón de existir de esta columna: cuando dos piscinas entran MEZCLADAS, cada una
       sigue escribiendo SUS cifras en SUS filas con SU código, y «Grupo» sólo dice que
       comparten tanque. Si algún día alguien fusionara los códigos en uno solo, la
       pregunta «¿cuántos machos entraron con la 766?» se quedaría sin respuesta. */
    expect(MAD_INGRESO_HEADERS).toContain('Código genético');
    expect(MAD_INGRESO_HEADERS).toContain('Grupo');
    const cols = MAD_INGRESO_COLUMNS.filter((c) => c.k === 'grupo');
    expect(cols).toHaveLength(1);
    expect(cols[0].grain).toBe('composicion');
  });

  it('cabe en el tope de columnas del GAS para Maduración', () => {
    // LIMITS.mad.maxCols. Un payload más ancho lo RECHAZA doPost entero desde el
    // 2026-08-30, así que esto no es cosmético.
    expect(MAD_INGRESO_HEADERS.length).toBeLessThanOrEqual(25);
  });

  it('ninguna columna repite cabecera ni clave', () => {
    expect(new Set(MAD_INGRESO_HEADERS).size).toBe(MAD_INGRESO_COLUMNS.length);
    expect(new Set(MAD_INGRESO_COLUMNS.map((c) => c.k)).size).toBe(MAD_INGRESO_COLUMNS.length);
  });

  it('la hoja se llama como la que el GAS tiene permitida', () => {
    expect(MAD_INGRESO_SHEET).toBe('Maduración Ingreso');
  });
});

describe('Ingreso · las salas 4A y 4B quedaron disueltas', () => {
  it('no se ofrecen en el selector', () => {
    expect(MAD_SALA_OPTS).not.toContain('Sala 4A');
    expect(MAD_SALA_OPTS).not.toContain('Sala 4B');
    expect(MAD_SALA_OPTS).toEqual(['Sala 1', 'Sala 2', 'Sala 3', 'Sala 4', 'Sala 5']);
  });

  it('tampoco tienen tanques declarados', () => {
    expect(MAD_TANQUES_POR_SALA['Sala 4A']).toBeUndefined();
    expect(MAD_TANQUES_POR_SALA['Sala 4B']).toBeUndefined();
  });

  it('cada sala del selector tiene su lista de tanques', () => {
    MAD_SALA_OPTS.forEach((s) => {
      expect(Array.isArray(MAD_TANQUES_POR_SALA[s])).toBe(true);
      expect(MAD_TANQUES_POR_SALA[s].length).toBeGreaterThan(0);
    });
  });

  it('el número de tanque NO es único entre salas: sólo identifica junto a la sala', () => {
    // Si esto dejara de ser cierto, la llave podría prescindir de la sala. Hoy no puede.
    expect(MAD_TANQUES_POR_SALA['Sala 1']).toContain(1);
    expect(MAD_TANQUES_POR_SALA['Sala 4']).toContain(1);
  });
});

describe('Ingreso · normalización de grafías', () => {
  it('el lote se guarda en mayúsculas y sin espacios', () => {
    expect(normLote(' ab ')).toBe('AB');
    expect(normLote('b c')).toBe('BC');
  });

  it('«Ab» y «AB» producen la MISMA llave — que es el punto', () => {
    // En producción ya conviven las dos grafías. Si la llave las distinguiera,
    // dos personas registrando el mismo ingreso crearían filas gemelas.
    expect(ingresoRowId('2026-09-08', 'Ab', 'cg01', 'Sala 1', 1)).toBe(ingresoRowId('2026-09-08', 'AB', 'CG01', 'Sala 1', 1));
  });

  it('el código genético también se normaliza', () => {
    expect(normCodigoGenetico(' cg 01 ')).toBe('CG01');
  });

  it('la sala se compacta para la llave pero NO para la columna', () => {
    expect(salaTag('Sala 4')).toBe('S4');
    expect(salaTag('Sala 12')).toBe('S12');
  });

  it('la llave completa tiene la forma documentada, con la FECHA delante como Movimientos y Fin de Ciclo', () => {
    expect(ingresoRowId('2026-09-08', 'AB', 'CG01', 'Sala 3', 22)).toBe('2026-09-08-AB-CG01-S3-t22');
  });

  /* 🔴 D1 (2026-09-13) · el defecto que cierra la fecha en la llave. Sin ella, un SEGUNDO ingreso
     del mismo lote y código genético al MISMO tanque, otro día, caía en la misma fila: el merge
     del GAS SUSTITUÍA los conteos del primero y el libro perdía esos animales sin un síntoma. */
  it('🔴 el mismo lote, código y tanque en OTRA fecha NO comparte llave', () => {
    expect(ingresoRowId('2026-08-29', 'BP', 'OLF5.F2', 'Sala 4', 1)).not.toBe(ingresoRowId('2026-09-13', 'BP', 'OLF5.F2', 'Sala 4', 1));
  });

  it('pero el MISMO ingreso reenviado el mismo día SÍ la comparte: corregir sigue actualizando', () => {
    expect(ingresoRowId('2026-09-13', 'bp', 'olf5.f2', 'Sala 4', 1)).toBe(ingresoRowId('2026-09-13', 'BP', 'OLF5.F2', 'Sala 4', 1));
  });

  it('lotes distintos NO comparten llave en el mismo tanque', () => {
    expect(ingresoRowId('2026-09-08', 'AB', 'CG01', 'Sala 1', 1)).not.toBe(ingresoRowId('2026-09-08', 'BC', 'CG01', 'Sala 1', 1));
  });

  it('el mismo tanque de salas distintas NO comparte llave', () => {
    // Sala 1 y Sala 4 tienen ambas un tanque 1.
    expect(ingresoRowId('2026-09-08', 'AB', 'CG01', 'Sala 1', 1)).not.toBe(ingresoRowId('2026-09-08', 'AB', 'CG01', 'Sala 4', 1));
  });
});

describe('Ingreso · construcción de filas', () => {
  it('sale una fila por cada tanque repartido', () => {
    expect(buildIngresoRows(base())).toHaveLength(2);
  });

  it('cada celda cae en la columna que dice su cabecera', () => {
    const [f] = buildIngresoRows(base());
    expect(f[col('Fecha')]).toBe('2026-09-08');
    expect(f[col('Lote')]).toBe('AB');
    expect(f[col('Código genético')]).toBe('CG01');
    expect(f[col('Piscina Broodstock')]).toBe('P-12');
    expect(f[col('Camaronera origen')]).toBe('Camaronera Norte');
    expect(f[col('Sala')]).toBe('Sala 1');
    expect(f[col('Tanque')]).toBe(1);
    expect(f[col('Machos')]).toBe(150);
    expect(f[col('Hembras')]).toBe(300);
    expect(f[col('Peso promedio machos (g)')]).toBe(34.5);
    expect(f[col('Peso promedio hembras (g)')]).toBe(41.2);
    expect(f[col('Supervivencia piscina (%)')]).toBe(78.4);
    expect(f[col('Crecimiento semanal promedio')]).toBe(1.8);
    expect(f[col('Libras por hectárea promedio')]).toBe(2450);
    expect(f[col('Densidad de siembra')]).toBe(9.5);
    expect(f[col('Agua')]).toBe('RAS');
    expect(f[col('ID')]).toBe('2026-09-08-AB-CG01-S1-t1');
  });

  it('la fila tiene tantas celdas como cabeceras', () => {
    buildIngresoRows(base()).forEach((f) => expect(f).toHaveLength(MAD_INGRESO_HEADERS.length));
  });

  it('la cabecera del lote se REPITE en todas las filas', () => {
    const filas = buildIngresoRows(base());
    expect(filas[0][col('Lote')]).toBe(filas[1][col('Lote')]);
    expect(filas[0][col('Fecha')]).toBe(filas[1][col('Fecha')]);
  });

  it('un reparto sin sala o sin tanque NO genera fila', () => {
    const m = base();
    m.composiciones[0].reparto.push({ sala: '', tanque: '', machos: 10, hembras: 10 });
    m.composiciones[0].reparto.push({ sala: 'Sala 2', tanque: '', machos: 10, hembras: 10 });
    expect(buildIngresoRows(m)).toHaveLength(2);
  });

  it('UN TANQUE MEZCLADO da dos filas con IDs distintos', () => {
    // Es el caso que el usuario describió: dos código-genético/piscina en el mismo
    // tanque. Si el ID no llevara el código genético, la segunda pisaría a la primera.
    const m = base();
    m.composiciones.push({
      codigoGenetico: 'CG02',
      piscina: 'P-19',
      camaronera: 'Camaronera Sur',
      machos: 40,
      hembras: 60,
      reparto: [{ sala: 'Sala 1', tanque: 1, machos: 40, hembras: 60, agua: 'RAS' }],
    });
    const filas = buildIngresoRows(m);
    expect(filas).toHaveLength(3);
    const ids = filas.map((f) => f[col('ID')]);
    expect(new Set(ids).size).toBe(3);
    expect(ids).toContain('2026-09-08-AB-CG01-S1-t1');
    expect(ids).toContain('2026-09-08-AB-CG02-S1-t1');
  });

  it('el payload lleva hoja, cabeceras y filas', () => {
    const p = buildIngresoPayload(base());
    expect(p.sheetName).toBe(MAD_INGRESO_SHEET);
    expect(p.headers).toEqual(MAD_INGRESO_HEADERS);
    expect(p.rows).toHaveLength(2);
  });

  it('un modelo vacío no revienta y no produce filas', () => {
    expect(buildIngresoRows(null)).toEqual([]);
    expect(buildIngresoRows({})).toEqual([]);
    expect(buildIngresoRows({ composiciones: [] })).toEqual([]);
  });

  it('los conteos negativos o no numéricos se descartan, no se guardan', () => {
    const m = base();
    m.composiciones[0].reparto[0].machos = -5;
    m.composiciones[0].reparto[1].hembras = 'muchas';
    const filas = buildIngresoRows(m);
    expect(filas[0][col('Machos')]).toBe('');
    expect(filas[1][col('Hembras')]).toBe('');
  });
});

/* Tarea 8 · ronda 5 (2026-10-23, usuario) · `base()` mete 450 animales en cada tanque de la Sala 1 (13,14 m², capacidad
   197): pasa de la capacidad, y desde ese día lo AVISA. Para «sin ningún aviso», la misma base con 140 por tanque. */
const baseDentro = () => {
  const m = base();
  const c = m.composiciones[0];
  c.machos = 100; c.hembras = 180;
  c.reparto.forEach((r) => { r.machos = 50; r.hembras = 90; });
  return m;
};

describe('Ingreso · validación', () => {
  it('el modelo base, dentro de la capacidad, no da ni un error ni un aviso', () => {
    const { errores, avisos } = validarIngreso(baseDentro());
    expect(errores).toEqual([]);
    expect(avisos).toEqual([]);
  });

  it('🔴 tarea 8 · el modelo base tal cual: sin errores y sólo los dos avisos de capacidad, al final', () => {
    const { errores, avisos } = validarIngreso(base());
    expect(errores).toEqual([]);
    expect(avisos).toEqual([
      'El tanque 1 de Sala 1 recibe 450 animales: pasa de su capacidad, 197 (13,14 m² × 15 animales/m²).',
      'El tanque 2 de Sala 1 recibe 450 animales: pasa de su capacidad, 197 (13,14 m² × 15 animales/m²).',
    ]);
  });

  it('ERROR si la misma composición cae dos veces en el mismo tanque', () => {
    // Es pérdida de datos: los dos generan el mismo ID y el upsert escribe encima.
    const m = base();
    m.composiciones[0].reparto.push({ sala: 'Sala 1', tanque: 1, machos: 5, hembras: 5 });
    const { errores } = validarIngreso(m);
    expect(errores.some((e) => /aparece dos veces en Sala 1 tanque 1/.test(e))).toBe(true);
  });

  /* ⚠⚠ ESTAS TRES SOSTIENEN LA DECISIÓN DEL USUARIO Y SU CORRECCIÓN POSTERIOR, y se deja
     dicho para que nadie las «arregle» de vuelta.
     · Hasta el 2026-09-08 valía que dos composiciones compartieran tanque: era la vía
       para declarar un tanque mixto. Se prohibió.
     · Ese mismo día, la PRIMERA solución —fundirlas en una composición «766/767» con los
       totales sumados— resultó ser un defecto de modelado CON PÉRDIDA DE DATO: destruía
       lo medido (lo que entró por cada piscina) para representar lo no medido (cuántos
       de cada código hay en cada tanque). Lo cazó el usuario, no las pruebas.
     · La solución buena AGRUPA en vez de fundir: cada composición conserva su código y
       sus cifras, y «Grupo» declara que comparten tanque. */
  it('ERROR si dos composiciones SIN grupo se reparten el MISMO tanque', () => {
    const m = base();
    m.composiciones.push({
      codigoGenetico: 'CG02',
      piscina: 'P-19',
      machos: 10,
      hembras: 10,
      reparto: [{ sala: 'Sala 1', tanque: 1, machos: 10, hembras: 10 }],
    });
    const { errores } = validarIngreso(m);
    expect(errores.some((e) => /lo ocupan dos ingresos distintos/.test(e))).toBe(true);
    // Y el mensaje tiene que decir QUÉ HACER, no sólo que está mal.
    expect(errores.some((e) => /Combinar/.test(e))).toBe(true);
  });

  it('dos composiciones DEL MISMO GRUPO sí comparten tanque, cada una con SUS cifras', () => {
    /* El caso real: lote BM con las piscinas 766 y 767, que entran mezcladas. Las dos
       filas conviven en el tanque 1 y cada una lleva lo suyo — que es justo lo que la
       versión que fundía había hecho imposible. */
    const m = base();
    m.composiciones[0].codigoGenetico = '766';
    m.composiciones[0].grupo = '766/767';
    m.composiciones[0].machos = 200;
    m.composiciones[0].reparto = [{ sala: 'Sala 1', tanque: 1, machos: 200, hembras: 0 }];
    m.composiciones.push({
      codigoGenetico: '767',
      piscina: 'P-19',
      grupo: '766/767',
      machos: 150,
      hembras: 0,
      reparto: [{ sala: 'Sala 1', tanque: 1, machos: 150, hembras: 0 }],
    });
    expect(validarIngreso(m).errores).toEqual([]);

    // Y lo que de verdad importa: la hoja conserva las DOS cifras por separado.
    const filas = buildIngresoRows(m);
    const iCG = MAD_INGRESO_HEADERS.indexOf('Código genético');
    const iM = MAD_INGRESO_HEADERS.indexOf('Machos');
    const iG = MAD_INGRESO_HEADERS.indexOf('Grupo');
    const de766 = filas.find((f) => f[iCG] === '766');
    const de767 = filas.find((f) => f[iCG] === '767');
    expect(de766[iM]).toBe(200);
    expect(de767[iM]).toBe(150);
    expect(de766[iG]).toBe('766/767');
    expect(de767[iG]).toBe('766/767');
    // Y sus IDs son DISTINTOS, así que el upsert no borra una con la otra.
    const iID = MAD_INGRESO_HEADERS.indexOf('ID');
    expect(de766[iID]).not.toBe(de767[iID]);
  });

  it('un GRUPO no puede compartir tanque con quien NO es del grupo', () => {
    const m = base();
    m.composiciones[0].grupo = '766/767';
    m.composiciones.push({
      codigoGenetico: 'CG03',
      piscina: 'P-20',
      machos: 10,
      hembras: 10,
      reparto: [{ sala: 'Sala 1', tanque: 1, machos: 10, hembras: 10 }],
    });
    expect(validarIngreso(m).errores.some((e) => /lo ocupan dos ingresos distintos/.test(e))).toBe(true);
  });

  it('el mismo NÚMERO de tanque en salas distintas NO choca', () => {
    /* Sala 1 y Sala 4 tienen ambas tanques 1-6: si la llave del control perdiera la sala
       al perder el código genético, ocupar el tanque 1 de Sala 1 bloquearía el de Sala 4. */
    const m = base();
    m.composiciones.push({
      codigoGenetico: 'CG02',
      piscina: 'P-19',
      machos: 10,
      hembras: 10,
      reparto: [{ sala: 'Sala 4', tanque: 1, machos: 10, hembras: 10 }],
    });
    expect(validarIngreso(m).errores).toEqual([]);
  });

  it('ERROR si se repite el código genético dentro del mismo ingreso', () => {
    const m = base();
    m.composiciones.push({
      codigoGenetico: 'cg01',
      piscina: 'P-19',
      machos: 1,
      hembras: 1,
      reparto: [{ sala: 'Sala 2', tanque: 16, machos: 1, hembras: 1 }],
    });
    expect(validarIngreso(m).errores.some((e) => /CG01.*repetido/.test(e))).toBe(true);
  });

  it('ERROR sin fecha válida, sin lote, o sin composiciones', () => {
    expect(validarIngreso({ ...base(), fecha: '8/9/2026' }).errores.some((e) => /fecha/i.test(e))).toBe(true);
    expect(validarIngreso({ ...base(), lote: '   ' }).errores.some((e) => /lote/i.test(e))).toBe(true);
    expect(validarIngreso({ ...base(), composiciones: [] }).errores.some((e) => /composición/i.test(e))).toBe(true);
  });

  it('ERROR si una composición no se repartió en ningún tanque', () => {
    const m = base();
    m.composiciones[0].reparto = [];
    expect(validarIngreso(m).errores.some((e) => /no se repartió/.test(e))).toBe(true);
  });

  it('AVISO —no error— si lo repartido no cuadra con lo declarado', () => {
    // Criterio del usuario para el descuadre: avisar y dejar guardar.
    const m = base();
    m.composiciones[0].machos = 400; // se reparten 300
    const { errores, avisos } = validarIngreso(m);
    expect(errores).toEqual([]);
    expect(avisos.some((a) => /se declararon 400 machos y se repartieron 300/.test(a))).toBe(true);
  });

  it('el aviso de descuadre dice la diferencia con su signo', () => {
    const m = base();
    m.composiciones[0].hembras = 500; // se reparten 600
    expect(validarIngreso(m).avisos.some((a) => /diferencia -100/.test(a))).toBe(true);
  });

  it('AVISO si el tanque no pertenece a la sala', () => {
    const m = base();
    m.composiciones[0].reparto[0].tanque = 22; // es de Sala 3
    const { errores, avisos } = validarIngreso(m);
    expect(errores).toEqual([]);
    expect(avisos.some((a) => /tanque 22 no es de Sala 1/.test(a))).toBe(true);
  });

  it('AVISO si la sala no existe (p. ej. una 4A de un registro viejo)', () => {
    const m = base();
    m.composiciones[0].reparto[0].sala = 'Sala 4A';
    expect(validarIngreso(m).avisos.some((a) => /no es una sala conocida/.test(a))).toBe(true);
  });

  it('AVISO si falta la piscina broodstock', () => {
    const m = base();
    m.composiciones[0].piscina = '';
    const { errores, avisos } = validarIngreso(m);
    expect(errores).toEqual([]);
    expect(avisos.some((a) => /no declara piscina/.test(a))).toBe(true);
  });
});

describe('Ingreso · reparto sugerido', () => {
  it('reparte parejo y da el resto a los primeros', () => {
    expect(repartirParejo(10, 3)).toEqual([4, 3, 3]);
    expect(repartirParejo(9, 3)).toEqual([3, 3, 3]);
    expect(repartirParejo(1, 3)).toEqual([1, 0, 0]);
  });

  it('lo repartido suma SIEMPRE el total, que es lo único que no puede fallar', () => {
    for (const [t, n] of [[100, 7], [5, 5], [0, 4], [999, 13]]) {
      expect(repartirParejo(t, n).reduce((a, b) => a + b, 0)).toBe(t);
    }
  });

  it('entradas absurdas devuelven lista vacía en vez de romper', () => {
    expect(repartirParejo(10, 0)).toEqual([]);
    expect(repartirParejo(-1, 3)).toEqual([]);
    expect(repartirParejo('x', 3)).toEqual([]);
  });

  /* 🔴 2026-09-13 (usuario): «si son 100 animales para 2 tanques, recalcular reparte 50 y 50; si
     modifico uno y pongo 43, al recalcular debería tomar 43 y 57». Lo tecleado a mano se RESPETA
     y lo que falta se reparte parejo entre los demás. */
  it('🔴 el ejemplo del usuario: 100 en 2 tanques, uno fijado en 43 → 43 y 57', () => {
    expect(repartirRespetando(100, [43, 50], [true, false])).toEqual({ valores: [43, 57], resto: 0, estado: 'ok' });
    expect(repartirRespetando(100, [50, 43], [false, true])).toEqual({ valores: [57, 43], resto: 0, estado: 'ok' });
  });

  it('🔴 sin nada fijado es el reparto parejo de siempre', () => {
    expect(repartirRespetando(100, ['', ''], [false, false]).valores).toEqual([50, 50]);
    expect(repartirRespetando(10, [9, 9, 9], [false, false, false]).valores).toEqual(repartirParejo(10, 3));
  });

  it('🔴 con varios libres, el resto se reparte parejo entre ELLOS (el sobrante a los primeros libres)', () => {
    expect(repartirRespetando(100, ['', 43, ''], [false, true, false]).valores).toEqual([29, 43, 28]);
  });

  it('🔴 lo fijado que supera el total NO se reparte: se avisa', () => {
    expect(repartirRespetando(100, [120, ''], [true, false])).toEqual({ valores: null, resto: -20, estado: 'excede' });
  });

  it('todo fijado: no hay a quién repartir y se dice cuánto falta', () => {
    expect(repartirRespetando(100, [40, 50], [true, true])).toEqual({ valores: [40, 50], resto: 10, estado: 'sin-libres' });
    expect(repartirRespetando(90, [40, 50], [true, true]).estado).toBe('ok');
  });

  it('una celda «fijada» pero VACÍA cuenta como libre (no fija un cero que nadie tecleó)', () => {
    expect(repartirRespetando(100, ['', 43], [true, true]).valores).toEqual([57, 43]);
  });

  it('sin total válido o sin tanques no hace nada', () => {
    expect(repartirRespetando('', [1, 2], [false, false]).estado).toBe('sin-total');
    expect(repartirRespetando(-5, [1], [false]).estado).toBe('sin-total');
    expect(repartirRespetando(10, [], []).estado).toBe('sin-total');
  });

  it('sumaReparto ignora lo que no sea un conteo', () => {
    expect(sumaReparto([{ machos: 5 }, { machos: '' }, { machos: 'x' }, { machos: 7 }], 'machos')).toBe(12);
    expect(sumaReparto([], 'machos')).toBe(0);
  });
});

describe('Ingreso · el agua es una elección entre dos', () => {
  it('sólo hay dos opciones y son las que el usuario nombró', () => {
    expect(AGUA_OPTS).toEqual(['RAS', 'Agua de playa']);
  });

  /* 🔴 2026-09-13 (usuario): «Agua de playa» por defecto. Medido ese día: las 6 filas reales de
     «Maduración Ingreso» llevaban «Agua de playa», y el formulario obligaba a cambiarla desde RAS
     en cada tanque. RAS sigue siendo elegible: es el valor POR DEFECTO, no una lista cerrada. */
  it('🔴 el valor por defecto es «Agua de playa», y es una de las dos opciones', () => {
    expect(AGUA_DEFECTO).toBe('Agua de playa');
    expect(AGUA_OPTS).toContain(AGUA_DEFECTO);
  });
});

/* Tarea 8 · ronda 5 (2026-10-23, usuario) · LA CAPACIDAD de un tanque es su área × 15 animales/m² —la densidad máxima del
   semáforo del tablero, no una tabla aparte— y sólo AVISA de sobrecarga: el reparto sigue por conteo. Dos avisos: el de lo
   que ENTRA (dentro de `validarIngreso`) y, con la ocupación del día, el de lo ya vivo de otros lotes, sólo donde ésa es
   la suma que la pasa. Los bordes, a una unidad: con la capacidad justa no avisa. */
describe('Ingreso · la capacidad del tanque avisa de la sobrecarga (tarea 8)', () => {
  const uno = (sala, tanque, machos, hembras, extra = {}) => ({ fecha: '2026-09-08', lote: 'AB', composiciones: [{
    codigoGenetico: 'CG01', piscina: 'P-1', machos, hembras, reparto: [{ sala, tanque, machos, hembras }], ...extra }] });

  it('🔴 la densidad máxima es la del semáforo de densidad del tablero (una sola cifra)', () => {
    expect(MAD_DENSIDAD_MAX_M2).toBe(15);
    expect(MAD_DENSIDAD_MAX_M2).toBe(umbralVigente('densidad').max);
  });

  it('🔴 la capacidad de cada sala, por lo bajo; la Sala 5 por tanque; sin área, no hay', () => {
    expect(capacidadTanque('Sala 1', 1)).toBe(197);   // 13,14 × 15 = 197,1
    expect([capacidadTanque('Sala 2', 16), capacidadTanque('Sala 3', 22), capacidadTanque('Sala 4', 1)]).toEqual([750, 750, 600]);
    expect([capacidadTanque('Sala 5', 7), capacidadTanque('Sala 5', 8), capacidadTanque('Sala 5', 9), capacidadTanque('Sala 5', 11)]).toEqual([600, 600, 405, 405]);
    expect(capacidadTanque('Sala 5', 12)).toBe('');
    expect(capacidadTanque('Sala 9', 1)).toBe('');
  });

  it('🔴 lo que entra: con la capacidad justa no avisa; con uno más, sí (machos y hembras juntos)', () => {
    expect(avisosDeCapacidad(uno('Sala 1', 1, 97, 100))).toEqual([]);
    expect(avisosDeCapacidad(uno('Sala 1', 1, 98, 100))).toEqual([
      'El tanque 1 de Sala 1 recibe 198 animales: pasa de su capacidad, 197 (13,14 m² × 15 animales/m²).']);
    expect(avisosDeCapacidad(uno('Sala 5', 9, 406, 0))).toEqual([
      'El tanque 9 de Sala 5 recibe 406 animales: pasa de su capacidad, 405 (27 m² × 15 animales/m²).']);
    expect(avisosDeCapacidad(uno('Sala 5', 7, 406, 0)), 'el 7 es de 40 m²').toEqual([]);
    expect(avisosDeCapacidad(uno('Sala 9', 1, 5000, 0)), 'sin área no hay capacidad').toEqual([]);
  });

  it('🔴 un GRUPO que comparte tanque suma sus composiciones (cada una por separado no pasaría)', () => {
    const m = uno('Sala 1', 3, 60, 40, { grupo: 'G' });
    m.composiciones.push({ codigoGenetico: 'CG02', piscina: 'P-2', grupo: 'G', machos: 50, hembras: 50,
      reparto: [{ sala: 'Sala 1', tanque: 3, machos: 50, hembras: 50 }] });
    expect(avisosDeCapacidad(m)).toEqual(['El tanque 3 de Sala 1 recibe 200 animales: pasa de su capacidad, 197 (13,14 m² × 15 animales/m²).']);
    expect(validarIngreso(m).avisos).toContain('El tanque 3 de Sala 1 recibe 200 animales: pasa de su capacidad, 197 (13,14 m² × 15 animales/m²).');
  });

  it('🔴 con lo ya vivo de otros lotes: avisa sólo si ESA suma la pasa (lo que entra solo, ya lo dijo la validación)', () => {
    const otros = (n) => () => n;
    expect(avisosDeCapacidad(uno('Sala 1', 1, 50, 50), otros(98))).toEqual([
      'El tanque 1 de Sala 1 ya tiene 98 animales vivos de otros lotes: con los 100 que entran quedaría con 198, por encima de su capacidad, 197 (13,14 m² × 15 animales/m²).']);
    expect(avisosDeCapacidad(uno('Sala 1', 1, 50, 50), otros(97)), 'justo la capacidad').toEqual([]);
    expect(avisosDeCapacidad(uno('Sala 1', 1, 150, 150), otros(10)), 'lo que entra ya la pasaba: no se repite').toEqual([]);
    expect(avisosDeCapacidad(uno('Sala 1', 1, 50, 50), otros(0))).toEqual([]);
    expect(avisosDeCapacidad(uno('Sala 1', 1, 50, 50), otros('')), 'sin dato, cero').toEqual([]);
    expect(avisosDeCapacidad(uno('Sala 1', 1, 50, 50), otros(-500)), 'nunca resta').toEqual([]);
  });

  it('modelos DEGENERADOS: sin composiciones, sin reparto, sin sala o sin tanque: no lanza ni avisa', () => {
    for (const m of [null, {}, { composiciones: [null] }, { composiciones: [{ reparto: [null, { sala: '', tanque: 1 }, { sala: 'Sala 1', tanque: '' }] }] }]) {
      expect(avisosDeCapacidad(m)).toEqual([]);
      expect(avisosDeCapacidad(m, () => 1000)).toEqual([]);
    }
  });
});
