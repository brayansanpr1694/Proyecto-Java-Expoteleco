export interface ResumenMetricas {
  timestamp: string;
  uptimeSegundos: number;
  recoleccion: {
    exitosas: number;
    fallidas: number;
    tasaExitoPorcentaje: number;
    porProtocolo: Record<string, number>;
  };
  comandos: {
    ejecutados: number;
    exitosos: number;
    fallidos: number;
  };
  alertas: {
    total: number;
    porNivel: Record<string, number>;
  };
  red5G: {
    latenciaPromedioMs: number;
    muestrasLatencia: number;
  };
}

/**
 * Colector de Métricas Mínimas Operativas para el Centro de Operaciones IoT 5G.
 */
export class ColectorMetricas {
  private static instancia: ColectorMetricas;
  private readonly inicio: Date = new Date();

  private telemetriasExitosas: number = 0;
  private telemetriasFallidas: number = 0;
  private porProtocolo: Map<string, number> = new Map();

  private comandosEjecutados: number = 0;
  private comandosExitosos: number = 0;
  private comandosFallidos: number = 0;

  private totalAlertas: number = 0;
  private alertasPorNivel: Map<string, number> = new Map();

  private sumaLatencia5G: number = 0;
  private muestrasLatencia5G: number = 0;

  private constructor() {}

  static getInstancia(): ColectorMetricas {
    if (!this.instancia) {
      this.instancia = new ColectorMetricas();
    }
    return this.instancia;
  }

  registrarTelemetriaExitosa(protocolo: string, latenciaMs?: number): void {
    this.telemetriasExitosas++;
    const count = this.porProtocolo.get(protocolo) || 0;
    this.porProtocolo.set(protocolo, count + 1);

    if (latenciaMs && latenciaMs > 0) {
      this.sumaLatencia5G += latenciaMs;
      this.muestrasLatencia5G++;
    }
  }

  registrarTelemetriaFallida(protocolo?: string): void {
    this.telemetriasFallidas++;
    if (protocolo) {
      const count = this.porProtocolo.get(protocolo) || 0;
      this.porProtocolo.set(protocolo, count + 1);
    }
  }

  registrarComando(exitoso: boolean): void {
    this.comandosEjecutados++;
    if (exitoso) {
      this.comandosExitosos++;
    } else {
      this.comandosFallidos++;
    }
  }

  registrarAlerta(nivel: string): void {
    this.totalAlertas++;
    const count = this.alertasPorNivel.get(nivel) || 0;
    this.alertasPorNivel.set(nivel, count + 1);
  }

  obtenerResumen(): ResumenMetricas {
    const totalTelemetria = this.telemetriasExitosas + this.telemetriasFallidas;
    const tasa = totalTelemetria > 0 ? (this.telemetriasExitosas / totalTelemetria) * 100 : 100;
    const latenciaPromedio = this.muestrasLatencia5G > 0 ? this.sumaLatencia5G / this.muestrasLatencia5G : 0;

    const porProtoObj: Record<string, number> = {};
    this.porProtocolo.forEach((val, key) => { porProtoObj[key] = val; });

    const porNivelObj: Record<string, number> = {};
    this.alertasPorNivel.forEach((val, key) => { porNivelObj[key] = val; });

    return {
      timestamp: new Date().toISOString(),
      uptimeSegundos: Math.floor((Date.now() - this.inicio.getTime()) / 1000),
      recoleccion: {
        exitosas: this.telemetriasExitosas,
        fallidas: this.telemetriasFallidas,
        tasaExitoPorcentaje: Number(tasa.toFixed(2)),
        porProtocolo: porProtoObj
      },
      comandos: {
        ejecutados: this.comandosEjecutados,
        exitosos: this.comandosExitosos,
        fallidos: this.comandosFallidos
      },
      alertas: {
        total: this.totalAlertas,
        porNivel: porNivelObj
      },
      red5G: {
        latenciaPromedioMs: Number(latenciaPromedio.toFixed(2)),
        muestrasLatencia: this.muestrasLatencia5G
      }
    };
  }

  reiniciar(): void {
    this.telemetriasExitosas = 0;
    this.telemetriasFallidas = 0;
    this.porProtocolo.clear();
    this.comandosEjecutados = 0;
    this.comandosExitosos = 0;
    this.comandosFallidos = 0;
    this.totalAlertas = 0;
    this.alertasPorNivel.clear();
    this.sumaLatencia5G = 0;
    this.muestrasLatencia5G = 0;
  }
}
