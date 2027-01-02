/* Gemelo ES del modelo de 🦐 Camaronera de public/registros/engine.js (2026-12-08). El bloque entre las marcas es
   IDÉNTICO al del monolito: camaronera.paridad.test.js lo compara letra por letra. Lo usan también las vistas del MCP. */
// ── modelo de Camaronera (2026-12-08, usuario: ficha «Chequeador», preguntas de «Preguntas.docx») ──
// ⚠ Este bloque es IDÉNTICO, letra por letra, en src/views/registros/lib/camaronera.model.js (lo exige su prueba de
//   paridad): se cambia en los dos sitios a la vez. No usa nada del monolito.
// Los chequeadores escogen tanques de Larvicultura (M01–M10 y CIO, corrida en curso) para llevarlos a la camaronera y
// llenan una encuesta DIARIA por tanque. Decisiones del usuario (08-12, cuatro rondas):
//  · Un tanque es de UN chequeador, no se transfiere; se reserva por módulo + corrida + tanque y termina al DESPACHARSE
//    (una fila de despacho de ese tanque en esa corrida). El dueño puede soltarlo SÓLO el día que lo marcó y sin
//    encuestas; después, sólo el supervisor lo libera.
//  · Se entra SÓLO con el nombre de la lista (08-12, ronda 5: «quita el tema de contraseña… la información se fijaría
//    por nombres»), también el supervisor. Reservar, soltar y la encuesta van SIEMPRE por el GAS, que comprueba que el
//    tanque sea de ese nombre.
//  · Al final de la encuesta, la FIRMA dibujada con el dedo, obligatoria; con «copiar», una firma vale para todas.
//  · Encuesta: una por tanque y día (volver a guardarla ese día la reemplaza), fecha y hora las pone la app; todo ítem
//    respondido «Sí» pide su % (0–100), salvo la confirmación de microbiología.
const CAM_CHEQUEADORES = ["Jesús Delgado","Darwin Rodríguez","Laura Conde","Luis Méndez","Angel Tómala"];
// Quien libera tanques de otros (después del día en que se marcaron). Entra con su nombre, como los chequeadores.
const CAM_SUPERVISOR = "Supervisor";
const CAM_SHEET_RES = "Camaronera Reservas";
const CAM_SHEET_ENC = "Camaronera Encuestas";
const CAM_RES_HEADERS = ["Fecha","Hora","Chequeador","Módulo","Corrida","Tanque","Estado","Fecha de cierre","Cerrada por","ID"];
const CAM_ESTADO = { activa: "Activa", soltada: "Soltada", liberada: "Liberada" };
const CAM_SN = ["Sí","No"];
const CAM_SNX = ["Sí","No","No se analizó"];
// Las preguntas, por bloque. «c» es la columna de la hoja (corta); «t», el texto entero que ve el chequeador.
const CAM_BLOQUES = [
  { b: "estres", t: "1. Estrés", q: "¿La larva presenta signos de estrés?", op: CAM_SN, items: [
    { k: "cromatoforos", c: "Cromatóforos expandidos", t: "Cromatóforos expandidos" },
    { k: "nado", c: "Nado errático", t: "Nado errático o desorientado" } ] },
  { b: "bacteriano", t: "2. Desarrollo bacteriano", q: "¿Se observan problemas bacterianos en la revisión?", op: CAM_SNX, items: [
    { k: "cargas", c: "Persisten cargas bacterianas", t: "Persisten las cargas bacterianas respecto al muestreo anterior (placa)" },
    { k: "signos", c: "Signos bacterianos al microscopio", t: "Al microscopio se ven signos bacterianos (bacterias móviles en intestino/hepatopáncreas, filamentosas o colonización en apéndices y branquias, melanización)" } ],
    confirma: { k: "revisoMicro", c: "Revisé microbiología", t: "Revisé el análisis de microbiología de ese tanque en esta fecha" } },
  { b: "deformidad", t: "3. Deformidad", q: "¿Hay alteraciones morfológicas?", op: CAM_SN, items: [
    { k: "deformCorp", c: "Deformidades corporales", t: "Deformidades corporales" },
    { k: "intestino", c: "Intestino deforme o anormal", t: "Intestino deforme, vacío o con contenido anormal" },
    { k: "lamelas", c: "Lamelas branquiales anormales", t: "Lamelas branquiales con desarrollo incompleto o anormal" } ] },
  { b: "necrosis", t: "4. Necrosis y tejidos", q: "¿Se observa daño en tejidos?", op: CAM_SN, items: [
    { k: "necrosis", c: "Necrosis abundante", t: "Necrosis abundante (general / apéndices)" },
    { k: "necBranq", c: "Necrosis branquial", t: "Necrosis branquial" },
    { k: "musculo", c: "Músculo opaco o con necrosis", t: "Músculo opaco o con necrosis" } ] },
  { b: "nutricion", t: "5. Condición nutricional y uniformidad", q: "¿Hay signos de mala condición o de dispersión de tallas?", op: CAM_SN, items: [
    { k: "lipidos", c: "Hepatopáncreas bajo en lípidos", t: "Túbulos del hepatopáncreas con niveles bajos de lípidos" },
    { k: "disparidad", c: "Disparidad de tallas", t: "Disparidad: cinco o más grupos de talla" } ] }
];
const CAM_ITEMS = CAM_BLOQUES.reduce(function(a, b){ return a.concat(b.items.map(function(it){ return Object.assign({ bloque: b.b, op: b.op }, it); })); }, []);
const CAM_OBS_MAX = 300;
// Una fila por tanque y día. Cada ítem lleva su respuesta y su % al lado; las observaciones, una por bloque, al final.
const CAM_ENC_HEADERS = ["Fecha","Hora","Chequeador","Módulo","Corrida","Tanque"]
  .concat(CAM_ITEMS.reduce(function(a, it){ return a.concat([it.c, it.c + " %"]); }, []))
  .concat(["Revisé microbiología"])
  .concat(CAM_BLOQUES.map(function(b){ return "Obs. " + b.t.replace(/^\d+\.\s*/, ""); }))
  .concat(["Firma", "ID"]);
