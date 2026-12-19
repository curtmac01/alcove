// Makes a zip of made-up Markdown notes for trying Alcove with a big library.
//
//   node tools/test-notes.mjs              3000 notes in alcove-test-notes.zip
//   node tools/test-notes.mjs 10000 big.zip
//
// Import the zip in the browser preview (node tools/preview.mjs), in Settings > Data > Import.
// The notes land in their own notebook, "Imported Notes", with subfolders as notebooks, tags, checklists,
// links between notes, a few very long notes and dates spread over three years. Nothing in them is real.
import { writeFileSync } from 'node:fs';
import { deflateRawSync, crc32 } from 'node:zlib';

const count = Number(process.argv[2] || 3000), out = process.argv[3] || 'alcove-test-notes.zip';
const W = ('alpha bravo coffee meeting budget garden river planning design travel paris kitchen recipe project launch review '
  + 'draft idea quarter sprint invoice client photo summer winter train book chapter music guitar running school homework '
  + 'family weekend market report notes question answer server bug fix release lake mountain bicycle').split(' ');
let seed = 7;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const pick = a => a[Math.floor(rnd() * a.length)];
const words = n => Array.from({ length: n }, () => pick(W)).join(' ');
const cap = s => s[0].toUpperCase() + s.slice(1);
const sentence = () => cap(words(6 + Math.floor(rnd() * 14))) + '.';

const folders = [];
for (let i = 0; i < 10; i++) {
  const top = cap(words(2));
  folders.push(top);
  for (let j = 0; j < 3; j++) folders.push(`${top}/${cap(words(1))} ${j + 1}`);
}
const tags = Array.from({ length: 60 }, (_, i) => `${pick(W)}-${i}`);
const titles = new Set();
const notes = [];
for (let i = 0; i < count; i++) {
  let title; do title = cap(words(2 + Math.floor(rnd() * 4))); while (titles.has(title)); titles.add(title);
  notes.push({ title, folder: rnd() < 0.9 ? pick(folders) : '' });
}
const day = 864e5, now = Date.now();
const iso = t => new Date(t).toISOString();
const files = [];
for (const n of notes) {
  const created = now - Math.floor(rnd() * 3 * 365 * day), updated = created + Math.floor(rnd() * (now - created));
  const tg = rnd() < 0.6 ? [pick(tags), ...(rnd() < 0.3 ? [pick(tags)] : [])] : [];
  const parts = [];
  for (let k = 1 + Math.floor(rnd() * 8); k > 0; k--) {
    const r = rnd();
    if (r < 0.45) parts.push(Array.from({ length: 1 + Math.floor(rnd() * 4) }, sentence).join(' '));
    else if (r < 0.6) parts.push('## ' + cap(words(3)));
    else if (r < 0.75) parts.push(Array.from({ length: 2 + Math.floor(rnd() * 5) }, () => '- ' + words(4)).join('\n'));
    else if (r < 0.88) parts.push(Array.from({ length: 2 + Math.floor(rnd() * 5) }, () => `- [${rnd() < 0.4 ? 'x' : ' '}] ${words(4)}`).join('\n'));
    else if (r < 0.93) parts.push('> ' + sentence());
    else parts.push('```\n' + words(8) + '\n```');
  }
  if (rnd() < 0.15) parts.push(`See [[${pick(notes).title}]] for more.`);
  if (rnd() < 0.02) parts.push(Array.from({ length: 400 }, sentence).join(' '));
  const md = `---\ntitle: ${n.title}\ncreated: ${iso(created)}\nupdated: ${iso(updated)}\ntags: [${tg.join(', ')}]\n---\n\n${parts.join('\n\n')}\n`;
  files.push([`Alcove Test Notes/${n.folder ? n.folder + '/' : ''}${n.title}.md`, Buffer.from(md)]);
}

// A plain zip file, deflated.
const local = [], central = [];
let offset = 0;
for (const [name, data] of files) {
  const nm = Buffer.from(name), z = deflateRawSync(data), crc = crc32(data);
  const h = Buffer.alloc(30);
  h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x800, 6); h.writeUInt16LE(8, 8);
  h.writeUInt32LE(crc, 14); h.writeUInt32LE(z.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(nm.length, 26);
  const c = Buffer.alloc(46);
  c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x800, 8); c.writeUInt16LE(8, 10);
  c.writeUInt32LE(crc, 16); c.writeUInt32LE(z.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(nm.length, 28); c.writeUInt32LE(offset, 42);
  local.push(h, nm, z); central.push(c, nm);
  offset += 30 + nm.length + z.length;
}
const cd = Buffer.concat(central), end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
writeFileSync(out, Buffer.concat([...local, cd, end]));
console.log(`Wrote ${files.length} made-up notes to ${out}`);
