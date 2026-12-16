// Compatibility for the two runtime callers, both of which pass literal paths.
const fs = require('node:fs');
function rimraf(path, options, callback) {
  if (typeof options === 'function') { callback = options; options = {}; }
  const maxRetries = options?.maxBusyTries ?? 0;
  fs.rm(path, { recursive: true, force: true, maxRetries, retryDelay: 100 }, callback);
}
rimraf.sync = (path) => fs.rmSync(path, { recursive: true, force: true });
module.exports = rimraf;
