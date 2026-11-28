import { DataSource, Repository } from 'typeorm';
import mongoose from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import { CredencialEntidad, DispositivoEntidad } from './DeviceEntity';
import { ITelemetriaDoc, TelemetriaModel } from './TelemetryDocument';
import { DispositivoEdge, TelemetriaNormalizada } from '../domain/Device';
import { TipoAutenticacion } from '../auth/AuthStrategy';
import { PersistenciaFallidaError } from '../errors/DomainErrors';

export interface IServicioPersistencia {
  inicializar(): Promise<void>;
  desconectar(): Promise<void>;
  guardarDispositivo(
    dispositivo: DispositivoEdge,
    tipoAuth: TipoAutenticacion,
    credenciales: Record<string, string>
  ): Promise<DispositivoEntidad>;
  obtenerDispositivoPorId(id: string): Promise<DispositivoEntidad | null>;
  listarDispositivos(): Promise<DispositivoEntidad[]>;
  actualizarEstadoDispositivo(id: string, activo: boolean, ultimoAcceso?: Date): Promise<void>;
  guardarTelemetria(telemetria: TelemetriaNormalizada): Promise<void>;
  obtenerTelemetriaPorDispositivo(dispositivoId: string, desde?: Date, limite?: number): Promise<unknown[]>;
}

/**
 * Patrón Facade: Unifica la persistencia híbrida (PostgreSQL mediante TypeORM
 * para metadatos/inventario y MongoDB mediante Mongoose para telemetría documental de alta frecuencia).
 * Incluye modo memoria automático en caso de no contar con servicios de bases de datos activos.
 */
export class ServicioPersistencia implements IServicioPersistencia {
  private dataSource?: DataSource;
  private dispositivoRepo?: Repository<DispositivoEntidad>;
  private credencialRepo?: Repository<CredencialEntidad>;
  private enMemoria: boolean = false;

  // Almacenes en memoria para modo desarrollo / testing
  private memoriaDispositivos: Map<string, DispositivoEntidad> = new Map();
  private memoriaTelemetria: TelemetriaNormalizada[] = [];

  constructor(private readonly configuracion?: {
    modoMemoria?: boolean;
    postgresConfig?: {
      host: string;
      port: number;
      username: string;
      password: string;
      database: string;
    };
    mongoUri?: string;
  }) {
    if (configuracion?.modoMemoria) {
      this.enMemoria = true;
    }
  }

