import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { stringify } from 'yaml';
import { collectInstalled, renderImport, saveImport } from './import.js';
import { loadConfig } from './sync.js';

const toml = `[marketplaces.ponytail]
source_type = "git"
source = "https://github.com/DietrichGebert/ponytail.git"
[plugins."ponytail@ponytail"]
enabled = false
[hooks.state.test]
trusted_hash = "private"
[projects.'C:\\private']
trust_level = "trusted"
`;
const plugin = {
  pluginId: 'ponytail@ponytail', installed: true, enabled: false,
  marketplaceSource: { sourceType: 'git', source: 'DietrichGebert/ponytail' },
};
const inventory = { installed: [plugin] };
const baseline = stringify({ codex: {
  marketplaces: { ponytail: { source: 'https://github.com/DietrichGebert/ponytail.git' } },
  plugins: ['ponytail@ponytail'],
} });

test('includes disabled installed plugins without exporting trust or preferences', () => {
  const result = collectInstalled(toml, inventory);
  assert.deepEqual(result.config.plugins, ['ponytail@ponytail']);
  assert.equal(stringify(result).includes('private'), false);
  assert.equal(renderImport(baseline, result.config), baseline);
});

test('excludes default-installed plugins, regardless of enablement', () => {
  const result = collectInstalled(toml, { installed: [plugin, {
    pluginId: 'pages@openai-curated-remote', installed: true, enabled: false,
    installPolicy: 'INSTALLED_BY_DEFAULT',
  }] });
  assert.deepEqual(result.config.plugins, ['ponytail@ponytail']);
  assert.deepEqual(result.skipped, ['pages@openai-curated-remote']);
});

test('actual empty inventory removes stale declarations rather than trusting config entries', () => {
  const result = collectInstalled(toml, { installed: [] });
  assert.deepEqual(result.config, { marketplaces: {}, plugins: [] });
  assert.deepEqual(loadConfig(renderImport(baseline, result.config)), result.config);
});

test('newly installed plugins need not already have plugin settings in TOML', () => {
  const result = collectInstalled(toml.split('[plugins.')[0], inventory);
  assert.deepEqual(result.config.plugins, ['ponytail@ponytail']);
});

test('refuses malformed inventories, unsupported user sources, and lost source metadata', () => {
  for (const invalid of [null, {}, { installed: null }, { installed: [null] },
    { installed: [{ ...plugin, enabled: undefined }] },
    { installed: [plugin, plugin] },
    { installed: [{ ...plugin, pluginId: 'other@remote' }] },
    { installed: [{ ...plugin, marketplaceSource: { sourceType: 'git', source: 'wrong/repo' } }] },
  ]) assert.throws(() => collectInstalled(toml, invalid));
  assert.throws(() => collectInstalled('invalid [', inventory));
  assert.throws(() => collectInstalled(toml.replace('source_type = "git"', 'source_type = "local"'), inventory));
  assert.throws(() => collectInstalled(toml.replace('[marketplaces.ponytail]', '[marketplaces.ponytail]\nref = "pinned"'), inventory));
});

test('preserves formatting and comments on no-op import', () => {
  const before = '# my plugins\n' + baseline;
  assert.equal(renderImport(before, collectInstalled(toml, inventory).config), before);
});

test('backs up before replacement, skips unchanged files, refuses concurrent edits', () => {
  const dir = mkdtempSync(join(tmpdir(), 'herdr-import-test-'));
  const path = join(dir, 'plugins.yaml');
  try {
    writeFileSync(path, baseline);
    assert.equal(saveImport(path, baseline, baseline), false);
    assert.equal(existsSync(`${path}.bak`), false);
    const after = renderImport(baseline, { marketplaces: {}, plugins: [] });
    assert.equal(saveImport(path, baseline, after), true);
    assert.equal(readFileSync(`${path}.bak`, 'utf8'), baseline);
    assert.equal(readFileSync(path, 'utf8'), after);
    assert.throws(() => saveImport(path, baseline, after), /changed during import/);
    assert.equal(readFileSync(path, 'utf8'), after);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
