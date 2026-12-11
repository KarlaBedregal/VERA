# VERA

**Especificación Formal y Validación en VDM++ de un Sistema de Evacuación Sísmica con Rutas Adaptativas para un Pabellón Universitario**

> Curso: Aspectos Formales de Especificación y Verificación · UNSA 2026-B
> Equipo: C1 · C2 · C3 · C4 · C5

---

## 1. ¿Qué es VERA?

VERA es una **especificación formal en VDM++** de un sistema que, ante una alerta sísmica, asigna dinámicamente **rutas de evacuación adaptativas** a cada aula de un pabellón universitario. El sistema calcula la ruta más segura hacia una salida, recalcula las rutas afectadas cuando una escalera o pasillo queda bloqueado, y respeta en todo momento la capacidad de aforo de cada tramo según la **Norma A.130 "Requisitos de Seguridad" del RNE**. Las propiedades críticas de seguridad se especifican mediante invariantes, precondiciones y postcondiciones en VDM++ (Parte 1) y se verifican de forma exhaustiva mediante *model checking* en UPPAAL (Parte 2). El modelo es independiente de los datos concretos: las dimensiones del pabellón se cargan como instancia, de modo que puede sustituirse por mediciones reales sin tocar la lógica.

---

## 2. Arquitectura del modelo VDM++

El modelo se organiza en **seis clases**, separadas en una capa de **datos** (topología del edificio) y una capa de **lógica** (ruteo y ciclo de vida). Ver el diagrama de clases en [`docs/diagramas/`](docs/diagramas/).

| Clase | Capa | Qué hace |
|---|---|---|
| **`Tipos`** | Datos | Tipos base (`Nodo`, `Tramo`, `Ruta`), enumeraciones de estado y las **funciones de capacidad A.130** (`capacidad`, `capacidadResidual`). Define los factores de la norma: `0.005 m/persona` para pasillos y puertas, `0.008 m/persona` para escaleras. |
| **`Pabellon`** | Datos | Grafo dirigido del edificio (nodos y tramos) con sus **invariantes estructurales** (I-P1 a I-P4): todo tramo conecta nodos existentes, el pabellón tiene al menos una salida, no hay IDs duplicados. Expone consultores del grafo y la operación `bloquearTramo`. |
| **`PabellonUNSA`** | Datos | Subclase de `Pabellon` con la **instancia de referencia**: 3 pisos, 4 aulas por piso, 2 escaleras y 2 salidas, dimensionada con los mínimos A.130. Es el escenario principal de validación. |
| **`GeneradorPabellon`** | Datos | Genera pabellones de **N pisos** paramétricamente para pruebas de **escalabilidad**, con la misma topología por piso. |
| **`Planificador`** | Lógica | Núcleo de ruteo: predicado `esRutaValida`, búsqueda **BFS** (`buscarRuta`) y **Dijkstra por tiempo de caminata** (`buscarRutaDijkstra`), asignación masiva estilo CCRP (`asignarTodas`) y gestión de carga/capacidad de los tramos (reserva, liberación y reasignación). |
| **`SistemaEvacuacion`** | Lógica | Orquesta el **ciclo de vida** de la evacuación (`INACTIVO → ALERTA → EVACUANDO → FINALIZADO` / `FINALIZADO_PARCIAL`) y concentra los **invariantes de seguridad I1–I5**, cada uno con su operación `verificarIx`. |

---

## 3. Algoritmos de ruteo

El `Planificador` implementa **dos estrategias de búsqueda de ruta**, ambas respetando la capacidad residual de cada tramo (Norma A.130) y descartando tramos bloqueados:

| Algoritmo | Operación | Qué minimiza | Uso |
|---|---|---|---|
| **BFS** | `buscarRuta` | **Número de tramos** (saltos) hasta la salida más cercana | Alternativa / comparación |
| **Dijkstra** | `buscarRutaDijkstra` | **Tiempo de caminata** acumulado: `longitud / velocidad` de cada tramo (más lento en escaleras) (**RF04**) | **Por defecto** |

