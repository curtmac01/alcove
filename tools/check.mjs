// Quick checks that run on your own computer in a few seconds, with no GitHub Actions and no keys.
//
//   node tools/check.mjs
//
// It checks that:
//   1. app.js and crypto.js parse as JavaScript
//   2. encryption round-trips: a note sealed with a password opens with it, not with a wrong one,
//      and a sealed note can't be swapped onto another note's id (both libsodium and the WebCrypto fallback)
//   3. the published interface feed (updates/manifest.json) is signed by the key the apps trust,
//      matches the copy bundled in Alcove/web, and every file hash matches the commit it points to
// It prints one line per check and exits non-zero if any fail.
import { execFileSync } from 'node:child_process';
import { createHash, createPublicKey, verify } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = p => readFileSync(new URL('../' + p, import.meta.url));
const git = (...a) => execFileSync('git', ['-C', root, ...a], { maxBuffer: 64 << 20 });
let failed = 0;
async function check(name, fn) {
  try { const note = await fn(); console.log(`ok    ${name}${note ? ` (${note})` : ''}`); }
  catch (e) { failed++; console.log(`FAIL  ${name}: ${e.message}`); }
}
const must = (cond, msg) => { if (!cond) throw new Error(msg); };

// 1. Syntax
for (const f of ['Alcove/web/app.js', 'Alcove/web/crypto.js']) {
  await check(`${f} parses`, () => { execFileSync(process.execPath, ['--input-type=module', '--check'], { input: read(f), stdio: ['pipe', 'ignore', 'pipe'] }); });
}

// 2. Encryption
const C = await import(new URL('../Alcove/web/crypto.js', import.meta.url));
async function roundTrip(label) {
  await check(`${label}: password keyring opens and seals`, async () => {
    const { keyring, cipher } = await C.createKeyring('correct horse');
    const box = await C.sealJSON(cipher, { html: '<p>hi</p>' }, C.itemAD('a'));
    const again = await C.openKeyring(keyring, 'correct horse');
    must((await C.openJSON(again, box, C.itemAD('a'))).html === '<p>hi</p>', 'opened text differs');
    let wrong = false; try { await C.openKeyring(keyring, 'wrong'); } catch { wrong = true; }
    must(wrong, 'a wrong password opened the keyring');
    let swapped = false; try { await C.openJSON(again, box, C.itemAD('b')); } catch { swapped = true; }
    must(swapped, 'a sealed note opened under another note id');
    return keyring.suite;
  });
  await check(`${label}: device keyring takes a password later`, async () => {
    const { keyring, cipher } = await C.createDeviceKeyring();
    must(await C.keyFits(keyring, cipher) === true, 'key check failed');
    const withPw = await C.rewrapKeyring(keyring, cipher, 'later');
    must(!withPw.nopw, 'still marked as having no password');
    const opened = await C.openKeyring(withPw, 'later');
    must(await C.keyFits(withPw, opened) === true, 'reopened key does not fit');
  });
  await check(`${label}: vault password`, async () => {
    const { meta, cipher } = await C.createVault('vault');
    const box = await C.sealJSON(cipher, { text: 'secret' }, C.lockAD('n1'));
    const vc = await C.openVault(meta, 'vault');
    must((await C.openJSON(vc, box, C.lockAD('n1'))).text === 'secret', 'vault note differs');
    let wrong = false; try { await C.openVault(meta, 'nope'); } catch { wrong = true; }
    must(wrong, 'a wrong vault password opened the vault');
  });
  await check(`${label}: changed key settings are refused, and a new password gets today's settings`, async () => {
    const { keyring, cipher } = await C.createKeyring('pw one');
    const argon = keyring.kdf.alg === 'argon2id13';
    const bad = argon ? [{ ...keyring.kdf, mem: 4 * 1024 ** 3 }, { ...keyring.kdf, ops: 1e6 }, { ...keyring.kdf, mem: 1024 }]
      : [{ ...keyring.kdf, iter: 1 }, { ...keyring.kdf, iter: 1e9 }, { ...keyring.kdf, iter: '600000' }];
    for (const kdf of [...bad, { alg: 'md5' }, undefined]) {
      let refused = false; try { await C.openKeyring({ ...keyring, kdf }, 'pw one'); } catch { refused = true; }
      must(refused, `key settings ${JSON.stringify(kdf)} were used`);
    }
    const weak = argon ? { ...keyring.kdf, ops: 1, mem: 8 * 1024 * 1024 } : { ...keyring.kdf, iter: 100000 };
    const again = await C.rewrapKeyring({ ...keyring, kdf: weak }, cipher, 'pw two');
    must(JSON.stringify(again.kdf) === JSON.stringify(keyring.kdf), 'a new password kept the old file\'s key settings');
    await C.openKeyring(again, 'pw two');
  });
}
await roundTrip('WebCrypto fallback');
must(await C.loadSodium(), 'libsodium failed to load');
await roundTrip('libsodium');

// 3. Signed interface feed
await check('interface feed is signed and matches its commit', () => {
  const raw = read('Alcove/Updater.swift').toString().match(/static let publicKey = "([^"]+)"/)[1];
  const pub = createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: Buffer.from(raw, 'base64').toString('base64url') }, format: 'jwk' });
  const bytes = read('updates/manifest.json');
  must(bytes.equals(read('Alcove/web/manifest.json')), 'bundled and published manifests differ');
  must(verify(null, bytes, pub, Buffer.from(read('updates/manifest.sig').toString().trim(), 'base64')), 'signature does not verify');
  const m = JSON.parse(bytes);
  for (const [file, hash] of Object.entries(m.files)) {
    const got = createHash('sha256').update(git('show', `${m.ref}:${m.base}/${file}`)).digest('hex');
    must(got === hash, `${file} differs from commit ${m.ref.slice(0, 7)}`);
  }
  const changed = git('diff', '--name-only', m.ref, 'HEAD', '--', m.base, `:!${m.base}/manifest.json`).toString().trim();
  return `version ${m.version}, ${Object.keys(m.files).length} files` + (changed ? `; unpublished changes: ${changed.split('\n').length} file(s)` : '; nothing unpublished');
});

console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed');
process.exit(failed ? 1 : 0);
