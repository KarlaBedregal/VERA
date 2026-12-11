// ============================================================
// sketch.js — Vista de la demo VERA (p5.js): plano arquitectónico,
// personas, sismo, corte del edificio, gráfico y controles.
// NO calcula rutas (modelo.js) ni mueve personas (sim.js); NO define
// la geometría (plano.js). Solo dibuja y conecta la interfaz.
// ============================================================
const W = 1120, H = 860;            // espacio de diseño
const ESC = 20.5;                   // px por metro
const X0 = 40;                      // borde izquierdo del plano
const Y0 = { 2: 34, 1: 270, 0: 506 };
const COLX = 800;                   // columna derecha (corte + gráfico)

let pab, SC = 1, ox = 0, oy = 0;
let ocupacion = 30, algoritmo = "DIJKSTRA", reaccion = true;
let corriendo = false, velocidad = 4;
let zonas = [], rutasDibujo = [], hover = null;
let programado = null;              // bloqueo programado { t, tid }
let sonido = true, audio = null, sirena = null;
let nEventos = -1, cuadro = 0;

const C = {
  fondo: "#070b14", losa: "#0d1524", aula: "#16213a", pasillo: "#111a2d", nucleo: "#0f1729",
  muro: "#c7d3e8", muroTenue: "#5d6e8c", pizarra: "#dfe8f5", mueble: "#2a3756",
  A: "#ffb347", B: "#4fd1ff", mal: "#ff5c6c", bien: "#37d67a", tx: "#e9f0fb", tx2: "#8ea0bd",
  ext: "#0c1a14", reunion: "#37d67a", estimado: "#b28dff",
};

// ---------- utilidades de coordenadas ----------
const sx = (x) => X0 + x * ESC;
const sy = (f, y) => Y0[f] + y * ESC;

// ---------- setup ----------
function setup() {
  const c = createCanvas(10, 10);
  c.parent("lienzo");
  pixelDensity(Math.min(2, window.devicePixelRatio || 1));
  textFont("Segoe UI");
  ajustarLienzo();
  try { sonido = localStorage.getItem("vera-sonido") !== "0"; } catch (e) { /* sin almacenamiento */ }
  pab = new VERA.Pabellon(DATOS);
  ocupacion = DATOS.ocupacionDefault || 30;
  bindUI();
  reiniciar();
}

function ajustarLienzo() {
  const cont = document.getElementById("lienzo");
  const cw = (cont && cont.clientWidth) || 1000, ch = (cont && cont.clientHeight) || 700;
  SC = Math.min(cw / W, ch / H);
  resizeCanvas(Math.floor(W * SC), Math.floor(H * SC));
}
function windowResized() { ajustarLienzo(); }

// ---------- escenario ----------
function ocupacionMapa() {
  const m = {};
  pab.getAulas().forEach((a) => (m[a] = ocupacion));
  return m;
}

function reiniciar() {
  corriendo = false; detenerSirena();
  SIM.crear(pab, ocupacionMapa(), { alg: algoritmo, reaccion });
  zonas = PLANO.zonas(pab);
  calcularRutasDibujo();
  if (programado) SIM.evento("Escenario: a los " + SIM.reloj(programado.t) + " se bloqueará " +
    PLANO.nombreTramo(pab, pab.tramos[programado.tid]) + ".", "aviso");
  nEventos = -1;
  actualizarBotonPlay();
  actualizarPanel(true);
}

// Recorridos previstos de cada aula (para dibujar las rutas asignadas)
function calcularRutasDibujo() {
  rutasDibujo = [];
  for (const a in SIM.S.asignacion) {
    const r = SIM.S.asignacion[a];
    if (!r) continue;
    const wp = PLANO.recorrido(pab, r, 0, 0);
    const sal = PLANO.geo.salidas[r[r.length - 1]];
    let tramo = null;
    for (const p of wp) {
      if (p.reunion) break;                      // el tramo hasta el punto de reunión no se dibuja
      if (!tramo || tramo.f !== p.f) {
        tramo = { f: p.f, pts: [], col: sal ? sal.letra : "A" };
        rutasDibujo.push(tramo);
      }
      tramo.pts.push(p);
    }
  }
}

function alternarTramo(tid) {
  pab.alternar(tid);
  const t = pab.tramos[tid];
  const n = SIM.recomputar(false);
  zonas = PLANO.zonas(pab);
  calcularRutasDibujo();
  if (t.estado === "BLOQUEADO") {
    SIM.evento("Bloqueo: " + PLANO.nombreTramo(pab, t) + "." +
      (n > 0 ? " " + n + " personas en camino buscan otra ruta." : ""), "mal");
  } else SIM.evento("Se rehabilita " + PLANO.nombreTramo(pab, t) + ".", "bien");
}

