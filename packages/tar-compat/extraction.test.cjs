const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { createReadStream } = require('node:fs');
const { createRequire } = require('node:module');
const { pipeline } = require('node:stream/promises');
const { Readable } = require('node:stream');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const os = require('node:os');
const path = require('node:path');

const apiRequire = createRequire(path.resolve(__dirname, '../../dragenda-api/package.json'));
const tar = apiRequire('tar');
assert.equal(apiRequire('tar/package.json').name, '@dragenda/tar-compat');

async function fixture(t) {
  const cwd = await fs.mkdtemp(path.join(os.tmpdir(), 'dragenda-tar-test-'));
  t.after(() => fs.rm(cwd, { recursive: true, force: true }));
  const source = path.join(cwd, 'source');
  const output = path.join(cwd, 'output');
  const archive = path.join(cwd, 'package.tgz');
  await fs.mkdir(path.join(source, 'package', 'ios'), { recursive: true });
  await fs.mkdir(output);
  await fs.writeFile(path.join(source, 'package', 'ios', 'HelloWorld.h'), 'header');
  await fs.writeFile(path.join(source, 'package', 'gitignore'), 'node_modules/');
  await fs.writeFile(path.join(source, 'package', 'skip.md'), 'skip me');
  await tar.create({ cwd: source, file: archive, gzip: true }, ['package']);
  return { archive, output };
}

test('node-gyp extraction streams honor strip and filter, and finish after files are written', async t => {
  const { archive, output } = await fixture(t);
  await pipeline(createReadStream(archive), tar.extract({
    cwd: output,
    strip: 1,
    filter: name => name.endsWith('.h'),
  }));
  assert.equal(await fs.readFile(path.join(output, 'ios', 'HelloWorld.h'), 'utf8'), 'header');
  await assert.rejects(fs.stat(path.join(output, 'skip.md')), { code: 'ENOENT' });
});

test('sqlite3 source archive extraction completes synchronously', async t => {
  const { archive, output } = await fixture(t);
  const script = apiRequire.resolve('sqlite3/deps/extract.js');
  execFileSync(process.execPath, [script, archive, output]);
  assert.equal(await fs.readFile(path.join(output, 'package', 'gitignore'), 'utf8'), 'node_modules/');
});

test('file-based async extraction and the x alias retain the extraction contract', async t => {
  const { archive, output } = await fixture(t);
  await tar.x({ cwd: output, file: archive, strip: 1 });
  assert.equal(await fs.readFile(path.join(output, 'gitignore'), 'utf8'), 'node_modules/');
});

test('Expo template extraction rewrites paths, filters files and returns the checksum', async t => {
  const { archive, output } = await fixture(t);
  const { extractLocalNpmTarballAsync } = require('../../dragenda-mobile/node_modules/@expo/cli/build/src/utils/npm.js');
  const hash = await extractLocalNpmTarballAsync(archive, {
    cwd: output,
    name: 'MyApp',
    filter: name => !name.endsWith('.md'),
  });
  assert.equal(hash, createHash('md5').update(await fs.readFile(archive)).digest('hex'));
  assert.equal(await fs.readFile(path.join(output, 'ios', 'MyApp.h'), 'utf8'), 'header');
  assert.equal(await fs.readFile(path.join(output, '.gitignore'), 'utf8'), 'node_modules/');
  await assert.rejects(fs.stat(path.join(output, 'skip.md')), { code: 'ENOENT' });
});

test('malformed archives reject the pipeline without an unhandled stream error', async t => {
  const { output } = await fixture(t);
  await assert.rejects(pipeline(Readable.from([Buffer.from('invalid archive')]), tar.extract({ cwd: output })));
});

test('input stream errors propagate through extraction', async t => {
  const { output } = await fixture(t);
  async function* failingSource() {
    throw new Error('download failed');
  }
  await assert.rejects(pipeline(Readable.from(failingSource()), tar.extract({ cwd: output })), /download failed/);
});
