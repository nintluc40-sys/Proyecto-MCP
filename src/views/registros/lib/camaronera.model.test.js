/* 🦐 CAMARONERA · el modelo de la ficha «Chequeador» (2026-12-08). Datos FICTICIOS con la forma de las hojas: en Larvicultura
   «TQ 1», corrida de tres cifras y módulo «M01»; en Microbiología, módulo y tanque como NÚMEROS y un «Nivel» por parámetro. */
import { describe, it, expect } from 'vitest';
import {
  CAM_CHEQUEADORES, CAM_ENC_HEADERS, CAM_ITEMS, CAM_BLOQUES, CAM_RES_HEADERS, CAM_ESTADO,
  camModLbl, camTqNum, camIso, camEncId, camEncuestaVacia, camValidarEncuesta, camEncuestaFila, camEncuestaDesdeFila,
  camPct, camCorridaEnCurso, camInfoTanque, camReservas, camReservaDe, camEstadoTanques, camPuedeSoltar,
  camMicroDelTanque, camMicroNiveles, camFirmaValida, camFirmaTrazos, camFirmaSVG, CAM_SEMAFORO, camSemNivel, camEncSemaforo,
} from './camaronera.model.js';

const larv = (f, corr, tq, extra = {}) => Object.assign({ Fecha: f, Corrida: corr, 'Módulo': 'M01', Tanque: 'TQ ' + tq,
  'Población': '', Lote: '', 'Estadío': '', Toneladas: '', Destino: '', Biomasa: '', 'Densidad cosechada': '', 'Cajas/Tinas': '' }, extra);
const llena = (v = 'No') => { const e = camEncuestaVacia(); CAM_ITEMS.forEach((it) => { e.r[it.k] = v; if (v === 'Sí') e.p[it.k] = '5'; }); e.revisoMicro = 'Sí'; e.firma = FIRMA; return e; };
const FIRMA = '10,20 30,40 50,60;100,50 120,55 140,60';
const objDe = (fila) => Object.fromEntries(CAM_ENC_HEADERS.map((h, i) => [h, fila[i]]));

describe('Camaronera · la lista y las preguntas', () => {
  it('los cinco chequeadores del usuario, y nadie más', () => {
    expect(CAM_CHEQUEADORES).toEqual(['Jesús Delgado', 'Darwin Rodríguez', 'Laura Conde', 'Luis Méndez', 'Angel Tómala']);
  });
  it('las 12 preguntas del Word en 5 bloques; la 2 admite «No se analizó»', () => {
    expect(CAM_BLOQUES.map((b) => b.items.length)).toEqual([2, 2, 3, 3, 2]);
    expect(CAM_ITEMS.filter((it) => it.op.includes('No se analizó')).map((it) => it.k)).toEqual(['cargas', 'signos']);
  });
  it('la hoja: cabecera, una columna de % por ítem, confirmación, 5 observaciones, la firma y el ID AL FINAL', () => {
    expect(CAM_ENC_HEADERS.slice(0, 6)).toEqual(['Fecha', 'Hora', 'Chequeador', 'Módulo', 'Corrida', 'Tanque']);
    expect(CAM_ENC_HEADERS.length).toBe(6 + 12 * 2 + 1 + 5 + 1 + 1);
    expect(CAM_ENC_HEADERS[CAM_ENC_HEADERS.length - 2]).toBe('Firma');
    expect(CAM_ENC_HEADERS[CAM_ENC_HEADERS.length - 1]).toBe('ID');
    expect(new Set(CAM_ENC_HEADERS).size).toBe(CAM_ENC_HEADERS.length);
    expect(CAM_RES_HEADERS[CAM_RES_HEADERS.length - 1]).toBe('ID');
  });
});

