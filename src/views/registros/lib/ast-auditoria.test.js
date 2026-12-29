// @vitest-environment happy-dom
/* ============================================================
   AsT · 🧾 AUDITORÍA · siembra, transferencia y cosecha de una corrida (2026-10-03)

   Pedido del usuario: las planillas «AUDITORIAS (MES) Cxxx» como ficha del AsT, OTRO tipo de registro que el Despacho
   de Datos Larvicultura, reutilizando lo que se pueda. Decisiones del usuario: UNA hoja «Registro_Auditoria» con columna
   «Tipo» (una fila por evento, su ID fijo el último); facturada = 90 % PROPUESTO y editable (la excepción se marca); con
   transferencia, la cosecha se atribuye a los orígenes PROPORCIONAL a lo transferido (estimación rotulada); placa y
   tinas tecleadas en cada partida; el ingreso de reproductores tecleado en la siembra. Lo calculado no se guarda.
   Se ejerce la ficha REAL del motor (engine.js), como las demás pruebas de Registros. Datos FICTICIOS.
   ============================================================ */
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ENGINE = join(process.cwd(), 'public/registros/engine.js');
const SHELL = join(process.cwd(), 'src/views/registros/shell.html');
const EXPORTAR = ['AUD_SHEET', 'AUD_HEADERS', 'AUD_SIEMBRAS', 'AUD_DRAFT_KEY', 'audEntero', 'audDecimal', 'audFacturadaPropuesta',
  '_colaMarcaDe', 'audFacturada', 'audFacturadaEsExcepcion', 'audRowId', 'audSiguientePartida', 'audValidar', 'audFilas', 'buildAudPayload',
  'audResumen', 'renderAud', 'audCampo', 'audFila', 'audAgregarEl', 'audOtraPartidaEl', 'audQuitarEl', 'audGuardar', 'audNueva',
  'audAbrirEl', 'audBorrarEl', 'audPegar', 'madGridKey',   // punto 2 (2026-10-04) · pegar y teclado
  'audVaciarTablaEl', 'downloadAudPDF',   // punto 3 (2026-10-04) · 🧹 y 📄
  '_audPegadoFecha', 'today',   // auditoría de los puntos · fechas de las planillas
  '_audRaw', 'loadAud', 'syncAllPendingAud', '_saveSyncQueue', '_reconcileMark', 'AST_TABS', 'TAB_META'];
const H = {};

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
    + '\nH.poner=function(n,v){ eval(n+"=v"); };'
    + '\ntry{ H.olvidarModelo=function(){ _audModel=null; _audOrigen=null; }; }catch(_){}'
    + '\ntry{ H.olvidarOrigen=function(){ _audOrigen=null; }; }catch(_){}'
    + '\ntry{ H.modelo=function(){ return _audActual(); }; }catch(_){}\n})();';
  globalThis.__ENG = H;
  new Function('window', 'document', 'localStorage', 'globalThis', readFileSync(ENGINE, 'utf8') + epilogo)(
    window, document, globalThis.localStorage, globalThis,
  );
  H.setToast((m) => { H.ultimoAviso = m; });
});

beforeEach(() => {
  globalThis.localStorage.clear();
  H.olvidarModelo();
  window.confirm = () => true;
  H.renderAud();
});

const fp = () => document.getElementById('fp-auditoria');
const col = (h) => H.AUD_HEADERS.indexOf(h);
const SI = (o) => ({ siembra: '1ª', modulo: 'M04', tanque: '1', fecha: '2026-03-03', origen: 'Omarsa', guia: '1001', cantidad: '7,000,000',
  ton: '28', lote: 'ZZ', codigo: 'CG-PRUEBA.1G', fechaIng: '2026-01-21', guiasIng: '9001 - 9002', ...o });
const TR = (o) => ({ fecha: '2026-03-14', modulo: 'M04', tanque: '1', moduloDest: 'M04', tanqueDest: '1', cantidad: '', estadio: 'PL5', plg: '870', larvasPeq: '6', ...o });
const CO = (o) => ({ fecha: '2026-03-22', modulo: 'M04', tanque: '1', partida: 1, cantidad: '', ton: '', estadio: 'PL13', plg: '195', camaronera: 'Cachugrán',
  piscinas: '96', guia: '2001', guiaDespacho: '3001', facturada: '', tinas: '12', placa: 'GBA-1234', ...o });
const audit = (o) => ({ corrida: '901', modulo: 'M04', registrado: 'Ana', obs: '', siembras: [], transferencias: [], cosechas: [], ...o });

describe('Auditoría · la hoja «Registro_Auditoria»', () => {
  it('29 columnas: «Tipo» la primera y el ID la ÚLTIMA', () => {
    expect(H.AUD_SHEET).toBe('Registro_Auditoria');
    expect(H.AUD_HEADERS).toHaveLength(29);
    expect(H.AUD_HEADERS[0]).toBe('Tipo');
    expect(H.AUD_HEADERS[28]).toBe('ID');
    expect(new Set(H.AUD_HEADERS).size).toBe(29);
  });

  it('🔴 una fila por EVENTO, con su Tipo y su ID fijo; las Observaciones de la auditoría en todas', () => {
    const d = audit({ obs: 'nota', siembras: [SI({})], transferencias: [TR({ cantidad: '6,200,000' })], cosechas: [CO({ cantidad: '3,290,000' })] });
    const f = H.audFilas(d);
    expect(f).toHaveLength(3);
    expect(f.map((x) => x[col('Tipo')])).toEqual(['Siembra', 'Transferencia', 'Cosecha']);
    expect(f.map((x) => x[col('ID')])).toEqual(['AU-S-901-M04-t1-s1', 'AU-T-901-M04-t1-M04-t1', 'AU-C-901-M04-t1-p1']);
    expect(f.every((x) => x[col('Observaciones')] === 'nota' && x[col('Registrado por')] === 'Ana' && x[col('Corrida')] === '901')).toBe(true);
    expect(f[0][col('Cantidad')]).toBe(7000000);                        // sin separadores
    expect(f[0][col('Guías ingreso reproductores')]).toBe('9001 - 9002');
    expect(f[1][col('Tanque destino')]).toBe('1');
    expect(f[2][col('Cantidad facturada')], 'la propuesta: el 90 %').toBe(2961000);
    expect(H.buildAudPayload([{ data: d }])).toMatchObject({ sheetName: 'Registro_Auditoria', headers: H.AUD_HEADERS });
  });

  it('las cantidades admiten separadores; «TQ 1» es el tanque 1 y los del CIO conservan su letra', () => {
    expect(['6,300,000', '6.300.000', '6 300 000', '6300000'].map(H.audEntero)).toEqual([6300000, 6300000, 6300000, 6300000]);
    expect(H.audDecimal('3,5')).toBe(3.5);
    expect(H.audRowId('cosechas', audit({}), { modulo: 'M04', tanque: 'TQ 3', partida: 2 })).toBe('AU-C-901-M04-t3-p2');
    expect(H.audRowId('siembras', audit({}), { modulo: 'CIO', tanque: '1a', siembra: '2ª' })).toBe('AU-S-901-CIO-t1A-s2');
  });
});

describe('28-12 (punto 8) · las listas largas de guías y piscinas', () => {
  it('🔴 llegan enteras (se cortaban a 80 letras sin aviso)', () => {
    const guias = Array.from({ length: 20 }, (_, i) => 9000 + i).join(' - ');
    const f = H.audFilas(audit({ siembras: [SI({ guiasIng: guias })] }))[0];
    expect(guias.length).toBeGreaterThan(80);
    expect(f).toContain(guias);
  });
});

describe('Auditoría · la facturada', () => {
  it('🔴 vacía = el 90 % de la real; tecleada, la tecleada, y se marca si no es el 90 %', () => {
    expect(H.audFacturadaPropuesta('2,288,000')).toBe(2059200);
    expect(H.audFacturada({ cantidad: '2,288,000', facturada: '' })).toBe(2059200);
    expect(H.audFacturada({ cantidad: '2,840,000', facturada: '1,556,000' })).toBe(1556000);
    expect(H.audFacturadaEsExcepcion({ cantidad: '2,840,000', facturada: '1,556,000' })).toBe(true);
    expect(H.audFacturadaEsExcepcion({ cantidad: '2,288,000', facturada: '' })).toBe(false);
    expect(H.audFacturadaEsExcepcion({ cantidad: '2,288,000', facturada: '2059200' })).toBe(false);
  });
});

