import test from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig, normalizeSource, syncPlugins, syncPi } from './sync.js';

const yaml = `codex:
  marketplaces:
    ponytail:
      source: https://github.com/DietrichGebert/ponytail.git
  plugins:
    - ponytail@ponytail
`;
const market = {
  name: 'ponytail',
  marketplaceSource: { sourceType: 'git', source: 'DietrichGebert/ponytail' },
};
const plugin = { pluginId: 'ponytail@ponytail', installed: true, enabled: false };
const quiet = () => {};

test('Pi sync invokes update --all with the configured agent directory', () => {
  const calls = [];
  syncPi({ env: { PI_CODING_AGENT_DIR: '/custom/pi', PATH: '/bin' }, log: quiet,
    run: (...args) => calls.push(args) });
  assert.deepEqual(calls, [['pi', ['update', '--all'],
    { PI_CODING_AGENT_DIR: '/custom/pi', PATH: '/bin' },
    { timeout: 600_000, stdio: 'inherit' }]]);
});

test('Pi dry run never invokes the CLI', () => {
  syncPi({ dryRun: true, env: {}, log: quiet,
    run: () => assert.fail('dry run must not update Pi') });
});

test('Pi defaults to repository agent directory and propagates failure', () => {
  assert.throws(() => syncPi({ env: {}, log: quiet,
    run: (program, args, env) => {
      assert.match(env.PI_CODING_AGENT_DIR.replaceAll('\\', '/'), /\/agents\/pi$/);
      throw new Error('Pi update failed');
    } }), /Pi update failed/);
});

function fake({ markets = [market], plugins = [plugin] } = {}) {
  const calls = [];
  return {
    calls,
    run(args) {
      calls.push(args);
      if (args.slice(0, 3).join(' ') === 'plugin marketplace list') return JSON.stringify({ marketplaces: markets });
      if (args.slice(0, 2).join(' ') === 'plugin list') return JSON.stringify({ installed: plugins });
      if (args.slice(0, 3).join(' ') === 'plugin marketplace add') { markets = [market]; return '{}'; }
      if (args.slice(0, 2).join(' ') === 'plugin add') { plugins = [plugin]; return '{}'; }
      throw new Error(`Unexpected command: ${args}`);
    },
  };
}

const mutations = calls => calls.filter(args => args.includes('add') || args.includes('remove'));

test('parses YAML and normalizes equivalent GitHub sources', () => {
  assert.deepEqual(loadConfig(yaml).plugins, ['ponytail@ponytail']);
  assert.equal(normalizeSource('DietrichGebert/ponytail'), normalizeSource('https://github.com/dietrichgebert/ponytail.git/'));
});

test('rejects bad manifests before invoking Codex', () => {
  for (const bad of [
    '', 'codex: []', yaml.replace('plugins:', 'pluginz:'),
    yaml.replace('ponytail@ponytail', 'ponytail@missing'),
    yaml + '    - ponytail@ponytail\n',
    yaml.replace('https://github.com/', 'https://user:secret@github.com/'),
    yaml.replace('https://github.com/', 'http://github.com/'),
    yaml.replace('ponytail.git', 'ponytail.git&echo-bad'),
    yaml.replace('source:', 'ref: main\n      source:'),
    yaml + 'codex: {}\n',
    yaml.replace('ponytail@ponytail', '--bad@ponytail'),
  ]) assert.throws(() => loadConfig(bad));
});

test('existing plugins including disabled ones are untouched', () => {
  const cli = fake();
  syncPlugins(loadConfig(yaml), { run: cli.run, log: quiet });
  assert.equal(mutations(cli.calls).length, 0);
});

test('adds missing marketplace before plugin and is idempotent', () => {
  const cli = fake({ markets: [], plugins: [] });
  syncPlugins(loadConfig(yaml), { run: cli.run, log: quiet });
  assert.deepEqual(mutations(cli.calls), [
    ['plugin', 'marketplace', 'add', 'https://github.com/DietrichGebert/ponytail.git', '--json'],
    ['plugin', 'add', 'ponytail@ponytail', '--json'],
  ]);
  cli.calls.length = 0;
  syncPlugins(loadConfig(yaml), { run: cli.run, log: quiet });
  assert.equal(mutations(cli.calls).length, 0);
});

test('only installs missing plugin and leaves unlisted plugins alone', () => {
  const cli = fake({ plugins: [{ ...plugin, pluginId: 'other@ponytail' }] });
  syncPlugins(loadConfig(yaml), { run: cli.run, log: quiet });
  assert.deepEqual(mutations(cli.calls), [['plugin', 'add', 'ponytail@ponytail', '--json']]);
});

test('dry run queries but never mutates', () => {
  const cli = fake({ markets: [], plugins: [] });
  syncPlugins(loadConfig(yaml), { run: cli.run, log: quiet, dryRun: true });
  assert.equal(mutations(cli.calls).length, 0);
});

test('source conflicts fail without mutation', () => {
  const cli = fake({ markets: [{ ...market, marketplaceSource: { sourceType: 'git', source: 'other/repo' } }] });
  assert.throws(() => syncPlugins(loadConfig(yaml), { run: cli.run, log: quiet }), /conflicting source/);
  assert.equal(mutations(cli.calls).length, 0);
});

test('query errors and malformed responses never become missing installs', () => {
  for (const response of ['not json', '{}', '{"marketplaces":null}']) {
    assert.throws(() => syncPlugins(loadConfig(yaml), { run: () => response, log: quiet }));
  }
  const cli = fake();
  const calls = [];
  assert.throws(() => syncPlugins(loadConfig(yaml), {
    log: quiet,
    run(args) {
      calls.push(args);
      if (args[1] === 'list') throw new Error('timeout');
      return cli.run(args);
    },
  }), /timeout/);
  assert.equal(mutations(calls).length, 0);
});

test('unexpected marketplace name after add prevents plugin installation', () => {
  const calls = [];
  let added = false;
  assert.throws(() => syncPlugins(loadConfig(yaml), {
    log: quiet,
    run(args) {
      calls.push(args);
      if (args[2] === 'add') { added = true; return '{}'; }
      return JSON.stringify({ marketplaces: added ? [{ ...market, name: 'wrong' }] : [] });
    },
  }), /missing or has a conflicting source/);
  assert.equal(calls.some(args => args[1] === 'add'), false);
});

test('successful exit without installed plugin fails verification', () => {
  assert.throws(() => syncPlugins(loadConfig(yaml), {
    log: quiet,
    run(args) {
      if (args[1] === 'marketplace') return JSON.stringify({ marketplaces: [market] });
      if (args[1] === 'list') return JSON.stringify({ installed: [] });
      return '{}';
    },
  }), /could not be verified/);
});

test('failed installation stops subsequent commands', () => {
  const cli = fake({ markets: [], plugins: [] });
  assert.throws(() => syncPlugins(loadConfig(yaml), {
    log: quiet,
    run(args) {
      if (args.includes('add')) throw new Error('install failed');
      return cli.run(args);
    },
  }), /install failed/);
  assert.equal(cli.calls.filter(args => args[1] === 'list').length, 0);
});
