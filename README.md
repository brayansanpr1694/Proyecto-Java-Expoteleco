# Edge IoT Framework 5G

Backend académico para un parque industrial piloto en Bucaramanga. Registra dispositivos heterogéneos, normaliza sus lecturas, conserva un histórico, genera alertas y publica telemetría en vivo mediante WebSocket.

El repositorio se llama `Proyecto-Java-Expoteleco`. La implementación usa **TypeScript, Node.js y Express**. Los dispositivos, los protocolos industriales y la autenticación hacia los equipos se simulan. PostgreSQL y MongoDB son integraciones que se habilitan con servidores de base de datos.

## Ejecutar la demostración

Con Node.js 22 y npm como entorno de referencia:

```bash
npm install
npm test
npm run build
```

Crea un archivo `.env` en la raíz con esta línea para iniciar sin instalar bases de datos:

```dotenv
PERSISTENCE_MODE=memory
```

Ejecuta `npm start` para iniciar el servidor compilado o `npm run dev` para trabajar directamente con el código fuente. En otra terminal puedes usar `npm run client:stream` para ver la telemetría periódica. Abre [el endpoint de salud](http://localhost:3000/health) para comprobar el arranque y el registro de los cuatro dispositivos piloto.

## Documentación

| Documento | Contenido |
| --- | --- |
| [Guía técnica integral](docs/GUIA_TECNICA.md) | Historial, arquitectura, implementación por archivo, flujos, bases de datos, API, pruebas y demostración paso a paso. |
| [Diseño y diagramas UML](docs/DISENO_ARQUITECTURA_UML.md) | Modelado orientado a objetos y revisión del diseño. |
| [Arquitectura original](docs/architecture.md) | Descripción inicial de capas y patrones. |
| [Guía de sustentación](docs/GUIA_SUSTENTACION_LABORATORIO.md) | Secuencia para presentar el laboratorio. |
| [Colección Postman](docs/edge_iot_postman_collection.json) | Solicitudes de demostración. La guía técnica identifica el ajuste necesario para comprobar el 404. |