describe('Camaronera · nombres de módulo, tanque y fecha', () => {
  it('módulo: «M01», «1» (Microbiología), «m10», «CIO»; fuera de rango, nada', () => {
    expect([camModLbl('M01'), camModLbl(1), camModLbl('m10'), camModLbl('cio'), camModLbl('11'), camModLbl('Sala 2')]).toEqual(['M01', 'M01', 'M10', 'CIO', '', '']);
  });
  it('tanque: «TQ 3» y 3 son el mismo', () => { expect([camTqNum('TQ 3'), camTqNum(3), camTqNum('x')]).toEqual([3, 3, 0]); });
  it('fecha ISO desde texto, dd/mm/aaaa o Date', () => {
    expect([camIso('2026-11-22'), camIso('22/11/2026'), camIso(new Date(2026, 10, 22)), camIso('ayer')]).toEqual(['2026-11-22', '2026-11-22', '2026-11-22', '']);
  });
  it('el ID de la encuesta es por día y tanque (no por persona: el tanque es de una sola)', () => {
    expect(camEncId('2026-12-08', 1, '910', 'TQ 4')).toBe('E|2026-12-08|M01|910|4');
  });
});

describe('Camaronera · la encuesta', () => {
  it('vacía no se puede guardar: pide las 12 respuestas, la confirmación y la firma', () => {
    const err = camValidarEncuesta(camEncuestaVacia());
    expect(err.length).toBe(14);
    expect(err[13]).toBe('Falta la firma al final de la encuesta.');
    expect(err[0]).toBe('Falta responder «Cromatóforos expandidos».');
    expect(err[12]).toContain('Revisé el análisis de microbiología');
  });
  it('todo «No» + confirmación: se guarda', () => { expect(camValidarEncuesta(llena('No'))).toEqual([]); });
  it('🔴 «Sí» sin % no se guarda; con 5 %, sí; 120 % no', () => {
    const e = llena('No');
    e.r.cromatoforos = 'Sí';
    expect(camValidarEncuesta(e)).toEqual(['«Cromatóforos expandidos»: con «Sí» hay que poner el % (de 0 a 100).']);
    e.p.cromatoforos = '5';
    expect(camValidarEncuesta(e)).toEqual([]);
    e.p.cromatoforos = '120';
    expect(camValidarEncuesta(e).length).toBe(1);
  });
  it('«No se analizó» sólo vale en el desarrollo bacteriano', () => {
    const e = llena('No');
    e.r.cargas = 'No se analizó';
    expect(camValidarEncuesta(e)).toEqual([]);
    e.r.nado = 'No se analizó';
    expect(camValidarEncuesta(e)).toEqual(['«Nado errático o desorientado»: respuesta no válida.']);
  });
  it('la confirmación de microbiología es Sí/No, sin %', () => {
    const e = llena('No'); e.revisoMicro = 'No';
    expect(camValidarEncuesta(e)).toEqual([]);
    e.revisoMicro = 'No se analizó';
    expect(camValidarEncuesta(e).length).toBe(1);
  });
  it('% con coma o «%» se entiende', () => { expect([camPct('2,5'), camPct('5%'), camPct(''), camPct('-1')]).toEqual([2.5, 5, null, null]); });
  it('fila ↔ hoja: ida y vuelta; el % de un «No» no viaja', () => {
    const e = llena('No');
    e.r.necrosis = 'Sí'; e.p.necrosis = '12';
    e.p.nado = '30';                                          // tecleado y luego cambiado a «No»
    e.obs.estres = 'leve';
    const fila = camEncuestaFila(e, { fecha: '2026-12-08', hora: '07:15', chequeador: 'Laura Conde', modulo: 'M01', corrida: '910', tanque: 4 });
    expect(fila.length).toBe(CAM_ENC_HEADERS.length);
    const o = objDe(fila);
    expect(o.Tanque).toBe('TQ 4');
    expect(o['Necrosis abundante %']).toBe(12);
    expect(o['Nado errático %']).toBe('');
    expect(o['Obs. Estrés']).toBe('leve');
    expect(o.ID).toBe('E|2026-12-08|M01|910|4');
    const v = camEncuestaDesdeFila(o);
    expect(v).toMatchObject({ fecha: '2026-12-08', chequeador: 'Laura Conde', modulo: 'M01', corrida: '910', tanque: 4 });
    expect(v.e.r.necrosis).toBe('Sí');
    expect(v.e.p.necrosis).toBe('12');
    expect(v.e.p.nado).toBe('');
    expect(o.Firma).toBe(FIRMA);
    expect(v.e.firma).toBe(FIRMA);
  });
});

