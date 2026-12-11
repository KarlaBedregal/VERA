// ============================================================
// plano.js — Geometría del pabellón en METROS (vista de planta).
// NO dibuja ni calcula rutas: traduce el grafo de VERA (nodos y
// tramos de DATOS, que salen del Excel) a un plano arquitectónico y
// a recorridos (waypoints) que siguen las personas de la simulación.
//
// La planta se CALCULA a partir del grafo (cualquier cantidad de
// pisos, aulas, escaleras y salidas):
//   y = 0 … 7      aulas (7.5 m de frente) y cajas de escalera
//   y = 7 … 7+a    pasillo (a = ancho del PASILLO en los datos)
//   piso 0: vestíbulo al sur del pasillo con las salidas, y afuera
//           el punto de reunión.
//   x: aulas y escaleras en fila. Cada escalera va en el hueco entre
//      aulas cuya distancia al centro del pasillo se acerca más al
//      largo del tramo PASILLO (centro del pasillo → escalera).
//   Profundidad de la caja de escalera ≈ largo de la ESCALERA / 2;
//   profundidad del vestíbulo ≈ largo de la SALIDA.
// Escaleras de 2 tramos con descanso: se BAJA por el carril izquierdo,
// se gira en el descanso y se LLEGA al piso de abajo por el derecho.
// ============================================================
(function (global) {
  "use strict";

  const Y_PASILLO = 7;                    // borde norte del pasillo (fondo de las aulas)
  const W_AULA = 7.5;                     // frente de un aula (m)
  const MARGEN_ESC = 0.3;                 // muro a cada lado de la caja de escalera
  const R = 0.22;                         // radio de una persona (m)

  let geo = null;

  const largoDe = (tramos, filtro, def) => {
    const t = tramos.find(filtro);
    return t ? t.largo : def;
  };

  // ---------- construcción a partir del grafo ----------
  function construir(pab) {
    const nodos = Object.values(pab.nodos), tramos = Object.values(pab.tramos);
    const g = { aulas: {}, esc: {}, cajas: [], salidas: {}, pasos: {}, pisos: [] };
    const pas = tramos.find((t) => t.tipo === "PASILLO");
    g.anchoPasillo = pas ? pas.ancho : 2.4;
    g.yc = Y_PASILLO + g.anchoPasillo / 2;          // eje del pasillo
    g.ySur = Y_PASILLO + g.anchoPasillo;            // muro sur del pasillo
    g.pisos = [...new Set(nodos.map((n) => n.piso))].sort((a, b) => b - a);
    g.pisoMax = g.pisos[0];
    const orden = (n) => (n.orden != null ? n.orden : n.x || 0);

    // --- escaleras (una "caja" por escalera, igual en todos los pisos) ---
    const claveDe = (n) => n.escalera || (/([A-Z0-9]+)\s*$/i.exec(n.label) || [, "A"])[1];
    const desc = nodos.filter((n) => n.tipo === "DESCANSO");
    const claves = [];
    desc.sort((a, b) => orden(a) - orden(b)).forEach((n) => { const k = claveDe(n); if (!claves.includes(k)) claves.push(k); });
    claves.forEach((k, s) => {
      const ids = desc.filter((n) => claveDe(n) === k).map((n) => n.id);
      const baja = tramos.filter((t) => t.tipo === "ESCALERA" && ids.includes(t.origen));
      const w = baja.length ? Math.max(...baja.map((t) => t.ancho)) : 1.2;
      const lEsc = baja.length ? baja[0].largo : 8;
      const lPas = largoDe(tramos, (t) => t.tipo === "PASILLO" && ids.includes(t.destino), 6);
      const prof = Math.max(3, Math.min(6, lEsc / 2));           // profundidad de la caja
      g.cajas.push({ clave: k, orden: s, w, lPas, y0: Y_PASILLO - prof, ancho: 2 * w + 0.1, ids,
                     letra: k.length <= 2 ? k : k.charAt(0) + k.slice(1).toLowerCase() });
    });

    // --- fila de aulas: N = máximo de aulas por piso ---
    const porPiso = {};
    for (const f of g.pisos) porPiso[f] = nodos.filter((n) => n.tipo === "AULA" && n.piso === f).sort((a, b) => orden(a) - orden(b));
    const N = Math.max(1, ...g.pisos.map((f) => porPiso[f].length));
    const bloque = (c) => c.ancho + 2 * MARGEN_ESC;
    g.ANCHO = N * W_AULA + g.cajas.reduce((s, c) => s + bloque(c), 0);
    const xm = g.ANCHO / 2;

    // Ubicar cada escalera en el hueco (0…N) que mejor respeta su distancia
    // al centro del pasillo (la 1.ª hacia el oeste, la 2.ª hacia el este…).
    const huecos = [];                                  // índice de hueco por caja
    const posiciones = () => {
      // recorre la fila: aulas y cajas en el orden dado por `huecos`
      const xs = { aulas: [], cajas: [] };
      let x = 0;
      for (let k = 0; k <= N; k++) {
        g.cajas.forEach((c, i) => { if (huecos[i] === k) { xs.cajas[i] = x + MARGEN_ESC; x += bloque(c); } });
        if (k < N) { xs.aulas.push(x); x += W_AULA; }
      }
      return xs;
    };
    g.cajas.forEach((c, i) => {
      const signo = g.cajas.length === 1 ? -1 : (i % 2 === 0 ? -1 : 1);
      const objetivo = xm + signo * c.lPas;
      let mejor = 0, err = Infinity;
      for (let k = 0; k <= N; k++) {
        huecos[i] = k;
        const p = posiciones();
        const e = Math.abs(p.cajas[i] + c.ancho / 2 - objetivo);
        if (e < err - 1e-9) { err = e; mejor = k; }
      }
      huecos[i] = mejor;
    });
    const pos = posiciones();
    g.cajas.forEach((c, i) => {
      c.x0 = pos.cajas[i]; c.x1 = c.x0 + c.ancho;
      c.xL = c.x0 + c.w / 2; c.xR = c.x0 + c.w + 0.1 + c.w / 2; c.cx = c.x0 + c.w + 0.05;
    });
    g.ranuras = pos.aulas.map((x) => [x, x + W_AULA]);   // frentes de aula disponibles

    // Aulas: cada piso ocupa las primeras ranuras de oeste a este
    for (const f of g.pisos) {
      porPiso[f].forEach((n, k) => {
        const [x0, x1] = g.ranuras[Math.min(k, N - 1)];
        const puerta = tramos.find((t) => t.origen === n.id && t.tipo === "PUERTA");
        g.aulas[n.id] = { id: n.id, f, label: n.label, x0, x1, px: x1 - 1.9,
                          pw: puerta ? puerta.ancho : 1.0, tramo: puerta ? puerta.id : null };
      });
    }
    // Descansos: caja de su escalera en cada piso
    for (const n of desc) {
      const c = g.cajas.find((cc) => cc.ids.includes(n.id));
      g.esc[n.id] = Object.assign({ id: n.id, f: n.piso }, c);
    }

    // --- planta baja: vestíbulo y salidas ---
    const sal = nodos.filter((n) => n.tipo === "SALIDA").sort((a, b) => orden(a) - orden(b));
    const lSal = Math.max(...sal.map((n) => largoDe(tramos, (t) => t.destino === n.id, 2)));
    const anchoLobby = Math.min(g.ANCHO - 2, Math.max(8, sal.length * 4.2 + 1.6));
    g.LOBBY = { x0: xm - anchoLobby / 2, x1: xm + anchoLobby / 2, y1: Math.max(g.ySur + 3.6, g.yc + Math.min(lSal, 14)) };
    sal.forEach((n, k) => {
      const t = tramos.find((tt) => tt.destino === n.id);
      g.salidas[n.id] = { id: n.id, label: n.label, orden: k, letra: String.fromCharCode(65 + k),
                          x: g.LOBBY.x0 + ((k + 1) * anchoLobby) / (sal.length + 1),
                          w: t ? t.ancho : 1.0, tramo: t ? t.id : null };
    });
    const rw = Math.min(g.ANCHO - 2, 18);
    g.REUNION = { x0: xm - rw / 2, x1: xm + rw / 2, y0: g.LOBBY.y1 + 1.6, y1: g.LOBBY.y1 + 3.6 };
    g.yExterior = g.REUNION.y1 + 0.6;

    for (const n of nodos.filter((n) => n.tipo === "PASO")) {
      g.pasos[n.id] = { id: n.id, f: n.piso, vestibulo: n.piso === 0,
                        x: xm, y: n.piso === 0 ? (g.ySur + g.LOBBY.y1) / 2 : g.yc };
    }
    // muros divisorios (x) entre aulas y cajas, para dibujar tabiques y columnas
    const xsMuro = new Set([0, g.ANCHO]);
    g.ranuras.forEach(([a, b]) => { xsMuro.add(+a.toFixed(3)); xsMuro.add(+b.toFixed(3)); });
    g.muros = [...xsMuro].sort((a, b) => a - b);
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

  // Caja de escalera por la que se llega a planta baja (tramo que termina en el pasillo 0)
  function cajaDeTramo(t) {
    return geo.esc[t.origen] || geo.cajas[0];
  }

  // Puntos para recorrer el tramo t desde su ORIGEN hasta su DESTINO.
  // off ∈ [-1, 1]: carril lateral propio de cada persona.
  function adelante(t, off) {
    const o = geo.nodos[t.origen], d = geo.nodos[t.destino];
    const yl = geo.yc + off * (geo.anchoPasillo / 2 - 0.4);
    const L = geo.LOBBY;
    if (t.tipo === "PUERTA" && o.tipo === "AULA") {
      const a = geo.aulas[o.id];
      const pts = [P(a.px + off * 0.5, 6.2, a.f, "aula"),
                   P(a.px, Y_PASILLO, a.f, "puerta", { gate: t.id }),
                   P(a.px + off * 0.3, Y_PASILLO + 0.7, a.f, "pasillo"),
                   P(a.px, yl, a.f, "pasillo")];
      // en planta baja, encaminar hacia el vestíbulo sin atravesar muros
      if (geo.pasos[d.id] && geo.pasos[d.id].vestibulo)
        pts.push(P(clamp(a.px, L.x0 + 0.7, L.x1 - 0.7), yl, a.f, "pasillo"));
      return pts;
    }
    if (t.tipo === "PASILLO") {                       // pasillo → boca de escalera
      const e = geo.esc[d.id];
      return [P(e.xL, yl, e.f, "pasillo"), P(e.xL, Y_PASILLO + 0.35, e.f, "pasillo")];
    }
    if (t.tipo === "ESCALERA") {                      // baja un piso
      const e = cajaDeTramo(t);
      const fArriba = o.piso, fAbajo = d.piso;
      const pts = [P(e.xL, Y_PASILLO - 0.1, fArriba, "escalera", { gate: t.id }),
                   P(e.xL, e.y0 + 1.2, fArriba, "escalera"),
                   P(e.cx, e.y0 + 0.5, fArriba, "descanso"),
                   P(e.xR, e.y0 + 1.2, fAbajo, "escalera"),
                   P(e.xR, Y_PASILLO - 0.1, fAbajo, "escalera"),
                   P(e.xR, Y_PASILLO + 0.45, fAbajo, "pasillo")];
      // en planta baja: del pie de la escalera hacia el vestíbulo
      if (fAbajo === 0) pts.push(P(clamp(e.xR, L.x0 + 0.7, L.x1 - 0.7), yl, 0, "pasillo"));
      return pts;
    }
    if (t.tipo === "PUERTA" && d.tipo === "SALIDA") { // vestíbulo → salida → reunión
      const s = geo.salidas[d.id], RE = geo.REUNION;
      const rx = RE.x0 + 0.5 + Math.random() * (RE.x1 - RE.x0 - 1);
      const ry = RE.y0 + 0.4 + Math.random() * (RE.y1 - RE.y0 - 0.8);
      return [P(s.x + off * 0.6, L.y1 - 0.8, 0, "vestibulo"),
              P(s.x, L.y1, 0, "salida", { gate: t.id, salida: true }),
              P(s.x + off * 0.4, L.y1 + 0.8, 0, "exterior"),
              P(rx, ry, 0, "reunion", { reunion: true })];
    }
    return [ancla(d.id, off)];
  }

  // Ancla de un nodo (para recorridos en sentido inverso)
  function ancla(nid, off) {
    const n = geo.nodos[nid];
    if (geo.aulas[nid]) { const a = geo.aulas[nid]; return P(a.px, 6.2, a.f, "aula"); }
    if (geo.esc[nid]) { const e = geo.esc[nid]; return P(e.cx, Y_PASILLO + 0.4, e.f, "pasillo"); }
    if (geo.pasos[nid]) { const p = geo.pasos[nid]; return P(p.x, p.vestibulo ? p.y : geo.yc + (off || 0) * 0.6, p.f, "pasillo"); }
    if (geo.salidas[nid]) { const s = geo.salidas[nid]; return P(s.x, geo.LOBBY.y1 + 0.8, 0, "exterior"); }
    return P(geo.ANCHO / 2, geo.yc, n ? n.piso : 0, "pasillo");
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
    const g = geo, r = R, L = g.LOBBY, RE = g.REUNION;
    // pasillo
    if (x > 0.2 + r && x < g.ANCHO - 0.2 - r && y > Y_PASILLO + 0.08 && y < g.ySur - 0.1 - r) return true;
    // aulas del piso
    for (const id in g.aulas) {
      const a = g.aulas[id];
      if (a.f !== f) continue;
      if (x > a.x0 + 0.12 + r && x < a.x1 - 0.12 - r && y > 0.2 + r && y < Y_PASILLO - 0.08) return true;
      if (Math.abs(x - a.px) < a.pw / 2 - 0.12 && y > Y_PASILLO - 0.6 && y < Y_PASILLO + 0.6) return true;
    }
    // escaleras (cajas iguales en todos los pisos)
    for (const e of g.cajas)
      if (x > e.x0 + 0.05 && x < e.x1 - 0.05 && y > e.y0 + 0.1 && y < Y_PASILLO + 0.5) return true;
    if (f === 0) {
      if (x > L.x0 + 0.1 + r && x < L.x1 - 0.1 - r && y > g.ySur - 0.6 && y < L.y1 - 0.1) return true;
      for (const id in g.salidas) {
        const s = g.salidas[id];
        if (Math.abs(x - s.x) < s.w / 2 - 0.1 && y > L.y1 - 0.6 && y < L.y1 + 0.6) return true;
      }
      if (x > 1 && x < g.ANCHO - 1 && y > L.y1 + 0.15 && y < RE.y1 + 0.6) return true;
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
        z.push({ tid: t.id, f: e.f, x0: e.x0, x1: e.cx, y0: e.y0 + 1, y1: Y_PASILLO, carril: "L" });
        z.push({ tid: t.id, f: d.piso, x0: e.cx, x1: e.x1, y0: e.y0 + 1, y1: Y_PASILLO, carril: "R" });
      } else if (t.tipo === "PUERTA" && g.salidas[d.id]) {
        const s = g.salidas[d.id];
        z.push({ tid: t.id, f: 0, x0: s.x - 0.9, x1: s.x + 0.9, y0: g.LOBBY.y1 - 0.6, y1: g.LOBBY.y1 + 0.6 });
      }
    }
    return z;
  }

  // Nombre legible de un tramo (para tooltip y narración)
  function nombreTramo(pab, t) {
    const o = pab.nodos[t.origen], d = pab.nodos[t.destino];
    if (t.tipo === "PUERTA" && o.tipo === "AULA") return "Puerta del aula " + o.label;
    if (t.tipo === "PUERTA" && d.tipo === "SALIDA") return d.label;
    if (t.tipo === "PASILLO") return "Pasillo piso " + o.piso + " → Escalera " + ((geo.esc[d.id] || {}).letra || "");
    if (t.tipo === "ESCALERA") return "Escalera " + ((geo.esc[o.id] || {}).letra || "") + " (piso " + o.piso + "→" + d.piso + ")";
    return t.tipo + " " + t.id;
  }

  // Descripción corta de una ruta: "Escalera A → Salida B"
  function describirRuta(pab, ruta) {
    if (!ruta) return "sin ruta";
    const partes = [];
    for (let i = 0; i < ruta.length - 1; i++) {
      const t = pab.getTramoEntre(ruta[i], ruta[i + 1]);
      if (t && t.tipo === "ESCALERA") {
        const L = "Escalera " + ((geo.esc[t.origen] || {}).letra || "");
        if (partes[partes.length - 1] !== L) partes.push(L);
      }
    }
    const s = pab.nodos[ruta[ruta.length - 1]];
    partes.push(s ? s.label : "salida");
    return partes.join(" → ");
  }

  global.PLANO = {
    Y_PASILLO, W_AULA, R,
    construir, asientos, recorrido, caminable, zonas, nombreTramo, describirRuta,
    get geo() { return geo; },
  };
})(typeof window !== "undefined" ? window : globalThis);