// La firma: trazos sobre un lienzo de CAM_FIRMA_W × CAM_FIRMA_H, en enteros: «x,y x,y;x,y …» («;» separa trazos). Así
// cabe en una celda (tope CAM_FIRMA_MAX), sólo lleva cifras y se vuelve a dibujar como SVG en cualquier sitio.
const CAM_FIRMA_W = 300, CAM_FIRMA_H = 120, CAM_FIRMA_MAX = 8000, CAM_FIRMA_MIN_PUNTOS = 5;
const CAM_MODULOS = ["M01","M02","M03","M04","M05","M06","M07","M08","M09","M10","CIO"];
const CAM_TANQUES = 12;

function camTxt(v){ return v === null || v === undefined ? "" : String(v).trim(); }
/** «TQ 3», «3», «tq3» → 3; lo demás, 0. */
function camTqNum(v){ const m = camTxt(v).match(/\d+/); return m ? Number(m[0]) : 0; }
function camTqLbl(n){ return "TQ " + n; }
/** «M01», «1», «m1» → «M01»; «CIO» → «CIO»; lo demás, "". */
function camModLbl(v){
  const s = camTxt(v).toUpperCase();
  if(s === "CIO") return "CIO";
  const m = s.match(/^M?\s*0*(\d{1,2})$/);
  if(!m) return "";
  const n = Number(m[1]);
  return n >= 1 && n <= 10 ? "M" + String(n).padStart(2, "0") : "";
}
function camCorr(v){ return camTxt(v).replace(/\.0+$/, ""); }
/** Fecha de una celda (texto «aaaa-mm-dd», «dd/mm/aaaa» o Date) → «aaaa-mm-dd»; si no se entiende, "". */
function camIso(v){
  if(v instanceof Date && !isNaN(v)) return v.getFullYear() + "-" + String(v.getMonth() + 1).padStart(2, "0") + "-" + String(v.getDate()).padStart(2, "0");
  const s = camTxt(v);
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if(m) return m[1] + "-" + m[2] + "-" + m[3];
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if(m) return m[3] + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0");
  return "";
}
function camClaveTanque(mod, corr, tq){ return camModLbl(mod) + "|" + camCorr(corr) + "|" + camTqNum(tq); }
function camEncId(fecha, mod, corr, tq){ return "E|" + camIso(fecha) + "|" + camClaveTanque(mod, corr, tq); }

