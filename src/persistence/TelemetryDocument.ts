import { Document, Schema, model } from 'mongoose';

export interface ITelemetriaDoc extends Document {
  telemetriaId: string;
  dispositivoId: string;
  tipoDispositivo: string;
  fabricante: string;
  protocolo: string;
  timestamp: Date;
  metricas: Record<string, unknown>;
  estadoDispositivo: string;
  metadata5G?: {
    rsrp?: number;
    sinr?: number;
    latenciaMs?: number;
  };
  payloadOriginal?: Record<string, unknown>;
  creadoEn: Date;
}

const TelemetriaSchema = new Schema<ITelemetriaDoc>(
  {
    telemetriaId: { type: String, required: true },
    dispositivoId: { type: String, required: true, index: true },
    tipoDispositivo: { type: String, required: true },
    fabricante: { type: String, required: true },
    protocolo: { type: String, required: true },
    timestamp: { type: Date, required: true, index: true },
    metricas: { type: Schema.Types.Mixed, required: true },
    estadoDispositivo: { type: String, default: 'ONLINE' },
    metadata5G: {
      rsrp: Number,
      sinr: Number,
      latenciaMs: Number
    },
    payloadOriginal: { type: Schema.Types.Mixed }
  },
  {
    timestamps: { createdAt: 'creadoEn', updatedAt: false },
    collection: 'telemetria_edge'
  }
);

// Índice compuesto para consultas de series de tiempo de alta frecuencia por dispositivo
TelemetriaSchema.index({ dispositivoId: 1, timestamp: -1 });

export const TelemetriaModel = model<ITelemetriaDoc>('TelemetriaDoc', TelemetriaSchema);
