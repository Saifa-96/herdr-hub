import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { parseDocument } from 'yaml';

const namePattern = /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/;

function object(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${label} must be an object`);
  }
}

function onlyKeys(value, allowed, label) {
  object(value, label);
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) throw new Error(`Unknown ${label} key: ${key}`);
  }
}

// Limit shared sources to portable HTTPS Git URLs or GitHub owner/repo names.
export function normalizeSource(source) {
  if (typeof source !== 'string') throw new Error('Marketplace source must be a string');
  let url;
  if (/^[\w.-]+\/[\w.-]+$/.test(source)) {
    url = new URL(`https://github.com/${source}`);
  } else {
    try { url = new URL(source); } catch { throw new Error(`Invalid marketplace source: ${source}`); }
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash
      || url.pathname === '/' || !/^\/[a-zA-Z0-9._~/-]+$/.test(url.pathname) || /\s/.test(source)) {
    throw new Error('Marketplace sources must be credential-free HTTPS Git URLs or owner/repo');
  }
  const path = url.pathname.replace(/\/$/, '').replace(/\.git$/, '');
  return `${url.origin}${url.hostname === 'github.com' ? path.toLowerCase() : path}`;
}

export function loadConfig(text) {
  const document = parseDocument(text);
  if (document.errors.length || document.warnings.length) {
    throw new Error(`Invalid YAML: ${[...document.errors, ...document.warnings].map(e => e.message).join('; ')}`);
  }
  const config = document.toJS({ maxAliasCount: 0 });
  onlyKeys(config, ['codex'], 'config');
  onlyKeys(config.codex, ['marketplaces', 'plugins'], 'codex');
  object(config.codex.marketplaces, 'codex.marketplaces');
  for (const [name, market] of Object.entries(config.codex.marketplaces)) {
    if (!namePattern.test(name)) throw new Error(`Invalid marketplace name: ${name}`);
    onlyKeys(market, ['source'], `marketplace ${name}`);
    normalizeSource(market.source);
  }
  if (!Array.isArray(config.codex.plugins)) throw new Error('codex.plugins must be an array');
  const seen = new Set();
  for (const id of config.codex.plugins) {
    if (typeof id !== 'string') throw new Error('Plugin IDs must be strings');
    const parts = id.split('@');
    if (parts.length !== 2 || !parts.every(part => namePattern.test(part))) {
      throw new Error(`Invalid plugin ID: ${id}`);
    }
    if (!Object.hasOwn(config.codex.marketplaces, parts[1])) {
      throw new Error(`Plugin ${id} references an undeclared marketplace`);
    }
    if (seen.has(id)) throw new Error(`Duplicate plugin: ${id}`);
    seen.add(id);
  }
  return config.codex;
}

export function runCodex(args, env = process.env) {
  return runCli('codex', args, env);
}

