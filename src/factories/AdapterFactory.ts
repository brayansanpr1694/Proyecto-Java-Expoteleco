import {
  AdaptadorProtocolo,
  ModbusAdapter,
  MqttAdapter,
  OpcUaAdapter,
  RestAdapter,
  TipoProtocolo
} from '../adapters/ProtocolAdapter';
import {
  ApiKeyAuthStrategy,
  EstrategiaAuth,
  MtlsAuthStrategy,
  OAuth2AuthStrategy,
  TipoAutenticacion
} from '../auth/AuthStrategy';
import { ProtocoloNoSoportadoError } from '../errors/DomainErrors';

/**
 * Fábrica de Estrategias de Autenticación.
 */
export class AuthStrategyFactory {
  static crear(tipo: TipoAutenticacion, credenciales: Record<string, string>): EstrategiaAuth {
    switch (tipo) {
      case TipoAutenticacion.API_KEY:
        return new ApiKeyAuthStrategy(
          credenciales.apiKey || credenciales.clave || 'default-api-key',
          credenciales.headerName || 'X-API-Key'
        );

      case TipoAutenticacion.MTLS:
        return new MtlsAuthStrategy(
          credenciales.certificado || '-----BEGIN CERTIFICATE-----\nMIID...5G-CERT\n-----END CERTIFICATE-----',
          credenciales.clavePrivada || '-----BEGIN RSA PRIVATE KEY-----\nMIIE...\n-----END RSA PRIVATE KEY-----',
          credenciales.caCert
        );

      case TipoAutenticacion.OAUTH2:
        return new OAuth2AuthStrategy(
          credenciales.clientId || 'edge-client-default',
          credenciales.clientSecret || 'secret-5g-key',
          credenciales.tokenEndpoint
        );

      default:
        throw new Error(`Esquema de autenticación '${tipo}' no reconocido`);
    }
  }
}

/**
 * Patrón Factory: Fabrica adaptadores desacoplando al cliente de las implementaciones
 * concretas de protocolos y asociando la estrategia de autenticación correspondiente.
 */
export class AdapterFactory {
  static crear(
    protocolo: TipoProtocolo,
    direccionDestino: string,
    dispositivoId: string,
    tipoAuth?: TipoAutenticacion,
    credenciales?: Record<string, string>
  ): AdaptadorProtocolo {
    let adaptador: AdaptadorProtocolo;

    switch (protocolo) {
      case TipoProtocolo.REST:
        adaptador = new RestAdapter(direccionDestino, dispositivoId);
        break;

      case TipoProtocolo.MQTT:
        adaptador = new MqttAdapter(direccionDestino, dispositivoId);
        break;

      case TipoProtocolo.OPC_UA:
        adaptador = new OpcUaAdapter(direccionDestino, dispositivoId);
        break;

      case TipoProtocolo.MODBUS:
        adaptador = new ModbusAdapter(direccionDestino, dispositivoId);
        break;

      default:
        throw new ProtocoloNoSoportadoError(protocolo as string);
    }

    if (tipoAuth && credenciales) {
      const estrategia = AuthStrategyFactory.crear(tipoAuth, credenciales);
      adaptador.asignarEstrategiaAuth(estrategia);
    }

    return adaptador;
  }
}
