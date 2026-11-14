import { EstrategiaAuth } from '../auth/AuthStrategy';
import {
  AutenticacionFallidaError,
  ComandoDispositivoError,
  TelemetriaCorruptaError
} from '../errors/DomainErrors';

export enum TipoProtocolo {
  REST = 'REST',
  MQTT = 'MQTT',
  OPC_UA = 'OPC_UA',
  MODBUS = 'MODBUS'
}

export interface TelemetriaCruda {
  dispositivoId: string;
  protocoloOrigen: TipoProtocolo;
  timestamp: Date;
  payload: Record<string, unknown>;
}

export interface ComandoDispositivo {
  accion: string;
  parametros?: Record<string, unknown>;
  timeoutMs?: number;
}

export interface ResultadoComando {
  exitoso: boolean;
  mensaje: string;
  codigoRetorno?: number;
  datosRespuesta?: Record<string, unknown>;
  timestamp: Date;
}

/**
 * Patrón Adapter: Interfaz común que desacopla la lógica del dominio
 * de las especificaciones y bibliotecas de cada protocolo de comunicación IoT/5G.
 */
export interface AdaptadorProtocolo {
  readonly tipoProtocolo: TipoProtocolo;
  readonly direccionDestino: string;
  readonly estaConectado: boolean;

  conectar(): Promise<boolean>;
  desconectar(): Promise<void>;
  leerTelemetria(): Promise<TelemetriaCruda>;
  enviarComando(comando: ComandoDispositivo): Promise<ResultadoComando>;
  asignarEstrategiaAuth(estrategia: EstrategiaAuth): void;
  obtenerEstrategiaAuth(): EstrategiaAuth | undefined;
}

/**
 * Adaptador base con funcionalidad común para autenticación y estado.
 */
export abstract class BaseAdaptadorProtocolo implements AdaptadorProtocolo {
  protected _conectado: boolean = false;
  protected estrategiaAuth?: EstrategiaAuth;

  constructor(
    public readonly tipoProtocolo: TipoProtocolo,
    public readonly direccionDestino: string,
    public readonly dispositivoId: string
  ) {}

  get estaConectado(): boolean {
    return this._conectado;
  }

  asignarEstrategiaAuth(estrategia: EstrategiaAuth): void {
    this.estrategiaAuth = estrategia;
  }

  obtenerEstrategiaAuth(): EstrategiaAuth | undefined {
    return this.estrategiaAuth;
  }

  protected async autenticarSiAplica(): Promise<void> {
    if (this.estrategiaAuth) {
      const resultado = await this.estrategiaAuth.autenticar({
        dispositivoId: this.dispositivoId,
        direccionRed: this.direccionDestino
      });

      if (!resultado.exitoso) {
        throw new AutenticacionFallidaError(
          this.dispositivoId,
          this.estrategiaAuth.tipo,
          'El adaptador no pudo validar las credenciales'
        );
      }
    }
  }

  abstract conectar(): Promise<boolean>;
  abstract desconectar(): Promise<void>;
  abstract leerTelemetria(): Promise<TelemetriaCruda>;
  abstract enviarComando(comando: ComandoDispositivo): Promise<ResultadoComando>;
}

/**
 * Adaptador para dispositivos basados en HTTP/REST (p. ej. Cámaras IP con API REST).
 */
export class RestAdapter extends BaseAdaptadorProtocolo {
  constructor(direccionDestino: string, dispositivoId: string) {
    super(TipoProtocolo.REST, direccionDestino, dispositivoId);
  }

  async conectar(): Promise<boolean> {
    await this.autenticarSiAplica();
    this._conectado = true;
    return true;
  }

  async desconectar(): Promise<void> {
    this._conectado = false;
  }

  async leerTelemetria(): Promise<TelemetriaCruda> {
    if (!this._conectado) {
      await this.conectar();
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    };
    if (this.estrategiaAuth) {
      this.estrategiaAuth.inyectarCredenciales({ headers });
    }

    // Simula lectura REST HTTP GET /api/v1/telemetry
    const payload = {
      fps: 30,
      bitrateKbps: 4096,
      codec: 'H.265',
      eventosDeteccion: ['persona_detectada', 'vehiculo_en_area'],
      calidadCanal5G: {
        rsrp: -85, // dBm
        sinr: 18   // dB
      }
    };

    return {
      dispositivoId: this.dispositivoId,
      protocoloOrigen: this.tipoProtocolo,
      timestamp: new Date(),
      payload
    };
  }

  async enviarComando(comando: ComandoDispositivo): Promise<ResultadoComando> {
    if (!this._conectado) {
      await this.conectar();
    }

    if (!comando.accion) {
      throw new ComandoDispositivoError(this.dispositivoId, 'DESCONOCIDO', 'Acción vacía');
    }

    return {
      exitoso: true,
      mensaje: `Comando REST '${comando.accion}' enviado exitosamente a ${this.direccionDestino}`,
      codigoRetorno: 200,
      datosRespuesta: { accion: comando.accion, status: 'EXECUTED', params: comando.parametros },
      timestamp: new Date()
    };
  }
}

/**
 * Adaptador para dispositivos basados en MQTT (p. ej. Gateways LoRaWAN, Sensores Ambientales).
 */
