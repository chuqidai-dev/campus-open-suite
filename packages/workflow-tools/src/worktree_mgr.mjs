#!/usr/bin/env node
/**
 * Isolated Git Worktree Sandbox Manager for Parallel AI Co-Creation (`worktree_mgr.mjs`)
 *
 * Cross-platform, zero hardcoded paths:
 *   1. Allocates an isolated `ai/<taskKey>` git branch + worktree per co-creation / AI editing task.
 *   2. Enforces hard redline protection (never touches secrets, `.env`, `db/`, or protected zones)
 *      plus optional per-building / per-scene strict `allowedFiles` whitelist checks.
 *   3. Atomically merges approved branches with `--no-ff` and immediately rolls back on any conflict
 *      or security violation.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { REPO_ROOT } from './_env.mjs';

export const DEFAULT_REPO_DIR = REPO_ROOT;
export const DEFAULT_WORKTREE_ROOT = path.join(os.tmpdir(), 'campus-suite-worktrees');
export const HARD_REDLINE_RE = /(^|\/)(db\/|\.env|ai-config|mail-config|oss-config|feishu\.json|\.pem$|\.key$)/i;

function git(cwd, args, opts = {}) {
  return execFileSync('git', ['-C', cwd, ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    ...opts,
  }).trim();
}

function gitTry(cwd, args) {
  const r = spawnSync('git', ['-C', cwd, ...args], { encoding: 'utf8' });
  return {
    ok: r.status === 0,
    code: r.status ?? 1,
    stdout: String(r.stdout || '').trim(),
    stderr: String(r.stderr || '').trim(),
  };
}

export function sanitizeTaskKey(raw) {
  const clean = String(raw || '').toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);
  return clean || ('task-' + Date.now());
}

export function listDirtyFiles(dir) {
  const out = execFileSync('git', ['-C', dir, 'status', '--porcelain'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const files = [];
  for (const line of out.split(/\r?\n/)) {
    if (!line || line.length < 4) continue;
    let rel = line.slice(3).trim();
    if (rel.includes(' -> ')) rel = rel.split(' -> ').pop().trim();
    if (rel.startsWith('"') && rel.endsWith('"')) rel = rel.slice(1, -1);
    rel = rel.replace(/\\/g, '/');
    if (!rel || rel.startsWith('dist/') || rel.startsWith('deploy-out/')) continue;
    files.push(rel);
  }
  return Array.from(new Set(files));
}

export function listBranchDiffFiles(repoDir, baseRef, targetRef = 'HEAD') {
  const r = gitTry(repoDir, ['diff', '--name-only', `${baseRef}...${targetRef}`]);
  if (!r.ok) return [];
  return Array.from(new Set(
    r.stdout.split(/\r?\n/)
      .map((s) => s.trim().replace(/\\/g, '/'))
      .filter((s) => s && !s.startsWith('dist/') && !s.startsWith('deploy-out/'))
  ));
}

export function inspectFilesSafety(files, { allowedFiles = null, extraRedlineRe = null } = {}) {
  const normalized = Array.from(new Set(
    (Array.isArray(files) ? files : []).map((f) => String(f || '').trim().replace(/\\/g, '/')).filter(Boolean)
  ));
  const redlineHits = normalized.filter((f) =>
    f.includes('..') ||
    f.startsWith('/') ||
    /^[a-z]:/i.test(f) ||
    HARD_REDLINE_RE.test(f) ||
    (extraRedlineRe instanceof RegExp && extraRedlineRe.test(f))
  );
  const allowSet = Array.isArray(allowedFiles) && allowedFiles.length
    ? new Set(allowedFiles.map((f) => String(f || '').trim().replace(/\\/g, '/')))
    : null;
  const outOfScopeHits = allowSet ? normalized.filter((f) => !allowSet.has(f)) : [];
  const backendTouched = normalized.some((f) => /(?:^|\/)server\/|^tools\//.test(f));
  const whitelistOk = redlineHits.length === 0 && outOfScopeHits.length === 0;
  return {
    files: normalized,
    redlineHits,
    outOfScopeHits,
    backendTouched,
    whitelistOk,
    whitelistReason: whitelistOk
      ? 'OK'
      : (redlineHits.length ? `REDLINE_HIT:${redlineHits.join(',')}` : `OUT_OF_WHITELIST:${outOfScopeHits.join(',')}`),
  };
}

export function createTaskWorktree({
  repoDir = DEFAULT_REPO_DIR,
  worktreeRoot = DEFAULT_WORKTREE_ROOT,
  taskKey,
  baseRef = 'HEAD',
} = {}) {
  const key = sanitizeTaskKey(taskKey);
  const branchName = `ai/${key}`;
  const worktreeDir = path.join(worktreeRoot, key);
  fs.mkdirSync(worktreeRoot, { recursive: true });

  if (fs.existsSync(worktreeDir)) {
    gitTry(repoDir, ['worktree', 'remove', '--force', worktreeDir]);
    try { fs.rmSync(worktreeDir, { recursive: true, force: true }); } catch {}
  }
  gitTry(repoDir, ['worktree', 'prune']);
  gitTry(repoDir, ['branch', '-D', branchName]);

  const baseSha = git(repoDir, ['rev-parse', baseRef]);
  git(repoDir, ['worktree', 'add', '-b', branchName, worktreeDir, baseSha]);
  return { ok: true, taskKey: key, branchName, worktreeDir, baseSha };
}

export function inspectWorktree({ worktreeDir, baseRef = 'HEAD', allowedFiles = null } = {}) {
  if (!worktreeDir || !fs.existsSync(worktreeDir)) {
    return { ok: false, error: 'worktree directory does not exist' };
  }
  const dirty = listDirtyFiles(worktreeDir);
  const diffed = baseRef && baseRef !== 'HEAD' ? listBranchDiffFiles(worktreeDir, baseRef, 'HEAD') : [];
  const combined = Array.from(new Set([...diffed, ...dirty]));
  const safety = inspectFilesSafety(combined, { allowedFiles });
  const branchName = git(worktreeDir, ['rev-parse', '--abbrev-ref', 'HEAD']);
  const headSha = git(worktreeDir, ['rev-parse', 'HEAD']);
  return { ok: true, branchName, headSha, ...safety };
}

export function commitWorktree({ worktreeDir, message, baseRef = '', allowedFiles = null } = {}) {
  if (!worktreeDir || !fs.existsSync(worktreeDir)) {
    return { ok: false, error: 'worktree directory does not exist' };
  }
  const dirty = listDirtyFiles(worktreeDir);
  const safety = inspectFilesSafety(dirty, { allowedFiles });
  if (!safety.whitelistOk) {
    return { ok: false, error: `Sandbox safety check failed: ${safety.whitelistReason}`, ...safety };
  }
  const branchName = git(worktreeDir, ['rev-parse', '--abbrev-ref', 'HEAD']);
  if (dirty.length > 0) {
    git(worktreeDir, ['add', '--', ...dirty]);
    const commitMsg = String(message || `ai: update on ${branchName}`).trim().slice(0, 200);
    git(worktreeDir, ['-c', 'user.name=campus-sandbox-ai', '-c', 'user.email=ai@campus-suite.local', 'commit', '-m', commitMsg]);
  }
  const commitSha = git(worktreeDir, ['rev-parse', 'HEAD']);
  const allFiles = baseRef ? Array.from(new Set([...listBranchDiffFiles(worktreeDir, baseRef, 'HEAD'), ...dirty])) : dirty;
  const finalSafety = inspectFilesSafety(allFiles, { allowedFiles });
  return { ok: true, branchName, commitSha, committedNew: dirty.length > 0, ...finalSafety };
}

export function mergeBranchesIntoMain({
  repoDir = DEFAULT_REPO_DIR,
  branches = [],
  batchId = 'batch',
} = {}) {
  const list = Array.from(new Set((Array.isArray(branches) ? branches : []).map((b) => String(b || '').trim()).filter(Boolean)));
  if (!list.length) return { ok: false, error: 'No branches to merge' };

  const dirtyMain = listDirtyFiles(repoDir);
  if (dirtyMain.length) {
    return { ok: false, error: `Main working tree is dirty (${dirtyMain.slice(0, 5).join(', ')}); aborting merge`, dirtyMain };
  }

  const preMergeSha = git(repoDir, ['rev-parse', 'HEAD']);
  const mergedBranches = [];
  const allTouched = [];

  for (const br of list) {
    if (!gitTry(repoDir, ['rev-parse', '--verify', br]).ok) {
      gitTry(repoDir, ['reset', '--hard', preMergeSha]);
      return { ok: false, conflictBranch: br, error: `Branch not found: ${br}` };
    }
    const diffFiles = listBranchDiffFiles(repoDir, preMergeSha, br);
    const safety = inspectFilesSafety(diffFiles);
    if (safety.redlineHits.length) {
      gitTry(repoDir, ['reset', '--hard', preMergeSha]);
      return { ok: false, conflictBranch: br, error: `Branch ${br} touched protected redline files (${safety.redlineHits.join(', ')}); rolled back` };
    }
    const m = gitTry(repoDir, ['-c', 'user.name=campus-sandbox-ai', '-c', 'user.email=ai@campus-suite.local', 'merge', '--no-ff', br, '-m', `merge(${batchId}): ${br}`]);
    if (!m.ok) {
      gitTry(repoDir, ['merge', '--abort']);
      gitTry(repoDir, ['reset', '--hard', preMergeSha]);
      return { ok: false, conflictBranch: br, error: `Merge conflict on ${br}; atomically rolled back to ${preMergeSha.slice(0, 7)}` };
    }
    mergedBranches.push(br);
    allTouched.push(...diffFiles);
  }

  const headSha = git(repoDir, ['rev-parse', 'HEAD']);
  const finalSafety = inspectFilesSafety(allTouched);
  return {
    ok: true,
    preMergeSha,
    headSha,
    mergedBranches,
    touchedFiles: finalSafety.files,
    backendTouched: finalSafety.backendTouched,
    whitelistOk: finalSafety.whitelistOk,
  };
}

export function cleanupWorktree({
  repoDir = DEFAULT_REPO_DIR,
  worktreeDir = '',
  branchName = '',
  deleteBranch = false,
} = {}) {
  if (worktreeDir && fs.existsSync(worktreeDir)) {
    gitTry(repoDir, ['worktree', 'remove', '--force', worktreeDir]);
    try { fs.rmSync(worktreeDir, { recursive: true, force: true }); } catch {}
  }
  gitTry(repoDir, ['worktree', 'prune']);
  if (deleteBranch && branchName && branchName.startsWith('ai/')) {
    gitTry(repoDir, ['branch', '-D', branchName]);
  }
  return { ok: true };
}