/* ── La encuesta ── */
function camEncuestaVacia(){
  const r = {}, p = {}, obs = {};
  CAM_ITEMS.forEach(function(it){ r[it.k] = ""; p[it.k] = ""; });
  CAM_BLOQUES.forEach(function(b){ obs[b.b] = ""; });
  return { r: r, p: p, obs: obs, revisoMicro: "", firma: "" };
}
/** Los trazos de una firma ([[[x,y],…],…]); si el texto no es una firma bien formada, null. */
function camFirmaTrazos(s){
  const t = camTxt(s);
  if(!t || t.length > CAM_FIRMA_MAX || !/^\d{1,3},\d{1,3}( \d{1,3},\d{1,3})*(;\d{1,3},\d{1,3}( \d{1,3},\d{1,3})*)*$/.test(t)) return null;
  const trazos = t.split(";").map(function(tr){ return tr.split(" ").map(function(p){ const xy = p.split(","); return [Number(xy[0]), Number(xy[1])]; }); });
  const fuera = trazos.some(function(tr){ return tr.some(function(p){ return p[0] > CAM_FIRMA_W || p[1] > CAM_FIRMA_H; }); });
  return fuera ? null : trazos;
}
/** Firma válida: bien formada y con trazo de verdad (CAM_FIRMA_MIN_PUNTOS puntos; un toque no es una firma). */
function camFirmaValida(s){
  const tr = camFirmaTrazos(s);
  return !!tr && tr.reduce(function(n, x){ return n + x.length; }, 0) >= CAM_FIRMA_MIN_PUNTOS;
}
/** La firma como SVG (sólo cifras: nada que escapar); vacía si no es válida. */
function camFirmaSVG(s, alto){
  const tr = camFirmaTrazos(s);
  if(!tr) return "";
  return '<svg viewBox="0 0 ' + CAM_FIRMA_W + " " + CAM_FIRMA_H + '" height="' + (alto || 40) + '" style="background:#fff;border:1px solid #e2e8f0;border-radius:4px" role="img" aria-label="Firma">'
    + tr.map(function(x){ return '<polyline fill="none" stroke="#0f172a" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" points="' + x.map(function(p){ return p[0] + "," + p[1]; }).join(" ") + '"/>'; }).join("")
    + "</svg>";
}
function camPct(v){
  const s = camTxt(v).replace(",", ".").replace(/%$/, "").trim();
  if(s === "" || !/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return n >= 0 && n <= 100 ? n : null;
}
/** Lista de errores (vacía = se puede guardar). Todo ítem pide respuesta; «Sí» pide su %. */
function camValidarEncuesta(e){
  const errores = [];
  if(!e || !e.r) return ["La encuesta está vacía."];
  CAM_ITEMS.forEach(function(it){
    const v = camTxt(e.r[it.k]);
    if(!v) errores.push("Falta responder «" + it.t + "».");
    else if(it.op.indexOf(v) === -1) errores.push("«" + it.t + "»: respuesta no válida.");
    else if(v === "Sí" && camPct(e.p && e.p[it.k]) === null) errores.push("«" + it.t + "»: con «Sí» hay que poner el % (de 0 a 100).");
  });
  if(CAM_SN.indexOf(camTxt(e.revisoMicro)) === -1) errores.push("Falta la confirmación: «" + CAM_BLOQUES[1].confirma.t + "».");
  CAM_BLOQUES.forEach(function(b){ if(camTxt(e.obs && e.obs[b.b]).length > CAM_OBS_MAX) errores.push("La observación de «" + b.t + "» pasa de " + CAM_OBS_MAX + " caracteres."); });
  if(!camFirmaValida(e.firma)) errores.push("Falta la firma al final de la encuesta.");
  return errores;
}
/** La fila de la hoja (en el orden de CAM_ENC_HEADERS). `c` = { fecha, hora, chequeador, modulo, corrida, tanque }. */
function camEncuestaFila(e, c){
  const fila = [camIso(c.fecha), camTxt(c.hora), camTxt(c.chequeador), camModLbl(c.modulo), camCorr(c.corrida), camTqLbl(camTqNum(c.tanque))];
  CAM_ITEMS.forEach(function(it){
    const v = camTxt(e.r[it.k]);
    const pc = v === "Sí" ? camPct(e.p && e.p[it.k]) : null;
    fila.push(v, pc === null ? "" : pc);
  });
  fila.push(camTxt(e.revisoMicro));
  CAM_BLOQUES.forEach(function(b){ fila.push(camTxt(e.obs && e.obs[b.b]).slice(0, CAM_OBS_MAX)); });
  fila.push(camFirmaValida(e.firma) ? camTxt(e.firma) : "");
  fila.push(camEncId(c.fecha, c.modulo, c.corrida, c.tanque));
  return fila;
}
/** Una fila leída de la hoja (objeto por cabecera) → { fecha, hora, chequeador, modulo, corrida, tanque, id, e }. */
function camEncuestaDesdeFila(o){
  const e = camEncuestaVacia();
  CAM_ITEMS.forEach(function(it){
    e.r[it.k] = camTxt(o[it.c]);
    const pc = camPct(o[it.c + " %"]);
    e.p[it.k] = pc === null ? "" : String(pc);
  });
  e.revisoMicro = camTxt(o["Revisé microbiología"]);
  CAM_BLOQUES.forEach(function(b){ e.obs[b.b] = camTxt(o["Obs. " + b.t.replace(/^\d+\.\s*/, "")]); });
  e.firma = camTxt(o.Firma);
  return { fecha: camIso(o.Fecha), hora: camTxt(o.Hora), chequeador: camTxt(o.Chequeador), modulo: camModLbl(o["Módulo"]),
    corrida: camCorr(o.Corrida), tanque: camTqNum(o.Tanque), id: camTxt(o.ID), e: e };
}
/* El semáforo de una encuesta (2026-12-08, usuario): cuántas preguntas salieron «Sí» SOBRE las contestadas Sí/No
   («No se analizó» y las vacías no cuentan): «2/10». Cortes (decididos): ningún Sí = Excelente; hasta 1/4 = Bueno;
   hasta la mitad = Regular; más de la mitad = Grave. Sin ninguna contestada: nivel null. */
const CAM_SEMAFORO = [
  { k: "excelente", t: "Excelente", col: "#2563eb" },
  { k: "bueno",     t: "Bueno",     col: "#16a34a" },
  { k: "regular",   t: "Regular",   col: "#ca8a04" },
  { k: "grave",     t: "Grave",     col: "#dc2626" }
];
function camSemNivel(si, n){
  if(!n) return null;
  if(si === 0) return CAM_SEMAFORO[0];
  if(si * 4 <= n) return CAM_SEMAFORO[1];
  if(si * 2 <= n) return CAM_SEMAFORO[2];
  return CAM_SEMAFORO[3];
}
function camEncSemaforo(e){
  let si = 0, n = 0;
  CAM_ITEMS.forEach(function(it){
    const v = camTxt(e.r[it.k]);
    if(v === "Sí"){ si++; n++; } else if(v === "No") n++;
  });
  return { si: si, n: n, nivel: camSemNivel(si, n) };
}

/* ── Larvicultura: la corrida en curso y lo que se sabe de cada tanque ── */
// Las mismas columnas que dicen «despachado» en todo el MCP (core/prodCalendar.js · isDespachoRow).
const CAM_DESPACHO_COLS = ["Densidad cosechada","Biomasa","Cajas/Tinas","Destino"];
function camEsDespacho(r){ return CAM_DESPACHO_COLS.some(function(k){ return camTxt(r[k]) !== ""; }); }
function camNum(v){
  if(v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(/\s/g, "").replace(",", "."));
  return isFinite(n) ? n : null;
}
/** Hoy, «aaaa-mm-dd», en hora local. Propia del bloque: el gemelo de prueba no tiene la del motor. */
function camHoy(){ const n = new Date(); return n.getFullYear() + "-" + ("0" + (n.getMonth() + 1)).slice(-2) + "-" + ("0" + n.getDate()).slice(-2); }
/** La corrida en curso del módulo = la de la fila con la fecha más reciente (en empate, la corrida mayor). "" sin filas.
 *  2027-01-02 (punto 15; regla del 30-12: «No cuenta en ninguna») · una fecha posterior a hoy es un año mal tecleado: no manda. */
function camCorridaEnCurso(filas){
  let mejor = "", fMejor = "";
  const hoy = camHoy();
  (filas || []).forEach(function(r){
    const c = camCorr(r.Corrida), f = camIso(r.Fecha);
    if(!c || !f || f > hoy) return;
    if(f > fMejor || (f === fMejor && Number(c) > Number(mejor))){ fMejor = f; mejor = c; }
  });
  return mejor;
}
/** Lo que el modal enseña de un tanque en una corrida: siembra (primer N5; sin N5, la primera fila con población),
 *  sembrado, toneladas (la última registrada), lote, estadío actual y si ya se despachó. */
function camInfoTanque(filas, corrida, tq){
  const n = camTqNum(tq), c = camCorr(corrida);
  const rs = (filas || []).filter(function(r){ return camCorr(r.Corrida) === c && camTqNum(r.Tanque) === n && camIso(r.Fecha); })
    .sort(function(a, b){ return camIso(a.Fecha) < camIso(b.Fecha) ? -1 : camIso(a.Fecha) > camIso(b.Fecha) ? 1 : 0; });
  const est = function(r){ return camTxt(r["Estadío"]).toUpperCase().replace(/\s+/g, ""); };
  const sie = rs.filter(function(r){ return est(r) === "N5"; })[0] || rs.filter(function(r){ return camNum(r["Población"]) !== null; })[0] || null;
  let ton = null, lote = "", estadio = "";
  const hoy = camHoy();
  rs.forEach(function(r){
    if(camIso(r.Fecha) > hoy) return;   // punto 15 · lo ACTUAL no sale de una fecha futura
    const t = camNum(r.Toneladas); if(t !== null) ton = t;
    if(camTxt(r.Lote)) lote = camTxt(r.Lote);
    if(est(r)) estadio = camTxt(r["Estadío"]);
  });
  return { filas: rs.length, siembra: sie ? camIso(sie.Fecha) : "", sembrado: sie ? camNum(sie["Población"]) : null,
    toneladas: ton, lote: lote, estadio: estadio, despachado: rs.some(camEsDespacho) };
}

/* ── Las reservas ── */
/** Filas de la hoja (objetos) → reservas normalizadas. */
function camReservas(filas){
  return (filas || []).map(function(o){
    return { fecha: camIso(o.Fecha), hora: camTxt(o.Hora), chequeador: camTxt(o.Chequeador), modulo: camModLbl(o["Módulo"]),
      corrida: camCorr(o.Corrida), tanque: camTqNum(o.Tanque), estado: camTxt(o.Estado), cierre: camIso(o["Fecha de cierre"]),
      cerradaPor: camTxt(o["Cerrada por"]), id: camTxt(o.ID) };
  }).filter(function(r){ return r.modulo && r.corrida && r.tanque && r.id; });
}
/** La reserva ACTIVA de un tanque (como mucho una: el GAS lo garantiza). */
function camReservaDe(reservas, mod, corr, tq){
  const k = camClaveTanque(mod, corr, tq);
  return (reservas || []).filter(function(r){ return r.estado === CAM_ESTADO.activa && camClaveTanque(r.modulo, r.corrida, r.tanque) === k; })[0] || null;
}
/** Estado de los 12 tanques de un módulo para quien escoge, en su corrida en curso: «sin» (sin registros en ella),
 *  «despachado» (la reserva, si la había, ya terminó), «mio», «ocupado» (de otro: no se dice de quién) o «libre». */
function camEstadoTanques(mod, filasLarv, reservas, nombre){
  const corrida = camCorridaEnCurso(filasLarv);
  const out = [];
  for(let i = 1; i <= CAM_TANQUES; i++){
    if(!corrida){ out.push({ tanque: i, estado: "sin", info: null, reserva: null }); continue; }
    const info = camInfoTanque(filasLarv, corrida, i);
    const res = camReservaDe(reservas, mod, corrida, i);
    const mia = !!res && res.chequeador === nombre;
    const estado = info.despachado ? "despachado" : res ? (mia ? "mio" : "ocupado") : info.filas ? "libre" : "sin";
    out.push({ tanque: i, estado: estado, info: info, reserva: mia ? res : null });
  }
  return { modulo: camModLbl(mod), corrida: corrida, tanques: out };
}
/** ¿Puede el dueño soltar esta reserva hoy? Sólo el día en que la marcó y sin ninguna encuesta del tanque en esa corrida. */
function camPuedeSoltar(res, encuestas, hoy){
  if(!res || res.estado !== CAM_ESTADO.activa || res.fecha !== camIso(hoy)) return false;
  const k = camClaveTanque(res.modulo, res.corrida, res.tanque);
  return !(encuestas || []).some(function(x){ return camClaveTanque(x.modulo, x.corrida, x.tanque) === k; });
}

/* ── Microbiología del tanque ── */
/** Los análisis de Larvicultura de ese módulo, corrida y tanque (Agua y Animal), del más nuevo al más viejo. */
function camMicroDelTanque(filasMic, mod, corr, tq){
  const m = camModLbl(mod), c = camCorr(corr), n = camTqNum(tq);
  return (filasMic || []).filter(function(r){
    return /larvicultura/i.test(camTxt(r.Departamento)) && camModLbl(r["Módulo/Sala"]) === m && camCorr(r.Corrida) === c && camTqNum(r["TQ/N°"]) === n;
  }).sort(function(a, b){ const fa = camIso(a["Fecha muestreo"]), fb = camIso(b["Fecha muestreo"]); return fa < fb ? 1 : fa > fb ? -1 : 0; });
}
/** Los parámetros con nivel de una fila de Microbiología: [{ p, ufc, nivel }] en el orden de la hoja. */
function camMicroNiveles(r){
  return Object.keys(r || {}).filter(function(k){ return / Nivel$/.test(k) && camTxt(r[k]); }).map(function(k){
    const p = k.replace(/ Nivel$/, "");
    return { p: p, ufc: camNum(r[p + " UFC"]), nivel: camTxt(r[k]) };
  });
}
// ── fin del modelo de Camaronera ──
export {
  CAM_CHEQUEADORES, CAM_SUPERVISOR, CAM_SHEET_RES, CAM_SHEET_ENC, CAM_RES_HEADERS, CAM_ESTADO, CAM_SN, CAM_SNX, CAM_BLOQUES,
  CAM_ITEMS, CAM_OBS_MAX, CAM_ENC_HEADERS, CAM_FIRMA_W, CAM_FIRMA_H, CAM_FIRMA_MAX, CAM_FIRMA_MIN_PUNTOS,
  camFirmaTrazos, camFirmaValida, camFirmaSVG, CAM_MODULOS, CAM_TANQUES, CAM_DESPACHO_COLS,
  camTxt, camTqNum, camTqLbl, camModLbl, camCorr, camIso, camClaveTanque, camEncId,
  camEncuestaVacia, camPct, camValidarEncuesta, camEncuestaFila, camEncuestaDesdeFila, CAM_SEMAFORO, camSemNivel, camEncSemaforo,
  camEsDespacho, camNum, camCorridaEnCurso, camInfoTanque, camReservas, camReservaDe, camEstadoTanques, camPuedeSoltar,
  camMicroDelTanque, camMicroNiveles,
};
