---
title: The songs in the tin box
kind: js
topic: Data
level: Hard
minutes: 40
read: ds-sealed, ds-masks
summary: Guests put their song wishes into a box, and only the musicians may read them. But the owner of the box reads all of them. Shut each wish in the browser with real encryption, and find out what still leaks.
---

## Story

On Saturday, there's music in the yard. Shyam plays the guitar, and Lata sings. Guests may wish for songs. They write them on a page, and the page puts them into a list.

Gopal looks after the list. He only wants to see how many there are. But each wish is standing there, readable. So he calls across the yard: "Babu! For whom is the love song?"

Babu goes home at half past eight.

## Your task

Now the wishes get a real lock. Only Shyam and Lata may open them, each with their own key. You use the Web Crypto API, which is part of each modern browser. Write four functions:

1. **`seal(text, padlocks)`** shuts one wish for several readers. `padlocks` is a list of public keys.
   - Put the text onto a sheet of exactly 200 bytes, so that all the wishes have the same size. If the text is too long, throw an `Error`.
   - Make a **new** AES key and a **new** random number of 12 bytes for each wish.
   - Give back `{ sealed, iv, keyBoxes }`. There's one key box for each padlock, in the same order.
2. **`open(wish, privateKey)`** tries the key boxes, one after the other. It gives back the text. If no box fits, it throws an `Error`.
3. **`fingerprint(padlock)`** gives back the SHA-256 number of the public key, as 64 small hexadecimal characters. Take the key in the format `spki`.
4. **`send(text, padlocks, expected)`** compares the fingerprints first. `expected` is the list from the paper on the wall. Only if all of them are the same, it seals the text and puts the result into `BOX`. If not, it throws an `Error`, and nothing goes into the box.

Everything is `async`. This lab is for understanding the idea. For a real project, take a tested library.

## Starter

```js
// ---- Finished: the box and the keys ----
const BOX = [];                                    // Gopal can read everything in here

const RSA = { name: "RSA-OAEP", modulusLength: 2048,
  publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" };
const makePair = () => crypto.subtle.generateKey(RSA, true, ["wrapKey", "unwrapKey"]);

// ---- Your part ----
async function seal(text, padlocks) {
  const sealed = btoa(text);                       // Look: is this a lock?
  return { sealed, iv: new Uint8Array(12), keyBoxes: [] };
}

async function open(wish, privateKey) {
  return atob(wish.sealed);                        // Look: who needs a key here?
}

async function fingerprint(padlock) {
  return "00";
}

async function send(text, padlocks, expected) {
  BOX.push(await seal(text, padlocks));
}

// What does Gopal see?
const shyam = await makePair(), lata = await makePair();
await send("A love song", [shyam.publicKey, lata.publicKey], []);
console.log("Gopal sees:", BOX[0].sealed);
console.log("Gopal reads:", atob(BOX[0].sealed));
```

## Check

```js
const a = await makePair(), b = await makePair(), stranger = await makePair();
const both = [a.publicKey, b.publicKey];
const bytes = (x) => new Uint8Array(x.buffer ? x.buffer.slice(x.byteOffset, x.byteOffset + x.byteLength) : x);
const hex = (x) => [...bytes(x)].map((n) => n.toString(16).padStart(2, "0")).join("");
const fails = async (f) => { try { await f(); return false; } catch { return true; } };
const real = async (p) => hex(await crypto.subtle.digest("SHA-256", await crypto.subtle.exportKey("spki", p)));

test("Both musicians can read a wish", async () => {
  const w = await seal("Something slow, please 🎸", both);
  equal(w.keyBoxes.length, 2, "There must be one key box for each padlock.");
  equal(await open(w, a.privateKey), "Something slow, please 🎸", "The first reader must get the text back, without empty characters at the end.");
  equal(await open(w, b.privateKey), "Something slow, please 🎸", "The second reader has another key. So try all the boxes.");
});

test("Nobody else can read it", async () => {
  const w = await seal("Only for you", both);
  equal(await fails(() => open(w, stranger.privateKey)), true, "A stranger opened the wish with their own key. Without the right key, there must be an error.");
  const seen = typeof w.sealed === "string" ? w.sealed + atob(w.sealed) : new TextDecoder().decode(bytes(w.sealed));
  equal(seen.includes("Only for you"), false, "The text is still readable in the box. Another way of writing it isn't a lock.");
});

test("The same wish looks different each time", async () => {
  const x = await seal("Again!", both), y = await seal("Again!", both);
  equal(hex(x.iv) === hex(y.iv), false, "Take a new random number for each wish.");
  equal(hex(x.sealed) === hex(y.sealed), false, "Gopal sees that two guests wish for the same song. Use a new key and a new random number each time.");
});

test("All wishes have the same size", async () => {
  const x = await seal("Yes", both), y = await seal("No", both), z = await seal("ä".repeat(100), both);
  equal([x, y, z].map((w) => bytes(w.sealed).length), [216, 216, 216], "200 bytes for the sheet and 16 for the check that AES-GCM adds. If the sizes are different, Gopal can guess.");
  equal(await open(z, a.privateKey), "ä".repeat(100), "A sheet with exactly 200 bytes is allowed. One ä needs two bytes.");
});

test("A wish that's too long is refused", async () => {
  equal(await fails(() => seal("x".repeat(201), both)), true, "201 characters don't fit on the sheet. Say so, and don't cut the text without a word.");
  equal(await fails(() => seal("ä".repeat(101), both)), true, "Count the bytes, not the characters. 101 times ä are 202 bytes.");
});

test("A changed wish is noticed", async () => {
  const w = await seal("Not too loud", both);
  const changed = bytes(w.sealed); changed[3] ^= 1;
  equal(await fails(() => open({ ...w, sealed: changed }, a.privateKey)), true, "One bit was changed, and nobody noticed. AES-GCM does that for you.");
});

test("The fingerprint fits the padlock", async () => {
  equal(await fingerprint(a.publicKey), await real(a.publicKey), "SHA-256 of the public key in the format spki, as 64 small hexadecimal characters.");
});

test("A wrong padlock stops everything", async () => {
  const paper = [await real(a.publicKey), await real(b.publicKey)];
  const before = BOX.length;
  equal(await fails(() => send("Hello", [a.publicKey, stranger.publicKey], paper)), true, "Somebody has changed the second padlock. That isn't Lata's number on the paper.");
  equal(await fails(() => send("Hello", [...both, stranger.publicKey], paper)), true, "There's a third padlock, and it isn't on the paper. Somebody wants to read, too.");
  equal(BOX.length, before, "Nothing may go into the box if a padlock is wrong.");
  await send("Hello", both, paper);
  equal(BOX.length, before + 1, "With the right padlocks, the wish must be in the box.");
  equal(await open(BOX.pop(), b.privateKey), "Hello", "The wish in the box must be readable for Lata.");
});
```

