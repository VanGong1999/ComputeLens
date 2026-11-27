#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import { runWatcher } from '../src/reservation.mjs';

const HELP = `GPU watcher — Node 22+, no dependencies
Usage: node scripts/watch-gpu.mjs [--config path] [--watch] [--dry-run | --execute]
Default: one local catalog snapshot scan; no charge and no credentials required.
--watch     Poll until maxPolls/maxWaitMs (still read-only without --execute).
--dry-run   Explicit read-only mode; cannot be combined with --execute.
--execute   Allow ONE Vast.ai create attempt with complete configuration.
--help      Show usage. See docs/gpu-watcher.md for configuration and JSONL schema.
`;
const controller = new AbortController();
let receivedSignal;
for (const name of ['SIGINT', 'SIGTERM']) process.once(name, () => { receivedSignal = name; controller.abort(); });

try {
  if (Number(process.versions.node.split('.')[0]) < 22) throw new Error('Node 22 or later is required.');
  let configPath; let execute = false; let dryRun = false; let watch = false; let help = false;
  const seen = new Set();
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (seen.has(arg)) throw new Error('Duplicate CLI option.');
    seen.add(arg);
    if (arg === '--config') {
      configPath = args[++i];
      if (!configPath || configPath.startsWith('--')) throw new Error('--config requires a path.');
    } else if (arg === '--execute') execute = true;
    else if (arg === '--dry-run') dryRun = true;
    else if (arg === '--watch') watch = true;
    else if (arg === '--help') help = true;
    else throw new Error('Unknown CLI option. Use --help.');
  }
  if (execute && dryRun) throw new Error('--execute and --dry-run cannot be combined.');
  if (help) process.stdout.write(HELP);
  else {
    let config = {};
    if (configPath) {
      try { config = JSON.parse(await readFile(configPath, 'utf8')); }
      catch { throw new Error('Cannot read configuration JSON.'); }
    }
    const emit = event => process.stdout.write(`${JSON.stringify(event)}\n`);
    const result = await runWatcher(config, { execute, watch, signal: controller.signal, emit });
    emit({ type: 'done', ...result });
  }
} catch (error) {
  const code = error.code ?? (receivedSignal ? 'ABORTED' : 'ERROR');
  // Native errors may contain paths/credentials. Only our fixed messages are shown.
  const message = receivedSignal ? 'Stopped by signal; inspect journal if a create was attempted.'
    : ['CONFIG', 'API_SCHEMA', 'API_READ', 'CATALOG_SCHEMA', 'CATALOG_READ', 'DEADLINE', 'CREATE_UNCERTAIN', 'CREATE_REJECTED',
      'EXECUTE_DISABLED', 'NOT_LIVE', 'ACCOUNT_MISMATCH', 'OFFER_CHANGED', 'JOURNAL_EXISTS', 'JOURNAL_IO'].includes(code)
      ? error.message : 'Command failed. Check configuration and --help; inspect journal before retrying execute.';
  process.stderr.write(`${JSON.stringify({ type: 'error', code, message })}\n`);
  process.exitCode = code === 'CREATE_UNCERTAIN' ? 3 : code === 'DEADLINE' ? 2 : receivedSignal === 'SIGINT' ? 130 : receivedSignal ? 143 : 1;
}
