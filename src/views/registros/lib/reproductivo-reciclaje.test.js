// @vitest-environment happy-dom
/* ============================================================
   MADURACIÓN · REGISTRO REPRODUCTIVO · ♻ MICROCHIPS RECICLADOS EN LA FICHA (2026-09-14)

   Pedido del usuario: dar de alta hembras nuevas —otro lote, otra piscina, otro código genético—
   con el microchip de una hembra que YA MURIÓ. El alta masiva lo rechazaba como «ya existente».

   Lo que se prueba aquí es el motor ENTERO sobre el shell real, con el GAS y la red simulados:
     · el alta: desde el 2026-09-16 un individuo es su CUATERNA (Trovan · Piscina · Código genético ·
       Lote), así que el mismo chip entra tantas veces como cuaternas distintas tenga —viva o muerta la
       anterior, sin mirar fechas— y ya no se le pregunta nada al GAS. Lo único que no sale es repetir
       la MISMA cuaterna. (Hasta ese día sólo salía con el chip de una MUERTA y si el GAS anunciaba
       «matriz-reciclaje»: esa regla y esa pregunta se retiraron con la cuaterna.);
     · lo anterior al ingreso de la hembra vigente no se registra;
     · la Consulta separa a las hembras de un mismo chip;
     · sin la MATRIZ no hay traslado (RD1), y con dos vivas en un chip elige el usuario (R5).
   La regla en sí la prueban reproductivo.data.test.js y, del lado del servidor, mad-gas-dopost.test.js
   (que desde V2 también defiende la MATRIZ de un cliente anterior a la cuaterna).
   ============================================================ */
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const RAIZ = process.cwd();
const ENGINE = join(RAIZ, 'public/registros/engine.js');
const SHELL = join(RAIZ, 'src/views/registros/shell.html');

const EXPORTAR = ['_REPRO_SHEETS', '_reproAltaHTML', 'madReproAltaBatch', '_reproEventosHTML', 'madReproProcess',
  '_reproTransferHTML', 'madReproTransfer', '_reproConsultaHTML', 'madReproTrace',
  /* 2026-09-16 · las columnas que se le piden a la MATRIZ. No es un detalle: desde que la llave es
     la cuaterna, si esta lista no trae Piscina, Código genético y Lote, la mortalidad y el traslado
     mandan la llave a medias y el upsert AÑADE una fila suelta en vez de actualizar la suya. Lo
     destapó el banco: dos mutaciones que recortaban esta lista SOBREVIVÍAN. */
  '_REPRO_MATRIZ_COLS',
  '_reproEnsureMatrix',    // RD1 (2026-09-16) · una lectura buena, que es la que deja la copia local
  'madReproRegistrarElegidas',   // R5 (2026-09-18) · con dos vivas elige el usuario
  '_reproLoadSheets',            // 1a (2026-09-21) · la carga de la Consulta, para dejarla EN VUELO
  'madReproSub',                 // 2026-09-22 · abrir la Consulta como el usuario (la avalancha de lecturas)
  '_madReproShowReport', '_madReproShowTransferReport'];   // 7a (2026-09-24) · los informes, sin «reciclado»
const H = {};
const avisos = [];
const envios = [];
const pedidas = [];
let respuestaVer;

beforeAll(async () => {
  window.confirm = globalThis.confirm = () => true;   // 1.10 · repetir un traslado igual se pregunta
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
  /* ⚠ `new Function` NO deja nada en globalThis: sin este epílogo no se toca ni una función. */
  const epilogo = '\n;(function(){ var H = globalThis.__ENG;\n'
    + EXPORTAR.map((n) => `try{ H[${JSON.stringify(n)}] = ${n}; }catch(_){}`).join('\n')
    + '\ntry{ H.setToast=function(f){toast=f;}; }catch(_){}'
    + '\ntry{ H.setPost=function(f){postPayload=f;}; }catch(_){}'
    /* 1a (2026-09-21) · unas lecturas «puestas a mano» no son una lectura de la hoja: se olvida de dónde y cuándo salió la
       anterior, o una prueba heredaría de la de antes una «lectura recién hecha» y no confirmaría lo que debe. */
    + '\ntry{ H.setLecturas=function(hojas){ _reproSheets=hojas; _reproTrunc={}; _reproSheetsState="ready"; _reproSheetsErr="";'
    + ' _reproMatrixSrc=""; _reproMatrixTs=0; _reproFresca=null; _reproUltimaEscritura=0; }; }catch(_){}'
    + '\n})();';
  globalThis.__ENG = H;
  new Function('window', 'document', 'localStorage', 'globalThis', readFileSync(ENGINE, 'utf8') + epilogo)(
    window, document, globalThis.localStorage, globalThis,
  );
  H.setToast((msg, tipo) => { avisos.push({ msg: String(msg), tipo: tipo || 'info' }); });
  H.setPost(async (payload) => { envios.push(payload); return true; });
  globalThis.fetch = async (url) => {
    pedidas.push(String(url));
    if (lecturaRows && String(url).includes('p=rows')) return lecturaRows(String(url));   // RD1: ?p=rows a medida
    if (!String(url).includes('p=ver')) throw new Error('esta prueba sólo simula ?p=ver: ' + url);
    if (respuestaVer instanceof Error) throw respuestaVer;
    return { text: async () => respuestaVer };
  };
});

const CHIP = '0007219380';
const VIEJA = { 'Número': '7', 'Trovan ID': CHIP, 'Piscina': 'P2', 'Código genético': 'G01', 'Lote': 'L12', 'Sala actual': 'S1',
  'Tanque actual': 'T1', 'Estado': 'Muerto', 'Fecha muerte': '2026-07-08', 'Fecha ingreso': '2026-01-05' };
const NUEVA = { 'Número': '31', 'Trovan ID': CHIP, 'Piscina': 'P9', 'Código genético': 'G07', 'Lote': 'L20', 'Sala actual': 'S3',
  'Tanque actual': 'T4', 'Estado': 'Vivo', 'Fecha muerte': '', 'Fecha ingreso': '2026-08-01' };
const VIVA = { 'Trovan ID': '0007218CCC', 'Sala actual': 'S5', 'Tanque actual': 'T1', 'Estado': 'Vivo', 'Fecha ingreso': '2026-02-01' };
/* 2026-09-16 · `SIN_CAPS` se retira con el portón que lo usaba: el alta ya no le pregunta al GAS
   por ninguna capacidad, así que un GAS «sin ella» dejó de ser un caso. `CON_CAPS` se queda porque
   sigue siendo la respuesta normal de ?p=ver para el resto del arnés. */
const CON_CAPS = JSON.stringify({ ok: true, version: 'abcdefabcdef', caps: ['matriz-cuaterna'] });
let S;
let lecturaRows = null;

beforeEach(() => {
  S = H._REPRO_SHEETS;
  avisos.length = 0;
  envios.length = 0;
  pedidas.length = 0;
  respuestaVer = CON_CAPS;
  lecturaRows = null;
  window.__rgLib.reproReadSheet = undefined;
  H.setLecturas({ [S.matriz]: [VIEJA, VIVA], [S.bitacora]: [], [S.transfer]: [] });
});

const caja = (id) => {
  let c = document.getElementById(id);
  if (!c) { c = document.createElement('div'); c.id = id; document.body.appendChild(c); }
  return c;
};
/** Pinta la grilla de alta y teclea las filas: [trovan, lote, sala, tanque]. */
function teclearAlta(fecha, filas) {
  caja('rc-alta').innerHTML = H._reproAltaHTML();
  document.getElementById('repro-a-fecha').value = fecha;
  const trs = document.querySelectorAll('#repro-a-tbody tr');
  /* 2026-09-16 · entran PISCINA y CÓDIGO: son parte de la identidad, y sin ellos ninguna prueba
     podría distinguir «la misma hembra otra vez» de «otra hembra con el mismo chip». */
  filas.forEach(([trovan, piscina, codigo, lote, sala, tanque], i) => {
    const pon = (c, v) => { trs[i].querySelector(`[data-c="${c}"]`).value = v; };
    pon(1, trovan); pon(3, piscina); pon(4, codigo); pon(5, lote); pon(6, sala); pon(7, tanque);
  });
}
const trovanes = () => envios.flatMap((p) => p.rows.map((r) => r[1]));
const informeAlta = () => document.getElementById('repro-a-report').textContent;
const preguntoVer = () => pedidas.some((u) => u.includes('p=ver'));

