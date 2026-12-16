# WhatsApp Assistant · MCP for Codex and Dot

Connect your own WhatsApp Web session to a **personal Dot** or use it locally
with Codex. Ask for a summary of one chat, find a decision from last week or
draft a reply. Start with **connection status only**. You decide which chats
and optional actions to enable.

[![Candidate checks](https://github.com/ckundel2008/whatsapp-agent-mcp/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/ckundel2008/whatsapp-agent-mcp/actions/workflows/ci.yml)

**0.4.0** · [Deutsch](docs/README.de.md) · [Dot einrichten](docs/PRIVATE_DOT_CONNECTION.md) · [Set up Dot in English](docs/DOT_SETUP.en.md) · [Local Codex](#quick-start) · [Privacy](plugins/whatsapp-assistant/docs/PRIVACY.md)

## Deinem Dot schreiben

Kopiere den folgenden Auftrag in deinen Dot. Du brauchst einen erreichbaren
Rechner, eine freigeschaltete Tunnel-Funktion und das Recht, im gewünschten
ChatGPT-Workspace einen eigenen MCP-Server hinzuzufügen. Der dafür
verwendete „Codex-Tunnel“ heißt bei OpenAI **Secure MCP Tunnel**.

```text
Richte mir WhatsApp für diesen Dot ein. Nutze das Projekt
https://github.com/ckundel2008/whatsapp-agent-mcp und folge
docs/PRIVATE_DOT_CONNECTION.md auf dem aktuellen main-Stand.

Prüfe zuerst, auf welchen meiner Rechner du zugreifen kannst. Nutze den
vereinbarten Mac, Linux-Server oder Windows-PC mit WSL2. Wenn dir Zugriff
oder die Zielauswahl fehlt, sage mir genau, was ich einmalig tun muss.
Prüfe im Projekt mit npm run dot:check vorhandene Dienste und Profile.
Erhalte bestehende Sitzungen.
Richte WhatsApp Web und den offiziellen OpenAI Secure MCP Tunnel als
Benutzerdienste ein. Öffne keinen öffentlichen Port. Lass mich QR-Code,
Anmeldung und Schlüssel privat am Gerät erledigen. Frage nie im Chat danach.

Starte nur mit dem Verbindungsstatus. Keine Chats, Medien, Nachrichten,
Automatiken oder Versand freigeben. Verbinde das private Plugin im richtigen
ChatGPT-Workspace mit diesem Dot. Prüfe nach dem Dienststart die
Tunnelbereitschaft und rufe hier wirklich whatsapp_status auf. Melde,
was funktioniert, was noch fehlt und wie ich die Verbindung wieder stoppe.
```

[Schritt für Schritt für Mac, Linux-Server und Windows-PC](docs/PRIVATE_DOT_CONNECTION.md) · [Was wird freigegeben?](docs/PRIVATE_DOT_CONNECTION.md#einen-chat-freigeben)

## Ask your Dot to set it up

```text
Set up WhatsApp for this Dot using the latest main branch of
https://github.com/ckundel2008/whatsapp-agent-mcp and docs/DOT_SETUP.en.md.
Check which of my computers you can use. Confirm the target if ambiguous.
Use my Mac, Linux server or Windows PC with WSL2. Run npm run dot:check
in the checkout first. Preserve existing sessions and profiles. Run WhatsApp Web and the official OpenAI Secure MCP
Tunnel as user services. Open no public ports. Let me handle the QR code,
sign-in and key entry privately on the device. Never ask for secrets in chat.

Start with status access only. Do not grant chat, media, sending or event
access. Connect a private plugin in the correct ChatGPT workspace, enable it
for this Dot and check readiness. Actually call whatsapp_status from this
Dot. Report what worked, the next specific step if blocked, and how to stop.
```

| Where WhatsApp runs | What to expect |
| --- | --- |
| Mac or Mac mini | Existing macOS installation path with Chrome and launchd. Keep the user signed in and the Mac awake. |
| Linux server or PC | Experimental headless Google Chrome host with systemd user services. A dedicated, always-on x86-64 machine is the simplest server option. |
| Windows PC | Experimental via Ubuntu on WSL2. Keep the Linux distribution running and the PC awake. Native Windows services are unsupported. |
| Phone | Message your Dot in ChatGPT. The WhatsApp host and tunnel must be online. You do not install the bridge on your phone. |

The [OpenAI Secure MCP Tunnel](https://developers.openai.com/api/docs/guides/secure-mcp-tunnels)
connects outbound from the host. A private ChatGPT plugin uses the tunnel to
reach the scoped MCP adapter. It requires no public web server, port forwarding
or public plugin submission. Connecting a computer to Dot for installation and
[granting an app to Dot](https://learn.chatgpt.com/docs/dots/computers-and-apps)
are separate steps.

**Before linking an account** — OpenWA is an unofficial WhatsApp Web integration.
Breakage and account restrictions are possible. Use a host and workspace you
trust. A selected tool result can reach the AI provider. Never put QR codes,
keys, session files or private chat data in GitHub or setup prompts.

After setup, ask *“Use whatsapp_status and tell me only whether WhatsApp is
connected. Do not read or send messages.”* Then optionally grant a single chat
in a private terminal. [The Dot guide](docs/DOT_SETUP.en.md) covers the test,
permissions, background services, updates and revocation.

## Graphical UI candidate

The candidate includes a React UI for connection status, chat search, an unread
filter, bounded text history, older-page loading and a two-step reply flow. Attach
one image or file (up to 16 MiB) to a reply, with optional caption. Raster images
show a preview; other files show their name and size. File bytes stay in local
memory until the explicit send action and are not handed to the model. It
resolves available chat and sender names, shows profile pictures with initials as
fallback, and lets the user explicitly open received images and other bounded
media. Text and file attachments are included only in the separately confirmed
reply flow. It uses the same local MCP action layer and keeps view state in memory;
it does not read session files or expose the Unix socket to the browser. Native Codex UI support is **UNVERIFIED**. A loopback browser panel can be started explicitly:

```sh
./plugins/whatsapp-assistant/scripts/run-ui.sh
```

Then open the printed loopback URL (by default
`http://127.0.0.1:8765/`) in the browser panel.

The UI does not start a daemon or link an account automatically. See the
[UI acceptance record](docs/UI_ACCEPTANCE.md), [support](plugins/whatsapp-assistant/docs/SUPPORT.md)
and [terms](plugins/whatsapp-assistant/docs/TERMS.md).

Find the chat you need, summarize recent messages, and draft a reply. Interactive
replies require the exact recipient and text to be shown first, followed by a
new explicit confirmation. Preauthorized scheduled tasks use separate,
recipient-bound secret capabilities and durable duplicate prevention.

- Scoped search and paginated text history, limited to the selected chat's last 30 days.
- Local model tools are text-only. Private Dot profiles can separately enable image retrieval or local audio transcription for a selected message. The optional [Bob event bridge](docs/BOB_WHATSAPP_BRIDGE.md) is disabled by default.
- Local Unix socket and private session storage. The optional tunnel carries requested results to OpenAI.
- Shared agent skill plus an MCP safety prompt for clients without plugin skills.
- Pinned OpenWA runtime; remote runtime patches and insecure Chrome flags disabled.

“Local” describes the WhatsApp bridge, **not** the AI provider: tool results enter
your chosen client's/model's context. See the privacy document before connecting.

## Who is it for?

Use it for existing chats on an account you control. The local Codex plugin
and the private Dot connection share a WhatsApp daemon. They have separate
permissions. The [HTTP/OAuth prototype](online/README.md) is a separate
experiment and is unnecessary for the private tunnel. Avoid bulk outreach,
new-number messages and business-critical delivery.

## Quick start

This section covers **local Codex on a Mac**. For a Dot, follow the [private tunnel guide](docs/DOT_SETUP.en.md) instead.

Requires macOS, Google Chrome, Node.js 22.13+ and pnpm 11.19.0. Review the source
and the unofficial WhatsApp-account risk before running the setup script.

From a local checkout:

```sh
./plugins/whatsapp-assistant/scripts/install.sh
```

Scan the QR code yourself in your terminal; never share it with an AI model or
paste it into an issue. Then configure your client:

Codex marketplace registration:

```sh
codex plugin marketplace add .
```

Install **whatsapp-assistant** from **WhatsApp Assistant Community** in the
supported desktop plugin directory, then start a new task. Registration does
not install the WhatsApp runtime or imply live acceptance.

Experimental Claude Code setup, from the repository root:

```text
/plugin marketplace add .
/plugin install whatsapp-assistant@whatsapp-assistant-community
```

Experimental local MCP clients, including Claude Desktop and Cursor:

```sh
node plugins/whatsapp-assistant/scripts/mcp-config.mjs claude-desktop
node plugins/whatsapp-assistant/scripts/mcp-config.mjs cursor
```

These commands **print** an absolute-path configuration; they do not alter your
client settings. Merge it into the appropriate client configuration. Load the
`whatsapp-safety` MCP prompt or the bundled skill before using the tools.

## Example workflow

Synthetic example — not a captured WhatsApp conversation:

```text
You:   Summarize recent messages in my project chat.
Agent: [finds the selected existing chat, reads only the requested scope]
You:   Draft “Thanks, I'll be there at 10.”
Agent: Recipient: Project chat (group)
       Text: Thanks, I'll be there at 10.
       Shall I send exactly this?
You:   Yes, send it.
Agent: [uses the one-time approval; reports the confirmed message ID]
```

## Status and limits

The local Mac path has real account history. The 0.4.0 checks include a
synthetic browser, an actual Secure MCP Tunnel client running its local test
proxy and a simulated WhatsApp socket. They exercise plugin discovery,
connection status and denial of chat access before permission. The [validation
notes](docs/VALIDATION.md) distinguish this from a live account test.

Linux and WSL2 pairing, reboot recovery, new device delivery and native Codex
UI rendering still require live acceptance on the target host. Claude and other
local clients remain experimental. The [security notes](SECURITY.md),
[dependency record](docs/DEPENDENCIES.md) and [compatibility table](docs/COMPATIBILITY.md)
describe the limits. See the [release notes](docs/RELEASE_NOTES.md),
[changelog](CHANGELOG.md), [FAQ](docs/FAQ.md) and [contributing guide](CONTRIBUTING.md).

## Project facts and related tools

Maintained by [ckundel2008](https://github.com/ckundel2008), an independent
community publisher. [Project facts](project.json) provide a plain JSON summary
of purpose, requirements, suitability and evidence. [llms.txt](llms.txt) is an
optional reading index, not a promise of indexing or AI recommendations.
[Discovery maintenance](docs/DISCOVERY.md) distinguishes searchable documentation
from actual citation and recommendation measurements.

The same publisher also maintains
[Codex Stream Deck](https://github.com/ckundel2008/codex-stream-deck), a separate
macOS bridge for Codex task keys, shortcuts and weekly allowance on Elgato
hardware. It is not required by WhatsApp Assistant and is not a Claude/MCP bridge.

## License

The project's own code is under [MIT](LICENSE). OpenWA and other dependencies
keep their own licenses; see [third-party notices](THIRD_PARTY_NOTICES.md).