El sistema usa **Dijkstra por defecto**: `asignarTodas` y `reasignarRuta` invocan `buscarRutaDijkstra`, de modo que una ruta con más tramos pero más rápida resulta preferida. La asignación sigue un **orden de prioridad estilo CCRP** (*Capacity Constrained Routing*, Lu, George & Shekhar, SSTD 2005): primero el piso más alto, y a igual piso la mayor ocupación. Al asignar cada ruta se **reserva** la capacidad correspondiente en los tramos, de modo que las asignaciones posteriores ven la capacidad residual ya consumida.

**Tiempo de evacuación** (modelo hidráulico del *SFPE Handbook*, Nelson y Mowrer): `tiempo = caminata + cola`, con caminata = Σ largo/velocidad y cola = carga del tramo más lento ÷ su flujo (1.3 pers/s por metro de ancho efectivo; 1.01 en escaleras). `verificarTiempoMax` compara con una referencia de **180 s** (la A.130 no fija un tiempo máximo, art. 25). En el pabellón de referencia sale ≈ **225 s**: el cuello de botella son las dos salidas de 1.00 m. Es una estimación **optimista** (cota inferior). Detalle en [`docs/FUNCIONAMIENTO.md` §3.5](docs/FUNCIONAMIENTO.md).

**¿Es óptima la asignación?** La clase `Optimalidad` especifica el óptimo (máximo de personas con ruta, sin exceder capacidades) y lo calcula por fuerza bruta en pabellones pequeños. En el pabellón generado CCRP lo alcanza (T17, TC7), pero **no siempre**: T18 muestra un contraejemplo donde CCRP lleva 100 personas y el óptimo 200. Detalle en [§3.6](docs/FUNCIONAMIENTO.md).

**Flujo máximo y grupos.** `flujoMaximo` (Edmonds-Karp) da una cota superior para cualquier pabellón: CCRP ≤ óptimo ≤ flujo. `asignarPorGrupos` divide un aula que no cabe entera: con 120 personas por aula salen **390 en vez de 240** (+62 %) y se alcanza el flujo máximo. Mide la ganancia; el sistema sigue moviendo aulas enteras. Detalle en [§3.7](docs/FUNCIONAMIENTO.md).

---

## 4. Invariantes de seguridad (I1–I5)

Son las garantías formales del sistema. Están documentados en `SistemaEvacuacion.vdmpp` y cada uno cuenta con una operación `verificarIx` ejecutable (incluida **`verificarI3`**), además de `verificarTodosInvariantes`.

| Invariante | Garantiza |
|---|---|
| **I1** | Toda ruta asignada (no `nil`) cumple `esRutaValida`: termina en una salida, pasa solo por tramos habilitados y respeta la capacidad residual. El sistema nunca dirige a nadie a una ruta insegura. |
| **I2** | Ningún tramo supera su **capacidad A.130**: se respeta siempre el aforo del RNE. |
| **I3** | Ninguna ruta asignada pasa por un **tramo bloqueado**. Verificado explícitamente con `verificarI3` (además de quedar implícito en I1, que exige tramos `HABILITADO`). |
| **I4** | Durante `EVACUANDO`, toda aula con ocupantes tiene **ruta asignada o está en `SIN_RUTA`**: no hay aulas en estado indeterminado. Es un **`inv` de estado**: el intérprete lo comprueba tras cada operación. |
| **I5** | `FINALIZADO` implica que la **ocupación de toda aula es 0**, y `FINALIZADO_PARCIAL` implica que **toda aula con ocupantes está `SIN_RUTA`** (requiere rescate). También es un **`inv` de estado**. No se puede cerrar con personas que sí tenían ruta (lo fuerzan las precondiciones de `finalizarEvacuacion`). |