// ---------- bucle ----------
function draw() {
  cuadro++;
  background(C.fondo);
  const fase = SIM.fase();
  if (corriendo) {
    let dt = (Math.min(deltaTime, 100) / 1000) * velocidad;
    while (dt > 0) { const h = Math.min(dt, 0.05); SIM.paso(h); dt -= h; }
    if (programado && SIM.S.t >= programado.t && pab.tramos[programado.tid].estado === "HABILITADO") {
      alternarTramo(programado.tid); programado = null;
    }
  }
  gestionarSirena(fase);

  push();
  scale(SC);
  // temblor durante el sismo
  if (fase === "ALERTA" && corriendo) {
    const amp = 5 * (1 - SIM.S.t / SIM.T_SISMO) + 1.5;
    translate(random(-amp, amp), random(-amp, amp));
  }
  for (const f of [2, 1, 0]) dibujarPiso(f, fase);
  if (fase === "ALERTA") dibujarAlerta();
  pop();

  push(); scale(SC);
  dibujarColumna(fase);
  if (hover) dibujarTooltip(hover);
  pop();

  if (cuadro % 5 === 0) actualizarPanel(false);
}

// ---------- piso ----------
function dibujarPiso(f, fase) {
  const g = PLANO.geo, yS = g.ySur;
  const enPiso = SIM.S.agentes.filter((a) => !a.done && a.f === f).length;
  noStroke(); fill(C.tx); textSize(13); textStyle(BOLD); textAlign(LEFT, BASELINE);
  text(f === 0 ? "PLANTA BAJA" : "PISO " + f, sx(0), Y0[f] - 10);
  textStyle(NORMAL); fill(C.tx2); textSize(11);
  text(enPiso + (enPiso === 1 ? " persona" : " personas"), sx(0) + (f === 0 ? 92 : 52), Y0[f] - 10);

  if (f === 0) dibujarExterior();
  // losas
  fill(C.losa); rect(sx(0), sy(f, 0), 36 * ESC, yS * ESC);
  if (f === 0) rect(sx(PLANO.LOBBY.x0), sy(0, yS), (PLANO.LOBBY.x1 - PLANO.LOBBY.x0) * ESC, (PLANO.LOBBY.y1 - yS) * ESC);
  // pasillo con baldosas
  fill(C.pasillo); rect(sx(0), sy(f, 7), 36 * ESC, (yS - 7) * ESC);
  stroke(255, 255, 255, 10); strokeWeight(1);
  for (let x = 1.2; x < 36; x += 1.2) line(sx(x), sy(f, 7), sx(x), sy(f, yS));
  if (f === 0) {
    for (let x = PLANO.LOBBY.x0 + 1.2; x < PLANO.LOBBY.x1; x += 1.2) line(sx(x), sy(0, yS), sx(x), sy(0, PLANO.LOBBY.y1));
    for (let y = yS + 1.2; y < PLANO.LOBBY.y1; y += 1.2) line(sx(PLANO.LOBBY.x0), sy(0, y), sx(PLANO.LOBBY.x1), sy(0, y));
  }
  noStroke();
  // aulas
  for (const id in g.aulas) {
    const a = g.aulas[id];
    if (a.f !== f) continue;
    const est = estadoAula(+id);
    fill(est === "sinruta" ? "#2a1824" : est === "vacia" ? "#132a22" : C.aula);
    rect(sx(a.x0 + 0.1), sy(f, 0.1), (a.x1 - a.x0 - 0.2) * ESC, 6.85 * ESC);
    dibujarMobiliario(a);
  }
  // núcleo: servicios higiénicos + escaleras
  fill(C.nucleo); rect(sx(15), sy(f, 0), 6 * ESC, 7 * ESC);
  fill(C.tx2); textSize(9); textAlign(CENTER, CENTER); text("SS.HH.", sx(18), sy(f, 1.0));
  for (const L of ["A", "B"]) dibujarEscalera(g.escPorLetra[L], f);

  dibujarCongestion(f);
  dibujarRutas(f, fase);
  dibujarMuros(f);
  dibujarBloqueos(f);
  if (hover && hover.f === f) {
    noFill(); stroke(255); strokeWeight(2);
    rect(sx(hover.x0), sy(f, hover.y0), (hover.x1 - hover.x0) * ESC, (hover.y1 - hover.y0) * ESC, 3);
  }
  dibujarPersonas(f, fase);
  dibujarEtiquetasAulas(f);
}

function dibujarExterior() {
  const g = PLANO.geo, R = PLANO.REUNION;
  noStroke(); fill(C.ext);
  rect(sx(0), sy(0, g.ySur), 36 * ESC, (17.2 - g.ySur) * ESC);
  // vereda frente a las salidas
  fill("#18231e"); rect(sx(PLANO.LOBBY.x0 - 1), sy(0, PLANO.LOBBY.y1), (PLANO.LOBBY.x1 - PLANO.LOBBY.x0 + 2) * ESC, 1.4 * ESC);
  // punto de reunión
  stroke(C.reunion); strokeWeight(1.5); drawingContext.setLineDash([6, 5]);
  fill(55, 214, 122, 18); rect(sx(R.x0), sy(0, R.y0), (R.x1 - R.x0) * ESC, (R.y1 - R.y0) * ESC, 6);
  drawingContext.setLineDash([]); noStroke();
  fill(C.reunion); textSize(10.5); textStyle(BOLD); textAlign(LEFT, CENTER);
  text("PUNTO DE REUNIÓN · " + SIM.S.evacuadas + " a salvo", sx(R.x0) + 6, sy(0, R.y0) - 8);
  textStyle(NORMAL);
}

