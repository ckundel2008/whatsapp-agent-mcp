// Generate service files only. Starting, enabling and replacing a service are
// explicit operator actions, so a second client cannot start during setup.
import { homedir } from 'node:os';
import { mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { hostPaths } from '../plugins/whatsapp-assistant/runtime/host-paths.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const xml = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const unitArg = value => '"' + value.replaceAll('\\', '\\\\').replaceAll('"', '\\"').replaceAll('%', '%%').replaceAll('$', () => '$$') + '"';

export function renderService({ kind, platform = process.platform, home = homedir(), node = process.execPath, repo = root, profile }) {
  const linux = platform === 'linux';
  if (!linux && platform !== 'darwin') throw Error('Unsupported host.');
  if (!['host', 'tunnel'].includes(kind) || (!linux && kind === 'host')) throw Error('Use the Mac installer for the host.');
  if (![home, node, repo].every(value => isAbsolute(value) && !/[\u0000-\u001f]/.test(value))) throw Error('Invalid service paths.');
  if (kind === 'tunnel' && !/^whatsapp-dot-[a-z0-9-]{1,40}$/.test(profile)) throw Error('Select a prepared profile.');
  const args = kind === 'host'
    ? [node, join(repo, 'plugins/whatsapp-assistant/runtime/daemon.mjs')]
    : [node, join(repo, 'online/private-tunnel.mjs'), 'run', '--profile', profile];
  if (linux) {
    const work = kind === 'host' ? hostPaths({ home, platform, env: {} }).appRoot : home;
    const service = [
      '[Unit]', 'Description=WhatsApp Assistant ' + kind,
      ...(kind === 'tunnel' ? ['Wants=whatsapp-host.service', 'After=whatsapp-host.service'] : []),
      '', '[Service]', 'Type=simple', 'UMask=0077', 'WorkingDirectory=' + work.replaceAll('%', '%%'),
      'ExecStart=' + args.map(unitArg).join(' '),
      'Restart=on-failure', 'RestartSec=60', 'TimeoutStopSec=70',
      'StandardOutput=null', 'StandardError=null',
      '', '[Install]', 'WantedBy=default.target', '',
    ].join('\n');
    return { file: join(home, '.config/systemd/user/whatsapp-' + kind + '.service'), service };
  }
  const label = 'local.whatsapp-dot.tunnel';
  const service = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
    '<plist version="1.0"><dict>',
    '<key>Label</key><string>' + label + '</string>',
    '<key>ProgramArguments</key><array>',
    ...args.map(arg => '  <string>' + xml(arg) + '</string>'),
    '</array>', '<key>RunAtLoad</key><true/>',
    '<key>KeepAlive</key><dict><key>SuccessfulExit</key><false/></dict>',
    '<key>ThrottleInterval</key><integer>60</integer>', '<key>Umask</key><integer>63</integer>',
    '<key>StandardOutPath</key><string>/dev/null</string>',
    '<key>StandardErrorPath</key><string>/dev/null</string>', '</dict></plist>', '',
  ].join('\n');
  return { file: join(home, 'Library/LaunchAgents', label + '.plist'), service };
}

async function main() {
  const [kind, profile, ...extra] = process.argv.slice(2);
  if (extra.length || (kind === 'host' && profile)) throw Error('Invalid arguments.');
  const { file, service } = renderService({ kind, profile });
  // A standalone Linux host needs only the frozen runtime. Load the online
  // adapter and its WebSocket dependency only when validating a tunnel.
  if (kind === 'tunnel') {
    const { loadProfile } = await import('./private-tunnel.mjs');
    loadProfile({ profile });
  }
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  writeFileSync(file, service, { mode: 0o600, flag: 'wx' });
  console.log('Created ' + file + '. Service has not been started.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  try { await main(); }
  catch (error) {
    process.stderr.write(error.code === 'EEXIST' ? 'Existing service file preserved. Inspect it before changing profiles.\n'
      : 'Check platform, paths and prepared profile. Usage: node online/service-files.mjs host | tunnel whatsapp-dot-NAME\n');
    process.exitCode = 1;
  }
}
