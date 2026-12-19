/* ============================================================
   EL SEMÁFORO DEL AGUA · Larvicultura y Supervisor juzgan IGUAL (2026-12-18)

   La regla del manejo de agua (Espuma 10/15, Suciedad 5/30, color anómalo = ámbar, sin juicio sin datos) vive DOS veces:
   `aguaSemaforo` (larvicultura/status.js), que recibe el manejo del tanque, y `waterSemaforo` (supervisor/params.js), que
   recibe los tres valores sueltos. Cada una tenía su prueba, pero nada las ataba: el punto 28 (pauta 24-11) y el color
   (03-12) se cambiaron en las dos a mano, avisándolo en un comentario. Esta prueba recorre la rejilla de valores en torno a
   cada umbral, con y sin color, y exige el MISMO nivel en las dos. Cambiar una sin la otra la pone roja.
   ============================================================ */
import { describe, it, expect } from 'vitest';
import { aguaSemaforo } from '../larvicultura/status.js';
import { waterSemaforo } from './params.js';
import { tankColorInfo } from '../../core/aguaColor.js';

const ESPUMA = [null, 0, 9.9, 10, 14.9, 15, 40];
const SUCIEDAD = [null, 0, 5, 5.1, 30, 30.1, 60];
const COLOR = [null, 'Café claro', 'Verde', 'un color que no está en la paleta'];

describe('semáforo del agua · las dos copias dan el mismo nivel', () => {
  it('🔴 en toda la rejilla de Espuma × Suciedad × Color', () => {
    const vistos = new Set();
    for (const esp of ESPUMA) for (const suc of SUCIEDAD) for (const color of COLOR) {
      const larv = aguaSemaforo({ espuma: [esp], suciedad: [suc], recambio: [50], lastColor: color }).level;
      const ci = tankColorInfo(color);
      const sup = waterSemaforo(esp, suc, ci ? ci.level : null).level;
      expect(sup, `Espuma ${esp} · Suciedad ${suc} · Color ${color}`).toBe(larv);
      vistos.add(larv);
    }
    expect([...vistos].sort(), 'el fixture ejerce algo: salen los cuatro niveles').toEqual(['ambar', 'rojo', 'sin', 'verde']);
  });
});