function dibujarMobiliario(a) {
  const f = a.f;
  // pizarra y escritorio del docente
  stroke(C.pizarra); strokeWeight(2.5);
  line(sx(a.x0 + 1.6), sy(f, 0.32), sx(a.x1 - 1.6), sy(f, 0.32));
  noStroke(); fill(C.mueble);
  rect(sx((a.x0 + a.x1) / 2 - 0.6), sy(f, 1.45), 1.2 * ESC, 0.4 * ESC, 2);
  // carpetas
  const n = SIM.S.ocup[a.id] || 0;
  for (const s of PLANO.asientos(a.id, n)) rect(sx(s.x - 0.28), sy(f, s.y + 0.18), 0.56 * ESC, 0.3 * ESC, 1.5);
}

function dibujarEscalera(e, f) {
  if (!e) return;
  const y0 = PLANO.ESC_Y0, w = e.w;
  noStroke(); fill("#1a2540");
  rect(sx(e.x0), sy(f, y0), (e.x1 - e.x0) * ESC, (7 - y0) * ESC);
  // peldaños (cada 0.28 m) en ambos carriles
  stroke("#3a4a6e"); strokeWeight(1);
  for (let y = y0 + 1.0; y < 7; y += 0.28) {
    line(sx(e.x0), sy(f, y), sx(e.x0 + w), sy(f, y));
    line(sx(e.x0 + w + 0.1), sy(f, y), sx(e.x1), sy(f, y));
  }
  // descanso y muro central
  stroke(C.muroTenue); strokeWeight(2);
  line(sx(e.cx), sy(f, y0 + 1.0), sx(e.cx), sy(f, 7));
  // flechas: se baja por la izquierda, se llega por la derecha
  noStroke(); fill(C.tx2); textSize(8.5); textAlign(CENTER, CENTER);
  if (f > 0) { flecha(sx(e.xL), sy(f, 6.0), sy(f, 3.6)); text("BAJA", sx(e.xL), sy(f, 6.5)); }
  if (f < 2) { flecha(sx(e.xR), sy(f, 3.6), sy(f, 6.0)); text("LLEGA", sx(e.xR), sy(f, 3.1)); }
  fill(C.tx); textStyle(BOLD); textSize(10);
  text("Esc. " + e.letra, sx(e.cx), sy(f, y0 + 0.5)); textStyle(NORMAL);
}

function flecha(x, ya, yb) {
  stroke(C.tx2); strokeWeight(1.5); line(x, ya, x, yb);
  const d = yb < ya ? -1 : 1; noStroke(); fill(C.tx2);
  triangle(x - 3.5, yb - d * 5, x + 3.5, yb - d * 5, x, yb + d);
}

function dibujarMuros(f) {
  const g = PLANO.geo, yS = g.ySur, L = PLANO.LOBBY;
  stroke(C.muro); strokeWeight(0.22 * ESC); strokeCap(SQUARE);
  const seg = (x1, y1, x2, y2) => line(sx(x1), sy(f, y1), sx(x2), sy(f, y2));
  // perímetro
  seg(0, 0, 36, 0); seg(0, 0, 0, yS); seg(36, 0, 36, yS);
  if (f === 0) {
    seg(0, yS, L.x0, yS); seg(L.x1, yS, 36, yS);
    seg(L.x0, yS, L.x0, L.y1); seg(L.x1, yS, L.x1, L.y1);
    const sal = Object.values(g.salidas).sort((a, b) => a.x - b.x);
    let x = L.x0;
    for (const s of sal) { seg(x, L.y1, s.x - s.w / 2, L.y1); x = s.x + s.w / 2; }
    seg(x, L.y1, L.x1, L.y1);
  } else seg(0, yS, 36, yS);
  // tabiques entre aulas y núcleo
  for (const xx of [7.5, 15, 21, 28.5]) seg(xx, 0, xx, 7);
  // muro aulas / pasillo con vanos de puertas
  const vanos = Object.values(g.aulas).filter((a) => a.f === f).map((a) => [a.px - a.pw / 2, a.px + a.pw / 2]);
  const eA = g.escPorLetra.A, eB = g.escPorLetra.B;
  if (eA) vanos.push([eA.x0, eA.x1]);
  if (eB) vanos.push([eB.x0, eB.x1]);
  vanos.sort((a, b) => a[0] - b[0]);
  let x = 0;
  for (const [a, b] of vanos) { seg(x, 7, a, 7); x = b; }
  seg(x, 7, 36, 7);
  // núcleo: muro de SS.HH. y entre escaleras
  strokeWeight(0.15 * ESC);
  seg(15, PLANO.ESC_Y0, 21, PLANO.ESC_Y0);
  if (eA && eB) seg((eA.x1 + eB.x0) / 2, PLANO.ESC_Y0, (eA.x1 + eB.x0) / 2, 7);
  strokeCap(ROUND);
  // hojas de puertas (abren hacia el sentido de evacuación)
  stroke(C.muroTenue); strokeWeight(1); noFill();
  for (const a of Object.values(g.aulas)) {
    if (a.f !== f) continue;
    const hx = sx(a.px - a.pw / 2), hy = sy(f, 7), r = a.pw * ESC;
    line(hx, hy, hx, hy + r); arc(hx, hy, 2 * r, 2 * r, 0, HALF_PI);
  }
  if (f === 0) for (const s of Object.values(g.salidas)) {
    const hx = sx(s.x - s.w / 2), hy = sy(0, L.y1), r = s.w * ESC;
    line(hx, hy, hx, hy + r); arc(hx, hy, 2 * r, 2 * r, 0, HALF_PI);
    // señal de salida
    noStroke(); fill(C.bien); rect(sx(s.x) - 24, sy(0, L.y1 - 1.25), 48, 13, 3);
    fill("#05241a"); textSize(8.5); textStyle(BOLD); textAlign(CENTER, CENTER);
    text("SALIDA " + s.letra + " ➜", sx(s.x), sy(0, L.y1 - 1.25) + 6.5); textStyle(NORMAL);
    stroke(C.muroTenue); strokeWeight(1); noFill();
  }
  // columnas
  noStroke(); fill(C.muro);
  for (const xx of [0, 7.5, 15, 21, 28.5, 36]) for (const yy of [0, 7, yS]) {
    if (f === 0 && yy === yS && xx > PLANO.LOBBY.x0 && xx < PLANO.LOBBY.x1) continue;
    rect(sx(xx) - 4, sy(f, yy) - 4, 8, 8);
  }
}

