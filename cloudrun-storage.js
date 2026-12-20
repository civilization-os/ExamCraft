import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

/**
 * PostgreSQL 持久化适配层。
 *
 * 说明：文件名沿用 cloudrun-storage.js 以兼容既有 Dockerfile / 部署脚本，
 * 但底层已从 MySQL(KV) 切换为 PostgreSQL。
 *
 * 设计：
 * - 本地 JSON 文件仍是运行时读写缓存（同步、简单、零延迟）；
 * - PostgreSQL 是权威持久化：启动时把 ec_kv_store 全量水合回本地文件，
 *   每次写文件后通过 syncFileToCloud 异步双写回库；
 * - 未配置任何 PostgreSQL 连接信息时，自动退化为纯本地 JSON 模式（开发 / 单机免数据库）。
 */

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');

let pool = null;
let initialized = false;
const pendingWrites = new Map();
const writeQueue = new Set();

function resolveSsl(connectionString) {
  // 连接串自带 sslmode 时交给 pg 驱动解析
  if (connectionString && /[?&]sslmode=/i.test(connectionString)) return undefined;
  const flag = String(process.env.PGSSL || process.env.DATABASE_SSL || '').trim().toLowerCase();
  if (!flag || ['0', 'false', 'off', 'no', 'disable'].includes(flag)) return undefined;
  // 云数据库自签证书常见做法：加密传输但不校验证书链
  return { rejectUnauthorized: false };
}

function resolvePostgresConfig() {
  const driver = String(process.env.STORAGE_DRIVER || '').trim().toLowerCase();
  if (driver === 'json' || driver === 'local') return null;

  const connectionString = String(process.env.DATABASE_URL || '').trim();
  if (connectionString) {
    return { connectionString, ssl: resolveSsl(connectionString) };
  }

  const host = String(process.env.PGHOST || process.env.POSTGRES_HOST || '').trim();
  const forced = driver === 'postgres' || driver === 'postgresql' || driver === 'pg';
  if (!host && !forced) return null;

  const config = {
    host: host || '127.0.0.1',
    port: Number(process.env.PGPORT || process.env.POSTGRES_PORT) || 5432,
    user: String(process.env.PGUSER || process.env.POSTGRES_USER || 'postgres'),
    password: String(process.env.PGPASSWORD || process.env.POSTGRES_PASSWORD || ''),
    database: String(process.env.PGDATABASE || process.env.POSTGRES_DB || 'examcraft'),
    ssl: resolveSsl(null)
  };
  return config;
}

export function isPostgresEnabled() {
  return Boolean(pool);
}

/** 兼容旧命名 */
export const isCloudMysqlEnabled = isPostgresEnabled;

/**
 * 将本地绝对路径映射为稳定的存储 Key（兼容 Docker 与容器化部署路径）
 */
export function toStorageKey(filePath) {
  const resolved = path.resolve(filePath);
  const resolvedDataDir = path.resolve(DATA_DIR);
  if (resolved.startsWith(resolvedDataDir + path.sep) || resolved === resolvedDataDir) {
    const rel = path.relative(resolvedDataDir, resolved).replace(/\\/g, '/');
    return `data/${rel}`;
  }
  const relRoot = path.relative(__dirname, resolved).replace(/\\/g, '/');
  return relRoot.startsWith('..') ? path.basename(resolved) : relRoot;
}

function resolvePathFromKey(keyName) {
  const normalized = String(keyName || '').replace(/^\/+/, '');
  if (normalized.startsWith('data/')) {
    return path.join(DATA_DIR, normalized.slice(5));
  }
  return path.join(__dirname, normalized);
}

