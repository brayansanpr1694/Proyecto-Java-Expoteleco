/**
 * Jerarquía de Excepciones de Dominio para el Framework Edge IoT 5G.
 * Proporciona una política de aislamiento por dispositivo: un fallo en un
 * adaptador o dispositivo no interrumpe el ciclo de vida del resto de dispositivos.
 */

export abstract class DominioIoTError extends Error {
  public readonly timestamp: Date;

  constructor(message: string, public readonly codigo: string) {
    super(message);
    this.name = this.constructor.name;
    this.timestamp = new Date();
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class DispositivoNoRegistradoError extends DominioIoTError {
  constructor(public readonly dispositivoId: string) {
    super(`El dispositivo edge con ID '${dispositivoId}' no está registrado en el sistema.`, 'DISPOSITIVO_NO_REGISTRADO');
  }
}

export class ProtocoloNoSoportadoError extends DominioIoTError {
  constructor(public readonly protocolo: string) {
    super(`El protocolo '${protocolo}' no está soportado por ningún adaptador disponible.`, 'PROTOCOLO_NO_SOPORTADO');
  }
}

export class AutenticacionFallidaError extends DominioIoTError {
  constructor(
    public readonly dispositivoId: string,
    public readonly esquema: string,
    public readonly razon?: string
  ) {
    super(
      `Fallo de autenticación para el dispositivo '${dispositivoId}' usando el esquema '${esquema}'. ${razon || ''}`.trim(),
      'AUTENTICACION_FALLIDA'
    );
  }
}

export class TelemetriaCorruptaError extends DominioIoTError {
  constructor(
    public readonly dispositivoId: string,
    public readonly detalles: string,
    public readonly cargaCruda?: unknown
  ) {
    super(
      `Telemetría corrupta o no parseable del dispositivo '${dispositivoId}': ${detalles}`,
      'TELEMETRIA_CORRUPTA'
    );
  }
}

export class PersistenciaFallidaError extends DominioIoTError {
  constructor(
    public readonly operacion: string,
    public readonly causaOriginal?: unknown
  ) {
    const detalle = causaOriginal instanceof Error ? causaOriginal.message : String(causaOriginal ?? '');
    super(`Fallo en el servicio de persistencia híbrida durante '${operacion}': ${detalle}`, 'PERSISTENCIA_FALLIDA');
  }
}

export class ComandoDispositivoError extends DominioIoTError {
  constructor(
    public readonly dispositivoId: string,
    public readonly comando: string,
    public readonly razon: string
  ) {
    super(
      `Error al ejecutar el comando '${comando}' en el dispositivo '${dispositivoId}': ${razon}`,
      'COMANDO_FALLIDO'
    );
  }
}
