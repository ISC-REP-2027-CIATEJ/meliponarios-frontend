import { createServer } from 'vite';
import config from './config.mjs';

if (process.env.NODE_ENV === 'production') throw new Error('La demostración solo puede iniciarse en desarrollo local.');
const server = await createServer(config);
await server.listen();
console.log('Demostración local: http://127.0.0.1:5175/herramientas/demo-especies-cercanos/index.html');
console.log('Datos y ubicación simulados, sin conexión a Supabase. Para detenerla pulsa Ctrl+C.');
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, async () => { await server.close(); process.exit(0); });
