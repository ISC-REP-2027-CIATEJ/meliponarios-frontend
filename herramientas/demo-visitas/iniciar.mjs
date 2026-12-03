import { createServer } from 'vite';
import config from './config.mjs';

if (process.env.NODE_ENV === 'production') throw new Error('Esta demostración solo se ejecuta en desarrollo local.');
const server = await createServer(config);
await server.listen();
console.log('Demostración local de KaabMap: http://127.0.0.1:5174/herramientas/demo-visitas/index.html');
console.log('Los datos son simulados. Para detenerla pulsa Ctrl+C.');
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, async () => { await server.close(); process.exit(0); });
