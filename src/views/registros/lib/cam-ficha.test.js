// @vitest-environment happy-dom
/* ============================================================
   🦐 CAMARONERA · el módulo 17 de Registros y su ficha «Chequeador» (2026-12-08)

   Se ejerce el motor REAL (engine.js) con el marcado de shell.html, como mantenimiento-ficha.test.js. Lo que va al GAS
   (_camPost) y lo que se lee de las hojas (_madHojaFresca) se sustituyen por dobles: aquí no se escribe nada en ningún
   sitio. Las reglas puras están en camaronera.model.test.js y las del servidor en cam-gas.test.js; aquí, lo que el
   chequeador ve y lo que la ficha MANDA. Datos ficticios.
   ============================================================ */
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ENGINE = join(process.cwd(), 'public/registros/engine.js');
const SHELL = join(process.cwd(), 'src/views/registros/shell.html');
const EXPORTAR = ['CAM_MOD', 'CAM_TABS', 'TAB_META', 'PINS', 'CAM_ENC_HEADERS', 'CAM_ITEMS', 'CAM_BORR_KEY', 'CAM_CHEQUEADORES',
  'buildGrid', 'pickMod', 'goBack', 'selTab', 'isValidMod', 'isStdMod', 'mLabel', 'updateDots', '_pendientesDelModulo', 'today',
  'renderCamChequeador', 'camEntrar', 'camSalir', 'camNombreCambio', 'camActualizar', 'CAM_CACHE_KEY', 'CAM_LARV_COLS', 'camFirmaEmpezar', 'camFirmaPunto', 'camFirmaTerminar', 'camFirmaBorrar', 'camRefrescar', 'camEscogerModulo', 'camMarcarTanque', 'camReservar',
  'camSoltar', 'camLiberar', 'camSoltarEl', 'camLiberarEl', 'camEscogerEncTq', 'camEncCambio', 'camCopiarMarca', 'camEnviarEncuesta', 'camAbrirSeguimiento',
  'camCerrarSeguimiento', 'camEncIr', 'camEncSiguiente', 'camEncAnterior', 'camEncTodoNormal', 'CAM_BLOQUES', 'camSegFecha', 'camSegHoy', 'camSegTodo', 'camPendientes', 'camBorrUsar', 'camBorrDescartar', 'camEncuestaFila', 'camEncuestaVacia'];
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
    + '\ntry{ H.camPostOrig=_camPost; H.conUrl=function(u){gasUrl=function(){return u;};}; }catch(_){}'
    + '\ntry{ var _lsReal=_lsSet; H.conLsSet=function(f){ _lsSet = f || _lsReal; }; }catch(_){}'
    + '\ntry{ H.setCamPost=function(f){_camPost=f;}; }catch(_){}'
    + '\ntry{ H.madHojaFrescaOrig=_madHojaFresca; }catch(_){}'
    + '\ntry{ H.setLeer=function(f){_madHojaFresca=f;}; }catch(_){}'
    + '\ntry{ H.setVista=function(m,t){ curMod=m; curTab=t; }; }catch(_){}'
    + '\ntry{ H.ses=function(){ return _camSes; }; }catch(_){}'
    + '\ntry{ H.olvidar=function(){ _camSes=null; _camDat={ res:null, enc:null, larv:{}, larvTs:{}, mic:null, error:"", baseTs:0, cacheTs:0 }; _camUi={ mod:"", sel:{}, tq:"", copiar:{}, ocupado:false }; _camVuelo={ base:null, larv:{}, mic:null }; _camLocal=[]; _camActualizando=0; _camRepintarLuego=false; _camGen++; }; }catch(_){}\n})();';
  globalThis.__ENG = H;
  new Function('window', 'document', 'localStorage', 'globalThis', readFileSync(ENGINE, 'utf8') + epilogo)(
    window, document, globalThis.localStorage, globalThis,
  );
  H.setToast((m) => { H.avisos.push(m); });
});

/* ── Las hojas de mentira ── */
let hojas, envios, respuesta, leidas;
const HOY = () => H.today();
const larv = (f, tq, extra = {}) => Object.assign({ Fecha: f, Corrida: '920', 'Módulo': 'M03', Tanque: 'TQ ' + tq, 'Población': '', Lote: '', 'Estadío': '', Toneladas: '', Destino: '' }, extra);
const res = (tq, quien, extra = {}) => Object.assign({ Fecha: HOY(), Hora: '07:00', Chequeador: quien, 'Módulo': 'M03', Corrida: '920', Tanque: 'TQ ' + tq, Estado: 'Activa', 'Fecha de cierre': '', 'Cerrada por': '', ID: 'R|M03|920|' + tq + '|x' }, extra);
const FIRMA_HOJA = '10,20 30,40 50,60;100,50 120,55';
const encHoja = (tq, fecha, v = 'No', hora = '07:30') => {
  const e = H.camEncuestaVacia(); H.CAM_ITEMS.forEach((it) => { e.r[it.k] = v; if (v === 'Sí') e.p[it.k] = '4'; }); e.revisoMicro = 'Sí'; e.firma = FIRMA_HOJA;
  const f = H.camEncuestaFila(e, { fecha, hora, chequeador: 'Laura Conde', modulo: 'M03', corrida: '920', tanque: tq });
  return Object.fromEntries(H.CAM_ENC_HEADERS.map((h, i) => [h, f[i]]));
};

beforeEach(() => {
  globalThis.localStorage.clear();
  H.olvidar();
  H.avisos = [];
  window.confirm = () => true;
  envios = [];
  respuesta = (b) => ({ status: 'ok', resultados: (b.tanques || []).map((t) => ({ ...t, estado: 'reservado' })) });
  hojas = {
    'Camaronera Reservas': [],
    'Camaronera Encuestas': [],
    'Datos Larvicultura - M03': [
      larv('2026-11-01', 1, { 'Población': 6100000, Lote: 'XA', 'Estadío': 'N5' }),
      larv('2026-11-09', 1, { 'Estadío': 'PL2', Toneladas: 29 }),
      larv('2026-11-01', 2, { 'Población': 6200000, Lote: 'XB', 'Estadío': 'N5' }),
      larv('2026-11-01', 3, { 'Población': 6300000, Lote: 'XC', 'Estadío': 'N5' }),
      larv('2026-11-10', 4, { 'Estadío': 'PL12', Destino: 'Destino A' }),
    ],
    'Microbiología': [
      { 'Fecha muestreo': '2026-11-05', Departamento: 'Larvicultura', 'Módulo/Sala': 3, Corrida: 920, 'TQ/N°': 1, 'Tipo de muestra': 'Animal', 'V.Totales UFC': 2100, 'V.Totales Nivel': 'Elevado' },
    ],
  };
  leidas = [];
  H.setLeer(async (n, cols) => { leidas.push([n, cols]); return hojas[n] ? hojas[n].map((r) => ({ ...r })) : []; });
  H.setCamPost(async (b) => { envios.push(JSON.parse(JSON.stringify(b))); return respuesta(b); });
  H.setVista(H.CAM_MOD, 'chequeador');
  H.renderCamChequeador();
});

