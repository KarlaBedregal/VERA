#!/usr/bin/env node
// ============================================================
// gen_pabellon.js — Convierte el Excel descriptivo de un pabellón
// (formato de data/pabellon-PLANTILLA.xlsx) en:
//   · demo/js/datos.js          pabellones precargados de la demo
//   · model/<Clase>.vdmpp       instancia VDM++ (subclase de Pabellon)
// Usa el MISMO lector que la demo (demo/js/excel.js), así la demo y el
// modelo formal siempre ven el mismo grafo.
//
// Uso:
//   node tools/gen_pabellon.js
//       regenera demo/js/datos.js (referencia + sistemas) y
//       model/PabellonSistemas.vdmpp desde data/pabellon-sistemas.xlsx
//   node tools/gen_pabellon.js data/otro.xlsx PabellonOtro
//       solo escribe model/PabellonOtro.vdmpp
// ============================================================
"use strict";
const fs = require("fs");
const path = require("path");

const RAIZ = path.join(__dirname, "..");
global.window = global;
const XLSX = require(path.join(RAIZ, "demo/lib/xlsx.full.min.js"));
require(path.join(RAIZ, "demo/js/excel.js"));
const EXCEL = global.EXCEL;

// Pabellones que trae la demo (clave → archivo, nombre visible)
const PRESETS = [
  { clave: "referencia", archivo: "data/pabellon-referencia.xlsx", nombre: "Referencia (2 escaleras, mínimos A.130)" },
  { clave: "sistemas", archivo: "data/pabellon-sistemas.xlsx", nombre: "Pabellón de Sistemas, UNSA (1 escalera)" },
];

function leer(archivo, nombre) {
  const wb = XLSX.read(fs.readFileSync(path.join(RAIZ, archivo)));
  const r = EXCEL.leerLibro(XLSX, wb, { nombre, fuente: archivo });
  r.avisos.forEach((a) => console.warn("  aviso (" + archivo + "): " + a));
  return r;
}

// ---------- VDM++ ----------
const real = (x) => (Number.isInteger(x) ? x.toFixed(2) : String(+x.toFixed(2)));
const esc = (s) => String(s).replace(/[\r\n]/g, " ");

function vdm(clase, archivo, r) {
  const d = r.datos, s = r.resumen;
  const nodosOrden = [...d.nodos.filter((n) => n.tipo === "SALIDA"), ...d.nodos.filter((n) => n.tipo !== "SALIDA")];
  const L = [];
  L.push("-- ============================================================");
  L.push("-- " + clase + ".vdmpp");
  L.push("-- GENERADO por tools/gen_pabellon.js desde " + archivo + " — NO editar a mano.");
  L.push("-- Para cambiar el pabellón: editar el Excel y volver a correr");
  L.push("--   node tools/gen_pabellon.js" + (clase === "PabellonSistemas" ? "" : " " + archivo + " " + clase));
  L.push("--");
  L.push("-- " + s.pisos + " pisos, " + s.aulas + " aulas, " + s.escaleras + " escalera(s), " + s.salidas + " salida(s), " +
         s.personas + " personas.");
  L.push("-- Medidas: " + s.medidos + " medidas en campo, " + s.supuestos +
         " supuestas (celda vacía → mínimo A.130 o el valor de otro elemento igual).");
  L.push("-- Convención de IDs: la misma de PabellonUNSA.vdmpp.");
  L.push("-- ============================================================");
  L.push("class " + clase + " is subclass of Pabellon");
  L.push("");
  L.push("operations");
  L.push("");
  L.push("  public inicializar: () ==> ()");
  L.push("  inicializar() ==");
  L.push("  (");
  const cuerpo = [];
  for (const n of nodosOrden)
    cuerpo.push("    agregarNodo(mk_Tipos`Nodo(" + n.id + ", <" + n.tipo + ">, " + n.piso + "))   -- " + esc(n.label));
  for (const t of d.tramos) {
    const f = t.fuente || {};
    cuerpo.push("    agregarTramo(mk_Tipos`Tramo(" + t.id + ", " + t.origen + ", " + t.destino + ", <" + t.tipo + ">, " +
                real(t.ancho) + ", " + real(t.largo) + ", <HABILITADO>))   -- " + esc(t.nombre || "") +
                " [ancho " + (f.ancho || "?") + ", largo " + (f.largo || "?") + "]");
  }
  // separador ';' entre sentencias (no después de la última)
  cuerpo.forEach((c, i) => {
    if (i === cuerpo.length - 1) { L.push(c); return; }
    const k = c.indexOf("   -- ");
    L.push(k < 0 ? c + ";" : c.slice(0, k) + ";" + c.slice(k));
  });
  L.push("  )");
  L.push("  post card dom nodos = " + d.nodos.length + " and");
  L.push("       card dom tramos = " + d.tramos.length + " and");
  L.push("       card Tipos`salidasDe(nodos) = " + s.salidas + ";");
  L.push("");
  L.push("  -- Ocupación de cada aula según el Excel (vacío → 30).");
  L.push("  public ocupacionEstandar: () ==> map Tipos`NodoId to nat");
  L.push("  ocupacionEstandar() ==");
  const occ = d.nodos.filter((n) => n.tipo === "AULA").map((n) => n.id + " |-> " + n.personas);
  L.push("    return {" + occ.join(", ") + "};");
  L.push("");
  L.push("end " + clase);
  return L.join("\n") + "\n";
}

// ---------- demo ----------
function datosJs(lista) {
  const obj = {};
  for (const p of lista) obj[p.clave] = Object.assign(p.r.datos, { clave: p.clave });
  return "// GENERADO por tools/gen_pabellon.js desde los Excel de data/ — NO editar a mano.\n" +
         "// Pabellones precargados de la demo. Se puede cargar otro con el botón 'Cargar pabellón'.\n" +
         "window.PABELLONES = " + JSON.stringify(obj, null, 1) + ";\n" +
         "window.DATOS = window.PABELLONES." + lista[0].clave + ";\n";
}

function escribir(rel, texto) {
  fs.writeFileSync(path.join(RAIZ, rel), texto, "utf8");
  console.log("escrito " + rel);
}

const args = process.argv.slice(2);
if (args.length >= 2) {
  const r = leer(args[0], args[1]);
  escribir("model/" + args[1] + ".vdmpp", vdm(args[1], args[0], r));
} else {
  const lista = PRESETS.map((p) => Object.assign({}, p, { r: leer(p.archivo, p.nombre) }));
  escribir("demo/js/datos.js", datosJs(lista));
  escribir("model/PabellonSistemas.vdmpp", vdm("PabellonSistemas", PRESETS[1].archivo, lista[1].r));
}