describe('Camaronera · la firma', () => {
  it('🔴 sin firma no se guarda; con firma, sí', () => {
    const e = llena('No'); e.firma = '';
    expect(camValidarEncuesta(e)).toEqual(['Falta la firma al final de la encuesta.']);
    e.firma = FIRMA;
    expect(camValidarEncuesta(e)).toEqual([]);
  });
  it('trazos: «x,y x,y;…» en enteros dentro del lienzo 300 × 120', () => {
    expect(camFirmaTrazos('1,2 3,4;5,6')).toEqual([[[1, 2], [3, 4]], [[5, 6]]]);
    expect(camFirmaTrazos('300,120 0,0')).toEqual([[[300, 120], [0, 0]]]);
    for (const x of ['301,5 1,1', '5,121 1,1', '1.5,2 3,4', '1,2;', '1,2  3,4', '<svg>', '-1,2 3,4', '', null]) expect(camFirmaTrazos(x), String(x)).toBe(null);
  });
  it('🔴 un toque no es firma: hacen falta 5 puntos; y tiene un tope de largo', () => {
    expect(camFirmaValida('1,1 2,2 3,3 4,4')).toBe(false);
    expect(camFirmaValida('1,1 2,2;3,3 4,4 5,5')).toBe(true);
    expect(camFirmaValida(Array(1700).fill('100,100').join(' '))).toBe(false);
  });
  it('la fila no lleva una firma mala (se queda vacía)', () => {
    const e = llena('No'); e.firma = '<b>x</b>';
    const o = objDe(camEncuestaFila(e, { fecha: '2026-12-08', hora: '07:15', chequeador: 'Laura Conde', modulo: 'M01', corrida: '910', tanque: 4 }));
    expect(o.Firma).toBe('');
  });
  it('se dibuja como SVG con un trazo por línea; mala, nada', () => {
    const svg = camFirmaSVG(FIRMA, 50);
    expect((svg.match(/<polyline/g) || []).length).toBe(2);
    expect(svg).toContain('points="10,20 30,40 50,60"');
    expect(svg).toContain('height="50"');
    expect(camFirmaSVG('<script>')).toBe('');
  });
});

