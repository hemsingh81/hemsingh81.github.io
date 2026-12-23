/* The CV is locked with a password. A .lock file holds only encrypted bytes: salt (16), iv (12), then AES-GCM data.
   The key is made from the password (PBKDF2) and stays in this tab only. Made by assets/lock-cv.mjs. */
window.CVLock = (() => {
  const TIMES = 5000000, KEY = "cv-key", S = crypto.subtle, files = {};
  const saved = () => { try { return Uint8Array.from(JSON.parse(sessionStorage.getItem(KEY))); } catch (e) { return new Uint8Array(); } };
  const keep = (raw) => { try { sessionStorage.setItem(KEY, JSON.stringify([...new Uint8Array(raw)])); } catch (e) { /* private mode */ } };
  const make = async (word, salt) => S.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: TIMES }, await S.importKey("raw", new TextEncoder().encode(word), "PBKDF2", false, ["deriveBits"]), 256);
  // The content as an ArrayBuffer; null when the password is wrong or was not typed yet in this tab
  const open = async (url, word) => {
    if (!files[url]) { const r = await fetch(url, { cache: "no-cache" }); if (!r.ok) throw new Error(r.status); files[url] = new Uint8Array(await r.arrayBuffer()); }
    const f = files[url], raw = word == null ? saved() : await make(word, f.slice(0, 16));
    if (!raw.byteLength) return null;
    try {
      const out = await S.decrypt({ name: "AES-GCM", iv: f.slice(16, 28) }, await S.importKey("raw", raw, "AES-GCM", false, ["decrypt"]), f.slice(28));
      keep(raw); return out;
    } catch (e) { return null; }
  };
  const shut = () => { try { sessionStorage.removeItem(KEY); } catch (e) { /* private mode */ } };
  return { open, shut };
})();