const $ = (s) => document.querySelector(s);
const fp = () => $('#fp-chequeador');
/* Abre el módulo con las hojas de ESTA prueba (la precarga lee al abrir) y entra. */
async function entrar(nombre = 'Laura Conde') {
  H.olvidar(); H.renderCamChequeador();
  $('#cam-nombre').value = nombre;
  await H.camEntrar();
}
/* Firma con el «dedo»: eventos de puntero sobre el recuadro (en happy-dom el recuadro mide 0: el puntero va 1:1 al lienzo). */
const puntero = (tipo, x, y) => $('#cam-firma').dispatchEvent(new window.PointerEvent(tipo, { clientX: x, clientY: y, pointerId: 1, bubbles: true, cancelable: true }));
function firmar(trazos = [[[10, 10], [40, 30], [70, 20]], [[100, 60], [140, 90], [180, 70]]]) {
  for (const t of trazos) { puntero('pointerdown', ...t[0]); t.slice(1).forEach((q) => puntero('pointermove', ...q)); puntero('pointerup', ...t[t.length - 1]); }
}
const marcar = (k, v) => { const r = fp().querySelector(`input[name="cam-r-${k}"][value="${v}"]`); expect(r, k + ' ' + v).not.toBeNull(); r.checked = true; H.camEncCambio(r); return r; };
const todoNo = (conFirma = true) => { H.CAM_ITEMS.forEach((it) => marcar(it.k, 'No')); marcar('revisoMicro', 'Sí'); if (conFirma) firmar(); };

describe('Camaronera · la baldosa, el PIN y la pestaña', () => {
  it('🔴 la carátula tiene «🦐 Camaronera»; módulo 17, PIN 2028, no es larvicultura; una sola pestaña', () => {
    H.goBack();
    const t = document.getElementById('mc17');
    expect(t, 'falta la baldosa').not.toBeNull();
    expect(t.textContent).toContain('Camaronera');
    expect(t.classList.contains('mc-cam')).toBe(true);
    expect(H.CAM_MOD).toBe(17);
    expect(H.PINS[17]).toBe('2028');
    expect(H.isValidMod(17)).toBe(true);
    expect(H.isStdMod(17)).toBe(false);
    expect(H.mLabel(17)).toBe('Cam');
    expect(H.CAM_TABS).toEqual(['chequeador']);
    expect(H.TAB_META.chequeador).toEqual(['🦐', 'Chequeador']);
    expect($('#fp-chequeador')).not.toBeNull();
  });
});

describe('Camaronera · entrar', () => {
  it('la lista son los cinco y el Supervisor', () => {
    const ops = [...fp().querySelectorAll('#cam-nombre option')].map((o) => o.value).filter(Boolean);
    expect(ops).toEqual([...H.CAM_CHEQUEADORES, 'Supervisor']);
  });
  it('🔴 entra sólo con el nombre: sin clave y sin preguntar al servidor', async () => {
    expect(fp().querySelector('input[type="password"]')).toBe(null);
    expect(fp().textContent).not.toMatch(/clave/i);
    await entrar();
    expect(envios.filter((e) => e.cam)).toEqual([]);
    expect(H.ses()).toEqual({ nombre: 'Laura Conde' });
    expect(fp().textContent).toContain('👤 Laura Conde');
  });
  it('sin nombre no entra', async () => {
    await entrar('');
    expect(H.ses()).toBe(null);
    expect(H.avisos.pop()).toContain('Escoge tu nombre');
  });
});

describe('Camaronera · escoger tanques', () => {
  it('🔴 la rejilla: libre, de otro (sin decir quién), despachado y sin registros; sólo los libres se marcan', async () => {
    hojas['Camaronera Reservas'] = [res(2, 'Luis Méndez')];
    await entrar();
    const sel = fp().querySelector('select[onchange="camEscogerModulo(this)"]');
    sel.value = 'M03';
    await H.camEscogerModulo(sel);
    const txt = fp().textContent;
    expect(txt).toContain('Corrida en curso: 920');
    expect(txt).toContain('De otra persona');
    expect(txt).not.toContain('Luis Méndez');
    expect(txt).toContain('Despachado');
    expect(fp().querySelectorAll('[data-cam-tq]').length).toBe(2);   // TQ 1 y TQ 3
  });
  it('🔴 reservar manda módulo, corrida en curso y tanque de los marcados', async () => {
    await entrar();
    const sel = fp().querySelector('select[onchange="camEscogerModulo(this)"]');
    sel.value = 'M03'; await H.camEscogerModulo(sel);
    const cb = fp().querySelector('[data-cam-tq="3"]'); cb.checked = true; H.camMarcarTanque(cb);
    await H.camReservar();
    const r = envios.find((e) => e.cam === 'reservar');
    expect(r).toEqual({ cam: 'reservar', nombre: 'Laura Conde', tanques: [{ modulo: 'M03', corrida: '920', tanque: 3 }] });
  });
  it('si no confirma, no se manda nada', async () => {
    await entrar();
    const sel = fp().querySelector('select[onchange="camEscogerModulo(this)"]');
    sel.value = 'M03'; await H.camEscogerModulo(sel);
    const cb = fp().querySelector('[data-cam-tq="1"]'); cb.checked = true; H.camMarcarTanque(cb);
    window.confirm = () => false;
    await H.camReservar();
    expect(envios.some((e) => e.cam === 'reservar')).toBe(false);
  });
});

