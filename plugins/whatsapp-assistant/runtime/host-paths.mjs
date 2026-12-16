import { homedir } from "node:os";
import { join } from "node:path";
import { closeSync, constants, fstatSync, openSync, readFileSync } from "node:fs";

// A tunnel child gets a minimal environment. Derive the same default paths in
// every entry point, including when started by a service manager.
export function hostPaths({ home = homedir(), platform = process.platform, env = process.env } = {}) {
  const linux = platform === "linux";
  const appRoot = env.WHATSAPP_ASSISTANT_HOME || (linux
    ? join(home, ".local", "share", "whatsapp-assistant")
    : join(home, "Library", "Application Support", "WhatsApp Assistant"));
  const logDir = linux || env.WHATSAPP_ASSISTANT_HOME ? join(appRoot, "logs") : join(home, "Library", "Logs", "WhatsApp Assistant");
  const chromePath = env.WHATSAPP_ASSISTANT_CHROME || (linux
    ? "/usr/bin/google-chrome" : "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome");
  return { appRoot, logDir, chromePath };
}

export const isBobGroupId = id => typeof id === "string" && id.length <= 256 && /^[0-9]+(?:-[0-9]+)?@g\.us$/.test(id);

// Group actions require a second, local binding outside the MCP profile.
// A missing pin disables them. Never accept a recipient from an MCP call.
export function readBobGroupId(appRoot) {
  let fd;
  try {
    fd = openSync(join(appRoot, "bob-group.json"), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.uid !== process.getuid() || (stat.mode & 0o077) || stat.size > 1024) throw Error("Unsafe local group binding.");
    const binding = JSON.parse(readFileSync(fd, "utf8"));
    if (!isBobGroupId(binding?.bobChatId)) throw Error("Invalid local group binding.");
    return binding.bobChatId;
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw new Error("Cannot verify the local Bob group binding.");
  } finally { if (fd !== undefined) closeSync(fd); }
}
