// @vitest-environment happy-dom
/* AsT · 🧰 EQUIPOS · la pantalla, con el motor REAL y el marcado de shell.html (2026-12-25). Las reglas puras, en
   equipos-ast.model.test.js. Datos FICTICIOS. */
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { eqaSuceso, EQA_HEADERS, eqaFila } from './equipos-ast.model.js';

const FNS = ['eqaAccion', 'eqaPunto', 'eqaTrabajoMarcar', 'eqaPuntoMano', 'eqaCampo', 'eqaTodoBien', 'eqaGuardar', 'eqaEnviar', 'eqaCancelar', 'eqaCorregirEl', 'eqaQuitarEl', 'eqaGrupoVer',
  'eqaSoloPend', 'eqaHistorial', 'eqaTraer', 'eqaEntrar', 'eqaPdf', 'eqaWsp', 'eqaExcelBajar', 'renderEqa', 'loadEqa', 'pickMod', 'chkPin', 'enter', 'selTab', 'updateDots', 'today', '_pendientesDelModulo', '_reconcileMark', '_eqaInv', '_eqaImgLimpiar', 'AST_TABS'];
const H = {};
let avisos = [], hoja = null, envios = [], entrega = true;
beforeAll(async () => {
  const [a, b, c] = await Promise.all([import('./security.js'), import('./modules.js'), import('./reproductivo.data.js')]);
  window.__rgLib = { ...a, ...b, ...c };
  const host = document.createElement('div');
  host.className = 'registros-app';
  host.innerHTML = readFileSync(join(process.cwd(), 'src/views/registros/shell.html'), 'utf8');
  document.body.appendChild(host);
  globalThis.__ENG = H;
  new Function('window', 'document', 'localStorage', 'globalThis', readFileSync(join(process.cwd(), 'public/registros/engine.js'), 'utf8')
    + '\n;(function(){ var H = globalThis.__ENG;\n' + FNS.map((n) => `H[${JSON.stringify(n)}] = ${n};`).join('\n')
    + '\nH.pon=function(o){ toast=o.toast; postPayload=o.post; syncRateOk=function(){return true;}; gasUrl=function(){return "https://script.google.com/macros/s/AKfycbxFICTICIOFICTICIOFICTICIO/exec";}; _madHojaFresca=o.hoja; _madCopiarTexto=o.copiar; };'
    + '\nH.olvidar=function(){ _eqaForm=null; _eqaImg=null; _eqaHojaMem=null; _eqaLeida=0; _eqaVista=""; _eqaSolo=false; _eqaGrupoSel="tab"; curMod=13; curTab="equipos"; };'
    + '\nH.recargar=function(){ _eqaForm=null; _eqaImg=null; _eqaHojaMem=null; };'
    + '\nH.firmar=function(k){ _eqaImg[k]="data:image/png;base64,FIRMA"+k; };\n})();')(window, document, globalThis.localStorage, globalThis);
  H.pon({ toast: (m) => avisos.push(m), post: async (p, u, o) => { envios.push({ p, o }); if (H.alEnviar) H.alEnviar(); return entrega; }, hoja: async () => hoja, copiar: async (t) => { H.copiado = t; return true; } });
});
const $ = (s) => document.querySelector('#fp-equipos ' + s);
const $$ = (s) => [...document.querySelectorAll('#fp-equipos ' + s)];
/* Pulsa o teclea por el manejador que nombra SU atributo, como la pantalla. */
const llama = (el, ev) => { expect(el, 'no está el control').toBeTruthy(); const m = /^(\w+)\((this|true)?\)$/.exec(el.getAttribute('on' + ev) || ''); expect(m && typeof H[m[1]], el.outerHTML.slice(0, 160)).toBe('function'); return H[m[1]](m[2] === 'true' ? true : el); };
const pon = (k, v, i = 0) => { const el = $$(`[data-k="${k}"]`)[i]; el.value = v; llama(el, el.tagName === 'SELECT' ? 'change' : 'input'); };
const accion = (r, eq = 'A') => llama($(`button[data-r="${r}"][data-eq="${eq}"]`), 'click');
const punto = (p, v) => llama($(`button[data-p="${p}"][data-v="${v}"]`), 'click');
const trabajo = (t) => llama($(`button[data-t="${t}"]`), 'click');
const elegir = (k, v) => { pon(k, 'Otro…'); pon(k, v, 1); };
const fila = (s) => Object.fromEntries(EQA_HEADERS.map((h, i) => [h, eqaFila(s)[i]]));
const alta = (d) => eqaSuceso({ registro: 'Alta', fecha: '2026-01-01', id: 'V' + d.eqId, orden: 1, quien: 'Lista', equipo: 'Tablet', codigo: 'T-' + d.eqId, depto: 'Módulo 1', encargado: 'Persona A/ Persona B', estado: 'Estable', adaptador: 'Bien', cable: 'Bien', ...d }, null);

