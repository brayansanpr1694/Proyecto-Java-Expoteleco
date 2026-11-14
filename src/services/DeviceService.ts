import { DescriptorDispositivo, DispositivoEdge } from '../domain/Device';
import { DeviceFactory } from '../factories/DeviceFactory';
import { DispositivoNoRegistradoError } from '../errors/DomainErrors';
import { IServicioPersistencia } from '../persistence/Repositories';

/**
 * Servicio de Registro y Gestión de Ciclo de Vida de Dispositivos Edge.
 * Orquesta la creación mediante el patrón Factory y el almacenamiento en PostgreSQL.
 */
export class ServicioRegistro {
  private dispositivosActivos: Map<string, DispositivoEdge> = new Map();

  constructor(private readonly servicioPersistencia: IServicioPersistencia) {}

  /**
   * Registra un nuevo dispositivo descubierto en la red 5G.
   */
  async registrarDispositivo(descriptor: DescriptorDispositivo): Promise<DispositivoEdge> {
    // 1. Instanciación polimórfica mediante Factory
    const dispositivo = DeviceFactory.crear(descriptor);

    // 2. Intentar conexión inicial
    try {
      await dispositivo.conectar();
    } catch (err) {
      console.warn(
        `[ServicioRegistro] Dispositivo ${dispositivo.id} registrado pero no pudo conectar inmediatamente:`,
        err instanceof Error ? err.message : err
      );
    }

    // 3. Persistir metadatos e inventario en PostgreSQL
    await this.servicioPersistencia.guardarDispositivo(
      dispositivo,
      descriptor.tipoAutenticacion,
      descriptor.credenciales
    );

    // 4. Mantener en memoria para orquestación activa
    this.dispositivosActivos.set(dispositivo.id, dispositivo);

    return dispositivo;
  }

  obtenerDispositivo(id: string): DispositivoEdge {
    const dispositivo = this.dispositivosActivos.get(id);
    if (!dispositivo) {
      throw new DispositivoNoRegistradoError(id);
    }
    return dispositivo;
  }

  listarDispositivos(): DispositivoEdge[] {
    return Array.from(this.dispositivosActivos.values());
  }

  async desconectarDispositivo(id: string): Promise<void> {
    const dispositivo = this.obtenerDispositivo(id);
    await dispositivo.desconectar();
    await this.servicioPersistencia.actualizarEstadoDispositivo(id, false, new Date());
  }
}
