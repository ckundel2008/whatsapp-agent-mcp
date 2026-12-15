import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { inspectHost } from '../host-check.mjs';
import { renderService } from '../service-files.mjs';
import { tmpdir } from 'node:os';
import { hostPaths, readBobGroupId } from '../../plugins/whatsapp-assistant/runtime/host-paths.mjs';
import { hasHostOverrides, linkHost, prepareHost } from '../linux-host.mjs';

function fixture(t) {
  const parent = mkdtempSync(join(tmpdir(), 'wa-'));
  t.after(() => rmSync(parent, { recursive: true, force: true }));
  return join(parent, 'data');
}
test('Linux defaults match the service, macOS keeps its previous location, overrides remain explicit', () => {
  const linux = hostPaths({ home: '/home/demo', platform: 'linux', env: {} });
  assert.equal(linux.appRoot, '/home/demo/.local/share/whatsapp-assistant');
  assert.equal(linux.chromePath, '/usr/bin/google-chrome');
  assert.equal(hasHostOverrides({}), false);
  assert.equal(hasHostOverrides({ WHATSAPP_ASSISTANT_CHROME: '/different/browser' }), true);
  assert.equal(linux.logDir, join(linux.appRoot, 'logs'));
  const mac = hostPaths({ home: '/example', platform: 'darwin', env: {} });
  assert.equal(mac.appRoot, '/example/Library/Application Support/WhatsApp Assistant');
  assert.equal(mac.logDir, '/example/Library/Logs/WhatsApp Assistant');
  const custom = hostPaths({ platform: 'linux', env: { WHATSAPP_ASSISTANT_HOME: '/example', WHATSAPP_ASSISTANT_CHROME: '/bin/browser' } });
  assert.equal(custom.chromePath, '/bin/browser');
  assert.equal(custom.appRoot, '/example');
});
test('Linux provisioning preserves existing keys and creates only private, independent state', t => {
  const dir = fixture(t);
  prepareHost(dir);
  const keys = ['socket.secret', 'automation.hmac.key'].map(name => join(dir, name));
  const values = keys.map(file => readFileSync(file, 'utf8'));
  assert.notEqual(values[0], values[1]);
  prepareHost(dir);
  for (const [i, file] of keys.entries()) {
    assert.equal(statSync(file).mode & 0o777, 0o600);
    assert.equal(readFileSync(file, 'utf8'), values[i]);
  }
  assert.equal(statSync(join(dir, 'session')).mode & 0o777, 0o700);
  assert.equal(existsSync(join(dir, '.authenticated')), false);
  chmodSync(keys[0], 0o644);
  assert.throws(() => prepareHost(dir), /private key/);
});
test('provisioning refuses foreign directories, unsafe keys, and lost automation keys', t => {
  const dir = fixture(t);
  prepareHost(dir);
  const secret = join(dir, 'socket.secret'), key = join(dir, 'automation.hmac.key');
  rmSync(secret);
  symlinkSync(key, secret);
  assert.throws(() => prepareHost(dir));
  rmSync(key);
  writeFileSync(join(dir, 'automation-policy.json'), '{}', { mode: 0o600 });
  assert.throws(() => prepareHost(dir), /matching key/);
  assert.equal(existsSync(key), false);
  chmodSync(dir, 0o755);
  assert.throws(() => prepareHost(dir), /private directory/i);
});
test('pairing needs both success and fresh proof, never replaces an existing link', t => {
  const dir = fixture(t);
  prepareHost(dir);
  const proof = join(dir, '.setup-complete');
  assert.throws(() => linkHost(dir, () => ({ status: 0 })), /not confirmed/);
  assert.throws(() => linkHost(dir, () => ({ status: 1 })), /not confirmed/);
  linkHost(dir, (node, args, settings) => {
    assert.equal(node, process.execPath);
    assert.deepEqual(args.slice(1), ['--setup', '--terminal-qr']);
    assert.equal(settings.cwd, dir);
    writeFileSync(proof, String(Date.now()), { mode: 0o600 });
    return { status: 0 };
  });
  assert.equal(existsSync(proof), false);
  assert.throws(() => linkHost(dir, () => assert.fail('must not link again')), /Existing pairing/);
});
test('a group must be explicitly pinned to a private, valid user-owned file', t => {
  const dir = fixture(t);
  prepareHost(dir);
  const pin = join(dir, 'bob-group.json');
  assert.equal(readBobGroupId(dir), null);
  writeFileSync(pin, JSON.stringify({ bobChatId: '123-456@g.us' }), { mode: 0o600 });
  assert.equal(readBobGroupId(dir), '123-456@g.us');
  writeFileSync(pin, JSON.stringify({ bobChatId: '123@c.us' }));
  assert.throws(() => readBobGroupId(dir));
  chmodSync(pin, 0o644);
  assert.throws(() => readBobGroupId(dir));
});

test('preflight recognizes existing data without opening it or printing identifiers', t => {
  const home = fixture(t);
  const args = { home, uid: 1000, platform: 'linux', arch: 'x64', env: { PATH: '', WSL_DISTRO_NAME: 'private-test' },
    chromeVersion: () => '123.0.0.0', manager: () => true };
  const fresh = inspectHost(args);
  assert.equal(fresh.next, 'complete_host_prerequisites');
  assert.equal(fresh.wsl, true);
  assert.equal(existsSync(home), false);
  const { appRoot } = hostPaths({ home, platform: 'linux', env: {} });
  prepareHost(appRoot);
  const existing = inspectHost(args);
  assert.equal(existing.next, 'inspect_existing_setup');
  assert.equal(existing.existing.host_data, true);
  const output = JSON.stringify(existing);
  for (const value of ['private-test', home, readFileSync(join(appRoot, 'socket.secret'), 'utf8')]) assert.equal(output.includes(value), false);
  assert.equal(inspectHost({ ...args, platform: 'win32' }).next, 'choose_supported_host');
  assert.equal(inspectHost({ ...args, uid: 0 }).missing.includes('unprivileged'), true);
});

if (process.platform === 'linux' && existsSync('/usr/bin/systemd-analyze')) {
  test('systemd accepts both generated service units without starting them', t => {
    const home = fixture(t);
    prepareHost(home);
    const files = ['host', 'tunnel'].map(kind => {
      const { service } = renderService({ kind, platform: 'linux', home, profile: 'whatsapp-dot-status' });
      const file = join(home, 'whatsapp-' + kind + '.service');
      writeFileSync(file, service, { mode: 0o600 });
      return file;
    });
    const check = spawnSync('/usr/bin/systemd-analyze', ['verify', '--man=no', '--generators=no', ...files],
      { encoding: 'utf8', timeout: 10000 });
    assert.equal(check.status, 0, check.stderr);
  });
}
