// Signs a new Alcove Mac app for Alcove > Check for Updates… (Sparkle) and writes updates/alcove-appcast.xml
// (Alcove 2.0 and later; updates/appcast.xml stays as the feed for the 1.x apps, which had other app IDs).
//
//   ALCOVE_SIGNING_KEY=/path/to/update-key.pem node tools/appcast.mjs <Alcove.zip> <tag>
//
// 1. Push a tag like mac-v1.1. GitHub builds the app and puts Alcove.dmg and Alcove.zip on the
//    Releases page (.github/workflows/mac-release.yml).
// 2. Download that Alcove.zip and run this. It reads the version from the app inside the zip,
//    signs the zip with the same Ed25519 key as interface updates (the app has the public half
//    as SUPublicEDKey in Alcove/Info.plist), and writes the appcast.
// 3. Commit and push updates/alcove-appcast.xml. Copies of Alcove then offer the new version.
// The private key never goes in this repository, and GitHub never sees it.
import { createPrivateKey, createPublicKey, sign, verify } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = join(fileURLToPath(import.meta.url), '..', '..');
const [zipPath, tag] = process.argv.slice(2);
const keyPath = (process.env.ALCOVE_SIGNING_KEY || process.env.FOLIO_SIGNING_KEY);
if (!zipPath || !/^mac-v[0-9.]+$/.test(tag || '')) throw new Error('Give the downloaded Alcove.zip and its tag, for example mac-v1.1');
if (!keyPath) throw new Error('Set ALCOVE_SIGNING_KEY to the private key file');

const zip = readFileSync(zipPath);
const plist = execFileSync('unzip', ['-p', zipPath, 'Alcove.app/Contents/Info.plist'], { encoding: 'utf8', maxBuffer: 1 << 20 });
const key = name => {
  const m = plist.match(new RegExp(`<key>${name}</key>\\s*<(string|integer)>([^<]*)</`));
  if (!m) throw new Error(`Info.plist has no ${name}`);
  return m[2];
};
const short = key('CFBundleShortVersionString'), build = key('CFBundleVersion');
const minOS = key('LSMinimumSystemVersion');
const appKey = key('SUPublicEDKey');

const priv = createPrivateKey(readFileSync(keyPath));
const pub = createPublicKey(priv).export({ format: 'der', type: 'spki' }).subarray(-32).toString('base64');
if (pub !== appKey) throw new Error('This key does not match SUPublicEDKey in the app');
const sig = sign(null, zip, priv);
if (!verify(null, zip, createPublicKey(priv), sig)) throw new Error('Signature check failed');

const url = `https://github.com/curtmac01/alcove/releases/download/${tag}/Alcove.zip`;
const notes = `https://github.com/curtmac01/alcove/releases/tag/${tag}`;
const xml = `<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0" xmlns:sparkle="http://www.andymatuschak.org/xml-namespaces/sparkle">
  <channel>
    <title>Alcove</title>
    <item>
      <title>Alcove ${short}</title>
      <pubDate>${new Date().toUTCString()}</pubDate>
      <sparkle:version>${build}</sparkle:version>
      <sparkle:shortVersionString>${short}</sparkle:shortVersionString>
      <sparkle:minimumSystemVersion>${minOS}</sparkle:minimumSystemVersion>
      <sparkle:fullReleaseNotesLink>${notes}</sparkle:fullReleaseNotesLink>
      <enclosure url="${url}" length="${zip.length}" type="application/octet-stream" sparkle:edSignature="${sig.toString('base64')}"/>
    </item>
  </channel>
</rss>
`;
writeFileSync(join(root, 'updates', 'alcove-appcast.xml'), xml);
console.log(`Signed Alcove ${short} (build ${build}), ${zip.length} bytes, for ${tag}`);
