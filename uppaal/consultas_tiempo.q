/*
 * ============================================================
 * VERA - Consultas de TIEMPO (Fase 12, automatas temporizados)
 * Modelo: uppaal/VERA.xml   (reloj global t desde la alerta)
 *
 * Uso:
 *   verifyta -q -s -t1 VERA.xml consultas_tiempo.q
 *
 * sup / inf devuelven un VALOR (no "satisfecha / no satisfecha").
 * VDM++ (modelo hidraulico SFPE) para el mismo nucleo: 142.3 s con
 * aforo normal -> cota OPTIMISTA; UPPAAL da el rango completo.
 * ============================================================
 */

/* T1 - Peor tiempo con aforo NORMAL (2 aulas x 60).
   Esperado: 275 s = 140 (escalera compartida) + 135 (salida compartida). */
sup{sistema.EVACUANDO && OCUP == OCUP_NORMAL}: t

/* T2 - Mejor tiempo de evacuacion COMPLETA con aforo normal.
   Esperado: 141 s = 73 + 68 (cada aula como si usara los tramos sola).
   Coincide con la estimacion de VDM++ (142.3 s): VDM++ es el mejor caso. */
inf{sistema.FINALIZADO && OCUP == OCUP_NORMAL}: t

/* T3 - Peor tiempo con aforo EXCEDIDO (2 aulas x 80, una queda SIN_RUTA).
   Esperado: 363 s = 184 + 179. */
sup{sistema.EVACUANDO && OCUP == OCUP_EXCEDIDO}: t

/* T4 - Es POSIBLE terminar dentro del tiempo de referencia (180 s).
   Resultado esperado: SATISFECHA. */
E<> (sistema.FINALIZADO && t <= T_MAX)

/* T5 - Se GARANTIZA terminar dentro de 180 s en todos los casos?
   Resultado esperado: NO SATISFECHA (hallazgo). Con -t1 UPPAAL da la
   ejecucion que se pasa: tramos compartidos. Coincide con VDM++, donde el
   pabellon completo estima ~225 s: el cuello de botella son los tramos
   de 1.00-1.20 m. */
A[] (sistema.EVACUANDO imply t <= T_MAX)
