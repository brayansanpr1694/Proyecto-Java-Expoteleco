import { ComandoDispositivo, ResultadoComando } from '../adapters/ProtocolAdapter';
import { ServicioRegistro } from './DeviceService';
import { IServicioPersistencia } from '../persistence/Repositories';

/**
 * Servicio de Envío de Comandos a Dispositivos Edge.
 * Despacha acciones mediante el canal nativo del dispositivo (REST, MQTT, Modbus, OPC-UA).
 */
export class ServicioComandos {
  constructor(
    private readonly servicioRegistro: ServicioRegistro,
    private readonly servicioPersistencia: IServicioPersistencia
  ) {}

  async ejecutarComando(dispositivoId: string, comando: ComandoDispositivo): Promise<ResultadoComando> {
    const dispositivo = this.servicioRegistro.obtenerDispositivo(dispositivoId);

    const resultado = await dispositivo.enviarComando(comando);

    // Actualizar último acceso en persistencia
    await this.servicioPersistencia.actualizarEstadoDispositivo(dispositivoId, true, new Date());

    return resultado;
  }
}
