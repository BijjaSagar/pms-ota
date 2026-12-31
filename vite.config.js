import { createLogger, defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

const TRANSIENT_PROXY_CODES = new Set(['ECONNRESET', 'ECONNREFUSED', 'EPIPE', 'ECONNABORTED']);

function createFilteredLogger() {
  const base = createLogger();
  return {
    ...base,
    error(msg, options) {
      const code = options?.error?.code;
      const isTransientProxyReset =
        typeof msg === 'string' &&
        msg.includes('http proxy error:') &&
        (TRANSIENT_PROXY_CODES.has(code) ||
          /ECONNRESET|ECONNREFUSED|EPIPE|ECONNABORTED/.test(msg));
      if (isTransientProxyReset) return;
      base.error(msg, options);
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const isProd = mode === 'production';
  const apiProxy = {
    '/api': {
      target: env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:3000',
      changeOrigin: false, // keep Origin same-origin so httpOnly refresh cookies & Origin checks work
      timeout: 0, // allow long-lived SSE streams (/partner/live, /super-admin/live) without proxy timeout
      proxyTimeout: 0,
      configure(proxy) {
        proxy.on('proxyReq', (proxyReq, req, res) => {
          const isSse =
            typeof req.url === 'string' &&
            (req.url.includes('/live') || String(req.headers.accept ?? '').includes('text/event-stream'));
          if (isSse) {
            req.socket?.setTimeout(0);
            proxyReq.socket?.setTimeout(0);
            // End the backend stream when the BROWSER goes away. Not on req 'close': in current Node that
            // fires as soon as the (empty GET) request has been read, which cancelled every live feed at once
            // and answered 503.
            res?.on('close', () => {
              if (!proxyReq.destroyed) proxyReq.destroy();
            });
          }
        });
        // Cleanly close SSE streams or return 503 JSON when the backend briefly restarts in watch mode.
        proxy.on('error', (_err, _req, res) => {
          if (!res || res.writableEnded) return;
          if (!res.headersSent && typeof res.writeHead === 'function') {
            res.writeHead(503, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ statusCode: 503, message: 'Backend is restarting. Please retry shortly.' }));
          } else if (typeof res.end === 'function') {
            res.end();
          }
        });
      },
    },
  };

  return {
    customLogger: createFilteredLogger(),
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