describe('Camaronera · mis tanques', () => {
  it('🔴 «Soltar» sólo hoy y sin encuestas', async () => {
    hojas['Camaronera Reservas'] = [res(1, 'Laura Conde'), res(3, 'Laura Conde', { Fecha: '2026-01-02', ID: 'R|M03|920|3|y' })];
    hojas['Camaronera Encuestas'] = [];
    await entrar();
    const botones = [...fp().querySelectorAll('button')].filter((b) => b.textContent === 'Soltar');
    expect(botones.length).toBe(1);
    expect(botones[0].getAttribute('data-cam-id')).toBe('R|M03|920|1|x');
    await H.camSoltarEl(botones[0]);
    expect(envios.find((e) => e.cam === 'soltar')).toEqual({ cam: 'soltar', nombre: 'Laura Conde', id: 'R|M03|920|1|x' });
  });
  it('un tanque mío ya despachado sale como terminado y sin encuesta', async () => {
    hojas['Camaronera Reservas'] = [res(4, 'Laura Conde')];
    await entrar();
    expect(fp().textContent).toContain('✔ Despachado');
    expect(fp().textContent).toContain('Escoge tanques para poder llenar la encuesta');
  });
});

describe('Camaronera · la encuesta', () => {
  beforeEach(() => { hojas['Camaronera Reservas'] = [res(1, 'Laura Conde'), res(3, 'Laura Conde', { ID: 'R|M03|920|3|x' })]; });
  it('🔴 el % aparece sólo con «Sí» (sin repintar)', async () => {
    await entrar();
    const caja = fp().querySelector('[data-cam-pctbox="cromatoforos"]');
    expect(caja.hidden).toBe(true);
    marcar('cromatoforos', 'Sí');
    expect(fp().querySelector('[data-cam-pctbox="cromatoforos"]')).toBe(caja);
    expect(caja.hidden).toBe(false);
    marcar('cromatoforos', 'No');
    expect(caja.hidden).toBe(true);
  });
  it('🔴 incompleta no sale; con «Sí» sin % tampoco', async () => {
    await entrar();
    await H.camEnviarEncuesta();
    expect(envios.some((e) => e.cam === 'encuesta')).toBe(false);
    todoNo(); marcar('nado', 'Sí');
    await H.camEnviarEncuesta();
    expect(envios.some((e) => e.cam === 'encuesta')).toBe(false);
    expect(H.avisos.pop()).toContain('Nado errático');
  });
  it('🔴 manda la fila con las cabeceras del modelo; «copiar» añade el otro tanque; al salir bien, sin borrador', async () => {
    respuesta = (b) => (b.cam === 'encuesta' ? { status: 'ok', fecha: HOY(), hora: '08:00', resultados: b.rows.map((f) => ({ modulo: 'M03', corrida: '920', tanque: Number(String(f[5]).replace('TQ ', '')), estado: 'guardada' })) } : { status: 'ok' });
    await entrar();
    todoNo(); marcar('cromatoforos', 'Sí');
    const pct = fp().querySelector('[data-cam-pct="cromatoforos"]'); pct.value = '5'; H.camEncCambio(pct);
    expect(H.camPendientes()).toBe(1);
    const cp = fp().querySelector('[data-cam-copiar]'); cp.checked = true; H.camCopiarMarca(cp);
    await H.camEnviarEncuesta();
    const e = envios.find((x) => x.cam === 'encuesta');
    expect(e.headers).toEqual(H.CAM_ENC_HEADERS);
    expect(e.rows.map((f) => f[5])).toEqual(['TQ 1', 'TQ 3']);
    const o = Object.fromEntries(H.CAM_ENC_HEADERS.map((h, i) => [h, e.rows[0][i]]));
    expect(o).toMatchObject({ Chequeador: 'Laura Conde', 'Módulo': 'M03', Corrida: '920', 'Cromatóforos expandidos': 'Sí', 'Cromatóforos expandidos %': 5, 'Revisé microbiología': 'Sí' });
    expect(H.camPendientes()).toBe(0);
  });
  it('🔴 si no sale, lo tecleado se queda como borrador y vuelve al reabrir', async () => {
    respuesta = (b) => (b.cam === 'encuesta' ? { status: 'error', message: 'Sin conexión con Google' } : { status: 'ok' });
    await entrar();
    todoNo();
    await H.camEnviarEncuesta();
    expect(H.camPendientes()).toBe(1);
    H.renderCamChequeador();
    expect(fp().textContent).toContain('Borrador sin enviar');
    expect(fp().querySelector('input[name="cam-r-nado"][value="No"]').checked).toBe(true);
  });
  it('la de hoy ya enviada se carga para corregirla y avisa que se reemplaza', async () => {
    hojas['Camaronera Encuestas'] = [encHoja(1, HOY(), 'Sí', '06:45')];
    await entrar();
    expect(fp().textContent).toContain('Ya la llenaste hoy a las 06:45');
    expect(fp().querySelector('input[name="cam-r-necrosis"][value="Sí"]').checked).toBe(true);
    expect(fp().querySelector('[data-cam-pct="necrosis"]').value).toBe('4');
  });
  /* 2026-12-25 (diagnóstico, punto 22) · contaban como pendientes para siempre, sin salir en ningún sitio. */
  describe('🔴 las encuestas a medias de otro día se enseñan, para usarlas hoy o descartarlas', () => {
    const caja = () => document.querySelector('#fp-chequeador [data-cam-atrasados]');
    const boton = (re, i = 0) => [...caja().querySelectorAll('button')].filter((b) => re.test(b.textContent))[i];
    const plantar = (o) => localStorage.setItem(H.CAM_BORR_KEY, JSON.stringify(o));
    const vieja = () => { const e = H.camEncuestaVacia(); e.r[H.CAM_ITEMS[0].k] = 'No'; e.firma = FIRMA_HOJA; return { fecha: '2026-12-01', e }; };

    it('«Usarla para hoy» la abre como borrador de hoy, sin la firma de aquel día', async () => {
      plantar({ 'M03|920|3': vieja() });
      await entrar();
      expect(caja().textContent).toContain('M03');
      H.camBorrUsar(boton(/Usarla/));
      const b = JSON.parse(localStorage.getItem(H.CAM_BORR_KEY))['M03|920|3'];
      expect([b.fecha, b.e.r[H.CAM_ITEMS[0].k], b.e.firma]).toEqual([HOY(), 'No', '']);
      expect(caja()).toBe(null);
      expect(document.getElementById('fp-chequeador').textContent).toContain('Borrador sin enviar en este dispositivo');
      expect(document.querySelector('#fp-chequeador input[name="cam-r-' + H.CAM_ITEMS[0].k + '"][value="No"]').checked).toBe(true);
    });

    it('la de un tanque que ya no es suyo sólo se puede descartar, y al hacerlo deja de estar pendiente', async () => {
      plantar({ 'M09|600|2': vieja() });
      await entrar();
      expect(caja().textContent).toContain('no es tuyo ahora');
      expect(boton(/Usarla/)).toBeUndefined();
      expect(H.camPendientes()).toBe(1);
      window.confirm = () => false;
      H.camBorrDescartar(boton(/Descartar/));
      expect(H.camPendientes()).toBe(1);
      window.confirm = () => true;
      H.camBorrDescartar(boton(/Descartar/));
      expect([H.camPendientes(), caja()]).toEqual([0, null]);
    });

    it('el borrador de HOY de un tanque suyo no sale ahí: es el que se está llenando', async () => {
      plantar({ 'M03|920|3': { ...vieja(), fecha: HOY() } });
      await entrar();
      expect(caja()).toBe(null);
    });
  });

  /* 2026-12-25 (diagnóstico, punto 23) · decía «no se guardó nada» aunque el GAS hubiera escrito después de los 40 s. */
  it('🔴 sólo afirma que no se guardó si no había red; si se cortó a mitad, dice que no se sabe', async () => {
    const f = globalThis.fetch, red = Object.getOwnPropertyDescriptor(navigator, 'onLine');
    const conRed = (v) => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => v });
    globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); };
    H.conUrl('https://script.google.com/macros/s/AKfycbPRUEBA/exec');
    try {
      conRed(false);
      expect((await H.camPostOrig({ cam: 'encuesta' })).message).toContain('no se guardó nada');
      conRed(true);
      expect((await H.camPostOrig({ cam: 'encuesta' })).message).toContain('no se sabe si se guardó');
    } finally {
      globalThis.fetch = f;
      if (red) Object.defineProperty(navigator, 'onLine', red); else delete navigator.onLine;
    }
  });
  it('el punto del módulo y los pendientes cuentan los borradores', async () => {
    await entrar();
    todoNo();
    expect(H._pendientesDelModulo()).toEqual([1, 'encuesta(s) sin enviar']);
  });
});

