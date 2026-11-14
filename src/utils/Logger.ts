export type LogLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';

export interface LogEntry {
  timestamp: string;
  nivel: LogLevel;
  contexto: string;
  mensaje: string;
  dispositivoId?: string;
  protocolo?: string;
  metadatos?: Record<string, unknown>;
  error?: {
    nombre: string;
    mensaje: string;
    codigo?: string;
    stack?: string;
  };
}

/**
 * Logger Estructurado en formato JSON para centros de operaciones 5G/IoT.
 * Cumple con el objetivo de trazabilidad y observabilidad operativa por dispositivo.
 */
export class StructuredLogger {
  private static formatoJson: boolean = process.env.NODE_ENV === 'production';

  static info(contexto: string, mensaje: string, extras?: { dispositivoId?: string; protocolo?: string; metadatos?: Record<string, unknown> }): void {
    this.emitir('INFO', contexto, mensaje, extras);
  }

  static warn(contexto: string, mensaje: string, extras?: { dispositivoId?: string; protocolo?: string; metadatos?: Record<string, unknown> }): void {
    this.emitir('WARN', contexto, mensaje, extras);
  }

  static debug(contexto: string, mensaje: string, extras?: { dispositivoId?: string; protocolo?: string; metadatos?: Record<string, unknown> }): void {
    this.emitir('DEBUG', contexto, mensaje, extras);
  }

  static error(contexto: string, mensaje: string, err?: unknown, extras?: { dispositivoId?: string; protocolo?: string; metadatos?: Record<string, unknown> }): void {
    let errorObj: LogEntry['error'] | undefined;
    if (err instanceof Error) {
      errorObj = {
        nombre: err.name,
        mensaje: err.message,
        codigo: (err as { codigo?: string }).codigo,
        stack: err.stack
      };
    } else if (err) {
      errorObj = {
        nombre: 'UnknownError',
        mensaje: String(err)
      };
    }

    this.emitir('ERROR', contexto, mensaje, { ...extras, error: errorObj });
  }

  private static emitir(
    nivel: LogLevel,
    contexto: string,
    mensaje: string,
    detalles?: {
      dispositivoId?: string;
      protocolo?: string;
      metadatos?: Record<string, unknown>;
      error?: LogEntry['error'];
    }
  ): void {
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      nivel,
      contexto,
      mensaje,
      dispositivoId: detalles?.dispositivoId,
      protocolo: detalles?.protocolo,
      metadatos: detalles?.metadatos,
      error: detalles?.error
    };

    if (this.formatoJson) {
      console.log(JSON.stringify(entry));
    } else {
      const devTag = entry.dispositivoId ? ` [Dev:${entry.dispositivoId}]` : '';
      const protoTag = entry.protocolo ? ` [${entry.protocolo}]` : '';
      const prefix = `[${entry.timestamp}] [${entry.nivel}] [${entry.contexto}]${devTag}${protoTag}:`;
      if (nivel === 'ERROR') {
        console.error(`${prefix} ${mensaje}`, entry.error ? `\n  Detalles: ${entry.error.mensaje}` : '');
      } else if (nivel === 'WARN') {
        console.warn(`${prefix} ${mensaje}`);
      } else {
        console.log(`${prefix} ${mensaje}`);
      }
    }
  }
}