/* ⚠⚠ 2026-09-16 · ESTE BLOQUE PROBABA UN PORTÓN QUE YA NO EXISTE. Se llamaba «el chip de una hembra
   muerta sólo sale hacia un GAS que sabe reciclar» y fijaba, con siete pruebas, los tres rechazos
   que el usuario reportó: preguntar a ?p=ver por «matriz-reciclaje» y no enviar sin él, exigir que
   la anterior estuviera muerta, y exigir que la fecha fuera posterior a su muerte.
   Con la identidad por CUATERNA (Trovan · Piscina · Código genético · Lote) el alta no negocia nada
   con el servidor: sólo mira si esa cuaterna ya existe. Lo que se prueba aquí es eso, y sobre todo
   lo que ANTES fallaba — que el alta SALGA—. */
describe('alta masiva · el mismo Trovan entra tantas veces como cuaternas distintas tenga', () => {
  it('🔴 con el chip de una MUERTA sale, y ya no se le pregunta nada al GAS', async () => {
    teclearAlta('2026-07-20', [[CHIP, 'P4', 'G09', 'L33', 'S2', 'T8']]);
    await H.madReproAltaBatch();
    expect(preguntoVer()).toBe(false);          // antes preguntaba por «matriz-reciclaje»
    expect(trovanes()).toEqual([CHIP]);
    expect(envios[0].rows[0][5]).toBe('L33');
  });

  it('🔴 con el chip de una VIVA también sale: antes era «ya existente»', async () => {
    teclearAlta('2026-09-10', [['0007218CCC', 'P4', 'G09', 'L33', 'S2', 'T8']]);
    await H.madReproAltaBatch();
    expect(envios).toHaveLength(1);
    expect(trovanes()).toEqual(['0007218CCC']);
  });

  it('🔴 la FECHA ya no frena: el mismo día de la muerte de la anterior sale igual', async () => {
    teclearAlta('2026-07-08', [[CHIP, 'P4', 'G09', 'L33', 'S2', 'T8']]);
    await H.madReproAltaBatch();
    expect(envios).toHaveLength(1);
    expect(trovanes()).toEqual([CHIP]);
  });

  it('🔴 lo único que NO sale es repetir la MISMA cuaterna, y el informe lo dice', async () => {
    /* La que está en la MATRIZ del fixture es VIEJA = (CHIP · P2 · G01 · L12): se teclea igual. */
    teclearAlta('2026-09-11', [[CHIP, 'P2', 'G01', 'L12', 'S3', 'T4']]);
    await H.madReproAltaBatch();
    expect(envios).toHaveLength(0);
    expect(informeAlta()).toContain('ya existente');
    expect(avisos[avisos.length - 1].msg).not.toContain('falta el Trovan');
    expect(document.querySelector('#repro-a-tbody [data-c="1"]').value).toBe(CHIP);   // lo tecleado sigue ahí
  });

  it('el fixture ejerce algo: cambiando SÓLO el lote, esa misma fila ya sale', async () => {
    teclearAlta('2026-09-11', [[CHIP, 'P2', 'G01', 'L13', 'S3', 'T4']]);
    await H.madReproAltaBatch();
    expect(envios).toHaveLength(1);
    expect(trovanes()).toEqual([CHIP]);
  });

  /* 1b (2026-09-22) · ESTA PRUEBA EXIGÍA LO CONTRARIO —que el informe avisara «♻ con Trovan ya usado»— y el usuario
     retiró ese aviso: reutilizar el chip con otra piscina, código o lote es el proceso normal. El fixture es justo ese
     caso (el chip era de VIEJA, que murió), así que si el aviso vuelve, por el chip del resumen o por el renglón de
     detalle, esto se pone rojo. «1 registrado» es el control: sin él, un informe que no se pintara pasaría el `not`. */
  it('el informe ya NO avisa del Trovan reutilizado con otra cuaterna (1b: es lo normal), y el alta sale', async () => {
    teclearAlta('2026-07-20', [[CHIP, 'P4', 'G09', 'L33', 'S2', 'T8']]);
    await H.madReproAltaBatch();
    expect(envios).toHaveLength(1);
    expect(informeAlta()).toContain('1 registrado');
    expect(informeAlta()).not.toContain('ya usado');   // ni el chip del resumen ni el renglón de detalle
    expect(informeAlta()).not.toContain('♻');
  });

  it('1b · el formulario ya no enseña la regla vieja del chip reciclado («muerta», «posterior a la muerte»)', () => {
    const html = H._reproAltaHTML();
    expect(html).toContain('Alta masiva de individuos');   // control: el formulario se pinta
    expect(html).not.toContain('se puede volver a usar');
    expect(html).not.toContain('a la muerte de la anterior');
    expect(html).not.toContain('♻');
  });

  it('🔴 a la MATRIZ se le piden las columnas de la IDENTIDAD, o la mortalidad rompería su fila', () => {
    /* Sin Piscina, Código genético y Lote en la lectura, `buildEventBatch` y `buildTransferBatch`
       mandarían la llave incompleta y el upsert añadiría una fila suelta en vez de actualizar. */
    for (const c of ['Trovan ID', 'Piscina', 'Código genético', 'Lote', 'Sala actual', 'Tanque actual', 'Estado']) {
      expect(H._REPRO_MATRIZ_COLS, c).toContain(c);
    }
  });
});

describe('♻ eventos y traslados · lo anterior al ingreso de la hembra vigente no se registra', () => {
  it('🔴 un desove anterior al ingreso de la hembra que lleva hoy el chip no sale, y el informe dice por qué', async () => {
    H.setLecturas({ [S.matriz]: [VIEJA, NUEVA], [S.bitacora]: [], [S.transfer]: [] });
    caja('rc-eventos').innerHTML = H._reproEventosHTML();
    document.getElementById('repro-fecha').value = '2026-07-30';
    document.getElementById('repro-tipo').value = 'Desove';
    document.getElementById('repro-codes').value = CHIP;
    await H.madReproProcess();
    expect(envios).toHaveLength(0);
    const inf = document.getElementById('repro-report').textContent;
    expect(inf).toContain(CHIP);
    // 7a (2026-09-24): dice el HECHO —la fecha no es de la hembra de hoy— sin nombrar el chip reciclado.
    expect(inf).toContain('todavía no era de la hembra que lo lleva hoy');
    expect(inf).not.toMatch(/recicl/i);
  });

  it('🔴 un traslado anterior a su ingreso tampoco, y el informe lo nombra', async () => {
    H.setLecturas({ [S.matriz]: [VIEJA, NUEVA], [S.bitacora]: [], [S.transfer]: [{ 'TR-ID': 'TR-000001', 'Trovan ID': 'X' }] });
    caja('rc-transfer').innerHTML = H._reproTransferHTML();
    document.getElementById('repro-t-fecha').value = '2026-07-30';
    document.getElementById('repro-t-osala').value = 'S3';
    document.getElementById('repro-t-otanque').value = 'T4';
    document.querySelector('#repro-t-dests .repro-dest-sala').value = 'S6';
    document.querySelector('#repro-t-dests .repro-dest-tanque').value = 'T2';
    document.querySelector('#repro-t-dests .repro-dest-codes').value = CHIP;
    await H.madReproTransfer();
    expect(envios).toHaveLength(0);
    const inf = document.getElementById('repro-t-report').textContent;
    expect(inf).toContain(CHIP);
    // 7a (2026-09-24): dice el HECHO —la fecha no es de la hembra de hoy— sin nombrar el chip reciclado.
    expect(inf).toContain('todavía no era de la hembra que lo lleva hoy');
    expect(inf).not.toMatch(/recicl/i);
  });
});

