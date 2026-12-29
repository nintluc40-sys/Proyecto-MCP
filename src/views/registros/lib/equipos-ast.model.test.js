/* AsT · 🧰 EQUIPOS · las reglas (2026-12-25, usuario: «Nueva ficha.xlsx»). Datos FICTICIOS: el repo es público. */
import { describe, it, expect } from 'vitest';
import {
  EQA_HEADERS, EQA_TIPOS, eqaPuntos, eqaSuceso, eqaInventario, eqaUnir, eqaEsenciales, eqaSituacion, eqaNoAplica, eqaEstadoSugerido,
  eqaValidar, eqaDiferencia, eqaFila, eqaDesdeFila, eqaTextoWsp, eqaExcel, eqaDia, eqaSemana, eqaGrupo, eqaFrase, buildEqaPayload,
} from './equipos-ast.model.js';

let n = 0;
const suc = (d, e) => eqaSuceso({ orden: ++n, id: 'EV' + n, eqId: 'A', quien: 'Q', firmo: 'F', recibe: 'R', hora: '08:00', ...d }, e);
const alta = (d) => suc({ registro: 'Alta', fecha: '2026-01-01', equipo: 'Tablet', codigo: 'T1', depto: 'Módulo 1', encargado: 'Persona A/ Persona B', estado: 'Estable', adaptador: 'Bien', cable: 'Bien', ...d }, null);
const uno = (l) => eqaInventario(l)[0];
const bien = (equipo, otros = {}) => ({ ...Object.fromEntries(eqaPuntos(equipo).map((p) => [p[0], 'Bien'])), ...otros });
const HOY = '2026-01-20';

describe('Equipos · la hoja', () => {
  it('34 columnas, el ID el último y ninguna repetida', () => {
    expect(EQA_HEADERS).toHaveLength(34);
    expect(EQA_HEADERS.at(-1)).toBe('ID');
    expect(new Set(EQA_HEADERS).size).toBe(34);
  });
  it('🔴 un suceso va a la hoja y vuelve igual, también con la fecha como dd/mm/aaaa', () => {
    const e = uno([alta()]);
    const s = suc({ registro: 'Préstamo', fecha: '2026-01-05', alcance: 'Cable', destino: '117', destinoPersona: 'Persona C', devolver: '2026-01-09' }, e);
    const o = Object.fromEntries(EQA_HEADERS.map((h, i) => [h, eqaFila(s)[i]]));
    expect(eqaDesdeFila(o)).toEqual(s);
    expect(eqaDesdeFila({ ...o, Fecha: '05/01/2026', 'Devolver hasta': '9/1/2026' })).toEqual(s);
    expect(eqaDesdeFila({ ...o, 'Equipo ID': '' })).toBeNull();
    expect(buildEqaPayload([s])).toEqual({ sheetName: 'Equipos AsT', headers: EQA_HEADERS, rows: [eqaFila(s)] });
  });
  it('un día imposible no es un día; la semana va de lunes a domingo', () => {
    expect(eqaDia('2026-02-30')).toBe('');
    expect(eqaSemana('2026-01-11')).toEqual(['2026-01-05', '2026-01-11']);   // domingo
    expect(eqaSemana('2026-01-12')).toEqual(['2026-01-12', '2026-01-18']);   // lunes
  });
});

