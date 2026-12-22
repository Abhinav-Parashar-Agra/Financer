/**
 * Reliable local PostgreSQL restore for Financer.
 *
 * Restores a custom-format dump produced by `npm run db:backup` into the
 * configured loopback database (or an explicit local `*_test` database via
 * `--database`, useful for restore drills). Requires explicit `--yes`.
 *
 * The current public schema is dropped and recreated from the backup inside a
 * clean target database command, so the restored state matches the dump
 * exactly. Stop the Financer backend before restoring the live database.
 *
 * Usage (from backend/):
 *   npm run db:restore -- --file ../backups/financer-financer-<stamp>.dump --yes
 *   npm run db:restore -- --file <dump> --database financer_test --yes
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { isLoopbackHost, loadConfig } from '../src/config/env.js';

dotenv.config({ quiet: true });

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = path.resolve(backendRoot, '..');

function fail(message: string): never {
  console.error(`Restore failed: ${message}`);
  process.exit(1);
}

function parseArgs(argv: string[]): { file?: string; database?: string; yes: boolean } {
  const parsed: { file?: string; database?: string; yes: boolean } = { yes: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--yes') {
      parsed.yes = true;
    } else if (arg === '--file') {
      parsed.file = argv[index + 1];
      index += 1;
    } else if (arg.startsWith('--file=')) {
      parsed.file = arg.slice('--file='.length);
    } else if (arg === '--database') {
      parsed.database = argv[index + 1];
      index += 1;
    } else if (arg.startsWith('--database=')) {
      parsed.database = arg.slice('--database='.length);
    } else {
      fail(`Unknown argument: ${arg}`);
    }
  }
  return parsed;
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  if (!args.file) fail('Provide the dump path with --file <path>.');
  if (!args.yes) {
    fail('Restore replaces database contents. Re-run with --yes after confirming the dump path and target.');
  }

  let config;
  try {
    config = loadConfig(process.env);
  } catch (error) {
    fail(error instanceof Error ? error.message : 'Invalid configuration.');
  }

  const url = new URL(config.databaseUrl);
  if (!isLoopbackHost(url.hostname)) {
    fail('Refusing to restore into a non-loopback database host.');
  }
  const username = decodeURIComponent(url.username);
  const configuredDatabase = decodeURIComponent(url.pathname.replace(/^\//, ''));
  if (!username || !/^[A-Za-z0-9_]+$/.test(configuredDatabase)) {
    fail('DATABASE_URL must include a simple database name and username.');
  }

  const targetDatabase = args.database ?? configuredDatabase;
  if (!/^[a-z0-9_]+$/.test(targetDatabase)) {
    fail('Target database name must use lowercase letters, digits and underscores only.');
  }
  if (
    targetDatabase !== configuredDatabase &&
    !targetDatabase.endsWith('_test')
  ) {
    fail('Only the configured database or a local *_test database may be restored.');
  }

  const dumpPath = path.resolve(process.cwd(), args.file);
  if (!existsSync(dumpPath) || !statSync(dumpPath).isFile()) {
    fail(`Dump file not found: ${dumpPath}`);
  }
  const dump = readFileSync(dumpPath);
  if (dump.length === 0) fail('Dump file is empty.');

  // Reset the target schema cleanly before restoring, then restore in a single
  // transaction so a failed restore does not leave a half-applied database.
  const reset = spawnSync(
    'docker',
    [
      'compose',
      'exec',
      '-T',
      'postgres',
      'psql',
      '-v',
      'ON_ERROR_STOP=1',
      '-U',
      username,
      '-d',
      targetDatabase,
      '-c',
      'DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;',
    ],
    { cwd: repoRoot, windowsHide: true, encoding: 'utf8' },
  );
  if (reset.error) {
    fail(`Could not run docker/psql (${reset.error.message}). Is Docker Desktop running?`);
  }
  if (reset.status !== 0) {
    fail(`Could not reset schema: ${reset.stderr?.trim() || `exit code ${reset.status}`}`);
  }

  const restore = spawnSync(
    'docker',
    [
      'compose',
      'exec',
      '-T',
      'postgres',
      'pg_restore',
      '-U',
      username,
      '-d',
      targetDatabase,
      '--no-owner',
      '--no-acl',
      '--exit-on-error',
      '--single-transaction',
    ],
    {
      cwd: repoRoot,
      input: dump,
      maxBuffer: 64 * 1024 * 1024,
      windowsHide: true,
    },
  );
  if (restore.error) {
    fail(`Could not run docker/pg_restore (${restore.error.message}).`);
  }
  if (restore.status !== 0) {
    const stderr = restore.stderr?.toString().trim() ?? '';
    fail(`pg_restore exited with code ${restore.status}${stderr ? `: ${stderr}` : ''}`);
  }

  console.log(
    `Restore complete: ${dumpPath} -> database "${targetDatabase}" (${dump.length} bytes).`,
  );
}

main();