// Ocupación de la capacidad A.130 (carga reservada / capacidad)
function dibujarCongestion(f) {
  noStroke();
  for (const z of zonas) {
    if (z.f !== f) continue;
    const t = pab.tramos[z.tid];
    if (t.estado !== "HABILITADO") continue;
    const c = SIM.S.carga[z.tid] || 0;
    if (!c) continue;
    const fr = Math.min(1, c / (t.capacidad || VERA.capacidad(t)));
    const col = fr < 0.5 ? lerpColor(color(C.bien), color("#f5a623"), fr / 0.5)
                         : lerpColor(color("#f5a623"), color(C.mal), (fr - 0.5) / 0.5);
    col.setAlpha(55); fill(col);
    rect(sx(z.x0), sy(f, z.y0), (z.x1 - z.x0) * ESC, (z.y1 - z.y0) * ESC, 2);
  }
}

function dibujarRutas(f, fase) {
  const a = fase === "INACTIVO" ? 150 : 55;
  noFill(); strokeWeight(fase === "INACTIVO" ? 2 : 1.4);
  drawingContext.setLineDash([5, 6]);
  for (const r of rutasDibujo) {
    if (r.f !== f) continue;
    const col = color(C[r.col]); col.setAlpha(a); stroke(col);
    beginShape();
    for (const p of r.pts) vertex(sx(p.x), sy(f, p.y));
    endShape();
  }
  drawingContext.setLineDash([]);
}

function dibujarBloqueos(f) {
  for (const z of zonas) {
    if (z.f !== f || pab.tramos[z.tid].estado !== "BLOQUEADO") continue;
    const x0 = sx(z.x0), y0 = sy(f, z.y0), w = (z.x1 - z.x0) * ESC, h = (z.y1 - z.y0) * ESC;
    noStroke(); fill(255, 92, 108, 70); rect(x0, y0, w, h, 2);
    stroke(C.mal); strokeWeight(1.2);
    drawingContext.save(); drawingContext.beginPath(); drawingContext.rect(x0, y0, w, h); drawingContext.clip();
    for (let k = -h; k < w; k += 7) line(x0 + k, y0 + h, x0 + k + h, y0);
    drawingContext.restore();
    // escombros
    noStroke(); fill("#6b5a4e");
    for (let k = 0; k < 5; k++) {
      const px = x0 + ((k * 37 + z.tid * 13) % 100) / 100 * w, py = y0 + ((k * 53 + z.tid * 7) % 100) / 100 * h;
      quad(px, py, px + 5, py + 1, px + 4, py + 5, px - 1, py + 3);
    }
    stroke(C.mal); strokeWeight(3);
    const cx = x0 + w / 2, cy = y0 + h / 2;
    line(cx - 7, cy - 7, cx + 7, cy + 7); line(cx - 7, cy + 7, cx + 7, cy - 7);
  }
}

// ---------- personas (vista desde arriba) ----------
function colorAgente(a) {
  if (a.estado === "sinruta" || a.atrapado || a.estado === "atrapado") return color(C.mal);
  if (a.estado === "sentado") return SIM.S.asignacion[a.aula] ? color("#7d8db0") : color("#b0707a");
  const r = a.ruta, s = r && PLANO.geo.salidas[r[r.length - 1]];
  return color(s ? C[s.letra] : C.A);
}

