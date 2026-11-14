# Arquitectura del Framework Backend Edge IoT 5G

Este documento describe la arquitectura lógica, la jerarquía de clases y el mapeo de los patrones de diseño GoF implementados para resolver el problema del centro de operaciones del Parque Industrial en Bucaramanga.

---

## 1. Diagrama de Clases y Patrones GoF

```mermaid
classDiagram
    direction TB

    %% Patrón Strategy
    class EstrategiaAuth {
        <<interface>>
        +TipoAutenticacion tipo
        +autenticar(contexto)
        +inyectarCredenciales(peticion)
    }
    class ApiKeyAuthStrategy {
        -string apiKey
        +autenticar(contexto)
    }
    class MtlsAuthStrategy {
        -string certificadoCliente
        +autenticar(contexto)
    }
    class OAuth2AuthStrategy {
        -string clientId
        -string tokenActual
        +autenticar(contexto)
    }
    EstrategiaAuth <|.. ApiKeyAuthStrategy
    EstrategiaAuth <|.. MtlsAuthStrategy
    EstrategiaAuth <|.. OAuth2AuthStrategy

    %% Patrón Adapter
    class AdaptadorProtocolo {
        <<interface>>
        +conectar()
        +desconectar()
        +leerTelemetria()
        +enviarComando()
        +asignarEstrategiaAuth(estrategia)
    }
    class BaseAdaptadorProtocolo {
        <<abstract>>
        #boolean _conectado
        #EstrategiaAuth estrategiaAuth
    }
    class RestAdapter
    class MqttAdapter
    class OpcUaAdapter
    class ModbusAdapter

    AdaptadorProtocolo <|.. BaseAdaptadorProtocolo
    BaseAdaptadorProtocolo <|-- RestAdapter
    BaseAdaptadorProtocolo <|-- MqttAdapter
    BaseAdaptadorProtocolo <|-- OpcUaAdapter
    BaseAdaptadorProtocolo <|-- ModbusAdapter
    BaseAdaptadorProtocolo o-- EstrategiaAuth : contiene

    %% Jerarquía de Dominio
    class DispositivoEdge {
        <<abstract>>
        +string id
        +string nombre
        +TipoDispositivo tipo
        +TipoProtocolo protocolo
        #AdaptadorProtocolo adaptador
        +conectar()
        +desconectar()
        +recolectarTelemetria()
        +enviarComando(comando)
        +normalizarTelemetria(cruda)*
    }
    class CamaraIP
    class GatewayLoRa
    class PLCModbus
    class SensorAmbiental

    DispositivoEdge <|-- CamaraIP
    DispositivoEdge <|-- GatewayLoRa
    DispositivoEdge <|-- PLCModbus
    DispositivoEdge <|-- SensorAmbiental
    DispositivoEdge o-- AdaptadorProtocolo : usa

    %% Patrón Observer
    class ObservadorTelemetria {
        <<interface>>
        +string nombre
        +actualizar(telemetria)
    }
    class SujetoTelemetria {
        -Map observadores
        +suscribir(observador)
        +desuscribir(nombre)
        +notificar(telemetria)
    }
    class AlmacenamientoObserver
    class MotorAlertasObserver
    class WebSocketStreamObserver

    ObservadorTelemetria <|.. AlmacenamientoObserver
    ObservadorTelemetria <|.. MotorAlertasObserver
    ObservadorTelemetria <|.. WebSocketStreamObserver
    SujetoTelemetria o-- ObservadorTelemetria : notifica

    %% Patrón Factory
    class DeviceFactory {
        +crear(descriptor) DispositivoEdge
    }
    DeviceFactory ..> DispositivoEdge : instancia
```

---

## 2. Flujo de Datos de Telemetría (Pipeline de Normalización)

```
[Dispositivo Físico / Edge 5G]
            │ (REST / MQTT / OPC-UA / Modbus)
            ▼
   AdaptadorProtocolo.leerTelemetria()
            │ [TelemetriaCruda]
            ▼
   DispositivoEdge.normalizarTelemetria()
            │ [TelemetriaNormalizada]
            ▼
   SujetoTelemetria.notificar() ───► [Distribución concurrente con aislamiento]
            ├──► AlmacenamientoObserver ──► MongoDB (series de tiempo)
            ├──► MotorAlertasObserver ──► Evaluación de umbrales críticos
            └──► WebSocketStreamObserver ──► Dashboards / Operadores en vivo
```
