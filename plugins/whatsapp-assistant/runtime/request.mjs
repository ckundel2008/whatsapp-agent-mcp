import { readFileSync } from "node:fs";
import net from "node:net";
import { hostPaths } from "./host-paths.mjs";
import path from "node:path";

const { appRoot } = hostPaths();
const socketPath = process.env.WHATSAPP_ASSISTANT_SOCKET || path.join(appRoot, "openwa.sock");
const secretPath = process.env.WHATSAPP_ASSISTANT_SECRET_FILE || path.join(appRoot, "socket.secret");
let secret;
try { secret = readFileSync(secretPath, "utf8").trim(); }
catch {
  process.stderr.write("WhatsApp-Dienst noch nicht eingerichtet oder Schlüsseldatei nicht lesbar.\n");
  process.exit(1);
}
if (process.argv[2] && process.argv[2] !== "status") throw new Error("Only the status request is supported.");
const method = "status";
const params = {};

const connection = net.createConnection(socketPath);
connection.setEncoding("utf8");
connection.setTimeout(10_000, () => connection.destroy(new Error("timeout")));
let buffer = "";
connection.once("connect", () => connection.write(`${JSON.stringify({ id: "status", secret, method, params })}\n`));
connection.on("data", (chunk) => {
  buffer += chunk;
  const newline = buffer.indexOf("\n");
  if (newline < 0) return;
  try {
    const response = JSON.parse(buffer.slice(0, newline));
    if (response.error || typeof response.result?.connected !== "boolean") throw Error("Invalid status.");
    const { connected, state } = response.result;
    // A setup agent needs readiness only. Ignore account labels and diagnostics
    // even if an older daemon returns additional private data.
    const known = ["CONNECTED", "DISCONNECTED", "OPENING", "PAIRING", "AUTHENTICATING", "INITIALIZING", "READY", "LOGGED_OUT", "UNAVAILABLE"];
    process.stdout.write(JSON.stringify({ connected, state: known.includes(state) ? state : "UNKNOWN" }, null, 2) + "\n");
    if (!connected) process.exitCode = 1;
  } catch {
    process.stderr.write("Der WhatsApp-Status konnte nicht geprüft werden.\n");
    process.exitCode = 1;
  }
  connection.end();
});
connection.once("error", () => {
  process.stderr.write("WhatsApp-Dienst nicht erreichbar.\n");
  process.exitCode = 1;
});
