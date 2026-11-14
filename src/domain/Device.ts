import { v4 as uuidv4 } from 'uuid';
import {
  AdaptadorProtocolo,
  ComandoDispositivo,
  ResultadoComando,
  TelemetriaCruda,
  TipoProtocolo
} from '../adapters/ProtocolAdapter';
import { TipoAutenticacion } from '../auth/AuthStrategy';

export enum TipoDispositivo {
  CAMARA_IP = 'CAMARA_IP',
  GATEWAY_LORA = 'GATEWAY_LORA',
  PLC_MODBUS = 'PLC_MODBUS',
  SENSOR_AMBIENTAL = 'SENSOR_AMBIENTAL'
}

export interface TelemetriaNormalizada {
  id: string;
  dispositivoId: string;
  tipoDispositivo: TipoDispositivo;
  fabricante: string;
  protocolo: TipoProtocolo;
  timestamp: Date;
  metricas: Record<string, number | string | boolean>;
  estadoDispositivo: 'ONLINE' | 'OFFLINE' | 'DEGRADED';
  metadata5G?: {
    rsrp?: number;
    sinr?: number;
    latenciaMs?: number;
  };
  payloadOriginal?: Record<string, unknown>;
}

export interface DescriptorDispositivo {
  id?: string;
  nombre: string;
  tipo: TipoDispositivo;
  fabricante: string;
  protocolo: TipoProtocolo;
  direccionRed: string;
  puerto?: number;
  tipoAutenticacion: TipoAutenticacion;
  credenciales: Record<string, string>;
  metadataAdicional?: Record<string, unknown>;
}

/**
 * Clase base abstracta para todos los dispositivos Edge en la red 5G.
 * Encapsula el ciclo de vida y la interacción a través de su Adaptador de Protocolo.
 */
export abstract class DispositivoEdge {
  protected _activo: boolean = false;
  protected _ultimoAcceso?: Date;

  constructor(
    public readonly id: string,
    public readonly nombre: string,
    public readonly tipo: TipoDispositivo,
    public readonly fabricante: string,
    public readonly protocolo: TipoProtocolo,
    public readonly direccionRed: string,
    protected readonly adaptador: AdaptadorProtocolo,
    public readonly metadataAdicional: Record<string, unknown> = {}
  ) {}

  get activo(): boolean {
    return this._activo && this.adaptador.estaConectado;
  }

  get ultimoAcceso(): Date | undefined {
    return this._ultimoAcceso;
  }

  get adaptadorProtocolo(): AdaptadorProtocolo {
    return this.adaptador;
  }

  async conectar(): Promise<boolean> {
    const ok = await this.adaptador.conectar();
    this._activo = ok;
    this._ultimoAcceso = new Date();
    return ok;
  }

  async desconectar(): Promise<void> {
    await this.adaptador.desconectar();
    this._activo = false;
  }

  async recolectarTelemetria(): Promise<TelemetriaNormalizada> {
    const cruda = await this.adaptador.leerTelemetria();
    this._ultimoAcceso = new Date();
    return this.normalizarTelemetria(cruda);
  }

  async enviarComando(comando: ComandoDispositivo): Promise<ResultadoComando> {
    this._ultimoAcceso = new Date();
    return this.adaptador.enviarComando(comando);
  }

  /**
   * Hook polimórfico de normalización: cada familia de dispositivos traduce
   * el payload crudo del fabricante a un esquema común unificado.
   */
  abstract normalizarTelemetria(cruda: TelemetriaCruda): TelemetriaNormalizada;
}

/**
 * Dispositivo Concreto: Cámara IP con analítica a bordo (detección de objetos/movimiento).
 */
export class CamaraIP extends DispositivoEdge {
  constructor(
    id: string,
    nombre: string,
    fabricante: string,
    protocolo: TipoProtocolo,
    direccionRed: string,
    adaptador: AdaptadorProtocolo,
    metadata?: Record<string, unknown>
  ) {
    super(id, nombre, TipoDispositivo.CAMARA_IP, fabricante, protocolo, direccionRed, adaptador, metadata);
  }

  normalizarTelemetria(cruda: TelemetriaCruda): TelemetriaNormalizada {
    const payload = cruda.payload;
    const calidad = (payload.calidadCanal5G as Record<string, number>) || {};

    return {
      id: uuidv4(),
      dispositivoId: this.id,
      tipoDispositivo: this.tipo,
      fabricante: this.fabricante,
      protocolo: this.protocolo,
      timestamp: cruda.timestamp || new Date(),
      metricas: {
        fps: Number(payload.fps ?? 0),
        bitrateKbps: Number(payload.bitrateKbps ?? 0),
        codec: String(payload.codec ?? 'H.264'),
        eventosDeteccion: Array.isArray(payload.eventosDeteccion)
          ? payload.eventosDeteccion.join(',')
          : String(payload.eventosDeteccion ?? 'ninguno')
      },
      estadoDispositivo: 'ONLINE',
      metadata5G: {
        rsrp: calidad.rsrp,
        sinr: calidad.sinr
      },
      payloadOriginal: payload
    };
  }
}