export class MqttAdapter extends BaseAdaptadorProtocolo {
  private topicTelemetria: string;
  private topicComandos: string;

  constructor(direccionDestino: string, dispositivoId: string) {
    super(TipoProtocolo.MQTT, direccionDestino, dispositivoId);
    this.topicTelemetria = `5g/iot/${dispositivoId}/telemetria`;
    this.topicComandos = `5g/iot/${dispositivoId}/comandos`;
  }

  async conectar(): Promise<boolean> {
    await this.autenticarSiAplica();
    this._conectado = true;
    return true;
  }

  async desconectar(): Promise<void> {
    this._conectado = false;
  }

  async leerTelemetria(): Promise<TelemetriaCruda> {
    if (!this._conectado) {
      await this.conectar();
    }

    // Simula consumo de broker MQTT QoS 1
    const payload = {
      paquetesRecibidos: Math.floor(Math.random() * 500) + 100,
      rssiPromedio: -72,
      snr: 9.5,
      nodosActivos: 14,
      frecuenciaMhz: 915.0,
      latencia5gMs: 12
    };

    return {
      dispositivoId: this.dispositivoId,
      protocoloOrigen: this.tipoProtocolo,
      timestamp: new Date(),
      payload
    };
  }

  async enviarComando(comando: ComandoDispositivo): Promise<ResultadoComando> {
    if (!this._conectado) {
      await this.conectar();
    }

    return {
      exitoso: true,
      mensaje: `Mensaje MQTT publicado en ${this.topicComandos} para acción '${comando.accion}'`,
      codigoRetorno: 0,
      datosRespuesta: { topic: this.topicComandos, payload: comando },
      timestamp: new Date()
    };
  }
}

/**
 * Adaptador para Controladores Industriales OPC-UA (p. ej. Sistemas SCADA, PLCs avanzados).
 */
export class OpcUaAdapter extends BaseAdaptadorProtocolo {
  private endpointUrl: string;

  constructor(direccionDestino: string, dispositivoId: string) {
    super(TipoProtocolo.OPC_UA, direccionDestino, dispositivoId);
    this.endpointUrl = direccionDestino.startsWith('opc.tcp://')
      ? direccionDestino
      : `opc.tcp://${direccionDestino}`;
  }

  async conectar(): Promise<boolean> {
    await this.autenticarSiAplica();
    this._conectado = true;
    return true;
  }

  async desconectar(): Promise<void> {
    this._conectado = false;
  }

  async leerTelemetria(): Promise<TelemetriaCruda> {
    if (!this._conectado) {
      await this.conectar();
    }

    // Simula lectura de nodos OPC-UA (ns=2;s=Temperature, ns=2;s=Pressure)
    const payload = {
      nodoTemperatura: 78.4, // Grados Celsius
      nodoPresion: 4.8,      // Bar
      velocidadMotorRpm: 1450,
      alarmaActiva: false,
      codigoCalidadOpcUa: 'Good_Completing'
    };

    return {
      dispositivoId: this.dispositivoId,
      protocoloOrigen: this.tipoProtocolo,
      timestamp: new Date(),
      payload
    };
  }

  async enviarComando(comando: ComandoDispositivo): Promise<ResultadoComando> {
    if (!this._conectado) {
      await this.conectar();
    }

    return {
      exitoso: true,
      mensaje: `Método OPC-UA 'ns=2;s=${comando.accion}' invocado en servidor ${this.endpointUrl}`,
      codigoRetorno: 0,
      datosRespuesta: { status: 'OpcUa_Good', action: comando.accion },
      timestamp: new Date()
    };
  }
}

/**
 * Adaptador para Modbus TCP (p. ej. PLCs tradicionales, medidores de energía).
 */
export class ModbusAdapter extends BaseAdaptadorProtocolo {
  private unitId: number = 1;

  constructor(direccionDestino: string, dispositivoId: string, unitId: number = 1) {
    super(TipoProtocolo.MODBUS, direccionDestino, dispositivoId);
    this.unitId = unitId;
  }

  async conectar(): Promise<boolean> {
    await this.autenticarSiAplica();
    this._conectado = true;
    return true;
  }

  async desconectar(): Promise<void> {
    this._conectado = false;
  }

  async leerTelemetria(): Promise<TelemetriaCruda> {
    if (!this._conectado) {
      await this.conectar();
    }

    // Simula lectura de registros holding (FC03) y coils (FC01)
    const payload = {
      unitId: this.unitId,
      holdingRegisters: [1024, 255, 3012, 450],
      coils: [true, false, true, true],
      voltajeLinea: 220.5,
      corrienteAmperios: 15.2,
      potenciaKw: 3.35
    };

    return {
      dispositivoId: this.dispositivoId,
      protocoloOrigen: this.tipoProtocolo,
      timestamp: new Date(),
      payload
    };
  }

  async enviarComando(comando: ComandoDispositivo): Promise<ResultadoComando> {
    if (!this._conectado) {
      await this.conectar();
    }

    return {
      exitoso: true,
      mensaje: `Función Modbus ejecutada: '${comando.accion}' en UnitId ${this.unitId}`,
      codigoRetorno: 0,
      datosRespuesta: { unitId: this.unitId, accion: comando.accion, params: comando.parametros },
      timestamp: new Date()
    };
  }
}
