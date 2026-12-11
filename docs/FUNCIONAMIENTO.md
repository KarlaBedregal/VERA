# VERA — Funcionamiento del Sistema

**Especificación formal en VDM++ de evacuación sísmica · UNSA 2026-B**

Este documento explica **cómo** y **qué** hace el sistema VERA: su visión general,
su ciclo de vida, cómo asigna rutas de evacuación, cómo reacciona ante bloqueos,
qué garantizan sus invariantes de seguridad, cómo se valida y cómo entran los
datos reales. Está escrito para que el equipo (C1–C5) y los evaluadores entiendan
el diseño del sistema.

---

> ## ⚠ NOTA IMPORTANTE PARA EL REVISOR FINAL (leer primero)
>
> **Estado de la verificación (2026-12-08).** Lo que este documento describe
> está comprobado con herramientas, no solo especificado:
>
> | Comprobación | Herramienta | Resultado |
> |---|---|---|
> | Sintaxis y tipos | VDMJ 4.7.0 (motor de Overture) | 0 errores |
> | Escenarios T1–T20 | VDMJ | Pasan; T9 es rechazado por precondición, como se espera |
> | Trazas combinatorias TC1–TC7 | VDMJ (Combinatorial Testing) | 645/645 casos |
> | Obligaciones de prueba | VDMJ `pog` | 934 generadas para el modelo (195 de contenido + 739 que VDMJ marca *Unchecked in VDM++*) |
> | Propiedades P1–P14 | UPPAAL 5.0.0 (`verifyta`) | P1–P12 se cumplen; peor tiempo 363 s, mejor 141 s; experimento de error con contraejemplo |
>
> **Pendiente:** cargar las **medidas reales** del pabellón (hoy hay largos de
> referencia, ver §7). Los límites del enfoque están en la §8.

---

## 1. Visión general

VERA modela un **pabellón universitario como un grafo dirigido** y calcula, ante
una alerta sísmica, **rutas de evacuación seguras** desde cada aula hacia una
salida exterior.

### El grafo

- **Nodos** (`Tipos`Nodo`): representan ubicaciones del edificio. Hay cuatro tipos:
  - `<AULA>`: espacio académico con ocupantes a evacuar.
  - `<PASO>`: pasillo o corredor de circulación.
  - `<DESCANSO>`: rellano o descanso de escalera.
  - `<SALIDA>`: puerta exterior de evacuación (destino final).

  Cada nodo guarda su `id`, su `tipo` y el `piso` donde está (0 = planta baja).

- **Tramos** (`Tipos`Tramo`): representan **conexiones dirigidas** entre dos nodos.
  Cada tramo guarda:
  - `tipo`: `<PASILLO>`, `<ESCALERA>` o `<PUERTA>` (define el factor de capacidad A.130).
  - `ancho` (metros): determina la **capacidad** del tramo según la Norma A.130.
  - `longitud` (metros): la **distancia real**; con la velocidad da el tiempo de
    caminata que minimiza Dijkstra (RF04) y entra en la estimación de tiempo (§3.5).
  - `estado`: `<HABILITADO>` (transitable) o `<BLOQUEADO>` (obstruido).

  Un invariante del record impide tramos de un nodo consigo mismo y exige
  `ancho > 0` y `longitud > 0`.

### Clases principales

| Clase | Responsabilidad |
|---|---|
| `Tipos` | Tipos base, records, constantes A.130 y funciones puras (p. ej. `capacidad`). |
| `Pabellon` | Topología estática del grafo: nodos, tramos, consultas y bloqueo/habilitación de tramos. |
| `PabellonUNSA` | Pabellón de referencia (3 pisos, 4 aulas/piso, 2 escaleras, 2 salidas). |
| `GeneradorPabellon` | Genera pabellones de N pisos para pruebas de escalabilidad. |
| `Planificador` | Búsqueda y asignación de rutas (BFS, Dijkstra, orden CCRP, gestión de carga). |
| `SistemaEvacuacion` | Orquesta el ciclo de vida completo y custodia los invariantes I1–I5. |

El pabellón de referencia (`PabellonUNSA`) tiene **21 nodos y 22 tramos**, con
2 salidas y ninguna conexión bloqueada al inicio (lo garantiza la postcondición
de `inicializar()`).

---

## 2. El ciclo de vida de la evacuación

El sistema global (`SistemaEvacuacion.estado`) recorre cinco estados (dos de ellos finales):

```
INACTIVO  --activarAlerta()--------->  ALERTA
ALERTA    --asignarRutas()---------->  EVACUANDO
EVACUANDO --bloquearTramo()--------->  EVACUANDO   (reasigna aulas afectadas)
EVACUANDO --confirmarEvacuada()----->  EVACUANDO   (evacuación parcial)
EVACUANDO --finalizarEvacuacion()--->  FINALIZADO
EVACUANDO --finalizarParcial()------>  FINALIZADO_PARCIAL   (quedan aulas SIN_RUTA)
```

Qué hace cada paso:

1. **`activarAlerta()`** — Se recibe la señal sísmica. El sistema pasa de
   `INACTIVO` a `ALERTA`. *Precondición:* el sistema debe estar `INACTIVO`.

