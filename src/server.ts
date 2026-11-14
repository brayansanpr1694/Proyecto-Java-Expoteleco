import 'reflect-metadata';
import http from 'http';
import express, { Request, Response } from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import dotenv from 'dotenv';
import { ServicioPersistencia } from './persistence/Repositories';
import { ServicioRegistro } from './services/DeviceService';
import { ServicioTelemetria } from './services/TelemetryService';
import { ServicioComandos } from './services/CommandService';
import { crearRutasDispositivos } from './controllers/DeviceController';
import { TipoDispositivo } from './domain/Device';
import { TipoProtocolo } from './adapters/ProtocolAdapter';
import { TipoAutenticacion } from './auth/AuthStrategy';
import { ColectorMetricas } from './utils/Metrics';

dotenv.config();

const app = express();
app.use(express.json());

const PORT = Number(process.env.PORT) || 3000;
const server = http.createServer(app);

// 1. Canal WebSocket para difusión en vivo (/stream)
const wss = new WebSocketServer({ server, path: '/stream' });
const clientesWs = new Set<WebSocket>();

wss.on('connection', (ws: WebSocket, req: http.IncomingMessage) => {
  clientesWs.add(ws);
  console.log(`[WebSocket /stream] Nuevo cliente conectado desde ${req.socket.remoteAddress}. Clientes activos: ${clientesWs.size}`);

  ws.send(JSON.stringify({
    evento: 'CONEXION_ESTABLECIDA',
    mensaje: 'Conectado al stream de telemetría normalizada 5G/IoT',
    timestamp: new Date()
  }));

  ws.on('close', () => {
    clientesWs.delete(ws);
    console.log(`[WebSocket /stream] Cliente desconectado. Clientes activos: ${clientesWs.size}`);
  });

  ws.on('error', (err) => {
    console.error('[WebSocket Error]:', err.message);
    clientesWs.delete(ws);
  });
});

// Función de difusión para el observador WebSocketStreamObserver
const broadcasterWs = (datos: unknown): void => {
  const mensaje = JSON.stringify({
    evento: 'TELEMETRIA_NORMALIZADA',
    datos
  });

  for (const cliente of clientesWs) {
    if (cliente.readyState === WebSocket.OPEN) {
      cliente.send(mensaje);
    }
  }
};