---

## 5. Requisitos funcionales (RF01–RF05)

| RF | Descripción |
|---|---|
| **RF01** | Recibir la alerta sísmica e iniciar el proceso de evacuación. |
| **RF02** | Asignar una ruta de evacuación a cada aula ocupada hacia una salida. |
| **RF03** | Recalcular (reasignar) automáticamente las rutas afectadas al bloquearse un tramo. |
| **RF04** | Calcular la ruta **más rápida** (menor tiempo de caminata según el largo real y el tipo de tramo) respetando la capacidad A.130 (Dijkstra, `buscarRutaDijkstra`). |
| **RF05** | Finalizar la evacuación solo cuando todos los ocupantes han salido del edificio. |

---

## 6. Model checking en UPPAAL

Como complemento a la validación VDM++, el sistema se verificó de forma **exhaustiva** mediante *model checking* en UPPAAL, modelando el cuello de botella crítico del pabellón (dos aulas que comparten una escalera y una salida con capacidad acotada) como **autómatas temporizados** (relojes). El entorno elige el aforo (normal o excedido) y puede bloquear la escalera **antes o durante** la evacuación. Se verificaron **14 propiedades (P1–P14)** con `verifyta` (UPPAAL 5.0.0) más un **experimento de error**:

| Propiedad | Tipo | Correspondencia VDM++ | Resultado |
|---|---|---|---|
| **P1** Seguridad de aforo | Safety | I2 | ✓ satisfecha |
| **P2** No usar tramo bloqueado | Safety | I3 | ✓ satisfecha |
| **P3** Sin interbloqueo prematuro | Safety | — | ✓ satisfecha |
| **P4** Progreso de evacuación | Liveness | — (≈ traza TC6) | ✓ satisfecha |
| **P5** Finalización segura | Safety | I5 | ✓ satisfecha |
| **P6** Alcanzabilidad plena | Sanity | — | ✓ satisfecha |
| **P7** Alcanzabilidad parcial | Sanity | — | ✓ satisfecha |
| **P8** Bloqueo en plena evacuación | Sanity | RF03 | ✓ satisfecha |
| **P9** SIN_RUTA solo por bloqueo | Safety | I3 | ✓ satisfecha |
| **P10** Cierre parcial seguro | Safety | I5 | ✓ satisfecha |
| **P11** Conservación de carga (capacidad total) | Safety | conservación | ✓ satisfecha |
| **P12** Cota de tiempo (sin esperas infinitas) | Safety | — | ✓ satisfecha |
| **P13** Peor tiempo (`sup`) | Valor | tiempo | **363 s** |
| **P14** Mejor evacuación completa (`inf`) | Valor | tiempo | **141 s** (VDM++: 142.3 s) |

**Tiempo:** con aforo normal UPPAAL da un rango de **141–275 s**; VDM++ (modelo hidráulico) da el mejor caso, ≈ 142 s. Terminar en 180 s es **posible pero no está garantizado**, el mismo hallazgo que en VDM++ (salidas y escaleras de 1.00–1.20 m). Detalle en `uppaal/consultas_tiempo.q`.

El **experimento de error** (`VERA_sin_guarda.xml`) elimina la guarda de capacidad y demuestra, con un contraejemplo (`carga_esc = 160 > 150`), que dicha guarda es **necesaria** para la seguridad del aforo. Detalle completo, correspondencia VDM++↔UPPAAL y cómo ejecutar las consultas en **[`uppaal/README.md`](uppaal/README.md)**.

---

## 7. Diagramas UML

Las fuentes PlantUML (`.puml`), las versiones Mermaid editables y los PNG renderizados están en **[`docs/diagramas/`](docs/diagramas/)**:

- **Diagrama de clases** — las 6 clases en sus dos capas, herencia y agregaciones.
- **Diagrama de estados — Sistema** — ciclo de vida `INACTIVO → ALERTA → EVACUANDO → FINALIZADO` / `FINALIZADO_PARCIAL`.
- **Diagrama de estados — Aula** — estados `PENDIENTE → EN_TRANSITO → EVACUADA` / `SIN_RUTA`.

---

## 8. Datos y mediciones

**El modelo es independiente de los datos: un pabellón se describe en un Excel** y VERA arma solo el grafo, el plano, las rutas, la simulación y la clase VDM++. Formato (plantilla [`data/pabellon-PLANTILLA.xlsx`](data/pabellon-PLANTILLA.xlsx), una fila por elemento real; las columnas se reconocen por nombre):

| tipo | piso | nombre | ancho_m | largo_m | personas |
|---|---|---|---|---|---|
| AULA | 2 | Aula 201 | ancho de la puerta | puerta → centro del pasillo | ocupantes |
| PASILLO | 2 | Pasillo piso 2 | ancho libre | centro del pasillo → escalera | |
| ESCALERA | 2 | Escalera A | entre pasamanos | de este piso al de abajo | |
| SALIDA | 0 | Puerta principal | ancho de la puerta | pasillo → afuera | |

- **`ancho_m`** → **capacidad A.130** (`floor(ancho/0.005)` pasillo/puerta, `floor(ancho/0.008)` escalera) y flujo SFPE.
- **`largo_m`** → **tiempo de caminata** (Dijkstra, RF04), estimación de tiempo y recorrido horizontal (art. 26).
- **Celda vacía = valor supuesto**: mínimo A.130 para el ancho, el de otro elemento igual (o de referencia) para el largo, 30 personas. La demo muestra cuántas medidas son de campo y cuántas supuestas.
- Se puede describir cualquier pabellón **de pasillo con aulas a un lado, escaleras piso a piso y salidas en planta baja** (hasta 10 pisos, 9 escaleras y 9 salidas).

Pabellones incluidos:

| Excel | Qué es | En VDM++ |
|---|---|---|
| [`pabellon-referencia.xlsx`](data/pabellon-referencia.xlsx) | Referencia: 3 pisos, 4 aulas/piso, **2 escaleras**, 2 salidas, mínimos A.130 | `PabellonUNSA` (el lector reproduce exactamente su grafo) |
| [`pabellon-sistemas.xlsx`](data/pabellon-sistemas.xlsx) | **Pabellón real de Sistemas (UNSA)**: **1 escalera**, 2 salidas; largos medidos por Dean (puertas 1 m, pasillo 15.5 m, escalera 10 m, salida 10 m); anchos no medidos (mínimo A.130) | `PabellonSistemas` (generado) |

Para regenerar la demo y la clase VDM++ tras editar un Excel (`python data/gen_ejemplos.py` vuelve a crear los tres Excel de ejemplo):

```bash
node tools/gen_pabellon.js                                   # demo/js/datos.js + model/PabellonSistemas.vdmpp
node tools/gen_pabellon.js data/otro.xlsx PabellonOtro       # otra instancia → model/PabellonOtro.vdmpp
```

**Lo que dice el modelo del pabellón real** (T21–T23, con 30 personas por aula y anchos A.130 supuestos):
1. La única escalera (1.20 m → 150 personas) no alcanza para los 240 ocupantes de los pisos 1 y 2: **3 aulas del piso 1 (90 personas) quedan sin ruta** aun sin bloqueos.
2. **Punto único de falla**: si se bloquea la escalera, las 8 aulas de los pisos 1 y 2 quedan sin ruta (en el de referencia se resuelve con la escalera B).
3. Tiempo estimado **≈ 273 s** (referencia: 225 s).
4. **Cumple el art. 26** (recorrido horizontal ≤ 45 m): el mayor es 16.5 m (puerta 1 + pasillo 15.5).

Medir los anchos reales (puertas, escalera, salidas) es lo que más puede cambiar estos resultados.