function dibujarPersonas(f, fase) {
  const r = 0.24 * ESC;
  const agachados = fase === "ALERTA";
  for (const a of SIM.S.agentes) {
    if (a.f !== f) continue;
    const x = sx(a.x), y = sy(f, a.y), col = colorAgente(a);
    if (a.estado === "sentado") {
      if (agachados) {                 // agachado bajo la carpeta
        noStroke(); fill(0, 0, 0, 90); ellipse(x, y + r * 0.9, r * 1.8, r * 1.3);
        fill(red(col) * 0.6, green(col) * 0.6, blue(col) * 0.6); circle(x, y + r * 0.7, r * 1.4);
        continue;
      }
    }
    noStroke(); fill(0, 0, 0, 70); ellipse(x + 1.2, y + 1.6, r * 2.1, r * 1.6);
    push(); translate(x, y); rotate(a.ang + HALF_PI);
    const sw = a.estado === "caminando" ? Math.sin(a.paso) * r * 0.4 : 0;
    const osc = color(red(col) * 0.75, green(col) * 0.75, blue(col) * 0.75);
    if (a.estado === "reunido") col.setAlpha(200);
    fill(osc); ellipse(-r * 0.95, sw, r * 0.55, r * 0.8); ellipse(r * 0.95, -sw, r * 0.55, r * 0.8);
    fill(col); ellipse(0, 0, r * 2.0, r * 1.15);
    fill("#2b1d14"); circle(0, r * 0.05, r * 1.0);
    pop();
    if (a.estado === "sinruta" || a.estado === "atrapado") {
      noFill(); stroke(255, 92, 108, 120 + 100 * Math.sin(frameCount * 0.15)); strokeWeight(1);
      circle(x, y, r * 3.2);
    }
  }
}

function dibujarEtiquetasAulas(f) {
  const g = PLANO.geo;
  for (const id in g.aulas) {
    const a = g.aulas[id];
    if (a.f !== f) continue;
    const total = SIM.S.ocup[id] || 0;
    const dentro = SIM.S.agentes.filter((p) => p.aula === +id && !p.salioAula).length;
    const est = estadoAula(+id);
    noStroke(); fill(C.tx); textSize(11); textStyle(BOLD); textAlign(LEFT, CENTER);
    text(a.label, sx(a.x0 + 0.35), sy(f, 1.15)); textStyle(NORMAL);
    textAlign(RIGHT, CENTER); textSize(10);
    if (est === "sinruta") { fill(C.mal); text("⚠ SIN RUTA · " + dentro, sx(a.x1 - 0.3), sy(f, 1.15)); }
    else if (est === "vacia") { fill(C.bien); text("✓ vacía", sx(a.x1 - 0.3), sy(f, 1.15)); }
    else { fill(C.tx2); text(dentro + "/" + total, sx(a.x1 - 0.3), sy(f, 1.15)); }
  }
}

function estadoAula(a) {
  const dentro = SIM.S.agentes.some((p) => p.aula === a && !p.salioAula);
  if (!dentro) return SIM.S.ocup[a] > 0 ? "vacia" : "vacia";
  if (!SIM.S.asignacion[a]) return "sinruta";
  return "ocupada";
}

// ---------- sismo ----------
function dibujarAlerta() {
  const p = 0.5 + 0.5 * Math.sin(frameCount * 0.3);
  noStroke(); fill(255, 40, 60, 25 + 30 * p); rect(0, 0, COLX - 10, H);
  if (Math.random() < 0.08) { fill(0, 0, 0, 90); rect(0, 0, COLX - 10, H); }   // parpadeo de luces
  fill(170, 20, 35, 230); rect(sx(9), 2, 18 * ESC, 26, 6);
  fill(255); textSize(14); textStyle(BOLD); textAlign(CENTER, CENTER);
  text("⚠ SISMO EN CURSO — AGÁCHATE, CÚBRETE Y SUJÉTATE", sx(18), 15); textStyle(NORMAL);
}

function gestionarSirena(fase) {
  if (fase === "ALERTA" && corriendo && sonido) iniciarSirena();
  else detenerSirena();
}
function iniciarSirena() {
  if (sirena) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain(), lfo = audio.createOscillator(), lg = audio.createGain();
    o.type = "sawtooth"; o.frequency.value = 820;
    lfo.frequency.value = 0.9; lg.gain.value = 260;
    lfo.connect(lg); lg.connect(o.frequency);
    g.gain.value = 0.045; o.connect(g); g.connect(audio.destination);
    o.start(); lfo.start();
    sirena = { o, lfo, g };
  } catch (e) { sirena = null; }
}
function detenerSirena() {
  if (!sirena) return;
  try { sirena.o.stop(); sirena.lfo.stop(); } catch (e) { /* ya detenida */ }
  sirena = null;
}