describe('Equipos · las listas de revisión', () => {
  it('11 de microscopio, 11 de tablet, 11 de oxigenómetro y 12 de multiparámetro (pH y salinidad)', () => {
    expect(['Microscopio', 'Tablet', 'Oxigenómetro', 'Multiparámetro'].map((e) => eqaPuntos(e).length)).toEqual([11, 11, 11, 12]);
    const t = (e) => eqaPuntos(e).map((p) => p[1]).join('|');
    expect(t('Oxigenómetro')).toContain('Electrolito sin evaporarse');
    expect(t('Oxigenómetro')).toContain('junto a la esponja, dentro del capuchón');
    expect(t('Oxigenómetro')).not.toContain('pH');
    for (const g of Object.values(EQA_TIPOS)) for (const p of g.puntos) expect(p[1], 'el separador de la hoja').not.toContain('·');
  });
  it('reconoce el tipo escrito con o sin tilde', () => expect(['Oxigenometro', 'Multiparamentro ', 'MICROSCOPIO', 'x'].map(eqaGrupo)).toEqual(['oxi', 'oxi', 'mic', '']));
  it('el estado sugerido: Mal gana a Atención, y lo que no aplica no cuenta', () => {
    const p = eqaPuntos('Tablet');
    expect(eqaEstadoSugerido(p, bien('Tablet'))).toBe('Estable');
    expect(eqaEstadoSugerido(p, bien('Tablet', { golpes: 'Atención' }))).toBe('Con observación');
    expect(eqaEstadoSugerido(p, bien('Tablet', { golpes: 'Mal', wifi: 'Atención' }))).toBe('Dañado');
    expect(eqaEstadoSugerido(p, bien('Tablet', { cable: 'Mal' }), ['cable'])).toBe('Estable');
  });
  it('🔴 con el cable o el adaptador perdido o prestado, esos puntos y la carga no aplican', () => {
    expect(eqaNoAplica(uno([alta({ cable: 'Extraviado' })]))).toEqual(['cable', 'carga']);
    const a = alta(), p = suc({ registro: 'Préstamo', fecha: '2026-01-02', alcance: 'Adaptador', destino: 'X', destinoPersona: 'Y', devolver: '2026-01-09' }, uno([a]));
    expect(eqaNoAplica(uno([a, p]))).toEqual(['adaptador', 'carga']);
    expect(eqaNoAplica(uno([a]))).toEqual([]);
  });
});

