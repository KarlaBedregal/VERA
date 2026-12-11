// ============================================================
// sim.js — Simulación MICROSCÓPICA de la evacuación (persona por
// persona). NO dibuja. Usa VERA (modelo.js) para las rutas CCRP y
// PLANO (plano.js) para la geometría.
//
// Física (modelo hidráulico SFPE, Nelson y Mowrer — el mismo de VDM++):
//   · velocidad según la densidad LOCAL D (personas/m² en 1 m a la
//     redonda): v = k (1 − 0.266 D), y 0.85 k si D < 0.54;
//     k = 1.40 en horizontal, 1.08 en escalera. D cuenta solo a quienes
//     van DELANTE (semicírculo en la dirección de la marcha); mínimo
//     0.30 m/s: en una cola el límite real lo pone el flujo de la
//     compuerta, no la velocidad.
//   · compuertas: cada puerta, escalera y salida deja pasar como
//     máximo Fsm · (ancho − 0.30) personas/s (1.3 horizontal, 1.01
//     escalera). Si llega más gente, se forma COLA.
//   · tiempo de reacción (opcional): cada aula tarda unos segundos
//     en organizarse después del sismo, y cada persona un poco más.
//     VDM++ y UPPAAL NO lo incluyen (miden solo el movimiento).
//
// Fases (↔ EstadoSist de VDM++ / plantilla Sistema de UPPAAL):
//   INACTIVO → ALERTA (sismo) → EVACUANDO → FINALIZADO | FINALIZADO_PARCIAL
// ============================================================
(function (global) {
  "use strict";

  const T_SISMO = 8;                 // s de movimiento sísmico (fase ALERTA)
  const RADIO_DENS = 1.0;            // m, para la densidad local
  const SEP = 0.46;                  // m, distancia mínima entre personas

  const S = {
    pab: null, alg: "DIJKSTRA", ocup: {}, reaccion: true,
    t: 0, iniciado: false, agentes: [], gates: {}, eventos: [],
    asignacion: {}, carga: {}, estimado: 0, historia: [],
    evacuadas: 0, tFin: null, avisos: {},
  };
  const rnd = (a, b) => a + Math.random() * (b - a);

  function evento(texto, nivel) {
    S.eventos.push({ t: S.t, texto, nivel: nivel || "info" });
  }

  // ---------- creación ----------
  function crear(pab, ocup, opts) {
    S.pab = pab; S.ocup = Object.assign({}, ocup);
    S.alg = (opts && opts.alg) || S.alg;
    S.reaccion = opts && opts.reaccion != null ? opts.reaccion : S.reaccion;
    S.t = 0; S.iniciado = false; S.agentes = []; S.gates = {}; S.eventos = [];
    S.historia = []; S.evacuadas = 0; S.tFin = null; S.avisos = {};
    PLANO.construir(pab);
    for (const t of Object.values(pab.tramos)) S.gates[t.id] = { libre: 0, flujo: VERA.flujoTramo(t), cola: 0 };
    let id = 0;
    for (const a of pab.getAulas()) {
      const n = S.ocup[a] || 0;
      const demora = rnd(2, 9);                        // organización del aula
      PLANO.asientos(a, n).forEach((s) => {
        S.agentes.push({
          id: id++, aula: a, f: pab.nodos[a].piso, x: s.x, y: s.y, sx: s.x, sy: s.y,
          ang: -Math.PI / 2, estado: "sentado", wp: [], i: 0, ruta: null, seg: 0,
          fac: rnd(0.88, 1.12), off: rnd(-1, 1), paso: Math.random() * 6,
          tReac: T_SISMO + (S.reaccion ? demora + rnd(0, 5) : rnd(0, 1)),
          salioAula: false, rutaSalida: null, done: false, atrapado: false, retrocede: false,
        });
      });
    }
    recomputar(true);
  }

  // ---------- rutas (CCRP de modelo.js) ----------
  // Recalcula la asignación de quienes siguen DENTRO de su aula y re-rutea
  // uno a uno a quienes ya salieron (igual que la demo anterior y que
  // SistemaEvacuacion`bloquearTramo en VDM++).
  function recomputar(inicial) {
    const pab = S.pab, enAula = {}, base = {};
    pab.getAulas().forEach((a) => (enAula[a] = 0));
    for (const ag of S.agentes) {
      if (!ag.salioAula) enAula[ag.aula]++;
      else if (ag.rutaSalida) VERA.reservar(pab, base, ag.rutaSalida, 1);   // total servido (art. 22)
    }
    const r = VERA.asignarTodas(pab, enAula, S.alg, base);
    const antes = S.asignacion;
    S.asignacion = r.asignacion; S.carga = r.carga;
    if (inicial) S.estimado = VERA.tiempoEstimadoTotal(pab, r.asignacion, r.carga);

    let desviados = 0;
    for (const ag of S.agentes) {
      if (ag.done) continue;
      if (!ag.salioAula) {
        const ruta = S.asignacion[ag.aula] || null;
        ag.ruta = ruta;
        if (ag.estado === "sentado") continue;
        if (ruta) { ag.wp = PLANO.recorrido(pab, ruta, 0, ag.off); ag.i = 0; ag.estado = "caminando"; ag.atrapado = false; }
        else { ag.wp = []; ag.estado = "sinruta"; }
      } else if (ag.atrapado || VERA.caminoRestanteBloqueado(pab, ag)) {
        reRutear(ag); desviados++;
      }
    }
    if (!inicial) {
      for (const a of pab.getAulas()) {
        if (enAula[a] > 0 && !S.asignacion[a] && (antes[a] || inicial))
          evento(pab.nodos[a].label + " queda sin ruta segura: " + motivoSinRuta(a) + ". " +
                 enAula[a] + " personas esperan rescate.", "mal");
        if (enAula[a] > 0 && S.asignacion[a] && antes[a] &&
            antes[a].join() !== S.asignacion[a].join())
          evento(pab.nodos[a].label + " cambia de ruta: " + PLANO.describirRuta(pab, S.asignacion[a]) + ".", "aviso");
      }
    }
    return desviados;
  }

  // Por qué un aula no tiene ruta: bloqueo físico o capacidad A.130 agotada
  function motivoSinRuta(a) {
    const r = VERA.buscarRutaPersona(S.pab, a);       // sin límite de capacidad
    if (!r) return "todas sus rutas están bloqueadas";
    return "hay camino (" + PLANO.describirRuta(S.pab, r) + "), pero ya atendió su aforo A.130 " +
           "(la capacidad se cuenta como total servido, art. 22)";
  }

  function reRutear(ag) {
    const pab = S.pab;
    const C = ag.ruta[ag.seg], D = ag.ruta[ag.seg + 1];
    const actual = VERA.tramoEntreAmbos(pab, C, D);
    const ini = ag.wp.findIndex((p) => p.seg === ag.seg);
    let fin = ag.wp.length; for (let k = ini; k < ag.wp.length; k++) if (ag.wp[k].seg !== ag.seg) { fin = k; break; }
    const yaRetrocede = ag.retrocede && ag.seg === 0;
    let prefijo, desde, previo;
    if (actual && actual.estado === "BLOQUEADO" && !yaRetrocede) {
      if (ag.i > ini) {                     // ya está en el tramo bloqueado: media vuelta
        previo = ag.wp.slice(ini, ag.i).reverse().map((p) => Object.assign({}, p, { gate: null, seg: 0 }));
        prefijo = [D, C]; ag.retrocede = true;
      } else { previo = []; prefijo = [C]; ag.retrocede = false; }
      desde = C;
    } else {                                 // el bloqueo está más adelante: termina su tramo
      previo = ag.wp.slice(ag.i, fin).map((p) => Object.assign({}, p, { seg: 0 }));
      prefijo = [C, D]; desde = D; ag.retrocede = yaRetrocede;
    }
    const resto = VERA.buscarRutaPersona(pab, desde);
    // Sin ninguna ruta: se detiene donde está y espera rescate (si no, todos
    // caminarían hacia el tramo bloqueado y se amontonarían en un callejón);
    // solo completa la media vuelta si ya iba por el tramo bloqueado.
    if (!resto && !ag.retrocede) previo = [];
    ag.ruta = resto ? prefijo.concat(resto.slice(1)) : prefijo;
    ag.wp = previo.concat(resto ? PLANO.recorrido(pab, ag.ruta, prefijo.length - 1, ag.off) : []);
    ag.i = 0; ag.seg = 0;
    ag.atrapado = !resto;
    ag.estado = resto ? "caminando" : (previo.length ? "caminando" : "atrapado");
  }

  // ---------- fase ----------
  function fase() {
    if (!S.iniciado) return "INACTIVO";
    if (S.t < T_SISMO) return "ALERTA";
    const dentro = S.agentes.length - S.evacuadas;
    if (dentro === 0) return "FINALIZADO";
    const activo = S.agentes.some((a) => !a.done &&
      (((a.estado === "caminando" || a.estado === "cola") && !a.atrapado) ||
       (a.estado === "sentado" && S.asignacion[a.aula])));
    return activo ? "EVACUANDO" : "FINALIZADO_PARCIAL";
  }

  // ---------- paso de simulación ----------
  // Rejilla espacial (1 m) por piso para vecinos
  function rejilla() {
    const m = new Map();
    for (const a of S.agentes) {
      if (a.estado === "sentado" || a.estado === "sinruta") continue;
      const k = a.f + ":" + Math.floor(a.x) + ":" + Math.floor(a.y);
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(a);
    }
    return m;
  }
  function vecinos(m, a, rad) {
    const out = [], r = Math.ceil(rad);
    const cx = Math.floor(a.x), cy = Math.floor(a.y);
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
      const l = m.get(a.f + ":" + (cx + i) + ":" + (cy + j));
      if (l) for (const b of l) if (b !== a) out.push(b);
    }
    return out;
  }

  function paso(dt) {
    if (!S.iniciado) return;
    const f0 = fase();
    const terminado = f0 === "FINALIZADO" || f0 === "FINALIZADO_PARCIAL";
    if (terminado && S.tFin == null) cerrar(f0);
    const tPrev = S.t;
    if (!terminado) S.t += dt;          // el reloj se detiene al terminar; la gente
                                        // que ya salió sigue caminando al punto de reunión
    if (tPrev < T_SISMO && S.t >= T_SISMO) evento("Terminó el movimiento sísmico: comienza la evacuación.", "info");
    const m = rejilla();
    for (const g of Object.values(S.gates)) g.cola = 0;

    for (const a of S.agentes) {
      if (a.done) { if (a.estado === "reunido") continue; }
      if (a.estado === "sentado") {
        if (S.t >= a.tReac && S.asignacion[a.aula]) {
          a.estado = "caminando"; a.ruta = S.asignacion[a.aula];
          a.wp = PLANO.recorrido(S.pab, a.ruta, 0, a.off); a.i = 0;
        }
        continue;
      }
      if (a.estado === "sinruta" || a.estado === "atrapado") continue;
      if (a.i >= a.wp.length) {
        if (a.atrapado) a.estado = "atrapado";
        continue;
      }
      const w = a.wp[a.i];
      a.seg = w.seg;
      if (w.f !== a.f) a.f = w.f;                     // cambio de piso en el descanso
      const dx = w.x - a.x, dy = w.y - a.y, d = Math.hypot(dx, dy);

      // compuerta: hay que "pedir paso"
      if (w.gate != null && !a._paso) {
        if (d < 3.5) S.gates[w.gate].cola++;
        if (d < 0.8) {
          const g = S.gates[w.gate];
          if (g.libre <= S.t) {
            g.libre = Math.max(g.libre, S.t) + 1 / g.flujo;
            a._paso = true;
            atravesar(a, w);
          } else { a.estado = "cola"; separar(a, m, dt); continue; }
        }
      }
      a.estado = "caminando";
      // velocidad SFPE según densidad local
      const nb = vecinos(m, a, RADIO_DENS);
      let nCerca = 0.5;                               // media persona: uno mismo
      const ux = d > 0 ? dx / d : 0, uy = d > 0 ? dy / d : 0;
      for (const b of nb) {
        if (b.estado === "reunido") continue;
        const bx = b.x - a.x, by = b.y - a.y;
        if (bx * bx + by * by < RADIO_DENS * RADIO_DENS && bx * ux + by * uy > 0) nCerca++;
      }
      const D = nCerca / (Math.PI * RADIO_DENS * RADIO_DENS / 2);
      const k = w.zona === "escalera" || w.zona === "descanso" ? VERA.SFPE.K_ESCALERA : VERA.SFPE.K_HORIZONTAL;
      const v = Math.max(0.30, k * (D < 0.54 ? 0.85 : 1 - VERA.SFPE.A * D)) * a.fac;
      a.vel = v;
      const pasoM = v * dt;
      if (d <= Math.max(0.2, pasoM)) {
        mover(a, w.x, w.y);
        a.i++; a._paso = false;
        if (w.reunion) { a.estado = "reunido"; }
      } else {
        a.ang = Math.atan2(dy, dx);
        mover(a, a.x + (dx / d) * pasoM, a.y + (dy / d) * pasoM);
      }
      a.paso += pasoM * 6;
      separar(a, nb, dt);
    }
    for (const id in S.gates) {                       // aviso de colas largas
      const g = S.gates[id];
      if (g.cola >= 10 && !S.avisos["cola" + id]) {
        S.avisos["cola" + id] = true;
        evento("Se forma una cola en " + PLANO.nombreTramo(S.pab, S.pab.tramos[id]) + ": " + g.cola + " personas esperando.", "aviso");
      } else if (g.cola <= 2 && S.avisos["cola" + id]) S.avisos["cola" + id] = false;
    }
    avisosPisos();
    if (tPrev < VERA.SFPE.T_MAX && S.t >= VERA.SFPE.T_MAX) {
      const dentro = S.agentes.length - S.evacuadas;
      if (dentro > 0) evento("Se superan los 180 s de referencia: aún quedan " + dentro + " personas dentro.", "mal");
    }
    if (Math.floor(S.t) !== Math.floor(tPrev)) S.historia.push({ t: Math.floor(S.t), dentro: S.agentes.length - S.evacuadas });
  }

  // Al pasar una compuerta
  function atravesar(a, w) {
    const pab = S.pab, t = pab.tramos[w.gate];
    if (!a.salioAula && t.tipo === "PUERTA" && t.origen === a.aula) {
      a.salioAula = true; a.rutaSalida = a.ruta.slice();
      const k = "sale" + a.aula;
      if (!S.avisos[k]) {
        S.avisos[k] = true;
        evento(pab.nodos[a.aula].label + " empieza a salir por " + PLANO.describirRuta(pab, a.ruta) + ".", "info");
      }
    }
    if (w.salida) { a.done = true; S.evacuadas++; }
  }

  function mover(a, nx, ny) {
    if (PLANO.caminable(a.f, nx, ny)) { a.x = nx; a.y = ny; return; }
    // deslizar por el muro (solo si de verdad avanza en ese eje)
    if (Math.abs(nx - a.x) > 1e-4 && PLANO.caminable(a.f, nx, a.y)) { a.x = nx; return; }
    if (Math.abs(ny - a.y) > 1e-4 && PLANO.caminable(a.f, a.x, ny)) { a.y = ny; return; }
    a.x = nx; a.y = ny;                                        // sin salida: sigue la ruta
  }

  // Empuje suave para que no se encimen
  function separar(a, nb, dt) {
    const lista = Array.isArray(nb) ? nb : vecinos(nb, a, 1);
    let px = 0, py = 0;
    for (const b of lista) {
      if (b.f !== a.f || b.estado === "sentado") continue;
      const dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy;
      if (d2 > 0 && d2 < SEP * SEP) {
        const d = Math.sqrt(d2), e = (SEP - d) / SEP;
        px += (dx / d) * e; py += (dy / d) * e;
      }
    }
    if (px || py) {
      const k = Math.min(0.06, 0.9 * dt);
      const nx = a.x + px * k, ny = a.y + py * k;
      if (PLANO.caminable(a.f, nx, ny)) { a.x = nx; a.y = ny; }
    }
  }

  function avisosPisos() {
    for (const f of PLANO.geo.pisos) {
      if (f === 0) continue;
      const quedan = S.agentes.some((a) => !a.done && a.f === f && a.estado !== "sinruta" && a.estado !== "atrapado");
      const k = "piso" + f;
      if (!quedan && !S.avisos[k] && S.t > T_SISMO) {
        const bloqueados = S.agentes.some((a) => !a.done && a.f === f);
        if (!bloqueados) { S.avisos[k] = true; evento("Piso " + f + " desalojado (" + reloj(S.t) + ").", "bien"); }
      }
    }
  }

  function cerrar(f) {
    S.tFin = S.t;
    const dentro = S.agentes.length - S.evacuadas;
    if (f === "FINALIZADO") {
      const exceso = S.t - VERA.SFPE.T_MAX;
      evento("Evacuación completa en " + reloj(S.t) + (exceso > 0 ? ", " + Math.round(exceso) + " s por encima" :
             ", " + Math.round(-exceso) + " s por debajo") + " de la referencia de 180 s.", exceso > 0 ? "mal" : "bien");
    } else {
      evento("Evacuación parcial en " + reloj(S.t) + ": " + dentro + " personas siguen dentro sin ruta segura.", "mal");
    }
  }

  function iniciar() {
    if (S.iniciado) return;
    S.iniciado = true;
    evento("¡Alerta sísmica! Los estudiantes se protegen bajo sus carpetas.", "mal");
    for (const a of S.pab.getAulas()) {
      if ((S.ocup[a] || 0) > 0 && !S.asignacion[a])
        evento(S.pab.nodos[a].label + " no tiene ruta segura: " + motivoSinRuta(a) + ". " +
               S.ocup[a] + " personas esperan rescate.", "mal");
    }
  }

  function reloj(t) {
    const m = Math.floor(t / 60), s = Math.floor(t % 60);
    return m + ":" + String(s).padStart(2, "0");
  }

  // Datos para el panel formal I1–I5 (modelo.js / VERA.verificar)
  function estadoFormal() {
    const enAula = {}, sinRuta = new Set();
    S.pab.getAulas().forEach((a) => (enAula[a] = 0));
    for (const a of S.agentes) if (!a.salioAula) enAula[a.aula]++;
    for (const a in enAula) if (enAula[a] > 0 && !S.asignacion[a]) sinRuta.add(+a);
    const agentes = S.agentes.filter((a) => a.salioAula && !a.done);
    return { asignacion: S.asignacion, carga: S.carga, enAula, sinRuta, agentes,
             fase: fase(), dentro: S.agentes.length - S.evacuadas };
  }

  global.SIM = { S, T_SISMO, crear, recomputar, paso, fase, iniciar, evento, estadoFormal, reloj };
})(typeof window !== "undefined" ? window : globalThis);
