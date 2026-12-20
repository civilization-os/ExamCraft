import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import express from 'express';
import path from 'path';
import { initCloudStorage } from './cloudrun-storage.js';
import { apiRouter } from './api-router.js';
import { createOpenMaicEmbedProxy, attachOpenMaicUpgradeProxy } from './openmaic-embed-proxy.js';

try {
  if (typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(path.resolve('.env.local'));
  }
} catch {}

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'model-core-api-middleware',
      async configureServer(server) {
        await initCloudStorage();
        const app = express();
        app.use(createOpenMaicEmbedProxy());
        app.use(express.json({ limit: '25mb' }));
        app.use(express.urlencoded({ limit: '25mb', extended: true }));
        app.use('/api', apiRouter);
        server.middlewares.use(app);
        attachOpenMaicUpgradeProxy(server.httpServer);
      }
    }
  ],
  server: {
    port: 3000,
    open: false,
    host: '127.0.0.1'
  }
});
