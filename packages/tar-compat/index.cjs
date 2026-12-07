const { PassThrough, Writable } = require('node:stream');
const tar = require('tar-modern');

// sqlite3, node-gyp and Expo still use tar 6/7 extraction signatures.
// Keep all parsing and filesystem safety checks in the patched upstream tar.
function extract(options = {}, files) {
  const { sync, ...settings } = options;
  if (sync) return tar.extractSync(settings, files);
  if (settings.file || settings.input) return tar.extract(settings, files);

  const input = new PassThrough();
  const extraction = tar.extract({ ...settings, input }, files);
  const sink = new Writable({
    write(chunk, encoding, callback) {
      input.write(chunk, encoding, callback);
    },
    final(callback) {
      input.end();
      extraction.then(() => callback(), callback);
    },
    destroy(error, callback) {
      input.destroy(error);
      callback(error);
    },
  });
  input.on('error', error => sink.destroy(error));
  // Report parser errors even when they occur before the input stream ends.
  extraction.catch(error => sink.destroy(error));
  return sink;
}

module.exports = { ...tar, extract, x: extract };