describe('Camaronera · ✍️ la firma', () => {
  beforeEach(() => { hojas['Camaronera Reservas'] = [res(1, 'Laura Conde'), res(3, 'Laura Conde', { ID: 'R|M03|920|3|x' })]; });
  const valor = () => $('#cam-firma-val').value;
  it('🔴 el recuadro está al final de la encuesta, antes de «Guardar»; sin firma no sale', async () => {
    await entrar();
    const svg = $('#cam-firma');
    expect(svg).not.toBeNull();
    const html = fp().innerHTML;
    expect(html.indexOf('id="cam-firma"')).toBeGreaterThan(html.indexOf('data-cam-obs="calidad"'));
    expect(html.indexOf('id="cam-firma"')).toBeLessThan(html.indexOf('Guardar encuesta'));
    todoNo(false);
    await H.camEnviarEncuesta();
    expect(envios.some((e) => e.cam === 'encuesta')).toBe(false);
    expect(H.avisos.pop()).toContain('Falta la firma');
  });
  it('🔴 dibujar con el dedo deja trazos en el recuadro, el valor y el borrador', async () => {
    await entrar();
    firmar();
    expect(valor()).toBe('10,10 40,30 70,20;100,60 140,90 180,70');
    expect($('#cam-firma').querySelectorAll('polyline').length).toBe(2);
    expect($('#cam-firma-vacia').hidden).toBe(true);
    expect(H.camPendientes()).toBe(1);
  });
  it('🔴 la firma va en la fila; con «copiar», la MISMA en cada tanque', async () => {
    respuesta = (b) => (b.cam === 'encuesta' ? { status: 'ok', fecha: HOY(), hora: '08:00', resultados: [] } : { status: 'ok' });
    await entrar();
    todoNo();
    const cp = fp().querySelector('[data-cam-copiar]'); cp.checked = true; H.camCopiarMarca(cp);
    await H.camEnviarEncuesta();
    const e = envios.find((x) => x.cam === 'encuesta');
    const iF = H.CAM_ENC_HEADERS.indexOf('Firma');
    expect(e.rows.map((f) => f[iF])).toEqual(['10,10 40,30 70,20;100,60 140,90 180,70', '10,10 40,30 70,20;100,60 140,90 180,70']);
  });
  it('🔴 sobrevive a un repintado (va en el borrador) y «Borrar firma» la quita', async () => {
    await entrar();
    todoNo();
    H.renderCamChequeador();
    expect(valor()).toBe('10,10 40,30 70,20;100,60 140,90 180,70');
    expect($('#cam-firma').querySelectorAll('polyline').length).toBe(2);
    H.camFirmaBorrar();
    expect(valor()).toBe('');
    expect($('#cam-firma').querySelectorAll('polyline').length).toBe(0);
    await H.camEnviarEncuesta();
    expect(H.avisos.pop()).toContain('Falta la firma');
  });
  it('puntos casi iguales no se apuntan y nada se sale del lienzo', async () => {
    await entrar();
    firmar([[[5, 5], [5, 6], [900, -40], [901, -40]]]);
    expect(valor()).toBe('5,5 300,0');
  });
  it('la de hoy ya enviada se carga con su firma', async () => {
    hojas['Camaronera Encuestas'] = [encHoja(1, HOY())];
    await entrar();
    expect(valor()).toBe(FIRMA_HOJA);
    expect($('#cam-firma').querySelectorAll('polyline').length).toBe(2);
  });
});

