/* Gemelo ES del modelo de Insumos de Algas de public/registros/engine.js (2026-12-04). El bloque entre las marcas es
   IDÉNTICO al del monolito: algas-insumos.paridad.test.js lo compara letra por letra. */
// ── modelo de Insumos de Algas (2026-12-04, usuario: desde «ALGAS Químicos.xlsx», hoja «Algas (2)») ──
// ⚠ Este bloque es IDÉNTICO, letra por letra, en src/views/registros/lib/algas-insumos.model.js (lo exige su prueba de
//   paridad): se cambia en los dos sitios a la vez. No usa nada del monolito.
// Es la CALCULADORA del libro: de los días de entrega (fundas, masivos, toneladas) y las dosis saca los químicos previstos
// de la corrida en cinco bloques —Cepas, Fundas, Masivos, Premasivos (desde el 10-12) y PBR—.
// Decisiones del usuario (04-12) frente al Excel, que tenía estos cálculos de otra manera:
//  · Cepas: frascos × su volumen de llenado (las celdas C42 y D42 del Excel no los usaban: 241 L en vez de ~172).
//  · PBR: dos toneladas con nombre: las del PBR (nutrientes) y las que se desinfectan (cloro, thiosulfato, vit. C, Trilon B).
//    El cuadro «Insumos PBR» (Sodpol, ácido muriático, cloro, thiosulfato) es otro uso y se SUMA.
//  · Días de entrega variables (5 por defecto): el cloro y el thiosulfato de las fundas van por día real, no «× 5».
//  · Metasilicato sólo sobre la parte Tw (la Tetraselmis no lleva silicato): fundas de Tt fuera, masivos en proporción.
//  · Matrices = fundas de producción ÷ 7 redondeado HACIA ARRIBA, sumadas «veces de matrices» cada día.
//  · Cianocobalamina = Vitamina B12; thiosulfato en gramos.
// Cambio del 10-12 (usuario): «el Sulfato de hierro es realmente Cloruro férrico»: la solución 3 de Fundas lleva Cloruro férrico
//   con la dosis que tenía el sulfato. Y, el mismo día (segundo pedido, que manda sobre el primero), «se separe para fundas y
//   cepas, debido a que son distintos en presentación»: son DOS productos, «Cloruro férrico (G.A.)» el de Cepas y «Cloruro
//   férrico (G.T.)» el de Fundas, con sus dosis de siempre (3 g y 20 g por solución madre; decisión del usuario). Lo guardado
//   antes —«Sulfato de hierro» o el «Cloruro férrico» sin apellido— se LEE según su bloque (ALG_INS_ALIAS): Cepas → G.A.,
//   Fundas → G.T.; el Total viejo de esas filas no se puede partir y se rehace desde los bloques. La hoja no se toca.
// Cambios del 07-12 (usuario, desde «CONSUMO DE ALGAS (2).xlsx», 42 corridas 571–612), que mandan sobre lo de arriba:
//  · PBR: UNA casilla «Toneladas de PBR» por corrida y TODAS las dosis de masivos × esas toneladas, como la fila «PBR Cilindros»
//    del Excel desde ~583 (fuera las «3 Tn que se desinfectan»). Proline A y B: 2 L × la casilla «N° de fotobiorreactores».
//  · El técnico teclea sólo fundas de producción, masivos y toneladas: las «veces de matrices» (2; 1 el último día) y las
//    fundas sin silicato (48 el último día) son automáticas como en el Excel, y van en las dosis por si cambian.
//  · Sin «Real» ni diferencia (el Excel no los tiene). La columna «Real» sigue en la hoja, vacía: así no cambia el GAS.
//  · Una corrida nueva arranca con las dosis de la última guardada de los MISMOS módulos; sin ninguna, con las de la última
//    corrida de esos módulos en el Excel (ALG_INS_DOSIS_MOD). Las pasadas no cambian: cada una guarda las suyas.
// Cambio del 11-12 (usuario): la corrida tiene un PERIODO opcional, «el tiempo en que Algas usó los insumos» (lo que tomó
//   hacer los masivos y demás): la Fecha es el inicio y «Fecha hasta», vacía o posterior a ella, el final. Sin tope de días,
//   puede ser futura (todo es previsto) y NO se compara con los días de entrega, que siguen sin fecha. Va en una columna
//   nueva DETRÁS del ID: la llave sigue siendo la Corrida y el GAS añade la cabecera solo (ensureHeaders).
// Cambio del 25-12 (usuario, desde «Luis.xlsx»): GRADO TÉCNICO (G.T.) y GRADO PURO (G.A.) por separado, en las dosis de Fundas
//   y en los totales: nitrato, fosfato, metasilicato y cloruro férrico son G.A. en Cepas y G.T. en lo demás, cada grado con su
//   total; las vitaminas, siempre G.A. Y dosis nuevas de Fundas: nitrato y fosfato en soluciones separadas, el thiosulfato por
//   funda (antes, fijo por día) y un adicional del 10 % en cada solución (antes, 200 mL fijos: en la del fosfato, tan
//   concentrada, eran dos tercios de más). Una corrida guardada con las dosis de antes se reabre y se calcula COMO ANTES: se la
//   reconoce porque trae «fun.extra» (las dosis con «antes», que una corrida nueva no tiene).
const ALG_INS_SHEET = "Insumos Algas";
// Una fila por dato: los días («Día»), los datos de la corrida («Dato»), las dosis («Dosis») y lo calculado («Resultado», por
// bloque y «Total»).
// Así la corrida se reabre entera desde la hoja (el GAS corta cada celda a 500 caracteres: no cabe en una).
const ALG_INS_HEADERS = ["Corrida","Módulos","Técnico","Fecha","Tipo","Bloque","Concepto","Unidad","Valor","Real","ID","Fecha hasta"];
const ALG_INS_BLOQUES = ["Cepas","Fundas","Masivos","Premasivos","PBR"];
const ALG_INS_PRODUCTOS = [
  { k:"nitrato", p:"Nitrato (G.T.)", u:"g", g:"GT" }, { k:"fosfato", p:"Fosfato (G.T.)", u:"g", g:"GT" },
  { k:"metasilicato", p:"Metasilicato (G.T.)", u:"g", g:"GT" }, { k:"cloruroFeGT", p:"Cloruro férrico (G.T.)", u:"g", g:"GT" },
  { k:"nitratoGA", p:"Nitrato (G.A.)", u:"g", g:"GA" }, { k:"fosfatoGA", p:"Fosfato (G.A.)", u:"g", g:"GA" },
  { k:"metasilicatoGA", p:"Metasilicato (G.A.)", u:"g", g:"GA" }, { k:"cloruroFeGA", p:"Cloruro férrico (G.A.)", u:"g", g:"GA" },
  { k:"edta", p:"EDTA", u:"g", g:"GA" }, { k:"biotina", p:"Biotina", u:"g", g:"GA" }, { k:"b12", p:"Vitamina B12", u:"g", g:"GA" },
  { k:"tiamina", p:"Tiamina", u:"g", g:"GA" },
  { k:"metales", p:"Metales", u:"g" }, { k:"cloro", p:"Cloro", u:"mL" }, { k:"thio", p:"Thiosulfato", u:"g" },
  { k:"vitc", p:"Vitamina C", u:"g" }, { k:"trilon", p:"Trilon B", u:"g" }, { k:"aguaDest", p:"Agua destilada", u:"mL" },
  { k:"sodpol", p:"Sodpol", u:"L" }, { k:"muriatico", p:"Ácido muriático", u:"L" },
  { k:"prolineA", p:"Proline A", u:"L" }, { k:"prolineB", p:"Proline B", u:"L" }
];
// Los grados con que se agrupan las dosis de Fundas y los totales (lo que no tiene grado va en «Otros»).
const ALG_INS_GRADOS = { GT: "Grado técnico (G.T.)", GA: "Grado puro (G.A.)", "": "Otros" };
function algInsGrado(p){ return (p && p.g) || ""; }
// Lo que se teclea por día de entrega (las matrices y las fundas sin silicato salen solas).
const ALG_INS_DIA = [
  { k:"prod", c:"Fundas de producción" }, { k:"tw", c:"Masivos Tw" }, { k:"tt", c:"Masivos Tt" }, { k:"tn", c:"Toneladas de masivos" },
  { k:"pm", c:"Premasivos" }, { k:"tnPm", c:"Toneladas de premasivos" }
];
// Lo que se teclea una vez por corrida (en la hoja: Tipo «Dato», bloque PBR).
const ALG_INS_DATOS = [
  { k:"pbrTn", c:"Toneladas de PBR", u:"Tn" }, { k:"pbrN", c:"Fotobiorreactores", u:"" }
];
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
// Los nutrientes de cada solución: Cepas lleva una sola solución madre, de grado puro (dosis → producto en que se gasta);
// Fundas, seis desde el 25-12 (el nitrato y el fosfato, cada uno en la suya, y el thiosulfato).
const ALG_INS_CEPAS = [["nitrato","nitratoGA"],["fosfato","fosfatoGA"],["metasilicato","metasilicatoGA"],["edta","edta"],["cloruroFeGA","cloruroFeGA"],["metales","metales"],["biotina","biotina"],["b12","b12"],["tiamina","tiamina"]];
const ALG_INS_SOLES = [["nitrato"],["fosfato"],["metasilicato"],["cloruroFeGT","metales"],["biotina","b12","tiamina"],["thio"]];
const ALG_INS_SOLES_NOM = ["Nitrato","Fosfato","Metasilicato","Cloruro férrico y metales","Vitaminas (Sol. 4)","Thiosulfato"];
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
  { k:"cep.g.cloruroFeGA", b:"Cepas", c:"Cloruro férrico (G.A.) en la solución madre", u:"g", d:3 },
  { k:"cep.g.metales", b:"Cepas", c:"Metales en la solución madre", u:"g", d:0.4 },
  { k:"cep.g.biotina", b:"Cepas", c:"Biotina en la solución madre", u:"g", d:0.04 },
  { k:"cep.g.b12", b:"Cepas", c:"Vitamina B12 en la solución madre", u:"g", d:0.04 },
  { k:"cep.g.tiamina", b:"Cepas", c:"Tiamina en la solución madre", u:"g", d:0.8 },
  { k:"fun.porMatriz", b:"Fundas", c:"Fundas de producción por matriz", u:"", d:7 },
  { k:"fun.veces", b:"Fundas", c:"Veces de matrices cada día", u:"", d:2 },
  { k:"fun.vecesUlt", b:"Fundas", c:"Veces de matrices el último día", u:"", d:1 },
  { k:"fun.sinSilUlt", b:"Fundas", c:"Fundas sin silicato el último día (Tt)", u:"", d:48 },
  { k:"fun.agua", b:"Fundas", c:"Agua de cada solución madre", u:"mL", d:1000 },
  { k:"fun.extraPct", b:"Fundas", c:"Adicional en cada solución", u:"%", d:10 },
  { k:"fun.extra", b:"Fundas", c:"Volumen adicional por solución y día", u:"mL", d:0, antes:true },
  { k:"fun.cloroDia", b:"Fundas", c:"Cloro por día de entrega", u:"mL", d:750 },
  { k:"fun.thioDia", b:"Fundas", c:"Thiosulfato por día de entrega", u:"g", d:0, antes:true },
  { k:"fun.g.thio", b:"Fundas", c:"Thiosulfato en la solución madre", u:"g", d:200 },
  { k:"fun.mlThio", b:"Fundas", c:"Solución de thiosulfato por funda", u:"mL", d:3 },
  { k:"fun.g.metales", b:"Fundas", c:"Metales en la solución madre", u:"g", d:1 },
  { k:"fun.g.nitrato", b:"Fundas", c:"Nitrato en la solución madre", u:"g", d:200, g:"GT" },
  { k:"fun.ml1", b:"Fundas", c:"Solución de nitrato por funda", u:"mL", d:20, g:"GT" },
  { k:"fun.g.fosfato", b:"Fundas", c:"Fosfato en la solución madre", u:"g", d:120, g:"GT" },
  { k:"fun.mlFos", b:"Fundas", c:"Solución de fosfato por funda", u:"mL", d:1.5, g:"GT" },
  { k:"fun.g.metasilicato", b:"Fundas", c:"Metasilicato en la solución madre", u:"g", d:120, g:"GT" },
  { k:"fun.ml2", b:"Fundas", c:"Solución de metasilicato por funda", u:"mL", d:6, g:"GT" },
  { k:"fun.g.cloruroFeGT", b:"Fundas", c:"Cloruro férrico (G.T.) en la solución madre", u:"g", d:5, g:"GT" },
  { k:"fun.ml3", b:"Fundas", c:"Solución de cloruro férrico y metales por funda", u:"mL", d:10, g:"GT" },
  { k:"fun.g.tiamina", b:"Fundas", c:"Tiamina en la solución madre", u:"g", d:1, g:"GA" },
  { k:"fun.g.biotina", b:"Fundas", c:"Biotina en la solución madre", u:"g", d:0.1, g:"GA" },
  { k:"fun.g.b12", b:"Fundas", c:"Vitamina B12 en la solución madre", u:"g", d:0.1, g:"GA" },
  { k:"fun.ml4", b:"Fundas", c:"Solución 4 (vitaminas) por funda", u:"mL", d:3.5, g:"GA" },
  { k:"mas.cloro", b:"Masivos", c:"Cloro por tonelada", u:"mL/Tn", d:70 },
  { k:"mas.thio", b:"Masivos", c:"Thiosulfato por tonelada", u:"g/Tn", d:6 },
  { k:"mas.vitc", b:"Masivos", c:"Vitamina C por tonelada", u:"g/Tn", d:7 },
  { k:"mas.trilon", b:"Masivos", c:"Trilon B por tonelada", u:"g/Tn", d:20 },
  { k:"mas.nitrato", b:"Masivos", c:"Nitrato por tonelada", u:"g/Tn", d:50 },
  { k:"mas.fosfato", b:"Masivos", c:"Fosfato por tonelada", u:"g/Tn", d:10 },
  { k:"mas.metasilicato", b:"Masivos", c:"Metasilicato por tonelada", u:"g/Tn", d:30 },
  { k:"pbr.sodpol", b:"PBR", c:"Sodpol por corrida", u:"L", d:6 },
  { k:"pbr.muriatico", b:"PBR", c:"Ácido muriático por corrida", u:"L", d:8 },
  { k:"pbr.cloro", b:"PBR", c:"Cloro por corrida", u:"mL", d:600 },
  { k:"pbr.thio", b:"PBR", c:"Thiosulfato por corrida", u:"g", d:150 },
  { k:"pbr.prolineA", b:"PBR", c:"Proline A por fotobiorreactor", u:"L", d:2 },
  { k:"pbr.prolineB", b:"PBR", c:"Proline B por fotobiorreactor", u:"L", d:2 }
];
// Las dosis de Fundas que cambiaron el 25-12: una corrida NUEVA las toma de aquí aunque la última guardada de sus módulos sea
// de antes; las demás dosis sí las hereda.
const ALG_INS_FUN_NUEVAS = ["fun.extraPct","fun.g.thio","fun.mlThio","fun.g.metales","fun.g.nitrato","fun.ml1","fun.g.fosfato","fun.mlFos","fun.g.cloruroFeGT"];
/** ¿Dosis de antes del 25-12? (traen el volumen adicional fijo). */
function algInsEsDeAntes(params){ return Object.prototype.hasOwnProperty.call(params || {}, "fun.extra"); }
/** Las dosis que tiene un modelo: las de «antes», sólo si la corrida es de antes. */
function algInsParamsDe(model){
  const v = algInsEsDeAntes((model || {}).params);
  return ALG_INS_PARAMS.filter(function(p){ return v || !p.antes; });
}
/** Unas dosis de antes, puestas al día para una corrida nueva: lo de Fundas que cambió, lo de ahora. */
function algInsParamsAlDia(params){
  const o = {};
  Object.keys(params || {}).forEach(function(k){ o[k] = params[k]; });
  if(!algInsEsDeAntes(o)) return o;
  delete o["fun.extra"]; delete o["fun.thioDia"];
  ALG_INS_FUN_NUEVAS.forEach(function(k){ o[k] = String(algInsParamDef(k)); });
  return o;
}
// Las dosis que cambian según los módulos: las de la ÚLTIMA corrida de cada pareja en «CONSUMO DE ALGAS (2).xlsx» (07-12).
// Lo que no está aquí (y los módulos que no están, como CIO) toma el «d» de ALG_INS_PARAMS: el de la corrida 612.
const ALG_INS_DOSIS_MOD = {
  "1, 2":  { corrida:"610", d:{ "mas.thio":9, "mas.vitc":3, "mas.trilon":15, "pbr.sodpol":9, "pbr.muriatico":12, "pbr.cloro":1800, "pbr.thio":248 } },
  "3":     { corrida:"612", d:{} },
  "4, 5":  { corrida:"607", d:{ "mas.vitc":9, "mas.trilon":22, "pbr.sodpol":3, "pbr.muriatico":4, "pbr.cloro":500, "pbr.thio":50 } },
  "6, 7":  { corrida:"609", d:{ "mas.thio":9, "mas.vitc":3, "mas.trilon":15, "pbr.sodpol":9, "pbr.muriatico":12, "pbr.cloro":1800, "pbr.thio":248 } },
  "8":     { corrida:"611", d:{ "pbr.sodpol":4, "pbr.muriatico":4, "pbr.cloro":1200 } },
  "9, 10": { corrida:"608", d:{ "mas.cloro":40, "mas.vitc":3, "mas.trilon":15, "pbr.sodpol":9, "pbr.muriatico":12, "pbr.cloro":1800, "pbr.thio":248 } }
};

