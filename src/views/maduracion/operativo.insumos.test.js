/* ============================================================
   MADURACIÓN · OPERATIVO — 📦 INSUMOS en 🔄 Manejo (2026-12-16)

   Qué se exige, con fixtures montados para DISTINGUIR (si la regla se rompe, la cifra es OTRA):
   · Se suma por producto Y UNIDAD: el mismo producto con otra unidad va en su renglón, y se marca.
   · Cada turno lleva su parte; un turno que no es ninguno de los dos no se pierde: va aparte.
   · Un registro de un periodo («Fecha hasta») que cae SÓLO EN PARTE dentro del período cuenta ENTERO y se MARCA
     (decisión del usuario: no se reparte por días); uno que no lo toca, no cuenta.
   · Los días con registro son los del período que tienen algo, también los que cubre un periodo.
   · La hoja no dice sala, tanque ni lote: cualquier filtro puesto se devuelve en `ignora`, no se aplica a escondidas.
   · Las filas pasan por el MISMO modelo del tablero (`modeloOperativo`): si la hoja dejara de reconocerse, no llega nada.
   Datos FICTICIOS.
   ============================================================ */
import { describe, it, expect } from 'vitest';
import { insumosDelPeriodo, ignoraDeInsumos } from './operativo.insumos.js';
import { modeloOperativo } from './operativo.data.js';
import { normalizarFiltro } from './operativo.tablero.js';
import { MAD_OP_ORIGEN } from './operativo.fuentes.js';

const O = MAD_OP_ORIGEN;
const INS = (fecha, turno, producto, unidad, cantidad, hasta = '', tipo = 'Químicos') => ({ _SheetOrigin: O,
  Fecha: fecha, Turno: turno, Responsable: 'Persona X', Tipo: tipo, Producto: producto, Unidad: unidad,
  Cantidad: cantidad, Uso: '', ID: fecha + turno + producto, 'Fecha hasta': hasta });
const ING = (fecha, lote, sala, tanque) => ({ _SheetOrigin: O, 'Camaronera origen': 'CX', Fecha: fecha, Lote: lote,
  'Código genético': 'CA', 'Piscina Broodstock': 'P1', Sala: sala, Tanque: tanque, Machos: 3, Hembras: 3 });

const FOTO = '2026-03-20';
const P = { desde: '2026-03-10', hasta: '2026-03-20' };
const FILAS = [
  ING('2026-03-01', 'LX', 'Sala 1', 1),
  INS('2026-03-12', 'Matutino', 'Trilon B', 'g', 70),
  INS('2026-03-12', 'Nocturno', 'Trilon B', 'g', '30,5'),
  INS('2026-03-15', 'Matutino', 'Trilon B', 'kg', 2),               // otra unidad: su renglón
  INS('2026-03-14', 'Tarde', 'Cloro líquido', 'mL', 9),              // turno desconocido: aparte
  INS('2026-03-05', 'Matutino', 'Fundas', 'ud', 40, '2026-03-11', 'Utilitarios'),   // periodo que entra en parte
  INS('2026-03-01', 'Matutino', 'Cartones', 'ud', 99, '2026-03-05', 'Utilitarios'), // periodo que no toca
  INS('2026-03-09', 'Matutino', 'Cloro líquido', 'mL', 500),          // fuera del período
  INS('', 'Matutino', 'Treflam', 'mL', 1),                            // sin fecha
  INS('2026-03-16', 'Matutino', 'Treflam', 'mL', ''),                 // sin cantidad
];
const M = modeloOperativo(FILAS, { fecha: FOTO, hoy: FOTO });
const R = insumosDelPeriodo(M.fuentes, P, null);
const de = (producto, unidad) => R.productos.find((x) => x.producto === producto && (!unidad || x.unidad === unidad));

describe('📦 Insumos en 🔄 Manejo', () => {
  it('la hoja llega por el modelo del tablero', () => {
    expect(M.fuentes.insumos.length).toBe(9);
  });

  it('🔴 suma por producto y unidad, cada turno con su parte', () => {
    const g = de('Trilon B', 'g');
    expect(g).toMatchObject({ total: 100.5, matutino: 70, nocturno: 30.5, sinTurno: 0, registros: 2, dias: 1, otraUnidad: false });
    const kg = de('Trilon B', 'kg');
    expect(kg).toMatchObject({ total: 2, otraUnidad: true });
    expect(de('Cloro líquido')).toMatchObject({ total: 9, matutino: 0, nocturno: 0, sinTurno: 9 });
  });

  it('🔴 un periodo que entra en parte cuenta ENTERO y se marca; uno que no toca, no cuenta', () => {
    expect(de('Fundas')).toMatchObject({ total: 40, parciales: 1, dias: 2 });   // 10 y 11 caen dentro
    expect(de('Cartones')).toBeUndefined();
    expect(R.parciales).toBe(1);
  });

  it('🔴 lo de fuera del período no cuenta; lo que no tiene fecha o cantidad se cuenta aparte', () => {
    expect(de('Cloro líquido').total).toBe(9);
    expect(de('Treflam')).toBeUndefined();
    expect(R.sinFecha).toBe(1);
    expect(R.sinCantidad).toBe(1);
  });

  it('los días con registro, los registros y el orden: Químicos antes que Utilitarios, y en el orden del catálogo', () => {
    expect(R.registros).toBe(5);
    expect(R.dias).toBe(5);   // 10, 11 (Fundas), 12, 14, 15
    expect(R.porTipo.map((g) => g.tipo)).toEqual(['Químicos', 'Utilitarios']);
    expect(R.porTipo[0].productos.map((x) => x.producto + ' ' + x.unidad)).toEqual(['Cloro líquido mL', 'Trilon B g', 'Trilon B kg']);
  });

  it('🔴 ningún filtro le aplica, y se dice', () => {
    const F = normalizarFiltro({ sala: 'Sala 1', lote: 'LX' }, M.indice);
    expect(ignoraDeInsumos(null)).toEqual([]);
    expect(ignoraDeInsumos(F)).toEqual(expect.arrayContaining(['sala', 'lote']));
    const conF = insumosDelPeriodo(M.fuentes, P, F);
    expect(conF.ignora).toEqual(expect.arrayContaining(['sala', 'lote']));
    expect(conF.productos).toEqual(R.productos);   // y no filtra nada a escondidas
  });

  it('sin período, entra todo lo que tiene fecha y cantidad', () => {
    const T = insumosDelPeriodo(M.fuentes, null, null);
    expect(T.registros).toBe(7);
    expect(T.parciales).toBe(0);
  });
});