describe('Camaronera · 📈 Seguimiento', () => {
  it('🔴 siembra, sembrado, toneladas, lote, sus encuestas y la microbiología del tanque', async () => {
    hojas['Camaronera Reservas'] = [res(1, 'Laura Conde')];
    hojas['Camaronera Encuestas'] = [encHoja(1, '2026-11-08', 'Sí')];
    await entrar();
    await H.camAbrirSeguimiento();
    const t = $('#cam-ov-b').textContent;
    expect($('#cam-ov').classList.contains('open')).toBe(true);
    expect(t).toContain('2026-11-01');
    expect(t).toContain((6100000).toLocaleString('es-EC'));
    expect(t).toContain('29');
    expect(t).toContain('XA');
    expect(t).toContain('Encuestas (1)');
    expect(t).not.toContain('Sí 4 %');                                       // respuesta y % van en casillas separadas
    expect(t).toContain('Microbiología (1)');
    expect(t).toContain('Elevado');
    expect($('#cam-ov-b').querySelector('svg[aria-label="Firma"] polyline')).not.toBeNull();
  });
  it('🔴 bajo cada pregunta, «Resp.» y «%» en casillas separadas, y el «Sí/contestadas» con el color del semáforo', async () => {
    hojas['Camaronera Reservas'] = [res(1, 'Laura Conde')];
    hojas['Camaronera Encuestas'] = [encHoja(1, '2026-11-08', 'Sí'), encHoja(1, '2026-11-09', 'No')];
    await entrar();
    await H.camAbrirSeguimiento();
    const t = $('#cam-ov-b').querySelector('[data-cam-enc-tabla]');
    const [h1, h2] = t.querySelectorAll('thead tr');
    expect([...h1.children].find((th) => th.textContent === H.CAM_ITEMS[0].c).getAttribute('colspan')).toBe('2');
    expect(h2.children.length).toBe(H.CAM_ITEMS.length * 2);
    expect([h2.children[0].textContent, h2.children[1].textContent]).toEqual(['Resp.', '%']);
    const filas = [...t.querySelectorAll('tbody tr')].map((tr) => [...tr.children].map((x) => x.textContent));
    expect(filas[0].slice(0, 4)).toEqual(['2026-11-09 07:30', '0/12', 'No', '—']);   // la más nueva arriba
    expect(filas[1].slice(0, 4)).toEqual(['2026-11-08 07:30', '12/12', 'Sí', '4 %']);
    const sem = [...t.querySelectorAll('[data-cam-sem]')].map((x) => x.getAttribute('data-cam-sem'));
    expect(sem).toEqual(['excelente', 'grave']);
    expect($('#cam-ov-b').querySelector('[data-cam-seg-filtro]').textContent).toContain('Excelente');
  });
  it('🔴 el filtro de UN día: encuestas y microbiología de ese día; «Todo» lo quita; al reabrir, sin filtro', async () => {
    hojas['Camaronera Reservas'] = [res(1, 'Laura Conde')];
    hojas['Camaronera Encuestas'] = [encHoja(1, '2026-11-08'), encHoja(1, '2026-11-09')];
    await entrar();
    await H.camAbrirSeguimiento();
    const b = () => $('#cam-ov-b');
    expect(b().textContent).toContain('Encuestas (2)');
    expect(b().querySelector('#cam-seg-fecha').getAttribute('onchange')).toBe('camSegFecha(this.value)');
    H.camSegFecha('2026-11-09');
    expect(b().textContent).toContain('Encuestas (1)');
    expect(b().querySelector('[data-cam-enc-tabla] tbody tr').children[0].textContent).toBe('2026-11-09 07:30');
    expect(b().textContent).toContain('Microbiología (0)');
    expect(b().textContent).toContain('Sin análisis de microbiología de este tanque el 2026-11-09.');
    expect(b().querySelector('#cam-seg-fecha').value).toBe('2026-11-09');
    H.camSegFecha('2026-11-05');
    expect(b().textContent).toContain('Sin encuestas el 2026-11-05.');
    expect(b().textContent).toContain('Microbiología (1)');
    H.camSegTodo();
    expect(b().textContent).toContain('Encuestas (2)');
    H.camSegHoy();
    expect(b().querySelector('#cam-seg-fecha').value).toBe(HOY());
    H.camSegFecha('no es fecha');
    expect(b().textContent).toContain('Encuestas (2)');
    H.camSegFecha('2026-11-09');
    await H.camAbrirSeguimiento();
    expect(b().textContent).toContain('Encuestas (2)');
  });
  it('🔴 sólo enseña MIS tanques', async () => {
    hojas['Camaronera Reservas'] = [res(1, 'Laura Conde'), res(3, 'Luis Méndez')];
    await entrar();
    await H.camAbrirSeguimiento();
    const t = $('#cam-ov-b').textContent;
    expect(t).toContain('TQ 1');
    expect(t).not.toContain('TQ 3');
  });
});

describe('Camaronera · el Supervisor', () => {
  it('🔴 ve todas las reservas activas con su dueño y libera por ID; no escoge ni encuesta', async () => {
    hojas['Camaronera Reservas'] = [res(1, 'Laura Conde'), res(3, 'Luis Méndez'), res(2, 'Laura Conde', { Estado: 'Soltada' })];
    await entrar('Supervisor');
    const t = fp().textContent;
    expect(t).toContain('Liberar tanques');
    expect(t).toContain('Luis Méndez');
    const lib = [...fp().querySelectorAll('button[onclick="camLiberarEl(this)"]')];
    expect(lib.map((b) => b.getAttribute('data-cam-id'))).toEqual(['R|M03|920|1|x', 'R|M03|920|3|x']);
    expect(fp().querySelector('[data-cam-tq]')).toBe(null);
    await H.camLiberarEl(lib[1]);
    expect(envios.find((e) => e.cam === 'liberar')).toEqual({ cam: 'liberar', nombre: 'Supervisor', id: 'R|M03|920|3|x' });
  });
});

/* ⚡ RAPIDEZ (ronda 6, 08-12): qué se lee, cuándo y cuántas veces. Medido antes: todo en serie al entrar, otra vez al
   escoger el módulo y otra vez tras reservar o guardar. */
