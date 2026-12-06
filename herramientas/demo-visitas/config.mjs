import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';

const root = fileURLToPath(new URL('../../', import.meta.url));
export default {
  root, configFile: false, envDir: false, publicDir: false,
  define: { 'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(''), 'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify('') },
  plugins: [react(), tailwind(), {
    name: 'imagenes-exclusivas-del-ejemplo-local',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/storage/v1/object/sign/kaabmap-evidencias-visitas/')) return next();
        if (!/^\/storage\/v1\/object\/sign\/kaabmap-evidencias-visitas\/visitas\/[a-f0-9-]{36}\/[a-f0-9-]{36}\.png\?token=EJEMPLO-LOCAL-SIN-VALIDEZ$/.test(req.url)) { res.statusCode = 404; res.end(); return; }
        res.setHeader('Content-Type', 'image/png'); res.setHeader('Cache-Control', 'no-store');
        res.end(await readFile(new URL('./imagen-local.png', import.meta.url)));
      });
    },
  }],
  server: { host: '127.0.0.1', port: 5174, strictPort: true, allowedHosts: ['127.0.0.1', 'localhost'] },
};
