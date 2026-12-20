import http from 'http';
import https from 'https';
import net from 'net';
import tls from 'tls';

const STATIC_PREFIXES = [
  '/classroom/',
  '/_next/',
  '/avatars/',
  '/code-editor/',
  '/logos/',
  '/vendor/'
];

const EXACT_STATIC_PATHS = new Set([
  '/logo-horizontal.png',
  '/openmaic-mark.png',
  '/openmaic-share-logo.png'
]);

const READ_API_PREFIXES = [
  '/api/access-code/status',
  '/api/model-config',
  '/api/generation-runs',
  '/api/stages',
  '/api/stage-meta',
  '/api/persistence',
  '/api/classroom-media',
  '/api/proxy-media',
  '/api/agents',
  '/api/agent',
  '/api/identity',
  '/api/azure-voices',
  '/api/usage',
  '/api/health'
];

const WRITE_API_PREFIXES = [
  '/api/quiz-grade',
  '/api/chat',
  '/api/generate/tts',
  '/api/pbl',
  '/api/identity',
  '/api/persistence'
];

const HOP_BY_HOP_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailers',
  'transfer-encoding',
  'upgrade'
]);

function matchesPrefix(pathname, prefixes) {
  return prefixes.some((prefix) => pathname === prefix || pathname.startsWith(prefix.endsWith('/') ? prefix : `${prefix}/`));
}

function isAllowedEmbedPath(method, pathname) {
  if (EXACT_STATIC_PATHS.has(pathname)) return method === 'GET' || method === 'HEAD';
  if (STATIC_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return method === 'GET' || method === 'HEAD';
  }
  if (method === 'GET' || method === 'HEAD') {
    return matchesPrefix(pathname, READ_API_PREFIXES);
  }
  if (method === 'POST' || method === 'PUT' || method === 'PATCH') {
    return matchesPrefix(pathname, WRITE_API_PREFIXES);
  }
  return false;
}

function isSameOriginProxyEnabled() {
  const flag = String(process.env.OPENMAIC_SAME_ORIGIN_PROXY ?? 'true').trim().toLowerCase();
  return flag !== 'false' && flag !== '0' && flag !== 'off';
}

function getUpstreamBaseUrl() {
  return String(process.env.OPENMAIC_BASE_URL || 'http://127.0.0.1:3001').trim().replace(/\/+$/, '');
}

/**
 * 零依赖同源白名单反向代理中间件：
 * - 仅放行核心互动课堂播放所需页面、静态资源与互动 API；
 * - 彻底隔离 OpenMAIC 首页（/）、工作台（/workbench）与生成/管理接口（/api/generate-classroom 等）；
 * - 拦截浏览器顶层地址栏直开 /classroom/:id，引导从 ExamCraft 课程页进入。
 */