describe('Camaronera · ⚡ rapidez', () => {
  const cuantas = (n) => leidas.filter((x) => x[0] === n).length;
  const espera = (ms = 0) => new Promise((r) => setTimeout(r, ms));
  beforeEach(() => { hojas['Camaronera Reservas'] = [res(1, 'Laura Conde')]; });

  it('🔴 al abrir el módulo, ANTES del nombre, ya se piden Reservas y Encuestas, las dos a la vez', async () => {
    const pedidas = []; const sueltas = [];
    H.setLeer((n) => { pedidas.push(n); return new Promise((ok) => sueltas.push(() => ok(hojas[n] || []))); });
    H.olvidar(); H.renderCamChequeador();
    expect(pedidas.sort()).toEqual(['Camaronera Encuestas', 'Camaronera Reservas']);   // las dos, sin esperar a la primera
    sueltas.forEach((f) => f()); await espera();
  });
  it('🔴 al escoger el nombre ya se pide su módulo; «Entrar» no vuelve a pedir nada de lo que está en camino o recién leído', async () => {
    H.olvidar(); leidas.length = 0; H.renderCamChequeador(); await espera();
    expect([cuantas('Camaronera Reservas'), cuantas('Camaronera Encuestas'), cuantas('Datos Larvicultura - M03')]).toEqual([1, 1, 0]);
    const sel = $('#cam-nombre'); sel.value = 'Laura Conde'; H.camNombreCambio(sel);
    expect(cuantas('Datos Larvicultura - M03')).toBe(1);
    await H.camEntrar();
    expect([cuantas('Camaronera Reservas'), cuantas('Camaronera Encuestas'), cuantas('Datos Larvicultura - M03')]).toEqual([1, 1, 1]);
    expect(fp().textContent).toContain('PL2');
  });
  it('🔴 «Entrar» con la precarga todavía en camino no la repite: espera a la misma', async () => {
    const pedidas = []; const sueltas = [];
    H.setLeer((n) => { pedidas.push(n); return new Promise((ok) => sueltas.push(() => ok(hojas[n] || []))); });
    H.olvidar(); H.renderCamChequeador();
    $('#cam-nombre').value = 'Laura Conde';
    const p = H.camEntrar();
    await espera();
    expect(pedidas.filter((n) => n === 'Camaronera Reservas').length).toBe(1);
    while (sueltas.length) sueltas.shift()();
    await espera(); while (sueltas.length) sueltas.shift()();
    await p;
    expect(pedidas.filter((n) => n === 'Camaronera Reservas').length).toBe(1);
    expect(fp().textContent).toContain('TQ 1');
  });
  it('Larvicultura se pide sólo con sus columnas', async () => {
    await entrar();
    const l = leidas.find((x) => x[0] === 'Datos Larvicultura - M03');
    expect(l[1]).toEqual(H.CAM_LARV_COLS);
    expect(H.CAM_LARV_COLS).toEqual(expect.arrayContaining(['Fecha', 'Corrida', 'Tanque', 'Población', 'Lote', 'Estadío', 'Toneladas', 'Destino', 'Biomasa']));
  });
  it('🔴 escoger un módulo recién leído NO lo vuelve a pedir y la rejilla sale al instante', async () => {
    await entrar();
    const antes = cuantas('Datos Larvicultura - M03');
    const sel = fp().querySelector('select[onchange="camEscogerModulo(this)"]');
    sel.value = 'M03';
    const p = H.camEscogerModulo(sel);
    expect(fp().textContent).toContain('Corrida en curso: 920');   // antes de esperar nada
    await p;
    expect(cuantas('Datos Larvicultura - M03')).toBe(antes);
  });
  it('🔴 reservar: el tanque sale ya en «Mis tanques» con la respuesta del GAS; no se relee Larvicultura', async () => {
    respuesta = (b) => (b.cam === 'reservar' ? { status: 'ok', fecha: HOY(), hora: '09:10', resultados: [{ modulo: 'M03', corrida: '920', tanque: 3, estado: 'reservado', id: 'R|M03|920|3|nuevo' }] } : { status: 'ok' });
    await entrar();
    const sel = fp().querySelector('select[onchange="camEscogerModulo(this)"]');
    sel.value = 'M03'; await H.camEscogerModulo(sel);
    const larv = cuantas('Datos Larvicultura - M03'), base = cuantas('Camaronera Reservas');
    const cb = fp().querySelector('[data-cam-tq="3"]'); cb.checked = true; H.camMarcarTanque(cb);
    const p = H.camReservar();
    await espera();
    const tabla = () => [...fp().querySelectorAll('table')][0].textContent;
    expect(tabla()).toContain('TQ 3');                               // la hoja (de mentira) aún no lo trae
    await p; await espera();
    expect(cuantas('Datos Larvicultura - M03')).toBe(larv);
    expect(cuantas('Camaronera Reservas')).toBe(base + 1);          // sólo Reservas y Encuestas, por detrás
    expect(tabla()).toContain('TQ 3');                               // y lo propio no se pierde aunque la hoja no lo traiga
    expect(fp().querySelector('[data-cam-id="R|M03|920|3|nuevo"]'), 'Soltar con su ID').not.toBeNull();
  });
  it('🔴 la encuesta guardada sale ya como hecha (con la hora del servidor) sin releer Larvicultura', async () => {
    respuesta = (b) => (b.cam === 'encuesta' ? { status: 'ok', fecha: HOY(), hora: '08:05', resultados: [{ modulo: 'M03', corrida: '920', tanque: 1, estado: 'guardada' }] } : { status: 'ok' });
    await entrar();
    const larv = cuantas('Datos Larvicultura - M03');
    todoNo();
    await H.camEnviarEncuesta(); await espera();
    expect(fp().textContent).toContain('✅ 08:05');
    expect(fp().textContent).toContain('Ya la llenaste hoy a las 08:05');
    expect(cuantas('Datos Larvicultura - M03')).toBe(larv);
  });
  it('🔴 lo último leído queda en la tablet (sin firmas, sólo la corrida en curso) y la próxima vez se ve AL INSTANTE', async () => {
    hojas['Camaronera Encuestas'] = [encHoja(1, '2026-11-08')];
    hojas['Datos Larvicultura - M03'].push(larv('2026-05-01', 1, { Corrida: '880', 'Estadío': 'PL9' }));
    await entrar();
    const c = JSON.parse(localStorage.getItem(H.CAM_CACHE_KEY));
    expect(c.res.length).toBe(1);
    expect(c.enc[0].e.firma).toBe('');
    expect(c.larv.M03.f.every((r) => String(r.Corrida) === '920')).toBe(true);
  });
  it('🔴 sin respuesta de Google, entrar enseña ya lo guardado y dice que está actualizando', async () => {
    await entrar();
    H.olvidar();                                       // la memoria de la página se va; la de la tablet no
    H.setLeer(() => new Promise(() => {}));            // Google no contesta
    H.renderCamChequeador();
    $('#cam-nombre').value = 'Laura Conde';
    H.camEntrar();                                     // sin esperar
    await espera();
    expect(fp().textContent).toContain('TQ 1');
    expect(fp().textContent).toContain('PL2');
    expect($('#cam-act').textContent).toContain('Actualizando');
    expect($('#cam-act').textContent).toContain('lo guardado');
  });
  it('🔴 lo que llega mientras se escribe una observación NO repinta (no se pierde el foco); al soltar el campo, sí', async () => {
    await entrar();
    let suelta;
    H.setLeer((n) => (n === 'Camaronera Reservas' ? new Promise((ok) => { suelta = () => ok([res(1, 'Laura Conde'), res(3, 'Laura Conde', { ID: 'R|M03|920|3|x' })]); }) : Promise.resolve(hojas[n] || [])));
    const p = H.camRefrescar();
    const obs = fp().querySelector('[data-cam-obs="estres"]');
    obs.focus(); obs.value = 'escribiendo';
    suelta(); await espera(); await espera();
    expect(fp().querySelector('[data-cam-obs="estres"]')).toBe(obs);      // el mismo campo: no se repintó
    obs.blur(); obs.dispatchEvent(new window.FocusEvent('focusout', { bubbles: true }));
    await espera(5); await p;
    expect(fp().querySelector('[data-cam-obs="estres"]')).not.toBe(obs);  // ahora sí
    expect([...fp().querySelectorAll('table')][0].textContent).toContain('TQ 3');
  });
  it('🔴 Microbiología se lee por detrás tras entrar; 📈 Seguimiento ya no la pide', async () => {
    await entrar();
    expect(cuantas('Microbiología')).toBe(0);
    await espera(1700);
    expect(cuantas('Microbiología')).toBe(1);
    await H.camAbrirSeguimiento();
    expect(cuantas('Microbiología')).toBe(1);
    expect($('#cam-ov-b').textContent).toContain('Elevado');
  }, 8000);
  it('«🔄 Actualizar» sí lo vuelve a leer todo', async () => {
    await entrar();
    const antes = [cuantas('Camaronera Reservas'), cuantas('Datos Larvicultura - M03')];
    await H.camRefrescar();
    expect([cuantas('Camaronera Reservas'), cuantas('Datos Larvicultura - M03')]).toEqual([antes[0] + 1, antes[1] + 1]);
  });
});

