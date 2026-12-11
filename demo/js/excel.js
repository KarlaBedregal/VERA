// ============================================================
// excel.js — Lee un Excel/CSV que DESCRIBE un pabellón y arma el
// grafo de VERA (nodos y tramos) que usan la demo y el generador
// de VDM++ (tools/gen_pabellon.js). No dibuja ni calcula rutas.
//
// FORMATO (una fila por elemento real; columnas en cualquier orden,
// se reconocen por su nombre: "ancho", "ancho_m (A.130)", "Ancho (m)"…):
//
//   tipo      AULA | ESCALERA | PASILLO | SALIDA   (también PUERTA de
//             aula/salida, SALON, GRADA, CORREDOR…)
//   piso      0 = planta baja, 1, 2…   ("PB" también vale)
//   nombre    "Aula 201", "Escalera A", "Puerta principal"…
//   ancho_m   ancho libre (puerta del aula, escalera, pasillo, puerta de salida)
//   largo_m   distancia que se camina en ese elemento:
//               AULA     puerta del aula → eje del pasillo
//               PASILLO  centro del pasillo → boca de la escalera
//               ESCALERA de un piso al de abajo (los dos tramos + descanso)
//               SALIDA   pasillo de planta baja → afuera
//   personas  ocupantes del aula (solo AULA)
//   escalera  (opcional, en PASILLO) a qué escalera lleva, si hay varias
//
// TIPOLOGÍA que se puede describir: pasillo con aulas a los lados en cada
// piso, una o más escaleras que bajan piso a piso y salidas en planta baja.
//
// Celda vacía → se SUPONE un valor y queda marcado como "supuesto":
//   ancho → mínimo de la Norma A.130 (puerta 1.00, escalera 1.20, pasillo 2.40)
//   largo → el de otro elemento igual ya medido; si no hay, referencia
//   personas → 30
//
// IDs: los mismos que la convención de PabellonUNSA.vdmpp, así el Excel
// del pabellón de referencia reproduce exactamente el modelo verificado.
//   aula k del piso f → f·100 + k        puerta  → 3000 + f·100 + k
//   pasillo del piso f → f·100 + 50       salida k → 90 + k, puerta 4090 + k
//   escalera s en el piso f (descanso) → f·100 + 60 + s
//   tramo pasillo→escalera → 1000 + f·100 + 60 + s
//   tramo escalera f→f−1   → 2000 + f·100 + 60 + s (llega al descanso de
//                            abajo, o al pasillo en planta baja)
// ============================================================
(function (global) {
  "use strict";

  const ANCHO_A130 = { PUERTA: 1.0, ESCALERA: 1.2, PASILLO: 2.4, SALIDA: 1.0 };
  const LARGO_REF = { PUERTA: 1.0, ESCALERA: 4.0, PASILLO: 6.0, SALIDA: 2.0 };
  const PERSONAS_REF = 30;
  const FACTOR = { PUERTA: 0.005, PASILLO: 0.005, ESCALERA: 0.008 };

  const sinTildes = (s) => String(s == null ? "" : s).normalize("NFD").replace(/[̀-ͯ]/g, "");
  const norm = (s) => sinTildes(s).toLowerCase().trim();

  // ---------- columnas ----------
  const COLUMNAS = {
    tipo: (h) => /^tipo/.test(h),
    piso: (h) => /^(piso|nivel|planta)/.test(h),
    nombre: (h) => /^(nombre|descripcion|detalle|elemento)/.test(h) && !/id\b|_id/.test(h),
    ancho: (h) => /ancho/.test(h),
    largo: (h) => /(largo|longitud|distancia|recorrido)/.test(h),
    personas: (h) => /(personas|ocupa|aforo|alumnos|estudiantes)/.test(h),
    escalera: (h) => /^(escalera|hacia|lleva)/.test(h),
  };

  function buscarCabecera(filas) {
    for (let i = 0; i < Math.min(filas.length, 15); i++) {
      const h = (filas[i] || []).map(norm);
      if (h.some(COLUMNAS.tipo) && h.some(COLUMNAS.piso)) {
        const col = {};
        for (const k in COLUMNAS) col[k] = h.findIndex(COLUMNAS[k]);
        return { fila: i, col };
      }
    }
    return null;
  }

  // ---------- valores ----------
  function numero(v) {
    if (v == null || v === "") return null;
    const n = typeof v === "number" ? v : parseFloat(String(v).replace(",", "."));
    return isFinite(n) && n > 0 ? n : null;
  }
  function piso(v) {
    const s = norm(v);
    if (s === "" ) return null;
    if (/^(pb|planta baja|baja|primer piso|0)/.test(s)) return 0;
    const n = parseInt(s.replace(/[^0-9-]/g, ""), 10);
    return isFinite(n) && n >= 0 ? n : null;
  }
  function tipo(v, nombre) {
    const s = norm(v), n = norm(nombre);
    if (/^(aula|salon|clase|laboratorio|lab)/.test(s)) return "AULA";
    if (/^(escalera|grada)/.test(s)) return "ESCALERA";
    if (/^(pasillo|corredor|hall)/.test(s)) return "PASILLO";
    if (/^(salida|exterior)/.test(s)) return "SALIDA";
    if (/^puerta/.test(s)) return /(salida|exterior|calle)/.test(n) ? "SALIDA" : "AULA";
    return null;
  }
  // Clave de una escalera: "Escalera A: piso 2 -> piso 1" → "A"
  function claveEscalera(texto) {
    const t = sinTildes(texto || "");
    const m = t.match(/(?:escalera|grada)\s+([A-Za-z0-9]+)/i);
    if (m) return m[1].toUpperCase();
    const base = t.split(/[:(]/)[0].replace(/\s*piso.*$/i, "").trim();
    return base ? base.toUpperCase() : "";
  }

  // ---------- lectura ----------
  // filas: matriz [[celda…]…] (SheetJS sheet_to_json con header:1, o CSV).
  // Devuelve { datos, avisos, resumen } o lanza Error con un mensaje claro.
  function leerPabellon(filas, opciones) {
    opciones = opciones || {};
    const cab = buscarCabecera(filas || []);
    if (!cab) throw new Error("No encuentro las columnas 'tipo' y 'piso'. Usa la plantilla data/pabellon-PLANTILLA.xlsx.");
    const c = cab.col, avisos = [];
    const celda = (r, k) => (c[k] >= 0 ? r[c[k]] : null);

    // 1) filas → elementos
    const el = { AULA: [], ESCALERA: [], PASILLO: [], SALIDA: [] };
    for (let i = cab.fila + 1; i < filas.length; i++) {
      const r = filas[i] || [];
      const nombre = celda(r, "nombre");
      if (r.every((v) => v == null || v === "")) continue;
      if (String(r[0] == null ? "" : r[0]).trim().startsWith("#")) continue;
      const tp = tipo(celda(r, "tipo"), nombre);
      if (!tp) { if (norm(celda(r, "tipo"))) avisos.push("Fila " + (i + 1) + ": tipo '" + celda(r, "tipo") + "' no reconocido, se ignora."); continue; }
      const f = piso(celda(r, "piso"));
      if (f == null) { avisos.push("Fila " + (i + 1) + ": falta el piso, se ignora."); continue; }
      // "Aula 2-01 -> pasillo" → "Aula 2-01";  "Pasillo 0 -> salida A (exterior)" → "salida A"
      let nom = nombre == null ? "" : String(nombre).trim();
      const partes = nom.split(/\s*(?:->|→|=>)\s*/);
      if (partes.length > 1) nom = tp === "SALIDA" ? partes[partes.length - 1].replace(/\s*\(.*\)\s*$/, "") : partes[0];
      if (tp === "SALIDA" && /^salida/i.test(nom)) nom = nom.charAt(0).toUpperCase() + nom.slice(1);
      el[tp].push({ fila: i + 1, piso: f, nombre: tp === "PASILLO" ? String(nombre || "").trim() : nom,
                    ancho: numero(celda(r, "ancho")), largo: numero(celda(r, "largo")),
                    personas: numero(celda(r, "personas")), escalera: celda(r, "escalera") });
    }
    if (!el.SALIDA.length) throw new Error("El pabellón necesita al menos una fila de tipo SALIDA.");
    if (!el.AULA.length) throw new Error("No hay ninguna fila de tipo AULA.");

    // 2) escaleras: identidad por nombre, orden de aparición
    const escOrden = [];
    for (const e of el.ESCALERA) {
      e.clave = claveEscalera(e.nombre) || (escOrden.length === 1 ? escOrden[0] : "A");
      if (!escOrden.includes(e.clave)) escOrden.push(e.clave);
      if (e.piso === 0) avisos.push("Fila " + e.fila + ": una escalera en planta baja no baja a ningún lado; indica el piso desde el que baja.");
    }
    const pisos = [...new Set([...el.AULA, ...el.ESCALERA, ...el.PASILLO].map((e) => e.piso).concat([0]))].sort((a, b) => a - b);
    const pisoMax = pisos[pisos.length - 1];
    if (pisoMax > 9) throw new Error("Más de 10 pisos: no soportado.");
    if (escOrden.length > 9) throw new Error("Más de 9 escaleras: no soportado.");
    if (pisoMax > 0 && !escOrden.length) throw new Error("Hay aulas en pisos altos pero ninguna ESCALERA.");

    // 3) valores supuestos
    let medidos = 0, supuestos = 0;
    const primeroMedido = (lista, campo, filtro) => {
      const x = lista.find((e) => e[campo] != null && (!filtro || filtro(e)));
      return x ? x[campo] : null;
    };
    function completar(e, tipoT, lista, filtro) {
      const fuente = {};
      if (e.ancho != null) { fuente.ancho = "medido"; medidos++; }
      else { e.ancho = ANCHO_A130[tipoT]; fuente.ancho = "supuesto"; supuestos++; }
      if (e.largo != null) { fuente.largo = "medido"; medidos++; }
      else {
        const otro = primeroMedido(lista, "largo", filtro);
        e.largo = otro != null ? otro : LARGO_REF[tipoT];
        fuente.largo = "supuesto"; supuestos++;
      }
      e.fuente = fuente;
    }

    const nodos = [], tramos = [];
    const nodo = (id, tp, f, label, extra) => nodos.push(Object.assign({ id, tipo: tp, piso: f, label }, extra || {}));
    const tramo = (id, o, d, tp, e, extra) => tramos.push(Object.assign({
      id, origen: o, destino: d, tipo: tp, ancho: +e.ancho.toFixed(2), largo: +e.largo.toFixed(2),
      capacidad: Math.floor(e.ancho / FACTOR[tp === "SALIDA" ? "PUERTA" : tp] + 1e-9),
      estado: "HABILITADO", fuente: e.fuente, nombre: e.nombre }, extra || {}));
    const pasilloId = (f) => f * 100 + 50;

    // salidas primero (como PabellonUNSA)
    if (el.SALIDA.length > 9) throw new Error("Más de 9 salidas: no soportado.");
    el.SALIDA.forEach((e, k) => {
      if (e.piso !== 0) avisos.push("Fila " + e.fila + ": las salidas se modelan en planta baja (se toma piso 0).");
      completar(e, "SALIDA", el.SALIDA);
      nodo(90 + k + 1, "SALIDA", 0, e.nombre || "Salida " + String.fromCharCode(65 + k), { orden: k });
    });

    for (const f of pisos) {
      // aulas del piso
      const aulas = el.AULA.filter((e) => e.piso === f);
      if (aulas.length > 49) throw new Error("Más de 49 aulas en el piso " + f + ".");
      aulas.forEach((e, k) => {
        completar(e, "PUERTA", el.AULA);
        const id = f * 100 + k + 1;
        const pf = e.personas != null ? "medido" : "supuesto";
        nodo(id, "AULA", f, e.nombre || "A" + f + "-" + String(k + 1).padStart(2, "0"),
             { orden: k, personas: Math.round(e.personas != null ? e.personas : PERSONAS_REF), fuentePersonas: pf });
      });
      // pasillo / vestíbulo
      const filaPas = el.PASILLO.find((e) => e.piso === f);
      nodo(pasilloId(f), "PASO", f, f === 0 ? "Vestíbulo" : "Pasillo P" + f,
           { anchoPasillo: filaPas && filaPas.ancho ? filaPas.ancho : ANCHO_A130.PASILLO });
      // descansos de las escaleras que bajan desde este piso
      if (f > 0) escOrden.forEach((cl, s) => {
        if (el.ESCALERA.some((e) => e.clave === cl && e.piso >= f) || f <= pisoMax)
          nodo(f * 100 + 60 + s + 1, "DESCANSO", f, "Esc. " + (cl.length <= 2 ? cl : cl.charAt(0) + cl.slice(1).toLowerCase()),
               { escalera: cl, orden: s });
      });
    }
    // tramos: puertas de aula
    for (const n of nodos.filter((n) => n.tipo === "AULA")) {
      const e = el.AULA.filter((x) => x.piso === n.piso)[n.orden];
      tramo(3000 + n.piso * 100 + n.orden + 1, n.id, pasilloId(n.piso), "PUERTA", e);
    }
    // tramos: pasillo → escalera y escalera hacia abajo
    for (const f of pisos.filter((f) => f > 0)) {
      escOrden.forEach((cl, s) => {
        const desc = f * 100 + 60 + s + 1;
        // pasillo hacia esta escalera
        let p = el.PASILLO.find((e) => e.piso === f && e.usado == null &&
                 (escOrden.length === 1 || claveEscalera(e.escalera || e.nombre) === cl));
        if (!p) {
          p = { piso: f, nombre: "Pasillo P" + f + " → Esc. " + cl, ancho: null, largo: null, generado: true };
          const mismo = el.PASILLO.find((e) => e.piso === f);
          if (mismo) p.ancho = mismo.ancho;
          avisos.push("No hay fila PASILLO del piso " + f + " hacia la escalera " + cl + ": se supone.");
        }
        p.usado = true;
        completar(p, "PASILLO", el.PASILLO, (e) => claveEscalera(e.escalera || e.nombre) === cl || escOrden.length === 1);
        if (p.generado) { if (p.fuente.ancho === "medido") { p.fuente.ancho = "supuesto"; medidos--; supuestos++; } }
        tramo(1000 + f * 100 + 60 + s + 1, pasilloId(f), desc, "PASILLO", p);
        // escalera que baja de f a f-1
        let e = el.ESCALERA.find((x) => x.clave === cl && x.piso === f);
        if (!e) {
          e = { piso: f, nombre: "Escalera " + cl + " (piso " + f + "→" + (f - 1) + ")", ancho: null, largo: null };
          avisos.push("Falta la Escalera " + cl + " del piso " + f + " al " + (f - 1) + ": se supone igual a otro tramo.");
        }
        completar(e, "ESCALERA", el.ESCALERA, (x) => x.clave === cl);
        const destino = f - 1 === 0 ? pasilloId(0) : (f - 1) * 100 + 60 + s + 1;
        tramo(2000 + f * 100 + 60 + s + 1, desc, destino, "ESCALERA", e, { escalera: cl });
      });
    }
    // tramos: salidas
    nodos.filter((n) => n.tipo === "SALIDA").forEach((n) => {
      const e = el.SALIDA[n.orden];
      tramo(4090 + n.orden + 1, pasilloId(0), n.id, "PUERTA", e);
    });
    for (const p of el.PASILLO) if (!p.usado && p.piso > 0)
      avisos.push("Fila " + p.fila + ": el PASILLO no se pudo asociar a ninguna escalera, se ignora.");

    const ancho0 = el.PASILLO.find((e) => e.piso === 0);
    const datos = {
      meta: {
        proyecto: "VERA",
        pabellon: opciones.nombre || "pabellón cargado",
        fuente_medidas: opciones.fuente || "Excel",
        medidos, supuestos,
        anchoPasilloPB: ancho0 && ancho0.ancho ? ancho0.ancho : null,
      },
      ocupacionDefault: PERSONAS_REF,
      nodos, tramos,
    };
    const resumen = {
      pisos: pisos.length, aulas: el.AULA.length, escaleras: escOrden.length, salidas: el.SALIDA.length,
      personas: nodos.filter((n) => n.tipo === "AULA").reduce((s, n) => s + n.personas, 0),
      medidos, supuestos,
    };
    return { datos, avisos, resumen };
  }

  // Lee un archivo ya convertido por SheetJS (workbook) → elige la primera
  // hoja que tenga columnas 'tipo' y 'piso'.
  function leerLibro(XLSX, wb, opciones) {
    for (const nombre of wb.SheetNames) {
      const filas = XLSX.utils.sheet_to_json(wb.Sheets[nombre], { header: 1, blankrows: false, defval: null });
      if (buscarCabecera(filas)) return leerPabellon(filas, opciones);
    }
    throw new Error("Ninguna hoja tiene las columnas 'tipo' y 'piso'.");
  }

  // CSV simple (coma o punto y coma); ignora líneas que empiezan con '#'
  function leerCSV(texto, opciones) {
    const lineas = texto.split(/\r?\n/).filter((l) => l.trim() && !l.trim().startsWith("#"));
    const sep = (lineas[0] || "").includes(";") ? ";" : ",";
    return leerPabellon(lineas.map((l) => l.split(sep)), opciones);
  }

  global.EXCEL = { leerPabellon, leerLibro, leerCSV, claveEscalera, ANCHO_A130, LARGO_REF };
})(typeof window !== "undefined" ? window : globalThis);
