// Signs a new interface update for Alcove's Mac and iPhone apps.
//
//   ALCOVE_SIGNING_KEY=/path/to/update-key.pem node tools/release.mjs <version> [minShell]
//
// It lists every file in Alcove/web with its SHA-256, writes the list to updates/manifest.json
// (and a copy to Alcove/web/manifest.json, so a fresh build knows its own version), and signs it
// with the Ed25519 private key into updates/manifest.sig.
// Commit and push the new interface files first: the manifest points the app at that commit.
// Then run this, commit the manifest files and push again.
// The app checks the signature against the public key in Updater.swift before it trusts anything.
// The private key never goes in this repository.
import { createHash, createPrivateKey, sign } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = join(fileURLToPath(import.meta.url), '..', '..');
const web = join(root, 'Alcove', 'web');
const version = Number(process.argv[2]);
const minShell = Number(process.argv[3] || 2);
const keyPath = (process.env.ALCOVE_SIGNING_KEY || process.env.FOLIO_SIGNING_KEY);
if (!Number.isInteger(version) || version < 1) throw new Error('Give a whole version number, for example 11');
if (!keyPath) throw new Error('Set ALCOVE_SIGNING_KEY to the private key file');

const git = (...a) => execFileSync('git', ['-C', root, ...a], { encoding: 'utf8' }).trim();
if (git('status', '--porcelain', '--', 'Alcove/web').split('\n').some(l => l && !l.endsWith('Alcove/web/manifest.json'))) throw new Error('Commit and push the files in Folio/web first');
const ref = git('rev-parse', 'HEAD');
const files = {};
const walk = dir => {
  for (const name of readdirSync(dir).sort()) {
    if (name.startsWith('.')) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) { walk(full); continue; }
    const rel = relative(web, full).split(sep).join('/');
    if (rel === 'manifest.json' || rel === 'manifest.sig') continue;
    if (!/^[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/.test(rel)) throw new Error(`File name not allowed in an update: ${rel}`);
    files[rel] = createHash('sha256').update(readFileSync(full)).digest('hex');
  }
};
walk(web);
if (!files['index.html']) throw new Error('Alcove/web/index.html is missing');

const manifest = { app: 'folio', version, minShell, ref, base: 'Alcove/web', files };
const bytes = Buffer.from(JSON.stringify(manifest, null, 2) + '\n');
const signature = sign(null, bytes, createPrivateKey(readFileSync(keyPath))).toString('base64') + '\n';

mkdirSync(join(root, 'updates'), { recursive: true });
writeFileSync(join(root, 'updates', 'manifest.json'), bytes);
writeFileSync(join(root, 'updates', 'manifest.sig'), signature);
writeFileSync(join(web, 'manifest.json'), bytes);
console.log(`Signed version ${version} (${Object.keys(files).length} files from ${ref.slice(0, 7)}, needs app ${minShell}). Commit the manifest and push.`);
