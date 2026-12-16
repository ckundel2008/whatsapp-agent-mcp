// Bootstrap the Linux host without launchd, system-wide writes or a public port.
import { randomBytes } from 'node:crypto';
import { accessSync, closeSync, constants, fstatSync, lstatSync, mkdirSync, openSync, readFileSync, realpathSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { hostPaths } from '../plugins/whatsapp-assistant/runtime/host-paths.mjs';
import { installedChromeVersion } from '../plugins/whatsapp-assistant/runtime/security.mjs';
import { createAutomationPolicyStore } from '../plugins/whatsapp-assistant/runtime/automation-policy.mjs';

const runtime = fileURLToPath(new URL('../plugins/whatsapp-assistant/runtime/', import.meta.url));
function present(file) {
  try { lstatSync(file); return true; }
  catch (error) { if (error.code === 'ENOENT') return false; throw error; }
}

function ensureKey(file) {
  if (!present(file)) writeFileSync(file, randomBytes(32).toString('hex'), { mode: 0o600, flag: 'wx' });
  const fd = openSync(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.uid !== process.getuid() || (stat.mode & 0o077) || stat.size > 128 ||
        !/^[0-9a-f]{64}$/.test(readFileSync(fd, 'utf8').trim())) throw Error('Invalid private key file.');
  } finally { closeSync(fd); }
}

export function prepareHost(appRoot) {
  // Avoid truncated Unix socket names. The MCP client must derive this same path.
  if (Buffer.byteLength(join(appRoot, 'openwa.sock')) > 107) throw Error('Home directory path too long for a Linux socket.');
  for (const dir of [appRoot, join(appRoot, 'session')]) {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const stat = lstatSync(dir);
    if (!stat.isDirectory() || stat.uid !== process.getuid() || (stat.mode & 0o077)) throw Error('Private directory required (0700).');
  }
  const policyPath = join(appRoot, 'automation-policy.json');
  const journalPath = join(appRoot, 'automation-deliveries.json');
  const key = join(appRoot, 'automation.hmac.key');
  if (!present(key) && (present(policyPath) || present(journalPath))) throw Error('Existing automation state has no matching key.');
  ensureKey(key);
  ensureKey(join(appRoot, 'socket.secret'));
  createAutomationPolicyStore({ policyPath, journalPath, hmacKey: { path: key, encoding: 'hex' } });
}

export function linkHost(appRoot, run = spawnSync) {
  const marker = join(appRoot, '.authenticated');
  const proof = join(appRoot, '.setup-complete');
  if (present(marker) || present(join(appRoot, 'openwa.sock')) || present(proof)) {
    throw Error('Existing pairing, socket or setup proof. Stop and inspect the existing host first.');
  }
  const result = run(process.execPath, [join(runtime, 'daemon.mjs'), '--setup', '--terminal-qr'],
    { stdio: 'inherit', cwd: appRoot });
  if (result.status !== 0 || !present(proof)) throw Error('Pairing was not confirmed.');
  const stat = lstatSync(proof);
  if (!stat.isFile() || stat.uid !== process.getuid() || (stat.mode & 0o077) || stat.size > 32 ||
      !/^\d{13}\n?$/.test(readFileSync(proof, 'utf8'))) throw Error('Invalid pairing proof.');
  renameSync(proof, marker);
}

export function hasHostOverrides(env) {
  return ['WHATSAPP_ASSISTANT_HOME', 'WHATSAPP_ASSISTANT_SOCKET', 'WHATSAPP_ASSISTANT_SECRET_FILE',
    'WHATSAPP_ASSISTANT_CHROME'].some(key => Boolean(env[key]));
}

function main() {
  process.umask(0o077);
  const action = process.argv[2];
  if (!['init', 'link'].includes(action) || process.argv.length !== 3) throw Error('Usage: node online/linux-host.mjs init|link');
  if (process.platform !== 'linux' || process.getuid() === 0) throw Error('Use an unprivileged Linux user or WSL2 user.');
  if (hasHostOverrides(process.env)) {
    throw Error('Use standard paths so the tunnel and service find the same host.');
  }
  const { appRoot, chromePath } = hostPaths();
  accessSync(chromePath, constants.X_OK);
  installedChromeVersion(chromePath);
  prepareHost(appRoot);
  if (action === 'init') {
    console.log('Private host state and Chrome verified. Pairing has not been started.');
    return;
  }
  console.log('Scan the QR privately on this host. A temporary copy is available under ~/.local/share/whatsapp-assistant/setup-qr.png.');
  linkHost(appRoot);
  console.log('Pairing confirmed. Start the user service next.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  try { main(); }
  catch (error) {
    const message = error.code === 'ENOENT' ? 'Check the Chrome executable and runtime installation.' :
      error.code ? 'Check host files, owner and permissions.' : error.message;
    process.stderr.write('Linux setup stopped. ' + message + '\n');
    process.exitCode = 1;
  }
}
