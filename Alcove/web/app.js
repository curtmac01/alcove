import * as C from './crypto.js';

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
// The iPhone app sets folioPlatform and folioBioName before this runs (see FolioPhone/WebController.swift).
const PHONE = window.folioPlatform === 'ios';
const DEV = PHONE ? 'iPhone' : 'Mac';
const BIO = window.folioBioName || 'Touch ID';
const OTHER = 'other device';
if (PHONE) document.documentElement.classList.add('phone');
if (PHONE && window.folioFloatingKeyboardBar) document.documentElement.classList.add('kbfloat');
if (PHONE) document.querySelector('meta[name=viewport]').content += ',maximum-scale=1';

// ---------- icons ----------
const cloudOutline = 'M6 19a5 5 0 0 1-1-10 7 7 0 0 1 13.6 1A4.5 4.5 0 0 1 18 19Z';
const P = {
  cloudidle: cloudOutline, clouddone: cloudOutline + 'M9 12l2 2 4-4',
  cloudwarning: cloudOutline + 'M12 8v4m0 3h.01', cloudoffline: cloudOutline + 'M2 2l20 20',
  cloudbusy: cloudOutline + 'M8 13l3-3v6m5-5-3 3V8',
  expand: 'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
  contract: 'M9 4v5H4m16 0h-5V4m0 16v-5h5M4 15h5v5',
  tray: 'M3 13h5l1.5 2.5h5L16 13h5M5.5 5h13l2.5 8v6H3v-6z',
  star: 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z',
  cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  trash: 'M4 7h16M9.5 7V4h5v3M6 7l1 13h10l1-13',
  hash: 'M5 9h14M5 15h14M10 4L8 20M16 4l-2 16',
  book: 'M7.5 3.5h10a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5h-10a1.5 1.5 0 0 1-1.5-1.5V5a1.5 1.5 0 0 1 1.5-1.5zM10.5 3.5v17M4 7.5h4M4 12h4M4 16.5h4',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  unlock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 6.8-1.2',
  pin: 'M9 4h6l-1 6 3 3H7l3-3zM12 13v7',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  tag: 'M3.5 12.5V4.5a1 1 0 0 1 1-1h8l8 8-9 9zM8 8h.01',
  bell: 'M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 20.5a2 2 0 0 0 4 0',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  vmore: 'M12 5h.01M12 12h.01M12 19h.01',
  undo: 'M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
  redo: 'M15 14l5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13',
  back: 'M15 5l-7 7 7 7',
  menu: 'M4 7h16M4 12h16M4 17h16',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  face: 'M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M9 9.5v1M15 9.5v1M12 9.5v3.5h-1M9.5 15.5c1.4 1 3.6 1 5 0',
  fingerprint: 'M6.5 6.5A7.5 7.5 0 0 1 19.5 11v1.5M4.5 10.5a7.5 7.5 0 0 0-.3 2M8 18.5c.8-1.5 1-3.2 1-5a3 3 0 0 1 6 0v1.5M12 13.5c0 3-1 5.5-2.5 7M15 18c-.3 1-.7 2-1.2 2.8M18.5 16.5c-.2.8-.4 1.6-.7 2.3',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  sort: 'M7 4v16M4 17l3 3 3-3M17 20V4M14 7l3-3 3 3',
  restore: 'M4 12a8 8 0 1 0 2.3-5.7M4 4v5h5',
  x: 'M7 7l10 10M17 7L7 17',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  dl: 'M12 4v12M7 11l5 5 5-5M5 20h14',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
  palette: 'M12 21a9 9 0 1 1 9-9c0 2.5-2 3-3.5 3H15a2 2 0 0 0-1.5 3.3A1.6 1.6 0 0 1 12 21zM7.5 11h.01M10.5 7.5h.01M15 7.5h.01',
  edit: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
  notes: 'M8 3.5h8l3 3V17H8zM16 3.5v3h3M5 7v13.5h11',
  folder: 'M7.5 3.5h10a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5h-10a1.5 1.5 0 0 1-1.5-1.5V5a1.5 1.5 0 0 1 1.5-1.5zM10.5 3.5v17M4 7.5h4M4 12h4M4 16.5h4',
  folderOpen: 'M7.5 3.5h10a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5h-10a1.5 1.5 0 0 1-1.5-1.5V5a1.5 1.5 0 0 1 1.5-1.5zM10.5 3.5v17M4 7.5h4M4 12h4M4 16.5h4',
  newfolder: 'M7.5 3.5h10a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5h-10a1.5 1.5 0 0 1-1.5-1.5V5a1.5 1.5 0 0 1 1.5-1.5zM4 7.5h4M4 12h4M4 16.5h4M14.5 9.5v5M12 12h5',
  calcheck: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M9 15l2 2 4-4',
  flash: 'M11 20H4V6h16v4.5M4 10h16M8 3v4M16 3v4M17 13a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM17 15.2V17l1.2 1',
  sliders: 'M3 6h10m4 0h4M3 12h4m4 0h10M3 18h10m4 0h4M17 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M11 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  newnote: 'M12 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6M17.5 3.5a2.1 2.1 0 0 1 3 3L12 15l-4 1 1-4z',
  today: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M11 14h2v2h-2z',
  collapse: 'M7 4l5 5 5-5M7 20l5-5 5 5',
  chev: 'M9 6l6 6-6 6',
  kbdown: 'M4 5h16v9H4zM8 8h.01M12 8h.01M16 8h.01M8 11h8M9 18l3 3 3-3',
  chevL: 'M15 6l-6 6 6 6',
  home: 'M4 10.5L12 4l8 6.5V20h-5.5v-6h-5v6H4z',
  share: 'M12 3v12M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7',
  sidebarR: 'M4 5h16v14H4zM15 5v14',
  sidebarL: 'M4 5h16v14H4zM9 5v14',
  cards: 'M4 4h16v7H4zM4 14h16v6H4z',
  listv: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  tpl: 'M4 4h16v5H4zM4 12h7v8H4zM14 12h6v8h-6z',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  clip: 'M20 11.5l-7.8 7.8a5 5 0 0 1-7.1-7.1l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4L15 6.9',
  history: 'M4 12a8 8 0 1 0 2.3-5.7M4 4v5h5M12 8v4l3 2',
  cmd: 'M9 6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3z',
  file: 'M7 3.5h7l4 4v13H7zM14 3.5v4h4',
  import: 'M12 15V3M7 10l5 5 5-5M5 21h14',
  numlist: 'M10 6h10M10 12h10M10 18h10M4 5h1.5v3M4 11.5h2.5L4 14.5h2.5',
  goals: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M8 12l3 3 5-6',
  checks: 'M4 5h5v5H4zM4 14h5v5H4zM5.5 16.5l1.2 1.2 2-2.5M13 7.5h7M13 16.5h7',
  quote: 'M6 6v12M10 8h10M10 12h10M10 16h7',
  code: 'M8 7l-5 5 5 5M16 7l5 5-5 5',
  rule: 'M4 12h16',
  globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9M12 3c-2.5 2.5-3.5 5.5-3.5 9s1 6.5 3.5 9',
  indentR: 'M3 4h18M12 9h9M12 15h9M3 20h18M4 9l3 3-3 3',
  indentL: 'M3 4h18M12 9h9M12 15h9M3 20h18M7 9l-3 3 3 3',
  clearfmt: 'M5 5h11M10.5 5L7 19M14 13l6 6M20 13l-6 6',
  paint: 'M12 3a9 9 0 1 0 0 18c1.1 0 1.6-.8 1.6-1.6 0-.9-.7-1.3-.7-2.1 0-.9.7-1.5 1.6-1.5H17a4 4 0 0 0 4-4c0-4.4-4-8.8-9-8.8zM7.5 11h.01M10 7.5h.01M14.5 7.5h.01'
};
const ic = (n, color = 'currentColor', size = 16, fill = false) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill ? color : 'none'}" stroke="${color}" stroke-width="${n === 'more' || n === 'vmore' ? 3 : 1.9}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[n]}"/></svg>`;

const COLORS = [
  { id: 'red', name: 'Red', hex: '#f2455f' }, { id: 'orange', name: 'Orange', hex: '#ff8a3d' },
  { id: 'yellow', name: 'Yellow', hex: '#f5b80c' }, { id: 'green', name: 'Green', hex: '#46b85a' },
  { id: 'blue', name: 'Blue', hex: '#1b7cf2' }, { id: 'purple', name: 'Purple', hex: '#9b5de5' },
  { id: 'gray', name: 'Gray', hex: '#8e8e93' }
];
const colorHex = id => COLORS.find(c => c.id === id)?.hex;

// ---------- state ----------
let store, keyring, cipher = null, vaultC = null, vaultTimer = null, hasSodium = false;
// Every decrypted record, also filed by type, so "all notes" or "the settings" don't walk every record
// (version history included) each time. Records never change type once made.
class ItemMap extends Map {
  constructor() { super(); this.byType = new Map(); }
  set(id, o) {
    const old = super.get(id);
    if (old && old.type !== o?.type) this.byType.get(old.type)?.delete(id);
    super.set(id, o);
    if (o?.type) { let m = this.byType.get(o.type); if (!m) this.byType.set(o.type, m = new Map()); m.set(id, o); }
    return this;
  }
  delete(id) { const old = super.get(id); if (old) this.byType.get(old.type)?.delete(id); return super.delete(id); }
  clear() { this.byType.clear(); super.clear(); }
  ofType(t) { const m = this.byType.get(t); return m ? [...m.values()] : []; }
  firstOf(t) { const m = this.byType.get(t); if (m) for (const v of m.values()) return v; return undefined; }
}
const items = new ItemMap();
let view = { kind: 'notes' }, sel = null, q = '', openLocked = null, loadedId = null;
const dirty = new Set(); let flushTimer = null, flushing = null, bodyTimer = null;
let lastActive = Date.now(), ticker = null;
const downloadsP = (async () => { try { return await window.claude?.use?.('downloads'); } catch { return null; } })();

const all = t => items.ofType(t);
const notes = () => all('note');
const settings = () => items.firstOf('settings');
const vaultMeta = () => items.firstOf('vault');
const byTitle = (a, b) => (a.title || '').localeCompare(b.title || '');

// ---------- persistence ----------
function save(o) {
  items.set(o.id, o); dirty.add(o.id); lastSave.set(o.id, performance.now());
  if (o.type === 'file' && o.data) unsaved += o.data.length;
  scheduleFlush();
}
function removeItem(id) {
  if (items.get(id)?.stub) indexSoon();
  items.delete(id); forget(id); dirty.add(id); lastSave.set(id, performance.now()); scheduleFlush();
}
const lastSave = new Map(); // when each record last changed here, so sync can tell a record it read is already old
let unsaved = 0; // characters of attachment data waiting to be saved
// Long jobs call this between records, so new attachments are saved and let go rather than piling up in memory.
async function ease(limit = 16e6) {
  lastActive = Date.now(); // working isn't being away, so automatic locking waits
  if (unsaved > limit && !await flush()) throw Error('Some items could not be saved. Check that this device has free storage, then try again.');
}

// Leaving a note sends its changes to the other devices now, instead of after the pause that groups typing together.
let edited = false, shownNote = null;
async function sendEdits() {
  if (!cipher || !edited || !syncH()) return;
  edited = false; const active = cipher;
  await commitBody(); if (!await flush() || cipher !== active) return;
  edited = false;
  try { const st = await syncCall('now'); if (cipher === active && cloudCalm && st?.on) cloudState(st); } catch { /* the regular check sends it */ }
}

// ---------- records that stay on disk ----------
// Attachments and earlier versions can be far larger than all the notes together, so only their details are kept in
// memory: a "stub" with everything except a file's data or a version's text. fullItem(id) reads and opens the whole
// record when something needs it.
// Every record's type is inside its encryption, so a sealed index (meta "lazyIndex") remembers the stubs. It never
// leaves this device, and it's only a shortcut: ids it doesn't know are opened normally and added, and ids that are
// gone are dropped. Losing it, or closing Alcove before it's written, costs one slower start and nothing else.
let lazy = false; // false when an older app can't read single records; then everything stays in memory as before
let indexDirty = false, indexTimer = null;
const INDEX_AD = new TextEncoder().encode('alcove:index:1');
const opened = new Map(); let openedSize = 0; // whole records used lately, oldest first
const OPENED_MAX = PHONE ? 24e6 : 96e6;
const weight = o => (o.data || o.html || '').length;
// A short fingerprint of a version's text, to tell whether a note changed since. It is only kept encrypted.
function textSig(s) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `${s.length}:${(b >>> 0).toString(36)}${(a >>> 0).toString(36)}`;
}
const wordsIn = html => (String(html || '').replace(/<\/?(?:b|i|u|s|a|em|strong|span|mark|code|sub|sup)\b[^>]*>/gi, '').replace(/<[^>]*>|&nbsp;/g, ' ').match(/\S+/g) || []).length;
function slim(o) {
  if (!lazy || o.stub) return o;
  if (o.type === 'file') { const { data, ...rest } = o; return { ...rest, stub: true }; }
  if (o.type === 'version') { const { html, ...rest } = o; return { ...rest, fileRefs: fileRefsIn(html), words: wordsIn(html), sig: textSig(html || ''), stub: true }; }
  return o;
}
function forget(id) { const o = opened.get(id); if (o) { opened.delete(id); openedSize -= weight(o); } }
function remember(o) {
  forget(o.id); if (weight(o) > OPENED_MAX) return;
  opened.set(o.id, o); openedSize += weight(o);
  for (const id of opened.keys()) { if (openedSize <= OPENED_MAX) break; forget(id); }
}
/** The whole record, or undefined if it's missing, damaged, or Alcove locked meanwhile. Never save() a changed stub. */
async function fullItem(id) {
  const o = items.get(id); if (!o?.stub) return o;
  const kept = opened.get(id); if (kept) { remember(kept); return kept; }
  const active = cipher;
  try {
    const [rec] = await store.some([id]); if (!rec || cipher !== active) return;
    const r = await C.openJSON(active, rec, C.itemAD(id));
    if (cipher !== active || items.get(id)?.type !== r.type) return;
    remember(r); return r;
  } catch { /* reported by whoever asked */ }
}
// Saved every few seconds while changes keep coming, so closing Alcove during a long import costs little.
function indexSoon() { indexDirty = true; indexTimer ||= setTimeout(saveIndex, 3000); }
async function saveIndex() {
  clearTimeout(indexTimer); indexTimer = null;
  const active = cipher; if (!indexDirty || !lazy || !active) return;
  indexDirty = false;
  try {
    const box = await C.sealJSON(active, { v: 1, list: [...all('file'), ...all('version')].filter(o => o.stub) }, INDEX_AD);
    if (cipher === active) await store.setMeta('lazyIndex', box);
  } catch { indexDirty = true; /* tried again with the next change, or rebuilt at the next start */ }
}
async function readIndex() {
  try {
    const box = await store.getMeta('lazyIndex'); if (!box) return new Map();
    const { v, list } = await C.openJSON(cipher, box, INDEX_AD);
    return new Map(v === 1 ? list.filter(o => o.stub && (o.type === 'file' || o.type === 'version')).map(o => [o.id, o]) : []);
  } catch { return new Map(); }
}
/** Reads records a batch at a time: fn(id, sealed record or null). Stops if fn returns false. */
async function eachRecord(ids, fn) {
  for (let i = 0; i < ids.length;) {
    const got = await store.some(ids.slice(i, i + 1000));
    if (!got.length) throw Error('Storage did not answer.');
    for (const rec of got) if (await fn(ids[i++], rec) === false) return;
  }
}
const emptyStore = async () => { const ids = await store.ids(); return ids ? !ids.length : !(await store.all()).length; };
function scheduleFlush() { clearTimeout(flushTimer); setSaving(true); flushTimer = setTimeout(flush, 350); }
// Saves every changed record. A record that fails to save (a full disk, a busy database) stays waiting and is
// tried again, with longer gaps, until it saves; "Not saved" shows meanwhile. Returns false while anything is unsaved.
let saveFails = 0, retryTimer = null;
async function flush() {
  clearTimeout(flushTimer); clearTimeout(retryTimer); retryTimer = null;
  if (flushing) await flushing;
  let error = null; const saved = dirty.size > 0;
  flushing = (async () => {
    const ids = [...dirty]; dirty.clear(); unsaved = 0;
    for (const id of ids) {
      try {
        const o = items.get(id);
        if (!o) await store.del(id);
        else if (o.stub) continue; // already saved whole; only its details are in memory
        else {
          await store.put({ id, ...(await C.sealJSON(cipher, o, C.itemAD(id))) });
          const s = slim(o);
          if (s !== o && items.get(id) === o && !dirty.has(id)) { items.set(id, s); remember(o); indexSoon(); }
        }
      } catch (e) { error ||= e; dirty.add(id); }
    }
  })();
  try { await flushing; } catch (e) { error ||= e; }
  flushing = null;
  if (cloudCalm && saved && !error) { cloudNotice('Syncing…', 'Saving to iCloud Drive', true); cloudSoon(3000); }
  if (!error) { if (saveFails) toast('Your changes are saved'); saveFails = 0; setSaving(dirty.size > 0); return dirty.size === 0; }
  console.error(error);
  if (!saveFails++) toast("Alcove couldn't save your latest changes. It keeps trying: " + (error.message || error));
  setSaving('failed');
  if (cipher) retryTimer = setTimeout(flush, Math.min(60000, 2000 * 2 ** Math.min(saveFails - 1, 5)));
  return false;
}
function touch(n) { n.updatedAt = Date.now(); edited = true; save(n); listEdits.add(n.id); queueList(true); }
// After an edit, a long list changes only the edited rows (see patchList), so typing stays quick with thousands of notes.
let listQ = null, listFull = false; const listEdits = new Set();
function queueList(edit) {
  if (!edit) listFull = true;
  clearTimeout(listQ); listQ = setTimeout(() => {
    if (!cipher || !settings()) return; // locked, or the notes are being read again
    const ids = [...listEdits], full = listFull; listEdits.clear(); listFull = false;
    if (full || !ids.length || !patchList(ids)) renderList();
    renderSide();
  }, 250);
}

// ---------- sanitizing ----------
const PUR = { ALLOWED_TAGS: ['p', 'div', 'br', 'h1', 'h2', 'h3', 'b', 'strong', 'i', 'em', 'u', 's', 'strike', 'del', 'ul', 'ol', 'li', 'blockquote', 'pre', 'code', 'a', 'hr', 'span', 'img', 'mark', 'table', 'thead', 'tbody', 'tr', 'th', 'td'], ALLOWED_ATTR: ['href', 'data-checked', 'data-open', 'data-folded', 'class', 'data-note', 'data-file', 'alt'], ALLOW_DATA_ATTR: false };
const REF_ID = /^[\w-]{6,64}$/;
if (window.DOMPurify) {
  // Pictures are kept only as references to an encrypted attachment; their data is filled in when shown, never stored in the note.
  DOMPurify.addHook('uponSanitizeElement', (n, d) => { if (d.tagName === 'img' && !REF_ID.test(n.getAttribute?.('data-file') || '')) n.parentNode?.removeChild(n); });
  DOMPurify.addHook('afterSanitizeAttributes', n => {
    const t = n.tagName;
    const keep = t === 'UL' ? ['checklist', 'toggle'] : t === 'OL' ? ['checklist'] : t === 'A' ? ['wikilink', 'attach'] : [];
    if (n.hasAttribute('class')) { const c = n.getAttribute('class').split(/\s+/).filter(x => keep.includes(x)); c.length ? n.setAttribute('class', c[0]) : n.removeAttribute('class'); }
    if (n.hasAttribute('data-checked') && t !== 'LI') n.removeAttribute('data-checked');
    if (n.hasAttribute('data-open') && (t !== 'LI' || n.getAttribute('data-open') !== 'false')) n.removeAttribute('data-open');
    if (n.hasAttribute('data-folded') && (!/^H[123]$/.test(t) || n.getAttribute('data-folded') !== 'true')) n.removeAttribute('data-folded');
    if (n.hasAttribute('alt') && t !== 'IMG') n.removeAttribute('alt');
    const note = n.getAttribute('data-note'), file = n.getAttribute('data-file');
    if (note !== null && !(t === 'A' && REF_ID.test(note) && n.getAttribute('class') === 'wikilink')) n.removeAttribute('data-note');
    if (file !== null && !((t === 'IMG' || (t === 'A' && n.getAttribute('class') === 'attach')) && REF_ID.test(file))) n.removeAttribute('data-file');
    if (t === 'A') {
      if (n.hasAttribute('data-note') || n.hasAttribute('data-file')) { n.removeAttribute('href'); n.removeAttribute('rel'); n.removeAttribute('target'); return; }
      if (n.getAttribute('class')) n.removeAttribute('class');
      const h = n.getAttribute('href') || ''; if (!/^(https?:|mailto:)/i.test(h)) n.removeAttribute('href'); n.setAttribute('rel', 'noopener noreferrer'); n.setAttribute('target', '_blank');
    }
  });
}
// Many web pages and emails use tables only for layout. Pasting keeps a table when it has header cells, as real ones do.
const cleanPaste = html => clean(html).replace(/<table>(?:(?!<th>)[\s\S])*?<\/table>/g, m => m.replace(/<\/tr>/g, '<br>').replace(/<\/td>/g, ' ').replace(/<\/?(?:table|thead|tbody|tr|td)>/g, ''));
function clean(html) {
  if (window.DOMPurify) return DOMPurify.sanitize(html || '', PUR);
  const t = new DOMParser().parseFromString(html || '', 'text/html').body.textContent || '';
  return esc(t).replace(/\n/g, '<br>');
}

// ---------- small UI helpers ----------
function toast(msg, action, keep) { // keep: it stays until the caller removes it
  const t = document.createElement('div'); t.className = 'toast'; t.innerHTML = `<span>${esc(msg)}</span>`;
  if (action) {
    const b = document.createElement('button');
    b.textContent = action.label;
    // Blurring the editor moves the toast down before the tap can finish.
    if (PHONE) b.onmousedown = e => e.preventDefault();
    b.onclick = () => { action.run(); t.remove(); };
    t.append(b);
  }
  $('#toasts').append(t); if (!keep) setTimeout(() => t.remove(), action ? 9000 : 3500);
  return t;
}
let popEl = null;
function closePop() { popEl?.remove(); popEl = null; }
// A second tap on the button that opened a menu closes it, as menus do elsewhere: the tap that closes it isn't also
// taken as a tap to open it again.
let popFrom = null, popClosedBy = null, popClosedAt = 0;
function menu(anchor, entries) {
  if (anchor && anchor === popClosedBy && Date.now() - popClosedAt < 800) { popClosedBy = null; return; }
  closePop(); popFrom = anchor;
  const m = document.createElement('div'); m.className = 'pop'; m.setAttribute('role', 'menu');
  for (const e of entries) {
    if (e === '-') { m.append(document.createElement('hr')); continue; }
    if (e.colors) {
      const w = document.createElement('div'); w.className = 'colors';
      for (const c of [{ id: null, hex: 'transparent' }, ...COLORS]) {
        const b = document.createElement('button'); b.title = c.name || 'No color'; b.setAttribute('aria-label', b.title);
        b.style.background = c.hex; if (!c.id) b.style.border = '1.5px dashed var(--ink3)';
        if (c.id === e.value) b.classList.add('on');
        b.onclick = () => { closePop(); e.pick(c.id); }; w.append(b);
      }
      m.append(w); continue;
    }
    const b = document.createElement('button'); b.setAttribute('role', 'menuitem');
    if (e.danger) b.className = 'danger';
    b.innerHTML = (e.check !== undefined ? `<span class="ck">${e.check ? ic('check', 'currentColor', 14) : ''}</span>` : '') + (e.icon || '') + `<span>${esc(e.label)}</span>`;
    b.onclick = () => { closePop(); e.act(); }; m.append(b);
  }
  document.body.append(m); popEl = m;
  const r = anchor.getBoundingClientRect(); const mw = m.offsetWidth, mh = m.offsetHeight;
  m.style.left = Math.max(8, Math.min(innerWidth - mw - 8, r.left)) + 'px';
  m.style.top = (r.bottom + mh + 8 > innerHeight ? Math.max(8, r.top - mh - 4) : r.bottom + 4) + 'px';
  if (anchor.matches?.('[data-overflow]')) m.classList.add('formatMenu');
  if (PHONE && m.classList.contains('formatMenu')) {
    // Keep the keyboard and caret in place while choosing a formatting action.
    m.addEventListener('mousedown', e => e.preventDefault());
  } else m.querySelector('button')?.focus();
}
document.addEventListener('pointerdown', e => {
  if (!popEl || popEl.contains(e.target)) return;
  if (popFrom?.contains?.(e.target)) { popClosedBy = popFrom; popClosedAt = Date.now(); }
  closePop();
}, true);

function dialog({ title, text, fields = [], ok = 'OK', cancel = 'Cancel', danger, wide, html, onOpen, stay }) { // stay: only its buttons close it
  return new Promise(resolve => {
    const s = document.createElement('div'); s.id = 'scrim';
    const f = document.createElement('form'); f.className = 'dlg' + (wide ? ' ' + (wide === true ? 'wide' : wide) : ''); f.setAttribute('role', 'dialog'); f.setAttribute('aria-modal', 'true');
    let h = `<h2>${esc(title)}</h2>` + (text ? `<p>${esc(text)}</p>` : '') + (html || '');
    for (const fl of fields) {
      if (fl.type === 'checkbox') h += `<label class="chk"><input type="checkbox" name="${fl.id}" ${fl.value ? 'checked' : ''}> ${esc(fl.label)}</label>`;
      else if (fl.type === 'select') h += `<label for="f_${fl.id}">${esc(fl.label)}</label><select class="field" id="f_${fl.id}" name="${fl.id}">${fl.options.map(o => `<option value="${esc(o.value)}" ${o.value == fl.value ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select>`;
      else if (fl.type === 'textarea') h += `<textarea name="${fl.id}" readonly aria-label="${esc(fl.label || title)}">${esc(fl.value)}</textarea>`;
      else h += `<label for="f_${fl.id}">${esc(fl.label)}</label><input class="field" id="f_${fl.id}" name="${fl.id}" type="${fl.type || 'text'}" value="${esc(fl.value ?? '')}" placeholder="${esc(fl.placeholder || '')}" ${fl.type === 'password' ? 'autocomplete="new-password"' : 'autocomplete="off"'}>`;
    }
    h += `<div class="lockmsg" data-msg></div><div class="acts">${cancel ? `<button type="button" class="btn" data-x>${esc(cancel)}</button>` : ''}${ok ? `<button class="btn ${danger ? 'danger' : 'primary'}">${esc(ok)}</button>` : ''}</div>`;
    f.innerHTML = h; s.append(f); document.body.append(s);
    const done = v => { s.remove(); document.removeEventListener('keydown', key, true); resolve(v); };
    const key = e => { if (e.key === 'Escape' && [...document.querySelectorAll('#scrim')].at(-1) === s) { e.stopPropagation(); if (!stay) done(null); } }; // Only the top dialog closes.
    document.addEventListener('keydown', key, true);
    f.querySelector('[data-x]')?.addEventListener('click', () => done(null));
    s.addEventListener('pointerdown', e => { if (e.target === s && !stay) done(null); });
    f.onsubmit = async e => {
      e.preventDefault();
      const v = {}; for (const fl of fields) { const el = f.elements[fl.id]; v[fl.id] = fl.type === 'checkbox' ? el.checked : el.value; }
      if (fields.validate) { const err = await fields.validate(v); if (err) { f.querySelector('[data-msg]').textContent = err; return; } }
      done(v);
    };
    f.setMsg = m => { f.querySelector('[data-msg]').textContent = m; };
    f.close = () => done(null);
    onOpen?.(f);
    (f.querySelector('input,select,textarea:not([readonly])') || f.querySelector('button'))?.focus();
  });
}

// Settings > Advanced > Dates and Times: how dates, weekdays and times show around Alcove.
// (Daily, weekly and other periodic notes are named by their own formats under Daily Notes.)
const APP_DATE_FMTS = ['MM-DD-YYYY', 'DD-MM-YYYY', 'YYYY-MM-DD', 'MM/DD/YYYY', 'DD/MM/YYYY', 'YYYY/MM/DD', 'MMM D, YYYY', 'D MMM YYYY'];
const setv = (k, d) => { const v = settings()?.[k]; return v === undefined ? d : v; };
const appDateFmt = () => { const f = setv('dateFormat', 'MM-DD-YYYY'); return APP_DATE_FMTS.includes(f) ? f : 'MM-DD-YYYY'; };
const fmtDay = d => fmtDate(new Date(d), appDateFmt());
const fmtWeekday = (d, long = setv('dayFormat', 'short') === 'long') => new Date(d).toLocaleDateString(calLocale(), { weekday: long ? 'long' : 'short' });
const hour12 = () => { const t = setv('timeFormat', 'system'); return t === '12' ? true : t === '24' ? false : undefined; };
const fmtTime = ms => { const h = hour12(); return new Date(ms).toLocaleTimeString([], h === undefined ? { hour: 'numeric', minute: '2-digit' } : { hour: h ? 'numeric' : '2-digit', minute: '2-digit', hour12: h }); };
function rel(ms) {
  if (!ms) return '';
  const d = new Date(ms), n = new Date(), day = 864e5;
  const sd = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime();
  if (ms >= sd) return fmtTime(ms);
  if (ms >= sd - day) return 'Yesterday';
  return fmtDay(d);
}
function whenLabel(ms) {
  const d = new Date(ms), n = new Date(); const sd = new Date(n.getFullYear(), n.getMonth(), n.getDate());
  const dd = new Date(d.getFullYear(), d.getMonth(), d.getDate()); const diff = Math.round((dd - sd) / 864e5);
  const day = diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : diff === -1 ? 'Yesterday' : `${fmtWeekday(d)}, ${fmtDay(d)}`;
  return day + ' at ' + fmtTime(ms);
}
const toLocalInput = ms => { const d = new Date(ms); const p = x => String(x).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };

function strength(pw) {
  let s = 0; if (pw.length >= 8) s++; if (pw.length >= 12) s++; if (pw.length >= 16) s++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++; if (/\d/.test(pw)) s++; if (/[^A-Za-z0-9]/.test(pw)) s++;
  return Math.min(4, Math.floor(s * 4 / 6));
}

// ---------- lock screen ----------
// setup: the first screen of a new install. pwsetup: choose a password, where this device can't keep Alcove's key.
// unlock: the password. device: open with the key kept on this device (see "the device key" below).
let lockMode = '';
const linkBtn = (id, label) => `<button type="button" class="btn lklink" id="${id}">${label}</button>`;
const here = () => store?.native ? DEV : 'device';
function showRecoveryOptions() {
  const sheet = document.createElement('dialog');
  sheet.className = 'recovery-sheet';
  sheet.setAttribute('aria-labelledby', 'recovery-title');
  sheet.innerHTML = `<button class="dismiss" aria-label="Close" autofocus>${ic('x', 'currentColor', 22)}</button>
    <h2 id="recovery-title">Find your notes</h2><p>How did you save them?</p>`;
  const option = (icon, title, detail, action) => {
    const button = document.createElement('button');
    button.className = 'recovery-option';
    button.innerHTML = `${ic(icon, 'var(--blue)', 22)}<span>${title}<small>${detail}</small></span>${ic('chev', 'var(--ink3)', 15)}`;
    button.onclick = () => { sheet.close(); action(); };
    sheet.append(button);
    return button;
  };
  const cloud = option('lock', 'Recover from iCloud', 'Use iCloud Keychain to unlock synced notes.', recoverLibrary);
  cloud.hidden = true;
  option('folder', 'Choose a sync folder', 'Open a folder you set up manually.', syncJoinFromLock);
  option('restore', 'Restore a backup', 'Select an encrypted backup file.', restoreFromStart);
  sheet.querySelector('.dismiss').onclick = () => sheet.close();
  sheet.onclose = () => sheet.remove();
  document.body.append(sheet);
  sheet.showModal();
  syncStatus().then(status => { cloud.hidden = !status?.cloudAvailable; });
}

function showLock(mode, automatic = false) {
  lockMode = mode;
  $('#app').classList.add('hidden'); $('#lock').classList.remove('hidden');
  const f = $('#lockform'), fields = $('#lockfields'), msg = $('#lockmsg');
  msg.textContent = ''; f.onsubmit = e => e.preventDefault();
  const footer = mode === 'setup' ? 'Encrypted by default. Sync with your own iCloud.' : `Encrypted and kept on this ${here()}`;
  $('#lockfoot').innerHTML = `${ic('shield', 'currentColor', 12)} ${footer}` + (store.persistent ? '' : '<br>This browser blocked storage, so notes last only until you reload.');
  if (mode === 'setup') {
    $('#locktitle').textContent = 'Welcome to Alcove';
    $('#locktext').textContent = '';
    const protectedSetup = dev.available && dev.canPresence;
    const icon = protectedSetup && dev.bio ? (BIO === 'Face ID' ? 'face' : 'fingerprint') : protectedSetup ? 'lock' : 'book';
    const hint = protectedSetup ? `Use ${presenceWord()}` : dev.web ? 'A Private Place to Think' : 'Choose a password for your notes';
    fields.innerHTML = `<button class="startbox" id="go"><span class="sbico">${ic(icon, 'currentColor', 22)}</span><span class="sbtxt"><b>Get Started</b><small>${esc(hint)}</small></span>${ic('chev', 'currentColor', 16)}</button>
      ${linkBtn('restore', 'Restore from Backup')}${linkBtn('localStart', 'Use on This Device Only')}`;
    $('#restore').onclick = syncH() ? showRecoveryOptions : restoreFromStart;
    const go = $('#go'), localStart = $('#localStart');
    localStart.hidden = true;
    // iCloud can be signed out, turned off or slow. A new library must still be possible without it,
    // and it stays local until the person connects iCloud in Settings → Data.
    localStart.onclick = async () => {
      if (go.disabled) return;
      // With an iCloud library found, starting here makes a second, separate library. Nothing in iCloud changes.
      if (localStart.dataset.found && !await dialog({ title: 'Start a New Library?', ok: 'Start New Library',
        text: `Alcove found your notes in iCloud. A new library on this ${here()} starts empty and stays separate. Your iCloud notes stay as they are, and you can still recover them on another device.` })) return;
      startSetup('local');
    };
    async function inspect() {
      go.disabled = true;
      go.querySelector('b').textContent = 'Checking iCloud…';
      const status = await syncStatus();
      const state = !syncH() ? 'local' : !status ? 'unavailable' :
        !status.cloudSetup ? 'local' : status.cloudAvailable && !status.on ?
        await cloudCall('cloudProbe').catch(() => 'unavailable') : 'unavailable';
      if (go !== $('#go')) return;
      const fresh = state === 'local' || (state === 'empty' && !status.cloudEnabled && !dev.stored);
      const restore = state === 'restore';
      go.querySelector('b').textContent = fresh ? 'Get Started' : restore ? 'Recover from iCloud' : 'Retry';
      go.querySelector('small').textContent = fresh ? hint : restore ? 'Open your existing notes' : 'Check iCloud again';
      msg.textContent = fresh || restore ? '' : state === 'conflict' ? 'More than one iCloud library was found. Back up each device separately.' : 'Unable to check iCloud. If you already use Alcove on another device, check iCloud Drive and Keychain, then retry.';
      localStart.hidden = fresh || state === 'conflict';
      localStart.textContent = restore ? 'Start a New Library' : 'Use on This Device Only';
      if (restore) localStart.dataset.found = '1'; else delete localStart.dataset.found;
      f.onsubmit = e => { e.preventDefault(); if (!go.disabled) fresh || restore ? startSetup(state) : inspect(); };
      go.disabled = false;
    }
    void inspect();
    setTimeout(() => $('#go')?.focus(), 50);
    return;
  }
  if (mode === 'pwsetup') {
    $('#locktitle').textContent = 'Choose a Password';
    $('#locktext').textContent = "It locks every note before it's saved. Nobody can reset it for you, so keep it somewhere safe.";
    fields.innerHTML = `<div class="pwwrap"><input class="field" id="pw1" type="password" placeholder="Password (8+ characters)" autocomplete="new-password" aria-label="Password"><button type="button" class="pweye" id="pweye" aria-label="Show password">Show</button></div>
      <div class="meter"><i id="meter"></i></div>
      <button class="btn primary wide" id="go">Continue</button>${linkBtn('back', 'Back')}`;
    $('#pweye').onclick = () => { const i = $('#pw1'), show = i.type === 'password'; i.type = show ? 'text' : 'password'; $('#pweye').textContent = show ? 'Hide' : 'Show'; $('#pweye').setAttribute('aria-label', show ? 'Hide password' : 'Show password'); i.focus(); };
    $('#back').onclick = () => showLock('setup');
    $('#pw1').oninput = e => { const s = strength(e.target.value); const m = $('#meter'); m.style.width = (s + 1) * 20 + '%'; m.style.background = ['#f2455f', '#ff8a3d', '#f5b80c', '#46b85a', '#2fb3a3'][s]; };
    f.onsubmit = async e => {
      e.preventDefault();
      const a = $('#pw1').value;
      if (a.length < 8) return msg.textContent = 'Use at least 8 characters.';
      busy(true, 'Setting up…');
      try { const r = await C.createKeyring(a); await beginNew(r.keyring, r.cipher, automatic); setTimeout(offerBio, 900); }
      catch (err) { msg.textContent = err.message; } finally { busy(false); }
    };
    setTimeout(() => $('#pw1')?.focus(), 50);
    return;
  }
  if (mode === 'device') {
    const pres = dev.presence, face = BIO === 'Face ID';
    $('#locktitle').textContent = pres ? 'Alcove is locked' : 'Alcove';
    $('#locktext').textContent = pres ? `Use ${presenceWord()} to open your notes.` : 'Your notes are ready.';
    fields.innerHTML = `<button class="btn primary wide" id="go">${pres && dev.bio ? `${ic(face ? 'face' : 'fingerprint', 'currentColor', 15)} Unlock with ${BIO}` : pres ? 'Unlock' : 'Open Alcove'}</button>${hasPw() ? linkBtn('usepw', 'Use Password Instead') : ''}`;
    f.onsubmit = e => { e.preventDefault(); devUnlock(); };
    if ($('#usepw')) $('#usepw').onclick = () => showLock('unlock');
    if (devAuto) { devAuto = false; devUnlock(); }
    return;
  }
  $('#locktitle').textContent = 'Alcove is locked';
  $('#locktext').textContent = 'Enter your password to open your notes.';
  fields.innerHTML = `<input class="field" id="pw1" type="password" placeholder="Password" autocomplete="current-password" aria-label="Password">
    <button class="btn primary wide" id="go">Unlock</button>
    ${dev.stored ? linkBtn('usedev', dev.presence ? `Use ${dev.bio ? BIO : PHONE ? 'Your Passcode' : 'Your Mac Password'} Instead` : 'Open Without a Password') : ''}
    ${linkBtn('reset', 'Forgot it? Erase and start over')}`;
  if ($('#usedev')) $('#usedev').onclick = () => { showLock('device'); devUnlock(); };
  $('#reset').onclick = eraseFromLock;
  if (!dev.stored) bioStatus().then(st => {
    if (!st.enabled || !keyring || cipher || $('#bio') || !$('#pw1')) return;
    $('#locktext').textContent = `Use ${BIO}, or enter your password.`;
    $('#pw1').insertAdjacentHTML('beforebegin', `<button type="button" class="btn primary wide" id="bio" style="margin:0 0 12px">${ic(BIO === 'Face ID' ? 'face' : 'fingerprint', 'currentColor', 15)} Unlock with ${BIO}</button>`);
    $('#go').classList.remove('primary');
    $('#bio').onclick = () => bioUnlock();
    if (bioAuto) { bioAuto = false; bioUnlock(); }
  });
  f.onsubmit = async e => {
    e.preventDefault();
    busy(true, 'Opening…');
    try {
      const c = await C.openKeyring(keyring, $('#pw1').value);
      cipher = c; await loadAll(); enterApp();
      if (adoptDev) { adoptDev = false; adoptDevice(); }
    } catch (err) { msg.textContent = err.message === 'Wrong password' ? "That password didn't work." : err.message; $('#pw1').select(); }
    finally { busy(false); }
  };
  setTimeout(() => $('#pw1')?.focus(), 50);
}
async function eraseFromLock() {
  const v = await dialog({ title: 'Erase All Notes?', text: `Without ${hasPw() ? 'the password' : 'its key'}, your notes can't be opened. This deletes everything Alcove keeps on this ${here()} and can't be undone. Encrypted backups you exported are not affected.`, fields: [{ id: 'sure', label: 'I understand my notes will be gone', type: 'checkbox' }], ok: 'Erase Everything', danger: true });
  if (v?.sure) { await store.wipe(); await bioOff(); await devForget(); keyring = null; showLock('setup'); }
}
// A new install: its own key, kept on this device, then the starter notes. Touch ID or Face ID guards it where the device has them.
async function saveProtectedDevice() {
  if (!dev.web && !dev.canPresence) return false;
  try { return await devSave(!dev.web); } catch { return false; }
}
// Only a new library opts in. Existing local libraries, manual folder users and
// people who turned sync off must never be enrolled by an upgrade or unlock.
let settingUp = false;
async function startSetup(state) {
  if (settingUp || cloudWorking || lockMode !== 'setup' || cipher || keyring) return;
  settingUp = true;
  const fields = $('#lockfields'), msg = $('#lockmsg');
  fields.inert = true;
  msg.textContent = '';
  try {
    const automatic = state === 'empty';
    if (state === 'restore') {
      if (!dev.canPresence) throw Error('Enable device authentication to recover your iCloud notes.');
      return await recoverLibrary();
    }
    if (!automatic && state !== 'local') return;
    msg.textContent = '';
    if (!dev.available || (!dev.web && !dev.canPresence)) {
      showLock('pwsetup', automatic);
      return;
    }
    await startFresh(automatic);
  } catch (e) {
    msg.textContent = String(e.message || e);
  } finally { fields.inert = false; settingUp = false; }
}
async function startFresh(automatic) {
  const msg = $('#lockmsg');
  busy(true, 'Setting up…');
  let r = null, deviceSaved = false;
  try {
    r = await C.createDeviceKeyring(); keyring = r.keyring; cipher = r.cipher;
    // Only the standalone browser preview may use unprotected storage.
    if (!(await saveProtectedDevice())) {
      r.cipher.wipe(); cipher = null; keyring = null;
      msg.textContent = 'Device protection was not set up. Enable device authentication and try again.';
      return;
    }
    deviceSaved = true;
    await beginNew(r.keyring, r.cipher, automatic);
  } catch (err) {
    // A later rendering error must never delete the only saved key.
    if (deviceSaved) {
      $('#app').classList.add('hidden');
      $('#lock').classList.remove('hidden');
      $('#lockfields').replaceChildren();
      msg.textContent = 'Setup was interrupted. Reopen Alcove to try again.';
      return;
    }
    r?.cipher.wipe(); cipher = null; keyring = null;
    msg.textContent = err?.message || String(err);
  } finally { busy(false); }
}
async function beginNew(kr, c, automatic) {
  keyring = kr; cipher = c;
  await store.setMeta('keyring', keyring);
  const welcome = seed(automatic); await flush();
  if (automatic) await store.setMeta('cloud.pending', true);
  startInfo = {}; try { await store.setMeta('start', startInfo); } catch { /* storage may be blocked */ }
  enterApp(welcome);
}
// After notes come from another device or a backup: keep Alcove's key on this device too, so it opens without the password.
async function adoptDevice() {
  await devStatus(); if (!dev.available || dev.stored || !cipher) return;
  if (!(await saveProtectedDevice())) toast('Device protection was not set up. Your existing password is still required.');
}
// ---------- the device key ----------
// A new install keeps its data key on the device instead of asking for a password. The Mac and iPhone apps seal it with
// the Secure Enclave (see DeviceKey.swift), optionally behind Touch ID or Face ID with the device's own password as a
// fallback. In a browser it is kept in this browser's local storage, which is weaker. A password can be added later
// (Settings > Security) for manual folder sync and backup files.
const devH = () => window.webkit?.messageHandlers?.folioDevice;
const WEB_KEY = 'alcove.devicekey';
const NO_DEV = { available: false, stored: false, presence: false, canPresence: false, bio: false };
let dev = { ...NO_DEV }, devBusy = false, devAuto = true, adoptDev = false;
const hasPw = () => !!keyring?.wrap;
const noLock = () => dev.stored && !dev.presence;
const presenceWord = () => dev.bio ? `${BIO} or your ${PHONE ? 'passcode' : 'Mac password'}` : PHONE ? 'your passcode' : 'your Mac password';
const presenceLabel = () => dev.bio ? `${BIO} or ${PHONE ? 'Passcode' : 'Mac Password'}` : PHONE ? 'iPhone Passcode' : 'Mac Password';
function webStorageOK() { try { localStorage.setItem('alcove.t', '1'); localStorage.removeItem('alcove.t'); return true; } catch { return false; } }
async function devStatus() {
  const h = devH(), bio = !!(await bioStatus()).available;
  if (h) {
    try { const st = (await h.postMessage({ op: 'status' })) || {}; dev = { available: !!st.available, stored: !!st.stored, presence: !!st.presence, canPresence: !!st.canPresence, bio }; }
    catch { dev = { ...NO_DEV, bio }; }
  } else if (store && !store.native && store.persistent && webStorageOK()) {
    let k = null; try { k = localStorage.getItem(WEB_KEY); } catch { /* blocked */ }
    dev = { ...NO_DEV, available: true, stored: !!k, web: true };
  } else dev = { ...NO_DEV, bio };
  return dev;
}
async function devSave(presence) {
  const raw = cipher.exportRaw(); const key = C.b64e(raw); raw.fill(0);
  const h = devH(); let ok;
  if (h) ok = !!(await h.postMessage({ op: 'save', key, presence: !!presence }));
  else { localStorage.setItem(WEB_KEY, key); ok = true; }
  await devStatus(); return ok;
}
async function devLoad() { const h = devH(); if (h) return h.postMessage({ op: 'load' }); try { return localStorage.getItem(WEB_KEY); } catch { return null; } }
async function devForget() {
  const h = devH();
  if (h) { try { await h.postMessage({ op: 'forget' }); } catch { /* nothing kept */ } }
  else { try { localStorage.removeItem(WEB_KEY); } catch { /* blocked */ } }
  dev.stored = false; dev.presence = false;
}
// Is this the key for these notes? The keyring's check says so; older keyrings are tested against a few records.
async function fits(c) {
  const r = await C.keyFits(keyring, c); if (r !== null) return r;
  const ids = await store.ids(), recs = ids ? ids.length ? (await store.some(ids.slice(0, 8))).filter(Boolean) : [] : (await store.all()).slice(0, 8);
  if (!recs.length) return true;
  for (const x of recs) { try { await C.openJSON(c, x, C.itemAD(x.id)); return true; } catch { /* try the next one */ } }
  return false;
}
// Combining two libraries changes the key. If Alcove quit before this device saved the new one, it's here, sealed with the old one.
const COMBINE_AD = new TextEncoder().encode('alcove:combine-key:v1');
async function combinedKey(old) {
  try {
    const { suite, key } = await C.openJSON(old, await store.getMeta('combine.key'), COMBINE_AD);
    const raw = C.b64d(key); try { return await C.makeCipher(suite, raw); } finally { raw.fill(0); }
  } catch { return null; }
}
async function devUnlock() {
  if (devBusy || cipher || !keyring) return;
  devBusy = true;
  try {
    const k = await devLoad();
    if (!k) return; // cancelled, or nothing kept
    const raw = C.b64d(k); let c = await C.makeCipher(keyring.suite, raw); raw.fill(0);
    let newer = null;
    if (!(await fits(c)) && (newer = await combinedKey(c))) { c.wipe(); c = newer; }
    if (!(await fits(c))) { c.wipe(); return devFailed(`The key on this ${here()} doesn't match these notes.`); }
    cipher = c;
    if (newer && await devSave(dev.presence)) await store.setMeta('combine.key', '');
    await loadAll(); enterApp();
  } catch (e) { devFailed(e?.message || String(e)); }
  finally { devBusy = false; }
}
function devFailed(text) {
  if (hasPw()) { showLock('unlock'); $('#lockmsg').textContent = `${text} Enter your password.`; return; }
  $('#lockmsg').textContent = `${text} Try again, or restore a backup.`;
  if (!$('#restore')) $('#lockfields').insertAdjacentHTML('beforeend', linkBtn('restore', 'Restore a Backup') + linkBtn('reset', 'Erase and Start Over'));
  $('#restore').onclick = () => restoreFromStart(); $('#reset').onclick = eraseFromLock;
}
addEventListener('focus', () => { if (!cipher && keyring && lockMode === 'device' && dev.stored && !$('#lock').classList.contains('hidden') && !document.querySelector('#scrim')) devUnlock(); });
// The first screen's Restore a Backup: the backup's notes and password become this install's, and the key is kept on this device.
function pickFile(accept) { return new Promise(res => { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = accept; inp.onchange = () => res(inp.files[0] || null); inp.click(); }); }
async function readBackup(file) {
  let b; try { b = JSON.parse(await file.text()); } catch { return null; }
  return b?.format === 'folio-backup' && b.keyring?.wrap && Array.isArray(b.items) ? b : null;
}
/** Opens a backup without reading it all into memory. scan(fn) gives fn each sealed record, then returns the manifest. */
async function openBackup(file) {
  const mark = '"items":[', first = await file.slice(0, 1 << 20).text(), at = first.indexOf(mark);
  let head = null; try { head = at > 0 ? JSON.parse(first.slice(0, at) + '"items":[]}') : null; } catch { /* laid out differently: read whole below */ }
  if (!head) {
    const b = await readBackup(file); if (!b) return null;
    return { v: b.v, keyring: b.keyring, scan: async fn => { for (const rec of b.items) await fn(rec); return b.manifest; } };
  }
  if (head.format !== 'folio-backup' || !head.keyring?.wrap) return null;
  const start = new TextEncoder().encode(first.slice(0, at + mark.length)).length;
  return { v: head.v, keyring: head.keyring, scan: fn => scanBackup(file, start, fn) };
}
// Walks the list of sealed records in a backup file a few megabytes at a time.
async function scanBackup(file, offset, fn) {
  const td = new TextDecoder(), STEP = 4 * 1024 * 1024, bad = () => { throw Error('Damaged backup.'); };
  let buf = '', pos = 0;
  const more = async () => {
    if (offset >= file.size) bad();
    const u8 = await file.slice(offset, offset + STEP).arrayBuffer(); offset += u8.byteLength;
    buf = buf.slice(pos) + td.decode(u8, { stream: offset < file.size }); pos = 0;
  };
  for (;;) {
    while (pos >= buf.length || /[\s,]/.test(buf[pos])) { if (pos >= buf.length) await more(); else pos++; }
    if (buf[pos] === ']') break;
    if (buf[pos] !== '{') bad();
    // Find the end of this record. Text inside quotes is skipped, however long it is.
    let i = pos + 1, depth = 1, quoted = false;
    while (depth) {
      if (i >= buf.length) { i -= pos; await more(); continue; }
      if (quoted) {
        const q = buf.indexOf('"', i); if (q < 0) { i = buf.length; continue; }
        let k = q - 1; while (k > pos && buf[k] === '\\') k--;
        if ((q - k) % 2) quoted = false; i = q + 1;
      } else { const c = buf[i++]; if (c === '"') quoted = true; else if (c === '{') depth++; else if (c === '}') depth--; }
    }
    let rec; try { rec = JSON.parse(buf.slice(pos, i)); } catch { bad(); }
    pos = i; await fn(rec);
  }
  let tail = buf.slice(pos + 1);
  if (offset < file.size) { if (file.size - offset > STEP) bad(); tail += td.decode(await file.slice(offset).arrayBuffer()); }
  try { return JSON.parse('{"tail":0' + tail).manifest; } catch { bad(); }
}
/** Checks sealed records one at a time: add(record) returns the opened item, and finish(manifest) checks the whole set. */
function backupChecker(v, bc) {
  const te = new TextEncoder(), seen = new Set(), sizes = new Map(), refs = new Set(), hash = v === 2 ? C.sha256() : null;
  let vaults = 0, lockedNotes = false;
  return {
    seen,
    async add(rec) {
      if (typeof rec?.id !== 'string' || !rec.id || seen.has(rec.id)) throw Error('Invalid backup ID.');
      hash?.add(te.encode((seen.size ? ',' : '[') + JSON.stringify(rec)));
      seen.add(rec.id);
      const o = await C.openJSON(bc, rec, C.itemAD(rec.id));
      if (o?.id !== rec.id) throw Error('Mismatched backup ID.');
      if (o.type === 'vault' && ++vaults > 1) throw Error('Invalid vault.');
      if (o.type === 'file') sizes.set(o.id, typeof o.data === 'string' && b64Size(o.data) === o.size);
      if (o.type === 'note') {
        if (o.locked) { lockedNotes = true; if (!o.lockbox?.c || !o.lockbox?.n) throw Error('Invalid vault.'); }
        for (const id of fileRefsIn(o.html)) refs.add(id);
      }
      return o;
    },
    async finish(manifest) {
      if (![1,2].includes(v) || !seen.size) throw Error('Unsupported or empty backup.');
      if (hash) {
        hash.add(te.encode(']'));
        const m = await C.openJSON(bc, manifest, te.encode('alcove:backup:2'));
        if (m.digest !== String(new Uint8Array(await hash.done()))) throw Error('Incomplete backup.');
      }
      if (lockedNotes && !vaults) throw Error('Invalid vault.');
      for (const id of refs) if (!sizes.get(id)) throw Error('Missing attachment.');
    }
  };
}
async function verifiedBackupItems(b, bc) {
  const check = backupChecker(b.v, bc), objects = [];
  for (const rec of b.items) objects.push(await check.add(rec));
  await check.finish(b.manifest);
  return objects;
}
async function restoreFromStart() {
  const msg = $('#lockmsg'); msg.textContent = '';
  const file = await pickFile('.json,application/json'); if (!file) return;
  const b = await openBackup(file); if (!b) { msg.textContent = "That file isn't an Alcove backup."; return; }
  if (b.keyring.suite === 'xchacha20poly1305' && !hasSodium) { msg.textContent = 'The encryption library failed to load. Reload and try again.'; return; }
  let bc = null;
  const fields = Object.assign([{ id: 'pw', label: "The backup's password", type: 'password' }], { validate: async v => { try { bc = await C.openKeyring(b.keyring, v.pw); return null; } catch (e) { return e.message === 'Wrong password' ? "That password didn't open this backup." : e.message; } } });
  const v = await dialog({ title: 'Restore a Backup', text: `Alcove opens the notes in ${file.name}. Enter the password the backup was made with.`, fields, ok: 'Restore' });
  if (!v || !bc) return;
  busy(true, 'Checking the backup…');
  let total = 0;
  try { const check = backupChecker(b.v, bc); await check.finish(await b.scan(check.add)); total = check.seen.size; }
  catch { bc.wipe(); busy(false); msg.textContent = 'Backup verification failed. Nothing was replaced.'; return; }
  try {
    // A restore that was cut short left records with no keyring: clear them before starting again.
    if (!await store.getMeta('keyring') && await store.getMeta('restoring')) for (const id of await store.ids() || []) await store.del(id);
    if (await store.getMeta('keyring') || !await emptyStore()) {
      bc.wipe(); msg.textContent = 'Open your existing library and restore through Settings.'; return;
    }
    await bioOff(); await devForget();
    const written = [];
    await store.setMeta('restoring', true);
    try {
      await b.scan(async rec => { await store.put(rec); written.push(rec.id); if (written.length % 100 === 0) msg.textContent = `Restoring ${written.length} of ${total}…`; });
      if (written.length !== total) throw Error('The backup file changed while it was being read.');
    } catch (e) {
      for (const id of written) await store.del(id);
      bc.wipe(); throw e;
    }
    msg.textContent = '';
    keyring = b.keyring; cipher = bc; await store.setMeta('keyring', keyring); await store.setMeta('restoring', null);
    await loadAll();
    startInfo = { day: dayKey(new Date()) }; try { await store.setMeta('start', startInfo); } catch { /* storage may be blocked */ }
    enterApp(); await adoptDevice();
    toast(`Your notes are back. The backup's password now opens them on a new device or from sync.`);
  } catch (e) { cipher = null; keyring = null; msg.textContent = e?.message || String(e); }
  finally { busy(false); }
}
// ---------- Touch ID (Mac app only) ----------
// When it's on, the Mac app keeps a sealed copy of your data key that only a fingerprint can open.
const bioH = () => window.webkit?.messageHandlers?.folioBio;
let bioBusy = false, bioAuto = true;
async function bioStatus() {
  const h = bioH(); if (!h) return { available: false, enabled: false };
  try { return (await h.postMessage({ op: 'status' })) || { available: false, enabled: false }; } catch { return { available: false, enabled: false }; }
}
async function bioEnable() {
  const raw = cipher.exportRaw(); const key = C.b64e(raw); raw.fill(0);
  return !!(await bioH().postMessage({ op: 'enable', key }));
}
// Straight after a new password is made: offer Face ID or Touch ID now, so it isn't left for Settings.
async function offerBio() {
  if (!bioH() || !cipher || dev.stored || document.querySelector('#scrim')) return;
  const st = await bioStatus(); if (!st.available || st.enabled) return;
  const v = await dialog({ title: `Unlock with ${BIO}?`, text: `Open Alcove with ${BIO === 'Face ID' ? 'your face' : 'your fingerprint'} instead of typing your password each time. Your password still works, and you can change this in Settings, under Security.`, ok: `Use ${BIO}`, cancel: 'Not Now' });
  if (!v || !cipher) return;
  try { if (await bioEnable()) toast(`${BIO} is on. Use it next time Alcove is locked.`); } catch (err) { toast(err?.message || `${BIO} couldn't be turned on.`); }
}
async function bioOff() { const h = bioH(); if (h) try { await h.postMessage({ op: 'disable' }); } catch { /* nothing to remove */ } }
async function bioUnlock() {
  const h = bioH(); if (!h || bioBusy || cipher || !keyring) return;
  bioBusy = true; const msg = $('#lockmsg');
  try {
    const b = await h.postMessage({ op: 'unlock' });
    if (!b) return; // cancelled: the password still works
    const raw = C.b64d(b); const c = await C.makeCipher(keyring.suite, raw); raw.fill(0);
    const ok = await fits(c);
    if (!ok) { c.wipe(); await bioOff(); $('#bio')?.remove(); if (msg) msg.textContent = `${BIO} didn't match these notes, so it's turned off. Enter your password.`; return; }
    cipher = c; await loadAll(); enterApp();
  } catch (e) { $('#bio')?.remove(); if (msg) msg.textContent = e?.message || String(e); }
  finally { bioBusy = false; }
}
addEventListener('focus', () => { if (!cipher && keyring && $('#bio') && !document.querySelector('#scrim')) bioUnlock(); });
function busy(on, label) { const b = $('#go'); if (!b) return; b.disabled = on; if (on) { b.dataset.l = b.innerHTML; b.textContent = label; } else if (b.dataset.l) { b.innerHTML = b.dataset.l; delete b.dataset.l; } }

async function loadAll() {
  items.clear(); opened.clear(); openedSize = 0; lastSave.clear(); let bad = 0, learned = 0, big = 0;
  const ids = await store.ids(); lazy = !!ids;
  const open = async (id, rec) => {
    if (!rec) return;
    try {
      const o = await C.openJSON(cipher, rec, C.itemAD(id)), s = slim(o);
      items.set(id, s);
      if (s !== o) {
        learned++; big += rec.c.length;
        // The first start after an update can have a lot to read. Noting progress means an interrupted one carries on.
        if (big > 64e6) { big = 0; indexDirty = true; await saveIndex(); }
      }
    } catch { bad++; }
  };
  if (!ids) for (const rec of await store.all()) await open(rec.id, rec);
  else {
    const index = await readIndex(), want = []; let known = 0;
    for (const id of ids) { const s = index.get(id); if (s) { items.set(id, s); known++; } else want.push(id); }
    await eachRecord(want, open);
    if (learned || known !== index.size) { indexDirty = true; await saveIndex(); }
  }
  if (bad) toast(`${bad} record${bad > 1 ? 's' : ''} failed integrity checks and were skipped.`);
}

function enterApp(welcome = null) {
  cloudNotice('');
  bioAuto = false;
  $('#lock').classList.add('hidden'); $('#app').classList.remove('hidden');
  $('#pw1') && ($('#pw1').value = ''); $('#pw2') && ($('#pw2').value = '');
  if (!settings()) save({ id: C.uid(), type: 'settings', autolock: 15, vaultTimeout: 10, trashDays: 7, sort: 'edited' });
  void loadLocalPeriods(cipher);
  const keep = settings().trashDays * 864e5;
  if (keep > 0) for (const n of notes()) if (n.deletedAt && Date.now() - n.deletedAt > keep) purge(n.id);
  const dt = settings().defaultTab; if (dt && dt !== 'last') uiState().sideTab = dt;
  for (const n of notes()) if (n.daily && n.title !== dailyTitle(n.daily) && n.title === longDate(n.daily)) { n.title = dailyTitle(n.daily); save(n); }
  for (const n of notes()) if (!n.deletedAt && !n.locked && n.title === 'Welcome to Folio' && ((n.html || '').includes(OLD_WELCOME_MARK) || n.html === PREV_WELCOME || n.html === WELCOME_HTML.replaceAll("Alcove", "Folio"))) { n.title = "Welcome to Alcove"; n.html = WELCOME_HTML; n.text = new DOMParser().parseFromString(WELCOME_HTML, 'text/html').body.textContent; save(n); }
  for (const l of all('leaflet')) if (l.v !== 2) removeItem(l.id);
  for (const n of notes()) if (n.locked && n.autoTitle) { const t = n.title; lockedTitle(n); if (n.title !== t) save(n); }
  keepTitleStyles(); ensureJournal(); ensureDailyNotebook(); ensureTemplates(); tidyStarter(); setupPlanning(); applyTheme(settings().theme, settings().mode); applyType();
  if (settings().calOpen === undefined) settings().calOpen = innerWidth > 1000;
  setCal(!PHONE && innerWidth >= 1280 && settings().calOpen);
  view = homeView(); sel = null; tabs = []; act = -1; q = ''; $('#q').value = '';
  // Only a freshly seeded library opens the introduction. Keep the keyboard out of the way.
  if (welcome) { view = noteView(welcome); sel = welcome.id; }
  const opened = !welcome && quickDaily();
  if (!store.persistent) $('#list').insertAdjacentHTML('afterbegin', '<div id="banner">Storage is blocked in this browser, so notes vanish when you reload. Export an encrypted backup from Settings to keep them.</div>');
  renderAll(); lastActive = Date.now();
  void connectLibrary();
  if (welcome || opened) $('#app').classList.add('editing');
  if (opened && !opened.n.locked) caretEnd(body);
  clearInterval(ticker); ticker = setInterval(tick, 10000); tick(); retireLeaflets();
  startNote(false, !!welcome || !!opened).then(resumeSettings);
  setTimeout(() => { if (cipher) gcFiles(); }, 5000);
}

// Leaving Alcove with Settings open and coming back finds Settings where you left it, even if Alcove
// locked meanwhile or iPhone reloaded it in the background (it can, to free memory): after you unlock,
// Settings opens again at the same section, if you were away less than 10 minutes.
let setPlace = null; // { pane, inpane } while Settings is open
async function keepSettingsPlace() { if (setPlace) try { await store.setMeta('resumeSettings', { ...setPlace, at: Date.now() }); } catch { /* storage may be blocked */ } }
async function resumeSettings() {
  let r = null;
  try { r = await store.getMeta('resumeSettings'); if (r) await store.setMeta('resumeSettings', null); } catch { return; }
  if (typeof r === 'string') try { r = JSON.parse(r); } catch { r = null; }
  if (!cipher || !r?.pane || !(Date.now() - r.at < 10 * 60000) || document.querySelector('#scrim, #palscrim')) return;
  openSettings(r.inpane || !PHONE ? r.pane : undefined);
}
async function lock(auto) {
  if (!cipher) return;
  await commitBody();
  if (!(await flush())) {
    // Locking clears the notes from memory, so changes that haven't saved would be lost. Automatic locking waits for them.
    if (auto) return;
    if (!(await dialog({ title: 'Lock With Unsaved Changes?', text: "Alcove couldn't save your latest changes. If you lock now, they're lost.", ok: 'Lock Anyway', danger: true }))) return;
  }
  if (!cipher) return;
  await keepStart(); await keepSettingsPlace(); setPlace = null; stopPicking(false);
  lockVault(true);
  stopRecording(); closeSlash(); writingMode(false); latestSync = null; statusVersion++;
  await saveIndex(); if (!cipher) return;
  localPeriods = []; periodSession = null; cycleEnabled = false; $('#cycleLog')?.remove();
  $('#journalDetails').replaceChildren(); ouraEpoch++; ouraDays.clear();
  cipher.wipe(); cipher = null; items.clear(); opened.clear(); openedSize = 0; sel = null; openLocked = null; loadedId = null; tabs = []; act = -1; $('#tabbar').innerHTML = '';
  $('#body').innerHTML = ''; $('#title').value = ''; $('#listbody').innerHTML = ''; $('#sidescroll').innerHTML = ''; $('#cal').innerHTML = ''; $('#flash').innerHTML = ''; $('#periodBar').replaceChildren(); historyOrigin = null; calMonth = null;
  $('#banner')?.remove(); closePop(); document.querySelectorAll('#scrim').forEach(s => s.remove());
  clearInterval(ticker); shareForgetKeys(); devAuto = false; showLock(dev.stored ? 'device' : 'unlock');
}

function tick() {
  void refreshSyncBadge();
  const s = settings();
  if (!cipher || !s) return;
  if (s.autolock && !noLock() && Date.now() - lastActive > s.autolock * 60000) return lock(true);
  keepStart();
  if (Date.now() >= nextCloudCheck) void connectLibrary();
  const now = Date.now();
  for (const r of all('reminder')) {
    if (r.done || r.at > now || r.firedAt === r.at) continue;
    r.firedAt = r.at;
    toast('Reminder: ' + (r.title || 'Untitled'), r.noteId && items.has(r.noteId) ? { label: 'Open Note', run: () => { view = { kind: 'notes' }; select(r.noteId); renderAll(); } } : null);
    if (r.repeat !== 'none') { const d = new Date(r.at); do { if (r.repeat === 'daily') d.setDate(d.getDate() + 1); else if (r.repeat === 'weekly') d.setDate(d.getDate() + 7); else { if (!r.dom) r.dom = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + 1); d.setDate(Math.min(r.dom, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); } } while (d.getTime() <= now); r.at = d.getTime(); }
    save(r); if (view.kind === 'reminders') renderList();
  }
  refreshReminderTimes(now);
}
['pointerdown', 'keydown', 'wheel', 'pointermove'].forEach(ev => addEventListener(ev, () => { lastActive = Date.now(); }, { passive: true }));

// ---------- vault ----------
function lockVault(silent) {
  clearTimeout(vaultTimer);
  if (!vaultC) return;
  if (openLocked && sel === openLocked.id) { body.innerHTML = ''; loadedId = null; }
  if (openLocked) document.querySelector('#scrim .reorder')?.close();
  vaultC.wipe(); vaultC = null; openLocked = null;
  if (!silent) { toast('Vault locked'); if (sel && items.get(sel)?.locked) renderEditor(); renderEditorIcons(); }
}
function armVault() { clearTimeout(vaultTimer); const m = settings().vaultTimeout; if (m) vaultTimer = setTimeout(async () => { await commitBody(); lockVault(); }, m * 60000); }
async function ensureVault(reason) {
  if (vaultC) return true;
  const vm = vaultMeta();
  if (!vm) {
    const v = await dialog({ title: 'Create Your Private Vault', text: 'Locked notes get a second layer of encryption with a separate vault password. Forget it and those notes are gone for good.', fields: Object.assign([{ id: 'a', label: 'Vault Password', type: 'password' }, { id: 'b', label: 'Confirm Vault Password', type: 'password' }], { validate: v => v.a.length < 8 ? 'Use at least 8 characters.' : v.a !== v.b ? "The passwords don't match." : null }), ok: 'Create Vault' });
    if (!v) return false;
    const r = await C.createVault(v.a); save({ id: C.uid(), type: 'vault', ...r.meta }); vaultC = r.cipher; armVault(); return true;
  }
  let vc = null;
  const v = await dialog({ title: 'Unlock Vault', text: reason || 'Enter your vault password.', fields: Object.assign([{ id: 'a', label: 'Vault Password', type: 'password' }], { validate: async v => { try { vc = await C.openVault(vm, v.a); return null; } catch { return "That vault password didn't work."; } } }), ok: 'Unlock' });
  if (!v || !vc) return false;
  vaultC = vc; armVault(); return true;
}

// ---------- seed ----------
const WELCOME_HTML = `<p>Alcove keeps your notes private. Everything is locked with your password before it's saved, and only you can open it.</p>
<h2>A few things to try</h2><ul class="checklist"><li data-checked="true">Create your password</li><li data-checked="false">${PHONE ? 'Tap' : 'Click'} today in the calendar to start today's note</li><li data-checked="false">Make a note with the pencil button above the note list</li><li data-checked="false">${PHONE ? 'Press and hold a note for its menu' : 'Press ⌘K to find any note or do anything in Alcove'}</li><li data-checked="false">Start a line with <code># </code> for a heading, <code>- </code> for a list or <code>[] </code> for a checklist</li><li data-checked="false">Type <code>[[</code> to link to another note</li><li data-checked="false">Bring in notes from another app with Import Notes in Settings, under Data</li><li data-checked="false">Open Flashback in the right sidebar to see what you wrote on this day in years past</li></ul>
<h2>Good to know</h2><ul><li>Nobody can reset your password. Keep it somewhere safe, and export a backup from Settings now and then.</li><li>Notes you lock with the lock button go in your vault, which has its own password.</li><li>Delete this note whenever you like.</li></ul>`;
// Earlier welcome notes, replaced on unlock when they were never edited.
const OLD_WELCOME_MARK = 'Your password runs through Argon2id (3 passes, 128 MiB)';
const PREV_WELCOME = `<p>Folio is a private place for your notes. Everything you write is locked with your password before it's saved, so only you can read it.</p>
<h2>Get started</h2><ul class="checklist"><li data-checked="true">Create your password</li><li data-checked="false">Make a new note with the pencil button above the note list</li><li data-checked="false">Open today's note by clicking today in the calendar</li><li data-checked="false">Press ⌘K to find any note or do anything in Folio</li><li data-checked="false">Start a line with <code># </code> for a heading, <code>- </code> for a list or <code>[] </code> for a checklist</li><li data-checked="false">Type <code>[[</code> to link to another note</li><li data-checked="false">Put a note in your private vault with the lock button</li></ul>
<h2>Finding your way around</h2><ul><li><b>Home</b> has your notebooks you use most, your favorites and your templates.</li><li><b>Notebooks</b> hold your notes in folders, and you can put notebooks inside notebooks.</li><li><b>Tags</b> group notes across notebooks.</li><li><b>Calendar</b> opens a note for any day, week, month or year. Show or hide it with the button at the top right.</li></ul>
<h2>Keeping your notes private</h2><ul><li>Your notes are scrambled with your password before they're saved. Without the password, the notes file is unreadable.</li><li>Notes in the vault get a second lock with a separate password.</li><li>Folio locks itself when you step away. Change how long it waits in Settings.</li><li>Nobody can reset your password for you. Export a backup from Settings now and then, and keep your password somewhere safe.</li></ul>`;
// Sample notes from earlier versions, removed on unlock when they were never edited.
const OLD_IDEAS = `<p>A few things I want to try this month:</p><ul class="checklist"><li data-checked="false">Kettlebell complex, three rounds</li><li data-checked="false">Read the FAIR book chapter on loss magnitude</li><li data-checked="false">Sketch the camper wiring diagram</li></ul><p>Sample note. Delete it whenever you like.</p>`;
const OLD_DAILY = `<p>This is today's daily note. Click any day in the calendar to open or start that day's note.</p><ul class="checklist"><li data-checked="false">Write three things on my mind</li></ul>`;

// New libraries open the privacy note with a link to the first daily page.
// Beside it, Getting Started holds a note about privacy and three short examples, all marked example.
// They're ordinary notes, so you delete them like any other. Daily Notes and Templates are made as usual.
const exLink = (id, title) => `<a class="wikilink" data-note="${id}">${title}</a>`;
function tourHTML(ids) {
  const calendar = PHONE ? 'Swipe left from the right edge of the screen.' : 'Look on the right. If the calendar is hidden, click the calendar button at the top right.';
  const templates = PHONE ? 'Go back to the note list and tap <b>⋮</b> at the top right.' : 'Press <b>⌘K</b> and type <b>template</b>.';
  return `<p>Each day starts with a fresh page. Find past entries in the calendar.</p>
<h2>One thing for today</h2>
<p>What would make today a good day?</p><p><br></p>
<h2>Try a few things</h2>
<p>Check each box as you go.</p>
<ul class="checklist">
<li data-checked="false"><b>Open the calendar.</b> ${calendar} Write a plan on tomorrow’s page, then pick today’s date to return.</li>
<li data-checked="false"><b>Make a packing list.</b> ${templates} Choose <b>New Note from Template</b>, then <b>Packing List</b>. Add one thing you always forget. Your template stays unchanged.</li>
<li data-checked="false"><b>Link two notes.</b> On this page, type <code>[[</code> and choose your packing list. It’ll look like this link to ${exLink(ids.trip, 'Weekend Away')}.</li>
</ul>
<h2>Before you call it a day</h2>
<p>What’s one small thing you want to remember?</p><p><br></p>
<hr><p>Find ${exLink(ids.priv, 'A Private Place to Think')}, ${exLink(ids.read, 'Reading List')} and the other examples in <b>Getting Started</b>. This page is yours to edit.</p>`;
}
// Match only untouched welcome notes from the two local previews.
function secondPreviewHTML(automatic = false, firstDay = null) {
  const unlock = dev.stored
    ? dev.presence ? ` Unlock with ${esc(presenceWord())}. There’s no extra password to remember.` : ''
    : ' Keep your Alcove password safe. It can’t be reset.';
  const sync = automatic ? ' Your notes stay encrypted as they sync through your own iCloud Drive.' : '';
  const link = firstDay ? `<p>Open your first daily note → ${exLink(esc(firstDay.id), esc(firstDay.title))}</p>` : '';
  return `<p><b>al·cove</b> &nbsp; <i>noun</i><br>A small, sheltered space set apart from the rest of a room.</p>
<hr>
<p>There’s a freedom in knowing you’re the only reader.</p>
<p>Here, you can write the parts you’d usually leave out.</p>
<blockquote>Alcove encrypts every note as you write.${sync}${unlock}</blockquote>
${link}`;
}

function firstPreviewHTML(automatic, firstDay) {
  const unlock = dev.stored
    ? dev.presence ? ` Unlock with ${esc(presenceWord())}. No extra password to remember.` : ''
    : ' Keep your password safe. It can’t be reset.';
  const sync = automatic ? ' Your notes sync through your own iCloud Drive.' : '';
  const link = firstDay ? `<p>Open your first daily note → ${exLink(esc(firstDay.id), esc(firstDay.title))}</p>` : '';
  return `<p><b>al·cove</b> &nbsp; <i>noun</i><br>A quiet recess in a room, often just wide enough for a chair.</p>
<hr>
<p>There’s a kind of thinking that happens only when you write. A sentence leads somewhere you didn’t expect. A small detail brings back a whole day.</p>
<p>Start with one detail.</p>
<blockquote>A year from now, what would you like to remember about today?</blockquote>
${link}
<hr>
<p><i>Alcove encrypts every note as you write.${sync}${unlock}</i></p>`;
}

function privacyHTML(automatic = false) {
  const open = dev.stored && dev.presence ? `Unlock your notes with ${esc(presenceWord())}. There’s no new password to remember.`
    : dev.stored ? 'You can change how you unlock Alcove in Settings → Security.'
    : 'Keep your Alcove password safe. Nobody can reset it for you.';
  const sync = automatic
    ? 'Alcove uses your own iCloud Drive to sync encrypted notes and iCloud Keychain to recover them. On your other device, sign in to the same Apple Account, enable both services and choose <b>Recover from iCloud</b>.'
    : 'You can set up sync between your Mac and iPhone in <b>Settings → Data</b>.';
  return `<p><b>al·cove</b> <i>noun</i><br>A small, sheltered space set back from a larger room.</p>
<p>Think of this as a quiet corner for a thought you’re still working out, a list for the weekend, or something you don’t want to forget.</p>
<h2>Private by default</h2><p>Alcove encrypts each note as you write. ${open}</p>
<p>${sync}</p>
${automatic ? '<p>Check sync status or turn it off in <b>Settings → Data</b>.</p>' : ''}`;
}
// The privacy note's wording before December 15 (interface 31), to update copies nobody has edited.
function oldPrivacyWords() {
  const opens = [`Alcove can ask for ${presenceWord()} each time it opens. Choose how in Settings, under Security.`, 'The key that opens Alcove stays on this device and never leaves it.', 'Alcove opens only with your password.'];
  return opens.map(open => wordsOf(`<p><b>al·cove</b> <i>noun</i><br>A small, sheltered space set back from a larger room. A quiet corner of your own.</p>
<p>Everyone needs somewhere to think out loud. A place where half-formed ideas can rest until they're ready, where worries can be set down for a while, and where nobody reads over your shoulder. Alcove is that place.</p>
<h2>Kept with you</h2><p>Your notes live on your own devices, not on someone else's server. There's no account to create, no ads, and nothing watching what you write.</p>
<h2>Sealed as you write</h2><p>Every note is encrypted the moment it's saved. To anyone but you, the file that holds your notes reads as noise.</p>
<h2>Carried quietly between devices</h2><p>Turn on iCloud sync and your notes travel between your Mac and iPhone through your own iCloud Drive, still sealed along the way. Apple carries them, but only you can read them.</p>
<h2>A second lock for what matters most</h2><p>Put any note in your private vault and it gets a password of its own, opened only when you need it.</p>
<h2>Only you hold the key</h2><p>${open} If you add a password, for sync or backups, keep it somewhere safe. Nobody can reset it for you, and that's the point.</p>
<hr><p><i>Your thoughts should be safe, secure and yours alone. Welcome to your alcove.</i></p>`));
}
const OLD_FIND = 'Tap the ⌘ button at the top of the sidebar to jump to any note';
const tourFind = () => 'Tap the ⌘ button at the top of any note, or beside the search bar in your note list, to jump to any note';
const TRIP_HTML = `<p><b>Friday to Sunday</b>, somewhere quiet with a trail and a good breakfast.</p>
<h2>Pack</h2><ul class="checklist"><li data-checked="true">Phone charger</li><li data-checked="false">Hiking boots</li><li data-checked="false">Rain jacket</li><li data-checked="false">Camera</li><li data-checked="false">Snacks for the drive</li></ul>
<h2>Plan</h2><ul><li>Friday: leave after lunch, dinner in town</li><li>Saturday: trail at sunrise, then the farmers market</li><li>Sunday: slow breakfast, home by evening</li></ul>
<p><i>This note has a reminder for Friday morning. Find it with the bell, or under Reminders in the sidebar.</i></p>`;
const READ_HTML = `<p>Books I want to get to, in no particular order.</p>
<ul class="checklist"><li data-checked="true">Four Thousand Weeks, by Oliver Burkeman</li><li data-checked="false">The Creative Act, by Rick Rubin</li><li data-checked="false">Deep Work, by Cal Newport</li><li data-checked="false">The Overstory, by Richard Powers</li><li data-checked="false">A Psalm for the Wild-Built, by Becky Chambers</li></ul>
<p><i>Start a page for each book with the Book Notes template, in the Templates notebook.</i></p>`;
const MEET_HTML = d => `<p><b>Date:</b> ${d}</p><p><b>Attendees:</b> Sam, Priya, Jordan</p>
<h2>Agenda</h2><ul><li>Where the launch stands</li><li>What's blocking the beta</li></ul>
<h2>Notes</h2><p>Design is done. Two bugs left before the beta, both small.</p>
<h2>Decisions</h2><ul><li>Beta goes out next Tuesday</li></ul>
<h2>Action Items</h2><ul class="checklist"><li data-checked="false">Sam: fix the two beta bugs</li><li data-checked="false">Priya: draft the announcement</li><li data-checked="false">Jordan: line up five beta testers</li></ul>
<p><i>Made from the Meeting Notes template. Use Insert Template on any note to start from one.</i></p>`;
function seed(automatic) {
  const now = Date.now(), today = dayKey(new Date()), ex = { example: true };
  const nbj = { id: C.uid(), type: 'notebook', title: 'Daily Notes', parentId: null, createdAt: now };
  const nbd = { id: C.uid(), type: 'notebook', title: 'Daily', parentId: nbj.id, createdAt: now };
  const nbg = { id: C.uid(), type: 'notebook', title: 'Getting Started', parentId: null, createdAt: now, ...ex };
  [nbj, nbd, nbg].forEach(save);
  save({ id: C.uid(), type: 'settings', autolock: 15, vaultTimeout: 10, trashDays: 7, sort: 'edited', expanded: [nbj.id], shortcuts: [{ kind: 'notebook', id: nbg.id }], sideTab: 'home', dailyNb: nbd.id, journalNb: nbj.id, listMode: 'cards', tidy: 1, calOpen: !PHONE, examples: true });
  const tag = title => { const t = { id: C.uid(), type: 'tag', title, ...ex }; save(t); return t.id; };
  const [travel, reading, work] = ['travel', 'reading', 'work'].map(tag);
  const note = (title, html, extra) => { const n = blankNote({ title, html, text: htmlText(html), notebooks: [nbg.id], ...ex, ...extra }); save(n); return n; };
  const firstDay = blankNote({ title: dailyTitle(today), daily: today, notebooks: [nbd.id] });
  const intro = privacyHTML(automatic) + `<h2>Start with today</h2><p>Open ${exLink(firstDay.id, firstDay.title)} and finish this thought.</p><blockquote>One thing on my mind today is…</blockquote>`;
  const priv = note('A Private Place to Think', intro, { pinned: true, favorite: true, color: 'blue' });
  const trip = note('Weekend Away', TRIP_HTML, { tags: [travel], color: 'green' });
  const read = note('Reading List', READ_HTML, { tags: [reading], color: 'purple' });
  note('Team Check-In', MEET_HTML(fmtDate(new Date(), appDateFmt())), { tags: [work], color: 'orange' });
  const fri = new Date(); fri.setDate(fri.getDate() + ((5 - fri.getDay() + 7) % 7 || 7)); fri.setHours(9, 0, 0, 0);
  save({ id: C.uid(), type: 'reminder', done: false, noteId: trip.id, createdAt: now, title: 'Pack for the weekend', at: fri.getTime(), repeat: 'none', ...ex });
  const tour = tourHTML({ priv: priv.id, trip: trip.id, read: read.id });
  save(firstDay);
  const walkthrough = note('A Quick Tour',tour);
  priv.html += '<p>'+exLink(walkthrough.id,walkthrough.title)+'</p>';
  priv.text = htmlText(priv.html); save(priv);
  return priv;
}
const wordsOf = h => htmlText(h || '').replace(/\s+/g, ' ').trim();

// One-time tidy for notebooks made by earlier versions: removes the sample notes, tags and the
// Getting started notebook, but only the parts that were never changed.
function tidyStarter() {
  const s = settings(); if (s.tidy) return;
  const welcome = notes().find(n => !n.deletedAt && n.title === 'Welcome to Alcove' && n.html === WELCOME_HTML);
  for (const n of notes()) {
    if (n.locked) continue;
    if ((n.title === 'Ideas for this month' && n.html === OLD_IDEAS) || (n.daily && n.html === OLD_DAILY)) purge(n.id);
  }
  const gs = all('notebook').find(n => n.title === 'Getting started' && !n.parentId);
  if (welcome && gs) { welcome.notebooks = welcome.notebooks.filter(x => x !== gs.id); save(welcome); }
  for (const t of all('tag').filter(t => t.title === 'welcome' || t.title === 'ideas')) {
    if (welcome && t.title === 'welcome') { welcome.tags = welcome.tags.filter(x => x !== t.id); save(welcome); }
    if (!notes().some(n => n.tags.includes(t.id))) { removeItem(t.id); dropShortcut(t.id); }
  }
  if (gs && !notes().some(n => n.notebooks.includes(gs.id)) && !all('notebook').some(n => n.parentId === gs.id)) {
    removeItem(gs.id); dropShortcut(gs.id);
    s.expanded = (s.expanded || []).filter(x => x !== gs.id);
    for (const k of ['defaultNb', 'homepage']) if (s[k] === gs.id) s[k] = '';
  }
  s.tidy = 1; save(s);
}

// ---------- sidebar ----------
const VIEWS = {
  notes: { label: 'Notes', icon: 'notes' },
  daily: { label: 'Daily Notes', icon: 'cal' },
  favorites: { label: 'Favorites', icon: 'star' },
  reminders: { label: 'Reminders', icon: 'bell' },
  trash: { label: 'Trash', icon: 'trash' }
};
const alive = () => notes().filter(n => !n.deletedAt);
const nbExists = id => !!id && items.get(id)?.type === 'notebook';
// The homepage is the view Alcove opens on after unlocking: Notes, Daily Notes, Favorites or a notebook.
function homeView() {
  const h = settings()?.homepage;
  if (h && VIEWS[h] && !['trash', 'reminders', 'leaflets'].includes(h)) return { kind: h };
  return nbExists(h) ? { kind: 'notebook', id: h } : { kind: 'notes' };
}
// New notes made outside a notebook go into the default notebook, when one is set.
const defaultNb = () => { const id = settings()?.defaultNb; return nbExists(id) ? id : null; };
// True when nb is id or sits somewhere inside it.
function within(nb, id) { for (let x = items.get(nb), i = 0; x && i < 64; x = items.get(x.parentId), i++) if (x.id === id) return true; return false; }
function viewTitle() {
  if (VIEWS[view.kind]) return VIEWS[view.kind].label;
  const o = items.get(view.id);
  if (view.kind === 'notebook') return o?.title || 'Notebook';
  if (view.kind === 'tag') return '#' + (o?.title || '');
  if (view.kind === 'color') return COLORS.find(c => c.id === view.id)?.name || '';
  return '';
}
const uiState = () => { const s = settings(); s.expanded ||= []; s.shortcuts ||= []; s.sideTab ||= 'home'; return s; };
const isOpen = id => uiState().expanded.includes(id);
function setOpen(id, open) { const s = uiState(); s.expanded = s.expanded.filter(x => x !== id); if (open) s.expanded.push(id); save(s); }
const hasShortcut = id => uiState().shortcuts.some(x => x.id === id);
function toggleShortcut(kind, id) {
  const s = uiState(); const on = hasShortcut(id);
  s.shortcuts = on ? s.shortcuts.filter(x => x.id !== id) : [...s.shortcuts, { kind, id }];
  save(s); renderSide(); toast(on ? 'Removed from Shortcuts' : 'Added to Shortcuts');
}
const dropShortcut = id => { const s = uiState(); if (hasShortcut(id)) { s.shortcuts = s.shortcuts.filter(x => x.id !== id); save(s); } };
// Deep notebooks step in less after the sixth level, so their names still fit in the sidebar.
const pad = d => 6 + Math.min(d, 6) * 14 + Math.max(0, d - 6) * 5;
// Today is lit only while today's note is open from Today, not when it also shows in Notes or elsewhere.
const todayOn = () => items.get(sel)?.daily === dayKey(new Date()) && (view.kind === 'daily' || (view.kind === 'notebook' && view.id === dailyNb()));
function navRow({ kind, id, icon, label, count, depth = 0, chev, more, file, sc, drag, badge }) {
  const ch = chev === undefined ? '' : `<span class="chev${chev === 'open' ? ' open' : chev ? '' : ' none'}" data-chev>${ic('chev', 'currentColor', 12)}</span>`;
  return `<button class="nav${file ? ' file' : ''}" data-kind="${kind}" ${id ? `data-id="${esc(id)}"` : ''}${sc ? ' data-sc' : ''} style="padding-left:${pad(depth)}px"${drag && !PHONE ? ' draggable="true"' : ''}>${ch}${icon ? `<span class="ico">${icon}</span>` : ''}<span class="lbl">${esc(label)}</span>${badge ? `<span class="badge" title="${esc(badge[1])}">${badge[0]}</span>` : ''}${count !== undefined && count !== '' ? `<span class="cnt">${count}</span>` : ''}${more ? `<span class="more" data-more role="button" aria-label="Options for ${esc(label)}">${ic('more', 'currentColor', 14)}</span>` : ''}</button>`;
}
const head = (label, btns = '') => `<div class="spacehead"><span class="lbl">${label}</span>${btns}</div>`;
const hb = (act, icon, label) => `<button class="ib" data-act="${act}" title="${label}" aria-label="${label}">${ic(icon, 'currentColor', 15)}</button>`;
// Existing shortcuts and favorite notes stay compatible with older devices.
function pins() {
  const s = uiState(), order = new Map((s.pinOrder || []).map((id,i) => [id,i]));
  const rows = s.shortcuts.map(x => items.get(x.id)).filter(o => ['notebook','tag'].includes(o?.type));
  rows.push(...alive().filter(n => n.favorite));
  for (const k of s.pinViews || []) if (Object.hasOwn(VIEWS,k)) rows.push({ id:'view:'+k, type:'view', kind:k, title:VIEWS[k].label });
  return rows.sort((a,b) => (order.get(a.id) ?? Infinity) - (order.get(b.id) ?? Infinity));
}
function movePin(id, to) {
  const ids = pins().map(o => o.id), from = ids.indexOf(id);
  if (from < 0 || to < 0 || to >= ids.length || from === to) return;
  ids.splice(from,1); ids.splice(to,0,id);
  const s = uiState(); s.pinOrder = ids; save(s); renderSide();
}
function toggleView(k) {
  const s = uiState(), all = s.pinViews || [];
  s.pinViews = all.includes(k) ? all.filter(x => x !== k) : [...all,k];
  save(s); renderSide();
}
function pinMenu(b) {
  const rows = pins(), i = rows.findIndex(o => o.id === b.dataset.pin), o = rows[i];
  if (!o) return;
  menu(b, [
    ...(i ? [{ label:'Move Up', act:() => movePin(o.id,i-1) }] : []),
    ...(i+1 < rows.length ? [{ label:'Move Down', act:() => movePin(o.id,i+1) }] : []),
    { label:'Remove Shortcut', act:() => {
      if (o.type === 'view') return toggleView(o.kind);
      if (o.type !== 'note') return toggleShortcut(o.type,o.id);
      o.favorite = false; touch(o); renderAll();
    }}
  ]);
}
function sidePage(tab) {
  const s = uiState(); s.sideTab = tab; save(s); renderSide();
  const el = $('#sidescroll'); el.scrollTop = 0;
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
    el.animate([{transform:'translateX('+(tab === 'home' ? -20 : 20)+'px)',opacity:.4}, {transform:'none',opacity:1}],{duration:155});
}
function renderSide() {
  const live = alive(), s = uiState(), tab = s.sideTab;
  document.querySelectorAll('#tabs [data-tab]').forEach(b => { const on = b.dataset.tab === tab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
  // One pass over the notes for every count, rather than one pass per notebook, tag and color.
  const nbC = new Map(), tagC = new Map(), colC = new Map(), bump = (m, k) => m.set(k, (m.get(k) || 0) + 1);
  const tplNb = templatesNb(); let nTpl = 0, nDaily = 0, nFav = 0;
  for (const n of live) {
    for (const b of n.notebooks) bump(nbC, b);
    for (const t of n.tags) bump(tagC, t);
    if (n.color) bump(colC, n.color);
    if (tplNb && n.notebooks.includes(tplNb)) nTpl++;
    if (n.daily) nDaily++;
    if (n.favorite) nFav++;
  }
  const nbCount = id => nbC.get(id) || 0, tagCount = id => tagC.get(id) || 0;
  const cnt = n => s.sideCounts !== false && n ? n : '';
  let h = '';
  if (tab === 'home') {
    // Counts show by default and can be hidden in Settings > General. Reminders show only how many are due, in blue.
    const counts = { notes: live.length - nTpl, daily: nDaily, favorites: nFav, trash: notes().length - live.length };
    const eod = new Date(); eod.setHours(23, 59, 59, 999);
    const due = all('reminder').filter(r => !r.done && r.at <= eod.getTime()).length;
    const row = (k, extra = {}) => navRow({ kind: k, icon: ic(VIEWS[k].icon, 'currentColor', 15), label: VIEWS[k].label, count: cnt(counts[k]), ...extra });
    // Today opens today's daily note inside the notebook Settings names for daily notes.
    h += row('notes') + row('daily', { label: 'Today', icon: ic('today', 'currentColor', 15), count: '' })
      + row('reminders', { count: due ? `<b class="due" title="${due} due today or earlier">${due}</b>` : '' }) + row('trash');
    // Shortcuts: notebooks, tags and favorite notes, in the order you drag them to.
    h += '<div class="divider"></div>' + head('Shortcuts', hb('addsc', 'plus', 'Add Shortcut'));
    h += pins().map(o => {
      const file = o.type === 'note', kind = file ? 'file' : o.kind || o.type;
      const icon = file ? (o.locked ? 'lock' : 'notes') : o.type === 'view' ? VIEWS[o.kind].icon : kind === 'tag' ? 'hash' : 'book';
      return navRow({ kind, id: o.id, file, sc: true, drag: true, icon: ic(icon, 'currentColor', 15), label: file && o.locked ? 'Locked note' : o.title || 'Untitled',
        count: kind === 'notebook' ? cnt(nbCount(o.id)) : kind === 'tag' ? cnt(tagCount(o.id)) : undefined });
    }).join('') || '<div class="muted">Add a notebook, tag or note with +</div>';
  } else if (tab === 'notebooks') {
    const nbs = all('notebook');
    h += `<div class="spacehead droproot" data-drop-root title="Drop a notebook here to move it to the top level"><span class="lbl">Notebooks</span>${hb('picknb', 'checks', 'Select Notebooks') + hb('collapse', 'collapse', 'Collapse All') + hb('newnb', 'newfolder', 'New Notebook')}</div>`;
    const jn = journalNb(), dn = defaultNb(), hp = settings().homepage;
    const periodIds = new Set([dailyNb(), ...Object.keys(PERIODS).map(p => pcfg(p).nb)].filter(Boolean));
    const rank = n => { const i = JOURNAL_ORDER.indexOf(n.title); return i < 0 ? 99 : i; };
    const order = pid => (a, b) => pid && pid === jn ? rank(a) - rank(b) || byTitle(a, b) : !pid ? (b.id === jn) - (a.id === jn) || byTitle(a, b) : byTitle(a, b);
    const tree = (pid, depth) => nbs.filter(n => (n.parentId || null) === pid).sort(order(pid)).map(n => {
      const has = nbs.some(c => c.parentId === n.id), open = has && isOpen(n.id), isT = n.id === templatesNb();
      const badge = n.id === hp ? [ic('home', 'currentColor', 12), 'Homepage'] : n.id === dn ? [ic('check', 'currentColor', 12), 'Default notebook for new notes'] : null;
      let r = navRow({ kind: 'notebook', id: n.id, icon: ic(n.id === jn || periodIds.has(n.id) ? 'cal' : isT ? 'tpl' : open ? 'folderOpen' : 'folder', 'currentColor', 15), label: n.title, count: cnt(nbCount(n.id)), depth, chev: has ? (open ? 'open' : true) : false, more: true, drag: true, badge });
      if (open) r += `<div class="kids" style="--g:${pad(depth) + 7}px">` + tree(n.id, depth + 1) + '</div>';
      if (!pid && n.id === jn) r += '<div class="divider"></div>';
      return r;
    }).join('');
    h += tree(null, 0) || `<div class="muted">No notebooks yet</div>`;
    h += '<div class="dropspace" data-drop-root></div>';
  } else {
    h += head('Tags', hb('newtag', 'plus', 'New tag'));
    h += all('tag').sort(byTitle).map(t => navRow({ kind: 'tag', id: t.id, icon: ic('hash', 'currentColor', 14), label: t.title, count: cnt(tagCount(t.id)), more: true })).join('') || `<div class="muted">No tags yet</div>`;
    h += head('Colors');
    const used = COLORS.filter(c => colC.has(c.id));
    h += used.map(c => navRow({ kind: 'color', id: c.id, icon: `<span class="dot" style="background:${c.hex}"></span>`, label: c.name, count: cnt(colC.get(c.id)) })).join('') || `<div class="muted">Give a note a color and it shows here.</div>`;
  }
  $('#sidescroll').innerHTML = h;
  if (picking) markPicks();
  markNavigation();
  $('#sidescroll').querySelectorAll('[data-sc]').forEach(b => b.dataset.pin = b.dataset.id);
  renderCal();
}
$('#tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (!b || !cipher) return; uiState().sideTab = b.dataset.tab; save(settings()); renderSide(); });
$('#sidescroll').addEventListener('click', e => {
  const a = e.target.closest('.spacehead [data-act]');
  if (a) {
    if (a.dataset.act === 'pinview') return menu(a, [
      ...['daily','favorites','reminders'].map(k => ({label:VIEWS[k].label,check:uiState().pinViews?.includes(k),act:()=>toggleView(k)})),
      '-', {label:'Browse Notebooks…',act:()=>sidePage('notebooks')}, {label:'Browse Tags…',act:()=>sidePage('tags')}
    ]);
    if (a.dataset.act === 'addsc') return openShortcutPicker();
    if (a.dataset.act === 'picknb') return picking ? stopPicking() : startPicking();
    if (a.dataset.act === 'newnb') return newNotebook();
    if (a.dataset.act === 'newtag') return newTag();
    if (a.dataset.act === 'collapse') { const s = uiState(); s.expanded = []; save(s); return renderSide(); }
  }
  const b = e.target.closest('.nav'); if (!b) return;
  const { kind, id } = b.dataset;
  const more = !picking && e.target.closest('[data-more]');
  if (kind === 'daily' && !('sc' in b.dataset)) return openDaily(dayKey(new Date()), false, true);
  if (more && b.dataset.pin) return pinMenu(b);
  if (b.dataset.pin && id.startsWith('view:')) return go({kind});
  if (more) { e.stopPropagation(); return kind === 'notebook' ? notebookMenu(more, id) : tagMenu(more, id); }
  if (kind === 'file') return openNoteInNotebook(id);
  if (kind === 'notebook' && !('sc' in b.dataset) && e.target.closest('[data-chev]')) { setOpen(id, !isOpen(id)); return renderSide(); }
  if (picking && kind === 'notebook' && !('sc' in b.dataset)) { picking.nbs.has(id) ? picking.nbs.delete(id) : picking.nbs.add(id); return markPicks(); }
  go({ kind, id });
});
$('#sidescroll').addEventListener('contextmenu', e => {
  const b = e.target.closest('.nav');
  if (picking) return e.preventDefault();
  if (b?.dataset.pin) { e.preventDefault(); return pinMenu(b); }
  if (!b || !['notebook', 'tag'].includes(b.dataset.kind)) return;
  e.preventDefault(); b.dataset.kind === 'notebook' ? notebookMenu(b, b.dataset.id) : tagMenu(b, b.dataset.id);
});
// ---------- drag and drop ----------
// Drag a notebook onto another to nest it, or onto the Notebooks heading to move it to the top level.
// Drag notes from the list onto a notebook to move them (hold Option to add them and keep their other notebooks), onto a tag, Favorites or Trash.
const DND = 'application/x-folio';
let drag = null, dropEl = null, dropTimer = null;
function clearDrop() { dropEl?.classList.remove('drop'); dropEl = null; clearTimeout(dropTimer); }
document.addEventListener('dragstart', e => {
  const el = e.target.closest?.('#listbody .row[draggable], #sidescroll .nav[draggable]');
  if (!el || !cipher || picking) return;
  drag = el.dataset.pin ? { kind:'pin', ids:[el.dataset.pin] } : el.classList.contains('row') ? { kind: 'note', ids: [el.dataset.id] } : { kind: 'nb', ids: [el.dataset.id] };
  const o = items.get(drag.ids[0]);
  e.dataTransfer.effectAllowed = 'copyMove';
  e.dataTransfer.setData(DND, drag.kind);
  e.dataTransfer.setData('text/plain', o?.title || 'Untitled');
  el.classList.add('dragging'); document.body.classList.add('dnd-' + drag.kind);
});
function endDrag() { drag = null; clearDrop(); document.querySelectorAll('.dragging').forEach(x => x.classList.remove('dragging')); document.body.classList.remove('dnd-note', 'dnd-nb'); }
document.addEventListener('dragend', endDrag);
function dropTarget(e) {
  if (!drag || !e.dataTransfer?.types?.includes(DND)) return null;
  const nav = e.target.closest?.('#sidescroll .nav');
  if (drag.kind === 'pin') return nav?.dataset.pin ? {el:nav,kind:'pin',id:nav.dataset.pin} : null;
  if (nav) {
    const { kind, id } = nav.dataset;
    if (kind === 'notebook' && id) return drag.kind === 'nb' && within(id, drag.ids[0]) ? null : { el: nav, kind, id };
    if (drag.kind === 'note' && ['tag', 'favorites', 'trash'].includes(kind)) return { el: nav, kind, id };
    return null;
  }
  const root = e.target.closest?.('#sidescroll [data-drop-root]');
  return root && drag.kind === 'nb' ? { el: root, kind: 'root' } : null;
}
$('#side').addEventListener('dragover', e => {
  const t = dropTarget(e); if (!t) { clearDrop(); return; }
  e.preventDefault(); e.dataTransfer.dropEffect = drag.kind === 'note' && e.altKey && t.kind === 'notebook' ? 'copy' : 'move';
  if (dropEl === t.el) return;
  clearDrop(); dropEl = t.el; t.el.classList.add('drop');
  // Hovering over a closed notebook opens it, so a notebook can be dropped deeper in the tree.
  if (t.kind === 'notebook' && t.el.querySelector('.chev:not(.open):not(.none)')) dropTimer = setTimeout(() => { if (drag && !isOpen(t.id)) { setOpen(t.id, true); renderSide(); dropEl = null; } }, 700);
});
$('#side').addEventListener('dragleave', e => { if (dropEl && !dropEl.contains(e.relatedTarget)) clearDrop(); });
$('#side').addEventListener('drop', async e => {
  const t = dropTarget(e); const d = drag; endDrag(); if (!t || !d) return;
  e.preventDefault();
  if (d.kind === 'pin') return movePin(d.ids[0], pins().findIndex(o => o.id === t.id));
  if (d.kind === 'nb') return moveNotebook(d.ids[0], t.kind === 'notebook' ? t.id : null);
  await commitBody();
  if (t.kind === 'notebook') return moveNotes(d.ids, t.id, e.altKey);
  if (t.kind === 'tag') return tagNotes(d.ids, t.id);
  const n = items.get(d.ids[0]); if (!n) return;
  if (t.kind === 'favorites') { if (!n.favorite) { n.favorite = true; touch(n); renderAll(); toast('Added to Shortcuts'); } return; }
  if (t.kind === 'trash') { if (sel !== n.id) await select(n.id); trashNote(n); }
});

async function go(v, query = '') { await commitBody(); showList(); historyOrigin = null; dropBlankDaily(); view = v; q = query; if (v.kind !== 'reminders' && !filtered().some(x => x.id === sel)) { sel = null; openLocked = null; } $('#q').value = q; $('#app').classList.remove('sideopen'); renderAll(); }
function noteView(note) {
  const id = note.notebooks.find(nbExists);
  return id ? { kind: 'notebook', id, shortcut: note.id } : { kind: 'notes', shortcut: note.id };
}
async function openNoteInNotebook(noteId) {
  await commitBody();
  const note = items.get(noteId);
  if (!note || note.deletedAt) return;
  historyOrigin = null;
  dropBlankDaily(noteId);
  view = noteView(note);
  q = ''; $('#q').value = ''; sel = noteId; openLocked = null;
  $('#app').classList.remove('sideopen'); renderAll(); $('#app').classList.add('editing');
}
function setCal(open) {
  const s = settings(); if (s && !PHONE && innerWidth >= 1280) { s.calOpen = open; save(s); }
  $('#app').classList.toggle('calopen', open); const button = $('#calbtn');
  button.classList.toggle('on', !!open);
  button.setAttribute('aria-expanded', String(!!open));
  button.title = open ? 'Hide Calendar' : 'Show Calendar';
  button.setAttribute('aria-label', button.title);
  if (open && cipher) renderCal();
}

// ---------- daily notes + calendar ----------
const p2 = x => String(x).padStart(2, '0');
const dayKey = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const startOfWeek = (d, ws = weekStart()) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() - ws + 7) % 7));
const keyDate = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const DAILY_DEFAULTS = { dailyFormat: 'dddd, MMMM D, YYYY', dailyTemplate: '', wordsPerDot: 250, weekStart: 'locale', confirmCreate: true, showWeek: false, locale: 'system' };
const ds = k => { const s = settings(); return s?.[k] ?? DAILY_DEFAULTS[k]; };
const DATE_PRESETS = [DAILY_DEFAULTS.dailyFormat, 'MMM D, YYYY', 'MM-DD-YYYY', 'YYYY-MM-DD', 'DD-MM-YYYY'];
const LOCALES = [['en-US', 'English (US)'], ['en-GB', 'English (UK)'], ['en-AU', 'English (Australia)'], ['en-CA', 'English (Canada)'], ['de-DE', 'Deutsch'], ['es-ES', 'Español'], ['es-MX', 'Español (México)'], ['fr-FR', 'Français'], ['it-IT', 'Italiano'], ['nl-NL', 'Nederlands'], ['pt-BR', 'Português (Brasil)'], ['ja-JP', '日本語'], ['zh-CN', '中文 (简体)']];
function dateLocale(value) {
  // Some environments expose POSIX identifiers such as en-US@posix.
  try { return Intl.getCanonicalLocales(String(value || '').split('@')[0].replace(/_/g, '-'))[0] || 'en-US'; }
  catch { return 'en-US'; }
}
const sysLocale = () => dateLocale(navigator.language);
const calLocale = () => { const l = ds('locale'); return l === 'system' ? sysLocale() : dateLocale(l); };
function localeWeekStart(loc) {
  try { const L = new Intl.Locale(loc); const wi = L.getWeekInfo?.() || L.weekInfo; if (wi?.firstDay) return wi.firstDay % 7; } catch { /* fall through */ }
  const region = (loc.split('-')[1] || '').toUpperCase();
  return ['US', 'CA', 'JP', 'MX', 'BR', 'IL', 'PH', 'KR', 'TW', 'HK', 'AU', 'IN', 'SA', 'ZA', ''].includes(region) && !(region === '' && !/^en/i.test(loc)) ? 0 : 1;
}
const weekStart = () => { const w = ds('weekStart'); return w === 'locale' ? localeWeekStart(calLocale()) : +w; };
const DAYNAMES = i => new Date(2023, 0, 1 + i); // Jan 1 2023 is a Sunday
// A small subset of moment.js format tokens; text in [brackets] is kept as is.
function fmtDate(d, f, loc = calLocale()) {
  const ord = n => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
  const wk = s => { const rs = startOfWeek(d, s); return { n: weekNo(rs, s), y: new Date(rs.getFullYear(), rs.getMonth(), rs.getDate() + (s === 1 ? 3 : 6)).getFullYear() }; };
  const h12 = d.getHours() % 12 || 12;
  return f.replace(/\[([^\]]*)\]|YYYY|YY|gggg|gg|GGGG|GG|MMMM|MMM|MM|M|Do|DD|D|dddd|ddd|d|ww|w|WW|W|Q|HH|H|hh|h|mm|A/g, (t, lit) => {
    if (lit !== undefined) return lit;
    switch (t) {
      case 'gggg': return String(wk(weekStart()).y);
      case 'gg': return String(wk(weekStart()).y).slice(-2);
      case 'GGGG': return String(wk(1).y);
      case 'GG': return String(wk(1).y).slice(-2);
      case 'ww': return p2(wk(weekStart()).n);
      case 'w': return String(wk(weekStart()).n);
      case 'WW': return p2(wk(1).n);
      case 'W': return String(wk(1).n);
      case 'Q': return String(Math.floor(d.getMonth() / 3) + 1);
      case 'HH': return p2(d.getHours());
      case 'H': return String(d.getHours());
      case 'hh': return p2(h12);
      case 'h': return String(h12);
      case 'mm': return p2(d.getMinutes());
      case 'A': return d.getHours() < 12 ? 'AM' : 'PM';
      case 'YYYY': return String(d.getFullYear());
      case 'YY': return String(d.getFullYear()).slice(-2);
      case 'MMMM': return d.toLocaleDateString(loc, { month: 'long' });
      case 'MMM': return d.toLocaleDateString(loc, { month: 'short' });
      case 'MM': return p2(d.getMonth() + 1);
      case 'M': return String(d.getMonth() + 1);
      case 'Do': return ord(d.getDate());
      case 'DD': return p2(d.getDate());
      case 'D': return String(d.getDate());
      case 'dddd': return d.toLocaleDateString(loc, { weekday: 'long' });
      case 'ddd': return d.toLocaleDateString(loc, { weekday: 'short' });
      default: return String(d.getDay());
    }
  });
}
const longDate = k => keyDate(k).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
const dailyTitle = (k, f = ds('dailyFormat')) => fmtDate(keyDate(k), f || DAILY_DEFAULTS.dailyFormat);
const dailyMap = () => { const m = new Map(); for (const n of alive()) if (n.daily && !m.has(n.daily)) m.set(n.daily, n); return m; };
const dailyNb = () => { const id = settings()?.dailyNb; return id && items.get(id)?.type === 'notebook' ? id : null; };
// Gives daily notes their own notebook the first time, and files existing daily notes that have no notebook into it.
function ensureDailyNotebook() {
  const s = settings(); if (s.dailyNb !== undefined) return;
  const nb = { id: C.uid(), type: 'notebook', title: 'Daily', parentId: journalNb(), createdAt: Date.now() }; save(nb);
  s.dailyNb = nb.id; save(s);
  for (const n of notes()) if (n.daily && !n.notebooks.length) { n.notebooks.push(nb.id); save(n); }
}
// Daily, weekly, monthly, quarterly and yearly notebooks sit together in one Daily Notes notebook at the top of the tree.
const journalNb = () => { const id = settings()?.journalNb; return id && items.get(id)?.type === 'notebook' ? id : null; };
const JOURNAL_ORDER = ['Daily', 'Weekly', 'Monthly', 'Quarterly', 'Yearly'];
function ensureJournal() {
  const s = settings(); if (s.journalNb !== undefined) return;
  const nb = { id: C.uid(), type: 'notebook', title: 'Daily Notes', parentId: null, createdAt: Date.now() }; save(nb);
  s.journalNb = nb.id; save(s);
  const d = dailyNb() && items.get(dailyNb());
  if (d && !d.parentId) { if (/^daily notes$/i.test(d.title)) d.title = 'Daily'; d.parentId = nb.id; save(d); }
  for (const p of Object.keys(PERIODS)) {
    const id = pcfg(p).nb, x = id && items.get(id);
    if (x?.type === 'notebook' && !x.parentId && x.title.toLowerCase() === (PERIODS[p].nb + ' notes').toLowerCase()) { x.title = PERIODS[p].nb; x.parentId = nb.id; save(x); }
  }
  setOpen(nb.id, true);
}
function renameDailies(oldF, newF) {
  let c = 0;
  for (const n of notes()) if (n.daily && (n.title === dailyTitle(n.daily, oldF) || n.title === longDate(n.daily))) { const t = dailyTitle(n.daily, newF); if (t !== n.title) { n.title = t; save(n); c++; } }
  return c;
}
let calMonth = null;
// With "confirm before creating" off, a daily note opened from the calendar and left untouched is removed again.
function dropBlankDaily(nextId) {
  const n = sel && items.get(sel);
  // A daily note Alcove opened by itself on start, and nobody typed in, goes away when you move on.
  if (n && startMade.has(n.id) && n.id !== nextId && !n.deletedAt && n.updatedAt === n.createdAt) { startMade.delete(n.id); return purge(n.id); }
  if (ds('confirmCreate')) return;
  if (n && (n.daily || n.period) && n.id !== nextId && !n.locked && !n.deletedAt && n.updatedAt === n.createdAt && !(n.text || '').trim()) purge(n.id);
}
// ---------- the note Alcove opens on start ----------
// Settings > General > Open on Start: today's daily note (the default), the last note you had open, one note you pick,
// a new note, or just the homepage. By default it happens the first time you open Alcove each day; later the same day
// Alcove goes back to the note you had open. The day and last note are kept on this device only, not synced.
const START_OPTS = [['daily', "Today's Daily Note"], ['last', 'Last Opened Note'], ['file', 'A Specific Note'], ['new', 'A New Note'], ['home', 'Just the Homepage']];
const startMade = new Set();
let startInfo = null, startBusy = false;
async function startMeta() { if (!startInfo) { try { startInfo = (await store.getMeta('start')) || {}; } catch { startInfo = {}; } } return startInfo; }
async function keepStart() {
  if (!cipher || !store) return; const m = await startMeta();
  const last = sel && items.get(sel) && !items.get(sel).deletedAt && !startMade.has(sel) ? sel : m.last;
  if (m.last === last && m.day) return;
  m.last = last; try { await store.setMeta('start', m); } catch { /* storage may be blocked */ }
}
function caretEnd(el) {
  try { el.focus({ preventScroll: true }); const r = document.createRange(); r.selectNodeContents(el); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); } catch { /* nothing to focus */ }
}
async function startNote(wake, opened) {
  if (!cipher || startBusy) return;
  startBusy = true;
  try {
    const awayLong = Date.now() - lastActive > 10 * 60000;
    startInfo = null; // read afresh: another window may have opened Alcove today
    const s = settings(), m = await startMeta(), today = dayKey(new Date()), first = m.day !== today;
    const mode = s.startOpen || 'daily', once = s.startOnce === true;
    // Coming back on the same day leaves things as they are, unless you were away 10 minutes or more and
    // Only the First Time Each Day is off: then Alcove opens where Open on Start says, as on unlocking.
    if (wake && !first && (once || mode === 'home' || !awayLong)) return;
    m.day = today; try { await store.setMeta('start', m); } catch { /* storage may be blocked */ }
    if (opened) return; // enterApp already selected the initial note
    if (document.querySelector('#scrim, #palscrim')) return;
    const ok = id => { const n = id && items.get(id); return n && n.type === 'note' && !n.deletedAt ? n : null; };
    const show = async n => { view = homeView(); q = ''; $('#q').value = ''; await select(n.id); renderAll(); if (!n.locked) caretEnd(body); };
    if (once && !first) { const n = ok(m.last); if (n) await show(n); return; }
    if (mode === 'home') return;
    if (mode === 'daily') { const r = await openDaily(today); if (r?.made) startMade.add(r.n.id); caretEnd(body); return; }
    if (mode === 'new') { view = homeView(); if (['trash', 'reminders', 'leaflets', 'daily'].includes(view.kind)) view = { kind: 'notes' }; await newNote(); return; }
    const n = ok(mode === 'file' ? s.startFile : m.last); if (n) await show(n);
  } finally { startBusy = false; }
}
// A search box for picking one note, for when there are too many notes for a menu.
function notePicker(anchor, pick) {
  closePop(); document.querySelector('.notepick')?.remove();
  const el = document.createElement('div'); el.className = 'notepick'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Choose a note');
  el.innerHTML = `<div class="npin">${ic('search', 'currentColor', 14)}<input type="search" placeholder="Search notes…" aria-label="Search notes" autocomplete="off" spellcheck="false"></div><div class="nplist" role="listbox"></div>`;
  (anchor.closest('.dlg') || document.body).append(el);
  const r = anchor.getBoundingClientRect(), host = el.parentElement.getBoundingClientRect();
  el.style.top = (r.bottom - host.top + el.parentElement.scrollTop + 6) + 'px';
  el.style.right = Math.max(8, host.right - r.right) + 'px';
  const inp = el.querySelector('input'), list = el.querySelector('.nplist');
  let rows = [], idx = 0;
  const draw = () => {
    const qq = inp.value.trim(), l = alive().filter(n => !n.locked || n.title);
    rows = qq ? l.map(n => ({ n, sc: fuzzy(qq, n.title || 'Untitled') })).filter(x => x.sc > 0).sort((a, b) => b.sc - a.sc).slice(0, 30).map(x => x.n)
      : l.sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 12);
    idx = Math.min(idx, Math.max(0, rows.length - 1));
    list.innerHTML = rows.length ? rows.map((n, i) => `<button type="button" role="option" data-i="${i}" class="${i === idx ? 'on' : ''}"><span>${esc(n.title || 'Untitled')}</span><small>${esc(nbOf(n))}</small></button>`).join('')
      : '<p class="npempty">No notes match.</p>';
  };
  // Escape closes only the picker, not the settings around it: this listener runs before the dialog's.
  const escKey = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(null); } };
  const done = n => { el.remove(); window.removeEventListener('pointerdown', away, true); window.removeEventListener('keydown', escKey, true); if (n) pick(n); };
  const away = e => { if (!el.contains(e.target) && e.target !== anchor && !anchor.contains(e.target)) done(null); };
  window.addEventListener('pointerdown', away, true); window.addEventListener('keydown', escKey, true);
  inp.oninput = () => { idx = 0; draw(); };
  inp.onkeydown = e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); idx = (idx + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % Math.max(rows.length, 1); draw(); list.querySelector('.on')?.scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'Enter') { e.preventDefault(); done(rows[idx]); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(null); }
  };
  list.onclick = e => { const b = e.target.closest('[data-i]'); if (b) done(rows[+b.dataset.i]); };
  draw(); inp.focus();
  return el;
}
function makeDaily(k) {
  const now = Date.now(), title = dailyTitle(k), nb = dailyNb();
  const { html, text } = templateContent(ds('dailyTemplate'), { title, date: keyDate(k) });
  const n = { id: C.uid(), type: 'note', title, daily: k, html, text, notebooks: nb ? [nb] : [], tags: [], color: null, favorite: false, pinned: false, locked: false, createdAt: now, updatedAt: now, deletedAt: null };
  save(n); return n;
}
// Open on Start > Today's Daily Note, decided before the first draw, so Alcove opens straight on today's note,
// made if it isn't there yet, without showing the list first. Returns null when it's for startNote to decide.
function quickDaily() {
  const s = settings();
  if ((s.startOpen || 'daily') !== 'daily' || s.startOnce === true || document.querySelector('#scrim, #palscrim')) return null;
  const k = dayKey(new Date()); let n = dailyMap().get(k), made = false;
  if (!n) { n = makeDaily(k); made = true; startMade.add(n.id); }
  const d = keyDate(k); calMonth = new Date(d.getFullYear(), d.getMonth(), 1);
  view = { kind: 'daily' }; sel = n.id;
  return { n, made };
}
async function openDaily(k, fromCal, inNotebook) {
  await commitBody();
  dropBlankDaily(dailyMap().get(k)?.id);
  let n = dailyMap().get(k), made = false;
  if (!n) {
    if (fromCal === true && ds('confirmCreate')) {
      const v = await dialog({ title: 'New Daily Note', text: `Create a daily note for ${dailyTitle(k)}?`, ok: 'Create' });
      if (!v) return;
    }
    n = makeDaily(k); made = true;
    // A day reached with the arrows opens without asking, and goes away again if nothing is typed in it.
    if (fromCal === 'step') startMade.add(n.id);
  }
  historyOrigin = null; dismissCalendar();
  const d = keyDate(k); calMonth = new Date(d.getFullYear(), d.getMonth(), 1);
  view = inNotebook && dailyNb() ? { kind: 'notebook', id: dailyNb() } : { kind: 'daily' }; q = ''; $('#q').value = ''; sel = n.id; openLocked = null;
  $('#app').classList.remove('sideopen'); renderAll(); $('#app').classList.add('editing');
  if (made) body.focus();
  return { n, made };
}
// Sunday-start weeks count from the week holding Jan 1 (US style); Monday-start weeks use ISO 8601.
function weekNo(rowStart, ws) {
  if (ws === 1) {
    const th = new Date(rowStart.getFullYear(), rowStart.getMonth(), rowStart.getDate() + 3);
    const y1 = new Date(th.getFullYear(), 0, 4), w1 = new Date(y1); w1.setDate(y1.getDate() - ((y1.getDay() + 6) % 7));
    return Math.round((th - w1) / 6048e5 + 0.5);
  }
  const last = new Date(rowStart.getFullYear(), rowStart.getMonth(), rowStart.getDate() + 6);
  const jan1 = new Date(last.getFullYear(), 0, 1), first = new Date(jan1); first.setDate(1 - ((jan1.getDay() - ws + 7) % 7));
  return Math.round((rowStart - first) / 6048e5) + 1;
}
function renderCal() {
  const el = $('#cal'); if (!cipher) { el.innerHTML = ''; renderFlash(); return; }
  const today = new Date(); if (!calMonth) calMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  const y = calMonth.getFullYear(), m = calMonth.getMonth(), tk = dayKey(today), loc = calLocale(), ws = weekStart(), showW = ds('showWeek');
  const map = dailyMap(), selN = items.get(sel), selKey = selN?.daily, wOn = pcfg('week').on;
  const first = new Date(y, m, 1), start = new Date(y, m, 1 - ((first.getDay() - ws + 7) % 7));
  let g = (showW ? `<span class="dh"></span>` : '') + [0, 1, 2, 3, 4, 5, 6].map(i => { const dd = DAYNAMES((i + ws) % 7); return `<span class="dh" title="${esc(dd.toLocaleDateString(loc, { weekday: 'long' }))}">${esc(dd.toLocaleDateString(loc, { weekday: 'short' }).replace(/\.$/, '').toLocaleUpperCase(loc))}</span>`; }).join('');
  // Show only the weeks this month touches (four to six rows), not a fixed six.
  const rows = Math.ceil(((first.getDay() - ws + 7) % 7 + new Date(y, m + 1, 0).getDate()) / 7);
  for (let r = 0; r < rows; r++) {
    const rs = new Date(start.getFullYear(), start.getMonth(), start.getDate() + r * 7);
    if (showW) {
      const wn = weekNo(rs, ws);
      if (wOn) { const wk = dayKey(rs), wnote = findPeriodic('week', wk); g += `<button class="wk${wnote ? ' has' : ''}${wnote && wnote === selN ? ' on' : ''}" data-week="${wk}" title="Open the note for week ${wn}" aria-label="Week ${wn}${wnote ? ', has a note' : ''}">${wn}</button>`; }
      else g += `<span class="wk">${wn}</span>`;
    }
    for (let c = 0; c < 7; c++) {
      const d = new Date(rs.getFullYear(), rs.getMonth(), rs.getDate() + c), k = dayKey(d), n = map.get(k);
      const cls = ['cday', d.getMonth() !== m && 'out', k === tk && 'today', k === selKey && 'on', n && 'has', (c + ws) % 7 === 0 || (c + ws) % 7 === 6 ? 'we' : ''].filter(Boolean).join(' ');
      g += `<button class="${cls}" data-day="${k}" aria-label="${esc(d.toLocaleDateString(loc, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }))}${n ? ', has a note' : ''}"><span class="n">${d.getDate()}</span><i class="dot"></i></button>`;
    }
  }
  const pb = (p, key, label, cls = '') => pcfg(p).on ? `<button class="cper ${cls}${findPeriodic(p, key) ? ' has' : ''}${selN?.period === p && selN.pkey === key ? ' on' : ''}" data-per="${p}" data-key="${key}" title="Open the ${PERIODS[p].noun} for ${esc(periodTitle(p, key))}">${label}</button>` : (cls ? '' : label);
  const qn = Math.floor(m / 3) + 1;
  el.innerHTML = `<div class="calhead"><h3>${pb('month', periodKey('month', calMonth), `<b>${esc(calMonth.toLocaleDateString(loc, { month: 'short' }).replace(/\.$/, ''))}</b>`)}${pb('year', String(y), `<span class="yr">${y}</span>`)}${pb('quarter', `${y}-Q${qn}`, `Q${qn}`, 'qchip')}</h3><div class="calnav"><button data-cal="-1" aria-label="Previous month" title="Previous Month">${ic('chevL', 'currentColor', 15)}</button><button data-cal="0" class="tday" title="Go to Today">Today</button><button data-cal="1" aria-label="Next month" title="Next Month">${ic('chev', 'currentColor', 15)}</button></div></div><div class="calgrid${showW ? '' : ' nowk'}">${g}</div>`;
  renderFlash();
}
$('#cal').addEventListener('click', e => {
  const nav = e.target.closest('[data-cal]');
  if (nav) { const t = new Date(); calMonth = +nav.dataset.cal ? new Date(calMonth.getFullYear(), calMonth.getMonth() + +nav.dataset.cal, 1) : new Date(t.getFullYear(), t.getMonth(), 1); return renderCal(); }
  const w = e.target.closest('[data-week]'); if (w) return openPeriodic('week', w.dataset.week, true);
  const pr = e.target.closest('[data-per]'); if (pr) return openPeriodic(pr.dataset.per, pr.dataset.key, true);
  const d = e.target.closest('[data-day]'); if (d) openDaily(d.dataset.day, true);
});

// ---------- journal flashback ----------
// Shows notes from earlier on this day: a month ago, six months ago, every year back, and so on.
// A time span with "every" on repeats all the way back: every 1 year means 1, 2, 3… years ago, to the oldest note.
const FB_UNITS = ['day', 'week', 'month', 'year'];
const FB_DEFAULT = [{ n: 1, unit: 'month', every: false }, { n: 6, unit: 'month', every: false }, { n: 1, unit: 'year', every: true }];
function fbCfg() {
  const f = settings()?.flashback || {};
  return { spans: Array.isArray(f.spans) ? f.spans : FB_DEFAULT.map(x => ({ ...x })), margin: Math.max(0, Math.min(7, +f.margin || 0)), sort: f.sort === 'oldest' ? 'oldest' : 'newest', bySelected: f.bySelected ?? true };
}
function setFb(patch) { const s = settings(); s.flashback = { ...fbCfg(), ...patch }; save(s); }
function shiftBack(d, n, unit) {
  if (unit === 'day') return new Date(d.getFullYear(), d.getMonth(), d.getDate() - n);
  if (unit === 'week') return new Date(d.getFullYear(), d.getMonth(), d.getDate() - 7 * n);
  const b = new Date(d.getFullYear(), d.getMonth() - (unit === 'year' ? 12 * n : n), 1);
  // Mar 31 one month back is Feb 28 (or 29), not Mar 3.
  return new Date(b.getFullYear(), b.getMonth(), Math.min(d.getDate(), new Date(b.getFullYear(), b.getMonth() + 1, 0).getDate()));
}
const fbAgo = (n, unit) => n === 1 ? (unit === 'day' ? 'yesterday' : `a ${unit} ago`) : `${n} ${unit}s ago`;
const fbSpanText = sp => `${sp.every ? 'every ' : ''}${sp.n} ${sp.unit}${sp.n === 1 ? '' : 's'}`;
let historyOrigin = null;
function fbBase() {
  if (historyOrigin && historyOrigin.target === sel) return historyOrigin.base;
  const n = items.get(sel);
  return fbCfg().bySelected && n?.daily && !n.deletedAt ? keyDate(n.daily) : new Date();
}
// Day key -> notes written that day. A daily note counts for its own day; other notes for the day they were made.
function fbIndex() {
  const m = new Map();
  for (const n of alive()) {
    if (isTpl(n) || n.period) continue;
    const k = n.daily || dayKey(new Date(n.createdAt));
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(n);
  }
  return m;
}
function flashbackGroups(base = fbBase()) {
  const cfg = fbCfg(), idx = fbIndex(), b0 = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  let oldest = Infinity;
  for (const k of idx.keys()) oldest = Math.min(oldest, keyDate(k).getTime());
  if (oldest === Infinity) return [];
  const floor = oldest - cfg.margin * 864e5, byKey = new Map();
  for (const sp of cfg.spans) {
    const n = Math.max(1, Math.floor(+sp.n) || 1), unit = FB_UNITS.includes(sp.unit) ? sp.unit : 'month';
    for (let k = 1; k <= 400; k++) {
      const t = shiftBack(b0, n * k, unit);
      if (t.getTime() < floor) break;
      const gk = dayKey(t);
      if (!byKey.has(gk)) byKey.set(gk, { label: fbAgo(n * k, unit), date: t, notes: [] });
      if (!sp.every) break;
    }
  }
  // Closest group first, so a note that falls in two groups shows once, in the more recent one.
  const groups = [...byKey.values()].sort((a, b) => b.date - a.date), seen = new Set();
  for (const g of groups) {
    for (let d = -cfg.margin; d <= cfg.margin; d++) {
      const k = dayKey(new Date(g.date.getFullYear(), g.date.getMonth(), g.date.getDate() + d));
      for (const n of idx.get(k) || []) if (!seen.has(n.id)) { seen.add(n.id); g.notes.push({ n, k }); }
    }
    g.notes.sort((a, b) => b.k.localeCompare(a.k) || (b.n.createdAt - a.n.createdAt));
  }
  const out = groups.filter(g => g.notes.length);
  if (cfg.sort === 'oldest') { out.reverse(); out.forEach(g => g.notes.reverse()); }
  return out;
}
function renderFlash() {
  const el = $('#flash');
  if (!cipher) { el.replaceChildren(); return; }
  const base = fbBase(), entries = flashbackGroups(base).flatMap(g =>
    g.notes.map(({n,k}) => ({n,k,label:k.slice(5) === dayKey(base).slice(5) ? k.slice(0,4) : g.label})));
  if (!entries.length) {
    el.innerHTML = '<p class="fbempty">No memories for this date yet.</p>';
    el.dataset.base = dayKey(base);
    return;
  }
  const collapsed = !!settings().flashCollapsed;
  const rows = collapsed ? '' : entries.map(({n,k,label}) => {
    const date = dailyTitle(k), title = (n.title || '').trim();
    const content = n.locked ? '' : (n.text || '').replace(/\s+/g,' ').trim();
    const line = n.locked ? 'Locked note' : title && title !== date ? title : content.slice(0,120) || date;
    return `<button class="memory${sel === n.id ? ' on' : ''}" data-fb="${esc(n.id)}" aria-label="${esc(date+' '+line)}">
      <span>${esc(label)}</span><b>${esc(line)}</b>${content && content !== line ? `<small>${esc(content.slice(0,210))}</small>` : ''}</button>`;
  }).join('');
  const old = el.querySelector('.memories')?.scrollTop || 0;
  el.innerHTML = `<button class="flashToggle" aria-expanded="${!collapsed}">${ic('flash')} Flashback <span>${entries.length}</span>${ic('chev','currentColor',13)}</button>
    ${collapsed ? '' : `<div class="memories">${rows}
    <button class="fbset" data-fbset>${ic('gear','currentColor',13)} Flashback Settings</button></div>`}`;
  if (!collapsed && el.dataset.base === dayKey(base)) el.querySelector('.memories').scrollTop = old;
  el.dataset.base = dayKey(base);
}
function rememberOrigin(target) {
  if (historyOrigin && historyOrigin.target === sel) { historyOrigin.target = target; return; }
  historyOrigin = {target, id:sel, view, query:q, month:calMonth, base:fbBase(),
    scroll:$('#edscroll').scrollTop, list:$('#listbody').scrollTop, editing:$('#app').classList.contains('editing')};
}
async function returnToOrigin() {
  const prev = historyOrigin;
  if (!prev) return;
  await commitBody(); historyOrigin = null;
  view = prev.view; sel = items.has(prev.id) ? prev.id : null; openLocked = null;
  q = prev.query; $('#q').value = q; calMonth = prev.month;
  renderAll(); $('#app').classList.toggle('editing',!!sel && prev.editing);
  $('#edscroll').scrollTop = prev.scroll; $('#listbody').scrollTop = prev.list;
}
function dismissCalendar() { if (PHONE || innerWidth < 1280) setCal(false); }
$('#flash').addEventListener('click', async e => {
  if (e.target.closest('.flashToggle')) {
    const s = settings(); s.flashCollapsed = !s.flashCollapsed; save(s); renderFlash();
    $('#flash .flashToggle').focus({preventScroll:true}); return;
  }
  if (e.target.closest('[data-fbset]')) { dismissCalendar(); return openSettings('flashback'); }
  const id = e.target.closest('[data-fb]')?.dataset.fb;
  if (!id || !items.has(id) || id === sel) return;
  await commitBody(); rememberOrigin(id); dismissCalendar();
  sel = id; openLocked = null; renderAll(); $('#app').classList.add('editing');
});
function setRtab(t) {
  if (t === 'flash' && settings()?.flashCollapsed) { settings().flashCollapsed = false; save(settings()); }
  renderFlash();
}

function renderPeriodBar(n) {
  const bar = $('#periodBar');
  bar.classList.toggle('dated', !!(n?.daily || n?.period));
  if (historyOrigin && historyOrigin.target !== n?.id) { historyOrigin = null; renderFlash(); }
  bar.replaceChildren();
  if (!n || n.deletedAt) return;
  if (historyOrigin) {
    const back = document.createElement('button'); back.textContent = '‹ Return'; back.onclick = returnToOrigin;
    bar.append(back);
  }
  // Date navigation lives in the calendar on both Mac and iPhone; this bar only shows Return after jumping from a link.
}

const PERIODS = {
  week: { label: 'Weekly', noun: 'weekly note', nb: 'Weekly', format: '[Week of] MMMM D, YYYY', tpl: 'Weekly Note', presets: ['[Week of] MMMM D, YYYY', '[Week of] MMM D, YYYY', 'gggg-[W]ww', '[Week] w, gggg', '[W]ww gggg'] },
  month: { label: 'Monthly', noun: 'monthly note', nb: 'Monthly', format: 'MMMM YYYY', tpl: 'Monthly Note', presets: ['MMMM YYYY', 'MMM YYYY', 'YYYY-MM', 'MM-YYYY'] },
  quarter: { label: 'Quarterly', noun: 'quarterly note', nb: 'Quarterly', format: '[Q]Q YYYY', tpl: 'Quarterly Note', presets: ['[Q]Q YYYY', 'YYYY-[Q]Q', '[Q]Q-YYYY'] },
  year: { label: 'Yearly', noun: 'yearly note', nb: 'Yearly', format: 'YYYY', tpl: 'Yearly Note', presets: ['YYYY', '[Year] YYYY'] }
};
const pcfg = p => ({ on: true, format: PERIODS[p].format, template: '', ...(settings()?.periodic?.[p] || {}) });
// Title styles before January 2027. A library that already has calendar notes named this way keeps that style,
// so new notes match the old ones and a later change in Settings still renames them together.
const OLD_TITLES = { day: 'MM-DD-YYYY', week: 'gggg-[W]ww', month: 'YYYY-MM', quarter: 'YYYY-[Q]Q' };
function keepTitleStyles() {
  const s = settings(); if (!s) return;
  const list = notes();
  if (s.dailyFormat === undefined && list.some(n => n.daily && n.title === fmtDate(keyDate(n.daily), OLD_TITLES.day))) { s.dailyFormat = OLD_TITLES.day; save(s); }
  for (const p of ['week', 'month', 'quarter']) {
    if (s.periodic?.[p]?.format !== undefined) continue;
    if (list.some(n => n.period === p && n.pkey && n.title === periodTitle(p, n.pkey, OLD_TITLES[p]))) setPcfg(p, { format: OLD_TITLES[p] });
  }
}
function setPcfg(p, patch) { const s = settings(); s.periodic = s.periodic || {}; s.periodic[p] = { ...(s.periodic[p] || {}), ...patch }; save(s); }
// Each periodic note keeps a key that does not depend on its title: the first day of the week, 2026-12, 2026-Q4 or 2026.
function periodKey(p, d) {
  if (p === 'week') return dayKey(startOfWeek(d));
  if (p === 'month') return `${d.getFullYear()}-${p2(d.getMonth() + 1)}`;
  if (p === 'quarter') return `${d.getFullYear()}-Q${Math.floor(d.getMonth() / 3) + 1}`;
  return String(d.getFullYear());
}
function periodDate(p, k) {
  if (p === 'week') return keyDate(k);
  if (p === 'month') { const [y, m] = k.split('-').map(Number); return new Date(y, m - 1, 1); }
  if (p === 'quarter') { const [y, q] = k.split('-Q').map(Number); return new Date(y, (q - 1) * 3, 1); }
  return new Date(+k, 0, 1);
}
const periodTitle = (p, k, f = pcfg(p).format) => fmtDate(periodDate(p, k), (f || '').trim() || PERIODS[p].format);
// A weekly note still matches its week after the start of the week is changed in settings.
function findPeriodic(p, k) {
  const l = alive().filter(n => n.period === p);
  if (p !== 'week') return l.find(n => n.pkey === k);
  const t = keyDate(k).getTime();
  return l.find(n => n.pkey === k) || l.find(n => Math.abs(keyDate(n.pkey).getTime() - t) < 4 * 864e5);
}
function periodNb(p) {
  const c = pcfg(p);
  if (c.nb === undefined) {
    const par = journalNb() || null;
    let nb = all('notebook').find(n => n.title === PERIODS[p].nb && (n.parentId || null) === par);
    if (!nb) { nb = { id: C.uid(), type: 'notebook', title: PERIODS[p].nb, parentId: par, createdAt: Date.now() }; save(nb); }
    setPcfg(p, { nb: nb.id }); return nb.id;
  }
  return c.nb && items.get(c.nb)?.type === 'notebook' ? c.nb : null;
}
function renamePeriodic(p, oldF, newF) {
  let c = 0;
  for (const n of notes()) if (n.period === p && n.title === periodTitle(p, n.pkey, oldF)) { const t = periodTitle(p, n.pkey, newF); if (t !== n.title) { n.title = t; save(n); c++; } }
  return c;
}
const blankNote = extra => { const now = Date.now(); return { id: C.uid(), type: 'note', title: '', html: '', text: '', notebooks: [], tags: [], color: null, favorite: false, pinned: false, locked: false, createdAt: now, updatedAt: now, deletedAt: null, ...extra }; };
async function openPeriodic(p, k, fromCal) {
  if (!pcfg(p).on) return;
  await commitBody();
  let n = findPeriodic(p, k), made = false;
  dropBlankDaily(n?.id);
  if (!n) {
    const title = periodTitle(p, k);
    if (fromCal === true && ds('confirmCreate')) {
      const v = await dialog({ title: `New ${PERIODS[p].label} Note`, text: `Create a ${PERIODS[p].noun} for ${title}?`, ok: 'Create' });
      if (!v) return;
    }
    const nb = periodNb(p), { html, text } = templateContent(pcfg(p).template, { title, date: periodDate(p, k) });
    n = blankNote({ title, period: p, pkey: k, html, text, notebooks: nb ? [nb] : [] }); save(n); made = true;
    if (fromCal === 'step') startMade.add(n.id);
  }
  if (fromCal && n.id !== sel) rememberOrigin(n.id);
  dismissCalendar();
  if (p === 'week' || p === 'month') {
    const d = periodDate(p, n.pkey), mid = p === 'week' ? new Date(d.getFullYear(), d.getMonth(), d.getDate() + 3) : d;
    const inView = calMonth && p === 'week' && [0, 6].some(i => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i); return x.getMonth() === calMonth.getMonth() && x.getFullYear() === calMonth.getFullYear(); });
    if (!inView) calMonth = new Date(mid.getFullYear(), mid.getMonth(), 1);
  }
  const nb = n.notebooks.find(id => items.get(id)?.type === 'notebook');
  if (!fromCal) { view = nb ? { kind: 'notebook', id: nb } : { kind: 'notes' }; q = ''; $('#q').value = ''; }
  sel = n.id; openLocked = null;
  $('#app').classList.remove('sideopen'); renderAll(); $('#app').classList.add('editing');
  if (made) body.focus();
}

// ---------- templates ----------
const templatesNb = () => { const id = settings()?.templatesNb; return id && items.get(id)?.type === 'notebook' ? id : null; };
const isTpl = n => { const t = templatesNb(); return !!t && n.notebooks.includes(t); };
function templateList() {
  const t = templatesNb();
  return alive().filter(n => !n.locked && (t ? n.notebooks.includes(t) : !n.daily && !n.period)).sort(byTitle);
}
function htmlText(html) {
  return new DOMParser().parseFromString(html.replace(/<\/(p|li|h[1-6]|blockquote|pre|div|tr)>|<br\s*\/?>/gi, '$&\n').replace(/<\/t[dh]>/gi, '$&\t'), 'text/html').body.textContent.replace(/\n{3,}/g, '\n\n').trim();
}
// Journal details stay outside note HTML and search text.
const journalDate = key => typeof key === 'string' && /^\d{4}-\d\d-\d\d$/.test(key) && dayKey(keyDate(key)) === key;
const dayDistance = (from, to) => (Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86400000;
function cycleInfo(log, key) {
  const past = log.filter(p => journalDate(p.start) && p.start <= key).sort((a,b) => a.start.localeCompare(b.start));
  const last = past.at(-1);
  if (!last) return {};
  const day = dayDistance(last.start, key) + 1;
  const lengths = past.slice(-7).map((p,i,list) => i ? dayDistance(list[i-1].start,p.start) : 0).slice(1);
  const result = { day, last, bleeding: key === last.start || (last.end && key <= last.end && !last.skipped?.includes(key)) };
  const durations = past.slice(0,-1).filter(p => p.end && p.closed !== false)
    .slice(-6).map(p => dayDistance(p.start,p.end)+1).sort((a,b) => a-b);
  // One short entry (including an old auto-filled end) should not set the next forecast.
  const duration = durations.length >= 3 ? durations[Math.floor(durations.length/2)] : 5;
  const projecting = (!last.end || last.closed === false) && key > (last.end || last.start) && day <= duration;
  // Start with a calendar estimate, then use observed intervals when consistent.
  if (!lengths.length) lengths.push(28);
  if (Math.min(...lengths) >= 21 && Math.max(...lengths) <= 35 && Math.max(...lengths) - Math.min(...lengths) <= 7) {
    const shift = days => { const date = keyDate(last.start); date.setDate(date.getDate() + days); return dayKey(date); };
    const low = Math.min(...lengths), high = Math.max(...lengths);
    result.range = [shift(low), shift(high)];
    // Calendar estimates only. Avoid assigning ovulation or extrapolating past a missed start.
    const elapsed = day - 1;
    if (low >= 21 && high <= 35 && elapsed < low) {
      result.phase = elapsed < low - 16 ? 'Follicular' : elapsed > high - 10 ? 'Luteal' : 'Around ovulation';
    }
  }
  if (result.bleeding || projecting) result.phase = "Menstrual";
  return result;
}
function togglePeriodDay(rows, key, id) {
  const end = p => p.end || p.start;
  const inside = rows.find(p => p.start <= key && key <= end(p));
  const adjacent = (k,n) => { const d = keyDate(k); d.setDate(d.getDate()+n); return dayKey(d); };
  if (inside) {
    const rest = rows.filter(p => p !== inside);
    const skipped = new Set(inside.skipped || []);
    if (skipped.has(key)) skipped.delete(key); else skipped.add(key);
    let first = inside.start, last = end(inside);
    while (skipped.delete(first)) first = adjacent(first,1);
    while (skipped.delete(last)) last = adjacent(last,-1);
    if (first > last) return rest;
    return [...rest,{id:inside.id,start:first,end:last,closed:inside.closed ?? !!inside.end,skipped:[...skipped]}];
  }
  const before = rows.find(p => end(p) === adjacent(key,-1));
  const after = rows.find(p => p.start === adjacent(key,1));
  return [...rows.filter(p => p !== before && p !== after),{
    id:before?.id || after?.id || id, start:before?.start || key,
    end:after ? end(after) : before ? key : null, closed:after ? (after.closed ?? !!after.end) : false,
    skipped:[...(before?.skipped || []), ...(after?.skipped || [])]
  }];
}
function periodError(log, id, start, end, today) {
  if (!journalDate(start) || start > today) return 'Choose a start date on or before today.';
  if (end && (!journalDate(end) || end < start || end > today)) return 'End must be between the start and today.';
  if (log.some(p => p.id !== id && p.start <= (end || start) && (p.end || p.start) >= start))
    return 'These dates overlap a saved period. Edit that entry instead.';
}
let localPeriods = [], periodSession = null, periodSaving = false, cycleEnabled = false;
const cyclePreference = () => 'cycles-pref-' + settings().id;
async function setCycleEnabled(on) {
  const session = cipher;
  if (!session || periodSession !== session) return false;
  const name = cyclePreference();
  try {
    const box = await C.sealJSON(session, on, new TextEncoder().encode(name));
    if (session !== cipher || name !== cyclePreference()) return false;
    await store.setMeta(name, box);
    if (session !== cipher || name !== cyclePreference()) return false;
    cycleEnabled = on;
    renderJournal();
    return true;
  } catch { return false; }
}
const cycleKey = () => 'cycles-' + settings().id;
async function loadLocalPeriods(session) {
  localPeriods = []; periodSession = null; cycleEnabled = false;
  const name = cycleKey(), ad = new TextEncoder().encode(name);
  try {
    const box = await store.getMeta(name);
    const rows = box ? await C.openJSON(session, box, ad) : [];
    if (!Array.isArray(rows)) throw Error();
    if (cipher !== session || name !== cycleKey()) return;
    // Migrate early preview entries only after verifying the local copy.
    const legacy = all('periodLog');
    if (legacy.length) {
      for (const {id,start,end} of legacy) {
        if (!rows.some(r => r.id === id && r.start === start && r.end === end))
          rows.push({id:rows.some(r => r.id === id) ? C.uid() : id,start,end});
      }
      const sealed = await C.sealJSON(session, rows, ad);
      if (cipher !== session) return;
      await store.setMeta(name, sealed);
      const verified = await C.openJSON(session, await store.getMeta(name), ad);
      if (JSON.stringify(verified) !== JSON.stringify(rows)) throw Error();
      if (cipher !== session || name !== cycleKey()) return;
      for (const old of legacy) if (items.get(old.id) === old) removeItem(old.id);
    }
    const pref = cyclePreference(), saved = await store.getMeta(pref);
    const enabled = saved ? await C.openJSON(session, saved, new TextEncoder().encode(pref)) : false;
    if (cipher !== session || name !== cycleKey()) return;
    localPeriods = rows; periodSession = session; cycleEnabled = enabled === true;
    // Keep previously enabled previews active only where the device already has a log.
    if (!saved && rows.length && settings().cycleEnabled) await setCycleEnabled(true);
    if (cipher !== session) return;
    if ('cycleEnabled' in settings()) { delete settings().cycleEnabled; save(settings()); }
    if (cycleEnabled) renderJournal();
  } catch { if (session === cipher) toast('Could not open period dates on this device.'); }
}
async function persistPeriods(rows) {
  const session = cipher, name = cycleKey();
  if (!session || periodSession !== session || periodSaving) return toast('Reopen the cycle log and try again.');
  periodSaving = true;
  try {
    const sealed = await C.sealJSON(session, rows, new TextEncoder().encode(name));
    if (cipher !== session || name !== cycleKey()) return;
    await store.setMeta(name, sealed);
    if (cipher === session && name === cycleKey()) { localPeriods = rows; renderJournal(); }
  } catch { if (cipher === session) toast('Period dates could not be saved on this device.'); }
  finally { periodSaving = false; }
}
async function editPeriod(key, previous) {
  const session = cipher, today = dayKey(new Date());
  // An ongoing log's end is the latest marked day, not a confirmed end date.
  const ongoing = previous?.closed === false;
  const loggedThrough = v => v.end || (ongoing && previous.end >= v.start ? previous.end : null);
  const fields = [
    { id:'start', type:'date', label:'First day', value:previous?.start || key },
    { id:'end', type:'date', label:'Last day (optional)', value:ongoing ? '' : previous?.end || '' }
  ];
  fields.validate = v => periodError(localPeriods, previous?.id, v.start, loggedThrough(v), dayKey(new Date()));
  const value = await dialog({title:previous ? 'Edit period' : 'Log period', fields, ok:'Save',
    text:'The first day of bleeding starts a new cycle. Leave the last day blank if your period is ongoing.',
    onOpen: f => {
      f.elements.start.max = f.elements.end.max = today;
      if (!previous) return;
      const del = document.createElement('button');
      del.type = 'button'; del.textContent = 'Remove'; del.className = 'journalRemove';
      del.onclick = async () => {
        if (!await dialog({title:'Remove this period?',text:'Cycle days will be recalculated. Your notes stay intact.',ok:'Remove',danger:true})) return;
        if (session !== cipher || !f.isConnected) return;
        f.close(); await persistPeriods(localPeriods.filter(row => row !== previous));
      };
      f.querySelector('.acts').prepend(del);
    }
  });
  if (!value || !session || session !== cipher) return;
  if (previous && !localPeriods.includes(previous)) return toast('Entry changed. Reopen to edit.');
  const end = loggedThrough(value);
  await persistPeriods([...localPeriods.filter(row => row !== previous),
    {id:previous?.id || C.uid(), start:value.start, end, closed:!!value.end,
     skipped:(previous?.skipped || []).filter(k => k > value.start && k < end)}]);
}
async function showCycle(key) {
  const today = dayKey(new Date()), log = localPeriods.slice().sort((a,b) => b.start.localeCompare(a.start));
  const { day, last, phase, bleeding } = cycleInfo(log,key);
  const format = k => fmtDate(keyDate(k),'MMM D, YYYY');
  const existing = log.find(p => p.start <= key && key <= (p.end || p.start));
  const title = day ? 'Cycle day ' + day + (phase ? ' · ' + phase : '') : format(key);
  const hint = day ? format(key) + (bleeding ? ' · Logged' : phase ? ' · Estimated' : '') : 'Mark the first day of your period.';
  const session = cipher;
  const reopen = last?.end && last.closed !== false && key > last.end && day <= 5 && last === log[0];
  const undoEnd = async () => {
    if (session !== cipher || !localPeriods.includes(last)) return;
    await persistPeriods(localPeriods.map(p => p === last ? {...p,closed:false} : p));
  };
  const detail = reopen ? hint + '. Period marked ended on ' + format(last.end) + '.' : hint;
  if (key > today) {
    const answer = await dialog({title, ok:reopen ? 'Undo end date' : null, cancel:'Done',
      text:detail + (reopen ? '' : '. You can log this day when it arrives.')});
    if (answer && reopen) await undoEnd();
    return;
  }
  const extend = last && !existing && (phase === 'Menstrual' || dayDistance(last.end || last.start,key) === 1 ||
    (day <= 10 && (!last.end || last.closed === false)));
  const canEnd = last && (!last.end || last.closed === false) && key >= (last.end || last.start) && (extend || bleeding);
  const actions = '<button type="button" class="btn" data-period-day></button> ' +
    (reopen ? '<button type="button" class="btn" data-reopen>Undo end date</button> ' : '') +
    (canEnd ? '<button type="button" class="btn" data-end>End period</button> ' : '') +
    '<button type="button" class="btn" data-log></button>';
  dialog({title,text:detail,ok:null,cancel:'Done',
    html:actions,
    onOpen:f => {
      const open = p => { f.close(); editPeriod(key,p); };
      const toggle = f.querySelector('[data-period-day]');
      const through = closed => {
        f.close();
        if (session !== cipher || !localPeriods.includes(last)) return;
        void persistPeriods(localPeriods.map(p => p === last ? {...p,end:key,closed} : p));
      };
      const undo = f.querySelector('[data-reopen]');
      if (undo) undo.onclick = () => { f.close(); void undoEnd(); };
      const finish = f.querySelector('[data-end]');
      if (finish) finish.onclick = () => through(true);
      toggle.textContent = bleeding ? 'Unmark day' : extend ? 'Extend to this day' : existing ? 'Mark day' : 'Start period';
      toggle.onclick = () => {
        if (extend) return through(false);
        f.close();
        if (session === cipher) void persistPeriods(togglePeriodDay(localPeriods,key,C.uid()));
      };
      const add = f.querySelector('[data-log]');
      add.textContent = existing || extend || reopen ? 'Edit dates' : 'Log a range';
      add.onclick = () => open(existing || (extend || reopen ? last : null));
    }
  });
}

const ouraBridge = () => window.webkit?.messageHandlers?.folioOura;
const ouraCall = (op, date) => ouraBridge().postMessage({op, date:date || '', library:settings().id});
const ouraMetrics = [
  ['sleep','Sleep', v => Math.floor(v / 60) + 'h ' + v % 60 + 'm'],
  ['sleepScore','Sleep score'], ['readiness','Readiness'], ['restingHR','Lowest heart rate', v => v + ' bpm'],
  ['hrv','Average HRV',v => v + ' ms'], ['activity','Activity score'], ['steps','Steps',v => v.toLocaleString()]
];
function ouraValues(raw) {
  const result = {};
  for (const [key] of ouraMetrics) {
    const v = raw?.[key];
    if (Number.isFinite(v) && v >= 0) result[key] = Math.round(v);
  }
  return result;
}
const ouraDays = new Map();
const ouraRecord = key => ouraDays.get(key);
const ouraPending = new Set();
let ouraEpoch = 0;
async function refreshOura(key, manual = false) {
  const session = cipher, epoch = ouraEpoch;
  if (!session || !ouraBridge() || ouraPending.has(key) || key > dayKey(new Date())) return;
  ouraPending.add(key);
  try {
    const status = await ouraCall('status');
    if (session !== cipher || epoch !== ouraEpoch) return;
    if (status !== 'connected') {
      if (manual) toast('Connect Oura in Settings → Data on this device.');
      return;
    }
    const raw = await ouraCall('day', key);
    if (session !== cipher || epoch !== ouraEpoch || !settings()?.ouraEnabled) return;
    const values = ouraValues(raw);
    if (!Object.keys(values).length) {
      if (manual) toast('No Oura data for this date yet. Sync your ring and try again.');
      return;
    }
    ouraDays.set(key,{values,updatedAt:Date.now()});
    if (manual) toast('Oura updated');
  } catch {
    if (manual && session === cipher && epoch === ouraEpoch) toast('Couldn’t refresh. Check your connection or reconnect Oura in Settings → Data.');
  } finally {
    ouraPending.delete(key);
    if (session === cipher && items.get(sel)?.daily === key) renderJournal();
  }
}
function showOura(key) {
  const session = cipher, record = ouraRecord(key);
  const rows = ouraMetrics.flatMap(([field,name,format]) => {
    const value = record?.values[field];
    return value == null ? [] : ['<div><span>' + name + '</span><b>' + esc(format ? format(value) : value) + '</b></div>'];
  });
  const [year, month, day] = key.split('-');
  dialog({title:'Oura · ' + [month,day,year].join('-'),text:record ? 'Updated ' + new Date(record.updatedAt).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'}) : 'Sync your ring in Oura, then refresh here.',
    html:'<div class="ouraRows">' + rows.join('') + '</div>',ok:ouraBridge() ? 'Refresh' : null,cancel:'Close'
  }).then(v => { if (v && cipher === session) refreshOura(key,true); });
}
function renderCycleLog() {
  $('#cycleLog')?.remove();
  const tag = $('#tagin'), note = items.get(sel), key = note?.daily;
  if (!cipher || !tag || !cycleEnabled || periodSession !== cipher ||
      !journalDate(key) || note.locked || note.deletedAt) return;
  const future = key > dayKey(new Date());
  const info = cycleInfo(localPeriods,key);
  if (future && !info.day) return;
  const button = document.createElement('button');
  button.type = 'button'; button.id = 'cycleLog';
  button.textContent = info.day ? 'Cycle day ' + info.day +
    (info.phase ? ' · ' + info.phase : '') : 'Log';
  button.title = future ? 'View projected cycle day' : info.day ? 'Log or edit a period' : 'Log period';
  button.setAttribute('aria-label', info.day ? button.textContent + '. ' + button.title : 'Log period');
  button.onclick = () => showCycle(key);
  tag.after(button);
}
function renderJournal(auto = false) {
  renderCycleLog();
  const box = $('#journalDetails'), note = items.get(sel);
  box.replaceChildren();
  if (!cipher || !note?.daily || note.locked || note.deletedAt || !journalDate(note.daily)) return;
  const key = note.daily, today = dayKey(new Date());
  if (key > today) return;
  function chip(label, action) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = label;
    b.onclick = action; box.append(b);
  }

  if (settings()?.ouraEnabled && (ouraRecord(key) || ouraBridge())) {
    const record = ouraRecord(key);
    const summary = ouraMetrics.slice(0,3).flatMap(([field,name,format]) => {
      const v = record?.values[field];
      return v == null ? [] : [name + ' ' + (format ? format(v) : v)];
    });
    chip(['Oura', ...summary].join(' · '), () => showOura(key));
    if (auto && key === today && ouraBridge() && (!record || Date.now() - record.updatedAt > 3600000))
      void refreshOura(key);
  }
}

// Journal dates use the actual occasion, not a substitute weekday off.
// Federal dates: https://www.opm.gov/policy-data-oversight/pay-leave/federal-holidays/
const fixedOccasions = {
  '01-01': 'New Year’s Day', '02-02': 'Groundhog Day', '02-14': 'Valentine’s Day',
  '03-17': 'St. Patrick’s Day', '04-01': 'April Fools’ Day', '04-22': 'Earth Day',
  '05-05': 'Cinco de Mayo', '06-19': 'Juneteenth', '07-04': 'Independence Day',
  '09-11': 'Patriot Day', '10-31': 'Halloween', '11-11': 'Veterans Day',
  '12-24': 'Christmas Eve', '12-25': 'Christmas Day', '12-31': 'New Year’s Eve'
};
// March, June, September, December UTC instants, converted to local dates.
// https://www.timeanddate.com/calendar/seasons.html?n=1440
const seasonTimes = {
  2025: ['20T09:01','21T02:42','22T18:19','21T15:03'],
  2026: ['20T14:46','21T08:24','23T00:05','21T20:50'],
  2027: ['20T20:24','21T14:10','23T06:01','22T02:42'],
  2028: ['20T02:17','20T20:02','22T11:45','21T08:19'],
  2029: ['20T08:02','21T01:48','22T17:38','21T14:14'],
  2030: ['20T13:51','21T07:31','22T23:26','21T20:09'],
  2031: ['20T19:41','21T13:17','23T05:15','22T01:55'],
  2032: ['20T01:21','20T19:08','22T11:10','21T07:55'],
  2033: ['20T07:22','21T01:01','22T16:51','21T13:45'],
  2034: ['20T13:17','21T06:44','22T22:39','21T19:33'],
  2035: ['20T19:02','21T12:33','23T04:39','22T01:30']
};
function noteworthy(date) {
  const year = date.getFullYear(), month = date.getMonth() + 1, day = date.getDate();
  const key = dayKey(date), events = [fixedOccasions[key.slice(5)]];
  const nth = (m, weekday, n) => month === m && date.getDay() === weekday && Math.ceil(day / 7) === n;
  if (nth(1, 1, 3)) events.push('Martin Luther King Jr. Day');
  if (nth(2, 1, 3)) events.push('Presidents’ Day');
  if (nth(5, 0, 2)) events.push('Mother’s Day');
  if (month === 5 && date.getDay() === 1 && day >= 25) events.push('Memorial Day');
  if (nth(6, 0, 3)) events.push('Father’s Day');
  if (nth(9, 1, 1)) events.push('Labor Day');
  if (nth(10, 1, 2)) events.push('Columbus Day / Indigenous Peoples’ Day');
  if (nth(11, 4, 4)) events.push('Thanksgiving');
  // Gregorian Easter (Meeus/Jones/Butcher), including dates relative to Easter.
  if (month === 3 || month === 4) {
    const floor = Math.floor, a = year % 19, b = floor(year / 100), c = year % 100;
    const f = floor((b + 8) / 25), g = floor((b - f + 1) / 3);
    const h = (19 * a + b - floor(b / 4) - g + 15) % 30;
    const l = (32 + 2 * (b % 4) + 2 * floor(c / 4) - h - c % 4) % 7;
    const epact = h + l - 7 * floor((a + 11 * h + 22 * l) / 451) + 114;
    const easter = new Date(year, floor(epact / 31) - 1, epact % 31 + 1);
    for (const [offset, label] of [[7, 'Palm Sunday'], [2, 'Good Friday'], [0, 'Easter Sunday']]) {
      if (dayKey(new Date(year, easter.getMonth(), easter.getDate() - offset)) === key) events.push(label);
    }
  }
  if (month % 3 === 0 && seasonTimes[year]) {
    const index = month / 3 - 1;
    const instant = new Date(year + '-' + p2(month) + '-' + seasonTimes[year][index] + 'Z');
    if (dayKey(instant) === key) events.push(['Spring Equinox', 'Summer Solstice', 'Fall Equinox', 'Winter Solstice'][index]);
  }
  return events.filter(Boolean).join(' · ');
}

// Template variables: {{title}}, {{date}}, {{date:FORMAT}}, {{time}}, {{time:FORMAT}}, {{weekstart:FORMAT}}, {{weekend:FORMAT}} and day names like {{monday:FORMAT}}.
function fillTemplate(src, ctx = {}) {
  const now = new Date(), base = ctx.date || now, ws = weekStart(), wkS = startOfWeek(base, ws);
  const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const at = i => new Date(wkS.getFullYear(), wkS.getMonth(), wkS.getDate() + i);
  return src.replace(/\{\{\s*([a-zA-Z]+)\s*(?::([^}]*))?\}\}/g, (m, name, f) => {
    const nm = name.toLowerCase(), fm = (f || '').trim();
    if (nm === 'noteworthy') return esc(noteworthy(base));
    if (nm === 'title') return esc(ctx.title || '');
    if (nm === 'date') return esc(fmtDate(base, fm || ds('dailyFormat')));
    if (nm === 'time') return esc(fmtDate(now, fm || 'h:mm A'));
    if (nm === 'weekstart') return esc(fmtDate(at(0), fm || ds('dailyFormat')));
    if (nm === 'weekend') return esc(fmtDate(at(6), fm || ds('dailyFormat')));
    const di = days.indexOf(nm);
    if (di >= 0) return esc(fmtDate(at((di - ws + 7) % 7), fm || ds('dailyFormat')));
    return m;
  });
}
function templateContent(id, ctx) {
  const t = id && items.get(id);
  if (!t || t.type !== 'note' || t.locked || t.deletedAt) return { html: '', text: '' };
  const html = clean(fillTemplate(t.html || '', ctx));
  return { html, text: htmlText(html) };
}
const B3 = '<li data-checked="false"><br></li>'.repeat(3), L1 = '<li><br></li>';
// The daily and periodic starter templates as they were before plan-first templates (December 13), to update unedited copies once.
const PREV_STARTERS = [
  ['Daily Note', `<p><b>{{date:dddd, MMMM D}}</b></p><h2>Top 3</h2><ul class="checklist">${B3}</ul><h2>Notes</h2><p><br></p><h2>Grateful For</h2><ul>${L1}</ul><h2>End of Day</h2><p><i>What went well? What would I change tomorrow?</i></p>`],
  ['Weekly Review', `<p><b>{{weekstart:MMM D}} to {{weekend:MMM D, YYYY}}</b></p><h2>Wins</h2><ul>${L1}</ul><h2>What Didn't Go to Plan</h2><ul>${L1}</ul><h2>Lessons</h2><ul>${L1}</ul><h2>Next Week's Top 3</h2><ul class="checklist">${B3}</ul><h2>Habits</h2><ul class="checklist"><li data-checked="false">Workouts</li><li data-checked="false">Reading</li><li data-checked="false">Inbox zero on Friday</li></ul>`],
  ['Monthly Review', `<p><b>{{date:MMMM YYYY}}</b></p><h2>Highlights</h2><ul>${L1}</ul><h2>Progress on Goals</h2><ul>${L1}</ul><h2>Numbers Worth Tracking</h2><ul><li>Workouts: </li><li>Books finished: </li><li>Savings: </li></ul><h2>Focus for Next Month</h2><ul class="checklist">${B3}</ul>`],
  ['Quarterly Goals', `<p><b>{{date:[Q]Q YYYY}}</b></p><h2>Theme for the Quarter</h2><p><br></p><h2>Goals</h2><ul class="checklist">${B3}</ul><h2>Key Projects</h2><ul>${L1}</ul><h2>Review at the End</h2><p><i>What moved? What stalled, and why?</i></p>`],
  ['Yearly Review', `<p><b>{{date:YYYY}}</b></p><h2>Word for the Year</h2><p><br></p><h2>Goals</h2><ul class="checklist">${B3}</ul><h2>Looking Back</h2><ul><li>Proudest moment: </li><li>Hardest moment: </li><li>Best decision: </li></ul><h2>Looking Ahead</h2><p><br></p>`]
];
const H3 = t => `<h3>${t}</h3>`;
const PLAN_FIRST = [
  ['Daily Note', `<p><b>{{date:dddd, MMMM D}}</b></p><h2>Plan</h2>${H3('Top 3')}<ul class="checklist">${B3}</ul>${H3('Notes')}<p><br></p><hr><h2>Review</h2>${H3('Grateful For')}<ul>${L1}</ul>${H3('End of Day')}<p><i>What went well? What would I change tomorrow?</i></p>`],
  ['Weekly Note', `<p><b>{{weekstart:MMM D}} to {{weekend:MMM D, YYYY}}</b></p><h2>Plan</h2>${H3('Top 3 This Week')}<ul class="checklist">${B3}</ul>${H3('Deadlines and Events')}<ul>${L1}</ul>${H3('Habits')}<ul class="checklist"><li data-checked="false">Workouts</li><li data-checked="false">Reading</li><li data-checked="false">Inbox zero on Friday</li></ul><hr><h2>Review</h2>${H3('Wins')}<ul>${L1}</ul>${H3("What Didn't Go to Plan")}<ul>${L1}</ul>${H3('Lessons')}<ul>${L1}</ul>${H3('Carry Over to Next Week')}<ul class="checklist">${B3}</ul>`],
  ['Monthly Note', `<p><b>{{date:MMMM YYYY}}</b></p><h2>Plan</h2>${H3('Focus for the Month')}<ul class="checklist">${B3}</ul>${H3('Goals to Move Forward')}<ul>${L1}</ul>${H3('Dates to Remember')}<ul>${L1}</ul><hr><h2>Review</h2>${H3('Highlights')}<ul>${L1}</ul>${H3('Progress on Goals')}<ul>${L1}</ul>${H3('Numbers Worth Tracking')}<ul><li>Workouts: </li><li>Books finished: </li><li>Savings: </li></ul>${H3('What to Change Next Month')}<ul>${L1}</ul>`],
  ['Quarterly Note', `<p><b>{{date:[Q]Q YYYY}}</b></p><h2>Plan</h2>${H3('Theme for the Quarter')}<p><br></p>${H3('Goals')}<ul class="checklist">${B3}</ul>${H3('Key Projects')}<ul>${L1}</ul><hr><h2>Review</h2>${H3('What Moved')}<ul>${L1}</ul>${H3('What Stalled, and Why')}<ul>${L1}</ul>${H3('Lessons')}<ul>${L1}</ul>`],
  ['Yearly Note', `<p><b>{{date:YYYY}}</b></p><h2>Plan</h2>${H3('Word for the Year')}<p><br></p>${H3('Goals')}<ul class="checklist">${B3}</ul>${H3('Looking Ahead')}<p><br></p><hr><h2>Review</h2>${H3('Looking Back')}<ul><li>Proudest moment: </li><li>Hardest moment: </li><li>Best decision: </li></ul>${H3('Lessons')}<ul>${L1}</ul>${H3('Thank You To')}<ul>${L1}</ul>`],
];
// Guides and examples are regular editable notes. Only real dated pages have daily/period keys.
const planning = {
  day: {
    title: 'Daily', current: 'Today’s note', sample: 'Today’s priorities',
    intro: 'Every day starts with a fresh page. Write a journal entry, make a to-do list, or save an article or an idea. By default, Alcove opens today’s note when you start the app.',
    tip: 'Want a little structure? Pick three things you’d be glad to have done by tonight. Even one is a good start.',
    wins: ['Read Genesis 1–3 over coffee.', 'Introduce myself in Spanish without checking my notes.', 'Finish my first Couch to 5K run.'],
    reflection: 'I nearly talked myself out of going. Then my neighbor showed up in running shoes.'
  },
  week: {
    title: 'Weekly', current: 'This week’s note', sample: 'W02 - The Week Where We Start Running',
    intro: 'One page holds the whole week. On Monday, imagine it’s Friday afternoon. What three results would make you glad you spent the week this way?',
    tip: 'That’s your Monday Vision. Choose one small step for today. Come back for Friday Reflection and write down what worked and what you’ll change.',
    wins: ['Finish week one of Couch to 5K.', 'Read the first seven days of my Bible plan.', 'Order coffee in Spanish.'],
    reflection: 'Having a running buddy got me out the door three times. Next week we’ll meet before work instead of trying to squeeze it in after dinner.'
  },
  month: {
    title: 'Monthly', current: 'This month’s note', sample: 'A month of practice',
    intro: 'Give the month a direction. Choose three results you could point to on the last day, then decide which one needs time this week.',
    tip: 'At month’s end, read your Friday reflections. What earned a place in next month’s plan?',
    wins: ['Finish four weeks of Couch to 5K.', 'Complete the first month of my Bible reading plan.', 'Have a short conversation in Spanish at the café.'],
    reflection: 'I could order coffee, but I froze when the barista asked a follow-up question. Next month I’ll practice listening with a friend.'
  },
  quarter: {
    title: 'Quarterly', current: 'This quarter’s note', sample: 'My first 5K',
    intro: 'A quarter gives you three months to finish something meaningful. Pick three outcomes and name the first sign of progress you want to see this month.',
    tip: 'Revisit this page when you plan a month. At the end of the quarter, decide what to finish, carry forward, or let go.',
    wins: ['Finish Couch to 5K and run my first 5K.', 'Complete the first 90 days of my Bible plan.', 'Talk with a language partner for ten minutes in Spanish.'],
    reflection: 'We crossed the finish line together. I want to keep our Saturday runs, even without a race on the calendar.'
  },
  year: {
    title: 'Yearly', current: 'This year’s note', sample: 'A year of new habits',
    intro: 'Use this page for the long view. Imagine looking back a year from now. Which three changes would matter most to you?',
    tip: 'Choose a first milestone for this quarter. When the year ends, write down what changed and what you want to keep.',
    wins: ['Read the Bible in a year.', 'Learn Spanish well enough to spend a whole dinner speaking it.', 'Run my first 5K and make Saturday runs a habit.'],
    reflection: 'At dinner I told a joke in Spanish and everyone laughed. That was the moment I realized I’d stopped translating in my head.'
  }
};
function planBody(p, sample = false, plan = planning[p], legacy = false) {
  const rows = sample ? plan.wins.map(w => '<li>' + w + '</li>').join('') : L1.repeat(3);
  const wins = legacy ? '<ol>' + rows + '</ol>' :
    '<ol class="checklist">' + rows.replaceAll('<li>', '<li data-checked="false">') + '</ol>';
  if (p === 'day') return '<p><b>Three wins for today</b></p>' + (sample ? wins : '') + '<p><b>Worth remembering</b> ' + (sample ? plan.reflection : '') + '</p>';
  const start = p === 'week' ? 'Monday Vision' : 'Three wins for this ' + p;
  const finish = p === 'week' ? 'Friday Reflection' : 'Looking back';
  const prompt = {week:'What worked? What will I change next week?',month:'What deserves another month?',quarter:'What will I carry forward or let go?',year:'What changed? What do I want to keep?'};
  return '<h2>' + start + '</h2>' + wins +
    '<h2>' + finish + '</h2><p>' + (sample ? plan.reflection : prompt[p]) + '</p>' + (sample ? '' : '<p><br></p>');
}
const planLinks = new Map(Object.entries(planning).map(([p,plan]) => ['alcove-now-'+p, {
  label:plan.current, open:() => {
    const now = new Date();
    if (p === 'day') return openDaily(dayKey(now),false,true);
    if (!pcfg(p).on) return openSettings('daily');
    return openPeriodic(p,periodKey(p,now));
  }
}]));
planLinks.set('alcove-templates',{label:'Templates',open:() => window.folioRun('go-templates')});
planLinks.set('alcove-daily-settings',{label:'Settings → Daily Notes',open:() => openSettings('daily')});
const planLink = id => exLink(id,planLinks.get(id).label);
// Only replace exact starter copies. A renamed or edited example belongs to the writer.
const firstExamples = {
  day: {sample: 'A good day', wins: ['Grandma’s first interview is on the calendar.', 'The draft is in Sam’s hands.', 'We had dinner on the porch, phones inside.'], reflection: 'Grandma wants to start with the summer she learned to drive.'},
  week: {sample: 'A week with room to breathe', wins: ['Grandma’s first story is recorded.', 'The team has a draft to discuss.', 'Saturday is free for a family hike.'], reflection: 'Recording over coffee put Grandma at ease. Next time I’ll bring one photo and let her lead.'},
  month: {sample: 'A month of small beginnings', wins: ['Three family stories are saved in Grandma’s voice.', 'Our first reader has tried the guide.', 'We spent two Saturdays outside together.'], reflection: 'Short visits worked best. I’ll keep the first Sunday of each month free for one.'},
  quarter: {sample: 'A season to finish things', wins: ['The family has a first chapter to read.', 'The guide is published.', 'We know three local trails well enough to take friends.'], reflection: 'Sharing a rough chapter brought out stories I’d never heard. I’ll send the next one sooner.'},
  year: {sample: 'A year to remember', wins: ['Everyone in the family has a copy of Grandma’s stories.', 'New teammates can learn the job from our guide.', 'A walk together is part of our weekends.'], reflection: 'The book is on the shelf. The Sunday visits are what I want to keep.'}
};
const previousSampleTitles = {'day': 'The One With the Running Shoes', 'week': 'The One Where We Start Running', 'month': 'The One With the Coffee Order', 'quarter': 'The One With the Finish Line', 'year': 'The One Where We Speak Spanish'};
function refreshPlanningExamples(s) {
  const templates = templatesNb();
  for (const [p,plan] of Object.entries(planning)) {
    if (p !== 'day') {
      const blank = planBody(p,false,plan,true);
      for (const n of notes()) {
        if (n.locked || n.deletedAt || n.html !== blank) continue;
        if (n.period !== p && !(templates && n.notebooks.includes(templates) && n.title === plan.title+' Note')) continue;
        n.html = planBody(p); n.text = htmlText(n.html); save(n);
      }
    }
    const prefix = 'plan-' + s.id + '-' + p + '-';
    const n = items.get(prefix+'sample');
    const old = n?.title === 'Example · ' + previousSampleTitles[p] ?
      {...plan,sample:previousSampleTitles[p]} : firstExamples[p];
    if (!n?.example || n.locked || n.deletedAt) continue;
    const title = n.title;
    if (title === 'Example · ' + plan.sample) {
      // Rename the starter without resetting completed goals.
      if (n.html.replaceAll('data-checked="true"', 'data-checked="false"') !== planBody(p,true)) continue;
    } else {
      if (title !== 'Example · ' + old.sample || n.html !== planBody(p,true,old,true)) continue;
      n.html = planBody(p,true);
      n.text = htmlText(n.html);
    }
    n.title = plan.title + ' Example';
    save(n);
    const guide = items.get(prefix+'guide');
    if (!guide?.example || guide.locked || guide.deletedAt) continue;
    const link = exLink(esc(n.id),title);
    if (!guide.html.includes(link)) continue;
    guide.html = guide.html.replace(link,exLink(esc(n.id),n.title));
    guide.text = htmlText(guide.html);
    save(guide);
  }
  s.planningExamplesV4 = true;
  save(s);
}
// Pin once so existing libraries get the guides without undoing a later unpin or deletion.
function pinPlanningGuides(s) {
  for (const p of Object.keys(planning)) {
    const guide = items.get('plan-' + s.id + '-' + p + '-guide');
    if (!guide?.example || guide.deletedAt || guide.locked || guide.pinned) continue;
    guide.pinned = true;
    save(guide);
  }
  s.planningGuidesPinned = true;
  save(s);
}
function setupPlanning() {
  const s = settings();
  if (s.planningV1) {
    if (!s.planningExamplesV4) refreshPlanningExamples(s);
    if (!s.planningGuidesPinned) pinPlanningGuides(s);
    return;
  }
  const templates = templatesNb();
  const old = new Map(PLAN_FIRST);
  for (const n of alive()) {
    if (!templates || n.locked || !n.notebooks.includes(templates) || !old.has(n.title) || old.get(n.title) !== n.html) continue;
    n.html = STARTER_TEMPLATES.find(([name]) => name === n.title)[1];
    n.text = htmlText(n.html); save(n);
  }
  // Older setups shipped with Quarterly off and no notebook assigned.
  const q = s.periodic?.quarter;
  if (q && !q.on && q.nb === undefined && Object.keys(q).every(k => ['on','template'].includes(k)) &&
      items.get(q.template)?.title === 'Quarterly Note') setPcfg('quarter',{on:true});
  const now = new Date();
  for (const [p,plan] of Object.entries(planning)) {
    if (p !== 'day' && !pcfg(p).on) continue;
    const nb = p === 'day' ? dailyNb() : periodNb(p);
    if (!nb) continue;
    const add = (kind,title,html) => {
      const id = 'plan-' + s.id + '-' + p + '-' + kind;
      if (!items.has(id)) save(blankNote({id,title,html,text:htmlText(html),notebooks:[nb],example:true}));
      return id;
    };
    const title = plan.title + ' Example';
    const sample = add('sample',title,planBody(p,true));
    const explanation = '<p>'+plan.intro+'</p><p>'+plan.tip+'</p>' +
      '<p>'+exLink(esc(sample),title)+' &nbsp;·&nbsp; '+planLink('alcove-now-'+p)+'</p>' +
      '<p>Create or edit a template in '+planLink('alcove-templates')+'. In '+planLink('alcove-daily-settings')+', choose it under '+plan.title+'. It applies to new pages.</p>';
    add('guide','What’s a '+plan.title+' Note?',explanation);
    if (p === 'day') {
      if (!notes().some(n => n.daily === dayKey(now))) makeDaily(dayKey(now));
    } else {
      const k = periodKey(p,now);
      if (findPeriodic(p,k) || notes().some(n => n.period === p && n.pkey === k)) continue;
      const title = periodTitle(p,k);
      const content = templateContent(pcfg(p).template,{title,date:periodDate(p,k)});
      save(blankNote({title,period:p,pkey:k,notebooks:[nb],...content}));
    }
  }
  s.planningV1 = s.planningExamplesV4 = true; pinPlanningGuides(s);
}

const STARTER_TEMPLATES = [
  ['Packing List', `<p><b>Destination</b> </p><p><b>Leaving</b> </p>
<h2>Essentials</h2><ul class="checklist"><li data-checked="false">Wallet and ID</li><li data-checked="false">Phone charger</li><li data-checked="false">Medication</li></ul>
<h2>Clothes and toiletries</h2><ul class="checklist"><li data-checked="false">A change of clothes</li><li data-checked="false">Comfortable shoes</li><li data-checked="false">Toothbrush and toothpaste</li></ul>
<h2>Before I leave</h2><ul class="checklist"><li data-checked="false">Check the weather</li><li data-checked="false">Download tickets and directions</li></ul>`],
  ...Object.entries(planning).map(([p,plan]) => [plan.title+' Note',planBody(p)]),
  ['Meeting Notes', `<p><b>Date:</b> {{date}} at {{time}}</p><p><b>Attendees:</b> </p><h2>Agenda</h2><ul>${L1}</ul><h2>Notes</h2><p><br></p><h2>Decisions</h2><ul>${L1}</ul><h2>Action Items</h2><ul class="checklist">${B3}</ul>`],
  ['Project Brief', `<p><b>Started:</b> {{date}}</p><h2>Goal</h2><p><br></p><h2>Why It Matters</h2><p><br></p><h2>Scope</h2><ul><li>In: </li><li>Out: </li></ul><h2>Milestones</h2><ul class="checklist">${B3}</ul><h2>Risks</h2><ul>${L1}</ul><h2>Links</h2><ul>${L1}</ul>`],
  ['Book Notes', `<p><b>Author:</b> </p><p><b>Started:</b> {{date}}</p><h2>In One Sentence</h2><p><br></p><h2>Key Ideas</h2><ul>${L1}</ul><h2>Quotes</h2><blockquote><br></blockquote><h2>What I'll Use</h2><ul class="checklist">${B3}</ul>`]
];
// Names that earlier versions gave the starter templates and their headings, for a one-time switch to title case.
const OLD_TPL_NAMES = {"Book notes": "Book Notes", "Daily note": "Daily Note", "Meeting notes": "Meeting Notes", "Monthly review": "Monthly Review", "Project brief": "Project Brief", "Quarterly goals": "Quarterly Goals", "Weekly review": "Weekly Review", "Yearly review": "Yearly Review"};
const OLD_TPL_HEADS = {"Action items": "Action Items", "End of day": "End of Day", "Focus for next month": "Focus for Next Month", "Grateful for": "Grateful For", "In one sentence": "In One Sentence", "Key ideas": "Key Ideas", "Key projects": "Key Projects", "Looking ahead": "Looking Ahead", "Looking back": "Looking Back", "Next week's top 3": "Next Week's Top 3", "Numbers worth tracking": "Numbers Worth Tracking", "Progress on goals": "Progress on Goals", "Review at the end": "Review at the End", "Theme for the quarter": "Theme for the Quarter", "What I'll use": "What I'll Use", "What didn't go to plan": "What Didn't Go to Plan", "Why it matters": "Why It Matters", "Word for the year": "Word for the Year"};
function addStarterTemplates(nbId) {
  const have = new Set(alive().filter(n => n.notebooks.includes(nbId)).map(n => n.title));
  const made = {}; let c = 0;
  for (const [title, html] of STARTER_TEMPLATES) {
    if (have.has(title)) { made[title] = alive().find(n => n.title === title && n.notebooks.includes(nbId))?.id; continue; }
    const n = blankNote({ title, html, text: htmlText(html), notebooks: [nbId] }); save(n); made[title] = n.id; c++;
  }
  return { made, c };
}
// Adds a Templates notebook with starter templates the first time, and starts daily and periodic notes from them.
const PREV_TPL = { week: 'Weekly Review', month: 'Monthly Review', quarter: 'Quarterly Goals', year: 'Yearly Review' };
// One-time update (December 13): update only starter templates nobody has edited. Settings stay as they are.
function updateStarters(s) {
  const t = templatesNb(), next = Object.fromEntries(STARTER_TEMPLATES);
  const renames = { 'Daily Note': 'Daily Note', 'Weekly Review': 'Weekly Note', 'Monthly Review': 'Monthly Note', 'Quarterly Goals': 'Quarterly Note', 'Yearly Review': 'Yearly Note' };
  for (const [oldName, oldHtml] of PREV_STARTERS) {
    const n = t && notes().find(x => !x.deletedAt && !x.locked && x.notebooks.includes(t) && x.title === oldName && x.html === oldHtml);
    if (!n) continue;
    const name = renames[oldName]; n.title = name; n.html = next[name]; n.text = htmlText(n.html); save(n);
  }
  s.v17 = true; save(s);
}
function ensureTemplates() {
  const s = settings();
  if (s.templatesNb === undefined) {
    let nb = all('notebook').find(n => n.title === 'Templates' && !n.parentId);
    if (!nb) { nb = { id: C.uid(), type: 'notebook', title: 'Templates', parentId: null, createdAt: Date.now() }; save(nb); }
    s.templatesNb = nb.id; const { made } = addStarterTemplates(nb.id); s.v6 = true; s.v17 = true;
    // Start daily pages blank. Other periods use their short planning prompts.
    s.dailyTemplate = ''; s.v21 = true;
    s.periodic = s.periodic || {};
    for (const q of Object.keys(PERIODS)) s.periodic[q] = { ...(s.periodic[q] || {}), template: made[PERIODS[q].tpl] || '', on: true };
    save(s);
    for (const q of Object.keys(PERIODS)) periodNb(q);
  }
  if (!s.v17) updateStarters(s);
  if (!s.v21) {
    // One-time update (December 13): a daily note set to start from the untouched starter Daily Note template starts blank instead.
    const t = templatesNb(), d = s.dailyTemplate && items.get(s.dailyTemplate), starter = Object.fromEntries(STARTER_TEMPLATES)['Daily Note'];
    if (d && d.title === 'Daily Note' && (!t || d.notebooks.includes(t)) && d.html === starter) s.dailyTemplate = '';
    s.v21 = true; save(s);
  }
  if (!s.restoredWelcome) {
    for (const n of notes()) {
      if (!n.example || n.locked || n.deletedAt || n.title !== 'A Private Place to Think') continue;
      const firstDay = items.get(n.html?.match(/data-note="([^"]+)"/)?.[1]);
      if (!firstDay?.example || !firstDay.daily || firstDay.deletedAt || firstDay.locked) continue;
      for (const automatic of [false, true]) {
        if (n.html !== secondPreviewHTML(automatic, firstDay) && n.html !== firstPreviewHTML(automatic, firstDay)) continue;
        n.html = privacyHTML(automatic) + `<h2>Start with today</h2><p>Open ${exLink(esc(firstDay.id), esc(firstDay.title))} and finish this thought.</p><blockquote>One thing on my mind today is…</blockquote>`;
        n.text = htmlText(n.html);
        save(n);
        break;
      }
    }
    s.restoredWelcome = true; save(s);
  }
  if (!s.v31) {
    // One-time update (December 15): the starter privacy note gets its plainer wording, and today's tour page on iPhone says
    // where the ⌘ button is now. Only copies nobody has edited change; ticked boxes don't count as edits.
    const NEW_FIND = PHONE ? tourFind() : '', oldPriv = oldPrivacyWords();
    for (const n of notes()) {
      if (!n.example || n.locked || n.deletedAt) continue;
      if (n.title === 'A Private Place to Think' && oldPriv.includes(wordsOf(n.html))) { n.html = privacyHTML(); n.text = htmlText(n.html); save(n); }
      else if (PHONE && n.daily && n.seedWords && wordsOf(n.html) === n.seedWords && (n.html || '').includes(OLD_FIND)) {
        n.html = n.html.split(OLD_FIND).join(NEW_FIND); n.text = htmlText(n.html); n.seedWords = wordsOf(n.html); save(n);
      }
    }
    s.v31 = true; save(s);
  }
  if (!s.v33) {
    // One-time update (December 15): Remove Examples is gone, so today's untouched tour page stops pointing to it.
    const ends = ['in Settings', 'in ⌘K'].map(w => `The examples live in Getting Started, and Remove Examples ${w} clears them away whenever you like.`);
    for (const n of notes()) {
      if (!n.example || !n.daily || n.locked || n.deletedAt || !n.seedWords || wordsOf(n.html) !== n.seedWords) continue;
      const old = ends.find(x => (n.html || '').includes(x)); if (!old) continue;
      n.html = n.html.split(old).join('The examples live in Getting Started, and you can delete them whenever you like.'); n.text = htmlText(n.html); n.seedWords = wordsOf(n.html); save(n);
    }
    s.v33 = true; save(s);
  }
  for (const p of Object.keys(PERIODS)) {
    if (s.periodic?.[p]?.template !== undefined) continue;
    const starter = templateList().find(n => n.title === PERIODS[p].tpl && n.html === planBody(p));
    if (starter) setPcfg(p, { template: starter.id });
  }
  if (s.v6) return;
  // One-time update from earlier versions: title case for starter templates, and no template preset for daily and periodic notes.
  const t = templatesNb();
  for (const n of notes()) {
    if (!t || !n.notebooks.includes(t) || !OLD_TPL_NAMES[n.title]) continue;
    n.title = OLD_TPL_NAMES[n.title];
    for (const [a, b] of Object.entries(OLD_TPL_HEADS)) n.html = (n.html || '').split(`<h2>${a}</h2>`).join(`<h2>${b}</h2>`);
    n.text = htmlText(n.html); save(n);
  }
  const starter = (id, name) => { const n = id && items.get(id); return !!n && n.type === 'note' && n.title === name && (!t || n.notebooks.includes(t)); };
  if (starter(s.dailyTemplate, 'Daily Note')) s.dailyTemplate = '';
  for (const p of Object.keys(PERIODS)) if (starter(s.periodic?.[p]?.template, PREV_TPL[p])) s.periodic[p].template = '';
  s.v6 = true; save(s);
}
function templateMenu(anchor, pick) {
  const l = templateList();
  if (!l.length) return toast('No templates yet. Add a note to the Templates notebook.');
  menu(anchor, [...l.map(t => ({ label: t.title || 'Untitled', icon: ic('tpl', 'currentColor', 14), act: () => pick(t.id) })), '-',
    { label: 'Open Templates', act: () => { const t = templatesNb(); if (t) { uiState().sideTab = 'notebooks'; go({ kind: 'notebook', id: t }); } } }]);
}
let lastRange = null;
document.addEventListener('selectionchange', () => { const s = getSelection(); if (s.rangeCount && body.contains(s.anchorNode)) lastRange = s.getRangeAt(0).cloneRange(); });
async function newFromTemplate(id) {
  // The regular + button in Daily Notes reopens today. A template needs its own note.
  if (view.kind === 'daily') view = dailyNb() ? { kind:'notebook', id:dailyNb() } : { kind:'notes' };
  await newNote(false, true);
  await insertTemplate(id);
}
async function insertTemplate(id) {
  const n = items.get(sel); if (!n || n.deletedAt) return;
  if (n.locked && openLocked?.id !== n.id) return toast('Open the vault to edit this note.');
  const { html } = templateContent(id, { title: n.title, date: n.daily ? keyDate(n.daily) : n.period ? periodDate(n.period, n.pkey) : undefined });
  if (!html) return;
  if (!body.innerText.replace(/​/g, '').trim()) body.innerHTML = html;
  else {
    body.focus(); let ok = false;
    if (lastRange && body.contains(lastRange.startContainer)) { const s = getSelection(); s.removeAllRanges(); s.addRange(lastRange); ok = document.execCommand('insertHTML', false, html); }
    if (!ok) body.insertAdjacentHTML('beforeend', html);
  }
  if (!n.title && !n.daily && !n.period) { const t = items.get(id); if (t && !['Daily Note', 'Weekly Note', 'Monthly Note', 'Quarterly Note', 'Yearly Note', 'Weekly Review', 'Monthly Review', 'Quarterly Goals', 'Yearly Review'].includes(t.title)) { n.title = `${t.title} ${dailyTitle(dayKey(new Date()))}`; $('#title').value = n.title; } }
  await commitBody(); touch(n); fitTitle(); renderTabs(); renderList(); renderCrumb(); toast('Template added');
}

// ---------- themes ----------
const THEMES = [['folio', 'Alcove'], ['graphite', 'Graphite'], ['nord', 'Nord'], ['paper', 'Paper'], ['forest', 'Forest'], ['dusk', 'Dusk']];
function applyTheme(t = 'folio', m = 'system') {
  const r = document.documentElement;
  if (t && t !== 'folio') r.dataset.theme = t; else delete r.dataset.theme;
  if (m && m !== 'system') r.dataset.mode = m; else delete r.dataset.mode;
  try { localStorage.setItem('folio.look', JSON.stringify({ t, m })); } catch { /* storage may be blocked */ }
}
try { const l = JSON.parse(localStorage.getItem('folio.look') || 'null'); if (l) applyTheme(l.t, l.m); } catch { /* storage may be blocked */ }
// Settings > Appearance > Notes: the font, size, line spacing and width of the text you write. The app's own text stays as it is.
const NOTE_FONTS = { system: ['System', ''], serif: ['Serif', 'ui-serif,"New York",Georgia,serif'], rounded: ['Rounded', 'ui-rounded,"SF Pro Rounded",var(--font)'], mono: ['Monospaced', 'ui-monospace,SFMono-Regular,Menlo,monospace'] };
const NOTE_SIZES = { small: ['Small', 0.9], default: ['Default', 1], large: ['Large', 1.12], xlarge: ['Extra Large', 1.25] };
const NOTE_LEADING = { compact: ['Compact', 1.45], default: ['Default', 1.6], relaxed: ['Relaxed', 1.8] };
const NOTE_WIDTHS = { narrow: ['Narrow', 600], default: ['Default', 720], wide: ['Wide', 900] };
function noteScale(s = settings()) { return s?.noteScale || NOTE_SIZES[s?.noteSize || 'default']?.[1] || 1; }
function applyType(s = settings()) {
  const r = document.documentElement.style;
  const set = (k, v) => v === undefined || v === '' ? r.removeProperty(k) : r.setProperty(k, String(v));
  set('--nfont', NOTE_FONTS[s?.noteFont]?.[1]);
  set('--ns', s?.noteScale || NOTE_SIZES[s?.noteSize]?.[1]);
  set('--nlh', NOTE_LEADING[s?.noteLeading]?.[1]);
  set('--nw', NOTE_WIDTHS[s?.noteWidth] ? NOTE_WIDTHS[s.noteWidth][1] + 'px' : undefined);
}


// ---------- tabs ----------
let tabs = [], act = -1;
// Keeps the tab strip in step with the open note: a plain click replaces the current tab's note, a new tab is added only when asked.
function syncTabs() {
  tabs = tabs.filter(id => items.has(id));
  if (sel && !items.has(sel)) sel = null;
  if (sel) {
    const i = tabs.indexOf(sel);
    if (i >= 0) act = i;
    else if (act >= 0 && act < tabs.length) tabs[act] = sel;
    else { tabs.push(sel); act = tabs.length - 1; }
  } else act = -1;
}
function renderTabs() {
  syncTabs();
  const el = $('#tabbar');
  el.classList.toggle('hidden', !tabs.length);
  el.innerHTML = tabs.map((id, i) => { const n = items.get(id); return `<div class="tab${i === act ? ' on' : ''}" data-tab-i="${i}" role="tab" aria-selected="${i === act}" title="${esc(n.title || 'Untitled')}">${n.locked ? ic('lock', 'currentColor', 11) : ''}<span>${esc(n.title || 'Untitled')}</span><button class="tx" data-close="${i}" aria-label="Close tab">${ic('x', 'currentColor', 11)}</button></div>`; }).join('')
    + `<button class="tabadd" id="tabadd" title="New Tab (⌥T)" aria-label="New note in a new tab">${ic('plus', 'currentColor', 14)}</button>`;
  if (PHONE) phoneBars();
}
async function openInNewTab(id) {
  await commitBody(); syncTabs();
  if (!tabs.includes(id)) { tabs.push(id); }
  act = tabs.indexOf(id); sel = id; openLocked = null;
  renderList(); renderEditor(); renderCal(); $('#app').classList.add('editing');
}
async function closeTab(i) {
  await commitBody(); syncTabs();
  const wasAct = i === act; const [gone] = tabs.splice(i, 1);
  const g = items.get(gone); // a note opened in a tab and never written in is not kept
  if (g && !g.daily && !g.locked && !g.deletedAt && !(g.title || '').trim() && !(g.text || '').trim() && g.updatedAt === g.createdAt) { purge(g.id); if (sel === g.id) sel = null; }
  if (wasAct) { act = Math.min(i, tabs.length - 1); sel = tabs[act] ?? null; openLocked = null; }
  else if (i < act) act--;
  renderList(); renderEditor(); renderCal();
}
$('#tabbar').addEventListener('click', e => {
  const x = e.target.closest('[data-close]'); if (x) { e.stopPropagation(); return closeTab(+x.dataset.close); }
  if (e.target.closest('#tabadd')) return newNote(true);
  const t = e.target.closest('[data-tab-i]'); if (t) select(tabs[+t.dataset.tabI]);
});
$('#tabbar').addEventListener('auxclick', e => { const t = e.target.closest('[data-tab-i]'); if (t && e.button === 1) { e.preventDefault(); closeTab(+t.dataset.tabI); } });

async function newNotebook(parentId = null) {
  const v = await dialog({ title: parentId ? 'New Sub-Notebook' : 'New Notebook', fields: [{ id: 't', label: 'Name', placeholder: 'e.g. Work' }], ok: 'Create' });
  if (!v?.t.trim()) return;
  const nb = { id: C.uid(), type: 'notebook', title: v.t.trim(), parentId, createdAt: Date.now() }; save(nb); if (parentId) setOpen(parentId, true); go({ kind: 'notebook', id: nb.id });
}
async function newTag() {
  const v = await dialog({ title: 'New Tag', fields: [{ id: 't', label: 'Name', placeholder: 'e.g. ideas' }], ok: 'Create' });
  if (!v?.t.trim()) return; const t = tagByName(v.t); go({ kind: 'tag', id: t.id });
}
function tagByName(name) {
  name = name.trim().replace(/^#/, '').replace(/\s+/g, '-').toLowerCase();
  let t = all('tag').find(t => t.title === name); if (!t) { t = { id: C.uid(), type: 'tag', title: name }; save(t); } return t;
}
function notebookMenu(anchor, id) {
  const nb = items.get(id), st = settings();
  menu(anchor, [
    { label: 'New Note', act: () => { view = { kind: 'notebook', id }; newNote(); } },
    { label: 'New Notebook', act: () => newNotebook(id) },
    { label: 'Rename', act: async () => { const v = await dialog({ title: 'Rename Notebook', fields: [{ id: 't', label: 'Name', value: nb.title }], ok: 'Rename' }); if (v?.t.trim()) { nb.title = v.t.trim(); save(nb); renderAll(); } } },
    '-',
    { label: 'Set as Default', check: st.defaultNb === id, act: () => { st.defaultNb = st.defaultNb === id ? '' : id; save(st); renderSide(); toast(st.defaultNb ? `New notes go to ${nb.title}` : 'No default notebook'); } },
    { label: 'Set as Homepage', check: st.homepage === id, act: () => { st.homepage = st.homepage === id ? '' : id; save(st); renderSide(); toast(st.homepage ? `Alcove opens on ${nb.title}` : 'Alcove opens on Notes'); } },
    { label: hasShortcut(id) ? 'Remove from Shortcuts' : 'Add to Shortcuts', act: () => toggleShortcut('notebook', id) },
    '-',
    { label: 'Select Notebooks…', act: () => startPicking(null, id) },
    ...(notesInside([id]).some(n => !n.locked) ? [{ label: 'Lock Notes…', act: () => lockSeveral(notesInside([id]), true) }] : []),
    ...(notesInside([id]).some(n => n.locked) ? [{ label: 'Remove Locks…', act: () => lockSeveral(notesInside([id]), false) }] : []),
    { label: 'Move To…', act: () => moveNotebookDialog(id) },
    ...(nb.parentId ? [{ label: 'Move to Top Level', act: () => moveNotebook(id, null) }] : []),
    '-',
    { label: 'Delete Notebook', danger: true, act: () => deleteNotebookAsk(id) }
  ]);
}
// Asks before deleting a notebook. With sub-notebooks it asks whether they go too, or move up a level.
// Notes are never deleted for good here: they stay in Notes, or go to the Trash when asked.
async function deleteNotebookAsk(id) {
  const nb = items.get(id); if (nb?.type !== 'notebook') return;
  const subs = all('notebook').filter(b => b.id !== id && within(b.id, id));
  const fields = subs.length ? [{ id: 'subs', label: `Also delete its ${countOf(subs.length, 'sub-notebook')}`, type: 'checkbox' }] : [];
  fields.push({ id: 'tr', label: 'Also move the notes to Trash', type: 'checkbox' });
  const v = await dialog({ title: `Delete “${nb.title}”?`, ok: 'Delete', danger: true, fields,
    text: subs.length ? `It has ${countOf(subs.length, 'sub-notebook')}. Unless you delete them too, they move up a level. Notes stay in Notes unless you also move them to Trash.`
      : 'Notes stay in Notes unless you also move them to Trash.' });
  if (!v || !cipher) return;
  if (v.subs) { const depth = b => { let d = 0; for (let x = b; x?.parentId && d < 64; x = items.get(x.parentId)) d++; return d; }; for (const b of subs.sort((a, b) => depth(b) - depth(a))) removeNotebook(b.id, v.tr); }
  removeNotebook(id, v.tr); renderAll();
  toast(v.subs ? `Deleted ${nb.title} and ${countOf(subs.length, 'sub-notebook')}` : `Deleted ${nb.title}`);
}
// Deletes one notebook. Its sub-notebooks move up a level; its notes stay unless they go to the Trash too.
function removeNotebook(id, trashNotes) {
  const nb = items.get(id), st = settings(); if (nb?.type !== 'notebook') return;
  for (const c of all('notebook').filter(c => c.parentId === id)) { c.parentId = nb.parentId || null; save(c); }
  for (const n of notes().filter(n => n.notebooks.includes(id))) { n.notebooks = n.notebooks.filter(x => x !== id); if (trashNotes && !n.deletedAt) n.deletedAt = Date.now(); save(n); }
  dropShortcut(id);
  for (const k of ['dailyNb', 'journalNb', 'defaultNb', 'homepage', 'templatesNb']) if (st[k] === id) st[k] = '';
  for (const p of Object.keys(PERIODS)) if (st.periodic?.[p]?.nb === id) st.periodic[p].nb = '';
  save(st); removeItem(id); if (view.id === id) view = { kind: 'notes' };
}
// Moves a notebook under another one, or to the top level when parentId is null. Refuses to put a notebook inside itself.
function moveNotebook(id, parentId) {
  const nb = items.get(id); if (!nb || nb.type !== 'notebook') return false;
  parentId = parentId || null;
  if (parentId && within(parentId, id)) { toast('A notebook can’t go inside itself.'); return false; }
  if ((nb.parentId || null) === parentId) return false;
  const was = nb.parentId || null;
  nb.parentId = parentId; save(nb); if (parentId) setOpen(parentId, true);
  renderSide();
  toast(parentId ? `Moved ${nb.title} into ${items.get(parentId).title}` : `Moved ${nb.title} to the top level`, { label: 'Undo', run: () => { nb.parentId = was; save(nb); renderSide(); } });
  return true;
}
const notebookPath = n => { const t = []; for (let x = n, i = 0; x && i < 64; x = items.get(x.parentId), i++) t.unshift(x.title); return t.join(' / '); };
// Every notebook as a choice for a dialog, leaving out the given ones and anything inside them.
const notebookChoices = (without = []) => all('notebook').filter(n => !without.some(id => within(n.id, id))).map(n => ({ value: n.id, label: notebookPath(n) })).sort((a, b) => a.label.localeCompare(b.label));
async function moveNotebookDialog(id) {
  const nb = items.get(id);
  const opts = [{ value: '', label: 'Top Level' }, ...notebookChoices([id])];
  const v = await dialog({ title: `Move “${nb.title}”`, fields: [{ id: 'to', label: 'Move Into', type: 'select', value: nb.parentId || '', options: opts }], ok: 'Move' });
  if (v) moveNotebook(id, v.to || null);
}
// Moves notes into a notebook. With copy, the notes keep their other notebooks too.
function moveNotes(ids, nbId, copy) {
  const target = items.get(nbId); if (!target) return;
  const from = view.kind === 'notebook' ? view.id : null, undo = [];
  for (const id of ids) {
    const n = items.get(id); if (!n || n.type !== 'note' || n.deletedAt) continue;
    undo.push([n, [...n.notebooks]]);
    if (copy) { if (!n.notebooks.includes(nbId)) n.notebooks = [...n.notebooks, nbId]; }
    else n.notebooks = from ? [...new Set(n.notebooks.map(x => x === from ? nbId : x).concat(nbId))] : [nbId];
    touch(n);
  }
  if (!undo.length) return;
  renderAll();
  const what = undo.length === 1 ? (undo[0][0].title || 'Untitled') : `${undo.length} notes`;
  toast(`${copy ? 'Added' : 'Moved'} ${what} to ${target.title}`, { label: 'Undo', run: () => { for (const [n, nbs] of undo) { n.notebooks = nbs; touch(n); } renderAll(); } });
}
function tagNotes(ids, tagId) {
  const t = items.get(tagId); let c = 0;
  for (const id of ids) { const n = items.get(id); if (n?.type === 'note' && !n.deletedAt && !n.tags.includes(tagId)) { n.tags = [...n.tags, tagId]; touch(n); c++; } }
  if (c) { renderAll(); toast(`Tagged #${t.title}`); }
}
function tagMenu(anchor, id) {
  const t = items.get(id);
  menu(anchor, [
    { label: hasShortcut(id) ? 'Remove from Shortcuts' : 'Add to Shortcuts', act: () => toggleShortcut('tag', id) },
    { label: 'Rename', act: async () => { const v = await dialog({ title: 'Rename Tag', fields: [{ id: 't', label: 'Name', value: t.title }], ok: 'Rename' }); if (v?.t.trim()) { t.title = v.t.trim().replace(/^#/, '').replace(/\s+/g, '-').toLowerCase(); save(t); renderAll(); } } },
    { label: 'Delete Tag', danger: true, act: async () => { const v = await dialog({ title: `Delete #${t.title}?`, text: 'The tag is removed from every note. The notes stay.', ok: 'Delete', danger: true }); if (!v) return; for (const n of notes().filter(n => n.tags.includes(id))) { n.tags = n.tags.filter(x => x !== id); save(n); } dropShortcut(id); removeItem(id); if (view.id === id) view = { kind: 'notes' }; renderAll(); } }
  ]);
}

// ---------- selecting several ----------
// Select, in the list or a notebook's menu, turns rows into checkboxes. The bar at the bottom moves, tags or deletes them together.
// These changes keep each note's own dates, so tidying up an import doesn't mark everything as edited today.
let picking = null; // { notes: Set, nbs: Set, last }
const noteDone = new Set(['reminders', 'leaflets']);
function startPicking(noteId, nbId) {
  if (noteDone.has(view.kind) && !nbId) return;
  showList();
  picking = { notes: new Set(noteId ? [noteId] : []), nbs: new Set(nbId ? [nbId] : []), last: noteId || null };
  if (PHONE) $('#app').classList.remove('editing');
  document.documentElement.classList.add('picking'); renderList(); renderSide();
}
function stopPicking(draw = true) {
  if (!picking) return;
  picking = null; document.documentElement.classList.remove('picking'); $('#pickbar')?.remove();
  if (draw && cipher) { renderList(); renderSide(); }
}
function pickNote(id, range) {
  const p = picking, ids = filtered().map(n => n.id), order = listRows.seq.filter(([n]) => n).map(([n]) => n.id);
  const a = order.indexOf(p.last), b = order.indexOf(id);
  if (range && a >= 0 && b >= 0) for (const x of order.slice(Math.min(a, b), Math.max(a, b) + 1)) p.notes.add(x);
  else if (p.notes.has(id)) p.notes.delete(id); else if (ids.includes(id)) p.notes.add(id);
  p.last = id; markPicks();
}
// Lights the chosen rows without drawing the list again, so it doesn't jump.
function markPicks() {
  if (!picking) return;
  document.querySelectorAll('#listbody .row[data-id]').forEach(r => { const on = picking.notes.has(r.dataset.id); r.classList.toggle('picked', on); r.setAttribute('aria-pressed', on); });
  document.querySelectorAll('#sidescroll .nav[data-kind=notebook]:not([data-sc])').forEach(r => { const on = picking.nbs.has(r.dataset.id); r.classList.toggle('picked', on); r.setAttribute('aria-pressed', on); });
  renderPickBar();
}
const countOf = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const pickLabel = p => [p.notes.size && countOf(p.notes.size, 'note'), p.nbs.size && countOf(p.nbs.size, 'notebook')].filter(Boolean).join(', ');
// The notes in these notebooks and everything nested inside them.
function notesInside(nbIds) {
  const inside = new Set(all('notebook').filter(b => nbIds.some(id => within(b.id, id))).map(b => b.id));
  return alive().filter(n => n.notebooks.some(id => inside.has(id)));
}
function renderPickBar() {
  if (!picking) return;
  // Only what is on screen stays chosen: a search or another notebook can't leave hidden notes in the selection.
  const shown = new Set(noteDone.has(view.kind) ? [] : filtered().map(n => n.id));
  for (const id of picking.notes) if (!shown.has(id)) picking.notes.delete(id);
  for (const id of picking.nbs) if (!items.has(id)) picking.nbs.delete(id);
  let bar = $('#pickbar');
  if (!bar) { bar = document.createElement('div'); bar.id = 'pickbar'; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Selected notes'); document.body.append(bar); }
  const trash = view.kind === 'trash', some = picking.notes.size + picking.nbs.size > 0, off = some ? '' : ' disabled';
  const every = shown.size > 0 && picking.notes.size === shown.size;
  const chosen = [...[...picking.notes].map(id => items.get(id)), ...(picking.nbs.size ? notesInside([...picking.nbs]) : [])], allLocked = chosen.length > 0 && chosen.every(n => n?.locked);
  const b = (act, icon, label, cls = '', dis = off) => `<button type="button" data-pick="${act}" class="${cls}"${dis}>${ic(icon, 'currentColor', 17)}<span>${label}</span></button>`;
  bar.innerHTML = `<div class="pickhead"><b aria-live="polite">${some ? pickLabel(picking) + ' selected' : 'Choose notes or notebooks'}</b><button type="button" data-pick="all"${shown.size ? '' : ' disabled'}>${every ? 'Select None' : `Select All ${shown.size || ''}`}</button><button type="button" data-pick="done">Done</button></div><div class="pickacts">`
    + (trash ? b('restore', 'undo', 'Restore') + b('forever', 'trash', 'Delete Forever', 'danger')
      : b('move', 'folder', 'Move') + b('tag', 'hash', 'Tag') + (allLocked ? b('unlock', 'unlock', 'Unlock') : b('lock', 'lock', 'Lock')) + b('trash', 'trash', 'Delete', 'danger')) + '</div>';
}
document.addEventListener('click', e => {
  const b = e.target.closest?.('#pickbar [data-pick]'); if (!b || !picking || b.disabled) return;
  const act = b.dataset.pick;
  if (act === 'done') return stopPicking();
  if (act === 'all') { const ids = filtered().map(n => n.id), every = ids.length === picking.notes.size; picking.notes = new Set(every ? [] : ids); return markPicks(); }
  void bulk(act);
});
async function bulk(act) {
  await commitBody();
  if (!picking) return;
  const label = pickLabel(picking), nbs = [...picking.nbs].filter(id => items.has(id));
  const ns = [...picking.notes].map(id => items.get(id)).filter(n => n?.type === 'note');
  // The open note is drawn again, since its notebooks, tags or place may have changed.
  const finish = () => { stopPicking(false); if (sel && !filtered().some(n => n.id === sel)) { sel = null; openLocked = null; } renderAll(); };
  const undoNotes = (list, keys) => { const was = list.map(n => [n.id, Object.fromEntries(keys.map(k => [k, Array.isArray(n[k]) ? [...n[k]] : n[k]]))]); return () => { for (const [id, o] of was) { const n = items.get(id); if (n) { Object.assign(n, o); save(n); } } }; };
  if (act === 'lock' || act === 'unlock') {
    const list = [...new Set([...ns, ...notesInside(nbs)])], locked = list.filter(n => n.locked).length;
    const go = lock => { stopPicking(); lockSeveral(list, lock); };
    if (!locked || locked === list.length) return go(act === 'lock');
    return menu($('#pickbar [data-pick=lock]'), [{ label: `Lock ${countOf(list.length - locked, 'Note')}…`, act: () => go(true) }, { label: `Remove Lock From ${countOf(locked, 'Note')}…`, act: () => go(false) }]);
  }
  if (act === 'move') {
    // Notes need a notebook to go into; notebooks on their own can also move to the top level.
    const opts = [...(ns.length ? [] : [{ value: '', label: 'Top Level' }]), ...notebookChoices(nbs)];
    if (!opts.length) return toast('Make a notebook to move them into first.');
    const v = await dialog({ title: `Move ${label}`, fields: [{ id: 'to', label: 'Move Into', type: 'select', value: opts[0].value, options: opts }], ok: 'Move' });
    if (!v || !cipher) return;
    const back = undoNotes(ns, ['notebooks']), from = view.kind === 'notebook' ? view.id : null;
    // A notebook inside another chosen one moves along with it.
    const tops = nbs.filter(id => items.has(id) && !nbs.some(o => o !== id && within(id, o))), parents = tops.map(id => [id, items.get(id).parentId || null]);
    for (const n of ns) { n.notebooks = from ? [...new Set(n.notebooks.filter(x => x !== from).concat(v.to))] : [v.to]; save(n); }
    for (const id of tops) { const nb = items.get(id); nb.parentId = v.to || null; save(nb); }
    if (v.to && tops.length) setOpen(v.to, true);
    finish();
    return toast(`Moved ${label} to ${v.to ? items.get(v.to).title : 'the top level'}`, { label: 'Undo', run: () => { back(); for (const [id, p] of parents) { const nb = items.get(id); if (nb) { nb.parentId = p; save(nb); } } renderAll(); } });
  }
  if (act === 'tag') {
    const all_ = [...new Set([...ns, ...notesInside(nbs)])];
    if (!all_.length) return toast('Those notebooks have no notes to tag.');
    const v = await dialog({ title: `Tag ${countOf(all_.length, 'note')}`, text: nbs.length ? 'Every note inside the chosen notebooks gets the tag.' : 'Separate several tags with commas.', fields: [{ id: 'tags', label: 'Tags', placeholder: 'reading, work' }], ok: 'Add Tags' });
    const names = v ? v.tags.split(',').map(t => t.trim().replace(/^#/, '')).filter(Boolean) : [];
    if (!names.length || !cipher) return;
    const back = undoNotes(all_, ['tags']), ids = names.map(t => tagByName(t).id);
    for (const n of all_) { n.tags = [...new Set([...n.tags, ...ids])]; save(n); }
    finish();
    return toast(`Tagged ${countOf(all_.length, 'note')}`, { label: 'Undo', run: () => { back(); renderAll(); } });
  }
  if (act === 'trash') {
    if (nbs.length) {
      const inside = notes().filter(n => !n.deletedAt && n.notebooks.some(id => nbs.includes(id))).length;
      const v = await dialog({ title: `Delete ${label}?`, text: `${ns.length ? `${countOf(ns.length, 'chosen note')} go${ns.length === 1 ? 'es' : ''} to the Trash. ` : ''}Deleting a notebook can't be undone. Sub-notebooks you didn't choose move up a level. Notes stay in Notes unless you also move them to Trash.`,
        fields: inside ? [{ id: 'tr', label: `Also move the ${countOf(inside, 'note')} in ${nbs.length === 1 ? 'it' : 'them'} to Trash`, type: 'checkbox' }] : [], ok: 'Delete', danger: true });
      if (!v || !cipher) return;
      for (const n of ns) { n.deletedAt = Date.now(); save(n); }
      for (const id of nbs) removeNotebook(id, v.tr);
      finish(); return toast(`Deleted ${label}`);
    }
    const back = undoNotes(ns, ['deletedAt']);
    for (const n of ns) { n.deletedAt = Date.now(); save(n); }
    finish();
    return toast(`Moved ${label} to Trash`, { label: 'Undo', run: () => { back(); renderAll(); } });
  }
  if (act === 'restore') { for (const n of ns) { n.deletedAt = null; save(n); } finish(); return toast(`Restored ${countOf(ns.length, 'note')}`); }
  if (act === 'forever') {
    if (!ns.length || !await dialog({ title: `Delete ${countOf(ns.length, 'note')} forever?`, text: "This can't be undone.", ok: 'Delete Forever', danger: true }) || !cipher) return;
    for (const n of ns) purge(n.id);
    finish(); toast(`Deleted ${countOf(ns.length, 'note')}`);
  }
}

// ---------- list ----------
// Search keeps a lowercase copy of each note's words, made again only when the title or text changes.
const hayCache = new WeakMap();
function haystack(n) {
  const t = n.title || '', x = n.locked ? '' : n.text || '', c = hayCache.get(n);
  if (c && c.t === t && c.x === x) return c.h;
  const h = (t + ' ' + x).toLowerCase(); hayCache.set(n, { t, x, h }); return h;
}
function filtered() {
  let l = notes();
  switch (view.kind) {
    case 'trash': l = l.filter(n => n.deletedAt); break;
    case 'favorites': l = l.filter(n => !n.deletedAt && n.favorite); break;
    case 'daily': l = l.filter(n => !n.deletedAt && n.daily); break;
    case 'notebook': l = l.filter(n => !n.deletedAt && n.notebooks.includes(view.id)); break;
    case 'tag': l = l.filter(n => !n.deletedAt && n.tags.includes(view.id)); break;
    case 'color': l = l.filter(n => !n.deletedAt && n.color === view.id); break;
    default: l = l.filter(n => !n.deletedAt && (!isTpl(n) || q));
  }
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length) l = l.filter(n => { const hay = haystack(n); return terms.every(t => hay.includes(t)); });
  const s = settings()?.sort || 'edited';
  const key = s === 'title' ? null : s === 'created' ? 'createdAt' : 'updatedAt';
  l.sort((a, b) => view.kind === 'daily' ? b.daily.localeCompare(a.daily) : key ? b[key] - a[key] : byTitle(a, b));
  if (settings()?.sortRev && view.kind !== 'daily') l.reverse();
  return l;
}
function hl(text) {
  const t = esc(text); const terms = q.split(/\s+/).filter(Boolean).map(x => esc(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return terms.length ? t.replace(new RegExp('(' + terms.join('|') + ')', 'gi'), '<mark>$1</mark>') : t;
}
function snippet(n) {
  if (n.locked) return 'Locked';
  const t = (n.text || '').replace(/\s+/g, ' ').trim();
  if (!q) return t.slice(0, 160);
  const i = t.toLowerCase().indexOf(q.toLowerCase().split(/\s+/)[0]);
  return (i > 40 ? '…' + t.slice(i - 30) : t).slice(0, 160);
}
const listMode = () => settings()?.listMode || 'cards';
// The notes list draws ROWS_STEP rows at a time (see renderList and moreRows).
const ROWS_STEP = 80;
const listRows = { key: '', shown: 0, seq: [] };
const seqHTML = ([n, name]) => n ? rowHTML(n) : `<div class="grp">${name === 'Pinned' ? ic('pin', 'currentColor', 12) : ''}${name}</div>`;
let remindIds = new Set();
function rowHTML(n) {
  const nbs = n.notebooks.map(id => items.get(id)?.title).filter(Boolean);
  const tags = n.tags.map(id => items.get(id)?.title).filter(Boolean);
  const meta = [];
  if (view.kind === 'trash') { const td = settings().trashDays, left = Math.max(0, Math.ceil((n.deletedAt + td * 864e5 - Date.now()) / 864e5)); meta.push(`<span>Deleted ${esc(rel(n.deletedAt))}${td > 0 ? ` · ${left} day${left === 1 ? '' : 's'} left` : ''}</span>`); }
  else meta.push(`<span>${esc(rel(n.updatedAt))}</span>`);
  if (view.kind !== 'notebook') nbs.slice(0, 1).forEach(b => meta.push(`<span class="chip">${ic('folder', 'currentColor', 11)}<span class="cn">${esc(b)}</span></span>`));
  tags.slice(0, 3).forEach(t => meta.push(`<span class="chip"><span class="cn">#${esc(t)}</span></span>`));
  const marks = (n.favorite ? ic('star', 'var(--yellow)', 12, true) : '') + (n.locked ? ic('lock', 'var(--ink3)', 12) : '') + (remindIds.has(n.id) ? ic('bell', 'var(--ink3)', 13) : '');
  const dg = view.kind === 'trash' || PHONE || picking ? '' : ' draggable="true"';
  const pk = picking?.notes.has(n.id) ? ' picked' : '', ap = picking ? ` aria-pressed="${!!pk}"` : '';
  const more = `<span class="rmore" data-rmore role="button" aria-label="Options for ${esc(n.title || 'Untitled')}">${ic('more', 'currentColor', 14)}</span>`;
  if (listMode() === 'list') return `<button class="row compact${n.id === sel ? ' on' : ''}${pk}" data-id="${esc(n.id)}"${ap}${dg}>${more}<div class="t">${n.color ? `<span class="dot" style="background:${colorHex(n.color)}"></span>` : ''}<span>${hl(n.title || 'Untitled')}</span>${marks}<time>${esc(rel(view.kind === 'trash' ? n.deletedAt : n.updatedAt))}</time></div></button>`;
  return `<button class="row${n.id === sel ? ' on' : ''}${pk}" data-id="${esc(n.id)}"${ap}${dg}>${more}<div class="t">${n.color ? `<span class="dot" style="background:${colorHex(n.color)}"></span>` : ''}<span>${hl(n.title || 'Untitled')}</span>${marks}</div><div class="p">${hl(snippet(n))}</div><div class="m">${meta.join('')}</div></button>`;
}
function renderList() {
  listEdits.clear();
  $('#listtitle').textContent = viewTitle();
  const searchLabel = view.kind === 'notes' ? 'Search all notes' : 'Search in ' + viewTitle();
  $('#q').setAttribute('aria-label', searchLabel);
  $('#q').placeholder = view.kind === 'notebook' ? 'Search notebook' : searchLabel.length > 22 ? 'Search' : searchLabel;
  if (PHONE) queueMicrotask(phoneList);
  const tools = $('#tools');
  if (picking) queueMicrotask(markPicks);
  if (view.kind === 'reminders') return renderReminders();
  $('#q').closest('.search').classList.remove('hidden');
  const l = filtered();
  $('#listsub').textContent = q ? `${l.length} result${l.length === 1 ? '' : 's'}` : `${l.length} note${l.length === 1 ? '' : 's'}`;
  const sortName = { edited: 'Date Edited', created: 'Date Created', title: 'Title' }[settings()?.sort || 'edited'] + (settings()?.sortRev ? ((settings()?.sort === 'title') ? ', Z to A' : ', Oldest First') : '');
  const modeButton = `<button class="ib" id="modeb" title="${listMode() === 'list' ? 'Show as Cards' : 'Show as List'}" aria-label="${listMode() === 'list' ? 'Show notes as cards' : 'Show notes as a list'}">${ic(listMode() === 'list' ? 'cards' : 'listv', 'currentColor', 15)}</button>`;
  const daily = view.kind === 'daily';
  const options = daily ? '' : PHONE
    ? `<button class="ib" id="sortb" title="Sort: ${sortName}" aria-label="Sort, now by ${sortName.toLowerCase()}">${ic('sort', 'currentColor', 15)}</button>`
    : `<button class="ib" id="viewOptions" title="Sort and Templates" aria-label="Sort and templates" aria-haspopup="menu">${ic('sliders', 'currentColor', 17)}</button>`;
  tools.innerHTML = view.kind === 'trash'
    ? modeButton + (l.length ? `<button class="pill red" id="empty">Empty</button>` : '')
    : options + modeButton
      + (PHONE && !daily ? `<button class="ib" id="tplnew" title="New Note from Template" aria-label="New note from a template">${ic('tpl', 'currentColor', 15)}</button>` : '')
      + (daily && !PHONE ? '' : `<button class="ib" id="newnote" title="${daily ? "Today's Note" : 'New Note'}" aria-label="${daily ? "Open today's note" : 'New note'}">${ic(daily ? 'today' : 'newnote', 'currentColor', 16)}</button>`);
  $('#newnote')?.addEventListener('click', () => newNote());
  $('#tplnew')?.addEventListener('click', e => templateMenu(e.currentTarget, newFromTemplate));
  $('#modeb')?.addEventListener('click', () => { settings().listMode = listMode() === 'list' ? 'cards' : 'list'; save(settings()); renderList(); });
  if (l.length) {
    $('#tools').insertAdjacentHTML('afterbegin', `<button class="ib${picking ? ' on' : ''}" id="pickb" title="Select Notes" aria-label="Select notes" aria-pressed="${!!picking}">${ic('checks', 'currentColor', 16)}</button>`);
    $('#pickb').onclick = () => picking ? stopPicking() : startPicking();
  }
  const sortOptions = () => {
    const s = settings(), byT = (s.sort || 'edited') === 'title';
    return [...['edited', 'created', 'title'].map(k => ({ label: { edited: 'Date Edited', created: 'Date Created', title: 'Title' }[k], check: (s.sort || 'edited') === k, act: () => { s.sort = k; save(s); renderList(); } })), '-',
      ...[[false, byT ? 'A to Z' : 'Newest First'], [true, byT ? 'Z to A' : 'Oldest First']].map(([rev, label]) => ({ label, check: !!s.sortRev === rev, act: () => { s.sortRev = rev; save(s); renderList(); } }))];
  };
  $('#sortb')?.addEventListener('click', e => menu(e.currentTarget, sortOptions()));
  $('#viewOptions')?.addEventListener('click', e => {
    const anchor = e.currentTarget;
    menu(anchor, [...sortOptions(), '-',
      { label: 'New Note from Template…', act: () => templateMenu(anchor, newFromTemplate) }
    ]);
  });
  $('#empty')?.addEventListener('click', emptyTrash);
  if (!l.length) {
    if (q || ['notes','notebook','favorites','color','tag'].includes(view.kind)) {
      const scoped = q && view.kind !== 'notes';
      const heading = !q ? 'Start something here' : scoped ? 'No matches in ' + viewTitle() : 'No matching notes';
      const hint = !q ? 'Write a note or start with a template.' : scoped
        ? 'Look for “' + q + '” in all notes.' : 'Try a different word or check the spelling.';
      $('#listbody').innerHTML = `<div class="listPrompt">
        <span class="promptIcon">${ic(q ? 'search' : 'book', 'currentColor', 25)}</span>
        <strong>${esc(heading)}</strong><p>${esc(hint)}</p>
        ${!q ? `<button class="btn primary" id="createFirst">${ic('plus')}New Note</button>
          <button class="promptLink" id="chooseFirst">Choose a Template</button>` :
          `${scoped ? '<button class="btn primary" id="searchAll">Search all notes</button>' : ''}
          <button class="${scoped ? 'promptLink' : 'btn primary'}" id="clearResults">Clear search</button>`}
      </div>`;
      $('#createFirst')?.addEventListener('click', () => newNote());
      $('#chooseFirst')?.addEventListener('click', e => templateMenu(e.currentTarget, newFromTemplate));
      $('#searchAll')?.addEventListener('click', () => go({ kind: 'notes' }, q));
      $('#clearResults')?.addEventListener('click', () => { q = ''; $('#q').value = ''; renderList(); $('#q').focus(); });
      return;
    }
    $('#listbody').innerHTML = `<div class="empty">${ic(view.kind === 'trash' ? 'trash' : view.kind === 'daily' ? 'cal' : 'notes', 'currentColor', 36)}<div>${view.kind === 'trash' ? 'Trash is empty.' : view.kind === 'daily' ? 'No daily notes yet. Pick a day in the calendar.' : 'No notes here yet.'}</div></div>`;
    return;
  }
  const groups = [];
  const pinned = view.kind === 'trash' ? [] : l.filter(n => n.pinned);
  if (pinned.length) groups.push(['Pinned', pinned]);
  const rest = l.filter(n => !pinned.includes(n));
  if (view.kind === 'daily') {
    for (const n of rest) { const g = keyDate(n.daily).toLocaleDateString([], { month: 'long', year: 'numeric' }); const last = groups[groups.length - 1]; if (last?.[0] === g) last[1].push(n); else groups.push([g, [n]]); }
  } else if ((settings().sort || 'edited') === 'title') groups.push([pinned.length ? 'Notes' : '', rest]);
  else {
    const now = new Date(); const sd = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const k = settings().sort === 'created' ? 'createdAt' : view.kind === 'trash' ? 'deletedAt' : 'updatedAt';
    const b = [['Today', n => n[k] >= sd], ['Yesterday', n => n[k] >= sd - 864e5], ['Previous 7 Days', n => n[k] >= sd - 7 * 864e5], ['Previous 30 Days', n => n[k] >= sd - 30 * 864e5], ['Older', () => true]];
    const used = new Set();
    const dated = [];
    for (const [name, f] of b) { const g = rest.filter(n => !used.has(n) && f(n)); g.forEach(n => used.add(n)); if (g.length) dated.push([name, g]); }
    groups.push(...(settings().sortRev ? dated.reverse() : dated));
  }
  // Only the first notes are drawn now; more are added as you scroll near the end (see moreRows). Drawing the list
  // again for the same view keeps as many rows as were showing, so the list doesn't jump back while you work.
  remindIds = new Set(all('reminder').filter(r => !r.done && r.noteId).map(r => r.noteId));
  const seq = [];
  for (const [name, g] of groups) { if (name) seq.push([null, name]); for (const n of g) seq.push([n]); }
  const key = listKey();
  if (key !== listRows.key) { listRows.key = key; listRows.shown = 0; $('#listbody').scrollTop = 0; }
  let want = Math.max(ROWS_STEP, listRows.shown);
  const at = sel ? seq.findIndex(([n]) => n?.id === sel) : -1;
  if (at >= want) want = at + ROWS_STEP; // keep the open note's row in the list
  listRows.seq = seq; listRows.shown = Math.min(want, seq.length);
  $('#listbody').innerHTML = seq.slice(0, listRows.shown).map(seqHTML).join('') + (listRows.shown < seq.length ? '<div class="more-rows"></div>' : '');
}
const listKey = () => [view.kind, view.id, q, settings().sort, settings().sortRev, listMode()].join('|');
// Redraws only the rows of notes that were edited, moving each to the top of Today when the list is newest first.
// Returns false when that can't keep the list right (a note joined or left it, its order changed some other way),
// and the whole list is drawn again instead. Short lists are always drawn again: that's quick.
function patchList(ids) {
  if (listRows.shown <= ROWS_STEP * 2 || view.kind === 'reminders' || listRows.key !== listKey()) return false;
  const lb = $('#listbody'), seq = listRows.seq, s = settings();
  const newest = (s.sort || 'edited') === 'edited' && !s.sortRev && view.kind !== 'trash' && view.kind !== 'daily';
  remindIds = new Set(all('reminder').filter(r => !r.done && r.noteId).map(r => r.noteId));
  for (const id of ids) {
    const n = items.get(id), i = seq.findIndex(([x]) => x?.id === id);
    const row = [...lb.querySelectorAll('.row')].find(r => r.dataset.id === id);
    if (!n || i < 0 || i >= listRows.shown || !row) return false;
    const box = document.createElement('div'); box.innerHTML = rowHTML(n); const fresh = box.firstElementChild;
    if (!newest || n.pinned) { row.replaceWith(fresh); seq[i] = [n]; continue; }
    const head = [...lb.querySelectorAll('.grp')].find(g => g.textContent === 'Today');
    if (!head) return false;
    seq.splice(i, 1); row.remove();
    // A group left with no rows loses its heading.
    if (seq[i - 1] && !seq[i - 1][0] && (!seq[i] || !seq[i][0]) && seq[i - 1][1] !== 'Today') {
      const g = [...lb.querySelectorAll('.grp')].find(x => x.textContent === seq[i - 1][1]);
      seq.splice(i - 1, 1); g?.remove(); listRows.shown--;
    }
    seq.splice(seq.findIndex(([x, name]) => !x && name === 'Today') + 1, 0, [n]); head.after(fresh);
  }
  const l = filtered(), pin = view.kind === 'trash' ? [] : l.filter(n => n.pinned);
  const want = [...pin, ...l.filter(n => !pin.includes(n))].map(n => n.id), have = seq.filter(([x]) => x).map(([x]) => x.id);
  return want.length === have.length && want.every((id, k) => id === have[k]);
}
function moreRows() {
  const lb = $('#listbody'), more = lb.querySelector('.more-rows'); if (!more) return;
  if (lb.scrollTop + lb.clientHeight < lb.scrollHeight - 1200) return;
  const from = listRows.shown; listRows.shown = Math.min(from + ROWS_STEP, listRows.seq.length);
  more.insertAdjacentHTML('beforebegin', listRows.seq.slice(from, listRows.shown).map(seqHTML).join(''));
  if (listRows.shown >= listRows.seq.length) more.remove();
}
$('#listbody').addEventListener('scroll', moreRows, { passive: true });
$('#listbody').addEventListener('click', e => {
  const rmo = e.target.closest('[data-rmore]');
  if (rmo && !picking) { e.stopPropagation(); const rr = rmo.closest('.row'), b = rr.getBoundingClientRect(); rr.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: b.right - 20, clientY: b.top + 20 })); return; }
  const r = e.target.closest('.row');
  if (r?.dataset.id && noteDone.has(view.kind) === false) {
    if (picking) return pickNote(r.dataset.id, e.shiftKey);
    if (e.shiftKey && !PHONE) { const from = sel; startPicking(from && from !== r.dataset.id ? from : null); return pickNote(r.dataset.id, !!from); }
  }
  if (r) return (e.metaKey || e.ctrlKey) ? openInNewTab(r.dataset.id) : select(r.dataset.id);
  const rm = e.target.closest('.rem'); if (!rm) return;
  const r2 = items.get(rm.dataset.id);
  if (!r2) return;
  if (e.target.closest('.cb')) {
    r2.done = !r2.done; save(r2); renderList(); renderSide();
    if (sel && sel === r2.noteId) renderMeta();
    return;
  }
  const note = linkedNote(r2);
  if (note && !e.target.closest('[data-reminder]')) return select(note.id);
  editReminder(r2);
});
$('#listbody').addEventListener('auxclick', e => { const r = e.target.closest('.row'); if (r && e.button === 1) { e.preventDefault(); openInNewTab(r.dataset.id); } });
$('#listbody').addEventListener('contextmenu', e => { const r = e.target.closest('.row'); if (!r) return; e.preventDefault(); if (picking) return; const prev = sel; select(r.dataset.id).then(() => { if (PHONE) $('#app').classList.remove('editing'); noteMenu(r, prev); }); });
$('#q').addEventListener('input', e => { q = e.target.value.trim(); renderList(); });

function linkedNote(r) {
  const n = items.get(r.noteId);
  return n?.type === 'note' && !n.deletedAt ? n : null;
}
function reminderTime(r, chip = false) {
  const due = !r.done && r.at < Date.now();
  const label = whenLabel(r.at);
  return `<button class="remTime${chip ? ' chip' : ''}${due ? ' due' : ''}" data-reminder="${esc(r.id)}"
    title="Edit reminder" aria-label="Edit reminder: ${esc(r.title || 'Untitled')}, ${esc(label)}">
    ${chip ? ic('bell', 'currentColor', 12) : ''}<span>${esc(label)}</span></button>`;
}
// Keep open notes current without replacing the tag input or moving the caret.
function refreshReminderTimes(now) {
  for (const button of document.querySelectorAll('#meta [data-reminder], #listbody [data-reminder]')) {
    const r = items.get(button.dataset.reminder);
    if (!r) continue;
    button.classList.toggle('due', !r.done && r.at < now);
    const label = whenLabel(r.at);
    if (button.lastElementChild.textContent !== label) button.outerHTML = reminderTime(r, button.classList.contains('chip'));
  }
}
function renderReminders() {
  $('#q').closest('.search').classList.add('hidden');
  const rs = all('reminder').sort((a, b) => a.at - b.at);
  const open = rs.filter(r => !r.done), done = rs.filter(r => r.done);
  $('#listsub').textContent = `${open.length} open`;
  $('#tools').innerHTML = `<button class="ib" id="newrem" title="New Reminder" aria-label="New reminder">${ic('plus', 'currentColor', 16)}</button>`;
  $('#newrem').onclick = () => editReminder(null);
  const row = r => {
    const note = linkedNote(r);
    return `<div class="rem" data-id="${esc(r.id)}">
      <button class="cb${r.done ? ' done' : ''}" role="checkbox" aria-checked="${!!r.done}" aria-label="Done">${r.done ? ic('check', '#fff', 12) : ''}</button>
      <span class="remInfo">
        <button class="remTitle" title="${note ? 'Open note' : 'Edit reminder'}">${esc(r.title || 'Untitled')}${note ? `<span>${ic('notes', 'currentColor', 12)} ${esc(note.title || 'Untitled note')}</span>` : ''}</button>
        <span class="when">${reminderTime(r)}${r.repeat !== 'none' ? ' · repeats ' + esc(r.repeat) : ''}</span>
      </span></div>`;
  };
  $('#listbody').innerHTML = (open.length ? open.map(row).join('') : `<div class="empty">${ic('bell', 'currentColor', 36)}<div>No upcoming reminders.</div></div>`) + (done.length ? `<div class="grp">Done</div>` + done.map(row).join('') : '');
}
function removeReminder(r) {
  const session = cipher;
  if (!session || !items.has(r.id)) return;
  removeItem(r.id);
  renderAll();
  toast('Reminder removed', { label: 'Undo', run: () => {
    if (cipher !== session || items.has(r.id)) return;
    save(r);
    renderAll();
  } });
}
async function editReminder(r, noteId) {
  const isNew = !r;
  const at = r?.at || (Date.now() + 3600e3 - (Date.now() % 900e3));
  const fields = [{ id: 'title', label: 'Remind Me To', value: r?.title || (noteId ? items.get(noteId)?.title : '') || '' }, { id: 'at', label: 'When', type: 'datetime-local', value: toLocalInput(at) }, { id: 'repeat', label: 'Repeat', type: 'select', value: r?.repeat || 'none', options: [{ value: 'none', label: 'Never' }, { value: 'daily', label: 'Every Day' }, { value: 'weekly', label: 'Every Week' }, { value: 'monthly', label: 'Every Month' }] }];
  fields.validate = v => !v.at ? 'Pick a date and time.' : null;
  const v = await dialog({
    title: isNew ? 'New Reminder' : 'Edit Reminder',
    text: 'Reminders show here while Alcove is open and unlocked.', fields, ok: 'Save', cancel: 'Cancel',
    onOpen(form) {
      if (isNew) return;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'removeReminder';
      remove.innerHTML = ic('trash') + 'Remove Reminder';
      remove.onclick = () => { form.close(); removeReminder(r); };
      form.querySelector('.acts').prepend(remove);
    }
  });
  if (!v) return;
  r = r || { id: C.uid(), type: 'reminder', done: false, noteId: noteId || null, createdAt: Date.now() };
  const newTime = new Date(v.at).getTime();
  if (!isNew && v.at !== toLocalInput(r.at) && newTime > Date.now()) r.done = false;
  Object.assign(r, { title: v.title.trim(), at: newTime, repeat: v.repeat });
  r.dom = new Date(r.at).getDate(); // Preserve the requested day across shorter months.
  save(r); renderAll(); toast(isNew ? 'Reminder set for ' + whenLabel(r.at) : 'Reminder updated');
}

// ---------- notes ----------
async function newNote(newTab, explicitTemplate = false) {
  if (view.kind === 'daily') return openDaily(dayKey(new Date()));
  await commitBody(); dropBlankDaily();
  const now = Date.now();
  const n = { id: C.uid(), type: 'note', title: '', html: '', text: '', notebooks: [], tags: [], color: null, favorite: false, pinned: false, locked: false, createdAt: now, updatedAt: now, deletedAt: null };
  if (view.kind === 'notebook') n.notebooks.push(view.id);
  else if (defaultNb()) n.notebooks.push(defaultNb());
  const target = n.notebooks[0];
  if (target && target !== templatesNb()) {
    // Shared destinations don't identify a period. Only dated actions know which one to use.
    const matches = Object.keys(PERIODS).filter(p => pcfg(p).on && pcfg(p).nb === target);
    if (dailyNb() === target) matches.push('day');
    if (matches.length === 1) {
      const p = matches[0], date = new Date(now);
      const daily = p === 'day';
      const key = daily ? dayKey(date) : periodKey(p, date);
      const base = daily ? dailyTitle(key) : periodTitle(p, key);
      const current = daily ? dailyMap().get(key) : findPeriodic(p, key);
      // Only one page owns a calendar slot. Extra notes get their own editable title.
      if (!current) Object.assign(n, daily ? { daily:key } : { period:p, pkey:key });
      const used = new Set(alive().filter(x => x.notebooks.includes(target)).map(x => x.title));
      n.title = base;
      for (let i = 2; used.has(n.title); i++) n.title = base + ' (' + i + ')';
      const id = daily ? ds('dailyTemplate') : pcfg(p).template;
      if (!explicitTemplate) Object.assign(n, templateContent(id, { title:n.title, date:daily ? date : periodDate(p, key) }));
    }
  }
  if (view.kind === 'tag') n.tags.push(view.id);
  else if (view.kind === 'color') n.color = view.id;
  else if (view.kind === 'favorites') n.favorite = true;
  else if (!['notes', 'notebook'].includes(view.kind)) view = { kind: 'notes' };
  save(n); q = ''; $('#q').value = '';
  if (newTab) { syncTabs(); tabs.push(n.id); act = tabs.length - 1; }
  sel = n.id; renderAll();
  $('#app').classList.add('editing'); $('#title').focus();
}
async function select(id) {
  historyOrigin = null;
  if (sel === id) { $('#app').classList.add('editing'); return; }
  await commitBody(); const had = items.size; dropBlankDaily(id); sel = id; openLocked = null;
  const row = [...document.querySelectorAll('#listbody .row')].find(r => r.dataset.id === id);
  if (row && items.size === had && view.kind !== 'reminders' && view.kind !== 'leaflets') {
    document.querySelectorAll('#listbody .row.on').forEach(r => r.classList.remove('on')); row.classList.add('on');
    if (PHONE) queueMicrotask(phoneList);
  } else renderList();
  markSide(); renderEditor(); $('#app').classList.add('editing');
}
// Opening a note changes only which sidebar rows are lit and the calendar's marks, so redraw just those.
function markNavigation() {
  const rows = [...document.querySelectorAll('#sidescroll .nav')];
  const shortcut = view.shortcut === sel && rows.find(b => b.dataset.kind === 'file' && b.dataset.id === sel);
  const today = todayOn() && rows.find(b => b.dataset.kind === 'daily' && !('sc' in b.dataset));
  const active = shortcut || today || rows.find(b => {
    const { kind, id } = b.dataset;
    return kind === view.kind && (id ? id === view.id || id === 'view:' + kind : kind !== 'daily');
  });
  for (const b of rows) b.classList.toggle('on', b === active);
}
function markSide() {
  markNavigation();
  if ($('#app').classList.contains('calopen')) renderCal();
}
function purge(id) { removeItem(id); for (const r of all('reminder').filter(r => r.noteId === id)) { r.noteId = null; save(r); } for (const v of all('version').filter(v => v.noteId === id)) removeItem(v.id); scheduleGC(); }
async function trashNote(n) {
  if (n.id === sel) await commitBody(); // Keep the last few letters typed before the note goes to the Trash.
  n.deletedAt = Date.now(); save(n);
  const next = filtered().find(x => x.id !== n.id); sel = next?.id || null; openLocked = null; renderAll();
  toast('Moved to Trash', { label: 'Undo', run: () => { n.deletedAt = null; save(n); sel = n.id; renderAll(); } });
}

// ---------- editor ----------
// Keep handles and draft order outside the editable DOM and encrypted note.
function blockGroups(root) {
  const groups = [];
  let inline = null, folded = 0;
  for (const node of root.childNodes) {
    const tag = node.nodeName;
    const level = /^H[123]$/.test(tag) ? Number(tag[1]) : 0;
    if (folded && level && level <= folded) folded = 0;
    if (folded) { groups.at(-1).nodes.push(node); continue; }
    if (!inline && groups.length && node.nodeType === 3 && !node.textContent.trim()) {
      groups.at(-1).nodes.push(node); continue;
    }
    if (root === body && !node.matches?.(toggleBlocks)) {
      if (!inline) { inline = { inline: true, nodes: [] }; groups.push(inline); }
      inline.nodes.push(node);
      if (tag === 'BR') inline = null;
      continue;
    }
    inline = null;
    if (root !== body && tag !== 'LI') {
      if (groups.length) groups.at(-1).nodes.push(node);
      continue;
    }
    if (level && node.dataset.folded === 'true') folded = level;
    groups.push({ nodes: [node], folded });
  }
  return groups;
}
const gripIcon = '<svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">' +
  [4,10,16].map(y => `<circle cx="7" cy="${y}" r="1.75"/><circle cx="13" cy="${y}" r="1.75"/>`).join('') + '</svg>';
function blockLabel(group) {
  const first = group.nodes[0], tag = first.nodeName;
  const kind = group.folded ? 'Section' : group.inline ? 'Text' : first.matches('ul.toggle') ? 'Toggles' :
    first.matches('ul.checklist') ? 'Checklist' : first.matches('ol.checklist') ? 'Goal Checklist' : ({ H1:'H1', H2:'H2', H3:'H3', UL:'List', OL:'Numbered list', LI:'Item', BLOCKQUOTE:'Quote', PRE:'Code', HR:'Divider' })[tag] || 'Text';
  const text = (group.folded ? [first] : group.nodes).map(n => n.textContent).join(' ').replace(/\s+/g,' ').trim();
  return [kind, text.slice(0,120) || (tag === 'HR' ? '——' : group.nodes.some(n => n.matches?.('img') || n.querySelector?.('img')) ? 'Image' : 'Blank line')];
}
async function arrangeBlocks(root = body) {
  if (!body.isContentEditable || !body.contains(root) || !sel || loadedId !== sel || $('#scrim')) return;
  const id = sel, original = blockGroups(root), order = [...original], history = [];
  if (!order.length) return toast('Add some text first.');
  const childNodes = [...root.childNodes];
  const leading = childNodes.slice(0, childNodes.indexOf(original[0].nodes[0]));
  const initial = clean(body.innerHTML);
  const valid = () => sel === id && loadedId === id && body.isContentEditable && body.contains(root) &&
    childNodes.length === root.childNodes.length && childNodes.every((n,i) => n === root.childNodes[i]) && clean(body.innerHTML) === initial;
  document.activeElement?.blur();
  let sublist = null;
  const ok = await dialog({ title: root === body ? 'Move Blocks' : 'Move List Items', wide: 'wide reorder',
    text:'Drag the dots or use the arrows. Nested content moves with its parent.',
    html:'<div class="blockRows"></div><div class="blockStatus" aria-live="polite"></div>', ok:'Done',
    onOpen: f => {
      const rows = f.querySelector('.blockRows'), status = f.querySelector('.blockStatus');
      const undo = document.createElement('button'); undo.type = 'button'; undo.className = 'btn'; undo.textContent = 'Undo Move';
      undo.disabled = true; f.querySelector('.acts').prepend(undo);
      function move(from, to, record = true) {
        if (from === to || to < 0 || to >= order.length) return;
        const row = rows.children[from];
        if (record) history.push([to, from]);
        undo.disabled = !history.length;
        order.splice(to, 0, order.splice(from, 1)[0]);
        rows.insertBefore(row, from < to ? rows.children[to].nextSibling : rows.children[to]);
        row.scrollIntoView?.({block:'nearest'});
        status.textContent = `Moved to position ${to + 1} of ${order.length}.`;
      }
      undo.onclick = () => { if (history.length) move(...history.pop(), false); };
      for (const group of order) {
        const row = document.createElement('div'); row.className = 'blockRow';
        const [kind, text] = blockLabel(group);
        const el = group.nodes[0], list = el.matches?.('ul,ol') && el.children.length > 1;
        row.innerHTML = `<button class="grip" type="button" aria-label="Drag or use up and down keys">${gripIcon}</button><span><small>${kind}</small><span></span></span>` +
          (list ? '<button type="button" aria-label="Reorder items in this list" class="inside">Items</button>' : '') +
          '<button type="button" aria-label="Move up">↑</button><button type="button" aria-label="Move down">↓</button>';
        row.querySelector('span span').textContent = text;
        const step = delta => { const i = order.indexOf(group); move(i, i + delta); };
        row.lastChild.onclick = () => step(1); row.lastChild.previousSibling.onclick = () => step(-1);
        row.firstChild.onkeydown = e => {
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); step(e.key === 'ArrowUp' ? -1 : 1); }
        };
        if (list) row.querySelector('.inside').onclick = () => {
          if (history.length) { status.textContent = 'Finish or undo your moves before editing list items.'; return; }
          sublist = el; f.close();
        };
        rows.append(row);
      }
      let drag = null;
      function update() {
        if (!drag || !rows.isConnected) return;
        const box = rows.getBoundingClientRect(), y = drag.y;
        const speed = y < box.top + 36 ? -9 : y > box.bottom - 36 ? 9 : 0;
        const oldScroll = rows.scrollTop;
        if (speed) rows.scrollTop += speed;
        const top = drag.row.getBoundingClientRect().top - drag.dy;
        drag.dy = y - drag.offset - top;
        drag.row.style.transform = 'translateY(' + drag.dy + 'px)';
        drag.mark?.classList.remove('dropBefore','dropAfter');
        const rest = [...rows.children].filter(r => r !== drag.row);
        const i = rest.findIndex(r => { const b = r.getBoundingClientRect(); return y < b.top + b.height / 2; });
        drag.to = i < 0 ? rest.length : i;
        drag.mark = rest[i] || rest.at(-1);
        if (drag.to !== drag.from) drag.mark?.classList.add(i < 0 ? 'dropAfter' : 'dropBefore');
        if (rows.scrollTop !== oldScroll) drag.frame = requestAnimationFrame(update);
      }
      rows.onpointerdown = e => {
        const grip = e.target.closest('.grip');
        if (!grip || drag || e.button !== 0 || !e.isPrimary) return;
        e.preventDefault();
        const row = grip.parentElement, from = [...rows.children].indexOf(row);
        rows.setPointerCapture(e.pointerId);
        drag = {row, from, to:from, pointer:e.pointerId, offset:e.clientY-row.getBoundingClientRect().top, dy:0};
        row.classList.add('moving');
      };
      rows.onpointermove = e => {
        if (drag?.pointer !== e.pointerId) return;
        drag.y = e.clientY; cancelAnimationFrame(drag.frame); update();
      };
      rows.onpointerup = rows.onpointercancel = rows.onlostpointercapture = e => {
        if (drag?.pointer !== e.pointerId) return;
        const d = drag; drag = null; cancelAnimationFrame(d.frame);
        d.row.classList.remove('moving'); d.row.style.transform = '';
        d.mark?.classList.remove('dropBefore','dropAfter');
        if (e.type === 'pointerup') move(d.from,d.to);
      };
    }
  });
  if (sublist && valid()) return arrangeBlocks(sublist);
  if (!ok || order.every((g,i) => g === original[i])) return;
  if (!valid()) return toast('The note changed. Open Move Blocks again.');
  const fragment = document.createDocumentFragment();
  for (const node of leading) fragment.append(node);
  for (const [i,group] of order.entries()) {
    // A new neighbor must not disappear under a previously folded heading.
    const next = order[i + 1]?.nodes[0].nodeName;
    if (group.folded && next && !(/^H[123]$/.test(next) && Number(next[1]) <= group.folded))
      group.nodes[0].removeAttribute('data-folded');
    if (group.inline && root === body) {
      const p = document.createElement('p'); for (const node of group.nodes) p.append(node); fragment.append(p);
    } else for (const node of group.nodes) fragment.append(node);
  }
  root.replaceChildren(fragment);
  applyFolds(); bodyChanged();
  await commitBody();
}

const TB = [
  ['blocks', gripIcon, 'Move Blocks'], '|',
  ['bold', '<b>B</b>', 'Bold'], ['italic', '<i>I</i>', 'Italic'], ['underline', '<u>U</u>', 'Underline'], ['strikeThrough', '<s>S</s>', 'Strikethrough'], '|',
  ['h1', 'H1', 'Heading 1'], ['h2', 'H2', 'Heading 2'], ['h3', 'H3', 'Heading 3'], ['p', '¶', 'Body Text'], '|',
  // Letters for text styles, like Pages and Notes; one set of drawn icons, all the same size and weight, for the rest.
  ['insertUnorderedList', ic('listv'), 'Bulleted List'], ['insertOrderedList', ic('numlist'), 'Numbered List'], ['checklist', ic('checks'), 'Checklist'], ['goals', ic('goals'), 'Goal Checklist'], ['toggle', ic('chev'), 'Toggle List (>> )'],
  ['outdent', ic('indentL'), 'Outdent'], ['indent', ic('indentR'), 'Indent'], '|',
  ['blockquote', ic('quote'), 'Quote'], ['pre', ic('code'), 'Code Block'], ['link', ic('globe'), 'Web Link'], ['wikilink', ic('link'), 'Link to Note ([[)'], ['attach', ic('clip'), 'Attach File'], ['insertHorizontalRule', ic('rule'), 'Divider'], ['removeFormat', ic('clearfmt'), 'Clear Formatting']
];
// Display order follows the toolbar. Priority only determines which tools survive a resize.
const essentials = ['bold', 'italic', 'checklist', 'insertUnorderedList', 'underline', 'wikilink',
  'attach', 'h1', 'h2', 'insertOrderedList', 'strikeThrough'];
const tbHidden = () => new Set(settings()?.toolbarHidden ?? [...TB_BY.keys()].filter(id => !essentials.includes(id)));
const TB_BY = new Map(TB.filter(t => t !== '|').map(t => [t[0], t]));
// The buttons in the order chosen in Settings > Toolbar, with '|' for a divider. A button added in a later version goes at the end.
function tbOrder() {
  const saved = settings()?.toolbarOrder;
  if (!Array.isArray(saved)) return TB.map(t => t === '|' ? '|' : t[0]);
  const out = saved.filter(x => x === '|' || TB_BY.has(x)), seen = new Set(out);
  for (const id of TB_BY.keys()) if (!seen.has(id)) out.push(id);
  return out;
}
function renderTB() {
  const hide = tbHidden(), out = [];
  for (const x of tbOrder()) {
    if (x === '|') { if (out.length && out.at(-1) !== '|') out.push('|'); }
    else if (!hide.has(x)) out.push(TB_BY.get(x));
  }
  while (out.at(-1) === '|') out.pop();
  // iPhone: a set order. Attach File, text styles, lists, headings, text size, link to a note, then any other tools
  // chosen in Settings > Toolbar, then More. Strikethrough stays behind More.
  if (PHONE) {
    const fixed = ['attach', '|', 'bold', 'italic', 'underline', '|', 'insertUnorderedList', 'insertOrderedList', 'checklist', '|', 'h1', 'h2', '|', 'size', '|', 'wikilink'];
    const extra = out.filter(t => t !== '|' && !fixed.includes(t[0]) && t[0] !== 'strikeThrough');
    out.length = 0;
    for (const id of fixed) out.push(id === '|' || id === 'size' ? id : TB_BY.get(id));
    if (extra.length) out.push('|', ...extra);
  }
  // iPhone: the toolbar's tools (Settings > Toolbar) in one row that scrolls sideways, none cut, with More at its end.
  const buttons = out.map(t => t === '|' ? '<span class="sep"></span>' : t === 'size' ? sizeStepper()
    : `<button type="button" data-cmd="${t[0]}" title="${t[2]}" aria-label="${t[2]}">${t[1]}</button>`).join('');
  const more = `<button type="button" data-overflow title="More formatting" aria-label="More formatting" aria-haspopup="menu">${ic('more', 'currentColor', 18)}</button>`;
  $('#tb').innerHTML = PHONE
    ? `<div class="tbpill">${buttons}${more}</div><button type="button" class="kbdone" data-kb title="Hide Keyboard" aria-label="Hide keyboard">${ic('x', 'currentColor', 20)}</button>`
    : buttons + more;
  fitToolbar();
}
const toolbar = $('#tb');
if (!PHONE) $('#edfoot').before(toolbar);
function fitToolbar() {
  if (PHONE || !toolbar.clientWidth) return; // the iPhone row scrolls instead
  const css = getComputedStyle(toolbar);
  const width = toolbar.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
  const more = toolbar.querySelector('[data-overflow]');
  const tools = [...toolbar.querySelectorAll('[data-cmd],.sep')];
  for (const el of tools) el.hidden = false;
  more.hidden = false;
  const buttons = tools.filter(el => el.dataset.cmd);
  const order = settings()?.toolbarOrder || settings()?.toolbarHidden ? [...buttons] :
    [...buttons].sort((a,b) => essentials.indexOf(a.dataset.cmd) - essentials.indexOf(b.dataset.cmd));
  const sizes = tools.map(el => {
    const style = getComputedStyle(el);
    return el.getBoundingClientRect().width + parseFloat(style.marginLeft) + parseFloat(style.marginRight);
  });
  const kb = toolbar.querySelector('[data-kb]');
  // On iPhone the tools sit in a rounded pill with Hide Keyboard as a round button beside it, so leave room for both.
  const available = width - (kb ? kb.offsetWidth + parseFloat(getComputedStyle(kb).marginLeft) + (PHONE ? 12 : 0) : 0);
  const moreWidth = more.offsetWidth;
  const visible = new Set(buttons);
  // Keep one separator between groups, even when a whole group moves into More.
  while (true) {
    let used = 0, divider = null;
    const shown = new Set();
    tools.forEach((el,i) => {
      if (!el.dataset.cmd) { if (shown.size) divider = i; return; }
      if (!visible.has(el)) return;
      if (divider !== null) { shown.add(tools[divider]); used += sizes[divider]; divider = null; }
      shown.add(el); used += sizes[i];
    });
    const overflow = visible.size < TB_BY.size;
    if (used + (overflow ? moreWidth : 0) <= available || !visible.size) {
      for (const el of tools) el.hidden = !shown.has(el);
      more.hidden = !overflow;
      break;
    }
    visible.delete(order.pop());
  }
}
function moreFormatting(anchor) {
  const visible = new Set([...toolbar.querySelectorAll('[data-cmd]:not([hidden])')].map(b => b.dataset.cmd));
  const selection = getSelection();
  const range = selection.rangeCount && body.contains(selection.anchorNode) ? selection.getRangeAt(0).cloneRange() : null;
  const note = sel;
  const hidden = tbHidden();
  const remaining = tbOrder().filter(id => id !== '|' && !visible.has(id));
  // Show displaced toolbar actions first, then other formatting, then block management.
  const rank = id => !hidden.has(id) ? 0 : id === 'blocks' ? 2 : 1;
  remaining.sort((a, b) => rank(a) - rank(b));
  menu(anchor, remaining.map(id => {
    const [, icon, label] = TB_BY.get(id);
    return { label, icon: `<span class="formatIcon">${icon}</span>`, act: () => {
      if (sel !== note || !body.isContentEditable) return;
      body.focus();
      if (range && body.contains(range.startContainer)) {
        const s = getSelection(); s.removeAllRanges(); s.addRange(range);
      }
      run(id);
    }};
  }));
}
renderTB();
new ResizeObserver(fitToolbar).observe(toolbar);
document.execCommand('defaultParagraphSeparator', false, 'p');
toolbar.addEventListener('mousedown', e => e.preventDefault());
// Text size from the iPhone formatting row: − and + step through Settings > Appearance > Text Size.
// Plain functions, since renderTB runs once before this part of the file does.
// The note text's size on this device, in px. The setting is a scale, so the Mac (14px base) and iPhone (15px) follow it.
function notePx() { return Math.round((PHONE ? 15 : 14) * noteScale()); }
function sizeStepper() {
  const px = notePx(), SIZE_MIN = 11, SIZE_MAX = 28;
  return `<span class="tbsize"><button type="button" data-size="-1" aria-label="Smaller text"${px <= SIZE_MIN ? ' class="off"' : ''}>${ic('minus', 'currentColor', 16)}</button>`
    + `<span class="tbsizeval" aria-live="polite">${px}px</span>`
    + `<button type="button" data-size="1" aria-label="Larger text"${px >= SIZE_MAX ? ' class="off"' : ''}>${ic('plus', 'currentColor', 16)}</button></span>`;
}
function stepSize(d) {
  const st = settings(); if (!st) return;
  const SIZE_MIN = 11, SIZE_MAX = 28;
  const px = Math.max(SIZE_MIN, Math.min(SIZE_MAX, notePx() + d)), base = PHONE ? 15 : 14;
  if (px === notePx()) return;
  const preset = Object.entries(NOTE_SIZES).find(([, [, f]]) => Math.round(base * f) === px);
  if (preset) { st.noteSize = preset[0] === 'default' ? undefined : preset[0]; delete st.noteScale; }
  else { st.noteScale = px / base; delete st.noteSize; }
  save(st); applyType(st);
  const box = toolbar.querySelector('.tbsize'); if (box) box.outerHTML = sizeStepper();
}
toolbar.addEventListener('click', e => {
  if (e.target.closest('[data-kb]')) return document.activeElement?.blur();
  const step = e.target.closest('[data-size]'); if (step) return stepSize(+step.dataset.size);
  const more = e.target.closest('[data-overflow]');
  if (more) return moreFormatting(more);
  const b = e.target.closest('[data-cmd]'); if (b) run(b.dataset.cmd);
});

function curBlock() {
  const s = getSelection(); if (!s.rangeCount) return null;
  let n = s.anchorNode; const body = $('#body');
  if (!body.contains(n)) return null;
  while (n && n !== body && !(n.nodeType === 1 && /^(P|DIV|H1|H2|H3|LI|BLOCKQUOTE|PRE)$/.test(n.tagName))) n = n.parentNode;
  return n === body ? null : n;
}
function insertGoals() {
  const selection = getSelection();
  if (!selection.rangeCount || !body.contains(selection.anchorNode)) return;
  selection.collapseToEnd();
  const existing = new Set(body.querySelectorAll('ol.checklist'));
  document.execCommand('insertHTML', false, '<ol class="checklist">' + B3 + '</ol><p><br></p>');
  const list = [...body.querySelectorAll('ol.checklist')].find(el => !existing.has(el));
  if (list?.firstElementChild) selection.collapse(list.firstElementChild,0);
}
function run(cmd) {
  if (cmd === 'blocks') return arrangeBlocks();
  $('#body').focus();
  if (cmd === 'indent' || cmd === 'outdent') return changeIndent(cmd);
  if (/^(h1|h2|h3|p|blockquote|pre)$/.test(cmd)) { const b = curBlock(); document.execCommand('formatBlock', false, b && b.tagName.toLowerCase() === cmd && cmd !== 'p' ? 'p' : cmd); }
  else if (cmd === 'goals') insertGoals();
  else if (cmd === 'checklist') {
    let li = curBlock()?.closest?.('li'); const ul = li?.closest('ul, ol.checklist');
    if (ul?.classList.contains('checklist')) { ul.classList.remove('checklist'); ul.querySelectorAll('li').forEach(l => l.removeAttribute('data-checked')); }
    else {
      if (!ul) document.execCommand('insertUnorderedList');
      const u2 = curBlock()?.closest?.('ul');
      if (u2) { u2.classList.remove('toggle'); u2.classList.add('checklist'); u2.querySelectorAll(':scope>li').forEach(l => { if (!l.dataset.checked) l.dataset.checked = 'false'; }); }
    }
  } else if (cmd === 'toggle') {
    const b = curBlock(), li = b?.closest('li'), list = li?.parentElement;
    if (b?.matches('p,div') && (b.parentElement === body || b.parentElement.matches('ul.toggle > li')) && getSelection().isCollapsed) {
      // A paragraph inside a toggle becomes a child, never a change to its parent.
      const ul = document.createElement('ul'), item = document.createElement('li');
      ul.className = 'toggle'; ul.append(item);
      item.append(...b.childNodes); b.replaceWith(ul);
      finishLine(item, true); return;
    }
    if (list?.matches('ul.toggle')) {
      // Convert just this item back to text. Keep its children and both neighboring lists.
      const line = document.createElement('p');
      while (li.firstChild && !li.firstChild.matches?.(toggleBlocks)) line.append(li.firstChild);
      const children = [...li.childNodes];
      leaveToggle(li, line);
      line.after(...children); li.remove();
      if (!list.children.length) list.remove();
      applyFolds(); return;
    }
    if (!list?.matches('ul')) document.execCommand('insertUnorderedList');
    const u2 = curBlock()?.closest('ul');
    if (u2) { u2.classList.remove('checklist'); u2.classList.add('toggle'); u2.querySelectorAll(':scope>li').forEach(l => l.removeAttribute('data-checked')); }
  } else if (cmd === 'link') return addLink();
  else if (cmd === 'wikilink') return openLinkPicker(false);
  else if (cmd === 'attach') return pickAttachment();
  else document.execCommand(cmd);
  bodyChanged();
}
async function addLink() {
  const s = getSelection(); const range = s.rangeCount ? s.getRangeAt(0).cloneRange() : null;
  const fields = [{ id: 'u', label: 'Web Address', placeholder: 'https://' }]; fields.validate = v => /^(https?:\/\/|mailto:)\S+$/i.test(v.u.trim()) ? null : 'Use an address starting with https:// or mailto:';
  const v = await dialog({ title: 'Add Link', fields, ok: 'Add Link' });
  if (!v) return;
  $('#body').focus(); if (range) { s.removeAllRanges(); s.addRange(range); }
  const url = v.u.trim();
  if (range && !range.collapsed) document.execCommand('createLink', false, url);
  else document.execCommand('insertHTML', false, clean(`<a href="${esc(url)}">${esc(url)}</a>`));
  $('#body').querySelectorAll('a').forEach(a => { a.rel = 'noopener noreferrer'; a.target = '_blank'; });
  bodyChanged();
}

// ---------- toggles ----------
// A toggle list (ul.toggle) is a list whose items open and close: what's nested under an item (press Tab to nest)
// shows only while it's open. Any heading folds too: the arrow beside it hides everything down to the next heading
// of the same or a larger size. Both are saved with the note (data-open="false", data-folded="true"), so they stay
// as you left them on every device.
function applyFolds() {
  let fold = 0;
  for (const el of $('#body').children) {
    const lv = /^H[123]$/.test(el.tagName) ? +el.tagName[1] : 0;
    if (fold && lv && lv <= fold) fold = 0;
    el.classList.toggle('fh', !!fold);
    if (!fold && lv && el.dataset.folded === 'true') fold = lv;
  }
}
function setFold(el, open) {
  if (!open) moveCaretBeforeFold(el);
  if (el.tagName === 'LI') { if (open) el.removeAttribute('data-open'); else el.dataset.open = 'false'; }
  else { if (open) el.removeAttribute('data-folded'); else el.dataset.folded = 'true'; applyFolds(); }
  if ($('#body').isContentEditable) bodyChanged();
}
const isClosed = el => el.tagName === 'LI' ? el.dataset.open === 'false' : el.dataset.folded === 'true';
// A heading folds only when something sits under it before the next heading of its size or larger.
const foldable = el => { if (el.tagName === 'LI') return true; const nx = el.nextElementSibling; return !!nx && !(/^H[123]$/.test(nx.tagName) && +nx.tagName[1] <= +el.tagName[1]); };
const flip = el => { if (isClosed(el) || foldable(el)) setFold(el, isClosed(el)); };
// The arrow sits in the first line's left edge for a toggle item, and just left of a heading.
function foldHit(e) {
  const li = e.target.closest('ul.toggle > li');
  if (li) {
    const r = li.getBoundingClientRect(), lh = parseFloat(getComputedStyle(li).lineHeight) || 26;
    if (e.clientX >= r.left && e.clientY >= r.top && e.clientX - r.left < (PHONE ? 28 : 24) && e.clientY - r.top < lh + 4) return li;
  }
  const h = e.target.closest('#body > h1, #body > h2, #body > h3');
  if (h && e.clientX < h.getBoundingClientRect().left + 2) return h;
  return null;
}
function foldAll(open) {
  const b = $('#body'); let changed = false;
  for (const el of b.querySelectorAll(':scope > h1, :scope > h2, :scope > h3, ul.toggle > li')) {
    if (el.tagName === 'LI' && !Array.from(el.children).some(n => n.matches(toggleBlocks))) continue;
    if (isClosed(el) === !open) continue;
    if (!open) moveCaretBeforeFold(el);
    if (el.tagName === 'LI') { if (open) el.removeAttribute('data-open'); else el.dataset.open = 'false'; }
    else if (open) el.removeAttribute('data-folded');
    else if (foldable(el)) el.dataset.folded = 'true';
    else continue;
    changed = true;
  }
  applyFolds();
  if (changed && b.isContentEditable) bodyChanged();
}

// A toggle title is inline content in the LI. Its body is made of direct
// block children, so folding never hides the next independent list item.
const toggleBlocks = 'p,div,ul,ol,blockquote,pre,h1,h2,h3,hr';
function moveCaretBeforeFold(li) {
  const sel = getSelection();
  if (li.tagName !== 'LI' || !sel.isCollapsed || !li.contains(sel.anchorNode)) return;
  const first = Array.from(li.children).find(n => n.matches(toggleBlocks));
  if (!first) return;
  const r = document.createRange(); r.setStartBefore(first); r.collapse(true);
  if (r.comparePoint(sel.anchorNode, sel.anchorOffset) > 0) {
    sel.removeAllRanges(); sel.addRange(r);
  }
}
function blankLine(el) {
  return !el.textContent.replace(/\u200b/g, '').trim() && !el.querySelector('img,hr,a[data-file],ul,ol');
}
function finishLine(el, atEnd = false) {
  if (blankLine(el) && !el.querySelector('br') && !el.textContent) el.append(document.createElement('br'));
  applyFolds();
  const range = document.createRange();
  range.selectNodeContents(el);
  range.collapse(!atEnd || blankLine(el));
  const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range);
  el.scrollIntoView?.({ block: 'nearest' });
  bodyChanged();
}
// Split the list rather than moving the new paragraph past following toggles.
function leaveToggle(li, line) {
  const list = li.parentElement;
  if (li.nextElementSibling) {
    const rest = list.cloneNode(false);
    while (li.nextSibling) rest.append(li.nextSibling);
    list.after(rest);
  }
  list.after(line);
  finishLine(line);
}
function toggleReturn(e) {
  const sel = getSelection();
  if (!e.cancelable || e.isComposing || !sel.rangeCount || !sel.isCollapsed || !body.isContentEditable) return false;
  const b = curBlock(), li = b?.closest('ul.toggle > li');
  if (!li) {
    if (b?.parentElement === body && /^H[123]$/.test(b.tagName) && isClosed(b)) setFold(b, true);
    return false;
  }
  if (b !== li && (b.parentElement !== li || !b.matches('p,div'))) return false;
  e.preventDefault();
  if (b === li && !Array.from(li.children).some(n => n.matches(toggleBlocks))) {
    if (blankLine(li)) {
      const list = li.parentElement, line = document.createElement('p');
      leaveToggle(li, line); li.remove(); if (!list.children.length) list.remove(); finishLine(line);
      return true;
    }
  }
  if (b === li) {
    const head = document.createRange(); head.setStart(li, 0); head.setEnd(sel.anchorNode, sel.anchorOffset);
    if (!head.toString().replace(/\u200b/g, '') && !head.cloneContents().querySelector?.('img,a[data-file]')) {
      const above = document.createElement('li'); above.append(document.createElement('br'));
      li.before(above); bodyChanged(); return true;
    }
  }
  li.removeAttribute('data-open');
  if (b !== li && !b.nextSibling && blankLine(b)) {
    leaveToggle(li, b);
    return true;
  }
  const p = document.createElement('p');
  const tail = sel.getRangeAt(0).cloneRange();
  if (b === li) {
    const first = Array.from(li.children).find(n => n.matches(toggleBlocks));
    if (first) tail.setEndBefore(first); else tail.setEnd(li, li.childNodes.length);
    p.append(tail.extractContents());
    li.insertBefore(p, first || null);
    if (li.firstChild === p) li.prepend(document.createElement('br'));
  } else {
    tail.setEnd(b, b.childNodes.length);
    p.append(tail.extractContents());
    b.after(p);
    if (!b.hasChildNodes()) b.append(document.createElement('br'));
  }
  finishLine(p);
  return true;
}
function changeIndent(cmd) {
  const b = curBlock();
  if (getSelection().isCollapsed && b?.matches('ul.toggle > li')) {
    const list = b.parentElement, prev = b.previousElementSibling, parent = list.parentElement;
    if (cmd === 'indent' && prev) {
      let inner = prev.lastElementChild;
      if (!inner?.matches('ul.toggle')) { inner = document.createElement('ul'); inner.className = 'toggle'; prev.append(inner); }
      prev.removeAttribute('data-open'); inner.append(b);
    } else if (cmd === 'outdent' && parent.matches('ul.toggle > li')) {
      // Move later siblings with this item so their order is unchanged.
      if (b.nextElementSibling) {
        const rest = list.cloneNode(false);
        while (b.nextSibling) rest.append(b.nextSibling);
        b.append(rest);
      }
      while (list.nextSibling) b.append(list.nextSibling);
      parent.after(b);
      if (!list.children.length) list.remove();
    } else if (cmd === 'outdent') return run('toggle');
    else return;
    const r = document.createRange(), first = Array.from(b.children).find(n => n.matches(toggleBlocks));
    if (first) r.setStartBefore(first); else r.setStart(b, b.childNodes.length);
    r.collapse(true); getSelection().removeAllRanges(); getSelection().addRange(r);
    bodyChanged(); return;
  }
  if (getSelection().isCollapsed && b?.matches('p,div')) {
    if (cmd === 'outdent' && b.parentElement.matches('ul.toggle > li')) {
      const li = b.parentElement;
      // Keep the text after the caret in reading order when leaving mid-body.
      const after = [];
      for (let x = b.nextSibling; x; x = x.nextSibling) after.push(x);
      leaveToggle(li, b);
      b.after(...after);
      return;
    }
    const prev = b.previousElementSibling;
    if (cmd === 'indent' && prev?.matches('ul.toggle')) {
      const li = prev.lastElementChild;
      if (li?.matches('li')) {
        li.removeAttribute('data-open'); li.append(b); finishLine(b); return;
      }
    }
  }
  document.execCommand(cmd);
  bodyChanged();
}

const body = $('#body');
if (!PHONE) {
  const scroll = $('#edscroll'), footer = $('#edfoot');
  // If the insertion line is under the bar, move the bar instead of the note.
  function clearCaret() {
    const s = getSelection();
    let lift = 0;
    if (document.activeElement === body && s.isCollapsed && s.rangeCount && toolbar.offsetHeight) {
      const caret = caretBox(), bottom = scroll.getBoundingClientRect().bottom - 18;
      if (caret.height < 80 && caret.bottom > bottom - toolbar.offsetHeight - 5 && caret.top < bottom + 5)
        lift = Math.ceil(toolbar.offsetHeight + caret.height + 12);
    }
    toolbar.style.setProperty('--caret-clearance', -lift + 'px');
  }
  const layout = new ResizeObserver(() => {
    toolbar.style.setProperty('--footer-height', footer.offsetHeight + 'px');
    clearCaret();
  });
  layout.observe(footer);
  layout.observe(scroll);
  layout.observe(toolbar);
  document.addEventListener('selectionchange', clearCaret);
  scroll.addEventListener('scroll', clearCaret);
  body.addEventListener('focus', clearCaret);
}
// Keep the caret in the editor while the command list is open.
const slashCommands = ['Checklist', 'Goal Checklist', 'Heading', 'Template', 'Divider', 'Time'];
let slash = null;
function closeSlash() {
  slash?.menu.remove();
  slash = null;
  body.removeAttribute('aria-activedescendant');
  body.removeAttribute('aria-controls');
}
function positionSlash() {
  if (!slash) return;
  const { menu } = slash, box = caretBox();
  const top = $('#edscroll').getBoundingClientRect().top + 6;
  const bottom = Math.min($('#edscroll').getBoundingClientRect().bottom, visualViewport?.height || innerHeight) - 6;
  const above = box.top - top - 5, below = bottom - box.bottom - 5;
  const up = below < menu.scrollHeight && above > below;
  menu.style.maxHeight = Math.max(48, up ? above : below) + 'px';
  menu.style.left = Math.max(6, Math.min(box.left, innerWidth - menu.offsetWidth - 6)) + 'px';
  menu.style.top = Math.max(top, up ? box.top - menu.offsetHeight - 5 : box.bottom + 5) + 'px';
}
function highlightSlash(index) {
  const { menu, choices } = slash;
  slash.index = (index + choices.length) % choices.length;
  [...menu.children].forEach((el, i) => el.setAttribute('aria-selected', String(i === slash.index)));
  const row = menu.children[slash.index];
  body.setAttribute('aria-activedescendant', row.id);
  if (row.offsetTop < menu.scrollTop) menu.scrollTop = row.offsetTop;
  if (row.offsetTop + row.offsetHeight > menu.scrollTop + menu.clientHeight)
    menu.scrollTop = row.offsetTop + row.offsetHeight - menu.clientHeight;
}
function showSlash(range, choices, templates = false) {
  closeSlash();
  if (!choices.length) return;
  const menu = document.createElement('div');
  menu.id = 'slashMenu';
  menu.setAttribute('role', 'listbox');
  menu.setAttribute('aria-label', templates ? 'Templates' : 'Writing commands');
  menu.innerHTML = choices.map((item,i) => '<button role="option" tabindex="-1" id="slashRow' + i + '" data-index="' + i + '">' +
    (templates ? esc(item.title || 'Untitled') : item + '<small>/' + (item === 'Goal Checklist' ? 'goal' : item.toLowerCase()) + '</small>') + '</button>').join('');
  slash = { range, choices, menu, index: 0, templates, token: range.toString() };
  document.body.append(menu);
  body.setAttribute('aria-controls', menu.id);
  menu.onmousedown = e => e.preventDefault();
  menu.onclick = e => { const row = e.target.closest('button'); if (row) applySlash(+row.dataset.index); };
  quickTap(menu, 'button', row => applySlash(+row.dataset.index));
  positionSlash(); highlightSlash(0);
}
function slashTime(now) {
  const hour = now.getHours();
  return (hour % 12 || 12) + ':' + p2(now.getMinutes()) + (hour < 12 ? ' AM' : ' PM');
}
function applySlash(index) {
  if (!slash) return;
  const { range, token, choices, templates } = slash, choice = choices[index];
  closeSlash();
  if (!body.isContentEditable || !body.contains(range.startContainer) || range.toString() !== token) return;
  if (choice === 'Template') {
    const options = templateList().filter(t => t.id !== sel);
    if (!options.length) return toast('No templates available');
    return showSlash(range, options, true);
  }
  body.focus();
  const s = getSelection();
  s.removeAllRanges(); s.addRange(range);
  if (choice === 'Time') {
    document.execCommand('insertText', false, slashTime(new Date()));
  } else {
    document.execCommand('delete');
    if (templates) {
      lastRange = s.getRangeAt(0).cloneRange();
      return insertTemplate(choice.id);
    }
    if (choice === 'Goal Checklist') return run('goals');
    if (choice === 'Heading') document.execCommand('formatBlock', false, 'h2');
    if (choice === 'Divider') document.execCommand('insertHorizontalRule');
    if (choice === 'Checklist' && !curBlock()?.closest('ul.checklist, ol.checklist')) run('checklist');
  }
  bodyChanged();
}
body.addEventListener('input', e => {
  closeSlash();
  const s = getSelection(), node = s.anchorNode;
  if (e.isComposing || !s.isCollapsed || node?.nodeType !== 3 || !body.contains(node) ||
      !['insertText','deleteContentBackward'].includes(e.inputType) || node.parentElement.closest('a,pre,code')) return;
  const match = node.data.slice(0, s.anchorOffset).match(/(?:^|\s)\/([a-z]*)$/i);
  if (!match) return;
  const query = match[1].toLowerCase(), r = s.getRangeAt(0).cloneRange();
  r.setStart(node, s.anchorOffset - query.length - 1);
  showSlash(r, slashCommands.filter(name => name.toLowerCase().startsWith(query)));
});
body.addEventListener('keydown', e => {
  if (!slash || e.isComposing || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
  if (!['ArrowDown','ArrowUp','Enter','Escape','Tab'].includes(e.key)) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (e.key === 'Escape') return closeSlash();
  if (e.key.startsWith('Arrow')) return highlightSlash(slash.index + (e.key === 'ArrowDown' ? 1 : -1));
  applySlash(slash.index);
});
body.addEventListener('beforeinput', e => {
  if (!slash || e.isComposing || !e.cancelable) return;
  if (e.inputType === 'insertParagraph' || e.inputType === 'insertLineBreak' ||
      (e.inputType === 'insertText' && e.data === ' ' && slash.token.toLowerCase() === '/time' && !slash.templates)) {
    e.preventDefault(); e.stopImmediatePropagation(); applySlash(slash.index);
  }
});
document.addEventListener('selectionchange', () => {
  if (!slash) return;
  const s = getSelection(), r = slash.range;
  if (!s.isCollapsed || s.anchorNode !== r.endContainer || s.anchorOffset !== r.endOffset) closeSlash();
});
document.addEventListener('pointerdown', e => { if (slash && !slash.menu.contains(e.target)) closeSlash(); }, true);
body.addEventListener('blur', closeSlash);
$('#edscroll').addEventListener('scroll', positionSlash);
window.addEventListener('resize', positionSlash);
window.visualViewport?.addEventListener('resize', positionSlash);
// Return can copy the previous row's checked state, including on software keyboards.
body.addEventListener('input', e => {
  if (e.inputType === 'insertParagraph') {
    const row = curBlock()?.closest?.('ol.checklist > li');
    if (row) {
      row.dataset.checked = 'false';
      for (const goal of row.parentElement.children) goalEffects.get(goal)?.();
    }
  }
  bodyChanged();
});
// iOS virtual keyboards may send only beforeinput, without a usable keydown.
body.addEventListener('beforeinput', e => {
  if (e.inputType === 'insertParagraph') toggleReturn(e);
  if (e.inputType === 'insertText' && e.data === ' ') toggleBlockShortcut(e);
});
// Tapping an arrow folds without moving the caret there.
body.addEventListener('mousedown', e => { if (foldHit(e) || (PHONE && e.target.closest('a.wikilink[data-note]'))) e.preventDefault(); });
if (PHONE) {
  quickTap(body, (target, t) => foldHit({ target, clientX: t.clientX, clientY: t.clientY }), flip);
  // Consume a link tap before WebKit synthesizes a click that focuses the editable body.
  quickTap(body, 'a.wikilink[data-note]', link => link.click());
  quickTap(toolbar, 'button[data-overflow]', moreFormatting);
  quickTap(toolbar, 'button[data-cmd]', b => run(b.dataset.cmd));
  quickTap(toolbar, 'button[data-size]', b => stepSize(+b.dataset.size));
}
body.addEventListener('paste', e => {
  e.preventDefault();
  const files = [...(e.clipboardData.files || [])];
  if (files.length) return attachFiles(files);
  const html = e.clipboardData.getData('text/html'), text = e.clipboardData.getData('text/plain');
  if (html) document.execCommand('insertHTML', false, cleanPaste(html)); else document.execCommand('insertText', false, text);
  setTimeout(() => hydrate(), 0);
});
body.addEventListener('dragover', e => { if (e.dataTransfer?.types?.includes('Files')) e.preventDefault(); });
body.addEventListener('drop', e => {
  if (!e.dataTransfer?.types?.includes('Files')) return;
  e.preventDefault();
  let r = null;
  if (document.caretRangeFromPoint) r = document.caretRangeFromPoint(e.clientX, e.clientY);
  else if (document.caretPositionFromPoint) { const p = document.caretPositionFromPoint(e.clientX, e.clientY); if (p) { r = document.createRange(); r.setStart(p.offsetNode, p.offset); r.collapse(true); } }
  attachFiles(e.dataTransfer.files, r && body.contains(r.startContainer) ? r : null);
});
// Animate only a deliberate check. Keep the effects outside the saved note.
const goalEffects = new WeakMap();
function goalFeedback(li) {
  goalEffects.get(li)?.();
  if (li.dataset.checked !== 'true' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const row = li.getBoundingClientRect();
  const box = getComputedStyle(li,'::before');
  const size = parseFloat(box.width);
  const x = row.left + size/2, y = row.top + parseFloat(box.top) + size/2;
  const layer = document.createElement('div');
  layer.className = 'goalFX';
  layer.style.left = x+'px';
  layer.style.top = y+'px';
  document.body.append(layer);
  const sweep = li.animate({backgroundSize:['0% 100%','100% 100%']},{duration:520,easing:'ease-out'});
  const ring = document.createElement('span');
  layer.append(ring);
  ring.animate([{transform:'scale(.65)',opacity:1},{transform:'scale(2)',opacity:0}],{duration:480,fill:'forwards'});
  const goals = li.parentElement.children;
  if ([...goals].every(el => el.dataset.checked === 'true')) {
    for (let i=0; i<12; i++) {
      const spark = document.createElement('i');
      layer.append(spark);
      const turn = 'rotate('+i*30+'deg) ';
      spark.animate([{transform:turn+'translateY(-7px)',opacity:0},{opacity:1,offset:.22},
        {transform:turn+'translateY(-'+(i%2?23:31)+'px) scale(.3)',opacity:0}],
        {duration:620,delay:70,fill:'both',easing:'ease-out'});
    }
  }
  const clear = () => {
    clearTimeout(timer);
    layer.remove();
    sweep.cancel();
    goalEffects.delete(li);
    document.removeEventListener('scroll',clear,true);
  };
  const timer = setTimeout(clear,720);
  document.addEventListener('scroll',clear,true);
  goalEffects.set(li,clear);
}
body.addEventListener('click', e => {
  const fh = foldHit(e); if (fh) { e.preventDefault(); return flip(fh); }
  const li = e.target.closest('ul.checklist > li, ol.checklist > li');
  if (li && e.clientX - li.getBoundingClientRect().left < 24 && body.isContentEditable) {
    li.dataset.checked = li.dataset.checked === 'true' ? 'false' : 'true';
    if (li.parentElement.matches('ol.checklist')) goalFeedback(li);
    bodyChanged();
  }
  const wl = e.target.closest('a.wikilink[data-note]');
  if (wl) {
    e.preventDefault();
    const target = planLinks.get(wl.dataset.note);
    if (target) { if (PHONE) body.blur(); return target.open(); }
    const t = items.get(wl.dataset.note);
    if (t?.type !== 'note') return toast('That note was deleted.');
    if (t.deletedAt) return toast('That note is in the Trash. Restore it to open the link.');
    if (PHONE) body.blur();
    if (e.metaKey || e.ctrlKey) return openInNewTab(t.id);
    if (view.kind === 'notebook' && !t.notebooks.includes(view.id) && !t.deletedAt) return openNoteInNotebook(t.id);
    return select(t.id);
  }
  const at = e.target.closest('a.attach[data-file], img[data-file]');
  if (at) { e.preventDefault(); return attachmentMenu(at, at.dataset.file); }
  const a = e.target.closest('a[href]'); if (a && (e.metaKey || e.ctrlKey)) { e.preventDefault(); window.open(a.href, '_blank', 'noopener'); }
});
// Software keyboards often skip keydown for spaces.
function toggleBlockShortcut(e) {
  const s = getSelection();
  if (e.isComposing || !e.cancelable || !s.isCollapsed) return false;
  // WebKit starts a new note with a bare text node before the first Return.
  if (s.anchorNode?.parentNode === body && s.anchorNode.nodeType === 3 &&
      s.anchorOffset === s.anchorNode.length && ['>>', '/toggle'].includes(s.anchorNode.data)) {
    const text = s.anchorNode, line = document.createElement('p');
    text.replaceWith(line); line.append(text); s.collapse(text, text.length);
  }
  const b = curBlock();
  if (!b?.matches('p,div') ||
      !['>>', '/toggle'].includes(b.textContent) || b.querySelector('img,hr,a')) return false;
  if (b.parentElement !== body && !b.parentElement.matches('ul.toggle > li')) return false;
  const tail = s.getRangeAt(0).cloneRange(); tail.setEnd(b, b.childNodes.length);
  if (tail.toString()) return false;
  e.preventDefault(); b.replaceChildren(document.createElement('br'));
  s.collapse(b, 0); run('toggle'); return true;
}
body.addEventListener('keydown', e => {
  if (e.isComposing) return;
  if (e.key === ' ' && toggleBlockShortcut(e)) return;
  if (e.key === 'Enter') {
    const b = curBlock(), el = b?.closest?.('ul.toggle > li') || (b && /^H[123]$/.test(b.tagName) && b.parentNode === body ? b : null);
    if (el && (e.metaKey || e.ctrlKey)) { e.preventDefault(); return flip(el); }
    if (!e.shiftKey && !e.altKey && toggleReturn(e)) return;
  }
  if (e.key === 'Enter') { setTimeout(() => { const li = curBlock()?.closest?.('ul.checklist > li'); if (li && !li.textContent.trim()) li.dataset.checked = 'false'; }, 0); }
  if (e.key === 'Tab') { e.preventDefault(); changeIndent(e.shiftKey ? 'outdent' : 'indent'); }
  if (e.key !== ' ') return;
  const s = getSelection(); if (!s.isCollapsed) return;
  const node = s.anchorNode; if (node?.nodeType !== 3) return;
  const blk = curBlock(); const first = blk ? (function f(n) { for (const c of n.childNodes) { if (c.nodeType === 3 && c.textContent) return c; if (c.nodeType === 1) { const r = f(c); if (r) return r; } } return null; })(blk) : null;
  if (blk && first !== node) return;
  const before = node.textContent.slice(0, s.anchorOffset);
  const map = { '#': 'h1', '##': 'h2', '###': 'h3', '-': 'ul', '*': 'ul', '1.': 'ol', '[]': 'check', '[ ]': 'check', '>>': 'toggle', '>': 'blockquote', '```': 'pre', '---': 'hr' };
  const act = map[before]; if (!act) return;
  e.preventDefault();
  node.textContent = node.textContent.slice(s.anchorOffset);
  const r = document.createRange(); r.setStart(node, 0); r.collapse(true); s.removeAllRanges(); s.addRange(r);
  if (act === 'ul') document.execCommand('insertUnorderedList'); else if (act === 'ol') document.execCommand('insertOrderedList'); else if (act === 'check') run('checklist'); else if (act === 'toggle') run('toggle'); else if (act === 'hr') document.execCommand('insertHorizontalRule'); else document.execCommand('formatBlock', false, act);
  bodyChanged();
});
// Markdown shortcuts as you type: **bold**, *italic* or _italic_,
// ~~strikethrough~~ and `code` turn into formatting when you type the closing mark.
const MD_INLINE = [
  [/\*\*([^*\s](?:[^*]*[^*\s])?)\*\*$/, 'strong', 2],
  [/~~([^~\s](?:[^~]*[^~\s])?)~~$/, 's', 2],
  [/`([^`]+)`$/, 'code', 1],
  [/(?:^|[^*\w])\*([^*\s](?:[^*]*[^*\s])?)\*$/, 'em', 1],
  [/(?:^|[^_\w])_([^_\s](?:[^_]*[^_\s])?)_$/, 'em', 1],
];
function mdInline(e) {
  if (e.inputType !== 'insertText' || !/^[*_~`]$/.test(e.data || '')) return false;
  const s = getSelection(); if (!s.rangeCount || !s.isCollapsed) return false;
  const node = s.anchorNode; if (node?.nodeType !== 3 || !body.contains(node)) return false;
  if (node.parentElement?.closest('pre, code, a')) return false;
  const end = s.anchorOffset, before = node.textContent.slice(0, end);
  for (const [re, tag, ml] of MD_INLINE) {
    const m = before.match(re); if (!m) continue;
    const start = end - m[1].length - 2 * ml;
    const r = document.createRange(); r.setStart(node, start); r.setEnd(node, end); r.deleteContents();
    const el = document.createElement(tag); el.textContent = m[1]; r.insertNode(el);
    // A zero-width space after the new mark keeps what you type next as plain text.
    const after = document.createTextNode('\u200b'); el.after(after);
    const c = document.createRange(); c.setStart(after, 1); c.collapse(true); s.removeAllRanges(); s.addRange(c);
    return true;
  }
  return false;
}
body.addEventListener('input', e => { if (mdInline(e)) bodyChanged(); });
function bodyChanged() { clearTimeout(bodyTimer); bodyTimer = setTimeout(commitBody, 400); setSaving(true); }
// A note you leave untitled gets a title from Settings > Advanced > Title Format once you type in it.
// $date$ and $time$ come from when the note was made, so they don't change; $headline$ follows the
// first line until you type a title yourself. Locked notes never use their first line, since titles
// show while the vault is closed.
const TITLE_KEYS = [['$date$', 'Current date.'], ['$time$', 'Current time.'], ['$timestamp$', 'Full date and time without any spaces or other symbols (for example 202612141530).'], ['$count$', 'Number of notes + 1.'], ['$headline$', 'Use the first line of the note as the title.'], ['$day$', 'Current day (for example Monday).']];
const titleFmt = () => { const f = settings()?.titleFormat; return typeof f === 'string' ? f : '$date$'; };
function autoTitle(n, text = n.text || '') {
  const f = titleFmt().trim(); if (!f) return '';
  const d = new Date(n.createdAt || Date.now()), p2 = x => String(x).padStart(2, '0');
  const head = () => n.locked ? '' : (text.split('\n').map(x => x.replace(/\u200b/g, '').trim()).find(Boolean) || '').slice(0, 100);
  const count = () => { if (!n.autoCount) { const t = templatesNb(); n.autoCount = notes().filter(x => !x.deletedAt && x.id !== n.id && !(t && x.notebooks?.includes(t))).length + 1; } return String(n.autoCount); };
  return f.replace(/\$(date|time|timestamp|count|headline|day)\$/g, (_, k) =>
    k === 'date' ? fmtDay(d) : k === 'time' ? fmtTime(d) : k === 'day' ? fmtWeekday(d, true) : k === 'count' ? count() : k === 'headline' ? head()
      : `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}${p2(d.getHours())}${p2(d.getMinutes())}`).replace(/\s+/g, ' ').trim();
}
// A title Alcove made from the note's first line would show that line outside the vault, so a locked note gets one without it.
function lockedTitle(n) { if (n.locked && n.autoTitle) n.title = autoTitle(n, '') || 'Locked Note'; }
function applyAutoTitle(n, text) {
  if (n.daily || n.period || n.deletedAt || (n.title && !n.autoTitle) || !text.replace(/\u200b/g, '').trim()) return;
  const t = autoTitle(n, text); if (!t || t === n.title) return;
  n.title = t; n.autoTitle = true;
  if (sel === n.id) { $('#title').value = t; fitTitle(); }
  renderCrumb(); relinkTitles(n); renderTabs();
}
// A background flush and a note switch can arrive during an encrypted save.
// Wait for that write before comparing the next edit or clearing the vault.
let pendingSeal = null;
async function commitBody() {
  clearTimeout(bodyTimer); bodyTimer = null;
  while (pendingSeal) await pendingSeal;
  const n = sel && items.get(sel); if (!n || n.deletedAt || loadedId !== n.id) return;
  if (n.locked && (!openLocked || openLocked.id !== n.id || !vaultC)) return;
  const html = clean(body.innerHTML), text = (body.querySelector('.fh, ul.toggle > li[data-open=false]') ? htmlText(html) : body.innerText).replace(/​/g, '');
  if (n.locked) {
    if (openLocked.readOnly || openLocked.html === html) return;
    const unlocked = openLocked;
    const files = requiredFiles(html, id => noteFile(id, n));
    pendingSeal = sealVaultBody(vaultC, n.id, { html, text, files });
    try { n.lockbox = await pendingSeal; } finally { pendingSeal = null; }
    unlocked.html = html;
  } else {
    if (n.html === html) return;
    snapshot(n);
    n.html = html; n.text = text;
  }
  applyAutoTitle(n, text);
  touch(n); renderFoot();
}
function fitTitle() {
  const field = $('#title');
  if (!field.clientWidth) return;
  field.style.height = 'auto';
  field.style.height = field.scrollHeight + 'px';
}
let titleWidth;
new ResizeObserver(([entry]) => {
  if (entry.contentRect.width !== titleWidth) {
    titleWidth = entry.contentRect.width;
    fitTitle();
  }
}).observe($('#title'));
$('#title').addEventListener('input', e => {
  if (/[\r\n]/.test(e.target.value)) e.target.value = e.target.value.replace(/[\r\n]+/g, ' ');
  fitTitle();
  const n = items.get(sel); if (!n || n.deletedAt) return; if (!n.locked && Date.now() - (n.updatedAt || 0) > VERSION_GAP) snapshot(n); n.title = e.target.value; delete n.autoTitle; touch(n); renderCrumb(); renderTabs(); relinkTitles(n); clearTimeout(blT); blT = setTimeout(renderBacklinks, 700); });
let blT = null;
$('#title').addEventListener('beforeinput', e => {
  if (!e.isComposing && ['insertLineBreak', 'insertParagraph'].includes(e.inputType)) { e.preventDefault(); body.focus(); }
});
$('#title').addEventListener('keydown', e => { if (!e.isComposing && e.key === 'Enter') { e.preventDefault(); body.focus(); } });

function setSaving(on) { if (on) paintSync(latestSync); else void refreshSyncBadge(); const el = $('#savestate'); if (!el) return; if (saveFails && on !== 'failed' && dirty.size) on = 'failed'; el.textContent = on === 'failed' ? 'Not saved' : on ? 'Saving…' : savedText(); el.classList.toggle('unsaved', on === 'failed'); }
// Under a note: Saved. On an iPhone, where the sidebar is out of sight, also whether it has gone on to iCloud.
const savedText = () => !PHONE ? 'Saved' : cloudCalm ? $('#cloudNotice').textContent : /^(Offline|Sync paused)$/.test($('#cloudNotice').textContent) ? 'Saved · ' + $('#cloudNotice').textContent : 'Saved';
function renderCrumb() {
  const n = items.get(sel); if (!n) return;
  // The notebook's whole path, so a note in a sub-notebook shows where it sits: Work › Projects › Launch.
  // Each part is a button that opens that notebook, or the view the note belongs to.
  const nb = n.notebooks.map(id => items.get(id)).find(x => x?.type === 'notebook');
  const path = []; for (let x = nb, i = 0; x && i < 64; x = items.get(x.parentId), i++) path.unshift(x);
  const seg = (label, attrs) => `<button type="button" class="cseg" ${attrs}>${esc(label)}</button>`;
  const h = n.deletedAt ? `${ic('trash', 'currentColor', 13)} ${seg('In Trash', 'data-cview="trash"')}`
    : nb ? `${ic('folder', 'currentColor', 13)} ${path.map(x => seg(x.title || 'Untitled', `data-cnb="${esc(x.id)}"`)).join('<span class="csep">›</span>')}`
    : n.daily ? `${ic('cal', 'currentColor', 13)} ${seg('Daily Notes', 'data-cview="daily"')}`
    : n.period ? `${ic('cal', 'currentColor', 13)} ${esc(PERIODS[n.period].label)} Notes`
    : `${ic('notes', 'currentColor', 13)} ${seg('Notes', 'data-cview="notes"')}`;
  $('#crumb').innerHTML = h; const pc = $('#phcrumb'); if (pc) pc.innerHTML = h;
}
// A tap on the path opens that notebook (or view), with the note still selected when it's in the list.
async function crumbClick(e) {
  const b = e.target.closest('.cseg'); if (!b) return;
  e.preventDefault();
  const v = b.dataset.cnb ? { kind: 'notebook', id: b.dataset.cnb } : { kind: b.dataset.cview };
  if (v.kind === 'notebook' && items.get(v.id)?.type !== 'notebook') return;
  const keep = sel;
  await go(v);
  if (PHONE) $('#app').classList.remove('editing');
  // On the Mac the note stays open beside the list, even when it sits in a sub-notebook of the one opened.
  else if (!sel && items.has(keep)) { sel = keep; renderEditor(); $('#app').classList.add('editing'); }
}
$('#crumb').addEventListener('click', crumbClick);
function renderFoot() {
  const n = items.get(sel); if (!n) return;
  const words = n.locked ? (openLocked ? (htmlText(openLocked.html).match(/\S+/g) || []).length : null) : ((n.text || '').match(/\S+/g) || []).length;
  $('#edfoot').innerHTML = `${words != null ? `<span>${words} word${words === 1 ? '' : 's'}</span>` : ''}<span>Edited ${esc(rel(n.updatedAt))}</span><span class="ok" title="${n.locked ? 'Locked with your password and your vault password' : 'Locked with your password'}">${ic(n.locked ? 'lock' : 'shield', 'var(--green)', 12)}${n.locked ? 'Vault encrypted' : 'Encrypted'}</span><span id="savestate"${PHONE ? ' role="button" tabindex="0" aria-label="Sync details"' : ''}${saveFails && dirty.size ? ' class="unsaved"' : ''}>${saveFails && dirty.size ? 'Not saved' : dirty.size || bodyTimer ? 'Saving…' : savedText()}</span>`;
}
function renderEditorIcons() {
  const n = items.get(sel); if (!n) return;
  const ib = (id, icon, label, on) => `<button class="ib${on ? ' on' : ''}" data-act="${id}" title="${label}" aria-label="${label}" aria-pressed="${!!on}">${icon}</button>`;
  $('#edicons').innerHTML = n.deletedAt
    ? `<button class="pill" data-act="restore">${ic('restore', 'currentColor', 13)}Restore</button><button class="pill" data-act="purge" style="color:var(--red)">Delete Forever</button>`
    : ib('notebook', ic('folder'), 'Notebooks') + ib('color', n.color ? `<span class="dot" style="background:${colorHex(n.color)};width:13px;height:13px"></span>` : ic('palette'), 'Color') + ib('remind', ic('bell'), 'Remind Me') + ib('fav', ic('star', n.favorite ? 'var(--yellow)' : 'currentColor', 16, n.favorite), n.favorite ? 'Remove from Shortcuts' : 'Add to Shortcuts', n.favorite) + ib('lock', ic(n.locked ? (vaultC ? 'unlock' : 'lock') : 'lock', n.locked ? 'var(--blue)' : 'currentColor'), n.locked ? 'Locked Note Options' : 'Lock in Vault', n.locked) + ib('tpl', ic('tpl'), 'Insert Template') + ib('share', ic('share'), 'Send a Copy') + ib('more', ic('more'), 'More');
}
// Personal builds only. Display on demand, never save metrics with journal records.
const garminBridge = () => window.webkit?.messageHandlers?.folioGarmin;
const garminCall = (op, date = '') => garminBridge().postMessage({op, date, library:settings().id});
async function setupGarmin(button, status) {
  if (!button) return;
  let connected;
  const update = message => {
    status.textContent = message || (connected ? 'Connected on this device. Open a daily note and tap Garmin.' : 'Personal API · This device only');
    button.disabled = false;
    button.textContent = connected ? 'Disconnect' : 'Connect';
  };
  try { connected = await garminCall('status'); update(); }
  catch { button.textContent = 'Unavailable'; return; }
  button.onclick = async () => {
    button.disabled = true;
    try {
      const result = await garminCall(connected ? 'disconnect' : 'connect');
      if (result?.error) return update({
        format:'Paste only the personal API key, without a prefix or spaces.',
        auth:'Garmin rejected the key. Check that it is current and complete.',
        limit:'Garmin request limit reached. Try again later.',
        response:'Garmin returned an unexpected sign-in response.',
        network:'Could not reach Garmin. Check your connection and retry.',
        storage:'Garmin accepted the key, but Keychain could not save it. Unlock Keychain and retry.'
      }[result.error] || 'Garmin could not complete sign-in. Try again later.');
      connected = result === true;
      if (cipher && items.get(sel)) renderMeta();
      update();
    } catch {
      update(connected ? 'Could not remove the Garmin key.' : 'Could not open the Garmin connection. Try again.');
    }
  };
}
async function showGarmin(button, date) {
  const session = cipher;
  button.disabled = true;
  button.textContent = 'Loading Garmin…';
  try {
    const data = await garminCall('day',date);
    if (!button.isConnected || !cipher || session !== cipher) return;
    if (data.error) return toast(data.error === 'limit' ? 'Garmin request limit reached. Try again later.' : 'Reconnect Garmin in Settings → Data.');
    const lines = [];
    for (const label of ['Sleep','Sleep score','Body Battery at wake','Resting heart rate','Overnight HRV','Average stress','Steps','Workouts']) {
      const value = data.metrics[label];
      if (!Number.isSafeInteger(value) || value < 0) continue;
      const units = {'Resting heart rate':' bpm','Overnight HRV':' ms'};
      const formatted = label === 'Sleep' ? Math.floor(value/3600)+'h '+Math.floor(value/60%60)+'m' : value.toLocaleString()+(units[label] || '');
      lines.push('<div><dt>'+esc(label)+'</dt><dd>'+esc(formatted)+'</dd></div>');
    }
    const [year, month, day] = date.split('-');
    dialog({title:'Garmin · '+[month,day,year].join('-'),html:lines.length ? '<dl class="garminStats">'+lines.join('')+'</dl>' : '',text:data.partial ? 'Some metrics could not be loaded.' : lines.length ? '' : 'No Garmin data for this day.',ok:'Done',cancel:null});
  } catch {
    if (button.isConnected && cipher === session) toast('Could not load Garmin data. Try again later.');
  } finally { button.disabled = false; button.textContent = 'Garmin'; }
}
function renderMeta() {
  const n = items.get(sel); if (!n) return;
  const ro = !!n.deletedAt;
  // The notebook shows in the bar above the note, so only tags and reminders go under the title.
  let h = '';
  h += n.tags.map(id => items.get(id)).filter(Boolean).map(t => `<span class="chip"><span class="cn">#${esc(t.title)}</span>${ro ? '' : `<button data-rmtag="${esc(t.id)}" aria-label="Remove tag ${esc(t.title)}">${ic('x', 'currentColor', 12)}</button>`}</span>`).join('');
  for (const r of all('reminder')) if (r.noteId === n.id && !r.done) h += reminderTime(r, true);
  if (!ro) h += `<input id="tagin" list="taglist" placeholder="+ Add tag" aria-label="Add tag">`;
  $('#meta').innerHTML = h; renderCycleLog(); renderSyncBar();
  if (garminBridge() && cipher && !ro && !n.locked && /^\d{4}-\d{2}-\d{2}$/.test(n.daily) && n.daily <= dayKey(new Date())) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip'; b.textContent = 'Garmin'; b.style.display = "none";
    b.onclick = () => showGarmin(b,n.daily);
    $('#meta').prepend(b);
    garminCall('status').then(connected => { if (connected) b.style.display = ""; }).catch(() => b.remove());
  }
  $('#taglist').innerHTML = all('tag').map(t => `<option value="${esc(t.title)}">`).join('');
  const ti = $('#tagin');
  if (ti) ti.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); const v = ti.value.trim(); if (!v) return; const t = tagByName(v); if (!n.tags.includes(t.id)) { n.tags.push(t.id); touch(n); } renderMeta(); renderSide(); $('#tagin').focus(); }
    if (e.key === 'Backspace' && !ti.value && n.tags.length) { n.tags.pop(); touch(n); renderMeta(); renderSide(); $('#tagin').focus(); }
  });
}
$('#meta').addEventListener('click', e => {
  const chip = e.target.closest('[data-reminder]');
  if (chip) {
    const reminder = items.get(chip.dataset.reminder);
    if (reminder?.noteId === sel) editReminder(reminder);
    return;
  }
  const n = items.get(sel); const b = e.target.closest('[data-rmtag]');
  if (b) { n.tags = n.tags.filter(x => x !== b.dataset.rmtag); touch(n); renderMeta(); renderSide(); }
});

function renderEditor() {
  if (shownNote !== sel) { shownNote = sel; void sendEdits(); }
  renderTabs();
  const n = sel && items.get(sel);
  closeSlash();
  focusButton.hidden = PHONE || !n || !!n.deletedAt || !!(n.locked && !(openLocked?.id === n.id && vaultC));
  if (focusButton.hidden && $('#app').classList.contains('writing')) writingMode(false);
  renderPeriodBar(n);
  renderJournal(true);
  $('#edempty').classList.toggle('hidden', !!n); $('#edmain').classList.toggle('hidden', !n);
  $('#edbar .vsep').classList.toggle('hidden', !n);
  if (!n) { loadedId = null; $('#crumb').innerHTML = ''; $('#edicons').innerHTML = ''; $('#app').classList.remove('editing'); return; }
  const ro = !!n.deletedAt || !!(n.locked && openLocked?.id === n.id && openLocked.readOnly);
  $('#title').value = n.title; $('#title').readOnly = ro;
  $('#title').placeholder = (!n.daily && !n.period && autoTitle(n, '')) || 'Title';
  fitTitle();
  renderCrumb(); renderEditorIcons(); renderMeta();
  const ln = $('#lockednote'), content = $('#edcontent');
  if (n.locked && !(openLocked?.id === n.id && vaultC)) {
    ln.classList.remove('hidden'); content.classList.add('hidden'); $('#tb').classList.add('hidden'); body.innerHTML = ''; loadedId = null; renderBacklinks();
    if (vaultC) { openLockedNote(n); return; }
    ln.innerHTML = `<div class="glyph">${ic('lock', 'currentColor', 24)}</div><h2>This note is locked</h2><p>It is sealed with your vault key on top of your app key.</p><button class="btn primary" id="openvault">Unlock vault</button>`;
    $('#openvault').onclick = async () => { if (await ensureVault('Enter your vault password to open this note.')) openLockedNote(n); };
    renderFoot(); return;
  }
  ln.classList.add('hidden'); content.classList.remove('hidden'); $('#tb').classList.remove('hidden');
  // Only reload the editor when a different note is shown, so pending edits and the caret survive re-renders.
  if (loadedId !== n.id) { body.innerHTML = clean(n.locked ? openLocked.html : n.html); loadedId = n.id; applyFolds(); }
  hydrate();
  body.contentEditable = ro ? 'false' : 'true'; $('#tb').classList.toggle('hidden', ro);
  renderBacklinks(); renderFoot();
}
// Older editors re-seal just html/text. Give attachment-bearing boxes a
// separate authenticated context so those clients cannot silently drop files.
async function sealVaultBody(key, id, data) {
  if (!data.files?.length) return C.sealJSON(key, data, C.lockAD(id));
  const box = await C.sealJSON(key, data, C.lockAD('files:v1:' + id));
  return {...box, filesVersion:1};
}
function openVaultBody(key, id, box) {
  return C.openJSON(key, box, C.lockAD(box.filesVersion === 1 ? 'files:v1:' + id : id));
}
function noteFile(id, n) {
  if (!n?.locked) return items.get(id);
  if (vaultC && openLocked?.id === n.id) return openLocked.files.find(f => f.id === id);
}
const b64Size = s => s.length % 4 ? -1 : s.length / 4 * 3 - (s.endsWith('==') ? 2 : s.endsWith('=') ? 1 : 0);
function requiredFiles(html, lookup) {
  return fileRefsIn(html).map(id => {
    const f = lookup(id);
    if (f?.type !== 'file' || typeof f.data !== 'string' || b64Size(f.data) !== f.size)
      throw Error('An attachment is missing or damaged. Check sync and try again.');
    return f;
  });
}
// The same for notes outside the vault, whose files may still be on disk.
async function loadFiles(html, lookup = fullItem) {
  const got = new Map();
  for (const id of fileRefsIn(html)) got.set(id, await lookup(id));
  return requiredFiles(html, id => got.get(id));
}
const noteData = async (id, n) => n?.locked ? noteFile(id, n) : fullItem(id);
// Commit the sealed copy before removing any ordinary file or history record.
// fileRefs marks an incomplete migration so a failed write can be retried.
async function sealNote(n, d, key, keepDate = false) {
  const edited = n.updatedAt;
  const hist = all('version').filter(v => v.noteId === n.id);
  const ids = new Set([...fileRefsIn(d.html), ...hist.flatMap(v => v.stub ? v.fileRefs : fileRefsIn(v.html))]);
  const shared = () => ids.size > 0 && [...items.values()].some(o => o !== n && !hist.includes(o) &&
    [...fileRefsIn(o.html), ...(o.fileRefs || []), ...(o.syncOthers || []).flatMap(v => fileRefsIn(v.html))].some(id => ids.has(id)));
  if (shared() || n.syncOthers?.length) throw Error('Resolve conflicting versions or shared attachments before securing this note.');
  const old = n.lockbox, html = n.html;
  const files = await loadFiles(d.html, id => d.files?.find(f => f.id === id) || fullItem(id));
  const box = await sealVaultBody(key, n.id, { html:d.html, text:d.text, files });
  if (!key || vaultC !== key || items.get(n.id) !== n || old !== n.lockbox || html !== n.html ||
      (sel === n.id && loadedId === n.id && !n.locked && clean(body.innerHTML) !== html))
    throw Error('Note changed. Try locking again.');
  Object.assign(n, {lockbox:box, locked:true, html:'', text:'', fileRefs:[...ids]});
  lockedTitle(n); touch(n); if (keepDate) n.updatedAt = edited;
  if (sel === n.id) { openLocked = null; loadedId = null; body.innerHTML = ""; $("#edcontent").classList.add("hidden"); }
  if (!await flush() || items.get(n.id) !== n || n.lockbox !== box) throw Error('Lock incomplete. Check storage and reopen the note.');
  if (shared() || n.syncOthers?.length) throw Error('A shared file changed while locking. Resolve the conflict and reopen.');
  hist.forEach(v => removeItem(v.id));
  for (const id of ids) if (items.get(id)?.type === 'file') removeItem(id);
  if (!await flush()) throw Error('Attachment protection pending. Check storage and retry.');
  if (items.get(n.id) !== n || n.lockbox !== box) throw Error('Note changed during lock. Reopen it.');
  delete n.fileRefs; save(n);
  if (!await flush()) throw Error('Lock save pending. Check storage and retry.');
  return files;
}
async function openLockedNote(n) {
  const key = vaultC;
  try {
    const d = await openVaultBody(key, n.id, n.lockbox);
    if (key !== vaultC || sel !== n.id || items.get(n.id) !== n || !n.locked) return;
    if (n.fileRefs?.length || (!d.files && fileRefsIn(d.html).length)) {
      try { d.files = await sealNote(n, d, key); }
      catch (e) {
        if (vaultC !== key || items.get(n.id) !== n || !n.locked || sel !== n.id) return;
        // Leave the original protected body available even when migration is incomplete.
        d.files ||= (await Promise.all(fileRefsIn(d.html).map(fullItem))).filter(f => f?.type === 'file');
        if (vaultC !== key || items.get(n.id) !== n) return;
        d.readOnly = true;
        toast(e.message + ' This note is read only until protection finishes.');
      }
    }
    if (vaultC !== key || sel !== n.id || !n.locked) return;
    openLocked = { id: n.id, html: clean(d.html), files:d.files || [], readOnly:d.readOnly }; renderEditor();
  }
  catch { toast("This locked note couldn't be decrypted."); }
}

$('#edicons').addEventListener('click', async e => {
  const b = e.target.closest('[data-act]'); if (!b) return; const n = items.get(sel); if (!n) return;
  const act = b.dataset.act;
  if (act === 'fav') { n.favorite = !n.favorite; touch(n); renderEditorIcons(); renderSide(); renderList(); }
  else if (act === 'pin') { n.pinned = !n.pinned; touch(n); renderEditorIcons(); }
  else if (act === 'restore') { n.deletedAt = null; save(n); renderAll(); toast('Restored'); }
  else if (act === 'purge') { const v = await dialog({ title: 'Delete Forever?', text: 'This note will be gone for good.', ok: 'Delete', danger: true }); if (v) { purge(n.id); sel = null; renderAll(); } }
  else if (act === 'color') menu(b, [{ colors: true, value: n.color, pick: c => { n.color = c; touch(n); renderAll(); } }]);
  else if (act === 'remind') editReminder(null, n.id);
  else if (act === 'notebook') {
    const nbs = all('notebook').sort(byTitle);
    menu(b, [...nbs.map(nb => ({ label: nb.title, check: n.notebooks.includes(nb.id), act: () => { n.notebooks = n.notebooks.includes(nb.id) ? n.notebooks.filter(x => x !== nb.id) : [...n.notebooks, nb.id]; touch(n); renderMeta(); renderCrumb(); renderSide(); } })), ...(nbs.length ? ['-'] : []), { label: 'New Notebook…', act: async () => { const v = await dialog({ title: 'New Notebook', fields: [{ id: 't', label: 'Name' }], ok: 'Create' }); if (v?.t.trim()) { const nb = { id: C.uid(), type: 'notebook', title: v.t.trim(), parentId: null, createdAt: Date.now() }; save(nb); n.notebooks.push(nb.id); touch(n); renderAll(); } } }]);
  }
  else if (act === 'lock') lockMenu(b, n);
  else if (act === 'more') noteMenu(b);
  else if (act === 'tpl') templateMenu(b, insertTemplate);
  else if (act === 'share') sendCopy(n);
});
// Takes a note out of the vault. Its files become ordinary encrypted attachments again.
async function unsealNote(n, keepDate = false) {
  if (!await flush()) throw Error('Save pending changes before removing the lock.');
  const key = vaultC, session = cipher, box = n.lockbox, stamp = lastSave.get(n.id);
  const unchanged = () => key && key === vaultC && session === cipher && items.get(n.id) === n &&
    n.locked && n.lockbox === box && lastSave.get(n.id) === stamp && !dirty.has(n.id);
  if (!unchanged()) return false;
  const [prior] = await store.some([n.id]);
  const disk = prior && await C.openJSON(session, prior, C.itemAD(n.id));
  if (!disk?.locked || disk.lockbox?.c !== box.c || disk.lockbox?.n !== box.n || !unchanged()) return false;
  const d = await openVaultBody(key, n.id, box);
  const files = await loadFiles(d.html, id => d.files?.find(x => x.id === id) || fullItem(id));
  const ids = new Map(), copies = files.map(f => {
    const id = C.uid(); ids.set(f.id, id); return { ...f, id };
  });
  const html = clean(d.html).replace(/data-file="([\w-]+)"/g, (_, id) => 'data-file="' + ids.get(id) + '"');
  const next = { ...n, html, text:d.text, locked:false, updatedAt:keepDate ? n.updatedAt : Date.now() };
  delete next.lockbox; delete next.fileRefs;
  // Prepare sealed records off the live map. Only publish them after one durable transaction.
  const records = [];
  for (const obj of [...copies, next]) {
    if (!unchanged()) return false;
    records.push({ id:obj.id, ...await C.sealJSON(session, obj, C.itemAD(obj.id)) });
  }
  if (!unchanged()) return false;
  await store.replaceLocked(n.id, prior.n, records);
  if (session !== cipher || items.get(n.id) !== n) return false;
  for (const f of copies) {
    items.set(f.id, slim(f)); lastSave.set(f.id, performance.now());
    if (lazy) remember(f);
  }
  if (copies.length && lazy) indexSoon();
  if (sel === n.id) { loadedId = null; openLocked = null; }
  Object.assign(n, next); delete n.lockbox; delete n.fileRefs;
  lastSave.set(n.id, performance.now()); edited = true; listEdits.add(n.id); queueList(true);
  if (cloudCalm) { cloudNotice('Syncing…', 'Saving to iCloud Drive', true); cloudSoon(3000); }
  return true;
}
/** Locks or unlocks many notes with one vault password. Each note is finished before the next, so stopping is safe. */
async function lockSeveral(list, lock) {
  await commitBody();
  const todo = list.filter(n => items.get(n.id) === n && !n.deletedAt && !!n.locked !== lock).map(n => n.id), many = countOf(todo.length, 'note');
  if (!todo.length) return toast(lock ? 'There are no unlocked notes there.' : 'There are no locked notes there.');
  const them = todo.length === 1 ? 'it' : 'them';
  if (!await dialog({ title: `${lock ? 'Lock' : 'Remove Lock From'} ${countOf(todo.length, 'Note')}?`, ok: lock ? 'Lock' : 'Remove Lock',
    text: lock ? `You'll need your vault password to open ${them}. Earlier versions of ${todo.length === 1 ? 'this note' : 'these notes'} are deleted, and Markdown exports leave ${them} out.`
      : `${todo.length === 1 ? 'It opens' : 'They open'} without your vault password again. Alcove still keeps ${them} encrypted.` })) return;
  if (!await ensureVault(`Enter your vault password to ${lock ? 'lock' : 'unlock'} ${many}.`)) return;
  const session = cipher, key = vaultC, failed = [];
  let done = 0, stopped = false, box = null;
  void dialog({ title: lock ? 'Locking Notes' : 'Removing Locks', text: `0 of ${todo.length}`, ok: null, cancel: 'Stop', stay: true, onOpen: f => { box = f; f.querySelector('p').setAttribute('role', 'status'); } }).then(() => { stopped = true; });
  for (const id of todo) {
    if (stopped || cipher !== session || vaultC !== key) break;
    const n = items.get(id);
    armVault(); lastActive = Date.now(); // working isn't being away
    if (n && !n.deletedAt && !!n.locked !== lock) {
      try {
        if (lock) await sealNote(n, n, key, true); else if (!await unsealNote(n, true)) throw Error('Note changed. Try again.');
        if (unsaved > 16e6 && !await flush()) throw Error('Not saved yet. Check storage.');
        done++;
      } catch (e) { failed.push([n.title || 'Untitled', String(e?.message || e || 'Save failed.')]); }
    }
    box.querySelector('p').textContent = `${done + failed.length} of ${todo.length}`;
    await new Promise(r => setTimeout(r)); // lets Stop and the count through
  }
  if (cipher !== session) return;
  const cut = vaultC !== key ? ' The vault locked before the rest.' : '';
  box.close(); const saved = await flush(); loadedId = null; renderAll();
  if (!saved) return toast('Some changes are still waiting to save. Check storage and retry.');
  const said = `${lock ? 'Locked' : 'Removed the lock from'} ${countOf(done, 'note')}.${cut}`;
  if (!failed.length) return toast(said);
  await dialog({ title: `${countOf(failed.length, 'Note')} Couldn't Be ${lock ? 'Locked' : 'Unlocked'}`, html: `<p>${esc(said)}</p><div class="lost"><ul>${failed.slice(0, 200).map(([a, b]) => `<li><b>${esc(a)}</b><span>${esc(b)}</span></li>`).join('')}</ul></div>`, ok: 'OK', cancel: null });
}
async function lockMenu(anchor, n) {
  if (!n.locked) {
    await commitBody();
    if (!(await ensureVault('Enter your vault password to lock this note.'))) return;
    await commitBody();
    const key = vaultC, html = n.html;
    try {
      const files = await sealNote(n, n, key);
      if (key === vaultC && n.locked && sel === n.id) openLocked = { id:n.id, html, files };
      renderEditor(); toast(files.length ? 'Note and files locked. Earlier versions cleared. Update Alcove on every device to open these files.' : 'Note locked. Earlier versions cleared.');
    } catch (e) { toast(e.message); }
    return;
  }
  menu(anchor, [
    vaultC ? { label: 'Lock Vault Now', icon: ic('lock', 'currentColor', 14), act: async () => { await commitBody(); lockVault(); } } : { label: 'Unlock Vault', icon: ic('unlock', 'currentColor', 14), act: async () => { if (await ensureVault()) openLockedNote(n); } },
    { label: 'Remove Lock', act: async () => {
      if (!(await ensureVault('Enter your vault password to remove the lock.'))) return;
      await commitBody();
      const busy = document.createElement('dialog');
      busy.textContent = 'Removing lock…'; busy.oncancel = e => e.preventDefault();
      document.body.append(busy); busy.showModal();
      try {
        if (!await unsealNote(n)) return toast('Note changed. Reopen it and try again.');
        renderEditor(); toast('Lock removed');
      } catch { toast('Could not remove the lock. Check storage and your app version, then retry.'); }
      finally { busy.remove(); }
    } }
  ]);
}
async function noteMenu(anchor, prev, extra = []) {
  const n = items.get(sel); if (!n) return;
  if (n.deletedAt) return menu(anchor, [{ label: 'Restore', act: () => { n.deletedAt = null; save(n); renderAll(); } }, { label: 'Delete Forever', danger: true, act: () => { purge(n.id); sel = null; renderAll(); } }]);
  const locked = n.locked && !(openLocked?.id === n.id);
  menu(anchor, [...extra,
    ...(prev && prev !== n.id && items.has(prev) ? [{ label: 'Open in New Tab', act: () => { const i = tabs.indexOf(n.id); if (i >= 0 && !tabs.includes(prev)) tabs[i] = prev; tabs = tabs.filter(x => x !== n.id); tabs.push(n.id); act = tabs.length - 1; renderEditor(); renderList(); } }, '-'] : []),
    { label: n.pinned ? 'Unpin' : 'Pin to Top', act: () => { n.pinned = !n.pinned; touch(n); renderAll(); } },
    { label: n.favorite ? 'Remove from Shortcuts' : 'Add to Shortcuts', act: () => { n.favorite = !n.favorite; touch(n); renderAll(); } },
    { label: 'Duplicate', act: () => duplicateNote(n) },
    { label: 'Select Notes…', act: () => startPicking(n.id) },
    { label: n.locked ? 'Remove Lock…' : 'Lock Note…', icon: ic(n.locked ? 'unlock' : 'lock', 'currentColor', 14), act: () => lockSeveral([n], !n.locked) },
    '-',
    ...(n.locked ? [] : [{ label: 'Version History…', icon: ic('history', 'currentColor', 14), act: () => showHistory(n) }]),
    ...(locked ? [] : [{ label: 'Link to Note…', icon: ic('link', 'currentColor', 14), act: () => openLinkPicker(false) }]),
    ...(n.locked ? [] : [{ label: 'Attach File…', icon: ic('clip', 'currentColor', 14), act: pickAttachment }]),
    '-',
    ...(locked ? [] : [
      { label: 'Send a Copy…', icon: ic('share', 'currentColor', 14), act: () => sendCopy(n) },
      { label: 'Export as Web Page…', icon: ic('dl', 'currentColor', 14), act: () => exportWebPage(n) },
      { label: 'Export as Markdown', icon: ic('dl', 'currentColor', 14), act: () => exportNote(n, 'md') },
      { label: 'Export as HTML', icon: ic('dl', 'currentColor', 14), act: () => exportNote(n, 'html') },
      { label: 'Export as Plain Text', icon: ic('dl', 'currentColor', 14), act: () => exportNote(n, 'txt') },
      { label: 'Copy as Markdown', icon: ic('copy', 'currentColor', 14), act: async () => { try { await navigator.clipboard.writeText(noteMD(n)); toast('Copied'); } catch { showText('Markdown', noteMD(n)); } } },
      '-']),
    { label: 'Move to Trash', danger: true, act: () => trashNote(n) }
  ]);
}

// ---------- export / backup ----------
function htmlOf(n) { return n.locked ? (openLocked?.id === n.id ? openLocked.html : '') : n.html; }
function toMD(html, paths = new Map()) {
  const d = new DOMParser().parseFromString(clean(html), 'text/html');
  const walk = (node, ind = '') => {
    let o = '';
    for (const c of node.childNodes) {
      if (c.nodeType === 3) { o += c.textContent; continue; }
      if (c.nodeType !== 1) continue;
      const t = c.tagName, inner = () => walk(c, ind);
      if (/^H[1-3]$/.test(t)) o += '\n' + '#'.repeat(+t[1]) + ' ' + inner().trim() + '\n\n';
      else if (t === 'P' || t === 'DIV') o += inner() + '\n\n';
      else if (t === 'BR') o += '\n';
      else if (t === 'B' || t === 'STRONG') o += '**' + inner() + '**';
      else if (t === 'I' || t === 'EM') o += '_' + inner() + '_';
      else if (t === 'S' || t === 'DEL' || t === 'STRIKE') o += '~~' + inner() + '~~';
      else if (t === 'MARK') o += '==' + inner() + '==';
      else if (t === 'TABLE') {
        const rows = [...c.querySelectorAll('tr')].map(r => [...r.children].map(x => walk(x).trim().replace(/\s*\n+\s*/g, ' ').replace(/\|/g, '\\|'))), wide = Math.max(0, ...rows.map(r => r.length));
        const line = r => '| ' + Array.from({ length: wide }, (_, k) => r[k] || ' ').join(' | ') + ' |\n';
        if (rows.length) o += '\n' + line(rows[0]) + '|' + ' --- |'.repeat(wide) + '\n' + rows.slice(1).map(line).join('') + '\n';
      }
      else if (t === 'CODE') o += '`' + c.textContent + '`';
      else if (t === 'PRE') o += '\n```\n' + c.textContent.replace(/\n$/, '') + '\n```\n\n';
      else if (t === 'BLOCKQUOTE') o += inner().trim().split('\n').map(l => '> ' + l).join('\n') + '\n\n';
      else if (t === 'A' && c.classList.contains('wikilink')) o += `[[${items.get(c.dataset.note)?.title || c.textContent}]]`;
      else if (t === 'A' && c.classList.contains('attach')) o += `[${c.textContent.trim().replace(/[\[\]\n]/g,' ')}](${paths.get(c.dataset.file) || encodeURI(items.get(c.dataset.file)?.name || c.textContent.trim())})`;
      else if (t === 'IMG') o += `![${(c.getAttribute('alt') || '').replace(/[\[\]\n]/g,' ')}](${paths.get(c.dataset.file) || encodeURI(items.get(c.dataset.file)?.name || 'picture')})`;
      else if (t === 'A') o += `[${inner()}](${c.getAttribute('href') || ''})`;
      else if (t === 'HR') o += '\n---\n\n';
      else if (t === 'UL' || t === 'OL') {
        let i = 1;
        for (const li of c.children) {
          if (li.tagName !== 'LI') continue;
          const box = li.dataset.checked === 'true' ? '[x] ' : '[ ] ';
          const mark = c.classList.contains('checklist') ? (t === 'OL' ? (i++) + '. ' : '- ') + box : t === 'OL' ? (i++) + '. ' : '- ';
          o += ind + mark + walk(li, ind + '  ').trim() + '\n';
        }
        o += ind ? '' : '\n';
      } else o += inner();
    }
    return o;
  };
  return walk(d.body).replace(/\n{3,}/g, '\n\n').trim();
}
const noteMD = n => `# ${n.title || 'Untitled'}\n\n${toMD(htmlOf(n))}\n`;
const fname = n => (n.title || 'Untitled').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 80);
async function exportNote(n, kind) {
  await commitBody();
  if (!n || n.locked) return toast('Use a password-protected web page for vault notes.');
  if (fileRefsIn(n.html).some(id => items.get(id)?.type !== 'file')) return toast('An attachment is missing or damaged. Check sync and try again.');
  if (kind === 'md' && fileRefsIn(n.html).length) return portableZip([n]);
  if (kind === 'txt' && fileRefsIn(n.html).length && !await dialog({title:'Text only?',text:'This leaves out attachments. Choose Markdown ZIP to keep them.',ok:'Text Only'})) return;
  if (n.locked || items.get(n.id) !== n) return;
  if (kind === 'md') return saveFile(fname(n) + '.md', noteMD(n));
  if (kind === 'txt') return saveFile(fname(n) + '.txt', (n.title || 'Untitled') + '\n\n' + new DOMParser().parseFromString(clean(htmlOf(n)), 'text/html').body.innerText);
  let page; try { page = await embedFiles(clean(htmlOf(n)), n); } catch (e) { return toast(e.message); }
  if (n.locked || items.get(n.id) !== n) return;
  return saveFile(fname(n) + '.html', `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(n.title || 'Untitled')}</title></head><body><h1>${esc(n.title || 'Untitled')}</h1>${page}</body></html>`);
}

// ---------- web page export ----------
// The note is sealed in the page with AES-256-GCM under a PBKDF2-SHA256 key (600,000 iterations) when it has a password, using the browser's WebCrypto.
// The page's own script is pinned by hash in its content security policy, so nothing inside the note can run.
const LEAF_AAD = 'folio-leaflet-v1', LEAF_ITER = 600000;
const LEAF_JS = `(function(){var d=JSON.parse(document.getElementById("d").textContent),m=document.getElementById("m"),te=new TextEncoder();
function show(t,h,x){document.title=t||"Untitled";m.innerHTML="<h1></h1><article></article>";m.querySelector("h1").textContent=t||"Untitled";m.querySelector("article").innerHTML=h;if(x){var f=document.createElement("p");f.className="exp";f.textContent="This page stops opening on "+new Date(x).toLocaleString();m.appendChild(f)}}
function gone(){m.innerHTML="<div class=\\"box\\"><h2>This page has expired</h2><p>Ask the sender to share the note again.</p></div>"}
if(d.exp&&Date.now()>d.exp)return gone();
if(d.kind==="plain")return show(d.title,d.html,d.exp);
var b=function(s){return Uint8Array.from(atob(s),function(c){return c.charCodeAt(0)})};
m.innerHTML="<form class=\\"box\\" id=\\"f\\"><h2>This note is protected</h2><p>Enter the password the sender gave you.</p><input id=\\"p\\" type=\\"password\\" autocomplete=\\"off\\" aria-label=\\"Password\\"><button>Open</button><p class=\\"err\\" id=\\"e\\"></p></form>";
document.getElementById("p").focus();
document.getElementById("f").addEventListener("submit",async function(ev){ev.preventDefault();var e=document.getElementById("e"),btn=this.querySelector("button");e.textContent="";btn.disabled=true;btn.textContent="Opening…";
try{var k=await crypto.subtle.importKey("raw",te.encode(document.getElementById("p").value),"PBKDF2",false,["deriveKey"]);
var key=await crypto.subtle.deriveKey({name:"PBKDF2",hash:"SHA-256",salt:b(d.salt),iterations:d.iter},k,{name:"AES-GCM",length:256},false,["decrypt"]);
var pt=await crypto.subtle.decrypt({name:"AES-GCM",iv:b(d.iv),additionalData:te.encode("folio-leaflet-v1")},key,b(d.ct));
var o=JSON.parse(new TextDecoder().decode(pt));if(o.exp&&Date.now()>o.exp)return gone();show(o.title,o.html,o.exp)}
catch(x){e.textContent=window.crypto&&crypto.subtle?"That password didn\\u2019t work.":"This browser can\\u2019t open protected notes. Try Safari or Chrome.";btn.disabled=false;btn.textContent="Open"}})})();`;
const LEAF_CSS = `:root{color-scheme:light dark;--bg:#fff;--ink:#1d1d1f;--ink2:#6e6e73;--line:rgba(0,0,0,.1);--blue:#4c56d0;--fill:#f2f2f4}
@media (prefers-color-scheme:dark){:root{--bg:#1c1c1e;--ink:#f2f2f4;--ink2:#a1a1a6;--line:rgba(255,255,255,.1);--fill:#2c2c2e;--blue:#9daaff}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 -apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",system-ui,sans-serif;-webkit-font-smoothing:antialiased}
main{max-width:720px;margin:0 auto;padding:56px 24px 40px}h1{font-size:30px;line-height:1.2;letter-spacing:-.02em;margin:0 0 20px}
h2{font-size:20px;margin:28px 0 8px}h3{font-size:17px;margin:22px 0 6px}a{color:var(--blue)}
blockquote{margin:14px 0;padding:2px 16px;border-left:3px solid var(--blue);color:var(--ink2)}code{background:var(--fill);padding:1px 5px;border-radius:5px;font:14px ui-monospace,SFMono-Regular,Menlo,monospace}
pre{background:var(--fill);padding:12px 14px;border-radius:8px;overflow:auto}pre code{background:none;padding:0}img{max-width:100%;border-radius:8px}hr{border:0;border-top:1px solid var(--line);margin:24px 0}
ul.checklist{list-style:none;padding-left:4px}ul.checklist li{position:relative;padding-left:28px}ul.checklist li::before{content:"";position:absolute;left:0;top:.3em;width:16px;height:16px;border:1.5px solid var(--ink2);border-radius:5px}
ul.checklist li[data-checked=true]{color:var(--ink2);text-decoration:line-through}ul.checklist li[data-checked=true]::before{background:#72737d;border-color:#72737d}
ol.checklist{list-style:none;padding-left:4px;counter-reset:goal}ol.checklist>li{position:relative;padding-left:calc(28px + 1.5em);counter-increment:goal}ol.checklist>li::before{content:"";position:absolute;left:0;top:.3em;width:16px;height:16px;border:1.5px solid var(--ink2);border-radius:5px}ol.checklist>li::after{content:counter(goal) ".";position:absolute;left:28px;top:0;color:var(--ink2)}ol.checklist>li[data-checked=true]::before{background:var(--blue);border-color:var(--blue);border-radius:50%}
.box{max-width:380px;margin:12vh auto 0;text-align:center}.box h2{margin:0 0 6px}.box p{color:var(--ink2);margin:0 0 18px;font-size:14px}
.box input{width:100%;font:inherit;padding:10px 12px;border:1px solid var(--line);border-radius:9px;background:var(--fill);color:var(--ink);outline:none}.box input:focus{border-color:var(--blue)}
.box button{margin-top:10px;width:100%;font:inherit;font-weight:600;padding:10px;border:0;border-radius:9px;background:var(--blue);color:#fff;cursor:pointer}.box button:disabled{opacity:.6}
.err{color:#f2455f!important;margin-top:10px!important}.exp{color:var(--ink2);font-size:13px;margin-top:32px}
table{border-collapse:collapse;margin:14px 0;display:block;overflow-x:auto}th,td{border:1px solid var(--line);padding:6px 10px;text-align:left;vertical-align:top}mark{background:#fff0a0;color:#1d1d1f}
footer{max-width:720px;margin:0 auto;padding:0 24px 40px;color:var(--ink2);font-size:12px}`;
const b64 = C.b64e;
async function leafletHTML(n, { pw, exp }) {
  if (n.locked && (!vaultC || openLocked?.id !== n.id || !pw || pw.length < 8)) throw Error('Open the vault and set an export password.');
  const te = new TextEncoder(), title = n.title || 'Untitled', html = await embedFiles(clean(htmlOf(n)), n);
  let data;
  if (pw) {
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const base = await crypto.subtle.importKey('raw', te.encode(pw), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: LEAF_ITER }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: te.encode(LEAF_AAD) }, key, te.encode(JSON.stringify({ title, html, exp }))));
    data = { v: 1, kind: 'pw', exp, iter: LEAF_ITER, salt: b64(salt), iv: b64(iv), ct: b64(ct) };
  } else data = { v: 1, kind: 'plain', exp, title, html };
  const hash = b64(new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode(LEAF_JS))));
  const json = JSON.stringify(data).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  const csp = `default-src 'none'; script-src 'sha256-${hash}'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'`;
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="${csp}"><meta name="robots" content="noindex"><title>${pw ? 'Protected Note' : esc(title)}</title><style>${LEAF_CSS}</style></head>
<body><main id="m"><noscript>Turn on JavaScript to read this note.</noscript></main><footer>Shared from Alcove${pw ? ' · encrypted, opened in your browser' : ''}</footer>
<script type="application/json" id="d">${json}</script>
<script>${LEAF_JS}</script></body></html>`;
}
// Export as Web Page: one self-contained page file holding a single note, with an optional password and expiry date.
async function exportWebPage(n) {
  if (!n || n.deletedAt) return;
  if (n.locked && openLocked?.id !== n.id) return toast('Open the vault to export this note.');
  await commitBody();
  const fields = [{ id: 'pw', label: n.locked ? 'Password (Required)' : 'Password (Optional)', type: 'password', placeholder: n.locked ? 'Use at least 8 characters' : 'Leave blank to let anyone with the file read it' }, { id: 'pw2', label: 'Confirm Password', type: 'password' }, { id: 'exp', label: 'Stops Opening', type: 'select', value: '0', options: EXPIRES.map(([value, label]) => ({ value, label })) }];
  fields.validate = v => n.locked && !v.pw ? "Set a password for this vault note." : v.pw && !crypto.subtle ? 'Passwords on web pages don’t work in this window yet. Leave the password blank.' : v.pw && v.pw.length < 8 ? 'Use at least 8 characters for the password.' : v.pw !== v.pw2 ? 'The passwords don’t match.' : null;
  const v = await dialog({ title: 'Export as Web Page', text: 'Alcove saves this note as one small web page file that opens in any browser. It’s a copy: later changes don’t reach it. With a password, the note inside is encrypted, so send the password a different way from the file.', fields, ok: 'Save Page' });
  if (!v) return;
  const exp = +v.exp ? Date.now() + +v.exp * 864e5 : 0;
  try { await saveFile(v.pw ? 'Protected Note.html' : fname(n)+'.html', await leafletHTML(n, { pw:v.pw, exp })); }
  catch (e) { toast(e.message); }
}
const EXPIRES = [['0', 'Never'], ['1', 'In 1 Day'], ['7', 'In 7 Days'], ['30', 'In 30 Days']];

// ---------- retired shared notes (Leaflets) ----------
// A leaflet was one note kept in a small sealed file in an iCloud Drive folder that two people shared. Leaflets are
// retired (see retireLeaflets below); this part only reads each one's file a last time before forgetting it.
const shareH = () => window.webkit?.messageHandlers?.folioShare;
async function shareCall(op, args = {}) { const h = shareH(); if (!h) throw new Error('Shared notes work in the Alcove Mac and iPhone apps.'); return h.postMessage({ op, ...args }); }
const shares = () => all('leaflet').filter(l => l.v === 2);
function cyrb53(str, seed = 0) {
  let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) { const ch = str.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}
// A fingerprint of the note as last sent or received, to tell whether it changed here since.
const shareSum = n => String(cyrb53((n.title || '') + '\n' + (n.html || '')));
const shareCiphers = new Map(), shareState = new Map();
let sharePassing = false, shareAgain = false, shareTimer = null;
async function shareCipher(l) { let c = shareCiphers.get(l.sid); if (!c) { c = await C.makeCipher(l.suite, C.b64d(l.key)); shareCiphers.set(l.sid, c); } return c; }
function shareForgetKeys() { clearTimeout(shareTimer); for (const c of shareCiphers.values()) c.wipe(); shareCiphers.clear(); shareState.clear(); }
async function shareFile(l, n, rev, base) {
  const box = await C.sealJSON(await shareCipher(l), { title: n.title || '', html: clean(n.html || ''), updatedAt: n.updatedAt }, C.shareAD(l.sid));
  return JSON.stringify({ app: 'Folio', kind: 'shared-note', format: 1, sid: l.sid, suite: l.suite, kdf: l.kdf, salt: l.salt, rev, base: base || null, t: Date.now(), box });
}
function parseShare(text) {
  let f; try { f = JSON.parse(text); } catch { return null; }
  if (!f || f.app !== 'Folio' || f.kind !== 'shared-note' || f.format !== 1 || typeof f.sid !== 'string' || typeof f.rev !== 'string' || typeof f.salt !== 'string' || !f.box?.c || !f.box?.n) return null;
  return C.shareParamsOK(f.suite, f.kdf) ? f : null;
}
async function openShareBox(c, f) { const d = await C.openJSON(c, f.box, C.shareAD(f.sid)); return { title: String(d.title || ''), html: clean(String(d.html || '')) }; }
function applyShared(n, d) {
  snapshot(n, true);
  n.title = d.title; n.html = d.html; n.text = htmlText(d.html); touch(n);
  if (sel === n.id) { loadedId = null; renderEditor(); }
}
function shareSoon(ms = 1500) { if (!shareH() || !cipher) return; clearTimeout(shareTimer); shareTimer = setTimeout(() => sharePass(), ms); }
async function sharePass(only) {
  if (!shareH() || !cipher) return;
  if (sharePassing) { shareAgain = true; return; }
  const list = shares().filter(l => !only || l.id === only); if (!list.length) return;
  sharePassing = true; let changed = false;
  try { for (const l of list) { if (!cipher) break; try { changed = (await shareOne(l)) || changed; } catch (e) { shareState.set(l.sid, { state: 'error', err: e?.message || String(e) }); changed = true; } } }
  finally { sharePassing = false; }
  if (changed && cipher) { renderMeta(); if (view.kind === 'leaflets') renderList(); }
  if (shareAgain) { shareAgain = false; shareSoon(200); }
}
// One shared note: read its file, take the other person's change, send ours, or stop for a choice when both changed.
async function shareOne(l) {
  const n = items.get(l.noteId), before = shareState.get(l.sid)?.state;
  const set = state => { shareState.set(l.sid, { state }); return before !== state; };
  if (!n || n.deletedAt) return set('gone');
  // A locked note's text lives only in the vault. Sending it would blank the other person's copy, and taking
  // their change would store it outside the vault, so a shared note that got locked (by an older version) waits.
  if (n.locked) return set('locked');
  if (sel === n.id && bodyTimer) return false; // being typed in: try again once typing stops
  const r = await shareCall('read', { sid: l.sid });
  if (!r) return set('missing');
  const f = parseShare(r.text);
  if (!f || f.sid !== l.sid) return set('bad');
  const mine = shareSum(n) !== l.sum;
  if (f.rev !== l.rev) {
    if (l.conflict?.rev === f.rev) return set('conflict');
    let d; try { d = await openShareBox(await shareCipher(l), f); } catch { return set('bad'); }
    // A change here that hasn't gone out, or our last save was overwritten before the other Mac saw it: both changed.
    if (mine || (l.byMe && f.base !== l.rev)) {
      if (!mine && d.title === n.title && d.html === n.html) { l.rev = f.rev; l.byMe = false; save(l); return set('ok'); }
      l.conflict = { rev: f.rev, title: d.title, html: d.html, at: f.t || Date.now() }; save(l);
      if (sel !== n.id) toast(`“${n.title || 'Untitled'}” changed in both places. Open it to choose which version to keep.`);
      return set('conflict') || true;
    }
    applyShared(n, d);
    Object.assign(l, { rev: f.rev, sum: shareSum(n), byMe: false, conflict: null, syncedAt: Date.now() }); save(l);
    return set('ok') || true;
  }
  if (l.conflict) { l.conflict = null; save(l); }
  if (mine) {
    const rev = C.uid(), text = await shareFile(l, n, rev, l.rev);
    const w = await shareCall('write', { sid: l.sid, text });
    if (!w) return set('missing');
    Object.assign(l, { rev, sum: shareSum(n), byMe: true, syncedAt: Date.now() }); save(l);
    return set('ok') || true;
  }
  return set('ok');
}
// Shared notes (Leaflets) were retired: Share now sends a copy instead. Each leaflet's note is already a regular
// note here. Once after unlocking, Alcove takes the other person's last change, keeps a version that was waiting
// for a choice as its own note, then forgets the shared file. The file and the other person's copy stay as they are.
let retiring = false;
async function retireLeaflets() {
  if (retiring || !shares().length) return;
  retiring = true;
  try {
    if (shareH()) { try { await sharePass(); } catch { /* the notes stay as they are here */ } }
    if (!cipher) return;
    for (const l of shares()) {
      const n = items.get(l.noteId), c = l.conflict;
      if (c && n && !n.deletedAt) {
        const now = Date.now(), copy = { ...n, id: C.uid(), title: `${c.title || 'Untitled'} (Their Version)`, html: c.html, text: htmlText(c.html), notebooks: [...(n.notebooks || [])], tags: [...(n.tags || [])], pinned: false, favorite: false, locked: false, createdAt: now, updatedAt: now };
        for (const k of ['daily', 'period', 'pkey', 'fileRefs', 'syncOthers', 'autoTitle', 'example', 'history', 'lockbox']) delete copy[k];
        save(copy);
      }
      if (shareH()) shareCall('forget', { sid: l.sid }).catch(() => {});
      removeItem(l.id);
    }
    shareForgetKeys();
    if (view.kind === 'leaflets') view = { kind: 'notes' };
    renderAll();
    toast('Shared notes are now regular notes. Changes no longer go back and forth. To share a note, choose Send a Copy.');
  } finally { retiring = false; }
}

// ---------- send a copy ----------
// Share sends a copy of the note through the share sheet (Messages, Mail, AirDrop and so on), as text or as a
// web page file with an optional password. It's a copy: later changes don't reach it. An app without the share
// sheet (an older Mac or iPhone app, or the browser preview) saves the file instead.
const sendH = () => window.webkit?.messageHandlers?.folioSend;
async function sendCopy(n) {
  if (n?.locked) return exportWebPage(n);
  if (!n || n.deletedAt) return;

  await commitBody();
  const page = ['pw', 'pw2', 'exp'];
  const fields = [{ id: 'as', label: 'Send As', type: 'select', value: 'text', options: [{ value: 'text', label: 'Text' }, { value: 'page', label: 'Web Page' }] },
    { id: 'pw', label: 'Password (Optional)', type: 'password', placeholder: 'Leave blank to let anyone with the page read it' }, { id: 'pw2', label: 'Confirm Password', type: 'password' },
    { id: 'exp', label: 'Stops Opening', type: 'select', value: '0', options: EXPIRES.map(([value, label]) => ({ value, label })) }];
  fields.validate = v => v.as !== 'page' ? null : v.pw && !crypto.subtle ? 'Passwords on web pages don’t work in this window yet. Leave the password blank.' : v.pw && v.pw.length < 8 ? 'Use at least 8 characters for the password.' : v.pw !== v.pw2 ? 'The passwords don’t match.' : null;
  const v = await dialog({
    title: 'Send a Copy', fields, ok: sendH() ? 'Send…' : 'Save…',
    text: `Send this note by Messages, Mail, AirDrop or another app. It’s a copy: later changes don’t reach it. As a web page, it opens in any browser${sendH() ? '' : ', and Alcove saves the file for you to send'}. With a password, send the password a different way.`,
    onOpen: f => {
      const show = () => { const pg = f.elements.as.value === 'page'; for (const id of page) for (const el of f.querySelectorAll(`#f_${id}, label[for="f_${id}"]`)) el.style.display = pg ? '' : 'none'; };
      f.elements.as.addEventListener('change', show); show();
    }
  });
  if (!v) return;
  const title = n.title || 'Untitled';
  let name, text;
  if (n.locked || items.get(n.id) !== n) return;
  if (v.as === 'page') {
    name = v.pw ? 'Protected Note.html' : `${fname(n)}.html`;
    try { text = await leafletHTML(n, { pw: v.pw, exp: +v.exp ? Date.now() + +v.exp * 864e5 : 0 }); } catch (e) { return toast(e.message); }
    if (n.locked || items.get(n.id) !== n) return; }
  else text = title + '\n\n' + htmlText(clean(htmlOf(n)));
  const h = sendH();
  if (!h) return saveFile(name || `${fname(n)}.txt`, text);
  try { await h.postMessage(name ? { name, text } : { text }); }
  catch (e) { toast(`Couldn’t send the note: ${e?.message || e}`); }
}
async function saveFile(name, data) {
  const ns = window.webkit?.messageHandlers?.folioSave;
  if (ns) {
    try {
      let msg;
      if (typeof data === 'string') msg = { name, text: data };
      else { const u8 = data instanceof Uint8Array ? data : new Uint8Array(data instanceof Blob ? await data.arrayBuffer() : data); let bin = ''; for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); msg = { name, b64: btoa(bin) }; }
      if (await ns.postMessage(msg)) toast('Saved ' + name);
    } catch { toast("Couldn't save " + name); }
    return;
  }
  const d = await Promise.race([downloadsP, new Promise(r => setTimeout(() => r(null), 1500))]);
  if (d) {
    try { await d.save({ filename: name, data }); toast('Saved ' + name); return; }
    catch (e) { if (e?.code === 'declined') return; if (e?.code === 'rate_limited') return toast('Another save is waiting for you to confirm.'); if (e?.code === 'rejected_extension' && typeof data !== 'string') return toast(`This preview can't save .${name.split('.').pop()} files. The Mac app will.`); }
  }
  if (typeof data !== 'string') return toast("This view can't save files. The Mac app will.");
  showText(name, data);
}
async function showText(name, text) {
  await dialog({ title: name, text: "This view can't save files, so here is the content to copy.", fields: [{ id: 'x', type: 'textarea', value: text }], ok: null, cancel: 'Close', wide: true, onOpen: f => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn primary'; b.textContent = 'Copy';
    b.onclick = async () => { try { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; } catch { f.querySelector('textarea').select(); b.textContent = 'Press ⌘C'; } };
    f.querySelector('.acts').append(b);
  } });
}
// Adds a password to an install that started without one. Returns true when it was added.
async function addPassword(title, text, ok = 'Add Password') {
  const fl = Object.assign([{ id: 'a', label: 'Password', type: 'password' }, { id: 'b', label: 'Confirm Password', type: 'password' }], { validate: v => v.a.length < 8 ? 'Use at least 8 characters.' : v.a !== v.b ? "The passwords don't match." : null });
  const v = await dialog({ title, text, fields: fl, ok });
  if (!v || !cipher) return false;
  keyring = await C.rewrapKeyring(keyring, cipher, v.a); await store.setMeta('keyring', keyring);
  return true;
}
async function exportBackup() {
  await commitBody();
  if (!await flush()) return toast('Backup stopped. Save pending changes first.');
  const active = cipher;
  if (notes().some(n => n.locked && n.syncOthers?.length)) return toast('Resolve vault conflicts before backup.');
  if (notes().some(n => n.locked && n.fileRefs?.length)) return toast('Open older locked notes with attachments to secure them before backup.');
  let kr = keyring;
  if (!hasPw()) {
    const fl = Object.assign([{ id: 'a', label: 'Backup Password', type: 'password' }, { id: 'b', label: 'Confirm Password', type: 'password' }], { validate: v => v.a.length < 8 ? 'Use at least 8 characters.' : v.a !== v.b ? "The passwords don't match." : null });
    const v = await dialog({ title: 'Choose a Backup Password', text: "The backup is locked with this password, and you'll need it to restore. Nobody can reset it for you.", fields: fl, ok: 'Export' });
    if (!v) return;
    kr = await C.rewrapKeyring(keyring, cipher, v.a);
  }
  if (!active || active !== cipher || !await flush()) return toast('Backup stopped. Reopen and retry.');
  toast('Preparing the backup…');
  let out = null;
  try {
    // Written a record at a time, in the same layout as always: the digest covers the list exactly as it's stored.
    out = await openSink(`alcove-backup-${toLocalInput(Date.now()).slice(0, 10)}.json`);
    const te = new TextEncoder(), hash = C.sha256(), check = backupChecker(1, active);
    await out.write(JSON.stringify({ format:'folio-backup', v:2, exportedAt:new Date().toISOString(), keyring:kr }).slice(0, -1) + ',"items":[');
    let count = 0;
    const add = async (id, rec) => {
      if (!rec || active !== cipher) throw Error();
      const o = await check.add(rec), text = (count++ ? ',' : '') + JSON.stringify(rec);
      if (!items.has(o.id) || o.locked && (o.fileRefs?.length || o.syncOthers?.length)) throw Error();
      hash.add(te.encode(count === 1 ? '[' + text : text)); await out.write(text);
    };
    const ids = await store.ids();
    if (ids) await eachRecord(ids, add); else for (const rec of await store.all()) await add(rec.id, rec);
    await check.finish(); hash.add(te.encode(']'));
    if (count !== items.size || active !== cipher || dirty.size || flushing) throw Error();
    const manifest = await C.sealJSON(active, { digest:String(new Uint8Array(await hash.done())) }, te.encode('alcove:backup:2'));
    await out.write('],"manifest":' + JSON.stringify(manifest) + '}');
  } catch { await out?.cancel(); return toast('Backup stopped. Check saved notes and attachments and retry.'); }
  await out.end();
}
/** A file being saved in pieces, so its size isn't limited by memory. Takes text or bytes. Older apps and browsers get it whole at the end. */
async function openSink(name) {
  const h = window.webkit?.messageHandlers?.folioSave;
  if (!h || !lazy) {
    const parts = [];
    return { limit: 512 * 1024 * 1024, write: async x => { parts.push(x); }, cancel: async () => {}, end: () => saveFile(name, parts.every(x => typeof x === 'string') ? parts.join('') : new Blob(parts, { type: 'application/zip' })) };
  }
  await h.postMessage({ op: 'begin', name });
  let text = '', dead = false;
  const push = async () => { if (text) { const x = text; text = ''; await h.postMessage({ op: 'write', text: x }); } };
  return {
    limit: 0xfffffffe,
    async write(x) {
      if (typeof x === 'string') { text += x; if (text.length > 2e6) await push(); return; }
      await push();
      for (let i = 0; i < x.length; i += 3 << 20) await h.postMessage({ op: 'write', b64: b64(x.subarray(i, i + (3 << 20))) });
    },
    async cancel() { dead = true; text = ''; try { await h.postMessage({ op: 'cancel' }); } catch { /* already gone */ } },
    async end() {
      if (dead) return;
      try { await push(); if (await h.postMessage({ op: 'end', name })) toast('Saved ' + name); }
      catch (e) { toast(`Couldn't save ${name}. ${e?.message || ''}`.trim()); }
    }
  };
}
function restoreBackup() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
  inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return;
    const b = await openBackup(f); if (!b) return toast("That file isn't an Alcove backup.");
    let bc = null;
    const fields = [{ id: 'pw', label: "The backup's password", type: 'password' }];
    fields.validate = async v => { try { bc = await C.openKeyring(b.keyring, v.pw); return null; } catch (e) { return e.message === 'Wrong password' ? "That password didn't open this backup." : e.message; } };
    const v = await dialog({ title: 'Restore Backup', text: `Notes from ${f.name} are merged in. Where a note exists in both, the newer version is kept.`, fields, ok: 'Restore' });
    if (!v || !bc) return;
    await commitBody();
    if (!await flush()) { bc.wipe(); return toast('Save pending changes before restoring.'); } // the open note's last typing is saved first, so it can't overwrite a restored copy later
    let added = 0, skipped = 0; const objs = [], session = cipher;
    const curVault = vaultMeta(), restored = new Set();
    // Everything is checked first, keeping only what the checks below need. Then the file is read again and merged.
    toast('Checking the backup…');
    try {
      const check = backupChecker(b.v, bc);
      await check.finish(await b.scan(async rec => {
        const o = await check.add(rec);
        objs.push({ id: o.id, type: o.type, locked: o.locked, fileRefs: o.fileRefs, salt: o.salt });
      }));
    }
    catch { bc.wipe(); return toast('Backup verification failed. Nothing was merged.'); }
    const bVault = objs.find(o => o.type === 'vault');
    const vaultClash = curVault && bVault && bVault.salt !== curVault.salt;
    if (objs.some(o => o.locked && o.fileRefs?.length)) {
      bc.wipe(); return toast('Restore older vault attachments to an empty library and open those notes before merging.');
    }
    if (vaultClash || objs.some(o => o.type === 'note' && items.has(o.id) && !!items.get(o.id).locked !== !!o.locked)) {
      bc.wipe(); return toast('Restore stopped. Vault or note protection differs. Restore to an empty library instead.');
    }
    const checked = new Set(objs.map(o => o.id));
    try {
      await b.scan(async rec => {
        const o = await C.openJSON(bc, rec, C.itemAD(rec.id));
        if (cipher !== session || !checked.has(o.id)) throw Error('Restore interrupted. Restore the same backup again to finish.');
        if (o.type === 'settings') return;
        if (o.type === 'vault') { if (!curVault) { save(o); added++; } return; }
        if (o.type === 'note' && o.locked && vaultClash) { skipped++; return; }
        const ex = items.get(o.id);
        if (!ex || (o.updatedAt || 0) > (ex.updatedAt || 0)) { save(o); restored.add(o.id); added++; }
        await ease();
      });
    } catch (e) { bc.wipe(); if (cipher === session) renderAll(); return toast(e?.message || 'Restore interrupted. Restore the same backup again to finish.'); }
    // Old versions of a note that is locked now stay out: a locked note keeps no readable history outside the vault.
    for (const x of all('version')) if (items.get(x.noteId)?.locked) removeItem(x.id);
    bc.wipe();
    if (openLocked && restored.has(openLocked.id)) openLocked = null;
    if (sel && restored.has(sel)) loadedId = null; // show the restored copy rather than keep editing the old one
    if (!await flush()) return toast('Restore pending. Check storage.'); renderAll();
    toast(`Restored ${added} item${added === 1 ? '' : 's'}` + (skipped ? `, ${skipped} locked notes skipped because they use a different vault password` : ''));
  };
  inp.click();
}
const crcTable = Uint32Array.from({length:256}, (_, i) => {
  for (let j=0; j<8; j++) i = (i >>> 1) ^ (i & 1 ? 0xedb88320 : 0);
  return i;
});
const crcTables = [Int32Array.from(crcTable)];
for (let k = 1; k < 4; k++) crcTables[k] = crcTables[k - 1].map(v => crcTable[v & 255] ^ (v >>> 8));
function zipCRC(bytes) {
  let value = -1, i = 0;
  // Four bytes at a time, with the tables below, so large recordings check quickly.
  for (const end = bytes.length - 3; i < end; i += 4) {
    value ^= bytes[i] | bytes[i + 1] << 8 | bytes[i + 2] << 16 | bytes[i + 3] << 24;
    value = crcTables[3][value & 255] ^ crcTables[2][value >>> 8 & 255] ^ crcTables[1][value >>> 16 & 255] ^ crcTables[0][value >>> 24];
  }
  for (; i < bytes.length; i++) value = crcTable[(value ^ bytes[i]) & 255] ^ (value >>> 8);
  return (value ^ -1) >>> 0;
}
// Classic ZIP, stored entries, UTF-8 names. Each file is written as it's added, and the index at the end.
function zipWriter(out) {
  const encoder = new TextEncoder(), central = [];
  let offset = 0, length = 0;
  return {
    async add(path, bytes) {
      const name = encoder.encode(path), crc = zipCRC(bytes);
      if (central.length >= 65534) throw Error('Too many files. Export smaller groups.');
      if (name.length > 65535 || bytes.length > MAX_FILE) throw Error('File too large for portable export.');
      const header = dir => {
        const data = new Uint8Array((dir ? 46 : 30) + name.length), v = new DataView(data.buffer);
        const short = (i,x) => v.setUint16(i,x,true), long = (i,x) => v.setUint32(i,x,true);
        long(0, dir ? 0x02014b50 : 0x04034b50);
        if (dir) { short(4,20); long(42,offset); }
        const start = dir ? 6 : 4;
        short(start,20); short(start+2,0x800); short(start+8,33);
        long(start+10,crc); long(start+14,bytes.length); long(start+18,bytes.length);
        short(start+22,name.length); data.set(name,data.length-name.length);
        return data;
      };
      const a = header(false), b = header(true);
      if (offset + a.length + bytes.length + length + b.length + 22 > out.limit) throw Error('ZIP too large. Export smaller groups.');
      await out.write(a); await out.write(bytes);
      central.push(b); length += b.length; offset += a.length + bytes.length;
    },
    async finish() {
      for (const b of central) await out.write(b);
      const end = new DataView(new ArrayBuffer(22));
      end.setUint32(0,0x06054b50,true); end.setUint16(8,central.length,true); end.setUint16(10,central.length,true);
      end.setUint32(12,length,true); end.setUint32(16,offset,true);
      await out.write(new Uint8Array(end.buffer));
    }
  };
}
async function portableZip(list) {
  const paths = new Map(), encoder = new TextEncoder(), active = cipher;
  const safe = x => String(x || '').replace(/[\\/:*?"<>|\x00-\x1f]/g,'-').replace(/^[. ]+|[. ]+$/g,'').slice(0,80) || 'Untitled';
  let out = null;
  try {
    out = await openSink('Alcove Notes.zip');
    const zip = zipWriter(out);
    for (const [i,n] of list.entries()) {
      if (cipher !== active) throw Error('Alcove locked.');
      if (n.locked) throw Error('Vault notes require an encrypted backup.');
      const html = n.html, dirs = [];
      for (let b = items.get(n.notebooks?.[0]); b?.type === 'notebook' && dirs.length < 64; b = items.get(b.parentId)) dirs.unshift(safe(b.title));
      const links = new Map();
      for (const id of fileRefsIn(html)) {
        if (!paths.has(id)) {
          const [f] = await loadFiles(`<a data-file="${id}">`); // one attachment in memory at a time
          const path = 'assets/' + (paths.size + 1) + '/' + safe(f.name);
          await zip.add(path, fromB64(f.data)); paths.set(id,path);
        }
        links.set(id,'../'.repeat(dirs.length+1) + paths.get(id).split('/').map(x => encodeURIComponent(x).replace(/\(/g,'%28').replace(/\)/g,'%29')).join('/'));
      }
      if (n.locked) throw Error('Vault notes require an encrypted backup.');
      const fields = {title:n.title || 'Untitled', tags:(n.tags || []).map(id => items.get(id)?.title || items.get(id)?.name).filter(Boolean),
        created:n.createdAt, updated:n.updatedAt, favorite:!!n.favorite, pinned:!!n.pinned, color:n.color || ''};
      const meta = Object.entries(fields).map(([k,v]) => k + ': ' + JSON.stringify(v)).join('\n');
      await zip.add(['Notes',...dirs,safe(n.title)+' '+(i+1)+'.md'].join('/'), encoder.encode('---\n'+meta+'\n---\n'+toMD(html,links)+'\n'));
    }
    await zip.finish();
  } catch (e) { await out?.cancel(); return toast('Export stopped. '+e.message); }
  await out.end();
}

async function exportAll() {
  await commitBody();
  const l = alive().filter(n => !n.locked);
  if (!l.length) return toast('No unlocked notes to export.');
  if (!await dialog({title:'Export unencrypted ZIP?', text:'Anyone with the ZIP can read the notes and attachments. Vault notes are excluded. Use Encrypted Backup to include them.',ok:'Export ZIP'})) return;
  if (l.some(n => items.get(n.id) !== n || n.locked || n.deletedAt)) return toast('Library changed. Try again.');
  return portableZip(l);
}

// ---------- updates (Mac app only) ----------
// The Mac app checks Alcove's GitHub repository for a newer, signed copy of these files (see Updater.swift).
const updH = () => window.webkit?.messageHandlers?.folioUpdate;
async function updStatus() {
  const h = updH(); if (!h) return null;
  try { return await h.postMessage({ op: 'status' }); } catch { return null; }
}
const updInstall = () => updH()?.postMessage({ op: 'install' });
const updRepo = () => updH()?.postMessage({ op: 'openRepo' });
// Mac app 1.0 and later can install a whole new app itself (Sparkle): this opens its window.
const updApp = () => updH()?.postMessage({ op: 'checkApp' });
window.folioUpdateReady = v => toast(`Alcove version ${v} is ready.`, { label: 'Reload Now', run: updInstall });
window.folioUpdateNeedsApp = v => toast(`Version ${v} needs a new download from GitHub.`, { label: 'Open GitHub', run: updRepo });
async function updCheck(btn, note) {
  const h = updH(); if (!h) return;
  if (btn) { btn.disabled = true; btn.textContent = 'Checking…'; }
  let r; try { r = await h.postMessage({ op: 'check' }); } catch (e) { r = { result: 'error', message: e?.message || String(e) }; }
  const say = t => { if (note) note.textContent = t; else toast(t); };
  if (btn) { btn.disabled = false; btn.textContent = 'Check Now'; }
  if (r.result === 'ready') { say(`Version ${r.ready} is ready.`); if (btn) { btn.textContent = 'Reload Now'; btn.onclick = updInstall; } else toast(`Alcove version ${r.ready} is ready.`, { label: 'Reload Now', run: updInstall }); }
  else if (r.result === 'current' && r.appUpdates) { say(`You have version ${r.version}. Checking for a new Alcove app too…`); updApp(); }
  else if (r.result === 'current') say(`You have the latest version (${r.version}).`);
  else if (r.result === 'newapp' && r.appUpdates) { say(`Version ${r.available} comes with a new Alcove app.`); updApp(); }
  else if (r.result === 'newapp') say(`Version ${r.available} needs a new download from GitHub.`);
  else if (r.result === 'off') say("This copy of Alcove wasn't built with an update address.");
  else say(r.message || "Couldn't check for updates.");
}

// ---------- iCloud Drive sync ----------
// The Mac app keeps a copy of every sealed record as its own small file in a folder you pick, and takes
// in the files your other devices write there (see SyncEngine.swift). Notes stay encrypted in the folder.
const syncH = () => window.webkit?.messageHandlers?.folioSync;
async function syncCall(op) { const h = syncH(); if (!h) return null; return h.postMessage({ op }); }
async function syncStatus() { try { return await syncCall('status'); } catch { return null; } }
const cloudCall = (op, args = {}) => syncH().postMessage({ op, ...args });
let cloudWorking = false, nextCloudCheck = Infinity, cloudReason = '', cloudCalm = false;
let cloudTimer = null;
function cloudSoon(ms) { clearTimeout(cloudTimer); cloudTimer = setTimeout(() => void connectLibrary(), ms); }
// A quiet label at the bottom of the sidebar. `detail` shows on hover, and Settings has the full story.
function cloudNotice(message, detail = message, quiet = false) {
  const banner = $('#cloudNotice');
  cloudCalm = quiet; banner.setAttribute('aria-live', quiet ? 'off' : 'polite'); // routine syncing isn't read aloud
  banner.textContent = message; banner.title = detail; banner.setAttribute('aria-label', detail);
  banner.hidden = !message;
  setSaving(dirty.size > 0 || !!flushing || !!bodyTimer);
  banner.onclick = () => void showSyncDetails();
}
// Notes from another device are still arriving. Sync carries on by itself, so this isn't a problem to report unless it
// lasts. The list of notes can also arrive just before a note does, which settles in moments.
// Notes that just came in count as progress, so the wait is measured from the last one, not from the start.
let arrivingSince = 0, syncProgressAt = 0, troubleSince = 0;
function cloudArriving(reason) {
  const passing = /^Older cloud record/.test(reason || '');
  if (!passing && !/^(Waiting for (remaining iCloud records|a complete iCloud inventory|the iCloud keyring|complete, verified iCloud files)|iCloud is still updating)/.test(reason || '')) { arrivingSince = 0; return false; }
  arrivingSince ||= Date.now(); return Date.now() - Math.max(arrivingSince, syncProgressAt) < (passing ? 2 : 15) * 60000;
}
// Problems that need you. Anything else that turns up while notes are still coming in is a passing hiccup: it says
// Syncing… and only says paused if it lasts a couple of minutes with nothing arriving.
const SYNC_STOPS = /keys?\b|librar|account|Keychain|unavailable|Unverified|recovery|backup|Automatic setup|Unlock|newer version|lost access|storage|permission/i;
function cloudBlip(st) {
  if (!st.error || SYNC_STOPS.test(st.error)) { troubleSince = 0; return false; }
  troubleSince ||= Date.now();
  return !!st.busy || Date.now() - Math.max(troubleSince, syncProgressAt) < 120000;
}
const showArriving = () => cloudNotice('Syncing…', 'Getting your notes from iCloud. Keep Alcove open.', true);
function cloudState(st) {
  if (!st?.cloudEnabled && !st?.cloudPending) {
    nextCloudCheck = Infinity;
    cloudNotice('');
    // Never turned on by itself for notes that were already here, so say so once. Opening the settings puts it away.
    if (st?.cloudAvailable && !st.on) store.getMeta('cloud.hush').then(quiet => {
      if (quiet || !cipher || nextCloudCheck !== Infinity) return;
      cloudNotice('Not syncing', `These notes are only on this ${DEV}. Set up iCloud sync`);
      $('#cloudNotice').onclick = () => { cloudNotice(''); void store.setMeta('cloud.hush', true); openSettings('data'); };
    }).catch(() => {});
    return;
  }
  nextCloudCheck = Date.now() + 30000;
  if (!navigator.onLine) cloudNotice('Offline', 'Changes stay on this device until you reconnect.');
  else if (cloudArriving(st.error)) showArriving();
  // An expired arrival timeout must not start a second transient-error timer.
  else if (arrivingSince) cloudNotice('Sync paused', 'No recent iCloud progress. Retrying automatically.');
  else if (cloudBlip(st)) { cloudSoon(15000); cloudNotice('Syncing…', 'Syncing with iCloud Drive', true); }
  else if (st.error) cloudNotice('Sync paused', 'iCloud paused · ' + st.error);
  else if (st.skipped || !st.on) cloudNotice('Sync paused', 'Open Data settings');
  else if (st.waiting || !st.last || st.busy) { cloudSoon(2000); cloudNotice('Syncing…', st.waiting ? 'Saving to iCloud Drive' : 'Syncing with iCloud Drive', true); }
  else cloudNotice('Synced', 'All notes saved to iCloud Drive', true);
}
async function connectLibrary(enroll = false) {
  if (!cipher || !syncH() || cloudWorking || $('#app').classList.contains('hidden')) return;
  cloudWorking = true;
  const active = cipher;
  try {
    const st = await syncStatus();
    if (active !== cipher) return;
    if (!st) {
      nextCloudCheck = Date.now() + 30000;
      cloudNotice('Sync paused', 'Sync status unavailable · Retrying');
      return;
    }
    cloudState(st);
    const automatic = !!st.cloudPending && !st.cloudEnabled;
    if (!st.cloudAvailable || st.on || (!enroll && !st.cloudEnabled && !automatic)) return;
    if (automatic) {
      if (!navigator.onLine) return;
      cloudNotice('Connecting…', 'Connecting to iCloud…');
    }
    if (enroll && !automatic && !st.cloudEnabled) {
      if (!await dialog({ title: 'Use iCloud?', text: `Alcove keeps its encrypted database in a folder named Alcove in iCloud Drive, so your Mac and iPhone have the same notes. The key goes in iCloud Keychain, which only your own devices can open. Turn on iCloud Drive and Passwords & Keychain on each device.`, ok: 'Use iCloud' })) return;
    }
    if (active !== cipher) return;
    if (!await flush()) throw Error('Waiting for local changes to save.');
    if (active !== cipher) return;
    if (!keyring.check) {
      const upgraded = { ...keyring, check: await C.makeKeyCheck(active) };
      if (active !== cipher) return;
      await store.setMeta('keyring', upgraded);
      keyring = upgraded;
    }
    if (active !== cipher || !(await C.keyFits(keyring, active)) || active !== cipher) throw Error('Unlock this library again.');
    const raw = active.exportRaw();
    let key;
    try { key = C.b64e(raw); } finally { raw.fill(0); }
    if (active !== cipher) return;
    const result = await cloudCall(st.cloudEnabled ? 'cloudResume' : 'cloudEnroll', { key, automatic });
    if (active !== cipher) return;
    if (result.other) return 'combine';
    cloudState(result); cloudReason = '';
    if (result.error || result.skipped) throw Error(result.error || 'Some files could not be verified.');
    if (enroll) toast('iCloud sync is on.');
  } catch (e) {
    if (active !== cipher) return;
    const reason = String(e.message || e);
    nextCloudCheck = Date.now() + 60000;
    cloudReason = reason;
    if (cloudArriving(reason)) { nextCloudCheck = Date.now() + 30000; showArriving(); if (enroll) toast('iCloud sync is on. Your notes are on their way.'); return; }
    cloudNotice('Sync paused', 'iCloud paused · ' + reason);
    if (enroll) toast(reason);
  }
  finally { cloudWorking = false; }
}

/** iCloud holds another Alcove library, usually from the other device. Adds this device's notes to it, so both have
 * everything. The new copy is built beside the notes and swapped in at once, so stopping part way changes nothing. */
async function combineLibraries() {
  if (cloudWorking || !cipher) return;
  const active = cipher, live = notes().filter(n => !n.deletedAt).length;
  if (!await dialog({ title: 'Bring Your Notes Together?', text: `Your other device already has notes in iCloud. This adds the ${live} note${live === 1 ? '' : 's'} on this ${DEV} to them, so every device shows all of your notes. Nothing is deleted. Your settings and any Alcove password will match your other device.`, ok: 'Combine' }) || active !== cipher) return;
  if (!dev.stored && !dev.canPresence) return toast(`Turn on a passcode or password for this ${DEV} first.`);
  cloudWorking = true;
  let box = null, rc = null, stopped = false, done = false, handed = false;
  const say = s => { if (box) box.querySelector('p').textContent = s; };
  const check = () => { if (active !== cipher) throw Error('Alcove locked. Nothing was changed.'); if (stopped) throw Error('Stopped. Nothing was changed.'); lastActive = Date.now(); };
  try {
    await commitBody(); if (!await flush()) throw Error('Some changes are still waiting to save. Try again.');
    if (!dev.stored && !await devSave(true)) throw Error('Device protection was not set up. Nothing was changed.');
    check();
    void dialog({ title: 'Bringing Your Notes Together', text: 'Opening your iCloud notes…', ok: null, cancel: 'Stop', stay: true, onOpen: f => { box = f; f.querySelector('p').setAttribute('role', 'status'); } }).then(() => { stopped = true; });
    let raw = active.exportRaw(), key; try { key = C.b64e(raw); } finally { raw.fill(0); }
    const { key: newKey, ring: ringText, token, ids } = await cloudCall('cloudJoin', { key });
    const ring = JSON.parse(ringText);
    raw = C.b64d(newKey); try { rc = await C.makeCipher(ring.suite, raw); } finally { raw.fill(0); }
    if (!(await C.keyFits(ring, rc))) throw Error('The iCloud key does not match those notes.');
    // Every iCloud record is opened first. Attachments are checked and let go, one batch at a time.
    const theirs = new Map(), whole = backupChecker(1, rc);
    for (let i = 0; i < ids.length;) {
      say(`Getting your notes from iCloud… ${i.toLocaleString()} of ${ids.length.toLocaleString()} items. Keep Alcove open.`);
      const got = await cloudCall('cloudRecords', { token, ids: ids.slice(i, i + 25) }); check(); // small groups, so the count moves while iCloud downloads
      if (!Array.isArray(got) || !got.length) throw Error('iCloud has not finished downloading. Try again in a few minutes.');
      for (const text of got) {
        const id = ids[i++]; if (text == null) continue; // deleted on the other device
        const rec = JSON.parse(text); if (rec.id !== id) throw Error('Mismatched iCloud record.');
        const o = await whole.add(rec); theirs.set(id, slim(o));
      }
    }
    await whole.finish();
    if ([...theirs.values()].some(o => o.type === 'vault') && notes().some(n => n.locked)) throw Error(`Both devices have a private vault. On this ${DEV}, remove the lock from your locked notes, then try again. You can select them all at once. Nothing was changed.`);
    if (!await flush()) throw Error('Some changes are still waiting to save. Try again.');
    const began = performance.now(), { keep, drop } = syncMergePlan(theirs), away = new Set(drop), staged = new Set();
    await store._c('stageClear');
    let n = 0;
    for (const o of keep) {
      const other = theirs.get(o.id);
      if (n++ % 20 === 0) { check(); say(`Adding the notes from this ${DEV}… ${Math.floor(n / keep.length * 100)}%`); }
      let full = o.stub ? await fullItem(o.id) : o;
      if (!full) throw Error(`“${o.name || o.title || 'An item'}” couldn't be read. Nothing was changed.`);
      if (other) {
        // Both libraries came from the same notes at some point. Attachments and old versions with one id are the same
        // item. A note may have been edited on both, so this one is added as its own note.
        if (o.type !== 'note' || other.type !== 'note') { away.add(o.id); continue; }
        if (o.locked) throw Error(`A vault note is on both devices. Unlock it on this ${DEV}, then try again. Nothing was changed.`);
        full = { ...o, id: C.uid() };
      }
      staged.add(o.id);
      await store._c('stage', { id: full.id, rec: JSON.stringify({ id: full.id, ...(await C.sealJSON(rc, full, C.itemAD(full.id))) }) });
    }
    check();
    if ([...lastSave].some(([id, at]) => at > began && !away.has(id))) throw Error('Notes changed while combining. Nothing was changed. Try again.');
    say('Saving…'); box.querySelector('[data-x]').disabled = true;
    const unlock = JSON.stringify(await C.sealJSON(active, { suite: ring.suite, key: newKey }, COMBINE_AD));
    if (!await cloudCall('cloudCommit', { token, unlock, staged: staged.size })) throw Error('Combining was interrupted. Nothing was changed.');
    done = true;
    // From here the database belongs to the iCloud library.
    clearTimeout(flushTimer); dirty.clear();
    const presence = dev.presence; keyring = ring; cipher = rc; rc = null; active.wipe();
    if (await devSave(presence)) await store.setMeta('combine.key', '');
    lockVault(true); await bioOff(); await devStatus();
    sel = null; tabs = []; act = -1; loadedId = null; $('#tabbar').innerHTML = '';
    await loadAll();
    box.close(); cloudWorking = false; handed = true;
    enterApp(); // connects to iCloud, which takes over cloudWorking
    toast('Notes combined. Sending them to iCloud…');
  } catch (e) {
    box?.close(); rc?.wipe();
    if (done) { console.error(e); toast('Notes combined. Close Alcove and open it again to finish.'); return; }
    try { await store._c('stageClear'); } catch { /* cleared the next time Alcove opens */ }
    if (active === cipher) await dialog({ title: "Couldn't Combine Notes", text: String(e.message || e), ok: 'OK', cancel: null });
  } finally { if (!handed) cloudWorking = false; }
}

async function forgetMissingLibrary() {
  if (cloudWorking || keyring || cipher || lockMode !== 'setup') return;
  const ok = await dialog({ title: 'Forget This iCloud Library?', danger: true, ok: 'Forget Library',
    text: `Your notes' files are missing from iCloud Drive, so they can't be recovered from there. This removes the leftover recovery key from iCloud Keychain, and Alcove starts empty. Do this only if you deleted the Alcove folder in iCloud Drive yourself. If iCloud is still downloading on this ${here()}, wait and choose Recover again instead. Other devices keep their own notes but stop syncing.` });
  if (!ok) return;
  cloudWorking = true;
  try {
    if (await cloudCall('cloudForget') !== true) throw Error('Nothing was changed.');
    cloudWorking = false;
    showLock('setup');
  } catch (e) {
    $('#lockmsg').textContent = String(e.message || e);
  } finally { cloudWorking = false; }
}
async function recoverLibrary() {
  if (cloudWorking || keyring || cipher || lockMode !== 'setup') return;
  cloudWorking = true;
  const fields = $('#lockfields');
  fields.inert = true;
  $('#lockmsg').textContent = '';
  busy(true, 'Checking iCloud…');
  let c, handed = false;
  try {
    const response = await cloudCall('cloudRestore');
    const ring = JSON.parse(response.ring);
    const raw = C.b64d(response.key);
    try { c = await C.makeCipher(ring.suite, raw); } finally { raw.fill(0); }
    if (!(await C.keyFits(ring, c))) throw Error('The iCloud key does not match these notes.');
    if (keyring || cipher || await store.getMeta('keyring') || !await emptyStore()) throw Error('This device already has notes.');
    const { token, ids } = response;
    if (!token || !Array.isArray(ids) || !ids.length) throw Error('iCloud has not finished downloading this library.');
    // The sealed records come a batch at a time and are opened to check them, then let go. The app remembers a
    // fingerprint of each one, and only saves records that still match it.
    const check = backupChecker(1, c);
    for (let i = 0; i < ids.length;) {
      $('#lockmsg').textContent = `Getting your notes from iCloud… ${i.toLocaleString()} of ${ids.length.toLocaleString()} items. Keep Alcove open.`;
      const got = await cloudCall('cloudRecords', { token, ids: ids.slice(i, i + 25) }); // small groups, so the count moves
      if (!Array.isArray(got) || !got.length) throw Error('iCloud has not finished downloading this library.');
      for (const text of got) {
        const id = ids[i++]; if (text == null) continue; // deleted on another device
        const rec = JSON.parse(text);
        if (rec.id !== id) throw Error('Mismatched iCloud record.');
        await check.add(rec);
      }
    }
    await check.finish();
    if (keyring || cipher || lockMode !== 'setup' || await store.getMeta('keyring') || !await emptyStore()) {
      throw Error('Library changed. Recovery stopped.');
    }
    if (!await devH().postMessage({ op: 'save', key: response.key, presence: true })) throw Error('Device protection unavailable.');
    if (!await cloudCall('cloudCommit', { token })) throw Error('Recovery was interrupted. Retry.');
    keyring = ring;
    cipher = c;
    await devStatus();
    await loadAll();
    cloudWorking = false; handed = true;
    enterApp();
  } catch (e) {
    c?.wipe();
    cipher = null;
    if (keyring) showLock('device');
    const why = String(e.message || e);
    $('#lockmsg').textContent = /^(iCloud is still updating|Library is changing)/.test(why) ? 'Your notes changed on another device while they were loading. Choose Recover from iCloud again. It will be quicker this time.' : why;
    // The key is in iCloud Keychain but the library's files are gone from iCloud Drive, so recovery can't work.
    if (/(inventory|keyring)\.json|no such file/i.test(why) && !$('#forgetCloud')) {
      $('#lockfields').insertAdjacentHTML('beforeend', linkBtn('forgetCloud', 'Forget This iCloud Library'));
      $('#forgetCloud').onclick = forgetMissingLibrary;
    }
  } finally { busy(false); fields.inert = false; if (!handed) cloudWorking = false; }
}

async function cloudBackup() {
  const active = cipher, busy = toast('Backing up to iCloud Drive…', null, true);
  try {
    await commitBody(); if (!await flush()) throw Error('Some changes are still waiting to save.');
    await cloudCall('cloudBackup');
    if (active === cipher) toast('Backup saved in iCloud Drive, in Alcove, Backups.');
  } catch (e) { toast("Couldn't back up. " + (e.message || e)); }
  finally { busy.remove(); }
}
async function cloudHistory() {
  const active = cipher;
  try {
    const names = await cloudCall('cloudHistory');
    if (!names.length || !active || active !== cipher) return toast('No backups in iCloud yet.');
    const label = n => {
      if (n.startsWith('daily/')) return `${new Date(Number(n.slice(6)) * 86400000).toISOString().slice(0, 10)} (older daily snapshot)`;
      const m = n.match(/^Alcove (\d{4})-(\d\d)-(\d\d) (\d\d)\.(\d\d)\.(\d\d)$/); if (!m) return n;
      const d = new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]); return `${fmtDay(d)}, ${fmtTime(d.getTime())}`;
    };
    const choice = await dialog({ title: 'iCloud Backups', fields: [{ id: 'name', type: 'select', label: 'Backup', options: names.map(n => ({ value: n, label: label(n) })) }], ok: 'Browse' });
    if (!choice || active !== cipher) return;
    const name = choice.name, backup = await cloudCall('cloudHistory', { name });
    if (active !== cipher) return;
    if (![1,2].includes(backup?.v) || !Array.isArray(backup.items)) throw Error('Update Alcove to open this backup.');
    const found = new Map(), shared = new Map((backup.shared || []).map(x => [x.id, x.h]));
    const read = async rec => {
      const o = await C.openJSON(active, rec, C.itemAD(rec.id));
      if (o?.id !== rec.id) throw Error('Mismatched backup record.');
      return o;
    };
    const fetchShared = async id => { const rec = JSON.parse(await cloudCall('cloudHistory', { name, file: shared.get(id) })); if (rec.id !== id) throw Error('Mismatched backup record.'); return read(rec); };
    for (const rec of backup.items) { const o = await read(rec); if (o.type === 'note' || o.type === 'file') found.set(o.id, o); }
    // Large records are stored apart. Ones this library already knows as attachments don't need opening to find notes.
    for (const id of shared.keys()) {
      if (['file', 'version'].includes(items.get(id)?.type)) continue;
      try { const o = await fetchShared(id); if (o.type === 'note') found.set(id, o); } catch { /* one missing record doesn't hide the others */ }
      if (active !== cipher) return;
    }
    const available = [...found.values()].filter(o => o.type === 'note' && !o.locked && !items.get(o.id)?.locked);
    if (active !== cipher || !available.length) return toast('No unlocked notes available.');
    const pick = await dialog({ title: 'Restore a copy', text: 'Current notes stay unchanged. Locked notes are excluded.', fields: [{ id: 'note', type: 'select', label: 'Note', options: available.map(o => ({ value: o.id, label: o.title || 'Untitled' })) }], ok: 'Restore Copy' });
    const note = available.find(n => n.id === pick?.note);
    if (!note || active !== cipher || items.get(note.id)?.locked) return;
    // Pictures and files that are no longer in this library come back with the note.
    let lost = 0;
    for (const id of fileRefsIn(note.html)) {
      if (items.get(id)?.type === 'file') continue;
      let f = found.get(id); if (!f && shared.has(id)) try { f = await fetchShared(id); } catch { /* counted below */ }
      if (active !== cipher) return;
      if (f?.type === 'file' && typeof f.data === 'string' && b64Size(f.data) === f.size) save(f); else lost++;
    }
    delete note.deletedAt;
    await duplicateNote(note);
    await flush();
    if (lost) toast(`Copy restored. ${lost} attachment${lost === 1 ? '' : 's'} could not be found in that backup.`);
  } catch (e) { toast('Unable to restore from that backup. ' + (e.message || e)); }
}

addEventListener('offline', () => connectLibrary());
addEventListener('online', () => connectLibrary());
addEventListener('focus', () => connectLibrary());
function syncLine(st) {
  if (st?.cloudEnabled && cloudArriving(st.error)) return 'Getting your notes from iCloud. Keep Alcove open.';
  if (st?.cloudEnabled && !st.on) return 'iCloud paused. Unlock and retry to reconnect.';
  if (st?.cloudEnabled && st.on && !st.error && !st.skipped) {
    const n = notes().filter(x => !x.deletedAt).length;
    if (st.waiting) return `Saving to iCloud Drive: ${st.waiting.toLocaleString()} item${st.waiting === 1 ? '' : 's'} left. Keep Alcove open.`;
    if (!st.last) return 'Checking iCloud Drive…';
    return `${n.toLocaleString()} note${n === 1 ? '' : 's'}, all saved to ${st.folder || 'iCloud Drive'}. Last checked ${Date.now() - st.last < 60000 ? 'just now' : rel(st.last).toLowerCase()}.`;
  }
  if (!st?.on) return 'Keep your notes the same on your Mac and iPhone. Notes stay encrypted in iCloud.';
  if (st.error) return `Couldn't sync: ${st.error}`;
  const when = st.last ? (Date.now() - st.last < 60000 ? 'just now' : rel(st.last).toLowerCase()) : '';
  if (st.cloudEnabled) return (st.busy ? 'Syncing…' : when ? `Last synced ${when}` : 'Waiting for first sync') +
    (st.skipped ? '. ' + skippedLine(st.skipped) : '');
  return `On, in ${st.folder}${when ? `. Last synced ${when}` : ''}${st.skipped ? `. ${skippedLine(st.skipped)}` : ''}`;
}
const skippedLine = k => `${k === 1 ? '1 note' : `${k} notes`} in the sync folder couldn’t be read, so ${k === 1 ? 'it isn’t' : 'they aren’t'} syncing. Update Alcove on your other devices, or turn sync off and on again.`;
const sameKeyring = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// Does the folder use the same data key as this Mac? Then its notes open with the cipher we already have.
async function sameKey(recs, remoteKeyring) {
  if (sameKeyring(remoteKeyring, keyring)) return true;
  for (const r of recs.slice(0, 8)) { try { await C.openJSON(cipher, r, C.itemAD(r.id)); return true; } catch { /* try the next one */ } }
  return false;
}

// Every device uses the same place: iCloud Drive itself, with Alcove's folder inside it. A Mac's Open panel starts
// there, so one click does it. The iPhone's picker can't be sent there, so it says which two taps to make first.
async function chooseSyncFolder() {
  if (PHONE && !(await dialog({ title: 'Choose iCloud Drive', text: 'Next, tap iCloud Drive, then Open. Alcove keeps your notes in a folder named Alcove there, the same place on every device. If you see the Alcove folder, you can open that instead.', ok: 'Continue' }))) return null;
  return syncCall('choose');
}

/** Settings > Data > Turn On: pick a folder, then start, or combine with notes already in it. */
async function syncSetup() {
  let info;
  try { info = await chooseSyncFolder(); } catch (e) { return dialog({ title: "Couldn't Use That Folder", text: e?.message || String(e), ok: 'OK', cancel: null }); }
  if (!info) return false;
  if (info.state === 'empty') {
    if (!hasPw()) {
      if (!(await addPassword('Turn On iCloud Drive Sync?', `Alcove will keep an encrypted copy of your notes in ${info.folder}. Choose a password: your ${OTHER} asks for it once, to open your notes there. Nobody can reset it for you, so keep it somewhere safe.`, 'Turn On'))) return false;
    } else {
      const v = await dialog({ title: 'Turn On iCloud Drive Sync?', text: `Alcove will keep an encrypted copy of your notes in ${info.folder}. Turn on sync on your ${OTHER} and pick the same folder to see your notes there too.`, ok: 'Turn On' });
      if (!v) return false;
    }
    await commitBody(); await flush();
    return syncStart();
  }
  if (!info.keyring) return dialog({ title: "Couldn't Use That Folder", text: "That sync folder is missing its password file. Pick another folder, or turn on sync from your Mac first.", ok: 'OK', cancel: null });
  const remoteKeyring = JSON.parse(info.keyring);
  await commitBody(); await flush();
  let recs; try { recs = (await syncCall('peek')).map(s => JSON.parse(s)); } catch (e) { return dialog({ title: "Couldn't Read That Folder", text: e?.message || String(e), ok: 'OK', cancel: null }); }
  if (await sameKey(recs, remoteKeyring)) return syncStart();
  return syncJoin(remoteKeyring, recs, info);
}

/** The folder holds notes from another device with its own password: open them, then combine both sets. */
async function syncJoin(remoteKeyring, recs, info) {
  if (notes().some(n => n.locked)) return dialog({ title: 'Unlock Your Vault Notes First', text: 'That folder already has notes from another device. Before combining them with the notes here, remove the lock from your locked notes, then turn on sync again. You can select them all at once.', ok: 'OK', cancel: null });
  let rc = null;
  const v = await dialog({ title: 'Combine With Your Other Notes?', text: `${recs.length ? `${info.folder} already has ${recs.length} encrypted item${recs.length === 1 ? '' : 's'} from another device.` : `${info.folder} was set up by another device.`} Enter the password you use there. Alcove adds the notes from this ${DEV} to them, and from then on both devices use that password.`,
    fields: Object.assign([{ id: 'pw', label: 'Password on Your Other Device', type: 'password' }], { validate: async v => { try { rc = await C.openKeyring(remoteKeyring, v.pw); return null; } catch (e) { return e.message === 'Wrong password' ? "That password didn't open those notes." : e.message; } } }), ok: 'Combine' });
  if (!v || !rc) return false;
  const theirs = new Map();
  for (const r of recs) { try { theirs.set(r.id, await C.openJSON(rc, r, C.itemAD(r.id))); } catch { /* not readable with that password: left alone */ } }
  if (recs.length && !theirs.size) { rc.wipe(); return dialog({ title: "Couldn't Open Those Notes", text: "The password worked, but the notes in that folder didn't open with it. Nothing was changed.", ok: 'OK', cancel: null }); }
  const { keep, drop } = syncMergePlan(theirs);
  if (keep.some(o => o.type === 'note' && o.locked && theirs.has(o.id)) ||
      (all('vault').length && [...theirs.values()].some(o => o.type === 'vault'))) {
    rc.wipe();
    await dialog({ title: 'Vault Conflict', text: 'Resolve locked notes before combining these libraries. Nothing was changed.', ok: 'OK', cancel: null });
    return false;
  }
  // A conflicting local note must not overwrite the folder's record under the same id.
  for (const o of keep) if (o.type === 'note' && theirs.has(o.id)) {
    drop.push(o.id);
    o.id = C.uid();
  }
  for (const o of keep) {
    const full = o.stub ? await fullItem(o.id) : o; // never write a stub over the record it stands for
    if (full) await store.put({ id: o.id, ...(await C.sealJSON(rc, full, C.itemAD(o.id))) });
  }
  for (const id of drop) {
    if (theirs.has(id)) await store.put(recs.find(r => r.id === id));
    else await store.del(id);
  }
  await store.setMeta('keyring', remoteKeyring);
  const hadDev = dev.stored, pres = dev.presence;
  keyring = remoteKeyring; cipher.wipe(); cipher = rc; dirty.clear();
  if (hadDev) { let kept = false; try { kept = await devSave(pres); } catch { kept = false; } if (!kept) await devForget(); }
  lockVault(true); items.clear();
  for (const [id, o] of theirs) items.set(id, o);
  for (const o of keep) items.set(o.id, o);
  opened.clear(); openedSize = 0; indexSoon();
  await bioOff();
  sel = null; tabs = []; act = -1; loadedId = null; $('#tabbar').innerHTML = '';
  enterApp();
  const ok = await syncStart(true);
  if (ok) toast(dev.stored ? 'Notes combined. Your other device\'s password now opens them on a new device.' : `Notes combined. Use your other device's password from now on${(await bioStatus()).available ? `, and turn ${BIO} on again in Settings` : ''}.`);
  return ok;
}

/** Which of this Mac's items to keep (with notebooks and tags matched to theirs) and which to drop. */
function syncMergePlan(theirs) {
  const T = [...theirs.values()];
  const ts = T.find(o => o.type === 'settings'), ms = settings();
  const map = new Map(); // this Mac's notebook or tag id -> the matching one in the folder
  const isNb = id => theirs.get(id)?.type === 'notebook';
  if (ts) {
    for (const k of ['journalNb', 'dailyNb', 'templatesNb']) if (ms[k] && isNb(ts[k])) map.set(ms[k], ts[k]);
    for (const p of Object.keys(PERIODS)) { const a = ms.periodic?.[p]?.nb, b = ts.periodic?.[p]?.nb; if (a && isNb(b)) map.set(a, b); }
  }
  const depth = nb => { let d = 0; for (let p = nb.parentId; p && d < 64; p = items.get(p)?.parentId) d++; return d; };
  const tNbs = T.filter(o => o.type === 'notebook');
  for (const nb of all('notebook').sort((a, b) => depth(a) - depth(b))) {
    if (map.has(nb.id)) continue;
    const parent = nb.parentId ? (map.get(nb.parentId) ?? nb.parentId) : null;
    const m = tNbs.find(t => t.title === nb.title && (t.parentId || null) === parent && ![...map.values()].includes(t.id));
    if (m) map.set(nb.id, m.id);
  }
  for (const t of all('tag')) { const m = T.find(o => o.type === 'tag' && o.title === t.title); if (m) map.set(t.id, m.id); }
  const R = id => map.get(id) ?? id;
  const tNotes = T.filter(o => o.type === 'note' && !o.deletedAt);
  // Two distinct notes can look identical. In particular all vault bodies look empty.
  // Only collapse an unchanged copy of the same record. Uncertain matches keep both.
  const sameNote = (a, b) => b?.type === 'note' && !a.locked && !b.locked &&
    JSON.stringify(a) === JSON.stringify(b);
  const keep = [], drop = [];
  const exDrop = new Set(tNotes.length ? [...items.values()].filter(o => o.type === 'note' && o.example && !o.locked && o.updatedAt === o.createdAt).map(o => o.id) : []);
  const usedHere = id => [...items.values()].some(n => n.type === 'note' && !exDrop.has(n.id) && ((n.notebooks || []).includes(id) || (n.tags || []).includes(id)));
  for (const o of items.values()) {
    let c = o;
    if (tNotes.length && o.example && (exDrop.has(o.id) || ((o.type === 'notebook' || o.type === 'tag') && !usedHere(o.id)) || (o.type === 'reminder' && exDrop.has(o.noteId)))) { drop.push(o.id); continue; }
    if (map.has(o.id) || (o.type === 'settings' && ts) || (o.type === 'vault' && T.some(x => x.type === 'vault'))) { drop.push(o.id); continue; }
    if (o.type === 'note') {
      c = { ...o, notebooks: (o.notebooks || []).map(R), tags: (o.tags || []).map(R) };
      if (sameNote(c, theirs.get(o.id))) { drop.push(o.id); continue; }
    } else if (o.type === 'notebook') c = { ...o, parentId: o.parentId ? R(o.parentId) : null };
    else if (o.type === 'settings') {
      c = { ...o };
      for (const k of ['journalNb', 'dailyNb', 'templatesNb', 'defaultNb', 'homepage']) if (c[k]) c[k] = R(c[k]);
    }
    keep.push(c);
  }
  return { keep, drop };
}

async function syncStart(quiet) {
  try { const st = await syncCall('start'); if (!quiet) toast(st?.error ? `Sync is on, but: ${st.error}` : 'iCloud Drive sync is on'); return true; }
  catch (e) { dialog({ title: "Couldn't Turn On Sync", text: e?.message || String(e), ok: 'OK', cancel: null }); return false; }
}

/** The lock screen on a new Mac: use the notes already in an iCloud Drive folder. */
async function syncJoinFromLock() {
  const msg = $('#lockmsg');
  let info;
  try { info = await chooseSyncFolder(); } catch (e) { msg.textContent = e?.message || String(e); return; }
  if (!info) return;
  if (info.state !== 'existing' || !info.keyring) { msg.textContent = 'That folder has no Alcove notes yet. Choose Get Started, then turn on sync in Settings, under Data.'; return; }
  busy(true, 'Getting your notes…');
  try {
    await syncCall('start');
    keyring = await store.getMeta('keyring');
    if (!keyring) throw new Error("Alcove couldn't read the password file in that folder.");
    adoptDev = true; showLock('unlock');
    $('#locktext').textContent = 'Enter the password you chose for sync on your other device.';
    $('#reset')?.remove();
  } catch (e) { msg.textContent = e?.message || String(e); }
  finally { busy(false); }
}

/** The Mac and iPhone apps call this when the sync folder brought changes. `others` lists, for each note that this
 * device and another one both changed before they synced, the version that lost: [{id, rec}]. Older apps leave it out. */
window.folioSyncChanged = async (ids, keyChanged, others) => {
  if (keyChanged) { try { keyring = await store.getMeta('keyring') || keyring; } catch { /* keep the one we have */ } }
  if (!cipher || (!ids?.length && !others?.length)) return;
  // Changes are coming in: say so straight away, and look again shortly for when they're done.
  syncProgressAt = Date.now();
  if (nextCloudCheck !== Infinity && navigator.onLine) { cloudNotice('Syncing…', 'Getting changes from iCloud Drive', true); cloudSoon(3000); }
  const active = cipher, rival = new Set((others || []).map(o => o.id));
  const kept = new Map(); // changed here but not yet saved: this device's copy wins, and the folder's becomes the other version
  let changed = false, openChanged = false;
  const take = started => async (id, r) => {
    let o = null, bad = false;
    if (r) try { o = await C.openJSON(active, r, C.itemAD(id)); } catch { bad = true; }
    if (cipher !== active) return false;
    // Not yet saved here, being typed in right now, or saved since this copy was read: this device's copy is newer and goes out next.
    if (dirty.has(id) || (id === sel && bodyTimer) || lastSave.get(id) >= started) { kept.set(id, rival.has(id) ? r : null); return; }
    if (bad) return;
    forget(id);
    if (!r) { if (items.get(id)?.stub) indexSoon(); if (items.delete(id)) changed = true; }
    else { const s = slim(o); items.set(id, s); if (s !== o) indexSoon(); changed = true; }
    if (id === sel) openChanged = true;
  };
  const list = ids || [];
  if (lazy) for (let i = 0; i < list.length; i += 200) { await eachRecord(list.slice(i, i + 200), take(performance.now())); if (cipher !== active) return; }
  else { const started = performance.now(), recs = new Map((await store.all()).map(r => [r.id, r])), one = take(started); for (const id of list) if (await one(id, recs.get(id)) === false) return; }
  for (const { id, rec } of others || []) {
    let o;
    try {
      const box = kept.has(id) ? kept.get(id) : JSON.parse(rec);
      if (box) o = await C.openJSON(cipher, box, C.itemAD(id));
    } catch { /* unreadable: nothing to keep */ }
    if (o && await addSyncOthers(items.get(id), o)) { changed = true; if (id === sel) openChanged = true; }
  }
  if (!changed) return;
  if (openChanged) { loadedId = null; if (openLocked?.id === sel) openLocked = null; if (sel && !items.has(sel)) sel = null; }
  renderSide(); renderList(); if (openChanged) renderEditor();
};

// ---------- notes changed on two devices ----------
// Sync keeps the newer copy of a note everywhere. When both devices changed it before they synced, the other copy
// waits on the note (n.syncOthers) until the person picks one. A locked note's other copy stays sealed with the vault.
const otherKey = v => (v.locked ? 'L' + (v.lockbox?.c || '') : 'H' + (v.html || '')) + '\u0000' + (v.title || '');
async function addSyncOthers(n, o) {
  if (!n || n.type !== 'note' || n.deletedAt || o.type !== 'note' || o.deletedAt) return false;
  const list = [...(n.syncOthers || [])], have = new Set([otherKey(n), ...list.map(otherKey)]);
  const add = async v => {
    let w = { title: String(v.title || ''), at: v.updatedAt || v.at || Date.now() };
    if (v.locked) w = { ...w, locked: true, lockbox: v.lockbox, fileRefs:v.fileRefs };
    else if (n.locked) {
      // The note is locked here now: the other copy may only stay if it can be sealed into the vault too.
      if (!vaultC) { toast(`“${n.title || 'Untitled'}” was also changed on another device before it was locked here. Open your vault and sync again to keep that version.`); return; }
      w = { ...w, locked: true, fileRefs:fileRefsIn(v.html), lockbox: await C.sealJSON(vaultC, { html: clean(String(v.html || '')), text: htmlText(String(v.html || '')) }, C.lockAD(n.id)) };
    } else w.html = clean(String(v.html || ''));
    const k = otherKey(w); if (have.has(k)) return; have.add(k); list.push(w);
  };
  await add(o);
  for (const v of o.syncOthers || []) await add(v);
  if (list.length === (n.syncOthers || []).length) return false;
  n.syncOthers = list.slice(-5); save(n); queueList();
  if (sel !== n.id) toast(`“${n.title || 'Untitled'}” was changed on two devices. Open it to choose which version to keep.`);
  return true;
}
async function otherHtml(n, v) {
  if (!v.locked) return v.html || '';
  if (!(await ensureVault('Enter your vault password to see the other version.'))) return null;
  try { return clean((await openVaultBody(vaultC, n.id, v.lockbox)).html || ''); } catch { toast("That version couldn't be decrypted."); return null; }
}
async function resolveSyncOther(n, how) {
  const v = n.syncOthers?.[0]; if (!v) return;
  if (how === 'view') {
    const h = await otherHtml(n, v); if (h == null) return;
    return dialog({ title: `Other Version: ${v.title || 'Untitled'}`, html: `<div class="sharepeek">${clean(h)}</div>`, ok: 'Close', cancel: null, wide: true });
  }
  await commitBody();
  if (how === 'theirs') {
    if (v.locked) { if (!n.locked) all('version').filter(x => x.noteId === n.id).forEach(x => removeItem(x.id)); n.locked = true; n.lockbox = v.lockbox; n.fileRefs = v.fileRefs; n.html = ''; n.text = ''; lockedTitle(n); openLocked = null; }
    else { if (n.locked) return toast('This note is locked here. Choose Keep Both to keep the other version as its own note.'); snapshot(n, true); n.html = v.html; n.text = htmlText(v.html); }
    n.title = v.title;
  } else if (how === 'both') {
    const now = Date.now(), id = C.uid();
    const copy = { ...n, id, title: `${v.title || 'Untitled'} (Other Version)`, notebooks: [...(n.notebooks || [])], tags: [...(n.tags || [])], pinned: false, favorite: false, createdAt: now, updatedAt: now };
    delete copy.daily; delete copy.period; delete copy.pkey; delete copy.fileRefs; delete copy.syncOthers; delete copy.autoTitle; delete copy.example;
    if (v.locked) {
      const h = await otherHtml(n, v); if (h == null) return;
      Object.assign(copy, { locked: true, fileRefs:v.fileRefs, html: '', text: '', lockbox: await sealVaultBody(vaultC, id, await openVaultBody(vaultC, n.id, v.lockbox)) });
    } else Object.assign(copy, { locked: false, lockbox: undefined, html: v.html, text: htmlText(v.html) });
    save(copy); toast('The other version is saved as its own note.');
  }
  n.syncOthers = n.syncOthers.slice(1); if (!n.syncOthers.length) delete n.syncOthers;
  touch(n); loadedId = null; renderAll();
}
// Both versions side by side, with the lines that differ marked, so you can see which to keep.
function renderSyncBar() {
  let bar = $('#syncbar'); const n = sel && items.get(sel), v = n && !n.deletedAt && n.syncOthers?.[0];
  if (!v) { bar?.remove(); return; }
  if (!bar) { bar = document.createElement('div'); bar.id = 'syncbar'; $('#meta').after(bar); }
  const more = n.syncOthers.length > 1 ? ` (1 of ${n.syncOthers.length})` : '';
  const hereLocked = n.locked && openLocked?.id !== n.id, mineText = n.locked ? (openLocked?.id === n.id ? htmlText(openLocked.html || '') : '') : n.text || '';
  const lines = t => String(t).split('\n').map(x => x.trim()).filter(Boolean);
  const a = [...(n.title !== v.title ? [n.title || 'Untitled'] : []), ...lines(mineText)];
  const b = [...(n.title !== v.title ? [v.title || 'Untitled'] : []), ...(v.locked ? [] : lines(htmlText(v.html || '')))];
  const inA = new Set(a), inB = new Set(b);
  // Start each preview a line before the first difference, so the change shows without scrolling.
  let k = 0; while (k < a.length && k < b.length && a[k] === b[k]) k++;
  const pv = (l, other, locked) => locked ? '<p class="sb-none">Locked. See it to open your vault.</p>'
    : l.length ? l.slice(Math.max(0, k - 1), Math.max(0, k - 1) + 6).map(x => other.has(x) ? `<p>${esc(x)}</p>` : `<p><mark>${esc(x)}</mark></p>`).join('') : '<p class="sb-none">Empty</p>';
  const when = t => esc(whenLabel(t).replace(/^(Today|Yesterday|Tomorrow)/, m => m.toLowerCase()));
  bar.innerHTML = `<div class="sb-t">Changed on this ${DEV} and another device${more}. Pick the one to keep:</div>`
    + `<div class="sb-cmp"><div class="sb-v on"><b>This ${DEV} · ${when(n.updatedAt)}</b><div class="sb-pv">${pv(a, inB, hereLocked)}</div><button class="btn primary" data-so="mine">Keep This One</button></div>`
    + `<div class="sb-v"><b>Other device · ${when(v.at)}</b><div class="sb-pv">${pv(b, inA, v.locked)}</div><button class="btn" data-so="theirs">Keep This One</button></div></div>`
    + `<div class="sb-a"><button class="btn" data-so="view">See Other in Full</button><button class="btn" data-so="both">Keep Both</button></div>`;
  bar.onclick = e => { const b = e.target.closest('[data-so]'); if (b) resolveSyncOther(n, b.dataset.so); };
}

async function syncOff() {
  const v = await dialog({ title: 'Turn Off iCloud Drive Sync?', text: `Your notes stay on this ${DEV}. Any copies already in iCloud stay there. New changes won’t sync.`, ok: 'Turn Off' });
  if (!v) return false;
  if (cloudWorking) { toast('Wait for the current iCloud check to finish, then try again.'); return false; }
  try {
    await store.setMeta('cloud.pending', false); await store.setMeta('cloud.hush', true);
    cloudState(await syncCall('off'));
    return true;
  } catch (e) { toast('Could not turn off sync. ' + (e.message || e)); return false; }
}

// ---------- settings ----------
// A tap that acts as the finger lifts (iPhone). A drag or a long press doesn't count, and the click that follows is skipped.
function quickTap(root, sel, act) {
  const hit = (target, point) => typeof sel === 'function' ? sel(target, point) : target.closest(sel);
  let st = null;
  root.addEventListener('touchcancel', () => { st = null; });
  root.addEventListener('touchstart', e => { const t = e.touches[0]; st = e.touches.length === 1 ? { x: t.clientX, y: t.clientY, at: Date.now(), el: hit(e.target, t) } : null; }, { passive: true });
  root.addEventListener('touchend', e => {
    const t = e.changedTouches[0], s0 = st; st = null;
    if (!s0?.el || Date.now() - s0.at > 600 || Math.hypot(t.clientX - s0.x, t.clientY - s0.y) > 10) return;
    if (!e.cancelable || hit(e.target, t) !== s0.el) return;
    e.preventDefault(); act(s0.el);
  }, { passive: false });
}
async function openSettings(pane) {
  const direct = !!pane; pane ||= 'general';
  const s = settings(); const vm = vaultMeta(); const bio = await bioStatus(); const upd = await updStatus(); const sy = syncH() ? await syncStatus() : null; await devStatus();
  const openMode = dev.stored ? (dev.presence ? 'presence' : 'none') : 'password';
  const openOpts = [...(dev.canPresence ? [['presence', presenceLabel()]] : []), ['none', 'Nothing, Just Open'], ...(hasPw() ? [['password', 'My Alcove Password']] : [])];
  const opt = (id, val, list) => `<select id="${id}">${list.map(([v, l]) => `<option value="${v}" ${v == val ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  const sw = (id, on, label) => `<label class="switch"><input type="checkbox" id="${id}" ${on ? 'checked' : ''} aria-label="${esc(label || '')}"><span></span></label>`;
  const line = (label, help, ctrl, extra = '') => `<div class="line"${extra}><div>${label}${help ? `<small>${help}</small>` : ''}</div>${ctrl}</div>`;
  const fmt = ds('dailyFormat'), isPreset = DATE_PRESETS.includes(fmt), tk = dayKey(new Date()), now = new Date();
  const nbPath = n => { const t = []; for (let x = n, i = 0; x && i < 64; x = items.get(x.parentId), i++) t.unshift(x.title); return t.join(' / '); };
  const nbList = all('notebook').map(n => [n.id, esc(nbPath(n))]).sort((a, b) => a[1].localeCompare(b[1]));
  const nbOpts = [['', 'None'], ...nbList];
  const tplOpts = [['', 'None'], ...templateList().map(n => [n.id, esc(n.title || 'Untitled')])];
  const wsName = i => DAYNAMES(i).toLocaleDateString(calLocale(), { weekday: 'long' });
  const sysL = sysLocale();
  const TOK = 'Use YYYY for year, MMMM for month, D for day, dddd for weekday, w for week and Q for quarter. Put words in [brackets].';
  const perSec = p => {
    const c = pcfg(p), P = PERIODS[p], pre = P.presets.includes(c.format), pk = periodKey(p, now);
    const nbVal = c.nb === undefined ? '__auto' : c.nb;
    const nbList = c.nb === undefined ? [['__auto', `Daily Notes / ${esc(P.nb)} (made with the first note)`], ...nbOpts] : nbOpts;
    return `<div class="phead"><span>${P.label}</span>${sw('s_on_' + p, c.on, `${P.label} Notes`)}</div>
    <div class="pbody${c.on ? '' : ' hidden'}" id="s_pb_${p}">
    ${line('Note Title', '', opt('s_ps_' + p, pre ? c.format : 'custom', [...P.presets.map(f => [f, esc(periodTitle(p, pk, f))]), ['custom', 'Custom…']]), ' data-note-title')}
    ${line('Custom Format', `${esc(TOK)}<br>Preview <b class="prev" id="s_pv_${p}">${esc(periodTitle(p, pk))}</b>`, `<input class="field sm" id="s_pf_${p}" value="${esc(c.format)}" placeholder="${esc(P.format)}" spellcheck="false" aria-label="${P.label} note format">`, ` id="s_pcl_${p}"${pre ? ' hidden' : ''}`)}
    ${line('New Note Location', `New ${P.noun}s are placed in this notebook`, opt('s_pn_' + p, nbVal, nbList))}
    ${line('Template', 'Applies to new pages. Choose None to start blank.', opt('s_pt_' + p, c.template || '', tplOpts))}
    </div>`;
  };
  const ouraState = ouraBridge() ? await ouraCall('status').catch(() => 'unavailable') : 'unavailable';
  if (!cipher || settings() !== s) return;
  const look = s.theme || 'folio', mode = s.mode || 'system';
  const panes = [
    ['general', 'General', 'gear', `
  ${line('Homepage', 'Where Alcove opens after you unlock it', opt('s_home', settings().homepage || 'notes', [['notes', 'Notes'], ['daily', 'Daily Notes'], ['favorites', 'Favorites'], ...nbList.map(([v, l]) => [v, l])]))}
  ${line('Open on Start', 'The note Alcove opens for you, ready to type', opt('s_start', s.startOpen || 'daily', START_OPTS))}
  ${line('Note to Open', 'Search for the note Alcove opens', `<button type="button" class="btn npbtn" id="s_startfile">${esc(items.get(s.startFile)?.title || (s.startFile && items.get(s.startFile) ? 'Untitled' : 'No note chosen'))}</button>`, (s.startOpen || 'daily') === 'file' ? ' id="s_startfrow"' : ' id="s_startfrow" hidden')}
  ${line('Only the First Time Each Day', 'After the first launch each day, return to your last note. Turn this off to use your start setting on every unlock or after 10 minutes away.', sw('s_startonce', s.startOnce === true, 'Only the first time each day'), (s.startOpen || 'daily') === 'home' ? ' id="s_startorow" hidden' : ' id="s_startorow"')}
  ${line('Default Notebook', 'New notes made outside a notebook go here', opt('s_defnb', defaultNb() || '', [['', 'None'], ...nbList]))}
  ${upd ? `${line('Updates', `<span id="s_updnote">${upd.ready ? `Version ${upd.ready} is ready.` : `You have version ${upd.version}.`}</span>`, upd.ready ? '<button type="button" class="btn" id="s_upd" data-ready>Reload Now</button>' : '<button type="button" class="btn" id="s_upd">Check Now</button>')}
  ${line('Check Automatically', 'Looks for a new version every few hours. GitHub only sees that a copy of Alcove checked, never your notes.', sw('s_updauto', !!upd.auto, 'Check for updates automatically'))}` : ''}`],
    ['appearance', 'Appearance', 'paint', `
  ${line('Mode', `Match your ${DEV}, or keep it light or dark`, opt('s_mode', mode, [['system', 'Match System'], ['light', 'Light'], ['dark', 'Dark']]))}
  ${line('Show Note Counts', 'Numbers beside each item in the sidebar', sw('s_counts', s.sideCounts !== false, 'Show note counts in the sidebar'))}
  <div class="line col"><div>Theme<small>Colors for the whole app</small></div>
  <div class="themes" role="radiogroup" aria-label="Theme">${THEMES.map(([id, name]) => `<button type="button" class="thm${id === look ? ' on' : ''}" data-tp="${id}" role="radio" aria-checked="${id === look}"><span class="tprev"><i class="ts"></i><i class="tl"><b></b><b></b><b></b></i><i class="te"><b></b><b></b></i></span><span class="tn">${name}</span></button>`).join('')}</div></div>
  <div class="phead"><span>Notes</span></div>
  ${line('Font', 'The typeface for your notes', opt('s_nfont', s.noteFont || 'system', Object.entries(NOTE_FONTS).map(([v, [l]]) => [v, l])))}
  ${line('Text Size', 'Headings grow and shrink with it', opt('s_nsize', s.noteScale ? 'custom' : s.noteSize || 'default', [...Object.entries(NOTE_SIZES).map(([v, [l, f]]) => [v, `${l} · ${Math.round((PHONE ? 15 : 14) * f)}px`]), ...(s.noteScale ? [['custom', `Custom · ${notePx()}px`]] : [])]))}
  ${line('Line Spacing', 'Room between lines of text', opt('s_nlead', s.noteLeading || 'default', Object.entries(NOTE_LEADING).map(([v, [l]]) => [v, l])))}
  ${PHONE ? '' : line('Line Width', 'How wide a note can get on a big window', opt('s_nwidth', s.noteWidth || 'default', Object.entries(NOTE_WIDTHS).map(([v, [l]]) => [v, l])))}`],
    ['keyboard', 'Keyboard Shortcuts', 'cmd', hotkeyPane],
    ['toolbar', 'Toolbar', 'edit', `<p class="pintro">Choose tools for the toolbar. The rest are in More (•••).</p>
  <div class="phead"><span>Buttons</span><button type="button" class="btn" id="s_tbreset">Reset</button></div><div class="pbody" id="s_tblist"></div>
  <p class="pintro">${PHONE ? 'Use the arrows to reorder tools.' : 'Drag a button to move it, or use its arrows.'}</p>`],
    ['daily', 'Daily Notes', 'cal', `<p class="pintro">Choose how each note starts. Changing the title style also updates existing calendar notes you haven’t renamed.</p>
  <div class="phead"><span>Daily</span></div><div class="pbody">
  ${line('Note Title', '', opt('s_df', isPreset ? fmt : 'custom', [...DATE_PRESETS.map(p => [p, esc(dailyTitle(tk, p))]), ['custom', 'Custom…']]), ' data-note-title')}
  ${line('Custom Format', `${esc(TOK)}<br>Preview <b class="prev" id="s_cfprev">${esc(dailyTitle(tk, fmt))}</b>`, `<input class="field sm" id="s_cf" value="${esc(fmt)}" spellcheck="false" aria-label="Custom date format">`, ` id="s_cfline"${isPreset ? ' hidden' : ''}`)}
  ${line('New Note Location', 'New daily notes are placed in this notebook', opt('s_dnb', s.dailyNb || '', nbOpts))}
  ${line('Template', 'Daily notes start blank unless you choose a template.', opt('s_tpl', ds('dailyTemplate'), tplOpts))}
  </div>
  ${Object.keys(PERIODS).map(perSec).join('')}`],
    ['calendar', 'Calendar', 'cal', `
  ${line('Start Week On', 'Choose the first day of the week. Locale Default follows your language for dates.', opt('s_ws', ds('weekStart'), [['locale', `Locale Default (${esc(wsName(localeWeekStart(calLocale())))})`], ...[0, 1, 2, 3, 4, 5, 6].map(i => [String(i), esc(wsName(i))])]))}
  ${line('Confirm Before Creating', 'Ask before a calendar click creates a note', sw('s_cc', ds('confirmCreate'), 'Confirm before creating a new note'))}
  ${line('Show Week Number', 'Add a column with the week number', sw('s_sw', ds('showWeek'), 'Show week number'))}`],
    ['flashback', 'Flashback', 'flash', `<p class="pintro">Shows notes from earlier on this day in the right sidebar, directly beneath the calendar. Turn on Every to repeat a time span all the way back: every 1 year shows 1 year ago, 2 years ago, and so on.</p>
  <div class="phead"><span>Time Spans</span><button type="button" class="ib" id="s_fbadd" title="Add Time Span" aria-label="Add time span">${ic('plus', 'currentColor', 15)}</button></div>
  <div id="s_fbspans"></div>
  <div class="phead"><span>General</span></div>
  ${line('Lookup Margin', 'The number of days to include before and after the date being checked', `<span class="rng"><b id="s_fbmv">${fbCfg().margin}</b><input type="range" id="s_fbm" min="0" max="7" step="1" value="${fbCfg().margin}" aria-label="Lookup margin in days"></span>`)}
  ${line('Sort Order', 'Order time spans and notes either by newest or oldest first', opt('s_fbsort', fbCfg().sort, [['newest', 'Newest First'], ['oldest', 'Oldest First']]))}
  ${line('Date Based on Selected Note', 'Use the date of the open daily note instead of today', sw('s_fbsel', fbCfg().bySelected, 'Date based on selected note'))}`],
    ['templates', 'Templates', 'tpl', `
  ${line('Template Notebook', 'Notes in this notebook are offered as templates', opt('s_tnb', templatesNb() || '', [['', 'Any Note'], ...all('notebook').sort(byTitle).map(n => [n.id, esc(n.title)])]))}
  ${line('Starter Templates', 'Add back any of the starter templates you deleted', '<button type="button" class="btn" id="s_tadd">Add</button>')}
  <div class="vars"><b>Variables you can use in a template</b><code>{{title}}</code> the note's title<br><code>{{date}}</code> the note's date, or today, in your daily note format<br><code>{{date:YYYY-MM-DD}}</code> the date in any format<br><code>{{noteworthy}}</code> U.S. holidays and observances, plus seasonal events (2025–2035)<br><code>{{time}}</code> the time now, or <code>{{time:HH:mm}}</code><br><code>{{weekstart:MMM D}}</code> and <code>{{weekend:MMM D}}</code> the first and last day of the week<br><code>{{monday:MMM D}}</code> any day of the note's week</div>`],
    ['security', 'Security', 'shield', `
  ${dev.available ? line('Unlock Alcove With', 'What Alcove asks for before it shows your notes', opt('s_open', openMode, openOpts)) : ''}
  ${openMode === 'none' ? '' : line('Lock Alcove After', openMode === 'password' ? 'You type your password again after this' : `Then it asks for ${presenceWord()} again`, opt('s_al', s.autolock, [[1, '1 minute'], [5, '5 minutes'], [15, '15 minutes'], [30, '30 minutes'], [60, '1 hour'], [0, 'Never']]))}
  ${bioH() && openMode === 'password' ? line(`Unlock with ${BIO}`, bio.available ? `Use ${BIO === 'Face ID' ? 'your face' : 'your fingerprint'} instead of typing your password. The password still works.` : `${BIO} isn't set up on this ${DEV}`, bio.available ? sw('s_bio', bio.enabled, `Unlock with ${BIO}`) : '') : ''}
  ${line(hasPw() ? 'App Password' : 'Password', hasPw() ? (openMode === 'password' ? 'The password that opens Alcove' : 'Opens your notes on a new device, and for iCloud sync') : 'None yet. iCloud sync asks you to add one, so your other devices can open your notes.', `<button type="button" class="btn" id="s_pw">${hasPw() ? 'Change' : 'Add'}</button>`)}
  ${line('Private Vault', vm ? 'A second password for locked notes' : 'Not set up yet', `<button type="button" class="btn" id="s_vault">${vm ? 'Lock now' : 'Set up'}</button>`)}
  ${line('Keep Vault Open For', 'After this, locked notes close again', opt('s_vt', s.vaultTimeout, [[1, '1 minute'], [5, '5 minutes'], [10, '10 minutes'], [30, '30 minutes'], [0, 'Until Alcove locks']]))}
`],
    ['data', 'Data', 'dl', `
  <details id="s_privacy"><summary>Privacy Policy</summary>
<p><strong>Your library</strong><br>Alcove stores your notes, attachments and settings in an encrypted library. No Alcove account is required. The developer does not operate a server that receives your library, sell your data or use advertising trackers. Apple handles device authentication. Alcove does not receive your biometric information.</p>
<p><strong>Sync and recovery</strong><br>When iCloud sync is enabled, Apple stores encrypted library files in your iCloud Drive and recovery material in iCloud Keychain. You can check or turn off sync in Settings → Data. If you choose a different sync folder, its provider handles the encrypted files. Turning off sync does not erase existing copies.</p>
<p><strong>Optional integrations</strong><br>If you connect Oura, Alcove stores an access token in the device Keychain and requests sleep, activity and readiness summaries directly from Oura for the selected day. Oura receives the request, date and token under its own privacy policy. Summaries are held in memory until you lock Alcove or disconnect. Disconnect in Settings → Data to remove the saved token. You can also revoke access with Oura.</p>
<p><strong>Cycle tracking</strong><br>If enabled, Alcove uses the period dates you enter to estimate cycle timing. The log is encrypted on this device and excluded from Alcove sync and backups. Remove entries through the daily note’s cycle controls. Turning tracking off hides the log and keeps the dates. Anything you type into an ordinary note follows your library’s sync and backup settings.</p>
<p><strong>Sharing and imports</strong><br>If you download linked pictures, the image host receives the request, including the image address and your IP address. When you share or export a note, the destination you choose can read its contents. Keep unencrypted exports private.</p>
<p><strong>Retention and deletion</strong><br>Notes stay in your library until permanently deleted. Empty Trash to remove deleted notes sooner. Independent backups, exports, shared copies and files kept by other providers must be managed separately.</p>
<p><strong>Support</strong><br>Apple may share diagnostics according to your device settings. If you contact support, the developer receives the information you send and uses it to respond. Do not send notes, health data, passwords or access tokens. Find contact details on the App Support page linked from the App Store.</p>
  </details>
  ${line('Keep Deleted Notes For', 'Then they are removed from Trash', opt('s_td', s.trashDays, [[1, '1 day'], [7, '7 days'], [14, '14 days'], [30, '30 days'], [90, '90 days'], [365, '1 year'], [0, 'Never']]))}
  ${sy?.cloudAvailable && !sy.on && (sy.cloudPending || sy.cloudEnabled) ? line('iCloud Sync', esc(`Not syncing yet. Your notes stay on this ${DEV} while Alcove retries.${cloudReason ? ' ' + cloudReason : ''}`), '<button type="button" class="btn" id="s_cloud">Retry</button><button type="button" class="btn" id="s_syncoff">Turn Off</button>') :
    sy?.cloudAvailable && !sy.on ? line('iCloud Sync', `Off. These notes are only on this ${DEV}. Connect to have the same notes on your Mac and iPhone.`, '<button type="button" class="btn" id="s_cloud">Connect</button>') : ''}
  ${sy && ((!sy.cloudEnabled && !sy.cloudPending) || sy.on) ? line(sy.cloudEnabled ? 'iCloud Sync' : sy.cloudAvailable && !sy.on ? 'Sync With Another Folder' : 'Manual Folder Sync', `<span id="s_synctext">${esc(syncLine(sy))}</span>`, sy.on ? '<span style="display:flex;gap:6px"><button type="button" class="btn" id="s_syncnow">Sync Now</button><button type="button" class="btn" id="s_syncoff">Turn Off</button></span>' : '<button type="button" class="btn" id="s_syncon">Turn On</button>') : ''}
  ${sy?.cloudEnabled && sy.on ? line('iCloud Backups', 'Encrypted copies in iCloud Drive', '<span style="display:flex;gap:6px"><button type="button" class="btn" id="s_cloudbk">Back Up Now</button><button type="button" class="btn" id="s_history">Browse</button></span>') : ''}
  ${line('Encrypted Backup', 'A copy of everything, still locked with your password', '<span style="display:flex;gap:6px"><button type="button" class="btn" id="s_bk">Export</button><button type="button" class="btn" id="s_rs">Restore</button></span>')}
  ${line('Markdown ZIP', 'Unencrypted notes and files, excluding vault notes', '<button type="button" class="btn" id="s_md">Export</button>')}
  ${line('Import Notes', 'From Day One, Journey, Diarium, Daylio, Evernote, Google Keep, Bear, Obsidian, Notesnook and more', '<button type="button" class="btn" id="s_nn">Import</button>')}
  ${line('Storage', store.native ? `Encrypted records in one database file on this ${DEV}` : store.persistent ? 'Encrypted records in this browser (IndexedDB)' : 'Memory only. Notes vanish on reload.', store.native && !PHONE ? '<button type="button" class="btn" id="s_reveal">Show in Finder</button>' : '')}
  <h3>Integrations</h3>
  ${garminBridge() ? line('Garmin', '<span id="garminStatus" role="status">Personal API · This device only</span>', '<button type="button" class="btn" id="s_garmin" disabled>Checking…</button>') : ''}
  ${ouraState === 'unavailable' ? '' : line('Oura', '<span id="ouraStatus">Sleep, readiness and activity</span>', '<button type="button" class="btn" id="s_oura"></button>')}
  ${line('Cycle Tracking', 'This device only', sw('s_cycle', cycleEnabled, 'Cycle Tracking'))}
  <h3>Danger Zone</h3>
  ${line('Reset Alcove', store.native ? 'Remove local data or erase your library.' : 'Erase the library in this browser.', '<button type="button" class="btn danger" id="s_wipe">Reset…</button>')}`],
    ['advanced', 'Advanced', 'more', `<p class="pintro">Extra controls for dates, new note titles and the sidebar. Alcove works fine if you leave these as they are.</p>
  <div class="phead"><span>Dates and Times</span></div>
  ${line('Date Format', 'How dates show around Alcove. Daily notes keep their own format.', opt('s_appdf', appDateFmt(), APP_DATE_FMTS.map(f => [f, esc(`${f}  ·  ${fmtDate(now, f)}`)])))}
  ${line('Day Format', 'How days of the week show', opt('s_dayfmt', s.dayFormat || 'short', [['short', `Short (${esc(fmtWeekday(now, false))})`], ['long', `Long (${esc(fmtWeekday(now, true))})`]]))}
  ${line('Time Format', 'How times show', opt('s_timefmt', s.timeFormat || 'system', [['system', 'Match System'], ['12', `12-hour (${esc(new Date(now).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true }))})`], ['24', `24-hour (${esc(new Date(now).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }))})`]]))}
  ${line('Language for Dates', "Month and day names in a language other than your system's", opt('s_loc', ds('locale'), [['system', `Same as System (${esc(sysL.toLowerCase())})`], ...LOCALES]))}
  <div class="phead"><span>New Notes</span></div>
  <div class="line col"><div>Title Format<small>The title Alcove gives a note you leave untitled. Leave this empty to keep Untitled.</small></div>
  <input class="field" id="s_titlefmt" value="${esc(titleFmt())}" placeholder="Untitled" spellcheck="false" autocomplete="off" aria-label="Title format">
  <div class="tkeys" aria-label="Add to the title format">${TITLE_KEYS.map(([k, d]) => `<button type="button" class="tkey" data-tkey="${k}" title="${esc(d)}">${k.slice(1, -1)}</button>`).join('')}</div>
  <small class="tprev">Tap to add. headline is the first line of the note, count is the number of notes plus one. Looks like: <b class="prev" id="s_titleprev">${esc(autoTitle({ createdAt: Date.now() }, 'First line of the note') || 'Untitled')}</b></small></div>
  <div class="phead"><span>Sidebar</span></div>
  ${line('Default Sidebar View', 'The sidebar view Alcove opens on', opt('s_deftab', s.defaultTab || 'last', [['last', 'Last Used'], ['home', 'Home'], ['notebooks', 'Notebooks'], ['tags', 'Tags and Colors']]))}`],
  ];
  const html = `<div class="paneTitle"><button type="button" class="setback" aria-label="Back to Settings">${ic('back','currentColor',21)}</button><strong></strong></div><div class="setwrap"><nav class="setnav" role="tablist" aria-label="Settings sections">${panes.map(([id, label, icon]) => `<button type="button" role="tab" data-pane="${id}" aria-selected="${id === pane}" class="${id === pane ? 'on' : ''}">${ic(icon, 'currentColor', 14)}<span>${id === 'keyboard' ? 'Shortcuts' : label}</span></button>`).join('')}</nav>
  <div class="set">${panes.map(([id, label, , h]) => `<section data-pane="${id}"${id === pane ? '' : ' hidden'}><h4>${label}</h4>${h}</section>`).join('')}</div></div>`;
  dialog({ title: 'Settings', html, ok: null, cancel: 'Done', wide: 'wide xwide setdlg', onOpen: f => {
    const place = () => {
      stopRecording();
      const selected = f.querySelector('.setnav .on');
      f.querySelector('.paneTitle strong').textContent = selected?.textContent || 'Settings';
      setPlace = { pane: selected?.dataset.pane || 'general', inpane: f.classList.contains('inpane') };
    };
    const $f = x => f.querySelector(x);
    initKeyEditor(f);
    void setupGarmin($f('#s_garmin'), $f('#garminStatus'));
    const openPane = b => {
      f.querySelectorAll('.setnav [data-pane]').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-selected', on); });
      f.querySelectorAll('section[data-pane]').forEach(x => { x.hidden = x.dataset.pane !== b.dataset.pane; });
      $f('.set').scrollTop = 0; f.classList.add('inpane'); place();
    };
    f.querySelector('.setnav').addEventListener('click', e => { const b = e.target.closest('[data-pane]'); if (b) openPane(b); });
    // iPhone: open a section as the finger lifts. iOS sometimes swallowed the first tap on this freshly shown list.
    if (PHONE) quickTap(f, '.acts [data-x]', () => {
      f.querySelector(':focus')?.blur();
      f.close();
    });
    if (PHONE) quickTap(f.querySelector('.setnav'), '[data-pane]', openPane);
    if (direct) f.classList.add('inpane');
    place();
    const back = () => { f.classList.remove('inpane'); $f('.setnav').scrollTop = 0; place(); };
    $f('.setback').onclick = back;
    if (PHONE) quickTap(f.querySelector('.paneTitle'), '.setback', back);
    // general
    $f('#s_home').onchange = e => { s.homepage = e.target.value === 'notes' ? '' : e.target.value; save(s); renderSide(); };
    $f('#s_defnb').onchange = e => { s.defaultNb = e.target.value; save(s); renderSide(); };
    $f('#s_start').onchange = e => {
      s.startOpen = e.target.value; save(s);
      $f('#s_startfrow').hidden = s.startOpen !== 'file'; $f('#s_startorow').hidden = s.startOpen === 'home';
      if (s.startOpen === 'file' && !(s.startFile && items.get(s.startFile))) $f('#s_startfile').click();
    };
    $f('#s_startfile').onclick = e => {
      const open = f.querySelector('.notepick'); if (open) return open.remove();
      notePicker(e.currentTarget, n => { s.startFile = n.id; save(s); $f('#s_startfile').textContent = n.title || 'Untitled'; });
    };
    $f('#s_startonce').onchange = e => { s.startOnce = e.target.checked; save(s); };
    $f('#s_counts').onchange = e => { s.sideCounts = e.target.checked; save(s); renderSide(); };
    for (const [id, key] of [['#s_nfont', 'noteFont'], ['#s_nsize', 'noteSize'], ['#s_nlead', 'noteLeading'], ['#s_nwidth', 'noteWidth']]) {
      const el = $f(id); if (el) el.onchange = e => {
        if (e.target.value === 'custom') return;
        if (key === 'noteSize') delete s.noteScale;
        s[key] = e.target.value === 'default' || e.target.value === 'system' ? undefined : e.target.value; save(s); applyType(s); renderTB();
      };
    }
    $f('#s_deftab').onchange = e => { s.defaultTab = e.target.value; save(s); };
    $f('#s_titlefmt').oninput = e => { s.titleFormat = e.target.value; save(s); $f('#s_titleprev').textContent = autoTitle({ createdAt: Date.now() }, 'First line of the note') || 'Untitled'; const n = sel && items.get(sel); if (n && !n.title) $('#title').placeholder = autoTitle(n, '') || 'Title'; };
    $f('.tkeys').onclick = e => { const k = e.target.closest('[data-tkey]'); if (!k) return; const t = $f('#s_titlefmt'); t.value = `${t.value}${t.value && !/\s$/.test(t.value) ? ' ' : ''}${k.dataset.tkey}`; t.dispatchEvent(new Event('input')); };
    const redate = () => { renderList(); renderFoot(); renderMeta(); };
    $f('#s_appdf').onchange = e => { s.dateFormat = e.target.value; save(s); redate(); };
    $f('#s_dayfmt').onchange = e => { s.dayFormat = e.target.value; save(s); redate(); };
    $f('#s_timefmt').onchange = e => { s.timeFormat = e.target.value; save(s); redate(); };
    if ($f('#s_upd')) $f('#s_upd').onclick = e => 'ready' in e.target.dataset ? updInstall() : updCheck(e.target, $f('#s_updnote'));
    if ($f('#s_updauto')) $f('#s_updauto').onchange = e => updH()?.postMessage({ op: 'setAuto', on: e.target.checked });
    // journal flashback
    const fbList = () => {
      const sp = fbCfg().spans;
      $f('#s_fbspans').innerHTML = sp.length ? sp.map((x, i) => `<div class="fbrow" data-i="${i}"><div class="fbhd"><span>Time Span ${i + 1}</span><small>${esc(fbSpanText(x))}</small>
        <button type="button" class="ib" data-fbrm title="Remove" aria-label="Remove time span ${i + 1}">${ic('x', 'currentColor', 14)}</button></div>
        <div class="fbctl"><span class="rng"><b>${x.n}</b><input type="range" min="1" max="24" step="1" value="${x.n}" data-fb="n" aria-label="Time span ${i + 1} amount"></span>
        <select data-fb="unit" aria-label="Time span ${i + 1} unit">${FB_UNITS.map(u => `<option value="${u}"${u === x.unit ? ' selected' : ''}>${u}</option>`).join('')}</select>
        <span class="every" title="Repeat all the way back"><span>Every</span>${sw('s_fbe' + i, x.every, `Repeat time span ${i + 1}`)}</span></div></div>`).join('') : '<p class="pintro">No time spans. Add one with the plus button.</p>';
    };
    fbList();
    const fbSet = (i, patch) => { const sp = fbCfg().spans.map(x => ({ ...x })); sp[i] = { ...sp[i], ...patch }; setFb({ spans: sp }); renderFlash(); return sp[i]; };
    $f('#s_fbspans').addEventListener('input', e => {
      const r = e.target.closest('.fbrow'); if (!r) return; const i = +r.dataset.i;
      let x;
      if (e.target.dataset.fb === 'n') { x = fbSet(i, { n: +e.target.value }); e.target.previousElementSibling.textContent = x.n; }
      else if (e.target.dataset.fb === 'unit') x = fbSet(i, { unit: e.target.value });
      else if (e.target.type === 'checkbox') x = fbSet(i, { every: e.target.checked });
      if (x) r.querySelector('small').textContent = fbSpanText(x);
    });
    $f('#s_fbspans').addEventListener('click', e => {
      const b = e.target.closest('[data-fbrm]'); if (!b) return;
      const i = +b.closest('.fbrow').dataset.i; setFb({ spans: fbCfg().spans.filter((_, j) => j !== i) }); fbList(); renderFlash();
    });
    $f('#s_fbadd').onclick = () => { setFb({ spans: [...fbCfg().spans, { n: 1, unit: 'week', every: false }] }); fbList(); renderFlash(); };
    $f('#s_fbm').oninput = e => { setFb({ margin: +e.target.value }); $f('#s_fbmv').textContent = e.target.value; renderFlash(); };
    $f('#s_fbsort').onchange = e => { setFb({ sort: e.target.value }); renderFlash(); };
    $f('#s_fbsel').onchange = e => { setFb({ bySelected: e.target.checked }); renderFlash(); };
    // appearance
    $f('#s_mode').onchange = e => { s.mode = e.target.value; save(s); applyTheme(s.theme, s.mode); };
    $f('.themes').addEventListener('click', e => {
      const b = e.target.closest('[data-tp]'); if (!b) return;
      s.theme = b.dataset.tp; save(s); applyTheme(s.theme, s.mode);
      f.querySelectorAll('.thm').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b); });
    });
    // daily
    const setFmt = nf => { const of = ds('dailyFormat'); if (!nf.trim() || nf === of) return; s.dailyFormat = nf; save(s); const c = renameDailies(of, nf); renderAll(); if (c) toast(`Renamed ${c} daily note${c === 1 ? '' : 's'}`); };
    $f('#s_df').onchange = e => { const v = e.target.value; $f('#s_cfline').hidden = v !== 'custom'; if (v === 'custom') { $f('#s_cf').focus(); return; } $f('#s_cf').value = v; $f('#s_cfprev').textContent = dailyTitle(tk, v); setFmt(v); };
    $f('#s_cf').oninput = e => { $f('#s_cfprev').textContent = e.target.value.trim() ? dailyTitle(tk, e.target.value) : '—'; };
    $f('#s_cf').onchange = e => {
      const nf = e.target.value.trim() || DAILY_DEFAULTS.dailyFormat;
      e.target.value = nf;
      $f('#s_df').value = DATE_PRESETS.includes(nf) ? nf : 'custom';
      $f('#s_cfline').hidden = DATE_PRESETS.includes(nf);
      setFmt(nf);
    };
    $f('#s_dnb').onchange = e => { s.dailyNb = e.target.value; save(s); renderSide(); };
    const cycleToggle = $f('#s_cycle');
    cycleToggle.onchange = async () => {
      cycleToggle.disabled = true;
      if (!await setCycleEnabled(cycleToggle.checked) && cipher) toast('Could not save Cycle Tracking settings.');
      cycleToggle.checked = cycleEnabled;
      cycleToggle.disabled = false;
    };
    // A build without an Oura client (such as a public build that leaves Oura out) shows no Oura row at all.
    const ouraButton = $f('#s_oura') || document.createElement('button'), status = $f('#ouraStatus') || document.createElement('span');
    let connected = ouraState === 'connected';
    function updateOura() {
      ouraButton.textContent = connected ? 'Disconnect' : s.ouraEnabled ? 'Reconnect' : 'Connect';
      if (ouraState === 'unavailable') {
        ouraButton.disabled = true; ouraButton.textContent = 'Setup pending';
        status.textContent = 'Requires a configured Mac or iPhone app.';
      } else status.textContent = connected ? 'Connected on this device' : 'Sleep, readiness and activity';
    }
    updateOura();
    ouraButton.onclick = async () => {
      const session = cipher;
      const confirm = await dialog(connected ?
        {title:'Disconnect Oura?', text:'Remove access from this device and clear the displayed summaries.',ok:'Disconnect'} :
        {title:'Connect Oura?',text:'Read daily sleep, readiness and activity on this device. Summaries stay in memory until you lock Alcove or disconnect in Settings → Data. Period logs stay separate and are never sent to Oura.',ok:'Continue'});
      if (!confirm || session !== cipher) return;
      ouraButton.disabled = true;
      try {
        ++ouraEpoch;
        await ouraCall(connected ? 'disconnect' : 'connect');
        if (session !== cipher) return;
        connected = !connected;
        ouraDays.clear();
        s.ouraEnabled = connected; save(s);
        updateOura(); renderJournal(connected);
      } catch { status.textContent = 'Connection unchanged. Check Oura or try again.'; }
      finally { ouraButton.disabled = false; }
    };
    $f('#s_tpl').onchange = e => { s.dailyTemplate = e.target.value; save(s); };
    // periodic
    for (const p of Object.keys(PERIODS)) {
      $f('#s_on_' + p).onchange = e => { setPcfg(p, { on: e.target.checked }); $f('#s_pb_' + p).classList.toggle('hidden', !e.target.checked); renderCal(); };
      $f('#s_ps_' + p).onchange = e => { const v = e.target.value; $f('#s_pcl_' + p).hidden = v !== 'custom'; if (v === 'custom') { $f('#s_pf_' + p).focus(); return; } $f('#s_pf_' + p).value = v; $f('#s_pv_' + p).textContent = periodTitle(p, periodKey(p, now), v); $f('#s_pf_' + p).onchange({ target: $f('#s_pf_' + p) }); };
      $f('#s_pf_' + p).oninput = e => { $f('#s_pv_' + p).textContent = periodTitle(p, periodKey(p, now), e.target.value); };
      $f('#s_pf_' + p).onchange = e => {
        const of = pcfg(p).format, nf = e.target.value.trim() || PERIODS[p].format; e.target.value = nf; $f('#s_ps_' + p).value = PERIODS[p].presets.includes(nf) ? nf : 'custom';
        $f('#s_pcl_' + p).hidden = PERIODS[p].presets.includes(nf);
        if (nf === of) return; setPcfg(p, { format: nf }); const c = renamePeriodic(p, of, nf); renderAll();
        if (c) toast(`Renamed ${c} ${PERIODS[p].noun}${c === 1 ? '' : 's'}`);
      };
      $f('#s_pt_' + p).onchange = e => setPcfg(p, { template: e.target.value });
      $f('#s_pn_' + p).onchange = e => { if (e.target.value !== '__auto') { setPcfg(p, { nb: e.target.value }); renderSide(); } };
    }
    // toolbar
    const tbList = $f('#s_tblist');
    const arrow = up => `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${up ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'}"/></svg>`;
    const drawTb = () => {
      const order = tbOrder(), hide = tbHidden();
      tbList.innerHTML = order.map((x, i) => {
        const t = TB_BY.get(x), name = x === '|' ? 'Divider' : t[2].replace(/ \(.*\)$/, '');
        return `<div class="tbrow${x === '|' ? ' div' : ''}" draggable="true" data-i="${i}"><span class="tbgrip" aria-hidden="true">${gripIcon}</span>`
          + `<span class="tbicon" aria-hidden="true">${x === '|' ? '' : t[1]}</span><span class="tbname">${esc(name)}</span>`
          + `<button type="button" class="ib" data-mv="-1" ${i ? '' : 'disabled'} title="Move Up" aria-label="Move ${esc(name)} up">${arrow(true)}</button>`
          + `<button type="button" class="ib" data-mv="1" ${i < order.length - 1 ? '' : 'disabled'} title="Move Down" aria-label="Move ${esc(name)} down">${arrow(false)}</button>`
          + (x === '|' ? '<span class="tbsw"></span>' : `<label class="switch tbsw"><input type="checkbox" data-show="${x}" ${hide.has(x) ? '' : 'checked'} aria-label="Show ${esc(name)}"><span></span></label>`) + '</div>';
      }).join('');
    };
    const moveTb = (from, to) => {
      const order = tbOrder(); if (to < 0 || to >= order.length || to === from) return;
      const [x] = order.splice(from, 1); order.splice(to, 0, x);
      s.toolbarOrder = order; save(s); renderTB(); drawTb();
      tbList.querySelector(`[data-i="${to}"] [data-mv="${to < from ? -1 : 1}"]`)?.focus();
    };
    tbList.addEventListener('click', e => { const b = e.target.closest('[data-mv]'); if (b) { const i = +b.closest('.tbrow').dataset.i; moveTb(i, i + +b.dataset.mv); } });
    tbList.addEventListener('change', e => {
      const c = e.target.closest('[data-show]'); if (!c) return;
      const hide = tbHidden(); if (c.checked) hide.delete(c.dataset.show); else hide.add(c.dataset.show);
      s.toolbarHidden = [...hide]; save(s); renderTB();
    });
    let dragFrom = null;
    tbList.addEventListener('dragstart', e => { const r = e.target.closest('.tbrow'); if (!r) return; dragFrom = +r.dataset.i; r.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); });
    tbList.addEventListener('dragend', () => { dragFrom = null; tbList.querySelectorAll('.dragging, .dropbefore, .dropafter').forEach(r => r.classList.remove('dragging', 'dropbefore', 'dropafter')); });
    const dropAt = e => { const r = e.target.closest('.tbrow'); if (!r) return null; const b = r.getBoundingClientRect(); return { r, after: e.clientY > b.top + b.height / 2 }; };
    tbList.addEventListener('dragover', e => {
      if (dragFrom === null) return; e.preventDefault();
      tbList.querySelectorAll('.dropbefore, .dropafter').forEach(r => r.classList.remove('dropbefore', 'dropafter'));
      const d = dropAt(e); if (d) d.r.classList.add(d.after ? 'dropafter' : 'dropbefore');
    });
    tbList.addEventListener('drop', e => {
      e.preventDefault(); const d = dropAt(e); if (dragFrom === null || !d) return;
      let to = +d.r.dataset.i + (d.after ? 1 : 0); if (to > dragFrom) to--;
      moveTb(dragFrom, to);
    });
    drawTb();
    $f('#s_tbreset').onclick = () => { delete s.toolbarHidden; delete s.toolbarOrder; save(s); renderTB(); drawTb(); };
    // calendar
    $f('#s_ws').onchange = e => { s.weekStart = e.target.value; save(s); renderCal(); };
    $f('#s_cc').onchange = e => { s.confirmCreate = e.target.checked; save(s); };
    $f('#s_sw').onchange = e => { s.showWeek = e.target.checked; save(s); renderCal(); };
    $f('#s_loc').onchange = e => { s.locale = e.target.value; save(s); renderCal(); $f('#s_ws option[value=locale]').textContent = `Locale Default (${wsName(localeWeekStart(calLocale()))})`; };
    // templates
    $f('#s_tnb').onchange = e => { s.templatesNb = e.target.value; save(s); renderAll(); };
    $f('#s_tadd').onclick = () => {
      let t = templatesNb();
      if (!t) { const nb = { id: C.uid(), type: 'notebook', title: 'Templates', parentId: null, createdAt: Date.now() }; save(nb); s.templatesNb = t = nb.id; save(s); $f('#s_tnb').insertAdjacentHTML('beforeend', `<option value="${nb.id}">Templates</option>`); $f('#s_tnb').value = nb.id; }
      const { c } = addStarterTemplates(t); renderAll(); toast(c ? `Added ${c} template${c === 1 ? '' : 's'}` : 'All starter templates are already there');
    };
    // security + data
    if ($f('#s_al')) $f('#s_al').onchange = e => { s.autolock = +e.target.value; save(s); };
    if ($f('#s_open')) $f('#s_open').onchange = async e => {
      const box = e.target, v = box.value; box.disabled = true;
      try {
        if (v === 'password') { await devForget(); toast('Alcove asks for your password when it opens.'); }
        else {
          if (!(await devSave(v === 'presence'))) { box.value = openMode; return; }
          await bioOff(); toast(v === 'presence' ? `Alcove asks for ${presenceWord()} when it opens.` : 'Alcove opens without asking.');
        }
        f.close(); openSettings('security');
      } catch (err) { box.value = openMode; toast(err?.message || String(err)); }
      finally { box.disabled = false; }
    };
    $f('#s_vt').onchange = e => { s.vaultTimeout = +e.target.value; save(s); if (vaultC) armVault(); };
    $f('#s_td').onchange = e => { s.trashDays = +e.target.value; save(s); };
    $f('#s_bk').onclick = exportBackup;
    if ($f('#s_cloud')) $f('#s_cloud').onclick = async () => { f.close(); if (await connectLibrary(true) === 'combine') await combineLibraries(); else openSettings('data'); };
    if ($f('#s_cloudbk')) $f('#s_cloudbk').onclick = async e => { const b = e.currentTarget; b.disabled = true; await cloudBackup(); b.disabled = false; };
    if (sy?.cloudEnabled && sy.on) { const timer = setInterval(async () => { const el = $f('#s_synctext'); if (!el?.isConnected) return clearInterval(timer); const st = await syncStatus(); if (st) el.textContent = syncLine(st); }, 2000); }
    if ($f('#s_history')) $f('#s_history').onclick = () => { f.close(); cloudHistory(); };
    if ($f('#s_syncon')) $f('#s_syncon').onclick = async () => { f.close(); if (await syncSetup()) openSettings('data'); };
    if ($f('#s_syncoff')) $f('#s_syncoff').onclick = async () => { f.close(); await syncOff(); openSettings('data'); };
    if ($f('#s_syncnow')) $f('#s_syncnow').onclick = async e => {
      const b = e.currentTarget; b.disabled = true; b.textContent = 'Syncing…';
      let st; try { st = await syncCall('now'); } catch (err) { st = { on: true, error: err?.message || String(err) }; }
      b.disabled = false; b.textContent = 'Sync Now'; const t = $f('#s_synctext'); if (t) t.textContent = syncLine(st);
    };
    if ($f('#s_reveal')) $f('#s_reveal').onclick = () => window.webkit?.messageHandlers?.folioStore?.postMessage({ op: 'reveal' });
    if ($f('#s_bio')) $f('#s_bio').onchange = async e => {
      const box = e.target; box.disabled = true;
      try {
        if (box.checked) {
          const ok = await bioEnable();
          if (!ok) box.checked = false; else toast(`${BIO} is on. Use it next time Alcove is locked.`);
        } else { await bioOff(); toast(`${BIO} is off. Use your password to unlock.`); }
      } catch (err) { box.checked = false; toast(err?.message || `${BIO} couldn't be turned on.`); }
      finally { box.disabled = false; }
    };
    $f('#s_rs').onclick = () => { f.close(); restoreBackup(); };
    $f('#s_md').onclick = exportAll;
    $f('#s_nn').onclick = () => { f.close(); importNotes(); };
    f.querySelector('#s_vault').onclick = async () => { if (vm) { await commitBody(); lockVault(); f.close(); } else { f.close(); if (await ensureVault()) toast('Vault ready. Use the lock icon on a note.'); renderEditorIcons(); } };
    f.querySelector('#s_pw').onclick = async () => {
      f.close();
      if (!hasPw()) { if (await addPassword('Add a Password', 'Use it to open your notes on a new device and to turn on iCloud sync. Nobody can reset it for you, so keep it somewhere safe.')) toast('Password added.'); return; }
      const fl = [{ id: 'o', label: 'Current Password', type: 'password' }, { id: 'a', label: 'New Password', type: 'password' }, { id: 'b', label: 'Confirm New Password', type: 'password' }];
      fl.validate = async v => { if (v.a.length < 8) return 'Use at least 8 characters.'; if (v.a !== v.b) return "The new passwords don't match."; try { (await C.openKeyring(keyring, v.o)).wipe(); } catch { return "Your current password didn't work."; } return null; };
      const v = await dialog({ title: 'Change Password', fields: fl, ok: 'Change Password' });
      if (!v) return;
      keyring = await C.rewrapKeyring(keyring, cipher, v.a); await store.setMeta('keyring', keyring); toast('Password changed. Older backups still need the old password.');
    };
    f.querySelector('#s_wipe').onclick = () => { f.close(); void resetLibrary(); };
  } }).then(() => { stopRecording(); setPlace = null; store.setMeta('resumeSettings', null).catch(() => {}); });
}

async function resetLibrary() {
  const active = cipher;
  if (!active || cloudWorking) return toast('Wait for setup to finish.');
  let everywhere = !store.native;
  if (store.native) {
    const choice = await dialog({title:'Reset Alcove', ok:null,
      html:`<button class="btn wide" id="localOnly" type="button">Remove from This Device</button>
      <p>Remove data from this ${DEV}. Your iCloud library stays available for recovery.</p>
      <button class="btn wide danger" id="eraseAll" type="button">Erase Everything</button>
      <p>Delete this library from this ${DEV} and iCloud Drive. Other devices keep their local copies.</p>`,
      onOpen:f => {
        f.querySelector('#localOnly').onclick = () => f.requestSubmit();
        f.querySelector('#eraseAll').onclick = () => { everywhere = true; f.requestSubmit(); };
      }});
    if (!choice) return;
  }
  const action = everywhere ? 'Erase Everything' : 'Remove from This Device';
  const confirmed = await dialog({title:action+'?', danger:true, ok:action,
    text: !store.native ? 'Delete all Alcove data in this browser. Exported backups stay intact.' :
      (everywhere ? 'Permanently delete your notes, notebooks, templates, reminders and settings here and in Alcove’s iCloud library. Other devices keep their local copies. Reset them or turn off their sync first, because a device that syncs before iCloud Keychain catches up can upload its notes again.' :
      'Remove notes and settings from this '+DEV+' only. Your iCloud library stays intact.') +
      ' Local cycle logs will be deleted. Backups and custom sync folders are untouched.',
    html:'<button type="button" class="btn" id="backupFirst">Export Backup</button>',
    onOpen:f => {
      f.querySelector('#backupFirst').onclick = () => { f.close(); void exportBackup(); };
      f.querySelector('[data-x]').focus();
    }});
  if (!confirmed || cipher !== active || cloudWorking) return;
  await commitBody();
  if (!await flush() || cipher !== active) return toast('Could not save changes. Reset stopped.');
  clearTimeout(cloudTimer);
  $('#app').inert = true;
  try {
    if (everywhere && store.native) {
      const status = await syncStatus();
      if (!status || status.cloudSetup && !status.cloudAvailable) throw Error('Check iCloud or disconnect your custom sync folder first.');
      if (status.cloudSetup) {
        const raw = active.exportRaw();
        try { if (await cloudCall('cloudErase', { key:C.b64e(raw) }) !== true) throw Error('Could not confirm iCloud reset.'); } finally { raw.fill(0); }
      }
    }
    if (cipher !== active) throw Error('Unlock Alcove to finish removing local data.');
    await lock(true);
    if (cipher) throw Error('Unable to close your notes.');
    await store.wipe(); await bioOff(); await devForget();
    keyring = null; dirty.clear(); applyTheme(); applyType({}); showLock('setup');
  } catch (e) {
    await dialog({title:'Reset Incomplete', text:String(e.message || e), cancel:null});
  } finally { $('#app').inert = false; }
}

// ---------- note links and backlinks ----------
// A link to another note is <a class="wikilink" data-note="ID">Title</a>. Typing [[ opens a picker; the link shows the target's current title.
const curNote = () => { const n = sel && items.get(sel); return n && !n.deletedAt ? n : null; };
const canEdit = () => { const n = curNote(); return !!n && (!n.locked || openLocked?.id === n.id); };
const linkHTML = n => `<a class="wikilink" data-note="${esc(n.id)}">${esc(n.title || 'Untitled')}</a>`;
const nbOf = n => n.notebooks.map(id => items.get(id)?.title).filter(Boolean)[0] || (n.daily ? 'Daily Notes' : '');
function makeNote(over = {}) {
  const now = Date.now();
  const n = { id: C.uid(), type: 'note', title: '', html: '', text: '', notebooks: defaultNb() ? [defaultNb()] : [], tags: [], color: null, favorite: false, pinned: false, locked: false, createdAt: now, updatedAt: now, deletedAt: null, ...over };
  save(n); return n;
}
// Scores how well a query matches a label: a plain substring wins, then all words in any order, then the letters in order.
function fuzzy(q, s) {
  q = (q || '').toLowerCase().trim(); s = (s || '').toLowerCase(); if (!q) return 1;
  const i0 = s.indexOf(q);
  if (i0 >= 0) return 1000 - i0 * 3 - (s.length - q.length) * 0.2 + (i0 === 0 || /[\s\-_/.(]/.test(s[i0 - 1]) ? 200 : 0);
  const words = q.split(/\s+/);
  if (words.length > 1 && words.every(w => s.includes(w))) return 600 - (s.length - q.length) * 0.2;
  let si = 0, score = 0, run = 0;
  for (const ch of q) {
    if (ch === ' ') { run = 0; continue; }
    const j = s.indexOf(ch, si); if (j < 0) return -1;
    run = j === si ? run + 1 : 0;
    score += 10 + run * 6 + (j === 0 || /[\s\-_/.(]/.test(s[j - 1]) ? 14 : 0) - Math.min(j - si, 8);
    si = j + 1;
  }
  return Math.max(1, score);
}
// Puts sanitized HTML at the caret, or at a saved spot. Falls back to plain DOM insertion when the browser's editing command does nothing.
function insertAtCaret(html, range) {
  body.focus(); const s = getSelection();
  const r = range || (s.rangeCount && body.contains(s.anchorNode) ? s.getRangeAt(0) : lastRange && body.contains(lastRange.startContainer) ? lastRange : null);
  if (r) { s.removeAllRanges(); s.addRange(r); }
  const before = body.innerHTML, safe = clean(html);
  if (r && document.execCommand('insertHTML', false, safe) && body.innerHTML !== before) return;
  const t = document.createElement('template'); t.innerHTML = safe;
  const last = t.content.lastChild;
  if (r && body.contains(r.startContainer)) { r.deleteContents(); r.insertNode(t.content); } else body.append(t.content);
  if (last && body.contains(last)) { const a = document.createRange(); a.setStartAfter(last); a.collapse(true); s.removeAllRanges(); s.addRange(a); lastRange = a.cloneRange(); }
}
function caretBox() {
  const s = getSelection();
  if (s.rangeCount && body.contains(s.anchorNode)) {
    const r = s.getRangeAt(0).cloneRange(); r.collapse(true);
    const rs = typeof r.getClientRects === 'function' ? r.getClientRects() : [];
    if (rs[0] && (rs[0].top || rs[0].left)) return rs[0];
    const el = s.anchorNode.nodeType === 1 ? s.anchorNode : s.anchorNode.parentElement;
    if (el?.getBoundingClientRect) return el.getBoundingClientRect();
  }
  return body.getBoundingClientRect();
}
let linkPick = null;
function closeLinkPick(apply) { const p = linkPick; linkPick = null; if (p) { p.el.remove(); if (apply !== undefined) p.finish(apply); } }
document.addEventListener('pointerdown', e => { if (linkPick && !linkPick.el.contains(e.target)) closeLinkPick(null); }, true);
// typed is true when the picker came from typing [[: cancelling puts the brackets and what was typed back.
function openLinkPicker(typed) {
  const n = curNote(); if (!n || !canEdit()) return;
  const s = getSelection();
  const range = s.rangeCount && body.contains(s.anchorNode) ? s.getRangeAt(0).cloneRange() : lastRange && body.contains(lastRange.startContainer) ? lastRange.cloneRange() : null;
  const chosen = range && !range.collapsed ? range.toString().trim().slice(0, 120) : '';
  const at = caretBox();
  closePop(); closeLinkPick();
  const el = document.createElement('div'); el.className = 'pop linkpick'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Link to a note');
  el.innerHTML = `<input class="field" placeholder="Link to a note…" aria-label="Find a note to link" autocomplete="off" spellcheck="false"><div class="lp-list" role="listbox"></div><div class="lp-hint">↑↓ to choose · ↵ to link · esc to cancel</div>`;
  document.body.append(el);
  const inp = el.querySelector('input'), list = el.querySelector('.lp-list'); inp.value = chosen;
  let hits = [], idx = 0;
  const draw = () => {
    const qq = inp.value.trim(), cand = alive().filter(x => x.id !== n.id && !isTpl(x));
    hits = (qq ? cand.map(x => [fuzzy(qq, x.title || 'Untitled'), x]).filter(a => a[0] > 0).sort((a, b) => b[0] - a[0] || b[1].updatedAt - a[1].updatedAt) : cand.sort((a, b) => b.updatedAt - a.updatedAt).map(x => [0, x])).slice(0, 8).map(a => ({ note: a[1] }));
    if (qq && !cand.some(x => (x.title || '').toLowerCase() === qq.toLowerCase())) hits.push({ create: qq });
    idx = Math.max(0, Math.min(idx, hits.length - 1));
    list.innerHTML = hits.length ? hits.map((h, i) => `<button type="button" role="option" data-i="${i}" class="${i === idx ? 'on' : ''}" aria-selected="${i === idx}">${h.create ? `${ic('plus', 'currentColor', 13)}<span>Create “${esc(h.create)}”</span>` : `${ic('notes', 'currentColor', 13)}<span>${esc(h.note.title || 'Untitled')}</span>${nbOf(h.note) ? `<small>${esc(nbOf(h.note))}</small>` : ''}`}</button>`).join('') : '<div class="lp-empty">Type a title to make a new note</div>';
  };
  const finish = h => {
    body.focus(); if (range) { const s2 = getSelection(); s2.removeAllRanges(); s2.addRange(range); }
    if (!h) { if (typed) insertAtCaret(esc('[[' + inp.value)); return; }
    let t = h.note, made = false;
    if (h.create) { t = makeNote({ title: h.create }); made = true; }
    insertAtCaret(linkHTML(t) + '&nbsp;', range);
    hydrate(); bodyChanged(); renderBacklinks();
    if (made) { queueList(); toast(`Made a new note, “${t.title}”`, { label: 'Open', run: () => select(t.id) }); }
  };
  linkPick = { el, finish };
  draw();
  const vw = innerWidth || 800, vh = innerHeight || 600;
  el.style.left = Math.max(8, Math.min(vw - 328, at.left)) + 'px';
  el.style.top = (at.bottom + 260 > vh ? Math.max(8, at.top - 266) : at.bottom + 6) + 'px';
  inp.addEventListener('input', () => { idx = 0; draw(); });
  inp.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); idx = (idx + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % Math.max(1, hits.length); draw(); list.querySelector('.on')?.scrollIntoView?.({ block: 'nearest' }); }
    else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); if (hits[idx]) closeLinkPick(hits[idx]); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeLinkPick(null); }
    else if (e.key === 'Backspace' && !inp.value && typed) { e.preventDefault(); closeLinkPick(null); }
  });
  list.addEventListener('mousedown', e => e.preventDefault());
  list.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) closeLinkPick(hits[+b.dataset.i]); });
  inp.focus();
}
// Typing [[ in a note removes the brackets and opens the picker.
body.addEventListener('input', e => {
  if (e.data !== '[' || linkPick) return;
  const s = getSelection(); if (!s.isCollapsed || s.anchorNode?.nodeType !== 3) return;
  const node = s.anchorNode, off = s.anchorOffset;
  if (off < 2 || node.textContent.slice(off - 2, off) !== '[[') return;
  node.deleteData(off - 2, 2);
  const r = document.createRange(); r.setStart(node, off - 2); r.collapse(true); s.removeAllRanges(); s.addRange(r);
  openLinkPicker(true);
});
// Makes links and attachments in the editor (or another element) ready to show: link text follows the current title, pictures get their data.
function hydrate(root = body) {
  const later = []; // pictures still on disk: shown one after another as they open
  for (const a of root.querySelectorAll('a.wikilink[data-note]')) {
    const t = items.get(a.dataset.note), ok = t?.type === 'note';
    a.setAttribute('contenteditable', 'false');
    const target = planLinks.get(a.dataset.note);
    if (target) { a.textContent = target.label; a.classList.remove('broken'); a.title = target.label; continue; }
    if (ok && a.textContent !== (t.title || 'Untitled')) a.textContent = t.title || 'Untitled';
    a.classList.toggle('broken', !ok || !!t.deletedAt);
    a.title = !ok ? 'This note was deleted' : t.deletedAt ? 'This note is in the Trash' : `Open “${t.title || 'Untitled'}” (${isMac ? '⌘' : 'Ctrl'}-click for a new tab)`;
  }
  for (const img of root.querySelectorAll('img[data-file]')) {
    const f = noteFile(img.dataset.file, root === body ? items.get(sel) : null);
    if (f?.type === 'file' && IMG_TYPES.test(f.mime)) { if (!img.getAttribute('src')) { if (f.stub) later.push(img); else img.setAttribute('src', fileURL(f)); } img.title = `${f.name} · ${fsize(f.size)}`; }
    else { img.removeAttribute('src'); img.classList.add('broken'); img.alt = img.alt || 'Missing picture'; }
  }
  for (const a of root.querySelectorAll('a.attach[data-file]')) {
    const f = noteFile(a.dataset.file, root === body ? items.get(sel) : null);
    a.setAttribute('contenteditable', 'false');
    a.classList.toggle('broken', f?.type !== 'file');
    a.title = f?.type === 'file' ? `${f.name} · ${fsize(f.size)} · click for options` : 'This attachment is missing';
  }
  return showPictures(later);
}
async function showPictures(list) {
  for (const img of list) {
    if (!img.isConnected && !img.parentNode) continue;
    const id = img.dataset.file, f = await fullItem(id);
    if (img.getAttribute('src') || img.dataset.file !== id) continue;
    if (f) img.setAttribute('src', fileURL(f)); else if (cipher) { img.classList.add('broken'); img.alt = img.alt || 'Missing picture'; }
  }
}
// Keeps the text of links to a note in step with its title, so search and export read right.
let relinkT = null;
function relinkTitles(n) {
  clearTimeout(relinkT);
  relinkT = setTimeout(() => {
    const key = `data-note="${n.id}"`, t = n.title || 'Untitled';
    for (const x of notes()) {
      if (x.id === n.id || x.locked || !(x.html || '').includes(key)) continue;
      const d = new DOMParser().parseFromString(x.html, 'text/html'); let ch = false;
      d.querySelectorAll(`a[data-note="${n.id}"]`).forEach(a => { if (a.textContent !== t) { a.textContent = t; ch = true; } });
      if (ch) { x.html = clean(d.body.innerHTML); x.text = htmlText(x.html); save(x); }
    }
  }, 700);
}
const around = (text, i, len) => { const a = Math.max(0, i - 50), b = Math.min(text.length, i + len + 70); return (a ? '…' : '') + text.slice(a, b).replace(/\s+/g, ' ').trim() + (b < text.length ? '…' : ''); };
function renderBacklinks() {
  const el = $('#backlinks'); if (!el) return;
  const n = curNote();
  if (!n || n.locked && openLocked?.id !== n.id) { el.hidden = true; el.innerHTML = ''; return; }
  const key = `data-note="${n.id}"`;
  const linked = alive().filter(x => x.id !== n.id && !x.locked && (x.html || '').includes(key));
  const t = (n.title || '').trim(), tl = t.toLowerCase();
  const unl = tl.length >= 3 ? alive().filter(x => x.id !== n.id && !x.locked && !isTpl(x) && !linked.includes(x) && (x.text || '').toLowerCase().includes(tl)).slice(0, 20) : [];
  const ctx = x => {
    const d = new DOMParser().parseFromString(x.html || '', 'text/html'), a = d.querySelector(`a[data-note="${n.id}"]`);
    const blk = a?.closest('p,li,h1,h2,h3,blockquote,div') || d.body; const tx = blk.textContent || ''; return around(tx, Math.max(0, tx.indexOf(a?.textContent || '')), (a?.textContent || '').length);
  };
  const row = (x, sn, extra = '') => `<div class="bl-row"><button type="button" class="bl-open" data-open="${esc(x.id)}"><b>${esc(x.title || 'Untitled')}</b><span>${esc(sn)}</span></button>${extra}</div>`;
  el.hidden = false;
  el.innerHTML = `<div class="bl-head">${ic('link', 'currentColor', 13)}<span>Linked Mentions</span><em>${linked.length}</em></div>`
    + (linked.length ? linked.sort((a, b) => b.updatedAt - a.updatedAt).map(x => row(x, ctx(x))).join('') : `<p class="bl-none">No notes link here yet. Type [[ in another note to link to this one.</p>`)
    + (unl.length ? `<details class="bl-unl"><summary>Unlinked Mentions <em>${unl.length}</em></summary>${unl.map(x => row(x, around(x.text, x.text.toLowerCase().indexOf(tl), tl.length), `<button type="button" class="pill" data-linkify="${esc(x.id)}">Link</button>`)).join('')}</details>` : '');
}
$('#backlinks')?.addEventListener('click', async e => {
  const o = e.target.closest('[data-open]'), l = e.target.closest('[data-linkify]');
  if (o) { if (e.metaKey || e.ctrlKey) openInNewTab(o.dataset.open); else select(o.dataset.open); }
  if (l) { const n = curNote(), x = items.get(l.dataset.linkify); if (n && x && linkifyFirst(x, n)) { renderBacklinks(); toast(`Linked “${x.title || 'Untitled'}” to this note`); } }
});
// Turns the first plain mention of target's title in note x into a link.
function linkifyFirst(x, target) {
  const t = (target.title || '').trim(); if (!t) return false;
  const d = new DOMParser().parseFromString(x.html || '', 'text/html');
  const w = d.createTreeWalker(d.body, 4); let node;
  while ((node = w.nextNode())) {
    if (node.parentElement.closest('a,pre,code')) continue;
    const i = node.textContent.toLowerCase().indexOf(t.toLowerCase()); if (i < 0) continue;
    const mid = node.splitText(i); mid.splitText(t.length);
    const a = d.createElement('a'); a.className = 'wikilink'; a.setAttribute('data-note', target.id); a.textContent = target.title;
    mid.replaceWith(a);
    x.html = clean(d.body.innerHTML); x.text = htmlText(x.html); touch(x); return true;
  }
  return false;
}

// ---------- version history ----------
// Before an edit, Alcove keeps a copy of the note as it was, at most one every 5 minutes and 50 per note. Copies are sealed like any record.
const VERSION_GAP = 5 * 60e3, VERSION_MAX = 50;
const versionsOf = id => all('version').filter(v => v.noteId === id).sort((a, b) => b.at - a.at || b.savedAt - a.savedAt);
function snapshot(n, force) {
  const h = n.html || '';
  if (n.locked || (!h.replace(/<[^>]*>|&nbsp;/g, '').trim() && !/data-file=/.test(h))) return;
  const vs = versionsOf(n.id), last = vs[0];
  if (!force && last && Date.now() - last.savedAt < VERSION_GAP) return;
  if (last && last.title === (n.title || '') && (last.stub ? last.sig === textSig(h) : last.html === h)) return;
  save({ id: C.uid(), type: 'version', noteId: n.id, title: n.title || '', html: n.html || '', at: n.updatedAt || Date.now(), savedAt: Date.now() });
  for (const v of vs.slice(VERSION_MAX - 1)) removeItem(v.id);
}
const longWhen = ms => `${fmtWeekday(ms)}, ${fmtDay(ms)} at ${fmtTime(ms)}`;
async function showHistory(n) {
  if (!n) return;
  if (n.locked) return toast('Locked notes keep no history, so no copy of them sits outside your vault.');
  await commitBody();
  const vs = versionsOf(n.id);
  if (!vs.length) return toast('No earlier versions yet. Alcove keeps one each time you come back to edit after 5 minutes.');
  let cur = vs[0];
  const html = `<div class="vh"><div class="vh-list" role="listbox" aria-label="Versions">${vs.map((v, i) => `<button type="button" role="option" data-v="${esc(v.id)}" class="${i ? '' : 'on'}" aria-selected="${!i}"><b>${esc(longWhen(v.at))}</b><small>${esc(rel(v.at))} · ${v.words ?? wordsIn(v.html)} words</small></button>`).join('')}</div><div class="vh-prev"><h3></h3><div class="vh-body"></div></div></div>`;
  const ok = await dialog({ title: 'Version History', text: `Earlier copies of “${n.title || 'Untitled'}”. Restoring keeps your current text as a version too.`, html, ok: 'Restore This Version', cancel: 'Close', wide: 'wide xwide', onOpen: f => {
    const show = async v => { cur = v; f.querySelector('.vh-prev h3').textContent = v.title || 'Untitled'; const b = f.querySelector('.vh-body'), full = await fullItem(v.id); if (cur !== v) return; b.innerHTML = full ? clean(full.html) || '<p class="bl-none">This version was empty.</p>' : '<p class="bl-none">This version couldn’t be opened.</p>'; hydrate(b); b.querySelectorAll('[contenteditable]').forEach(x => x.removeAttribute('contenteditable')); f.querySelectorAll('[data-v]').forEach(x => { const on = x.dataset.v === v.id; x.classList.toggle('on', on); x.setAttribute('aria-selected', on); }); };
    f.querySelector('.vh-list').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) show(vs.find(v => v.id === b.dataset.v)); });
    show(cur);
  } });
  if (!ok || !cur) return;
  const chosen = await fullItem(cur.id);
  if (!chosen) return toast('That version couldn’t be opened.');
  if (items.get(n.id) !== n || n.locked) return;
  snapshot(n, true);
  n.html = clean(chosen.html); n.text = htmlText(n.html); n.title = cur.title; loadedId = null; touch(n); renderAll();
  toast(`Restored the version from ${longWhen(cur.at)}`);
}

// ---------- attachments ----------
// Files are records of type 'file' holding the bytes as base64, sealed with XChaCha20-Poly1305 like every other record. A note refers to them by id.
const MAX_FILE = 100 * 1024 * 1024;
const IMG_TYPES = /^image\/(png|jpe?g|gif|webp|avif|bmp|svg\+xml)$/;
const fsize = b => b < 1024 ? b + ' B' : b < 1048576 ? Math.round(b / 1024) + ' KB' : (b / 1048576).toFixed(1) + ' MB';
const fileURL = f => `data:${f.mime};base64,${f.data}`;
const fromB64 = s => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
const EXT_MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp', svg: 'image/svg+xml', pdf: 'application/pdf', txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', zip: 'application/zip' };
const mimeOf = name => EXT_MIME[(name.split('.').pop() || '').toLowerCase()] || 'application/octet-stream';
// A file whose bytes are read only when it's saved (see importEntries).
const pendingFile = (name, mime, from) => ({ id: C.uid(), type: 'file', name: String(name || 'File').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 120), mime: mime || 'application/octet-stream', size: from.size, createdAt: Date.now(), from });
function addFileRecord(name, mime, u8, vault = null) {
  const rec = { id: C.uid(), type: 'file', name: String(name || 'File').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 120), mime: mime || 'application/octet-stream', size: u8.length, data: b64(u8), createdAt: Date.now() };
  if (vault) vault.files.push(rec); else save(rec); return rec;
}
const fileTag = rec => IMG_TYPES.test(rec.mime) ? `<img data-file="${esc(rec.id)}" alt="${esc(rec.name)}">` : `<a class="attach" data-file="${esc(rec.id)}">${esc(rec.name)}</a>&nbsp;`;
async function attachFiles(files, range) {
  const n = curNote(); if (!n) return;
  if (n.locked && (!vaultC || openLocked?.id !== n.id || openLocked.readOnly)) return;
  const parts = [];
  for (const f of [...files]) {
    if (!f.size) continue;
    if (f.size > MAX_FILE) { toast(`${f.name || 'That file'} is over ${megabytes(MAX_FILE)}, the most Alcove can hold in one file.`); continue; }
    const mime = f.type || mimeOf(f.name || '');
    const name = f.name || ('Pasted picture.' + ((mime.split('/')[1] || 'png').replace('jpeg', 'jpg').replace('svg+xml', 'svg')));
    const vault = n.locked ? openLocked : null, bytes = new Uint8Array(await f.arrayBuffer());
    if (n !== curNote() || n.locked && (!vault || openLocked !== vault || !vaultC) || !n.locked && vault) return;
    parts.push(fileTag(addFileRecord(name, mime, bytes, vault)));
  }
  if (!parts.length) return;
  insertAtCaret(parts.join(''), range);
  hydrate(); bodyChanged();
  toast(parts.length === 1 ? 'Attached and encrypted' : `Attached and encrypted ${parts.length} files`);
}
function pickAttachment() {
  const n = curNote(); if (!n || !canEdit()) return;
  if (n.locked && (!vaultC || openLocked?.id !== n.id || openLocked.readOnly)) return;
  const r = lastRange && body.contains(lastRange.startContainer) ? lastRange.cloneRange() : null;
  const inp = document.createElement('input'); inp.type = 'file'; inp.multiple = true;
  inp.onchange = () => n === curNote() && attachFiles(inp.files, r);
  inp.click();
}
function attachmentMenu(anchor, id) {
  const f = noteFile(id, curNote()); if (f?.type !== 'file') return toast('This attachment is missing.');
  const node = anchor;
  menu(anchor, [
    { label: `Download ${f.name}`, icon: ic('dl', 'currentColor', 14), act: async () => { if (curNote()?.locked && !await dialog({title:"Download unencrypted copy?", text:"The downloaded file will be outside your vault.", ok:"Download"})) return; const whole = noteFile(id, curNote())?.id === f.id && await noteData(id, curNote()); if (!whole?.data) return toast('This attachment is missing or damaged. Check sync and try again.'); await saveFile(f.name, fromB64(whole.data)); } },
    ...(body.isContentEditable && body.contains(node) ? [{ label: 'Remove from Note', danger: true, act: () => { node.remove(); bodyChanged(); } }] : [])
  ]);
}
// Files no note, locked note or saved version refers to are removed after notes are deleted for good.
let gcT = null;
function scheduleGC() { clearTimeout(gcT); gcT = setTimeout(gcFiles, 1500); }
// A file no note uses is removed only after this device has seen it unused for a day, because with sync on a
// picture can arrive from the folder before the note that shows it.
async function gcFiles() {
  let seen = {}; try { seen = JSON.parse(await store.getMeta('gcUnused') || '{}') || {}; } catch { /* start over */ }
  if (!cipher) return 0;
  const used = new Set(), scan = h => { for (const m of String(h || '').matchAll(/data-file="([\w-]+)"/g)) used.add(m[1]); };
  for (const n of notes()) { scan(n.html); (n.fileRefs || []).forEach(x => used.add(x)); }
  for (const v of all('version')) { scan(v.html); (v.fileRefs || []).forEach(x => used.add(x)); }
  if (openLocked) scan(openLocked.html);
  if (sel && body.isConnected) scan(body.innerHTML);
  const now = Date.now(), next = {}; let c = 0;
  for (const f of all('file')) {
    if (used.has(f.id)) continue;
    const since = seen[f.id] || now;
    if (now - since > 864e5) { removeItem(f.id); c++; } else next[f.id] = since;
  }
  try { await store.setMeta('gcUnused', JSON.stringify(next)); } catch { /* try again next time */ }
  return c;
}
const fileRefsIn = html => [...new Set([...String(html || '').matchAll(/data-file="([\w-]+)"/g)].map(m => m[1]))];
// Include file bytes inside the protected payload when passworded.
async function embedFiles(html, n) {
  const d = new DOMParser().parseFromString(html, 'text/html');
  const files = new Map((await loadFiles(html, id => noteData(id, n))).map(f => [f.id,f]));
  for (const el of d.querySelectorAll('img[data-file],a.attach[data-file]')) {
    const f = files.get(el.dataset.file);
    if (el.tagName === 'IMG' && IMG_TYPES.test(f.mime)) el.src = fileURL(f);
    else {
      const a = d.createElement('a');
      a.href = 'data:application/octet-stream;base64,' + f.data;
      a.download = f.name; a.textContent = f.name; el.replaceWith(a);
    }
    el.removeAttribute('data-file');
  }
  d.querySelectorAll('a.wikilink').forEach(a => { const s = d.createElement('span'); s.textContent = items.get(a.dataset.note)?.title || a.textContent; a.replaceWith(s); });
  return d.body.innerHTML;
}

// ---------- online pictures ----------
// The page itself never loads anything from the internet. When someone asks for a note's linked pictures, the app
// downloads each one over HTTPS with no cookies (see PictureFetcher.swift) and it is kept as an encrypted attachment.
const pictureH = () => window.webkit?.messageHandlers?.folioFetch;
const PICTURE_LINK = /\.(png|jpe?g|gif|webp|avif|bmp)$/i;
function pictureLinks(html, known) {
  const d = new DOMParser().parseFromString(html || '', 'text/html');
  const links = [...d.querySelectorAll('a[href]')].filter(a => {
    let u; try { u = new URL(a.getAttribute('href')); } catch { return false; }
    return u.protocol === 'https:' && (known?.has(a.getAttribute('href')) || PICTURE_LINK.test(u.pathname) || /^(rw-book-cover|open image)$/i.test(a.textContent.trim()));
  });
  return { d, links };
}
function picturePlan(ids, known) {
  const plan = [];
  for (const id of ids) {
    const n = items.get(id); if (n?.type !== 'note' || n.locked || n.deletedAt || !n.html.includes('href=')) continue;
    const urls = [...new Set(pictureLinks(n.html, known).links.map(a => a.getAttribute('href')))];
    if (urls.length) plan.push([id, urls]);
  }
  return { plan, total: plan.reduce((c, [, u]) => c + u.length, 0) };
}
// Downloads a plan's pictures into their notes, showing progress. Answers null if Alcove locked meanwhile.
async function fetchPictures(plan, known) {
  const h = pictureH(), session = cipher, total = plan.reduce((c, [, u]) => c + u.length, 0);
  let done = 0, tried = 0, next = 0, stopped = false, box, halt, away = 0;
  const stop = new Promise(r => { halt = r; });
  const says = () => `${tried} of ${total}. Keep Alcove open until this finishes.`;
  void dialog({ title: 'Downloading Pictures', text: says(), ok: null, cancel: 'Stop', stay: true, onOpen: f => { box = f; f.querySelector('p').setAttribute('role', 'status'); } }).then(() => { stopped = true; halt(null); });
  // An iPhone pauses downloads when Alcove is left, which ends them. Those are tried again on return.
  const left = () => { if (document.hidden) away++; };
  document.addEventListener('visibilitychange', left);
  const get = async url => {
    for (let n = 0, again = true; ; n++) {
      const before = away;
      try { return await Promise.race([h.postMessage({ url }), stop]); }
      catch (e) {
        if (n === 3 || stopped || cipher !== session) throw e;
        if (before === away && !document.hidden) { if (!again) throw e; again = false; await Promise.race([new Promise(r => setTimeout(r, 1000)), stop]); if (stopped) throw e; } // one more try for a passing fault
        while (document.hidden && !stopped && cipher === session) await new Promise(r => setTimeout(r, 250));
      }
    }
  };
  const work = async () => {
    while (next < plan.length && cipher === session && !stopped) {
      const [id, urls] = plan[next++], got = new Map();
      for (const url of urls) {
        if (stopped) break;
        try {
          const r = await get(url);
          if (stopped && !r) break;
          if (!IMG_TYPES.test(r?.mime) || !r.data) throw Error('Not a picture');
          got.set(url, r);
        } catch { /* stays a link */ }
        if (cipher !== session) return;
        tried++; box.querySelector('p').textContent = says();
        const wait = settings()?.autolock; // downloading isn't being away, but time spent in another app is
        if (!wait || Date.now() - lastActive <= wait * 60000) lastActive = Date.now();
      }
      if (!got.size) continue;
      if (sel === id) await commitBody();
      const n = items.get(id);
      if (cipher !== session) return;
      if (!n || n.locked || n.deletedAt) continue;
      // The note may have changed while its pictures were downloading, so the links are found again.
      const { d, links } = pictureLinks(n.html, known), recs = new Map();
      for (const a of links) {
        const url = a.getAttribute('href'), pic = got.get(url); if (!pic) continue;
        if (!recs.has(url)) {
          const ext = pic.mime.split('/')[1].replace('jpeg', 'jpg'), label = a.textContent.trim() || 'Picture';
          recs.set(url, addFileRecord(PICTURE_LINK.test(label) ? label : `${label}.${ext}`, pic.mime, fromB64(pic.data)));
        }
        const box = d.createElement('span'); box.innerHTML = fileTag(recs.get(url)); a.replaceWith(...box.childNodes);
      }
      if (!recs.size) continue;
      n.html = clean(d.body.innerHTML); n.text = htmlText(n.html); save(n); done += recs.size;
      if (sel === id) { loadedId = null; renderEditor(); }
      if (unsaved > 16e6) await flush();
    }
  };
  try { await Promise.all([work(), work(), work(), work()]); }
  finally { document.removeEventListener('visibilitychange', left); }
  if (cipher !== session) return null;
  const cut = stopped; box.close();
  await flush(); renderAll();
  return { done, left: total - done, stopped: cut };
}

// ---------- Notesnook import ----------
// Reads what Notesnook exports: Markdown (with or without front matter), HTML and text files, a zip of them, and unencrypted backups.
// Apps Alcove can import from, with what to export there.
const IMPORT_APPS = [['Day One', 'Export as JSON (a zip)'], ['Journey', 'Export as a zip'], ['Diarium', 'Export as JSON'], ['Daylio', 'Export as CSV'],
  ['Evernote', 'Export notebooks as .enex'], ['Google Keep', 'The zip from Google Takeout'], ['Bear', 'Export as Markdown or TextBundle'], ['Obsidian', 'A zip of your vault folder'],
  ['Notesnook', 'Export as Markdown, or a backup without a password'], ['Simplenote', 'Export notes (a zip)'], ['Standard Notes', 'A decrypted backup'], ['Anything else', 'Markdown, HTML or text files']];
function importNotes() {
  const list = `<div class="implist">${IMPORT_APPS.map(([a, b]) => `<b>${esc(a)}</b><span>${esc(b)}</span>`).join('')}</div>`;
  dialog({ title: 'Import Notes', text: 'Export your notes from the other app, then choose the file here. Entries keep their original dates, so they show up in the calendar and in Flashback.', html: list + (pictureH() ? '<label class="chk"><input type="checkbox" id="netPictures" checked> Download online pictures</label><p class="hint">Alcove contacts the websites your notes link to and keeps the pictures encrypted in your notes.</p>' : '') + '<label class="btn primary wide pick">Choose Files…<input type="file" multiple hidden accept=".md,.markdown,.txt,.html,.htm,.zip,.json,.enex,.csv,.nnbackup,.nnbackupz"></label>', ok: null, cancel: 'Cancel', wide: true, onOpen: f => {
    const inp = f.querySelector('input[type=file]');
    inp.onchange = () => { const fl = [...inp.files], pictures = !!f.querySelector('#netPictures')?.checked; f.close(); if (fl.length) importFiles(fl, pictures); };
  } });
}
async function importFiles(fl, pictures = !!pictureH()) {
  const busy = toast('Importing…', null, true);
  let r; try { r = await runImport(fl); } catch (e) { console.error(e); if (cipher) renderAll(); return toast(e.message || "That file couldn't be imported."); }
  finally { busy.remove(); }
  const saved = await flush(); renderAll();
  if (!saved) return toast('Some imported notes are still waiting to save. Keep Alcove open and check storage.');
  if (r.stopped) return toast('Import cancelled. Nothing was added.');
  if (r.duplicate) return toast('Already imported. No duplicate notes added.');
  const warning = [r.locked || r.encrypted ? (r.locked ? r.locked + ' locked or unreadable notes skipped.' : 'Encrypted content skipped.') + ' Open them in the source app, export them as readable Markdown and import that. You can lock them here afterwards. Keep the source until you verify the import.' : '',
    r.cancelled ? 'Protected imports skipped or cancelled. No unlocked copies were made.' : '',
    r.duplicates ? `${r.duplicates} note${r.duplicates === 1 ? ' was' : 's were'} already in Alcove from an earlier import, so ${r.duplicates === 1 ? 'it stays' : 'they stay'} where ${r.duplicates === 1 ? 'it is' : 'they are'}.` : '',
    r.revisions ? r.revisions + ' changed source files saved as separate notes. Originals kept.' : '',
    r.secured ? r.secured + ' imported into the vault. Update Alcove on every device to open protected attachments.' : ''].filter(Boolean).join(' ');
  if (!r.notes && warning) return dialog({ title:'Nothing Imported', text:warning, ok:'OK',cancel:null });
  if (!r.notes) return dialog({ title: 'Nothing Imported', text: 'No notes were found in those files. Choose Import Notes again to see which files each app makes.', ok: 'OK', cancel: null });
  const extra = [r.files ? `${r.files} attachment${r.files === 1 ? '' : 's'}` : '', r.notebooks ? `${r.notebooks} notebook${r.notebooks === 1 ? '' : 's'}` : ''].filter(Boolean).join(' and ');
  const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
  const where = r.rootTitles.length === 1 ? `“${r.rootTitles[0]}”` : r.rootTitles.length === 2 ? r.rootTitles.map(t => `“${t}”`).join(' and ') : `${r.rootTitles.length} new notebooks`;
  // Pictures come first, so there is one summary at the end and it says what happened.
  const online = () => pictureH() ? picturePlan(r.pictureNotes, r.pictureURLs) : { plan: [], total: 0 };
  let done = 0, left = online().total, stopped = false;
  if (pictures && left > 0) {
    const got = await fetchPictures(online().plan, r.pictureURLs); if (!got) return;
    ({ done, left, stopped } = got);
    if (!await flush()) return toast('Some imported notes are still waiting to save. Keep Alcove open and check storage.');
  }
  const kept = r.remote - r.pictures + (pictureH() ? 0 : r.pictures);
  const lines = [`Imported ${count(r.notes, 'note')}${extra ? ' with ' + extra : ''} into ${where}.`,
    done ? `${count(done, 'online picture')} downloaded.` : '',
    left ? `${count(left, 'online picture')} ${!pictures && !done ? (left === 1 ? 'stays as a link.' : 'stay as links.') : `${stopped ? (left === 1 ? "wasn't" : "weren't") : "couldn't be"} downloaded and ${left === 1 ? 'stays as a link.' : 'stay as links.'}`}` : '',
    kept ? `${count(kept, pictureH() ? 'other online picture or PDF' : 'online picture or PDF', pictureH() ? 'other online pictures or PDFs' : 'online pictures or PDFs')} ${kept === 1 ? 'stays as a link.' : 'stay as links.'}` : '',
    r.large ? `${r.large} attachment(s) exceed the ${megabytes(MAX_FILE)} limit and stay in your export.` : '',
    r.left ? `${r.left} audio or video file(s) left out, as you chose.` : '', warning].filter(Boolean);
  const lost = r.lost.length ? `<details class="lost"><summary>${count(r.lost.length, 'attachment')} couldn't be matched</summary><ul>${r.lost.slice(0, 200).map(([note, file, why]) => `<li><b>${esc(note)}</b><span>${esc(file)}: ${why}</span></li>`).join('')}${r.lost.length > 200 ? `<li>and ${r.lost.length - 200} more</li>` : ''}</ul></details>` : '';
  const v = await dialog({ title: 'Import Finished', html: lines.map(l => `<p>${esc(l)}</p>`).join('') + lost, ok: 'Show Notes', cancel: 'Close' });
  if (v && r.root) { uiState().sideTab = 'notebooks'; setOpen(r.root, true); await go({ kind: 'notebook', id: r.root }); }
}
const isZip = u8 => u8.length > 4 && u8[0] === 0x50 && u8[1] === 0x4b && u8[2] === 0x03 && u8[3] === 0x04;
async function inflateRaw(raw, size) {
  if (typeof DecompressionStream === 'undefined') throw new Error("This browser can't open zip files. Unzip it and import the files instead.");
  const ds = new DecompressionStream('deflate-raw');
  const reader = ds.readable.getReader(), result = new Uint8Array(size), writer = ds.writable.getWriter();
  writer.write(raw).then(() => writer.close()).catch(() => { /* the reader below reports damaged data */ });
  let offset = 0;
  for (;;) {
    const {done,value} = await reader.read();
    if (done) return result.subarray(0,offset);
    if (offset + value.length > size) { await reader.cancel(); throw Error('Invalid ZIP entry size.'); }
    result.set(value,offset); offset += value.length;
  }
}
// Attachments Alcove can hold. Anything else in an export (JSON, ENEX, Markdown, nested exports) is always read in full.
const AV_FILE = /\.(m4a|mp3|wav|aac|ogg|opus|flac|aiff?|caf|amr|mp4|m4v|mov|webm|mkv|avi)$/i;
const MEDIA_FILE = /\.(png|jpe?g|gif|webp|avif|bmp|svg|tiff?|heic|pdf|docx?|xlsx?|pptx?|m4a|mp3|wav|aac|ogg|opus|flac|aiff?|caf|amr|mp4|m4v|mov|webm|mkv|avi)$/i;
const BIG_IMPORT = 150 * 1024 * 1024, MAX_TEXT = 512 * 1024 * 1024;
const megabytes = n => n >= 1e9 ? (n / 1073741824).toFixed(1) + ' GB' : Math.round(n / 1048576) + ' MB';
const tooBig = e => e.big || e.size > MAX_FILE;
// Attachments are encrypted and saved one at a time, so an import can be any size. A large one says how much room it takes first:
// sealed records are stored as text, about 1.8 times the size of the file, and a little more again in iCloud.
async function askMedia(media, av) {
  if (media <= BIG_IMPORT) return 'all';
  const cloud = syncH() ? (await syncStatus())?.cloudEnabled : false;
  const room = n => `about ${megabytes(n * 1.8)} on each device${cloud ? ` and ${megabytes(n * 2.4)} in iCloud` : ''}`;
  const v = await dialog({ title: 'Large Import', text: `This export has ${megabytes(media)} of attachments. Encrypted, they take ${room(media)}.${av ? ` Audio and video are ${megabytes(av)} of that. Without them it's ${room(media - av)}.` : ''} Keep Alcove open until the import finishes.`,
    fields: !av ? [] : [{ id: 'media', label: 'Bring In', type: 'select', value: 'all', options: [{ value: 'all', label: 'Everything, with audio and video' }, { value: 'noav', label: 'Pictures and documents' }] }], ok: 'Import' });
  return v ? v.media || 'all' : null;
}
// Reading a file can fail for a moment while the device is short of memory or storage, so it's tried three times.
async function steady(name, read) {
  for (let n = 1; ; n++) {
    try { return await read(); }
    catch (e) {
      console.warn('Import read failed', n, e?.message);
      if (n === 3) throw Error(`“${name.split('/').pop()}” couldn't be read from the export. Check that this device has free storage. If it happens again, export from the other app again.`);
      await new Promise(r => setTimeout(r, 300 * n));
    }
  }
}
// Reads a zip's list of files. Nothing is unpacked here: each entry has read(), which unpacks and checks that one file.
async function unzip(file, ask = askMedia) {
  const td = new TextDecoder(), at = async (a, b) => new Uint8Array(await file.slice(a, b).arrayBuffer());
  const bad = () => { throw new Error('ZIP directory is incomplete or unsupported. Extract the folder and compress it again.'); };
  // The list is at the end of the file. Offsets below are within `u8`, which starts at `base`.
  let base = Math.max(0, file.size - 1024 * 1024), u8 = await at(base, file.size), dv = new DataView(u8.buffer);
  let eocd = -1, total = 0;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50 && i + 22 + dv.getUint16(i + 20, true) === u8.length) { eocd = i; break; }
  if (eocd < 0) throw new Error('That zip file looks damaged.');
  const u64 = at => {
    if (at < 0 || at + 8 > u8.length) bad();
    const value = Number(dv.getBigUint64(at, true));
    if (!Number.isSafeInteger(value)) bad();
    return value;
  };
  let count = dv.getUint16(eocd + 10, true), p = dv.getUint32(eocd + 16, true);
  if (eocd >= 20 && dv.getUint32(eocd - 20, true) === 0x07064b50) {
    const end64 = u64(eocd - 12) - base;
    if (end64 < 0 || end64 + 56 > eocd - 20 || dv.getUint32(end64, true) !== 0x06064b50 || dv.getUint32(eocd - 4, true) !== 1) bad();
    count = u64(end64 + 32); p = u64(end64 + 48);
  }
  const limit = base + eocd; // where the files and their list end
  if (p > limit || count > (limit - p) / 46) bad();
  if (p < base) { if (limit - p > 256 * 1024 * 1024) bad(); u8 = await at(p, limit); dv = new DataView(u8.buffer); eocd = u8.length; p = 0; }
  else p -= base;
  const out = [], found = [];
  let media = 0, av = 0;
  for (let i = 0; i < count; i++) {
    if (p + 46 > eocd || dv.getUint32(p, true) !== 0x02014b50) bad();
    const flags = dv.getUint16(p + 8, true), method = dv.getUint16(p + 10, true);
    let csize = dv.getUint32(p + 20, true), usize = dv.getUint32(p + 24, true), loff = dv.getUint32(p + 42, true);
    const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
    const extra = p + 46 + nlen, end = extra + xlen;
    if (end + clen > eocd) bad();
    if ([usize, csize, loff].includes(0xffffffff)) {
      let found = false;
      for (let x = extra; x + 4 <= end;) {
        const type = dv.getUint16(x, true), next = x + 4 + dv.getUint16(x + 2, true);
        if (next > end) bad();
        if (type === 1) {
          let offset = x + 4;
          const read = v => {
            if (v !== 0xffffffff) return v;
            if (offset + 8 > next) bad();
            const result = u64(offset); offset += 8; return result;
          };
          usize = read(usize); csize = read(csize); loff = read(loff);
          found = true; break;
        }
        x = next;
      }
      if (!found) bad();
    }
    if (loff + 30 + csize > limit) bad();
    const crc = dv.getUint32(p+16,true);
    const name = td.decode(u8.subarray(p + 46, extra)); p = end + clen;
    if (name.endsWith('/') || /(^|\/)(__MACOSX|\.DS_Store)/.test(name)) continue;
    if (flags & 1) throw new Error('That zip file has a password. Export it again without one.');
    // Attachments over the per-file limit are never unpacked, so they don't count toward the size of the import.
    const big = MEDIA_FILE.test(name) && usize > MAX_FILE;
    if (!big && usize > (MEDIA_FILE.test(name) ? MAX_FILE : 64 * 1024 * 1024)) throw Error(`“${name.split('/').pop()}” is ${megabytes(usize)}. Alcove can't read a file that large.`);
    if (!big && MEDIA_FILE.test(name)) { media += usize; if (AV_FILE.test(name)) av += usize; }
    if (!big && !MEDIA_FILE.test(name)) total += usize;
    if (method !== 0 && method !== 8) throw new Error('Unsupported ZIP compression. Extract and compress the folder again.');
    let checked = false;
    found.push({ name, big, usize, crc, read: () => steady(name, async () => {
      // The local header repeats the name and can have its own extra field, so usually one read covers both.
      let part = await at(loff, Math.min(limit, loff + 30 + nlen + 512 + csize));
      if (part.length < Math.min(limit - loff, 30 + csize)) throw Error('Short read');
      const h = new DataView(part.buffer);
      if (h.getUint32(0, true) !== 0x04034b50) bad();
      const start = 30 + h.getUint16(26, true) + h.getUint16(28, true);
      if (loff + start + csize > limit) bad();
      if (start + csize > part.length) part = await at(loff, loff + start + csize);
      const raw = part.subarray(start, start + csize), bytes = method === 0 ? raw : await inflateRaw(raw, usize);
      if (bytes.length !== usize || !checked && zipCRC(bytes) !== crc) bad();
      checked = true;
      return bytes;
    }) });
  }
  const choice = await ask(media, av);
  if (!choice) return null;
  if (total > MAX_TEXT) throw Error(`This export has ${megabytes(total)} of notes and Alcove can read up to ${megabytes(MAX_TEXT)} at once. Export fewer notebooks at a time.`);
  return found.map(({ name, big, usize, crc, read }) => {
    const left = !big && choice === 'noav' && AV_FILE.test(name);
    return big || left ? { path: name, size: usize, big, left, mark: `${usize}:${crc}:${left ? 'left' : 'big'}` } : { path: name, size: usize, read };
  });
}
// Read only the data block. Never execute an imported page or load its resources.
async function readAlcovePage(src) {
  if (!/application\/json/i.test(src) && !src.includes('Shared from Alcove')) return null;
  const template = document.createElement('template');
  template.innerHTML = src;
  const node = template.content.querySelector('script#d[type="application/json"]');
  if (!node && !template.content.querySelector('footer')?.textContent.includes('Shared from Alcove')) return null;
  let data;
  try { data = JSON.parse(node.textContent); } catch { throw Error('Invalid Alcove page. Check the original file.'); }
  if (data?.v !== 1 || !['plain','pw'].includes(data.kind)) throw Error('Unsupported Alcove page.');
  const validate = o => {
    if (typeof o?.html !== 'string' || typeof o.title !== 'string') throw Error('Invalid note data.');
    if (o.exp && Date.now() > o.exp) throw Error('This shared page has expired.');
    return {title:o.title, html:o.html, protected:data.kind === 'pw'};
  };
  if (data.kind === 'plain') return validate(data);
  if (data.exp && Date.now() > data.exp) throw Error('This shared page has expired.');
  if (data.iter !== LEAF_ITER || typeof data.ct !== 'string' || data.salt?.length !== 24 || data.iv?.length !== 16)
    throw Error('Unsupported protected page.');
  const salt = fromB64(data.salt), iv = fromB64(data.iv), ct = fromB64(data.ct), te = new TextEncoder();
  if (salt.length !== 16 || iv.length !== 12 || ct.length < 16) throw Error('Damaged protected page.');
  let opened;
  const fields = [{id:'pagePassword',label:'Page password',type:'password'}];
  fields.validate = async v => {
    try {
      const base = await crypto.subtle.importKey('raw',te.encode(v.pagePassword),'PBKDF2',false,['deriveKey']);
      const key = await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:LEAF_ITER},base,{name:'AES-GCM',length:256},false,['decrypt']);
      const bytes = await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:te.encode(LEAF_AAD)},key,ct);
      opened = JSON.parse(new TextDecoder().decode(bytes));
      return null;
    } catch { return 'Incorrect page password or damaged page.'; }
  };
  const ok = await dialog({title:'Import Protected Page', text:'Enter the password used to export this page. Alcove will save the note in your vault.',fields,ok:'Import',cancel:'Skip'});
  return ok ? validate(opened) : {skip:true};
}
async function runImport(fileList, secure = false) {
  const initialCipher = cipher;
  const entries = [];
  for (const f of fileList) {
    if (isZip(new Uint8Array(await f.slice(0, 8).arrayBuffer()))) {
      const files = await unzip(f);
      if (!files) return { notes: 0, stopped: true };
      for (const e of files) entries.push({ ...e, zip: f.name, source: f });
    }
    else entries.push({ path: f.name, size: f.size, read: async () => new Uint8Array(await f.arrayBuffer()) });
  }
  const active = cipher;
  if (!initialCipher || initialCipher !== active) throw Error('Reopen Alcove to import.');
  const hash = async bytes => b64(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)));
  const keys = secure ? ['vault'] : [];
  // Every file is read once here to fingerprint it. Notes stay in memory; an attachment is read again when it's saved.
  let step = 0;
  for (const e of entries) {
    lastActive = Date.now();
    if (++step % 200 === 0) toast(`Reading ${step} of ${entries.length} files…`);
    if (e.mark) e.digest = e.mark;
    else if (tooBig(e) && MEDIA_FILE.test(e.path)) { e.big = true; e.digest = `${e.size}:big`; }
    else { const u8 = await e.read(); e.digest = await hash(u8); if (!MEDIA_FILE.test(e.path)) e.u8 = u8; }
    if (cipher !== initialCipher) throw Error('Reopen Alcove to import.');
    keys.push(JSON.stringify([e.path,e.digest]));
  }
  if (secure && entries.some(e => /\.(json|nnbackupz?|enex|csv)$/i.test(e.path) && !/(^|\/)(?:assets|attachments|files)\//i.test(e.path)))
    throw Error('Vault import accepts readable Markdown, HTML and text exports. Choose those files separately.');
  const batch = await hash(new TextEncoder().encode(JSON.stringify(keys.sort())));
  if (!active || active !== initialCipher || active !== cipher) throw Error('Reopen Alcove to import.');
  const prior = notes().filter(n => n.importBatch === batch);
  if (prior.length && prior.length === prior[0].importCount) return {notes:0,files:0,duplicate:true};
  const decoder = new TextDecoder();
  for (const e of entries) {
    e.protected = secure;
    if (/\.html?$/i.test(e.path)) {
      e.page = await readAlcovePage(decoder.decode(e.u8));
      if (active !== cipher) throw Error('Reopen Alcove to import.');
      if (e.page?.protected) e.protected = true;
    } else if (/\.(md|markdown)$/i.test(e.path)) {
      const {meta} = frontMatter(decoder.decode(e.u8));
      if (['locked','protected','password_protected','vault'].some(k => /^(true|yes|1|on)$/i.test(meta[k]))) e.protected = true;
    }
  }
  if (active !== cipher) throw Error('Reopen Alcove to import.');
  if (entries.some(e => e.protected && !e.page?.skip && /\.(md|markdown|html?|txt)$/i.test(e.path)) &&
      !await ensureVault('Unlock your vault to import protected notes. Cancelling stops this import.')) return {notes:0,cancelled:1};
  if (active !== cipher) throw Error('Reopen Alcove to import.');
  return importEntries(entries,batch,secure);
}
// Markdown to the editor's HTML. Covers headings, lists, checklists, quotes, code, rules, links, pictures, tables, bold, italic,
// strikethrough and highlights, and what Obsidian adds: [[links]], ![[embeds]], callouts, footnotes, comments and block names.
// Links to notes become markers that importEntries resolves once every note is in. `tags` collects #tags found in the text.
const noteMark = (to, label) => `\uE000${esc(to)}\uE001${esc(label)}\uE002`;
const TABLE_RULE = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
function mdToHTML(md, imgFor, attachment, tags) {
  const lines = String(md).replace(/\r\n?/g, '\n').split('\n'), out = [], feet = [];
  // A cell can hold a pipe when it's written \\| or sits inside a link or code.
  const cells = l => {
    const row = l.trim().replace(/\\\||\[\[[^\]]*\]\]|`[^`]*`/g, m => m.replace(/\\?\|/g, '\uE003')).replace(/^\||\|$/g, '');
    return row.split('|').map(c => c.trim().replace(/\uE003/g, '\\|'));
  };
  const linkTo = (raw, embed) => {
    const [to, ...rest] = raw.split(/\\?\|/).map(x => x.trim()), alias = rest.join('|'), file = to.split('#')[0];
    if (embed && imgFor && (MEDIA_FILE.test(file) || /\.(zip|csv|txt|json)$/i.test(file))) return imgFor('', file);
    if (!embed && attachment && MEDIA_FILE.test(file)) return attachment(alias || file.split('/').pop(), file) ?? esc(alias || to);
    const label = (embed && /^\d+(x\d+)?$/.test(alias) ? '' : alias) || (file ? to.replace(/^.*\/(?=[^#]*(#|$))/, '') : to.slice(1)).replace(/\.md(?=#|$)/i, '').replace(/#\^?/g, ' > ');
    return file ? noteMark(to, label) : esc(label);
  };
  const fmt = s => {
    const ph = [], hold = h => `\u0000${ph.push(h) - 1}\u0000`;
    s = s.replace(/`([^`]+)`/g, (m, c) => hold(`<code>${esc(c)}</code>`));
    s = s.replace(/(!?)\[\[([^\]\n]+)\]\]/g, (m, embed, to) => hold(linkTo(to, !!embed)));
    s = s.replace(/%%([^%\n]+)%%/g, (m, c) => `_${c.trim()}_`).replace(/\s\^[a-z0-9]{6}$/, '');
    s = s.replace(/\\([\\`*_{}[\]()#+\-.!~|>=<])/g, (m, c) => hold(esc(c)));
    // Handle angle-bracket destinations, spaces, a title, and filenames with parentheses.
    const destination = u => u.trim().replace(/^<(.+)>$/, '$1').replace(/\\([() ])/g, '$1');
    s = s.replace(/(!?)\[([^\]]*)\]\(\s*(<[^>\n]+>|(?:[^()\n]|\([^()\n]*\))*?)(?:\s+["'][^"'\n]*["'])?\s*\)/g, (m, img, label, raw) => {
      const src = destination(raw);
      if (img) return hold(imgFor ? imgFor(label.replace(/\|\d+(x\d+)?$/, ''), src) : esc(label));
      if (/^(?![a-z][a-z0-9+.-]*:)[^?]*\.md(#.*)?$/i.test(src)) { let to = src; try { to = decodeURIComponent(src); } catch { /* a plain percent sign */ } return hold(noteMark(to, label)); }
      const tag = attachment?.(label, src);
      return hold(tag ?? (/^(https?:|mailto:)/i.test(src) ? `<a href="${esc(src)}">${esc(label)}</a>` : esc(label)));
    });
    if (tags) for (const m of s.matchAll(/(?:^|\s)#([\p{L}\p{N}_/-]+)/gu)) {
      const tag = m[1].replace(/^\/+|\/+$/g, '');
      if (/[\p{L}_]/u.test(tag) && !/^(?=.*\d)(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(tag)) tags.add(tag); // not #12, and not a color such as #a1b2c3
    }
    s = s.replace(/\[\^([^\]\s]+)\]/g, '[$1]');
    s = esc(s)
      .replace(/\*\*(?=\S)(.+?)\*\*|__(?=\S)(.+?)__/g, (m, a, b) => `<b>${a ?? b}</b>`)
      .replace(/(^|[^*\w])\*(?=\S)([^*]+?)\*(?!\w)/g, '$1<i>$2</i>').replace(/(^|[^_\w])_(?=\S)([^_]+?)_(?!\w)/g, '$1<i>$2</i>')
      .replace(/~~(?=\S)(.+?)~~/g, '<s>$1</s>').replace(/==(?=[^\s=])(.+?)==/g, '<mark>$1</mark>');
    return s.replace(/\u0000(\d+)\u0000/g, (m, k) => ph[+k]);
  };
  const LI = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
  for (let i = 0; i < lines.length;) {
    const l = lines[i];
    if (!l.trim()) { i++; continue; }
    const fence = l.match(/^\s*(`{3,}|~{3,})/);
    if (fence) { const code = []; i++; while (i < lines.length && !lines[i].trim().startsWith(fence[1])) code.push(lines[i++]); i++; out.push(`<pre>${esc(code.join('\n'))}</pre>`); continue; }
    const h = l.match(/^(#{1,6})\s+(.*?)\s*#*\s*$/);
    if (h) { const k = Math.min(3, h[1].length); out.push(`<h${k}>${fmt(h[2])}</h${k}>`); i++; continue; }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) { out.push('<hr>'); i++; continue; }
    if (/^\s*%%\s*$/.test(l)) { i++; continue; } // the edges of a comment block; its text stays in the note
    const foot = l.match(/^\[\^([^\]\s]+)\]:\s*(.*)$/);
    if (foot) { let text = foot[2]; i++; while (i < lines.length && /^\s{2,}\S/.test(lines[i])) text += ' ' + lines[i++].trim(); feet.push(`<p>[${esc(foot[1])}] ${fmt(text)}</p>`); continue; }
    if (l.includes('|') && i + 1 < lines.length && lines[i + 1].includes('|') && TABLE_RULE.test(lines[i + 1])) {
      const head = cells(l), rows = []; i += 2;
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) rows.push(cells(lines[i++]));
      const row = (r, tag) => `<tr>${head.map((_, k) => `<${tag}>${fmt(r[k] || '') || '<br>'}</${tag}>`).join('')}</tr>`;
      out.push(`<table><thead>${row(head, 'th')}</thead><tbody>${rows.map(r => row(r, 'td')).join('')}</tbody></table>`); continue;
    }
    if (/^\s*>/.test(l)) { const q = []; while (i < lines.length && /^\s*>/.test(lines[i])) q.push(lines[i++].replace(/^\s*>\s?/, ''));
      const call = q[0].match(/^\[!([\w-]+)(?:\|[^\]]*)?\][+-]?\s*(.*)$/); // a callout: its title in bold, then its text
      if (call) q.splice(0, 1, `**${call[2].trim() || call[1][0].toUpperCase() + call[1].slice(1).toLowerCase()}**`, '');
      out.push(`<blockquote>${mdToHTML(q.join('\n'), imgFor, attachment, tags) || '<br>'}</blockquote>`); continue; }
    if (LI.test(l)) {
      const its = [];
      while (i < lines.length) {
        const m = lines[i].match(LI);
        if (m) { const tk = m[3].match(/^\[([ xX])\]\s*(.*)$/); its.push({ ind: m[1].replace(/\t/g, '    ').length, ord: /\d/.test(m[2]), task: !!tk, checked: !!tk && tk[1] !== ' ', text: tk ? tk[2] : m[3] }); i++; }
        else if (lines[i].trim() && /^\s{2,}/.test(lines[i]) && its.length) { its[its.length - 1].text += ' ' + lines[i].trim(); i++; }
        else if (!lines[i].trim() && i + 1 < lines.length && its.length) { const nm = lines[i + 1].match(LI); if (nm && (nm[1].length > 0 || /\d/.test(nm[2]) === its[0].ord)) i++; else break; }
        else break;
      }
      const st = []; let hh = '';
      for (const it of its) {
        let top = st[st.length - 1];
        while (top && it.ind < top.ind) { hh += `</li></${top.tag}>`; st.pop(); top = st[st.length - 1]; }
        if (!top || it.ind > top.ind) { const tag = it.ord ? 'ol' : 'ul'; hh += `<${tag}${it.task ? ' class="checklist"' : ''}>`; st.push({ ind: it.ind, tag }); }
        else hh += '</li>';
        hh += `<li${it.task ? ` data-checked="${it.checked}"` : ''}>${fmt(it.text) || '<br>'}`;
      }
      while (st.length) hh += `</li></${st.pop().tag}>`;
      out.push(hh); continue;
    }
    if (/^\s*\|.*\|\s*$/.test(l)) {
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) { const row = lines[i++].trim().slice(1, -1).split('|').map(c => c.trim()); if (!row.every(c => /^:?-{2,}:?$/.test(c))) out.push(`<p>${row.map(fmt).join(' · ')}</p>`); }
      continue;
    }
    const para = [];
    while (i < lines.length && lines[i].trim() && !LI.test(lines[i]) && !/^(#{1,6})\s|^\s*>|^\s*(`{3,}|~{3,})|^\[\^[^\]\s]+\]:|^\s*%%\s*$/.test(lines[i]) && !(para.length && lines[i].includes('|') && TABLE_RULE.test(lines[i + 1] || '') && lines[i + 1].includes('|'))) para.push(fmt(lines[i++].replace(/\s+$/, '')));
    if (para.length) out.push(`<p>${para.join('<br>')}</p>`); else i++;
  }
  if (feet.length) out.push('<hr>', ...feet);
  if (/^<table>/.test(out[out.length - 1] || '')) out.push('<p><br></p>'); // somewhere to type below it
  return out.join('');
}
function frontMatter(src) {
  const m = String(src).match(/^﻿?---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { meta: {}, body: String(src).replace(/^﻿/, '') };
  const meta = {}; let key = null;
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/), li = line.match(/^\s*-\s+(.*)$/);
    if (kv) { key = kv[1].toLowerCase(); const v = kv[2].trim(); if (v.startsWith('"') || v.startsWith('[')) {
      try { const parsed = JSON.parse(v); if (typeof parsed === 'string' || Array.isArray(parsed) && parsed.every(x => typeof x === 'string')) { meta[key] = parsed; continue; } } catch { /* YAML */ }
    }
    meta[key] = v === '' ? [] : /^\[.*\]$/.test(v) ? v.slice(1, -1).split(',').map(x => x.trim().replace(/^["']|["']$/g, '')).filter(Boolean) : v.replace(/^["']|["']$/g, ''); }
    else if (li && key && Array.isArray(meta[key])) meta[key].push(li[1].trim().replace(/^["']|["']$/g, ''));
  }
  return { meta, body: String(src).slice(m[0].length) };
}
const COLOR_NAMES = { red: 'red', orange: 'orange', yellow: 'yellow', green: 'green', blue: 'blue', purple: 'purple', gray: 'gray', grey: 'gray' };
const colorFrom = v => { const k = String(v || '').toLowerCase().trim(); return COLORS.some(c => c.id === COLOR_NAMES[k]) ? COLOR_NAMES[k] : null; };
const dateFrom = v => {
  if (typeof v === 'number') return Number.isFinite(v) && v > 0 ? (v < 1e11 ? v * 1000 : v) : null;
  const str = String(v || '').trim().replace(/^(\d{4}-\d\d-\d\d) (\d)/, '$1T$2').replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/, '$1-$2-$3T$4:$5:$6Z');
  if (/^\d{9,13}$/.test(str)) return dateFrom(+str);
  // A date with no time ("2024-03-05") is that day here, not midnight in London, which is the day before in the Americas.
  const day = str.match(/^(\d{4})-(\d\d)-(\d\d)$/); if (day) return new Date(+day[1], day[2] - 1, +day[3], 12).getTime();
  const t = Date.parse(str); return Number.isFinite(t) ? t : null;
};
function parseCSV(t) {
  const rows = []; let row = [], f = '', q = false;
  t = String(t).replace(/^﻿/, '');
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim()));
}
const textToHTML = t => String(t || '').replace(/\r\n?/g, '\n').trim().split(/\n{2,}/).filter(Boolean).map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
const looksHTML = t => /<\/?(p|div|br|h[1-6]|ul|ol|li|b|i|u|strong|em|span|blockquote)\b[^>]*>/i.test(String(t || ''));
// Notesnook checklists use their own class names; turn them into Alcove's checklist markup before sanitizing.
function nnChecklists(html) {
  const d = new DOMParser().parseFromString(html, 'text/html');
  d.querySelectorAll('ul.checklist, ul[data-type="taskList"], ul.contains-task-list, ul.task-list').forEach(ul => {
    ul.className = 'checklist';
    ul.querySelectorAll(':scope > li').forEach(li => {
      const box = li.querySelector('input[type=checkbox]');
      const on = li.classList.contains('checked') || li.getAttribute('data-checked') === 'true' || !!box?.checked || box?.hasAttribute('checked');
      box?.remove(); li.setAttribute('data-checked', on ? 'true' : 'false');
    });
  });
  return d.body.innerHTML;
}
async function importEntries(entries,batch,secure = false) {
  const initial = cipher, vault = vaultC;
  const checkSession = () => { if (!initial || cipher !== initial) throw Error('Library locked. Reopen it before importing again.'); };
  const previous = new Set(), fingerprints = new Set();
  // Notes already here are skipped. Ones in the Trash don't count: importing again brings them back as new notes.
  for (const n of alive()) if (n.importPath) { previous.add(n.importPath); fingerprints.add(n.importKey); }
  const digest = async value => b64(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value)))));
  const td = new TextDecoder(), now = Date.now(), r = { notes: 0, files: 0, notebooks: 0, locked: 0, encrypted: false, root: null, rootTitles: [] }, made = [];
  // Attachments wait here with only their details, then each is read, encrypted and saved in turn.
  const waiting = [];
  const filled = async ({ from, ...rec }) => {
    if (!from) return rec;
    const u8 = await from.read(); checkSession();
    if (u8.length !== rec.size) throw Error(`“${rec.name}” changed while it was being imported. Try again.`);
    return { ...rec, data: b64(u8) };
  };
  const settle = async () => {
    while (waiting.length) { save(await filled(waiting.shift())); await ease(); checkSession(); }
    await ease(); checkSession();
  };
  const norm = p => p.replace(/\\/g, '/').replace(/^\.?\//, '');
  const canonical = path => norm(path).normalize('NFC').toLowerCase();
  const byPath = new Map(), byName = new Map();
  for (const e of entries) {
    const key = canonical(e.path);
    for (const [index, k] of [[byPath, key], [byName, key.split('/').pop()]]) {
      if (!index.has(k)) index.set(k, []);
      index.get(k).push(e);
    }
  }
  r.remote = r.missing = r.large = r.left = r.duplicates = r.revisions = r.cancelled = r.secured = 0;
  r.pictures = 0; r.lost = []; r.pictureURLs = new Set(); r.pictureNotes = [];
  const nbCache = new Map();
  // Each app's notes go into their own notebook, such as “Imported from Day One”.
  const roots = new Map();
  const rootNb = (src = '') => {
    if (!roots.has(src)) { const title = src ? `Imported from ${src}` : 'Imported Notes', nb = { id: C.uid(), type: 'notebook', title, parentId: null, createdAt: now }; save(nb); roots.set(src, nb.id); r.rootTitles.push(title); r.root ||= nb.id; }
    return roots.get(src);
  };
  const nbUnder = (parent, title, key) => { if (!nbCache.has(key)) { const nb = { id: C.uid(), type: 'notebook', title: String(title).slice(0, 120) || 'Untitled', parentId: parent, createdAt: now }; save(nb); nbCache.set(key, nb.id); r.notebooks++; } return nbCache.get(key); };
  const nbForDirs = (dirs, src = '') => { let parent = rootNb(src), key = src; for (const d of dirs) { key += '/' + d; parent = nbUnder(parent, d, key); } return parent; };
  const SKIPDIR = /^(attachments?|_attachments|assets|media|images|files|resources)$/i;
  const fileOf = e => {
    if (!e || e.protected || e.left || tooBig(e)) return null;
    if (!e.rec) { e.rec = pendingFile(e.path.split('/').pop(), mimeOf(e.path), e); waiting.push(e.rec); r.files++; } e.used = true;
    return e.rec;
  };
  const fileNamed = (name, near = '') => { const n = String(name).toLowerCase(); const l = entries.filter(x => norm(x.path).split('/').pop().toLowerCase() === n); return fileOf(l.find(x => norm(x.path).startsWith(near)) || l[0]); };
  const fileFromPath = (base, src, owner) => {
    if (!src || /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(src)) return null;
    let path = src.split(/[?#]/)[0];
    try { path = decodeURIComponent(path); } catch { /* literal percent in a filename */ }
    if (!path) return null;
    const parts = (/^[\\/]/.test(path) || !base ? [] : base.split('/'));
    path = canonical(path);
    for (const x of path.split('/')) {
      if (x === '..') parts.pop(); else if (x && x !== '.') parts.push(x);
    }
    const sameSource = e => !owner || e.source === owner.source;
    const suffix = path.replace(/^(?:\.\.?\/)+/, '');
    const candidates = (byName.get(path.split('/').pop()) || []).filter(sameSource);
    const direct = (byPath.get(canonical(parts.join('/'))) || []).filter(sameSource);
    const nested = candidates.filter(e => canonical(e.path) === suffix || canonical(e.path).endsWith('/' + suffix));
    const matches = direct.length ? direct : nested.length ? nested : candidates;
    if (matches.length !== 1 || matches[0].page?.skip || (matches[0].protected && !owner?.protected)) return null;
    if (matches[0].left && owner) { r.left++; return null; }
    if (tooBig(matches[0]) && owner) { r.large++; return null; }
    if (owner) {
      const entry = matches[0];
      owner.links.push([entry.path,entry.digest]);
      if (!owner.staged.has(entry)) { const f = pendingFile(entry.path.split('/').pop(), mimeOf(entry.path), entry); owner.files.push(f); owner.staged.set(entry, f); }
      entry.used = true;
      return owner.staged.get(entry);
    }
    return fileOf(matches[0]);
  };
  // Whether a file couldn't be matched because several in the same export share its name.
  const twins = (base, src, owner) => {
    let path = String(src).split(/[?#]/)[0]; try { path = decodeURIComponent(path); } catch { /* literal percent */ }
    return (byName.get(canonical(path).split('/').pop()) || []).filter(e => e.source === owner.source).length > 1;
  };
  const addNote = (o, html, nbId, sealed = null) => {
    html = clean(nnChecklists(html));
    const n = { id: C.uid(), type: 'note', title: String(o.title || 'Untitled').slice(0, 300), html, text: htmlText(html), notebooks: [nbId || rootNb()], tags: (o.tags || []).map(t => tagByName(String(t)).id), color: colorFrom(o.color), favorite: !!o.favorite, pinned: !!o.pinned, locked: false, createdAt: o.created || now, updatedAt: o.updated || o.created || now, deletedAt: null };
    if (sealed) Object.assign(n,sealed);
    n.tags = [...new Set(n.tags)]; save(n); r.notes++; made.push(n); return n;
  };
  // A journal entry: the first heading becomes the title, otherwise the entry's date does.
  const entryNote = (o, { md, html }, nbId, imgFor, after = '') => {
    let title = String(o.title || '').trim();
    if (md != null) {
      let body = String(md).replace(/\r\n?/g, '\n').trim();
      if (!title) { const h = body.match(/^#{1,3}\s+(.+?)\s*(?:\n|$)/); if (h) { title = h[1].replace(/\\(.)/g, '$1').trim(); body = body.slice(h[0].length); } }
      html = mdToHTML(body, imgFor);
    }
    if (!title) title = longDate(dayKey(new Date(o.created || now)));
    const place = (o.place || '').trim();
    return addNote({ ...o, title }, (html || '') + after + (place ? `<p><i>${esc(place)}</i></p>` : ''), nbId);
  };
  const json = e => {
    if (e.used || !/\.json$/i.test(e.path)) return undefined;
    if (e.obj === undefined) { try { e.obj = JSON.parse(td.decode(e.u8).replace(/^\uFEFF/, '')); } catch { e.obj = null; } }
    return e.obj;
  };
  const stemOf = path => norm(path).split('/').pop().replace(/\.[^.]+$/, '');
  const dirOf = path => norm(path).split('/').slice(0, -1).join('/');
  const tagNames = l => (Array.isArray(l) ? l : []).map(t => typeof t === 'string' ? t : t?.name || t?.title || t?.label).filter(Boolean);

  // Vault-only imports never enter converters that save ordinary records.
  if (!secure) {
  // 1. Day One: one JSON file per journal, with photos named by their checksum.
  const dayOne = entries.filter(e => { const o = json(e); return o && Array.isArray(o.entries) && o.entries.some(x => x && x.creationDate && ('text' in x || 'richText' in x)); });
  for (const e of dayOne) {
    const nb = dayOne.length > 1 ? nbUnder(rootNb('Day One'), stemOf(e.path), 'do:' + e.path) : rootNb('Day One'), base = dirOf(e.path), media = new Map();
    for (const x of e.obj.entries) for (const p of [...(x.photos || []), ...(x.videos || []), ...(x.audios || []), ...(x.pdfAttachments || [])]) if (p?.identifier && p.md5) media.set(p.identifier, p);
    const imgFor = (alt, src) => {
      const m = String(src).match(/^dayone-moment:\/*(?:[a-z]+\/)?([^/?#)]+)/i);
      if (!m) { const f = fileFromPath(base, src); return f ? fileTag(f) : esc(alt || ''); }
      const p = media.get(m[1]); if (!p) return '';
      const hit = entries.find(x => norm(x.path).split('/').pop().toLowerCase().startsWith(String(p.md5).toLowerCase() + '.'));
      const f = fileOf(hit); return f ? fileTag(f) : '';
    };
    for (const x of e.obj.entries) {
      if (!x || typeof x !== 'object') continue;
      const loc = x.location || {}, place = [loc.placeName, loc.localityName].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(', ');
      entryNote({ created: dateFrom(x.creationDate), updated: dateFrom(x.modifiedDate), tags: tagNames(x.tags), favorite: x.starred, pinned: x.isPinned, place }, { md: x.text || '' }, nb, imgFor);
    }
    e.used = true;
  }
  await settle();
  // 2. Journey: one JSON file per entry, with photos listed by file name.
  for (const e of entries) {
    const o = json(e), l = Array.isArray(o) ? o : o ? [o] : [];
    if (!l.length || !l.every(x => x && typeof x === 'object' && 'date_journal' in x)) continue;
    for (const x of l) {
      const t = String(x.text ?? x.preview_text ?? ''), pics = (x.photos || []).map(n => fileNamed(n, dirOf(e.path))).filter(Boolean).map(fileTag).join('');
      entryNote({ title: x.title, created: dateFrom(x.date_journal), updated: dateFrom(x.date_modified), tags: tagNames(x.tags), favorite: x.favourite || x.favorite, place: x.address }, looksHTML(t) ? { html: t } : { md: t }, rootNb('Journey'), (a, src) => { const f = fileNamed(src, dirOf(e.path)); return f ? fileTag(f) : esc(a || ''); }, pics);
    }
    e.used = true;
  }
  await settle();
  // 3. Google Keep from Google Takeout: a JSON file per note, next to an HTML copy of the same note.
  const KEEP_COLORS = { RED: 'red', ORANGE: 'orange', YELLOW: 'yellow', GREEN: 'green', TEAL: 'green', BLUE: 'blue', CERULEAN: 'blue', PURPLE: 'purple', PINK: 'purple', GRAY: 'gray', BROWN: 'gray' };
  for (const e of entries) {
    const x = json(e);
    if (!x || Array.isArray(x) || typeof x !== 'object' || !('userEditedTimestampUsec' in x || 'createdTimestampUsec' in x) || !('textContent' in x || 'listContent' in x || 'title' in x)) continue;
    e.used = true;
    const twin = norm(e.path).replace(/\.json$/i, '.html').toLowerCase();
    for (const y of entries) if (norm(y.path).toLowerCase() === twin) y.used = true;
    if (x.isTrashed) continue;
    let html = textToHTML(x.textContent);
    if (Array.isArray(x.listContent) && x.listContent.length) html += `<ul class="checklist">${x.listContent.map(i => `<li data-checked="${!!i.isChecked}">${esc(i.text || '') || '<br>'}</li>`).join('')}</ul>`;
    html += (x.attachments || []).map(a => fileNamed(String(a.filePath || '').split('/').pop(), dirOf(e.path))).filter(Boolean).map(fileTag).join('');
    const first = String(x.textContent || x.listContent?.[0]?.text || '').trim().split('\n')[0].slice(0, 80);
    addNote({ title: x.title || first || 'Untitled', tags: tagNames(x.labels), color: KEEP_COLORS[x.color], pinned: x.isPinned, created: x.createdTimestampUsec ? Math.round(x.createdTimestampUsec / 1000) : null, updated: x.userEditedTimestampUsec ? Math.round(x.userEditedTimestampUsec / 1000) : null }, html, rootNb('Google Keep'));
  }
  await settle();
  // 4. Simplenote: notes.json with active and trashed notes. The first line is the title.
  for (const e of entries) {
    const o = json(e); if (!o || !Array.isArray(o.activeNotes)) continue;
    for (const x of o.activeNotes) {
      const c = String(x.content || '').replace(/\r\n?/g, '\n'), nl = c.indexOf('\n'), title = (nl < 0 ? c : c.slice(0, nl)).replace(/^#+\s*/, '').trim(), rest = nl < 0 ? '' : c.slice(nl + 1);
      addNote({ title: title.slice(0, 120) || 'Untitled', tags: x.tags, pinned: x.pinned || (x.systemTags || []).includes('pinned'), created: dateFrom(x.creationDate), updated: dateFrom(x.lastModified) }, mdToHTML(rest), rootNb('Simplenote'));
    }
    e.used = true;
  }
  // 5. Standard Notes: a decrypted backup. Encrypted backups can't be read.
  for (const e of entries) {
    const o = json(e); if (!o || !Array.isArray(o.items) || !o.items.some(x => x?.content_type)) continue;
    e.used = true;
    const its = o.items.filter(x => x && typeof x === 'object');
    if (its.some(x => typeof x.content === 'string')) r.encrypted = true;
    const tagsOf = new Map();
    for (const t of its.filter(x => x.content_type === 'Tag' && x.content && typeof x.content === 'object')) for (const ref of t.content.references || []) { if (!tagsOf.has(ref.uuid)) tagsOf.set(ref.uuid, []); tagsOf.get(ref.uuid).push(t.content.title); }
    for (const x of its.filter(x => x.content_type === 'Note' && x.content && typeof x.content === 'object' && !x.content.trashed && !x.deleted)) {
      const t = String(x.content.text || '');
      addNote({ title: x.content.title || 'Untitled', tags: tagsOf.get(x.uuid) || [], pinned: x.content.pinned, favorite: x.content.starred, created: dateFrom(x.created_at), updated: dateFrom(x.updated_at) }, looksHTML(t) ? t : mdToHTML(t), rootNb('Standard Notes'));
    }
  }
  // 6. Diarium and other journal apps that export a JSON list of dated entries.
  const pick = (x, ks) => { for (const k of ks) if (x[k] != null && x[k] !== '') return x[k]; };
  const DATE_KEYS = ['date', 'datetime', 'created', 'created_at', 'createdAt', 'creationDate', 'timestamp', 'time'], TEXT_KEYS = ['html', 'text', 'content', 'body', 'entry', 'note', 'markdown'];
  for (const e of entries) {
    const o = json(e), l = Array.isArray(o) ? o : Array.isArray(o?.entries) ? o.entries : null;
    if (!l?.length || !l.every(x => x && typeof x === 'object' && !x.type && pick(x, DATE_KEYS) != null && typeof pick(x, TEXT_KEYS) === 'string')) continue;
    const src = /diarium/i.test(e.path) || l.some(x => 'heading' in x || 'rating' in x) ? 'Diarium' : '';
    for (const x of l) {
      const t = pick(x, TEXT_KEYS), place = typeof x.location === 'string' ? x.location : x.location?.name || x.location?.address || '';
      entryNote({ title: x.heading || x.title, created: dateFrom(pick(x, DATE_KEYS)), updated: dateFrom(x.modified || x.updated || x.updated_at), tags: tagNames(x.tags), favorite: x.favorite || x.starred, place }, looksHTML(t) ? { html: t } : { md: t }, rootNb(src));
    }
    e.used = true;
  }
  // 7. Daylio: a CSV of moods, activities and notes.
  for (const e of entries) {
    if (e.used || !/\.csv$/i.test(e.path)) continue;
    const rows = parseCSV(td.decode(e.u8)), head = (rows[0] || []).map(h => h.trim().toLowerCase()), col = k => head.indexOf(k);
    if (col('mood') < 0 || (col('full_date') < 0 && col('date') < 0)) continue;
    e.used = true;
    for (const row of rows.slice(1)) {
      const v = k => (col(k) < 0 ? '' : row[col(k)] || '').trim();
      const dm = (v('full_date') || v('date')).match(/(\d{4})-(\d\d?)-(\d\d?)/); if (!dm) continue;
      const tm = v('time').match(/(\d{1,2}):(\d\d)\s*([ap])?/i); let hh = tm ? +tm[1] % (tm[3] ? 12 : 24) : 12; if (tm?.[3] && /p/i.test(tm[3])) hh += 12;
      const when = new Date(+dm[1], +dm[2] - 1, +dm[3], hh, tm ? +tm[2] : 0).getTime();
      const acts = v('activities').split('|').map(a => a.trim()).filter(Boolean), note = v('note').replace(/<br\s*\/?>/gi, '\n');
      const html = `<p><b>Mood:</b> ${esc(v('mood'))}</p>` + (acts.length ? `<p><b>Activities:</b> ${esc(acts.join(', '))}</p>` : '') + textToHTML(note);
      entryNote({ title: v('note_title'), created: when, updated: when }, { html }, rootNb('Daylio'));
    }
  }
  // 8. Evernote: one .enex file per notebook, with pictures and files inside.
  const enex = entries.filter(e => !e.used && /\.enex$/i.test(e.path));
  for (const e of enex) {
    const doc = new DOMParser().parseFromString(td.decode(e.u8), 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) continue;
    e.used = true;
    const nb = enex.length > 1 ? nbUnder(rootNb('Evernote'), stemOf(e.path), 'en:' + e.path) : rootNb('Evernote');
    const kid = (el, tag) => [...el.children].find(c => c.tagName === tag), kids = (el, tag) => [...el.children].filter(c => c.tagName === tag);
    for (const nt of doc.getElementsByTagName('note')) {
      const res = kids(nt, 'resource').map(rs => { const ra = kid(rs, 'resource-attributes'); return { mime: (kid(rs, 'mime')?.textContent || '').trim() || 'application/octet-stream', name: (ra && kid(ra, 'file-name')?.textContent || '').trim(), data: kid(rs, 'data')?.textContent || '' }; });
      const fileFor = x => {
        if (x.rec !== undefined) return x.rec; x.rec = null;
        try { const bin = atob(x.data.replace(/\s+/g, '')); if (bin.length > MAX_FILE) return null; const u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); x.rec = addFileRecord(x.name || 'file', x.mime, u8); r.files++; } catch { /* skip damaged data */ }
        return x.rec;
      };
      const d = new DOMParser().parseFromString((kid(nt, 'content')?.textContent || '').replace(/<(en-todo|en-media)\b([^>]*?)\/>/g, '<$1$2></$1>'), 'text/html');
      d.querySelectorAll('ul').forEach(ul => { if (/--en-todo:\s*true/.test(ul.getAttribute('style') || '')) { ul.className = 'checklist'; ul.querySelectorAll(':scope > li').forEach(li => li.setAttribute('data-checked', /--en-checked:\s*true/.test(li.getAttribute('style') || '') ? 'true' : 'false')); } });
      d.querySelectorAll('en-todo').forEach(t => {
        const on = t.getAttribute('checked') === 'true', blk = t.closest('div,p'); t.replaceWith(...t.childNodes);
        if (!blk || blk.querySelector('en-todo')) return;
        const ul = d.createElement('ul'), li = d.createElement('li'); ul.className = 'checklist'; li.setAttribute('data-checked', on ? 'true' : 'false'); li.innerHTML = blk.innerHTML || '<br>'; ul.append(li); blk.replaceWith(ul);
      });
      d.querySelectorAll('ul.checklist + ul.checklist').forEach(ul => { ul.previousElementSibling.append(...ul.children); ul.remove(); });
      // Evernote links pictures by checksum; they come in the same order as the files, so match them by order and type.
      d.querySelectorAll('en-media').forEach(m => {
        const x = res.find(y => !y.taken && y.mime === m.getAttribute('type')) || res.find(y => !y.taken); if (!x) return m.remove();
        x.taken = true; const f = fileFor(x);
        if (f) { const w = d.createElement('span'); w.innerHTML = fileTag(f); m.replaceWith(...w.childNodes); } else m.remove();
      });
      let html = (d.querySelector('en-note') || d.body).innerHTML;
      html += res.filter(y => !y.taken).map(fileFor).filter(Boolean).map(fileTag).join('');
      const ts = (kid(nt, 'title')?.textContent || '').trim();
      addNote({ title: ts || 'Untitled', tags: kids(nt, 'tag').map(t => t.textContent.trim()).filter(Boolean), created: dateFrom(kid(nt, 'created')?.textContent), updated: dateFrom(kid(nt, 'updated')?.textContent) }, html, nb);
      await settle();
    }
  }
  await settle();
  // 9. Backups: JSON from Notesnook, plain or inside an .nnbackupz zip.
  const nn = [];
  for (const e of entries) {
    if (e.used || (!/\.(json|nnbackup)$/i.test(e.path) && !(e.zip && /\.nnbackupz$/i.test(e.zip)))) continue;
    let o; try { o = JSON.parse(td.decode(e.u8)); } catch { continue; }
    if (o && typeof o === 'object' && (o.cipher || o.iv && o.salt || o.encrypted === true)) { r.encrypted = true; continue; }
    const list = Array.isArray(o) ? o : o?.data && typeof o.data === 'object' ? (Array.isArray(o.data) ? o.data : (o.data.cipher ? (r.encrypted = true, []) : Object.values(o.data))) : [];
    for (const x of list) { if (x && typeof x === 'object' && (x.cipher && x.iv)) r.encrypted = true; else if (x?.type) nn.push(x); }
    e.used = true;
  }
  if (nn.length) {
    const by = new Map(nn.filter(x => x.id).map(x => [x.id, x])), rel = nn.filter(x => x.type === 'relation');
    const nbMap = new Map();
    const nbs = nn.filter(x => x.type === 'notebook');
    const parentOf = id => rel.find(x => x.fromType === 'notebook' && x.toType === 'notebook' && x.toId === id)?.fromId;
    const mkNb = (x, depth = 0) => {
      if (nbMap.has(x.id)) return nbMap.get(x.id);
      const pid = depth < 20 && parentOf(x.id), p = pid && by.get(pid);
      const parent = p ? mkNb(p, depth + 1) : rootNb('Notesnook');
      const id = nbUnder(parent, x.title, 'nn:' + x.id); nbMap.set(x.id, id);
      for (const t of x.topics || []) if (t?.id) nbMap.set(t.id, nbUnder(id, t.title, 'nn:' + t.id));
      return id;
    };
    nbs.forEach(x => mkNb(x));
    const tagTitle = id => by.get(id)?.title;
    for (const x of nn.filter(x => x.type === 'note')) {
      const c = (x.contentId && by.get(x.contentId)) || nn.find(y => y.noteId === x.id && (y.type === 'tiptap' || y.type === 'content'));
      if (x.locked || x.encrypted || c?.locked || c?.encrypted || (x.contentId && !c) || (c && typeof c.data !== 'string')) { r.locked++; continue; }
      const mine = rel.filter(y => y.toType === 'note' && y.toId === x.id);
      const nbIds = mine.filter(y => y.fromType === 'notebook').map(y => nbMap.get(y.fromId)).filter(Boolean);
      for (const old of x.notebooks || []) { for (const t of old.topics || []) if (nbMap.get(t)) nbIds.push(nbMap.get(t)); if (!old.topics?.length && nbMap.get(old.id)) nbIds.push(nbMap.get(old.id)); }
      const tags = [...mine.filter(y => y.fromType === 'tag').map(y => tagTitle(y.fromId)), ...(Array.isArray(x.tags) ? x.tags : [])].filter(Boolean);
      const colorRel = mine.find(y => y.fromType === 'color'), col = colorRel ? by.get(colorRel.fromId)?.title : x.color;
      let html = c?.data || '';
      if (c?.type && !/tiptap|content/.test(c.type) && !/<\w/.test(html)) html = mdToHTML(html);
      const n = addNote({ title: x.title, tags, color: col, favorite: x.favorite, pinned: x.pinned, created: x.dateCreated, updated: x.dateEdited || x.dateModified }, html, rootNb('Notesnook'));
      if (n && nbIds.length) { n.notebooks = [...new Set(nbIds)]; save(n); }
    }
  }
  }
  const truthy = v => /^(true|yes|1)$/i.test(String(v));
  // The one folder everything in a zip sits in, if there is one. Worked out once per zip: big exports have thousands of notes.
  const soles = new Map();
  const soleFolder = zip => {
    if (!soles.has(zip)) {
      const tops = new Set(entries.filter(x => x.zip === zip).map(x => { const p = norm(x.path); return p.includes('/') ? p.split('/')[0] : ''; }));
      soles.set(zip, tops.size === 1 ? [...tops][0] : '');
    }
    return soles.get(zip);
  };
  // Only Obsidian writes #tags in the text of a note, so they're read just from exports that look like a vault.
  const vaults = new Map();
  const obsidian = e => {
    if (!vaults.has(e.source)) vaults.set(e.source, entries.some(x => x.source === e.source && (/(^|\/)\.obsidian\//.test(norm(x.path)) || /\.(md|markdown)$/i.test(x.path) && x.u8 && /\[\[[^\]\n]+\]\]/.test(td.decode(x.u8)))));
    return vaults.get(e.source);
  };
  const madeFrom = []; // [path without its extension, note id], for links that name a file or folder
  // 10. Markdown, HTML and text files, including Bear's TextBundles. Folders become notebooks under the import notebook.
  for (const e of [...entries].sort((a,b) => Number(b.protected)-Number(a.protected))) {
    if (e.page?.skip) { r.cancelled++; continue; }
    if (e.used || !/\.(md|markdown|txt|html?)$/i.test(e.path) || /(^|\/)\.(obsidian|trash)\//.test(norm(e.path))) continue;
    const path = norm(e.path), parts = path.split('/'), file = parts.pop(), base = parts.join('/');
    if (/^assets\/\d+\//.test(path) && entries.some(x => /^Notes\/.*\.md$/.test(x.path))) continue;
    let stemOver = null;
    if (parts.length && /\.(textbundle|textpack|bearnote)$/i.test(parts[parts.length - 1])) { if (!/^text\.(md|markdown|txt)$/i.test(file)) continue; stemOver = parts[parts.length - 1].replace(/\.[^.]+$/, ''); }
    if (parts[0] === 'Notes' && e.zip && entries.some(x => /^assets\//.test(x.path))) parts.shift();
    let dirs = parts.filter(d => !SKIPDIR.test(d) && !/\.(textbundle|textpack|bearnote)$/i.test(d));
    if (e.zip && dirs.length && soleFolder(e.zip) === parts[0]) dirs = dirs.slice(1);
    e.files = []; e.links = []; e.staged = new Map(); e.lost = []; e.online = new Set(); e.kept = 0;
    const stem = stemOver || file.replace(/\.[^.]+$/, ''), src = e.page?.html ?? td.decode(e.u8);
    const media = (label, raw, image) => {
      const src = String(raw || '').trim();
      const pdf = /\.pdf(?:[?#]|$)/i.test(src);
      if (!image && !pdf && !/^data:application\/octet-stream;base64,/i.test(src) && !/^(?:\.\.\/)*assets\//i.test(src) && !/^data:application\/pdf;base64,/i.test(src) && !/\.(png|jpe?g|gif|webp|avif|bmp|zip|csv|docx?|xlsx?|pptx?|tiff?|heic|m4a|mp3|wav|aac|ogg|opus|flac|aiff?|caf|amr|mp4|m4v|mov|webm|mkv|avi)(?:[?#]|$)/i.test(src)) return null;
      if (/^https?:\/\//i.test(src)) {
        if (image && /^https:/i.test(src) && !e.protected) { r.pictureURLs.add(src); e.online.add(src); }
        else if (image || pdf) e.kept++;
        return `<a href="${esc(src)}">${esc(label || (pdf ? 'Open PDF' : 'Open image'))}</a>`;
      }
      const before = r.large, leftBefore = r.left;
      let f;
      const data = src.match(/^data:(image\/(?:png|jpeg|gif|webp|avif|bmp)|application\/(?:pdf|octet-stream));base64,([a-z0-9+/=]+)$/i);
      if (data) {
        if (data[2].length > Math.ceil(MAX_FILE / 3) * 4) r.large++;
        else {
          try {
            const bytes = fromB64(data[2]);
            if (bytes.length > MAX_FILE) r.large++;
            else if (bytes.length) {
              const mime = data[1].toLowerCase();
              const ext = mime.split('/')[1], suffix = String(label || '').split('.').pop().toLowerCase();
              const name = mime === 'application/octet-stream' || (label?.includes('.') && (suffix === ext || suffix === 'jpg' && ext === 'jpeg'))
                ? label || 'Attachment' : (label || 'Attachment') + '.' + ext;
              f = addFileRecord(name, mime === 'application/octet-stream' ? mimeOf(name) : mime, bytes, e);
            }
          } catch { /* Report unreadable embedded data below. */ }
        }
      } else f = fileFromPath(base, src, e);
      if (f) return fileTag(f);
      const why = r.left > leftBefore ? ' (left out of import)' : r.large > before ? ` (over ${megabytes(MAX_FILE)})` : ' (file missing)';
      if (why === ' (file missing)') e.lost.push([/^data:/i.test(src) ? label || 'Attachment' : src || label || 'Attachment', data ? "its contents can't be read" : twins(base, src, e) ? 'more than one file has this name' : 'not in the export']);
      return esc((label || 'Attachment') + why);
    };
    const imgFor = (label, src) => media(label, src, true);
    const attachment = (label, src) => media(label, src, false);
    let o = { title: stem }, html;
    if (/\.(md|markdown)$/i.test(file)) {
      const { meta, body: md } = frontMatter(src);
      const tags = Array.isArray(meta.tags) ? meta.tags : String(meta.tags || '').split(',').map(t => t.trim()).filter(Boolean);
      o = { title: meta.title || stem, tags, color: meta.color, favorite: truthy(meta.favorite), pinned: truthy(meta.pinned), created: dateFrom(meta.created_at || meta.created || meta.date), updated: dateFrom(meta.updated_at || meta.updated || meta.modified) };
      let mdb = md; const h1 = mdb.match(/^\s*#\s+(.+)\s*\n/);
      if (h1 && (!meta.title || h1[1].trim() === String(meta.title).trim())) { if (!meta.title) o.title = h1[1].trim(); mdb = mdb.slice(h1[0].length); }
      const found = obsidian(e) ? new Set() : null;
      html = mdToHTML(mdb, imgFor, attachment, found);
      if (found) { const have = new Set(tags.map(x => String(x).replace(/^#/, '').toLowerCase())); o.tags = [...tags.map(x => String(x).replace(/^#/, '')), ...[...found].filter(x => !have.has(x.toLowerCase()))]; }
    } else if (/\.html?$/i.test(file)) {
      const d = new DOMParser().parseFromString(src, 'text/html');
      d.querySelectorAll('[data-file],[data-note]').forEach(x => { x.removeAttribute('data-file'); x.removeAttribute('data-note'); });
      d.querySelectorAll('script,style,noscript,template').forEach(x => x.remove());
      const h1 = d.body.querySelector('h1'), t = d.querySelector('title')?.textContent?.trim();
      o.title = e.page?.title || t || h1?.textContent.trim() || stem;
      if (!e.page && h1 && h1.textContent.trim() === o.title && d.body.firstElementChild === h1) h1.remove();
      d.querySelectorAll('img, a[href]').forEach(el => {
        const image = el.tagName === 'IMG';
        const tag = media(image ? el.alt : el.textContent, el.getAttribute(image ? 'src' : 'href'), image);
        if (tag == null || (!image && el.querySelector('img'))) return;
        const span = d.createElement('span'); span.innerHTML = tag; el.replaceWith(...span.childNodes);
      });
      d.querySelectorAll('meta[name]').forEach(m => { const k = m.getAttribute('name').toLowerCase(), v = m.getAttribute('content'); if (k === 'tags') o.tags = String(v).split(',').map(x => x.trim()).filter(Boolean); if (/created/.test(k)) o.created = dateFrom(v); if (/updated|edited/.test(k)) o.updated = dateFrom(v); });
      html = d.body.innerHTML;
    } else html = src.replace(/\r\n?/g, '\n').split(/\n{2,}/).map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
    e.used = true;
    const importPath = await digest([path.normalize('NFC'),!!e.protected]);
    const importKey = await digest([importPath,e.digest,e.links]);
    checkSession();
    if (fingerprints.has(importKey)) { e.files = []; e.staged.clear(); r.duplicates++; continue; }
    if (previous.has(importPath)) r.revisions++;
    const id = C.uid(), fields = {id,importPath,importKey};
    html = clean(nnChecklists(html));
    const refs = new Set(fileRefsIn(html)), files = e.files.filter(f => refs.has(f.id));
    if (e.protected) {
      if (!vault || vault !== vaultC) throw Error('Vault locked. Reopen it and retry the import.');
      const whole = []; for (const f of files) whole.push(await filled(f));
      const lockbox = await sealVaultBody(vault,id,{html,text:htmlText(html),files:whole});
      checkSession();
      if (vault !== vaultC) throw Error('Vault locked. Reopen it and retry the import.');
      Object.assign(fields,{locked:true,lockbox});
      html = ''; r.secured++;
    } else { waiting.push(...files); await settle(); }
    r.files += files.length;
    fingerprints.add(importKey);
    const added = addNote(o, html, dirs.length ? nbForDirs(dirs, stemOver ? 'Bear' : '') : rootNb(stemOver ? 'Bear' : ''),fields);
    if (e.online.size) r.pictureNotes.push(added.id);
    r.pictures += e.online.size; r.remote += e.online.size + e.kept; r.missing += e.lost.length;
    for (const x of e.lost) r.lost.push([e.protected ? 'A note in the vault' : added.title, ...x]);
    madeFrom.push([canonical(e.path).replace(/\.[^.\/]+$/, ''), added.id]);
    e.files = []; e.staged.clear();
  }
  // Links between notes, written [[Title]] in Markdown, become note links once every note is in. A link to a note
  // that wasn't imported stays as its text.
  const titled = new Map();
  if (!r.cancelled && !r.locked && !r.encrypted) for (const n of made) { n.importBatch = batch; n.importCount = made.length; save(n); }
  for (const n of made) { const k = n.title.trim().toLowerCase(); if (!titled.has(k)) titled.set(k, n.id); }
  const plain = h => new DOMParser().parseFromString(h, 'text/html').body.textContent;
  // A link can name a file, part of its path, or a note's title. The file's own name wins, as it does in Obsidian.
  const byFile = new Map();
  for (const [path, id] of madeFrom) { const bits = path.split('/'); for (let k = bits.length - 1; k >= 0; k--) { const key = bits.slice(k).join('/'); if (!byFile.has(key)) byFile.set(key, id); } }
  const noteFor = to => {
    const name = canonical(to.split('#')[0].trim()).replace(/^(\.\.?\/)+/, '').replace(/\.md$/, '');
    return byFile.get(name) || titled.get(name) || (name.includes('/') ? titled.get(name.split('/').pop()) : null);
  };
  for (const n of made) {
    if (!n.html.includes('\uE000')) continue;
    n.html = n.html.replace(/\uE000([^\uE001]*)\uE001([^\uE002]*)\uE002/g, (m, to, label) => {
      const id = noteFor(plain(to));
      return id ? `<a class="wikilink" data-note="${esc(id)}">${label}</a>` : label;
    });
    n.text = htmlText(n.html); save(n);
  }
  return r;
}

// ---------- command palette ----------
// ⌘K or ⌘P opens it; ⌘O opens it on notes only. Fuzzy search over commands, notes, notebooks and tags. Some commands open a second list.
let pal = null;
// Device-local keyboard preferences contain command IDs only. Never store note contents.
const keyStore = 'alcove.keyboard.v1';
const keyDefaults = {
  new:['⌘N','⌥N'], newtab:['⌘T','⌥T'], newnb:['⇧⌘N'], today:['⌘1','⌘D','⌥D'],
  week:['⌘2'], month:['⌘3'], quarter:['⌘4'],
  lock:['⌘L','⌥L'], cal:['⌥⌘C','⌥C'], closetab:['⌥W'], search:['⌘F','⌥F'],
  settings:['⌘,'], switcher:['⌘O','⌥O'], palette:['⌘K','⌘P','⌥P'],
  nexttab:['⇧⌘]'], prevtab:['⇧⌘['], 'focus-mode':['⇧⌘F']
};
if (PHONE) delete keyDefaults['focus-mode'];
const reservedKeys = new Set('⌘Q ⌘W ⌘H ⌘M ⌘A ⌘Z ⇧⌘Z ⌘X ⌘C ⌘V ⌘B ⌘I ⌘U ⌥⇧⌘V ⌥⌘H ⌃⌘F ⇧⌘Q'.split(' '));
const customKeys = Object.create(null);
try {
  for (const [id, values] of Object.entries(JSON.parse(localStorage.getItem(keyStore) || '{}'))) {
    if (/^[a-z0-9-]+$/.test(id) && Array.isArray(values))
      customKeys[id] = values.filter(k => typeof k === 'string' && /^[⌃⌥⇧⌘]+[A-Z0-9,./;=\[\]'-]$/.test(k) && !reservedKeys.has(k));
  }
} catch { /* defaults */ }
// Preserve a device's existing custom use of a newly introduced number shortcut.
try {
  if (!localStorage.getItem('alcove.planningKeys.v1')) {
    const taken = new Set(Object.values(customKeys).flat());
    for (const id of ['today','week','month','quarter']) {
      if (!Object.hasOwn(customKeys,id) && taken.has(keyDefaults[id][0])) customKeys[id] = keyDefaults[id].slice(1);
    }
    localStorage.setItem(keyStore, JSON.stringify(customKeys));
    localStorage.setItem('alcove.planningKeys.v1','1');
  }
} catch { /* keep this session's bindings */ }
const bindings = id => customKeys[id] ?? keyDefaults[id] ?? [];
const keyLabel = k => isMac ? k : k.replace('⌘','Ctrl+').replace('⌥','Alt+').replace('⇧','Shift+');
const keyOwners = new Map();
let recording = null;
function syncMenuKeys() {
  const bridge = window.webkit?.messageHandlers?.folioKeys;
  if (!bridge) return;
  const keys = {};
  if (!recording) for (const [key, ids] of keyOwners) {
    if (ids.length === 1 && key.includes('⌘')) keys[ids[0]] ??= key;
  }
  bridge.postMessage(keys).catch(() => {});
}
function refreshKeys() {
  keyOwners.clear();
  for (const id of new Set([...Object.keys(keyDefaults), ...Object.keys(customKeys)])) {
    for (const key of bindings(id)) {
      if (!keyOwners.has(key)) keyOwners.set(key, []);
      keyOwners.get(key).push(id);
    }
  }
  syncMenuKeys();
  const focusKeys = bindings('focus-mode').filter(k => keyOwners.get(k)?.length === 1);
  const focusButton = $('#layoutToggle');
  if (focusButton) focusButton.setAttribute('aria-keyshortcuts', focusKeys.map(k =>
    k.replace('⌃','Control+').replace('⌥','Alt+').replace('⇧','Shift+').replace('⌘','Meta+')).join(' '));
}
refreshKeys();
function keyCombo(e) {
  if (e.getModifierState?.('AltGraph')) return '';
  const base = /^(Key[A-Z]|Digit[0-9])$/.test(e.code) ? e.code.slice(-1) :
    ({Comma:',',Period:'.',Slash:'/',Semicolon:';',Quote:"'",Minus:'-',Equal:'=',BracketLeft:'[',BracketRight:']'})[e.code];
  if (!base || !(e.metaKey || e.ctrlKey || e.altKey)) return '';
  return (isMac && e.ctrlKey ? '⌃' : '') + (e.altKey ? '⌥' : '') + (e.shiftKey ? '⇧' : '') +
    (e.metaKey || (!isMac && e.ctrlKey) ? '⌘' : '') + base;
}
const hotkeyPane = `<div class="hkHead">
  <div class="hkSearch">${ic('search','currentColor',16)}<input type="text" id="hkQuery" placeholder="Filter…" aria-label="Filter commands" autocomplete="off">
  <button type="button" data-hk="capture" title="Filter by shortcut" aria-label="Filter by shortcut">
    <svg width="20" height="16" viewBox="0 0 22 16" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="1" y="1" width="20" height="14" rx="3"/><path d="M4 5h14M4 8h14" stroke-dasharray="1.6 1.5"/><path d="M7 11h8"/></svg>
  </button><button type="button" data-hk="clear" aria-label="Clear filter" hidden>×</button></div>
  <div class="hkFilters"></div><div class="hkHint" role="status"></div></div><div class="hkRows"></div>`;
function stopRecording() {
  if (!recording) return;
  const old = recording; recording = null; syncMenuKeys(); old.cancel();
}
function initKeyEditor(form) {
  const pane = form.querySelector('section[data-pane="keyboard"]');
  const find = sel => pane.querySelector(sel), query = find('#hkQuery'), rows = find('.hkRows');
  const hint = find('.hkHint'), capture = find('[data-hk=capture]'), icon = capture.innerHTML;
  let filter = 'All', exact = '', target = null;
  const commands = commandList(true).map(c => ({id:c.id, label:c.group + ' · ' + c.name}))
    .sort((a,b) => a.label.localeCompare(b.label));
  const clash = key => keyOwners.get(key)?.length > 1;
  function draw() {
    const conflicts = commands.filter(c => bindings(c.id).some(clash));
    if (!conflicts.length && filter === 'Conflicts') filter = 'All';
    const labels = [...(conflicts.length ? ['Conflicts'] : []),'All','Assigned','Assigned by me','Unassigned'];
    find('.hkFilters').innerHTML = labels.map(label => `<button type="button" data-filter="${label}" aria-pressed="${label===filter}">${label}${label==='Conflicts'?' '+conflicts.length:''}</button>`).join('');
    capture.innerHTML = target === 'filter' ? 'Press hotkey…' : exact ? esc(keyLabel(exact)) : icon;
    find('[data-hk=clear]').hidden = !(query.value || exact);
    const text = query.value.trim().toLowerCase();
    rows.innerHTML = commands.map(({id,label}) => {
      const keys = bindings(id), changed = Object.hasOwn(customKeys,id);
      if (exact && !keys.includes(exact) || !label.toLowerCase().includes(text) ||
          filter==='Conflicts' && !keys.some(clash) || filter==='Assigned' && !keys.length ||
          filter==='Unassigned' && keys.length || filter==='Assigned by me' && !changed) return '';
      const chips = keys.map(k => `<button type="button" data-remove="${esc(k)}" class="hkChip${clash(k)?' conflict':''}" aria-label="Remove ${esc(keyLabel(k))} from ${esc(label)}">${esc(keyLabel(k))} <span>×</span></button>`).join('');
      return `<div class="hkRow" data-command="${id}"><span>${esc(label)}</span><div class="hkKeys">${chips}
        ${target===id ? '<button type="button" data-hk="cancel" class="hkChip recording">Press hotkey…</button>' : !keys.length ? '<span class="hkChip">Blank</span>' : ''}</div>
        ${changed ? '<button type="button" data-hk="reset" title="Restore defaults" aria-label="Reset '+esc(label)+'">↶</button>' : ''}
        <button type="button" data-hk="add" aria-label="Add shortcut for ${esc(label)}">${ic('plus','currentColor',14)}</button></div>`;
    }).join('') || '<p class="pintro">No matching commands</p>';
    hint.textContent = target ? 'Press a combination or Esc to cancel.' : conflicts.length ? 'Remove a duplicate to activate a conflicting shortcut.' : '';
  }
  function change(id, keys) {
    const updated = {...customKeys};
    if (JSON.stringify(keys) === JSON.stringify(keyDefaults[id] || [])) delete updated[id];
    else updated[id] = keys;
    try { localStorage.setItem(keyStore, JSON.stringify(updated)); }
    catch { hint.textContent = 'Could not save keyboard shortcuts on this device.'; return; }
    delete customKeys[id]; Object.assign(customKeys,updated);
    refreshKeys(); draw();
  }
  function record(id) {
    stopRecording(); target = id;
    recording = {pane, cancel:() => { target=null; draw(); }, accept:key => {
      if (!key || reservedKeys.has(key) || key.startsWith('⌃⌥') || (!key.includes('⌘') && !key.includes('⌃') && !Object.values(keyDefaults).flat().includes(key))) {
        hint.textContent = 'Use an available Command or Control combination with a letter, number or punctuation.'; return;
      }
      stopRecording();
      if (id === 'filter') { exact=key; query.value=''; filter='All'; draw(); }
      else if (!bindings(id).includes(key)) change(id,[...bindings(id),key]);
    }};
    syncMenuKeys(); draw();
  }
  query.oninput = () => { exact=''; draw(); find('.hkHead').scrollIntoView({block:'nearest'}); };
  query.onfocus = stopRecording;
  pane.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    const id = b.closest('[data-command]')?.dataset.command, action = b.dataset.hk;
    if (action==='add') return record(id);
    if (action==='capture' && target !== 'filter') return record('filter');
    stopRecording();
    if (b.dataset.filter) { filter=b.dataset.filter; if (filter==='Conflicts') { exact=''; query.value=''; } }
    if (action==='clear') { exact=''; query.value=''; query.focus(); }
    if (action==='reset') return change(id,keyDefaults[id] || []);
    if (b.dataset.remove) return change(id,bindings(id).filter(k => k !== b.dataset.remove));
    draw();
  };
  draw();
}
const nbPathOf = n => { const t = []; for (let x = n, i = 0; x && i < 64; x = items.get(x.parentId), i++) t.unshift(x.title); return t.join(' / '); };
function themeMode() { const m = settings().mode || 'system'; return m === 'system' ? (window.matchMedia?.('(prefers-color-scheme: dark)')?.matches ? 'dark' : 'light') : m; }
function setMode(m) { const s = settings(); s.mode = m; save(s); applyTheme(s.theme, s.mode); }
async function duplicateNote(n) {
  if (n.locked) return toast('Remove the lock to duplicate this note.');
  await commitBody();
  const c = { ...structuredClone(n), id: C.uid(), title: (n.title || 'Untitled') + ' copy', createdAt: Date.now(), updatedAt: Date.now(), pinned: false };
  delete c.daily; delete c.period; delete c.pkey; delete c.syncOthers; delete c.autoTitle; delete c.example; save(c); sel = c.id; renderAll();
}
async function emptyTrash() {
  const l = notes().filter(n => n.deletedAt); if (!l.length) return toast('The Trash is empty.');
  const v = await dialog({ title: 'Empty the Trash?', text: `${l.length} note${l.length === 1 ? '' : 's'} will be deleted for good.`, ok: 'Delete Forever', danger: true });
  if (v) { l.forEach(n => purge(n.id)); if (!items.has(sel)) sel = null; renderAll(); }
}
async function switchTab(step) {
  syncTabs(); if (tabs.length < 2) return;
  await commitBody(); act = (act + step + tabs.length) % tabs.length; sel = tabs[act]; openLocked = null;
  renderList(); renderEditor(); renderCal();
}
async function openDateNote() {
  const v = await dialog({ title: 'Open Daily Note', fields: [{ id: 'd', label: 'Date', type: 'date', value: dayKey(new Date()) }], ok: 'Open' });
  if (!v?.d) return; const [y, m, d] = v.d.split('-').map(Number); if (y && m && d) openDaily(dayKey(new Date(y, m - 1, d)));
}
function shortcutsHelp() { return openSettings('keyboard'); }
function commandList(includeUnavailable = false) {
  const n = curNote(), ed = canEdit(), un = n && !(n.locked && openLocked?.id !== n.id), s = settings();
  const tpls = () => templateList().map(t => ({ name: t.title || 'Untitled', icon: 'tpl', run: t }));
  const C2 = [];
  const add = (id, name, group, run, o = {}) => C2.push({ id, name, group, run, icon: o.icon || 'chev', keys: bindings(id).map(keyLabel).join('  '), sub: o.sub, when: o.when !== false });
  if (includeUnavailable) add('palette','Command Palette','Go To', () => openPalette());
  for (const [cmd, , label] of TB_BY.values()) {
    if (['blocks','toggle','attach','wikilink','removeFormat'].includes(cmd)) continue;
    add('format-' + cmd.toLowerCase(), label, 'Formatting', () => run(cmd),
      { icon:'edit', when:!!ed && !n?.deletedAt && (!PHONE || $('#app').classList.contains('editing')) });
  }
  // Notes
  add('new', 'New Note', 'Notes', () => newNote(), { icon: 'newnote' });
  add('newtab', 'New Note in New Tab', 'Notes', () => newNote(true), { icon: 'newnote' });
  add('newtpl', 'New Note from Template…', 'Notes', null, { icon: 'tpl', sub: () => ({ ph: 'Pick a template', items: tpls().map(x => ({ ...x, run: () => newFromTemplate(x.run.id) })) }) });
  add('instpl', 'Insert Template…', 'Note', null, { icon: 'tpl', when: ed, sub: () => ({ ph: 'Pick a template', items: tpls().map(x => ({ ...x, run: () => insertTemplate(x.run.id) })) }) });
  add('blocks', 'Move Blocks', 'Note', () => arrangeBlocks(), { icon: 'chev', when: ed });
  add('clearfmt', 'Clear Formatting', 'Note', () => { body.focus(); run('removeFormat'); }, { icon: 'x', when: ed });
  add('togglelist', 'Insert Toggle List', 'Note', () => { body.focus(); run('toggle'); }, { icon: 'chev', when: ed });
  add('foldall', 'Collapse All Toggles and Headings', 'Note', () => foldAll(false), { icon: 'chev', when: !!n });
  add('unfoldall', 'Expand All Toggles and Headings', 'Note', () => foldAll(true), { icon: 'chev', when: !!n });
  add('link', 'Insert Link to Note…', 'Note', () => { body.focus(); openLinkPicker(false); }, { icon: 'link', when: ed });
  add('attach', 'Attach File…', 'Note', pickAttachment, { icon: 'clip', when: ed && !n?.locked });
  add('history', 'Show Version History…', 'Note', () => showHistory(n), { icon: 'history', when: !!n && !n.locked });
  add('rename', 'Rename Note', 'Note', () => { $('#title').focus(); $('#title').select(); }, { icon: 'edit', when: !!n });
  add('dup', 'Duplicate Note', 'Note', () => duplicateNote(n), { icon: 'copy', when: !!n });
  add('pin', n?.pinned ? 'Unpin Note' : 'Pin Note to Top', 'Note', () => { n.pinned = !n.pinned; touch(n); renderAll(); }, { icon: 'pin', when: !!n });
  add('fav', n?.favorite ? 'Remove from Shortcuts' : 'Add to Shortcuts', 'Note', () => { n.favorite = !n.favorite; touch(n); renderAll(); }, { icon: 'star', when: !!n });
  add('move', 'Move Note to Notebook…', 'Note', null, { icon: 'folder', when: !!n, sub: () => ({ ph: 'Pick a notebook', items: all('notebook').map(nb => ({ name: nbPathOf(nb), icon: 'folder', run: () => moveNotes([n.id], nb.id) })).sort((a, b) => a.name.localeCompare(b.name)) }) });
  add('tag', 'Add Tag…', 'Note', null, { icon: 'hash', when: !!n, sub: () => ({ ph: 'Pick a tag or type a new one', create: t => { const tg = tagByName(t); if (!n.tags.includes(tg.id)) { n.tags.push(tg.id); touch(n); } renderAll(); toast(`Tagged #${tg.title}`); }, createLabel: t => `Add new tag #${t.trim().replace(/^#/, '').replace(/\s+/g, '-').toLowerCase()}`, items: all('tag').filter(t => !n.tags.includes(t.id)).sort(byTitle).map(t => ({ name: '#' + t.title, icon: 'hash', run: () => { n.tags.push(t.id); touch(n); renderAll(); toast(`Tagged #${t.title}`); } })) }) });
  add('color', 'Set Note Color…', 'Note', null, { icon: 'palette', when: !!n, sub: () => ({ ph: 'Pick a color', items: [{ name: 'No Color', icon: 'x', run: () => { n.color = null; touch(n); renderAll(); } }, ...COLORS.map(c => ({ name: c.name, dot: c.hex, check: n.color === c.id, run: () => { n.color = c.id; touch(n); renderAll(); } }))] }) });
  add('remind', 'Remind Me About This Note…', 'Note', () => editReminder(null, n.id), { icon: 'bell', when: !!n });
  add('locknote', 'Lock Note in Vault', 'Note', () => lockMenu(null, n), { icon: 'lock', when: !!n && !n.locked });
  add('unlocknote', 'Remove Lock from Note', 'Note', () => lockSeveral([n], false), { icon: 'unlock', when: !!n && !!n.locked && !n.deletedAt });
  add('leaflet', 'Send a Copy…', 'Note', () => sendCopy(n), { icon: 'share', when: un });
  add('webpage', 'Export Note as Web Page…', 'Note', () => exportWebPage(n), { icon: 'dl', when: un });
  add('exportmd', 'Export Note as Markdown', 'Note', () => exportNote(n, 'md'), { icon: 'dl', when: un });
  add('exporthtml', 'Export Note as HTML', 'Note', () => exportNote(n, 'html'), { icon: 'dl', when: un });
  add('exporttxt', 'Export Note as Plain Text', 'Note', () => exportNote(n, 'txt'), { icon: 'dl', when: un });
  add('copymd', 'Copy Note as Markdown', 'Note', async () => { try { await navigator.clipboard.writeText(noteMD(n)); toast('Copied'); } catch { showText('Markdown', noteMD(n)); } }, { icon: 'copy', when: un });
  add('trash', 'Move Note to Trash', 'Note', () => trashNote(n), { icon: 'trash', when: !!n });
  // Daily notes
  const dk = off => { const d = new Date(); return dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + off)); };
  add('today', "Open Today's Daily Note", 'Daily Notes', () => openDaily(dk(0)), { icon: 'today' });
  add('yesterday', "Open Yesterday's Daily Note", 'Daily Notes', () => openDaily(dk(-1)), { icon: 'cal' });
  add('tomorrow', "Open Tomorrow's Daily Note", 'Daily Notes', () => openDaily(dk(1)), { icon: 'cal' });
  add('datenote', 'Open Daily Note for a Date…', 'Daily Notes', openDateNote, { icon: 'cal' });
  const per = (p, label, off = 0) => { const d = new Date(); if (off) d.setDate(d.getDate() + off * 7); return () => openPeriodic(p, periodKey(p, d)); };
  add('week', "Open This Week's Note", 'Daily Notes', per('week'), { icon: 'cal', when: pcfg('week').on });
  add('lastweek', "Open Last Week's Note", 'Daily Notes', per('week', '', -1), { icon: 'cal', when: pcfg('week').on });
  add('nextweek', "Open Next Week's Note", 'Daily Notes', per('week', '', 1), { icon: 'cal', when: pcfg('week').on });
  add('month', "Open This Month's Note", 'Daily Notes', per('month'), { icon: 'cal', when: pcfg('month').on });
  add('quarter', "Open This Quarter's Note", 'Daily Notes', per('quarter'), { icon: 'cal', when: pcfg('quarter').on });
  add('year', "Open This Year's Note", 'Daily Notes', per('year'), { icon: 'cal', when: pcfg('year').on });
  // Go to
  for (const [k, v] of Object.entries(VIEWS)) add('go-' + k, `Go to ${v.label}`, 'Go To', () => go({ kind: k }), { icon: v.icon });
  add('go-templates', 'Go to Templates', 'Go To', () => { const t = templatesNb(); if (t) go({ kind: 'notebook', id: t }); else toast('There is no Templates notebook. Add one in Settings, Templates.'); }, { icon: 'tpl' });
  add('go-home', 'Go to Homepage', 'Go To', () => go(homeView()), { icon: 'home' });
  add('go-nb', 'Go to Notebook…', 'Go To', null, { icon: 'folder', sub: () => ({ ph: 'Pick a notebook', items: all('notebook').map(nb => ({ name: nbPathOf(nb), icon: 'folder', run: () => go({ kind: 'notebook', id: nb.id }) })).sort((a, b) => a.name.localeCompare(b.name)) }) });
  add('go-tag', 'Go to Tag…', 'Go To', null, { icon: 'hash', sub: () => ({ ph: 'Pick a tag', items: all('tag').sort(byTitle).map(t => ({ name: '#' + t.title, icon: 'hash', run: () => go({ kind: 'tag', id: t.id }) })) }) });
  add('switcher', 'Open Quick Switcher', 'Go To', () => setTimeout(() => openPalette('notes'), 0), { icon: 'search' });
  add('search', 'Search Notes', 'Go To', searchNotes, { icon: 'search' });
  // View
  if (!PHONE) {
    add('focus-mode', layout === 'focus' ? 'Exit Focus' : 'Enter Focus', 'View', toggleFocus);
    for (const [id,label] of Object.entries(layouts)) add('layout-' + id, label + ' Layout', 'View', () => setLayout(id));
  }
  add('cal', $('#app').classList.contains('calopen') ? 'Hide Calendar' : 'Show Calendar', 'View', () => { setRtab('cal'); setCal(!$('#app').classList.contains('calopen')); }, { icon: 'sidebarR' });
  add('flashback', 'Show Flashback', 'View', () => { setRtab('flash'); setCal(true); }, { icon: 'flash' });
  add('flashset', 'Flashback Settings', 'Settings', () => openSettings('flashback'), { icon: 'flash' });
  add('listmode', listMode() === 'list' ? 'Show Notes as Cards' : 'Show Notes as a List', 'View', () => { s.listMode = listMode() === 'list' ? 'cards' : 'list'; save(s); renderList(); }, { icon: listMode() === 'list' ? 'cards' : 'listv' });
  add('sort', 'Sort Notes By…', 'View', null, { icon: 'sort', sub: () => ({ ph: 'Sort by', items: [['edited', 'Date Edited'], ['created', 'Date Created'], ['title', 'Title']].map(([k, l]) => ({ name: l, check: (s.sort || 'edited') === k, icon: 'sort', run: () => { s.sort = k; save(s); renderList(); } })) }) });
  add('collapse', 'Collapse All Notebooks', 'View', () => { uiState().expanded = []; save(s); renderSide(); }, { icon: 'collapse' });
  add('closetab', 'Close Tab', 'View', () => { if (act >= 0) closeTab(act); }, { icon: 'x', when: tabs.length > 0 });
  add('nexttab', 'Next Tab', 'View', () => switchTab(1), { icon: 'chev', when: tabs.length > 1 });
  add('prevtab', 'Previous Tab', 'View', () => switchTab(-1), { icon: 'chevL', when: tabs.length > 1 });
  // Appearance
  add('toggle-mode', themeMode() === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode', 'Appearance', () => setMode(themeMode() === 'dark' ? 'light' : 'dark'), { icon: 'paint' });
  add('mode-light', 'Use Light Mode', 'Appearance', () => setMode('light'), { icon: 'paint' });
  add('mode-dark', 'Use Dark Mode', 'Appearance', () => setMode('dark'), { icon: 'paint' });
  add('mode-system', 'Match System Appearance', 'Appearance', () => setMode('system'), { icon: 'paint' });
  add('theme', 'Change Theme…', 'Appearance', null, { icon: 'palette', sub: () => ({ ph: 'Pick a theme', items: THEMES.map(([id, name]) => ({ name, icon: 'palette', check: (s.theme || 'folio') === id, run: () => { s.theme = id; save(s); applyTheme(s.theme, s.mode); toast(`Theme: ${name}`); } })) }) });
  // Create
  add('newnb', 'Create New Notebook', 'Create', () => newNotebook(), { icon: 'newfolder' });
  add('newtag', 'Create New Tag', 'Create', () => newTag(), { icon: 'hash' });
  add('newrem', 'Create New Reminder', 'Create', () => editReminder(null, null), { icon: 'bell' });
  // Security
  add('lock', 'Lock Alcove', 'Security', () => lock(), { icon: 'lock' });
  add('lockvault', 'Lock Vault Now', 'Security', async () => { await commitBody(); lockVault(); }, { icon: 'lock', when: !!vaultC });
  add('vault', vaultMeta() ? 'Unlock Vault' : 'Set Up Vault', 'Security', async () => { if (await ensureVault()) { toast(vaultMeta() ? 'Vault open' : 'Vault ready'); renderEditor(); } }, { icon: 'unlock', when: !vaultC });
  // Data
  add('backup', 'Export Encrypted Backup', 'Data', exportBackup, { icon: 'dl' });
  add('restore', 'Restore Encrypted Backup…', 'Data', restoreBackup, { icon: 'restore' });
  add('exportall', 'Export Unlocked Notes as Markdown ZIP', 'Data', exportAll, { icon: 'dl' });
  add('import', 'Import Notes…', 'Data', importNotes, { icon: 'import' });
  add('emptytrash', 'Empty Trash', 'Data', emptyTrash, { icon: 'trash', when: notes().some(x => x.deletedAt) });
  // Settings and help
  add('settings', 'Open Settings', 'Settings', () => openSettings(), { icon: 'gear' });
  for (const [k, l] of [['general', 'General'], ['appearance', 'Appearance'], ['toolbar', 'Toolbar'], ['daily', 'Daily Notes'], ['calendar', 'Calendar'], ['templates', 'Templates'], ['security', 'Security'], ['data', 'Data'], ['advanced', 'Advanced']]) add('set-' + k, `Settings: ${l}`, 'Settings', () => openSettings(k), { icon: 'gear' });
  if (syncH()) add('syncnow', 'Sync Now', 'Data', async () => { const st = await syncStatus(); if (!st?.on) return openSettings('data'); const r = await syncCall('now').catch(e => ({ error: e?.message || String(e) })); toast(r?.error ? `Couldn't sync: ${r.error}` : r?.skipped ? `Synced. ${skippedLine(r.skipped)}` : 'Synced'); }, { icon: 'gear' });
  if (updH()) add('updates', 'Check for Updates', 'Settings', () => updCheck(), { icon: 'gear' });
  add('keys', 'Show Keyboard Shortcuts', 'Help', shortcutsHelp, { icon: 'cmd' });
  return includeUnavailable ? C2 : C2.filter(c => c.when);
}
// Add Shortcut: search first, so it stays quick with hundreds of notebooks and tags. With nothing typed it
// shows the few you use most in each group, and "Show all" opens all notebooks or all tags, nested notebooks
// by path. Notes are only ever searched, since there can be thousands.
function openShortcutPicker() {
  const nbStat = new Map(), tagStat = new Map(), bump = (m, id, t) => { const o = m.get(id) || { n: 0, t: 0 }; o.n++; if (t > o.t) o.t = t; m.set(id, o); };
  const live = alive().filter(n => !isTpl(n));
  for (const n of live) { for (const id of n.notebooks) bump(nbStat, id, n.updatedAt); for (const id of n.tags) bump(tagStat, id, n.updatedAt); }
  const count = c => c ? (c + (c === 1 ? ' note' : ' notes')) : '';
  const nbs = all('notebook').filter(nb => !hasShortcut(nb.id)).map(nb => ({ name: nbPathOf(nb), key: nb.title, icon: 'book', hint: count(nbStat.get(nb.id)?.n), t: nbStat.get(nb.id)?.t || 0, run: () => toggleShortcut('notebook', nb.id) }));
  const tgs = all('tag').filter(t => !hasShortcut(t.id)).map(t => ({ name: '#' + t.title, key: t.title, icon: 'hash', hint: count(tagStat.get(t.id)?.n), n: tagStat.get(t.id)?.n || 0, run: () => toggleShortcut('tag', t.id) }));
  const pinNote = n => () => { n.favorite = true; touch(n); renderAll(); toast('Added to Shortcuts'); };
  const notes = live.filter(n => !n.favorite).map(n => ({ name: n.title || 'Untitled', key: n.title || 'Untitled', icon: n.locked ? 'lock' : 'notes', hint: nbOf(n), t: n.updatedAt, text: n.locked ? '' : n.text || '', run: pinNote(n) }));
  const byName = (x, y) => x.name.localeCompare(y.name, undefined, { numeric: true, sensitivity: 'base' });
  const SHOW = 5, FOUND = 8;
  const whole = (label, list, ph) => ({ name: label, ph, items: [...list].sort(byName) });
  const group = (head, list, top, label, all = true) => {
    const rows = top.slice(0, SHOW).map(x => ({ ...x, head }));
    if (all && list.length > rows.length) rows.push({ head, name: `Show all ${list.length} ${label.toLowerCase()}`, icon: 'chev', open: () => whole(label, list, `Search ${label.toLowerCase()}`) });
    return rows;
  };
  const score = (qq, x) => Math.max(fuzzy(qq, x.key), fuzzy(qq, x.name) - 20, x.text && x.text.toLowerCase().includes(qq.toLowerCase()) ? 300 : -1);
  const found = (qq, head, list) => list.map(x => ({ x, sc: score(qq, x) })).filter(r => r.sc > 0).sort((a, b) => b.sc - a.sc).slice(0, FOUND).map(r => ({ ...r.x, head }));
  openPalette('all', { name: 'Add Shortcut', ph: 'Search notebooks, tags and notes', items: [], more: qq => qq
    ? [...found(qq, 'Notebooks', nbs), ...found(qq, 'Tags', tgs), ...found(qq, 'Notes', notes)]
    : [...group('Notebooks', nbs, [...nbs].sort((a, b) => b.t - a.t), 'Notebooks'), ...group('Tags', tgs, [...tgs].sort((a, b) => b.n - a.n), 'Tags'), ...group('Recent Notes', notes, [...notes].sort((a, b) => b.t - a.t), 'Notes', false)],
  empty: 'Nothing matches. Try part of a name.' });
}
function openPalette(mode = 'all', sub = null) {
  if (!cipher) return;
  closePop(); closeLinkPick(); closePalette();
  const range = getSelection().rangeCount && body.contains(getSelection().anchorNode) ? getSelection().getRangeAt(0).cloneRange() : null;
  const el = document.createElement('div'); el.id = 'palscrim';
  el.innerHTML = `<div class="pal" role="dialog" aria-modal="true" aria-label="Command palette"><div class="palin">${ic('search', 'currentColor', 15)}<span class="palcrumb" hidden></span><input aria-label="Type a command or note" autocomplete="off" spellcheck="false"><button type="button" class="palx">Cancel</button></div><div class="pallist" role="listbox"></div><div class="palfoot"><span><kbd>↑↓</kbd> to move</span><span><kbd>↵</kbd> to run</span><span><kbd>esc</kbd> to close</span>${mode === 'notes' ? '' : '<span>Notes, notebooks and tags show up when you type</span>'}</div></div>`;
  document.body.append(el);
  const unfit = PHONE ? fitVisible(el) : null;
  const inp = el.querySelector('input'), list = el.querySelector('.pallist'), crumb = el.querySelector('.palcrumb');
  const stack = sub ? [sub] : []; let rows = [], idx = 0;
  const base = sub ? 1 : 0; // a picker opened on its own closes rather than falling back to the command list
  const cmds = commandList(), recent = (settings().recentCmds || []).map(id => cmds.find(c => c.id === id)).filter(Boolean);
  pal = { el, range, unfit };
  const noteRows = qq => {
    const l = alive().filter(x => !isTpl(x) || qq);
    if (!qq) return l.sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 12).map(x => ({ kind: 'note', name: x.title || 'Untitled', hint: nbOf(x), icon: x.locked ? 'lock' : x.daily || x.period ? 'cal' : 'notes', id: x.id, score: 0 }));
    return l.map(x => { const sc = Math.max(fuzzy(qq, x.title || 'Untitled'), !x.locked && (x.text || '').toLowerCase().includes(qq.toLowerCase()) ? 80 : -1); return { kind: 'note', name: x.title || 'Untitled', hint: nbOf(x), icon: x.locked ? 'lock' : x.daily || x.period ? 'cal' : 'notes', id: x.id, score: sc }; }).filter(r => r.score > 0);
  };
  const draw = () => {
    const qq = inp.value.trim(), top = stack[stack.length - 1];
    crumb.hidden = !top; crumb.textContent = top ? top.name.replace(/…$/, '') : '';
    el.querySelector('.palx').textContent = stack.length > Math.max(base, 1) ? 'Back' : 'Cancel';
    inp.placeholder = top ? top.ph : mode === 'notes' ? 'Find or create a note' : 'Type a command, note, notebook or tag';
    if (top) {
      rows = top.items.map(x => ({ ...x, kind: 'sub', score: qq ? fuzzy(qq, x.name) : 1 })).filter(r => r.score > 0);
      if (qq) rows.sort((a, b) => b.score - a.score);
      if (top.more) rows.push(...top.more(qq).map(x => ({ ...x, kind: 'sub' })));
      if (top.create && qq) rows.push({ kind: 'create-sub', name: top.createLabel(qq), icon: 'plus', q: qq });
    } else if (mode === 'notes') {
      rows = noteRows(qq).sort((a, b) => b.score - a.score).slice(0, 40);
      if (qq && !alive().some(x => (x.title || '').toLowerCase() === qq.toLowerCase())) rows.push({ kind: 'create', name: `Create Note “${qq}”`, icon: 'plus', q: qq });
    } else if (!qq) {
      rows = [...recent.map(c => ({ ...c, kind: 'cmd', head: 'Recent' })), ...cmds.filter(c => !recent.includes(c)).map(c => ({ ...c, kind: 'cmd', head: c.group }))];
    } else {
      const cr = cmds.map(c => ({ ...c, kind: 'cmd', score: Math.max(fuzzy(qq, c.name), fuzzy(qq, c.group + ' ' + c.name) - 50) + 40 })).filter(r => r.score > 40);
      const nr = noteRows(qq);
      const br = all('notebook').map(nb => ({ kind: 'nb', name: nbPathOf(nb), hint: 'Notebook', icon: 'folder', id: nb.id, score: fuzzy(qq, nb.title) - 10 })).filter(r => r.score > 0);
      const tr = all('tag').map(t => ({ kind: 'tag', name: '#' + t.title, hint: 'Tag', icon: 'hash', id: t.id, score: fuzzy(qq.replace(/^#/, ''), t.title) - 10 })).filter(r => r.score > 0);
      rows = [...cr, ...nr, ...br, ...tr].sort((a, b) => b.score - a.score).slice(0, 60);
      if (!rows.length || !alive().some(x => (x.title || '').toLowerCase() === qq.toLowerCase())) rows.push({ kind: 'create', name: `Create Note “${qq}”`, icon: 'plus', q: qq });
    }
    idx = Math.max(0, Math.min(idx, rows.length - 1));
    let last = null;
    list.innerHTML = rows.length ? rows.map((r, i) => {
      const head = r.head && r.head !== last ? `<div class="palhead">${esc(r.head)}</div>` : ''; last = r.head || last;
      const right = r.keys ? `<kbd>${esc(r.keys)}</kbd>` : r.sub ? ic('chev', 'currentColor', 13) : r.hint ? `<small>${esc(r.hint)}</small>` : r.kind === 'cmd' ? `<small>${esc(r.group)}</small>` : '';
      const lead = r.dot ? `<span class="dot" style="background:${r.dot}"></span>` : ic(r.icon || 'chev', 'currentColor', 14);
      return `${head}<button type="button" role="option" data-i="${i}" class="${i === idx ? 'on' : ''}" aria-selected="${i === idx}">${lead}<span class="pn">${esc(r.name)}</span>${r.check ? ic('check', 'var(--blue)', 13) : ''}${right}</button>`;
    }).join('') : `<div class="palempty">${esc(top?.empty || 'Nothing matches')}</div>`;
    list.querySelector('.on')?.scrollIntoView?.({ block: 'nearest' });
  };
  const choose = async r => {
    if (!r) return;
    if (r.open) { stack.push(r.open()); inp.value = ''; idx = 0; return draw(); }
    if (r.kind === 'cmd' && r.sub) { stack.push({ name: r.name, ...r.sub() }); inp.value = ''; idx = 0; remember(r.id); if (!stack[stack.length - 1].items.length && !stack[stack.length - 1].create) { stack.pop(); closePalette(); return toast(r.id === 'newtpl' || r.id === 'instpl' ? 'No templates yet. Add a note to the Templates notebook.' : 'Nothing to pick from yet.'); } return draw(); }
    closePalette(true);
    if (r.kind === 'cmd') { remember(r.id); return r.run?.(); }
    if (r.kind === 'sub') return r.run?.();
    if (r.kind === 'create-sub') return stack[stack.length - 1]?.create(r.q);
    if (r.kind === 'note') { if (filtered().some(x => x.id === r.id)) return select(r.id); return select(r.id); }
    if (r.kind === 'nb') return go({ kind: 'notebook', id: r.id });
    if (r.kind === 'tag') return go({ kind: 'tag', id: r.id });
    if (r.kind === 'create') { await commitBody(); const nn = makeNote({ title: r.q }); renderSide(); select(nn.id); }
  };
  const remember = id => { const s = settings(); s.recentCmds = [id, ...(s.recentCmds || []).filter(x => x !== id)].slice(0, 5); save(s); };
  inp.addEventListener('input', () => { idx = 0; draw(); });
  inp.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || (e.ctrlKey && (e.key === 'n' || e.key === 'p'))) { e.preventDefault(); const dn = e.key === 'ArrowDown' || e.key === 'n'; idx = (idx + (dn ? 1 : -1) + rows.length) % Math.max(1, rows.length); draw(); }
    else if (e.key === 'Enter') { e.preventDefault(); if (e.metaKey || e.ctrlKey) { const r = rows[idx]; if (r?.kind === 'note') { closePalette(true); return openInNewTab(r.id); } } choose(rows[idx]); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (stack.length > base) { stack.pop(); inp.value = ''; draw(); } else closePalette(); }
    else if (e.key === 'Backspace' && !inp.value && stack.length > base) { e.preventDefault(); stack.pop(); draw(); }
  });
  list.addEventListener('mousedown', e => e.preventDefault());
  list.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) choose(rows[+b.dataset.i]); });
  list.addEventListener('mousemove', e => { const b = e.target.closest('[data-i]'); if (b && +b.dataset.i !== idx) { idx = +b.dataset.i; list.querySelectorAll('[data-i]').forEach(x => { const on = +x.dataset.i === idx; x.classList.toggle('on', on); x.setAttribute('aria-selected', on); }); } });
  el.addEventListener('pointerdown', e => { if (e.target === el) closePalette(); });
  el.querySelector('.palx').addEventListener('click', () => { if (stack.length > Math.max(base, 1)) { stack.pop(); inp.value = ''; idx = 0; draw(); } else closePalette(); });
  // On iPhone a picker opens without the keyboard, so the list fits and the space below can be tapped to close it.
  draw(); if (!(PHONE && sub)) inp.focus();
}
// keepFocus is true when a command runs next; otherwise the caret goes back where it was in the note.
// On iPhone the keyboard shrinks the visible part of the screen and can slide the page up under the status bar.
// Keep a layer inside what is visible, and put the page back when it closes.
function fitVisible(el) {
  const vv = window.visualViewport; if (!vv) return null;
  const fit = () => { el.style.top = vv.offsetTop + 'px'; el.style.height = vv.height + 'px'; el.style.bottom = 'auto'; };
  fit(); vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit);
  return () => { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); scrollTo(0, 0); };
}
function closePalette(keepFocus) {
  if (!pal) return; const { el, range, unfit } = pal; pal = null; el.remove(); unfit?.();
  if (!keepFocus && range && body.contains(range.startContainer)) { body.focus(); const s = getSelection(); s.removeAllRanges(); s.addRange(range); }
}

// Mac layout is a device preference. Keep the preceding browsing view across launches.
const layouts = { standard:'Standard', compact:'Compact', focus:'Focus' };
let layout = 'standard', browseLayout = 'standard', slideTimer;
function setLayout(next, animate = true) {
  if (PHONE || !Object.hasOwn(layouts, next)) return;
  const app = $('#app'), button = $('#layoutToggle');
  if (next !== 'focus') browseLayout = next;
  if (animate && layout !== next) {
    app.classList.add('sliding');
    clearTimeout(slideTimer);
    slideTimer = setTimeout(() => app.classList.remove('sliding'), 240);
  }
  layout = next;
  app.classList.remove('sideopen');
  app.dataset.layout = next;
  const focus = next === 'focus';
  $('#side').inert = next !== 'standard';
  $('#list').inert = focus;
  const lines = {standard:'M8 4v16M14 4v16', compact:'M9 4v16', focus:'M7 9h10M7 12h10M7 15h7'};
  button.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="2" y="4" width="20" height="16" rx="3"/><path d="' + lines[next] + '"/></svg>';
  button.setAttribute('aria-pressed', String(focus));
  button.title = layouts[next] + ' · ' + (focus ? 'Exit Focus' : 'Enter Focus') + ' · Right-click for layouts';
  if (animate) {
    try { localStorage.setItem('alcove.layout', JSON.stringify({layout, browseLayout})); } catch { /* session only */ }
  }
}
function toggleFocus() { setLayout(layout === 'focus' ? browseLayout : 'focus'); }
function showList() { if (layout === 'focus') setLayout(browseLayout); }
function searchNotes() {
  showList();
  if (PHONE) $('#app').classList.remove('editing','sideopen');
  $('#q').focus(); $('#q').select();
}
if (!PHONE) {
  try {
    const saved = JSON.parse(localStorage.getItem('alcove.layout') || '{}');
    if (saved?.browseLayout === 'compact') browseLayout = 'compact';
    if (Object.hasOwn(layouts, saved?.layout)) layout = saved.layout;
  } catch { /* default layout */ }
  setLayout(layout, false);
  const button = $('#layoutToggle');
  button.onmousedown = e => e.preventDefault();
  button.onclick = toggleFocus;
  button.oncontextmenu = e => {
    e.preventDefault();
    menu(button, Object.entries(layouts).map(([id,label]) => ({
      label, check:layout === id, act:() => { setLayout(id); button.focus(); }
    })));
  };
}

// ---------- render + shell ----------
function renderAll() { renderSide(); renderList(); renderEditor(); renderTB(); }
$('#setbtn').innerHTML = ic('gear', 'currentColor', 16);
// Quick hover help on the Mac, since the system tooltip waits about a second to appear.
if (!PHONE) { const tip = b => { if (b.title) { b.dataset.tip = b.title; b.removeAttribute('title'); } }; document.querySelectorAll('#tabs [data-tab], #setbtn, #sidesearch').forEach(tip); }
document.querySelector('[data-tab=home]').innerHTML = ic('home', 'currentColor', 17);
document.querySelector('[data-tab=notebooks]').innerHTML = ic('book', 'currentColor', 17);
document.querySelector('[data-tab=tags]').innerHTML = ic('tag', 'currentColor', 17);
$('#sidesearch').innerHTML = ic('search', 'currentColor', 17);
// The sidebar search looks through every note, in every notebook, not just the open list.
$('#sidesearch').onclick = async () => {
  const app = $('#app'); if (view.kind !== 'notes') await go({ kind: 'notes' });
  app.classList.remove('sideopen'); if (PHONE) app.classList.remove('editing');
  $('#q').focus(); $('#q').select();
};
const badge = $('#syncBadge');
let statusVersion = 0, latestSync;
function paintSync(st) {
  badge.hidden = !syncH();
  if (badge.hidden) return;
  let state = 'idle', label = 'Waiting for first sync';
  if (saveFails) { state = 'warning'; label = 'Changes not saved'; }
  else if (!st) { state = 'warning'; label = 'Sync status unavailable'; }
  else if (st.cloudPending) label = 'Waiting for iCloud setup';
  else if (!st.on && !st.cloudEnabled) label = 'On this device only';
  else if (!navigator.onLine) { state = 'offline'; label = 'Offline'; }
  else if (!st.on || st.error || st.skipped) { state = 'warning'; label = 'Sync needs attention'; }
  else if (flushing || dirty.size || bodyTimer || pendingSeal || st.queued || st.busy) {
    state = 'busy'; label = st.busy ? 'Syncing…' : 'Waiting to sync';
  } else if (st.last) { state = 'done'; label = 'Synced to folder'; }
  badge.title = label;
  badge.setAttribute('aria-label', label);
  if (badge.dataset.state === state) return;
  badge.dataset.state = state;
  badge.innerHTML = ic('cloud' + state, 'currentColor', PHONE ? 20 : 17);
}
async function refreshSyncBadge() {
  if (!cipher || !syncH() || document.hidden) return;
  const version = ++statusVersion;
  const st = await syncStatus();
  if (cipher && version === statusVersion) paintSync(latestSync = st);
}
window.folioSyncStatusChanged = refreshSyncBadge;
for (const event of ['online', 'offline', 'focus', 'visibilitychange']) addEventListener(event, refreshSyncBadge);
// Sync details: what the cloud badge says, when the folder last synced, and a way to Data settings. The iPhone shows
// them from the sync line under a note or at the bottom of the sidebar, since it has no badge in its top bar.
const showSyncDetails = badge.onclick = async () => {
  await refreshSyncBadge();
  if (!cipher) return;
  const st = latestSync;
  const detail = st?.on ? syncLine(st) : st?.cloudEnabled ? syncLine(st) : '';
  const when = st?.last ? 'Last folder sync: ' + new Date(st.last).toLocaleString() + '.' : '';
  const delivery = st?.cloudEnabled ? 'iCloud Drive handles delivery to your other devices. Alcove can’t confirm when they receive changes.' : '';
  if (await dialog({ title: badge.title || 'Sync', text: [st?.error || st?.skipped || !st?.on ? detail : '', when, delivery].filter(Boolean).join(' '), ok: 'Data Settings', cancel: 'Close' })) openSettings('data');
};

if (PHONE) $('#edfoot').addEventListener('click', e => { if (e.target.closest('#savestate')) void showSyncDetails(); });
const focusButton = $('#writingFocus');
function writingMode(on) {
  if (PHONE) return;
  $('#app').classList.toggle('writing', on);
  focusButton.innerHTML = ic(on ? 'contract' : 'expand', 'currentColor', 16);
  focusButton.title = on ? 'Exit writing focus' : 'Writing focus';
  focusButton.setAttribute('aria-label', focusButton.title);
  focusButton.setAttribute('aria-pressed', String(on));
  requestAnimationFrame(fitTitle);
}
focusButton.onmousedown = e => e.preventDefault();
focusButton.onclick = () => writingMode(!$('#app').classList.contains('writing'));
writingMode(false);

$('#calbtn').innerHTML = ic('cal', 'currentColor', PHONE ? 20 : 16); $('#calclose').innerHTML = ic('sidebarR', 'currentColor', 15);
$('#calbtn').onclick = () => setCal(!$('#app').classList.contains('calopen')); $('#calclose').onclick = () => setCal(false);
$('#footnote').innerHTML = `${ic('shield', 'currentColor', 12)} Encrypted`;
$('#menu').innerHTML = ic('menu', 'currentColor', 18); $('#back').innerHTML = ic('back', 'currentColor', 18); $('#searchico').innerHTML = ic('search', 'currentColor', 15);
$('#setbtn').onclick = () => { $('#app').classList.remove('sideopen'); openSettings(); };
$('#menu').onclick = () => {
  if (layout === 'compact') {
    setLayout('standard');
    if (innerWidth > 1000) return;
  }
  $('#app').classList.toggle('sideopen');
};
$('#back').onclick = async () => { if ($('#app').classList.contains('writing')) return writingMode(false); if (historyOrigin) return returnToOrigin(); await commitBody(); $('#app').classList.remove('editing'); void sendEdits(); };
// What Option and a letter type on a US Mac keyboard. When Option and a letter type something else (an @ on a German
// keyboard, ł on a Polish one), the person is typing, so in a text field the Option shortcuts stand aside.
const US_OPTION = { KeyP: 'π', KeyO: 'ø', KeyN: 'Dead', KeyL: '¬', KeyD: '∂', KeyT: '†', KeyW: '∑', KeyC: 'ç', KeyF: 'ƒ' };
function optionShortcut(e) {
  if (!e.altKey || e.metaKey || e.ctrlKey) return false; // Ctrl+Alt is AltGr on Windows keyboards: always typing
  const t = e.target, typing = t?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t?.tagName || '');
  if (!typing) return true;
  const us = US_OPTION[e.code];
  return !!us && (e.key === us || e.key === us.toUpperCase() || (us === 'Dead' && e.key === '˜'));
}
addEventListener('keydown', e => {
  if (recording && (!recording.pane.isConnected || recording.pane.hidden || !cipher)) stopRecording();
  if (recording) {
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.key === 'Escape') return stopRecording();
    if (!e.repeat && !['Control','Meta','Alt','Shift'].includes(e.key)) recording.accept(keyCombo(e));
    return;
  }
  if (!cipher || e.isComposing || document.querySelector('#scrim') || e.key === 'Escape') return;
  if (e.altKey && !e.metaKey && !optionShortcut(e)) return;
  const combo = keyCombo(e);
  const ids = keyOwners.get(combo);
  if (!ids || (pal && !['palette','switcher'].includes(ids[0]))) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (e.repeat || ids.length !== 1) return;
  if (pal && ids[0]==='palette') return closePalette();
  if (pal && ids[0]==='switcher') return openPalette('notes');
  if (!window.folioRun(ids[0])) toast('This command is unavailable in the current view.');
}, true);
// Escape runs after the editor's own handlers, so closing the slash menu or a picker doesn't also leave Focus or the note.
addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !cipher || e.isComposing || pal || document.querySelector('#scrim')) return;
  if (!popEl && !linkPick && $('#app').classList.contains('writing')) writingMode(false);
  else if (layout === 'focus' && !e.defaultPrevented && !popEl && !linkPick && !picking) showList();
  else if (!PHONE && !popEl && !linkPick && document.activeElement === body) body.blur();
  closePop(); closeLinkPick(null); stopPicking();
});
// The Mac app's menu bar runs commands through this.
if (window.webkit?.messageHandlers?.folioStore) document.documentElement.classList.add('native');
window.folioRun = id => {
  if (!cipher || pal || document.querySelector('#scrim')) return false;
  if (id === 'palette') { openPalette(); return true; }
  if (id === 'switcher') { openPalette('notes'); return true; }
  if (id === 'settings') { openSettings(); return true; }
  if (id === 'openshared') { toast('Shared notes are retired. To share a note, open it and choose Send a Copy.'); return true; }
  const c = commandList().find(x => x.id === id);
  if (!c || !c.when) return false;
  if (c.sub) { openPalette('all', { name:c.name, ...c.sub() }); return true; }
  if (!c.run) return false;
  c.run(); return true;
};
// The Mac app calls this before it quits, so the last edits reach the database.
window.folioFlush = async () => { if (cipher) { await commitBody(); await flush(); } return true; };
addEventListener('pagehide', () => { if (cipher) { commitBody().then(flush); keepStart(); } });
// Coming back to Alcove on a new day opens the start note, as if Alcove had just been opened.
addEventListener('focus', () => { if (cipher) startNote(true); });
addEventListener('blur', () => { if (cipher) void commitBody().then(sendEdits); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && cipher) startNote(true); });
document.addEventListener('visibilitychange', () => { if (document.hidden && cipher) { commitBody().then(flush); } });
document.addEventListener('visibilitychange', () => { if (document.hidden) keepSettingsPlace(); });
addEventListener('pagehide', () => keepSettingsPlace());

// ---------- iPhone ----------
// The iPhone app calls folioWake when Alcove comes back to the screen: lock if it was away too long, or offer Face ID.
window.folioWake = () => {
  if (cipher) {
    const s = settings();
    if (s?.autolock && Date.now() - lastActive > s.autolock * 60000) lock(true);
    else { void connectLibrary(); startNote(true); }
    return true;
  }
  if (keyring && $('#bio') && !document.querySelector('#scrim')) bioUnlock();
  return true;
};
if (PHONE) {
  // Swipe a note in the list. Right: Pin or Unpin. Left: shows More and Delete; a long swipe left moves it to Trash.
  const lb = $('#listbody');
  let sw = null, shown = null, ate = 0;
  const swipeable = () => !picking && !['trash', 'reminders', 'leaflets'].includes(view.kind);
  function close(now) {
    const o = shown; shown = null; if (!o) return;
    o.bg.classList.remove('on');
    if (now) { o.row.style.transform = ''; o.bg.remove(); return; }
    o.row.classList.add('snap'); o.row.style.transform = '';
    setTimeout(() => { o.row.classList.remove('snap'); o.bg.remove(); }, 220);
  }
  function backing(row, n) {
    const bg = document.createElement('div'); bg.className = 'swbg';
    Object.assign(bg.style, { top: row.offsetTop + 'px', height: row.offsetHeight + 'px', left: row.offsetLeft + 'px', width: row.offsetWidth + 'px' });
    bg.innerHTML = `<button type="button" class="swpin">${ic('pin', 'currentColor', 18)}<span>${n.pinned ? 'Unpin' : 'Pin'}</span></button>`
      + `<span class="swgap"></span><button type="button" class="swmore">${ic('vmore', 'currentColor', 18)}<span>More</span></button>`
      + `<button type="button" class="swdel">${ic('trash', 'currentColor', 18)}<span>Delete</span></button>`;
    row.before(bg);
    return bg;
  }
  function pin(n) { n.pinned = !n.pinned; touch(n); renderAll(); toast(n.pinned ? 'Pinned' : 'Unpinned'); }
  async function del(n) {
    if (n.id === sel) { await commitBody(); return trashNote(n); }
    n.deletedAt = Date.now(); save(n); renderAll();
    toast('Moved to Trash', { label: 'Undo', run: () => { n.deletedAt = null; save(n); renderAll(); } });
  }
  async function more(anchor, n) {
    const nbs = all('notebook').sort(byTitle);
    menu(anchor, [
      { label: 'Move to Notebook…', icon: ic('folder', 'currentColor', 15), act: () => menu(anchor, [
        ...nbs.map(nb => ({ label: nb.title, check: n.notebooks.includes(nb.id), act: () => { n.notebooks = n.notebooks.includes(nb.id) ? n.notebooks.filter(x => x !== nb.id) : [...n.notebooks, nb.id]; touch(n); renderAll(); } })),
        ...(nbs.length ? ['-'] : []),
        { label: 'New Notebook…', act: async () => { const v = await dialog({ title: 'New Notebook', fields: [{ id: 't', label: 'Name' }], ok: 'Create' }); if (v?.t.trim()) { const nb = { id: C.uid(), type: 'notebook', title: v.t.trim(), parentId: null, createdAt: Date.now() }; save(nb); n.notebooks.push(nb.id); touch(n); renderAll(); } } }
      ]) },
      { label: 'Add Tag…', icon: ic('hash', 'currentColor', 15), act: async () => {
        const v = await dialog({ title: 'Add Tag', fields: [{ id: 't', label: 'Tag' }], ok: 'Add' });
        const name = v?.t.trim().replace(/^#/, ''); if (!name) return;
        const t = tagByName(name); if (!n.tags.includes(t.id)) { n.tags.push(t.id); touch(n); } renderAll(); toast('Tagged #' + t.title);
      } },
      { label: n.locked ? 'Remove Lock…' : 'Lock Note…', icon: ic(n.locked ? 'unlock' : 'lock', 'currentColor', 15), act: () => lockSeveral([n], !n.locked) }
    ]);
  }
  lb.addEventListener('touchstart', e => {
    const t = e.touches[0], row = e.target.closest('.row'), app = $('#app');
    if (shown && !shown.row.isConnected) shown = null;
    if (shown && !e.target.closest('.swbg')) { close(); sw = null; ate = Date.now(); return; }
    sw = null;
    if (!row || e.touches.length > 1 || !swipeable() || app.classList.contains('sideopen') || app.classList.contains('calopen')) return;
    if (t.clientX < 28 || t.clientX > innerWidth - 28) return; // the edges belong to the sidebar and calendar swipes
    sw = { row, x: t.clientX, y: t.clientY, dx: 0, on: false };
  }, { passive: true });
  lb.addEventListener('touchmove', e => {
    if (!sw) return;
    const t = e.touches[0], dx = t.clientX - sw.x, dy = t.clientY - sw.y;
    if (!sw.on) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { sw = null; return; } // scrolling the list
      if (Math.abs(dx) < 12) return;
      const n = items.get(sw.row.dataset.id); if (!n) { sw = null; return; }
      sw.on = true; sw.n = n; sw.bg = backing(sw.row, n); sw.row.classList.add('swiping');
    }
    e.preventDefault();
    const w = sw.row.offsetWidth;
    sw.dx = Math.max(-w, Math.min(w * 0.45, dx));
    sw.row.style.transform = `translateX(${sw.dx}px)`;
    sw.bg.classList.toggle('right', sw.dx > 0);
    sw.bg.classList.toggle('far', sw.dx < -w * 0.6);
    sw.bg.classList.toggle('pinready', sw.dx > 72);
  }, { passive: false });
  const end = e => {
    const s = sw; sw = null; if (!s?.on) return;
    e.preventDefault();
    const w = s.row.offsetWidth, n = s.n;
    s.row.classList.remove('swiping'); s.row.classList.add('snap');
    const settle = x => { s.row.style.transform = x ? `translateX(${x}px)` : ''; setTimeout(() => s.row.classList.remove('snap'), 220); };
    if (e.type === 'touchend' && s.dx > 72) { settle(0); setTimeout(() => { s.bg.remove(); pin(n); }, 180); return; }
    if (e.type === 'touchend' && s.dx < -w * 0.6) { settle(-w); setTimeout(() => del(n), 180); return; }
    if (e.type === 'touchend' && s.dx < -56) {
      settle(-152); shown = { row: s.row, bg: s.bg, n }; s.bg.classList.add('on');
      s.bg.querySelector('.swdel').onclick = () => { close(true); del(n); };
      s.bg.querySelector('.swmore').onclick = ev => { const a = ev.currentTarget; more(a, n); };
      return;
    }
    settle(0); setTimeout(() => s.bg.remove(), 220);
  };
  lb.addEventListener('touchend', end, { passive: false });
  lb.addEventListener('touchcancel', end, { passive: false });
  lb.addEventListener('scroll', () => { if (shown) close(); }, { passive: true });
  // A tap on a row while its buttons are showing only closes them.
  lb.addEventListener('click', e => { if ((shown || Date.now() - ate < 700) && !e.target.closest('.swbg')) { e.preventDefault(); e.stopPropagation(); close(); } }, true);
}
if (PHONE) {
  // Press and hold a note, notebook or tag for its menu: iPhone sends no right-click.
  let hold = null, held = 0, swipe = null;
  const dropHold = () => { if (hold) { clearTimeout(hold.t); hold = null; } };
  addEventListener('touchstart', e => {
    dropHold();
    if (e.target.closest?.('#tb, #tabbar, #scrim, #palscrim, .pop, input, textarea')) {
      swipe = null; return;
    }
    const t = e.touches[0], el = e.target.closest?.('#listbody .row, #sidescroll .nav');
    // A swipe starts at either edge, or anywhere while a sidebar is open (to close it).
    const app = $('#app'), open = app.classList.contains('sideopen') || app.classList.contains('calopen');
    const edge = t.clientX < 28 ? 'left' : t.clientX > innerWidth - 28 ? 'right' : open ? 'any' : null;
    swipe = e.touches.length === 1 && edge ? { x: t.clientX, y: t.clientY, edge } : null;
    if (!el || e.touches.length > 1) return;
    hold = { x: t.clientX, y: t.clientY, t: setTimeout(() => {
      hold = null; held = Date.now();
      el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: t.clientX, clientY: t.clientY }));
    }, 480) };
  }, { passive: true });
  addEventListener('touchmove', e => { const t = e.touches[0]; if (hold && Math.hypot(t.clientX - hold.x, t.clientY - hold.y) > 10) dropHold(); }, { passive: true });
  addEventListener('touchcancel', () => { dropHold(); swipe = null; }, { passive: true });
  addEventListener('touchend', e => {
    dropHold();
    // Swipe in from the left edge: back to the list from a note, or open the sidebar from the list.
    const t = e.changedTouches[0], sw = swipe; swipe = null;
    if (!sw || !cipher || Math.abs(t.clientY - sw.y) > 60 || document.querySelector('#scrim, #palscrim, .pop')) return;
    const app = $('#app'), dx = t.clientX - sw.x;
    if (Math.abs(dx) < 70) return;
    // Swipe a sidebar back the way it came to close it.
    if (app.classList.contains('calopen')) { if (dx > 0) setCal(false); return; }
    if (app.classList.contains('sideopen')) { if (dx < 0) app.classList.remove('sideopen'); return; }
    // From the right edge: the calendar and Flashback. From the left edge: back to the list, or the notebooks.
    if (sw.edge === 'right' && dx < 0) setCal(true);
    else if (sw.edge === 'left' && dx > 0) { if (app.classList.contains('editing')) $('#back').click(); else app.classList.add('sideopen'); }
  }, { passive: true });
  document.addEventListener('click', e => {
    // The finger lifting after a press and hold isn't a tap.
    if (Date.now() - held < 700) { e.preventDefault(); e.stopPropagation(); return; }
    // A tap outside the sidebar or the calendar closes it.
    const app = $('#app');
    if (app.classList.contains('sideopen') && !e.target.closest('#side, #menu, #scrim, .pop, #palscrim, #pickbar')) { app.classList.remove('sideopen'); e.preventDefault(); e.stopPropagation(); return; }
    if (app.classList.contains('calopen') && !e.target.closest('#rside, #calbtn, .pop, #scrim')) { setCal(false); e.preventDefault(); e.stopPropagation(); }
  }, true);
}

// ---------- iPhone screens ----------
// The list is the home screen: ☰ opens the sidebar, the search bar searches this list, ⋮ has the rest, + makes a note.
// A note has Back, Undo, Redo, its tabs, ⌘ and ⋮ along the top, (the list has ⌘ too) and the formatting bar sits on the keyboard.
function phoneBars() {
  const tn = $('#phtabs'); if (!tn) return;
  tn.querySelector('b').textContent = Math.max(1, tabs.length);
  for (const c of ['undo', 'redo']) $('#ph' + c).classList.toggle('off', !document.queryCommandEnabled?.(c));
}
function phoneList() {
  const k = view.kind, fab = $('#tools #newnote, #tools #newrem, #tools #openshared');
  $('#phoneCalendar').classList.toggle('hidden', k === 'notebook');
  $('#fabnew').hidden = !fab || !!$('#listbody .listPrompt');
  $('#fabnew').setAttribute('aria-label', k === 'daily' ? 'Today' : k === 'reminders' ? 'New reminder' : 'New note');
  const icon = VIEWS[k]?.icon || (k === 'notebook' ? 'folder' : k === 'tag' ? 'hash' : null);
  $('#phico').innerHTML = k === 'color' ? `<span class="dot" style="background:${colorHex(view.id)};width:16px;height:16px"></span>` : icon ? ic(icon, 'currentColor', 22) : '';
}
if (PHONE) {
  const head = $('#listhead'), top = head.querySelector('.lhrow'), srch = head.querySelector('.search');
  top.classList.add('phtop');
  top.insertBefore(srch, $('#listtitle'));
  top.insertAdjacentHTML('beforeend', `<button class="ib" id="listmore" aria-label="More">${ic('vmore', 'currentColor', 18)}</button>`);
  const ph = document.createElement('div'); ph.className = 'phhead'; ph.innerHTML = '<span id="phico"></span>'; ph.append($('#listtitle'));
  const sub = document.createElement('div'); sub.className = 'psub'; sub.append($('#listsub'), $('#tools'));
  const calendar = document.createElement('button'); calendar.className = 'ib'; calendar.id = 'phoneCalendar';
  calendar.setAttribute('aria-label','Show calendar'); calendar.innerHTML = ic('cal');
  calendar.onclick = () => setCal(true); sub.insertBefore(calendar,$('#tools'));
  top.after(ph); ph.after(sub);
  $('#list').insertAdjacentHTML('beforeend', `<div id="fabs"><button class="fab" id="fabnew" aria-label="New note">${ic('plus', 'currentColor', 28)}</button></div>`);
  $('#fabnew').onclick = () => $('#tools #newnote, #tools #newrem, #tools #openshared')?.click();
  $('#listmore').onclick = e => {
    const k = view.kind, notes = !['trash', 'reminders', 'leaflets'].includes(k);
    menu(e.currentTarget, [
      ...(notes ? [{ label: 'New Note from Template…', icon: ic('tpl', 'currentColor', 15), act: () => templateMenu($('#listmore'), newFromTemplate) }] : []),
      { label: "Today's Note", icon: ic('today', 'currentColor', 15), act: () => openDaily(dayKey(new Date())) },
      { label: 'Find or Do Anything…', icon: ic('search', 'currentColor', 15), act: () => openPalette() },
      ...(k === 'trash' && $('#empty') ? [{ label: 'Empty Trash', danger: true, act: emptyTrash }] : []),
      '-',
      { label: 'Settings', icon: ic('gear', 'currentColor', 15), act: () => openSettings() },
      { label: 'Lock Alcove', icon: ic('lock', 'currentColor', 15), act: () => lock() }
    ]);
  };
  // the note screen's top bar
  $('#calbtn').insertAdjacentHTML('afterend', `<span id="phed">`
    + `<button class="ib" id="phundo" aria-label="Undo">${ic('undo', 'currentColor', 19)}</button>`
    + `<button class="ib" id="phredo" aria-label="Redo">${ic('redo', 'currentColor', 19)}</button>`
    + `<button class="ib" id="phtabs" aria-label="Open notes"><b>1</b></button>`
    + `<button class="ib" id="phmore" aria-label="Note options">${ic('vmore', 'currentColor', 19)}</button></span>`);
  // A left-panel button beside Back opens the sidebar, as the calendar's right-panel button opens the calendar.
  $('#back').insertAdjacentHTML('afterend', `<button class="ib" id="phside" aria-label="Show sidebar">${ic('sidebarL', 'currentColor', 20)}</button>`);
  $('#phside').onclick = () => { setCal(false); $('#app').classList.toggle('sideopen'); };
  // The calendar button goes last, at the right edge, as a right-panel toggle like the panel it opens.
  $('#phed').append($('#calbtn')); $('#calbtn').innerHTML = ic('sidebarR', 'currentColor', 20);
  // Undo and Redo keep the keyboard up: the tap doesn't take focus from the note.
  for (const c of ['undo', 'redo']) {
    const b = $('#ph' + c);
    b.addEventListener('pointerdown', e => e.preventDefault());
    b.addEventListener('mousedown', e => e.preventDefault());
    b.onclick = () => { document.execCommand(c); phoneBars(); };
  }
  let barT = null; const later = () => { clearTimeout(barT); barT = setTimeout(phoneBars, 120); };
  $('#body').addEventListener('input', later); $('#title').addEventListener('input', later);
  document.addEventListener('selectionchange', later);
  $('#phtabs').onclick = e => {
    syncTabs();
    menu(e.currentTarget, [
      ...tabs.map((id, i) => ({ label: items.get(id)?.title || 'Untitled', check: i === act, act: () => select(id) })),
      '-',
      { label: 'New Tab', icon: ic('plus', 'currentColor', 15), act: () => newNote(true) },
      ...(act >= 0 ? [{ label: 'Close This Tab', act: () => closeTab(act) }] : []),
      ...(tabs.length > 1 ? [{ label: 'Close Other Tabs', act: async () => { await commitBody(); syncTabs(); tabs = [sel]; act = 0; renderEditor(); } }] : [])
    ]);
  };
  $('#phmore').onclick = e => {
    const n = items.get(sel); if (!n) return;
    const go = a => () => $(`#edicons [data-act=${a}]`)?.click();
    noteMenu(e.currentTarget, null, n.deletedAt ? [] : [
      ...($('#tagin') ? [{ label: 'Add Tag…', act: () => {
        const input = $('#tagin');
        input.parentElement.classList.add('adding');
        input.addEventListener('blur', () => $('#meta').classList.remove('adding'), {once:true});
        input.focus();
      }}] : []),
      { label: 'Notebooks…', icon: ic('folder', 'currentColor', 15), act: go('notebook') },
      { label: 'Color…', icon: ic('palette', 'currentColor', 15), act: go('color') },
      { label: 'Remind Me…', icon: ic('bell', 'currentColor', 15), act: go('remind') },
      { label: n.locked ? 'Vault…' : 'Lock in Vault', icon: ic('lock', 'currentColor', 15), act: go('lock') },
      { label: 'Insert Template…', icon: ic('tpl', 'currentColor', 15), act: go('tpl') },
      '-',
    ]);
  };
  // the formatting bar sits above the keyboard, under the note
  $('#edfoot').after($('#tb'));
  // iOS changes the visible frame after focus, sometimes in several steps.
  const scroller = $('#edscroll');
  let frame, settle;
  function revealCaret() {
    const selection = getSelection();
    if (document.activeElement !== body || !selection?.isCollapsed ||
        !selection.rangeCount || !body.contains(selection.anchorNode)) return;
    const box = scroller.getBoundingClientRect(), vv = window.visualViewport;
    const top = Math.max(box.top, vv?.offsetTop || 0) + 12;
    const bottom = Math.min(box.bottom, vv ? vv.offsetTop + vv.height : innerHeight) - 30;
    const rect = caretBox();
    if (!rect?.height || rect.height > bottom - top) return;
    if (rect.bottom > bottom) scroller.scrollTop += Math.ceil(rect.bottom - bottom);
    else if (rect.top < top) scroller.scrollTop -= Math.ceil(top - rect.top);
  }
  function scheduleReveal() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(revealCaret);
    clearTimeout(settle);
    settle = setTimeout(revealCaret, 320);
  }
  body.addEventListener('focus', scheduleReveal);
  body.addEventListener('click', scheduleReveal);
  window.visualViewport?.addEventListener('resize', scheduleReveal);
  new ResizeObserver(scheduleReveal).observe(scroller);
  // Ways to lower the keyboard besides Hide Keyboard, like Notes: drag the note down until your finger reaches the
  // formatting bar, or swipe down on the formatting bar. A drag that's selecting text or scrolling sideways doesn't count.
  const typing = () => document.activeElement === body && getSelection()?.isCollapsed !== false;
  let drag = null;
  const startDrag = e => { drag = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; };
  const endDrag = () => { drag = null; };
  scroller.addEventListener('touchstart', startDrag, { passive: true });
  scroller.addEventListener('touchmove', e => {
    if (!drag || !typing() || e.touches.length !== 1) return;
    const t = e.touches[0], dy = t.clientY - drag.y;
    if (dy > 60 && dy > Math.abs(t.clientX - drag.x) && t.clientY > $('#tb').getBoundingClientRect().top - 8) { endDrag(); body.blur(); }
  }, { passive: true });
  scroller.addEventListener('touchend', endDrag, { passive: true });
  scroller.addEventListener('touchcancel', endDrag, { passive: true });
  $('#tb').addEventListener('touchstart', startDrag, { passive: true });
  $('#tb').addEventListener('touchmove', e => {
    if (!drag || document.activeElement !== body || e.touches.length !== 1) return;
    const t = e.touches[0], dy = t.clientY - drag.y;
    if (dy > 24 && dy > Math.abs(t.clientX - drag.x) * 1.5) { endDrag(); body.blur(); }
  }, { passive: true });
  $('#tb').addEventListener('touchend', endDrag, { passive: true });
  // the top bar has no room for the notebook's path, so it sits above the title
  $('#title').insertAdjacentHTML('beforebegin', '<div id="phcrumb"></div>');
  $('#phcrumb').addEventListener('click', crumbClick);
}

(async function boot() {
  store = await C.Store.open();
  hasSodium = await C.loadSodium();
  keyring = await store.getMeta('keyring');
  if (keyring && keyring.suite === 'xchacha20poly1305' && !hasSodium) {
    $('#locktext').textContent = 'The encryption library failed to load, so your notes can’t be opened right now. Reload to try again.'; return;
  }
  await devStatus();
  showLock(!keyring ? 'setup' : dev.stored ? 'device' : 'unlock');
})();
