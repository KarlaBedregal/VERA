#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Genera los Excel del FORMATO DESCRIPTIVO de pabellón (una fila por elemento real),
que la demo y tools/gen_pabellon.js leen con demo/js/excel.js:

  pabellon-PLANTILLA.xlsx   plantilla en blanco + hoja de instrucciones
  pabellon-referencia.xlsx  pabellón de referencia (3 pisos, 4 aulas/piso, 2 escaleras,
                            2 salidas, mínimos A.130): reproduce PabellonUNSA.vdmpp
  pabellon-sistemas.xlsx    pabellón REAL de Sistemas (UNSA): 1 escalera, 2 salidas,
                            largos medidos por Dean (data/pabellon-medidas-ACTUALIZADO.xlsx)

Celda vacía = valor no medido: la demo lo SUPONE (mínimo A.130 o el de otro elemento
igual) y lo marca como supuesto.

Uso:  python data/gen_ejemplos.py
"""
import os
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side

AQUI = os.path.dirname(os.path.abspath(__file__))
COLS = ["tipo", "piso", "nombre", "ancho_m", "largo_m", "personas", "escalera", "notas"]
ANCHOS = [11, 6, 30, 10, 10, 10, 10, 46]

AZUL = PatternFill("solid", fgColor="1F3A5F")
AMARILLO = PatternFill("solid", fgColor="FFF4C2")
GRIS = PatternFill("solid", fgColor="EEF1F5")
FINO = Side(style="thin", color="C8CED8")
BORDE = Border(left=FINO, right=FINO, top=FINO, bottom=FINO)


def hoja_medidas(ws, filas, resaltar=True):
    ws.title = "Pabellon"
    for j, c in enumerate(COLS, 1):
        x = ws.cell(row=1, column=j, value=c)
        x.font = Font(bold=True, color="FFFFFF")
        x.fill = AZUL
        x.alignment = Alignment(horizontal="center")
        ws.column_dimensions[x.column_letter].width = ANCHOS[j - 1]
    for i, f in enumerate(filas, 2):
        for j, c in enumerate(COLS, 1):
            v = f.get(c)
            x = ws.cell(row=i, column=j, value=v)
            x.border = BORDE
            if resaltar and c in ("ancho_m", "largo_m", "personas") and v is None:
                x.fill = AMARILLO
    ws.freeze_panes = "A2"


def hoja_instrucciones(wb, titulo):
    ws = wb.create_sheet("Instrucciones")
    ws.column_dimensions["A"].width = 26
    ws.column_dimensions["B"].width = 96
    texto = [
        (titulo, ""),
        ("", ""),
        ("Una fila por elemento real del pabellón. Las columnas pueden ir en otro orden.", ""),
        ("Celda vacía = no medido: VERA lo supone y lo marca como 'supuesto'.", ""),
        ("", ""),
        ("tipo", "AULA, ESCALERA, PASILLO o SALIDA."),
        ("piso", "0 = planta baja, 1, 2, ...  Una ESCALERA va en el piso DESDE el que baja."),
        ("nombre", "Libre: 'Aula 201', 'Escalera A', 'Puerta principal'. Escaleras: el mismo nombre en todos los pisos."),
        ("ancho_m", "Ancho libre en metros. AULA: puerta del aula. ESCALERA: entre pasamanos. "
                    "PASILLO: entre muros. SALIDA: puerta al exterior. Vacío = mínimo Norma A.130."),
        ("largo_m", "Distancia caminada en metros. AULA: puerta → centro del pasillo. "
                    "PASILLO: centro del pasillo → inicio de la escalera. "
                    "ESCALERA: de un piso al de abajo (los dos tramos y el descanso). "
                    "SALIDA: pasillo de planta baja → afuera."),
        ("personas", "Solo AULA: cuántas personas hay. Vacío = 30."),
        ("escalera", "Solo PASILLO, si hay varias escaleras: a cuál lleva (ej. 'A')."),
        ("", ""),
        ("Qué se puede describir", "Pabellón de pasillo con aulas a los lados, una o más escaleras que bajan "
                                   "piso a piso y salidas en planta baja (máx. 10 pisos, 9 escaleras, 9 salidas)."),
        ("Cómo usarlo", "Demo: botón 'Cargar pabellón (Excel)'.  Modelo formal: "
                        "node tools/gen_pabellon.js data/<archivo>.xlsx NombreClase"),
    ]
    for i, (a, b) in enumerate(texto, 1):
        ws.cell(row=i, column=1, value=a).font = Font(bold=(i == 1 or b != ""))
        c = ws.cell(row=i, column=2, value=b)
        c.alignment = Alignment(wrap_text=True, vertical="top")
    ws["A1"].font = Font(bold=True, size=13)


def guardar(nombre, filas, titulo, resaltar=True):
    wb = Workbook()
    hoja_medidas(wb.active, filas, resaltar)
    hoja_instrucciones(wb, titulo)
    ruta = os.path.join(AQUI, nombre)
    wb.save(ruta)
    print("ok", ruta)


# ---------------- Referencia (igual a PabellonUNSA.vdmpp) ----------------
ref = []
for p in (2, 1, 0):
    for k in range(1, 5):
        ref.append(dict(tipo="AULA", piso=p, nombre="A%d-%02d" % (p, k), ancho_m=1.0, largo_m=1.0, personas=30))
    if p > 0:
        for L in "AB":
            ref.append(dict(tipo="PASILLO", piso=p, nombre="Pasillo %d -> escalera %s" % (p, L),
                            ancho_m=2.4, largo_m=6.0, escalera=L))
        for L in "AB":
            ref.append(dict(tipo="ESCALERA", piso=p, nombre="Escalera %s" % L, ancho_m=1.2, largo_m=4.0,
                            notas="baja del piso %d al %d" % (p, p - 1)))
for L in "AB":
    ref.append(dict(tipo="SALIDA", piso=0, nombre="Salida " + L, ancho_m=1.0, largo_m=2.0))
ref.append(dict(tipo="PASILLO", piso=0, nombre="Pasillo planta baja", ancho_m=2.4,
                notas="solo da el ancho del pasillo de planta baja"))

# ---------------- Pabellón real de Sistemas (medidas de Dean) ----------------
NOTA_ANCHO = "ancho no medido: mínimo A.130"
sis = []
for p in (2, 1, 0):
    for k in range(1, 5):
        sis.append(dict(tipo="AULA", piso=p, nombre="Aula %d-%02d" % (p, k), largo_m=1.0,
                        notas="largo medido (Dean); " + NOTA_ANCHO + "; personas no medidas"))
    if p > 0:
        sis.append(dict(tipo="PASILLO", piso=p, nombre="Pasillo piso %d" % p, largo_m=15.5,
                        notas="medido (Dean): centro del pasillo → escalera"))
        sis.append(dict(tipo="ESCALERA", piso=p, nombre="Escalera principal", largo_m=10.0,
                        notas="medido (Dean); única escalera del pabellón"))
sis.append(dict(tipo="SALIDA", piso=0, nombre="Salida principal", largo_m=10.0, notas="medido (Dean)"))
sis.append(dict(tipo="SALIDA", piso=0, nombre="Salida secundaria",
                notas="existe, no medida: se supone igual a la principal"))

guardar("pabellon-referencia.xlsx", ref, "VERA · Pabellón de referencia (mínimos Norma A.130)", resaltar=False)
guardar("pabellon-sistemas.xlsx", sis, "VERA · Pabellón de Sistemas, UNSA (medidas de campo de Dean)")
guardar("pabellon-PLANTILLA.xlsx",
        [dict(tipo="AULA", piso=1, nombre="Aula 101"), dict(tipo="PASILLO", piso=1, nombre="Pasillo piso 1"),
         dict(tipo="ESCALERA", piso=1, nombre="Escalera A"), dict(tipo="AULA", piso=0, nombre="Aula 001"),
         dict(tipo="SALIDA", piso=0, nombre="Salida principal")],
        "VERA · Plantilla para describir un pabellón")
