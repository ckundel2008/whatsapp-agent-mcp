import { constants, openSync, fstatSync, closeSync, readFileSync, mkdirSync, lstatSync, existsSync, realpathSync } from "node:fs";
import { dirname, resolve, isAbsolute, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { spawn, spawnSync } from "node:child_process";
import { homedir } from "node:os";
import { createHash } from "node:crypto";
import { readPrivateJson, writeNewPrivateJson } from "./config.mjs";
import { readPrivateMcpConfig } from "./private-mcp.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const quote = (value) => `'${value.replaceAll("'", "'\"'\"'")}'`;
const defaultProfile = "whatsapp-dot-readonly";
const defaultDir = () => join(homedir(), ".config/whatsapp-dot-tunnel/profiles");
const allowedActions = new Set(["prepare", "check", "run"]);

function privateDirectory(path) {
  mkdirSync(path, { recursive: true, mode: 0o700 });
  const stat = lstatSync(path);
  if (!stat.isDirectory() || stat.isSymbolicLink() || (stat.mode & 0o077) || stat.uid !== process.getuid()) throw new Error("Profile directory must be owned by you and private (0700).");
}

function validateKeyFile(path) {
  if (!isAbsolute(path)) throw new Error("Runtime key file must use an absolute path.");
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.uid !== process.getuid() || (stat.mode & 0o077) || stat.size > 8192) throw new Error("Runtime key must be a private regular file owned by you (0600).");
    if (!/^sk-[A-Za-z0-9_-]{20,512}$/.test(readFileSync(fd, "utf8").trim())) throw new Error("Invalid runtime key file format.");
  } finally { closeSync(fd); }
}

export function prepareTunnelArguments({ action, client, config, keyFile, tunnelId, profileDir, profile = defaultProfile }) {
  if (!allowedActions.has(action)) throw new Error("Choose prepare, check or run.");
  if (![client, config, profileDir].every((path) => typeof path === "string" && isAbsolute(path) && !/[\r\n\0]/.test(path))) throw new Error("Use absolute file paths.");
  if (!/^tunnel_[A-Za-z0-9]{16,128}$/.test(tunnelId || "")) throw new Error("A dedicated WhatsApp tunnel ID is required.");
  if (!/^whatsapp-dot-[a-z0-9-]{1,40}$/.test(profile)) throw new Error("Use a dedicated WhatsApp profile name.");
  readPrivateMcpConfig(config);
  validateKeyFile(keyFile);
  privateDirectory(profileDir);
  const shared = ["--profile", profile, "--profile-dir", profileDir];
  if (action === "prepare" && existsSync(join(profileDir, `${profile}.yaml`))) throw new Error("Profile already exists; it will not be replaced.");
  const command = [process.execPath, join(root, "online/private-mcp.mjs"), "--config", config].map(quote).join(" ");
  const args = action === "prepare"
    ? ["init", "--sample", "sample_mcp_stdio_local", ...shared, "--tunnel-id", tunnelId,
      "--mcp-command", command, "--control-plane-api-key-ref", `file:${keyFile}`, "--health-listen-addr", "127.0.0.1:0"]
    : [action === "check" ? "doctor" : "run", ...shared, "--control-plane.tunnel-id", tunnelId,
      "--control-plane.api-key", `file:${keyFile}`, "--control-plane.base-url", "https://api.openai.com",
      "--health.listen-addr", "127.0.0.1:0", ...(action === "check" ? ["--explain"] : ["--health.url-file", join(profileDir, profile + ".health")])];
  return { client, args };
}

function profilePaths(profile, profileDir) {
  if (!/^whatsapp-dot-[a-z0-9-]{1,40}$/.test(profile) || !isAbsolute(profileDir)) throw Error("Invalid profile.");
  return {
    yaml: join(profileDir, profile + ".yaml"),
    binding: join(profileDir, profile + ".binding.json"),
    health: join(profileDir, profile + ".health"),
  };
}

function digest(path) {
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || (stat.mode & 0o077) || stat.uid !== process.getuid() || stat.size > 128 * 1024) throw Error("Invalid private file.");
    return createHash("sha256").update(readFileSync(fd)).digest("hex");
  } finally { closeSync(fd); }
}

export function recordProfile(options) {
  const paths = profilePaths(options.profile, options.profileDir);
  const { config, keyFile, client, tunnelId } = options;
  // Only paths and hashes. The key can rotate in place, while changing the
  // command, chat grants or account binding requires a new named profile.
  writeNewPrivateJson(paths.binding, {
    config, keyFile, client, tunnelId, root, node: process.execPath,
    configHash: digest(config), profileHash: digest(paths.yaml),
  });
}

