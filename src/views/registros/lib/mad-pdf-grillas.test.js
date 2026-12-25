// @vitest-environment happy-dom
/* ============================================================
   MADURACIÓN · el PDF de las grillas diarias (Salas y Tanques) — 2026-09-14 (P6)

   `downloadMadPDF` no tenía NINGUNA prueba. Salió al retirar su rama de «Lotes»: la grilla de
   Lotes se quitó el 2026-09-08 (la hoja pasó a ser Desoves) y la función conservaba una
   rama con las columnas viejas (Fila, Historial, Total nauplios…) que ya no podía
   alcanzarse, porque `MAD_FICHAS` sólo lleva Salas y Tanques. Retirarla es seguro sólo si
   lo que queda sigue funcionando, y eso no lo miraba nadie.

   Lo que se fija aquí:
     · cada PDF sale con UNA celda por cabecera en cada fila —la regla que ya se rompió el
       2026-09-08 en esta misma función, cuando se cambió una lista sin la otra—, con su
       título, su código de documento y su nombre de archivo;
     · Tanques va ordenado por número de tanque, no por cuándo se guardó;
     · un dispositivo que aún conserve registros de la grilla de Lotes NO genera ese PDF ni
       revienta: `lotes` ya no es una ficha de grilla.
   ============================================================ */
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ENGINE = join(process.cwd(), 'public/registros/engine.js');
const SHELL = join(process.cwd(), 'src/views/registros/shell.html');
const EXPORTAR = ['downloadMadPDF', 'madKey'];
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
    + EXPORTAR.map((n) => 'try{ H[' + JSON.stringify(n) + '] = ' + n + '; }catch(_){}').join('\n')
    + '\ntry{ H.setToast=function(f){toast=f;}; }catch(_){}\n})();';
  globalThis.__ENG = H;
  new Function('window', 'document', 'localStorage', 'globalThis', readFileSync(ENGINE, 'utf8') + epilogo)(
    window, document, globalThis.localStorage, globalThis,
  );
  H.setToast(() => {});
});

/* La ventana del PDF se sustituye por una que guarda lo que se escribe en ella. */
let escrito = null;
let abiertas = 0;
beforeEach(() => {
  escrito = null;
  abiertas = 0;
  window.open = () => { abiertas++; return { document: { write: (h) => { escrito = h; }, close() {}, title: '' } }; };
  for (const f of ['salas', 'tanques', 'lotes', 'zonas']) localStorage.removeItem(H.madKey(f));
});

const sembrar = (ficha, registros) => localStorage.setItem(H.madKey(ficha), JSON.stringify(registros));
const pdf = () => new DOMParser().parseFromString(escrito, 'text/html');
const celdasPorFila = (doc) => Array.from(doc.querySelectorAll('tbody tr')).map((tr) => tr.querySelectorAll('td').length);

