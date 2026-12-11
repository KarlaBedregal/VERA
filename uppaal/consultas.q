/*
 * ============================================================
 * VERA - Consultas de verificacion (Entregable 4)
 * Propiedades P1-P14 para el modelo uppaal/VERA.xml
 * (tiempo por escenario y T_MAX: ver consultas_tiempo.q)
 *
 * Uso con la CLI de UPPAAL:
 *   verifyta -t0 VERA.xml consultas.q
 *
 * O desde la GUI: pestana Verifier, pegar cada formula.
 * ============================================================
 */

/* P1 - Seguridad de aforo (Invariante I2 / Norma A.130)
   En todo estado alcanzable ningun tramo supera su capacidad.
   Resultado esperado: SATISFECHA. */
A[] carga_esc <= CAP_ESC && carga_sal <= CAP_SAL

/* P2 - No uso de tramo bloqueado (Invariante I3)
   Si la escalera esta bloqueada, ningun aula transita por ella,
   incluso si el bloqueo ocurre con gente bajando: el canal
   broadcast `bloqueo` la desaloja en el mismo paso.
   Resultado esperado: SATISFECHA. */
A[] esc_bloqueada imply (not A1.EnEscalera && not A2.EnEscalera)

/* P3 - Ausencia de interbloqueo espurio
   El unico modo en que el sistema se detiene es habiendo alcanzado
   un estado final correcto (FINALIZADO o FINALIZADO_PARCIAL).
   NOTA: 'A[] not deadlock' NO se cumple, porque los estados finales
   legitimos no tienen transiciones de salida (son deadlocks benignos).
   Resultado esperado: SATISFECHA. */
A[] deadlock imply (sistema.FINALIZADO or sistema.FINALIZADO_PARCIAL)

/* P4 - Progreso de la evacuacion (vivacidad)
   Toda evacuacion en curso alcanza siempre una finalizacion,
   con o sin bloqueo. Contraparte VDM++: traza TC6_CierreSiempre.
   Resultado esperado: SATISFECHA. */
sistema.EVACUANDO --> (sistema.FINALIZADO or sistema.FINALIZADO_PARCIAL)

/* P5 - Finalizacion segura (Invariante I5)
   El sistema solo declara FINALIZADO cuando todas las aulas
   estan evacuadas (nunca con personas dentro).
   Resultado esperado: SATISFECHA. */
A[] sistema.FINALIZADO imply evacuadas == N_AULAS

/* P6 - Alcanzabilidad de FINALIZADO
   Confirma que el estado FINALIZADO es realmente alcanzable
   (evita que las propiedades A[] sean vacuamente ciertas).
   Resultado esperado: SATISFECHA. */
E<> sistema.FINALIZADO

/* P7 - Alcanzabilidad de FINALIZADO_PARCIAL
   Confirma que el caso con aulas SIN_RUTA es alcanzable.
   Resultado esperado: SATISFECHA. */
E<> sistema.FINALIZADO_PARCIAL

/* P8 - Bloqueo en plena evacuacion (RF03)
   Con aforo NORMAL (caben ambas) es alcanzable el caso MIXTO: una
   aula alcanza a evacuar y la otra queda sin ruta. Solo es posible
   si la escalera se bloquea DURANTE la evacuacion (no antes).
   Resultado esperado: SATISFECHA. */
E<> (A1.Evacuada && A2.SinRuta && OCUP == OCUP_NORMAL)

/* P9 - SIN_RUTA justificado
   Un aula solo queda sin ruta si la escalera esta bloqueada o si
   el aforo total excede la capacidad A.130 de la escalera.
   Resultado esperado: SATISFECHA. */
A[] ((A1.SinRuta || A2.SinRuta) imply (esc_bloqueada || 2 * OCUP > CAP_ESC))

/* P10 - Finalizacion parcial segura (Invariante I5 extendido)
   El cierre parcial solo ocurre si de verdad hay aulas sin ruta
   y todas las demas ya evacuaron.
   Resultado esperado: SATISFECHA. */
A[] sistema.FINALIZADO_PARCIAL imply (sin_ruta > 0 && evacuadas + sin_ruta == N_AULAS)

/* P11 - Conservacion de carga (capacidad TOTAL, A.130 art. 22)
   La carga de cada tramo es exactamente la suma de las aulas que
   lo usan o ya lo usaron: nada se libera al evacuar.
   Contraparte de verificarCargaConsistente en VDM++.
   Resultado esperado: SATISFECHA. */
A[] (carga_esc == ((A1.EnEscalera || A1.Saliendo || A1.Evacuada) ? OCUP : 0) + ((A2.EnEscalera || A2.Saliendo || A2.Evacuada) ? OCUP : 0) && carga_sal == ((A1.Saliendo || A1.Evacuada) ? OCUP : 0) + ((A2.Saliendo || A2.Evacuada) ? OCUP : 0))

/* P12 - Cota de tiempo (automatas temporizados)
   Ninguna evacuacion dura mas que la suma de los peores tiempos de
   escalera y salida: no hay esperas sin fin ni timelocks.
   Resultado esperado: SATISFECHA. */
A[] (sistema.EVACUANDO imply t <= T_ESC_MAX_E + T_SAL_MAX_E)

/* P13 - Peor tiempo de evacuacion (todos los escenarios).
   Devuelve un valor. Esperado: 363 s (aforo excedido, tramos compartidos). */
sup{sistema.EVACUANDO}: t

/* P14 - Mejor tiempo de evacuacion COMPLETA.
   Devuelve un valor. Esperado: 141 s (VDM++ estima 142.3 s). */
inf{sistema.FINALIZADO}: t
