import { existsSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { hostPaths } from '../plugins/whatsapp-assistant/runtime/host-paths.mjs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { callDaemon } from '../plugins/whatsapp-assistant/mcp/server.mjs';
import { readPrivateJson, writeNewPrivateJson } from './config.mjs';

const MAX_CHAT_IDS = 100;
const MAX_CHAT_ID_LENGTH = 256;
const { appRoot: DEFAULT_HOME } = hostPaths();
export const DEFAULT_OUTPUT = path.join(DEFAULT_HOME, 'private-mcp.json');

function fail(message) {
  throw new Error(message);
}

function validateChatIds(chatIds) {
  if (!Array.isArray(chatIds) || chatIds.length > MAX_CHAT_IDS) fail('Invalid chat selection.');
  const seen = new Set();
  for (const id of chatIds) {
    if (typeof id !== 'string' || id.length === 0 || id.length > MAX_CHAT_ID_LENGTH || id.trim() !== id || !id.trim()) {
      fail('Invalid chat selection.');
    }
    if (seen.has(id)) fail('Duplicate chat selection.');
    seen.add(id);
  }
  return [...chatIds];
}

function validateOutput(output) {
  if (typeof output !== 'string' || !path.isAbsolute(output) || output.length === 0) {
    fail('Output must be an absolute path.');
  }
  return output;
}

function accountFingerprint(status) {
  if (!status || status.connected !== true || typeof status.account_fingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(status.account_fingerprint)) {
    fail('A connected account with a valid fingerprint is required.');
  }
  return status.account_fingerprint;
}

/**
 * Create a new private read-only MCP configuration after binding it to the
 * currently connected local WhatsApp account. The dispatcher is injectable
 * solely to keep this operation testable without touching a real account.
 */
export async function setupPrivateMcp({ output = DEFAULT_OUTPUT, chatIds = [], allChats = false, allowSending = false, allowUi = false, allowImages = false, allowAudio = false, selectedAccount, dispatch = callDaemon } = {}) {
  const target = validateOutput(output);
  const allowedChatIds = validateChatIds(chatIds);
  if (typeof allChats !== 'boolean' || typeof allowSending !== 'boolean' || (allChats && allowedChatIds.length) || (allowSending && !allChats && !allowedChatIds.length)) fail('Choose an explicit chat scope before enabling sends.');
  if (typeof dispatch !== 'function') fail('Invalid status dispatcher.');
  if (typeof allowUi !== 'boolean' || (allowUi && !allChats && !allowedChatIds.length)) fail('UI requires an explicit chat scope.');

  if (typeof allowImages !== 'boolean' || typeof allowAudio !== 'boolean' || ((allowImages || allowAudio) && !allChats && !allowedChatIds.length)) fail('Media requires an explicit chat scope.');

  // This is the only daemon operation. It does not start, send, list, or read.
  const status = await dispatch('uiStatus', {});
  const expectedAccountFingerprint = accountFingerprint(status);
  if (selectedAccount !== undefined && expectedAccountFingerprint !== selectedAccount) fail('Account changed while selecting.');
  const config = { allowedChatIds, expectedAccountFingerprint, ...(allChats ? { allowAllChats: true } : {}), ...(allowSending ? { allowSending: true } : {}), ...(allowUi ? { allowUi: true } : {}), ...(allowImages ? { allowImages: true } : {}), ...(allowAudio ? { allowAudio: true } : {}) };

  // wx/O_EXCL in writeNewPrivateJson makes creation fail safely for existing
  // files and symlinks; read it back through the same private-file checks.
  writeNewPrivateJson(target, config);
  const saved = readPrivateJson(target);
  if (saved.expectedAccountFingerprint !== expectedAccountFingerprint ||
      !Array.isArray(saved.allowedChatIds) ||
      saved.allowedChatIds.length !== allowedChatIds.length ||
      saved.allowedChatIds.some((id, index) => id !== allowedChatIds[index]) ||
      (saved.allowAllChats === true) !== allChats || (saved.allowSending === true) !== allowSending || (saved.allowUi === true) !== allowUi ||
      (saved.allowImages === true) !== allowImages || (saved.allowAudio === true) !== allowAudio) {
    fail('Private MCP configuration readback failed.');
  }
  return Object.freeze({ success: true, count: allowedChatIds.length, ...(allChats ? { all_chats: true } : {}), ...(allowSending ? { sends_require_confirmation: true } : {}) });
}

// This local-only picker never puts chat IDs in shell arguments or agent logs.
// Check the account before displaying the result and again before writing.
export async function selectChat({ ask, dispatch = callDaemon }) {
  const clean = value => String(value ?? '').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ').slice(0, 256);
  const search = (await ask('Chatname oder Suchbegriff (leer = abbrechen) → ')).trim();
  if (!search || search.length > 200) fail('Invalid chat search.');
  const selectedAccount = accountFingerprint(await dispatch('uiStatus', {}));
  let cursor;
  do {
    const page = await dispatch('listChats', { search, limit: 10, include_preview: false, ...(cursor ? { cursor } : {}) });
    if (accountFingerprint(await dispatch('uiStatus', {})) !== selectedAccount) fail('Account changed while selecting.');
    if (!Array.isArray(page?.chats) || !page.chats.length || page.chats.length > 10) fail('No matching chat.');
    const labels = page.chats.map((chat, i) => (i + 1) + '. ' + clean(chat.title) + ' (' + clean(chat.chat_id) + ')');
    const chosen = (await ask(labels.join('\n') + '\nNummer wählen' + (page.next_cursor ? ', n = weiter' : '') + ', leer = abbrechen → ')).trim();
    if (chosen === 'n' && page.next_cursor) { cursor = page.next_cursor; continue; }
    if (!/^(?:[1-9]|10)$/.test(chosen) || !page.chats[Number(chosen) - 1]) fail('No chat selected.');
    return { selectedAccount, chatIds: validateChatIds([page.chats[Number(chosen) - 1].chat_id]) };
  } while (cursor);
  fail('No chat selected.');
}

function parseArgs(args) {
  let output = DEFAULT_OUTPUT;
  let outputSeen = false;
  let allChats = false, allowSending = false, allowUi = false, allowImages = false, allowAudio = false;
  const chatIds = [];
  let interactive = false;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--select-chat' && !interactive) { interactive = true; continue; }
    if (arg === '--all-chats' && !allChats) { allChats = true; continue; }
    if (arg === '--allow-send' && !allowSending) { allowSending = true; continue; }
    if (arg === '--allow-ui' && !allowUi) { allowUi = true; continue; }
    if (arg === '--allow-images' && !allowImages) { allowImages = true; continue; }
    if (arg === '--allow-audio' && !allowAudio) { allowAudio = true; continue; }
    if (arg === '--output') {
      if (outputSeen || index + 1 >= args.length) fail('Usage: node private-setup.mjs [--output ABS_PATH] [--chat CHAT_ID ...]');
      outputSeen = true;
      output = args[++index];
      continue;
    }
    if (arg === '--chat') {
      if (index + 1 >= args.length) fail('Usage: node private-setup.mjs [--output ABS_PATH] [--chat CHAT_ID ...]');
      chatIds.push(args[++index]);
      continue;
    }
    fail('Usage: node private-setup.mjs [--output ABS_PATH] [--chat CHAT_ID ...]');
  }
  if (interactive && (allChats || chatIds.length)) fail('Choose either --select-chat or a fixed scope.');
  return { output, chatIds, allChats, allowSending, allowUi, allowImages, allowAudio, interactive };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.interactive) {
    if (!process.stdin.isTTY || !process.stdout.isTTY) fail('Use a private terminal.');
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    try { Object.assign(options, await selectChat({ ask: prompt => rl.question(prompt) })); }
    finally { rl.close(); }
  }
  const result = await setupPrivateMcp(options);
  process.stdout.write(`${JSON.stringify(result)}\n`);
}

if (process.argv[1] && existsSync(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(() => {
    process.stderr.write('Private MCP setup failed.\n');
    process.exitCode = 1;
  });
}