describe('Maduración · PDF de Salas', () => {
  it('una celda por cabecera en cada fila, con su título, código y nombre de archivo', () => {
    sembrar('salas', [
      { id: 'a', ts: 2000, synced: true, data: { fecha: '2026-09-10', sala: 'Sala 4', estado: 'Producción', ras: 'SI' } },
      { id: 'b', ts: 1000, synced: false, data: { fecha: '2026-09-10', sala: 'Sala 1', estado: 'Cuarentena', ras: 'NO' } },
    ]);
    H.downloadMadPDF('salas');
    expect(abiertas).toBe(1);
    const doc = pdf();
    const cabeceras = doc.querySelectorAll('thead th').length;
    expect(cabeceras).toBeGreaterThan(10);                   // el fixture ejerce la tabla entera
    expect(celdasPorFila(doc)).toEqual([cabeceras, cabeceras]);
    expect(doc.querySelector('.ftitle').textContent).toContain('Maduración · Salas');
    expect(doc.querySelector('.doc-code').textContent).toBe('OMR-MAD-SAL');
    expect(doc.querySelector('title').textContent).toMatch(/^MAD-SAL_\d{8}_2reg$/);
  });
  it('🔴 lleva la temperatura ambiente de cada hora (10-12), cada valor bajo su cabecera', () => {
    sembrar('salas', [{ id: 'a', ts: 2000, synced: true, data: { fecha: '2026-09-10', sala: 'Sala 4', temp_08: 28.1, amb_08: 31.5, amb_00: 24 } }]);
    H.downloadMadPDF('salas');
    const doc = pdf();
    const cab = Array.from(doc.querySelectorAll('thead th')).map((th) => th.textContent.trim());
    expect(cab.filter((t) => /^Amb /.test(t))).toHaveLength(12);
    const fila = Array.from(doc.querySelectorAll('tbody tr')[0].querySelectorAll('td')).map((td) => td.textContent.trim());
    expect(fila[cab.indexOf('Amb 08:00')]).toBe('31.5');
    expect(fila[cab.indexOf('Amb 00:00')]).toBe('24');
    expect(fila[cab.indexOf('T 08:00')]).toBe('28.1');
  });
  it('🔴 y la de ENTRADA del agua (10-12 noche), cada valor bajo su cabecera', () => {
    sembrar('salas', [{ id: 'a', ts: 2000, synced: true, data: { fecha: '2026-09-10', sala: 'Sala 4', temp_08: 28.1, ent_08: 29.4, amb_08: 31.5, ent_00: 27 } }]);
    H.downloadMadPDF('salas');
    const doc = pdf();
    const cab = Array.from(doc.querySelectorAll('thead th')).map((th) => th.textContent.trim());
    expect(cab.filter((t) => /^Ent /.test(t))).toHaveLength(12);
    const fila = Array.from(doc.querySelectorAll('tbody tr')[0].querySelectorAll('td')).map((td) => td.textContent.trim());
    expect(fila).toHaveLength(cab.length);
    expect([fila[cab.indexOf('Ent 08:00')], fila[cab.indexOf('Ent 00:00')], fila[cab.indexOf('Amb 08:00')]]).toEqual(['29.4', '27', '31.5']);
  });
  it('🔴 21-12 · el O₂ cada 2 h: 12 columnas en el orden de la hora (25-12, punto 25); cada valor bajo su cabecera', () => {
    sembrar('salas', [{ id: 'a', ts: 2000, synced: true, data: { fecha: '2026-09-10', sala: 'Sala 4', ox_02: 5.1, ox_06: 5.6, ox_10: 6.2, ox_22: 4.8, ox_00: 4.9 } }]);
    H.downloadMadPDF('salas');
    const doc = pdf();
    const cab = Array.from(doc.querySelectorAll('thead th')).map((th) => th.textContent.trim());
    const oxs = ['02', '04', '06', '08', '10', '12', '14', '16', '18', '20', '22', '00'].map((h) => 'O₂ ' + h + ':00');
    expect(cab.slice(cab.indexOf('T 00:00') + 1, cab.indexOf('Amb 02:00'))).toEqual(oxs);
    const fila = Array.from(doc.querySelectorAll('tbody tr')[0].querySelectorAll('td')).map((td) => td.textContent.trim());
    expect(fila).toHaveLength(cab.length);
    expect(['O₂ 02:00', 'O₂ 06:00', 'O₂ 10:00', 'O₂ 22:00', 'O₂ 00:00'].map((h) => fila[cab.indexOf(h)])).toEqual(['5.1', '5.6', '6.2', '4.8', '4.9']);
  });
  it('🔴 25-12 · las filas van por fecha y sala, no por el orden en que se guardaron', () => {
    sembrar('salas', [['Sala 2', '2026-09-09', 9000], ['Sala 3', '2026-09-10', 8000], ['Sala 1', '2026-09-10', 1000]]
      .map(([sala, fecha, ts], i) => ({ id: 's' + i, ts, synced: true, data: { fecha, sala, temp_02: 28 } })));
    H.downloadMadPDF('salas');
    const filas = [...pdf().querySelectorAll('tbody tr')].map((tr) => [1, 2].map((i) => tr.cells[i].textContent.trim()).join(' '));
    expect(filas).toEqual(['2026-09-10 Sala 1', '2026-09-10 Sala 3', '2026-09-09 Sala 2']);
  });
  it('🔴 21-12 · y las zonas, debajo, con sus 12 O₂ en el orden de la hora', () => {
    sembrar('salas', [{ id: 'a', ts: 2000, synced: true, data: { fecha: '2026-09-10', sala: 'Sala 4', temp_02: 28 } }]);
    sembrar('zonas', [{ id: 'z', ts: 2000, synced: true, data: { fecha: '2026-09-10', zona: 'Torre', tanque: '', ox_04: 6.4, ox_18: 5.5 } }]);
    H.downloadMadPDF('salas');
    const tablas = pdf().querySelectorAll('table');
    const z = tablas[tablas.length - 1];
    const cab = Array.from(z.querySelectorAll('thead th')).map((th) => th.textContent.trim());
    expect(cab.filter((t) => /^O₂ /.test(t))).toEqual(['02', '04', '06', '08', '10', '12', '14', '16', '18', '20', '22', '00'].map((h) => 'O₂ ' + h + ':00'));
    const fila = Array.from(z.querySelectorAll('tbody tr')[0].querySelectorAll('td')).map((td) => td.textContent.trim());
    expect(fila).toHaveLength(cab.length);
    expect([fila[cab.indexOf('Zona')], fila[cab.indexOf('O₂ 04:00')], fila[cab.indexOf('O₂ 18:00')]]).toEqual(['Torre', '6.4', '5.5']);
  });
});

