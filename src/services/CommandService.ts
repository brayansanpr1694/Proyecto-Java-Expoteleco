import { ComandoDispositivo, ResultadoComando } from '../adapters/ProtocolAdapter';
import { ServicioRegistro } from './DeviceService';
import { IServicioPersistencia } from '../persistence/Repositories';
import { StructuredLogger } from '../utils/Logger';
import { ColectorMetricas } from '../utils/Metrics';

/**
 * Servicio de Envío de Comandos a Dispositivos Edge.
 * Despacha acciones mediante el canal nativo del dispositivo (REST, MQTT, Modbus, OPC-UA).
 */
export class ServicioComandos {
  private metricas = ColectorMetricas.getInstancia();

  constructor(
    private readonly servicioRegistro: ServicioRegistro,
    private readonly servicioPersistencia: IServicioPersistencia
  ) {}

  async ejecutarComando(dispositivoId: string, comando: ComandoDispositivo): Promise<ResultadoComando> {
    const dispositivo = this.servicioRegistro.obtenerDispositivo(dispositivoId);

    try {
      StructuredLogger.info('ServicioComandos', `Enviando comando '${comando.accion}' por ${dispositivo.protocolo}`, {
        dispositivoId,
        protocolo: dispositivo.protocolo,
        metadatos: { comando }
      });

      const resultado = await dispositivo.enviarComando(comando);

      this.metricas.registrarComando(resultado.exitoso);

      // Actualizar último acceso en persistencia
      await this.servicioPersistencia.actualizarEstadoDispositivo(dispositivoId, true, new Date());

      StructuredLogger.info('ServicioComandos', `Comando '${comando.accion}' ejecutado con éxito`, {
        dispositivoId,
        protocolo: dispositivo.protocolo,
        metadatos: { codigoRetorno: resultado.codigoRetorno }
      });

      return resultado;
    } catch (err) {
      this.metricas.registrarComando(false);

      StructuredLogger.error('ServicioComandos', `Fallo al ejecutar comando '${comando.accion}'`, err, {
        dispositivoId,
        protocolo: dispositivo.protocolo
      });

      throw err;
    }
  }
}