function isRetryablePgConnectError(err) {
  const code = String(err?.code || err?.cause?.code || '').toUpperCase();
  const msg = String(err?.message || '').toLowerCase();
  // 密码错误/库不存在等确定性配置错误直接终止，不无谓重试
  if (code === '28P01' || code === '28000' || code === '3D000' || code === '3F000') {
    return false;
  }
  return (
    code === 'ENOTFOUND' ||
    code === 'EAI_AGAIN' ||
    code === 'ECONNREFUSED' ||
    code === 'ECONNRESET' ||
    code === 'ETIMEDOUT' ||
    code === '57P03' || // PostgreSQL: the database system is starting up
    msg.includes('connection terminated') ||
    msg.includes('timeout expired')
  );
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** 启动时初始化连接池，并把历史数据水合到本地文件目录 */
export async function initCloudStorage() {
  if (initialized) return isPostgresEnabled();
  initialized = true;

  const cfg = resolvePostgresConfig();
  if (!cfg) {
    console.log('[Storage] Running in local JSON file mode (no PostgreSQL configured).');
    return false;
  }

  const maxAttempts = Math.max(1, Math.min(12, Number(process.env.PG_CONNECT_RETRIES) || 6));

  try {
    // 延迟加载驱动：未配置数据库时不强依赖 pg 包
    const pgModule = await import('pg');
    const Pool = pgModule.default?.Pool || pgModule.Pool;
    pool = new Pool({
      max: 5,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 8000,
      ...cfg
    });

    // 针对 Podman/Docker 重建容器后的 DNS 竞态与 PG 启动瞬态做退避重试（首连成功零延迟）
    let lastErr = null;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        await pool.query(`
          CREATE TABLE IF NOT EXISTS ec_kv_store (
            key_name TEXT NOT NULL PRIMARY KEY,
            payload TEXT NOT NULL,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          );
        `);
        lastErr = null;
        if (attempt > 1) {
          console.log(`[Storage] PostgreSQL connected on attempt ${attempt}/${maxAttempts}.`);
        }
        break;
      } catch (err) {
        lastErr = err;
        if (attempt >= maxAttempts || !isRetryablePgConnectError(err)) {
          throw err;
        }
        const delayMs = Math.min(5000, attempt * 1000);
        console.warn(
          `[Storage] PostgreSQL not ready (attempt ${attempt}/${maxAttempts}: ${err?.code || err?.message}), retrying in ${delayMs}ms...`
        );
        await sleep(delayMs);
      }
    }
    if (lastErr) throw lastErr;

    const { rows } = await pool.query('SELECT key_name, payload FROM ec_kv_store');
    if (Array.isArray(rows) && rows.length > 0) {
      let hydratedCount = 0;
      for (const row of rows) {
        if (!row?.key_name || typeof row.payload !== 'string') continue;
        const targetPath = resolvePathFromKey(row.key_name);
        fs.mkdirSync(path.dirname(targetPath), { recursive: true });
        fs.writeFileSync(targetPath, row.payload, 'utf8');
        hydratedCount += 1;
      }
      console.log(`[Storage] PostgreSQL connected: hydrated ${hydratedCount} record(s) to local workspace.`);
    } else {
      console.log('[Storage] PostgreSQL connected (empty table, ready to persist new writes).');
    }
    return true;
  } catch (err) {
    console.error('[Storage] Failed to connect PostgreSQL, falling back to local JSON mode:', err.message);
    if (pool) {
      await pool.end().catch(() => {});
    }
    pool = null;
    return false;
  }
}

/**
 * 异步双写：在同步写入本地 JSON 后调用，防抖合并同一 Key 的高频写入
 */
export function syncFileToCloud(filePath, rawContent) {
  if (!pool) return;
  const keyName = toStorageKey(filePath);
  const payload = typeof rawContent === 'string' ? rawContent : JSON.stringify(rawContent, null, 2);

  if (pendingWrites.has(keyName)) {
    clearTimeout(pendingWrites.get(keyName).timer);
  }

  const timer = setTimeout(() => {
    pendingWrites.delete(keyName);
    const task = pool
      .query(
        `INSERT INTO ec_kv_store (key_name, payload, updated_at)
         VALUES ($1, $2, NOW())
         ON CONFLICT (key_name) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()`,
        [keyName, payload]
      )
      .catch((err) => {
        console.warn(`[Storage] Failed to sync key "${keyName}" to PostgreSQL:`, err.message);
      })
      .finally(() => {
        writeQueue.delete(task);
      });
    writeQueue.add(task);
  }, 60);

  pendingWrites.set(keyName, { timer, payload });
}

export async function flushCloudStorage() {
  if (!pool) return;
  const entries = Array.from(pendingWrites.entries());
  pendingWrites.clear();
  for (const [keyName, entry] of entries) {
    clearTimeout(entry.timer);
    const task = pool
      .query(
        `INSERT INTO ec_kv_store (key_name, payload, updated_at)
         VALUES ($1, $2, NOW())
         ON CONFLICT (key_name) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()`,
        [keyName, entry.payload]
      )
      .catch((err) => {
        console.warn(`[Storage] Failed to flush key "${keyName}":`, err.message);
      });
    writeQueue.add(task);
  }
  await Promise.allSettled(Array.from(writeQueue));
}

/** 关闭连接池（脚本 / 优雅退出用） */
export async function closeCloudStorage() {
  if (!pool) return;
  await flushCloudStorage();
  try {
    await pool.end();
  } catch {}
  pool = null;
}
