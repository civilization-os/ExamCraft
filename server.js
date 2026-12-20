import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { initCloudStorage, flushCloudStorage } from './cloudrun-storage.js';
import { createOpenMaicEmbedProxy, attachOpenMaicUpgradeProxy } from './openmaic-embed-proxy.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Node 22 原生加载 .env.local（不覆盖已存在的系统/容器环境变量）
try {
  if (typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(path.join(__dirname, '.env.local'));
  }
} catch {}

async function bootstrap() {
  // 先初始化持久层（未配置 PostgreSQL 时自动保留 Docker/本地 JSON 文件模式）
  await initCloudStorage();

  // 动态加载 apiRouter，确保初始化时能读到从云端水合的最新配置与用户数据
  const { apiRouter } = await import('./api-router.js');

  const app = express();
  const PORT = process.env.PORT || 3000;
  const HOST = process.env.HOST || '0.0.0.0';

  // 同源反向代理 OpenMAIC 课堂播放白名单路径（必须在 express.json() 之前挂载以保留原始请求体流）
  app.use(createOpenMaicEmbedProxy());

  // 客户端本地存储整包同步（/api/user/blobs）与多页手写答卷识图可能携带较大 JSON，放宽请求体上限
  app.use(express.json({ limit: '25mb' }));
  app.use(express.urlencoded({ limit: '25mb', extended: true }));

  // Mount model_core API router
  app.use('/api', apiRouter);

  // Serve static frontend in production with immutable caching on Vite-hashed assets
  const distPath = path.join(__dirname, 'dist');
  app.use('/assets', express.static(path.join(distPath, 'assets'), {
    maxAge: '365d',
    immutable: true,
    index: false
  }));
  // 缺失的构建资源必须返回 404 no-store，禁止落入 SPA fallback 返回 index.html（200 text/html）
  app.use('/assets', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(404).type('text/plain').send('Asset not found');
  });
  app.use(express.static(distPath, {
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('index.html')) {
        res.setHeader('Cache-Control', 'no-cache');
      }
    }
  }));

  app.get('*', (req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(distPath, 'index.html'));
  });

  const server = app.listen(PORT, HOST, () => {
    console.log(`[ExamCraft AI Workbench] Node server is listening on http://${HOST}:${PORT}`);
  });
  attachOpenMaicUpgradeProxy(server);

  const gracefulShutdown = async (signal) => {
    console.log(`[ExamCraft] Received ${signal}, flushing pending storage writes...`);
    await flushCloudStorage();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  };

  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
}

bootstrap().catch((err) => {
  console.error('[ExamCraft] Fatal startup error:', err);
  process.exit(1);
});