/**
 * Dispositivo Concreto: Gateway LoRaWAN para agregación de sensores de campo.
 */
export class GatewayLoRa extends DispositivoEdge {
  constructor(
    id: string,
    nombre: string,
    fabricante: string,
    protocolo: TipoProtocolo,
    direccionRed: string,
    adaptador: AdaptadorProtocolo,
    metadata?: Record<string, unknown>
  ) {
    super(id, nombre, TipoDispositivo.GATEWAY_LORA, fabricante, protocolo, direccionRed, adaptador, metadata);
  }

  normalizarTelemetria(cruda: TelemetriaCruda): TelemetriaNormalizada {
    const p = cruda.payload;

    return {
      id: uuidv4(),
      dispositivoId: this.id,
      tipoDispositivo: this.tipo,
      fabricante: this.fabricante,
      protocolo: this.protocolo,
      timestamp: cruda.timestamp || new Date(),
      metricas: {
        paquetesRecibidos: Number(p.paquetesRecibidos ?? 0),
        rssiPromedio: Number(p.rssiPromedio ?? -100),
        snr: Number(p.snr ?? 0),
        nodosActivos: Number(p.nodosActivos ?? 0),
        frecuenciaMhz: Number(p.frecuenciaMhz ?? 915.0)
      },
      estadoDispositivo: 'ONLINE',
      metadata5G: {
        latenciaMs: Number(p.latencia5gMs ?? 10)
      },
      payloadOriginal: p
    };
  }
}

/**
 * Dispositivo Concreto: Controlador Lógico Programable (PLC) industrial Modbus/OPC-UA.
 */
export class PLCModbus extends DispositivoEdge {
  constructor(
    id: string,
    nombre: string,
    fabricante: string,
    protocolo: TipoProtocolo,
    direccionRed: string,
    adaptador: AdaptadorProtocolo,
    metadata?: Record<string, unknown>
  ) {
    super(id, nombre, TipoDispositivo.PLC_MODBUS, fabricante, protocolo, direccionRed, adaptador, metadata);
  }

  normalizarTelemetria(cruda: TelemetriaCruda): TelemetriaNormalizada {
    const p = cruda.payload;

    // Normalización de registros Modbus o nodos OPC-UA
    const temperatura = p.nodoTemperatura !== undefined
      ? Number(p.nodoTemperatura)
      : (p.holdingRegisters && Array.isArray(p.holdingRegisters) ? p.holdingRegisters[0] / 10 : 25.0);

    const presion = p.nodoPresion !== undefined
      ? Number(p.nodoPresion)
      : (p.holdingRegisters && Array.isArray(p.holdingRegisters) ? p.holdingRegisters[1] / 100 : 1.0);

    return {
      id: uuidv4(),
      dispositivoId: this.id,
      tipoDispositivo: this.tipo,
      fabricante: this.fabricante,
      protocolo: this.protocolo,
      timestamp: cruda.timestamp || new Date(),
      metricas: {
        temperaturaCelsius: temperatura,
        presionBar: presion,
        voltajeLinea: Number(p.voltajeLinea ?? 220.0),
        corrienteAmperios: Number(p.corrienteAmperios ?? 0.0),
        potenciaKw: Number(p.potenciaKw ?? 0.0),
        alarmaActiva: Boolean(p.alarmaActiva ?? false)
      },
      estadoDispositivo: 'ONLINE',
      metadata5G: {
        latenciaMs: 5
      },
      payloadOriginal: p
    };
  }
}

/**
 * Dispositivo Concreto: Sensor Ambiental (temperatura, humedad, CO2, batería).
 */
export class SensorAmbiental extends DispositivoEdge {
  constructor(
    id: string,
    nombre: string,
    fabricante: string,
    protocolo: TipoProtocolo,
    direccionRed: string,
    adaptador: AdaptadorProtocolo,
    metadata?: Record<string, unknown>
  ) {
    super(id, nombre, TipoDispositivo.SENSOR_AMBIENTAL, fabricante, protocolo, direccionRed, adaptador, metadata);
  }

  normalizarTelemetria(cruda: TelemetriaCruda): TelemetriaNormalizada {
    const p = cruda.payload;

    return {
      id: uuidv4(),
      dispositivoId: this.id,
      tipoDispositivo: this.tipo,
      fabricante: this.fabricante,
      protocolo: this.protocolo,
      timestamp: cruda.timestamp || new Date(),
      metricas: {
        temperaturaCelsius: Number(p.temperatura ?? p.temp ?? 24.5),
        humedadRelativa: Number(p.humedad ?? p.humidity ?? 60.0),
        co2Ppm: Number(p.co2 ?? 415),
        bateriaPorcentaje: Number(p.bateria ?? p.battery ?? 95)
      },
      estadoDispositivo: 'ONLINE',
      payloadOriginal: p
    };
  }
}