beforeEach(async () => {
  globalThis.localStorage.clear();
  H.olvidar();
  avisos = []; envios = []; entrega = true; H.alEnviar = null; window.confirm = () => true;
  hoja = [alta({ eqId: 'A' }), alta({ eqId: 'B', cable: 'Extraviado', depto: 'Maduración' }), alta({ eqId: 'C', estado: 'Extraviado', depto: 'Algas' }), alta({ eqId: 'O', equipo: 'Oxigenómetro', codigo: 'OX1' }), alta({ eqId: 'P', equipo: 'Oxigenómetro', codigo: 'OX2', depto: 'Cosecha' })].map(fila);
  H.renderEqa();
  await H.eqaTraer(false);
});

describe('🧰 Equipos · la pantalla', () => {
  it('es una pestaña del As. Técnico y enseña cada equipo; los fuera de uso, aparte', () => {
    expect(H.AST_TABS).toContain('equipos');
    expect($$('[data-eqa-eq]').map((x) => x.getAttribute('data-eqa-eq'))).toEqual(['B', 'A', 'C']);
    expect($('').textContent).toContain('0 de 2 revisados');
    expect($('[data-eqa-eq="B"]').textContent).toContain('Cable: Extraviado');
  });
  it('🔴 una revisión entera: sugiere el estado, pide nota y el nombre del encargado, se guarda, sale y queda al día', async () => {
    accion('Revisión');
    llama($('button[onclick="eqaTodoBien()"]'), 'click');
    expect($('#eqa-estado').value).toBe('Estable');
    punto('golpes', 'Mal');
    expect($('#eqa-estado').value).toBe('Dañado');
    H.eqaGuardar();
    expect(avisos.at(-1)).toContain('falta la nota de «Golpes y carcasa»');
    const n = $('input[data-nota="golpes"]'); n.value = 'Esquina rota'; llama(n, 'input');
    elegir('quien', 'Asistente Z');
    H.eqaGuardar();
    expect(avisos.at(-1)).toBe('⚠ falta el nombre del encargado');
    expect(H.loadEqa()).toEqual([]);
    pon('firmo', 'Persona A');
    H.firmar('firmo');
    await H.eqaEnviar();
    expect(envios).toHaveLength(1);
    const f = Object.fromEntries(EQA_HEADERS.map((h, i) => [h, envios[0].p.rows[0][i]]));
    expect([f.Registro, f.Estado, f.Mal, f['Puntos bien'], f['Firmó'], f['Realizado por'], f.Cambia]).toEqual(['Revisión', 'Dañado', 'Golpes y carcasa', 10, 'Persona A', 'Asistente Z', 'Estado']);
    expect(JSON.stringify(envios[0].p), 'la firma no viaja').not.toContain('base64');
    expect(H.loadEqa()[0].synced).toBe(true);
    expect($('').textContent).toContain('1 de 2 revisados');
    expect($('[data-eqa-eq="A"]').textContent).toContain('Revisado hoy');
  });
  it('el estado elegido a mano no lo cambian los puntos', () => {
    accion('Revisión');
    pon('estado', 'En reparación');
    punto('golpes', 'Atención');
    expect($('#eqa-estado').value).toBe('En reparación');
    expect($('#eqa-sugerido').textContent).toContain('«Con observación»');
  });
  it('🔴 sin el cable, no se piden ni el cable ni la carga', () => {
    accion('Revisión', 'B');
    expect($('[data-eqa-punto="cable"]')).toBeNull();
    expect($('[data-eqa-punto="carga"]')).toBeNull();
    expect($('[data-eqa-punto="adaptador"]')).not.toBeNull();
  });
  it('🔴 comparar dos oxigenómetros: más de 0,5 marca Atención; marcado a mano, se respeta', () => {
    H.eqaGrupoVer({ getAttribute: () => 'oxi' });
    accion('Revisión', 'O');
    expect($$('select[data-k="compCon"] option').map((o) => o.textContent)).toContain('Cosecha - OX2');
    pon('lecEquipo', '5,0'); pon('lecOtro', '5,5');
    expect($('button[data-p="comparacion"][data-v="Bien"]').getAttribute('aria-pressed')).toBe('true');
    pon('lecOtro', '5,6');
    expect($('button[data-p="comparacion"][data-v="Atención"]').getAttribute('aria-pressed')).toBe('true');
    expect($('#eqa-dif').textContent).toContain('0,6 mg/L');
    punto('comparacion', 'Mal');
    pon('lecOtro', '5,1');
    expect($('button[data-p="comparacion"][data-v="Mal"]').getAttribute('aria-pressed')).toBe('true');
  });
  it('🔴 préstamo del cable: dos nombres, sin firmar, se ve en la tarjeta y se cierra con la devolución', () => {
    accion('Préstamo');
    pon('alcance', 'Cable'); elegir('destino', 'Cosecha'); pon('destinoPersona', 'Persona C'); elegir('quien', 'Z'); pon('firmo', 'Persona A'); H.eqaGuardar();
    expect(avisos.at(-1)).toBe('⚠ falta el nombre de quien recibe');
    elegir('recibe', 'Persona C'); H.eqaGuardar();
    expect(H.loadEqa()).toHaveLength(1);
    expect($('[data-eqa-eq="A"]').textContent).toContain('Cable en Cosecha');
    expect(H._eqaInv().find((e) => e.eqId === 'A').encargado).toBe('Persona A/ Persona B');
    accion('Devolución');
    pon('firmo', 'Otro…'); pon('firmo', 'Persona C', 1); pon('recibe', 'Persona A'); H.eqaGuardar();
    expect($('[data-eqa-eq="A"]').textContent).not.toContain('Cable en Cosecha');
  });
  it('🔴 traslado: cambia de área y de encargado; corregirlo conserva su ID y lo manda otra vez', async () => {
    accion('Traslado');
    pon('alcance', 'Equipo completo'); elegir('destino', 'Módulo 9'); pon('destinoPersona', 'Persona D'); elegir('quien', 'Z'); pon('firmo', 'Persona A'); elegir('recibe', 'Persona D'); H.firmar('firmo'); H.firmar('recibe');
    await H.eqaEnviar();
    llama($('button[onclick="eqaCorregirEl(this)"]'), 'click');
    expect($('').textContent, 'la base es la de ANTES del traslado').toContain('Persona A/ Persona B');
    pon('destinoPersona', 'Persona E');
    await H.eqaEnviar();
    expect(H.loadEqa()).toHaveLength(1);
    expect(envios[1].p.rows[0].at(-1)).toBe(envios[0].p.rows[0].at(-1));
    const e = H._eqaInv().find((x) => x.eqId === 'A');
    expect([e.depto, e.encargado]).toEqual(['Módulo 9', 'Persona E']);
  });
  it('🔴 quién registra: los tres de siempre, y «Otro…» para un reemplazo', () => {
    accion('Edición');
    const op = $$('select[data-k="quien"] option').map((o) => o.textContent);
    expect(op).toEqual(['— Selecciona —', 'Karla Salgado', 'Lucas González', 'Scarlett Solano', 'Otro…']);
    pon('quien', 'Lucas González'); pon('codigo', 'N1'); pon('detalle', 'm'); H.eqaGuardar();
    expect(H.loadEqa()[0].data.quien).toBe('Lucas González');
  });
  it('🔴 un trabajo lleva varias cosas a la vez, se desmarcan, y corregirlo las trae marcadas', async () => {
    accion('Trabajo'); pon('quien', 'Karla Salgado'); pon('firmo', 'Persona A'); H.eqaGuardar();
    expect(avisos.at(-1)).toBe('⚠ falta qué se hizo');
    trabajo('Limpieza a fondo'); trabajo('Reparación'); trabajo('Cambio de mica'); trabajo('Reparación');
    await H.eqaEnviar();
    const de = (i) => Object.fromEntries(EQA_HEADERS.map((h, j) => [h, envios[i].p.rows[0][j]]));
    expect(de(0).Trabajo).toBe('Cambio de mica · Limpieza a fondo');
    llama($('button[onclick="eqaCorregirEl(this)"]'), 'click');
    expect($$('button[data-t][aria-pressed="true"]').map((b) => b.textContent)).toEqual(['Cambio de mica', 'Limpieza a fondo']);
    trabajo('Cambio de mica'); await H.eqaEnviar();
    expect(de(1).Trabajo).toBe('Limpieza a fondo');
  });
  it('🔴 traslado: la nueva ubicación se escribe o se elige de las que ya hay', () => {
    hoja = [fila(alta({ eqId: 'A', ubicacion: 'Oficina' })), fila(alta({ eqId: 'B', ubicacion: 'Sala 1' })), fila(alta({ eqId: 'C', ubicacion: 'Oficina' }))];
    return H.eqaTraer(false).then(() => {
      accion('Traslado'); pon('alcance', 'Equipo completo');
      const lista = $('#' + $('input[data-k="ubicacion"]').getAttribute('list'));
      expect([...lista.querySelectorAll('option')].map((o) => o.getAttribute('value'))).toEqual(['Oficina', 'Sala 1']);
      pon('ubicacion', 'Bodega'); elegir('destino', 'Módulo 9'); pon('destinoPersona', 'Persona D'); pon('quien', 'Karla Salgado'); pon('firmo', 'Persona A'); elegir('recibe', 'Persona D'); H.eqaGuardar();
      expect(H._eqaInv().find((x) => x.eqId === 'A').ubicacion).toBe('Bodega');
    });
  });
  it('🔴 el PDF de algo guardado sin firmar: consta el nombre y no se dice que hubo firma', () => {
    accion('Trabajo'); trabajo('Cambio de mica'); trabajo('Limpieza a fondo'); pon('quien', 'Karla Salgado'); pon('firmo', 'Persona A'); H.eqaGuardar();
    let html = ''; window.open = () => ({ document: { write: (t) => { html += t; }, close() {} } });
    H.eqaPdf();
    expect(html).toContain('Cambio de mica, Limpieza a fondo');
    expect(html).toContain('<th>Encargado</th><th>Recibió</th>');
    expect(html).toContain('En 1 registro(s) consta sólo el nombre');
    expect(html).not.toContain('Firmas y fotos');
  });
  it('editar pide motivo y deja dicho qué cambió; un equipo nuevo sin código entra', () => {
    accion('Edición'); pon('codigo', 'NUEVO'); pon('quien', 'Karla Salgado'); H.eqaGuardar();
    expect(avisos.at(-1)).toContain('falta el motivo');
    pon('detalle', 'Mal copiado'); H.eqaGuardar();
    expect(H.loadEqa()[0].data.detalle).toBe('Mal copiado (Código: T-A → NUEVO)');
    llama($('button[data-r="Alta"]'), 'click');
    elegir('depto', 'Usos'); expect($('select[data-k="quien"]').value, 'recuerda quién').toBe('Karla Salgado'); H.eqaGuardar();
    expect($$('[data-eqa-eq]')).toHaveLength(4);
    expect($('').textContent).toContain('sin código');
  });
  it('🔴 sin conexión y tras recargar: la lista y el formulario a medias siguen ahí', async () => {
    accion('Revisión'); punto('wifi', 'Atención');
    H.recargar(); hoja = null; H.renderEqa();
    expect($('button[data-p="wifi"][data-v="Atención"]').getAttribute('aria-pressed')).toBe('true');
    H.eqaCancelar();
    await H.eqaTraer(true);
    expect(avisos.at(-1)).toContain('No se pudo leer la hoja');
    expect($$('[data-eqa-eq]')).toHaveLength(3);
  });
  it('🔴 si no sale, queda pendiente y se cuenta; la cola lo marca sólo con SU versión', async () => {
    accion('Edición'); pon('codigo', 'N1'); elegir('quien', 'Z'); pon('detalle', 'm'); entrega = false;
    await H.eqaEnviar();
    const r = H.loadEqa()[0];
    expect(r.synced).toBe(false);
    expect(H._pendientesDelModulo()[0]).toBe(1);
    expect(envios[0].o.mark).toEqual({ kind: 'eqa', keys: [r.id + '@' + r.ts] });
    H._reconcileMark({ kind: 'eqa', keys: [r.id + '@1'] });
    expect(H.loadEqa()[0].synced).toBe(false);
    H._reconcileMark({ kind: 'eqa', keys: [r.id + '@' + r.ts] });
    expect(H.loadEqa()[0].synced).toBe(true);
  });
  it('🔴 lo corregido MIENTRAS se envía sigue pendiente: lo que viajó fue la versión de antes', async () => {
    accion('Edición'); pon('codigo', 'N1'); elegir('quien', 'Z'); pon('detalle', 'm');
    H.alEnviar = () => { const l = JSON.parse(localStorage.getItem('larv4_eqa_records')); l[0].ts += 5; l[0].data.codigo = 'N2'; localStorage.setItem('larv4_eqa_records', JSON.stringify(l)); };
    await H.eqaEnviar();
    expect(envios).toHaveLength(1);
    expect([H.loadEqa()[0].synced, H.loadEqa()[0].data.codigo]).toEqual([false, 'N2']);
  });
  it('🔴 las firmas viejas se borran, menos las de lo que no se ha enviado', () => {
    const v = JSON.stringify({ ts: Date.now() - 22 * 86400000 });
    localStorage.setItem('larv4_eqa_img_X', v); localStorage.setItem('larv4_eqa_img_Y', v); localStorage.setItem('larv4_eqa_img_Z', JSON.stringify({ ts: Date.now() }));
    localStorage.setItem('larv4_eqa_records', JSON.stringify([{ id: 'Y', ts: 1, synced: false, data: { id: 'Y' } }]));
    H._eqaImgLimpiar();
    expect(['X', 'Y', 'Z'].map((k) => !!localStorage.getItem('larv4_eqa_img_' + k))).toEqual([false, true, true]);
  });
  it('🔴 el PDF de la semana: lo que falta, el detalle y la firma de esta tablet; nada tecleado sale como HTML', () => {
    accion('Trabajo'); trabajo('Otro'); pon('detalle', '<img src=x onerror=1>'); elegir('quien', 'Z'); pon('firmo', 'Persona A'); H.firmar('firmo'); H.eqaGuardar();
    let html = '';
    window.open = () => ({ document: { write: (t) => { html += t; }, close() {} } });
    H.eqaPdf();
    expect(html).toContain('0 de 2 revisados en la semana');
    expect(html).toContain('Falta revisar');
    expect(html).toContain('base64,FIRMAfirmo');
    expect(html).toContain('&lt;img src=x');
    expect(html).not.toContain('<img src=x');
  });
  it('🔴 un equipo sin estado (la primera lista no lo trae) lo dice, no sale como problema y su primera revisión se lo da', () => {
    hoja = [fila(alta({ eqId: 'A', estado: '' }))];
    return H.eqaTraer(false).then(() => {
      expect($('[data-eqa-eq="A"]').textContent).toContain('Sin estado');
      let html = ''; window.open = () => ({ document: { write: (t) => { html += t; }, close() {} } });
      H.eqaPdf();
      expect(html).not.toContain('Con problemas');
      accion('Trabajo'); trabajo('Cambio de mica'); elegir('quien', 'Z'); pon('firmo', 'Persona A'); H.firmar('firmo'); H.eqaGuardar();
      expect(H.loadEqa()[0].data.cambia, 'un trabajo no le inventa estado').toBe('');
      accion('Revisión'); llama($('button[onclick="eqaTodoBien()"]'), 'click'); pon('firmo', 'Persona A'); H.firmar('firmo'); H.eqaGuardar();
      expect(H._eqaInv()[0].estado).toBe('Estable');
    });
  });
  it('🔴 28-12 (punto 3): el contador de letras de las notas se mueve al teclear, y pasado el tope no se guarda', () => {
    accion('Revisión'); llama($('button[onclick="eqaTodoBien()"]'), 'click');
    elegir('quien', 'Z'); pon('firmo', 'Persona A');
    expect($('#eqa-letras').textContent).toContain(': 0 de 500 letras');
    for (const k of ['golpes', 'wifi', 'camara']) { punto(k, 'Mal'); const n = $(`input[data-nota="${k}"]`); n.value = 'x'.repeat(200); llama(n, 'input'); }
    expect($('#eqa-letras').textContent).toMatch(/^⚠ En la hoja, las notas de los puntos: 6\d\d de 500/);
    H.eqaGuardar();
    expect(avisos.at(-1)).toContain('sobran');
    expect(H.loadEqa()).toEqual([]);
    punto('camara', 'Bien');
    expect($('#eqa-letras').textContent, 'también al cambiar un punto').toMatch(/^En la hoja/);
    H.eqaGuardar();
    expect(H.loadEqa()).toHaveLength(1);
    expect(H.loadEqa()[0].data.notas.length).toBeLessThanOrEqual(500);
  });
  it('Copiar para WhatsApp y el Excel, del grupo elegido', async () => {
    await H.eqaWsp();
    expect(H.copiado).toContain('*Tablets*');
    expect(H.copiado).not.toContain('Oxigenómetros');
    const hojas = {}; let nombre = '';
    window.XLSX = { utils: { aoa_to_sheet: (a) => ({ a }), book_new: () => ({}), book_append_sheet: (w, s, n) => { hojas[n] = s.a; } }, writeFile: (w, n) => { nombre = n; } };
    H.eqaExcelBajar();
    expect(Object.keys(hojas)).toEqual(['Inventario', 'Historial']);
    expect(hojas.Inventario).toHaveLength(4);
    expect(nombre).toBe('Equipos_' + H.today() + '.xlsx');
  });
});
