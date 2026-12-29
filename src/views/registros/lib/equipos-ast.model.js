/* Gemelo ES del modelo de Equipos del As. Técnico de public/registros/engine.js (2026-12-25). El bloque entre las marcas es
   IDÉNTICO al del monolito: equipos-ast.paridad.test.js lo compara letra por letra. */
// ── modelo de Equipos del As. Técnico (2026-12-25, usuario: desde «Nueva ficha.xlsx») ──
// ⚠ Este bloque es IDÉNTICO, letra por letra, en src/views/registros/lib/equipos-ast.model.js (lo exige su prueba de paridad): se
//   cambia en los dos sitios a la vez. No usa nada del monolito.
// Microscopios, tablets y oxigenómetros (o multiparámetros): revisión semanal, trabajos, traslados, préstamos y cambios de sus datos.
// UNA hoja, «Equipos AsT», con UNA FILA POR SUCESO. El inventario NO se guarda aparte: sale de aplicar los sucesos en orden, y cada
// uno sólo cambia lo que dice su columna «Cambia». Así una tablet sin conexión que revisa un equipo no deshace el cambio de
// encargado que otra hizo mientras tanto.
// Decisiones del usuario (25-12): lista fija por tipo, cada punto Bien / Atención / Mal y nota si no está bien; la ficha SUGIERE el
// estado; en rojo a los más de 7 días sin revisar o sin calibrar; extraviado, en reparación o de baja no cuentan en la semana;
// traslado (definitivo) y préstamo (con fecha de devolución) por separado, del equipo entero o sólo del adaptador o el cable;
// comparación de dos oxigenómetros: más de 0,5 mg/L sugiere Atención (punto de partida, no una norma).
// ⚠ El repo es PÚBLICO: ni encargados ni códigos aquí. La primera lista se pega en la hoja, como sucesos «Alta».
const EQA_SHEET = "Equipos AsT";
// ⚠ Este array ES el orden físico de la hoja, y el ID va el ÚLTIMO (ver upsertAstRows en el GAS).
const EQA_COLS = [
  ["fecha","Fecha"],["hora","Hora"],["registro","Registro"],["equipo","Equipo"],["marca","Marca"],["codigo","Código"],
  ["depto","Departamento"],["ubicacion","Ubicación"],["encargado","Encargado"],["estado","Estado"],["adaptador","Adaptador"],["cable","Cable"],
  ["bien","Puntos bien"],["atencion","Atención"],["mal","Mal"],["noAplica","No aplica"],["notas","Notas de los puntos"],
  ["compCon","Comparado con"],["lecEquipo","Lectura del equipo (mg/L)"],["lecOtro","Lectura del otro (mg/L)"],
  ["trabajo","Trabajo"],["alcance","Alcance"],["destino","Destino"],["destinoPersona","Persona de destino"],["devolver","Devolver hasta"],
  ["detalle","Detalle"],["cambia","Cambia"],["quien","Realizado por"],["firmo","Firmó"],["recibe","Recibió"],["fotos","Fotos"],
  ["orden","Orden"],["eqId","Equipo ID"],["id","ID"]
];
const EQA_HEADERS = EQA_COLS.map(function(c){ return c[1]; });
const EQA_REGISTROS = ["Alta","Revisión","Trabajo","Traslado","Préstamo","Devolución","Edición"];
const EQA_ESTADOS = ["Estable","Con observación","En reparación","Dañado","Extraviado","De baja"];
const EQA_FUERA = ["En reparación","Extraviado","De baja"];   // no cuentan en la semana: van en su grupo aparte
const EQA_ACC = ["Bien","No funciona","Extraviado","No tiene"];
const EQA_ALCANCES = ["Equipo completo","Adaptador","Cable","Adaptador y cable"];
const EQA_DIAS = 7;
const EQA_DIF_MAX = 0.5;
const EQA_CELDA = 500;   // el GAS corta ahí cada celda (cleanCell), sin decirlo
// Lo que un suceso puede cambiar de un equipo: [clave, nombre en «Cambia»].
const EQA_CAMPOS = [["equipo","Equipo"],["marca","Marca"],["codigo","Código"],["depto","Departamento"],["ubicacion","Ubicación"],
  ["encargado","Encargado"],["estado","Estado"],["adaptador","Adaptador"],["cable","Cable"]];
