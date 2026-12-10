// ============================================================
// modelo.js — Lógica de ruteo de VERA (fiel a la especificación VDM++).
// NO dibuja nada. Funciona en el navegador (window.VERA) y en Node (require).
//   · capacidad A.130      ↔ Tipos`capacidad
//   · buscarRutaDijkstra   ↔ Planificador`buscarRutaDijkstra (RF04)
//   · buscarRutaBFS        ↔ Planificador`buscarRuta
//   · asignarTodas (CCRP)  ↔ Planificador`asignarTodas
//   · verificar (I1–I5)    ↔ SistemaEvacuacion`verificarI1..I5
//   · velocidad, flujoTramo, tiempoEstimadoRuta ↔ Tipos / Planificador (SFPE)
// ============================================================
(function (global) {
  "use strict";

  function capacidad(t) {
    const factor = t.tipo === "ESCALERA" ? 0.008 : 0.005;
    return Math.floor(t.ancho / factor);
  }
  function capacidadResidual(t, carga) {
    const cap = t.capacidad != null ? t.capacidad : capacidad(t);
    const c = carga || 0;
    return c >= cap ? 0 : cap - c;
  }

  // ---- Modelo hidráulico SFPE (Nelson y Mowrer) ↔ Tipos.vdmpp ----
  const SFPE = {
    K_HORIZONTAL: 1.40, K_ESCALERA: 1.08, A: 0.266, D_DISENO: 1.88,
    FSM_HORIZONTAL: 1.3, FSM_ESCALERA: 1.01, CAPA_LIMITE: 0.15, T_MAX: 180,
  };
  const esEscalera = (tipo) => tipo === "ESCALERA";
  // Velocidad a la densidad de diseño (m/s): 0.70 horizontal, 0.54 en escalera
  function velocidad(tipo) {
    return (esEscalera(tipo) ? SFPE.K_ESCALERA : SFPE.K_HORIZONTAL) * (1 - SFPE.A * SFPE.D_DISENO);
  }
  function tiempoCaminata(t) { return t.largo / velocidad(t.tipo); }
  function anchoEfectivo(t) { return Math.max(0.10, t.ancho - 2 * SFPE.CAPA_LIMITE); }
  // Flujo máximo del tramo (personas/s)
  function flujoTramo(t) {
    return (esEscalera(t.tipo) ? SFPE.FSM_ESCALERA : SFPE.FSM_HORIZONTAL) * anchoEfectivo(t);
  }

  class Pabellon {
    constructor(data) {
      this.nodos = {};
      this.tramos = {};
      data.nodos.forEach((n) => (this.nodos[n.id] = Object.assign({}, n)));
      data.tramos.forEach((t) => (this.tramos[t.id] = Object.assign({}, t)));
    }
    getAulas() {
      return Object.values(this.nodos).filter((n) => n.tipo === "AULA").map((n) => n.id);
    }
    getSalidas() {
      return new Set(Object.values(this.nodos).filter((n) => n.tipo === "SALIDA").map((n) => n.id));
    }
    getTramosDesde(nid) {
      return Object.values(this.tramos).filter((t) => t.origen === nid);
    }
    getTramoEntre(o, d) {
      return Object.values(this.tramos).find((t) => t.origen === o && t.destino === d) || null;
    }
    bloquear(tid)  { if (this.tramos[tid]) this.tramos[tid].estado = "BLOQUEADO"; }
    habilitar(tid) { if (this.tramos[tid]) this.tramos[tid].estado = "HABILITADO"; }
    alternar(tid)  {
      const t = this.tramos[tid]; if (!t) return;
      t.estado = t.estado === "HABILITADO" ? "BLOQUEADO" : "HABILITADO";
    }
  }

  function reconstruir(prev, origen, destino) {
    const ruta = [destino];
    let a = destino;
    while (a !== origen) { a = prev[a]; ruta.unshift(a); }
    return ruta;
  }

  // Dijkstra: ruta de MENOR TIEMPO DE CAMINATA (largo / velocidad) con capacidad
  // residual suficiente (↔ Planificador`buscarRutaDijkstra).
  function buscarRutaDijkstra(pab, origen, personas, carga) {
    carga = carga || {};
    const dist = {}, prev = {}, visit = new Set();
    const salidas = pab.getSalidas();
    dist[origen] = 0;
    while (true) {
      let u = null, best = Infinity;
      for (const k in dist) {
        const n = +k;
        if (!visit.has(n) && dist[n] < best) { best = dist[n]; u = n; }
      }
      if (u === null) return null;
      visit.add(u);
      if (salidas.has(u)) return reconstruir(prev, origen, u);
      for (const t of pab.getTramosDesde(u)) {
        if (t.estado !== "HABILITADO") continue;
        if (capacidadResidual(t, carga[t.id] || 0) < personas) continue;
        if (visit.has(t.destino)) continue;
        const nd = dist[u] + tiempoCaminata(t);
        if (!(t.destino in dist) || nd < dist[t.destino]) {
          dist[t.destino] = nd; prev[t.destino] = u;
        }
      }
    }
  }

  // BFS: ruta de MENOR NÚMERO DE TRAMOS con capacidad residual suficiente.
  function buscarRutaBFS(pab, origen, personas, carga) {
    carga = carga || {};
    const salidas = pab.getSalidas();
    const cola = [[origen, [origen]]];
    const visit = new Set([origen]);
    while (cola.length) {
      const [nodo, camino] = cola.shift();
      if (salidas.has(nodo)) return camino;
      for (const t of pab.getTramosDesde(nodo)) {
        if (t.estado !== "HABILITADO") continue;
        if (capacidadResidual(t, carga[t.id] || 0) < personas) continue;
        if (visit.has(t.destino)) continue;
        visit.add(t.destino);
        cola.push([t.destino, camino.concat(t.destino)]);
      }
    }
    return null;
  }

  function largoRuta(pab, ruta) {
    let s = 0;
    for (let i = 0; i < ruta.length - 1; i++) {
      const t = pab.getTramoEntre(ruta[i], ruta[i + 1]);
      if (t) s += t.largo;
    }
    return Math.round(s * 10) / 10;
  }

  function reservar(pab, carga, ruta, personas) {
    for (let i = 0; i < ruta.length - 1; i++) {
      const t = pab.getTramoEntre(ruta[i], ruta[i + 1]);
      if (t) carga[t.id] = (carga[t.id] || 0) + personas;
    }
  }

  // CCRP: asigna todas las aulas por prioridad (piso más alto, luego más ocupación),
  // reservando capacidad al asignar cada ruta. algoritmo: "DIJKSTRA" | "BFS".
  // cargaBase (opcional): carga ya CONSUMIDA por quienes salieron antes de un
  // bloqueo. La capacidad A.130 es el total servido (art. 22): no se libera.
  function asignarTodas(pab, ocupacion, algoritmo, cargaBase) {
    const buscar = algoritmo === "BFS" ? buscarRutaBFS : buscarRutaDijkstra;
    const carga = Object.assign({}, cargaBase || {});
    const aulas = Object.keys(ocupacion).map(Number).filter((a) => ocupacion[a] > 0);
    aulas.sort((a, b) => {
      const pa = pab.nodos[a].piso, pb = pab.nodos[b].piso;
      if (pb !== pa) return pb - pa;              // piso más alto primero
      return ocupacion[b] - ocupacion[a];         // mayor ocupación primero
    });
    const asignacion = {};
    for (const a of aulas) {
      const ruta = buscar(pab, a, ocupacion[a], carga);
      asignacion[a] = ruta;                        // null = SIN_RUTA
      if (ruta) reservar(pab, carga, ruta, ocupacion[a]);
    }
    return { asignacion, carga };
  }

  function rutaUsaTramo(pab, ruta, tid) {
    const t = pab.tramos[tid];
    if (!t) return false;
    for (let i = 0; i < ruta.length - 1; i++) {
      if (t.origen === ruta[i] && t.destino === ruta[i + 1]) return true;
    }
    return false;
  }

  // Tramo entre a y b en cualquier sentido (una persona puede recorrer un pasillo al revés).
  function tramoEntreAmbos(pab, a, b) {
    return pab.getTramoEntre(a, b) || pab.getTramoEntre(b, a);
  }

  // ¿Algún tramo del camino que le QUEDA a un agente está bloqueado?
  // Si el agente está retrocediendo por el tramo que se bloqueó bajo sus pies
  // (ag.retrocede, segmento 0), ese segmento de escape no cuenta.
  function caminoRestanteBloqueado(pab, ag) {
    const ini = ag.retrocede && ag.seg === 0 ? 1 : ag.seg;
    for (let i = ini; i < ag.ruta.length - 1; i++) {
      const t = tramoEntreAmbos(pab, ag.ruta[i], ag.ruta[i + 1]);
      if (t && t.estado === "BLOQUEADO") return true;
    }
    return false;
  }

  // Ruta de una persona YA en movimiento: Dijkstra por tiempo sobre tramos HABILITADOS
  // en ambos sentidos, sin límite de capacidad (ya está dentro del flujo).
  // Devuelve null si no hay ninguna salida alcanzable.
  function buscarRutaPersona(pab, origen) {
    const salidas = pab.getSalidas();
    const dist = { [origen]: 0 }, prev = {}, visit = new Set();
    while (true) {
      let u = null, best = Infinity;
      for (const k in dist) {
        const n = +k;
        if (!visit.has(n) && dist[n] < best) { best = dist[n]; u = n; }
      }
      if (u === null) return null;
      visit.add(u);
      if (salidas.has(u)) return reconstruir(prev, origen, u);
      for (const t of Object.values(pab.tramos)) {
        if (t.estado !== "HABILITADO") continue;
        const v = t.origen === u ? t.destino : t.destino === u ? t.origen : null;
        if (v === null || visit.has(v)) continue;
        const nd = dist[u] + tiempoCaminata(t);
        if (!(v in dist) || nd < dist[v]) { dist[v] = nd; prev[v] = u; }
      }
    }
  }

  // Tiempo estimado de una ruta (↔ Planificador`tiempoEstimadoRuta):
  // caminata + cola, cola = máx. sobre los tramos de carga / flujo. Cota OPTIMISTA.
  function tiempoEstimadoRuta(pab, ruta, carga) {
    let cam = 0, cola = 0;
    for (let i = 0; i < ruta.length - 1; i++) {
      const t = pab.getTramoEntre(ruta[i], ruta[i + 1]);
      if (!t) continue;
      cam += tiempoCaminata(t);
      cola = Math.max(cola, (carga[t.id] || 0) / flujoTramo(t));
    }
    return cam + cola;
  }
  // Máximo sobre las aulas con ruta (↔ SistemaEvacuacion`tiempoEstimadoTotal)
  function tiempoEstimadoTotal(pab, asignacion, carga) {
    let m = 0;
    for (const a in asignacion) {
      if (asignacion[a]) m = Math.max(m, tiempoEstimadoRuta(pab, asignacion[a], carga));
    }
    return m;
  }

  // Verifica I1–I5 (↔ SistemaEvacuacion`verificarI1..I5) para el panel formal.
  // e = {
  //   asignacion : aula -> ruta | null      (rutas de quienes siguen en el aula)
  //   carga      : tramo -> personas         (capacidad reservada)
  //   enAula     : aula -> personas dentro del aula
  //   sinRuta    : Set de aulas marcadas SIN_RUTA
  //   agentes    : [{ ruta, seg, done, atrapado }]  (personas ya en movimiento)
  //   fase       : "INACTIVO" | "ALERTA" | "EVACUANDO" | "FINALIZADO" | "FINALIZADO_PARCIAL"
  //   dentro     : personas aún en el edificio
  // }
  function verificar(pab, e) {
    const salidas = pab.getSalidas();
    const cap = (t) => (t.capacidad != null ? t.capacidad : capacidad(t));
    let I1 = true, I2 = true, I3 = true, I4 = true, I5 = true;

    // I2: ningún tramo supera su capacidad A.130
    for (const id in e.carga) {
      const t = pab.tramos[id];
      if (t && e.carga[id] > cap(t)) I2 = false;
    }
    // I1 (termina en salida, solo tramos habilitados) e I3 sobre las rutas de aulas
    for (const a in e.asignacion) {
      const r = e.asignacion[a];
      if (!r) continue;
      if (!salidas.has(r[r.length - 1])) I1 = false;
      for (let i = 0; i < r.length - 1; i++) {
        const t = pab.getTramoEntre(r[i], r[i + 1]);
        if (!t || t.estado !== "HABILITADO") I1 = false;
        if (t && t.estado === "BLOQUEADO") I3 = false;
      }
    }
    // I3 a nivel de persona: a nadie en movimiento le queda un tramo bloqueado por recorrer
    for (const ag of e.agentes || []) {
      if (ag.done || ag.atrapado) continue;
      if (caminoRestanteBloqueado(pab, ag)) I3 = false;
    }
    // I4: durante la evacuación nadie está en estado indeterminado:
    //     aula con gente dentro → tiene ruta o está SIN_RUTA;
    //     persona en movimiento → su camino termina en una salida (o está marcada atrapada).
    if (e.fase === "EVACUANDO") {
      for (const a in e.enAula) {
        if (e.enAula[a] > 0 && !e.asignacion[a] && !e.sinRuta.has(+a)) I4 = false;
      }
      for (const ag of e.agentes || []) {
        if (ag.done || ag.atrapado) continue;
        if (!salidas.has(ag.ruta[ag.ruta.length - 1])) I4 = false;
      }
    }
    // I5: FINALIZADO ⇒ no queda nadie en el edificio
    if (e.fase === "FINALIZADO" && e.dentro !== 0) I5 = false;

    return { I1, I2, I3, I4, I5 };
  }

  const API = {
    Pabellon, capacidad, capacidadResidual,
    buscarRutaDijkstra, buscarRutaBFS, asignarTodas,
    largoRuta, reservar, rutaUsaTramo, verificar, reconstruir,
    caminoRestanteBloqueado, buscarRutaPersona, tramoEntreAmbos,
    SFPE, velocidad, tiempoCaminata, anchoEfectivo, flujoTramo,
    tiempoEstimadoRuta, tiempoEstimadoTotal,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  global.VERA = API;
})(typeof window !== "undefined" ? window : globalThis);
