import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';

export default {
  root: fileURLToPath(new URL('../../', import.meta.url)),
  configFile: false, envDir: false, publicDir: false,
  define: { 'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(''), 'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify('') },
  plugins: [react(), tailwind()],
  server: { host: '127.0.0.1', port: 5175, strictPort: true, allowedHosts: ['127.0.0.1', 'localhost'] },
};
