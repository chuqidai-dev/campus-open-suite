/**
 * Windows / 跨平台无头 Chrome 单实例互斥锁（chrome_lock.mjs）
 *
 * 解决多门禁（logic_gate / flicker_gate / verify_shot）并发或连续快速调用时
 * Windows ANGLE / Headless Chrome CDP 端口竞争或进程挂死问题：
 * - 使用原子 O_EXCL 锁文件串行化无头 Chrome 会话；
 * - 若上一次进程异常崩溃残留锁文件，通过 process.kill(pid, 0) 与超龄时间自动清理死锁；
 * - 注册退出/信号钩子确保异常退出也自动释放锁。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const LOCK_PATH = path.join(os.tmpdir(), 'hibuaa-headless-chrome.lock');
const STALE_MS = 180_000;

function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err?.code === 'EPERM';
  }
}

function tryClearStaleLock() {
  try {
    const raw = fs.readFileSync(LOCK_PATH, 'utf8');
    const info = JSON.parse(raw);
    const age = Date.now() - (info.ts || 0);
    if (!isPidAlive(info.pid) || age > STALE_MS) {
      fs.unlinkSync(LOCK_PATH);
      return true;
    }
  } catch (err) {
    if (err?.code === 'ENOENT') return true;
    try {
      const st = fs.statSync(LOCK_PATH);
      if (Date.now() - st.mtimeMs > STALE_MS) {
        fs.unlinkSync(LOCK_PATH);
        return true;
      }
    } catch {}
  }
  return false;
}

export async function acquireChromeLock(label = 'chrome', maxWaitMs = 95_000) {
  const start = Date.now();
  const payload = JSON.stringify({ pid: process.pid, label, ts: Date.now() });
  let warned = false;
  while (true) {
    try {
      const fd = fs.openSync(LOCK_PATH, 'wx');
      fs.writeFileSync(fd, payload, 'utf8');
      fs.closeSync(fd);
      break;
    } catch (err) {
      if (err?.code !== 'EEXIST') throw err;
      if (tryClearStaleLock()) continue;
      if (!warned) {
        warned = true;
        console.log(`[chrome_lock] 检测到另一无头 Chrome 门禁正在运行，${label} 自动串行排队等待中...`);
      }
      if (Date.now() - start > maxWaitMs) {
        console.warn(`[chrome_lock] 等待超过 ${(maxWaitMs / 1000).toFixed(0)}s，强制接管锁并继续执行 (${label})`);
        try { fs.unlinkSync(LOCK_PATH); } catch {}
        continue;
      }
      await new Promise((r) => setTimeout(r, 350));
    }
  }

  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    try {
      const raw = fs.readFileSync(LOCK_PATH, 'utf8');
      const info = JSON.parse(raw);
      if (info.pid === process.pid) fs.unlinkSync(LOCK_PATH);
    } catch {}
  };

  process.once('exit', release);
  process.once('SIGINT', () => { release(); process.exit(130); });
  process.once('SIGTERM', () => { release(); process.exit(143); });
  return release;
}

export { LOCK_PATH };