describe('Camaronera · Larvicultura', () => {
  const filas = [
    larv('2026-11-10', '904', 11, { 'Población': 4200000, Lote: 'ZY', 'Estadío': 'PL13', Destino: 'Destino A', Toneladas: 35 }),
    larv('2026-11-21', '910', 1, { 'Población': 7100000, Lote: 'ZX', 'Estadío': 'N5' }),
    larv('2026-11-22', '910', 1, { 'Población': 6900000, Lote: 'ZX', 'Estadío': 'Z1', Toneladas: 30 }),
    larv('2026-11-25', '910', 1, { 'Estadío': 'M1', Toneladas: 32 }),
    larv('2026-11-22', '910', 3, { 'Población': 6400000, Lote: 'ZX', 'Estadío': 'Z1' }),
    larv('2026-11-30', '910', 5, { 'Estadío': 'PL10', Destino: 'Destino B' }),
  ];
  it('la corrida en curso es la de la fecha más reciente, no la mayor', () => {
    expect(camCorridaEnCurso(filas)).toBe('910');
    expect(camCorridaEnCurso([larv('2026-12-01', '900', 1), larv('2026-11-01', '912', 1)])).toBe('900');
    expect(camCorridaEnCurso([])).toBe('');
  });
  it('🔴 2027-01-02 · una fecha futura (año mal tecleado) ni es la corrida en curso ni da el estadío actual', () => {
    const fut = larv('2999-12-01', '910', 1, { 'Estadío': 'PL9', Toneladas: '99' });
    expect(camCorridaEnCurso([...filas, larv('2999-12-01', '950', 1)])).toBe('910');
    expect(camInfoTanque([...filas, fut], '910', 'TQ 1')).toMatchObject({ toneladas: 32, estadio: 'M1' });
  });
  it('siembra = el primer N5; toneladas = la última registrada; lote; estadío actual', () => {
    expect(camInfoTanque(filas, '910', 'TQ 1')).toEqual({ filas: 3, siembra: '2026-11-21', sembrado: 7100000, toneladas: 32,
      lote: 'ZX', estadio: 'M1', despachado: false });
  });
  it('🔴 la siembra es el N5 aunque antes haya otra fila con población', () => {
    const f = [larv('2026-11-19', '910', 2, { 'Población': 9000000, 'Estadío': 'N3' }), larv('2026-11-21', '910', 2, { 'Población': 8600000, 'Estadío': 'N5' })];
    expect(camInfoTanque(f, '910', 2)).toMatchObject({ siembra: '2026-11-21', sembrado: 8600000 });
  });
  it('sin N5, la siembra es la primera fila con población', () => {
    expect(camInfoTanque(filas, '910', 3)).toMatchObject({ siembra: '2026-11-22', sembrado: 6400000 });
  });
  it('no mezcla corridas: el TQ 11 de la 904 no está en la 910', () => {
    expect(camInfoTanque(filas, '910', 11).filas).toBe(0);
    expect(camInfoTanque(filas, '904', 11)).toMatchObject({ despachado: true, toneladas: 35 });
  });
  it('estado de los 12 tanques: libre, mío, ocupado (sin decir de quién), despachado y sin registros', () => {
    const res = camReservas([
      { Fecha: '2026-12-08', Chequeador: 'Laura Conde', 'Módulo': 'M01', Corrida: '910', Tanque: 'TQ 1', Estado: 'Activa', ID: 'a' },
      { Fecha: '2026-12-08', Chequeador: 'Luis Méndez', 'Módulo': 'M01', Corrida: '910', Tanque: 'TQ 3', Estado: 'Activa', ID: 'b' },
      { Fecha: '2026-12-08', Chequeador: 'Laura Conde', 'Módulo': 'M01', Corrida: '910', Tanque: 'TQ 5', Estado: 'Activa', ID: 'c' },
      { Fecha: '2026-12-07', Chequeador: 'Luis Méndez', 'Módulo': 'M02', Corrida: '910', Tanque: 'TQ 1', Estado: 'Activa', ID: 'd' },
    ]);
    const est = camEstadoTanques('M01', filas, res, 'Laura Conde');
    expect(est.corrida).toBe('910');
    expect(est.tanques.slice(0, 5).map((t) => t.estado)).toEqual(['mio', 'sin', 'ocupado', 'sin', 'despachado']);
    expect(est.tanques[0].reserva.id).toBe('a');
    expect(est.tanques[2].reserva).toBe(null);               // la de otro no se enseña
  });
});

describe('Camaronera · reservas', () => {
  const res = camReservas([
    { Fecha: '2026-12-08', Hora: '08:00', Chequeador: 'Laura Conde', 'Módulo': 'M01', Corrida: 910, Tanque: 'TQ 1', Estado: 'Activa', ID: 'a' },
    { Fecha: '2026-12-08', Hora: '08:00', Chequeador: 'Laura Conde', 'Módulo': 'M01', Corrida: 910, Tanque: 'TQ 2', Estado: 'Soltada', ID: 'b' },
    { Fecha: '', Chequeador: '', 'Módulo': '', Corrida: '', Tanque: '', Estado: '', ID: '' },
  ]);
  it('lee la hoja y descarta filas vacías', () => {
    expect(res.length).toBe(2);
    expect(res[0]).toMatchObject({ modulo: 'M01', corrida: '910', tanque: 1, estado: CAM_ESTADO.activa });
  });
  it('sólo la ACTIVA cuenta como dueña del tanque', () => {
    expect(camReservaDe(res, 1, '910', 'TQ 1').id).toBe('a');
    expect(camReservaDe(res, 'M01', '910', 2)).toBe(null);
  });
  it('🔴 soltar: sólo el mismo día y sin encuestas de ese tanque', () => {
    expect(camPuedeSoltar(res[0], [], '2026-12-08')).toBe(true);
    expect(camPuedeSoltar(res[0], [], '2026-12-09')).toBe(false);
    expect(camPuedeSoltar(res[0], [{ modulo: 'M01', corrida: '910', tanque: 1 }], '2026-12-08')).toBe(false);
    expect(camPuedeSoltar(res[0], [{ modulo: 'M01', corrida: '910', tanque: 2 }], '2026-12-08')).toBe(true);
    expect(camPuedeSoltar(res[1], [], '2026-12-08')).toBe(false);
  });
});