/* 🔴 b (2026-09-24) · INDEX (8) LEE LAS FECHAS, Y LA MORTALIDAD ATRASADA DE LA ANTERIOR YA NO VA A LA NUEVA. index (8) no
   tiene el store del tablero: su MATRIZ es SIEMPRE la lectura de Google, y ésa no pedía «Fecha ingreso» ni «Fecha
   muerte» (del 14-09 al 24-09, porque costaban 10×; P15 lo arregló en el GAS). Sin ellas, `antesDeSuIngreso` no tenía
   qué mirar: el evento iba a la vigente —viva— y una mortalidad la marcaba muerta. Este bloque arranca el motor SIN
   store, como index (8), y su GAS simulado PROYECTA como el de verdad: devuelve sólo las columnas pedidas en `cols`
   (2026-09-22: un simulador que devolvía la fila entera le daba a la lectura fechas que en producción no tenía). */
describe('🔴 b · sin store (index (8)), la lectura trae las FECHAS y la mortalidad atrasada de la anterior no va a la nueva', () => {
  /* La anterior muere el 06-09, DESPUÉS del ingreso de la nueva (01-08): el ingreso es del lote, no del chip, y hasta
     su muerte el chip es suyo. Es el único caso en el que «la vigente» y «la de ese día» no coinciden. */
  const ANTERIOR = { ...VIEJA, 'Fecha muerte': '2026-09-06' };
  const gasQueProyecta = (filas) => (url) => {
    const cols = String(new URL(url).searchParams.get('cols') || '').split(',').map((c) => c.trim()).filter(Boolean);
    const rows = (decodeURIComponent(url).includes('MATRIZ') ? filas : [])
      .map((o) => (cols.length ? Object.fromEntries(cols.filter((c) => c in o).map((c) => [c, o[c]])) : o));
    return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true, rows }) };
  };
  const mortalidad = async (fecha) => {
    caja('rc-eventos').innerHTML = H._reproEventosHTML();
    document.getElementById('repro-fecha').value = fecha;
    document.getElementById('repro-tipo').value = 'Mortalidad';
    document.getElementById('repro-codes').value = CHIP;
    await H.madReproProcess();
    return document.getElementById('repro-report').textContent;
  };
  const matriz = () => envios.find((p) => p.sheetName === S.matriz);
  beforeEach(() => {
    localStorage.removeItem('larv4_mad_matriz');
    H.setLecturas({});                                   // nada leído: la MATRIZ sale de Google, como en index (8)
    lecturaRows = gasQueProyecta([ANTERIOR, NUEVA]);
  });

  it('🔴 la lectura de la MATRIZ pide «Fecha ingreso» y «Fecha muerte»', async () => {
    await H._reproEnsureMatrix(true);
    const url = pedidas.find((u) => u.includes('p=rows') && decodeURIComponent(u).includes('MATRIZ'));
    const cols = new URL(url).searchParams.get('cols').split(',');
    expect(cols).toContain('Fecha ingreso');
    expect(cols).toContain('Fecha muerte');
  });

  it('🔴 la mortalidad del día en que murió la anterior NO marca muerta a la nueva: es de la anterior, y se dice', async () => {
    const inf = await mortalidad('2026-09-06');
    expect(matriz(), 'ninguna fila de la MATRIZ: la nueva sigue viva').toBeUndefined();
    expect(envios).toHaveLength(0);
    expect(inf).toContain('todavía no era de la hembra que lo lleva hoy');   // 7a: sin «hembra anterior» ni «reciclado»
    expect(inf).not.toMatch(/recicl/i);
    expect(inf).toContain(CHIP);
  });

  it('el fixture ejerce algo: la del día SIGUIENTE ya es de la nueva, y la marca muerta', async () => {
    await mortalidad('2026-09-07');
    const m = matriz();
    expect([m.rows[0][m.headers.indexOf('Lote')], m.rows[0][m.headers.indexOf('Estado')]]).toEqual(['L20', 'Muerto']);
  });
});

describe('♻ Consulta · cada hembra de un chip, por separado', () => {
  const BIT = [
    { 'Trovan ID': CHIP, 'Fecha': '2026-06-01', 'Tipo': 'Desove' },
    { 'Trovan ID': CHIP, 'Fecha': '2026-08-10', 'Tipo': 'Desove' },
  ];
  const trazar = (id) => {
    caja('rc-consulta').innerHTML = H._reproConsultaHTML();
    document.getElementById('repro-trace-id').value = id;
    H.madReproTrace();
    return document.getElementById('repro-trace-out').textContent;
  };

  it('🔴 la matriz de desoves da una fila por hembra', () => {
    H.setLecturas({ [S.matriz]: [VIEJA, NUEVA], [S.bitacora]: BIT, [S.transfer]: [] });
    const h = H._reproConsultaHTML();
    expect(h).toContain(CHIP + '·2026-01-05');
    expect(h).toContain('2 hembra(s)');
  });

  it('🔴 la trazabilidad es la de la hembra que lleva hoy el chip, y nombra a la anterior', () => {
    H.setLecturas({ [S.matriz]: [VIEJA, NUEVA], [S.bitacora]: BIT, [S.transfer]: [] });
    const t = trazar(CHIP);
    expect(t).toContain('Vivo');
    expect(t).toContain('2026-08-10');
    expect(t).not.toContain('2026-06-01');
    expect(t).toContain('reciclado');
    expect(t).toContain('2026-01-05');                 // la hembra anterior: su ingreso
    expect(t).toContain('L12');                        // y su lote
    // 2026-09-22 · «desde el», no «desde su ingreso el»: si la anterior murió después, el chip es suyo desde el día siguiente.
    expect(t).toContain('esta hembra lo lleva desde el 2026-08-01');
  });

  it('sin fechas en la lectura no se puede partir, y lo dice', () => {
    // Una lectura SIN las fechas: la cuaterna y la ubicación (hasta el 2026-09-24 era la del GAS; desde ese día las pide,
    // y esto es una fila con las fechas en blanco). 2026-09-22: aquí iban 4, sin la cuaterna, y las dos hembras se
    // fundían en una, así que la matriz de desoves no se ejercía sin fechas.
    const sinF = (o) => ({ 'Trovan ID': o['Trovan ID'], 'Piscina': o['Piscina'], 'Código genético': o['Código genético'], 'Lote': o['Lote'],
      'Sala actual': o['Sala actual'], 'Tanque actual': o['Tanque actual'], 'Estado': o['Estado'] });
    H.setLecturas({ [S.matriz]: [sinF(VIEJA), sinF(NUEVA)], [S.bitacora]: BIT, [S.transfer]: [] });
    // 🔴 La matriz de desoves no parte el chip: una fila con su nombre, no la de «chip·#1» (la primera hembra de la hoja).
    const h = H._reproConsultaHTML();
    expect(h).toContain('1 hembra(s)');
    expect(h).not.toContain(CHIP + '·#1');
    const t = trazar(CHIP);
    expect(t).toContain('2026-06-01');
    expect(t).toContain('2026-08-10');
    expect(t).toContain('fechas');
  });

  it('un chip de una sola hembra se traza como siempre, sin avisos de reciclaje', () => {
    H.setLecturas({ [S.matriz]: [VIVA], [S.bitacora]: [{ 'Trovan ID': '0007218CCC', 'Fecha': '2026-03-01', 'Tipo': 'Desove' }], [S.transfer]: [] });
    const t = trazar('0007218CCC');
    expect(t).toContain('2026-03-01');
    expect(t).not.toContain('reciclado');
  });
});

/* 🔴 RD1 (2026-09-16) · LA MATRIZ DICE QUIÉN ES CADA TROVAN, y desde que su llave es la cuaterna no hay
   traslado sin ella: la fila iría sin piscina, código ni lote y la hoja ganaría una fila suelta. Con Google
   caído se trabaja con la copia local, que por eso tiene que guardar la identidad. */
