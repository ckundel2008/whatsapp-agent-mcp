import assert from "node:assert/strict";
import test from "node:test";
import { connectTransport } from "../web/src/transport.mjs";
import { WhatsAppController, UI_NAMES } from "../web/src/controller.mjs";

test("known pre-send failure stays distinct from uncertain dispatch", async () => {
  const originalDocument = globalThis.document, originalFetch = globalThis.fetch;
  try {
    globalThis.document = { querySelector: () => ({ content: "csrf" }) };
    globalThis.fetch = async () => ({ ok: false, status: 409, json: async () => ({ error: { code: "WHATSAPP_MEDIA_SEND_UNAVAILABLE" } }) });
    const transport = await connectTransport();
    await assert.rejects(transport.call("send", {}), (error) => error.code === "WHATSAPP_MEDIA_SEND_UNAVAILABLE");
    const chat = { chat_id: "synthetic@g.us", title: "Fixture", chat_type: "group", can_send: true };
    let sends = 0;
    const controller = new WhatsAppController({ call: async (name, args) => {
      if (name === UI_NAMES.messages) return { chat, messages: [], history_complete: true, next_cursor: null };
      if (name === UI_NAMES.prepare) return { ...args, approval_id: "id", expires_at: new Date(Date.now() + 60000).toISOString() };
      if (name === UI_NAMES.send) { sends++; return transport.call(name, args); }
    } });
    controller.select(chat); await new Promise((resolve) => setImmediate(resolve));
    controller.setDraft("fixture"); await controller.prepare(); await controller.send();
    assert.equal(sends, 1); assert.equal(controller.state.sendUnknown, false);
    assert.match(controller.state.error, /nicht kompatibel/); assert.equal(controller.state.draft, "fixture");
  } finally { globalThis.document = originalDocument; globalThis.fetch = originalFetch; }
});
