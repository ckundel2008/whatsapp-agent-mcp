import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, mkdirSync, writeFileSync, existsSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { fileDigest, verifyVendoredDependencies } from "../runtime/vendor-check.mjs";

const dependencyForks = verifyVendoredDependencies();

const require = createRequire(new URL("../runtime/daemon.mjs", import.meta.url));
const packagePath = require.resolve("@open-wa/wa-automate/package.json");
require("@open-wa/wa-automate");
for (const module of ["config/puppeteer.config.js", "utils/tools.js", "controllers/patch_manager.js"]) {
  require(path.join(path.dirname(packagePath), "dist", module));
}
const openWaRequire = createRequire(packagePath);

// Resolve the real transitive aliases used by OpenWA, not a direct test import.
const chokidarRequire = createRequire(openWaRequire.resolve("chokidar"));
const bracesPackage = chokidarRequire.resolve("braces/package.json");
let cacheRequire = openWaRequire;
for (const dependency of ["puppeteer-extra-plugin-devtools", "got", "cacheable-request"]) {
  cacheRequire = createRequire(cacheRequire.resolve(dependency));
}
const cachePackage = cacheRequire.resolve("http-cache-semantics/package.json");
const jsYamlRequire = createRequire(openWaRequire.resolve("js-yaml"));
const argparseRequire = createRequire(jsYamlRequire.resolve("argparse"));
const sprintfPackage = argparseRequire.resolve("sprintf-js/package.json");
for (const [manifestPath, fork, regression, entry] of [
  [bracesPackage, "braces", "braces-depth.test.cjs", "index.js"],
  [cachePackage, "http-cache-semantics", "security.test.cjs", "index.js"],
  [sprintfPackage, "sprintf-js", "security.test.cjs", "src/sprintf.js"],
]) {
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  assert.equal(manifest.name, `@whatsapp-assistant/${fork}-secure`);
  assert.equal(manifest.version, "0.3.0");
  assert.equal(manifest.private, true);
  for (const [file, sha256] of Object.entries(dependencyForks[fork].files)) {
    assert.equal(fileDigest(path.join(path.dirname(manifestPath), file)), sha256, `Installed fork differs: ${fork}/${file}`);
  }
  const installedEntry = path.join(path.dirname(manifestPath), entry);
  const bundledEntry = new URL(`../runtime/vendor/${fork}/${entry}`, import.meta.url);
  assert.deepEqual(readFileSync(installedEntry), readFileSync(bundledEntry));
  execFileSync(process.execPath, ["--test", path.join(path.dirname(manifestPath), "test", regression)], {
    stdio: "inherit", timeout: 10_000,
  });
}
assert.doesNotMatch(readFileSync(new URL("../runtime/pnpm-lock.yaml", import.meta.url), "utf8"), /^  (?:braces|http-cache-semantics|sprintf-js)@\d/m);
const puppeteerPath = openWaRequire.resolve("puppeteer-core/package.json");
const puppeteer = require(path.dirname(puppeteerPath));
const puppeteerRequire = createRequire(puppeteerPath);
const bidiRoot = path.dirname(puppeteerRequire.resolve("chromium-bidi/package.json"));
for (const format of ["cjs", "esm"]) {
  const file = path.join(bidiRoot, "lib", format, "protocol-parser", "protocol-parser.js");
  const parser = format === "cjs" ? require(file) : await import(pathToFileURL(file).href);
  assert.deepEqual(parser.Cdp.parseSendCommandRequest({ method: "Runtime.enable", params: { x: 1 } }), { method: "Runtime.enable", params: { x: 1 } });
  assert.throws(() => parser.Cdp.parseSendCommandRequest({ method: 3 }), /Invalid|Expected|expected/);
  assert.deepEqual(parser.BrowsingContext.parseNavigateParams({ context: "ctx", url: "https://example.test/" }), { context: "ctx", url: "https://example.test/" });
}
const bidiRequire = createRequire(path.join(bidiRoot, "package.json"));
const zod = bidiRequire("zod");
assert.equal(bidiRequire("zod/package.json").version, "4.6.6");
assert.equal(zod.array(zod.number()).max(2).safeParse([1, 2, 3]).success, false);
assert.ok(zod.array(zod.number()).max(2).safeParse(Array(10000).fill("bad")).error.issues.length < 100);

