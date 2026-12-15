import fs from 'fs';
import path from 'path';
import mysql from 'mysql2/promise';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');

let pool = null;
let initialized = false;
const pendingWrites = new Map();
const writeQueue = new Set();

function resolveMysqlConfig() {
  const driver = String(process.env.STORAGE_DRIVER || '').trim().toLowerCase();
  if (driver === 'json' || driver === 'local') return null;

  if (process.env.DATABASE_URL) {
    return { uri: process.env.DATABASE_URL };
  }

  // 微信云托管 (CloudRun) 开启 MySQL 后默认注入 MYSQL_ADDRESS (host:port) 等变量
  const address = String(process.env.MYSQL_ADDRESS || '').trim();
  const rawHost = String(process.env.MYSQL_HOST || '').trim();
  if (!address && !rawHost && driver !== 'mysql') {
    return null;
  }

  let host = rawHost || '127.0.0.1';
  let port = Number(process.env.MYSQL_PORT) || 3306;
  if (address) {
    const [addrHost, addrPort] = address.split(':');
    if (addrHost) host = addrHost;
    if (addrPort && Number(addrPort)) port = Number(addrPort);
  }

  return {
    host,
    port,
    user: process.env.MYSQL_USERNAME || process.env.MYSQL_USER || 'root',
    password: process.env.MYSQL_PASSWORD || '',
    database: process.env.MYSQL_DATABASE || 'examcraft',
    waitForConnections: true,
    connectionLimit: 5,
    queueLimit: 0,
    charset: 'utf8mb4'
  };
}

export function isCloudMysqlEnabled() {
  return Boolean(pool);
}

/**
 * 将本地绝对路径映射为稳定的存储 Key（兼容 Docker 与云托管容器路径）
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

/**
 * 启动时初始化云托管 MySQL 连接池，并将历史数据水合到本地文件目录。
 * 未配置 MySQL 环境变量时自动退化为纯本地 JSON 模式（兼容现有 Docker 部署）。
 */
export async function initCloudStorage() {
  if (initialized) return isCloudMysqlEnabled();
  initialized = true;

  const cfg = resolveMysqlConfig();
  if (!cfg) {
    console.log('[Storage] Running in local JSON file mode (Docker / local compatible).');
    return false;
  }

  try {
    pool = cfg.uri ? mysql.createPool(cfg.uri) : mysql.createPool(cfg);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS ec_kv_store (
        key_name VARCHAR(191) NOT NULL PRIMARY KEY,
        payload LONGTEXT NOT NULL,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    const [rows] = await pool.query('SELECT key_name, payload FROM ec_kv_store');
    if (Array.isArray(rows) && rows.length > 0) {
      let hydratedCount = 0;
      for (const row of rows) {
        if (!row?.key_name || typeof row.payload !== 'string') continue;
        const targetPath = resolvePathFromKey(row.key_name);
        fs.mkdirSync(path.dirname(targetPath), { recursive: true });
        fs.writeFileSync(targetPath, row.payload, 'utf8');
        hydratedCount += 1;
      }
      console.log(`[Storage] CloudRun MySQL connected: hydrated ${hydratedCount} record(s) to local workspace.`);
    } else {
      console.log('[Storage] CloudRun MySQL connected (empty table, ready to persist new writes).');
    }
    return true;
  } catch (err) {
    console.error('[Storage] Failed to connect CloudRun MySQL, falling back to local JSON mode:', err.message);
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
        'INSERT INTO ec_kv_store (key_name, payload) VALUES (?, ?) ON DUPLICATE KEY UPDATE payload = VALUES(payload)',
        [keyName, payload]
      )
      .catch((err) => {
        console.warn(`[Storage] Failed to sync key "${keyName}" to MySQL:`, err.message);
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
        'INSERT INTO ec_kv_store (key_name, payload) VALUES (?, ?) ON DUPLICATE KEY UPDATE payload = VALUES(payload)',
        [keyName, entry.payload]
      )
      .catch((err) => {
        console.warn(`[Storage] Failed to flush key "${keyName}":`, err.message);
      });
    writeQueue.add(task);
  }
  await Promise.allSettled(Array.from(writeQueue));
}
