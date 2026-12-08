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
  'renderCamChequeador', 'camEntrar', 'camSalir', 'camModoCrear', 'camRefrescar', 'camEscogerModulo', 'camMarcarTanque', 'camReservar',
  'camSoltar', 'camLiberar', 'camSoltarEl', 'camLiberarEl', 'camEscogerEncTq', 'camEncCambio', 'camCopiarMarca', 'camEnviarEncuesta', 'camAbrirSeguimiento',
  'camCerrarSeguimiento', 'camPendientes', 'camEncuestaFila', 'camEncuestaVacia'];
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
    + '\ntry{ H.setCamPost=function(f){_camPost=f;}; }catch(_){}'
    + '\ntry{ H.setLeer=function(f){_madHojaFresca=f;}; }catch(_){}'
    + '\ntry{ H.setVista=function(m,t){ curMod=m; curTab=t; }; }catch(_){}'
    + '\ntry{ H.ses=function(){ return _camSes; }; }catch(_){}'
    + '\ntry{ H.olvidar=function(){ _camSes=null; _camDat={ res:null, enc:null, larv:{}, mic:null, error:"" }; _camUi={ mod:"", sel:{}, tq:"", copiar:{}, creando:false, ocupado:false }; }; }catch(_){}\n})();';
  globalThis.__ENG = H;
  new Function('window', 'document', 'localStorage', 'globalThis', readFileSync(ENGINE, 'utf8') + epilogo)(
    window, document, globalThis.localStorage, globalThis,
  );
  H.setToast((m) => { H.avisos.push(m); });
});

/* ── Las hojas de mentira ── */
let hojas, envios, respuesta;
const HOY = () => H.today();
const larv = (f, tq, extra = {}) => Object.assign({ Fecha: f, Corrida: '920', 'Módulo': 'M03', Tanque: 'TQ ' + tq, 'Población': '', Lote: '', 'Estadío': '', Toneladas: '', Destino: '' }, extra);
const res = (tq, quien, extra = {}) => Object.assign({ Fecha: HOY(), Hora: '07:00', Chequeador: quien, 'Módulo': 'M03', Corrida: '920', Tanque: 'TQ ' + tq, Estado: 'Activa', 'Fecha de cierre': '', 'Cerrada por': '', ID: 'R|M03|920|' + tq + '|x' }, extra);
const encHoja = (tq, fecha, v = 'No', hora = '07:30') => {
  const e = H.camEncuestaVacia(); H.CAM_ITEMS.forEach((it) => { e.r[it.k] = v; if (v === 'Sí') e.p[it.k] = '4'; }); e.revisoMicro = 'Sí';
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
  H.setLeer(async (n) => (hojas[n] ? hojas[n].map((r) => ({ ...r })) : []));
  H.setCamPost(async (b) => { envios.push(JSON.parse(JSON.stringify(b))); return respuesta(b); });
  H.setVista(H.CAM_MOD, 'chequeador');
  H.renderCamChequeador();
});

const $ = (s) => document.querySelector(s);
const fp = () => $('#fp-chequeador');
async function entrar(nombre = 'Laura Conde', clave = '2468') {
  $('#cam-nombre').value = nombre; $('#cam-clave').value = clave;
  await H.camEntrar(false);
}
const marcar = (k, v) => { const r = fp().querySelector(`input[name="cam-r-${k}"][value="${v}"]`); expect(r, k + ' ' + v).not.toBeNull(); r.checked = true; H.camEncCambio(r); return r; };
const todoNo = () => { H.CAM_ITEMS.forEach((it) => marcar(it.k, 'No')); marcar('revisoMicro', 'Sí'); };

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
  it('🔴 entra con el GAS; la clave NO queda en el dispositivo', async () => {
    await entrar();
    expect(envios[0]).toEqual({ cam: 'entrar', nombre: 'Laura Conde', clave: '2468' });
    expect(H.ses()).toEqual({ nombre: 'Laura Conde', clave: '2468' });
    expect(fp().textContent).toContain('👤 Laura Conde');
    for (let i = 0; i < localStorage.length; i++) expect(localStorage.getItem(localStorage.key(i))).not.toContain('2468');
  });
  it('clave mala: se queda fuera y dice por qué', async () => {
    respuesta = () => ({ status: 'error', message: 'Clave equivocada.' });
    await entrar();
    expect(H.ses()).toBe(null);
    expect(H.avisos.join(' ')).toContain('Clave equivocada.');
    expect($('#cam-nombre')).not.toBeNull();
  });
  it('sin 4 dígitos ni se pregunta al servidor', async () => {
    await entrar('Laura Conde', '12');
    expect(envios).toEqual([]);
  });
  it('crear la clave pide repetirla igual', async () => {
    H.camModoCrear(true);
    $('#cam-nombre').value = 'Luis Méndez'; $('#cam-clave').value = '1357'; $('#cam-clave2').value = '1358';
    await H.camEntrar(true);
    expect(envios).toEqual([]);
    $('#cam-clave2').value = '1357';
    await H.camEntrar(true);
    expect(envios[0]).toEqual({ cam: 'crearClave', nombre: 'Luis Méndez', clave: '1357' });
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
    expect(r).toEqual({ cam: 'reservar', nombre: 'Laura Conde', clave: '2468', tanques: [{ modulo: 'M03', corrida: '920', tanque: 3 }] });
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
    expect(envios.find((e) => e.cam === 'soltar')).toEqual({ cam: 'soltar', nombre: 'Laura Conde', clave: '2468', id: 'R|M03|920|1|x' });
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
  it('el punto del módulo y los pendientes cuentan los borradores', async () => {
    await entrar();
    todoNo();
    expect(H._pendientesDelModulo()).toEqual([1, 'encuesta(s) sin enviar']);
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
    expect(t).toContain('Sí 4 %');
    expect(t).toContain('Microbiología (1)');
    expect(t).toContain('Elevado');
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
    await entrar('Supervisor', '9090');
    const t = fp().textContent;
    expect(t).toContain('Liberar tanques');
    expect(t).toContain('Luis Méndez');
    const lib = [...fp().querySelectorAll('button[onclick="camLiberarEl(this)"]')];
    expect(lib.map((b) => b.getAttribute('data-cam-id'))).toEqual(['R|M03|920|1|x', 'R|M03|920|3|x']);
    expect(fp().querySelector('[data-cam-tq]')).toBe(null);
    await H.camLiberarEl(lib[1]);
    expect(envios.find((e) => e.cam === 'liberar')).toEqual({ cam: 'liberar', nombre: 'Supervisor', clave: '9090', id: 'R|M03|920|3|x' });
  });
});
