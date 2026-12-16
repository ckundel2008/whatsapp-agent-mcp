// Optional end-to-end check with the official client's local, in-memory proxy.
// All files, credentials, the Unix socket and WhatsApp responses are synthetic.
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { isAbsolute, join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { hostPaths } from '../plugins/whatsapp-assistant/runtime/host-paths.mjs';

const binary = process.argv[2];
if (!binary || !isAbsolute(binary)) throw Error('Pass the absolute path to the official tunnel-client binary.');
const temporary = mkdtempSync('/tmp/wa-dot-');
const home = realpathSync(temporary);
const { appRoot } = hostPaths({ home, env: {} });
const profile = 'whatsapp-dot-synthetic';
const profileDir = join(home, '.config/whatsapp-dot-tunnel/profiles');
const config = join(home, 'status only.json');
const key = join(home, 'dummy.secret');
const urlFile = join(home, 'endpoint.json');
const env = { HOME: home, PATH: process.env.PATH, TMPDIR: home };
const cli = fileURLToPath(new URL('./private-tunnel.mjs', import.meta.url));
const socketSecret = randomBytes(32).toString('hex');
const fingerprint = 'a'.repeat(64);
let requests = 0, proxy;
const client = new Client({ name: 'local-tunnel-smoke', version: '1.0.0' });
const server = createServer(socket => {
  let data = '';
  socket.on('data', chunk => {
    data += chunk;
    if (!data.includes('\n')) return;
    const request = JSON.parse(data);
    assert.equal(request.method, 'uiStatus');
    assert.equal(request.secret, socketSecret);
    requests++;
    socket.end(JSON.stringify({ id: request.id, result: { connected: true, state: 'CONNECTED',
      account_fingerprint: fingerprint, account: 'private-test-identifier' } }) + '\n');
  });
});
try {
  mkdirSync(appRoot, { recursive: true, mode: 0o700 });
  writeFileSync(join(appRoot, 'socket.secret'), socketSecret, { mode: 0o600 });
  writeFileSync(config, JSON.stringify({ allowedChatIds: [], expectedAccountFingerprint: fingerprint }), { mode: 0o600 });
  writeFileSync(key, 'sk-' + 'SYNTHETIC'.repeat(4), { mode: 0o600 });
  server.listen(join(appRoot, 'openwa.sock'));
  await once(server, 'listening');
  execFileSync(process.execPath, [cli, 'prepare', '--client', binary, '--config', config, '--key-file', key,
    '--tunnel-id', 'tunnel_' + '2'.repeat(32), '--profile', profile], { env, stdio: 'pipe', timeout: 10000 });
  proxy = spawn(binary, ['dev', 'proxy', '--profile', profile, '--profile-dir', profileDir,
    '--url-file', urlFile, '--duration', '40s', '--health-url-file', join(profileDir, profile + '.health')],
    { env, stdio: 'ignore' });
  for (let i = 0; i < 150 && !existsSync(urlFile) && proxy.exitCode === null; i++) await wait(100);
  if (!existsSync(urlFile)) throw Error('Local proxy did not start. Check tunnel-client dev proxy --help.');
  const url = new URL(JSON.parse(readFileSync(urlFile, 'utf8')).mcp_url);
  assert.equal(url.hostname, '127.0.0.1');
  assert.equal(url.protocol, 'http:');
  execFileSync(process.execPath, [cli, 'health', '--profile', profile], { env, stdio: 'pipe', timeout: 5000 });
  await client.connect(new StreamableHTTPClientTransport(url));
  const tools = await client.listTools();
  assert.deepEqual(tools.tools.map(tool => tool.name), ['whatsapp_status', 'whatsapp_list_chats', 'whatsapp_read_messages']);
  const status = await client.callTool({ name: 'whatsapp_status', arguments: {} });
  assert.deepEqual(status.structuredContent, { connected: true, state: 'CONNECTED', read_only: true });
  assert.doesNotMatch(JSON.stringify(status), /private-test-identifier|account_fingerprint/);
  const blocked = await client.callTool({ name: 'whatsapp_list_chats', arguments: {} });
  assert.equal(blocked.structuredContent?.code, 'CHAT_ACCESS_NOT_GRANTED');
  assert.equal(requests, 1);
  console.log('Local tunnel passed: readiness, MCP discovery, synthetic status, no identifiers, no chat or send access.');
} finally {
  await client.close().catch(() => {});
  if (proxy && proxy.exitCode === null && proxy.signalCode === null) {
    const stopped = once(proxy, 'exit');
    proxy.kill('SIGTERM');
    await stopped;
  }
  server.close();
  rmSync(temporary, { recursive: true, force: true });
}
