// Run in a clean checkout on the signing machine. The private key stays local.
// node tools/publish-interface.mjs --check   (no key, writes or push)
// node tools/publish-interface.mjs --publish (uses the signing key configured for release.mjs)
import { execFileSync } from 'node:child_process';
import { createPublicKey, verify } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const cwd = fileURLToPath(new URL('../', import.meta.url));
const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
const read = path => readFileSync(new URL('../' + path, import.meta.url));
const mode = process.argv[2];
assert(['--check', '--publish'].includes(mode), 'Choose --check or --publish');
assert.match(git('remote', 'get-url', 'origin'), /^(?:https:\/\/github\.com\/|git@github\.com:)curtmac01\/alcove(?:\.git)?$/i);
assert.equal(git('remote', 'get-url', '--push', 'origin'), git('remote', 'get-url', 'origin'));
assert.equal(git('status', '--porcelain'), '', 'Use a clean checkout');
const head = git('rev-parse', 'HEAD');
assert.equal(git('ls-remote', 'origin', 'refs/heads/main').split(/\s/)[0], head, 'Update to the latest main branch first');
const raw = read('Alcove/Updater.swift').toString().match(/static let publicKey = "([^"]+)"/)[1];
const pub = createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: Buffer.from(raw,'base64').toString('base64url') }, format: 'jwk' });
function checkedManifest() {
  const bytes = read('updates/manifest.json');
  assert(bytes.equals(read('Alcove/web/manifest.json')), 'Bundled and published manifests differ');
  assert(verify(null, bytes, pub, Buffer.from(read('updates/manifest.sig').toString().trim(), 'base64')), 'Invalid signature');
  return JSON.parse(bytes);
}
const previous = checkedManifest();
const version = previous.version + 1;
assert(Number.isSafeInteger(version) && previous.base === 'Alcove/web');
assert(git('diff', '--name-only', previous.ref, head, '--', previous.base, ':!Alcove/web/manifest.json'), 'Interface already published');
execFileSync(process.execPath, ['--input-type=module', '--check'], { cwd, input: read('Alcove/web/app.js') });
console.log('Verified current feed. Candidate version', version, 'from', head);
if (mode === '--publish') {
  const path = process.env.ALCOVE_SIGNING_KEY || process.env.FOLIO_SIGNING_KEY;
  assert(path, 'Run on the signing machine with ALCOVE_SIGNING_KEY set');
  assert(createPublicKey(readFileSync(path)).equals(pub), 'Wrong signing key');
  execFileSync(process.execPath, ['tools/release.mjs', String(version), String(previous.minShell)], { cwd, stdio: 'inherit' });
  const next = checkedManifest();
  assert(next.ref === head && next.version === version && next.minShell === previous.minShell);
  const files = ['Alcove/web/manifest.json', 'updates/manifest.json', 'updates/manifest.sig'];
  git('add', '--', ...files);
  git('commit', '-m', 'Release interface version ' + version, '--', ...files);
  git('push', 'origin', 'HEAD:refs/heads/main');
  console.log('Published signed interface', version);
}
