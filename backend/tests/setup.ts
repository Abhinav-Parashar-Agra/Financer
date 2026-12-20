/**
 * Runs in every Vitest worker before test files. Loads the local env files
 * (existing shell variables win) and forces NODE_ENV=test so production
 * configuration can never be used by tests.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: path.join(backendRoot, '.env'), quiet: true });
dotenv.config({ path: path.join(backendRoot, '.env.test'), quiet: true });
process.env.NODE_ENV = 'test';