describe('🔴 RD1 · sin la MATRIZ no hay traslado, y la copia local lleva la identidad', () => {
  const pegarTraslado = () => {
    caja('rc-transfer').innerHTML = H._reproTransferHTML();
    document.getElementById('repro-t-fecha').value = '2026-09-12';
    document.getElementById('repro-t-osala').value = 'S3';
    document.getElementById('repro-t-otanque').value = 'T4';
    document.querySelector('#repro-t-dests .repro-dest-sala').value = 'S9';
    document.querySelector('#repro-t-dests .repro-dest-tanque').value = 'T9';
    document.querySelector('#repro-t-dests .repro-dest-codes').value = CHIP;
  };
  const googleCaido = () => { throw new Error('Google no respondió en 30 s'); };
  beforeEach(() => { localStorage.removeItem('larv4_mad_matriz'); H.setLecturas({}); });

  it('🔴 sin MATRIZ (Google caído y sin copia) no se envía nada, se dice por qué y lo pegado se queda', async () => {
    lecturaRows = googleCaido;
    pegarTraslado();
    await H.madReproTransfer();
    expect(envios).toHaveLength(0);
    const err = avisos.filter((a) => a.tipo === 'err').map((a) => a.msg).join(' | ');
    expect(err).toContain('no se pudo leer la MATRIZ');                        // E (09-24): sin «Maduración» ni «token»
    expect(err).toContain('Google no respondió en 30 s');                    // el motivo REAL
    // y no se sigue: pedir el historial con Google caído serían otros dos intentos de espera para nada
    expect(pedidas.filter((u) => decodeURIComponent(u).includes('Transferencias'))).toEqual([]);
    expect(document.querySelector('#repro-t-dests .repro-dest-codes').value).toBe(CHIP);
  }, 15000);

  it('🔴 con Google caído, el traslado sale de la COPIA LOCAL y la fila de la MATRIZ lleva la cuaterna', async () => {
    // 1 · una lectura buena deja la copia…
    lecturaRows = (url) => ({ ok: true, status: 200, text: async () => JSON.stringify({ ok: true,
      rows: decodeURIComponent(url).includes('MATRIZ') ? [VIEJA, NUEVA] : [] }) });
    await H._reproEnsureMatrix(true);
    // 2 · …Google deja de responder y lo leído en memoria ya no está (otra sesión, el mismo dispositivo)
    lecturaRows = googleCaido;
    H.setLecturas({});
    pegarTraslado();
    await H.madReproTransfer();
    const m = envios.find((p) => p.sheetName === S.matriz);
    expect(m).toBeTruthy();
    const v = (h) => m.rows[0][m.headers.indexOf(h)];
    expect([v('Trovan ID'), v('Piscina'), v('Código genético'), v('Lote'), v('Sala actual')]).toEqual([CHIP, 'P9', 'G07', 'L20', 'S9']);
    localStorage.removeItem('larv4_mad_matriz');
  }, 15000);
});

/* 🔴 R5 (2026-09-18) · UN CHIP QUE LLEVAN DOS VIVAS YA NO SE QUEDA SIN SALIDA. D17 sigue sin dejar que el sistema
   elija, pero la app ofrece las dos hembras y registra a la que elija el usuario —y SÓLO esos chips: nada de lo que
   ya salió se repite, y un traslado conserva su TR-ID—. Aquí se prueba con el motor entero, que es donde vive el
   selector; la regla (qué elección vale) la prueba reproductivo.data.test.js. */