2. **`asignarRutas()`** — Calcula y asigna una ruta a cada aula. Delega en
   `Planificador.asignarTodas` (orden CCRP). Luego marca el estado de cada aula:
   - ocupación = 0 → `<EVACUADA>` directamente;
   - obtuvo ruta → `<EN_TRANSITO>`;
   - no hay ruta factible → `<SIN_RUTA>`.

   El sistema pasa a `EVACUANDO`. *Precondición:* estado `ALERTA`.

3. **`bloquearTramo(tid)`** — Marca un tramo como obstruido o dañado y **reasigna
   automáticamente** las aulas cuya ruta pasaba por él (ver §4). El sistema
   permanece en `EVACUANDO`. *Precondición:* estado `EVACUANDO` y el tramo existe
   y está `HABILITADO`.

4. **`confirmarEvacuada(a)`** — Registra que los ocupantes de un aula salieron del
   edificio: pone su ocupación en 0, su estado en `<EVACUADA>`, limpia su ruta y
   la guarda en el historial `evacuadas`. **No libera capacidad**: la A.130 mide el
   total de personas servidas (§3.2), así que lo que el aula usó queda consumido.
   *Precondición:* el aula está `EN_TRANSITO`.

5. **`finalizarEvacuacion()`** — Cierra el proceso (estado `FINALIZADO`).
   *Precondición clave (implementa I5):* **todas** las aulas deben estar
   `<EVACUADA>` o con ocupación 0. Es decir, **el sistema no puede cerrarse con
   gente dentro**: si se intenta, el intérprete rechaza la operación.

6. **`finalizarParcial()`** — Cierra el proceso cuando **ya nadie puede salir**
   pero quedan aulas `<SIN_RUTA>` con ocupantes (todas sus rutas bloqueadas o sin
   capacidad): estado `FINALIZADO_PARCIAL`, que indica que **se requiere rescate**.
   *Precondición:* toda aula está `<EVACUADA>`, `<SIN_RUTA>` o vacía, y existe al
   menos una `<SIN_RUTA>` con ocupantes. Coincide con el estado homónimo de UPPAAL.

---

## 3. Cómo se asignan las rutas

### 3.1. Qué es una "ruta válida" — `esRutaValida`

La función pura `esRutaValida` es la **especificación formal de seguridad**: define
qué cuenta como ruta correcta y se usa en postcondiciones e invariantes. Una ruta
(secuencia de nodos) es válida **si y solo si**:

- **(a)** su último nodo es una **SALIDA**;
- **(b)** cada par de nodos consecutivos está unido por un **tramo HABILITADO**;
- **(c)** cada uno de esos tramos tiene **capacidad residual suficiente** para las
  personas que se le quieren asignar (`carga + personas <= capacidad(tramo)`).

El sistema **garantiza que solo asigna rutas que cumplen `esRutaValida`** (esto es
el invariante I1).

### 3.2. Capacidad según la Norma A.130