// ---------- columna derecha: corte + gráfico + leyenda ----------
function dibujarColumna(fase) {
  const x = COLX, w = W - COLX - 14;
  noStroke(); fill("#0b1222"); rect(x, 12, w, H - 24, 10);
  fill(C.tx2); textSize(10.5); textStyle(BOLD); textAlign(LEFT, BASELINE);
  text("CORTE DEL EDIFICIO", x + 12, 34); textStyle(NORMAL);
  // corte: personas por piso
  const total = SIM.S.agentes.length || 1;
  const pisos = [2, 1, 0];
  pisos.forEach((f, k) => {
    const y = 52 + k * 58;
    const n = SIM.S.agentes.filter((a) => !a.done && a.f === f).length;
    const n0 = SIM.S.agentes.filter((a) => a.f === f && a.estado === "sentado").length;
    stroke(C.muroTenue); strokeWeight(2); line(x + 12, y + 44, x + w - 12, y + 44);
    noStroke(); fill("#16213a"); rect(x + 12, y, w - 24, 42, 4);
    const fr = n / Math.max(1, total / 3);
    fill(n > 0 ? "#3b5ea8" : "#1f4434"); rect(x + 12, y, Math.min(w - 24, (w - 24) * fr), 42, 4);
    fill(C.tx); textSize(11); textStyle(BOLD); textAlign(LEFT, CENTER);
    text(f === 0 ? "Planta baja" : "Piso " + f, x + 20, y + 14); textStyle(NORMAL);
    fill(C.tx2); textSize(10); text(n0 ? n0 + " aún en aulas" : n ? "en movimiento" : "desalojado", x + 20, y + 30);
    fill(C.tx); textSize(20); textStyle(BOLD); textAlign(RIGHT, CENTER);
    text(n, x + w - 20, y + 21); textStyle(NORMAL);
  });
  const yOut = 52 + 3 * 58;
  fill(C.ext); rect(x + 12, yOut, w - 24, 34, 4);
  fill(C.bien); textSize(11); textStyle(BOLD); textAlign(LEFT, CENTER);
  text("Afuera (a salvo)", x + 20, yOut + 17);
  textSize(20); textAlign(RIGHT, CENTER); text(SIM.S.evacuadas, x + w - 20, yOut + 17); textStyle(NORMAL);

  dibujarGrafico(x + 12, 330, w - 24, 210, fase);
  dibujarLeyenda(x + 12, 572, w - 24);
  if (SIM.S.tFin != null) dibujarResumen(x + 12, 728, w - 24, fase);
}

function dibujarGrafico(x, y, w, h, fase) {
  fill(C.tx2); textSize(10.5); textStyle(BOLD); textAlign(LEFT, BASELINE);
  text("PERSONAS DENTRO vs TIEMPO", x, y - 8); textStyle(NORMAL);
  noStroke(); fill("#0f182c"); rect(x, y, w, h, 6);
  const tot = SIM.S.agentes.length || 1;
  const tMax = Math.max(300, Math.ceil((SIM.S.t + 30) / 60) * 60);
  const px = (t) => x + 30 + ((w - 40) * t) / tMax;
  const py = (n) => y + h - 22 - ((h - 34) * n) / tot;
  stroke("#22304a"); strokeWeight(1);
  for (let t = 0; t <= tMax; t += 60) line(px(t), y + 8, px(t), y + h - 22);
  noStroke(); fill(C.tx2); textSize(9); textAlign(CENTER, TOP);
  for (let t = 0; t <= tMax; t += 60) text(SIM.reloj(t), px(t), y + h - 18);
  textAlign(RIGHT, CENTER); text(tot, x + 26, py(tot)); text("0", x + 26, py(0));
  // referencias: 180 s y estimación hidráulica (VDM++)
  const ref = (t, col, lab, dy) => {
    stroke(col); strokeWeight(1.3); drawingContext.setLineDash([4, 4]);
    line(px(t), y + 8, px(t), y + h - 22); drawingContext.setLineDash([]);
    noStroke(); fill(col); textSize(9); textAlign(LEFT, TOP); text(lab, px(t) + 3, y + 8 + dy);
  };
  ref(VERA.SFPE.T_MAX, C.mal, "180 s ref.", 0);
  ref(SIM.S.estimado + SIM.T_SISMO, C.estimado, "VDM++ " + Math.round(SIM.S.estimado) + " s", 12);
  // curva
  noFill(); stroke(C.B); strokeWeight(2);
  beginShape();
  vertex(px(0), py(tot));
  for (const p of SIM.S.historia) vertex(px(p.t), py(p.dentro));
  vertex(px(SIM.S.t), py(tot - SIM.S.evacuadas));
  endShape();
  noStroke(); fill(C.B); circle(px(SIM.S.t), py(tot - SIM.S.evacuadas), 6);
}

function dibujarLeyenda(x, y, w) {
  fill(C.tx2); textSize(10.5); textStyle(BOLD); textAlign(LEFT, BASELINE);
  text("LEYENDA", x, y - 6); textStyle(NORMAL);
  const fila = (k, col, txt) => {
    const yy = y + 6 + k * 18;
    noStroke(); fill(col); circle(x + 8, yy + 6, 10);
    fill(C.tx); textSize(10.5); textAlign(LEFT, CENTER); text(txt, x + 20, yy + 6);
  };
  fila(0, C.A, "va hacia la Salida A");
  fila(1, C.B, "va hacia la Salida B");
  fila(2, "#7d8db0", "en su aula (protegido / esperando)");
  fila(3, C.mal, "sin ruta segura: espera rescate");
  const yy = y + 6 + 4 * 18;
  fill(C.tx2); textSize(10); textAlign(LEFT, CENTER);
  text("Capacidad A.130 usada:", x, yy + 6);
  for (let i = 0; i < 60; i++) {
    const fr = i / 59;
    const c = fr < 0.5 ? lerpColor(color(C.bien), color("#f5a623"), fr / 0.5) : lerpColor(color("#f5a623"), color(C.mal), (fr - 0.5) / 0.5);
    fill(c); rect(x + 128 + i * 2, yy + 2, 2, 8);
  }
  fill(C.tx2); text("Clic en puertas, pasillos, escaleras", x, yy + 26);
  text("o salidas para bloquear / rehabilitar.", x, yy + 40);
  text("Las líneas punteadas son las rutas CCRP.", x, yy + 54);
}

