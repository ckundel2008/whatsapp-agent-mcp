// Read-only preflight for an operator or Dot. Never open sessions, sockets,
// profiles or secret files. Return only version strings, flags and next steps.
import { spawnSync } from 'node:child_process';
import { accessSync, constants, lstatSync, readdirSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { hostPaths } from '../plugins/whatsapp-assistant/runtime/host-paths.mjs';
import { installedChromeVersion } from '../plugins/whatsapp-assistant/runtime/security.mjs';
import { hasHostOverrides } from './linux-host.mjs';

function present(file) {
  try { lstatSync(file); return true; }
  catch (error) {
    // An inaccessible path is not a blank slate.
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

function onPath(name, env) {
  return (env.PATH || '').split(':').filter(isAbsolute).some(dir => {
    try { accessSync(join(dir, name), constants.X_OK); return true; }
    catch { return false; }
  });
}

function hasUserManager(platform, uid) {
  const linux = platform === 'linux';
  const program = linux ? '/usr/bin/systemctl' : '/bin/launchctl';
  const args = linux ? ['--user', 'show', '--property=Version', '--value'] : ['print-disabled', 'gui/' + uid];
  return spawnSync(program, args, { stdio: 'ignore', timeout: 5000 }).status === 0;
}

export function inspectHost({
  home = homedir(), platform = process.platform, arch = process.arch,
  uid = process.getuid?.(), env = process.env, manager = hasUserManager, chromeVersion = installedChromeVersion,
} = {}) {
  const linux = platform === 'linux';
  if (!(linux && arch === 'x64') && !(platform === 'darwin' && ['arm64', 'x64'].includes(arch))) {
    return { platform, arch, next: 'choose_supported_host', supported: false };
  }
  const { appRoot, chromePath } = hostPaths({ home, platform, env: {} });
  const dir = linux ? join(home, '.config/systemd/user') : join(home, 'Library/LaunchAgents');
  // Include earlier or locally named tunnel services without disclosing labels.
  const services = present(dir) ? readdirSync(dir) : [];
  const existing = {
    host_data: present(appRoot),
    host_service: present(join(dir, linux ? 'whatsapp-host.service' : 'de.local.codex-whatsapp-assistant.plist')),
    tunnel_data: present(join(home, '.config/whatsapp-dot-tunnel')),
    tunnel_service: services.some(file => /whatsapp.*tunnel|tunnel.*whatsapp/i.test(file) && file.endsWith(linux ? '.service' : '.plist')),
    custom_paths: hasHostOverrides(env),
  };
  let chrome = null;
  try { chrome = chromeVersion(chromePath, { platform }); } catch { /* Missing or unverifiable. */ }
  const [major, minor] = process.versions.node.split('.').map(Number);
  const checks = {
    unprivileged: Number.isInteger(uid) && uid > 0,
    node: major > 22 || (major === 22 && minor >= 13),
    npm: onPath('npm', env), pnpm: onPath('pnpm', env), chrome: Boolean(chrome),
    user_services: manager(platform, uid),
    default_paths: !existing.custom_paths,
    socket_length: Buffer.byteLength(join(appRoot, 'openwa.sock')) <= (linux ? 107 : 103),
  };
  const missing = Object.keys(checks).filter(key => !checks[key]);
  const next = Object.values(existing).some(Boolean) ? 'inspect_existing_setup'
    : missing.length ? 'complete_host_prerequisites' : 'follow_new_host_guide';
  return { platform, arch, wsl: linux && Boolean(env.WSL_DISTRO_NAME || env.WSL_INTEROP),
    node: process.versions.node, chrome, existing, missing,
    tunnel_client_on_path: onPath('tunnel-client', env), next };
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  try {
    const report = inspectHost();
    console.log(JSON.stringify(report, null, 2));
    if (report.supported === false || report.missing?.length) process.exitCode = 1;
  } catch {
    process.stderr.write('Cannot inspect the existing setup. Check local file permissions before continuing.\n');
    process.exitCode = 1;
  }
}