describe('_madHojaFresca · las columnas (ronda 6)', () => {
  it('🔴 por el GAS pide sólo esas columnas (&cols=); sin ellas, la hoja entera como siempre', async () => {
    const urls = [];
    const antes = globalThis.fetch;
    const falso = async (u) => { urls.push(String(u)); return { ok: true, text: async () => JSON.stringify({ ok: true, rows: [{ Fecha: '2026-11-01' }] }) }; };
    globalThis.fetch = falso; window.fetch = falso;
    try {
      const f = await H.madHojaFrescaOrig('Datos Larvicultura - M03', ['Fecha', 'Tanque']);
      expect(f).toEqual([{ Fecha: '2026-11-01' }]);
      await H.madHojaFrescaOrig('Microbiología');
    } finally { globalThis.fetch = antes; window.fetch = antes; }
    expect(urls[0]).toContain('p=rows&sheet=Datos%20Larvicultura%20-%20M03');
    expect(urls[0]).toContain('&cols=Fecha%2CTanque');
    expect(urls[1]).not.toContain('&cols=');
  });
});

/* 🃏 La encuesta por TARJETAS (2026-12-08, usuario): una a la vez, pasa sola al completarse, ◀ / ▶, «✔ Todo normal» y
   una última de resumen + firma + guardar. */