  async inicializar(): Promise<void> {
    if (this.enMemoria) {
      console.log('[ServicioPersistencia] Inicializado en MODO MEMORIA (Ideal para pruebas y laboratorio rápido)');
      return;
    }

    // 1. Inicializar TypeORM (PostgreSQL)
    try {
      const pg = this.configuracion?.postgresConfig;
      this.dataSource = new DataSource({
        type: 'postgres',
        host: pg?.host || process.env.DB_HOST || 'localhost',
        port: pg?.port || Number(process.env.DB_PORT || 5432),
        username: pg?.username || process.env.DB_USER || 'postgres',
        password: pg?.password || process.env.DB_PASSWORD || 'postgres',
        database: pg?.database || process.env.DB_NAME || 'edge_iot_db',
        synchronize: true,
        logging: false,
        entities: [DispositivoEntidad, CredencialEntidad]
      });

      await this.dataSource.initialize();
      this.dispositivoRepo = this.dataSource.getRepository(DispositivoEntidad);
      this.credencialRepo = this.dataSource.getRepository(CredencialEntidad);
      console.log('[ServicioPersistencia] Conexión PostgreSQL (TypeORM) establecida con éxito.');
    } catch (pgError) {
      console.warn(
        '[ServicioPersistencia] Advertencia: No fue posible conectar a PostgreSQL. Inventario en modo memoria transitorio:',
        pgError instanceof Error ? pgError.message : pgError
      );
    }

    // 2. Inicializar Mongoose (MongoDB)
    try {
      const mongoUri = this.configuracion?.mongoUri || process.env.MONGO_URI || 'mongodb://localhost:27017/edge_iot_telemetry';
      await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 2000 });
      console.log('[ServicioPersistencia] Conexión MongoDB (Mongoose) establecida con éxito.');
    } catch (mongoError) {
      console.warn(
        '[ServicioPersistencia] Advertencia: MongoDB no disponible en ' + (process.env.MONGO_URI || 'localhost:27017') + '. Telemetría en modo memoria transitorio.'
      );
    }
  }

  async desconectar(): Promise<void> {
    if (this.dataSource && this.dataSource.isInitialized) {
      await this.dataSource.destroy();
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }

  async guardarDispositivo(
    dispositivo: DispositivoEdge,
    tipoAuth: TipoAutenticacion,
    credenciales: Record<string, string>
  ): Promise<DispositivoEntidad> {
    try {
      const credencialId = uuidv4();
      const entidadCred = new CredencialEntidad();
      entidadCred.id = credencialId;
      entidadCred.tipoAuth = tipoAuth;
      entidadCred.credencialesCifradas = JSON.stringify(credenciales);
      entidadCred.actualizadoEn = new Date();

      const entidad = new DispositivoEntidad();
      entidad.id = dispositivo.id;
      entidad.nombre = dispositivo.nombre;
      entidad.tipo = dispositivo.tipo;
      entidad.fabricante = dispositivo.fabricante;
      entidad.protocolo = dispositivo.protocolo;
      entidad.direccionRed = dispositivo.direccionRed;
      entidad.activo = dispositivo.activo;
      entidad.ultimoAcceso = dispositivo.ultimoAcceso;
      entidad.metadataJson = JSON.stringify(dispositivo.metadataAdicional || {});
      entidad.credencial = entidadCred;
      entidad.creadoEn = new Date();
      entidad.actualizadoEn = new Date();

      if (this.enMemoria || !this.dispositivoRepo) {
        this.memoriaDispositivos.set(entidad.id, entidad);
        return entidad;
      }

      return await this.dispositivoRepo.save(entidad);
    } catch (err) {
      throw new PersistenciaFallidaError('guardarDispositivo', err);
    }
  }

  async obtenerDispositivoPorId(id: string): Promise<DispositivoEntidad | null> {
    try {
      if (this.enMemoria || !this.dispositivoRepo) {
        return this.memoriaDispositivos.get(id) || null;
      }
      return await this.dispositivoRepo.findOne({ where: { id } });
    } catch (err) {
      throw new PersistenciaFallidaError('obtenerDispositivoPorId', err);
    }
  }

  async listarDispositivos(): Promise<DispositivoEntidad[]> {
    try {
      if (this.enMemoria || !this.dispositivoRepo) {
        return Array.from(this.memoriaDispositivos.values());
      }
      return await this.dispositivoRepo.find();
    } catch (err) {
      throw new PersistenciaFallidaError('listarDispositivos', err);
    }
  }

  async actualizarEstadoDispositivo(id: string, activo: boolean, ultimoAcceso?: Date): Promise<void> {
    try {
      if (this.enMemoria || !this.dispositivoRepo) {
        const d = this.memoriaDispositivos.get(id);
        if (d) {
          d.activo = activo;
          if (ultimoAcceso) d.ultimoAcceso = ultimoAcceso;
          d.actualizadoEn = new Date();
        }
        return;
      }

      await this.dispositivoRepo.update(id, {
        activo,
        ...(ultimoAcceso ? { ultimoAcceso } : {}),
        actualizadoEn: new Date()
      });
    } catch (err) {
      throw new PersistenciaFallidaError('actualizarEstadoDispositivo', err);
    }
  }

  async guardarTelemetria(telemetria: TelemetriaNormalizada): Promise<void> {
    try {
      if (this.enMemoria || mongoose.connection.readyState !== 1) {
        this.memoriaTelemetria.push(telemetria);
        // Limitar memoria en testing
        if (this.memoriaTelemetria.length > 5000) {
          this.memoriaTelemetria.shift();
        }
        return;
      }

      await TelemetriaModel.create({
        telemetriaId: telemetria.id,
        dispositivoId: telemetria.dispositivoId,
        tipoDispositivo: telemetria.tipoDispositivo,
        fabricante: telemetria.fabricante,
        protocolo: telemetria.protocolo,
        timestamp: telemetria.timestamp,
        metricas: telemetria.metricas,
        estadoDispositivo: telemetria.estadoDispositivo,
        metadata5G: telemetria.metadata5G,
        payloadOriginal: telemetria.payloadOriginal
      });
    } catch (err) {
      throw new PersistenciaFallidaError('guardarTelemetria', err);
    }
  }

  async obtenerTelemetriaPorDispositivo(
    dispositivoId: string,
    desde?: Date,
    limite: number = 50
  ): Promise<unknown[]> {
    try {
      if (this.enMemoria || mongoose.connection.readyState !== 1) {
        return this.memoriaTelemetria
          .filter((t) => t.dispositivoId === dispositivoId && (!desde || new Date(t.timestamp) >= desde))
          .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
          .slice(0, limite);
      }

      const filtro: Record<string, unknown> = { dispositivoId };
      if (desde) {
        filtro.timestamp = { $gte: desde };
      }

      return await TelemetriaModel.find(filtro)
        .sort({ timestamp: -1 })
        .limit(limite)
        .lean()
        .exec();
    } catch (err) {
      throw new PersistenciaFallidaError('obtenerTelemetriaPorDispositivo', err);
    }
  }
}
