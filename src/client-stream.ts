import { WebSocket } from 'ws';

/**
 * Cliente de Laboratorio para Visualización en Tiempo Real del Canal WebSocket (/stream).
 * Permite comprobar la recepción de telemetría normalizada desde el centro de operaciones 5G.
 */
const WS_URL = process.env.WS_URL || 'ws://localhost:3000/stream';
console.log(`[Cliente WebSocket] Conectando a ${WS_URL}...`);

const ws = new WebSocket(WS_URL);

ws.on('open', () => {
  console.log(' Conectado exitosamente al stream de telemetría normalizada 5G/IoT.');
  console.log('Esperando transmisiones periódicas de los observadores...\n');
});

ws.on('message', (data: Buffer | string) => {
  try {
    const parsed = JSON.parse(data.toString());
    if (parsed.evento === 'CONEXION_ESTABLECIDA') {
      console.log(`[Handshake] ${parsed.mensaje}`);
      return;
    }

    if (parsed.evento === 'TELEMETRIA_NORMALIZADA') {
      const t = parsed.datos;
      console.log('---------------------------------------------------------------');
      console.log(`📡 [${t.tipoDispositivo}] Dispositivo: ${t.dispositivoId}`);
      console.log(`   Fabricante: ${t.fabricante} | Protocolo: ${t.protocolo}`);
      console.log(`   Timestamp: ${new Date(t.timestamp).toLocaleTimeString()}`);
      console.log('   Métricas Normalizadas:', JSON.stringify(t.metricas, null, 2));
      if (t.metadata5G) {
        console.log('   Metadata Red 5G:', t.metadata5G);
      }
    }
  } catch (err) {
    console.log('[Mensaje Crudo]:', data.toString());
  }
});

ws.on('close', () => {
  console.log('\n[Cliente WebSocket] Desconectado del servidor.');
});

ws.on('error', (err) => {
  console.error('[Error de Conexión WebSocket]:', err.message);
});
