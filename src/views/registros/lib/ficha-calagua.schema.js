/* ============================================================
   REGISTROS · esquema de la ficha "Calidad de Agua" (calagua)
   Modelo PURO extraído de renderCalidadAgua() del monolito.

   data: cabecera (fecha, corrida, siembra) + por tanque i:
     e_i (estadio), cm_i (Cel/ml), tr_i (Color), ep_i (%Espuma),
     sc_i (%Suciedad), rc_i (%Recambio), ob_i (Observación), tn_i (Toneladas)
     + pie tec.
   La columna Color reutiliza el widget del motor (aguaColorSelectHtml).
   ============================================================ */

/** Cabecera (orden del monolito: Fecha, Corrida, N° Siembra). */
export const CALAGUA_HEADER = [
  { name: 'fecha', label: 'Fecha', type: 'date' },
  { name: 'corrida', label: 'Corrida', type: 'text', placeholder: 'Ej. 552' },
  { name: 'siembra', label: 'N° Siembra · no va a la hoja', type: 'text', placeholder: '1' },
];

/** Columnas por tanque (orden visual). `kind` decide cómo se renderiza. */
export const CALAGUA_COLUMNS = [
  { code: 'e', label: 'Estadío', kind: 'estadio' },
  { code: 'cm', label: 'Cel/ml', kind: 'number', step: 1, placeholder: 'Cel/ml' },
  { code: 'tr', label: 'Color', kind: 'color' },
  { code: 'ep', label: '% Espuma', kind: 'number', min: 0, max: 100, step: 0.1, placeholder: '%' },
  { code: 'sc', label: '% Suciedad', kind: 'number', min: 0, max: 100, step: 0.1, placeholder: '%' },
  { code: 'rc', label: '% Recambio', kind: 'number', min: 0, max: 100, step: 0.1, placeholder: '%' },
  // 2026-10-15 (pauta 3.1) · `maxlength` = el tope del envío (`sanitizeStr`, 200): sin él, lo que pasaba de 200 se
  // perdía sin aviso; así la casilla no deja escribirlo.
  { code: 'ob', label: 'Observaciones', kind: 'text', placeholder: 'Observación del tanque', maxlength: 200 },
  // 2026-08. Va la ÚLTIMA, igual que en la hoja (col 48, tras Observaciones), para que
  // el orden visual de la ficha y el del Sheet no se contradigan. Entero ≥ 0 y sin
  // máximo: son toneladas, no un porcentaje.
  { code: 'tn', label: 'Toneladas', kind: 'number', min: 0, step: 1, placeholder: 't' },
];

/** Construye el nombre de campo por tanque: ('cm', 3) → 'cm_3'. */
export function fieldName(code, tank) {
  return `${code}_${tank}`;
}