describe('Auditoría · la validación', () => {
  it('🔴 la cabecera, los campos de cada fila y las filas repetidas', () => {
    expect(H.audValidar(audit({ corrida: '', modulo: '' })).join(' ')).toContain('la corrida, el módulo');
    expect(H.audValidar(audit({})).join(' ')).toContain('al menos una siembra');
    expect(H.audValidar(audit({ siembras: [SI({ cantidad: '' })] })).join(' ')).toContain('Siembra 1');
    expect(H.audValidar(audit({ siembras: [SI({}), SI({})] })).join(' ')).toContain('ya tiene esa siembra');
    expect(H.audValidar(audit({ siembras: [SI({}), SI({ siembra: '2ª' })] }))).toEqual([]);   // otra siembra del mismo tanque: vale
    expect(H.audValidar(audit({ transferencias: [TR({ cantidad: '1', larvasPeq: '120' })] })).join(' ')).toContain('% larvas pequeñas');
    expect(H.audValidar(audit({ cosechas: [CO({ cantidad: '1' }), CO({ cantidad: '2' })] })).join(' ')).toContain('esa partida del tanque');
  });
});

describe('Auditoría · el resumen (calculado, no se envía)', () => {
  it('🔴 sin transferencias: la cosecha de cada tanque es suya; densidades con SUS toneladas; subtotales por siembra', () => {
    const d = audit({
      siembras: [SI({ tanque: '1' }), SI({ tanque: '2', siembra: '2ª', cantidad: '6,300,000', ton: '27' })],
      cosechas: [CO({ tanque: '1', cantidad: '3,300,000' }), CO({ tanque: '1', partida: 2, cantidad: '1,300,000', fecha: '2026-03-23' }),
        CO({ tanque: '2', cantidad: '5,265,000' })],
    });
    const r = H.audResumen(d);
    const t1 = r.tanques.find((t) => t.tanque === '1');
    expect(t1).toMatchObject({ sembrado: 7000000, densidad: 250, cosechado: 4600000, dias: 20, estimada: false });
    expect(t1.sob).toBeCloseTo(4600000 / 7000000, 9);
    expect(r.bloques.map((b) => [b.siembra, b.tanques, b.sembrado, b.cosechado])).toEqual([['1ª', 1, 7000000, 4600000], ['2ª', 1, 6300000, 5265000]]);
    expect(r.cosechados.find((c) => c.llave === 'M04·2').densidad).toBe(195);   // 5 265 000 / 27 t
    expect(r.estimada).toBe(false);
  });

  it('🔑 con transferencia: la cosecha de cada destino se reparte PROPORCIONAL a lo que dio cada origen (y se rotula)', () => {
    // dos orígenes (TQ1 y TQ2 del M04) llenan dos destinos: TQ1 del M05 recibe 3 M de TQ1 y 1 M de TQ2; TQ2 del M05, 2 M de TQ2
    const d = audit({
      siembras: [SI({ tanque: '1', cantidad: '5,000,000' }), SI({ tanque: '2', cantidad: '5,000,000' })],
      transferencias: [TR({ tanque: '1', moduloDest: 'M05', tanqueDest: '1', cantidad: '3,000,000' }),
        TR({ tanque: '2', moduloDest: 'M05', tanqueDest: '1', cantidad: '1,000,000' }),
        TR({ tanque: '2', moduloDest: 'M05', tanqueDest: '2', cantidad: '2,000,000' })],
      cosechas: [CO({ modulo: 'M05', tanque: '1', cantidad: '2,000,000', ton: '27' }), CO({ modulo: 'M05', tanque: '2', cantidad: '1,500,000' })],
    });
    const r = H.audResumen(d);
    const o1 = r.tanques.find((t) => t.tanque === '1'), o2 = r.tanques.find((t) => t.tanque === '2');
    expect(o1.cosechado).toBe(1500000);                // 2 M × 3/4
    expect(o2.cosechado).toBe(500000 + 1500000);       // 2 M × 1/4 + todo el TQ2 del M05
    expect(o1.cosechado + o2.cosechado).toBe(r.cosechado);   // la atribución no inventa ni pierde larvas
    expect(o1.transferido).toBe(3000000);
    expect(o1.sobFase1).toBeCloseTo(0.6, 9);
    expect(o1.estimada && o2.estimada && r.estimada).toBe(true);
    const dst = r.cosechados.find((c) => c.llave === 'M05·1');
    expect(dst).toMatchObject({ recibido: 4000000, densidad: 74 });   // 2 M / 27 t
    expect(dst.sobFase2).toBeCloseTo(0.5, 9);
  });

  it('el despacho por camaronera: real, facturada, PL/g ponderado, tinas, camiones (placas distintas) y las excepciones', () => {
    const r = H.audResumen(audit({ cosechas: [
      CO({ tanque: '1', cantidad: '2,000,000', plg: '200', tinas: '10', placa: 'gba-1' }),
      CO({ tanque: '2', cantidad: '1,000,000', plg: '100', tinas: '5', placa: 'GBA-1', facturada: '500,000' }),
      CO({ tanque: '3', cantidad: '1,000,000', camaronera: 'Puná 2', plg: '', tinas: '', placa: '' }),
    ] }));
    const cach = r.camaroneras.find((c) => c.camaronera === 'Cachugrán');
    expect(cach).toMatchObject({ real: 3000000, facturada: 1800000 + 500000, plg: 167, tinas: 15, camiones: 1, partidas: 2, excepciones: 1 });
    expect(r.camaroneras.find((c) => c.camaronera === 'Puná 2')).toMatchObject({ real: 1000000, plg: null, camiones: 0 });
  });
});