describe('🔴 R5 · con dos hembras vivas en un chip, elige el USUARIO', () => {
  const VIVA_A = Object.assign({}, NUEVA);                                   // P9 · G07 · L20, en S3/T4
  const VIVA_B = Object.assign({}, NUEVA, { 'Número': '32', 'Piscina': 'P3', 'Código genético': 'G11', 'Lote': 'L44',
    'Sala actual': 'S8', 'Tanque actual': 'T2' });                            // la vigente (más abajo en la hoja)
  const radio = (caja, lote) => [...document.querySelectorAll('#' + caja + ' .repro-elegir input[type="radio"]')]
    .find((r) => r.parentElement.textContent.includes(lote));
  const valor = (p, h) => p.rows[0][p.headers.indexOf(h)];
  /* Pulsa el botón como lo haría el navegador: con la marca que lleva ESCRITA en su onclick. Llamar al handler a mano
     sin ella se saltaría justo lo que ata el botón al pendiente del que se pintó. */
  const marcaDe = (caja) => {
    const m = /^madReproRegistrarElegidas\((\d+)\)$/.exec(document.querySelector('#' + caja + ' .repro-elegir button').getAttribute('onclick'));
    expect(m, 'el botón tiene que estar CABLEADO, con la marca de su pendiente').toBeTruthy();
    return Number(m[1]);
  };
  const pulsar = (caja) => H.madReproRegistrarElegidas(marcaDe(caja));
  const procesarEvento = async (tipo) => {
    caja('rc-eventos').innerHTML = H._reproEventosHTML();
    document.getElementById('repro-fecha').value = '2026-09-12';
    document.getElementById('repro-tipo').value = tipo;
    document.getElementById('repro-codes').value = CHIP;
    await H.madReproProcess();
  };

  it('🔴 evento: no se registra solo, se OFRECEN las dos, y al elegir va a la elegida', async () => {
    H.setLecturas({ [S.matriz]: [VIVA_A, VIVA_B], [S.bitacora]: [], [S.transfer]: [] });
    await procesarEvento('Mortalidad');
    expect(envios, 'D17: el sistema no elige').toHaveLength(0);
    expect(document.querySelectorAll('#repro-report .repro-elegir input[type="radio"]')).toHaveLength(2);
    radio('repro-report', 'L20').checked = true;                              // la A, que NO es la vigente
    await pulsar('repro-report');
    const m = envios.find((p) => p.sheetName === S.matriz), b = envios.find((p) => p.sheetName === S.bitacora);
    expect([valor(m, 'Lote'), valor(m, 'Estado')]).toEqual(['L20', 'Muerto']);
    expect([valor(b, 'Sala'), valor(b, 'Tanque')], 'la Bitácora lleva la ubicación de la ELEGIDA').toEqual(['S3', 'T4']);
    expect(document.querySelector('#repro-report .repro-elegir'), 'registrada, ya no hay nada que elegir').toBeNull();
  });

  it('🔴 sin marcar ninguna no se envía nada, y se dice', async () => {
    H.setLecturas({ [S.matriz]: [VIVA_A, VIVA_B], [S.bitacora]: [], [S.transfer]: [] });
    await procesarEvento('Desove');
    await pulsar('repro-report');
    expect(envios).toHaveLength(0);
    expect(avisos[avisos.length - 1].msg).toContain('Marca de qué hembra');
  });

  /* 🔴 2026-10-04 (auditoría final) · los elegidos salían de la lista AUNQUE el envío fallara, y este registro no guarda
     copia en el dispositivo: había que volver a teclearlos. Ahora sólo salen si el envío llegó o quedó en la cola. */
  const okPost = async (payload) => { envios.push(payload); return true; };
  it('🔴 si el envío FALLA de verdad, la elección sigue a la vista para reintentar, y el reintento registra', async () => {
    H.setLecturas({ [S.matriz]: [VIVA_A, VIVA_B], [S.bitacora]: [], [S.transfer]: [] });
    await procesarEvento('Mortalidad');
    radio('repro-report', 'L20').checked = true;
    H.setPost(async (payload, url, opts) => { if (opts) { opts.outcome = 'rejected'; opts.gasMessage = 'Hoja no permitida'; } return false; });
    try { await pulsar('repro-report'); } finally { H.setPost(okPost); }
    expect(envios, 'no llegó nada').toHaveLength(0);
    expect(document.querySelector('#repro-report .repro-elegir'), 'falló: el elegido tiene que seguir para reintentar').not.toBeNull();
    radio('repro-report', 'L20').checked = true;
    await pulsar('repro-report');
    expect(envios.find((x) => x.sheetName === S.matriz), 'el reintento registra').toBeTruthy();
    expect(document.querySelector('#repro-report .repro-elegir'), 'registrada, ya no hay nada que elegir').toBeNull();
  });

  it('en la COLA el envío está a salvo: la elección sale de la lista, como si hubiera llegado', async () => {
    H.setLecturas({ [S.matriz]: [VIVA_A, VIVA_B], [S.bitacora]: [], [S.transfer]: [] });
    await procesarEvento('Mortalidad');
    radio('repro-report', 'L20').checked = true;
    H.setPost(async (payload, url, opts) => { if (opts) opts.outcome = 'queued'; return false; });
    try { await pulsar('repro-report'); } finally { H.setPost(okPost); }
    expect(document.querySelector('#repro-report .repro-elegir')).toBeNull();
  });

  it('🔴 el botón sólo vale para el pendiente del que se PINTÓ', async () => {
    /* La carrera real: un traslado que termina de leer sus hojas con el técnico ya en Eventos reemplaza el pendiente
       sin repintar ese informe. Aquí el reemplazo lo hace un segundo proceso: el botón del primero (una MORTALIDAD)
       no puede acabar registrando lo del segundo (un DESOVE). */
    H.setLecturas({ [S.matriz]: [VIVA_A, VIVA_B], [S.bitacora]: [], [S.transfer]: [] });
    await procesarEvento('Mortalidad');
    const vieja = marcaDe('repro-report');
    await procesarEvento('Desove');
    radio('repro-report', 'L20').checked = true;
    await H.madReproRegistrarElegidas(vieja);
    expect(envios, 'el botón viejo no registra nada').toHaveLength(0);
    expect(avisos[avisos.length - 1].msg).toContain('ya no está vigente');
    await pulsar('repro-report');                                              // control: el de ahora sí registra
    expect(valor(envios.find((p) => p.sheetName === S.bitacora), 'Tipo')).toBe('Desove');
  });

  it('🔴 se registra la hembra que se VIO, aunque la MATRIZ se relea en otro orden', async () => {
    H.setLecturas({ [S.matriz]: [VIVA_A, VIVA_B], [S.bitacora]: [], [S.transfer]: [] });
    await procesarEvento('Mortalidad');
    radio('repro-report', 'L20').checked = true;                              // la A, pintada la PRIMERA
    H.setLecturas({ [S.matriz]: [VIVA_B, VIVA_A], [S.bitacora]: [], [S.transfer]: [] });   // relectura: B primero
    await pulsar('repro-report');
    expect(valor(envios.find((p) => p.sheetName === S.matriz), 'Lote'), 'muere la que se marcó, no la que quedó primera').toBe('L20');
  });

  it('🔴 traslado: no mueve a la vigente; al elegir mueve ESA, con el mismo TR-ID y sólo ese chip', async () => {
    H.setLecturas({ [S.matriz]: [VIVA_A, VIVA_B, VIVA], [S.bitacora]: [], [S.transfer]: [{ 'TR-ID': 'TR-000007', 'Trovan ID': 'X' }] });
    caja('rc-transfer').innerHTML = H._reproTransferHTML();
    document.getElementById('repro-t-fecha').value = '2026-09-12';
    document.getElementById('repro-t-osala').value = 'S3';
    document.getElementById('repro-t-otanque').value = 'T4';
    document.querySelector('#repro-t-dests .repro-dest-sala').value = 'S6';
    document.querySelector('#repro-t-dests .repro-dest-tanque').value = 'T2';
    document.querySelector('#repro-t-dests .repro-dest-codes').value = CHIP;
    await H.madReproTransfer();
    expect(envios, 'D17 también en el traslado: no se movió a la vigente').toHaveLength(0);
    radio('repro-t-report', 'L20').checked = true;
    await pulsar('repro-t-report');
    const m = envios.find((p) => p.sheetName === S.matriz), t = envios.find((p) => p.sheetName === S.transfer);
    expect([valor(m, 'Lote'), valor(m, 'Sala actual'), valor(m, 'Tanque actual')]).toEqual(['L20', 'S6', 'T2']);
    expect([valor(t, 'TR-ID'), valor(t, 'Trovan ID')]).toEqual(['TR-000008', CHIP]);
    expect(t.rows, 'sólo el chip elegido').toHaveLength(1);
  });

  it('🔴 el ALTA avisa de que el chip ya lo lleva una hembra VIVA', async () => {
    H.setLecturas({ [S.matriz]: [VIVA_A], [S.bitacora]: [], [S.transfer]: [] });
    teclearAlta('2026-09-10', [[CHIP, 'P4', 'G09', 'L33', 'S2', 'T8']]);
    await H.madReproAltaBatch();
    expect(envios, 'entra igual: la identidad es la cuaterna').toHaveLength(1);
    /* Dos aserciones y no una: el chip del resumen y el renglón de detalle dicen los dos «hembra VIVA», así que con un
       solo `toContain` se podía apagar cualquiera de los dos y la prueba seguía en verde (lo mismo que cazó E07/E10). */
    expect(informeAlta()).toContain('con el chip de una hembra VIVA');          // el chip del resumen
    expect(informeAlta()).toContain('te pedirá elegir de cuál es');            // el renglón de detalle
  });
});

/* 🔴 1a (2026-09-21) · EL CHIP RECICLADO VA A LA HEMBRA NUEVA AUNQUE LA COPIA EN USO SEA DE ANTES DE SU ALTA.
   Lo reportó el usuario: «si registro algún microchip reciclado para otro lote, piscina y código, no lo permite porque
   ya da por muerto». Medido con la librería real: con una MATRIZ anterior al alta de la nueva, el desove salía «ya
   muerta» y la mortalidad —peor— marcaba OTRA VEZ a la anterior, con su ubicación vieja, y dejaba viva a la nueva sin un
   aviso. En producción la copia vieja es el store del tablero (se recarga cada minuto, pero no mientras se teclea), lo
   leído antes en la sesión o la copia local. Decisión del usuario: confirmar con la hoja SÓLO cuando hay dudas. */
