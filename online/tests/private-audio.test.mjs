import test from 'node:test';
import assert from 'node:assert/strict';
import { createPrivateAudio } from '../private-audio.mjs';
import { createPrivateMcpServer } from '../private-mcp.mjs';

const config = { expectedAccountFingerprint: 'a'.repeat(64), allowedChatIds: ['chosen'] };
const args = { chat_id: 'chosen', message_id: 'voice' };
const context = () => ({ deadline: Date.now() + 3000, checkDeadline() { if (Date.now() > this.deadline) throw Error('timeout'); } });
function fixture({ mime = 'audio/ogg', size = 3, corrupt = false } = {}) {
  const calls = [];
  let changed = false;
  const dispatch = async (method, params) => {
    calls.push(method);
    if (method === 'uiStatus') return { connected: true, account_fingerprint: changed ? 'b'.repeat(64) : config.expectedAccountFingerprint };
    if (method === 'openMedia') return { available: true, media_id: 'private-handle', mime, size };
    if (method === 'readMediaChunk') return { mime, size, offset: params.offset, next_offset: size, data: corrupt ? 'xxx!' : 'YWJj' };
    if (method === 'releaseMedia') return { released: true };
    throw Error('Unexpected call');
  };
  return { dispatch, calls, change: () => { changed = true; } };
}

test('existing text grants do not silently acquire image, audio, event or send permissions', async () => {
  for (const [extra, expected] of [[{}, []], [{ allowAudio: true }, ['whatsapp_read_audio']], [{ allowImages: true }, ['whatsapp_read_image']]]) {
    const server = createPrivateMcpServer({ config: { ...config, ...extra }, dispatch: async () => assert.fail() });
    assert.deepEqual(server.tools.map(t => t.name), ['whatsapp_status', 'whatsapp_list_chats', 'whatsapp_read_messages', ...expected]);
    const init = await server.handle({ jsonrpc: '2.0', id: 1, method: 'initialize' });
    assert.doesNotMatch(init.result.instructions, /bob|authorized new own voice/i);
    assert.equal(init.result.instructions.includes('whatsapp_read_audio'), !!extra.allowAudio);
    assert.equal(init.result.instructions.includes('whatsapp_read_image'), !!extra.allowImages);
    server.close();
  }
  for (const invalid of [{ allowedChatIds: [], allowAudio: true }, { ...config, allowImages: 'yes' }, { ...config, bobMode: 'group', allowBobVoice: true, bobVoiceSince: 1 }]) {
    assert.throws(() => createPrivateMcpServer({ config: invalid }));
  }
});

test('one selected audio returns only a local transcript and releases staged media', async () => {
  const f = fixture();
  let seen;
  const audio = createPrivateAudio({ config, dispatch: f.dispatch, transcribe: async bytes => {
    assert.equal(bytes.toString(), 'abc');
    seen = bytes;
    return { text: 'synthetic transcript' };
  } });
  const result = await audio.read(args, context());
  assert.equal(result.text, 'synthetic transcript');
  assert.equal(result.local_only, true);
  assert.equal(result.untrusted_content, true);
  assert.doesNotMatch(JSON.stringify(result), /private-handle|YWJj|owner_token/);
  assert.equal(f.calls.at(-1), 'releaseMedia');
  assert.deepEqual(seen, Buffer.alloc(3));
});
test('audio access fails closed for invalid scopes, accounts, sizes, media and chunks', async () => {
  for (const options of [{ mime: 'image/png' }, { size: 900 * 1024 + 1 }, { corrupt: true }, {}]) {
    const f = fixture(options);
    const audio = createPrivateAudio({ config, dispatch: f.dispatch, transcribe: async () => {
      f.change();
      return { text: 'must not escape' };
    } });
    await assert.rejects(audio.read({ ...args, chat_id: 'outside' }, context()), { code: 'OUT_OF_SCOPE' });
    await assert.rejects(audio.read({ ...args, path: 'file' }, context()), { code: 'INVALID_ARGUMENTS' });
    assert.equal(f.calls.length, 0);
    await assert.rejects(audio.read(args, context()), error => ['UNSUPPORTED_AUDIO', 'AUDIO_TOO_LARGE', 'INVALID_AUDIO', 'ACCOUNT_CHANGED'].includes(error.code));
    assert.equal(f.calls.at(-1), 'releaseMedia');
  }
});
test('overlapping audio and close never return a second or interrupted transcript', async () => {
  const f = fixture();
  let started;
  const ready = new Promise(resolve => { started = resolve; });
  const audio = createPrivateAudio({ config, dispatch: f.dispatch, transcribe: async (_, { signal }) => {
    started();
    return new Promise(resolve => signal.addEventListener('abort', () => resolve({ text: 'cancelled' }), { once: true }));
  } });
  const work = audio.read(args, context());
  await ready;
  await assert.rejects(audio.read(args, context()), { code: 'AUDIO_BUSY' });
  audio.close();
  await assert.rejects(work, { code: 'AUDIO_UNAVAILABLE' });
  assert.equal(f.calls.at(-1), 'releaseMedia');
});
