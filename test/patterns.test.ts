import 'reflect-metadata';
import { DeviceFactory } from '../src/factories/DeviceFactory';
import { AdapterFactory } from '../src/factories/AdapterFactory';
import {
  CamaraIP,
  GatewayLoRa,
  PLCModbus,
  SensorAmbiental,
  TipoDispositivo
} from '../src/domain/Device';
import { TipoProtocolo, RestAdapter, MqttAdapter, ModbusAdapter } from '../src/adapters/ProtocolAdapter';
import {
  ApiKeyAuthStrategy,
  EstrategiaAuth,
  MtlsAuthStrategy,
  OAuth2AuthStrategy,
  TipoAutenticacion
} from '../src/auth/AuthStrategy';
import {
  MotorAlertasObserver,
  ObservadorTelemetria,
  SujetoTelemetria
} from '../src/observers/TelemetryObserver';
import { ServicioPersistencia } from '../src/persistence/Repositories';
import { ServicioRegistro } from '../src/services/DeviceService';
import { ServicioTelemetria } from '../src/services/TelemetryService';
import { ServicioComandos } from '../src/services/CommandService';
import {
  AutenticacionFallidaError,
  DispositivoNoRegistradoError,
  ProtocoloNoSoportadoError
} from '../src/errors/DomainErrors';
import { ColectorMetricas } from '../src/utils/Metrics';