describe('🔴 1a · el chip reciclado va a la hembra NUEVA aunque la copia en uso sea anterior a su alta', () => {
  const FRESCA = [VIEJA, NUEVA];
  const hoja = (filas) => (url) => ({ ok: true, status: 200, text: async () => JSON.stringify({ ok: true,
    rows: decodeURIComponent(url).includes('MATRIZ') ? filas : [] }) });
  const googleCaido = () => { throw new Error('Failed to fetch'); };
  const lecturasMatriz = () => pedidas.filter((u) => u.includes('p=rows') && decodeURIComponent(u).includes('MATRIZ')).length;
  const evento = async (tipo, fecha = '2026-09-10', codes = CHIP) => {
    caja('rc-eventos').innerHTML = H._reproEventosHTML();
    document.getElementById('repro-fecha').value = fecha;
    document.getElementById('repro-tipo').value = tipo;
    document.getElementById('repro-codes').value = codes;
    await H.madReproProcess();
    return document.getElementById('repro-report').textContent;
  };
  const traslado = async (oSala, oTanque) => {
    caja('rc-transfer').innerHTML = H._reproTransferHTML();
    document.getElementById('repro-t-fecha').value = '2026-09-12';
    document.getElementById('repro-t-osala').value = oSala;
    document.getElementById('repro-t-otanque').value = oTanque;
    document.querySelector('#repro-t-dests .repro-dest-sala').value = 'S9';
    document.querySelector('#repro-t-dests .repro-dest-tanque').value = 'T9';
    document.querySelector('#repro-t-dests .repro-dest-codes').value = CHIP;
    await H.madReproTransfer();
    return document.getElementById('repro-t-report').textContent;
  };
  const bitacora = () => envios.find((p) => p.sheetName === S.bitacora);
  const matriz = () => envios.find((p) => p.sheetName === S.matriz);
  const celda = (p, h) => p.rows[0][p.headers.indexOf(h)];
  beforeEach(() => {
    localStorage.removeItem('larv4_mad_matriz');
    window.__rgLib.reproStoreVersion = undefined;
    H.setLecturas({ [S.matriz]: [VIEJA], [S.bitacora]: [], [S.transfer]: [] });   // la copia en uso NO sabe de la nueva
  });

  it('🔴 desove: se confirma con la hoja y va a la NUEVA, con su ubicación (antes: «ya muerta»)', async () => {
    lecturaRows = hoja(FRESCA);
    const inf = await evento('Desove');
    expect(lecturasMatriz()).toBe(1);
    expect(bitacora().rows.map((r) => [r[0], r[3], r[4]])).toEqual([[CHIP, 'S3', 'T4']]);
    expect(inf).not.toContain('ya muerta');
  });

  it('🔴 mortalidad: marca muerta a la NUEVA, no otra vez a la anterior', async () => {
    lecturaRows = hoja(FRESCA);
    await evento('Mortalidad');
    const m = matriz();
    expect([celda(m, 'Piscina'), celda(m, 'Código genético'), celda(m, 'Lote'), celda(m, 'Estado')]).toEqual(['P9', 'G07', 'L20', 'Muerto']);
    expect(celda(bitacora(), 'Sala')).toBe('S3');
  });

  it('🔴 un chip NUEVO (no reciclado) dado de alta después de la copia tampoco sale «no está en la MATRIZ»', async () => {
    const OTRO = { 'Trovan ID': '000721BBB1', 'Piscina': 'P3', 'Código genético': 'G03', 'Lote': 'L30', 'Sala actual': 'S2',
      'Tanque actual': 'T5', 'Estado': 'Vivo', 'Fecha ingreso': '2026-09-01' };
    lecturaRows = hoja([VIEJA, OTRO]);
    const inf = await evento('Desove', '2026-09-10', '000721BBB1');
    expect(lecturasMatriz()).toBe(1);
    expect(bitacora().rows[0][3]).toBe('S2');
    expect(inf).not.toContain('no está(n) en la MATRIZ');
  });

  it('sin dudas no se relee nada: un lote que la copia ya resuelve no paga ninguna lectura', async () => {
    H.setLecturas({ [S.matriz]: FRESCA, [S.bitacora]: [], [S.transfer]: [] });
    lecturaRows = googleCaido;                     // si leyera, fallaría
    const inf = await evento('Desove');
    expect(lecturasMatriz()).toBe(0);
    expect(bitacora().rows[0][3]).toBe('S3');
    expect(inf).not.toContain('sin confirmar');
  });

  it('🔴 con Google caído no se confirma: el desove no sale, y el informe dice «sin confirmar», no «ya muerta»', async () => {
    lecturaRows = googleCaido;
    const inf = await evento('Desove');
    expect(envios).toHaveLength(0);
    /* Dos aserciones: la etiqueta del resumen y el renglón de detalle lo dicen los dos, y con una sola se podía apagar
       cualquiera de ellos (la lección de E07/E10 de este mismo banco). */
    expect(inf).toContain('sin confirmar con la hoja');
    expect(inf).toContain('Sin confirmar con «Maduración MATRIZ»');
    expect(inf).toContain('cuando Google responda: ' + CHIP);
    expect(inf).not.toContain('ya muerta');
  }, 15000);

  it('🔴 con Google caído, una mortalidad NO se manda a la hembra muerta de la copia', async () => {
    lecturaRows = googleCaido;
    const inf = await evento('Mortalidad');
    expect(envios).toHaveLength(0);                // antes: una fila para la anterior (L12) y su ubicación vieja
    expect(inf).toContain('sin confirmar');
  }, 15000);

  it('una muerta DE VERDAD (la hoja lo confirma) sigue siendo «ya muerta», tras una sola lectura', async () => {
    lecturaRows = hoja([VIEJA]);
    const inf = await evento('Desove');
    expect(lecturasMatriz()).toBe(1);
    expect(envios).toHaveLength(0);
    expect(inf).toContain('ya muerta');
    expect(inf).not.toContain('sin confirmar');
  });

  it('lo confirmado hace nada no se vuelve a leer… salvo que la MATRIZ haya cambiado después', async () => {
    lecturaRows = hoja([VIEJA]);
    await evento('Desove');
    await evento('Desove');
    expect(lecturasMatriz()).toBe(1);             // la duda que queda es de verdad
    teclearAlta('2026-09-11', [[CHIP, 'P5', 'G05', 'L55', 'S4', 'T2']]);
    await H.madReproAltaBatch();                  // una hembra NUEVA con ese chip
    lecturaRows = hoja([VIEJA, { ...NUEVA, 'Piscina': 'P5', 'Código genético': 'G05', 'Lote': 'L55', 'Sala actual': 'S4', 'Tanque actual': 'T2' }]);
    envios.length = 0;
    await evento('Desove', '2026-09-12');
    expect(lecturasMatriz()).toBe(2);             // el alta invalida la lectura anterior
    expect(bitacora().rows[0][3]).toBe('S4');
  });

  it('🔴 MCP: con el store del tablero anterior al alta, manda lo leído de la hoja… hasta que el tablero se recarga', async () => {
    const V1 = { version: 1 }, V2 = { version: 2 };
    let version = V1, delStore = [VIEJA];
    window.__rgLib.reproReadSheet = (h) => (h === S.matriz ? delStore : []);
    window.__rgLib.reproStoreVersion = () => version;
    lecturaRows = hoja(FRESCA);
    await evento('Desove');
    expect(lecturasMatriz()).toBe(1);
    expect(bitacora().rows[0][3]).toBe('S3');
    envios.length = 0;
    await evento('Desove', '2026-09-11');         // sin dudas ya: manda lo leído, no el store viejo
    expect(lecturasMatriz()).toBe(1);
    expect(bitacora().rows[0][3]).toBe('S3');
    version = V2;                                 // el tablero se recarga, ya con la nueva (y movida)
    delStore = [VIEJA, { ...NUEVA, 'Sala actual': 'S8' }];
    envios.length = 0;
    await evento('Desove', '2026-09-12');
    expect(bitacora().rows[0][3]).toBe('S8');     // vuelve a mandar el store
    expect(lecturasMatriz()).toBe(1);
  });

  it('la confirmación LEE aunque la Consulta esté cargando (y no pida la MATRIZ: el store del tablero ya la trae)', async () => {
    window.__rgLib.reproReadSheet = (h) => (h === S.matriz ? [VIEJA] : []);
    window.__rgLib.reproStoreVersion = () => 'v1';
    lecturaRows = hoja(FRESCA);
    const carga = H._reproLoadSheets(true);      // la Consulta, EN VUELO
    await evento('Desove');
    await carga;
    expect(lecturasMatriz()).toBe(1);
    expect(bitacora().rows[0][3]).toBe('S3');
  });

  it('🔴 traslado: la copia vieja no conoce a la nueva; se confirma y se mueve a la NUEVA', async () => {
    lecturaRows = hoja(FRESCA);
    await traslado('S3', 'T4');
    const m = matriz();
    expect([celda(m, 'Piscina'), celda(m, 'Código genético'), celda(m, 'Lote'), celda(m, 'Sala actual')]).toEqual(['P9', 'G07', 'L20', 'S9']);
  });

  it('un chip con DOS vivas no es una duda: no se relee ni sale «sin confirmar» (se le pide elegir, R5)', async () => {
    const OTRA = { ...NUEVA, 'Piscina': 'P6', 'Código genético': 'G06', 'Lote': 'L66', 'Sala actual': 'S7', 'Tanque actual': 'T7' };
    H.setLecturas({ [S.matriz]: [NUEVA, OTRA], [S.bitacora]: [], [S.transfer]: [] });
    lecturaRows = googleCaido;                     // si leyera, fallaría y lo diría
    const inf = await traslado('S3', 'T4');       // el origen de UNA de las dos: la «vigente» puede ser la otra
    expect(lecturasMatriz()).toBe(0);
    expect(inf).not.toContain('sin confirmar');
    expect(inf).toContain('DOS hembras vivas');
  });

  it('🔴 traslado con Google caído: no se mueve a la hembra que la copia da por muerta', async () => {
    lecturaRows = googleCaido;
    const inf = await traslado('S1', 'T1');       // el origen de la ANTERIOR: sin el arreglo, la movía a ella
    expect(envios).toHaveLength(0);
    expect(inf).toContain('sin confirmar con la hoja');
    expect(inf).toContain('Sin confirmar con «Maduración MATRIZ»');
    expect(inf).toContain('cuando Google responda: ' + CHIP);
  }, 15000);

  /* 🔴 1d (2026-09-22) · y si la hoja CONFIRMA que está muerta, el traslado no la mueve. Hasta hoy la movía: su origen
     era el declarado y el traslado no miraba el Estado (el evento sí). */
  it('🔴 1d · traslado de una muerta DE VERDAD (la hoja lo confirma): no se mueve, y el informe dice «ya muerta»', async () => {
    lecturaRows = hoja([VIEJA]);                    // la hoja sólo conoce a la anterior, muerta
    const inf = await traslado('S1', 'T1');         // desde su origen: antes de 1d, se movía
    expect(lecturasMatriz()).toBe(1);               // se confirmó con la hoja (1a)
    expect(envios).toHaveLength(0);
    expect(inf).toContain('1 ya muerta');
    expect(inf).toContain('Ya registradas como muertas (no se trasladan): ' + CHIP);
    expect(inf).not.toContain('sin confirmar');
  });

  /* 🔴 1c (2026-09-22) · SIN RED, NI EL INFORME NI LOS AVISOS CULPAN A GOOGLE. El mismo escenario de arriba (la copia en
     uso no conoce a la nueva) con el dispositivo sin red: se intenta UNA vez, y se dice «sin conexión a internet» y
     «cuando vuelva la conexión». Los reintentos, el tope y el aviso de la MATRIZ los prueba reproductivo.loader.test.js. */
  describe('1c · sin red', () => {
    const sinRed = () => { throw new TypeError('Failed to fetch'); };   // lo que da fetch sin respuesta ninguna
    /* E (2026-09-24, usuario) · lo que requiere atención —lo sin confirmar, la MATRIZ guardada en el equipo— ya no es un
       aviso aparte: va DENTRO del único aviso final de la acción. Se busca ahí, con las mismas exigencias. */
    const aviso = (texto) => (avisos.find((a) => a.msg.includes(texto)) || { msg: '' }).msg;
    beforeEach(() => { Object.defineProperty(navigator, 'onLine', { value: false, configurable: true }); });
    afterEach(() => { delete navigator.onLine; });

    it('🔴 evento: el informe y el aviso dicen «sin conexión a internet», sin reintentar ni culpar a Google', async () => {
      lecturaRows = sinRed;
      const inf = await evento('Desove');
      expect(envios).toHaveLength(0);
      expect(lecturasMatriz()).toBe(1);             // sin red, un intento
      expect(inf).toContain('Sin confirmar con «Maduración MATRIZ» (sin conexión a internet)');
      expect(inf).toContain('cuando vuelva la conexión: ' + CHIP);
      expect(inf).not.toContain('Google');
      expect(aviso('no se pudieron comprobar')).toContain('(sin conexión a internet)');
      expect(aviso('no se pudieron comprobar')).toContain('cuando vuelva la conexión');
      expect(aviso('no se pudieron comprobar')).not.toContain('Google');
    });

    it('🔴 traslado: lo mismo', async () => {
      lecturaRows = sinRed;
      const inf = await traslado('S1', 'T1');
      expect(envios).toHaveLength(0);
      expect(inf).toContain('Sin confirmar con «Maduración MATRIZ» (sin conexión a internet)');
      expect(inf).toContain('cuando vuelva la conexión: ' + CHIP);
      expect(inf).not.toContain('Google');
      expect(aviso('no se pudieron comprobar')).toContain('cuando vuelva la conexión');
      expect(aviso('no se pudieron comprobar')).not.toContain('Google');
    });

    it('🔴 con la copia local en uso, su aviso dice «sin conexión a internet»', async () => {
      const COLS = H._REPRO_MATRIZ_COLS;
      const fila = (o) => Object.fromEntries(COLS.map((c) => [c, o[c] ?? '']));
      localStorage.setItem('larv4_mad_matriz', JSON.stringify({ ts: Date.now() - 3600e3, cols: COLS, rows: [fila(VIEJA), fila(NUEVA)] }));
      H.setLecturas({});                            // nada leído aún: el evento tiene que ir a buscar la MATRIZ
      lecturaRows = sinRed;
      await evento('Desove');
      expect(aviso('Se usó la MATRIZ guardada')).toContain('(sin conexión a internet)');
      expect(aviso('Se usó la MATRIZ guardada')).not.toContain('Google');
      expect(bitacora().rows[0][3]).toBe('S3');     // y la copia, que ya conoce a la nueva, deja salir el desove
    });

    it('🔴 la Consulta sin red y sin datos lo dice, y no culpa al servidor de Google', async () => {
      H.setLecturas({});
      lecturaRows = sinRed;
      await H._reproLoadSheets(true);
      const html = H._reproConsultaHTML();
      expect(html).toContain('No se pudo leer el Sheet: sin conexión a internet');
      expect(html).not.toContain('servidor de Google');
    });

    it('con red, lo sin confirmar sigue diciendo «Google no respondió» (el control de lo de arriba)', async () => {
      delete navigator.onLine;
      lecturaRows = () => { throw new Error('Failed to fetch'); };   // como en 1a: 2 intentos, 1,5 s
      const inf = await evento('Desove');
      expect(inf).toContain('Sin confirmar con «Maduración MATRIZ» (Google no respondió)');
      expect(aviso('no se pudieron comprobar')).toContain('cuando Google responda');
    }, 15000);
  });
});