// Test only inside a fresh isolated directory, including glob-like names and symlinks.
const deleteTest = mkdtempSync(path.join(tmpdir(), "whatsapp-literal-rm-"));
try {
  const callers = ["patch-package", "puppeteer-extra-plugin-user-data-dir"];
  for (const [index, caller] of callers.entries()) {
    const resolveCaller = createRequire(openWaRequire.resolve(caller));
    const rimraf = resolveCaller("rimraf");
    assert.deepEqual(readFileSync(resolveCaller.resolve("rimraf")), readFileSync(new URL("../runtime/vendor/rimraf-literal/index.cjs", import.meta.url)));
    const base = path.join(deleteTest, String(index));
    mkdirSync(base);
    const sibling = path.join(base, "keep");
    mkdirSync(sibling);
    writeFileSync(path.join(sibling, "sentinel"), "keep");
    for (const name of ["ordinary", "*", "{a,b}", "link"]) {
      const target = path.join(base, name);
      if (name === "link") symlinkSync(sibling, target, "dir");
      else { mkdirSync(target); writeFileSync(path.join(target, "file"), "test"); }
      if (index === 0) rimraf.sync(target);
      else await new Promise((resolve, reject) => rimraf(target, { maxBusyTries: 4 }, error => error ? reject(error) : resolve()));
      assert.equal(existsSync(target), false);
      assert.equal(readFileSync(path.join(sibling, "sentinel"), "utf8"), "keep");
    }
  }
} finally { rmSync(deleteTest, { recursive: true, force: true }); }
const browsersMain = puppeteerRequire.resolve("@puppeteer/browsers");
const browsers = puppeteerRequire("@puppeteer/browsers");
const browsersPackage = JSON.parse(readFileSync(path.resolve(path.dirname(browsersMain), "..", "package.json"), "utf8"));
assert.equal(browsersPackage.version, "3.2.2");
assert.throws(() => createRequire(browsersMain).resolve("extract-zip"), { code: "MODULE_NOT_FOUND" });
assert.doesNotMatch(readFileSync(new URL("../runtime/pnpm-lock.yaml", import.meta.url), "utf8"), /\bextract-zip(?:@|:)/);
for (const api of ["launch", "computeExecutablePath", "computeSystemExecutablePath", "detectBrowserPlatform", "resolveBuildId", "getInstalledBrowsers", "uninstall"]) {
  assert.equal(typeof browsers[api], "function", `Puppeteer 23 browser API: ${api}`);
}
assert.equal(typeof browsers.TimeoutError, "function");
assert.equal(browsers.Browser.CHROME, "chrome");

// Exercise Puppeteer 23's actual argument builder and the upgraded process/pipe
// helper with a synthetic Node child. No Chrome, network, account or daemon.
const temporary = mkdtempSync(path.join(tmpdir(), "whatsapp-browser-api-"));
let browserProcess;
let deadline;
try {
  const { ChromeLauncher } = require(path.join(path.dirname(puppeteerPath), "lib/cjs/puppeteer/node/ChromeLauncher.js"));
  const launchArgs = await new ChromeLauncher(puppeteer.default).computeLaunchArguments({
    executablePath: process.execPath, userDataDir: temporary, pipe: true, headless: true,
  });
  assert.equal(launchArgs.executablePath, process.execPath);
  assert.ok(launchArgs.args.includes("--remote-debugging-pipe"));
  assert.equal(launchArgs.isTempUserDataDir, false);
  let exitHooks = 0;
  browserProcess = browsers.launch({
    executablePath: process.execPath,
    args: ["-e", 'const fs = require("node:fs"); const input = fs.createReadStream(null, { fd: 3 }); const output = fs.createWriteStream(null, { fd: 4 }); input.once("data", chunk => { output.end(chunk); input.destroy(); });'],
    pipe: true, detached: false, env: process.env,
    handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false,
    onExit: async () => { exitHooks++; },
  });
  const response = new Promise((resolve, reject) => {
    browserProcess.nodeProcess.stdio[4].once("data", resolve).once("error", reject);
    browserProcess.nodeProcess.stdio[3].end("synthetic-control\0");
  });
  const timedOut = new Promise((_, reject) => { deadline = setTimeout(() => reject(new Error("Synthetic browser pipe timed out")), 5000); });
  assert.equal((await Promise.race([response, timedOut])).toString(), "synthetic-control\0");
  await Promise.race([browserProcess.hasClosed(), timedOut]);
  assert.equal(exitHooks, 1);
} finally {
  clearTimeout(deadline);
  if (browserProcess) await browserProcess.close();
  rmSync(temporary, { recursive: true, force: true });
}
const datauriRequire = createRequire(openWaRequire.resolve("datauri/css"));
const { imageSize } = datauriRequire("image-size");
const size = imageSize(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a8X8AAAAASUVORK5CYII=", "base64"));
assert.equal(size.width, 1);
assert.equal(size.height, 1);
console.log("Runtime imports, Puppeteer 23 arguments/process/pipe, extract-zip absence and imageSize API: OK (synthetic Node child only; no browser/login started)");

// Explicit opt-in for a new server: exercise the installed Chrome with
// an isolated profile, without visiting WhatsApp or loading account state.
if (process.argv.includes("--browser-smoke")) {
  const { hostPaths } = await import("../runtime/host-paths.mjs");
  const { hardenChromeLaunch, isUnsafeChromeArgument } = await import("../runtime/security.mjs");
  const { chromePath } = hostPaths({ env: {} });
  const config = require(path.join(path.dirname(packagePath), "dist", "config", "puppeteer.config.js"));
  const launch = hardenChromeLaunch({ puppeteerCore: puppeteer, openWaPuppeteerConfig: config });
  const profile = mkdtempSync(path.join(tmpdir(), "whatsapp-browser-check-"));
  let browser;
  try {
    browser = await puppeteer.launch({
      executablePath: chromePath, userDataDir: profile, pipe: true, headless: true,
      args: config.puppeteerConfig.chromiumArgs, ignoreDefaultArgs: launch.ignoreDefaultArgs,
      timeout: 30000,
    });
    const args = browser.process().spawnargs;
    assert.equal(args.some(isUnsafeChromeArgument), false);
    assert.ok(args.includes("--remote-debugging-pipe"));
    const page = await browser.newPage();
    await page.goto("data:text/html,<title>isolated-browser-test</title>");
    assert.equal(await page.title(), "isolated-browser-test");
    console.log("Installed Chrome and Puppeteer passed the isolated offline page check. No WhatsApp session used.");
  } finally {
    try { await browser?.close(); }
    finally { rmSync(profile, { recursive: true, force: true, maxRetries: 3 }); }
  }
}