describe('Equipos · el inventario sale de los sucesos', () => {
  it('🔴 una revisión hecha sin conexión no deshace el cambio de encargado de otra tablet', () => {
    const a = alta(), e = uno([a]);
    const tras = suc({ registro: 'Traslado', fecha: '2026-01-10', alcance: 'Equipo completo', destino: 'Módulo 3', destinoPersona: 'Persona C', ubicacion: '' }, e);
    const rev = suc({ registro: 'Revisión', fecha: '2026-01-11', res: bien('Tablet', { golpes: 'Mal' }), not: { golpes: 'Esquina rota' }, estado: 'Dañado' }, e);   // ella aún veía el Módulo 1
    const x = uno([a, tras, rev]);
    expect([x.depto, x.encargado, x.estado]).toEqual(['Módulo 3', 'Persona C', 'Dañado']);
    expect(x.desde).toBe('2026-01-11');
    expect(rev.cambia).toBe('Estado');
    expect(rev.mal).toBe('Golpes y carcasa');
    expect(rev.notas).toBe('Golpes y carcasa: Esquina rota');
    expect(rev.bien).toBe(10);
  });
  it('el orden es el de los hechos, no el de las filas de la hoja', () => {
    const a = alta(), e = uno([a]);
    const v1 = suc({ registro: 'Edición', fecha: '2026-01-05', detalle: 'm', codigo: 'T2' }, e), v2 = suc({ registro: 'Edición', fecha: '2026-01-06', detalle: 'm', codigo: 'T3' }, uno([a, v1]));
    expect(uno([v2, a, v1]).codigo).toBe('T3');
    expect(v1.detalle).toBe('m (Código: T1 → T2)');
  });
  it('🔴 vaciar un dato también es un cambio', () => {
    const a = alta(), v = suc({ registro: 'Edición', fecha: '2026-01-05', detalle: 'era de otro', codigo: '' }, uno([a]));
    expect(uno([a, v]).codigo).toBe('');
  });
  it('🔴 préstamo: el encargado no cambia, vence y se cierra con su devolución', () => {
    const a = alta(), p = suc({ registro: 'Préstamo', fecha: '2026-01-05', alcance: 'Adaptador y cable', destino: 'Cosecha', destinoPersona: 'Persona C', devolver: '2026-01-12' }, uno([a]));
    const e = uno([a, p]);
    expect(e.encargado).toBe('Persona A/ Persona B');
    expect(eqaSituacion(e, '2026-01-12').vencidos).toBe(0);
    expect(eqaSituacion(e, '2026-01-13').vencidos).toBe(1);
    expect(eqaSituacion(e, '2026-01-13').prestamos).toHaveLength(1);
    const medio = suc({ registro: 'Devolución', fecha: '2026-01-13', alcance: 'Cable' }, e);
    expect(eqaNoAplica(uno([a, p, medio]))).toEqual(['adaptador', 'carga']);
    expect(eqaSituacion(uno([a, p, suc({ registro: 'Devolución', fecha: '2026-01-13', alcance: 'Adaptador y cable' }, e)]), HOY).prestamos).toEqual([]);
  });
  it('trasladar sólo el adaptador deja la tablet sin él, con su encargado; cambiarlo lo repone', () => {
    const a = alta(), t = suc({ registro: 'Traslado', fecha: '2026-01-05', alcance: 'Adaptador', destino: 'Cosecha', destinoPersona: 'C' }, uno([a]));
    const e = uno([a, t]);
    expect([e.adaptador, e.cable, e.depto]).toEqual(['No tiene', 'Bien', 'Módulo 1']);
    expect(uno([a, t, suc({ registro: 'Trabajo', fecha: '2026-01-06', trabajo: 'Cambio de adaptador', estado: 'Estable' }, e)]).adaptador).toBe('Bien');
  });
  it('🔴 lo que se guarda para trabajar sin conexión da el MISMO inventario que la hoja entera', () => {
    const l = [alta(), alta({ eqId: 'B', equipo: 'Oxigenómetro', codigo: 'O1' })], pon = (d, id) => l.push(suc({ eqId: id, ...d }, eqaInventario(l).find((x) => x.eqId === id)));
    for (let i = 2; i < 20; i++) {
      const f = '2026-01-' + String(i).padStart(2, '0');
      pon({ registro: 'Revisión', fecha: f, res: bien('Tablet', i % 5 ? {} : { golpes: 'Mal' }), not: { golpes: 'x' }, estado: i % 5 ? 'Estable' : 'Dañado' }, 'A');
      pon({ registro: 'Revisión', fecha: f, res: bien('Oxigenómetro', i > 4 ? { calibracion: 'Atención' } : {}), not: { calibracion: 'x' }, estado: 'Estable' }, 'B');
      if (i === 3) pon({ registro: 'Préstamo', fecha: f, alcance: 'Cable', destino: 'D', destinoPersona: 'P', devolver: '2026-01-10' }, 'A');
      if (i === 4) pon({ registro: 'Edición', fecha: f, detalle: 'm', encargado: 'Persona Z' }, 'A');
      if (i === 6) pon({ registro: 'Trabajo', fecha: f, trabajo: 'Cambio de pilas', estado: 'Estable' }, 'B');
    }
    const corto = eqaEsenciales(l, '2026-01-18');
    expect(corto.length).toBeLessThan(l.length / 2);
    expect(eqaInventario(corto)).toEqual(eqaInventario(l));
    expect(eqaInventario(l).find((x) => x.eqId === 'B').calib).toBe('2026-01-04');
  });
  it('lo de esta tablet manda sobre la hoja con el mismo ID', () => {
    const a = alta(), b = { ...a, codigo: 'T9' };
    expect(uno(eqaUnir([a], [b])).codigo).toBe('T9');
  });
});

