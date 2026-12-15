#!/usr/bin/env node
/**
 * 把现有 data/ 目录下的 JSON 数据一次性导入 PostgreSQL（ec_kv_store）。
 *
 * 用法：
 *   DATABASE_URL=postgres://user:pass@host:5432/examcraft node scripts/import-json-to-pg.mjs
 *   node scripts/import-json-to-pg.mjs --dry-run     # 只列出将要导入的 key，不写库
 *
 * 说明：
 * - key 规则与 cloudrun-storage.js 的 toStorageKey 保持一致（data/ 下为 `data/<relative>`，根目录文件为文件名）；
 * - 幂等：重复执行会以本地文件内容覆盖同名 key（ON CONFLICT DO UPDATE）；
 * - data/auth-secret.key 也会一并导入，否则新库会重新生成密钥导致所有登录态失效。
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data');
const DRY_RUN = process.argv.includes('--dry-run');

const ROOT_FILES = [
  'examcraft-config.json',
  'examcraft-model-usage.json',
  'examcraft-model-usage-daily.json'
];

function resolveSsl(connectionString) {
  if (connectionString && /[?&]sslmode=/i.test(connectionString)) return undefined;
  const flag = String(process.env.PGSSL || process.env.DATABASE_SSL || '').trim().toLowerCase();
  if (!flag || ['0', 'false', 'off', 'no', 'disable'].includes(flag)) return undefined;
  return { rejectUnauthorized: false };
}

function resolveConfig() {
  const connectionString = String(process.env.DATABASE_URL || '').trim();
  if (connectionString) {
    return { connectionString, ssl: resolveSsl(connectionString) };
  }
  const host = String(process.env.PGHOST || process.env.POSTGRES_HOST || '').trim();
  if (!host) return null;
  return {
    host,
    port: Number(process.env.PGPORT || process.env.POSTGRES_PORT) || 5432,
    user: String(process.env.PGUSER || process.env.POSTGRES_USER || 'postgres'),
    password: String(process.env.PGPASSWORD || process.env.POSTGRES_PASSWORD || ''),
    database: String(process.env.PGDATABASE || process.env.POSTGRES_DB || 'examcraft'),
    ssl: resolveSsl(null)
  };
}

function collectFiles() {
  const items = [];

  if (fs.existsSync(DATA_DIR)) {
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
          continue;
        }
        if (entry.name.endsWith('.tmp')) continue;
        const rel = path.relative(DATA_DIR, full).replace(/\\/g, '/');
        items.push({ key: `data/${rel}`, filePath: full });
      }
    };
    walk(DATA_DIR);
  }

  for (const name of ROOT_FILES) {
    const full = path.join(ROOT, name);
    if (fs.existsSync(full)) {
      items.push({ key: name, filePath: full });
    }
  }

  return items.sort((a, b) => a.key.localeCompare(b.key));
}

async function main() {
  const items = collectFiles();
  if (items.length === 0) {
    console.error(`[import] 没有找到可导入的文件（DATA_DIR=${DATA_DIR}）`);
    process.exit(1);
  }

  console.log(`[import] 待导入 ${items.length} 个文件：`);
  items.forEach((item) => console.log(`  - ${item.key}`));

  if (DRY_RUN) {
    console.log('[import] --dry-run 模式，未连接数据库。');
    return;
  }

  const cfg = resolveConfig();
  if (!cfg) {
    console.error('[import] 未找到 PostgreSQL 连接配置：请设置 DATABASE_URL 或 PGHOST/PGUSER/PGPASSWORD/PGDATABASE');
    process.exit(1);
  }

  const pool = new pg.Pool({
    max: 3,
    connectionTimeoutMillis: 8000,
    ...cfg
  });

  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS ec_kv_store (
        key_name TEXT NOT NULL PRIMARY KEY,
        payload TEXT NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    let imported = 0;
    for (const item of items) {
      const payload = fs.readFileSync(item.filePath, 'utf8');
      await pool.query(
        `INSERT INTO ec_kv_store (key_name, payload, updated_at)
         VALUES ($1, $2, NOW())
         ON CONFLICT (key_name) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()`,
        [item.key, payload]
      );
      imported += 1;
      console.log(`[import] ✓ ${item.key} (${payload.length} chars)`);
    }
    console.log(`[import] 完成，共导入 ${imported} 条记录。`);
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('[import] 导入失败:', err.message);
  process.exit(1);
});