describe('Camaronera · microbiología del tanque', () => {
  const mic = [
    { 'Fecha muestreo': '2026-11-24', Departamento: 'Larvicultura', 'Módulo/Sala': 1, Corrida: 910, 'TQ/N°': 4, 'Tipo de muestra': 'Agua', 'V.Totales UFC': 170, 'V.Totales Nivel': 'Mínimo', 'V.Verdes Nivel': '' },
    { 'Fecha muestreo': '2026-11-28', Departamento: 'Larvicultura', 'Módulo/Sala': 1, Corrida: 910, 'TQ/N°': 4, 'Tipo de muestra': 'Animal', 'V.Totales UFC': 12400, 'V.Totales Nivel': 'Elevado' },
    { 'Fecha muestreo': '2026-11-28', Departamento: 'Larvicultura', 'Módulo/Sala': 1, Corrida: 910, 'TQ/N°': 5, 'Tipo de muestra': 'Agua' },
    { 'Fecha muestreo': '2026-11-28', Departamento: 'Larvicultura', 'Módulo/Sala': 10, Corrida: 910, 'TQ/N°': 4, 'Tipo de muestra': 'Agua' },
    { 'Fecha muestreo': '2026-11-28', Departamento: 'Maduración', 'Módulo/Sala': 1, Corrida: 910, 'TQ/N°': 4, 'Tipo de muestra': 'Agua' },
  ];
  it('Agua y Animal del tanque en la corrida, el más nuevo primero; ni otro tanque, ni otro módulo, ni Maduración', () => {
    const r = camMicroDelTanque(mic, 'M01', '910', 'TQ 4');
    expect(r.map((x) => x['Tipo de muestra'])).toEqual(['Animal', 'Agua']);
  });
  it('los niveles de una fila, sin los vacíos', () => {
    expect(camMicroNiveles(mic[0])).toEqual([{ p: 'V.Totales', ufc: 170, nivel: 'Mínimo' }]);
  });
});

describe('camEncSemaforo · «Sí / contestadas» y su color (2026-12-08)', () => {
  const enc = (si, no, otras = {}) => {
    const e = camEncuestaVacia();
    CAM_ITEMS.forEach((it, i) => { e.r[it.k] = i < si ? 'Sí' : i < si + no ? 'No' : ''; });
    Object.assign(e.r, otras);
    return e;
  };
  it('🔴 cuenta los Sí sobre las contestadas Sí/No; «No se analizó» y las vacías no cuentan', () => {
    expect(camEncSemaforo(enc(2, 8))).toMatchObject({ si: 2, n: 10 });
    expect(camEncSemaforo(enc(0, 0, { cargas: 'No se analizó' }))).toEqual({ si: 0, n: 0, nivel: null });
  });
  it('🔴 los cortes: ningún Sí = Excelente; hasta 1/4 = Bueno; hasta la mitad = Regular; más = Grave', () => {
    const nivel = (si, no) => camEncSemaforo(enc(si, no)).nivel.k;
    expect(nivel(0, 12)).toBe('excelente');
    expect(nivel(1, 11)).toBe('bueno');
    expect(nivel(3, 9)).toBe('bueno');       // 3/12 = 1/4 justo
    expect(nivel(4, 8)).toBe('regular');
    expect(nivel(6, 6)).toBe('regular');     // la mitad justa
    expect(nivel(7, 5)).toBe('grave');
    expect(nivel(1, 1)).toBe('regular');
    expect(camSemNivel(1, 4).k).toBe('bueno');
    expect(camSemNivel(3, 4).k).toBe('grave');
  });
  it('los cuatro niveles con su nombre y color, en orden', () => {
    expect(CAM_SEMAFORO.map((n) => [n.t, n.col])).toEqual([['Excelente', '#2563eb'], ['Bueno', '#16a34a'], ['Regular', '#ca8a04'], ['Grave', '#dc2626']]);
  });
});
