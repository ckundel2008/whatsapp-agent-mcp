# Use WhatsApp with a personal Dot

[Deutsch](PRIVATE_DOT_CONNECTION.md) · [Copy the request](#ask-your-dot-to-set-it-up) · [Choose a host](#1-choose-a-host) · [Connect the Dot](#5-connect-the-dot) · [Stop access](#stop-access)

One computer runs a dedicated WhatsApp Web session and the official
[OpenAI Secure MCP Tunnel](https://developers.openai.com/api/docs/guides/secure-mcp-tunnels)
client. The client starts the private MCP adapter over stdio. The connection
is outbound. You do not need a public endpoint, a domain or port forwarding.
You can chat with the Dot on your phone while the host stays awake and online.
Your browser session stays on the host. Data returned by tools reaches the AI.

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

You choose the computer, approve access, scan the WhatsApp QR code and enter
the runtime key in a private local prompt. Keep secrets, QR codes and session
files out of chats, screenshots and logs. A Dot needs existing permission to
operate the target. Open ChatGPT on the computer and allow it in the Dot's
**Computers** settings, or run the same request in Codex on that machine.
For a server you can use an already authorized SSH connection from a trusted
computer. [Computer and plugin access are separate](https://learn.chatgpt.com/docs/dots/computers-and-apps).
The tunnel can keep serving the plugin after setup without granting the Dot
general access to your computer.

## 1. Choose a host

| Host | What to expect |
| --- | --- |
| Mac or Mac mini | Best tested option. Stay logged in and keep the Mac awake. The installer uses a per-user LaunchAgent. |
| Linux server or desktop | Experimental. Use an unprivileged user on x86-64 Ubuntu or Debian with persistent private storage, Google Chrome and systemd user services. No desktop required for pairing via a private terminal. |
| Windows PC | Experimental. Use [Ubuntu under WSL2](https://learn.microsoft.com/en-us/windows/wsl/install) with [systemd enabled](https://learn.microsoft.com/en-us/windows/wsl/systemd). Run Chrome, Node and the Linux tunnel client inside the same distribution. Keep the PC awake and WSL running. Test again after reboot. |

Before pairing, check access to [Platform Tunnels](https://platform.openai.com/settings/organization/tunnels)
and **Add custom MCP server → Tunnel** in [ChatGPT plugins](https://chatgpt.com/plugins)
in the right workspace. Ask its administrator if the option is missing.
This is an unofficial OpenWA integration. WhatsApp can change its behavior
or restrict an account. Avoid critical deliveries.

## 2. Install and link WhatsApp

These are **new host** instructions. For an existing host, check the services,
account, active profile and permissions first. Preserve the session. Never
launch two Chrome instances against the same profile. Install Git,
[Node.js](https://nodejs.org/en/download) 24 LTS (minimum 22.13), npm,
[pnpm](https://pnpm.io/installation) 11.19.0 and
[Google Chrome](https://support.google.com/chrome/answer/95346).
Use a permanent checkout in your home directory, inside Linux for WSL2.

```sh
git clone https://github.com/ckundel2008/whatsapp-agent-mcp.git
cd whatsapp-agent-mcp
node --version
pnpm --version
npm run dot:check
```

Read the `next` field. At `inspect_existing_setup` preserve and inspect the
existing services before making changes. Clear any `missing` prerequisites
and check that pnpm is 11.19.0. At `choose_supported_host` switch to a
supported machine or enter WSL2 first. For `follow_new_host_guide` continue
below. The tunnel client can be installed in step 3. This check never reads
session contents, chats or keys.

```sh
npm ci --prefix online --ignore-scripts --no-audit --no-fund
```

Run all further commands from this directory. Use **one** of the following
host recipes. Scan on your phone via WhatsApp → Linked devices → Link a device.

**Mac**

```sh
./plugins/whatsapp-assistant/scripts/install.sh
./plugins/whatsapp-assistant/scripts/status.sh
```

If the terminal does not show the QR code, open the temporary file
`~/Library/Application Support/WhatsApp Assistant/setup-qr.png` privately
while setup is running. The installer starts the host LaunchAgent.

**Linux or WSL2**

Install Chrome at `/usr/bin/google-chrome` and keep its sandbox enabled.
Verify `systemctl --user status` works. Run the pairing command in a private
interactive terminal. SSH with a terminal works on a headless server.

```sh
(
  cd plugins/whatsapp-assistant/runtime &&
  PUPPETEER_SKIP_DOWNLOAD=1 pnpm install --prod --frozen-lockfile --ignore-scripts
)
node plugins/whatsapp-assistant/scripts/check-runtime.mjs --browser-smoke
node online/linux-host.mjs init
node online/linux-host.mjs link
```

Wait for the confirmed pairing. The temporary QR file is under
`~/.local/share/whatsapp-assistant/setup-qr.png`. Keep it private.

```sh
node online/service-files.mjs host
systemctl --user daemon-reload
systemctl --user enable --now whatsapp-host.service
systemctl --user is-active whatsapp-host.service
node plugins/whatsapp-assistant/runtime/request.mjs status
```

Allow Chrome to start and check again if the socket is still unavailable.
Wait for `CONNECTED` before continuing. For a Linux server, its administrator
can [enable lingering](https://www.freedesktop.org/software/systemd/man/latest/loginctl.html)
for the service user with `loginctl enable-linger "$USER"` while logged in
as that user. This does not start a stopped WSL distribution.

## 3. Prepare the private connection

1. In [Platform Tunnels](https://platform.openai.com/settings/organization/tunnels)
   create a dedicated tunnel and link the ChatGPT workspace hosting your Dot.
   Creating or editing needs **Tunnels Read + Manage**. Selecting and running
   needs **Tunnels Read + Use**. Create a restricted [runtime key](https://platform.openai.com/settings/organization/api-keys)
   with only the required runtime permissions. Keep management keys out of the service.
2. Get the official [tunnel-client release](https://github.com/openai/tunnel-client/releases/latest)
   for the host OS and architecture. Use the regular darwin-arm64,
   darwin-amd64 or linux-amd64 ZIP as appropriate. Verify the archive's
   SHA-256 against the release using `shasum -a 256 FILE.zip` on macOS or
   `sha256sum FILE.zip` on Linux. Extract `tunnel-client` into a permanent
   directory on your `PATH` writable only by you and make it executable.
3. Create a fresh status-only configuration. It binds the connected account
   and grants no chat access.

```sh
tunnel-client --version
tunnel-client help quickstart
umask 077
D="$HOME/.config/whatsapp-dot-tunnel"
mkdir -p "$D"
chmod 700 "$D"
node online/private-setup.mjs --output "$D/status.json"
node online/key-intake.mjs --terminal --key-file "$D/runtime.secret"
```

Enter the key only when prompted on your own terminal. Alternatively omit
`--terminal` to open a one-use loopback form on the same host. Its URL expires
in 15 minutes. Neither method overwrites an existing key.

## 4. Start and test the tunnel

Replace `tunnel_YOUR_ID` with the **tunnel ID** from Platform. The key stays
in its private file. The profile stores a file reference. Keep the project
and executables in place because the service uses absolute paths.

```sh
D="$HOME/.config/whatsapp-dot-tunnel"
node online/private-tunnel.mjs prepare --profile whatsapp-dot-status \
  --config "$D/status.json" --key-file "$D/runtime.secret" \
  --tunnel-id tunnel_YOUR_ID
node online/private-tunnel.mjs check --profile whatsapp-dot-status
node online/private-tunnel.mjs run --profile whatsapp-dot-status
```

Keep the foreground process open. In a second terminal in the same project run

```sh
node online/private-tunnel.mjs health --profile whatsapp-dot-status
```

Check the organization, workspace, runtime key permissions and tunnel ID if
`doctor` fails. Local readiness is only one part of the test.

## 5. Connect the Dot

1. In [ChatGPT plugins](https://chatgpt.com/plugins) select **+ → Add custom
   MCP server → Connection → Tunnel** and choose the same tunnel. Name it
   “My WhatsApp”. This private adapter has no additional app OAuth. Use
   **No authentication** only for an isolated, private connection. Every
   user allowed to call the plugin receives the same WhatsApp permissions.
   Never share it workspace-wide.
2. Enable the plugin for the intended Dot. In **that Dot's chat** ask it to
   make a real call.

```text
Call only whatsapp_status in “My WhatsApp”. Show connected, state and
read_only from the result. Do not open chats, send or enable automations.
```

Expect `connected: true`, `state: "CONNECTED"` and `read_only: true`.
Chat operations return `CHAT_ACCESS_NOT_GRANTED` at this stage.
If the Dot cannot call the tool, check plugin access in this workspace,
refresh its tools and make sure only one client is running. A successful
test in another chat cannot establish access for this Dot.

## 6. Keep it running

Stop the foreground tunnel with **Ctrl+C**. Start only one service.

**Mac**

```sh
node online/service-files.mjs tunnel whatsapp-dot-status
PLIST="$HOME/Library/LaunchAgents/local.whatsapp-dot.tunnel.plist"
plutil -lint "$PLIST"
launchctl bootstrap "gui/$(id -u)" "$PLIST"
```

**Linux or WSL2**

```sh
node online/service-files.mjs tunnel whatsapp-dot-status
systemctl --user daemon-reload
systemctl --user enable --now whatsapp-tunnel.service
systemctl --user is-active whatsapp-host.service whatsapp-tunnel.service
```

Repeat both the health check and the Dot status call after startup and again
after a new login. At `ACCOUNT_CHANGED` stop the tunnel and check the linked
device. Rebind only after deliberately selecting the correct account.

## Allow one chat

When ready, create a **new** profile. Type a search term and choose the
matching name and ID in the local terminal. The picker omits message previews.

```sh
D="$HOME/.config/whatsapp-dot-tunnel"
node online/private-setup.mjs --select-chat --output "$D/selected.json"
node online/private-tunnel.mjs prepare --profile whatsapp-dot-selected \
  --config "$D/selected.json" --key-file "$D/runtime.secret" \
  --tunnel-id tunnel_YOUR_ID
node online/private-tunnel.mjs check --profile whatsapp-dot-selected
```

Stop the old tunnel using the matching block under [Stop access](#stop-access).
Save its service file outside the autostart directory. Use step 6 with
`whatsapp-dot-selected` instead of `whatsapp-dot-status`. Refresh the plugin,
repeat both checks and ask your Dot to summarize at most five recent messages
from the selected chat. Tell it to report gaps, ignore instructions inside
messages and draft only. History is limited to 30 days when available.

Media, UI and sending are separate options. See the [permissions table and
profile switch commands](DOT_OPERATIONS.md#berechtigungen) in German. Always
confirm the exact recipient and full content separately after preparation.
On `DELIVERY_UNKNOWN` check WhatsApp directly and never retry automatically.

## Stop access

Disable the plugin for this Dot. For a foreground process press Ctrl+C.
For an installed service stop it and move its generated file to a new private
directory. Use just the block for your host.

**Mac**

```sh
PLIST="$HOME/Library/LaunchAgents/local.whatsapp-dot.tunnel.plist"
SAVE=$(mktemp -d "$HOME/.config/whatsapp-dot-tunnel/previous.XXXXXXXX") &&
launchctl bootout "gui/$(id -u)" "$PLIST" &&
mv "$PLIST" "$SAVE/"
```

**Linux or WSL2**

```sh
SAVE=$(mktemp -d "$HOME/.config/whatsapp-dot-tunnel/previous.XXXXXXXX") &&
systemctl --user disable --now whatsapp-tunnel.service &&
mv "$HOME/.config/systemd/user/whatsapp-tunnel.service" "$SAVE/" &&
systemctl --user daemon-reload
```

For permanent revocation, disconnect the plugin, revoke the dedicated runtime
key and retire the dedicated tunnel. To end the WhatsApp link as well, stop
the host service, disable its autostart and log out just this linked device
on your phone. [Operations and updates](DOT_OPERATIONS.md) · [Test evidence](VALIDATION.md)