// Cambio del 10-12 (usuario): PREMASIVOS. Por día, al lado de los masivos, «Premasivos» y «Toneladas de premasivos». Decisiones
//   del usuario: su fórmula es la de masivos con las MISMAS dosis por tonelada (las mismas casillas; el metasilicato sólo en la
//   parte Tw del día) y van en su PROPIO bloque «Premasivos» (columna en Totales, filas «Resultado · Premasivos» en la hoja), así
//   Masivos muestra sólo lo suyo; el Total suma los dos. Sin dosis propias: el bloque no tiene casillas en ⚗️ Dosis.
// Nombres de ANTES en la hoja → los de ahora, SEGÚN EL BLOQUE de la fila (10-12): en Cepas el cloruro es el G.A.; en Fundas,
// el G.T. (y el sulfato, que era el de Fundas). En el Total no hay a cuál: esas filas se saltan y el total se rehace.
const ALG_INS_ALIAS = {
  "Nitrato": { Cepas: "Nitrato (G.A.)", Fundas: "Nitrato (G.T.)", Masivos: "Nitrato (G.T.)", Premasivos: "Nitrato (G.T.)", PBR: "Nitrato (G.T.)" },
  "Fosfato": { Cepas: "Fosfato (G.A.)", Fundas: "Fosfato (G.T.)", Masivos: "Fosfato (G.T.)", Premasivos: "Fosfato (G.T.)", PBR: "Fosfato (G.T.)" },
  "Metasilicato": { Cepas: "Metasilicato (G.A.)", Fundas: "Metasilicato (G.T.)", Masivos: "Metasilicato (G.T.)", Premasivos: "Metasilicato (G.T.)", PBR: "Metasilicato (G.T.)" },
  "Sol. 1 (nitrato y fosfato) por funda": { Fundas: "Solución de nitrato por funda" },
  "Sol. 2 (metasilicato) por funda": { Fundas: "Solución de metasilicato por funda" },
  "Sol. 3 (hierro y metales) por funda": { Fundas: "Solución de cloruro férrico y metales por funda" },
  "Sol. 4 (vitaminas) por funda": { Fundas: "Solución 4 (vitaminas) por funda" },
  "Sulfato de hierro": { Fundas: "Cloruro férrico (G.T.)" },
  "Cloruro férrico": { Cepas: "Cloruro férrico (G.A.)", Fundas: "Cloruro férrico (G.T.)" },
  "Sulfato de hierro en la solución madre": { Fundas: "Cloruro férrico (G.T.) en la solución madre" },
  "Cloruro férrico en la solución madre": { Cepas: "Cloruro férrico (G.A.) en la solución madre", Fundas: "Cloruro férrico (G.T.) en la solución madre" }
};
// Y las CLAVES de dosis de antes (lo guardado en el equipo: el borrador y las dosis por módulos). Auditoría del 10-12: sin esto,
// la dosis del sulfato puesta a mano se perdía en silencio y el Cloruro férrico de Fundas tomaba la de siempre.
const ALG_INS_ALIAS_PARAM = { "fun.g.sulfatoFe": "fun.g.cloruroFeGT", "fun.g.cloruroFe": "fun.g.cloruroFeGT", "cep.g.cloruroFe": "cep.g.cloruroFeGA" };
/** Unas dosis guardadas con claves de antes, con las de ahora (sin pisar una que ya traiga la clave nueva). Devuelve otro objeto. */
function algInsParamsMigrar(params){
  const o = {};
  Object.keys(params || {}).forEach(function(x){ o[x] = params[x]; });
  Object.keys(ALG_INS_ALIAS_PARAM).forEach(function(viejo){
    const nuevo = ALG_INS_ALIAS_PARAM[viejo];
    if(Object.prototype.hasOwnProperty.call(o, viejo)){ if(!Object.prototype.hasOwnProperty.call(o, nuevo)) o[nuevo] = o[viejo]; delete o[viejo]; }
  });
  // De antes del 25-12: el fosfato iba en la solución del nitrato, y no había thiosulfato por funda ni adicional en %.
  if(algInsEsDeAntes(o)){
    const pon = function(k, v){ if(!Object.prototype.hasOwnProperty.call(o, k)) o[k] = v; };
    if(Object.prototype.hasOwnProperty.call(o, "fun.ml1")) pon("fun.mlFos", o["fun.ml1"]);
    pon("fun.mlThio", "0"); pon("fun.extraPct", "0"); pon("fun.thioDia", "0");
  }
  return o;
}
/** El nombre de ahora de un concepto de la hoja en ese bloque; null si es de antes y en ese bloque no tiene a cuál (el Total). */
function algInsSinAlias(txt, bloque){
  const t = String(txt == null ? "" : txt).trim();
  if(!Object.prototype.hasOwnProperty.call(ALG_INS_ALIAS, t)) return t;
  const a = ALG_INS_ALIAS[t], b = String(bloque == null ? "" : bloque).trim();
  return Object.prototype.hasOwnProperty.call(a, b) ? a[b] : null;
}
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
/** El final del periodo tal como se tecleó (recortado); "" = sin periodo. */
function algInsHasta(model){ return String(((model || {}).hasta) == null ? "" : model.hasta).trim().slice(0, 10); }
/** Los días del periodo contando el inicio y el final; 0 si no hay periodo válido. */
function algInsPeriodoDias(fecha, hasta){
  if(!algInsFechaValida(fecha) || !algInsFechaValida(hasta) || hasta <= fecha) return 0;
  return Math.round((Date.parse(hasta + "T12:00:00Z") - Date.parse(fecha + "T12:00:00Z")) / 86400000) + 1;
}
/** «08/12 – 20/12» (con el año si cambia); sin periodo, la fecha sola. */
function algInsPeriodoTxt(fecha, hasta){
  if(!algInsPeriodoDias(fecha, hasta)) return algInsFechaDmy(fecha);
  if(fecha.slice(0, 4) !== hasta.slice(0, 4)) return algInsFechaDmy(fecha) + " – " + algInsFechaDmy(hasta);
  return algInsFechaDmy(fecha).slice(0, 5) + " – " + algInsFechaDmy(hasta).slice(0, 5);
}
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
function algInsParamsDef(){ const o = {}; ALG_INS_PARAMS.forEach(function(p){ if(!p.antes) o[p.k] = String(p.d); }); return o; }
/** Las dosis del Excel para unos módulos («4, 5»): las de su última corrida en el Excel; otros módulos, las de siempre. */
function algInsParamsExcel(modulosTxt){
  const o = algInsParamsDef();
  const e = Object.prototype.hasOwnProperty.call(ALG_INS_DOSIS_MOD, String(modulosTxt || "")) ? ALG_INS_DOSIS_MOD[modulosTxt] : null;
  if(e) Object.keys(e.d).forEach(function(k){ o[k] = String(e.d[k]); });
  return o;
}
function algInsNuevo(fecha){
  const dias = [];
  for(let i = 0; i < ALG_INS_DIAS_DEF; i++) dias.push({});
  return { corrida:"", modulos:[], tecnico:"", fecha: fecha || "", hasta:"", dias: dias, pbrTn:"", pbrN:"", params: algInsParamsDef() };
}
/** Un día sin nada tecleado. */
function algInsDiaVacio(d){ return ALG_INS_DIA.every(function(f){ return algInsNum((d || {})[f.k]) === null; }); }
function algInsDiasUsados(model){ return ((model || {}).dias || []).filter(function(d){ return !algInsDiaVacio(d); }); }
/** Un dato de la corrida (toneladas de PBR, fotobiorreactores) como número; vacío o mal escrito, 0. */
function algInsDato(model, k){ const x = algInsNum((model || {})[k]); return (x === null || !isFinite(x)) ? 0 : x; }
/** Lo de UN día: matrices, fundas, parte Tw y los mL de cada solución (en el orden de ALG_INS_SOLES). «ultimo»: es el último día con datos
 *  (como en el Excel: sus matrices van 1 vez y 48 de sus fundas, las de Tt, no llevan silicato). */
