/* Gemelo ES del modelo de Insumos de Algas de public/registros/engine.js (2026-12-04). El bloque entre las marcas es
   IDÉNTICO al del monolito: algas-insumos.paridad.test.js lo compara letra por letra. */
// ── modelo de Insumos de Algas (2026-12-04, usuario: desde «ALGAS Químicos.xlsx», hoja «Algas (2)») ──
// ⚠ Este bloque es IDÉNTICO, letra por letra, en src/views/registros/lib/algas-insumos.model.js (lo exige su prueba de
//   paridad): se cambia en los dos sitios a la vez. No usa nada del monolito.
// Es la CALCULADORA del libro: de los días de entrega (fundas, masivos, toneladas) y las dosis saca los químicos previstos
// de la corrida en cuatro bloques —Cepas, Fundas, Masivos y PBR—, y al lado el «Real» que anota el técnico.
// Decisiones del usuario (04-12) frente al Excel, que tenía estos cálculos de otra manera:
//  · Cepas: frascos × su volumen de llenado (las celdas C42 y D42 del Excel no los usaban: 241 L en vez de ~172).
//  · PBR: dos toneladas con nombre: las del PBR (nutrientes) y las que se desinfectan (cloro, thiosulfato, vit. C, Trilon B).
//    El cuadro «Insumos PBR» (Sodpol, ácido muriático, cloro, thiosulfato) es otro uso y se SUMA.
//  · Días de entrega variables (5 por defecto): el cloro y el thiosulfato de las fundas van por día real, no «× 5».
//  · Metasilicato sólo sobre la parte Tw (la Tetraselmis no lleva silicato): fundas de Tt fuera, masivos en proporción.
//  · Matrices = fundas de producción ÷ 7 redondeado HACIA ARRIBA, sumadas «veces de matrices» (2 por defecto) cada día.
//  · Cianocobalamina = Vitamina B12; Cloruro férrico y Sulfato de hierro son productos distintos; thiosulfato en gramos.
const ALG_INS_SHEET = "Insumos Algas";
// Una fila por dato: los días («Día»), las dosis («Dosis») y lo calculado («Resultado», por bloque y «Total», con el Real).
// Así la corrida se reabre entera desde la hoja (el GAS corta cada celda a 500 caracteres: no cabe en una).
const ALG_INS_HEADERS = ["Corrida","Módulos","Técnico","Fecha","Tipo","Bloque","Concepto","Unidad","Valor","Real","ID"];
const ALG_INS_BLOQUES = ["Cepas","Fundas","Masivos","PBR"];
const ALG_INS_PRODUCTOS = [
  { k:"nitrato", p:"Nitrato", u:"g" }, { k:"fosfato", p:"Fosfato", u:"g" }, { k:"metasilicato", p:"Metasilicato", u:"g" },
  { k:"edta", p:"EDTA", u:"g" }, { k:"cloruroFe", p:"Cloruro férrico", u:"g" }, { k:"sulfatoFe", p:"Sulfato de hierro", u:"g" },
  { k:"metales", p:"Metales", u:"g" }, { k:"biotina", p:"Biotina", u:"g" }, { k:"b12", p:"Vitamina B12", u:"g" },
  { k:"tiamina", p:"Tiamina", u:"g" }, { k:"cloro", p:"Cloro", u:"mL" }, { k:"thio", p:"Thiosulfato", u:"g" },
  { k:"vitc", p:"Vitamina C", u:"g" }, { k:"trilon", p:"Trilon B", u:"g" }, { k:"aguaDest", p:"Agua destilada", u:"mL" },
  { k:"sodpol", p:"Sodpol", u:"L" }, { k:"muriatico", p:"Ácido muriático", u:"L" }
];
// Lo que se teclea por día de entrega. «veces» vale 2 si se deja vacía.
const ALG_INS_DIA = [
  { k:"prod", c:"Fundas de producción" }, { k:"veces", c:"Veces de matrices" }, { k:"fundasTt", c:"Fundas de Tt (sin silicato)" },
  { k:"tw", c:"Masivos Tw" }, { k:"tt", c:"Masivos Tt" }, { k:"tn", c:"Toneladas de masivos" }
];
const ALG_INS_VECES_DEF = 2;
const ALG_INS_DIAS_DEF = 5;
// Las duplas de técnicos de Lab. Algas (2026-12-07, usuario: «un listado con los nombres de las duplas», «Solo la lista»):
// el campo Técnico se elige de aquí y guardar exige una de ellas. Una dupla nueva se añade AQUÍ (y en index (8)).
const ALG_INS_TECNICOS = [
  "Juan Murillo - Andy Carló",
  "Nixon Asensio - Eduardo Del Pezo",
  "Daniel Panchana - Michael Roca",
  "Victor Bacilio - William del Pezo",
  "John Muñoz - Nelson de la Cruz",
  "Rudy Orrala - José Rodriguez",
];
function algInsTecnicoValido(v){ return ALG_INS_TECNICOS.indexOf(algInsTxt(v, 60)) !== -1; }
// Los nutrientes de cada solución (Cepas lleva una sola solución madre; Fundas, cuatro).
const ALG_INS_CEPAS = ["nitrato","fosfato","metasilicato","edta","cloruroFe","metales","biotina","b12","tiamina"];
const ALG_INS_SOLES = [["nitrato","fosfato"],["metasilicato"],["sulfatoFe","metales"],["biotina","b12","tiamina"]];
const ALG_INS_MAS_TN = ["cloro","thio","vitc","trilon","nitrato","fosfato","metasilicato"];
// Las dosis, con los valores del Excel (d). b = bloque de la hoja; c = concepto, ÚNICO dentro de su bloque (es la llave al reabrir).
const ALG_INS_PARAMS = [
  { k:"cep.agua", b:"Cepas", c:"Agua de la solución madre", u:"mL", d:400 },
  { k:"cep.dosis", b:"Cepas", c:"Solución madre por litro de cultivo", u:"mL/L", d:1 },
  { k:"cep.porUno", b:"Cepas", c:"Frascos de 2 L por cada frasco de 1 L", u:"", d:3 },
  { k:"cep.cientoPorUno", b:"Cepas", c:"Frascos de 150 mL por cada frasco de 1 L", u:"", d:1 },
  { k:"cep.tubosPorCiento", b:"Cepas", c:"Tubos por cada frasco de 150 mL", u:"", d:3 },
  { k:"cep.vol2", b:"Cepas", c:"Llenado del frasco de 2 L", u:"L", d:1.6 },
  { k:"cep.vol1", b:"Cepas", c:"Llenado del frasco de 1 L", u:"L", d:0.75 },
  { k:"cep.vol150", b:"Cepas", c:"Llenado del frasco de 150 mL", u:"L", d:0.15 },
  { k:"cep.volTubo", b:"Cepas", c:"Llenado del tubo", u:"L", d:0.01 },
  { k:"cep.g.nitrato", b:"Cepas", c:"Nitrato en la solución madre", u:"g", d:60 },
  { k:"cep.g.fosfato", b:"Cepas", c:"Fosfato en la solución madre", u:"g", d:2 },
  { k:"cep.g.metasilicato", b:"Cepas", c:"Metasilicato en la solución madre", u:"g", d:12 },
  { k:"cep.g.edta", b:"Cepas", c:"EDTA en la solución madre", u:"g", d:3 },
  { k:"cep.g.cloruroFe", b:"Cepas", c:"Cloruro férrico en la solución madre", u:"g", d:3 },
  { k:"cep.g.metales", b:"Cepas", c:"Metales en la solución madre", u:"g", d:0.4 },
  { k:"cep.g.biotina", b:"Cepas", c:"Biotina en la solución madre", u:"g", d:0.04 },
  { k:"cep.g.b12", b:"Cepas", c:"Vitamina B12 en la solución madre", u:"g", d:0.04 },
  { k:"cep.g.tiamina", b:"Cepas", c:"Tiamina en la solución madre", u:"g", d:0.8 },
  { k:"fun.porMatriz", b:"Fundas", c:"Fundas de producción por matriz", u:"", d:7 },
  { k:"fun.agua", b:"Fundas", c:"Agua de cada solución madre", u:"mL", d:1000 },
  { k:"fun.ml1", b:"Fundas", c:"Sol. 1 (nitrato y fosfato) por funda", u:"mL", d:12 },
  { k:"fun.ml2", b:"Fundas", c:"Sol. 2 (metasilicato) por funda", u:"mL", d:6 },
  { k:"fun.ml3", b:"Fundas", c:"Sol. 3 (hierro y metales) por funda", u:"mL", d:10 },
  { k:"fun.ml4", b:"Fundas", c:"Sol. 4 (vitaminas) por funda", u:"mL", d:3.5 },
  { k:"fun.extra", b:"Fundas", c:"Volumen adicional por solución y día", u:"mL", d:200 },
  { k:"fun.g.nitrato", b:"Fundas", c:"Nitrato en la solución madre", u:"g", d:440 },
  { k:"fun.g.fosfato", b:"Fundas", c:"Fosfato en la solución madre", u:"g", d:15 },
  { k:"fun.g.metasilicato", b:"Fundas", c:"Metasilicato en la solución madre", u:"g", d:120 },
  { k:"fun.g.sulfatoFe", b:"Fundas", c:"Sulfato de hierro en la solución madre", u:"g", d:20 },
  { k:"fun.g.metales", b:"Fundas", c:"Metales en la solución madre", u:"g", d:2 },
  { k:"fun.g.biotina", b:"Fundas", c:"Biotina en la solución madre", u:"g", d:0.1 },
  { k:"fun.g.b12", b:"Fundas", c:"Vitamina B12 en la solución madre", u:"g", d:0.1 },
  { k:"fun.g.tiamina", b:"Fundas", c:"Tiamina en la solución madre", u:"g", d:1 },
  { k:"fun.cloroDia", b:"Fundas", c:"Cloro por día de entrega", u:"mL", d:750 },
  { k:"fun.thioDia", b:"Fundas", c:"Thiosulfato por día de entrega", u:"g", d:100 },
  { k:"mas.cloro", b:"Masivos", c:"Cloro por tonelada", u:"mL/Tn", d:70 },
  { k:"mas.thio", b:"Masivos", c:"Thiosulfato por tonelada", u:"g/Tn", d:9 },
  { k:"mas.vitc", b:"Masivos", c:"Vitamina C por tonelada", u:"g/Tn", d:3 },
  { k:"mas.trilon", b:"Masivos", c:"Trilon B por tonelada", u:"g/Tn", d:15 },
  { k:"mas.nitrato", b:"Masivos", c:"Nitrato por tonelada", u:"g/Tn", d:70 },
  { k:"mas.fosfato", b:"Masivos", c:"Fosfato por tonelada", u:"g/Tn", d:10 },
  { k:"mas.metasilicato", b:"Masivos", c:"Metasilicato por tonelada", u:"g/Tn", d:30 },
  { k:"pbr.tn", b:"PBR", c:"Toneladas de PBR", u:"Tn", d:12.5 },
  { k:"pbr.tnDes", b:"PBR", c:"Toneladas de PBR que se desinfectan", u:"Tn", d:3 },
  { k:"pbr.sodpol", b:"PBR", c:"Sodpol por corrida", u:"L", d:3 },
  { k:"pbr.muriatico", b:"PBR", c:"Ácido muriático por corrida", u:"L", d:4 },
  { k:"pbr.cloro", b:"PBR", c:"Cloro por corrida", u:"mL", d:500 },
  { k:"pbr.thio", b:"PBR", c:"Thiosulfato por corrida", u:"g", d:50 }
];

