// Folio crypto + encrypted store.
// Key hierarchy (mirrors Notesnook's design):
//   password --Argon2id--> key-encryption key (KEK)
//   KEK wraps a random 256-bit data-encryption key (DEK)
//   every record is sealed separately with the DEK (XChaCha20-Poly1305, random 192-bit nonce,
//   record id bound as associated data so ciphertexts can't be swapped between records).
// Fallback suite when libsodium can't load: PBKDF2-SHA256 (600k) + AES-256-GCM via WebCrypto.
// No home-made primitives: libsodium (vendored, pinned) or the browser's WebCrypto only.

const te = new TextEncoder(), td = new TextDecoder();
export let sodium = null;

export async function loadSodium() {
  try {
    const m = await import('./vendor/libsodium-wrappers.mjs');
    await m.default.ready;
    sodium = m.default;
    return true;
  } catch (e) { console.warn('libsodium unavailable', e); return false; }
}

// Base64 for sealed records. Newer Safari has it built in, which is much faster when thousands of notes open at once.
export const b64e = typeof Uint8Array.prototype.toBase64 === 'function' ? u => u.toBase64()
  : u => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
export const b64d = typeof Uint8Array.fromBase64 === 'function' ? s => Uint8Array.fromBase64(s)
  : s => { const b = atob(s), n = b.length, u = new Uint8Array(n); for (let i = 0; i < n; i++) u[i] = b.charCodeAt(i); return u; };
export const rand = n => crypto.getRandomValues(new Uint8Array(n));
export const uid = () => b64e(rand(12)).replace(/[+/=]/g, c => ({ '+': '-', '/': '_', '=': '' }[c]));

// Argon2id cost: 3 passes, 128 MiB (stronger than libsodium's INTERACTIVE preset).
const ARGON = { alg: 'argon2id13', ops: 3, mem: 128 * 1024 * 1024 };
const PBKDF2 = { alg: 'pbkdf2-sha256', iter: 600000 };

// Key settings come from files that sync and backups carry, so a changed file could ask for a key that takes
// forever or runs out of memory. Only settings within these limits are used (Alcove itself writes ARGON and PBKDF2).
const MiB = 1024 * 1024;
const whole = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;
export const kdfOK = kdf => (kdf?.alg === ARGON.alg && whole(kdf.ops, 1, 10) && whole(kdf.mem, 8 * MiB, 512 * MiB))
  || (kdf?.alg === PBKDF2.alg && whole(kdf.iter, 100000, 5000000));

async function deriveKey(pw, salt, kdf) {
  if (!kdfOK(kdf)) throw new Error("This file's key settings aren't ones Alcove uses, so it wasn't opened.");
  if (kdf.alg === 'argon2id13') {
    if (!sodium) throw new Error('This data needs libsodium, which failed to load.');
    return sodium.crypto_pwhash(32, pw, salt, kdf.ops, kdf.mem, sodium.crypto_pwhash_ALG_ARGON2ID13);
  }
  const base = await crypto.subtle.importKey('raw', te.encode(pw), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: kdf.iter, hash: 'SHA-256' }, base, 256));
}

function wipe(u) { if (!u) return; if (sodium) sodium.memzero(u); else u.fill(0); }

// A Cipher holds one key and seals/opens byte arrays with associated data.
export async function makeCipher(suite, raw) {
  if (suite === 'xchacha20poly1305') {
    if (!sodium) throw new Error('This data needs libsodium, which failed to load.');
    const key = new Uint8Array(raw);
    return {
      suite,
      seal(pt, ad) { const n = sodium.randombytes_buf(24); return { n: b64e(n), c: b64e(sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(pt, ad, null, n, key)) }; },
      open(box, ad) { return sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(null, b64d(box.c), ad, b64d(box.n), key); },
      exportRaw() { return new Uint8Array(key); },
      wipe() { wipe(key); }
    };
  }
  // aes-256-gcm: key imported non-extractable so script can't read it back out.
  const k = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  const keep = new Uint8Array(raw); // needed only to re-wrap on password change
  return {
    suite,
    async seal(pt, ad) { const n = rand(12); return { n: b64e(n), c: b64e(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: n, additionalData: ad }, k, pt))) }; },
    async open(box, ad) { return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64d(box.n), additionalData: ad }, k, b64d(box.c))); },
    exportRaw() { return new Uint8Array(keep); },
    wipe() { keep.fill(0); }
  };
}

const WRAP_AD = te.encode('folio:keyring:v1');
const CHECK_AD = te.encode('folio:keyring-check:v1');
const VAULT_AD = te.encode('folio:vault-check:v1');

function preferred() { return sodium ? { suite: 'xchacha20poly1305', kdf: ARGON } : { suite: 'aes-256-gcm', kdf: PBKDF2 }; }
const kdfFor = suite => suite === 'xchacha20poly1305' ? ARGON : PBKDF2;