describe('Maduración · PDF de Tanques', () => {
  /* Guardados en un orden que NO es el del número de tanque: el PDF tiene que ordenarlos. */
  const registros = [
    { id: 't1', ts: 3000, synced: true, data: { fecha: '2026-09-10', sala: 'Sala 4', tanque: '1', muda: 2 } },
    { id: 't3', ts: 2000, synced: true, data: { fecha: '2026-09-10', sala: 'Sala 4', tanque: '3', muda: 0 } },
    { id: 't2', ts: 1000, synced: false, data: { fecha: '2026-09-10', sala: 'Sala 4', tanque: '2', muda: 1 } },
  ];

  it('una celda por cabecera en cada fila, con su título, código y nombre de archivo', () => {
    sembrar('tanques', registros);
    H.downloadMadPDF('tanques');
    expect(abiertas).toBe(1);
    const doc = pdf();
    const cabeceras = doc.querySelectorAll('thead th').length;
    expect(cabeceras).toBeGreaterThan(10);
    expect(celdasPorFila(doc)).toEqual([cabeceras, cabeceras, cabeceras]);
    expect(doc.querySelector('.ftitle').textContent).toContain('Maduración · Tanques');
    expect(doc.querySelector('.doc-code').textContent).toBe('OMR-MAD-TAN');
    expect(doc.querySelector('title').textContent).toMatch(/^MAD-TAN_\d{8}_3reg$/);
  });

  it('va ordenado por número de tanque, no por cuándo se guardó', () => {
    sembrar('tanques', registros);
    H.downloadMadPDF('tanques');
    const doc = pdf();
    const iTanque = Array.from(doc.querySelectorAll('thead th')).findIndex((th) => th.textContent === 'Tanque');
    expect(iTanque).toBeGreaterThan(0);
    const tanques = Array.from(doc.querySelectorAll('tbody tr')).map((tr) => tr.querySelectorAll('td')[iTanque].textContent);
    expect(tanques).toEqual(['1', '2', '3']);
  });

  /* 🔴 R2 (2026-09-17, noche). Con la mortalidad por rondas un tanque sale varias veces el mismo día: sin el número
     de PARTE y su HORA el papel parecía traer filas repetidas. Van junto al tanque, en cabecera Y en celda. */
  it('🔴 lleva «Parte» y «Hora» junto al tanque, y ordena por tanque y después por parte', () => {
    /* ⚠ Los `ts` son los de VERDAD: el parte 2 se guarda DESPUÉS que el 1. Importa, porque el filtro previo ordena del
       más nuevo al más viejo, y con el parte 1 como el más nuevo —como estaba al escribir esta prueba— el orden salía
       bien aunque nadie ordenara por parte: el banco lo cazó (P18 sobrevivía). */
    sembrar('tanques', [
      { id: 'a', ts: 2, synced: true, data: { fecha: '2026-09-17', sala: 'Sala 5', tanque: 8, parte: 2, hora: '11:30', machos_muertos: 1 } },
      { id: 'b', ts: 3, synced: true, data: { fecha: '2026-09-17', sala: 'Sala 5', tanque: 7, parte: 2, hora: '11:30', machos_muertos: 2 } },
      { id: 'c', ts: 1, synced: false, data: { fecha: '2026-09-17', sala: 'Sala 5', tanque: 7, parte: 1, hora: '08:00', machos_muertos: 3 } },
    ]);
    H.downloadMadPDF('tanques');
    const doc = pdf();
    const cab = Array.from(doc.querySelectorAll('thead th')).map((th) => th.textContent.trim());
    const i = cab.indexOf('Tanque');
    expect(cab.slice(i, i + 3)).toEqual(['Tanque', 'Parte', 'Hora']);
    expect(celdasPorFila(doc)).toEqual([cab.length, cab.length, cab.length]);
    const filas = Array.from(doc.querySelectorAll('tbody tr'))
      .map((tr) => Array.from(tr.querySelectorAll('td')).slice(i, i + 3).map((td) => td.textContent.trim()));
    expect(filas).toEqual([['7', '1', '08:00'], ['7', '2', '11:30'], ['8', '2', '11:30']]);
  });
});

describe('Maduración · la grilla de Lotes retirada no genera PDF', () => {
  it('🔴 con registros viejos de Lotes en el dispositivo, ni abre ventana ni revienta', () => {
    sembrar('lotes', [{ id: 'l1', ts: 1000, synced: true, data: { fecha: '2026-09-01', sala: 'Sala 4', fila: '1', lote: 'BP' } }]);
    expect(() => H.downloadMadPDF('lotes')).not.toThrow();
    expect(abiertas).toBe(0);
  });
});
