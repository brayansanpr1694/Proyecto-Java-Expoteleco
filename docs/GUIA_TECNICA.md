# Guía técnica de ExpoTeleco — Edge IoT Framework 5G

## Alcance

El proyecto modela la operación de dispositivos IoT en un parque industrial piloto de Bucaramanga. Un mismo backend permite registrar equipos de distintos fabricantes, leerlos mediante una interfaz común, consultar mediciones históricas y actuar sobre un dispositivo a través de su adaptador. El proyecto se centra en orientación a objetos, patrones de diseño y persistencia híbrida.

Express expone una API HTTP real y `ws` mantiene un canal WebSocket real. Los adaptadores producen datos sintéticos y resultados de comandos de ejemplo. Las referencias a una red privada 5G, cámaras, equipos industriales y credenciales representan el escenario de laboratorio. El cliente incluido es de consola.

## Historial de desarrollo

Fechas en hora de Colombia. Los enlaces apuntan a los tres commits de implementación previos a esta guía.

| Fecha | Commit | Trabajo registrado |
| --- | --- | --- |
| 13 nov. 2026 | [`8615af17`](https://github.com/brayansanpr1694/Proyecto-Java-Expoteleco/commit/8615af17) | Base del backend Edge IoT, dominio orientado a objetos, fábricas, adaptadores, autenticación intercambiable, captura de telemetría y persistencia SQL/documental. |
| 13 nov. 2026 | [`20b8f594`](https://github.com/brayansanpr1694/Proyecto-Java-Expoteleco/commit/20b8f594) | Diseño UML para revisión, métricas operativas y pruebas de sustitución de estrategias de autenticación. |
| 27 nov. 2026 | [`f1e819a6`](https://github.com/brayansanpr1694/Proyecto-Java-Expoteleco/commit/f1e819a6) | Colección Postman, guía de sustentación y tolerancia a la indisponibilidad de PostgreSQL o MongoDB. |

La rama de implementación revisada fue `feature/edge-iot-framework` en `f1e819a6`.

## Arquitectura y código

```mermaid
flowchart TD
    HTTP["Cliente HTTP / Postman"] --> API["Express y controlador"]
    API --> S["Servicios de registro, telemetría y comandos"]
    S --> D["Dispositivos del dominio"]
    D --> P["Adaptador de protocolo"]
    P --> A["Estrategia de autenticación"]
    S --> R["Fachada de persistencia"]
    R --> PG["PostgreSQL: inventario"]
    R --> MG["MongoDB: telemetría"]
    S --> O["Observadores de telemetría"]
    O --> R
    O --> L["Motor de alertas"]
    O --> W["WebSocket /stream"]
```

| Archivo o carpeta | Responsabilidad |
| --- | --- |
| [`src/server.ts`](../src/server.ts) | Carga variables de entorno, inicia persistencia, conecta servicios, monta rutas y WebSocket, precarga equipos y programa el sondeo cada cuatro segundos. Al recibir SIGINT o SIGTERM detiene el sondeo, solicita el cierre de HTTP y WebSocket y desconecta las bases. |
| [`src/controllers/DeviceController.ts`](../src/controllers/DeviceController.ts) | Procesa solicitudes de inventario, comandos y telemetría, compone las respuestas JSON y traduce errores de dominio a HTTP. |
| [`src/domain/Device.ts`](../src/domain/Device.ts) | Define el descriptor, el contrato de telemetría, la clase abstracta `DispositivoEdge` y cuatro subclases que normalizan campos según su familia. |
| [`src/factories/DeviceFactory.ts`](../src/factories/DeviceFactory.ts) y [`AdapterFactory.ts`](../src/factories/AdapterFactory.ts) | Las fábricas seleccionan la subclase de dispositivo, el adaptador y la estrategia de autenticación. Se asigna un UUID si el descriptor omite el ID. |
| [`src/adapters/ProtocolAdapter.ts`](../src/adapters/ProtocolAdapter.ts) | Contrato común `AdaptadorProtocolo` y cuatro adaptadores. La clase base gestiona el estado de conexión y ejecuta la estrategia asignada al conectar. |
| [`src/auth/AuthStrategy.ts`](../src/auth/AuthStrategy.ts) | Contrato `EstrategiaAuth` y comportamiento de laboratorio para API key, mTLS y OAuth2. |
| [`src/services/DeviceService.ts`](../src/services/DeviceService.ts) | Crea equipos, intenta su conexión inicial, guarda el inventario y mantiene el mapa de objetos disponibles para operar durante el proceso. |
| [`src/services/TelemetryService.ts`](../src/services/TelemetryService.ts) | Coordina lecturas bajo demanda y periódicas, actualiza estado y publica la lectura normalizada. |
| [`src/services/CommandService.ts`](../src/services/CommandService.ts) | Resuelve el dispositivo, delega el comando al adaptador y actualiza métricas y último acceso. |
| [`src/observers/TelemetryObserver.ts`](../src/observers/TelemetryObserver.ts) | Administra suscripciones y distribuye cada lectura a almacenamiento, motor de alertas y WebSocket. |
| [`src/persistence/Repositories.ts`](../src/persistence/Repositories.ts) | Fachada `ServicioPersistencia`. Expone un contrato común a los servicios y selecciona la base o el almacén en memoria. |
| [`DeviceEntity.ts`](../src/persistence/DeviceEntity.ts) y [`TelemetryDocument.ts`](../src/persistence/TelemetryDocument.ts) | Entidades TypeORM de PostgreSQL y esquema Mongoose de MongoDB. |
| [`src/errors/DomainErrors.ts`](../src/errors/DomainErrors.ts) y [`index.ts`](../src/errors/index.ts) | Clases para errores de dominio y punto de reexportación. |
| [`src/utils/Logger.ts`](../src/utils/Logger.ts) y [`Metrics.ts`](../src/utils/Metrics.ts) | Registros con contexto de servicio, equipo y protocolo. Colector singleton de contadores y latencia promedio. |
| [`src/client-stream.ts`](../src/client-stream.ts) | Cliente WebSocket de consola. Imprime conexión, fabricante, protocolo, hora, métricas y metadatos 5G cuando están disponibles. |
| [`package.json`](../package.json), [`tsconfig.json`](../tsconfig.json), [`jest.config.js`](../jest.config.js), [`.env.example`](../.env.example) y [`.gitignore`](../.gitignore) | Scripts y dependencias, compilación de `src/` a `dist/` con CommonJS y ES2022, configuración de Jest, parámetros de arranque y exclusiones de Git. |
| [`test/patterns.test.ts`](../test/patterns.test.ts) | Pruebas de fábricas, adaptadores, autenticación, observadores, servicios y métricas. |

### Patrones y orientación a objetos

- **Factory.** El registro recibe datos de configuración. Las fábricas construyen las clases concretas y sus dependencias. La selección de familia y protocolo se hace por separado.
- **Adapter.** Cada implementación proporciona `conectar`, `desconectar`, `leerTelemetria` y `enviarComando`. Los servicios operan con la interfaz común.
- **Strategy.** El adaptador delega la autenticación a `EstrategiaAuth` y permite cambiarla en ejecución. La suite comprueba el contrato compartido y el intercambio sobre un adaptador.
- **Observer.** El sujeto administra observadores por nombre. Distribuye cada lectura en paralelo y registra individualmente las excepciones.
- **Facade.** Los servicios dependen de `IServicioPersistencia`. La fachada concentra el acceso a los dos motores y el almacenamiento temporal.
- **Singleton.** `ColectorMetricas.getInstancia()` comparte contadores en el proceso. El dominio usa herencia para el ciclo de vida común, encapsula la conexión y aplica polimorfismo en `normalizarTelemetria`.

## Dispositivos y protocolos

| ID precargado | Familia | Protocolo y autenticación | Datos normalizados |
| --- | --- | --- | --- |
| `cam-01-acceso-norte` | `CAMARA_IP` | `REST` y `API_KEY` | FPS, bitrate, códec y detecciones. Convierte el arreglo de detecciones a texto y extrae RSRP y SINR. |
| `gw-lora-patio-maniobras` | `GATEWAY_LORA` | `MQTT` y `OAUTH2` | Paquetes, RSSI, SNR, nodos activos, frecuencia y latencia de muestra. |
| `plc-caldera-secado-01` | `PLC_MODBUS` | `MODBUS` y `MTLS` | Temperatura, presión, voltaje, corriente, potencia y alarma. Divide los dos primeros registros entre 10 y 100, respectivamente, o usa nodos cuando se configura OPC-UA. |
| `sensor-co2-nave-industrial` | `SENSOR_AMBIENTAL` | `MQTT` y `API_KEY` | Temperatura, humedad, CO₂ y batería. El adaptador MQTT actual genera un payload de gateway. El sensor completa los campos ambientales ausentes con 24,5 °C, 60 %, 415 ppm y 95 %. |

La fábrica también acepta `OPC_UA`. El piloto arranca con Modbus para el PLC. REST representa una lectura HTTP y prepara encabezados. MQTT construye temas bajo `5g/iot/{id}/` y simula mensajes. OPC-UA construye un destino `opc.tcp://` y simula lectura de nodos y respuesta de un método. Modbus devuelve registros y bobinas de muestra y usa `unitId=1` por defecto. Las cuatro implementaciones devuelven datos localmente.

API key comprueba que la clave tenga contenido y permite configurar su encabezado. OAuth2 genera y conserva un token de demostración por una hora. mTLS comprueba un marcador de formato de certificado y prepara encabezados de ejemplo. Estas estrategias ilustran el contrato del adaptador. El servidor Express y el canal WebSocket carecen de autenticación de clientes en esta versión.

## Flujos de operación

### Registro y arranque

1. El servidor inicializa la persistencia y crea los servicios. El registro de los cuatro dispositivos piloto sigue el mismo flujo que un registro solicitado por la API.
2. La fábrica interpreta el descriptor y crea el dispositivo con su adaptador y estrategia.
3. El registro intenta conectar. Si la conexión inicial falla, registra una advertencia y sigue con el guardado. El campo `activo` refleja el resultado de conexión del objeto.
4. Guarda los metadatos y además incorpora el objeto a su mapa en memoria. Ese mapa alimenta el listado HTTP y las operaciones sobre equipos.

### Telemetría y alertas

1. Cada cuatro segundos se disparan lecturas para los equipos del mapa. `POST /dispositivos/:id/recolectar` fuerza una lectura puntual.
2. El adaptador entrega el payload crudo. La subclase del dispositivo lo transforma al contrato `TelemetriaNormalizada`. La medición incluye UUID, ID y tipo del equipo, fabricante, protocolo, fecha, métricas, estado y payload original. Los metadatos 5G dependen de la familia.
3. El servicio actualiza el último acceso y notifica al sujeto. Los observadores almacenan el dato, evalúan reglas y difunden el evento a clientes WebSocket abiertos.
4. El ciclo aísla las excepciones por equipo y el sujeto aísla las de cada observador. Un resultado de lectura exitoso puede coexistir con una excepción del observador de almacenamiento. Para comprobar que la medición se conservó, consulta el histórico.

| Regla | Nivel |
| --- | --- |
| `temperaturaCelsius > 75` | `CRITICAL` |
| `bateriaPorcentaje < 20` | `WARNING` |
| `eventosDeteccion` contiene `persona_detectada` | `INFO` |

El motor conserva las últimas 100 alertas en memoria. Las reglas se vuelven a evaluar con cada lectura, así que un mismo evento de prueba puede producir varias alertas en ciclos sucesivos. El PLC piloto convierte 1024 a 102,4 °C, lo que permite demostrar la alerta crítica.

### Comandos y monitoreo

El controlador valida `accion`, el servicio resuelve el equipo y su adaptador devuelve un resultado de demostración con indicador de éxito, mensaje, código, datos y fecha. El cuerpo admite `parametros` y `timeoutMs`. Los adaptadores reciben `timeoutMs` como parte del contrato y carecen de temporizador de ejecución asociado.

`/health` informa que el proceso responde y reporta dispositivos, clientes WebSocket y alertas recientes. `/metricas` informa lecturas exitosas y fallidas, intentos por protocolo, tasa de éxito, comandos, alertas por nivel y promedio de muestras positivas de latencia. Los contadores viven en el proceso y la latencia representa valores simulados. `/health` puede responder `UP` con las bases en modo temporal.

## Persistencia y configuración

| Almacén | Responsabilidad y comportamiento |
| --- | --- |
| PostgreSQL + TypeORM | Tablas `dispositivos` y `credenciales`, relacionadas uno a uno. Guarda inventario, estado, marcas de tiempo, configuración y metadatos. |
| MongoDB + Mongoose | Colección `telemetria_edge`. Guarda un documento por lectura, con métricas flexibles e índice compuesto por `dispositivoId` y fecha descendente. |
| Memoria | Inventario en un mapa de entidades y hasta 5.000 lecturas globales en una lista. El proceso pierde estos datos al reiniciar. |

En modo híbrido se intenta conectar a ambas bases por separado. Si PostgreSQL falla al iniciar, el inventario usa memoria. Si MongoDB se encuentra desconectado, el histórico y las escrituras de telemetría usan memoria. Las muestras temporales carecen de sincronización automática hacia las bases. Un fallo de escritura con una conexión activa se propaga como error de persistencia al llamador. El histórico ordena por fecha descendente, admite una fecha inicial inclusiva y usa 50 registros como límite por defecto. MongoDB devuelve `telemetriaId` en sus documentos y el modo memoria conserva el campo de dominio `id`.

El arranque precarga los pilotos. El registro operativo en memoria carece de rehidratación desde PostgreSQL, así que equipos añadidos vía API pueden seguir en la tabla y quedar fuera del listado y del sondeo tras reiniciar. El histórico en MongoDB se puede consultar por ID aunque el equipo esté fuera del registro operativo.

### Arranque con bases

1. Inicia PostgreSQL y crea la base `edge_iot_db`. Usa una cuenta local con permisos para crear las tablas de laboratorio.
2. Inicia MongoDB y configura una URI accesible. Mongoose trabaja sobre la base indicada y la colección se materializa al almacenar lecturas.
3. Copia [`.env.example`](../.env.example) a `.env`. Ajusta `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `MONGO_URI` y `PERSISTENCE_MODE=hybrid`. El puerto HTTP se fija con `PORT` y el valor por defecto es 3000.
4. Ejecuta `npm run dev`. Revisa en la consola la confirmación de cada conexión. Si solo tienes PostgreSQL, el inventario puede persistir allí mientras la telemetría queda en memoria.

TypeORM usa `synchronize: true` fijo. El valor `DB_SYNCHRONIZE` del ejemplo carece de efecto sobre esa configuración. El campo `credencialesCifradas` guarda JSON serializado sin cifrado. Usa credenciales de laboratorio.

## API REST y WebSocket

Base local `http://localhost:3000`. Los POST con cuerpo usan `Content-Type: application/json`.

| Método y ruta | Entrada | Resultado |
| --- | --- | --- |
| `GET /health` | — | 200. Estado, uptime y cantidades de equipos, clientes y alertas recientes. |
| `GET /metricas` | — | 200. Contadores y latencia media del proceso. |
| `GET /alertas` | — | 200. `total` y `alertas` recientes. |
| `GET /dispositivos` | — | 200. `total` y `datos` del registro operativo. |
| `POST /dispositivos/registro` | Descriptor del dispositivo | 201. Datos del equipo creado sin incluir credenciales. |
| `POST /dispositivos/:id/recolectar` | ID en la URL | 200. Lectura normalizada en `datos`. Un ID desconocido produce 404. |
| `POST /dispositivos/:id/comando` | ID en la URL, `accion`, `parametros?`, `timeoutMs?` | 200. `resultado` del adaptador. Un ID desconocido produce 404. |
| `GET /dispositivos/:id/telemetria` | ID en la URL, `desde?` en formato ISO 8601, `limite?` numérico | 200. Histórico reciente en `datos`. Un ID sin mediciones devuelve `total: 0`. |
| `WS /stream` | Abrir `ws://localhost:3000/stream` | `CONEXION_ESTABLECIDA` al conectar y `TELEMETRIA_NORMALIZADA` con `datos` por cada lectura publicada. |

El controlador comprueba `nombre`, `tipo`, `protocolo` y `direccionRed` en el registro. Envía también `fabricante`, `tipoAutenticacion` y `credenciales` para satisfacer el descriptor de dominio. `id`, `puerto` y `metadataAdicional` son opcionales. La fábrica recibe `direccionRed` y el campo `puerto` carece de uso efectivo en la selección de adaptador.

| Código | Casos |
| --- | --- |
| 400 | Campos obligatorios ausentes, acción ausente o `PROTOCOLO_NO_SOPORTADO`. |
| 401 | `AUTENTICACION_FALLIDA` cuando este error llega directamente al controlador. El registro captura internamente el fallo de conexión inicial. |
| 404 | `DISPOSITIVO_NO_REGISTRADO` al ejecutar comandos o recolectar una lectura puntual con ID desconocido. |
| 422 | `TELEMETRIA_CORRUPTA` si el servicio captura un fallo durante la recolección o su procesamiento. |
| 500 | Errores de persistencia, comandos fallidos por excepción y errores internos sin mapeo específico. |

## Demostración de principio a fin

Arranca en modo memoria siguiendo el [README](../README.md). En otra terminal:

```bash
npm run client:stream
```

Desde una tercera terminal con Bash, consulta el estado, añade una cámara y fuerza una lectura:

```bash
curl -s http://localhost:3000/health
curl -s http://localhost:3000/dispositivos

curl -s -X POST http://localhost:3000/dispositivos/registro \
  -H 'Content-Type: application/json' \
  -d '{"id":"cam-demo","nombre":"Cámara de laboratorio","tipo":"CAMARA_IP","fabricante":"Demo","protocolo":"REST","direccionRed":"http://example.invalid","tipoAutenticacion":"API_KEY","credenciales":{"apiKey":"demo"}}'

curl -s -X POST http://localhost:3000/dispositivos/plc-caldera-secado-01/recolectar
curl -s 'http://localhost:3000/dispositivos/plc-caldera-secado-01/telemetria?limite=1'

curl -s -X POST http://localhost:3000/dispositivos/plc-caldera-secado-01/comando \
  -H 'Content-Type: application/json' \
  -d '{"accion":"DIAGNOSTICO"}'

curl -s http://localhost:3000/alertas
curl -s http://localhost:3000/metricas
curl -i -X POST http://localhost:3000/dispositivos/fantasma/recolectar
```

El estado inicial muestra cuatro equipos. La nueva cámara queda operativa durante el proceso. La lectura del PLC aparece en el histórico y en la terminal WebSocket, y genera una alerta crítica. La última solicitud devuelve 404. En PowerShell puedes usar Postman para reproducir los mismos pasos. Si cambias el puerto del servidor, configura `WS_URL` en el entorno de la terminal del cliente antes de ejecutar su script.

La [colección Postman](edge_iot_postman_collection.json) contiene nueve solicitudes. Su caso 08 consulta el histórico de un ID desconocido, cuyo resultado observado es HTTP 200 con lista vacía. Para demostrar HTTP 404, usa `POST /dispositivos/dispositivo-fantasma-999/recolectar`.

## Verificación y alcance de las pruebas

| Comprobación | Resultado |
| --- | --- |
| `npm run build` | Compilación de TypeScript exitosa. |
| `npm test` | 18 de 18 pruebas Jest aprobadas. Cubren selección de clases, interfaz de adaptadores, estrategias y Liskov, aislamiento de observadores, alertas, comandos, histórico en memoria y métricas. El error del observador `ObsFallido` en la consola es intencional. |
| Demostración HTTP y WebSocket | Verificada con Node.js 24 en modo memoria. Se comprobó arranque, inventario, registro, protocolo inválido, lectura del PLC, histórico, comando simulado, alertas, métricas, ambos eventos WS y respuesta ante un ID desconocido. |
| PostgreSQL y MongoDB conectados | Comportamiento documentado a partir de las implementaciones. La verificación ejecutada para esta guía usó modo memoria. |

Para seguir el flujo en el código, empieza por [`server.ts`](../src/server.ts), sigue una ruta de [`DeviceController.ts`](../src/controllers/DeviceController.ts) y abre el servicio correspondiente. Para extender el proyecto, una familia nueva requiere su normalizador y un caso en `DeviceFactory`. Un protocolo nuevo requiere implementar `AdaptadorProtocolo` y registrarlo en `AdapterFactory`. Un consumidor nuevo puede implementar `ObservadorTelemetria` y suscribirse al servicio sin alterar los adaptadores.
