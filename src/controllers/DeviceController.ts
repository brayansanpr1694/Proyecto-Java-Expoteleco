import { Request, Response, Router } from 'express';
import { ServicioRegistro } from '../services/DeviceService';
import { ServicioTelemetria } from '../services/TelemetryService';
import { ServicioComandos } from '../services/CommandService';
import { DominioIoTError } from '../errors/DomainErrors';
import { DescriptorDispositivo } from '../domain/Device';

export function crearRutasDispositivos(
  servicioRegistro: ServicioRegistro,
  servicioTelemetria: ServicioTelemetria,
  servicioComandos: ServicioComandos
): Router {
  const router = Router();

  /**
   * POST /dispositivos/registro
   * Registra un nuevo dispositivo edge descubierto en la red 5G.
   */
  router.post('/registro', async (req: Request, res: Response): Promise<void> => {
    try {
      const descriptor: DescriptorDispositivo = req.body;

      if (!descriptor.nombre || !descriptor.tipo || !descriptor.protocolo || !descriptor.direccionRed) {
        res.status(400).json({
          exitoso: false,
          error: 'Faltan campos obligatorios: nombre, tipo, protocolo, direccionRed.'
        });
        return;
      }

      const dispositivo = await servicioRegistro.registrarDispositivo(descriptor);

      res.status(201).json({
        exitoso: true,
        mensaje: 'Dispositivo edge registrado exitosamente.',
        datos: {
          id: dispositivo.id,
          nombre: dispositivo.nombre,
          tipo: dispositivo.tipo,
          fabricante: dispositivo.fabricante,
          protocolo: dispositivo.protocolo,
          direccionRed: dispositivo.direccionRed,
          activo: dispositivo.activo,
          ultimoAcceso: dispositivo.ultimoAcceso
        }
      });
    } catch (error) {
      manejarErrorHttp(res, error);
    }
  });

  /**
   * GET /dispositivos
   * Lista todos los dispositivos edge registrados en el centro de operaciones.
   */
  router.get('/', async (_req: Request, res: Response): Promise<void> => {
    try {
      const lista = servicioRegistro.listarDispositivos().map((d) => ({
        id: d.id,
        nombre: d.nombre,
        tipo: d.tipo,
        fabricante: d.fabricante,
        protocolo: d.protocolo,
        direccionRed: d.direccionRed,
        activo: d.activo,
        ultimoAcceso: d.ultimoAcceso
      }));

      res.status(200).json({
        exitoso: true,
        total: lista.length,
        datos: lista
      });
    } catch (error) {
      manejarErrorHttp(res, error);
    }
  });

  /**
   * POST /dispositivos/:id/comando
   * Envía un comando de actuación al dispositivo por su canal nativo.
   */
  router.post('/:id/comando', async (req: Request, res: Response): Promise<void> => {
    try {
      const id = String(req.params.id);
      const { accion, parametros, timeoutMs } = req.body;

      if (!accion) {
        res.status(400).json({ exitoso: false, error: 'El campo "accion" es obligatorio.' });
        return;
      }

      const resultado = await servicioComandos.ejecutarComando(id, {
        accion,
        parametros,
        timeoutMs
      });

      res.status(200).json({
        exitoso: true,
        dispositivoId: id,
        resultado
      });
    } catch (error) {
      manejarErrorHttp(res, error);
    }
  });

  /**
   * GET /dispositivos/:id/telemetria?desde=...&limite=...
   * Consulta histórico de telemetría normalizada almacenada en MongoDB.
   */
  router.get('/:id/telemetria', async (req: Request, res: Response): Promise<void> => {
    try {
      const id = String(req.params.id);
      const desdeStr = req.query.desde as string | undefined;
      const limite = req.query.limite ? Number(req.query.limite) : 50;

      const desde = desdeStr ? new Date(desdeStr) : undefined;
      const telemetrias = await servicioTelemetria.consultarHistorico(id, desde, limite);

      res.status(200).json({
        exitoso: true,
        dispositivoId: id,
        total: telemetrias.length,
        datos: telemetrias
      });
    } catch (error) {
      manejarErrorHttp(res, error);
    }
  });

  /**
   * POST /dispositivos/:id/recolectar
   * Fuerza una recolección manual de telemetría y dispara los observadores.
   */
  router.post('/:id/recolectar', async (req: Request, res: Response): Promise<void> => {
    try {
      const id = String(req.params.id);
      const telemetria = await servicioTelemetria.recolectarDeDispositivo(id);

      res.status(200).json({
        exitoso: true,
        mensaje: 'Telemetría recolectada y distribuida a los observadores.',
        datos: telemetria
      });
    } catch (error) {
      manejarErrorHttp(res, error);
    }
  });

  return router;
}

function manejarErrorHttp(res: Response, error: unknown): void {
  if (error instanceof DominioIoTError) {
    let statusCode = 500;
    if (error.codigo === 'DISPOSITIVO_NO_REGISTRADO') statusCode = 404;
    else if (error.codigo === 'PROTOCOLO_NO_SOPORTADO') statusCode = 400;
    else if (error.codigo === 'AUTENTICACION_FALLIDA') statusCode = 401;
    else if (error.codigo === 'TELEMETRIA_CORRUPTA') statusCode = 422;

    res.status(statusCode).json({
      exitoso: false,
      codigo: error.codigo,
      error: error.message,
      timestamp: error.timestamp
    });
    return;
  }

  const msg = error instanceof Error ? error.message : 'Error interno del servidor';
  res.status(500).json({
    exitoso: false,
    codigo: 'ERROR_INTERNO',
    error: msg
  });
}
