import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const isProd = mode === 'production';
  const apiProxy = {
    '/api': {
      target: env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:3000',
      changeOrigin: false, // keep Origin same-origin so httpOnly refresh cookies & Origin checks work
      configure(proxy) {
        // Avoid noisy AggregateError stack traces when the backend is briefly restarting in watch mode.
        proxy.on('error', (_err, _req, res) => {
          if (res && !res.headersSent && typeof res.writeHead === 'function') {
            res.writeHead(503, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ statusCode: 503, message: 'Backend is restarting. Please retry shortly.' }));
          }
        });
      },
    },
  };

  return {
    plugins: [react()],
    server: {
      // Dev: the app calls /api/v1/... on its own origin and Vite forwards it to the NestJS backend.
      proxy: apiProxy,
    },
    preview: {
      // Production preview (`npm run build && npm run preview`) proxies /api to the backend too.
      proxy: apiProxy,
    },
    esbuild: isProd
      ? {
          // Strip debug logs and debugger statements from production bundles.
          drop: ['console', 'debugger'],
          legalComments: 'none',
        }
      : undefined,
    build: {
      // Never ship source maps in production so original JSX/module source is not exposed.
      sourcemap: false,
      minify: 'esbuild',
      cssMinify: true,
      rollupOptions: {
        output: {
          // Opaque hashed asset filenames hide internal module/feature names in Network tab.
          entryFileNames: 'assets/[hash].js',
          chunkFileNames: 'assets/[hash].js',
          assetFileNames: 'assets/[hash][extname]',
        },
      },
    },
  };
});
