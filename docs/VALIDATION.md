# Validation

## 0.4.0 · 2026-12-16

The local Mac checks cover a clean web and online install, local and online
Node suites, browser interactions against synthetic data, frozen runtime
installation with pnpm 11.19.0 and verification of the installer's actual
copy list in a separate directory. Run from the repository root with Node 24.

```sh
npm ci --prefix online --ignore-scripts --no-audit --no-fund
npm ci --prefix plugins/whatsapp-assistant/web --ignore-scripts --no-audit --no-fund
npm run ui:build
npm test
npm run online:test
npm run online:demo
npm run ui:test
npm run check
```

The browser suite uses Chrome on macOS or the configured Playwright Chromium
in CI. See [runtime dependency verification](DEPENDENCIES.md) for frozen
installation and audits. Local listener tests need permission to open
temporary Unix sockets and loopback ports.

### Check a server before pairing

After the frozen runtime install, run
`node plugins/whatsapp-assistant/scripts/check-runtime.mjs --browser-smoke`.
This optional check starts the installed Chrome through the pinned Puppeteer
stack using a fresh temporary profile. It loads an inline test page, checks
the browser flags and pipe, then closes the browser and removes the profile.
It never opens WhatsApp. If Chrome cannot start, fix the installation and
sandbox support before attempting pairing.

### Test a real tunnel client without WhatsApp

