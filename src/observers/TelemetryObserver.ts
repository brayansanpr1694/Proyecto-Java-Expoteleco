import { TelemetriaNormalizada } from '../domain/Device';

/**
 * Patrón Observer: Interfaz para los consumidores de telemetría normalizada.
 */
export interface ObservadorTelemetria {
  readonly nombre: string;
  actualizar(telemetria: TelemetriaNormalizada): Promise<void>;
}

export interface CallbackWebSocketBroadcaster {
  (datos: TelemetriaNormalizada): void;
}

export interface CallbackPersistenciaTelemetria {
  (datos: TelemetriaNormalizada): Promise<void>;
}

export interface AlertaGenerada {
  id: string;
  dispositivoId: string;
  nivel: 'INFO' | 'WARNING' | 'CRITICAL';
  mensaje: string;
  metrica: string;
  valor: number | string | boolean;
  timestamp: Date;
}

/**
 * Sujeto Observable de Telemetría: Gestiona suscriptores y distribuye las mediciones
 * aplicando aislamiento de fallos: el error de un observador no detiene a los demás.
 */
export class SujetoTelemetria {
  private observadores: Map<string, ObservadorTelemetria> = new Map();

  suscribir(observador: ObservadorTelemetria): void {
    this.observadores.set(observador.nombre, observador);
  }

  desuscribir(nombre: string): boolean {
    return this.observadores.delete(nombre);
  }

  listarObservadores(): string[] {
    return Array.from(this.observadores.keys());
  }

  async notificar(telemetria: TelemetriaNormalizada): Promise<void> {
    const promesas = Array.from(this.observadores.values()).map(async (observador) => {
      try {
        await observador.actualizar(telemetria);
      } catch (error) {
        // Aislamiento: Se registra el fallo del consumidor sin afectar al resto
        console.error(
          `[Observer Error] Fallo en el observador '${observador.nombre}' para dispositivo ${telemetria.dispositivoId}:`,
          error instanceof Error ? error.message : error
        );
      }
    });

    await Promise.all(promesas);
  }
}

/**
 * Observador Concreto: Persistencia de telemetría hacia MongoDB (series temporales/documental).
 */
export class AlmacenamientoObserver implements ObservadorTelemetria {
  public readonly nombre = 'AlmacenamientoDocumental';

  constructor(private readonly persistirCallback: CallbackPersistenciaTelemetria) {}

  async actualizar(telemetria: TelemetriaNormalizada): Promise<void> {
    await this.persistirCallback(telemetria);
  }
}

/**
 * Observador Concreto: Motor de Alertas para reglas críticas de parque industrial 5G.
 */
export class MotorAlertasObserver implements ObservadorTelemetria {
  public readonly nombre = 'MotorAlertas';
  private alertasRecientes: AlertaGenerada[] = [];

  constructor(private readonly onAlerta?: (alerta: AlertaGenerada) => void) {}

  async actualizar(telemetria: TelemetriaNormalizada): Promise<void> {
    const { dispositivoId, metricas } = telemetria;

    // Regla 1: Temperatura crítica en PLC o Sensor
    if (typeof metricas.temperaturaCelsius === 'number' && metricas.temperaturaCelsius > 75) {
      this.emitirAlerta({
        id: `alt-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        dispositivoId,
        nivel: 'CRITICAL',
        mensaje: `Sobrecalentamiento detectado: ${metricas.temperaturaCelsius} °C`,
        metrica: 'temperaturaCelsius',
        valor: metricas.temperaturaCelsius,
        timestamp: new Date()
      });
    }

    // Regla 2: Batería baja en sensores ambientales de campo
    if (typeof metricas.bateriaPorcentaje === 'number' && metricas.bateriaPorcentaje < 20) {
      this.emitirAlerta({
        id: `alt-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        dispositivoId,
        nivel: 'WARNING',
        mensaje: `Nivel de batería crítico en sensor edge: ${metricas.bateriaPorcentaje}%`,
        metrica: 'bateriaPorcentaje',
        valor: metricas.bateriaPorcentaje,
        timestamp: new Date()
      });
    }

    // Regla 3: Detección de seguridad en cámaras IP
    if (metricas.eventosDeteccion && String(metricas.eventosDeteccion).includes('persona_detectada')) {
      this.emitirAlerta({
        id: `alt-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        dispositivoId,
        nivel: 'INFO',
        mensaje: `Analítica de video: Presencia humana registrada en zona perimetral`,
        metrica: 'eventosDeteccion',
        valor: metricas.eventosDeteccion,
        timestamp: new Date()
      });
    }
  }

  private emitirAlerta(alerta: AlertaGenerada): void {
    this.alertasRecientes.push(alerta);
    if (this.alertasRecientes.length > 100) {
      this.alertasRecientes.shift();
    }
    if (this.onAlerta) {
      this.onAlerta(alerta);
    }
  }

  obtenerAlertas(): AlertaGenerada[] {
    return [...this.alertasRecientes];
  }
}

/**
 * Observador Concreto: Transmisión en tiempo real vía WebSockets hacia dashboards y SCADA.
 */
export class WebSocketStreamObserver implements ObservadorTelemetria {
  public readonly nombre = 'WebSocketStream';

  constructor(private readonly broadcast: CallbackWebSocketBroadcaster) {}

  async actualizar(telemetria: TelemetriaNormalizada): Promise<void> {
    this.broadcast(telemetria);
  }
}
