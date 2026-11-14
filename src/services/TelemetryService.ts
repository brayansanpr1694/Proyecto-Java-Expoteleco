import { TelemetriaNormalizada } from '../domain/Device';
import {
  AlmacenamientoObserver,
  CallbackWebSocketBroadcaster,
  MotorAlertasObserver,
  ObservadorTelemetria,
  SujetoTelemetria,
  WebSocketStreamObserver
} from '../observers/TelemetryObserver';
import { IServicioPersistencia } from '../persistence/Repositories';
import { ServicioRegistro } from './DeviceService';
import { TelemetriaCorruptaError } from '../errors/DomainErrors';
import { StructuredLogger } from '../utils/Logger';
import { ColectorMetricas } from '../utils/Metrics';

/**
 * Servicio de Telemetría: Orquesta la recolección de datos desde los adaptadores
 * y su distribución a los observadores suscritos (Almacén, Alertas, WebSockets).
 * Garantiza aislamiento de fallos: una lectura fallida en un dispositivo no detiene al resto.
 */
export class ServicioTelemetria {
  private sujeto: SujetoTelemetria = new SujetoTelemetria();
  private intervaloRecoleccion?: NodeJS.Timeout;
  private motorAlertas: MotorAlertasObserver;
  private metricas = ColectorMetricas.getInstancia();

  constructor(
    private readonly servicioRegistro: ServicioRegistro,
    private readonly servicioPersistencia: IServicioPersistencia,
    broadcasterWs?: CallbackWebSocketBroadcaster
  ) {
    // 1. Suscribir observador documental (MongoDB)
    const almacenamientoObs = new AlmacenamientoObserver(async (data) => {
      await this.servicioPersistencia.guardarTelemetria(data);
    });
    this.sujeto.suscribir(almacenamientoObs);

    // 2. Suscribir motor de alertas industriales
    this.motorAlertas = new MotorAlertasObserver((alerta) => {
      this.metricas.registrarAlerta(alerta.nivel);
      StructuredLogger.warn('MotorAlertas', `[${alerta.nivel}] Dispositivo ${alerta.dispositivoId}: ${alerta.mensaje}`, {
        dispositivoId: alerta.dispositivoId,
        metadatos: { metrica: alerta.metrica, valor: alerta.valor }
      });
    });
    this.sujeto.suscribir(this.motorAlertas);

    // 3. Suscribir WebSocket en vivo si se provee broadcaster
    if (broadcasterWs) {
      this.sujeto.suscribir(new WebSocketStreamObserver(broadcasterWs));
    }
  }

  suscribirObservador(observador: ObservadorTelemetria): void {
    this.sujeto.suscribir(observador);
  }

  desuscribirObservador(nombre: string): void {
    this.sujeto.desuscribir(nombre);
  }

  obtenerMotorAlertas(): MotorAlertasObserver {
    return this.motorAlertas;
  }

  /**
   * Recolecta telemetría de un dispositivo puntual con aislamiento de excepciones.
   */
  async recolectarDeDispositivo(dispositivoId: string): Promise<TelemetriaNormalizada> {
    const dispositivo = this.servicioRegistro.obtenerDispositivo(dispositivoId);

    try {
      const normalizada = await dispositivo.recolectarTelemetria();
      await this.servicioPersistencia.actualizarEstadoDispositivo(dispositivoId, true, normalizada.timestamp);
      await this.sujeto.notificar(normalizada);

      // Registrar métrica de éxito
      this.metricas.registrarTelemetriaExitosa(dispositivo.protocolo, normalizada.metadata5G?.latenciaMs);

      StructuredLogger.debug('ServicioTelemetria', 'Telemetría recolectada y normalizada exitosamente', {
        dispositivoId,
        protocolo: dispositivo.protocolo,
        metadatos: { metricas: normalizada.metricas }
      });

      return normalizada;
    } catch (err) {
      this.metricas.registrarTelemetriaFallida(dispositivo.protocolo);
      const mensaje = err instanceof Error ? err.message : String(err);

      StructuredLogger.error('ServicioTelemetria', `Error al recolectar telemetría: ${mensaje}`, err, {
        dispositivoId,
        protocolo: dispositivo.protocolo
      });

      throw new TelemetriaCorruptaError(dispositivoId, mensaje, err);
    }
  }

  /**
   * Ciclo continuo de recolección para todos los dispositivos activos en el parque industrial 5G.
   */
  iniciarRecoleccionPeriodica(intervaloMs: number = 3000): void {
    if (this.intervaloRecoleccion) return;

    StructuredLogger.info('ServicioTelemetria', `Iniciando ciclo de recolección periódica cada ${intervaloMs}ms.`);
    this.intervaloRecoleccion = setInterval(async () => {
      const dispositivos = this.servicioRegistro.listarDispositivos();

      // Recolección en paralelo con aislamiento individual
      await Promise.allSettled(
        dispositivos.map(async (d) => {
          try {
            await this.recolectarDeDispositivo(d.id);
          } catch (err) {
            // Aislamiento: el fallo de un dispositivo o adaptador no interrumpe el ciclo de los demás
          }
        })
      );
    }, intervaloMs);
  }

  detenerRecoleccionPeriodica(): void {
    if (this.intervaloRecoleccion) {
      clearInterval(this.intervaloRecoleccion);
      this.intervaloRecoleccion = undefined;
      StructuredLogger.info('ServicioTelemetria', 'Ciclo de recolección periódica detenido.');
    }
  }

  async consultarHistorico(dispositivoId: string, desde?: Date, limite?: number): Promise<unknown[]> {
    return this.servicioPersistencia.obtenerTelemetriaPorDispositivo(dispositivoId, desde, limite);
  }
}