/* 🔴 2026-09-22 · ABRIR LA CONSULTA LEE CADA HOJA UNA VEZ. Lo destapó la validación en navegador: la primera apertura en
   una sesión lanzaba ~1 770 lecturas de CADA hoja a la vez contra Google. La carga pinta la Consulta al empezar, y
   pintarla pide la carga; como la promesa «en vuelo» se guardaba DESPUÉS de arrancar, cada repintado lanzaba otra carga,
   hasta desbordar la pila. En producción desde el 12-08: muy probablemente el «Failed to fetch» de 1c. Ninguna prueba lo
   veía: todas partían con la Bitácora ya leída, que es lo único que cortaba la cadena. */
describe('🔴 abrir la Consulta por primera vez lee cada hoja UNA vez', () => {
  it('una lectura por hoja, no una avalancha', async () => {
    H.setLecturas({});                                          // nada leído: la primera apertura de la sesión
    lecturaRows = () => ({ ok: true, status: 200, text: async () => JSON.stringify({ ok: true, rows: [] }) });
    try {
      H.madReproSub('consulta');
      await H._reproLoadSheets();                               // la carga en vuelo, la que haya
      const lecturas = (hoja) => pedidas.filter((u) => u.includes('p=rows') && decodeURIComponent(u).includes(hoja)).length;
      expect(lecturas('MATRIZ')).toBe(1);
      expect(lecturas('Bitácora')).toBe(1);
      expect(lecturas('Transferencias')).toBe(1);
    } finally {
      H.madReproSub('eventos');                                 // el resto de pruebas trabaja en Eventos
    }
  }, 30000);
});

/* 📊 2026-09-22 · LA CONSULTA NO TAPA LO QUE SÍ SE LEYÓ. Con la MATRIZ ilegible y sin copia local, pero la Bitácora
   leída, se enseña lo que hay con «Datos incompletos»; el error, sólo si no se leyó NADA. index (8) enseñaba el error
   y nada más, y el texto de «sin datos» era otro: el usuario pidió igualar las dos copias (las compara el verificador
   de paridad traduciendo la delegación). Aquí se fija lo que las dos tienen que hacer. */
