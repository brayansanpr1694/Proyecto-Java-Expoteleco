# Documento de Diseño Arquitectónico y Modelado UML
## Framework Backend Orientado a Objetos para Dispositivos Edge Heterogéneos en Redes 5G Privadas
**Metodología:** Aprendizaje Basado en Problemas (ABP)  
**Escenario:** Parque Industrial Bucaramanga 4.0  
**Equipo de Desarrollo:** Centro de Operaciones IoT / Estudiantes de Ingeniería  
**Documento para Revisión por Pares (Peer-Review)**

---

## 1. Respuesta a la Pregunta Orientadora del Proceso

> **Pregunta:** *¿Cómo estructurar un framework backend orientado a objetos capaz de integrar dispositivos edge heterogéneos sobre una red 5G privada, desacoplando protocolos y esquemas de autenticación mediante patrones de diseño y persistencia híbrida?*

### Argumentación Arquitectónica:

La estructuración de un framework backend robusto para redes 5G privadas exige resolver la **triple heterogeneidad** del edge computing industrial: disparidad de dispositivos (cámaras, sensores, PLCs), disparidad de protocolos (REST, MQTT, OPC-UA, Modbus) y disparidad de esquemas de autenticación (API-Key, mTLS, OAuth2), asegurando a la vez baja latencia, resiliencia y persistencia adecuada según la naturaleza del dato.

La solución estructurada se fundamenta en:

1. **Desacoplamiento Creacional (Patrón Factory):** La lógica cliente desconoce los tipos concretos de dispositivos y bibliotecas de comunicación. Mediante `DeviceFactory` y `AdapterFactory`, un descriptor de descubrimiento ligero (JSON) basta para instanciar en tiempo de ejecución la subclase especializada de `DispositivoEdge` y su adaptador correspondiente.
2. **Abstracción de Protocolos Propietarios (Patrón Adapter):** Toda biblioteca de fabricante o protocolo queda confinada tras el contrato uniforme `AdaptadorProtocolo` (`conectar`, `leerTelemetria`, `enviarComando`). El dominio de la aplicación opera contra interfaces estándar sin contaminarse con paquetes binarios Modbus, topics MQTT o llamadas HTTP REST.
3. **Seguridad Intercambiable en Caliente (Patrón Strategy + Principio de Sustitución de Liskov):** La autenticación no es responsabilidad del protocolo sino de una estrategia inyectada (`EstrategiaAuth`). Esto permite elevar el nivel de seguridad de un dispositivo (p. ej. de API-Key a mTLS o OAuth2) sin alterar una sola línea de código del adaptador ni del cliente.
4. **Distribución Multiconsumidor Asíncrona (Patrón Observer con Aislamiento de Fallos):** La telemetría normalizada se difunde desde un `SujetoTelemetria` a consumidores desacoplados (almacén documental, motor de alertas industriales, canal WebSocket para dashboards en vivo). El uso de `Promise.allSettled` y bloques aislados garantiza que la falla o lentitud de un observador no afecte a los demás.
5. **Persistencia Híbrida Bajo Fachada Única (Pattern Facade):** Se separan los metadatos estructurados de ciclo de vida (inventario, políticas, credenciales cifradas en PostgreSQL mediante TypeORM) de la telemetría masiva de series temporales (MongoDB mediante Mongoose), exponiendo una interfaz unificada (`ServicioPersistencia`) al resto del backend.

---

## 2. Arquitectura Lógica en Capas (Patrón MVC)