describe('Auditoría · la ficha en el módulo AsT', () => {
  it('es una pestaña del AsT, «🧾 Auditoría», con sus tres secciones', () => {
    expect(H.AST_TABS).toContain('auditoria');
    expect(H.TAB_META.auditoria).toEqual(['🧾', 'Auditoría']);
    const t = fp().textContent;
    for (const s of ['Siembra', 'Transferencia', 'Cosecha y despacho', 'Resumen']) expect(t).toContain(s);
  });

  it('🔴 «➕ Añadir» copia la fila anterior con el tanque SIGUIENTE; «➕ partida» abre otra del MISMO tanque', () => {
    const anadir = (sec) => H.audAgregarEl(fp().querySelector(`button[data-as="${sec}"][onclick="audAgregarEl(this)"]`));
    anadir('siembras');
    const m = H.modelo();
    Object.assign(m.siembras[0], { fecha: '2026-03-03', lote: 'ZZ', ton: '28' });
    anadir('siembras');
    expect(m.siembras[1]).toMatchObject({ tanque: '2', fecha: '2026-03-03', lote: 'ZZ', ton: '28', siembra: '1ª' });
    anadir('cosechas');
    expect(m.cosechas[0].partida).toBe(1);
    H.audOtraPartidaEl(fp().querySelector('button[onclick="audOtraPartidaEl(this)"]'));
    expect(m.cosechas.map((c) => [c.tanque, c.partida])).toEqual([['1', 1], ['1', 2]]);
    expect(fp().querySelectorAll('input[data-as="cosechas"][data-af="cantidad"]')).toHaveLength(2);
  });

  it('🔴 cambiar el tanque de una partida le da la siguiente libre de SU tanque', () => {
    const m = H.modelo();
    Object.assign(m, audit({ cosechas: [CO({ tanque: '1', partida: 1 }), CO({ tanque: '2', partida: 1 })] }));
    H.renderAud();
    const tq = fp().querySelector('input[data-as="cosechas"][data-ai="1"][data-af="tanque"]');
    tq.value = '1';
    H.audFila(tq, true);
    expect(m.cosechas[1].partida).toBe(2);
    expect(fp().querySelector('[data-aud-partida="1"]').textContent).toBe('2');   // y la celda lo dice sin rehacer la tabla
  });

  it('🔴 cambiar una celda NO rehace la tabla (el Tab y el clic siguiente no se pierden): lo calculado se pone al día EN SU SITIO', () => {
    // Revisión del 2026-10-03, medido en Chrome: rehacer la ficha en cada «change» mandaba el foco al <body> (lo tecleado
    // después se perdía) y se llevaba el botón pulsado justo después de teclear.
    const m = H.modelo();
    Object.assign(m, audit({ siembras: [SI({ cantidad: '7,000,000' })], cosechas: [CO({ cantidad: '1,000,000' })] }));
    H.renderAud();
    const q = (s) => fp().querySelector(s);
    const otra = q('input[data-as="siembras"][data-ai="0"][data-af="ton"]');   // la celda a la que iría el Tab
    const anadir = q('button[data-as="transferencias"][onclick="audAgregarEl(this)"]');
    const cant = q('input[data-as="siembras"][data-ai="0"][data-af="cantidad"]');
    cant.value = '5,000,000';
    H.audFila(cant, true);
    expect(otra.isConnected && anadir.isConnected && cant.isConnected).toBe(true);
    expect(q('[data-aud-resumen]').textContent).toContain((5000000).toLocaleString('es-EC'));   // el resumen, al día
    // en una cosecha: la facturada propuesta y la marca de excepción
    const real = q('input[data-as="cosechas"][data-ai="0"][data-af="cantidad"]');
    real.value = '2,000,000';
    H.audFila(real, true);
    const td = q('[data-aud-fact="0"]');
    expect(td.querySelector('input').getAttribute('placeholder')).toBe((1800000).toLocaleString('es-EC'));
    expect(td.getAttribute('title')).toBeNull();
    const fact = td.querySelector('input');
    fact.value = '1,500,000';
    H.audFila(fact, true);
    expect(td.getAttribute('title')).toBe('No es el 90 % de la real');
    expect(fact.isConnected && real.isConnected).toBe(true);
  });

  it('🔴 Guardar valida, queda PENDIENTE; la misma corrida · módulo la sustituye; la cola reconcilia por versión', () => {
    H.audGuardar();
    expect(H._audRaw()).toHaveLength(0);
    expect(H.ultimoAviso).toContain('la corrida');
    Object.assign(H.modelo(), audit({ siembras: [SI({})] }));
    H.audGuardar();
    expect(H._audRaw()).toHaveLength(1);
    expect(H._audRaw()[0]).toMatchObject({ id: 'AUE-901-M04', synced: false });
    H.modelo().cosechas.push(CO({ cantidad: '1,000' }));
    H.audGuardar();
    expect(H._audRaw()).toHaveLength(1);
    const ts = H._audRaw()[0].ts;
    expect(H._reconcileMark({ kind: 'auditoria', keys: ['AUE-901-M04@' + (ts - 1)] })).toBe(false);
    expect(H._reconcileMark({ kind: 'auditoria', keys: ['AUE-901-M04@' + ts] })).toBe(true);
    expect(H._audRaw()[0].synced).toBe(true);
  });

  it('«✏️ Abrir» y «🗑» llevan el id en data-aud-id (no interpolado en el onclick)', () => {
    globalThis.localStorage.setItem('larv4_aud_records', JSON.stringify([{ id: "AUE-90'1-M04", ts: 5, synced: false, data: audit({ corrida: "90'1", siembras: [SI({})] }) }]));
    H.renderAud();
    const b = [...fp().querySelectorAll('button[data-aud-id]')];
    expect(b).toHaveLength(2);
    expect(b.map((x) => x.getAttribute('onclick'))).toEqual(['audAbrirEl(this)', 'audBorrarEl(this)']);
    H.audAbrirEl(b[0]);
    expect(H.modelo().corrida).toBe("90'1");
    H.audBorrarEl(fp().querySelector('button[onclick="audBorrarEl(this)"]'));
    expect(H._audRaw()).toHaveLength(0);
  });

  it('B5 · 🗑 de una auditoría NO enviada: sin nada en la cola, «se pierde»; con ESTA versión o una anterior, no se quita (punto 14)', () => {
    globalThis.localStorage.setItem('larv4_aud_records', JSON.stringify([{ id: 'AUE-901-M04', ts: 5, synced: false, data: audit({ corrida: '901', siembras: [SI({})] }) }]));
    H.renderAud();
    const vistas = [];
    window.confirm = (m) => { vistas.push(m); return false; };
    const borrar = () => H.audBorrarEl(fp().querySelector('button[onclick="audBorrarEl(this)"]'));
    const cola = (k) => globalThis.localStorage.setItem('larv4_syncqueue', JSON.stringify([{ ts: 1, payload: { sheetName: 'Registro_Auditoria' }, mark: { kind: 'auditoria', keys: [k] } }]));
    borrar();
    expect(vistas[0]).toBe('Esta auditoría NO se ha enviado: si la quitas, se pierde.\n\n¿Quitarla igualmente?');
    // 2026-11-14 (punto 14; usuario: «No dejar quitarlo») · con algo suyo en la cola, ni se pregunta ni se quita: se dice.
    window.confirm = (m) => { vistas.push(m); return true; };
    cola('AUE-901-M04@5');
    H.ultimoAviso = '';
    borrar();
    expect(H.ultimoAviso).toContain('Esta auditoría espera en la cola para enviarse: no se puede quitar de este dispositivo');
    cola('AUE-901-M04@3');
    H.ultimoAviso = '';
    borrar();
    expect(H.ultimoAviso, 'una versión ANTERIOR, tampoco').toContain('espera en la cola');
    expect(vistas, 'no se preguntó').toHaveLength(1);
    expect(H._audRaw(), 'no se quita').toHaveLength(1);
  });

  it('lo pendiente NO caduca; lo enviado se purga a los 7 días', () => {
    const viejo = Date.now() - 10 * 24 * 3600 * 1000;
    globalThis.localStorage.setItem('larv4_aud_records', JSON.stringify([
      { id: 'AUE-p', ts: viejo, synced: false, data: audit({}) },
      { id: 'AUE-e', ts: viejo, synced: true, syncedAt: viejo, data: audit({}) },
    ]));
    expect(H.loadAud().map((r) => r.id)).toEqual(['AUE-p']);
  });
});

/* Punto 2 (usuario, 2026-10-04) · copiar y pegar como Excel, como en Biomol, y moverse con Enter y flechas. Decidido:
   por ORDEN DE COLUMNAS de cada tabla, desde la celda elegida; las filas que falten se añaden; fechas y listas se
   reconocen; lo no reconocido queda vacío y se avisa; una primera fila de títulos se salta; la Partida se recalcula. */