## Hint 1

For the sheet: `new TextEncoder().encode(text)` gives you the bytes. Look at the length first. Then make `new Uint8Array(200)` and copy the bytes onto it with `set`. The rest stays zero. In `open`, you cut the zeros off again with `replace(/\0+$/, "")`.

## Hint 2

`crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"])` makes the small key. `encrypt` needs `{ name: "AES-GCM", iv }`. For each padlock, call `crypto.subtle.wrapKey("raw", smallKey, padlock, { name: "RSA-OAEP" })`. In `open`, `unwrapKey` throws an error if the box belongs to somebody else. So put `try` around it, and go on with the next box.

## Hint 3

For the fingerprint, you need `exportKey("spki", padlock)` and then `digest("SHA-256", …)`. In `send`, compare the **number** of padlocks, too. Otherwise somebody just adds a third one.

## Solution

```js
// ---- Finished: the box and the keys ----
const BOX = [];                                    // Gopal can read everything in here

const RSA = { name: "RSA-OAEP", modulusLength: 2048,
  publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" };
const makePair = () => crypto.subtle.generateKey(RSA, true, ["wrapKey", "unwrapKey"]);

async function seal(text, padlocks) {
  const written = new TextEncoder().encode(text);
  if (written.length > 200) throw new Error("This wish is too long");
  const sheet = new Uint8Array(200);
  sheet.set(written);

  const smallKey = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, smallKey, sheet);

  const keyBoxes = [];
  for (const padlock of padlocks)
    keyBoxes.push(await crypto.subtle.wrapKey("raw", smallKey, padlock, { name: "RSA-OAEP" }));
  return { sealed, iv, keyBoxes };
}

async function open(wish, privateKey) {
  for (const box of wish.keyBoxes) {
    let smallKey;
    try {
      smallKey = await crypto.subtle.unwrapKey(
        "raw", box, privateKey, { name: "RSA-OAEP" }, "AES-GCM", false, ["decrypt"]);
    } catch { continue; }                          // this box belongs to somebody else
    const sheet = await crypto.subtle.decrypt({ name: "AES-GCM", iv: wish.iv }, smallKey, wish.sealed);
    return new TextDecoder().decode(sheet).replace(/\0+$/, "");
  }
  throw new Error("No box fits this key");
}

async function fingerprint(padlock) {
  const hash = await crypto.subtle.digest("SHA-256", await crypto.subtle.exportKey("spki", padlock));
  return [...new Uint8Array(hash)].map((n) => n.toString(16).padStart(2, "0")).join("");
}

async function send(text, padlocks, expected) {
  const found = await Promise.all(padlocks.map(fingerprint));
  if (found.length !== expected.length || found.some((f, i) => f !== expected[i]))
    throw new Error("This isn't the right padlock");
  BOX.push(await seal(text, padlocks));
}

// What does Gopal see?
const shyam = await makePair(), lata = await makePair();
const padlocks = [shyam.publicKey, lata.publicKey];
await send("A love song", padlocks, await Promise.all(padlocks.map(fingerprint)));
console.log("Gopal sees:", BOX[0].sealed.byteLength, "bytes");
console.log("Lata reads:", await open(BOX[0], lata.privateKey));
```

## Why it works

Each wish has its own small key, and this key lies in two boxes. So the wish is only stored once, although two people can read it. A third musician only needs a third box.

`btoa` in the starter only looked like a secret. It's another way of writing the same thing, and everybody can turn it back. A lock always needs a key that somebody **doesn't** have.

The sheet of 200 bytes hides how long a wish is. The random number hides that two wishes are the same. And the fingerprint protects against somebody who changes the padlock and not the letter.

Gopal still sees something: how many wishes there are, and when each one comes. If only Babu is standing beside the box, that's already enough.

## Try next

Shyam stops on Monday, and Usha plays the violin from now on. Which wishes can she read, and which ones can't she? Write a function `share(wish, privateKey, newPadlock)` that adds a box for her. And think about it: what do you do if Shyam mustn't read any new wishes?