```mermaid
flowchart TD
    subgraph VISTA["Capa Vista (Presentación & Streaming)"]
        RutasREST["API REST Express\n/dispositivos (CRUD, Comandos, Histórico)"]
        WSServer["Canal WebSocket /stream\n(Streaming en Vivo de Telemetría)"]
        DashSCADA["Dashboards Web / Consola de Operador SCADA"]
    end

    subgraph CONTROLADOR["Capa Controlador (Servicios de Aplicación)"]
        SReg["ServicioRegistro\n(Gestión Ciclo de Vida)"]
        STel["ServicioTelemetria\n(Orquestación Adaptadores & Observers)"]
        SCom["ServicioComandos\n(Despacho de Acciones Edge)"]
        LoggerMetricas["StructuredLogger & ColectorMetricas\n(Trazabilidad 5G)"]
    end

    subgraph MODELO["Capa Modelo (Dominio, Patrones & Persistencia)"]
        subgraph DOMINIO["Dominio & Fábrica"]
            DFactory["DeviceFactory & AdapterFactory"]
            DEdge["DispositivoEdge (Abstracto)\nCamaraIP | GatewayLoRa | PLCModbus | SensorAmbiental"]
        end

        subgraph ADAPTADORES["Adaptadores & Estrategias"]
            AdpProt["AdaptadorProtocolo (Interfaz)\nRestAdapter | MqttAdapter | OpcUaAdapter | ModbusAdapter"]
            StratAuth["EstrategiaAuth (Interfaz)\nApiKeyAuth | MtlsAuth | OAuth2Auth"]
        end

        subgraph OBSERVADORES["Distribución de Telemetría"]
            Sujeto["SujetoTelemetria"]
            ObsMongo["AlmacenamientoObserver"]
            ObsAlertas["MotorAlertasObserver"]
            ObsWS["WebSocketStreamObserver"]
        end

        subgraph PERSISTENCIA["Persistencia Híbrida"]
            FachadaPersistencia["ServicioPersistencia (Fachada)"]
            PG["PostgreSQL (TypeORM)\nDispositivos & Credenciales"]
            Mongo["MongoDB (Mongoose)\nTelemetría de Alta Frecuencia"]
        end
    end

    DashSCADA --> RutasREST
    DashSCADA --> WSServer
    RutasREST --> SReg
    RutasREST --> STel
    RutasREST --> SCom
    WSServer -.-> ObsWS

    SReg --> DFactory
    SReg --> FachadaPersistencia
    STel --> DEdge
    STel --> Sujeto
    SCom --> DEdge

    DFactory --> DEdge
    DFactory --> AdpProt
    DEdge o-- AdpProt
    AdpProt o-- StratAuth

    Sujeto --> ObsMongo
    Sujeto --> ObsAlertas
    Sujeto --> ObsWS
    ObsMongo --> FachadaPersistencia

    FachadaPersistencia --> PG
    FachadaPersistencia --> Mongo
```

---

## 3. Diagrama de Clases UML Integral

```mermaid
classDiagram
    direction TB

    %% Jerarquía de Dominio
    class DispositivoEdge {
        <<abstract>>
        +string id
        +string nombre
        +TipoDispositivo tipo
        +string fabricante
        +TipoProtocolo protocolo
        +string direccionRed
        #AdaptadorProtocolo adaptador
        +boolean activo
        +Date ultimoAcceso
        +conectar() Promise~boolean~
        +desconectar() Promise~void~
        +recolectarTelemetria() Promise~TelemetriaNormalizada~
        +enviarComando(comando) Promise~ResultadoComando~
        +normalizarTelemetria(cruda)* TelemetriaNormalizada
    }

    class CamaraIP {
        +normalizarTelemetria(cruda) TelemetriaNormalizada
    }
    class GatewayLoRa {
        +normalizarTelemetria(cruda) TelemetriaNormalizada
    }
    class PLCModbus {
        +normalizarTelemetria(cruda) TelemetriaNormalizada
    }
    class SensorAmbiental {
        +normalizarTelemetria(cruda) TelemetriaNormalizada
    }

    DispositivoEdge <|-- CamaraIP
    DispositivoEdge <|-- GatewayLoRa
    DispositivoEdge <|-- PLCModbus
    DispositivoEdge <|-- SensorAmbiental

    %% Patrón Adapter
    class AdaptadorProtocolo {
        <<interface>>
        +TipoProtocolo tipoProtocolo
        +string direccionDestino
        +boolean estaConectado
        +conectar() Promise~boolean~
        +desconectar() Promise~void~
        +leerTelemetria() Promise~TelemetriaCruda~
        +enviarComando(comando) Promise~ResultadoComando~
        +asignarEstrategiaAuth(estrategia)
        +obtenerEstrategiaAuth() EstrategiaAuth
    }

    class BaseAdaptadorProtocolo {
        <<abstract>>
        #boolean _conectado
        #EstrategiaAuth estrategiaAuth
        #autenticarSiAplica() Promise~void~
    }

    class RestAdapter {
        +leerTelemetria()
        +enviarComando(comando)
    }
    class MqttAdapter {
        -string topicTelemetria
        -string topicComandos
        +leerTelemetria()
        +enviarComando(comando)
    }
    class OpcUaAdapter {
        -string endpointUrl
        +leerTelemetria()
        +enviarComando(comando)
    }
    class ModbusAdapter {
        -number unitId
        +leerTelemetria()
        +enviarComando(comando)
    }

    AdaptadorProtocolo <|.. BaseAdaptadorProtocolo
    BaseAdaptadorProtocolo <|-- RestAdapter
    BaseAdaptadorProtocolo <|-- MqttAdapter
    BaseAdaptadorProtocolo <|-- OpcUaAdapter
    BaseAdaptadorProtocolo <|-- ModbusAdapter
    DispositivoEdge o-- AdaptadorProtocolo : usa

    %% Patrón Strategy
    class EstrategiaAuth {
        <<interface>>
        +TipoAutenticacion tipo
        +autenticar(contexto) Promise~ResultadoAuth~
        +inyectarCredenciales(peticion) void
    }

    class ApiKeyAuthStrategy {
        -string apiKey
        -string headerName
        +autenticar(contexto)
        +inyectarCredenciales(peticion)
    }
    class MtlsAuthStrategy {
        -string certificadoCliente
        -string clavePrivada
        +autenticar(contexto)
        +inyectarCredenciales(peticion)
    }
    class OAuth2AuthStrategy {
        -string clientId
        -string clientSecret
        -string tokenActual
        +autenticar(contexto)
        +inyectarCredenciales(peticion)
    }

    EstrategiaAuth <|.. ApiKeyAuthStrategy
    EstrategiaAuth <|.. MtlsAuthStrategy
    EstrategiaAuth <|.. OAuth2AuthStrategy
    BaseAdaptadorProtocolo o-- EstrategiaAuth : aplica

    %% Patrón Observer
    class ObservadorTelemetria {
        <<interface>>
        +string nombre
        +actualizar(telemetria) Promise~void~
    }

    class SujetoTelemetria {
        -Map observadores
        +suscribir(observador) void
        +desuscribir(nombre) boolean
        +notificar(telemetria) Promise~void~
    }

    class AlmacenamientoObserver {
        +actualizar(telemetria)
    }
    class MotorAlertasObserver {
        +actualizar(telemetria)
        +obtenerAlertas()
    }
    class WebSocketStreamObserver {
        +actualizar(telemetria)
    }

    ObservadorTelemetria <|.. AlmacenamientoObserver
    ObservadorTelemetria <|.. MotorAlertasObserver
    ObservadorTelemetria <|.. WebSocketStreamObserver
    SujetoTelemetria o-- ObservadorTelemetria : notifica
```