describe('Auditoría · 📋 pegar desde Excel y moverse con el teclado', () => {
  const avisos = [];
  beforeEach(() => { avisos.length = 0; H.setToast((m, tipo) => { avisos.push({ m: String(m), tipo }); H.ultimoAviso = m; }); });
  const celda = (sec, i, k) => fp().querySelector(`[data-as="${sec}"][data-ai="${i}"][data-af="${k}"]`);
  const pegar = (el, filas) => {
    let evitado = false;
    H.audPegar({ target: el, clipboardData: { getData: () => filas.map((f) => f.join('\t')).join('\r\n') + '\r\n' }, preventDefault: () => { evitado = true; } });
    return evitado;
  };
  const tabla = (sec) => H.modelo()[sec];
  const anadir = (sec) => H.audAgregarEl({ getAttribute: () => sec });

  it('🔴 Siembra desde la primera celda: salta la fila de títulos, añade las filas y reconoce fechas y listas', () => {
    anadir('siembras');
    expect(pegar(celda('siembras', 0, 'siembra'), [
      ['SIEMBRA', 'MÓDULO', 'TQ', 'FECHA', 'ORIGEN', 'GUÍA', 'CANTIDAD', 'TON', 'LOTE', 'CÓDIGO', 'FECHA INGRESO', 'GUÍAS INGRESO'],
      ['1ra', '3', '1', '24/09/2026', 'OMARSA', '271036', '7.000.000', '9.5', 'AB', 'CG1', '1/9/26', '271036 - 271037'],
      ['2', 'M3', '2', '2026-09-25', 'texcumar', '271040', '6,500,000', '9,5', 'AB', 'CG1', '', ''],
      ['3a Siembra', 'Módulo 3', '3', '25-9-2026', 'Omarsa', '', '6000000', '', '', '', '', ''],
    ])).toBe(true);
    const S = tabla('siembras');
    expect(S).toHaveLength(3);
    expect(S.map((r) => [r.siembra, r.modulo, r.tanque, r.fecha, r.origen])).toEqual([
      ['1ª', 'M03', '1', '2026-09-24', 'Omarsa'], ['2ª', 'M03', '2', '2026-09-25', 'Texcumar'], ['3ª', 'M03', '3', '2026-09-25', 'Omarsa']]);
    expect([S[0].cantidad, S[0].fechaIng, S[0].guiasIng, S[1].ton]).toEqual(['7.000.000', '2026-09-01', '271036 - 271037', '9,5']);
    expect(celda('siembras', 2, 'fecha').value, 'la tabla se repinta con lo pegado').toBe('2026-09-25');
    expect(avisos.filter((a) => a.tipo === 'warn')).toEqual([]);
  });

  it('🔴 Cosecha: la Partida no se pega y se recalcula (dos partidas del mismo tanque); lo no reconocido queda vacío y se dice', () => {
    anadir('cosechas');
    pegar(celda('cosechas', 0, 'fecha'), [
      ['01/10/2026', 'M03', '5', '9', '3200000', '9.5', 'PL13', '160', 'pto inca 1', '40-41', 'G1', 'D1', '', '4', 'ABC123'],
      ['02/10/2026', 'M03', '5', '9', '1100000', '9.5', 'PL14', '170', 'Taura 9', '42', 'G2', 'D2', '', '2', 'XYZ9'],
      ['31/02/2026', 'M03', '6', '', '900000', '', '', '', 'Taura', '', '', '', '', '', ''],
      // «Taura 1» está en el catálogo desde el 2026-10-22 (usuario): se reconoce, y sin confundirse con «Taura»
      ['03/10/2026', 'M03', '7', '', '800000', '', '', '', 'taura 1', '', '', '', '', '', ''],
    ]);
    const C = tabla('cosechas');
    expect(C.map((r) => [r.fecha, r.tanque, r.partida, r.camaronera])).toEqual([
      ['2026-10-01', '5', 1, 'Pto.Inca 1'], ['2026-10-02', '5', 2, ''], ['', '6', 1, 'Taura'], ['2026-10-03', '7', 1, 'Taura 1']]);
    expect(C[0].placa).toBe('ABC123');
    const aviso = avisos.find((a) => a.tipo === 'warn');
    expect(aviso.m).toContain('2 celda(s) no reconocida(s)');
    expect(aviso.m).toContain('Camaronera «Taura 9»');
    expect(aviso.m).toContain('Fecha «31/02/2026»');
  });

  it('desde una celda del medio: rellena desde su columna y añade la fila que falta; lo que sobra a la derecha se ignora', () => {
    anadir('transferencias');
    tabla('transferencias')[0].tanque = '7';
    pegar(celda('transferencias', 0, 'cantidad'), [['500000', 'PL5', '120', '3', 'sobra'], ['400000', 'PL5', '110', '2', 'sobra']]);
    const T = tabla('transferencias');
    expect(T).toHaveLength(2);
    expect([T[0].tanque, T[0].cantidad, T[0].estadio, T[0].plg, T[0].larvasPeq]).toEqual(['7', '500000', 'PL5', '120', '3']);
    expect([T[1].cantidad, T[1].larvasPeq, T[1].tanque]).toEqual(['400000', '2', '']);
  });

  it('una primera fila SÓLO de texto que no son títulos no se salta (una columna de orígenes)', () => {
    anadir('siembras');
    pegar(celda('siembras', 0, 'origen'), [['Omarsa'], ['Texcumar']]);
    expect(tabla('siembras').map((r) => r.origen)).toEqual(['Omarsa', 'Texcumar']);
  });

  it('🔴 una sola fecha pegada en un campo de fecha se convierte; una sola celda de texto se pega como siempre', () => {
    anadir('siembras');
    const f = celda('siembras', 0, 'fecha');
    let evitado = false;
    H.audPegar({ target: f, clipboardData: { getData: () => '24/09/2026' }, preventDefault: () => { evitado = true; } });
    expect([evitado, f.value, tabla('siembras')[0].fecha]).toEqual([true, '2026-09-24', '2026-09-24']);
    evitado = false;
    H.audPegar({ target: celda('siembras', 0, 'guia'), clipboardData: { getData: () => '271036' }, preventDefault: () => { evitado = true; } });
    expect(evitado, 'el navegador lo pega').toBe(false);
  });

  it('🔴 Enter y flechas mueven dentro de CADA tabla; ←/→ dentro de una fecha no cambian de columna; la Partida se salta', () => {
    anadir('siembras'); anadir('siembras'); anadir('transferencias'); anadir('cosechas');
    const tecla = (el, key) => { el.focus(); H.madGridKey({ key, target: el, preventDefault() {} }); return document.activeElement; };
    expect(tecla(celda('siembras', 0, 'tanque'), 'Enter')).toBe(celda('siembras', 1, 'tanque'));
    expect(tecla(celda('siembras', 1, 'tanque'), 'Enter'), 'última fila: no salta a la tabla de abajo').toBe(celda('siembras', 1, 'tanque'));
    expect(tecla(celda('siembras', 0, 'siembra'), 'ArrowRight')).toBe(celda('siembras', 0, 'modulo'));
    expect(tecla(celda('siembras', 0, 'fecha'), 'ArrowRight'), 'en la fecha, ← → mueven día/mes/año').toBe(celda('siembras', 0, 'fecha'));
    expect(tecla(celda('cosechas', 0, 'tanque'), 'ArrowRight'), 'la Partida (calculada) se salta').toBe(celda('cosechas', 0, 'cantidad'));
  });
});

/* Punto 3 (usuario, 2026-10-04) · «🧹 Vaciar» POR TABLA (decisión: «🗑 Nueva auditoría» sigue para vaciarla entera) y
   «📄 PDF» con las tablas y el resumen calculado. */
describe('Auditoría · 🧹 Vaciar una tabla y 📄 PDF', () => {
  let ventana = null;
  beforeEach(() => {
    ventana = null;
    window.open = () => { ventana = { html: '', document: { write(h) { ventana.html += h; }, close() {}, title: '' } }; return ventana; };
  });
  const cargar = (d) => { localStorage.setItem(H.AUD_DRAFT_KEY, JSON.stringify(d)); H.olvidarModelo(); H.renderAud(); };
  const vaciar = (sec) => H.audVaciarTablaEl(fp().querySelector(`button[data-as="${sec}"][onclick="audVaciarTablaEl(this)"]`));

  it('un «🧹 Vaciar» por tabla y el «📄 PDF», con su onclick literal', () => {
    expect(fp().querySelectorAll('button[onclick="audVaciarTablaEl(this)"]')).toHaveLength(3);
    expect(fp().querySelector('button[onclick="downloadAudPDF()"]').textContent).toContain('PDF');
  });

  it('🔴 Vaciar borra SÓLO las filas de esa tabla, tras preguntar; «no» la deja como estaba', () => {
    cargar(audit({ siembras: [SI(), SI({ tanque: '2' })], cosechas: [CO({ cantidad: '1000000' })], obs: 'nota' }));
    let pregunta = '';
    window.confirm = (m) => { pregunta = m; return false; };
    vaciar('siembras');
    expect(H.modelo().siembras).toHaveLength(2);
    window.confirm = (m) => { pregunta = m; return true; };
    vaciar('siembras');
    expect(pregunta).toContain('Siembra (2 fila(s))');
    const m = H.modelo();
    expect([m.siembras.length, m.cosechas.length, m.corrida, m.obs]).toEqual([0, 1, '901', 'nota']);
    expect(JSON.parse(localStorage.getItem(H.AUD_DRAFT_KEY)).siembras, 'el borrador lo recuerda').toEqual([]);
  });

  it('una tabla ya vacía no pregunta: lo dice', () => {
    let preguntas = 0;
    window.confirm = () => { preguntas++; return true; };
    vaciar('transferencias');
    expect(preguntas).toBe(0);
    expect(H.ultimoAviso).toContain('ya está vacía');
  });

  it('🔴 PDF: las tablas con filas (no las vacías), cantidades legibles, partida, facturada propuesta o ★, el resumen, observaciones escapadas y firma', () => {
    cargar(audit({ siembras: [SI()], cosechas: [CO({ cantidad: '3,000,000' }), CO({ partida: 2, cantidad: '1000000', facturada: '950000' })], obs: '<b>ojo</b>' }));
    H.downloadAudPDF();
    expect(ventana).not.toBeNull();
    const h = ventana.html;
    expect(h).toContain('🌱 Siembra · 1 fila(s)');
    expect(h).toContain('🎣 Cosecha y despacho · 2 fila(s)');
    expect(h, 'sin transferencias, no sale su tabla').not.toContain('🔀 Transferencia ·');
    expect(h).toContain('7.000.000');
    expect(h, 'facturada propuesta: el 90 % de 3.000.000').toContain('2.700.000');
    expect(h, 'la tecleada que no es el 90 %, marcada').toMatch(/950\.000 <span title="No es el 90 % de la real"[^>]*>★<\/span>/);
    expect(h).toContain('<td><b>2</b></td>');
    expect(h).toContain('Resumen (calculado)');
    expect(h).toContain('Sembrado');
    expect(h).toContain('Ana');
    expect(h).not.toContain('<b>ojo</b>');
    expect(h).toContain('&lt;b&gt;ojo&lt;/b&gt;');
  });

  it('sin ninguna fila no abre nada y lo dice', () => {
    H.downloadAudPDF();
    expect(ventana).toBeNull();
    expect(H.ultimoAviso).toContain('no tiene filas');
  });
});