describe('📊 Consulta · un fallo de lectura no tapa lo que sí se leyó', () => {
  const DESOVE = { 'Trovan ID': CHIP, 'Fecha': '2026-06-01', 'Tipo': 'Desove' };
  const lectura = (porHoja) => (url) => {
    const u = decodeURIComponent(url);
    const k = Object.keys(porHoja).find((h) => u.includes(h));
    if (k && porHoja[k] instanceof Error) throw porHoja[k];
    return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true, rows: k ? porHoja[k] : [] }) };
  };
  beforeEach(() => { localStorage.removeItem('larv4_mad_matriz'); H.setLecturas({}); });

  it('🔴 con la MATRIZ ilegible pero la Bitácora leída, enseña lo leído con «Datos incompletos»', async () => {
    lecturaRows = lectura({ MATRIZ: new Error('HTTP 500'), 'Bitácora': [DESOVE] });
    await H._reproLoadSheets(true);
    const html = H._reproConsultaHTML();
    expect(html).toContain('⚠ Datos incompletos — MATRIZ (HTTP 500)');
    expect(html).toContain('Matriz de desoves (1 hembra(s)');
    expect(html).not.toContain('No se pudo leer el Sheet');
  }, 15000);
  it('si no se leyó NADA, el error', async () => {
    lecturaRows = lectura({ MATRIZ: new Error('HTTP 500'), 'Bitácora': new Error('HTTP 500'), Transferencias: new Error('HTTP 500') });
    await H._reproLoadSheets(true);
    expect(H._reproConsultaHTML()).toContain('No se pudo leer el Sheet');
  }, 15000);
  it('con las hojas leídas y vacías, dice que aún no hay registros y qué hacer', () => {
    H.setLecturas({ [S.matriz]: [], [S.bitacora]: [], [S.transfer]: [] });
    const html = H._reproConsultaHTML();
    expect(html).toContain('Aún no hay registros en las hojas del reproductivo (MATRIZ / Bitácora)');
    expect(html).not.toContain('Crea las hojas');
  });
});

/* 📅 2026-09-22 · UNA FECHA POSTERIOR A HOY NO SE ENVÍA en el alta, el evento ni el traslado (decisión del usuario, tras
   94 altas grabadas con ingreso 29-09 en vez de 29-08). «Hoy» se calcula con el reloj, como lo calcula el motor: una
   fecha fija caducaría. Cada rechazo se prueba junto a su límite —HOY sí sale—, o un «>=» pasaría por bueno. */
describe('📅 alta, evento y traslado no admiten una fecha posterior a hoy', () => {
  const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const hoy = () => iso(new Date());
  const manana = () => { const d = new Date(); d.setDate(d.getDate() + 1); return iso(d); };
  const avisoFuturo = () => avisos.find((a) => a.msg.includes('posterior a hoy'));
  const evento = async (fecha) => {
    caja('rc-eventos').innerHTML = H._reproEventosHTML();
    document.getElementById('repro-fecha').value = fecha;
    document.getElementById('repro-tipo').value = 'Desove';
    document.getElementById('repro-codes').value = VIVA['Trovan ID'];
    await H.madReproProcess();
  };
  const traslado = async (fecha) => {
    caja('rc-transfer').innerHTML = H._reproTransferHTML();
    document.getElementById('repro-t-fecha').value = fecha;
    document.getElementById('repro-t-osala').value = 'S5';
    document.getElementById('repro-t-otanque').value = 'T1';
    document.querySelector('#repro-t-dests .repro-dest-sala').value = 'S6';
    document.querySelector('#repro-t-dests .repro-dest-tanque').value = 'T2';
    document.querySelector('#repro-t-dests .repro-dest-codes').value = VIVA['Trovan ID'];
    await H.madReproTransfer();
  };

  it('🔴 un desove con fecha de mañana no se envía, y el aviso dice por qué', async () => {
    await evento(manana());
    expect(envios).toHaveLength(0);
    expect(avisoFuturo().tipo).toBe('err');
    expect(avisoFuturo().msg).toContain(manana().split('-').reverse().join('/'));
  });
  it('con la fecha de HOY el desove sí sale: el límite es hoy, incluido', async () => {
    await evento(hoy());
    expect(avisoFuturo()).toBeUndefined();
    expect(envios.length).toBeGreaterThan(0);
  });
  it('🔴 un alta con ingreso de mañana no se envía', async () => {
    teclearAlta(manana(), [[CHIP, 'P4', 'G09', 'L33', 'S2', 'T8']]);
    await H.madReproAltaBatch();
    expect(envios).toHaveLength(0);
    expect(avisoFuturo().tipo).toBe('err');
  });
  it('un alta con ingreso de HOY sí sale', async () => {
    teclearAlta(hoy(), [[CHIP, 'P4', 'G09', 'L33', 'S2', 'T8']]);
    await H.madReproAltaBatch();
    expect(avisoFuturo()).toBeUndefined();
    expect(trovanes()).toEqual([CHIP]);
  });
  it('🔴 un traslado con fecha de mañana no se envía', async () => {
    await traslado(manana());
    expect(envios).toHaveLength(0);
    expect(avisoFuturo().tipo).toBe('err');
  });
  it('un traslado con fecha de HOY sí sale', async () => {
    await traslado(hoy());
    expect(avisoFuturo()).toBeUndefined();
    expect(envios.length).toBeGreaterThan(0);
  });
  it('los tres campos de fecha no ofrecen días posteriores a hoy, y el tope se renueva al enfocarlos', () => {
    caja('rc-eventos').innerHTML = H._reproEventosHTML();
    caja('rc-alta').innerHTML = H._reproAltaHTML();
    caja('rc-transfer').innerHTML = H._reproTransferHTML();
    for (const id of ['repro-fecha', 'repro-a-fecha', 'repro-t-fecha']) {
      const el = document.getElementById(id);
      expect(el.getAttribute('max'), id).toBe(hoy());
      // La app pasa días abierta: un tope fijado al pintar bloquearía HOY pasada la medianoche.
      expect(el.getAttribute('onfocus'), id).toBe('this.max=today()');
    }
  });
});

/* ── 7a (usuario, 2026-09-24) · LOS INFORMES TRAS CADA REGISTRO YA NO NOMBRAN EL CHIP RECICLADO ─────────────────
   «Esos códigos se van a repetir, pero con distintos individuos»: reutilizar un Trovan es lo normal. Se prueban TODAS
   las ramas que lo nombraban —fecha que no es de la hembra de hoy, sin confirmar con la hoja, sin fecha de ingreso—,
   en los dos informes, y que el HECHO se sigue diciendo. */
describe('7a · los informes de desoves, mortalidades y traslados no nombran el reciclaje', () => {
  const TODO = { processed: [], moved: [], notFound: [], alreadyDead: [], wrongLocation: [], invalidFormat: [], sinUbicacion: [],
    antesDelIngreso: ['CHIPA'], sinConfirmar: ['CHIPB'], sinFechaIngreso: ['CHIPC'], variasVivas: [] };

  it('🔴 desoves y mortalidades: dicen qué no se registró y por qué, sin «reciclado» ni «hembra anterior»', () => {
    caja('repro-report');
    H._madReproShowReport(Object.assign({}, TODO), [], 'Desove', true);
    const t = document.getElementById('repro-report').textContent;
    expect(t).toContain('todavía no era de la hembra que lo lleva hoy');
    expect(t).toContain('CHIPA');
    expect(t).toContain('puede no estar al día');
    expect(t).toContain('no tiene fecha de ingreso');
    expect(t).not.toMatch(/recicl/i);
    expect(t).not.toMatch(/hembra anterior|llevado varias/i);
  });

  it('🔴 traslados: lo mismo', () => {
    caja('repro-t-report');
    H._madReproShowTransferReport(Object.assign({}, TODO), 'TR-000009', true);
    const t = document.getElementById('repro-t-report').textContent;
    expect(t).toContain('todavía no era de la hembra que lo lleva hoy');
    expect(t).toContain('puede no estar al día');
    expect(t).not.toMatch(/recicl/i);
    expect(t).not.toMatch(/hembra anterior/i);
  });
});
