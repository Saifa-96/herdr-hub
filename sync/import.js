import { readFileSync, writeFileSync, renameSync, unlinkSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { resolve, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse as parseToml } from 'smol-toml';
import { parseDocument, stringify } from 'yaml';
import { loadConfig, normalizeSource, runCodex } from './sync.js';

export function collectInstalled(toml, inventory) {
  const config = parseToml(toml);
  if (!inventory || !Array.isArray(inventory.installed)) {
    throw new Error('Unexpected Codex response: installed must be an array');
  }
  const marketplaces = Object.create(null);
  const plugins = [];
  const skipped = [];
  for (const plugin of inventory.installed) {
    if (!plugin || typeof plugin.pluginId !== 'string' || plugin.installed !== true
        || typeof plugin.enabled !== 'boolean') {
      throw new Error('Unexpected installed-plugin response');
    }
    if (plugin.installPolicy === 'INSTALLED_BY_DEFAULT') {
      skipped.push(plugin.pluginId);
      continue;
    }
    const parts = plugin.pluginId.split('@');
    if (parts.length !== 2 || !parts.every(p => /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(p))) {
      throw new Error(`Invalid plugin ID: ${plugin.pluginId}`);
    }
    const name = parts[1];
    const market = config.marketplaces?.[name];
    if (!market || market.source_type !== 'git') {
      throw new Error(`Cannot export ${plugin.pluginId}: no Git marketplace source in config.toml`);
    }
    if (market.ref || market.sparse_paths?.length) {
      throw new Error(`Cannot export ${name}: this YAML format does not support ref or sparse_paths`);
    }
    const source = normalizeSource(market.source);
    if (plugin.marketplaceSource?.sourceType !== 'git'
        || normalizeSource(plugin.marketplaceSource.source) !== source) {
      throw new Error(`Source mismatch between config.toml and Codex inventory: ${name}`);
    }
    if (plugins.includes(plugin.pluginId)) throw new Error(`Duplicate installed plugin: ${plugin.pluginId}`);
    marketplaces[name] = { source: market.source };
    plugins.push(plugin.pluginId); // Disabled but installed plugins are intentionally included.
  }
  const result = {
    marketplaces: Object.fromEntries(Object.entries(marketplaces).sort(([a], [b]) => a.localeCompare(b))),
    plugins: plugins.sort(),
  };
  loadConfig(stringify({ codex: result }));
  return { config: result, skipped };
}

export function renderImport(previous, config) {
  const old = loadConfig(previous);
  const equivalent = old.plugins.length === config.plugins.length
    && old.plugins.every(id => config.plugins.includes(id))
    && Object.keys(old.marketplaces).length === Object.keys(config.marketplaces).length
    && Object.entries(old.marketplaces).every(([name, m]) => config.marketplaces[name]
      && normalizeSource(m.source) === normalizeSource(config.marketplaces[name].source));
  if (equivalent) return previous;
  const document = parseDocument(previous);
  document.set('codex', config);
  return document.toString();
}

export function saveImport(path, before, after) {
  if (readFileSync(path, 'utf8') !== before) throw new Error('YAML changed during import; rerun before overwriting');
  if (before === after) return false;
  const temporary = `${path}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temporary, after, { encoding: 'utf8', flag: 'wx' });
    writeFileSync(`${path}.bak`, before, 'utf8');
    if (readFileSync(path, 'utf8') !== before) throw new Error('YAML changed during import; rerun before overwriting');
    renameSync(temporary, path);
  } finally {
    try { unlinkSync(temporary); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  return true;
}

function main() {
  const args = process.argv.slice(2);
  if (args.some(arg => arg !== '--dry-run')) throw new Error('Usage: pnpm sync:import [--dry-run]');
  const path = fileURLToPath(new URL('./plugins.yaml', import.meta.url));
  const home = process.env.CODEX_HOME || fileURLToPath(new URL('../agents/codex', import.meta.url));
  const configPath = join(home, 'config.toml');
  const before = readFileSync(path, 'utf8');
  loadConfig(before);
  const toml = readFileSync(configPath, 'utf8');
  parseToml(toml);
  console.log(`CODEX_HOME=${home}`);
  let inventory;
  try { inventory = JSON.parse(runCodex(['plugin', 'list', '--json'], { ...process.env, CODEX_HOME: home })); }
  catch (error) { throw new Error(`Cannot query installed plugins: ${error.message}`); }
  if (readFileSync(configPath, 'utf8') !== toml) throw new Error('config.toml changed during import; rerun');
  const { config, skipped } = collectInstalled(toml, inventory);
  const after = renderImport(before, config);
  console.log(`Import ${config.plugins.length} user plugin(s), including disabled installations; exclude ${skipped.length} default plugin(s).`);
  for (const id of loadConfig(before).plugins.filter(id => !config.plugins.includes(id))) {
    console.log(`Remove from YAML only: ${id}`);
  }
  if (args.includes('--dry-run')) {
    console.log(after);
    console.log(before === after ? 'No YAML changes needed.' : 'Preview only; no files written.');
  } else if (saveImport(path, before, after)) {
    console.log('Updated plugins.yaml; previous contents saved to plugins.yaml.bak.');
  } else {
    console.log('No YAML changes needed.');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try { main(); }
  catch (error) { console.error(`Import failed: ${error.message}`); process.exitCode = 1; }
}