/* Auditoría de los puntos (2026-10-04) · las fechas de las planillas AUDITORIAS se VEN como «21-dic-25» (d-mmm-yy, 778
   celdas) o «2-ene» (d-mmm, 446), y eso es lo que Excel copia. Antes salían todas «no reconocidas». */
describe('Auditoría · 📋 las fechas como se copian de las planillas', () => {
  it('🔴 mes abreviado en español o inglés, con o sin punto, con año de 2 o 4 cifras, y con hora detrás', () => {
    const casos = { '21-dic-25': '2025-12-21', '21-Dec-25': '2025-12-21', '3-mar.-2026': '2026-03-03', '5 sept 2026': '2026-09-05',
      '7/ago/26': '2026-08-07', '24/09/2026 0:00': '2026-09-24', '24/09/2026 12:00 a. m.': '2026-09-24', '2026-09-24T05:00:00.000Z': '2026-09-24' };
    for (const [txt, iso] of Object.entries(casos)) expect(H._audPegadoFecha(txt), txt).toBe(iso);
    for (const malo of ['31-feb-26', '5-xyz-26', 'dic-25', '21-dic-2']) expect(H._audPegadoFecha(malo), malo).toBeNull();
  });

  it('🔴 sin año («2-ene»): la fecha más reciente que no sea futura', () => {
    // el «hoy» del motor (antes de las 02:00 es el día que termina), no el del reloj
    const local = H.today(), a = +local.slice(0, 4);
    const iso = (y, m, d) => y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
    const espera = (m, d) => (iso(a, m, d) > local ? iso(a - 1, m, d) : iso(a, m, d));
    expect(H._audPegadoFecha('2-ene')).toBe(espera(1, 2));
    expect(H._audPegadoFecha('31-dic')).toBe(espera(12, 31));
  });

  it('un bloque copiado de una planilla (fechas d-mmm-yy, cantidades con coma y espacio) entra sin avisos', () => {
    const avisos = [];
    H.setToast((m, tipo) => { avisos.push({ m: String(m), tipo }); });
    H.audAgregarEl({ getAttribute: () => 'cosechas' });
    const el = fp().querySelector('[data-as="cosechas"][data-ai="0"][data-af="fecha"]');
    H.audPegar({ target: el, clipboardData: { getData: () => '21-dic-25\tM03\t5\t\t4,800,000 \t9.5\r\n22-dic-25\tM03\t5\t\t3,850,000 \t9.5\r\n' }, preventDefault() {} });
    expect(H.modelo().cosechas.map((c) => [c.fecha, c.cantidad, c.partida])).toEqual([['2025-12-21', '4,800,000', 1], ['2025-12-22', '3,850,000', 2]]);
    expect(avisos.filter((a) => a.tipo === 'warn')).toEqual([]);
  });
});

/* 2026-10-05 (usuario) · POR NOMBRE DE COLUMNA. La planilla AUDITORIAS tal cual: dos filas de títulos (secciones y
   nombres), todas las secciones seguidas en una fila, nombres repetidos, filas en blanco entre tanques y las partidas de la
   cosecha en filas propias. El mismo bloque se pega en las tres tablas y cada una toma lo suyo (reparto decidido con el
   usuario: antes de «Fecha de siembra», el ingreso; el Mod/# Tq de la transferencia es el destino; el tanque de la cosecha,
   fila a fila —el destino, si no el sembrado, si no el de arriba—, y las «TQ»/«Md» del final IGNORADAS: en las hojas reales
   son otra lista, en filas intermedias y desfasada; «Subtotal» fuera, en el «TOTAL» se para, títulos a mitad re-reparten). */
