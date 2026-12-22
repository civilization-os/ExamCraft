import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { readFileSync, existsSync } from 'node:fs';
import { parseEnv } from 'node:util';
import pg from 'pg';

const root = fileURLToPath(new URL('../', import.meta.url));
const children = new Set();
const env = { ...process.env, WSL_UTF8: '1' };
let failure;

function launch(program, args, cwd = root) {
  const child = spawn(program, args, { cwd, env, windowsHide: true, stdio: 'inherit' });
  children.add(child);
  child.once('error', err => { failure = err; });
  child.once('exit', code => {
    children.delete(child);
    failure ??= new Error(program + ' 提前退出，退出码 ' + code);
  });
}

async function waitFor(name, check, seconds) {
  const end = Date.now() + seconds * 1000;
  let reason;
  do {
    if (failure) throw failure;
    try {
      await check();
      return;
    } catch (err) {
      reason = err.cause?.code || err.code || err.message;
      if (reason === 'EACCES') break;
      await delay(1000);
    }
  } while (Date.now() < end);
  throw new Error(name + ' 未就绪：' + reason);
}

async function checkDatabase() {
  for (const [label, dir] of [['ExamCraft', root], ['OpenMAIC', resolve(root, 'services/openmaic')]]) {
    const envPath = resolve(dir, '.env.local');
    const config = existsSync(envPath) ? parseEnv(readFileSync(envPath, 'utf8')) : {};
    const connectionString = process.env.DATABASE_URL || config.DATABASE_URL;
    if (!connectionString) {
      if (label === 'ExamCraft') {
        console.log('ExamCraft 未配置根目录 .env.local，本地将使用 JSON 模式。');
        continue;
      }
      throw new Error(`${label} 未配置 DATABASE_URL`);
    }
    const db = new pg.Client({ connectionString, connectionTimeoutMillis: 2000, query_timeout: 3000 });
    try {
      await db.connect();
      await db.query('SELECT 1');
    } finally {
      await db.end();
    }
  }
}

async function probe(url, valid) {
  const res = await fetch(url, { signal: AbortSignal.timeout(12000), redirect: 'manual' });
  if (!res.ok || !valid(await res.json())) throw new Error(url + ' 响应异常 HTTP ' + res.status);
}

async function ensureService(name, url, valid, command, cwd) {
  const check = () => probe(url, valid);
  try {
    await check();
    console.log(name + ' 已运行，复用现有服务。');
  } catch (err) {
    if (err.cause?.code === 'ECONNREFUSED') {
      launch('cmd.exe', ['/d', '/c', command], cwd);
    } else if (err.cause?.code === 'EACCES' || err instanceof SyntaxError) {
      throw err;
    }
    await waitFor(name, check, 100);
  }
}

async function start() {
  console.log('[1/3] 检查 WSL Ubuntu PostgreSQL 和两个应用的数据库连接');
  const wsl = ['-d', 'Ubuntu', '-u', 'root', '--'];
  const status = spawnSync('wsl.exe', [...wsl, 'service', 'postgresql', 'start'],
    { env, stdio: 'inherit', windowsHide: true, timeout: 60000 });
  if (status.error || status.status !== 0) throw status.error || new Error('WSL 无法启动 PostgreSQL，请检查上方报错。');
  launch('wsl.exe', [...wsl, 'sleep', 'infinity']);
  await waitFor('PostgreSQL', checkDatabase, 25);
  console.log('[2/3] 检查 OpenMAIC 课堂列表');
  await ensureService('OpenMAIC', 'http://127.0.0.1:3001/api/stages', data => Array.isArray(data.stages),
    'pnpm.cmd run dev -p 3001 -H 127.0.0.1', resolve(root, 'services/openmaic'));
  console.log('[3/3] 检查 ExamCraft 和课堂代理');
  await ensureService('ExamCraft', 'http://127.0.0.1:3000/api/auth/status', data => data.success === true,
    'npm.cmd run dev -- --strictPort', root);
  await waitFor('课堂代理', () => probe('http://127.0.0.1:3000/api/openmaic/stages',
    data => data.success && Array.isArray(data.stages)), 30);
  console.log('服务就绪：http://127.0.0.1:3000/#/courses  请保持此窗口开启。');
}

start().catch(err => {
  console.error('[启动失败]', err.cause?.code || err.message);
  for (const child of children) child.kill();
  process.exitCode = 1;
});