/** Un número tecleado: null si está vacío, NaN si no es un número ≥ 0 («1,5» y «1.5» valen). */
function algInsNum(v){
  if(v === null || v === undefined) return null;
  if(typeof v === "number") return (isFinite(v) && v >= 0) ? v : NaN;
  let s = String(v).replace(/\s/g, "");
  if(s === "") return null;
  if(s.split(",").length === 2 && s.indexOf(".") === -1) s = s.replace(",", ".");
  if(!/^([0-9]+([.][0-9]*)?|[.][0-9]+)$/.test(s)) return NaN;
  return Number(s);
}
function algInsTxt(v, max){ return String(v == null ? "" : v).split("").map(function(ch){ return ch.charCodeAt(0) < 32 ? " " : ch; }).join("").trim().slice(0, max || 60); }
function algInsR3(x){ return Math.round(x * 1000) / 1000; }
function algInsFechaValida(f){
  if(!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(String(f || ""))) return false;
  const d = new Date(f + "T12:00:00");
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === f;
}
/** La fecha de la hoja como yyyy-mm-dd (llega como ISO, como dd/mm/yyyy o como Date). */
function algInsFechaIso(v){
  if(v instanceof Date) return isNaN(v.getTime()) ? "" : v.getFullYear() + "-" + ("0" + (v.getMonth() + 1)).slice(-2) + "-" + ("0" + v.getDate()).slice(-2);
  const s = String(v == null ? "" : v).trim();
  const dmy = s.match(/^([0-9]{1,2})[/]([0-9]{1,2})[/]([0-9]{4})/);
  if(dmy) return dmy[3] + "-" + ("0" + dmy[2]).slice(-2) + "-" + ("0" + dmy[1]).slice(-2);
  return s.slice(0, 10);
}
function algInsFechaDmy(iso){ const s = String(iso || ""); return /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(s) ? s.split("-").reverse().join("/") : s; }
function algInsSlug(s){ return String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""); }
/** Los módulos marcados como texto: «CIO, 4, 5». */
function algInsModulosTxt(mods){
  const l = (Array.isArray(mods) ? mods : []).map(function(x){ return String(x).trim().toUpperCase(); }).filter(function(x){ return x !== ""; });
  const u = l.filter(function(x, i){ return l.indexOf(x) === i; });
  u.sort(function(a, b){ const na = a === "CIO" ? -1 : Number(a), nb = b === "CIO" ? -1 : Number(b); return (isNaN(na) || isNaN(nb)) ? (a < b ? -1 : 1) : na - nb; });
  return u.join(", ");
}
function algInsModulosDe(txt){ return algInsTxt(txt, 80).split(/[,;\s]+/).map(function(x){ return x.trim().toUpperCase(); }).filter(function(x){ return x !== ""; }); }
function algInsParamDef(k){ for(let i = 0; i < ALG_INS_PARAMS.length; i++) if(ALG_INS_PARAMS[i].k === k) return ALG_INS_PARAMS[i].d; return 0; }
/** El valor de una dosis en el modelo; vacía o mal escrita, la del Excel (la validación no deja guardar así). */
function algInsParam(model, k){ const v = algInsNum(((model || {}).params || {})[k]); return (v === null || !isFinite(v)) ? algInsParamDef(k) : v; }
function algInsParamsDef(){ const o = {}; ALG_INS_PARAMS.forEach(function(p){ o[p.k] = String(p.d); }); return o; }
function algInsNuevo(fecha){
  const dias = [];
  for(let i = 0; i < ALG_INS_DIAS_DEF; i++) dias.push({ veces: String(ALG_INS_VECES_DEF) });
  return { corrida:"", modulos:[], tecnico:"", fecha: fecha || "", dias: dias, params: algInsParamsDef(), real: {} };
}
/** Un día sin nada tecleado (la casilla de «veces» no cuenta: trae su 2). */
function algInsDiaVacio(d){ return ALG_INS_DIA.every(function(f){ return f.k === "veces" || algInsNum((d || {})[f.k]) === null; }); }
function algInsDiasUsados(model){ return ((model || {}).dias || []).filter(function(d){ return !algInsDiaVacio(d); }); }
/** Lo de UN día: matrices, fundas, parte Tw y los mL de las cuatro soluciones. */
function algInsDiaCalc(d, model){
  const n0 = function(v){ const x = algInsNum(v); return (x === null || !isFinite(x)) ? 0 : x; };
  const P = function(k){ return algInsParam(model, k); };
  const prod = n0(d.prod), vx = algInsNum(d.veces), veces = vx === null ? ALG_INS_VECES_DEF : (isFinite(vx) ? vx : 0);
  const porM = P("fun.porMatriz");
  const matrices = (prod > 0 && porM > 0) ? Math.ceil(prod / porM - 1e-9) : 0;
  const fundas = prod + veces * matrices;
  const fundasTt = n0(d.fundasTt);
  const conSil = Math.max(0, fundas - fundasTt);
  const tw = n0(d.tw), tt = n0(d.tt), tn = n0(d.tn);
  const partTw = (tw + tt) > 0 ? tw / (tw + tt) : 1;
  const ex = P("fun.extra");
  const sol = [
    fundas > 0 ? fundas * P("fun.ml1") + ex : 0,
    conSil > 0 ? conSil * P("fun.ml2") + ex : 0,
    fundas > 0 ? fundas * P("fun.ml3") + ex : 0,
    fundas > 0 ? fundas * P("fun.ml4") + ex : 0
  ];
  return { prod: prod, veces: veces, matrices: matrices, fundas: fundas, fundasTt: fundasTt, tw: tw, tt: tt, tn: tn, partTw: partTw, sol: sol };
}
/** Toda la corrida: los días, los frascos de Cepas, los cuatro bloques, el total, el Real y la diferencia por producto. */
function algInsCalcular(model){
  const m = model || {};
  const P = function(k){ return algInsParam(m, k); };
  const blo = {};
  ALG_INS_BLOQUES.forEach(function(b){ blo[b] = {}; ALG_INS_PRODUCTOS.forEach(function(p){ blo[b][p.k] = 0; }); });
  const dias = algInsDiasUsados(m).map(function(d){ return algInsDiaCalc(d, m); });
  // Cepas: un frasco de 2 L por matriz; de ahí los de 1 L, los de 150 mL y los tubos; cada uno con su llenado.
  let n2 = 0; dias.forEach(function(d){ n2 += d.matrices; });
  const porUno = P("cep.porUno");
  const n1 = (n2 > 0 && porUno > 0) ? Math.ceil(n2 / porUno - 1e-9) : 0;
  const n150 = Math.ceil(n1 * P("cep.cientoPorUno") - 1e-9);
  const tubos = Math.ceil(n150 * P("cep.tubosPorCiento") - 1e-9);
  const litros = n2 * P("cep.vol2") + n1 * P("cep.vol1") + n150 * P("cep.vol150") + tubos * P("cep.volTubo");
  const solMadre = litros * P("cep.dosis");
  const aguaC = P("cep.agua");
  ALG_INS_CEPAS.forEach(function(k){ blo.Cepas[k] = aguaC > 0 ? P("cep.g." + k) * solMadre / aguaC : 0; });
  // Fundas: cada solución, sus mL del período × gramos por mL de su solución madre.
  const sol = [0, 0, 0, 0];
  dias.forEach(function(d){ d.sol.forEach(function(v, i){ sol[i] += v; }); });
  const aguaF = P("fun.agua");
  ALG_INS_SOLES.forEach(function(ks, i){ ks.forEach(function(k){ blo.Fundas[k] = aguaF > 0 ? sol[i] * P("fun.g." + k) / aguaF : 0; }); });
  blo.Fundas.cloro = P("fun.cloroDia") * dias.length;
  blo.Fundas.thio = P("fun.thioDia") * dias.length;
  blo.Fundas.aguaDest = sol[0] + sol[1] + sol[2] + sol[3];
  // Masivos: dosis por tonelada del día; el metasilicato sólo en la parte Tw.
  let tnMas = 0, fundas = 0;
  dias.forEach(function(d){
    tnMas += d.tn; fundas += d.fundas;
    ALG_INS_MAS_TN.forEach(function(k){ blo.Masivos[k] += P("mas." + k) * d.tn * (k === "metasilicato" ? d.partTw : 1); });
  });
  // PBR: nutrientes por sus toneladas; desinfección por las que se desinfectan; y el cuadro fijo de la corrida.
  const tnP = P("pbr.tn"), tnD = P("pbr.tnDes");
  ["nitrato","fosfato","metasilicato"].forEach(function(k){ blo.PBR[k] = P("mas." + k) * tnP; });
  ["cloro","thio","vitc","trilon"].forEach(function(k){ blo.PBR[k] = P("mas." + k) * tnD; });
  blo.PBR.cloro += P("pbr.cloro");
  blo.PBR.thio += P("pbr.thio");
  blo.PBR.sodpol = P("pbr.sodpol");
  blo.PBR.muriatico = P("pbr.muriatico");
  const total = {}, real = {}, dif = {};
  ALG_INS_PRODUCTOS.forEach(function(p){
    total[p.k] = blo.Cepas[p.k] + blo.Fundas[p.k] + blo.Masivos[p.k] + blo.PBR[p.k];
    const r = algInsNum((m.real || {})[p.k]);
    real[p.k] = (r === null || !isFinite(r)) ? null : r;
    dif[p.k] = real[p.k] === null ? null : real[p.k] - total[p.k];
  });
  return { dias: dias, cepas: { n2: n2, n1: n1, n150: n150, tubos: tubos, litros: litros, solMadre: solMadre }, sol: sol,
    fundas: fundas, tnMasivos: tnMas, bloques: blo, total: total, real: real, dif: dif };
}
/** Las filas de la hoja: los días tecleados, las dosis y lo calculado (por bloque, y el Total con su Real). */
function algInsBuildRows(model){
  const m = model || {};
  const c = algInsTxt(m.corrida, 20);
  const cab = [c, algInsModulosTxt(m.modulos), algInsTxt(m.tecnico, 60), m.fecha || ""];
  const fila = function(tipo, bloque, concepto, unidad, valor, real){
    return cab.concat([tipo, bloque, concepto, unidad, valor, real === undefined || real === null ? "" : real,
      c + "-" + algInsSlug(tipo) + "-" + algInsSlug(bloque) + "-" + algInsSlug(concepto)]);
  };
  const rows = [];
  algInsDiasUsados(m).forEach(function(d, i){
    ALG_INS_DIA.forEach(function(f){
      let v = algInsNum(d[f.k]);
      if(f.k === "veces" && v === null) v = ALG_INS_VECES_DEF;
      if(v !== null && isFinite(v)) rows.push(fila("Día", "Día " + (i + 1), f.c, "", v));
    });
  });
  ALG_INS_PARAMS.forEach(function(p){ rows.push(fila("Dosis", p.b, p.c, p.u, algInsParam(m, p.k))); });
  const R = algInsCalcular(m);
  ALG_INS_BLOQUES.forEach(function(b){
    ALG_INS_PRODUCTOS.forEach(function(p){ const v = R.bloques[b][p.k]; if(v > 0) rows.push(fila("Resultado", b, p.p, p.u, algInsR3(v))); });
  });
  ALG_INS_PRODUCTOS.forEach(function(p){
    const v = R.total[p.k], r = R.real[p.k];
    if(v > 0 || r !== null) rows.push(fila("Resultado", "Total", p.p, p.u, algInsR3(v), r));
  });
  return rows;
}
function buildAlgInsPayload(model){ return { sheetName: ALG_INS_SHEET, headers: ALG_INS_HEADERS.slice(), rows: algInsBuildRows(model) }; }
function algInsValidar(model){
  const m = model || {};
  const errores = [], avisos = [];
  if(algInsTxt(m.corrida, 20) === "") errores.push("Falta el número de corrida.");
  if(algInsTxt(m.tecnico, 60) === "") errores.push("Falta el técnico: elige la dupla.");
  else if(!algInsTecnicoValido(m.tecnico)) errores.push("«" + algInsTxt(m.tecnico, 60) + "» no es una de las duplas de la lista: elige una.");
  if(algInsModulosTxt(m.modulos) === "") errores.push("Marca al menos un módulo.");
  if(!algInsFechaValida(m.fecha)) errores.push("Falta la fecha, o no es válida.");
  const dias = Array.isArray(m.dias) ? m.dias : [];
  if(!algInsDiasUsados(m).length) errores.push("Escribe al menos un día de entrega.");
  dias.forEach(function(d, i){
    const n = "Día " + (i + 1);
    if(algInsDiaVacio(d)){ if(i < dias.length - 1 && algInsDiasUsados({ dias: dias.slice(i + 1) }).length) avisos.push(n + " está vacío: no se guarda, y los días de después se renumeran."); return; }
    let mal = false;
    ALG_INS_DIA.forEach(function(f){ const v = algInsNum(d[f.k]); if(v !== null && !isFinite(v)){ mal = true; errores.push(n + ": «" + f.c + "» no es un número válido."); } });
    if(mal) return;
    const x = algInsDiaCalc(d, m);
    if(x.fundasTt > x.fundas) errores.push(n + ": hay más fundas de Tt (" + x.fundasTt + ") que fundas en total (" + x.fundas + ").");
    if((x.tw > 0 || x.tt > 0) && !(x.tn > 0)) avisos.push(n + ": tiene masivos pero no toneladas; sus químicos de masivos salen en 0.");
    if(x.tn > 0 && x.tw === 0 && x.tt === 0) avisos.push(n + ": tiene toneladas pero no dice cuántos masivos son Tw o Tt; el metasilicato se calcula sobre todas.");
  });
  ALG_INS_PARAMS.forEach(function(p){
    const v = algInsNum((m.params || {})[p.k]);
    if(v === null) errores.push("Dosis vacía: " + p.b + " · " + p.c + ".");
    else if(!isFinite(v)) errores.push("Dosis no válida: " + p.b + " · " + p.c + ".");
  });
  ALG_INS_PRODUCTOS.forEach(function(p){
    const v = algInsNum((m.real || {})[p.k]);
    if(v !== null && !isFinite(v)) errores.push("El Real de «" + p.p + "» no es un número válido.");
  });
  return { errores: errores, avisos: avisos };
}
/** Una corrida desde las filas de la hoja (objetos por cabecera); null si no está. */
function algInsDesdeHoja(filas, corrida){
  const c = algInsTxt(corrida, 20);
  if(!c) return null;
  const mias = (filas || []).filter(function(r){ return r && String(r.Corrida == null ? "" : r.Corrida).trim() === c; });
  if(!mias.length) return null;
  const m = algInsNuevo("");
  const f0 = mias[0];
  m.corrida = c; m.modulos = algInsModulosDe(f0["Módulos"]); m.tecnico = algInsTxt(f0["Técnico"], 60); m.fecha = algInsFechaIso(f0.Fecha);
  m.dias = [];
  const vtxt = function(v){ const x = algInsNum(v); return (x === null || !isFinite(x)) ? "" : String(x); };
  mias.forEach(function(r){
    const tipo = String(r.Tipo == null ? "" : r.Tipo).trim(), b = String(r.Bloque == null ? "" : r.Bloque).trim(), con = String(r.Concepto == null ? "" : r.Concepto).trim();
    if(tipo === "Día"){
      const n = parseInt(b.replace(/^D[ií]a\s*/, ""), 10);
      const f = ALG_INS_DIA.filter(function(x){ return x.c === con; })[0];
      if(f && n >= 1 && n <= 60){ while(m.dias.length < n) m.dias.push({ veces: "" }); m.dias[n - 1][f.k] = vtxt(r.Valor); }
    } else if(tipo === "Dosis"){
      const p = ALG_INS_PARAMS.filter(function(x){ return x.b === b && x.c === con; })[0];
      if(p && vtxt(r.Valor) !== "") m.params[p.k] = vtxt(r.Valor);
    } else if(tipo === "Resultado" && b === "Total"){
      const p = ALG_INS_PRODUCTOS.filter(function(x){ return x.p === con; })[0];
      if(p && vtxt(r.Real) !== "") m.real[p.k] = vtxt(r.Real);
    }
  });
  if(!m.dias.length) m.dias.push({ veces: String(ALG_INS_VECES_DEF) });
  return m;
}
/** Las corridas guardadas en la hoja con lo calculado por bloque, el total y el Real, de la más alta a la más baja. */
function algInsResumenHoja(filas){
  const por = {}, orden = [];
  (filas || []).forEach(function(r){
    if(!r) return;
    const c = String(r.Corrida == null ? "" : r.Corrida).trim();
    if(!c || String(r.Tipo == null ? "" : r.Tipo).trim() !== "Resultado") return;
    if(!por[c]){
      por[c] = { corrida: c, modulos: algInsModulosTxt(algInsModulosDe(r["Módulos"])), tecnico: algInsTxt(r["Técnico"], 60), fecha: algInsFechaIso(r.Fecha), bloques: {}, total: {}, real: {} };
      ALG_INS_BLOQUES.forEach(function(b){ por[c].bloques[b] = {}; });
      orden.push(c);
    }
    const p = ALG_INS_PRODUCTOS.filter(function(x){ return x.p === String(r.Concepto == null ? "" : r.Concepto).trim(); })[0];
    if(!p) return;
    const b = String(r.Bloque == null ? "" : r.Bloque).trim(), v = algInsNum(r.Valor);
    if(v === null || !isFinite(v)) return;
    if(b === "Total"){ por[c].total[p.k] = v; const rv = algInsNum(r.Real); if(rv !== null && isFinite(rv)) por[c].real[p.k] = rv; }
    else if(por[c].bloques[b]) por[c].bloques[b][p.k] = v;
  });
  return orden.map(function(c){ return por[c]; }).sort(function(a, b){
    const na = Number(a.corrida), nb = Number(b.corrida);
    if(isFinite(na) && isFinite(nb) && na !== nb) return nb - na;
    return a.corrida < b.corrida ? 1 : a.corrida > b.corrida ? -1 : 0;
  });
}
/** ¿La corrida entra en el rango «desde–hasta»? Vacíos = sin límite; numéricos si los dos lo son. */
function algInsEnRango(c, desde, hasta){
  const cmp = function(a, b){ const na = Number(a), nb = Number(b); return (String(a).trim() !== "" && String(b).trim() !== "" && isFinite(na) && isFinite(nb)) ? na - nb : (String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0); };
  if(String(desde || "").trim() !== "" && cmp(c, String(desde).trim()) < 0) return false;
  if(String(hasta || "").trim() !== "" && cmp(c, String(hasta).trim()) > 0) return false;
  return true;
}
const ALG_INS_EXCEL_VARIAS_CAB = ["Corrida","Módulos","Técnico","Fecha","Producto","Unidad","Cepas","Fundas","Masivos","PBR","Calculado","Real","Diferencia"];
/** El Excel de varias corridas: una fila por corrida y producto, sólo los productos con algo calculado o con Real. */
function algInsExcelVarias(resumen, desde, hasta){
  const out = [];
  (resumen || []).filter(function(r){ return algInsEnRango(r.corrida, desde, hasta); }).forEach(function(r){
    ALG_INS_PRODUCTOS.forEach(function(p){
      const t = r.total[p.k], re = r.real[p.k];
      if(!(t > 0) && re === undefined) return;
      const b = function(x){ const v = r.bloques[x][p.k]; return v === undefined ? "" : v; };
      out.push([r.corrida, r.modulos, r.tecnico, algInsFechaDmy(r.fecha), p.p, p.u, b("Cepas"), b("Fundas"), b("Masivos"), b("PBR"),
        t === undefined ? "" : t, re === undefined ? "" : re, re === undefined ? "" : algInsR3(re - (t || 0))]);
    });
  });
  return out;
}
/** El Excel de la corrida en pantalla: Resumen y una hoja por bloque, cada una con sus dosis al final. */
function algInsExcelCorrida(model){
  const m = model || {};
  const R = algInsCalcular(m);
  const r3 = algInsR3;
  const dosis = function(b){ return [[], ["Dosis", "Valor", "Unidad"]].concat(ALG_INS_PARAMS.filter(function(p){ return p.b === b; }).map(function(p){ return [p.c, algInsParam(m, p.k), p.u]; })); };
  const usados = function(b){ return ALG_INS_PRODUCTOS.filter(function(p){ return R.bloques[b][p.k] > 0; }).map(function(p){ return [p.p, p.u, r3(R.bloques[b][p.k])]; }); };
  const resumen = [["Corrida", algInsTxt(m.corrida, 20)], ["Módulos", algInsModulosTxt(m.modulos)], ["Técnico", algInsTxt(m.tecnico, 60)], ["Fecha", algInsFechaDmy(m.fecha)], [],
    ["Producto", "Unidad", "Cepas", "Fundas", "Masivos", "PBR", "Calculado", "Real", "Diferencia", "Diferencia %"]];
  ALG_INS_PRODUCTOS.forEach(function(p){
    const t = R.total[p.k], re = R.real[p.k];
    if(!(t > 0) && re === null) return;
    resumen.push([p.p, p.u, r3(R.bloques.Cepas[p.k]), r3(R.bloques.Fundas[p.k]), r3(R.bloques.Masivos[p.k]), r3(R.bloques.PBR[p.k]), r3(t),
      re === null ? "" : re, re === null ? "" : r3(re - t), (re === null || !(t > 0)) ? "" : Math.round((re - t) / t * 1000) / 10]);
  });
  const C = R.cepas;
  const cepas = [["Frascos", "Cantidad", "Llenado (L)", "Litros"],
    ["2 L", C.n2, algInsParam(m, "cep.vol2"), r3(C.n2 * algInsParam(m, "cep.vol2"))],
    ["1 L", C.n1, algInsParam(m, "cep.vol1"), r3(C.n1 * algInsParam(m, "cep.vol1"))],
    ["150 mL", C.n150, algInsParam(m, "cep.vol150"), r3(C.n150 * algInsParam(m, "cep.vol150"))],
    ["Tubos", C.tubos, algInsParam(m, "cep.volTubo"), r3(C.tubos * algInsParam(m, "cep.volTubo"))],
    ["Total de cultivo", "", "", r3(C.litros)], ["mL de solución madre", "", "", r3(C.solMadre)], [], ["Producto", "Unidad", "Uso por corrida"]]
    .concat(usados("Cepas")).concat(dosis("Cepas"));
  const fundas = [["Día", "Fundas de producción", "Matrices", "Veces de matrices", "Fundas del día", "Fundas de Tt", "Sol. 1 (mL)", "Sol. 2 (mL)", "Sol. 3 (mL)", "Sol. 4 (mL)"]]
    .concat(R.dias.map(function(d, i){ return ["Día " + (i + 1), d.prod, d.matrices, d.veces, d.fundas, d.fundasTt, r3(d.sol[0]), r3(d.sol[1]), r3(d.sol[2]), r3(d.sol[3])]; }))
    .concat([["Totales", "", "", "", R.fundas, "", r3(R.sol[0]), r3(R.sol[1]), r3(R.sol[2]), r3(R.sol[3])], [], ["Producto", "Unidad", "Uso por corrida"]])
    .concat(usados("Fundas")).concat(dosis("Fundas"));
  const nomMas = ALG_INS_MAS_TN.map(function(k){ const p = ALG_INS_PRODUCTOS.filter(function(x){ return x.k === k; })[0]; return p.p + " (" + p.u + ")"; });
  const masivos = [["Día", "Masivos Tw", "Masivos Tt", "Toneladas", "Parte Tw (%)"].concat(nomMas)]
    .concat(R.dias.map(function(d, i){ return ["Día " + (i + 1), d.tw, d.tt, d.tn, Math.round(d.partTw * 1000) / 10].concat(ALG_INS_MAS_TN.map(function(k){ return r3(algInsParam(m, "mas." + k) * d.tn * (k === "metasilicato" ? d.partTw : 1)); })); }))
    .concat([["Totales", "", "", r3(R.tnMasivos), ""].concat(ALG_INS_MAS_TN.map(function(k){ return r3(R.bloques.Masivos[k]); })), [], ["Producto", "Unidad", "Uso por corrida"]])
    .concat(usados("Masivos")).concat(dosis("Masivos"));
  const pbr = [["Producto", "Unidad", "Uso por corrida"]].concat(usados("PBR")).concat(dosis("PBR"));
  return { Resumen: resumen, Cepas: cepas, Fundas: fundas, Masivos: masivos, PBR: pbr };
}
// ── fin del modelo de Insumos de Algas ──
export {
  ALG_INS_SHEET, ALG_INS_HEADERS, ALG_INS_TECNICOS, algInsTecnicoValido, ALG_INS_BLOQUES, ALG_INS_PRODUCTOS, ALG_INS_DIA, ALG_INS_VECES_DEF, ALG_INS_DIAS_DEF, ALG_INS_PARAMS,
  ALG_INS_EXCEL_VARIAS_CAB, algInsNum, algInsFechaValida, algInsFechaIso, algInsModulosTxt, algInsParam, algInsNuevo, algInsDiaVacio,
  algInsDiaCalc, algInsCalcular, algInsBuildRows, buildAlgInsPayload, algInsValidar, algInsDesdeHoja, algInsResumenHoja, algInsEnRango,
  algInsExcelVarias, algInsExcelCorrida, algInsParamsDef, algInsDiasUsados, algInsFechaDmy, algInsModulosDe, algInsTxt,
};