export function createOpenMaicEmbedProxy() {
  return (req, res, next) => {
    if (!isSameOriginProxyEnabled()) return next();

    const rawUrl = req.originalUrl || req.url || '/';
    const qIdx = rawUrl.indexOf('?');
    const pathname = qIdx >= 0 ? rawUrl.slice(0, qIdx) : rawUrl;
    const method = String(req.method || 'GET').toUpperCase();

    if (!isAllowedEmbedPath(method, pathname)) return next();

    // 拦截跨站直接盗刷互动与 TTS 写接口，以及跨站探测全站用量
    if (
      (method === 'POST' || method === 'PUT' || method === 'PATCH' || pathname === '/api/usage') &&
      String(req.headers['sec-fetch-site'] || '').toLowerCase() === 'cross-site'
    ) {
      res.statusCode = 403;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: 'Cross-site request blocked' }));
      return;
    }

    // 防止用户把 /classroom/:id 单独粘贴到顶层标签页直接打开
    if (
      pathname.startsWith('/classroom/') &&
      (method === 'GET' || method === 'HEAD') &&
      String(req.headers['sec-fetch-dest'] || '').toLowerCase() === 'document'
    ) {
      res.statusCode = 403;
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end(
        '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
          '<title>请从 ExamCraft 进入互动课堂</title>' +
          '<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#f6f2ea;color:#1e293b;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}' +
          '.card{max-width:420px;margin:24px;padding:28px 32px;border-radius:16px;background:#fffdf8;border:1px solid rgba(120,53,15,.14);box-shadow:0 8px 30px rgba(15,23,42,.06);text-align:center}' +
          'h1{margin:0 0 10px;font-size:18px}p{margin:0 0 18px;font-size:13.5px;line-height:1.7;color:#475569}' +
          'a{display:inline-block;padding:9px 18px;border-radius:10px;background:#1e3a8a;color:#fff;text-decoration:none;font-size:13px;font-weight:600}</style></head>' +
          '<body><div class="card"><h1>此互动课堂仅限工作台内观看</h1><p>OpenMAIC 课堂已与 ExamCraft 课程与笔记深度集成，不支持单独打开页面。请返回对应小节继续学习。</p><a href="/#/courses">返回 ExamCraft 自习室</a></div></body></html>'
      );
      return;
    }

    let upstreamUrl;
    try {
      upstreamUrl = new URL(rawUrl, getUpstreamBaseUrl());
    } catch {
      res.statusCode = 502;
      res.end('Invalid OPENMAIC_BASE_URL');
      return;
    }

    const client = upstreamUrl.protocol === 'https:' ? https : http;
    const forwardHeaders = {};
    for (const [k, v] of Object.entries(req.headers)) {
      const lower = k.toLowerCase();
      if (HOP_BY_HOP_HEADERS.has(lower) || lower === 'host') continue;
      if (v !== undefined) forwardHeaders[k] = v;
    }
    forwardHeaders.host = upstreamUrl.host;
    forwardHeaders['x-forwarded-host'] = req.headers.host || '';
    forwardHeaders['x-forwarded-proto'] = req.headers['x-forwarded-proto'] || (req.socket?.encrypted ? 'https' : 'http');

    const proxyReq = client.request(
      {
        protocol: upstreamUrl.protocol,
        hostname: upstreamUrl.hostname,
        port: upstreamUrl.port || (upstreamUrl.protocol === 'https:' ? 443 : 80),
        path: `${upstreamUrl.pathname}${upstreamUrl.search}`,
        method,
        headers: forwardHeaders,
        timeout: 60000
      },
      (proxyRes) => {
        res.statusCode = proxyRes.statusCode || 502;
        for (const [k, v] of Object.entries(proxyRes.headers)) {
          const lower = k.toLowerCase();
          if (HOP_BY_HOP_HEADERS.has(lower) || lower === 'x-frame-options') continue;
          if (lower === 'content-security-policy' && typeof v === 'string') {
            // 同源代理下放宽为 'self'，彻底消除跨端口 CSP 拦截
            res.setHeader(k, v.replace(/frame-ancestors[^;]*/i, "frame-ancestors 'self'"));
            continue;
          }
          if (v !== undefined) res.setHeader(k, v);
        }
        proxyRes.on('error', () => {
          if (!res.headersSent) {
            res.statusCode = 502;
          }
          res.end();
        });
        proxyRes.pipe(res);
      }
    );

    req.on('error', () => proxyReq.destroy());
    res.on('error', () => proxyReq.destroy());
    res.on('close', () => {
      if (!res.writableEnded) proxyReq.destroy();
    });

    proxyReq.on('timeout', () => {
      proxyReq.destroy(new Error('Upstream timeout'));
    });

    proxyReq.on('error', () => {
      if (res.headersSent) {
        res.end();
        return;
      }
      res.statusCode = 502;
      if (pathname.startsWith('/api/')) {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ success: false, error: `无法连接 OpenMAIC 服务（${getUpstreamBaseUrl()}）` }));
      } else {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(
          '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>body{margin:0;height:100vh;display:flex;align-items:center;justify-content:center;background:#0f172a;color:#e2e8f0;font-family:sans-serif;text-align:center;padding:24px}</style></head>' +
            `<body><div><h3>互动课堂服务暂未就绪</h3><p style="font-size:13px;color:#94a3b8">无法连接 OpenMAIC 内网地址：${getUpstreamBaseUrl()}</p></div></body></html>`
        );
      }
    });

    if (method === 'GET' || method === 'HEAD') {
      proxyReq.end();
    } else {
      req.pipe(proxyReq);
    }
  };
}

/**
 * 代理 OpenMAIC 的 /_next/* WebSocket 升级请求（如本地 Next.js 16 Turbopack /_next/hmr），
 * 避免开发模式下客户端等待 HMR 建连导致课堂卡在「正在加载课堂...」，同时不影响 Vite 自身 WS。
 */
export function attachOpenMaicUpgradeProxy(httpServer) {
  if (!httpServer || typeof httpServer.on !== 'function') return;
  httpServer.on('upgrade', (req, socket, head) => {
    if (!isSameOriginProxyEnabled()) return;
    const rawUrl = req.url || '/';
    if (!rawUrl.startsWith('/_next/')) return;

    let upstreamUrl;
    try {
      upstreamUrl = new URL(rawUrl, getUpstreamBaseUrl());
    } catch {
      socket.destroy();
      return;
    }

    const isSecure = upstreamUrl.protocol === 'https:';
    const port = Number(upstreamUrl.port) || (isSecure ? 443 : 80);
    const upstream = isSecure
      ? tls.connect({ host: upstreamUrl.hostname, port, servername: upstreamUrl.hostname })
      : net.connect(port, upstreamUrl.hostname);

    const onConnect = () => {
      const headerLines = Object.entries(req.headers)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => {
          const val = k.toLowerCase() === 'host' ? upstreamUrl.host : (Array.isArray(v) ? v.join(', ') : v);
          return `${k}: ${val}`;
        });
      upstream.write(`${req.method || 'GET'} ${upstreamUrl.pathname}${upstreamUrl.search} HTTP/${req.httpVersion}\r\n${headerLines.join('\r\n')}\r\n\r\n`);
      if (head?.length) upstream.write(head);
      upstream.pipe(socket);
      socket.pipe(upstream);
    };

    upstream.once(isSecure ? 'secureConnect' : 'connect', onConnect);
    upstream.on('error', () => socket.destroy());
    socket.on('error', () => upstream.destroy());
  });
}