function dibujarResumen(x, y, w, fase) {
  const ok = fase === "FINALIZADO";
  noStroke(); fill(ok ? "#103222" : "#2a1620"); rect(x, y, w, 112, 8);
  fill(ok ? C.bien : C.mal); textSize(11); textStyle(BOLD); textAlign(LEFT, TOP);
  text(ok ? "EVACUACIÓN COMPLETA" : "EVACUACIÓN PARCIAL", x + 10, y + 8);
  fill(C.tx); textSize(24); text(SIM.reloj(SIM.S.tFin), x + 10, y + 24); textStyle(NORMAL);
  textSize(10); fill(C.tx2);
  const mov = SIM.S.tFin - SIM.T_SISMO;
  text("desde la alerta (incluye " + SIM.T_SISMO + " s de sismo" + (reaccion ? " y reacción" : "") + ")", x + 10, y + 54);
  text("Movimiento: " + Math.round(mov) + " s · VDM++ estima " + Math.round(SIM.S.estimado) + " s", x + 10, y + 70);
  const ex = SIM.S.tFin - VERA.SFPE.T_MAX;
  fill(ex > 0 ? C.mal : C.bien);
  text(ex > 0 ? Math.round(ex) + " s por encima de la referencia (180 s)" : Math.round(-ex) + " s por debajo de la referencia (180 s)", x + 10, y + 86);
}

function dibujarTooltip(z) {
  const t = pab.tramos[z.tid];
  const lineas = [
    PLANO.nombreTramo(pab, t),
    "Ancho " + t.ancho.toFixed(2) + " m · capacidad A.130: " + (t.capacidad || VERA.capacidad(t)),
    "Reservado: " + (SIM.S.carga[t.id] || 0) + " · flujo máx. " + VERA.flujoTramo(t).toFixed(2) + " pers/s",
    t.estado === "BLOQUEADO" ? "BLOQUEADO · clic para rehabilitar" : "Clic para bloquear",
  ];
  const mx = mouseX / SC, my = mouseY / SC, w = 240, h = 16 * lineas.length + 10;
  const x = Math.min(mx + 14, W - w - 6), y = Math.min(my + 14, H - h - 6);
  noStroke(); fill(8, 12, 22, 235); rect(x, y, w, h, 6);
  stroke(t.estado === "BLOQUEADO" ? C.mal : "#3a4a6e"); noFill(); rect(x, y, w, h, 6);
  noStroke(); textAlign(LEFT, TOP); textSize(10.5);
  lineas.forEach((l, i) => { fill(i === 0 ? C.tx : C.tx2); textStyle(i === 0 ? BOLD : NORMAL); text(l, x + 8, y + 6 + i * 16); });
  textStyle(NORMAL);
}

// ---------- interacción ----------
function zonaEn(mx, my) {
  for (const f of [2, 1, 0]) {
    const x = (mx - X0) / ESC, y = (my - Y0[f]) / ESC;
    for (const z of zonas) if (z.f === f && x >= z.x0 && x <= z.x1 && y >= z.y0 && y <= z.y1) return z;
  }
  return null;
}
function mouseMoved() {
  const mx = mouseX / SC, my = mouseY / SC;
  hover = mx < COLX ? zonaEn(mx, my) : null;
  cursor(hover ? HAND : ARROW);
}
function mousePressed() {
  const mx = mouseX / SC, my = mouseY / SC;
  if (mx < 0 || my < 0 || mx > COLX || my > H) return;
  const z = zonaEn(mx, my);
  if (z) alternarTramo(z.tid);
}

// ---------- panel HTML ----------
function $(id) { return document.getElementById(id); }

function actualizarBotonPlay() {
  $("btnPlay").textContent = corriendo ? "⏸ Pausar" : (SIM.S.iniciado ? "▶ Continuar" : "▶ Iniciar sismo");
  $("btnPlay").classList.toggle("primario", !corriendo);
}

function actualizarPanel(forzar) {
  const S = SIM.S, fase = SIM.fase();
  const el = $("stFase");
  el.textContent = fase === "ALERTA" ? "ALERTA · SISMO" : fase.replace("_", " ");
  el.className = "fase " + fase;
  const dentro = S.agentes.length - S.evacuadas;
  const sinRuta = S.agentes.filter((a) => !a.done && (a.estado === "sinruta" || a.estado === "atrapado" ||
    (a.estado === "sentado" && !S.asignacion[a.aula]))).length;
  const mov = S.agentes.filter((a) => !a.done && (a.estado === "caminando" || a.estado === "cola")).length;
  $("stDentro").textContent = dentro;
  $("stTransito").textContent = mov;
  $("stEvac").textContent = S.evacuadas;
  $("stSinRuta").textContent = sinRuta;
  $("stTiempo").textContent = SIM.reloj(S.t);
  $("stEstimado").textContent = Math.round(S.estimado) + " s";
  $("stAlg").textContent = algoritmo === "BFS" ? "BFS" : "Dijkstra";
  const inv = VERA.verificar(pab, SIM.estadoFormal());
  ["I1", "I2", "I3", "I4", "I5"].forEach((k) => {
    const e = document.querySelector(`.inv[data-k="${k}"]`);
    if (e) { e.classList.toggle("ok", inv[k]); e.classList.toggle("bad", !inv[k]); }
  });
  if (forzar || S.eventos.length !== nEventos) {
    nEventos = S.eventos.length;
    const ul = $("narracion");
    ul.innerHTML = S.eventos.slice(-40).reverse().map((e) =>
      `<li class="${e.nivel}"><time>${SIM.reloj(e.t)}</time>${e.texto}</li>`).join("") ||
      `<li class="info"><time>0:00</time>Pulsa «Iniciar sismo». Las líneas punteadas muestran la ruta que VERA asignó a cada aula.</li>`;
  }
  if (forzar || cuadro % 30 === 0) actualizarBotonPlay();
}

