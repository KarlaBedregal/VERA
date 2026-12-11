// GENERADO por tools/gen_pabellon.js desde los Excel de data/ — NO editar a mano.
// Pabellones precargados de la demo. Se puede cargar otro con el botón 'Cargar pabellón'.
window.PABELLONES = {
 "referencia": {
  "meta": {
   "proyecto": "VERA",
   "pabellon": "Referencia (2 escaleras, mínimos A.130)",
   "fuente_medidas": "data/pabellon-referencia.xlsx",
   "medidos": 44,
   "supuestos": 0,
   "anchoPasilloPB": 2.4
  },
  "ocupacionDefault": 30,
  "nodos": [
   {
    "id": 91,
    "tipo": "SALIDA",
    "piso": 0,
    "label": "Salida A",
    "orden": 0
   },
   {
    "id": 92,
    "tipo": "SALIDA",
    "piso": 0,
    "label": "Salida B",
    "orden": 1
   },
   {
    "id": 1,
    "tipo": "AULA",
    "piso": 0,
    "label": "A0-01",
    "orden": 0,
    "personas": 30,
    "fuentePersonas": "medido"
   },
   {
    "id": 2,
    "tipo": "AULA",
    "piso": 0,
    "label": "A0-02",
    "orden": 1,
    "personas": 30,
    "fuentePersonas": "medido"
   },
   {
    "id": 3,
    "tipo": "AULA",
    "piso": 0,
    "label": "A0-03",
    "orden": 2,
    "personas": 30,
    "fuentePersonas": "medido"
   },
   {
    "id": 4,
    "tipo": "AULA",
    "piso": 0,
    "label": "A0-04",
    "orden": 3,
    "personas": 30,
    "fuentePersonas": "medido"
   },
   {
    "id": 50,
    "tipo": "PASO",
    "piso": 0,
    "label": "Vestíbulo",
    "anchoPasillo": 2.4
   },
   {
    "id": 101,
    "tipo": "AULA",
    "piso": 1,
    "label": "A1-01",
    "orden": 0,
    "personas": 30,
    "fuentePersonas": "medido"
   },
   {
    "id": 102,
    "tipo": "AULA",
    "piso": 1,
    "label": "A1-02",
    "orden": 1,
    "personas": 30,
    "fuentePersonas": "medido"
   },
   {
    "id": 103,
    "tipo": "AULA",
    "piso": 1,
    "label": "A1-03",
    "orden": 2,
    "personas": 30,
    "fuentePersonas": "medido"
   },
   {
    "id": 104,
    "tipo": "AULA",
    "piso": 1,
    "label": "A1-04",
    "orden": 3,
    "personas": 30,
    "fuentePersonas": "medido"
   },
   {
    "id": 150,
    "tipo": "PASO",
    "piso": 1,
    "label": "Pasillo P1",
    "anchoPasillo": 2.4
   },
   {
    "id": 161,
    "tipo": "DESCANSO",
    "piso": 1,
    "label": "Esc. A",
    "escalera": "A",
    "orden": 0
   },
   {
    "id": 162,
    "tipo": "DESCANSO",
    "piso": 1,
    "label": "Esc. B",
    "escalera": "B",
    "orden": 1
   },
   {
    "id": 201,
    "tipo": "AULA",
    "piso": 2,
    "label": "A2-01",
    "orden": 0,
    "personas": 30,
    "fuentePersonas": "medido"
   },
   {
    "id": 202,
    "tipo": "AULA",
    "piso": 2,
    "label": "A2-02",
    "orden": 1,
    "personas": 30,
    "fuentePersonas": "medido"
   },
   {
    "id": 203,
    "tipo": "AULA",
    "piso": 2,
    "label": "A2-03",
    "orden": 2,
    "personas": 30,
    "fuentePersonas": "medido"
   },
   {
    "id": 204,
    "tipo": "AULA",
    "piso": 2,
    "label": "A2-04",
    "orden": 3,
    "personas": 30,
    "fuentePersonas": "medido"
   },
   {
    "id": 250,
    "tipo": "PASO",
    "piso": 2,
    "label": "Pasillo P2",
    "anchoPasillo": 2.4
   },
   {
    "id": 261,
    "tipo": "DESCANSO",
    "piso": 2,
    "label": "Esc. A",
    "escalera": "A",
    "orden": 0
   },
   {
    "id": 262,
    "tipo": "DESCANSO",
    "piso": 2,
    "label": "Esc. B",
    "escalera": "B",
    "orden": 1
   }
  ],
  "tramos": [
   {
    "id": 3001,
    "origen": 1,
    "destino": 50,
    "tipo": "PUERTA",
    "ancho": 1,
    "largo": 1,
    "capacidad": 200,
    "estado": "HABILITADO",
    "fuente": {
     "ancho": "medido",
     "largo": "medido"
    },
    "nombre": "A0-01"
   },
   {
    "id": 3002,
    "origen": 2,
    "destino": 50,
    "tipo": "PUERTA",
    "ancho": 1,
    "largo": 1,
    "capacidad": 200,
    "estado": "HABILITADO",
    "fuente": {
     "ancho": "medido",
     "largo": "medido"
    },
    "nombre": "A0-02"
   },
   {
    "id": 3003,
    "origen": 3,
    "destino": 50,
    "tipo": "PUERTA",
    "ancho": 1,
    "largo": 1,
    "capacidad": 200,
    "estado": "HABILITADO",
    "fuente": {
     "ancho": "medido",
     "largo": "medido"
    },
    "nombre": "A0-03"
   },
   {
    "id": 3004,
    "origen": 4,
    "destino": 50,
    "tipo": "PUERTA",
    "ancho": 1,
    "largo": 1,
    "capacidad": 200,
    "estado": "HABILITADO",
    "fuente": {
     "ancho": "medido",
     "largo": "medido"
    },
    "nombre": "A0-04"
   },
   {
    "id": 3101,
    "origen": 101,
    "destino": 150,
    "tipo": "PUERTA",
    "ancho": 1,
    "largo": 1,
    "capacidad": 200,
    "estado": "HABILITADO",
    "fuente": {
     "ancho": "medido",
     "largo": "medido"
    },
    "nombre": "A1-01"
   },
   {
    "id": 3102,
    "origen": 102,
    "destino": 150,
    "tipo": "PUERTA",
    "ancho": 1,
    "largo": 1,
    "capacidad": 200,
    "estado": "HABILITADO",
    "fuente": {
     "ancho": "medido",
     "largo": "medido"
    },
    "nombre": "A1-02"
   },
   {
    "id": 3103,
    "origen": 103,
    "destino": 150,
    "tipo": "PUERTA",
    "ancho": 1,
    "largo": 1,
    "capacidad": 200,
    "estado": "HABILITADO",
    "fuente": {
     "ancho": "medido",
     "largo": "medido"
    },
    "nombre": "A1-03"
   },
   {
    "id": 3104,
    "origen": 104,
    "destino": 150,
    "tipo": "PUERTA",
    "ancho": 1,
    "largo": 1,
    "capacidad": 200,
    "estado": "HABILITADO",
    "fuente": {
     "ancho": "medido",
     "largo": "medido"
    },
    "nombre": "A1-04"
   },
   {
    "id": 3201,
    "origen": 201,
    "destino": 250,
    "tipo": "PUERTA",
    "ancho": 1,
    "largo": 1,
    "capacidad": 200,
    "estado": "HABILITADO",
    "fuente": {
     "ancho": "medido",
     "largo": "medido"
    },
    "nombre": "A2-01"
   },
   {
    "id": 3202,
    "origen": 202,
    "destino": 250,
    "tipo": "PUERTA",
    "ancho": 1,
    "largo": 1,
    "capacidad": 200,
    "estado": "HABILITADO",
    "fuente": {
     "ancho": "medido",
     "largo": "medido"
    },
    "nombre": "A2-02"
   },
   {
    "id": 3203,
    "origen": 203,
    "destino": 250,
    "tipo": "PUERTA",
    "ancho": 1,
    "largo": 1,
    "capacidad": 200,
    "estado": "HABILITADO",
    "fuente": {
     "ancho": "medido",
     "largo": "medido"
    },
    "nombre": "A2-03"
   },
   {
    "id": 3204,
    "origen": 204,
    "destino": 250,
    "tipo": "PUERTA",
    "ancho": 1,
    "largo": 1,
    "capacidad": 200,
    "estado": "HABILITADO",
    "fuente": {
     "ancho": "medido",
     "largo": "medido"
    },
    "nombre": "A2-04"
   },
   {
    "id": 1161,
    "origen": 150,
    "destino": 161,
    "tipo": "PASILLO",
    "ancho": 2.4,
    "largo": 6,
    "capacidad": 480,
    "estado": "HABILITADO",
    "fuente": {
     "ancho": "medido",
     "largo": "medido"
    },
    "nombre": "Pasillo 1 -> escalera A"
   },
   {
    "id": 2161,
    "origen": 161,
    "destino": 50,
    "tipo": "ESCALERA",
    "ancho": 1.2,
    "largo": 4,
    "capacidad": 150,
    "estado": "HABILITADO",
    "fuente": {
     "ancho": "medido",
     "largo": "medido"
    },
    "nombre": "Escalera A",
    "escalera": "A"
   },
   {
    "id": 1162,
    "origen": 150,
    "destino": 162,
    "tipo": "PASILLO",
    "ancho": 2.4,
    "largo": 6,
    "capacidad": 480,
    "estado": "HABILITADO",
    "fuente": {
     "ancho": "medido",
     "largo": "medido"
    },
    "nombre": "Pasillo 1 -> escalera B"
   },
   {
    "id": 2162,
    "origen": 162,
    "destino": 50,
    "tipo": "ESCALERA",
    "ancho": 1.2,
    "largo": 4,
    "capacidad": 150,
    "estado": "HABILITADO",
    "fuente": {
     "ancho": "medido",
     "largo": "medido"
    },
    "nombre": "Escalera B",
    "escalera": "B"
   },
   {
    "id": 1261,
    "origen": 250,
    "destino": 261,
    "tipo": "PASILLO",
    "ancho": 2.4,
    "largo": 6,
    "capacidad": 480,
    "estado": "HABILITADO",
    "fuente": {
     "ancho": "medido",
     "largo": "medido"
    },
    "nombre": "Pasillo 2 -> escalera A"
   },
   {
    "id": 2261,
    "origen": 261,
    "destino": 161,
    "tipo": "ESCALERA",
    "ancho": 1.2,
    "largo": 4,
    "capacidad": 150,
    "estado": "HABILITADO",
    "fuente": {
     "ancho": "medido",
     "largo": "medido"
    },
    "nombre": "Escalera A",
    "escalera": "A"
   },
   {
    "id": 1262,
    "origen": 250,
    "destino": 262,
    "tipo": "PASILLO",
    "ancho": 2.4,
    "largo": 6,
    "capacidad": 480,
    "estado": "HABILITADO",
    "fuente": {
     "ancho": "medido",
     "largo": "medido"
    },
    "nombre": "Pasillo 2 -> escalera B"
   },
   {
    "id": 2262,
    "origen": 262,
    "destino": 162,
    "tipo": "ESCALERA",
    "ancho": 1.2,
    "largo": 4,
    "capacidad": 150,
    "estado": "HABILITADO",
    "fuente": {
     "ancho": "medido",
     "largo": "medido"
    },
    "nombre": "Escalera B",
    "escalera": "B"
   },
   {
    "id": 4091,
    "origen": 50,
    "destino": 91,
    "tipo": "PUERTA",
    "ancho": 1,
    "largo": 2,
    "capacidad": 200,
    "estado": "HABILITADO",
    "fuente": {
     "ancho": "medido",
     "largo": "medido"
    },
    "nombre": "Salida A"
   },
   {
    "id": 4092,
    "origen": 50,
    "destino": 92,
    "tipo": "PUERTA",
    "ancho": 1,
    "largo": 2,
    "capacidad": 200,
    "estado": "HABILITADO",
    "fuente": {
     "ancho": "medido",
     "largo": "medido"
    },
    "nombre": "Salida B"
   }
  ],
  "clave": "referencia"
 },
 "sistemas": {
  "meta": {
   "proyecto": "VERA",
   "pabellon": "Pabellón de Sistemas, UNSA (1 escalera)",
   "fuente_medidas": "data/pabellon-sistemas.xlsx",
   "medidos": 17,
   "supuestos": 19,
   "anchoPasilloPB": null
  },
  "ocupacionDefault": 30,
  "nodos": [
   {
    "id": 91,
    "tipo": "SALIDA",
    "piso": 0,
    "label": "Salida principal",
    "orden": 0
   },
   {
    "id": 92,
    "tipo": "SALIDA",
    "piso": 0,
    "label": "Salida secundaria",
    "orden": 1
   },
   {
    "id": 1,
    "tipo": "AULA",
    "piso": 0,
    "label": "Aula 0-01",
    "orden": 0,
    "personas": 30,
    "fuentePersonas": "supuesto"
   },
   {
    "id": 2,
    "tipo": "AULA",
    "piso": 0,
    "label": "Aula 0-02",
    "orden": 1,
    "personas": 30,
    "fuentePersonas": "supuesto"
   },
   {
    "id": 3,
    "tipo": "AULA",
    "piso": 0,
    "label": "Aula 0-03",
    "orden": 2,
    "personas": 30,
    "fuentePersonas": "supuesto"
   },
   {
    "id": 4,
    "tipo": "AULA",
    "piso": 0,
    "label": "Aula 0-04",
    "orden": 3,
    "personas": 30,
    "fuentePersonas": "supuesto"
   },
   {
    "id": 50,
    "tipo": "PASO",
    "piso": 0,
    "label": "Vestíbulo",
    "anchoPasillo": 2.4
   },
   {
    "id": 101,
    "tipo": "AULA",
    "piso": 1,
    "label": "Aula 1-01",
    "orden": 0,
    "personas": 30,
    "fuentePersonas": "supuesto"
   },
   {
    "id": 102,
    "tipo": "AULA",
    "piso": 1,
    "label": "Aula 1-02",
    "orden": 1,
    "personas": 30,
    "fuentePersonas": "supuesto"
   },
   {
    "id": 103,
    "tipo": "AULA",
    "piso": 1,
    "label": "Aula 1-03",
    "orden": 2,
    "personas": 30,
    "fuentePersonas": "supuesto"
   },
   {
    "id": 104,
    "tipo": "AULA",
    "piso": 1,
    "label": "Aula 1-04",
    "orden": 3,
    "personas": 30,
    "fuentePersonas": "supuesto"
   },
   {
    "id": 150,
    "tipo": "PASO",
    "piso": 1,
    "label": "Pasillo P1",
    "anchoPasillo": 2.4
   },
   {
    "id": 161,
    "tipo": "DESCANSO",
    "piso": 1,
    "label": "Esc. Principal",
    "escalera": "PRINCIPAL",
    "orden": 0
   },
   {
    "id": 201,
    "tipo": "AULA",
    "piso": 2,
    "label": "Aula 2-01",
    "orden": 0,
    "personas": 30,
    "fuentePersonas": "supuesto"
   },
   {
    "id": 202,
    "tipo": "AULA",
    "piso": 2,
    "label": "Aula 2-02",
    "orden": 1,
    "personas": 30,
    "fuentePersonas": "supuesto"
   },
   {
    "id": 203,
    "tipo": "AULA",
    "piso": 2,
    "label": "Aula 2-03",
    "orden": 2,
    "personas": 30,
    "fuentePersonas": "supuesto"
   },
   {
    "id": 204,
    "tipo": "AULA",
    "piso": 2,
    "label": "Aula 2-04",
    "orden": 3,
    "personas": 30,
    "fuentePersonas": "supuesto"
   },
   {
    "id": 250,
    "tipo": "PASO",
    "piso": 2,
    "label": "Pasillo P2",
    "anchoPasillo": 2.4
   },
   {
    "id": 261,
    "tipo": "DESCANSO",
    "piso": 2,
    "label": "Esc. Principal",
    "escalera": "PRINCIPAL",
    "orden": 0
   }
  ],
  "tramos": [
   {
    "id": 3001,
    "origen": 1,
    "destino": 50,
    "tipo": "PUERTA",
    "ancho": 1,
    "largo": 1,
    "capacidad": 200,
    "estado": "HABILITADO",
    "fuente": {
     "ancho": "supuesto",
     "largo": "medido"
    },
    "nombre": "Aula 0-01"
   },
   {
    "id": 3002,
    "origen": 2,
    "destino": 50,
    "tipo": "PUERTA",
    "ancho": 1,
    "largo": 1,
    "capacidad": 200,
    "estado": "HABILITADO",
    "fuente": {
     "ancho": "supuesto",
     "largo": "medido"
    },
    "nombre": "Aula 0-02"
   },
   {
    "id": 3003,
    "origen": 3,
    "destino": 50,
    "tipo": "PUERTA",
    "ancho": 1,
    "largo": 1,
    "capacidad": 200,
    "estado": "HABILITADO",
    "fuente": {
     "ancho": "supuesto",
     "largo": "medido"
    },
    "nombre": "Aula 0-03"
   },
   {
    "id": 3004,
    "origen": 4,
    "destino": 50,
    "tipo": "PUERTA",
    "ancho": 1,
    "largo": 1,
    "capacidad": 200,
    "estado": "HABILITADO",
    "fuente": {
     "ancho": "supuesto",
     "largo": "medido"
    },
    "nombre": "Aula 0-04"
   },
   {
    "id": 3101,
    "origen": 101,
    "destino": 150,
    "tipo": "PUERTA",
    "ancho": 1,
    "largo": 1,
    "capacidad": 200,
    "estado": "HABILITADO",
    "fuente": {
     "ancho": "supuesto",
     "largo": "medido"
    },
    "nombre": "Aula 1-01"
   },
   {
    "id": 3102,
    "origen": 102,
    "destino": 150,
    "tipo": "PUERTA",
    "ancho": 1,
    "largo": 1,
    "capacidad": 200,
    "estado": "HABILITADO",
    "fuente": {
     "ancho": "supuesto",
     "largo": "medido"
    },
    "nombre": "Aula 1-02"
   },
   {
    "id": 3103,
    "origen": 103,
    "destino": 150,
    "tipo": "PUERTA",
    "ancho": 1,
    "largo": 1,
    "capacidad": 200,
    "estado": "HABILITADO",
    "fuente": {
     "ancho": "supuesto",
     "largo": "medido"
    },
    "nombre": "Aula 1-03"
   },
   {
    "id": 3104,
    "origen": 104,
    "destino": 150,
    "tipo": "PUERTA",
    "ancho": 1,
    "largo": 1,
    "capacidad": 200,
    "estado": "HABILITADO",
    "fuente": {
     "ancho": "supuesto",
     "largo": "medido"
    },
    "nombre": "Aula 1-04"
   },
   {
    "id": 3201,
    "origen": 201,
    "destino": 250,
    "tipo": "PUERTA",
    "ancho": 1,
    "largo": 1,
    "capacidad": 200,
    "estado": "HABILITADO",
    "fuente": {
     "ancho": "supuesto",
     "largo": "medido"
    },
    "nombre": "Aula 2-01"
   },
   {
    "id": 3202,
    "origen": 202,
    "destino": 250,
    "tipo": "PUERTA",
    "ancho": 1,
    "largo": 1,
    "capacidad": 200,
    "estado": "HABILITADO",
    "fuente": {
     "ancho": "supuesto",
     "largo": "medido"
    },
    "nombre": "Aula 2-02"
   },
   {
    "id": 3203,
    "origen": 203,
    "destino": 250,
    "tipo": "PUERTA",
    "ancho": 1,
    "largo": 1,
    "capacidad": 200,
    "estado": "HABILITADO",
    "fuente": {
     "ancho": "supuesto",
     "largo": "medido"
    },
    "nombre": "Aula 2-03"
   },
   {
    "id": 3204,
    "origen": 204,
    "destino": 250,
    "tipo": "PUERTA",
    "ancho": 1,
    "largo": 1,
    "capacidad": 200,
    "estado": "HABILITADO",
    "fuente": {
     "ancho": "supuesto",
     "largo": "medido"
    },
    "nombre": "Aula 2-04"
   },
   {
    "id": 1161,
    "origen": 150,
    "destino": 161,
    "tipo": "PASILLO",
    "ancho": 2.4,
    "largo": 15.5,
    "capacidad": 480,
    "estado": "HABILITADO",
    "fuente": {
     "ancho": "supuesto",
     "largo": "medido"
    },
    "nombre": "Pasillo piso 1"
   },
   {
    "id": 2161,
    "origen": 161,
    "destino": 50,
    "tipo": "ESCALERA",
    "ancho": 1.2,
    "largo": 10,
    "capacidad": 150,
    "estado": "HABILITADO",
    "fuente": {
     "ancho": "supuesto",
     "largo": "medido"
    },
    "nombre": "Escalera principal",
    "escalera": "PRINCIPAL"
   },
   {
    "id": 1261,
    "origen": 250,
    "destino": 261,
    "tipo": "PASILLO",
    "ancho": 2.4,
    "largo": 15.5,
    "capacidad": 480,
    "estado": "HABILITADO",
    "fuente": {
     "ancho": "supuesto",
     "largo": "medido"
    },
    "nombre": "Pasillo piso 2"
   },
   {
    "id": 2261,
    "origen": 261,
    "destino": 161,
    "tipo": "ESCALERA",
    "ancho": 1.2,
    "largo": 10,
    "capacidad": 150,
    "estado": "HABILITADO",
    "fuente": {
     "ancho": "supuesto",
     "largo": "medido"
    },
    "nombre": "Escalera principal",
    "escalera": "PRINCIPAL"
   },
   {
    "id": 4091,
    "origen": 50,
    "destino": 91,
    "tipo": "PUERTA",
    "ancho": 1,
    "largo": 10,
    "capacidad": 200,
    "estado": "HABILITADO",
    "fuente": {
     "ancho": "supuesto",
     "largo": "medido"
    },
    "nombre": "Salida principal"
   },
   {
    "id": 4092,
    "origen": 50,
    "destino": 92,
    "tipo": "PUERTA",
    "ancho": 1,
    "largo": 10,
    "capacidad": 200,
    "estado": "HABILITADO",
    "fuente": {
     "ancho": "supuesto",
     "largo": "supuesto"
    },
    "nombre": "Salida secundaria"
   }
  ],
  "clave": "sistemas"
 }
};
window.DATOS = window.PABELLONES.referencia;
