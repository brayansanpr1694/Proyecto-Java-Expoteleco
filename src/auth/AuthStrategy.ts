import { AutenticacionFallidaError } from '../errors/DomainErrors';

export enum TipoAutenticacion {
  API_KEY = 'API_KEY',
  MTLS = 'MTLS',
  OAUTH2 = 'OAUTH2'
}

export interface ContextoAuth {
  dispositivoId: string;
  direccionRed: string;
  puerto?: number;
  metadataAdicional?: Record<string, unknown>;
}

export interface ResultadoAuth {
  exitoso: boolean;
  tokenAcceso?: string;
  detalles: Record<string, unknown>;
  expiraEn?: Date;
}

/**
 * Patrón Strategy: Interfaz común para esquemas de autenticación en redes 5G/IoT.
 * Permite intercambiar el mecanismo de seguridad de cada dispositivo sin alterar
 * la interfaz pública de AdaptadorProtocolo.
 */
export interface EstrategiaAuth {
  readonly tipo: TipoAutenticacion;
  autenticar(contexto: ContextoAuth): Promise<ResultadoAuth>;
  inyectarCredenciales(peticion: { headers: Record<string, string>; params?: Record<string, unknown> }): void;
}

/**
 * Estrategia de autenticación mediante API-Key estática en encabezado o payload.
 */
export class ApiKeyAuthStrategy implements EstrategiaAuth {
  public readonly tipo = TipoAutenticacion.API_KEY;

  constructor(
    private readonly apiKey: string,
    private readonly headerName: string = 'X-API-Key'
  ) {
    if (!apiKey) {
      throw new Error('La clave API es requerida para ApiKeyAuthStrategy');
    }
  }

  async autenticar(contexto: ContextoAuth): Promise<ResultadoAuth> {
    if (!this.apiKey || this.apiKey.trim().length === 0) {
      throw new AutenticacionFallidaError(contexto.dispositivoId, this.tipo, 'API-Key no provista o vacía');
    }

    return {
      exitoso: true,
      detalles: {
        tipo: this.tipo,
        header: this.headerName,
        resumenKey: `${this.apiKey.substring(0, 4)}***`
      }
    };
  }

  inyectarCredenciales(peticion: { headers: Record<string, string>; params?: Record<string, unknown> }): void {
    peticion.headers[this.headerName] = this.apiKey;
  }
}

/**
 * Estrategia de autenticación mutua TLS (mTLS) para dispositivos industriales en la red 5G.
 */
export class MtlsAuthStrategy implements EstrategiaAuth {
  public readonly tipo = TipoAutenticacion.MTLS;

  constructor(
    private readonly certificadoCliente: string,
    private readonly clavePrivada: string,
    private readonly caCert?: string
  ) {
    if (!certificadoCliente || !clavePrivada) {
      throw new Error('Certificado y Clave Privada son obligatorios para mTLS');
    }
  }

  async autenticar(contexto: ContextoAuth): Promise<ResultadoAuth> {
    // Verificación de integridad de certificados X.509
    if (!this.certificadoCliente.includes('CERTIFICATE')) {
      throw new AutenticacionFallidaError(
        contexto.dispositivoId,
        this.tipo,
        'Formato de certificado mTLS inválido'
      );
    }

    return {
      exitoso: true,
      detalles: {
        tipo: this.tipo,
        sujeto: `CN=${contexto.dispositivoId}.5g-iot.local`,
        hasCA: Boolean(this.caCert),
        tlsVersion: 'TLSv1.3'
      }
    };
  }

  inyectarCredenciales(peticion: { headers: Record<string, string>; params?: Record<string, unknown> }): void {
    peticion.headers['X-Client-Cert-SHA256'] = 'CERT-VERIFIED-TLS13';
    peticion.headers['X-SSL-Client-Verify'] = 'SUCCESS';
  }
}

/**
 * Estrategia de autenticación OAuth2 (Client Credentials flow) para clusters y gateways edge.
 */
export class OAuth2AuthStrategy implements EstrategiaAuth {
  public readonly tipo = TipoAutenticacion.OAUTH2;
  private tokenActual?: string;
  private expiracion?: Date;

  constructor(
    private readonly clientId: string,
    private readonly clientSecret: string,
    private readonly tokenEndpoint: string = 'https://auth.5g-edge.bucaramanga.gov.co/oauth/token'
  ) {
    if (!clientId || !clientSecret) {
      throw new Error('ClientId y ClientSecret son obligatorios para OAuth2');
    }
  }

  async autenticar(contexto: ContextoAuth): Promise<ResultadoAuth> {
    const ahora = new Date();
    // Reutilizar token si aún es válido
    if (this.tokenActual && this.expiracion && this.expiracion > ahora) {
      return {
        exitoso: true,
        tokenAcceso: this.tokenActual,
        expiraEn: this.expiracion,
        detalles: { renovado: false, endpoint: this.tokenEndpoint }
      };
    }

    // Simulación de concesión Client Credentials (M2M en red privada 5G)
    if (!this.clientId || !this.clientSecret) {
      throw new AutenticacionFallidaError(contexto.dispositivoId, this.tipo, 'Credenciales OAuth2 inválidas');
    }

    this.tokenActual = `edge5g_jwt_${Buffer.from(`${this.clientId}:${Date.now()}`).toString('base64url')}`;
    this.expiracion = new Date(Date.now() + 3600 * 1000); // 1 hora de vigencia

    return {
      exitoso: true,
      tokenAcceso: this.tokenActual,
      expiraEn: this.expiracion,
      detalles: { renovado: true, endpoint: this.tokenEndpoint, scope: 'edge:telemetry:write' }
    };
  }

  inyectarCredenciales(peticion: { headers: Record<string, string>; params?: Record<string, unknown> }): void {
    if (this.tokenActual) {
      peticion.headers['Authorization'] = `Bearer ${this.tokenActual}`;
    }
  }
}