La capacidad de un tramo depende de su ancho y de su tipo (`Tipos`capacidad`):

| Tipo de tramo | Fórmula | Ejemplo (pabellón de referencia) |
|---|---|---|
| Pasillo / Puerta | `floor(ancho / 0.005)` | puerta 1.00 m → 200 personas |
| Escalera | `floor(ancho / 0.008)` | escalera 1.20 m → 150 personas |

- Constantes: `FACTOR_PASILLO = 0.005`, `FACTOR_ESCALERA = 0.008` (ambas en `Tipos`).
- **Capacidad = total servido.** La A.130 (art. 22) dimensiona el ancho con *"la
  cantidad de personas por el área, piso o nivel que sirve"* × factor. Por eso la
  capacidad es el **total** de personas que el tramo puede servir en toda la
  evacuación, no un flujo: una reserva **no se libera** cuando el aula sale. Solo se
  libera al abandonar una ruta por un bloqueo (esas personas nunca la recorrieron).
  `verificarCargaConsistente` comprueba que la carga de cada tramo es exactamente
  la suma de las aulas que lo usan **o ya lo usaron**.
- La **capacidad residual** (`capacidadResidual`) es la capacidad menos la carga ya
  asignada; si la carga llega o supera la capacidad, el residual es 0 (tramo lleno).

### 3.3. Dos algoritmos de búsqueda

El `Planificador` ofrece dos búsquedas, ambas respetando capacidad y evitando
tramos bloqueados o visitados:

- **BFS iterativo (`buscarRuta`)** — Minimiza el **número de tramos** (saltos).
  Usa una cola FIFO; la primera salida que alcanza es, por la propiedad del BFS,
  la de menor número de tramos.

- **Dijkstra (`buscarRutaDijkstra`) — RF04** — Minimiza el **tiempo de caminata**
  (`longitud / velocidad` de cada tramo, ver §3.5). Extrae siempre el nodo no
  visitado con menor tiempo acumulado y relaja sus vecinos; la primera salida
  extraída es la más rápida. La ruta final se reconstruye con el mapa de
  predecesores (`reconstruirRuta`).

  **RF04** es precisamente esto: preferir la ruta **físicamente más rápida**,
  aunque tenga más tramos que otra. En tramos del mismo tipo equivale a la más
  corta en metros; además penaliza las escaleras, donde se camina más lento. Por
  eso `asignarTodas` usa **Dijkstra** (no BFS) para la asignación real.

### 3.4. Orden de asignación — estilo CCRP

`asignarTodas` recorre las aulas con ocupantes en **orden de prioridad**:

1. **Piso más alto primero** (la evacuación fluye de arriba hacia abajo).
2. A igual piso, **mayor ocupación primero**.

Para cada aula en ese orden: busca con Dijkstra la ruta más rápida con
capacidad suficiente; si la encuentra, la asigna y **reserva la capacidad**
(`reservarCapacidad`) en cada tramo de la ruta, de modo que las aulas siguientes
ya "ven" menos capacidad disponible; si no la encuentra, asigna `nil` y el aula
quedará `SIN_RUTA`. Esto implementa el enfoque CCRP (*Capacity Constrained Routing
for evacuation Planning*, Lu, George & Shekhar, SSTD 2005). Es una heurística:
no garantiza el reparto óptimo (ver §3.6).

### 3.5. Tiempo de evacuación — modelo hidráulico (SFPE)

VERA estima **cuánto tarda** cada aula con el modelo hidráulico de Nelson y Mowrer
(*SFPE Handbook of Fire Protection Engineering*):

```
tiempo(aula) = caminata + cola
  caminata = Σ largo(tramo) / velocidad(tipo)
  cola     = máx sobre los tramos de la ruta de  carga(tramo) / flujo(tramo)
```

| Parámetro (`Tipos`) | Valor | Significado |
|---|---|---|
| `K_HORIZONTAL` / `K_ESCALERA` | 1.40 / 1.08 | constante de velocidad (pasillo / escalera 7"/11") |
| `A_DENSIDAD`, `D_DISENO` | 0.266, 1.88 pers/m² | velocidad = k·(1 − a·D) a densidad de flujo máximo (congestión) → 0.70 m/s en pasillo, 0.54 m/s en escalera |
| `FSM_HORIZONTAL` / `FSM_ESCALERA` | 1.3 / 1.01 pers/s/m | flujo específico máximo por metro de ancho **efectivo** |
| `CAPA_LIMITE` | 0.15 m por lado | ancho que no se usa junto a paredes y marcos |
| `T_MAX` | 180 s | tiempo de **referencia** (la A.130 no fija uno: art. 25) |

- El **ancho** (A.130) decide la capacidad y además el **flujo**: una puerta de
  1.00 m deja pasar 1.3 × 0.70 = 0.91 pers/s.
- Como la capacidad es el **total servido**, `carga(tramo)` es toda la gente que pasa
  por ese tramo: su cola es lo que tarda en pasar **toda** esa gente.
- `Dijkstra` minimiza los **segundos de caminata** (no los metros): en tramos del
  mismo tipo es lo mismo, pero penaliza las escaleras.
- `verificarTiempoMax` y `getAulasFueraDeTiempo` **informan**, no impiden: el
  sistema no puede garantizar un tiempo (no es un `inv`).
- El Handbook advierte que el modelo es **optimista**: el resultado es una
  **cota inferior** del tiempo real.

**Pabellón de referencia (30 personas/aula, 360 en total):** ≈ **225 s**. El cuello de
botella son las **dos salidas de 1.00 m** (360 ÷ (2 × 0.91) ≈ 198 s de cola), así que
**se supera la referencia de 180 s**. Con las medidas reales de las puertas este
resultado puede cambiar. Como orden de magnitud es coherente con simulacros
universitarios publicados: 5–8 min en simulacros sísmicos de una universidad en
Pakistán (AEES 2019, tiempo total con reacción incluida) y la base de 47 simulacros en
15 edificios universitarios de Valladolid (PLOS ONE 2020). Aquí no se incluye el
tiempo de reacción. Sin simulacro propio, esa comparación reemplaza a la
"evacuación patrón" de la A.130 (art. 25).

---

**Comparación con la demo.** La demo (`demo/js/sim.js`) simula la evacuación
**persona a persona** con las mismas constantes SFPE: la velocidad de cada persona
depende de la densidad que tiene delante y cada puerta o escalera deja pasar como
máximo su flujo `Fsm · (ancho − 0.30)`, así que las colas se forman solas. Sin
tiempo de reacción, el pabellón de referencia se desaloja en **≈ 235–245 s de
movimiento**, contra los **225 s** de la estimación hidráulica: la simulación queda
apenas por encima, como corresponde a una cota optimista. Con sismo (8 s) y tiempo de
reacción, el total desde la alerta ronda los 250–260 s.

### 3.6. ¿Es óptima la asignación? — clase `Optimalidad`

CCRP es **voraz**: atiende las aulas por prioridad y a cada una le da su ruta más
rápida, sin mirar a las que vienen después. Para saber cuánto se aleja del mejor
reparto posible, `Optimalidad` define el óptimo de dos formas:

- **Especificación implícita** (`optima`, no ejecutable): una asignación
  **factible** (cada ruta es un camino habilitado a una salida y ningún tramo
  recibe más personas que su capacidad A.130) tal que **no existe** otra factible
  con **más personas con ruta**. Dice *qué* es el óptimo, no *cómo* calcularlo.
- **Implementación por fuerza bruta** (`optimoFuerzaBruta`): prueba todas las
  combinaciones de caminos simples (o `nil`) de cada aula y se queda con la mejor.
  Bastan los caminos simples: quitar un ciclo de una ruta no aumenta ninguna carga.
  Crece exponencialmente, así que solo sirve para pabellones pequeños.

| Prueba | Resultado |
|---|---|
| **T17**: pabellón generado de 2 pisos, 30/80/120 personas por aula | CCRP = óptimo (brecha 0) |
| **T18**: contraejemplo de 2 aulas y 2 puertas de 0.50 m | CCRP = 100 personas, **óptimo = 200** |
| **TC7**: 3 aforos × 1–2 bloqueos (168 casos) | CCRP siempre factible y nunca por encima del óptimo |

**Hallazgo (T18).** El aula del piso alto toma la puerta más cercana y la llena,
aunque tenía otra; el aula de abajo, que solo tenía esa puerta, queda `SIN_RUTA`.
El óptimo manda al aula de arriba por la puerta lejana y salen todos. CCRP **no es
óptimo en general**, aunque su asignación siempre es **segura** (I1–I4). En el
pabellón de referencia no pasa porque todas las aulas de un piso comparten las
mismas escaleras. El criterio de óptimo es "máximo de personas con ruta"; el
desempate por tiempo queda como trabajo futuro.

### 3.7. Cota de flujo máximo y aulas en grupos

**Flujo máximo** (``Optimalidad`flujoMaximo``, algoritmo de Edmonds-Karp). Arma una
red con los tramos habilitados (capacidad A.130), una fuente que entrega a cada aula
su ocupación y un sumidero que recibe de las salidas. El flujo máximo es la cantidad
de personas que **podrían** salir si se pudieran repartir libremente entre rutas. Es
una **relajación** del problema, así que ninguna asignación la supera:

```
CCRP (aulas enteras)  <=  óptimo por aulas enteras  <=  flujo máximo
```

A diferencia de la fuerza bruta, es polinomial: sirve en cualquier pabellón.

**Aulas en grupos** (``Planificador`asignarPorGrupos``). Igual que CCRP, pero si un
aula **no cabe entera** en ninguna ruta, se divide en grupos que llenan la capacidad
que queda en las rutas disponibles, de la más rápida a la más lenta. Si cabe entera,
va entera (mismo resultado que CCRP).

| Personas por aula (pabellón generado de 2 pisos) | CCRP | Óptimo por aulas | **Grupos** | **Flujo máximo** |
|---|---|---|---|---|
| 30 | 120 | 120 | 120 | 120 |
| 80 | 240 | 240 | **310** | 310 |
| 120 | 240 | 240 | **390** | 390 |
| 200 | 400 | 400 | 400 | 400 |

**Hallazgo.** Mover aulas enteras es lo que más limita: con 120 personas por aula,
dividir en grupos evacúa **150 personas más (+62 %)** y alcanza el flujo máximo. La
causa es que una escalera de 150 no puede llevar dos aulas de 120 enteras, pero sí
una y media. En el contraejemplo de T18 dividir **no** basta (100 frente a un flujo
de 200): la asignación por grupos sigue siendo voraz.

**Alcance.** `asignarPorGrupos` mide la ganancia; **no** reemplaza a `asignarTodas`
en el sistema, porque el estado de `SistemaEvacuacion` (I1–I5, trazas, UPPAAL y
demo) es por aula entera. Integrarlo es trabajo futuro (ver §8).

## 4. Qué pasa ante un bloqueo

Durante la evacuación puede dañarse u obstruirse una conexión. La operación
`SistemaEvacuacion.bloquearTramo(tid)` reacciona así:

1. **Marca el tramo como BLOQUEADO** en el grafo (`Pabellon.bloquearTramo`).
2. **Busca todas las aulas** cuya ruta asignada pasaba por ese tramo
   (`rutaUsaTramo`).
3. **Libera de una vez la carga de TODAS las aulas afectadas**, para que esa
   capacidad esté disponible al reasignar (sus ocupantes no recorrieron la ruta
   vieja). La carga de las aulas **ya evacuadas** no se toca: sigue consumida.
4. **Reasigna en orden de prioridad CCRP** (piso más alto primero; a igual piso,
   mayor ocupación) con `Planificador.reasignarRuta`, que **recalcula** con
   Dijkstra una nueva ruta válida y **reserva** su capacidad. Si la capacidad
   alternativa no alcanza para todas, la reciben primero los pisos más altos (T13).
5. Actualiza la asignación y el estado del aula (en un bloque `atomic`, para que
   I4 nunca vea un estado intermedio):
   - si hay nueva ruta → `<EN_TRANSITO>`;
   - si **no** hay alternativa factible → **`<SIN_RUTA>`**.

La postcondición garantiza que, tras bloquear, **ninguna ruta asignada usa el
tramo bloqueado** (invariante I3) y que **las aulas que no usaban ese tramo
conservan su ruta** (estabilidad: está en la postcondición y lo verifica T7).

---

## 5. Los invariantes de seguridad I1–I5

Son las cinco garantías que el sistema mantiene siempre. Cada una tiene una
operación de verificación (`verificarI1` … `verificarI5`) usada en los tests y
en la POG (*Proof Obligation Generation*). `verificarTodosInvariantes` las agrupa.
**I4 e I5 son además invariantes de estado (`inv`)**: el intérprete los comprueba
automáticamente tras cada cambio de estado, no solo cuando un test los llama.

| Inv. | Qué garantiza (en palabras simples) | Cómo se verifica |
|---|---|---|
| **I1** | Toda ruta asignada (no nil) es **válida**: termina en salida, usa solo tramos habilitados y con capacidad. El sistema **nunca dirige a nadie a una ruta insegura**. | `verificarI1` aplica `esRutaValida` a cada ruta asignada. |
| **I2** | **Ningún tramo supera su capacidad A.130**: se respeta siempre la norma de aforo. | `verificarI2` comprueba `carga(tid) <= capacidad(tramo)` para todo tramo. |
| **I3** | **Ninguna ruta asignada pasa por un tramo bloqueado.** (Está implícito en I1, porque `esRutaValida` exige tramos HABILITADOS.) | `verificarI3` confirma que ninguna ruta usa un tramo en estado `<BLOQUEADO>`. |
| **I4** | Durante `EVACUANDO`, **toda aula ocupada tiene ruta o está `SIN_RUTA`**: ninguna queda en estado indeterminado. | `inv` de estado + `verificarI4` recorre las aulas con ocupación > 0. |
| **I5** | **`FINALIZADO` implica ocupación 0 en todas las aulas**; **`FINALIZADO_PARCIAL` implica que toda aula con gente está `SIN_RUTA`**: no se cierra con gente que sí tenía ruta. | `inv` de estado + `verificarI5` + la **precondición** de `finalizarEvacuacion`. |

---

## 6. Validación

La validación tiene dos frentes complementarios: **pruebas basadas en escenarios**
(VDM++/Overture) y **model checking exhaustivo** (UPPAAL).

### 6.1. Escenarios de prueba T1–T23 (clase `Test`)

Marco metodológico: NIST TN 1822 (Ronchi et al., 2013).

| Test | Qué prueba (breve) |
|---|---|
| **T1** Evacuación normal | Pabellón de referencia, 30 personas/aula: todas las aulas quedan `EN_TRANSITO`, ninguna `SIN_RUTA`; se cumplen I1, I2, I4. |
| **T2** Bloqueo de escalera | Tras asignar, se bloquea la escalera A (2261): las aulas afectadas se redirigen a la B; ninguna ruta usa el tramo bloqueado; I1, I2, I4 se mantienen. |
| **T3** Dos bloqueos | Se bloquean **ambas** escaleras del piso 2: las aulas del piso 2 quedan `SIN_RUTA`; I4 se cumple. |
| **T4** Capacidad exacta | Un aula con 200 personas = capacidad justa de la puerta (T3001): recibe ruta, el tramo queda exactamente lleno; I2 se cumple. |
| **T5** Ruta alternativa | La ruta directa es estrecha (cap 100) para 150 personas: el ruteo la descarta y elige la alternativa más ancha (cap 200); la ruta termina en la salida ancha. |
| **T6** Todas las salidas bloqueadas | Se bloquean ambas salidas antes de evacuar: **todas** las aulas quedan `SIN_RUTA`; I4 se cumple. |
| **T7** Bloqueo sin impacto | Se bloquea un tramo que ninguna ruta usaba: las rutas asignadas **no cambian** (estabilidad); invariantes intactos. |
| **T8** Escalabilidad | Genera pabellones de 1, 3 y 6 pisos: la evacuación termina sin error y los invariantes se mantienen; nodos/tramos crecen linealmente. |
| **T9** Finalizar con gente | El sistema está `EVACUANDO` con aulas aún ocupadas: la **precondición** de `finalizarEvacuacion` es **falsa**. `T9_forzarViolacion()` debe producir un *Precondition failure* (evidencia de I5). **Este test no "pasa": demuestra un rechazo esperado.** |
| **T10** Dijkstra por distancia (RF04) | Dos rutas a salida: una con **menos tramos pero más metros**, otra con **más tramos pero menos metros** (todos pasillos). BFS elige la primera; **Dijkstra elige la segunda** (menos segundos de caminata). Demuestra RF04. |
| **T11** Ciclo completo (RF05) | Se confirman todas las aulas: ocupación total 0, la carga de los tramos **se conserva** (total servido), `finalizarEvacuacion` → `FINALIZADO`; se cumplen I1–I5. |
| **T12** Finalización parcial | Con ambas escaleras del piso 2 bloqueadas y el resto evacuado: `finalizarEvacuacion` no aplica (120 personas dentro) pero `finalizarParcial` sí → `FINALIZADO_PARCIAL`; I5 parcial se cumple. |
| **T13** Reasignación CCRP | Se bloquea la escalera 2161: la capacidad restante de la 2162 va **primero al piso 2**; la carga de cada tramo es exactamente la suma de sus aulas (sin fugas); I1–I4 se cumplen. |
| **T14** Tiempo a mano | Pabellón lineal (puerta 1.00 m + pasillo 12 m), 60 personas: el tiempo del modelo coincide con el cálculo a mano, 20.0 s de caminata + 65.9 s de cola = **85.9 s**. |
| **T15** Gente y ancho | Duplicar la gente agrega exactamente 60/0.91 s de cola; con una puerta de 2.00 m la misma gente sale más rápido. |
| **T16** Tiempo máximo | 60 personas cumplen `T_MAX`; 200 personas por una puerta de 1.00 m **caben** (capacidad 200) pero tardan ≈ 240 s: `verificarTiempoMax` es falso y el aula se reporta. |
| **T17** CCRP alcanza el óptimo | Pabellón generado de 2 pisos con 30, 80 y 120 personas por aula: la asignación de CCRP es factible y lleva tantas personas como el óptimo por fuerza bruta (brecha 0). |
| **T19** Cota de flujo máximo | Pabellón generado: el flujo es 120, 310 y 390 con 30, 80 y 120 personas por aula (calculado a mano), y 240 con la escalera bloqueada. Se cumple CCRP ≤ óptimo ≤ flujo. |
| **T20** Aulas en grupos | Con 80 y 120 personas por aula, CCRP lleva 240 y la asignación por grupos 310 y 390 (= flujo máximo), respetando capacidades; alguna aula sale solo en parte. En el contraejemplo de T18 los grupos no ayudan (100 frente a 200). |
| **T18** CCRP no es óptimo | Contraejemplo (§3.6): CCRP lleva 100 personas, el óptimo 200. La asignación de CCRP sigue cumpliendo I1–I4. **Es un hallazgo, no un error.** |
| **T21** Pabellón real (1 escalera) | `PabellonSistemas`, generado del Excel (§7): la única escalera (150 personas) no alcanza para los 240 ocupantes de los pisos 1 y 2; CCRP atiende el piso 2 y un aula del piso 1; las aulas 102–104 quedan `SIN_RUTA`. I1–I5 se cumplen y el tiempo estimado supera 180 s. |
| **T22** Punto único de falla | En el pabellón real, bloquear la escalera (2161) deja `SIN_RUTA` las 8 aulas de los pisos 1 y 2; la planta baja sigue en tránsito; I1–I5 se cumplen. |
| **T23** Recorrido horizontal (art. 26) | `recorridoHorizontal` = 7 m (referencia) y 16.5 m (real); ambos ≤ 45 m. Un pasillo de 50 m aparece en `getAulasFueraDeDistancia`. |

Cómo ejecutar (resumen): en Overture, seleccionar la clase `Test`, lanzar como
*VDM Launch Configuration* y llamar cada operación `T1_…()`. El resultado esperado
es **sin error** en todos, salvo `T9_forzarViolacion()`, que debe fallar por
precondición.

### 6.2. Trazas combinatorias TC1–TC7 (clase `Traces`)

Generan automáticamente **645 secuencias** de acciones (bloquear tramos, confirmar
aulas, cerrar) en todos los órdenes posibles, incluidos los "raros" que nadie
escribiría a mano. Tras **cada paso** se comprueban I1–I5 y la **conservación de
carga** (la carga de cada tramo es exactamente la suma de las aulas que lo usan).

| Traza | Casos | Qué explora |
|---|---|---|
| **TC1–TC4** | 6 | Flujo nominal y bloqueos puntuales de escalera y salidas. |
| **TC5** Combinatoria | 399 | De 1 a 3 acciones entre 7, en cualquier orden. |
| **TC6** Cierre siempre | 72 | 1 o 2 bloqueos de cualquier tramo: el sistema **siempre** llega a `FINALIZADO` o `FINALIZADO_PARCIAL`. |
| **TC7** Optimalidad | 168 | 30/80/120 personas por aula y 1–2 bloqueos: CCRP es factible y CCRP ≤ óptimo ≤ flujo máximo; la asignación por grupos es factible y no supera el flujo. |

### 6.3. Model checking en UPPAAL (propiedades P1–P14)

UPPAAL verifica de forma **exhaustiva** (todos los estados alcanzables) que el
sistema concurrente satisface las propiedades. El modelo abstrae el pabellón a su
**cuello de botella crítico**: dos aulas del piso 1 que descienden por una única
escalera compartida y salen por una puerta. Las capacidades son las **reales** de la
A.130 (escalera 150, puerta 200) y, como en VDM++, son **totales** (nada se libera al
salir). El entorno elige el **escenario de aforo**: normal (`2 × 60 = 120 ≤ 150`,
caben ambas) o excedido (`2 × 80 = 160 > 150`, una queda `SIN_RUTA`), y puede
bloquear la escalera **antes o durante** la evacuación.

| Prop. | Significado | Relación con VDM++ | Resultado |
|---|---|---|---|
| **P1** Seguridad de aforo | La carga nunca supera la capacidad de escalera ni de salida. | I2 | satisfecha |
| **P2** No usar tramo bloqueado | Si la escalera está bloqueada, nadie está en ella (aunque el bloqueo llegue con gente bajando). | I3 | satisfecha |
| **P3** Sin interbloqueo espurio | Todo estado sin salida es un estado final legítimo. | — | satisfecha |
| **P4** Progreso de evacuación | Estando en `EVACUANDO`, siempre se llega a un estado final (*vivacidad*). | traza TC6 | satisfecha |
| **P5** Finalización segura | `FINALIZADO` implica que todas las aulas evacuaron. | I5 | satisfecha |
| **P6** Alcanzabilidad plena | Existe una ejecución que llega a `FINALIZADO`. | — | satisfecha |
| **P7** Alcanzabilidad parcial | Existe una ejecución que llega a `FINALIZADO_PARCIAL`. | — | satisfecha |
| **P8** Bloqueo en plena evacuación | Con aforo normal es alcanzable el caso mixto: un aula evacua y la otra queda sin ruta. | RF03 | satisfecha |
| **P9** SIN_RUTA justificado | Un aula solo queda sin ruta si la escalera está bloqueada o el aforo excede la capacidad. | I3 | satisfecha |
| **P10** Cierre parcial seguro | `FINALIZADO_PARCIAL` solo con aulas sin ruta y el resto evacuado. | I5 | satisfecha |
| **P11** Conservación de carga | La carga de cada tramo es la suma de las aulas que lo usan o ya lo usaron (capacidad total). | `verificarCargaConsistente` | satisfecha |
| **P12** Cota de tiempo | Ninguna evacuación dura más que la suma de los peores tiempos de escalera y salida (sin esperas infinitas ni *timelocks*). | — | satisfecha |
| **P13** Peor tiempo | `sup` del reloj mientras se evacua. | `tiempoEstimadoTotal` | **363 s** |
| **P14** Mejor evacuación completa | `inf` del reloj al llegar a `FINALIZADO`. | `tiempoEstimadoTotal` | **141 s** |

- **P1** es *safety* (algo malo nunca ocurre); **P4** es *liveness* (algo bueno
  ocurre eventualmente). **P6–P8** son comprobaciones de cordura que evitan que las
  propiedades `A[]` se cumplan "vacuamente".
- **P4 no es I4.** I4 es un invariante de estado; P4 es una propiedad de progreso
  que VDM++ no puede expresar como invariante. Su contraparte en VDM++ es TC6.
- **Experimento de error:** `VERA_sin_guarda.xml` elimina la guarda de capacidad;
  entonces P1 **falla** y UPPAAL da un contraejemplo con `carga_esc = 160 > 150`.
  Esto demuestra que la guarda de capacidad (equivalente a la cláusula de capacidad
  de `esRutaValida`) es **necesaria** para la seguridad.

- **Tiempo (autómatas temporizados).** Cada aula tarda en la escalera y en la salida
  un tiempo dentro de un intervalo `[sola, compartida]` calculado con la fórmula SFPE
  de §3.5. Con aforo normal, UPPAAL da un rango de **141–275 s**; VDM++ estima
  **142.3 s** para el mismo núcleo, es decir, el **mejor caso**. El tiempo real queda
  entre ambas cotas. Terminar en 180 s es **posible** (`E<>`) pero **no está
  garantizado** (`A[]` falla): el mismo hallazgo que en VDM++.

Salida real en `uppaal/resultados.txt`; detalle y comandos en `uppaal/README.md`.

---

## 7. Los datos: el pabellón se describe en un Excel

El modelo es **independiente de los datos**: cualquier pabellón se arma con
`agregarNodo`/`agregarTramo` como subclase de `Pabellon`. Desde la Fase 6 esa
subclase **se genera desde un Excel**, el mismo que la demo carga con un botón.

### 7.1. El formato

Una fila por **elemento real** (plantilla `data/pabellon-PLANTILLA.xlsx`); las
columnas se reconocen por su nombre aunque cambie el orden o la redacción
("Ancho (m)", "Longitud", "Nivel", "Alumnos"…), y se aceptan decimales con coma:

| Columna | Qué es |
|---|---|
| `tipo` | `AULA`, `ESCALERA`, `PASILLO` o `SALIDA` (también `PUERTA` de aula/salida, `SALON`, `GRADA`…) |
| `piso` | 0 = planta baja (`PB` también vale). Una `ESCALERA` va en el piso **desde el que baja**. |
| `nombre` | libre; las escaleras se identifican por nombre ("Escalera A" en todos los pisos) |
| `ancho_m` | ancho libre → **capacidad A.130** y flujo SFPE |
| `largo_m` | distancia caminada → **tiempo** (Dijkstra) y **recorrido horizontal** (art. 26) |
| `personas` | ocupantes del aula |
| `escalera` | (opcional, en `PASILLO`) a qué escalera lleva |

**Celda vacía = supuesto**, y queda marcado así: el ancho toma el mínimo A.130
(puerta 1.00 m, escalera 1.20 m, pasillo 2.40 m); el largo, el de otro elemento
igual ya medido o, si no hay, el de referencia; las personas, 30.

### 7.2. Del Excel al grafo

`demo/js/excel.js` arma el grafo con la tipología **pasillo con aulas a un lado,
escaleras que bajan piso a piso y salidas en planta baja**: cada aula se une al
pasillo de su piso por su puerta; cada escalera tiene un descanso por piso, al
que se llega por un tramo de pasillo, y baja al descanso del piso inferior (o al
pasillo de planta baja); las salidas salen del pasillo de planta baja. Los IDs
siguen la convención de `PabellonUNSA` (aula `f·100+k`, puerta `3000+f·100+k`,
escalera `2000+f·100+60+s`, salida `90+k`…), de modo que **el Excel de referencia
reproduce exactamente el grafo verificado** (22 tramos idénticos).

El mismo lector se usa en dos lugares:

- **Demo**: botón *Cargar pabellón*; el plano (`plano.js`) se calcula solo: ancho
  del edificio según aulas y escaleras, cada escalera en el hueco que mejor respeta
  el largo del pasillo, profundidad del vestíbulo según el largo de la salida.
- **Modelo formal**: `node tools/gen_pabellon.js` escribe `model/PabellonSistemas.vdmpp`
  (y `demo/js/datos.js`); con `node tools/gen_pabellon.js data/x.xlsx Clase` se
  genera cualquier otra instancia, sobre la que corren los tests e invariantes.

### 7.3. El pabellón real de Sistemas

`data/pabellon-sistemas.xlsx` describe el pabellón de Sistemas de la UNSA, que
tiene **una sola escalera** y dos salidas. Los largos son las medidas de campo de
Dean (`data/pabellon-medidas-ACTUALIZADO.xlsx`): puertas 1.0 m, pasillo hasta la
escalera 15.5 m, escalera 10 m por piso, salida 10 m; la segunda salida no se midió
y se supone igual. **Los anchos no se midieron** (mínimo A.130) y la ocupación es la
de referencia (30). Con esos datos (T21–T23):

| | Referencia (2 escaleras) | Real (1 escalera) |
|---|---|---|
| Aulas sin ruta (sin bloqueos) | 0 | **3 (90 personas)**: la escalera admite 150 y la necesitan 240 |
| Si se bloquea la escalera 2161 | se usa la escalera B | **pisos 1 y 2 sin ruta** (punto único de falla) |
| Tiempo estimado (SFPE) | 225 s | 273 s |
| Recorrido horizontal máximo (art. 26: 45 m) | 7 m | 16.5 m — cumple |

El recorrido horizontal (`Planificador.recorridoHorizontal`) es la mayor distancia
que se camina **en un mismo piso** hasta una escalera o salida: cada tramo de
escalera corta la suma, porque el art. 26 limita el recorrido horizontal, no el
total. No incluye la distancia dentro del aula (del asiento más lejano a la
puerta), que el modelo no representa.

Lo que más puede cambiar estos resultados es **medir los anchos reales**: con una
escalera de 1.92 m (240 × 0.008) ninguna aula quedaría sin ruta.

---

## 8. Limitaciones

Lo que la verificación **no** cubre, dicho explícitamente (sección lista para el
artículo):

1. **Capacidad como total servido.** Siguiendo el texto de la A.130 (art. 22), la
   capacidad de un tramo es el total de personas que puede servir; no se modela como
   flujo (personas por segundo). Es la lectura literal y conservadora de la norma: un
   tramo ya "gastado" por aulas evacuadas no se reutiliza. La dinámica (cuánto tarda
   la gente en pasar) se aborda aparte con el modelo de tiempo.
2. **Aulas como bloques.** En el sistema cada aula se mueve como una unidad (todas
   sus personas siguen la misma ruta). §3.7 mide el costo: con 120 personas por aula,
   dividir en grupos evacuaría un 62 % más. `asignarPorGrupos` existe y está probada,
   pero no está integrada al estado del sistema (I1–I5, UPPAAL, demo). El modelo
   formal no representa el movimiento individual; la demo sí lo simula (ver §3.5),
   pero esa simulación no forma parte de la verificación formal.
3. **Tiempo estimado, no medido.** VDM++ estima el tiempo con el modelo hidráulico
   del SFPE (§3.5), que el propio Handbook califica de **optimista** (cota inferior);
   UPPAAL lo acota por arriba con intervalos (§6.3). No incluye el tiempo de reacción
   (pre-movimiento) y no se validó con un simulacro propio, sino por orden de magnitud
   con simulacros publicados. La A.130 no fija un tiempo máximo (art. 25), así que
   `T_MAX` = 180 s es una referencia.
4. **Abstracción de UPPAAL.** El model checking cubre el núcleo de contención (2
   aulas, 1 escalera, 1 salida, un bloqueo). El pabellón completo se valida con
   escenarios y trazas en VDM++, que son pruebas extensas pero **no exhaustivas**.
5. **Bloqueos irreversibles.** Un tramo bloqueado no se rehabilita durante la
   evacuación (no hay reasignación por desbloqueo).
6. **Ruta asignada ≠ ruta óptima global.** La asignación es voraz por prioridad
   (estilo CCRP: piso alto, luego mayor ocupación). Puede dejar `SIN_RUTA` a un
   aula que con otro reparto sí cabría: T18 lo demuestra con un contraejemplo
   (100 frente a 200 personas). El óptimo está especificado (`Optimalidad`, §3.6) y
   se calcula por fuerza bruta solo en pabellones pequeños; en el de referencia
   CCRP lo alcanza (T17, TC7). Para pabellones grandes queda la cota del flujo
   máximo (§3.7).
7. **Datos.** Los largos de varios tramos y el ancho de las puertas son valores de
   referencia hasta tener las mediciones de campo. Los largos afectan a la ruta que
   elige Dijkstra y al tiempo; los anchos, a la capacidad y al tiempo de cola.
8. **Obligaciones de prueba.** Las 934 obligaciones del POG (modelo; 739 de ellas marcadas
   *Unchecked in VDM++* por VDMJ) se generaron, pero no
   se descargaron con un demostrador; su cumplimiento se respalda con pruebas, no
   con demostración.

---

*VERA · UNSA 2026-B · Documento de funcionamiento.*