describe('Auditoría · 📋 pegar por nombre de columna (la planilla tal cual)', () => {
  const avisos = [];
  beforeEach(() => { avisos.length = 0; H.setToast((m, tipo) => { avisos.push({ m: String(m), tipo }); }); });
  const celda = (sec, i, k) => fp().querySelector(`[data-as="${sec}"][data-ai="${i}"][data-af="${k}"]`);
  const pegar = (el, filas) => H.audPegar({ target: el, clipboardData: { getData: () => filas.map((f) => f.join('\t')).join('\r\n') + '\r\n' }, preventDefault() {} });
  const anadir = (sec) => H.audAgregarEl({ getAttribute: () => sec });
  const tabla = (sec) => H.modelo()[sec];
  const V = (n) => Array(n).fill('');
  // 37 columnas, como la variante con transferencia
  const SECC = ['', '', 'INGRESO REPRODUCTORES', '', 'SIEMBRA', ...V(9), 'TRANSFERENCIA', ...V(8), 'COSECHA', ...V(13)];
  const TIT = ['', 'Primera   siembra', 'Fecha', '# Guía remisión', 'Fecha de siembra', 'Origen', '# Guía remisión', 'Mod', '# Tq',
    'Cantidad sembrada', 'Ton.', 'Dens. Siembra', 'Lote', 'Cod. Gen.', 'Fecha de transf.', 'Cantidad transferida', 'Mod', '# Tq',
    'Distribucion de cant. transferida', '% Sob. Fase 1', 'Estadío', 'Pl/g', '% larvas peq.', 'Fecha Cosecha', 'Cantidad cosechada por tq',
    '% Sob. Final x Tq', '#Días de cultivo', 'Estadío', 'Pl/g', 'Dens. Cosecha', 'Destino', '# Piscina', 'Cant. Cosecha total',
    '%Sob Fase 2', '% Sob. final', 'TQ', 'Md'];
  // Como en la hoja 545: las «TQ»/«Md» del final van VACÍAS en la fila del tanque y llenas en la fila intermedia de debajo,
  // con OTRO tanque (la lista va desfasada); la 2.ª partida de una cosecha, en su propia fila y sin tanque.
  const F1 = ['', '', '20-Feb-26', '9001', '21-Feb-26', 'Omarsa', '271036', '1', '1', '5,850,000 ', '27', '217', 'BB', 'CG1',
    '5-Mar-26', '2,000,000 ', '1', '21', '', '', 'PL5', '870', '6%', '15-Mar-26', '1,800,000 ', '', '', 'PL13', '195', '', 'Pto.Inca 1', '40', '', '', '', '', ''];
  const LISTA = [...V(35), '9', '3'];
  const PISCINA = [...V(31), '913', ...V(5)];   // otra piscina de la cosecha de arriba, en su propia fila
  const F2 = ['', '', '', '', '21-Feb-26', 'Texcumar', '271037', '1', '2', '5,850,000 ', '27', '217', 'BA', 'CG2',
    '', '', '', '', '', '', '', '', '', '16-Mar-26', '3,000,000 ', '', '', 'PL13', '200', '', 'Puná 1', '41', '', '', '', '', ''];
  const F3 = [...V(23), '17-Mar-26', '1,000,000 ', '', '', 'PL14', '210', '', 'Puná 2', '42', '', '', '', '', ''];
  const BLOQUE = [SECC, TIT, F1, PISCINA, LISTA, F2, F3];
  expect(TIT).toHaveLength(37);

  it('🔴 Siembra: ingreso de reproductores aparte, la siembra del rótulo, sin separadores ni filas de otra sección', () => {
    anadir('siembras');
    pegar(celda('siembras', 0, 'siembra'), BLOQUE);
    const S = tabla('siembras');
    expect(S.map((r) => [r.siembra, r.modulo, r.tanque, r.fecha, r.origen, r.guia, r.cantidad, r.ton, r.lote, r.codigo, r.fechaIng, r.guiasIng])).toEqual([
      ['1ª', 'M01', '1', '2026-02-21', 'Omarsa', '271036', '5,850,000', '27', 'BB', 'CG1', '2026-02-20', '9001'],
      ['1ª', 'M01', '2', '2026-02-21', 'Texcumar', '271037', '5,850,000', '27', 'BA', 'CG2', '', '']]);
    expect(avisos.find((a) => a.tipo === 'ok').m).toContain('por nombre de columna: 2 fila(s)');
    const ign = avisos.find((a) => a.tipo === 'info').m;
    expect(ign).toContain('Dens. Siembra');
    expect(avisos.filter((a) => a.tipo === 'warn'), 'nada sin reconocer').toEqual([]);
  });

  it('🔴 Transferencia: el origen de la siembra y el DESTINO de la sección de transferencia; sólo el tanque que transfirió', () => {
    anadir('transferencias');
    pegar(celda('transferencias', 0, 'fecha'), BLOQUE);
    expect(tabla('transferencias').map((r) => [r.fecha, r.modulo, r.tanque, r.moduloDest, r.tanqueDest, r.cantidad, r.estadio, r.plg, r.larvasPeq])).toEqual([
      ['2026-03-05', 'M01', '1', 'M01', '21', '2,000,000', 'PL5', '870', '6']]);
  });

  it('🔴 Cosecha: el tanque fila a fila (destino · sembrado · el de arriba), su Estadío y Pl/g, Destino → Camaronera, # Piscina, partidas en orden', () => {
    anadir('cosechas');
    pegar(celda('cosechas', 0, 'fecha'), BLOQUE);
    expect(tabla('cosechas').map((r) => [r.fecha, r.modulo, r.tanque, r.partida, r.cantidad, r.estadio, r.plg, r.camaronera, r.piscinas])).toEqual([
      ['2026-03-15', 'M01', '21', 1, '1,800,000', 'PL13', '195', 'Pto.Inca 1', '40, 913'],
      ['2026-03-16', 'M01', '2', 1, '3,000,000', 'PL13', '200', 'Puná 1', '41'],
      ['2026-03-17', 'M01', '2', 2, '1,000,000', 'PL14', '210', 'Puná 2', '42']]);
  });

  it('🔴 las «TQ»/«Md» del final no deciden nada: una fila sólo con ellas no es una cosecha, y en la fila del tanque no cuentan', () => {
    anadir('cosechas');
    const conTq = F1.slice(0, 35).concat(['9', '3']);
    pegar(celda('cosechas', 0, 'fecha'), [TIT, conTq, LISTA]);
    expect(tabla('cosechas').map((r) => [r.modulo, r.tanque])).toEqual([['M01', '21']]);
  });

  it('🔴 «Subtotal» no entra, una fila de títulos a mitad («Segunda siembra») re-reparte y en el «TOTAL» se para (el despacho de debajo no)', () => {
    const SUB = ['', '', 'Subtotal', ...V(6), '11,700,000', '54', '217', ...V(13), '4,800,000', ...V(12)];
    const TIT2 = TIT.map((t, j) => (j === 1 ? 'Segunda  siembra' : t));
    const F4 = ['', '', '', '', '22-Feb-26', 'Omarsa', '271040', '1', '3', '5,400,000 ', '27', '200', 'AY', 'CG3',
      ...V(9), '18-Mar-26', '2,500,000 ', '', '', 'PL13', '190', '', 'Chongón', '43', '', '', '', '', ''];
    const TOT = ['', 'TOTAL', ...V(7), '17,100,000', ...V(27)];
    const DESP = [['', 'DESPACHO DE POSTLARVAS A CAMARONERAS - CORRIDA 999', ...V(35)],
      ['', '# Guía remisión', '', '# Guía despacho', 'Cantidad real', '', 'Cant. Facturada', '', '', 'Fecha cosecha', '# Guía remisión', ...V(26)],
      ['CACHUGRAN', '90001', '', '80001', '1,000,000', '', '900,000', '', '', '25-Feb-26', '90002', ...V(26)]];   // valores inventados
    const B = [SECC, TIT, F1, V(37), SUB, TIT2, F4, TOT, ...DESP];
    anadir('siembras');
    pegar(celda('siembras', 0, 'siembra'), B);
    expect(tabla('siembras').map((r) => [r.siembra, r.tanque, r.cantidad])).toEqual([['1ª', '1', '5,850,000'], ['2ª', '3', '5,400,000']]);
    expect(avisos.some((a) => a.tipo === 'info' && /Se paró en el «TOTAL»/.test(a.m))).toBe(true);
    anadir('cosechas');
    pegar(celda('cosechas', 0, 'fecha'), B);
    expect(tabla('cosechas').map((r) => [r.tanque, r.cantidad, r.camaronera])).toEqual([['21', '1,800,000', 'Pto.Inca 1'], ['3', '2,500,000', 'Chongón']]);
  });

  it('🔴 los títulos de la FICHA en otro orden también van cada uno a su columna', () => {
    anadir('siembras');
    pegar(celda('siembras', 0, 'lote'), [['Cantidad', 'TQ', 'Lote', 'Módulo', 'Fecha', 'Columna rara'], ['6.000.000', '7', 'ZZ', '4', '01/09/2026', 'x']]);
    const s = tabla('siembras')[0];
    expect([s.cantidad, s.tanque, s.lote, s.modulo, s.fecha]).toEqual(['6.000.000', '7', 'ZZ', 'M04', '2026-09-01']);
    expect(avisos.find((a) => a.tipo === 'info').m).toContain('Columna rara');
  });

  it('un bloque con títulos sin nada de esta tabla lo dice y no añade filas', () => {
    anadir('transferencias');
    pegar(celda('transferencias', 0, 'fecha'), [TIT, F2]);
    expect(tabla('transferencias')).toHaveLength(1);
    expect(avisos.find((a) => a.tipo === 'warn').m).toContain('Nada de lo pegado es de la tabla de Transferencia');
  });
});

