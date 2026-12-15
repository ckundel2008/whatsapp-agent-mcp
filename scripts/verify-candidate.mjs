import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import path from "node:path";
import { checkRelease, publicationFiles, repoRoot } from "./check-release.mjs";

// macOS tar can hide AppleDouble entries both when listing and extracting.
// Check the physical USTAR headers as well as the normal tar inventory.
function verifyPhysicalEntries(compressed, count) {
  const data = gunzipSync(compressed, { maxOutputLength: 64 * 1024 * 1024 });
  const zero = Buffer.alloc(512);
  let entries = 0, offset = 0;
  while (offset + 512 <= data.length) {
    const header = data.subarray(offset, offset + 512);
    if (header.equals(zero)) break;
    const field = (start, width) => header.toString("utf8", start, start + width).split("\0")[0].trim();
    assert.equal(field(257, 6), "ustar", "Expected a portable USTAR header");
    assert.equal(field(156, 1), "0", "Unexpected metadata or non-file record");
    assert.ok(!field(0, 100).split("/").some(part => part.startsWith("._")), "Unexpected AppleDouble file");
    for (const pos of [108, 116]) assert.match(field(pos, 8), /^0+$/, "Local numeric owner in archive");
    for (const pos of [265, 297]) assert.ok(["", "root"].includes(field(pos, 32)), "Local owner name in archive");
    const size = field(124, 12);
    assert.match(size, /^[0-7]+$/, "Invalid USTAR entry size");
    offset += 512 + 512 * Math.ceil(Number.parseInt(size, 8) / 512);
    entries++;
  }
  assert.equal(entries, count, "Hidden or missing archive records");
  assert.ok(offset + 1024 <= data.length && data.subarray(offset).every(byte => byte === 0), "Invalid archive trailer");
}

try {
  const checked = checkRelease();
  const archive = path.resolve(process.argv[2] || path.join(repoRoot, ".release-local", `whatsapp-assistant-${checked.version}-candidate-source.tar.gz`));
  const manifest = JSON.parse(readFileSync(archive + ".manifest.json", "utf8"));
  const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
  assert.equal(manifest.candidate_only, true);
  assert.equal(manifest.publication_approved, false);
  assert.equal(manifest.version, checked.version);
  assert.equal(manifest.archive, path.basename(archive));
  const compressed = readFileSync(archive);
  assert.equal(sha256(compressed), manifest.sha256, "Archive checksum mismatch");
  const current = publicationFiles();
  assert.deepEqual(manifest.files.map((file) => file.path), current, "Source inventory changed; rebuild candidate");
  verifyPhysicalEntries(compressed, current.length);
  const archived = execFileSync("tar", ["-tzf", archive], { encoding: "utf8" }).trimEnd().split("\n").sort();
  assert.deepEqual(archived, current, "Archive inventory mismatch");
  const details = execFileSync("tar", ["-tvzf", archive], { encoding: "utf8" }).trimEnd().split("\n");
  assert.ok(details.every((line) => line.startsWith("-")), "Archive must contain only regular files, no links/directories");
  for (const file of manifest.files) {
    assert.equal(sha256(readFileSync(path.join(repoRoot, file.path))), file.sha256, `Source changed: ${file.path}`);
    const bytes = execFileSync("tar", ["-xOzf", archive, "--", file.path], { maxBuffer: 32 * 1024 * 1024 });
    assert.equal(sha256(bytes), file.sha256, `Archived content mismatch: ${file.path}`);
  }
  console.log(`Candidate verified: ${current.length} regular source files; SHA256 ${manifest.sha256}. No publication authority implied.`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
