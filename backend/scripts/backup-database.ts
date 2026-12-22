/**
 * Reliable local PostgreSQL backup for Financer.
 *
 * Uses the PostgreSQL client tools inside the local Docker Compose `postgres`
 * container so it works even when `pg_dump` is not installed on the host.
 * Only local loopback databases are allowed. The custom-format dump is written
 * under <repo>/backups/ (git-ignored) and never contains credentials in logs.
 *
 * Usage (from backend/): npm run db:backup
 * Optional: BACKUP_DIR=/path/to/dir npm run db:backup
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { isLoopbackHost, loadConfig } from '../src/config/env.js';

dotenv.config({ quiet: true });

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = path.resolve(backendRoot, '..');

function fail(message: string): never {
  console.error(`Backup failed: ${message}`);
  process.exit(1);
}

function main(): void {
  let config;
  try {
    config = loadConfig(process.env);
  } catch (error) {
    fail(error instanceof Error ? error.message : 'Invalid configuration.');
  }

  const url = new URL(config.databaseUrl);
  if (!isLoopbackHost(url.hostname)) {
    fail('Refusing to back up a non-loopback database host.');
  }
  const username = decodeURIComponent(url.username);
  const database = decodeURIComponent(url.pathname.replace(/^\//, ''));
  if (!username || !/^[A-Za-z0-9_]+$/.test(database)) {
    fail('DATABASE_URL must include a simple database name and username.');
  }

  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const backupDir = process.env.BACKUP_DIR?.trim()
    ? path.resolve(process.env.BACKUP_DIR.trim())
    : path.join(repoRoot, 'backups');
  if (!existsSync(backupDir)) mkdirSync(backupDir, { recursive: true });
  const target = path.join(backupDir, `financer-${database}-${stamp}.dump`);
  if (existsSync(target)) fail(`Backup file already exists: ${target}`);

  const result = spawnSync(
    'docker',
    [
      'compose',
      'exec',
      '-T',
      'postgres',
      'pg_dump',
      '-U',
      username,
      '-d',
      database,
      '--format=custom',
      '--compress=6',
      '--no-owner',
      '--no-acl',
    ],
    {
      cwd: repoRoot,
      maxBuffer: 512 * 1024 * 1024,
      windowsHide: true,
    },
  );

  if (result.error) {
    fail(`Could not run docker/pg_dump (${result.error.message}). Is Docker Desktop running and the postgres container up?`);
  }
  if (result.status !== 0) {
    const stderr = result.stderr?.toString().trim() ?? '';
    fail(`pg_dump exited with code ${result.status}${stderr ? `: ${stderr}` : ''}`);
  }
  const data = result.stdout;
  if (!data || data.length === 0) {
    fail('pg_dump produced an empty backup.');
  }

  writeFileSync(target, data, { mode: 0o600 });
  const size = statSync(target).size;
  console.log(`Backup written: ${target} (${size} bytes)`);
}

main();