describe('A9 · abrir o repetir no pisa lo que no se ha guardado', () => {
  const ID = 'AUE-901-M04';
  /** Lo que `confirm` contestará; devuelve lo que se le pregunte. */
  const responder = (respuesta) => { const vistas = []; window.confirm = (m) => { vistas.push(m); return respuesta; }; return vistas; };
  const poner = (o) => Object.assign(H.modelo(), audit(o));
  const abrir = (id) => H.audAbrirEl(fp().querySelector('button[onclick="audAbrirEl(this)"][data-aud-id="' + id + '"]'));
  const guardada = () => H._audRaw().find((r) => r.id === ID);
  const marcarEnviada = () => {
    const l = H._audRaw();
    l[0].synced = true;
    localStorage.setItem('larv4_aud_records', JSON.stringify(l));
  };

  it('🔴 ✏️ Abrir, con filas sin guardar, pregunta: «no» deja la pantalla; «sí» abre la guardada', () => {
    poner({ siembras: [SI({})] });
    H.audGuardar();
    H.audNueva();
    poner({ corrida: '902', siembras: [SI({})] });
    const no = responder(false);
    abrir(ID);
    expect(no).toHaveLength(1);
    expect(no[0]).toContain('NO se ha guardado');
    expect(H.modelo().corrida).toBe('902');
    responder(true);
    abrir(ID);
    expect(H.modelo().corrida).toBe('901');
  });

  it('🔴 «Nueva», con filas sin guardar, pregunta: «no» deja la pantalla; «sí» empieza en blanco', () => {
    poner({ siembras: [SI({})] });
    const no = responder(false);
    H.audNueva();
    expect(no).toHaveLength(1);
    expect(no[0]).toContain('NO se ha guardado');
    expect(H.modelo().corrida).toBe('901');
    responder(true);
    H.audNueva();
    expect(H.modelo().corrida).toBe('');
  });

  it('🔴 ✏️ Abrir no pregunta si lo de pantalla ya está guardado ni si no hay filas', () => {
    poner({ siembras: [SI({})] });
    H.audGuardar();
    const vistas = responder(false);
    abrir(ID);
    H.audNueva();
    expect(H.modelo().siembras, 'guardada: «Nueva» no pregunta').toEqual([]);
    abrir(ID);
    expect(vistas).toEqual([]);
    expect(H.modelo().corrida).toBe('901');
  });

  it('🔴 una NUEVA con la llave de una PENDIENTE dice qué fila se perdería: «no» no toca nada; «sí» la reemplaza', () => {
    poner({ siembras: [SI({})] });
    H.audGuardar();
    H.audNueva();
    poner({ siembras: [SI({ tanque: '2' })] });
    const no = responder(false);
    H.audGuardar();
    expect(no).toHaveLength(1);
    expect(no[0]).toContain('pendiente de enviar');
    expect(no[0]).toContain('Se perdería, sin llegar a la hoja: Siembra del TQ 1.');
    expect(no[0]).not.toContain('TQ 2');
    expect(guardada().data.siembras[0].tanque).toBe('1');
    responder(true);
    H.audGuardar();
    expect(H._audRaw()).toHaveLength(1);
    expect(guardada().data.siembras.map((f) => f.tanque)).toEqual(['2']);
  });

  it('🔴 la misma fila con otro dato se dice aparte', () => {
    poner({ siembras: [SI({})], cosechas: [CO({ cantidad: '1,000' })] });
    H.audGuardar();
    H.audNueva();
    poner({ siembras: [SI({ guia: '1002' })], cosechas: [CO({ cantidad: '1,000' })] });
    const no = responder(false);
    H.audGuardar();
    expect(no).toHaveLength(1);
    expect(no[0]).toContain('Se sustituiría: Siembra del TQ 1.');
    expect(no[0]).not.toContain('Cosecha');
    expect(no[0]).not.toContain('Se perdería');
    expect(guardada().data.siembras[0].guia, '«no» conserva la fila').toBe('1001');
  });

  /* 2026-11-05 (auditoría; usuario: «Contarlas también») · las observaciones y quien registra viajan en cada fila: cambiarlas también pisa. */
  it('🔴 otras observaciones o quien registra también preguntan y lo dicen; rellenarlas, no', () => {
    poner({ siembras: [SI({})] });
    H.audGuardar();
    H.audNueva();
    poner({ obs: 'otra nota', siembras: [SI({})] });   // vacías en la guardada: rellenarlas no pisa nada
    const vistas = responder(false);
    H.audGuardar();
    expect(vistas).toEqual([]);
    expect(guardada().data.obs).toBe('otra nota');
    H.audNueva();
    poner({ obs: 'tercera nota', registrado: 'Otra persona', siembras: [SI({})] });
    const no = responder(false);
    H.audGuardar();
    expect(no).toHaveLength(1);
    expect(no[0]).toContain('Observaciones');
    expect(no[0]).toContain('Registrado por');
    expect(no[0]).not.toContain('Siembra');
    expect(guardada().data.obs, '«no» las conserva').toBe('otra nota');
  });

  it('🔴 ya ENVIADA: lo que falta sigue en la hoja y no pregunta; lo que cambia sí, y dice que se corrige allí', () => {
    poner({ siembras: [SI({})] });
    H.audGuardar();
    marcarEnviada();
    H.audNueva();
    poner({ siembras: [SI({ tanque: '2' })] });
    const vistas = responder(false);
    H.audGuardar();
    expect(vistas).toEqual([]);
    expect(guardada().data.siembras.map((f) => f.tanque)).toEqual(['2']);
    marcarEnviada();
    H.audNueva();
    poner({ siembras: [SI({ tanque: '2', guia: '1002' })] });
    H.audGuardar();
    expect(vistas).toHaveLength(1);
    expect(vistas[0]).toContain('ya enviada');
    expect(vistas[0]).toContain('Se corregiría en la hoja: Siembra del TQ 2.');
    expect(guardada().synced, '«no» la deja como enviada').toBe(true);
  });

  it('🔴 seguir con la misma no pregunta: añadir, corregir y quitar filas, también en la abierta con ✏️', () => {
    poner({ siembras: [SI({})] });
    H.audGuardar();
    const vistas = responder(false);
    H.modelo().siembras.push(SI({ tanque: '2' }));
    H.audGuardar();
    expect(guardada().data.siembras, 'añadir').toHaveLength(2);
    H.modelo().siembras[0].guia = '1002';
    H.audGuardar();
    expect(guardada().data.siembras[0].guia, 'corregir').toBe('1002');
    H.modelo().siembras.pop();
    H.audGuardar();
    expect(guardada().data.siembras, 'quitar').toHaveLength(1);
    H.audNueva();
    abrir(ID);
    H.modelo().siembras[0].guia = '1003';
    H.audGuardar();
    expect(guardada().data.siembras[0].guia, 'la abierta').toBe('1003');
    expect(vistas).toEqual([]);
  });

  it('🔴 recargada la página sólo pregunta si algo se pierde o cambia', () => {
    poner({ siembras: [SI({})] });
    H.audGuardar();
    H.olvidarOrigen();
    const vistas = responder(false);
    H.modelo().siembras.push(SI({ tanque: '2' }));
    H.audGuardar();
    expect(vistas, 'sólo añade').toEqual([]);
    expect(guardada().data.siembras).toHaveLength(2);
    H.olvidarOrigen();
    H.modelo().siembras[0].guia = '1002';
    H.audGuardar();
    expect(vistas).toHaveLength(1);
    expect(vistas[0]).toContain('Se sustituiría: Siembra del TQ 1.');
  });

  it('🔴 llevar una auditoría a la llave de otra también pregunta: la de allí no se pisa', () => {
    poner({ siembras: [SI({})] });
    H.audGuardar();
    H.audNueva();
    poner({ corrida: '902', siembras: [SI({ tanque: '2' })] });
    H.audGuardar();
    H.modelo().corrida = '901';
    const no = [], resp = [true, false];   // «es una corrección», pero «no» a pisar la de allí
    window.confirm = (m) => { no.push(m); return resp.shift(); };
    H.audGuardar();
    expect(no).toHaveLength(2);
    expect(no[0]).toContain('CORRECCIÓN');
    expect(no[1]).toContain('Se perdería, sin llegar a la hoja: Siembra del TQ 1.');
    expect(H._audRaw()).toHaveLength(2);
    expect(guardada().data.siembras[0].tanque).toBe('1');
  });

  it('una lista larga no repite ni desborda la pregunta', () => {
    const tanques = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'];
    poner({ siembras: tanques.map((tanque) => SI({ tanque })), cosechas: [CO({ cantidad: '1,000' }), CO({ cantidad: '1,000', partida: 2 })] });
    H.audGuardar();
    H.audNueva();
    poner({ siembras: [SI({ tanque: '11' })] });
    const no = responder(false);
    H.audGuardar();
    expect(no[0]).toContain('y 3 más.');
    expect(no[0].match(/Siembra del TQ/g)).toHaveLength(8);
    const solo = 'Cosecha del TQ 1';
    H.audNueva();
    poner({ siembras: tanques.map((tanque) => SI({ tanque })) });
    const otra = responder(false);
    H.audGuardar();
    expect(otra[0].split(solo).length - 1, 'dos partidas del mismo tanque, una vez').toBe(1);
  });
});

/* 28-12 (punto 4; usuario: «Anularla como en Score») · corregir un dato que va en el ID (corrida, módulo, tanque) de algo ya ENVIADO dejaba
   la fila vieja y la nueva en la hoja: la cosecha contaba dos veces. */