---

## 4. Diagramas de Secuencia de Procesos Clave

### A. Flujo de Descubrimiento y Registro de Dispositivo (Patrón Factory)

```mermaid
sequenceDiagram
    autonumber
    actor Operador as Operador / Red 5G
    participant Controller as DeviceController
    participant SReg as ServicioRegistro
    participant DFactory as DeviceFactory
    participant AdpFactory as AdapterFactory
    participant Dev as DispositivoEdge
    participant Adp as AdaptadorProtocolo
    participant Persistencia as ServicioPersistencia (PostgreSQL)

    Operador->>Controller: POST /dispositivos/registro (Descriptor JSON)
    Controller->>SReg: registrarDispositivo(descriptor)
    SReg->>DFactory: crear(descriptor)
    DFactory->>AdpFactory: crear(protocolo, auth, credenciales)
    AdpFactory-->>DFactory: Instancia AdaptadorProtocolo
    DFactory-->>SReg: Instancia DispositivoEdge (Camara, PLC, etc.)
    SReg->>Dev: conectar()
    Dev->>Adp: conectar()
    Adp-->>Dev: true (conectado)
    SReg->>Persistencia: guardarDispositivo(dev, credenciales)
    Persistencia-->>SReg: DispositivoEntidad guardada
    SReg-->>Controller: Dispositivo Registrado
    Controller-->>Operador: 201 Created (ID, Metadata, Estado ONLINE)
```

### B. Flujo de Recolección Periódica y Distribución (Patrón Observer)

```mermaid
sequenceDiagram
    autonumber
    participant STel as ServicioTelemetria
    participant Dev as DispositivoEdge
    participant Adp as AdaptadorProtocolo
    participant Sujeto as SujetoTelemetria
    participant ObsMongo as AlmacenamientoObserver
    participant ObsAlertas as MotorAlertasObserver
    participant ObsWS as WebSocketStreamObserver
    participant WSClient as Dashboards / WebSocket Clientes

    loop Cada 4 segundos (Timer)
        STel->>Dev: recolectarTelemetria()
        Dev->>Adp: leerTelemetria()
        Adp-->>Dev: TelemetriaCruda (Payload de fabricante)
        Dev->>Dev: normalizarTelemetria(cruda)
        Dev-->>STel: TelemetriaNormalizada (Schema unificado)
        STel->>Sujeto: notificar(normalizada)
        par Notificación paralela aislada
            Sujeto->>ObsMongo: actualizar(normalizada)
            ObsMongo->>ObsMongo: Guardar en MongoDB (Mongoose)
        and
            Sujeto->>ObsAlertas: actualizar(normalizada)
            ObsAlertas->>ObsAlertas: Evaluar umbrales (Temp > 75°C, etc.)
        and
            Sujeto->>ObsWS: actualizar(normalizada)
            ObsWS->>WSClient: Broadcast JSON en /stream
        end
    end
```