function algInsDiaCalc(d, model, ultimo){
  const n0 = function(v){ const x = algInsNum(v); return (x === null || !isFinite(x)) ? 0 : x; };
  const P = function(k){ return algInsParam(model, k); };
  const prod = n0(d.prod), veces = ultimo ? P("fun.vecesUlt") : P("fun.veces");
  const porM = P("fun.porMatriz");
  const matrices = (prod > 0 && porM > 0) ? Math.ceil(prod / porM - 1e-9) : 0;
  const fundas = prod + veces * matrices;
  const fundasTt = ultimo ? Math.min(fundas, P("fun.sinSilUlt")) : 0;
  const conSil = Math.max(0, fundas - fundasTt);
  const tw = n0(d.tw), tt = n0(d.tt), tn = n0(d.tn), pm = n0(d.pm), tnPm = n0(d.tnPm);
  const partTw = (tw + tt) > 0 ? tw / (tw + tt) : 1;
  // Lo de las fundas, más el adicional en % (y, en una corrida de antes del 25-12, sus mL fijos).
  const mas = 1 + P("fun.extraPct") / 100, ex = P("fun.extra");
  const mL = function(n, k){ const v = P(k); return (n > 0 && v > 0) ? n * v * mas + ex : 0; };
  const sol = [mL(fundas, "fun.ml1"), mL(fundas, "fun.mlFos"), mL(conSil, "fun.ml2"), mL(fundas, "fun.ml3"), mL(fundas, "fun.ml4"), mL(fundas, "fun.mlThio")];
  return { prod: prod, veces: veces, matrices: matrices, fundas: fundas, fundasTt: fundasTt, tw: tw, tt: tt, tn: tn, pm: pm, tnPm: tnPm, partTw: partTw, sol: sol };
}
/** Toda la corrida: los días, los frascos de Cepas, los cinco bloques y el total por producto. */
function algInsCalcular(model){
  const m = model || {};
  const P = function(k){ return algInsParam(m, k); };
  const blo = {};
  ALG_INS_BLOQUES.forEach(function(b){ blo[b] = {}; ALG_INS_PRODUCTOS.forEach(function(p){ blo[b][p.k] = 0; }); });
  const usados = algInsDiasUsados(m);
  const dias = usados.map(function(d, i){ return algInsDiaCalc(d, m, i === usados.length - 1); });
  // Cepas: un frasco de 2 L por matriz; de ahí los de 1 L, los de 150 mL y los tubos; cada uno con su llenado.
  let n2 = 0; dias.forEach(function(d){ n2 += d.matrices; });
  const porUno = P("cep.porUno");
  const n1 = (n2 > 0 && porUno > 0) ? Math.ceil(n2 / porUno - 1e-9) : 0;
  const n150 = Math.ceil(n1 * P("cep.cientoPorUno") - 1e-9);
  const tubos = Math.ceil(n150 * P("cep.tubosPorCiento") - 1e-9);
  const litros = n2 * P("cep.vol2") + n1 * P("cep.vol1") + n150 * P("cep.vol150") + tubos * P("cep.volTubo");
  const solMadre = litros * P("cep.dosis");
  const aguaC = P("cep.agua");
  ALG_INS_CEPAS.forEach(function(x){ blo.Cepas[x[1]] = aguaC > 0 ? P("cep.g." + x[0]) * solMadre / aguaC : 0; });
  // Fundas: cada solución, sus mL del período × gramos por mL de su solución madre.
  const sol = ALG_INS_SOLES.map(function(){ return 0; });
  dias.forEach(function(d){ d.sol.forEach(function(v, i){ sol[i] += v; }); });
  const aguaF = P("fun.agua");
  ALG_INS_SOLES.forEach(function(ks, i){ ks.forEach(function(k){ blo.Fundas[k] = aguaF > 0 ? sol[i] * P("fun.g." + k) / aguaF : 0; }); });
  blo.Fundas.cloro = P("fun.cloroDia") * dias.length;
  blo.Fundas.thio += P("fun.thioDia") * dias.length;   // sólo en una corrida de antes: iba fijo por día
  // El agua destilada, la de las soluciones de nutrientes (la del thiosulfato no). Antes, nitrato y fosfato compartían la suya.
  blo.Fundas.aguaDest = sol[0] + (algInsEsDeAntes(m.params) ? 0 : sol[1]) + sol[2] + sol[3] + sol[4];
  // Masivos y premasivos: dosis por tonelada del día (las mismas para los dos); el metasilicato sólo en la parte Tw.
  let tnMas = 0, tnPm = 0, fundas = 0, prod = 0;
  dias.forEach(function(d){
    tnMas += d.tn; tnPm += d.tnPm; fundas += d.fundas; prod += d.prod;
    ALG_INS_MAS_TN.forEach(function(k){
      const f = P("mas." + k) * (k === "metasilicato" ? d.partTw : 1);
      blo.Masivos[k] += f * d.tn;
      blo.Premasivos[k] += f * d.tnPm;
    });
  });
  // PBR: todas las dosis de masivos × sus toneladas (fila «PBR Cilindros»), el cuadro de la corrida y Proline por fotobiorreactor.
  const tnP = algInsDato(m, "pbrTn"), nP = algInsDato(m, "pbrN");
  ALG_INS_MAS_TN.forEach(function(k){ blo.PBR[k] = P("mas." + k) * tnP; });
  blo.PBR.cloro += P("pbr.cloro");
  blo.PBR.thio += P("pbr.thio");
  blo.PBR.sodpol = P("pbr.sodpol");
  blo.PBR.muriatico = P("pbr.muriatico");
  blo.PBR.prolineA = P("pbr.prolineA") * nP;
  blo.PBR.prolineB = P("pbr.prolineB") * nP;
  const total = {};
  ALG_INS_PRODUCTOS.forEach(function(p){ total[p.k] = blo.Cepas[p.k] + blo.Fundas[p.k] + blo.Masivos[p.k] + blo.Premasivos[p.k] + blo.PBR[p.k]; });
  return { dias: dias, cepas: { n2: n2, n1: n1, n150: n150, tubos: tubos, litros: litros, solMadre: solMadre }, sol: sol,
    prod: prod, fundas: fundas, tnMasivos: tnMas, tnPremasivos: tnPm, pbrTn: tnP, pbrN: nP, bloques: blo, total: total };
}
/** Las filas de la hoja: los días tecleados, los datos de la corrida, las dosis y lo calculado (por bloque, y el Total).
 *  La columna «Real» va vacía (se quitó el 07-12; sigue en la hoja para no cambiar el GAS). */