// Keyring: {v, suite, kdf, salt, wrap:{n,c}} — contains no plaintext, safe to store.
export async function createKeyring(pw) {
  const { suite, kdf } = preferred();
  const salt = rand(16);
  const kek = await deriveKey(pw, salt, kdf);
  const kc = await makeCipher(suite, kek); wipe(kek);
  const dek = rand(32);
  const wrap = await kc.seal(dek, WRAP_AD); kc.wipe();
  const cipher = await makeCipher(suite, dek); wipe(dek);
  return { keyring: { v: 1, suite, kdf, salt: b64e(salt), wrap }, cipher };
}

export async function openKeyring(keyring, pw) {
  const kek = await deriveKey(pw, b64d(keyring.salt), keyring.kdf);
  const kc = await makeCipher(keyring.suite, kek); wipe(kek);
  let dek;
  try { dek = await kc.open(keyring.wrap, WRAP_AD); }
  catch { throw new Error('Wrong password'); }
  finally { kc.wipe(); }
  const cipher = await makeCipher(keyring.suite, dek); wipe(dek);
  return cipher;
}

// Re-wrap the same DEK under a new password. Records don't need re-encrypting.
// Also adds a password to a keyring that had none (one kept by the device, below).
export async function rewrapKeyring(keyring, cipher, newPw) {
  const { nopw, ...rest } = keyring;
  // A new password always gets today's key settings, never ones read from the old file.
  const kdf = kdfFor(keyring.suite);
  const salt = rand(16);
  const kek = await deriveKey(newPw, salt, kdf);
  const kc = await makeCipher(keyring.suite, kek); wipe(kek);
  const dek = cipher.exportRaw();
  const wrap = await kc.seal(dek, WRAP_AD); wipe(dek); kc.wipe();
  return { ...rest, kdf, salt: b64e(salt), wrap };
}

// A keyring with no password yet: a new install keeps its DEK on the device instead (the Mac and iPhone apps seal it
// with the Secure Enclave, see DeviceKey.swift). check is 'ok' sealed with the DEK, so a key can be tested before use.
// A password can be added later with rewrapKeyring.
export function makeKeyCheck(cipher) { return cipher.seal(te.encode('ok'), CHECK_AD); }
export async function createDeviceKeyring() {
  const { suite } = preferred();
  const dek = rand(32);
  const cipher = await makeCipher(suite, dek); wipe(dek);
  const check = await cipher.seal(te.encode('ok'), CHECK_AD);
  return { keyring: { v: 1, suite, nopw: true, check }, cipher };
}
// Does this cipher hold the keyring's DEK? null when the keyring has no check to test against.
export async function keyFits(keyring, cipher) {
  if (!keyring?.check) return null;
  try { await cipher.open(keyring.check, CHECK_AD); return true; } catch { return false; }
}

// Private vault: a second password whose key additionally encrypts locked notes.
export async function createVault(pw) {
  const { suite, kdf } = preferred();
  const salt = rand(16);
  const k = await deriveKey(pw, salt, kdf);
  const vc = await makeCipher(suite, k); wipe(k);
  const check = await vc.seal(te.encode('ok'), VAULT_AD);
  return { meta: { suite, kdf, salt: b64e(salt), check }, cipher: vc };
}
export async function openVault(meta, pw) {
  const k = await deriveKey(pw, b64d(meta.salt), meta.kdf);
  const vc = await makeCipher(meta.suite, k); wipe(k);
  try { await vc.open(meta.check, VAULT_AD); } catch { vc.wipe(); throw new Error('Wrong vault password'); }
  return vc;
}

export const itemAD = id => te.encode('folio:item:' + id);
export const lockAD = id => te.encode('folio:locked:' + id);
// Shared notes: each one has its own key, made from a random 20-character share code and the salt kept in its file.
export const shareAD = sid => te.encode('folio:shared:' + sid);
export const sharePrefs = () => preferred();
// Only the settings Folio itself writes are accepted, so a changed file can't ask for an absurdly slow key.
export const shareParamsOK = (suite, kdf) => (suite === 'xchacha20poly1305' && kdf?.alg === ARGON.alg && kdf.ops === ARGON.ops && kdf.mem === ARGON.mem)
  || (suite === 'aes-256-gcm' && kdf?.alg === PBKDF2.alg && kdf.iter === PBKDF2.iter);
export async function codeKey(code, saltB64, kdf) { return deriveKey(code, b64d(saltB64), kdf); }
export async function sealJSON(cipher, obj, ad) { return cipher.seal(te.encode(JSON.stringify(obj)), ad); }
export async function openJSON(cipher, box, ad) { return JSON.parse(td.decode(await cipher.open(box, ad))); }

// SHA-256 of data that arrives in pieces, such as a backup too large to hold at once.
export function sha256() {
  if (sodium?.crypto_hash_sha256_init) {
    const state = sodium.crypto_hash_sha256_init();
    return { add: u => sodium.crypto_hash_sha256_update(state, u), done: async () => sodium.crypto_hash_sha256_final(state) };
  }
  const parts = [];
  return { add: u => { parts.push(u); }, done: async () => new Uint8Array(await crypto.subtle.digest('SHA-256', await new Blob(parts).arrayBuffer())) };
}