describe('Punto 4 · lo corregido de una auditoría enviada queda ANULADO en la hoja', () => {
  let envios;
  const enviar = async () => {
    envios = [];
    H.poner('gasUrl', () => 'https://script.google.com/macros/s/PRUEBA/exec');
    H.poner('syncRateOk', () => true);
    H.poner('postPayload', async (p) => { envios.push(p); return true; });
    H.audGuardar();
    await H.syncAllPendingAud();
    return envios.length ? envios[envios.length - 1].rows : [];
  };
  const empezar = async (o) => { Object.assign(H.modelo(), audit({ siembras: [SI({})], cosechas: [CO({ cantidad: '1000' }), CO({ tanque: '2', cantidad: '2000' })], ...o })); return enviar(); };
  const anuladas = (rows) => rows.filter((f) => String(f[col('Tipo')]).startsWith('⛔ ANULADA'));
  const ids = (rows) => rows.map((f) => f[col('ID')]);

  it('🔴 cambiar el tanque de una cosecha: viaja la nueva, y la vieja anulada con su mismo ID y sin cantidad', async () => {
    expect(anuladas(await empezar())).toEqual([]);
    H.modelo().cosechas[1].tanque = '7';
    const rows = await enviar(), a = anuladas(rows);
    expect(ids(a)).toEqual(['AU-C-901-M04-t2-p1']);
    expect(a[0][col('Tipo')]).toBe('⛔ ANULADA · Cosecha · corregida o quitada en la ficha');
    expect([a[0][col('Corrida')], a[0][col('Módulo')], a[0][col('Tanque')], a[0][col('Cantidad')], a[0][col('Cantidad facturada')]]).toEqual(['901', 'M04', '2', '', '']);
    expect(ids(rows)).toContain('AU-C-901-M04-t7-p1');
    // ya anulada, no vuelve a salir; y si el tanque vuelve a ser el 2, su fila sale viva y se anula la del 7
    H.modelo().obs = 'x';
    expect(anuladas(await enviar())).toEqual([]);
    H.modelo().cosechas[1].tanque = '2';
    const vuelta = await enviar();
    expect(ids(anuladas(vuelta))).toEqual(['AU-C-901-M04-t7-p1']);
    expect(vuelta.filter((f) => f[col('ID')] === 'AU-C-901-M04-t2-p1').map((f) => f[col('Tipo')])).toEqual(['Cosecha']);
  });

  it('🔴 quitar una fila enviada también la anula; una que nunca salió, no', async () => {
    await empezar();
    H.modelo().cosechas.push(CO({ tanque: '9', cantidad: '5' }));
    H.audGuardar();
    H.modelo().cosechas.splice(1, 2);
    expect(ids(anuladas(await enviar()))).toEqual(['AU-C-901-M04-t2-p1']);
  });

  it('🔴 cambiar la corrida: «es una corrección» anula TODAS las de antes; el aviso al guardar lo dice', async () => {
    await empezar();
    H.modelo().corrida = '902';
    const vistas = []; window.confirm = (m) => { vistas.push(m); return true; };
    const rows = await enviar();
    expect(vistas).toHaveLength(1);
    expect(vistas[0]).toContain('corrida 901 · M04');
    expect(ids(anuladas(rows)).sort()).toEqual(['AU-C-901-M04-t1-p1', 'AU-C-901-M04-t2-p1', 'AU-S-901-M04-t1-s1']);
    expect(H._audRaw().map((r) => r.id)).toEqual(['AUE-902-M04']);
  });

  it('«es OTRA auditoría» no anula nada y conserva la primera; «Cancelar» no guarda nada', async () => {
    await empezar();
    H.modelo().corrida = '902';
    window.confirm = () => false;
    H.audGuardar();
    expect(H._audRaw().map((r) => r.id)).toEqual(['AUE-901-M04']);
    const resp = [false, true]; window.confirm = () => resp.shift();
    expect(anuladas(await enviar())).toEqual([]);
    expect(H._audRaw().map((r) => r.id).sort()).toEqual(['AUE-901-M04', 'AUE-902-M04']);
  });

  it('🔴 recargada la página se sigue sabiendo de cuál venía el borrador', async () => {
    await empezar();
    H.renderAud();
    H.audFila(fp().querySelector('[data-as="cosechas"][data-ai="0"][data-af="guia"]'), false);   // teclear guarda el borrador
    H.olvidarModelo();   // recargar: el borrador vuelve de su sitio
    H.modelo().cosechas[1].tanque = '7';
    expect(ids(anuladas(await enviar()))).toEqual(['AU-C-901-M04-t2-p1']);
  });

  it('🔴 «Nueva» y recargar: el borrador nuevo ya no viene de la anterior (no pregunta ni anula)', async () => {
    await empezar();
    H.audNueva();
    H.olvidarModelo();
    Object.assign(H.modelo(), audit({ corrida: '905', cosechas: [CO({ cantidad: '9' })] }));
    const vistas = []; window.confirm = (m) => { vistas.push(m); return true; };
    expect(anuladas(await enviar())).toEqual([]);
    expect(vistas).toEqual([]);
  });

  it('🔴 lo que espera en la cola llegará: corregirlo antes también lo anula', () => {
    Object.assign(H.modelo(), audit({ cosechas: [CO({ tanque: '2', cantidad: '2000' })] }));
    H.audGuardar();
    const r = H._audRaw()[0];
    H._saveSyncQueue([{ mark: { kind: 'auditoria', keys: [r.id + '@' + r.ts] }, payload: H.buildAudPayload([r]) }]);
    H.modelo().cosechas[0].tanque = '7';
    H.setToast((m) => { H.ultimoAviso = m; });
    H.audGuardar();
    expect(H._audRaw()[0].anular.map((a) => a.id)).toEqual(['AU-C-901-M04-t2-p1']);
    expect(H.ultimoAviso).toContain('1 de antes quedan anuladas');
  });

  it('🔴 punto 9 · al cambiar la corrida, el envío cubre la versión de antes que esperaba en la cola', async () => {
    Object.assign(H.modelo(), audit({ cosechas: [CO({ tanque: '2', cantidad: '2000' })] }));
    H.audGuardar();
    const r = H._audRaw()[0], marcas = [];
    H.modelo().corrida = '902';
    H.poner('gasUrl', () => 'https://script.google.com/macros/s/PRUEBA/exec');
    H.poner('syncRateOk', () => true);
    H.poner('postPayload', async (p, u, o) => { marcas.push(o.mark); return true; });
    H.audGuardar();
    await H.syncAllPendingAud();
    expect(marcas).toHaveLength(1);
    expect(marcas[0].kind).toBe('auditoria');
    expect(marcas[0].keys).toHaveLength(1);
    expect(marcas[0].keys[0]).toMatch(/^AUE-902-M04@/);
    expect(marcas[0].cubre).toEqual([r.id + '@' + r.ts]);
  });

  it('🔴 auditoría de B · la corregida espera en la cola: una 901 nueva no la toma por suya ni anula después sus filas', async () => {
    await empezar();
    H.modelo().corrida = '902';
    H.audGuardar();
    const c = H._audRaw()[0];
    H._saveSyncQueue([{ mark: H._colaMarcaDe('auditoria', c), payload: H.buildAudPayload([c]) }]);
    expect(c.vieneDe).toHaveLength(1);
    H.audNueva();
    Object.assign(H.modelo(), audit({ cosechas: [CO({ tanque: '5', cantidad: '7' })] }));
    H.audGuardar();
    H.modelo().obs = 'x';
    H.audGuardar();   // con la cola aún sin vaciar
    expect(H._audRaw().find((r) => r.id === 'AUE-901-M04').enviados.map((x) => x.id)).toEqual([]);
    H._saveSyncQueue([]);
    globalThis.localStorage.setItem('larv4_aud_records', JSON.stringify(H._audRaw().filter((r) => r.id !== 'AUE-902-M04')));   // quitada o caducada
    H.modelo().obs = 'y';
    H.audGuardar();
    expect(H._audRaw()[0].anular).toEqual([]);
  });

  it('una fila que sigue viva en OTRA auditoría del dispositivo no se anula', async () => {
    await empezar();
    H.audNueva();
    await empezar({ modulo: 'M05', siembras: [], cosechas: [CO({ tanque: '2', cantidad: '2000' }), CO({ tanque: '3', cantidad: '1' })] });
    H.modelo().cosechas.shift();
    expect(anuladas(await enviar())).toEqual([]);
  });
});

describe('Punto 4 · la partida no cambia sola', () => {
  const teclear = (i, k, v) => { const el = fp().querySelector('[data-as="cosechas"][data-ai="' + i + '"][data-af="' + k + '"]'); el.value = v; H.audFila(el, false); };
  const partidas = () => H.modelo().cosechas.map((c) => c.partida);
  beforeEach(() => { Object.assign(H.modelo(), audit({ cosechas: [CO({ cantidad: '1' }), CO({ cantidad: '2', partida: 2 })] })); H.renderAud(); });

  it('🔴 borrar el tanque y volver a escribir el mismo conserva la partida', () => {
    teclear(0, 'tanque', ''); teclear(0, 'tanque', '1');
    expect(partidas()).toEqual([1, 2]);
    teclear(0, 'tanque', '12');
    expect(partidas(), 'otro tanque: la siguiente libre del suyo').toEqual([1, 2]);
    teclear(1, 'tanque', '12');
    expect(partidas()).toEqual([1, 2]);
  });

  it('si mientras tanto otra ocupó su partida, no la repite', () => {
    teclear(0, 'tanque', '5');
    H.modelo().cosechas.push(CO({ cantidad: '3', partida: 1 }));
    H.renderAud();
    teclear(0, 'tanque', '1');
    expect(partidas()).toEqual([3, 2, 1]);
  });

  it('🔴 pegar sobre filas que ya estaban (mismo tanque) conserva sus partidas', () => {
    const el = fp().querySelector('[data-as="cosechas"][data-ai="0"][data-af="cantidad"]');
    H.audPegar({ target: el, clipboardData: { getData: () => '10\t9.5' }, preventDefault() {} });
    expect(H.modelo().cosechas.map((c) => String(c.cantidad))).toEqual(['10', '2']);
    expect(partidas()).toEqual([1, 2]);
  });
});