describe('Equipos · la semana', () => {
  const rev = (f, equipo = 'Oxigenómetro', o = {}) => { const a = alta({ equipo }); return uno([a, suc({ registro: 'Revisión', fecha: f, res: bien(equipo, o), not: { calibracion: 'x' }, estado: 'Estable' }, uno([a]))]); };
  it('🔴 a los 7 días aún está al día; a los 8, en rojo; sin revisar nunca, también', () => {
    expect(eqaSituacion(rev('2026-01-13'), HOY).pendiente).toBe(false);
    expect(eqaSituacion(rev('2026-01-12'), HOY).pendiente).toBe(true);
    expect(eqaSituacion(uno([alta()]), HOY).pendiente).toBe(true);
  });
  it('🔴 varios trabajos en uno: cada cual cuenta, también sin conexión, y se leen seguidos', () => {
    const a = alta({ equipo: 'Oxigenómetro' }), t = suc({ registro: 'Trabajo', fecha: '2026-01-05', trabajo: 'Cambio de pilas · Calibración', estado: 'Estable' }, uno([a]));
    const u = suc({ registro: 'Trabajo', fecha: '2026-01-06', trabajo: 'Cambio de pilas', estado: 'Estable' }, uno([a, t]));
    expect(uno([a, t]).calib).toBe('2026-01-05');
    expect(uno([a, t, u]).cambios).toEqual({ 'Cambio de pilas': '2026-01-06', 'Calibración': '2026-01-05' });
    expect(eqaInventario(eqaEsenciales([a, t, u], '2026-01-20'))).toEqual(eqaInventario([a, t, u]));
    expect(eqaFrase(t)).toBe('Cambio de pilas, Calibración');
    const b = alta({ equipo: 'Tablet', cable: 'Extraviado', adaptador: 'No funciona' });
    const c = suc({ registro: 'Trabajo', fecha: '2026-01-05', trabajo: 'Cambio de cable · Cambio de adaptador', estado: 'Estable' }, uno([b]));
    expect([c.cable, c.adaptador]).toEqual(['Bien', 'Bien']);
    expect(eqaValidar({ registro: 'Trabajo', fecha: '2026-01-05', quien: 'Q', firmo: 'F', eqId: 'A', trabajo: 'Pintura · Reparación' }, uno([a]), HOY, [])).toEqual(['falta el detalle']);
  });
  it('la calibración cuenta si el punto salió Bien, o por su Trabajo', () => {
    expect(eqaSituacion(rev('2026-01-19'), HOY).calPendiente).toBe(false);
    expect(eqaSituacion(rev('2026-01-19', 'Oxigenómetro', { calibracion: 'Atención' }), HOY).calPendiente).toBe(true);
    expect(eqaSituacion(rev('2026-01-19', 'Tablet'), HOY).calPendiente).toBe(false);
    const a = alta({ equipo: 'Multiparámetro' });
    expect(uno([a, suc({ registro: 'Trabajo', fecha: '2026-01-18', trabajo: 'Calibración', estado: 'Estable' }, uno([a]))]).calib).toBe('2026-01-18');
  });
  it('🔴 extraviado, en reparación y de baja no cuentan', () => {
    for (const estado of ['Extraviado', 'En reparación', 'De baja']) { const x = eqaSituacion(uno([alta({ estado })]), HOY); expect([x.cuenta, x.pendiente, x.calPendiente]).toEqual([false, false, false]); }
    expect(eqaSituacion(uno([alta({ estado: 'Dañado' })]), HOY).pendiente).toBe(true);
  });
});