export function loadProfile({ profile = defaultProfile, profileDir = defaultDir(), ...overrides } = {}) {
  const paths = profilePaths(profile, profileDir);
  privateDirectory(profileDir);
  const saved = readPrivateJson(paths.binding);
  const { config, keyFile, client, tunnelId } = saved;
  for (const [field, value] of Object.entries(overrides)) {
    if (value !== undefined && saved[field] !== value) throw Error("Profile mismatch.");
  }
  if (saved.root !== root || saved.node !== process.execPath || saved.configHash !== digest(config) ||
      saved.profileHash !== digest(paths.yaml)) throw Error("Configuration changed.");
  const options = { profile, profileDir, config, keyFile, client, tunnelId };
  prepareTunnelArguments({ ...options, action: "check" });
  return options;
}

async function readiness(path) {
  const stat = lstatSync(path);
  if (!stat.isFile() || stat.size > 256 || stat.uid !== process.getuid()) throw Error("Invalid health address.");
  const url = new URL(readFileSync(path, "utf8").trim());
  if (url.protocol !== "http:" || url.hostname !== "127.0.0.1" || !url.port || url.username || url.password) throw Error("Invalid health address.");
  const response = await fetch(url.origin + "/readyz", { redirect: "error", signal: AbortSignal.timeout(3000) });
  await response.body?.cancel();
  if (!response.ok) throw Error("Tunnel not ready.");
  console.log("Tunnel ready. Verify whatsapp_status separately in the target Dot.");
}

function findClient() {
  for (const entry of (process.env.PATH || "").split(":")) {
    if (isAbsolute(entry) && existsSync(join(entry, "tunnel-client"))) return realpathSync(join(entry, "tunnel-client"));
  }
  throw Error("Missing tunnel-client.");
}

async function main() {
  process.umask(0o077);
  const argv = process.argv.slice(2);
  const action = argv.shift();
  const values = {};
  for (let i = 0; i < argv.length; i += 2) {
    if (!["--client", "--config", "--key-file", "--tunnel-id", "--profile-dir", "--profile"].includes(argv[i]) || !argv[i + 1] || values[argv[i]]) throw Error("Invalid arguments.");
    values[argv[i]] = argv[i + 1];
  }
  const profile = values["--profile"] || defaultProfile;
  const profileDir = values["--profile-dir"] || defaultDir();
  const paths = profilePaths(profile, profileDir);
  const input = { profile, profileDir, config: values["--config"], keyFile: values["--key-file"],
    tunnelId: values["--tunnel-id"], client: values["--client"] };
  const options = action === "prepare" ? { ...input, client: input.client || findClient() } : loadProfile(input);
  if (action === "health") return readiness(paths.health);
  if (action === "prepare" && existsSync(paths.binding)) throw Error("Profile already exists.");
  const { client, args } = prepareTunnelArguments({ action, ...options });
  // Do not inherit another integration's credentials, targets, headers or network policy.
  const env = Object.fromEntries(["HOME", "PATH", "TMPDIR", "LANG", "LC_ALL"].filter(key => process.env[key]).map(key => [key, process.env[key]]));
  if (action === "run") {
    const child = spawn(client, args, { env, stdio: "inherit" });
    for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => child.kill(signal));
    await new Promise((resolve, reject) => {
      child.once("error", reject);
      child.once("exit", (code, signal) => {
        process.exitCode = code ?? (["SIGINT", "SIGTERM"].includes(signal) ? 0 : 1);
        resolve();
      });
    });
    return;
  }
  const result = spawnSync(client, args, { env, stdio: "inherit" });
  if (result.error || result.status !== 0) throw Error("Tunnel client failed.");
  if (action === "prepare") {
    recordProfile(options);
    console.log("Private profile recorded. Continue with node online/private-tunnel.mjs check --profile " + profile);
  }
}

if (process.argv[1] && existsSync(process.argv[1]) && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  main().catch(() => {
    const hint = process.argv[2] === "prepare"
      ? "Use a new whatsapp-dot-NAME, an installed tunnel-client, absolute private paths and the dedicated tunnel ID."
      : process.argv[2] === "health" ? "Check that the client is running and ready for this profile."
      : "Check the profile and permissions. After changing paths, Node, config or grants, prepare a new profile.";
    process.stderr.write("Private tunnel command failed. " + hint + "\n");
    process.exitCode = 1;
  });
}
