import { v4 as uuidv4 } from 'uuid';
import {
  CamaraIP,
  DescriptorDispositivo,
  DispositivoEdge,
  GatewayLoRa,
  PLCModbus,
  SensorAmbiental,
  TipoDispositivo
} from '../domain/Device';
import { AdapterFactory } from './AdapterFactory';

/**
 * Patrón Factory: Fabrica dinámicamente la instancia adecuada de DispositivoEdge
 * a partir de un descriptor de descubrimiento heterogéneo (tipo, fabricante, protocolo, red, auth).
 */
export class DeviceFactory {
  static crear(descriptor: DescriptorDispositivo): DispositivoEdge {
    const id = descriptor.id || uuidv4();

    // 1. Instanciar el adaptador correspondiente mediante la fábrica de adaptadores
    const adaptador = AdapterFactory.crear(
      descriptor.protocolo,
      descriptor.direccionRed,
      id,
      descriptor.tipoAutenticacion,
      descriptor.credenciales
    );

    // 2. Instanciar polimórficamente la subclase de DispositivoEdge
    switch (descriptor.tipo) {
      case TipoDispositivo.CAMARA_IP:
        return new CamaraIP(
          id,
          descriptor.nombre,
          descriptor.fabricante,
          descriptor.protocolo,
          descriptor.direccionRed,
          adaptador,
          descriptor.metadataAdicional
        );

      case TipoDispositivo.GATEWAY_LORA:
        return new GatewayLoRa(
          id,
          descriptor.nombre,
          descriptor.fabricante,
          descriptor.protocolo,
          descriptor.direccionRed,
          adaptador,
          descriptor.metadataAdicional
        );

      case TipoDispositivo.PLC_MODBUS:
        return new PLCModbus(
          id,
          descriptor.nombre,
          descriptor.fabricante,
          descriptor.protocolo,
          descriptor.direccionRed,
          adaptador,
          descriptor.metadataAdicional
        );

      case TipoDispositivo.SENSOR_AMBIENTAL:
        return new SensorAmbiental(
          id,
          descriptor.nombre,
          descriptor.fabricante,
          descriptor.protocolo,
          descriptor.direccionRed,
          adaptador,
          descriptor.metadataAdicional
        );

      default:
        throw new Error(`Tipo de dispositivo edge '${descriptor.tipo}' no reconocido por DeviceFactory.`);
    }
  }
}