function algInsBuildRows(model){
  const m = model || {};
  const c = algInsTxt(m.corrida, 20);
  const cab = [c, algInsModulosTxt(m.modulos), algInsTxt(m.tecnico, 60), m.fecha || ""];
  const fila = function(tipo, bloque, concepto, unidad, valor){
    return cab.concat([tipo, bloque, concepto, unidad, valor, "",
      c + "-" + algInsSlug(tipo) + "-" + algInsSlug(bloque) + "-" + algInsSlug(concepto), algInsHasta(m)]);
  };
  const rows = [];
  algInsDiasUsados(m).forEach(function(d, i){
    ALG_INS_DIA.forEach(function(f){
      const v = algInsNum(d[f.k]);
      if(v !== null && isFinite(v)) rows.push(fila("Día", "Día " + (i + 1), f.c, "", v));
    });
  });
  ALG_INS_DATOS.forEach(function(f){ const v = algInsNum(m[f.k]); if(v !== null && isFinite(v)) rows.push(fila("Dato", "PBR", f.c, f.u, v)); });
  algInsParamsDe(m).forEach(function(p){ rows.push(fila("Dosis", p.b, p.c, p.u, algInsParam(m, p.k))); });
  const R = algInsCalcular(m);
  ALG_INS_BLOQUES.forEach(function(b){
    ALG_INS_PRODUCTOS.forEach(function(p){ const v = R.bloques[b][p.k]; if(v > 0) rows.push(fila("Resultado", b, p.p, p.u, algInsR3(v))); });
  });
  ALG_INS_PRODUCTOS.forEach(function(p){ const v = R.total[p.k]; if(v > 0) rows.push(fila("Resultado", "Total", p.p, p.u, algInsR3(v))); });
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
  const hasta = algInsHasta(m);
  if(hasta){
    if(!algInsFechaValida(hasta)) errores.push("La fecha «hasta» no es válida.");
    else if(algInsFechaValida(m.fecha) && hasta <= m.fecha) errores.push("La fecha «hasta» tiene que ser posterior a la fecha de inicio (para un solo día, déjala vacía).");
  }
  const dias = Array.isArray(m.dias) ? m.dias : [];
  if(!algInsDiasUsados(m).length) errores.push("Escribe al menos un día de entrega.");
  dias.forEach(function(d, i){
    const n = "Día " + (i + 1);
    if(algInsDiaVacio(d)){ if(i < dias.length - 1 && algInsDiasUsados({ dias: dias.slice(i + 1) }).length) avisos.push(n + " está vacío: no se guarda, y los días de después se renumeran."); return; }
    let mal = false;
    ALG_INS_DIA.forEach(function(f){ const v = algInsNum(d[f.k]); if(v !== null && !isFinite(v)){ mal = true; errores.push(n + ": «" + f.c + "» no es un número válido."); } });
    if(mal) return;
    const x = algInsDiaCalc(d, m, false);
    if((x.tw > 0 || x.tt > 0) && !(x.tn > 0)) avisos.push(n + ": tiene masivos pero no toneladas; sus químicos de masivos salen en 0.");
    if(x.tn > 0 && x.tw === 0 && x.tt === 0) avisos.push(n + ": tiene toneladas pero no dice cuántos masivos son Tw o Tt; el metasilicato se calcula sobre todas.");
    if(x.pm > 0 && !(x.tnPm > 0)) avisos.push(n + ": tiene premasivos pero no toneladas de premasivos; sus químicos salen en 0.");
    if(x.tnPm > 0 && !(x.pm > 0)) avisos.push(n + ": tiene toneladas de premasivos pero no cuántos premasivos son.");
    if(x.tnPm > 0 && !(x.tn > 0) && x.tw === 0 && x.tt === 0) avisos.push(n + ": tiene premasivos pero no dice cuántos masivos son Tw o Tt; el metasilicato de los premasivos se calcula sobre todas.");
  });
  ALG_INS_DATOS.forEach(function(f){
    const v = algInsNum(m[f.k]);
    if(v !== null && !isFinite(v)) errores.push("«" + f.c + "» no es un número válido.");
  });
  if(algInsNum(m.pbrTn) === null) avisos.push("No hay «Toneladas de PBR»: los químicos del PBR por tonelada salen en 0.");
  if(algInsNum(m.pbrN) === null) avisos.push("No hay «N° de fotobiorreactores»: Proline A y B salen en 0.");
  algInsParamsDe(m).forEach(function(p){
    const v = algInsNum((m.params || {})[p.k]);
    if(v === null) errores.push("Dosis vacía: " + p.b + " · " + p.c + ".");
    else if(!isFinite(v)) errores.push("Dosis no válida: " + p.b + " · " + p.c + ".");
    else if(p.u === "%" && v > 100) errores.push(p.b + " · " + p.c + ": es un porcentaje, de 0 a 100 (dice " + v + ").");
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
  m.hasta = algInsFechaIso(f0["Fecha hasta"]);
  // 2026-12-21 (usuario: «Las guardadas») · la dosis que la corrida no trae guardada (un insumo que entró después, como
  // Premasivos o el cloruro férrico) es la del Excel para SUS módulos, no la genérica: la de hoy para esa corrida.
  const guardadas = {};
  m.dias = [];
  const vtxt = function(v){ const x = algInsNum(v); return (x === null || !isFinite(x)) ? "" : String(x); };
  mias.forEach(function(r){
    const tipo = String(r.Tipo == null ? "" : r.Tipo).trim(), b = String(r.Bloque == null ? "" : r.Bloque).trim(), con = algInsSinAlias(r.Concepto, b);
    if(tipo === "Día"){
      const n = parseInt(b.replace(/^D[ií]a\s*/, ""), 10);
      const f = ALG_INS_DIA.filter(function(x){ return x.c === con; })[0];
      if(f && n >= 1 && n <= 60){ while(m.dias.length < n) m.dias.push({}); m.dias[n - 1][f.k] = vtxt(r.Valor); }
    } else if(tipo === "Dato"){
      const f = ALG_INS_DATOS.filter(function(x){ return x.c === con; })[0];
      if(f) m[f.k] = vtxt(r.Valor);
    } else if(tipo === "Dosis"){
      const p = ALG_INS_PARAMS.filter(function(x){ return x.b === b && x.c === con; })[0];
      if(p && vtxt(r.Valor) !== "") guardadas[p.k] = vtxt(r.Valor);
    }
  });
  m.params = Object.assign(algInsParamsExcel(algInsModulosTxt(m.modulos)), algInsParamsMigrar(guardadas));
  if(!m.dias.length) m.dias.push({});
  return m;
}
/** Las dosis de la corrida guardada MÁS ALTA de esos módulos (la de «excepto» no cuenta); null si no hay ninguna. */
function algInsDosisPrevias(filas, modulosTxt, excepto){
  const mt = String(modulosTxt || ""), ex = algInsTxt(excepto, 20);
  if(!mt) return null;
  const c = algInsResumenHoja(filas).filter(function(r){ return r.modulos === mt && r.corrida !== ex; })[0];
  if(!c) return null;
  const m = algInsDesdeHoja(filas, c.corrida);
  return m ? { corrida: c.corrida, params: m.params } : null;
}
/** Las corridas guardadas en la hoja con lo calculado por bloque y el total, de la más alta a la más baja. */
function algInsResumenHoja(filas){
  const por = {}, orden = [], rehacer = {};
  (filas || []).forEach(function(r){
    if(!r) return;
    const c = String(r.Corrida == null ? "" : r.Corrida).trim();
    if(!c || String(r.Tipo == null ? "" : r.Tipo).trim() !== "Resultado") return;
    if(!por[c]){
      por[c] = { corrida: c, modulos: algInsModulosTxt(algInsModulosDe(r["Módulos"])), tecnico: algInsTxt(r["Técnico"], 60), fecha: algInsFechaIso(r.Fecha), hasta: algInsFechaIso(r["Fecha hasta"]), bloques: {}, total: {} };
      ALG_INS_BLOQUES.forEach(function(b){ por[c].bloques[b] = {}; });
      orden.push(c);
    }
    const b = String(r.Bloque == null ? "" : r.Bloque).trim(), con = String(r.Concepto == null ? "" : r.Concepto).trim();
    const nom = algInsSinAlias(con, b);
    // Una fila de antes sin a cuál (el Total viejo de un producto que hoy va por grados): se rehace desde los bloques.
    if(nom === null){ rehacer[c] = true; return; }
    const p = ALG_INS_PRODUCTOS.filter(function(x){ return x.p === nom; })[0];
    if(!p) return;
    const v = algInsNum(r.Valor);
    if(v === null || !isFinite(v)) return;
    if(b === "Total") por[c].total[p.k] = v;
    else if(por[c].bloques[b]) por[c].bloques[b][p.k] = v;
  });
  // El total de cada grado que no vino es la suma de sus bloques (sin ninguno, no hay total).
  Object.keys(rehacer).forEach(function(c){
    ["nitrato","fosfato","metasilicato","cloruroFeGT","nitratoGA","fosfatoGA","metasilicatoGA","cloruroFeGA"].forEach(function(k){
      const vs = ALG_INS_BLOQUES.map(function(b){ return por[c].bloques[b][k]; }).filter(function(v){ return v !== undefined; });
      if(vs.length && por[c].total[k] === undefined) por[c].total[k] = algInsR3(vs.reduce(function(a, v){ return a + v; }, 0));
    });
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
/* 2026-12-21 (usuario: «Las de la hoja») · LAS CORRIDAS QUE LA 📑 BITÁCORA OFRECE PARA CORREGIR: las del resumen de la hoja
   cuyo periodo toca el último mes, es decir, su «Fecha hasta» (o su Fecha, si no tiene periodo) cae a ALG_INS_BIT_DIAS días
   o menos de `hoy`; una fecha futura también entra. Sin fecha legible, fuera. Conserva el orden del resumen. */
const ALG_INS_BIT_DIAS = 30;
function algInsDelUltimoMes(resumen, hoy, dias){
  const h = algInsFechaIso(hoy);
  if(!algInsFechaValida(h)) return [];
  const n = (dias == null || !isFinite(Number(dias))) ? ALG_INS_BIT_DIAS : Number(dias);
  const corte = new Date(Date.UTC(Number(h.slice(0, 4)), Number(h.slice(5, 7)) - 1, Number(h.slice(8, 10))) - n * 86400000).toISOString().slice(0, 10);
  return (resumen || []).filter(function(r){
    const f = algInsFechaValida(algInsFechaIso((r || {}).hasta)) ? algInsFechaIso(r.hasta) : algInsFechaIso((r || {}).fecha);
    return algInsFechaValida(f) && f >= corte;
  });
}
const ALG_INS_EXCEL_VARIAS_CAB = ["Corrida","Módulos","Técnico","Fecha","Fecha hasta","Producto","Grado","Unidad","Cepas","Fundas","Masivos","Premasivos","PBR","Total"];
/** «G.T.», «G.A.» o nada: la columna «Grado» de los Excel. */
function algInsGradoTxt(p){ const g = algInsGrado(p); return g === "GT" ? "G.T." : g === "GA" ? "G.A." : ""; }
/** El Excel de varias corridas: una fila por corrida y producto, sólo los productos con algo calculado. */
function algInsExcelVarias(resumen, desde, hasta){
  const out = [];
  (resumen || []).filter(function(r){ return algInsEnRango(r.corrida, desde, hasta); }).forEach(function(r){
    ALG_INS_PRODUCTOS.forEach(function(p){
      const t = r.total[p.k];
      if(!(t > 0)) return;
      const b = function(x){ const v = r.bloques[x][p.k]; return v === undefined ? "" : v; };
      out.push([r.corrida, r.modulos, r.tecnico, algInsFechaDmy(r.fecha), algInsFechaDmy(r.hasta || ""), p.p, algInsGradoTxt(p), p.u, b("Cepas"), b("Fundas"), b("Masivos"), b("Premasivos"), b("PBR"), t]);
    });
  });
  return out;
}
/** El Excel de la corrida en pantalla: Resumen y una hoja por bloque, cada una con sus dosis al final. */
function algInsExcelCorrida(model){
  const m = model || {};
  const R = algInsCalcular(m);
  const r3 = algInsR3;
  const dosis = function(b){ return [[], ["Dosis", "Valor", "Unidad"].concat(b === "Fundas" ? ["Grado"] : [])].concat(algInsParamsDe(m).filter(function(p){ return p.b === b; }).map(function(p){ return b === "Fundas" ? [p.c, algInsParam(m, p.k), p.u, algInsGradoTxt(p)] : [p.c, algInsParam(m, p.k), p.u]; })); };
  const usados = function(b){ return ALG_INS_PRODUCTOS.filter(function(p){ return R.bloques[b][p.k] > 0; }).map(function(p){ return [p.p, p.u, r3(R.bloques[b][p.k])]; }); };
  const resumen = [["Corrida", algInsTxt(m.corrida, 20)], ["Módulos", algInsModulosTxt(m.modulos)], ["Técnico", algInsTxt(m.tecnico, 60)], ["Fecha", algInsFechaDmy(m.fecha)], ["Fecha hasta", algInsFechaDmy(algInsHasta(m))],
    ["Fundas de producción", R.prod], ["Toneladas de masivos", r3(R.tnMasivos)], ["Toneladas de premasivos", r3(R.tnPremasivos)], ["Toneladas de PBR", R.pbrTn], ["Fotobiorreactores", R.pbrN], [],
    ["Producto", "Grado", "Unidad", "Cepas", "Fundas", "Masivos", "Premasivos", "PBR", "Total"]];
  ALG_INS_PRODUCTOS.forEach(function(p){
    const t = R.total[p.k];
    if(!(t > 0)) return;
    resumen.push([p.p, algInsGradoTxt(p), p.u, r3(R.bloques.Cepas[p.k]), r3(R.bloques.Fundas[p.k]), r3(R.bloques.Masivos[p.k]), r3(R.bloques.Premasivos[p.k]), r3(R.bloques.PBR[p.k]), r3(t)]);
  });
  const C = R.cepas;
  const cepas = [["Frascos", "Cantidad", "Llenado (L)", "Litros"],
    ["2 L", C.n2, algInsParam(m, "cep.vol2"), r3(C.n2 * algInsParam(m, "cep.vol2"))],
    ["1 L", C.n1, algInsParam(m, "cep.vol1"), r3(C.n1 * algInsParam(m, "cep.vol1"))],
    ["150 mL", C.n150, algInsParam(m, "cep.vol150"), r3(C.n150 * algInsParam(m, "cep.vol150"))],
    ["Tubos", C.tubos, algInsParam(m, "cep.volTubo"), r3(C.tubos * algInsParam(m, "cep.volTubo"))],
    ["Total de cultivo", "", "", r3(C.litros)], ["mL de solución madre", "", "", r3(C.solMadre)], [], ["Producto", "Unidad", "Uso por corrida"]]
    .concat(usados("Cepas")).concat(dosis("Cepas"));
  const fundas = [["Día", "Fundas de producción", "Matrices", "Veces de matrices", "Fundas del día", "Fundas sin silicato (Tt)"].concat(ALG_INS_SOLES_NOM.map(function(n){ return n + " (mL)"; }))]
    .concat(R.dias.map(function(d, i){ return ["Día " + (i + 1), d.prod, d.matrices, d.veces, d.fundas, d.fundasTt].concat(d.sol.map(r3)); }))
    .concat([["Totales", "", "", "", R.fundas, ""].concat(R.sol.map(r3)), [], ["Producto", "Unidad", "Uso por corrida"]])
    .concat(usados("Fundas")).concat(dosis("Fundas"));
  const nomMas = ALG_INS_MAS_TN.map(function(k){ const p = ALG_INS_PRODUCTOS.filter(function(x){ return x.k === k; })[0]; return p.p + " (" + p.u + ")"; });
  const masivos = [["Día", "Masivos Tw", "Masivos Tt", "Toneladas", "Parte Tw (%)"].concat(nomMas)]
    .concat(R.dias.map(function(d, i){ return ["Día " + (i + 1), d.tw, d.tt, d.tn, Math.round(d.partTw * 1000) / 10].concat(ALG_INS_MAS_TN.map(function(k){ return r3(algInsParam(m, "mas." + k) * d.tn * (k === "metasilicato" ? d.partTw : 1)); })); }))
    .concat([["Totales", "", "", r3(R.tnMasivos), ""].concat(ALG_INS_MAS_TN.map(function(k){ return r3(R.bloques.Masivos[k]); })), [], ["Producto", "Unidad", "Uso por corrida"]])
    .concat(usados("Masivos")).concat(dosis("Masivos"));
  const premasivos = [["Día", "Premasivos", "Toneladas", "Parte Tw (%)"].concat(nomMas)]
    .concat(R.dias.map(function(d, i){ return ["Día " + (i + 1), d.pm, d.tnPm, Math.round(d.partTw * 1000) / 10].concat(ALG_INS_MAS_TN.map(function(k){ return r3(algInsParam(m, "mas." + k) * d.tnPm * (k === "metasilicato" ? d.partTw : 1)); })); }))
    .concat([["Totales", "", r3(R.tnPremasivos), ""].concat(ALG_INS_MAS_TN.map(function(k){ return r3(R.bloques.Premasivos[k]); })), [], ["Producto", "Unidad", "Uso por corrida"]])
    .concat(usados("Premasivos")).concat([[], ["Dosis: las mismas por tonelada que Masivos (ver su hoja)."]]);
  const pbr = [["Toneladas de PBR", R.pbrTn, "Tn"], ["Fotobiorreactores", R.pbrN, ""], [], ["Producto", "Unidad", "Uso por corrida"]]
    .concat(usados("PBR")).concat(dosis("PBR"));
  return { Resumen: resumen, Cepas: cepas, Fundas: fundas, Masivos: masivos, Premasivos: premasivos, PBR: pbr };
}
// ── fin del modelo de Insumos de Algas ──
export {
  ALG_INS_SHEET, ALG_INS_HEADERS, ALG_INS_TECNICOS, algInsTecnicoValido, ALG_INS_BLOQUES, ALG_INS_PRODUCTOS, ALG_INS_DIA, ALG_INS_DATOS, ALG_INS_DIAS_DEF, ALG_INS_PARAMS,
  ALG_INS_DOSIS_MOD, algInsParamsExcel, algInsDosisPrevias, algInsDato,
  ALG_INS_EXCEL_VARIAS_CAB, algInsNum, algInsFechaValida, algInsFechaIso, algInsModulosTxt, algInsParam, algInsNuevo, algInsDiaVacio,
  algInsDiaCalc, algInsCalcular, algInsBuildRows, buildAlgInsPayload, algInsValidar, algInsDesdeHoja, algInsResumenHoja, algInsEnRango,
  algInsExcelVarias, algInsExcelCorrida, ALG_INS_BIT_DIAS, algInsDelUltimoMes, algInsHasta, algInsPeriodoDias, algInsPeriodoTxt, algInsParamsMigrar, algInsParamsDef, algInsParamsAlDia, algInsParamsDe, algInsEsDeAntes, ALG_INS_GRADOS, algInsGrado, ALG_INS_SOLES_NOM, algInsDiasUsados, algInsFechaDmy, algInsModulosDe, algInsTxt,
};