const EQA_TIPOS = {
  mic: { ico:"🔬", nom:"Microscopios", equipos:["Microscopio"], marcas:["BOECO","SnapArt"],
    trabajos:["Limpieza a fondo","Lubricación","Cambio de foco","Recambio de pieza","Pintura","Reparación","Otro"],
    puntos:[["optica","Oculares y objetivos limpios, sin hongos ni rayas"],["luz","Luz"],["enfoque","Enfoque y platina se mueven bien"],
      ["condensador","Condensador y diafragma limpios y se mueven bien"],["revolver","Revólver gira y encaja en cada objetivo"],
      ["piezas","Piezas completas (oculares, objetivos, tornillos, tapas)"],["oxido","Óxido y pintura"],["aceite","Aceite o lubricación"],
      ["enchufe","Cable y enchufe"],["limpio","Limpio y con su funda"],["lugar","Lugar: mesa firme, sin humedad ni salpicaduras"]] },
  tab: { ico:"📱", nom:"Tablets", equipos:["Tablet"], marcas:[],
    trabajos:["Cambio de mica","Cambio de cable","Cambio de adaptador","Limpieza a fondo","Reparación","Otro"],
    puntos:[["pantalla","Pantalla y mica"],["golpes","Golpes y carcasa"],["polvo","Limpieza (polvo)"],["cable","Cable sin cortes, marcas ni estirado"],
      ["adaptador","Adaptador: patas del enchufe sin óxido"],["carga","Prueba de carga"],["bateria","Batería: dura la jornada, no se calienta ni está hinchada"],
      ["puerto","Puerto de carga limpio, sin óxido ni juego"],["fichas","Las fichas abren y no quedan envíos pendientes"],["wifi","Wifi y conexión"],
      ["camara","Cámara: fotos nítidas"]] },
  oxi: { ico:"💧", nom:"Oxigenómetros", equipos:["Oxigenómetro","Multiparámetro"], marcas:["YSI Pro20","YSI Pro20i","YSI ProQuatro","Hanna HI98194"],
    trabajos:["Cambio de pilas","Cambio de membrana","Cambio de electrolito","Calibración","Recambio de pieza","Reparación","Otro"],
    puntos:[["lectura","Enciende y da lectura estable"],["pilas","Pilas"],["compPilas","Compartimiento de pilas sin óxido ni pilas sulfatadas"],
      ["membrana","Membrana sin burbujas ni roturas"],["electrolito","Electrolito sin evaporarse"],["punta","Punta de la sonda limpia y sin manchas"],
      ["calibracion","Calibración hecha"],["comparacion","Comparación con otro equipo en la misma agua"],["sonda","Cable y sonda"],
      ["phsal","Sensores de pH y salinidad, y su calibración"],["guardado","Sonda guardada junto a la esponja, dentro del capuchón"],["carcasa","Limpieza y carcasa"]] }
};
const EQA_AYUDA = {
  carga: "Conecta la tablet un minuto y mira si sale el rayo de carga, moviendo un poco el cable. Si no carga, prueba con otro cable: si así carga, falla el cable; si no, el adaptador.",
  comparacion: "Mete las dos sondas en la misma agua, espera a que se estabilicen y anota las dos lecturas."
};
function eqaTxt(v, max){ return String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, max || 120); }
function eqaGrupo(equipo){
  const e = eqaTxt(equipo).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if(e.indexOf("micro") === 0) return "mic";
  if(e.indexOf("tab") === 0) return "tab";
  if(e.indexOf("oxi") === 0 || e.indexOf("multi") === 0) return "oxi";
  return "";
}
function eqaEsMulti(equipo){ return /^multi/i.test(eqaTxt(equipo)); }
function eqaPuntos(equipo){
  const t = EQA_TIPOS[eqaGrupo(equipo)];
  return t ? t.puntos.filter(function(p){ return p[0] !== "phsal" || eqaEsMulti(equipo); }) : [];
}
function eqaNum(v){
  const s = String(v == null ? "" : v).trim().replace(",", ".");
  if(s === "") return "";
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
}
/** Un día como aaaa-mm-dd, venga así, con hora detrás o como dd/mm/aaaa (la hoja lo enseña de esa forma). "" si no es un día real. */
function eqaDia(v){
  const s = eqaTxt(v, 30);
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s), a;
  if(m) a = [m[1], m[2], m[3]];
  else { m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s); if(!m) return ""; a = [m[3], ("0" + m[2]).slice(-2), ("0" + m[1]).slice(-2)]; }
  const d = new Date(Date.UTC(+a[0], a[1] - 1, +a[2]));
  return d.getUTCMonth() === a[1] - 1 && d.getUTCDate() === +a[2] ? a.join("-") : "";
}
function eqaDias(desde, hasta){
  const a = eqaDia(desde), b = eqaDia(hasta);
  return a && b ? Math.round((Date.parse(b) - Date.parse(a)) / 86400000) : null;
}
function eqaSumar(dia, n){ return new Date(Date.parse(dia) + n * 86400000).toISOString().slice(0, 10); }
/** La semana (lunes a domingo) de un día: [lunes, domingo]. */
function eqaSemana(dia){
  const l = eqaSumar(dia, -((new Date(Date.parse(dia)).getUTCDay() + 6) % 7));
  return [l, eqaSumar(l, 6)];
}
function eqaDmy(d){ const x = eqaDia(d); return x ? x.split("-").reverse().join("/") : ""; }
/** «Persona A/ Persona B» → sus nombres. */
function eqaPersonas(txt){ return String(txt == null ? "" : txt).split(/[/;]/).map(function(x){ return eqaTxt(x, 80); }).filter(Boolean); }
function _eqaLista(txt){ return String(txt == null ? "" : txt).split("·").map(function(x){ return x.trim(); }).filter(Boolean); }
/** De la hoja (por el nombre de la columna) al suceso; null si no se sabe de qué equipo es o cuándo pasó. */
function eqaDesdeFila(o){
  const s = {};
  EQA_COLS.forEach(function(c){ s[c[0]] = eqaTxt(o && o[c[1]], 900); });
  s.fecha = eqaDia(s.fecha);
  s.devolver = eqaDia(s.devolver);
  s.orden = Number(s.orden) || 0;
  return s.fecha && s.eqId && s.id && EQA_REGISTROS.indexOf(s.registro) >= 0 ? s : null;
}
function eqaOrdenar(sucesos){
  return (sucesos || []).slice().sort(function(a, b){
    return a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : (a.orden || 0) - (b.orden || 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  });
}
/** Los sucesos de la hoja con los de este dispositivo encima: el mismo ID lo manda el de aquí (es una corrección sin enviar). */
function eqaUnir(hoja, propios){
  const m = {};
  (hoja || []).concat(propios || []).forEach(function(s){ if(s && s.id) m[s.id] = s; });
  return eqaOrdenar(Object.keys(m).map(function(k){ return m[k]; }));
}
function _eqaAcc(alcance){
  return alcance === "Adaptador" ? ["adaptador"] : alcance === "Cable" ? ["cable"] : alcance === "Adaptador y cable" ? ["adaptador","cable"] : ["equipo"];
}
function _eqaFalta(s){ return _eqaLista(s.atencion).concat(_eqaLista(s.mal), _eqaLista(s.noAplica)); }
/** Los trabajos de un suceso: pueden ser varios a la vez, «Lubricación · Pintura» (2026-12-27, usuario). */
function eqaTrabajos(s){ return _eqaLista(s && s.trabajo); }
/** ¿Esta revisión dio por hecha la calibración? */
function _eqaCalibro(s){
  if(s.registro === "Trabajo") return eqaTrabajos(s).indexOf("Calibración") >= 0;
  return s.registro === "Revisión" && eqaGrupo(s.equipo) === "oxi" && _eqaFalta(s).indexOf("Calibración hecha") < 0;
}
/** El inventario: los sucesos, aplicados en orden. Uno sin su Alta (se borró de la hoja) toma la foto del primero que haya. */
function eqaInventario(sucesos){
  const inv = {};
  eqaOrdenar(sucesos).forEach(function(s){
    let e = inv[s.eqId];
    const nace = !e;
    if(nace) e = inv[s.eqId] = { eqId:s.eqId, prestado:{}, desde:s.fecha, rev:null, calib:"", cambios:{} };
    const cambia = _eqaLista(s.cambia);
    EQA_CAMPOS.forEach(function(c){
      if(!(nace || s.registro === "Alta" || cambia.indexOf(c[1]) >= 0)) return;
      if(c[0] === "estado" && (e.estado !== s.estado || cambia.indexOf("Estado") >= 0)) e.desde = s.fecha;
      e[c[0]] = s[c[0]] || "";
    });
    if(s.registro === "Revisión") e.rev = s;
    if(s.registro === "Trabajo") eqaTrabajos(s).forEach(function(t){ e.cambios[t] = s.fecha; });
    if(_eqaCalibro(s)) e.calib = s.fecha;
    if(s.registro === "Préstamo") _eqaAcc(s.alcance).forEach(function(k){ e.prestado[k] = s; });
    if(s.registro === "Devolución") _eqaAcc(s.alcance).forEach(function(k){ delete e.prestado[k]; });
    if(s.registro === "Traslado") _eqaAcc(s.alcance).forEach(function(k){ delete e.prestado[k]; });
  });
  return Object.keys(inv).map(function(k){ return inv[k]; }).sort(function(a, b){
    return String(a.depto).localeCompare(String(b.depto), "es", { numeric:true }) || String(a.codigo).localeCompare(String(b.codigo), "es", { numeric:true }) || (a.eqId < b.eqId ? -1 : 1);
  });
}
/** Lo que hay que guardar en la tablet para saber el estado sin conexión: lo de `desde` acá y, de lo anterior, sólo lo que aún decide
    algo. El inventario sale IGUAL que con la hoja entera (lo exige su prueba). */
function eqaEsenciales(sucesos, desde){
  const ult = {}, orden = eqaOrdenar(sucesos), queda = {};
  orden.forEach(function(s){
    const pon = function(k){ ult[s.eqId + "|" + k] = s.id; };
    if(!ult[s.eqId + "|1"]) pon("1");
    if(s.registro === "Alta") pon("alta");
    _eqaLista(s.cambia).forEach(function(c){ pon("c" + c); });
    if(s.registro === "Revisión") pon("rev");
    if(s.registro === "Trabajo") eqaTrabajos(s).forEach(function(t){ pon("t" + t); });
    if(_eqaCalibro(s)) pon("cal");
    if(s.registro === "Préstamo" || s.registro === "Devolución" || s.registro === "Traslado") _eqaAcc(s.alcance).forEach(function(k){ pon("p" + k); });
  });
  Object.keys(ult).forEach(function(k){ queda[ult[k]] = true; });
  return orden.filter(function(s){ return s.fecha >= desde || queda[s.id]; });
}
/** Cómo va un equipo hoy: ¿cuenta en la semana?, días sin revisar, calibración, préstamos vencidos y si pide atención. */
function eqaSituacion(e, hoy){
  const cuenta = EQA_FUERA.indexOf(e.estado) < 0;
  const dias = e.rev ? eqaDias(e.rev.fecha, hoy) : null;
  const oxi = eqaGrupo(e.equipo) === "oxi", dCal = e.calib ? eqaDias(e.calib, hoy) : null;
  const vistos = {}, prest = [];
  Object.keys(e.prestado || {}).forEach(function(k){
    const s = e.prestado[k];
    if(vistos[s.id]) return;
    vistos[s.id] = true;
    prest.push({ s:s, vencido: !!(s.devolver && s.devolver < hoy) });
  });
  const acc = eqaGrupo(e.equipo) === "tab" ? [["Adaptador", e.adaptador],["Cable", e.cable]].filter(function(a){ return a[1] && a[1] !== "Bien"; }) : [];
  return { cuenta:cuenta, dias:dias, pendiente: cuenta && (dias === null || dias > EQA_DIAS), diasCal:dCal,
    calPendiente: cuenta && oxi && (dCal === null || dCal > EQA_DIAS), prestamos:prest, vencidos: prest.filter(function(p){ return p.vencido; }).length,
    accesorios:acc, diasEstado: eqaDias(e.desde, hoy), problema: e.estado === "Con observación" || e.estado === "Dañado" };
}
/** Los puntos que no se pueden mirar: el cable o el adaptador que no está con la tablet, y la carga si falta alguno. */
function eqaNoAplica(e){
  if(!e || eqaGrupo(e.equipo) !== "tab") return [];
  const sin = function(k){ return !!(e.prestado && e.prestado[k]) || e[k] === "Extraviado" || e[k] === "No tiene"; };
  const c = sin("cable"), a = sin("adaptador");
  return (c ? ["cable"] : []).concat(a ? ["adaptador"] : [], c || a ? ["carga"] : []);
}
/** La diferencia entre las dos lecturas, o null si falta alguna. */
function eqaDiferencia(d){
  const a = eqaNum(d && d.lecEquipo), b = eqaNum(d && d.lecOtro);
  return a === "" || b === "" || isNaN(a) || isNaN(b) ? null : Math.round(Math.abs(a - b) * 100) / 100;
}
/** El estado que propone la ficha según los puntos: Mal → Dañado, Atención → Con observación, todo bien → Estable. */
function eqaEstadoSugerido(puntos, res, noAplica){
  let m = "Estable";
  (puntos || []).forEach(function(p){
    if((noAplica || []).indexOf(p[0]) >= 0) return;
    const v = res && res[p[0]];
    if(v === "Mal") m = "Dañado"; else if(v === "Atención" && m !== "Dañado") m = "Con observación";
  });
  return m;
}
/** Lo que falta o está mal en un formulario, en palabras; [] si se puede guardar. `e` = el equipo del inventario (null en un Alta). */
function eqaValidar(d, e, hoy, inv){
  const err = [], f = d || {}, falta = function(k, q){ if(!eqaTxt(f[k])) err.push("falta " + q); };
  if(EQA_REGISTROS.indexOf(f.registro) < 0) return ["no se sabe qué se registra"];
  if(!eqaDia(f.fecha)) err.push("falta la fecha"); else if(f.fecha > hoy) err.push("la fecha es posterior a hoy");
  falta("quien", "quién lo registra");
  if(f.registro === "Revisión"){
    const na = eqaNoAplica(e), sin = [], nota = [];
    eqaPuntos(e.equipo).forEach(function(p){
      if(na.indexOf(p[0]) >= 0) return;
      const v = (f.res || {})[p[0]];
      if(["Bien","Atención","Mal"].indexOf(v) < 0) sin.push(p[1]);
      else if(v !== "Bien" && !eqaTxt((f.not || {})[p[0]])) nota.push(p[1]);
    });
    if(sin.length) err.push(sin.length === 1 ? "falta marcar «" + sin[0] + "»" : "faltan " + sin.length + " puntos por marcar");
    if(nota.length) err.push("falta la nota de " + nota.map(function(x){ return "«" + x + "»"; }).join(", "));
    ["lecEquipo","lecOtro"].forEach(function(k){ const n = eqaNum(f[k]); if(n !== "" && !(n >= 0 && n <= 30)) err.push("una lectura no es un oxígeno posible (0 a 30 mg/L)"); });
    if((eqaNum(f.lecEquipo) === "") !== (eqaNum(f.lecOtro) === "")) err.push("la comparación lleva las dos lecturas");
    if(eqaNum(f.lecEquipo) !== "" && !eqaTxt(f.compCon)) err.push("falta con qué equipo se comparó");
  }
  if(f.registro === "Trabajo"){ falta("trabajo", "qué se hizo"); if(eqaTrabajos(f).some(function(t){ return ["Otro","Reparación","Recambio de pieza"].indexOf(t) >= 0; })) falta("detalle", "el detalle"); }
  if(f.registro === "Traslado" || f.registro === "Préstamo"){
    if(EQA_ALCANCES.indexOf(f.alcance) < 0) err.push("falta qué se entrega");
    falta("destino", "el área de destino"); falta("destinoPersona", "la persona de destino");
  }
  if(f.registro === "Préstamo"){
    if(!eqaDia(f.devolver)) err.push("falta la fecha de devolución"); else if(eqaDia(f.fecha) && f.devolver < f.fecha) err.push("la devolución es anterior al préstamo");
    // El suyo propio (una corrección) no cuenta.
    if(_eqaAcc(f.alcance).some(function(k){ const p = e && e.prestado && e.prestado[k]; return p && p.id !== f.id; })) err.push("eso ya está prestado: registra antes la devolución");
  }
  if(f.registro === "Alta" || f.registro === "Edición"){
    falta("equipo", "el equipo"); falta("depto", "el departamento");
    if(EQA_ESTADOS.indexOf(f.estado) < 0) err.push("falta el estado");
    const c = eqaTxt(f.codigo).toLowerCase();
    if(c && (inv || []).some(function(x){ return x.eqId !== f.eqId && eqaTxt(x.codigo).toLowerCase() === c; })) err.push("ya hay otro equipo con ese código");
  }
  if(f.registro === "Edición"){ falta("detalle", "el motivo"); if(e && !eqaCambios(f, e).length) err.push("no has cambiado nada"); }
  if(["Revisión","Trabajo","Traslado","Préstamo","Devolución"].indexOf(f.registro) >= 0) falta("firmo", "el nombre del encargado");   // el nombre, sí; la firma dibujada es opcional (2026-12-27, usuario)
  if(["Traslado","Préstamo","Devolución"].indexOf(f.registro) >= 0) falta("recibe", "el nombre de quien recibe");
  eqaLetras(f, e).forEach(function(x){ if(x[1] > EQA_CELDA) err.push(x[0] + ": sobran " + (x[1] - EQA_CELDA) + " letras (en la hoja caben " + EQA_CELDA + "): acórtalo"); });
  return err;
}
/** 28-12 (punto 3; usuario: «Avisar en la ficha») · lo que ocuparán en la hoja las celdas que se arman juntando textos: [qué, letras]. */
function eqaLetras(f, e){
  if(f.registro === "Revisión") return [["las notas de los puntos", eqaSuceso(f, e).notas.length]];
  if(f.registro === "Edición") return [["el motivo con los cambios", eqaSuceso(f, e).detalle.length]];
  return [];
}
/** Qué campos del equipo cambian con lo tecleado, por su nombre. */
function eqaCambios(f, e){
  return EQA_CAMPOS.filter(function(c){ return f[c[0]] !== undefined && eqaTxt(f[c[0]]) !== eqaTxt(e[c[0]]); }).map(function(c){ return c[1]; });
}
/** El suceso que se guarda: la foto del equipo DESPUÉS y, en «Cambia», sólo lo que este suceso toca. */
function eqaSuceso(d, e){
  const f = d || {}, base = e || {}, s = {};
  EQA_COLS.forEach(function(c){ s[c[0]] = ""; });
  ["fecha","hora","registro","quien","firmo","recibe","eqId","id"].forEach(function(k){ s[k] = eqaTxt(f[k], 120); });
  s.orden = Number(f.orden) || 0;
  s.fotos = Number(f.fotos) || "";
  EQA_CAMPOS.forEach(function(c){ s[c[0]] = eqaTxt(base[c[0]], 160); });
  s.detalle = eqaTxt(f.detalle, 500);
  const pon = function(k, v){ s[k] = eqaTxt(v, 160); };
  if(f.registro === "Alta" || f.registro === "Edición"){
    EQA_CAMPOS.forEach(function(c){ if(f[c[0]] !== undefined) pon(c[0], f[c[0]]); });
    if(eqaGrupo(s.equipo) !== "tab"){ s.adaptador = ""; s.cable = ""; }
    if(f.registro === "Edición") s.detalle = eqaTxt(f.detalle + " (" + EQA_CAMPOS.filter(function(c){ return s[c[0]] !== eqaTxt(base[c[0]], 160); })
      .map(function(c){ return c[1] + ": " + (eqaTxt(base[c[0]]) || "—") + " → " + (s[c[0]] || "—"); }).join("; ") + ")", 4000);   // entero: eqaValidar no deja pasar de EQA_CELDA
  }
  if(f.registro === "Revisión"){
    const na = eqaNoAplica(e), at = [], ml = [], no = [], nt = [];
    let bien = 0;
    eqaPuntos(base.equipo).forEach(function(p){
      if(na.indexOf(p[0]) >= 0){ no.push(p[1]); return; }
      const v = (f.res || {})[p[0]];
      if(v === "Bien"){ bien++; return; }
      (v === "Mal" ? ml : at).push(p[1]);
      nt.push(p[1] + ": " + eqaTxt((f.not || {})[p[0]], 200).replace(/·/g, "-"));
    });
    s.bien = bien; s.atencion = at.join(" · "); s.mal = ml.join(" · "); s.noAplica = no.join(" · "); s.notas = nt.join(" · ");
    if(eqaDiferencia(f) !== null){ s.compCon = eqaTxt(f.compCon); s.lecEquipo = eqaNum(f.lecEquipo); s.lecOtro = eqaNum(f.lecOtro); }
  }
  if((f.registro === "Revisión" || f.registro === "Trabajo") && EQA_ESTADOS.indexOf(f.estado) >= 0) s.estado = f.estado;
  if(f.registro === "Trabajo"){
    const ts = eqaTrabajos(f);
    s.trabajo = ts.join(" · ");
    if(ts.indexOf("Cambio de cable") >= 0) s.cable = "Bien";
    if(ts.indexOf("Cambio de adaptador") >= 0) s.adaptador = "Bien";
  }
  if(["Traslado","Préstamo","Devolución"].indexOf(f.registro) >= 0) s.alcance = eqaTxt(f.alcance);
  if(f.registro === "Traslado" || f.registro === "Préstamo"){ s.destino = eqaTxt(f.destino); s.destinoPersona = eqaTxt(f.destinoPersona, 160); }
  if(f.registro === "Préstamo") s.devolver = eqaDia(f.devolver);
  if(f.registro === "Traslado"){
    if(f.alcance === "Equipo completo"){ s.depto = s.destino; s.encargado = s.destinoPersona; s.ubicacion = eqaTxt(f.ubicacion, 160); }
    else _eqaAcc(f.alcance).forEach(function(k){ s[k] = "No tiene"; });   // el cargador se fue con otro: este equipo se queda sin él
  }
  s.cambia = f.registro === "Alta" ? "" : EQA_CAMPOS.filter(function(c){ return s[c[0]] !== eqaTxt(base[c[0]], 160); }).map(function(c){ return c[1]; }).join(" · ");
  return s;
}
function eqaFila(s){ return EQA_COLS.map(function(c){ const v = s[c[0]]; return v == null ? "" : v; }); }
function buildEqaPayload(sucesos){ return { sheetName: EQA_SHEET, headers: EQA_HEADERS.slice(), rows: (sucesos || []).map(eqaFila) }; }
function eqaNombre(e){ return eqaTxt(e.equipo) + " " + (eqaTxt(e.codigo) || "(sin código)"); }
/** Un suceso en una frase, para el historial y los informes. */
function eqaFrase(s){
  if(s.registro === "Revisión"){
    const n = _eqaLista(s.atencion).length, m = _eqaLista(s.mal).length;
    return (n || m ? [m ? m + " en Mal" : "", n ? n + " en Atención" : ""].filter(Boolean).join(" y ") : "todo bien") + " · " + s.estado + (s.notas ? " · " + s.notas : "");
  }
  if(s.registro === "Trabajo") return eqaTrabajos(s).join(", ") + (s.detalle ? ": " + s.detalle : "");
  if(s.registro === "Traslado" || s.registro === "Préstamo") return s.alcance + " → " + s.destino + (s.destinoPersona ? " (" + s.destinoPersona + ")" : "")
    + (s.devolver ? ", hasta el " + eqaDmy(s.devolver) : "") + (s.detalle ? ". " + s.detalle : "");
  if(s.registro === "Devolución") return s.alcance + " de vuelta" + (s.detalle ? ". " + s.detalle : "");
  return s.detalle || (s.registro === "Alta" ? "Entra en la lista" : "");
}
/** El resumen de unos grupos: cuántos cuentan, al día, pendientes, con problemas, préstamos y los que están fuera. */
function eqaResumen(inv, hoy, grupos){
  const l = (inv || []).filter(function(e){ return !grupos || grupos.indexOf(eqaGrupo(e.equipo)) >= 0; }).map(function(e){ return { e:e, x:eqaSituacion(e, hoy) }; });
  const f = function(p){ return l.filter(p); };
  return { todos:l, cuentan:f(function(o){ return o.x.cuenta; }), pendientes:f(function(o){ return o.x.pendiente; }), problemas:f(function(o){ return o.x.problema; }),
    calibrar:f(function(o){ return o.x.calPendiente; }), prestados:f(function(o){ return o.x.cuenta && o.x.prestamos.length; }), accesorios:f(function(o){ return o.x.cuenta && o.x.accesorios.length; }),
    fuera:f(function(o){ return !o.x.cuenta && o.e.estado !== "De baja"; }) };
}
function eqaTextoWsp(inv, hoy, grupos){
  const t = ["🧰 *Equipos · " + eqaDmy(hoy) + "*"];
  (grupos || Object.keys(EQA_TIPOS)).forEach(function(g){
    const r = eqaResumen(inv, hoy, [g]);
    if(!r.todos.length) return;
    t.push("", EQA_TIPOS[g].ico + " *" + EQA_TIPOS[g].nom + "*: " + (r.cuentan.length - r.pendientes.length) + " de " + r.cuentan.length + " revisados en los últimos " + EQA_DIAS + " días");
    const bloque = function(tit, l, f){ if(l.length){ t.push(tit); l.forEach(function(o){ t.push("• " + f(o)); }); } };
    const q = function(o){ return (o.e.depto || "—") + " · " + (o.e.codigo || "sin código"); };
    bloque("🔴 Con problemas:", r.problemas, function(o){ return q(o) + ": " + o.e.estado + (o.e.rev && o.e.rev.notas ? " (" + o.e.rev.notas + ")" : ""); });
    bloque("⏳ Falta revisar:", r.pendientes, function(o){ return q(o) + (o.x.dias === null ? "" : " (hace " + o.x.dias + " días)"); });
    bloque("🧪 Falta calibrar:", r.calibrar, function(o){ return q(o); });
    bloque("🔌 Cargador:", r.accesorios, function(o){ return q(o) + ": " + o.x.accesorios.map(function(a){ return a[0].toLowerCase() + " " + a[1].toLowerCase(); }).join(", "); });
    bloque("🔀 Prestado:", r.prestados, function(o){ return q(o) + ": " + o.x.prestamos.map(function(p){ return p.s.alcance.toLowerCase() + " en " + p.s.destino + (p.s.devolver ? (p.vencido ? ", VENCIDO el " : ", hasta el ") + eqaDmy(p.s.devolver) : ""); }).join("; "); });
    bloque("🚫 Fuera de uso:", r.fuera, function(o){ return q(o) + ": " + o.e.estado + " desde el " + eqaDmy(o.e.desde); });
  });
  return t.join("\n");
}
/** Las dos hojas del Excel: el inventario de hoy y los sucesos del periodo. */
function eqaExcel(inv, sucesos, hoy, desde, hasta){
  const a = [["Tipo","Equipo","Marca","Código","Departamento","Ubicación","Encargado","Estado","Desde","Última revisión","Días sin revisar","Última calibración","Adaptador","Cable","Prestado","Lo último anotado","Equipo ID"]];
  (inv || []).forEach(function(e){
    const x = eqaSituacion(e, hoy), g = EQA_TIPOS[eqaGrupo(e.equipo)];
    a.push([g ? g.nom : "", e.equipo, e.marca, e.codigo, e.depto, e.ubicacion, e.encargado, e.estado, eqaDmy(e.desde), e.rev ? eqaDmy(e.rev.fecha) : "", x.dias === null ? "" : x.dias, eqaDmy(e.calib),
      e.adaptador, e.cable, x.prestamos.map(function(p){ return p.s.alcance + " → " + p.s.destino + (p.vencido ? " (VENCIDO)" : ""); }).join("; "), e.rev ? eqaFrase(e.rev) : "", e.eqId]);
  });
  const b = [EQA_HEADERS.slice()].concat(eqaOrdenar(sucesos).filter(function(s){ return s.fecha >= desde && s.fecha <= hasta; }).map(function(s){
    const f = eqaFila(s); f[0] = eqaDmy(s.fecha); f[24] = eqaDmy(s.devolver); return f;
  }));
  return { Inventario:a, Historial:b };
}
// ── fin del modelo de Equipos del As. Técnico ──
export {
  EQA_SHEET, EQA_COLS, EQA_HEADERS, EQA_REGISTROS, EQA_ESTADOS, EQA_FUERA, EQA_ACC, EQA_ALCANCES, EQA_DIAS, EQA_DIF_MAX, EQA_CAMPOS,
  EQA_TIPOS, EQA_AYUDA, eqaTxt, eqaGrupo, eqaEsMulti, eqaPuntos, eqaNum, eqaDia, eqaDias, eqaSumar, eqaSemana, eqaDmy, eqaPersonas,
  eqaDesdeFila, eqaOrdenar, eqaUnir, eqaInventario, eqaEsenciales, eqaSituacion, eqaNoAplica, eqaDiferencia, eqaEstadoSugerido,
  eqaValidar, eqaCambios, eqaSuceso, eqaFila, buildEqaPayload, eqaNombre, eqaFrase, eqaResumen, eqaTextoWsp, eqaExcel,
};
