import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    return {
      server: {
            host: '127.0.0.1',
    port: 5173,
    allowedHosts: ['maps.nielskrikke.com'],
      },
      plugins: [react()],
      build: {
        rollupOptions: {
          input: {
            app: path.resolve(__dirname, 'index.html'),
            builder: path.resolve(__dirname, 'builder.html'),
          },
        },
      },
      optimizeDeps: {
        include: []
      },
      define: {
        'process.env.API_KEY': JSON.stringify(env.GEMINI_API_KEY),
        'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY)
      },
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      }
    };
});