describe('Evaluación de Patrones de Diseño GoF y Arquitectura Edge IoT 5G', () => {
  let persistencia: ServicioPersistencia;
  let servicioRegistro: ServicioRegistro;
  let servicioTelemetria: ServicioTelemetria;
  let servicioComandos: ServicioComandos;

  beforeAll(async () => {
    persistencia = new ServicioPersistencia({ modoMemoria: true });
    await persistencia.inicializar();
    servicioRegistro = new ServicioRegistro(persistencia);
    servicioTelemetria = new ServicioTelemetria(servicioRegistro, persistencia);
    servicioComandos = new ServicioComandos(servicioRegistro, persistencia);
  });

  afterAll(async () => {
    await persistencia.desconectar();
  });

  // =========================================================================
  // 1. EVALUACIÓN PATRÓN FACTORY
  // =========================================================================
  describe('Patrón Factory (Instanciación Dinámica Heterogénea)', () => {
    it('Debe instanciar CamaraIP con RestAdapter a partir del descriptor', () => {
      const dispositivo = DeviceFactory.crear({
        nombre: 'Cámara Acceso',
        tipo: TipoDispositivo.CAMARA_IP,
        fabricante: 'Hikvision',
        protocolo: TipoProtocolo.REST,
        direccionRed: 'http://10.50.1.10:8080',
        tipoAutenticacion: TipoAutenticacion.API_KEY,
        credenciales: { apiKey: 'secret-123' }
      });

      expect(dispositivo).toBeInstanceOf(CamaraIP);
      expect(dispositivo.tipo).toBe(TipoDispositivo.CAMARA_IP);
      expect(dispositivo.adaptadorProtocolo).toBeInstanceOf(RestAdapter);
    });

    it('Debe instanciar GatewayLoRa con MqttAdapter', () => {
      const dispositivo = DeviceFactory.crear({
        nombre: 'Gateway Patios',
        tipo: TipoDispositivo.GATEWAY_LORA,
        fabricante: 'MultiTech',
        protocolo: TipoProtocolo.MQTT,
        direccionRed: 'mqtt://10.50.2.1:1883',
        tipoAutenticacion: TipoAutenticacion.OAUTH2,
        credenciales: { clientId: 'client-1', clientSecret: 'pass' }
      });

      expect(dispositivo).toBeInstanceOf(GatewayLoRa);
      expect(dispositivo.adaptadorProtocolo).toBeInstanceOf(MqttAdapter);
    });

    it('Debe instanciar PLCModbus con ModbusAdapter', () => {
      const dispositivo = DeviceFactory.crear({
        nombre: 'PLC Caldera',
        tipo: TipoDispositivo.PLC_MODBUS,
        fabricante: 'Schneider Electric',
        protocolo: TipoProtocolo.MODBUS,
        direccionRed: '10.50.3.50:502',
        tipoAutenticacion: TipoAutenticacion.MTLS,
        credenciales: {
          certificado: '-----BEGIN CERTIFICATE-----\nTEST\n-----END CERTIFICATE-----',
          clavePrivada: 'KEY'
        }
      });

      expect(dispositivo).toBeInstanceOf(PLCModbus);
      expect(dispositivo.adaptadorProtocolo).toBeInstanceOf(ModbusAdapter);
    });

    it('Debe instanciar SensorAmbiental con MqttAdapter', () => {
      const dispositivo = DeviceFactory.crear({
        nombre: 'Sensor Calidad Aire',
        tipo: TipoDispositivo.SENSOR_AMBIENTAL,
        fabricante: 'Bosch',
        protocolo: TipoProtocolo.MQTT,
        direccionRed: 'mqtt://10.50.4.20:1883',
        tipoAutenticacion: TipoAutenticacion.API_KEY,
        credenciales: { apiKey: 'key-999' }
      });

      expect(dispositivo).toBeInstanceOf(SensorAmbiental);
    });

    it('Debe lanzar ProtocoloNoSoportadoError para protocolos desconocidos', () => {
      expect(() => {
        AdapterFactory.crear('PROTOCOLO_INVENTADO' as TipoProtocolo, '10.0.0.1', 'dev-1');
      }).toThrow(ProtocoloNoSoportadoError);
    });
  });

  // =========================================================================
  // 2. EVALUACIÓN PATRÓN ADAPTER
  // =========================================================================
  describe('Patrón Adapter (Desacoplamiento de Protocolos Propietarios)', () => {
    it('Los adaptadores deben implementar conectar(), leerTelemetria() y enviarComando()', async () => {
      const restAdapter = new RestAdapter('http://10.50.1.10:8080', 'dev-rest');
      await restAdapter.conectar();
      expect(restAdapter.estaConectado).toBe(true);

      const telemetria = await restAdapter.leerTelemetria();
      expect(telemetria.protocoloOrigen).toBe(TipoProtocolo.REST);
      expect(telemetria.payload).toBeDefined();

      const resComando = await restAdapter.enviarComando({ accion: 'REINICIAR_STREAM' });
      expect(resComando.exitoso).toBe(true);
      expect(resComando.codigoRetorno).toBe(200);

      await restAdapter.desconectar();
      expect(restAdapter.estaConectado).toBe(false);
    });
  });

  // =========================================================================
  // 3. EVALUACIÓN PATRÓN STRATEGY Y PRINCIPIO DE SUSTITUCIÓN DE LISKOV (LSP)
  // =========================================================================
  describe('Patrón Strategy y Principio de Sustitución de Liskov (LSP)', () => {
    it('Debe aplicar autenticación API-Key en encabezados', async () => {
      const auth = new ApiKeyAuthStrategy('token-secreto-xyz');
      const res = await auth.autenticar({ dispositivoId: 'dev-1', direccionRed: '10.0.0.1' });
      expect(res.exitoso).toBe(true);

      const headers: Record<string, string> = {};
      auth.inyectarCredenciales({ headers });
      expect(headers['X-API-Key']).toBe('token-secreto-xyz');
    });

    it('Debe aplicar autenticación OAuth2 con generación de token Bearer', async () => {
      const auth = new OAuth2AuthStrategy('client-5g', 'secret-5g');
      const res = await auth.autenticar({ dispositivoId: 'dev-2', direccionRed: '10.0.0.2' });
      expect(res.exitoso).toBe(true);
      expect(res.tokenAcceso).toContain('edge5g_jwt_');

      const headers: Record<string, string> = {};
      auth.inyectarCredenciales({ headers });
      expect(headers['Authorization']).toContain('Bearer edge5g_jwt_');
    });

    it('Debe validar certificados en autenticación mTLS y rechazar inválidos', async () => {
      const authValida = new MtlsAuthStrategy(
        '-----BEGIN CERTIFICATE-----\nVALID_CERT\n-----END CERTIFICATE-----',
        'PRIVATE_KEY'
      );
      const res = await authValida.autenticar({ dispositivoId: 'dev-3', direccionRed: '10.0.0.3' });
      expect(res.exitoso).toBe(true);

      const authInvalida = new MtlsAuthStrategy('CERTIFICADO_MAL_FORMADO', 'PRIVATE_KEY');
      await expect(
        authInvalida.autenticar({ dispositivoId: 'dev-3', direccionRed: '10.0.0.3' })
      ).rejects.toThrow(AutenticacionFallidaError);
    });

    it('Demostración de Sustitución de Liskov (LSP): Cualquier estrategia sustituye a la interfaz sin romper el contrato', async () => {
      const clienteAutenticacion = async (
        estrategia: EstrategiaAuth,
        dispositivoId: string
      ): Promise<{ exito: boolean; tieneCredenciales: boolean }> => {
        const res = await estrategia.autenticar({ dispositivoId, direccionRed: '10.50.0.10' });
        const headers: Record<string, string> = {};
        estrategia.inyectarCredenciales({ headers });
        return { exito: res.exitoso, tieneCredenciales: Object.keys(headers).length > 0 };
      };

      const estrategias: EstrategiaAuth[] = [
        new ApiKeyAuthStrategy('key-123'),
        new MtlsAuthStrategy('-----BEGIN CERTIFICATE-----\nCERT\n-----END CERTIFICATE-----', 'KEY'),
        new OAuth2AuthStrategy('client-id', 'secret-id')
      ];

      for (const est of estrategias) {
        const resultado = await clienteAutenticacion(est, 'dev-lsp');
        expect(resultado.exito).toBe(true);
        expect(resultado.tieneCredenciales).toBe(true);
      }
    });

    it('Intercambiabilidad de Estrategias en tiempo de ejecución sobre un mismo Adaptador', async () => {
      const restAdapter = new RestAdapter('http://10.50.1.10:8080', 'dev-intercambio');

      // 1. Inicia con API Key
      const authApiKey = new ApiKeyAuthStrategy('key-fase-1');
      restAdapter.asignarEstrategiaAuth(authApiKey);
      expect(restAdapter.obtenerEstrategiaAuth()?.tipo).toBe(TipoAutenticacion.API_KEY);

      // 2. Intercambio dinámico a OAuth2 sin reiniciar el adaptador
      const authOAuth2 = new OAuth2AuthStrategy('client-fase-2', 'secret-fase-2');
      restAdapter.asignarEstrategiaAuth(authOAuth2);
      expect(restAdapter.obtenerEstrategiaAuth()?.tipo).toBe(TipoAutenticacion.OAUTH2);

      // 3. Conexión y telemetría operan transparentemente con la nueva estrategia
      await restAdapter.conectar();
      const telemetria = await restAdapter.leerTelemetria();
      expect(telemetria.dispositivoId).toBe('dev-intercambio');
    });
  });

  // =========================================================================
  // 4. EVALUACIÓN PATRÓN OBSERVER Y AISLAMIENTO DE FALLOS
  // =========================================================================
  describe('Patrón Observer (Distribución de Telemetría Normalizada)', () => {
    it('Debe notificar a múltiples observadores concurrentes', async () => {
      const sujeto = new SujetoTelemetria();
      let observador1Llamado = false;
      let observador2Llamado = false;

      const obs1: ObservadorTelemetria = {
        nombre: 'Obs1',
        actualizar: async () => { observador1Llamado = true; }
      };

      const obs2: ObservadorTelemetria = {
        nombre: 'Obs2',
        actualizar: async () => { observador2Llamado = true; }
      };

      sujeto.suscribir(obs1);
      sujeto.suscribir(obs2);

      await sujeto.notificar({
        id: 'tel-1',
        dispositivoId: 'dev-test',
        tipoDispositivo: TipoDispositivo.SENSOR_AMBIENTAL,
        fabricante: 'Bosch',
        protocolo: TipoProtocolo.MQTT,
        timestamp: new Date(),
        metricas: { temperaturaCelsius: 23 },
        estadoDispositivo: 'ONLINE'
      });

      expect(observador1Llamado).toBe(true);
      expect(observador2Llamado).toBe(true);
    });

    it('Política de aislamiento de fallos: un observador caído no bloquea a los demás', async () => {
      const sujeto = new SujetoTelemetria();
      let observadorSanoLlamado = false;

      const obsFallido: ObservadorTelemetria = {
        nombre: 'ObsFallido',
        actualizar: async () => {
          throw new Error('Crash simulado en observador!');
        }
      };

      const obsSano: ObservadorTelemetria = {
        nombre: 'ObsSano',
        actualizar: async () => {
          observadorSanoLlamado = true;
        }
      };

      sujeto.suscribir(obsFallido);
      sujeto.suscribir(obsSano);

      await expect(
        sujeto.notificar({
          id: 'tel-2',
          dispositivoId: 'dev-test',
          tipoDispositivo: TipoDispositivo.SENSOR_AMBIENTAL,
          fabricante: 'Bosch',
          protocolo: TipoProtocolo.MQTT,
          timestamp: new Date(),
          metricas: { temperaturaCelsius: 23 },
          estadoDispositivo: 'ONLINE'
        })
      ).resolves.not.toThrow();

      expect(observadorSanoLlamado).toBe(true);
    });

    it('MotorAlertasObserver debe disparar alertas al superar umbrales industriales', async () => {
      let alertaCapturada: unknown = null;
      const motorAlertas = new MotorAlertasObserver((alerta) => {
        alertaCapturada = alerta;
      });

      await motorAlertas.actualizar({
        id: 'tel-3',
        dispositivoId: 'plc-horno',
        tipoDispositivo: TipoDispositivo.PLC_MODBUS,
        fabricante: 'Schneider',
        protocolo: TipoProtocolo.MODBUS,
        timestamp: new Date(),
        metricas: { temperaturaCelsius: 82.5 }, // > 75°C
        estadoDispositivo: 'ONLINE'
      });

      expect(alertaCapturada).not.toBeNull();
      expect((alertaCapturada as { nivel: string }).nivel).toBe('CRITICAL');
    });
  });

  // =========================================================================
  // 5. EVALUACIÓN INTEGRAL DE SERVICIOS Y PERSISTENCIA HÍBRIDA
  // =========================================================================
  describe('Servicios, Persistencia Híbrida y Métricas', () => {
    it('Debe registrar, recolectar telemetría normalizada y consultar histórico', async () => {
      const dev = await servicioRegistro.registrarDispositivo({
        id: 'sensor-lab-01',
        nombre: 'Sensor de Pruebas',
        tipo: TipoDispositivo.SENSOR_AMBIENTAL,
        fabricante: 'Bosch',
        protocolo: TipoProtocolo.MQTT,
        direccionRed: 'mqtt://10.50.4.99:1883',
        tipoAutenticacion: TipoAutenticacion.API_KEY,
        credenciales: { apiKey: 'test-key' }
      });

      expect(dev.id).toBe('sensor-lab-01');

      // Recolección y normalización
      const telemetria = await servicioTelemetria.recolectarDeDispositivo('sensor-lab-01');
      expect(telemetria.dispositivoId).toBe('sensor-lab-01');
      expect(telemetria.metricas.temperaturaCelsius).toBeDefined();

      // Consulta de histórico en persistencia
      const historico = await servicioTelemetria.consultarHistorico('sensor-lab-01');
      expect(historico.length).toBeGreaterThanOrEqual(1);
    });

    it('Debe enviar comandos al dispositivo a través de su canal nativo', async () => {
      const resultado = await servicioComandos.ejecutarComando('sensor-lab-01', {
        accion: 'CALIBRAR_CERO',
        parametros: { factor: 1.05 }
      });

      expect(resultado.exitoso).toBe(true);
      expect(resultado.mensaje).toContain('CALIBRAR_CERO');
    });

    it('Debe lanzar DispositivoNoRegistradoError si se intenta consultar o actuar sobre un ID inexistente', async () => {
      expect(() => servicioRegistro.obtenerDispositivo('id-inexistente')).toThrow(
        DispositivoNoRegistradoError
      );

      await expect(
        servicioComandos.ejecutarComando('id-inexistente', { accion: 'TEST' })
      ).rejects.toThrow(DispositivoNoRegistradoError);
    });

    it('Debe registrar métricas operativas de telemetría y comandos en ColectorMetricas', () => {
      const resumen = ColectorMetricas.getInstancia().obtenerResumen();

      expect(resumen.recoleccion.exitosas).toBeGreaterThanOrEqual(1);
      expect(resumen.comandos.ejecutados).toBeGreaterThanOrEqual(1);
      expect(resumen.recoleccion.tasaExitoPorcentaje).toBeGreaterThan(0);
      expect(resumen.timestamp).toBeDefined();
    });
  });
});