function runCli(program, args, env, { timeout = 120_000, stdio = 'pipe' } = {}) {
  let command = program;
  let commandArgs = args;
  if (process.platform === 'win32') {
    // Resolve .cmd/.exe launchers without interpolating arguments into cmd.exe syntax.
    const quote = value => `'${value.replaceAll("'", "''")}'`;
    const script = `$ErrorActionPreference='Stop'; $c=Get-Command ${quote(program)} -CommandType Application -ErrorAction Stop | Select-Object -First 1; & $c.Source ${args.map(quote).join(' ')}; exit $LASTEXITCODE`;
    command = 'powershell.exe';
    commandArgs = ['-NoProfile', '-NonInteractive', '-OutputFormat', 'Text', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')];
  }
  const result = spawnSync(command, commandArgs, {
    env, encoding: 'utf8', timeout, stdio, maxBuffer: 16 * 1024 * 1024,
    windowsHide: true,
  });
  if (result.error) throw new Error(`${program} ${args.join(' ')}: ${result.error.message}`);
  if (result.status !== 0) {
    throw new Error(`${program} ${args.join(' ')} failed (${result.status ?? result.signal}): ${(result.stderr || result.stdout || '').trim()}`);
  }
  return result.stdout;
}

function query(run, args, field) {
  let result;
  try { result = JSON.parse(run([...args, '--json'])); }
  catch (error) { throw new Error(`Cannot query ${args.join(' ')}: ${error.message}`); }
  if (!result || !Array.isArray(result[field])) {
    throw new Error(`Unexpected Codex response: ${field} must be an array`);
  }
  return result[field];
}

function checkMarket(actual, name, source) {
  if (!actual || actual.marketplaceSource?.sourceType !== 'git'
      || normalizeSource(actual.marketplaceSource.source) !== normalizeSource(source)) {
    throw new Error(`Marketplace ${name} is missing or has a conflicting source; resolve it manually`);
  }
}

function installedPlugins(run, market) {
  const plugins = query(run, ['plugin', 'list', '--marketplace', market], 'installed');
  for (const plugin of plugins) {
    if (typeof plugin.pluginId !== 'string' || plugin.installed !== true
        || typeof plugin.enabled !== 'boolean') {
      throw new Error(`Unexpected installed-plugin response for ${market}`);
    }
  }
  return new Set(plugins.map(plugin => plugin.pluginId));
}

export function syncPlugins(config, { run = runCodex, log = console.log, dryRun = false } = {}) {
  const markets = query(run, ['plugin', 'marketplace', 'list'], 'marketplaces');
  if (markets.some(m => !m || typeof m.name !== 'string')
      || new Set(markets.map(m => m.name)).size !== markets.length) {
    throw new Error('Unexpected marketplace list');
  }
  const additions = [];
  const installs = [];
  // Finish all existing-state queries before making any installation changes.
  for (const [name, { source }] of Object.entries(config.marketplaces)) {
    const actual = markets.find(m => m.name === name);
    let installed = new Set();
    if (actual) {
      checkMarket(actual, name, source);
      log(`Skip marketplace: ${name}`);
      installed = installedPlugins(run, name);
    } else {
      additions.push({ name, source });
    }
    for (const id of config.plugins.filter(id => id.endsWith(`@${name}`))) {
      if (installed.has(id)) log(`Skip installed plugin: ${id} (keep current enablement)`);
      else installs.push(id);
    }
  }
  for (const { name, source } of additions) {
    log(`${dryRun ? 'Would add' : 'Add'} marketplace: ${name} (${source})`);
    if (!dryRun) {
      run(['plugin', 'marketplace', 'add', source, '--json']);
      const refreshed = query(run, ['plugin', 'marketplace', 'list'], 'marketplaces');
      checkMarket(refreshed.find(m => m.name === name), name, source);
    }
  }
  for (const id of installs) {
    log(`${dryRun ? 'Would install' : 'Install'} plugin: ${id}`);
    if (!dryRun) {
      run(['plugin', 'add', id, '--json']);
      if (!installedPlugins(run, id.split('@')[1]).has(id)) {
        throw new Error(`Installation could not be verified: ${id}`);
      }
    }
  }
  log(`${dryRun ? 'Preview' : 'Sync'} complete: ${additions.length} marketplace(s), ${installs.length} plugin(s) ${dryRun ? 'planned' : 'added'}.`);
  if (!dryRun && installs.length) log('Review new plugin hooks in Codex /hooks; this script never grants trust.');
}

export function syncPi({ dryRun = false, env = process.env, run = runCli, log = console.log } = {}) {
  const agentDir = env.PI_CODING_AGENT_DIR || fileURLToPath(new URL('../agents/pi', import.meta.url));
  log(`PI_CODING_AGENT_DIR=${agentDir}`);
  log(`${dryRun ? 'Would run' : 'Run'}: pi update --all (Pi CLI and packages)`);
  if (!dryRun) {
    run('pi', ['update', '--all'], { ...env, PI_CODING_AGENT_DIR: agentDir }, {
      timeout: 600_000, stdio: 'inherit',
    });
  }
}

function main() {
  const args = process.argv.slice(2);
  if (args.some(arg => arg !== '--dry-run')) throw new Error('Usage: node sync/sync.js [--dry-run]');
  const config = loadConfig(readFileSync(new URL('./plugins.yaml', import.meta.url), 'utf8'));
  const codexHome = process.env.CODEX_HOME || fileURLToPath(new URL('../agents/codex', import.meta.url));
  console.log(`CODEX_HOME=${codexHome}`);
  syncPlugins(config, {
    dryRun: args.includes('--dry-run'),
    run: commandArgs => runCodex(commandArgs, { ...process.env, CODEX_HOME: codexHome }),
  });
  syncPi({ dryRun: args.includes('--dry-run') });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try { main(); }
  catch (error) { console.error(`Sync failed: ${error.message}`); process.exitCode = 1; }
}