// ---------- storage: IndexedDB, falling back to memory ----------
// Both kinds of storage can list ids and read some records at a time:
//   ids()        every record's id, oldest first, or null when an older app can't do it
//   some(ids)    the records for the first few of ids, in order (null for one that's gone): as many as fit a batch
export class Store {
  constructor(db) { this.db = db; this.mem = db ? null : { meta: new Map(), items: new Map() }; }
  static async open() {
    const h = globalThis.webkit?.messageHandlers?.folioStore;
    if (h) return new NativeStore(h);
    try {
      const db = await new Promise((res, rej) => {
        const r = indexedDB.open('folio', 1);
        r.onupgradeneeded = () => { r.result.createObjectStore('meta'); r.result.createObjectStore('items', { keyPath: 'id' }); };
        r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
        setTimeout(() => rej(new Error('IndexedDB timed out')), 4000);
      });
      try { await navigator.storage?.persist?.(); } catch {}
      return new Store(db);
    } catch (e) { console.warn('IndexedDB unavailable, using memory', e); return new Store(null); }
  }
  get persistent() { return !!this.db; }
  _tx(store, mode, fn) {
    return new Promise((res, rej) => {
      const t = this.db.transaction(store, mode); const s = t.objectStore(store);
      let out; const r = fn(s); if (r) r.onsuccess = () => { out = r.result; };
      t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
    });
  }
  async getMeta(k) { return this.db ? this._tx('meta', 'readonly', s => s.get(k)) : this.mem.meta.get(k); }
  async setMeta(k, v) { return this.db ? this._tx('meta', 'readwrite', s => s.put(v, k)) : this.mem.meta.set(k, v); }
  async all() { return this.db ? this._tx('items', 'readonly', s => s.getAll()) : [...this.mem.items.values()]; }
  async ids() { return this.db ? this._tx('items', 'readonly', s => s.getAllKeys()) : [...this.mem.items.keys()]; }
  async some(ids) {
    if (!this.db) return ids.map(id => this.mem.items.get(id) || null);
    return Promise.all(ids.slice(0, 40).map(id => this._tx('items', 'readonly', s => s.get(id)).then(r => r || null)));
  }
  async replaceLocked(id, nonce, records) {
    if (!this.db) {
      if (this.mem.items.get(id)?.n !== nonce) throw Error('Note changed.');
      const next = new Map(this.mem.items);
      for (const row of records) next.set(row.id, row);
      this.mem.items = next;
      return;
    }
    await this._tx('items', 'readwrite', s => {
      const read = s.get(id);
      read.onsuccess = () => {
        try {
          if (read.result?.n !== nonce) return s.transaction.abort();
          for (const row of records) row.id === id ? s.put(row) : s.add(row);
        } catch { s.transaction.abort(); }
      };
    });
  }
  async put(rec) { return this.db ? this._tx('items', 'readwrite', s => s.put(rec)) : this.mem.items.set(rec.id, rec); }
  async del(id) { return this.db ? this._tx('items', 'readwrite', s => s.delete(id)) : this.mem.items.delete(id); }
  async wipe() {
    if (!this.db) { this.mem.meta.clear(); this.mem.items.clear(); return; }
    await this._tx('items', 'readwrite', s => s.clear()); await this._tx('meta', 'readwrite', s => s.clear());
  }
}

// ---------- storage in the Mac app: a SQLite file the app keeps, holding the same sealed records ----------
class NativeStore {
  constructor(h) { this.h = h; }
  get persistent() { return true; }
  get native() { return true; }
  _c(op, a = {}) { return this.h.postMessage({ op, ...a }); }
  async getMeta(k) { const v = await this._c('getMeta', { k }); return v == null ? undefined : JSON.parse(v); }
  async setMeta(k, v) { await this._c('setMeta', { k, v: JSON.stringify(v) }); }
  async all() { return ((await this._c('all')) || []).map(x => JSON.parse(x)); }
  async ids() {
    try { return await this._c('ids'); }
    catch (e) { if (/Unknown store call/.test(e?.message || e)) return null; throw e; }
  }
  async some(ids) { return (await this._c('some', { ids: ids.slice(0, 1000) })).map(x => x == null ? null : JSON.parse(x)); }
  async replaceLocked(id, nonce, records) {
    const rows = records.map(r => ({id:r.id, rec:JSON.stringify(r)}));
    if (await this._c('replaceLocked', {id, nonce, rows}) !== true) throw Error('Vault save failed.');
  }
  async put(rec) { await this._c('put', { id: rec.id, rec: JSON.stringify(rec) }); }
  async del(id) { await this._c('del', { id }); }
  async wipe() { await this._c('wipe'); }
}
