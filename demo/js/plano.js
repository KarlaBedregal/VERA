// ============================================================
// plano.js — Geometría del pabellón en METROS (vista de planta).
// NO dibuja ni calcula rutas: traduce el grafo de VERA (nodos y
// tramos de datos.js) a un plano arquitectónico y a recorridos
// (waypoints) que siguen las personas de la simulación.
//
// Piso tipo (36 m × 9.4 m), igual en los 3 pisos:
//   y = 0 … 7    aulas (4 por piso, 7.5 m de frente) y núcleo de escaleras
//   y = 7 … 9.4  pasillo (su ancho sale de los datos: 2.40 m)
//   piso 0: vestíbulo (x 14–22, hasta y = 13) con las 2 salidas al sur,
//           y afuera el punto de reunión.
// Escaleras de 2 tramos con descanso: se BAJA por el carril izquierdo,
// se gira en el descanso y se LLEGA al piso de abajo por el derecho.
// Los anchos de puertas, escaleras y pasillo salen de DATOS: si se
// cargan las medidas reales (Excel), el plano cambia con ellas.
// Las LONGITUDES del plano son de referencia (Fase 6: alinearlas
// con las medidas reales).
// ============================================================
(function (global) {
  "use strict";

  const ANCHO = 36;                       // m
  const Y_PASILLO = 7;                    // borde norte del pasillo
  const AULAS_X = [[0, 7.5], [7.5, 15], [21, 28.5], [28.5, 36]];
  const PUERTA_X = [5.6, 13.6, 22.4, 30.4];
  const ESC_X0 = { A: 15.2, B: 18.3 };    // borde oeste de cada caja de escalera
  const ESC_Y0 = 2.0;                     // borde norte (descanso)
  const LOBBY = { x0: 14, x1: 22, y1: 13 };
  const REUNION = { x0: 9, x1: 27, y0: 14.6, y1: 16.6 };
  const R = 0.22;                         // radio de una persona (m)

  let geo = null;

  // ---------- construcción a partir del grafo ----------
  function construir(pab) {
    const nodos = Object.values(pab.nodos), tramos = Object.values(pab.tramos);
    const g = { aulas: {}, esc: {}, salidas: {}, pasos: {}, pisos: [] };
    const pas = tramos.find((t) => t.tipo === "PASILLO");
    g.anchoPasillo = pas ? pas.ancho : 2.4;
    g.yc = Y_PASILLO + g.anchoPasillo / 2;          // eje del pasillo
    g.ySur = Y_PASILLO + g.anchoPasillo;            // muro sur del pasillo
    g.pisos = [...new Set(nodos.map((n) => n.piso))].sort((a, b) => b - a);

    // Aulas: por piso, de oeste a este según su x en el esquema
    for (const f of g.pisos) {
      const aulas = nodos.filter((n) => n.tipo === "AULA" && n.piso === f).sort((a, b) => a.x - b.x);
      aulas.forEach((n, k) => {
        const kk = Math.min(k, 3);
        const puerta = tramos.find((t) => t.origen === n.id && t.tipo === "PUERTA");
        g.aulas[n.id] = {
          id: n.id, f, label: n.label, x0: AULAS_X[kk][0], x1: AULAS_X[kk][1],
          px: PUERTA_X[kk], pw: puerta ? puerta.ancho : 1.0, tramo: puerta ? puerta.id : null,
        };
      });
    }
    // Escaleras: cada DESCANSO es la boca de una escalera en su piso
    for (const n of nodos.filter((n) => n.tipo === "DESCANSO")) {
      const letra = /B\s*$/i.test(n.label) ? "B" : "A";
      const baja = tramos.find((t) => t.origen === n.id && t.tipo === "ESCALERA");
      const w = baja ? baja.ancho : 1.2;
      const x0 = ESC_X0[letra];
      g.esc[n.id] = { id: n.id, f: n.piso, letra, w, x0, xL: x0 + w / 2, xR: x0 + w + 0.1 + w / 2,
                      x1: x0 + 2 * w + 0.1, cx: x0 + w + 0.05 };
    }
    // Planta baja: las escaleras llegan aunque no haya DESCANSO en piso 0
    g.escPorLetra = {};
    Object.values(g.esc).forEach((e) => (g.escPorLetra[e.letra] = e));
    // Salidas
    const sal = nodos.filter((n) => n.tipo === "SALIDA").sort((a, b) => a.x - b.x);
    const xs = sal.length === 1 ? [18] : sal.map((_, k) => 16.4 + (k * 3.2) / Math.max(1, sal.length - 1));
    sal.forEach((n, k) => {
      const t = tramos.find((tt) => tt.destino === n.id);
      g.salidas[n.id] = { id: n.id, label: n.label, letra: /B\s*$/i.test(n.label) ? "B" : "A",
                          x: xs[k], w: t ? t.ancho : 1.0, tramo: t ? t.id : null };
    });
    // PASO: pasillos (pisos altos) y vestíbulo (piso 0)
    for (const n of nodos.filter((n) => n.tipo === "PASO")) {
      g.pasos[n.id] = { id: n.id, f: n.piso, vestibulo: n.piso === 0,
                        x: 18, y: n.piso === 0 ? 10.8 : g.yc };
    }
    g.tramos = pab.tramos;
    g.nodos = pab.nodos;
    geo = g;
    return g;
  }

  // ---------- asientos ----------
  function asientos(aulaId, n) {
    const a = geo.aulas[aulaId], res = [];
    const cols = 6, filas = Math.max(1, Math.ceil(n / cols));
    const x0 = a.x0 + 0.95, x1 = a.x1 - 0.95, y0 = 2.1, y1 = 6.1;
    const dy = filas > 1 ? Math.min(0.95, (y1 - y0) / (filas - 1)) : 0;
    for (let i = 0; i < n; i++) {
      const c = i % cols, r = Math.floor(i / cols);
      res.push({ x: x0 + (c * (x1 - x0)) / (cols - 1), y: y0 + r * dy });
    }
    return res;
  }

  // ---------- recorridos ----------
  const P = (x, y, f, zona, extra) => Object.assign({ x, y, f, zona, gate: null }, extra || {});
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // Puntos para recorrer el tramo t desde su ORIGEN hasta su DESTINO.
  // off ∈ [-1, 1]: carril lateral propio de cada persona.
  function adelante(t, off) {
    const o = geo.nodos[t.origen], d = geo.nodos[t.destino];
    const yl = geo.yc + off * (geo.anchoPasillo / 2 - 0.4);
    if (t.tipo === "PUERTA" && o.tipo === "AULA") {
      const a = geo.aulas[o.id];
      const pts = [P(a.px + off * 0.5, 6.2, a.f, "aula"),
                   P(a.px, Y_PASILLO, a.f, "puerta", { gate: t.id }),
                   P(a.px + off * 0.3, Y_PASILLO + 0.7, a.f, "pasillo"),
                   P(a.px, yl, a.f, "pasillo")];
      // en planta baja, encaminar hacia el vestíbulo sin atravesar muros
      if (geo.pasos[d.id] && geo.pasos[d.id].vestibulo)
        pts.push(P(clamp(a.px, LOBBY.x0 + 0.7, LOBBY.x1 - 0.7), yl, a.f, "pasillo"));
      return pts;
    }
    if (t.tipo === "PASILLO") {                       // pasillo → boca de escalera
      const e = geo.esc[d.id];
      return [P(e.xL, yl, e.f, "pasillo"), P(e.xL, Y_PASILLO + 0.35, e.f, "pasillo")];
    }
    if (t.tipo === "ESCALERA") {                      // baja un piso
      const e = geo.esc[o.id] || geo.escPorLetra.A;
      const fAbajo = d.piso;
      const pts = [P(e.xL, Y_PASILLO - 0.1, e.f, "escalera", { gate: t.id }),
                   P(e.xL, ESC_Y0 + 1.2, e.f, "escalera"),
                   P(e.cx, ESC_Y0 + 0.5, e.f, "descanso"),
                   P(e.xR, ESC_Y0 + 1.2, fAbajo, "escalera"),
                   P(e.xR, Y_PASILLO - 0.1, fAbajo, "escalera"),
                   P(e.xR, Y_PASILLO + 0.45, fAbajo, "pasillo")];
      return pts;
    }
    if (t.tipo === "PUERTA" && d.tipo === "SALIDA") { // vestíbulo → salida → reunión
      const s = geo.salidas[d.id];
      const rx = REUNION.x0 + 0.5 + Math.random() * (REUNION.x1 - REUNION.x0 - 1);
      const ry = REUNION.y0 + 0.4 + Math.random() * (REUNION.y1 - REUNION.y0 - 0.8);
      return [P(s.x + off * 0.6, LOBBY.y1 - 0.8, 0, "vestibulo"),
              P(s.x, LOBBY.y1, 0, "salida", { gate: t.id, salida: true }),
              P(s.x + off * 0.4, LOBBY.y1 + 0.8, 0, "exterior"),
              P(rx, ry, 0, "reunion", { reunion: true })];
    }
    // genérico: línea recta entre anclas
    return [ancla(d.id, off)];
  }

  // Ancla de un nodo (para recorridos en sentido inverso)
  function ancla(nid, off) {
    const n = geo.nodos[nid];
    if (geo.aulas[nid]) { const a = geo.aulas[nid]; return P(a.px, 6.2, a.f, "aula"); }
    if (geo.esc[nid]) { const e = geo.esc[nid]; return P(e.cx, Y_PASILLO + 0.4, e.f, "pasillo"); }
    if (geo.pasos[nid]) { const p = geo.pasos[nid]; return P(p.x, p.vestibulo ? p.y : geo.yc + (off || 0) * 0.6, p.f, "pasillo"); }
    if (geo.salidas[nid]) { const s = geo.salidas[nid]; return P(s.x, LOBBY.y1 + 0.8, 0, "exterior"); }
    return P(18, geo.yc, n ? n.piso : 0, "pasillo");
  }

  // Waypoints de una ruta de nodos, desde el tramo `desde` (índice) en adelante.
  // Cada punto lleva `seg` = índice del tramo de la ruta al que pertenece.
  // En sentido inverso (pasillo recorrido al revés) no hay compuertas.
  function recorrido(pab, ruta, desde, off) {
    const out = [];
    for (let i = desde || 0; i < ruta.length - 1; i++) {
      const u = ruta[i], v = ruta[i + 1];
      let t = pab.getTramoEntre(u, v), pts;
      if (t) pts = adelante(t, off);
      else {
        t = pab.getTramoEntre(v, u);
        if (!t) continue;
        pts = adelante(t, off).reverse().map((p) => Object.assign({}, p, { gate: null, reunion: false, salida: false }));
        pts.shift();                                  // el primer punto era el destino original
        pts.push(ancla(v, off));
      }
      pts.forEach((p) => out.push(Object.assign({}, p, { seg: i })));
    }
    return out;
  }

  // ---------- zonas transitables (para no atravesar muros) ----------
  function caminable(f, x, y) {
    const g = geo, r = R;
    // pasillo
    if (x > 0.2 + r && x < ANCHO - 0.2 - r && y > Y_PASILLO + 0.08 && y < g.ySur - 0.1 - r) return true;
    // aulas del piso
    for (const id in g.aulas) {
      const a = g.aulas[id];
      if (a.f !== f) continue;
      if (x > a.x0 + 0.12 + r && x < a.x1 - 0.12 - r && y > 0.2 + r && y < Y_PASILLO - 0.08) return true;
      if (Math.abs(x - a.px) < a.pw / 2 - 0.12 && y > Y_PASILLO - 0.6 && y < Y_PASILLO + 0.6) return true;
    }
    // escaleras (cajas iguales en todos los pisos)
    for (const L of ["A", "B"]) {
      const e = g.escPorLetra[L];
      if (!e) continue;
      if (x > e.x0 + 0.05 && x < e.x1 - 0.05 && y > ESC_Y0 + 0.1 && y < Y_PASILLO + 0.5) return true;
    }
    if (f === 0) {
      if (x > LOBBY.x0 + 0.1 + r && x < LOBBY.x1 - 0.1 - r && y > g.ySur - 0.6 && y < LOBBY.y1 - 0.1) return true;
      for (const id in g.salidas) {
        const s = g.salidas[id];
        if (Math.abs(x - s.x) < s.w / 2 - 0.1 && y > LOBBY.y1 - 0.6 && y < LOBBY.y1 + 0.6) return true;
      }
      if (x > 1 && x < ANCHO - 1 && y > LOBBY.y1 + 0.15 && y < REUNION.y1 + 0.6) return true;
    }
    return false;
  }

  // ---------- zonas clicables (bloquear / rehabilitar) ----------
  // Cada zona: { tid, f, x0, y0, x1, y1 } en metros.
  function zonas(pab) {
    const z = [], g = geo;
    for (const t of Object.values(pab.tramos)) {
      const o = pab.nodos[t.origen], d = pab.nodos[t.destino];
      if (t.tipo === "PUERTA" && g.aulas[o.id]) {
        const a = g.aulas[o.id];
        z.push({ tid: t.id, f: a.f, x0: a.px - 0.9, x1: a.px + 0.9, y0: Y_PASILLO - 0.5, y1: Y_PASILLO + 0.5 });
      } else if (t.tipo === "PASILLO" && g.esc[d.id]) {
        const e = g.esc[d.id];
        z.push({ tid: t.id, f: e.f, x0: e.x0, x1: e.x1, y0: Y_PASILLO + 0.05, y1: g.ySur - 0.05 });
      } else if (t.tipo === "ESCALERA" && g.esc[o.id]) {
        const e = g.esc[o.id];
        z.push({ tid: t.id, f: e.f, x0: e.x0, x1: e.cx, y0: ESC_Y0 + 1, y1: Y_PASILLO, carril: "L" });
        z.push({ tid: t.id, f: d.piso, x0: e.cx, x1: e.x1, y0: ESC_Y0 + 1, y1: Y_PASILLO, carril: "R" });
      } else if (t.tipo === "PUERTA" && g.salidas[d.id]) {
        const s = g.salidas[d.id];
        z.push({ tid: t.id, f: 0, x0: s.x - 0.9, x1: s.x + 0.9, y0: LOBBY.y1 - 0.6, y1: LOBBY.y1 + 0.6 });
      }
    }
    return z;
  }

  // Nombre legible de un tramo (para tooltip y narración)
  function nombreTramo(pab, t) {
    const o = pab.nodos[t.origen], d = pab.nodos[t.destino];
    if (t.tipo === "PUERTA" && o.tipo === "AULA") return "Puerta del aula " + o.label;
    if (t.tipo === "PUERTA" && d.tipo === "SALIDA") return d.label;
    if (t.tipo === "PASILLO") return "Pasillo piso " + o.piso + " → Escalera " + (geo.esc[d.id] || {}).letra;
    if (t.tipo === "ESCALERA") return "Escalera " + (geo.esc[o.id] || {}).letra + " (piso " + o.piso + "→" + d.piso + ")";
    return t.tipo + " " + t.id;
  }

  // Descripción corta de una ruta: "Escalera A → Salida B"
  function describirRuta(pab, ruta) {
    if (!ruta) return "sin ruta";
    const partes = [];
    for (let i = 0; i < ruta.length - 1; i++) {
      const t = pab.getTramoEntre(ruta[i], ruta[i + 1]);
      if (t && t.tipo === "ESCALERA") {
        const L = "Escalera " + (geo.esc[t.origen] || {}).letra;
        if (partes[partes.length - 1] !== L) partes.push(L);
      }
    }
    const s = pab.nodos[ruta[ruta.length - 1]];
    partes.push(s ? s.label : "salida");
    return partes.join(" → ");
  }

  global.PLANO = {
    ANCHO, Y_PASILLO, AULAS_X, ESC_Y0, LOBBY, REUNION, R,
    construir, asientos, recorrido, caminable, zonas, nombreTramo, describirRuta,
    get geo() { return geo; },
  };
})(typeof window !== "undefined" ? window : globalThis);
