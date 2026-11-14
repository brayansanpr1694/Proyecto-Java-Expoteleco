# Framework Backend Orientado a Objetos - Edge IoT en Red 5G Privada

> **Caso de Estudio ABP**: Parque Industrial Piloto en Bucaramanga  
> **Tecnologías**: Node.js, Express, TypeScript, TypeORM (PostgreSQL), Mongoose (MongoDB), WebSockets (ws), Jest.  
> **Patrones GoF Aplicados**: Factory, Adapter, Observer, Strategy, Facade.

---

## 1. Arquitectura y Mapeo de Patrones de Diseño

El framework implementa una arquitectura orientada a objetos desacoplada bajo el patrón MVC, respondiendo a cada uno de los problemas del escenario 5G/IoT:

```
                          ┌────────────────────────┐
                          │   Cliente HTTP / WS    │
                          └───────────┬────────────┘
                                      │
                     ┌────────────────▼────────────────┐
                     │ Controlador REST + WS (/stream) │
                     └────────────────┬────────────────┘
                                      │
        ┌─────────────────────────────┼─────────────────────────────┐
        │                             │                             │
┌───────▼───────────┐      ┌──────────▼────────────┐     ┌──────────▼───────────┐
│ ServicioRegistro  │      │  ServicioTelemetria   │     │   ServicioComandos   │
└───────┬───────────┘      └──────────┬────────────┘     └──────────┬───────────┘
        │                             │                             │
   [ Factory ]                        │ [ Observer ]                │
┌───────▼───────────┐      ┌──────────▼────────────┐                │
│   DeviceFactory   │      │   SujetoTelemetria    │                │
└───────┬───────────┘      └────┬──────┬──────┬────┘                │
        │                       │      │      │                     │
┌───────▼───────────┐           ▼      ▼      ▼                     │
│  DispositivoEdge  │        Almacén Alertas WebSocket              │
└───────┬───────────┘       (Mongo)                                 │
        │                                                           │
   [ Adapter ] ◄────────────────────────────────────────────────────┘
┌───────▼───────────┐
│ AdaptadorProtocolo│ (REST, MQTT, OPC-UA, Modbus)
└───────┬───────────┘
        │
   [ Strategy ]
┌───────▼───────────┐
│  EstrategiaAuth   │ (API-Key, mTLS, OAuth2)
└───────────────────┘
```

### Patrones de Diseño Implementados:

1. **Factory Method / Abstract Factory (`src/factories/`):**
   - Resuelve la **heterogeneidad de dispositivos** instanciando dinámicamente objetos `CamaraIP`, `GatewayLoRa`, `PLCModbus` o `SensorAmbiental` a partir de descriptores de descubrimiento sin acoplar al cliente a clases concretas.
2. **Adapter (`src/adapters/`):**
   - Resuelve la **diversidad de protocolos propietarios** envolviendo REST, MQTT, OPC-UA y Modbus TCP bajo la interfaz unificada `AdaptadorProtocolo` (`conectar()`, `leerTelemetria()`, `enviarComando()`).
3. **Strategy (`src/auth/`):**
   - Resuelve los **esquemas de autenticación heterogéneos** (API-Key, mTLS, OAuth2 Client Credentials), intercambiables en tiempo de ejecución sin alterar la interfaz pública del adaptador.
4. **Observer (`src/observers/`):**
   - Resuelve la **distribución desacoplada de telemetría**: el `SujetoTelemetria` difunde eventos normalizados a múltiples consumidores (`AlmacenamientoObserver`, `MotorAlertasObserver`, `WebSocketStreamObserver`). Incluye **aislamiento de fallos**: el fallo de un observador no cancela la entrega a los demás.
5. **Facade / Repositorio Híbrido (`src/persistence/`):**
   - Unifica la persistencia de metadatos estables en PostgreSQL (TypeORM) y la telemetría masiva en MongoDB (Mongoose), con fallback transparente en memoria para desarrollo ágil y laboratorios.

---

## 2. Jerarquía de Excepciones de Dominio y Aislamiento de Fallos

Se define en `src/errors/DomainErrors.ts`:
- `DispositivoNoRegistradoError` (HTTP 404)
- `ProtocoloNoSoportadoError` (HTTP 400)
- `AutenticacionFallidaError` (HTTP 401)
- `TelemetriaCorruptaError` (HTTP 422)
- `PersistenciaFallidaError` (HTTP 500)
- `ComandoDispositivoError` (HTTP 500)

**Política de aislamiento:** Cada dispositivo y adaptador opera de manera aislada. Si un protocolo o dispositivo edge falla (p. ej., cámara desconectada o PLC con timeout), se captura y registra el error sin detener el ciclo de recolección ni afectar a los demás dispositivos en la red 5G.

---

## 3. Endpoints de la API REST y Canal WebSocket

| Método | Endpoint | Descripción |
| :--- | :--- | :--- |
| `POST` | `/dispositivos/registro` | Registra un nuevo dispositivo edge a partir de su descriptor. |
| `GET` | `/dispositivos` | Lista todos los dispositivos registrados en el parque industrial. |
| `POST` | `/dispositivos/:id/comando` | Envía un comando de actuación por el canal nativo del dispositivo. |
| `GET` | `/dispositivos/:id/telemetria` | Consulta histórico de telemetría normalizada (`?desde=ISO&limite=50`). |
| `POST` | `/dispositivos/:id/recolectar` | Fuerza recolección inmediata y dispara los observadores. |
| `GET` | `/health` | Estado de salud del sistema, uptime, observadores y métricas. |
| `GET` | `/alertas` | Listado de alertas generadas por el `MotorAlertasObserver`. |
| `WS` | `/stream` | Canal WebSocket para streaming en tiempo real de telemetría. |

---

## 4. Ejecución del Proyecto

### Requisitos:
- Node.js >= 18 (Probado en v22.x)
- npm >= 9

### Pasos:

1. **Instalar dependencias:**
   ```bash
   npm install
   ```

2. **Ejecutar Pruebas Unitarias y de Integración (Jest):**
   ```bash
   npm test
   ```

3. **Ejecutar en modo Desarrollo:**
   ```bash
   npm run dev
   ```

4. **Compilar y Ejecutar en Producción:**
   ```bash
   npm run build
   npm start
   ```