function bindUI() {
  $("btnPlay").onclick = () => {
    if (!SIM.S.iniciado) SIM.iniciar();
    corriendo = !corriendo;
    if (audio && audio.state === "suspended") audio.resume();
    actualizarBotonPlay();
  };
  $("btnReset").onclick = () => reiniciar();
  $("btnSonido").onclick = () => {
    sonido = !sonido;
    try { localStorage.setItem("vera-sonido", sonido ? "1" : "0"); } catch (e) { /* sin almacenamiento */ }
    $("btnSonido").textContent = sonido ? "🔊" : "🔇";
    if (!sonido) detenerSirena();
  };
  $("btnSonido").textContent = sonido ? "🔊" : "🔇";
  document.querySelectorAll("#toggleAlg button").forEach((b) => {
    b.onclick = () => {
      document.querySelectorAll("#toggleAlg button").forEach((x) => x.classList.remove("on"));
      b.classList.add("on"); algoritmo = b.dataset.alg; reiniciar();
    };
  });
  $("velocidad").oninput = (e) => { velocidad = +e.target.value; $("velVal").textContent = velocidad + "×"; };
  $("ocupacion").oninput = (e) => { ocupacion = +e.target.value; $("ocupVal").textContent = ocupacion; reiniciar(); };
  $("reaccion").onchange = (e) => { reaccion = e.target.checked; reiniciar(); };
  document.querySelectorAll(".btn.esc").forEach((b) => (b.onclick = () => aplicarEscenario(b.dataset.esc)));
  const bc = $("btnCargar"), ia = $("inputArchivo");
  if (bc && ia) {
    bc.onclick = () => ia.click();
    ia.onchange = (e) => { const f = e.target.files[0]; if (f) cargarArchivo(f); e.target.value = ""; };
  }
}

function aplicarEscenario(esc) {
  Object.keys(pab.tramos).forEach((id) => pab.habilitar(+id));
  programado = null;
  ocupacion = esc === "aforo" ? 60 : 30;
  $("ocupacion").value = ocupacion; $("ocupVal").textContent = ocupacion;
  if (esc === "dobleP2") { pab.bloquear(2261); pab.bloquear(2262); }
  if (esc === "vivo") programado = { t: 45, tid: 2162 };
  reiniciar();
}

// Carga medidas reales desde un Excel (.xlsx) o CSV subido por el usuario.
// Mantiene la topología; solo actualiza ancho/largo y recalcula capacidad, plano y rutas.
function cargarArchivo(f) {
  const ext = (f.name.split(".").pop() || "").toLowerCase();
  const aplicar = (filas) => {
    if (!filas || !filas.length) { alert("Archivo vacío."); return; }
    const head = filas[0].map((s) => (s == null ? "" : String(s)).toLowerCase());
    const iId = head.findIndex((h) => h.includes("elemento") || h === "id");
    const iA = head.findIndex((h) => h.includes("ancho"));
    const iL = head.findIndex((h) => h.includes("largo"));
    if (iId < 0 || iA < 0 || iL < 0) { alert("No encuentro las columnas elemento_id / ancho_m / largo_m."); return; }
    let n = 0;
    for (let i = 1; i < filas.length; i++) {
      const r = filas[i]; if (!r || r[iId] == null) continue;
      const id = +r[iId], anc = +r[iA], lar = +r[iL];
      if (!id || !anc || !lar) continue;
      const t = DATOS.tramos.find((x) => x.id === id); if (!t) continue;
      t.ancho = anc; t.largo = lar;
      t.capacidad = Math.floor(anc / (t.tipo === "ESCALERA" ? 0.008 : 0.005));
      n++;
    }
    pab = new VERA.Pabellon(DATOS);
    reiniciar();
    alert("✓ Datos cargados: " + n + " tramos actualizados con tus medidas reales.");
  };
  const r = new FileReader();
  if (ext === "xlsx" && window.XLSX) {
    r.onload = () => {
      const wb = XLSX.read(new Uint8Array(r.result), { type: "array" });
      aplicar(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, blankrows: false }));
    };
    r.readAsArrayBuffer(f);
  } else {
    r.onload = () => aplicar(r.result.split(/\r?\n/).filter((l) => l && !l.trim().startsWith("#")).map((l) => l.split(",")));
    r.readAsText(f);
  }
}