Use the official [client release](https://github.com/openai/tunnel-client/releases/latest)
for the current OS, verify its archive and pass the absolute executable path.

```sh
node online/tunnel-smoke.mjs "$(command -v tunnel-client)"
```

Tested with the official macOS arm64 client 0.0.23. The test creates a
temporary home, a simulated WhatsApp socket and a dummy key. It uses the
client's local development proxy and the MCP SDK to check discovery,
readiness, status and denial of chat access. It does not enroll a tunnel,
link a phone, use a real runtime key or contact a user conversation.

### Scope of the live check

A fresh status-only instance of the private adapter queried an already
connected Mac WhatsApp service. Only `connected`, `state` and `read_only`
were returned. No chat was opened, no message was sent and the running
services and profiles were left in place. A separate local audio check
used synthesized German speech with FFmpeg and whisper.cpp. It confirmed
recognizable text and cleanup of the temporary audio files.

Real Linux or WSL2 pairing, reboot recovery, message delivery and the whole
path from a newly configured Dot remain host-specific acceptance steps.
For a real setup, confirm local readiness and then call `whatsapp_status`
in the desired Dot. See [English](DOT_SETUP.en.md) or
[German](PRIVATE_DOT_CONNECTION.md).

## Historical local validation — 2026-09-16

Candidate: 0.2.0. Environment: macOS arm64, Node.js 22.13.0 / 24.20.0,
pnpm 11.19.0. Node 22.13 was downloaded into the ignored validation directory
from nodejs.org and matched its official SHA-256; no global runtime was changed.
Original source and installed personal plugin/runtime were not changed. During
local validation, no commit, remote, upload, daemon restart, account login,
WhatsApp read or real send occurred. The user subsequently authorized GitHub
source-candidate publication; that does not replace live acceptance.

## Follow-up checks and corrections

The published d2d621e source received an independent standard static security
audit covering all 62 tracked files, with separate architecture and startup-
boundary reviews. No new reportable vulnerability was established. Installed
dependencies/private state/live accounts were excluded; this is not exhaustive
security or authenticated client acceptance.

Synthetic follow-up QA reproduced two operational failures: launchd plist
generation failed for a path containing `&`/`<`, and MCP ignored the selected
app root for socket/secret defaults. Correct XML plus sed escaping and consistent
MCP/CLI path selection address them. New tests intercept file reads/connections
before they can reach a real secret or daemon. Installer/reauth tests reject all
four unsupported overrides before live effects; existing mocked rollback cases
still run in an explicitly isolated default-root fixture.

The follow-up suite contains 75 tests. macOS plist rendering also uses the real
`plutil` parser; Linux checks the exact independently expected XML values, not
macOS installation. No live installer, Chrome, launchd or WhatsApp action occurred.

## Passed

- 58 Node.js tests under each Node version: policy persistence/privacy, legacy capability migration,
  recipient/account/rate/expiry controls, exact text, one-time approvals,
  concurrent/duplicate/unknown sends, bounded history and text-only projection.
- Client config/subprocess initialization: generic, Claude Desktop, Cursor,
  VS Code, portable launcher, simulated Claude/Codex roots, and plugin-root
  working-directory fallback. Paths with spaces and unrelated working directories
  work. These are protocol smoke tests, not full client installation acceptance.
- MCP six-tool listing and safety prompt, malformed request/JSON responses,
  notification no-dispatch, premature-daemon-close handling.
- Four isolated reauthentication cases with mocked launchctl/daemon: setup
  failure, missing proof, bootstrap failure, success; session backup/recovery.
- Plugin-creator validator and skill quick validator.
- Official portable plugin/MCP JSON schemas and documented Claude manifest
  schema; candidate paths, versions, links, source/shell syntax, secret/private-
  file guards and Git ignore checks.
- Production dependency install from the frozen lockfile with lifecycle scripts
  disabled; OpenWA internal/puppeteer imports and changed imageSize API control.
- Browser-component 3.2.2 override: extract-zip absent from lockfile/resolution;
  Puppeteer 23's actual Chrome argument builder and upgraded process/pipe helper
  pass a synthetic Node-child control under both Node versions. No Chrome started.
- Frozen production dependency audit: no known vulnerabilities; no exceptions.
- Independent read-only browser-component review found no concrete surviving
  old-package route or regression in the supported installed-Chrome flow.
- A separate clean production-only copy installed from the frozen lockfile
  without inherited node_modules, with lifecycle scripts disabled. Both Node
  import/process controls and its zero-known-vulnerability audit passed there.
- A further empty dependency directory verified a fresh frozen install and audit
  with pnpm 11.19.0 actually running under Node 22.13.0. The first hosted run
  exposed that pnpm requires Node 22.13, despite the earlier 22.12 runtime-only
  controls passing. Installer, package engines, instructions and exact-floor CI
  now agree on 22.13; the minimum-version job was retained, not skipped.
- Source package verification checks regular-file inventory and every archived
  content hash. A tampered-archive negative control is rejected before extraction.
- MIT root/plugin LICENSE, portable/Codex/Claude/package license/author/URL
  alignment and Claude marketplace owner checks. Strict metadata/dependency
  checks pass; they are not authenticated acceptance or upload authorization.

Commands are documented in [RELEASING](RELEASING.md) and CONTRIBUTING.

## Security repair

The initial source scan reported one low-severity missing authorization boundary:
an interactive caller knowing an automation ID/target could consume scheduled
send authority without a separate secret. A synthetic reproducer showed the
original service reached its send projection without a capability; the candidate
blocked missing/wrong capabilities before dispatch and preserved an authorized
one-send control. An independent read-only reviewer found no surviving new-send
bypass in the six-tool boundary; its authorization-idempotency regression was
confirmed and corrected. Known-not-sent retries also require the rule's capability.

This is a local repair, not a workbench closure or an exhaustive security claim.
The AI host still does not attest scheduled origin/human confirmation, and a
bearer-token holder can use that rule within its limits. AI client/provider
context and same-user local processes remain trust boundaries.

## Open / deliberately blocked

- Fresh authenticated Codex, Claude Code, Desktop, Cursor and VS Code acceptance
  has not been performed; Claude Code was not available on this machine.
- Real macOS launchd/reboot/WhatsApp recovery and successful delivery acceptance
  require explicit authority and dedicated test targets. Mocks are not substitutes.
- GitHub source publication and CI are separate evidence from these local checks.
  Consult [Actions](https://github.com/ckundel2008/whatsapp-agent-mcp/actions) for
  actual hosted run results rather than treating prepared YAML as a passed run.
- Manual Puppeteer browser downloads are unsupported: browser-component v3
  removed a helper used by Puppeteer 23's downloader. The plugin uses installed
  Chrome, ignored lifecycle scripts and skipped downloads instead. Upstream/native
  ZIP extraction is not asserted to be generally safe; see [DEPENDENCIES](DEPENDENCIES.md).

The local candidate package is ignored/private and contains only reviewed
non-ignored source files with SHA-256 inventory. It is not an accepted stable
release asset. Further file changes require refreshing candidate checks/package.

## Authorized live follow-up and MsgKey correction

After the source-only checks above, the user separately authorized a private
backup, local runtime update/restart and a dedicated existing test chat. The
limited live results and their remaining boundaries are recorded in
[CLIENT_ACCEPTANCE](CLIENT_ACCEPTANCE.md#authorized-live-follow-up--2026-09-16).
The historical “no live action” statements above describe the earlier phase only.

A real text appeared once while the send API returned an unconfirmed result.
A synthetic string-only MsgKey reproduced the failure before correction; the
same control passed afterward. Complete serialized-key handling now precedes
the stanza-token field, without relaxing exact ID/account/recipient/text checks.
A new distinct live control then passed send confirmation, exact ID/text readback
and one-time approval rejection. The full 75-test suite passed freshly under
Node 22.13.0 and 24.20.0; publication checks and the frozen dependency audit passed.
An independent read-only review found no concrete regression in this scoped fix.
These results do not turn pending fresh-client, reboot or remote-device tests into
accepted cases, and no unknown delivery was automatically retried.
