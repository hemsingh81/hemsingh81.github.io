---
title: Is this message really from our payment partner?
kind: js
topic: Security
level: Medium
minutes: 30
read: sec-owasp-web-api, fin-payments
summary: Check the signature and the age of a webhook, on exactly the text that arrived.
---

## Story

When a payment is complete, the payment partner calls an address of our shop: "Order 812 is paid." Such a call is a webhook. Anybody on the internet can call this address too. So the partner adds a signature, made with a secret that only the partner and we know.

Vivek checks this signature, and it works in the test. In real life, some good messages are refused, always with amounts like 500.00. And Shweta from security has a second question: "If somebody copies a real message and sends it again next month, what do we do?" Today, we accept it. Please repair both.

## Your task

Repair `isFromPartner(message, { secret, now })`. It returns `true` or `false`, and never throws an error. A message is `{ body, timestamp, signature }`, all three are texts.

1. The partner signs this text: `timestamp`, a dot, and the `body` exactly as it was sent. `sign(secret, text)` is ready and gives the same kind of signature.
2. Refuse a message that is older than 300 seconds. `timestamp` is in seconds, `now()` gives milliseconds.
3. A missing, too short or too long signature gives `false`.
4. Compare in a safe way: look at all letters, also after the first difference. No check can see this, so read "Why it works".

## Starter

```js
// Ready to use: HMAC-SHA256 as a text of 64 letters and numbers
async function sign(secret, text) {
  const bytes = (t) => new TextEncoder().encode(t);
  const key = await crypto.subtle.importKey("raw", bytes(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const result = await crypto.subtle.sign("HMAC", key, bytes(text));
  return [...new Uint8Array(result)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function isFromPartner({ body, timestamp, signature }, { secret, now }) {
  // Work here: which text did the partner sign?
  const payment = JSON.parse(body);
  const expected = await sign(secret, `${timestamp}.${JSON.stringify(payment)}`);

  // Work here too
  return signature === expected;
}
```

## Check

```js
// The partner's side. It has its own code for the signature.
const sharedSecret = "only-for-this-lab", clockMs = 1800000000000, clockSeconds = clockMs / 1000;
async function partnerSends(body, secondsAgo = 0, withSecret = sharedSecret) {
  const timestamp = String(clockSeconds - secondsAgo), text = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", text.encode(withSecret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, text.encode(timestamp + "." + body)));
  return { body, timestamp, signature: Array.from(mac, (b) => b.toString(16).padStart(2, "0")).join("") };
}
const askShop = async (message) => {
  try { return await isFromPartner(message, { secret: sharedSecret, now: () => clockMs }); } catch (error) { return "threw an error: " + error.message; }
};

test("Accepts a real message", async () => {
  equal(await askShop(await partnerSends('{"order":812,"amount":499}')), true, "This message is from the partner:");
});

test("Accepts a real message with spaces, new lines and 500.00", async () => {
  equal(await askShop(await partnerSends('{ "order": 812, "amount": 500.00 }')), true, "The amount is written as 500.00:");
  equal(await askShop(await partnerSends('{\n  "order": 812,\n  "shop": "Caf\\u00e9"\n}\n')), true, "The body has several lines:");
});

test("Refuses a message that somebody changed or made", async () => {
  const real = await partnerSends('{"order":812,"amount":499}');
  equal(await askShop({ ...real, body: '{"order":813,"amount":499}' }), false, "The order number was changed after the signature:");
  equal(await askShop(await partnerSends('{"order":812,"amount":499}', 0, "a-wrong-secret")), false, "The signature was made with another secret:");
});

test("Refuses an old message", async () => {
  equal(await askShop(await partnerSends('{"order":812}', 240)), true, "The message is 240 seconds old:");
  equal(await askShop(await partnerSends('{"order":812}', 360)), false, "The message is 360 seconds old:");
});

test("Refuses an old message that got a new time", async () => {
  const old = await partnerSends('{"order":812}', 86400);
  equal(await askShop({ ...old, timestamp: String(clockSeconds) }), false, "Somebody took a message from yesterday and wrote the time of now on it:");
});

test("Refuses a missing, short or long signature without an error", async () => {
  const real = await partnerSends('{"order":812}');
  const wrong = { "no signature": undefined, "an empty text": "", "the first 10 letters": real.signature.slice(0, 10), "two letters too many": real.signature + "00", "64 zeros": "0".repeat(64) };
  for (const [name, signature] of Object.entries(wrong)) equal(await askShop({ ...real, signature }), false, `The signature is ${name}:`);
});
```

## Hint 1

Print `JSON.stringify(JSON.parse('{ "amount": 500.00 }'))`. Is it still the same text? For a signature, one missing space makes a completely different result.

## Hint 2

Don't read the JSON before the signature is right. Sign `${timestamp}.${body}`. The age in seconds is `now() / 1000 - Number(timestamp)`. For the safe comparison, start with a check of the length.

## Hint 3

The comparison: `let different = 0;`, then for each position `different |= a.charCodeAt(i) ^ b.charCodeAt(i);`, and at the end `return different === 0;`. The sign `^` gives 0 only for two equal letters. Before the loop: `if (typeof a !== "string" || a.length !== b.length) return false;`.

## Solution

```js
async function sign(secret, text) {
  const bytes = (t) => new TextEncoder().encode(t);
  const key = await crypto.subtle.importKey("raw", bytes(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const result = await crypto.subtle.sign("HMAC", key, bytes(text));
  return [...new Uint8Array(result)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Always looks at all letters, so the time says nothing about the place of the difference
function sameText(given, expected) {
  if (typeof given !== "string" || given.length !== expected.length) return false;
  let different = 0;
  for (let i = 0; i < expected.length; i++) different |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  return different === 0;
}

async function isFromPartner({ body, timestamp, signature }, { secret, now }) {
  // The text exactly as it arrived. The timestamp is signed too, so nobody can change it.
  const expected = await sign(secret, `${timestamp}.${body}`);
  if (!sameText(signature, expected)) return false;

  const ageInSeconds = now() / 1000 - Number(timestamp);
  return ageInSeconds <= 300;
}
```

## Why it works

A signature protects letters, not meaning. `500.00` and `500` are the same amount, but not the same text. So keep the raw body, check it, and read the JSON only after that. In ASP.NET Core, read the body before model binding changes it into an object.

The time is inside the signature, so an old message can't look new. A copy within the 300 seconds is still possible. Save the id of each message and ignore the second one.

`===` may stop at the first difference, and this tiny time can say how many letters are right. In .NET, use `CryptographicOperations.FixedTimeEquals`. In the browser and Node, `crypto.subtle.verify` compares for you.

Each partner has its own rules for the signed text. Read their current docs.

## Try next

The secret must change without a break. For one day, both the old and the new secret are good. Accept a list of secrets, and think about when to remove the old one.