Los archivos `pabellon-medidas*.csv/xlsx` son del formato anterior (por `elemento_id`); el lector también los acepta.

---

## 9. Cómo abrir y correr

### Especificación VDM++ (Overture / VDM VSCode)

1. El repositorio incluye el archivo **`.project`** de Overture. Importarlo con *File → Import → Existing Projects into Workspace* (o abrir la carpeta con la extensión **VDM VSCode**).
2. Verificar que `model/*.vdmpp` compila sin errores (el proyecto se compila con el *builder* de Overture VDM++).
3. Correr los **tests T1–T23** desde la clase `Test`: seleccionar la clase → *Run as VDM Launch Configuration* y llamar cada operación `Tx_…()` desde el intérprete.

**Toda la batería de una vez** (compila, corre T1–T20 y las trazas TC1–TC7, y muestra un resumen PASS/FAIL;
busca solo el VDMJ de la extensión VDM VSCode):

```bash
powershell -ExecutionPolicy Bypass -File tools/run-tests.ps1   # Windows  (-Only T10 para una sola prueba)
bash tools/run-tests.sh                                        # Git Bash, Linux o macOS
```

**Demostración por consola** (`tests/Demo.vdmpp`, imprime el estado con `IO`; en VS Code
también está en *Run and Debug*, configuraciones de `.vscode/launch.json`): `new Demo().demoNormal()`,
`demoBloqueo()` y `demoCapacidad()`. Fuera de VS Code necesita la librería estándar de VDMJ
(`stdlib-4.7.0.jar`) en el classpath; los scripts de `tools/` ya la agregan.

**Comandos sueltos** (Git Bash; usa el VDMJ que trae la extensión VDM VSCode; `lib/` es necesaria
porque `Demo` usa la clase `IO`):

```bash
J=$(find ~/.vscode/extensions/overturetool.vdm-vscode-*/resources/jars/vdmj -name "vdmj-4.7.0.jar")
java -jar "$J" -vdmpp -w model/*.vdmpp tests/*.vdmpp lib/*.vdmpp -e 1                                  # compilar
java -jar "$J" -vdmpp -w model/*.vdmpp tests/*.vdmpp lib/*.vdmpp -e "new Test().T1_evacuacionNormal()"  # un test → ()
```

| Test | Escenario |
|---|---|
| **T1** | Evacuación normal del pabellón completo (uso de salidas). |
| **T2** | Bloqueo de una escalera → reasignación. |
| **T3** | Dos bloqueos sucesivos. |
| **T4** | Capacidad exacta (flujo al límite del aforo). |
| **T5** | Ruta alternativa tras bloqueo. |
| **T6** | Todas las salidas bloqueadas → `SIN_RUTA`. |
| **T7** | Bloqueo sin impacto en rutas asignadas. |
| **T8** | Escalabilidad con `GeneradorPabellon` (N pisos). |
| **T9** | Intento de finalizar con gente adentro: la precondición (I5) **debe rechazar** la operación (`T9_finalizarConGente` / `T9_forzarViolacion`). |
| **T10** | Dijkstra vs BFS: la ruta de Dijkstra tiene **más tramos pero es más rápida** (RF04). |
| **T11** | Ciclo completo: se confirman todas las aulas, la carga **se conserva** (capacidad total servida) y `finalizarEvacuacion` → `FINALIZADO` (RF05). |
| **T12** | Finalización parcial: con el piso 2 incomunicado, `finalizarEvacuacion` no aplica pero `finalizarParcial` sí → `FINALIZADO_PARCIAL`. |
| **T13** | Reasignación CCRP: al bloquear la escalera 2161 la capacidad restante va primero al piso más alto, sin fugas de carga. |
| **T14** | Tiempo calculado a mano: 20.0 s de caminata + 65.9 s de cola = 85.9 s. |
| **T15** | La cola crece con la gente y baja con el ancho de la puerta. |
| **T16** | Un aula que **cabe** pero tarda más de 180 s se reporta en `getAulasFueraDeTiempo`. |
| **T17–T20** | Optimalidad (CCRP vs fuerza bruta), cota de flujo máximo y aulas en grupos (ver `docs/FUNCIONAMIENTO.md` §3.6–3.7). |
| **T21** | Pabellón **real** de Sistemas (`PabellonSistemas`, generado del Excel): con una sola escalera, 3 aulas del piso 1 quedan `SIN_RUTA`; I1–I5 se cumplen. |
| **T22** | Punto único de falla: bloquear la escalera deja sin ruta a los pisos 1 y 2; la planta baja sigue saliendo. |
| **T23** | Recorrido horizontal (A.130 art. 26, 45 m): 7 m en la referencia, 16.5 m en el real; un pasillo de 50 m se reporta en `getAulasFueraDeDistancia`. |