describe('Camaronera · la encuesta por tarjetas', () => {
  beforeEach(() => { hojas['Camaronera Reservas'] = [res(1, 'Laura Conde')]; });
  const espera = (ms = 0) => new Promise((r) => setTimeout(r, ms));
  const visible = () => [...fp().querySelectorAll('[data-cam-paso]')].filter((t) => !t.hidden).map((t) => Number(t.getAttribute('data-cam-paso')));
  const tarjeta = (i) => fp().querySelector(`[data-cam-paso="${i}"]`);
  const boton = (i, txt) => [...tarjeta(i).querySelectorAll('button')].find((b) => b.textContent.includes(txt));
  const progTxt = () => fp().querySelector('[data-cam-prog-txt]').textContent;
  const bloque = (i) => H.CAM_BLOQUES[i].items.map((it) => it.k);

  it('🔴 abre en la primera tarjeta: las demás ocultas, un punto por tarjeta y el avance en 0', async () => {
    await entrar();
    expect(visible()).toEqual([0]);
    expect(fp().querySelectorAll('[data-cam-paso]').length).toBe(H.CAM_BLOQUES.length + 1);
    expect(fp().querySelectorAll('[data-cam-dot]').length).toBe(H.CAM_BLOQUES.length + 1);
    expect(progTxt()).toBe('Apartado 1 de 5 · 0/5 listos');
    expect(fp().querySelector('[data-cam-prog-barra]').style.width).toBe('0%');
    expect(tarjeta(0).textContent).toContain('1. Estrés');
    expect(boton(0, 'Anterior')).toBeUndefined();
  });
  it('🔴 al completar el apartado pasa SOLA a la siguiente (tras un instante); el punto queda con ✓ y la barra avanza', async () => {
    await entrar();
    bloque(0).forEach((k) => marcar(k, 'No'));
    expect(visible()).toEqual([0]);                                   // no al instante
    await espera(500);
    expect(visible()).toEqual([1]);
    expect(fp().querySelector('[data-cam-dot="0"]').textContent).toBe('✓');
    expect(progTxt()).toBe('Apartado 2 de 5 · 1/5 listos');
    expect(fp().querySelector('[data-cam-prog-barra]').style.width).toBe('20%');
  });
  it('🔴 con un «Sí» espera al %; al teclearlo pasa (con más margen, para no cortar el número)', async () => {
    await entrar();
    marcar(bloque(0)[0], 'Sí'); marcar(bloque(0)[1], 'No');
    await espera(500);
    expect(visible()).toEqual([0]);
    const caja = fp().querySelector(`[data-cam-pctbox="${bloque(0)[0]}"]`);
    expect(caja.hidden).toBe(false);
    expect(caja.textContent).toContain("¿Qué porcentaje?");                // 2026-12-08: no «¿Qué %?»
    expect(caja.textContent).not.toContain("¿Qué %?");
    const pc = fp().querySelector(`[data-cam-pct="${bloque(0)[0]}"]`);
    pc.value = '1'; H.camEncCambio(pc);
    await espera(600);
    pc.value = '15'; H.camEncCambio(pc);                              // sigue tecleando: el plazo vuelve a empezar
    await espera(700);
    expect(visible()).toEqual([0]);
    await espera(700);
    expect(visible()).toEqual([1]);
  });
  it('🔴 28-12 (punto 9) · si el equipo no tiene espacio para el borrador, se dice', async () => {
    await entrar();
    H.conLsSet(() => false);
    try { marcar(bloque(0)[0], 'No'); } finally { H.conLsSet(null); }
    expect(H.avisos.join(' ')).toContain('el borrador de la encuesta NO se guardó');
  });
  it('🔴 «Siguiente ▶» con el apartado a medias dice qué falta y no pasa; ◀ vuelve; corregir uno completo NO hace saltar', async () => {
    await entrar();
    marcar(bloque(0)[0], 'No');
    expect(boton(0, 'Siguiente').getAttribute('onclick')).toBe('camEncSiguiente()');
    H.camEncSiguiente();
    expect(visible()).toEqual([0]);
    expect(H.avisos.pop()).toContain('Falta responder «' + H.CAM_BLOQUES[0].items[1].t);
    marcar(bloque(0)[1], 'No'); await espera(500);
    expect(visible()).toEqual([1]);
    expect(boton(1, 'Anterior').getAttribute('onclick')).toBe('camEncAnterior()');
    H.camEncAnterior();
    expect(visible()).toEqual([0]);
    marcar(bloque(0)[1], 'No'); await espera(500);
    expect(visible()).toEqual([0]);
  });
  it('🔴 «✔ Todo normal» marca «No» en todo el apartado y pasa; en el 2 la confirmación de microbiología se pide aparte', async () => {
    await entrar();
    expect(boton(0, 'Todo normal').getAttribute('onclick')).toBe('camEncTodoNormal(0)');
    H.camEncTodoNormal(0);
    expect(bloque(0).every((k) => fp().querySelector(`input[name="cam-r-${k}"][value="No"]`).checked)).toBe(true);
    await espera(500);
    expect(visible()).toEqual([1]);
    H.camEncTodoNormal(1);
    expect(H.avisos.pop()).toContain('Falta la confirmación');
    await espera(500);
    expect(visible()).toEqual([1]);
    marcar('revisoMicro', 'Sí'); await espera(500);
    expect(visible()).toEqual([2]);
  });
  it('🔴 «✔ Todo normal» en una tarjeta ya completa (al volver a ella) también pasa a la siguiente', async () => {
    await entrar();
    bloque(0).forEach((k) => marcar(k, 'No')); await espera(500);
    H.camEncAnterior();
    expect(visible()).toEqual([0]);
    H.camEncTodoNormal(0); await espera(500);
    expect(visible()).toEqual([1]);
  });
  it('🔴 las respuestas son botones grandes: el marcado se pinta de su color (Sí rojo, No verde)', async () => {
    await entrar();
    const r = marcar(bloque(0)[0], 'Sí');
    expect(r.closest('label').style.background).toBe('#dc2626');
    const n = fp().querySelector(`input[name="cam-r-${bloque(0)[0]}"][value="No"]`);
    expect(n.closest('label').style.background).toBe('#fff');
    marcar(bloque(0)[0], 'No');
    expect(n.closest('label').style.background).toBe('#16a34a');
    expect(r.closest('label').style.background).toBe('#fff');
  });
  it('🔴 la última: el resumen con el «Sí/contestadas» y lo que salió «Sí»; tocar un apartado vuelve a su tarjeta', async () => {
    await entrar();
    todoNo(false); marcar('nado', 'Sí');
    const pc = fp().querySelector('[data-cam-pct="nado"]'); pc.value = '30'; H.camEncCambio(pc);
    H.camEncIr(5);
    const res = fp().querySelector('#cam-enc-resumen');
    expect(res.querySelector('[data-cam-sem]').textContent).toBe('1/12');
    expect(res.textContent).toContain('Sí: Nado errático 30 %');
    expect(res.textContent).toContain('Sin novedad');
    expect(tarjeta(5).querySelector('#cam-firma')).not.toBeNull();
    expect(boton(5, 'Guardar encuesta')).toBeTruthy();
    expect(res.querySelector('[data-cam-res="3"]').getAttribute('onclick')).toBe('camEncIr(3)');
    H.camEncIr(3);
    expect(visible()).toEqual([3]);
  });
  it('🔴 con un borrador a medias abre en la primera tarjeta incompleta; con la de hoy ya guardada, en la última', async () => {
    await entrar();
    bloque(0).forEach((k) => marcar(k, 'No'));
    bloque(1).forEach((k) => marcar(k, 'No')); marcar('revisoMicro', 'No');
    await entrar();
    expect(visible()).toEqual([2]);
    globalThis.localStorage.removeItem(H.CAM_BORR_KEY);
    hojas['Camaronera Encuestas'] = [encHoja(1, HOY())];
    await entrar();
    expect(visible()).toEqual([5]);
  });
  it('🔴 guardar con un apartado a medias lleva a esa tarjeta', async () => {
    await entrar();
    todoNo();
    const r = fp().querySelector(`input[name="cam-r-${bloque(3)[1]}"]:checked`); r.checked = false; H.camEncCambio(r);
    H.camEncIr(5);
    await H.camEnviarEncuesta();
    expect(visible()).toEqual([3]);
    expect(envios.length).toBe(0);
  });
  it('escribir la observación no hace saltar de tarjeta', async () => {
    await entrar();
    marcar(bloque(0)[0], 'No');
    const o = fp().querySelector('[data-cam-obs="estres"]');
    marcar(bloque(0)[1], 'No');
    o.value = 'nota'; H.camEncCambio(o);
    await espera(600);
    expect(visible()).toEqual([0]);
  });
});