---

## 5. Justificación y Cumplimiento de Principios SOLID

| Principio SOLID | Cómo se aplica en el Framework |
| :--- | :--- |
| **S - Single Responsibility (Responsabilidad Única)** | Cada clase tiene un único motivo de cambio. `RestAdapter` solo conoce detalles de HTTP; `ApiKeyAuthStrategy` solo sabe inyectar claves de API; `AlmacenamientoObserver` solo persiste en MongoDB; `MotorAlertasObserver` solo audita umbrales industriales. |
| **O - Open/Closed (Abierto/Cerrado)** | El framework está abierto a la extensión pero cerrado a la modificación. Añadir un nuevo protocolo (p. ej. Zigbee o CoAP) solo requiere implementar una nueva clase derivada de `BaseAdaptadorProtocolo` y registrarla en `AdapterFactory`, sin alterar el dominio ni los controladores. |
| **L - Liskov Substitution (Sustitución de Liskov)** | Cualquier subclase de `DispositivoEdge` puede sustituir a la clase base sin que `ServicioTelemetria` o `ServicioComandos` experimenten efectos colaterales. Igualmente, cualquier `EstrategiaAuth` satisface el contrato de `autenticar()` e `inyectarCredenciales()`, probado explícitamente en el test suite. |
| **I - Interface Segregation (Segregación de Interfaces)** | Las interfaces son pequeñas y específicas. Los observadores implementan únicamente `ObservadorTelemetria` (`actualizar()`); los adaptadores implementan `AdaptadorProtocolo` (`conectar()`, `leerTelemetria()`, `enviarComando()`); las estrategias implementan `EstrategiaAuth`. Ninguna clase se ve obligada a implementar métodos que no utiliza. |
| **D - Dependency Inversion (Inversión de Dependencias)** | Los módulos de alto nivel (`ServicioTelemetria`, `ServicioComandos`) no dependen de módulos concretos de bajo nivel (`ModbusAdapter`, `OAuth2AuthStrategy`), sino de abstracciones (`AdaptadorProtocolo`, `EstrategiaAuth`, `IServicioPersistencia`). |

---

## 6. Modelo de Persistencia Híbrida

1. **Almacén Relacional (PostgreSQL + TypeORM):**
   - **Propósito:** Registro estático, inventario de activos, trazabilidad del parque industrial y credenciales cifradas (relación 1 a 1 entre `DispositivoEntidad` y `CredencialEntidad`).
   - **Garantías:** Integridad referencial (ACID), claves foráneas y auditoría de creación y actualización.
2. **Almacén Documental (MongoDB + Mongoose):**
   - **Propósito:** Telemetría de alta frecuencia y esquemas dinámicos (`TelemetriaDoc`).
   - **Garantías:** Inserciones de alta velocidad sin bloqueos, índice compuesto `{ dispositivoId: 1, timestamp: -1 }` para consultas analíticas de series temporales.
3. **Fachada Unificada (`ServicioPersistencia`):**
   - Oculta la complejidad de dos sistemas de bases de datos diferentes tras una API unificada. Incluye conmutación automática a memoria en modo desarrollo/testing sin requerir Docker obligatorio.

---

## 7. Robustez, Aislamiento de Fallos y Métricas Operativas

- **Jerarquía de Excepciones:** Clase base `DominioIoTError` con subtipos tipados: `DispositivoNoRegistradoError`, `ProtocoloNoSoportadoError`, `AutenticacionFallidaError`, `TelemetriaCorruptaError`, `PersistenciaFallidaError` y `ComandoDispositivoError`.
- **Aislamiento por Dispositivo:** El ciclo de recolección en `ServicioTelemetria` utiliza `Promise.allSettled`. Si un PLC o sensor pierde la conexión física en la red 5G o sufre timeout, se registra el fallo estructurado con `StructuredLogger` y se incrementan las métricas en `ColectorMetricas`, sin detener la recolección de los demás dispositivos.
- **Métricas Operativas Mínimas (`GET /metricas`):** Expone en tiempo real la tasa de éxito de telemetría (%), conteo de recolección por protocolo, comandos ejecutados, alertas activas por nivel de severidad y latencia promedio de canal 5G (ms).