describe('Equipos · lo que no deja guardar', () => {
  const e = () => uno([alta()]);
  const v = (d, eq = e(), inv = []) => eqaValidar({ fecha: '2026-01-10', quien: 'Q', firmo: 'F', recibe: 'R', eqId: 'A', ...d }, eq, HOY, inv).join(' | ');
  it('la revisión: todos los puntos, y nota en los que no están bien', () => {
    expect(v({ registro: 'Revisión', res: bien('Tablet'), not: {} })).toBe('');
    expect(v({ registro: 'Revisión', res: { ...bien('Tablet'), wifi: undefined }, not: {} })).toContain('falta marcar «Wifi y conexión»');
    expect(v({ registro: 'Revisión', res: bien('Tablet', { wifi: 'Atención' }), not: {} })).toContain('falta la nota de «Wifi y conexión»');
    expect(v({ registro: 'Revisión', res: bien('Tablet'), not: {}, firmo: '' })).toContain('el nombre del encargado');
  });
  it('🔴 28-12 (punto 3): las notas que no caben en su celda de la hoja (500) no se guardan cortadas; justo 500, sí', () => {
    const nombre = 'Wifi y conexión: Golpes y carcasa:  · '.length;
    const con = (a, b) => ({ registro: 'Revisión', res: bien('Tablet', { golpes: 'Mal', wifi: 'Atención', camara: 'Mal' }), not: { golpes: 'x'.repeat(a), wifi: 'y'.repeat(b), camara: 'z' } });
    const extra = nombre + ' · Cámara: fotos nítidas: z'.length;
    const justo = con(200, 200); justo.not.camara = 'z'.repeat(500 - extra - 400 + 1);
    expect(v(justo)).toBe('');
    justo.not.camara += 'z';
    expect(v(justo)).toBe('las notas de los puntos: sobran 1 letras (en la hoja caben 500): acórtalo');
  });
  it('🔴 28-12 (punto 3): tampoco el motivo de una edición con su lista de cambios', () => {
    const ed = { registro: 'Edición', equipo: 'Tablet', depto: 'Módulo 1', estado: 'Estable', ubicacion: 'U'.repeat(100) };
    expect(v({ ...ed, detalle: 'corto' })).toBe('');
    expect(v({ ...ed, detalle: 'm'.repeat(480) })).toMatch(/^el motivo con los cambios: sobran \d+ letras/);
  });
  it('la comparación: las dos lecturas, con quién, y posibles', () => {
    const o = uno([alta({ equipo: 'Oxigenómetro' })]), r = { registro: 'Revisión', res: bien('Oxigenómetro'), not: {} };
    expect(v({ ...r, lecEquipo: '5,2' }, o)).toContain('las dos lecturas');
    expect(v({ ...r, lecEquipo: '5,2', lecOtro: '5,9' }, o)).toContain('con qué equipo');
    expect(v({ ...r, lecEquipo: '52', lecOtro: '5,9', compCon: 'X' }, o)).toContain('oxígeno posible');
    expect(v({ ...r, lecEquipo: '5,2', lecOtro: '5,9', compCon: 'X' }, o)).toBe('');
    expect([eqaDiferencia({ lecEquipo: '5,2', lecOtro: '5.7' }), eqaDiferencia({ lecEquipo: '5' })]).toEqual([0.5, null]);
  });
  it('fecha futura, préstamo sin vuelta o ya prestado, edición sin cambios o sin motivo, código repetido', () => {
    expect(v({ registro: 'Trabajo', trabajo: 'Cambio de mica', fecha: '2026-01-21' })).toContain('posterior a hoy');
    const p = { registro: 'Préstamo', alcance: 'Cable', destino: 'D', destinoPersona: 'P' };
    expect(v({ ...p, devolver: '' })).toContain('falta la fecha de devolución');
    expect(v({ ...p, devolver: '2026-01-09' })).toContain('anterior al préstamo');
    const a = alta(), pr = suc({ ...p, fecha: '2026-01-05', devolver: '2026-01-09' }, uno([a]));
    expect(v({ ...p, devolver: '2026-01-15' }, uno([a, pr]))).toContain('ya está prestado');
    const ed = { registro: 'Edición', equipo: 'Tablet', depto: 'Módulo 1', estado: 'Estable', codigo: 'T1', detalle: 'm' };
    expect(v(ed)).toBe('no has cambiado nada');
    expect(v({ ...ed, codigo: 'T2', detalle: '' })).toBe('falta el motivo');
    expect(v({ ...ed, codigo: 't7' }, e(), [{ eqId: 'Z', codigo: 'T7' }])).toContain('ya hay otro equipo');
    expect(v({ ...ed, codigo: '' }, e(), [{ eqId: 'Z', codigo: '' }]), 'dos sin código no chocan').toBe('');
  });
});

describe('Equipos · WhatsApp y Excel', () => {
  const l = () => { const a = alta(), p = suc({ registro: 'Préstamo', fecha: '2026-01-05', alcance: 'Cable', destino: 'Cosecha', destinoPersona: 'C', devolver: '2026-01-09' }, uno([a])); return [a, p, alta({ eqId: 'B', codigo: '', depto: 'Maduración', cable: 'Extraviado' }), alta({ eqId: 'C', codigo: 'T3', depto: 'Algas', estado: 'Extraviado' })]; };
  it('dice lo pendiente, lo prestado vencido, el cargador que falta y lo que está fuera de uso', () => {
    const t = eqaTextoWsp(eqaInventario(l()), HOY);
    expect(t).toContain('*Tablets*: 0 de 2 revisados');
    expect(t).toContain('• Módulo 1 · T1: cable en Cosecha, VENCIDO el 09/01/2026');
    expect(t).toContain('• Maduración · sin código: cable extraviado');
    expect(t).toContain('• Algas · T3: Extraviado desde el 01/01/2026');
    expect(t).not.toContain('Microscopios');
  });
  it('el Excel: el inventario y sólo los sucesos del periodo', () => {
    const s = l(), x = eqaExcel(eqaInventario(s), s, HOY, '2026-01-02', '2026-01-31');
    expect(x.Inventario).toHaveLength(4);
    for (const f of x.Inventario) expect(f).toHaveLength(x.Inventario[0].length);
    expect(x.Historial).toHaveLength(2);
    expect([x.Historial[1][0], x.Historial[1][24]]).toEqual(['05/01/2026', '09/01/2026']);
  });
});