async function iniciarServidor() {
  console.log('===============================================================');
  console.log('   FRAMEWORK BACKEND EDGE IoT 5G - PARQUE INDUSTRIAL BUCARAMANGA');
  console.log('===============================================================');

  // 2. Inicializar Persistencia Híbrida
  const persistencia = new ServicioPersistencia({
    modoMemoria: process.env.PERSISTENCE_MODE === 'memory'
  });
  await persistencia.inicializar();

  // 3. Inicializar Servicios de Dominio
  const servicioRegistro = new ServicioRegistro(persistencia);
  const servicioTelemetria = new ServicioTelemetria(servicioRegistro, persistencia, broadcasterWs);
  const servicioComandos = new ServicioComandos(servicioRegistro, persistencia);

  // 4. Montar Rutas de la API REST
  app.use('/dispositivos', crearRutasDispositivos(servicioRegistro, servicioTelemetria, servicioComandos));

  // Endpoint de salud
  app.get('/health', (_req: Request, res: Response) => {
    res.json({
      status: 'UP',
      uptimeSegundos: Math.floor(process.uptime()),
      dispositivosRegistrados: servicioRegistro.listarDispositivos().length,
      clientesWsConectados: clientesWs.size,
      alertasGeneradas: servicioTelemetria.obtenerMotorAlertas().obtenerAlertas().length
    });
  });

  // Endpoint de Alertas activas
  app.get('/alertas', (_req: Request, res: Response) => {
    res.json({
      total: servicioTelemetria.obtenerMotorAlertas().obtenerAlertas().length,
      alertas: servicioTelemetria.obtenerMotorAlertas().obtenerAlertas()
    });
  });

  // Endpoint de Métricas Mínimas Operativas (Monitoreo 5G / IoT)
  app.get('/metricas', (_req: Request, res: Response) => {
    res.json(ColectorMetricas.getInstancia().obtenerResumen());
  });

  // 5. Precargar los 4 dispositivos piloto del caso de estudio
  await precargarDispositivosPiloto(servicioRegistro);

  // 6. Iniciar recolección periódica automatizada (cada 4 segundos)
  servicioTelemetria.iniciarRecoleccionPeriodica(4000);

  // 7. Levantar servidor HTTP y WebSocket
  server.listen(PORT, () => {
    console.log(`[HTTP Server] API REST escuchando en http://localhost:${PORT}`);
    console.log(`[WebSocket] Canal en vivo disponible en ws://localhost:${PORT}/stream`);
    console.log(`[Health] Monitoreo disponible en http://localhost:${PORT}/health`);
    console.log('===============================================================');
  });

  // Manejo de apagado ordenado
  const shutdown = async () => {
    console.log('\n[Shutdown] Deteniendo servicios y cerrando conexiones...');
    servicioTelemetria.detenerRecoleccionPeriodica();
    wss.close();
    server.close();
    await persistencia.desconectar();
    console.log('[Shutdown] Framework detenido con éxito.');
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

/**
 * Registra los 4 dispositivos heterogéneos requeridos por el caso de estudio de Bucaramanga.
 */
async function precargarDispositivosPiloto(servicioRegistro: ServicioRegistro): Promise<void> {
  console.log('[Piloto 5G] Precargando dispositivos iniciales del Parque Industrial...');

  // 1. Cámara IP con analítica de visión (REST + API Key)
  await servicioRegistro.registrarDispositivo({
    id: 'cam-01-acceso-norte',
    nombre: 'Cámara IP Analítica Puerta Norte',
    tipo: TipoDispositivo.CAMARA_IP,
    fabricante: 'Hikvision Industrial',
    protocolo: TipoProtocolo.REST,
    direccionRed: 'http://10.50.1.10:8080/analytics',
    tipoAutenticacion: TipoAutenticacion.API_KEY,
    credenciales: { apiKey: 'key_live_5g_cam_access_9812' }
  });

  // 2. Gateway LoRaWAN (MQTT + OAuth2)
  await servicioRegistro.registrarDispositivo({
    id: 'gw-lora-patio-maniobras',
    nombre: 'Gateway LoRa Concentrador Patios',
    tipo: TipoDispositivo.GATEWAY_LORA,
    fabricante: 'MultiTech Conduit 5G',
    protocolo: TipoProtocolo.MQTT,
    direccionRed: 'mqtt://10.50.2.1:1883',
    tipoAutenticacion: TipoAutenticacion.OAUTH2,
    credenciales: {
      clientId: 'lora-gw-5g-bucaramanga',
      clientSecret: 'secret_jwt_patio_091',
      tokenEndpoint: 'https://auth.parqueindustrial-bga.co/token'
    }
  });

  // 3. PLC Modbus (Modbus TCP + mTLS)
  await servicioRegistro.registrarDispositivo({
    id: 'plc-caldera-secado-01',
    nombre: 'PLC Modbus Caldera y Secador',
    tipo: TipoDispositivo.PLC_MODBUS,
    fabricante: 'Schneider Electric Modicon',
    protocolo: TipoProtocolo.MODBUS,
    direccionRed: '10.50.3.50:502',
    tipoAutenticacion: TipoAutenticacion.MTLS,
    credenciales: {
      certificado: '-----BEGIN CERTIFICATE-----\nMIID5G_PLC_MODBUS_CERT\n-----END CERTIFICATE-----',
      clavePrivada: '-----BEGIN RSA PRIVATE KEY-----\nMIIE_PLC_KEY\n-----END RSA PRIVATE KEY-----'
    }
  });

  // 4. Sensor Ambiental de Calidad del Aire (MQTT + API Key)
  await servicioRegistro.registrarDispositivo({
    id: 'sensor-co2-nave-industrial',
    nombre: 'Sensor Ambiental CO2 y Temperatura',
    tipo: TipoDispositivo.SENSOR_AMBIENTAL,
    fabricante: 'Bosch Sensortec',
    protocolo: TipoProtocolo.MQTT,
    direccionRed: 'mqtt://10.50.4.20:1883',
    tipoAutenticacion: TipoAutenticacion.API_KEY,
    credenciales: { apiKey: 'sensor_env_token_4837' }
  });

  console.log('[Piloto 5G] 4 Dispositivos heterogéneos registrados y conectados.');
}

iniciarServidor().catch((err) => {
  console.error('[Error Fatal al iniciar servidor]:', err);
});
