vale# Guía de Sustentación Técnica en Laboratorio IoT (Tarea 6)
## Framework Backend Edge IoT 5G - Parque Industrial Bucaramanga

Este documento contiene el **guion de sustentación oral**, la **repartición de roles para el equipo de 3 estudiantes** y el **paso a paso de la demostración práctica en vivo** para obtener la máxima calificación en el laboratorio.

---

## 1. Estructura y Tiempos de la Sustentación (15 Minutos)

```
[ Min 0 - 3 ]  ──► Introducción, Problema 5G y Arquitectura MVC (Estudiante 1)
[ Min 3 - 6 ]  ──► Patrones GoF: Factory, Adapter, Strategy y Liskov (Estudiante 2)
[ Min 6 - 9 ]  ──► Persistencia Híbrida (TypeORM + Mongoose) y Observer (Estudiante 3)
[ Min 9 - 14 ] ──► Demostración Práctica en Vivo (3 Actos) (Todo el equipo)
[ Min 14 - 15] ──► Conclusiones y Pregunta Orientadora ABP (Todo el equipo)
```

---

## 2. Repartición de Diapositivas y Guion por Estudiante

### Bloque A: Contexto y Arquitectura General (Estudiante 1)
* **Diapositiva 1: Portada y Planteamiento del Reto 5G**
  - *Qué decir:* "En el marco de la metodología ABP, asumimos el rol de ingenieros de software para resolver la triple heterogeneidad (dispositivos, protocolos y seguridad) en una red privada 5G para un parque industrial en Bucaramanga..."
* **Diapositiva 2: Arquitectura MVC y Principios SOLID**
  - *Qué decir:* "Diseñamos una arquitectura desacoplada donde la capa Vista expone REST y WebSocket, el Controlador orquesta el ciclo de vida y la telemetría, y el Modelo aísla las librerías propietarias bajo los patrones GoF y persistencia híbrida..."

---

### Bloque B: Patrones de Diseño Creacionales, Estructurales y de Comportamiento (Estudiante 2)
* **Diapositiva 3: Patrón Factory y Patrón Adapter**
  - *Qué decir:* "`DeviceFactory` permite instanciar polimórficamente `CamaraIP`, `GatewayLoRa`, `PLCModbus` o `SensorAmbiental` sin que el cliente conozca los tipos concretos. El patrón `Adapter` encapsula REST, MQTT, OPC-UA y Modbus TCP bajo la interfaz uniforme `AdaptadorProtocolo` (`conectar`, `leerTelemetria`, `enviarComando`)."
* **Diapositiva 4: Patrón Strategy y Principio de Sustitución de Liskov (LSP)**
  - *Qué decir:* "Desacoplamos la seguridad del protocolo inyectando `EstrategiaAuth` (`ApiKey`, `mTLS`, `OAuth2`). Demostramos mediante pruebas formales en Jest que cualquier estrategia es sustituible por otra en tiempo de ejecución sin alterar el contrato público del adaptador, cumpliendo rigurosamente el Principio de Sustitución de Liskov."

---

### Bloque C: Observer, Persistencia Híbrida y Resiliencia (Estudiante 3)
* **Diapositiva 5: Patrón Observer y Aislamiento de Fallos**
  - *Qué decir:* "La telemetría normalizada se distribuye concurrentemente desde `SujetoTelemetria` hacia el almacén documental, el motor de alertas y el canal WebSocket. Con `Promise.allSettled`, garantizamos aislamiento operativo: si un observador o adaptador sufre un fallo, los demás siguen funcionando sin interrupción."
* **Diapositiva 6: Persistencia Híbrida bajo Fachada Única**
  - *Qué decir:* "Implementamos `ServicioPersistencia` (Patrón Facade) orquestando PostgreSQL con TypeORM (consistencia ACID para inventario y credenciales cifradas) y MongoDB con Mongoose (alta velocidad para series de tiempo temporales con índices compuestos)."

---

## 3. Demostración en Vivo en el Laboratorio (3 Actos)

### Preparación Previa en el Computador de la Sala:
1. Abrir **Terminal 1**: Iniciar el servidor backend:
   ```bash
   npm run dev
   ```
2. Abrir **Terminal 2**: Iniciar el visualizador WebSocket en tiempo real:
   ```bash
   npm run client:stream
   ```
3. Abrir **Postman**: Importar la colección `docs/edge_iot_postman_collection.json`.
4. Abrir **pgAdmin / DBeaver** (PostgreSQL) y **MongoDB Compass**.

---

### Acto 1: Demostración de Operación Continua y Streaming (2 minutos)
* **Acción:** Mostrar la Terminal 2 con el cliente WebSocket.
* **Explicación:** "Observen cómo cada 4 segundos el framework recolecta telemetría cruda heterogénea, la normaliza a magnitudes de ingeniería (Celsius, Bar, kW, dBm) y la transmite en vivo por `/stream`."
* **Acción:** Abrir MongoDB Compass y mostrar cómo los documentos entran en la colección `telemetria_edge`.

---

### Acto 2: Registro Dinámico en Vivo (Patrón Factory) (2 minutos)
* **Acción en Postman:** Ejecutar la petición `04. Factory - Registrar Nuevo Dispositivo en Vivo` (`POST /dispositivos/registro`).
* **Explicación:** "Acabamos de registrar una nueva Cámara IP Axis vía REST. La fábrica la instanció, la conectó, creó la credencial asociada en PostgreSQL y de inmediato entró al ciclo de recolección sin reiniciar el servidor."
* **Acción:** Mostrar en la Terminal 2 cómo el nuevo dispositivo aparece transmitiendo en el WebSocket. Mostrar la tabla `dispositivos` en PostgreSQL con el nuevo registro.

---

### Acto 3: Actuación Industrial e Inyección de Fallas (2 minutos)
* **Acción en Postman:** Ejecutar `05. Adapter - Enviar Comando Nativo a PLC Modbus` (`POST /dispositivos/plc-caldera-secado-01/comando`).
* **Explicación:** "Demostramos el envío de comandos nativos para encender ventilación de emergencia en la caldera."
* **Acción en Postman:** Ejecutar `08. Inyección de Falla - Dispositivo Inexistente` (devuelve `404 DISPOSITIVO_NO_REGISTRADO`) y `09. Inyección de Falla - Protocolo No Soportado` (devuelve `400 PROTOCOLO_NO_SOPORTADO`).
* **Acción en Postman:** Ejecutar `02. Monitoreo - Métricas Operativas 5G` (`GET /metricas`).
* **Explicación:** "Demostramos la jerarquía de excepciones de dominio y el panel de métricas con tasa de éxito, latencia y comandos despachados."

---

## 4. Respuesta de Cierre: Pregunta Orientadora del ABP
> "¿Cómo estructurar un framework backend orientado a objetos capaz de integrar dispositivos edge heterogéneos sobre una red 5G privada...?"

* **Conclusión Final del Equipo:**  
  "Se estructura separando el dominio de las tecnologías de comunicación mediante los 4 patrones GoF: **Factory** para la creación sin acoplamiento, **Adapter** para el aislamiento de protocolos binarios/propietarios, **Strategy** para la seguridad intercambiable cumpliendo Liskov, y **Observer** para la difusión multiconsumidor reactiva. Por último, la **persistencia híbrida** resuelve la dualidad entre la integridad relacional de los activos (PostgreSQL) y la ingesta masiva de telemetría (MongoDB)."