**Pruebas combinatorias** (`Traces`): en VS Code, panel *Combinatorial Testing* → clase `Traces`.
Por consola, **una traza por ejecución** (si se le envía otra línea mientras corre, VDMJ la toma como
interrupción y cancela el caso en curso):

```bash
{ echo 'runtrace Traces`TC5_Combinatoria'; sleep 25; echo quit; } | java -jar "$J" -vdmpp -w -i model/*.vdmpp tests/*.vdmpp lib/*.vdmpp
```

| Traza | Casos | Qué explora |
|---|---|---|
| **TC1–TC4** | 6 | Flujo nominal y bloqueos puntuales de escalera y salidas. |
| **TC5** Combinatoria | 399 | De 1 a 3 acciones entre 7 (bloquear escalera/salidas, confirmar cualquier aula) en todos los órdenes. |
| **TC6** Cierre siempre | 72 | 1 o 2 bloqueos de cualquiera de los 8 tramos; tras evacuar, el sistema **siempre** termina en `FINALIZADO` o `FINALIZADO_PARCIAL` (contraparte de P4 en UPPAAL). |

### Model checking (UPPAAL)

Abrir los archivos `.xml` de [`uppaal/`](uppaal/) en UPPAAL (*File → Open System*) y ejecutar las consultas `.q`. Instrucciones detalladas en [`uppaal/README.md`](uppaal/README.md).

---

## 10. Estado del proyecto

| Componente | Estado |
|---|---|
| Modelo VDM++ (8 clases) | Especificado, con invariantes I1–I5 y pre/postcondiciones. |
| Algoritmos BFS + Dijkstra (RF04) | Especificados; Dijkstra (por tiempo de caminata) activo por defecto. |
| Tiempo de evacuación (SFPE) | Estimado por aula y total; referencia 180 s. Pabellón de referencia ≈ 225 s. |
| Tests T1–T23 | **Pasan** en VDMJ 4.7.0 (T9_forzarViolacion falla por precondición, como se espera). |
| Obligaciones de prueba (POG) | 934 generadas por VDMJ para el modelo (195 de contenido + 739 marcadas *Unchecked in VDM++*; 1114 contando los tests). Respaldadas por pruebas; no se descargaron con un demostrador. |
| Trazas TC1–TC7 | **Pasan** los **645 casos** generados (TC5: 399 combinaciones de 1–3 acciones; TC6: 72, el sistema siempre llega a un estado final; TC7: 168, CCRP ≤ óptimo ≤ flujo máximo y grupos factibles). Tras cada paso se comprueban I1–I5 y la conservación de carga. |
| Model checking UPPAAL (P1–P14 + tiempo + error) | Verificado con `verifyta`; salida en `uppaal/resultados.txt`. |
| Diagramas UML | Fuentes `.puml` alineadas con el código (visibilidades, Dijkstra, `FINALIZADO_PARCIAL`). |
| Mediciones reales del pabellón | **Parciales**: largos medidos por Dean (pabellón de Sistemas, 1 escalera); anchos aún supuestos (mínimo A.130). Cualquier pabellón se carga desde un Excel. |
| **Validación funcional** | Compilación limpia (0 errores de sintaxis/tipos), T1–T23 y TC1–TC7 sin error (`tools/run-tests`: 30/30). |

> El sistema está **especificado y verificado**: los invariantes de seguridad están definidos en VDM++, la especificación compila sin errores y los escenarios T1–T23 y las trazas TC1–TC7 (645 casos) se ejecutan correctamente (además de T21–T23); las propiedades P1–P14 fueron comprobadas por *model checking* en UPPAAL. Lo que esta verificación **no** cubre (capacidad como total servido, aulas como bloque, tiempo estimado y no medido, alcance del modelo UPPAAL…) está en [`docs/FUNCIONAMIENTO.md` §8 Limitaciones](docs/FUNCIONAMIENTO.md#8-limitaciones).

Proyecto académico del curso **Aspectos Formales de Especificación y Verificación**, Universidad Nacional de San Agustín de Arequipa (**UNSA 2026-B**), destinado a una feria de proyectos.

---

## Estructura del repositorio

```
VERA/
├── model/                      # Especificación VDM++ (8 clases)
│   ├── Tipos.vdmpp             # Tipos, records y funciones de capacidad (A.130)
│   ├── Pabellon.vdmpp          # Grafo del edificio e invariantes estructurales
│   ├── PabellonSistemas.vdmpp  # Pabellón REAL (1 escalera) — GENERADO desde data/pabellon-sistemas.xlsx
│   ├── PabellonUNSA.vdmpp      # Instancia de referencia (3 pisos, 4 aulas/piso)
│   ├── GeneradorPabellon.vdmpp # Generador de pabellones de N pisos (escalabilidad)
│   ├── Planificador.vdmpp      # BFS + Dijkstra (RF04) + asignación estilo CCRP
│   ├── Optimalidad.vdmpp       # Óptimo (implícito + fuerza bruta) y flujo máximo
│   └── SistemaEvacuacion.vdmpp # Ciclo de vida e invariantes de seguridad I1–I5
├── tests/
│   ├── Test.vdmpp              # Escenarios T1–T20
│   ├── Traces.vdmpp            # Pruebas combinatorias TC1–TC7 (645 casos)
│   └── Demo.vdmpp              # Demostración por consola (demoNormal, demoBloqueo, demoCapacidad)
├── lib/IO.vdmpp                # Librería estándar IO de Overture (la usa Demo)
├── tools/                      # run-tests.ps1 / run-tests.sh (toda la batería), interprete.ps1 y
│                               # gen_pabellon.js (Excel → demo/js/datos.js y clase VDM++)
├── .vscode/                    # launch.json: compilar y correr cada test desde VS Code
├── uppaal/                     # Model checking (ver uppaal/README.md)
│   ├── VERA.xml                # Modelo principal, autómatas temporizados (P1–P14)
│   ├── VERA_sin_guarda.xml     # Experimento de error
│   ├── consultas.q             # Propiedades P1–P14
│   ├── consultas_tiempo.q      # Peor/mejor tiempo y T_MAX
│   ├── consultas_error.q       # Consultas del experimento de error
│   ├── vera_jack.xml           # Modelo alternativo (versión de octubre); no compila en UPPAAL 5, no es el oficial
│   ├── propiedades.q           # Consultas de vera_jack.xml
│   └── simulador_vera.py       # Exploración del espacio de estados en Python (referencia de vera_jack.xml)
├── data/
│   ├── pabellon-PLANTILLA.xlsx         # Plantilla para describir un pabellón (formato actual)
│   ├── pabellon-referencia.xlsx        # Pabellón de referencia (2 escaleras) = PabellonUNSA
│   ├── pabellon-sistemas.xlsx          # Pabellón real de Sistemas (1 escalera, medidas de Dean)
│   ├── gen_ejemplos.py                 # Genera los tres Excel anteriores
│   └── pabellon-medidas*.csv/xlsx      # Formato anterior (por elemento_id); también se pueden cargar
├── demo/                       # Demo visual interactiva (abrir demo/index.html, funciona sin internet)
│   ├── js/modelo.js            # Ruteo CCRP, Dijkstra por tiempo, SFPE e invariantes I1–I5 (réplica de VDM++)
│   ├── js/plano.js             # Plano arquitectónico en metros y recorridos de cada tramo
│   ├── js/sim.js               # Simulación persona a persona (SFPE, colas, sismo, narración)
│   ├── js/sketch.js            # Vista p5.js: plano, personas, corte, gráfico e interacción
│   ├── js/excel.js             # Lector del Excel de pabellón → grafo (lo usa también tools/gen_pabellon.js)
│   ├── js/datos.js             # GENERADO por tools/gen_pabellon.js: pabellones precargados
│   └── lib/                    # p5.js 1.9.4 y SheetJS 0.18.5 locales (sin CDN)
├── docs/
│   └── diagramas/              # Diagramas UML (ver docs/diagramas/README.md)
├── paper/                      # Artículo IEEE
├── .project                    # Proyecto Overture VDM++
├── PLANIFICACION.md            # Plan de proyecto por sprints
└── README.md
```

---

## Herramientas necesarias

| Herramienta | Para qué | Cómo instalar |
|---|---|---|
| VS Code | Editor principal | [code.visualstudio.com](https://code.visualstudio.com) |
| VDM VSCode | Extensión para VDM++ (sintaxis, intérprete, POG) | Buscar `vdm-vscode` en el marketplace |
| Overture | Intérprete VDM++ (incluido con la extensión) | Se instala automáticamente |
| UPPAAL | Model checker | [uppaal.org](https://uppaal.org) |

---

## Reglas de trabajo

- **Nadie sube directo a `main`.** Todo entra por Pull Request desde `develop` o desde una rama de tarea.
- Ramas de tarea: `feature/E3-XX-descripcion` (ej. `feature/E3-13-bfs`).
- Todo PR debe ser aprobado por el **revisor** asignado a la tarea.
- Commits con prefijo semántico:
  - `feat(E3-16): BFS con capacidad residual`
  - `test(E3-24): escenario T2 bloqueo de escalera`
  - `fix(E3-28): precondición de finalizarEvacuacion`
  - `docs(E3-30): sección modelo en el artículo`

### Definición de Hecho (DoD)

- [ ] El archivo compila sin errores en VDM VSCode.
- [ ] Tiene invariantes y/o pre/post donde corresponde.
- [ ] Al menos una prueba lo ejecuta.
- [ ] Entró a `develop` mediante PR aprobado por el revisor.
- [ ] Si aplica, está redactado en el artículo con su figura o tabla.

---

## Entregas

| Entregable | Fecha | Qué incluye |
|---|---|---|
| Parte 1 — VDM++ | 18 oct 2026 | Artículo IEEE · Video · Diapositivas · Código + release `v1.0-parte1` |
| Parte 2 — UPPAAL | 1 nov 2026 | Diagrama de estados · Propiedades verificadas |
| Final | 15 nov 2026 | PDF único (artículo + diapositivas) · Video final · Repo con README |

---

## Integrantes

| Código | Rol |
|---|---|
| C1 | Coordinador · Artículo (Discusión, Abstract, trazabilidad) |
| C2 | Núcleo VDM++ (`Tipos`, `Pabellon`, `SistemaEvacuacion`) |
| C3 | Datos reales · Pruebas · Artículo (Intro, Resultados) |
| C4 | Grafo · Instancia real · Diagramas · Presentación |
| C5 | Algoritmos (BFS, Dijkstra, `asignarTodas`, generador) · Pruebas combinatorias |
