---
title: A real token, but not for this API
kind: js
topic: Security
level: Medium
minutes: 25
read: sec-tokens, sec-oauth-flows
summary: Check the issuer, audience, expiry and scope of a token, and choose between 401 and 403.
---

## Story

Sanjay checks the payment API before the big launch. The API gets a token with each call. A token is like an entry ticket with small facts on it, called claims. A library already checks the signature, so nobody can change a token. But Sanjay sends a token from the test system, and the API opens the door. He sends one from last week, and it works too. In the code he finds a line that is switched off, with a comment: "This refused every token, nobody knows why." A real ticket is not enough. It must be for this show, and for today.

## Your task

Repair `checkToken(claims, api, nowMs)`. It returns only a number.

1. Return 401 if `claims.iss` isn't exactly `api.issuer`.
2. Return 401 if `api.audience` isn't in `claims.aud`. This can be one text or a list of texts. Compare the full text.
3. Return 401 if the token is expired or has no `exp`. `exp` is in seconds, but `nowMs` is in milliseconds. A token is expired when now is equal to `exp` or later.
4. Return 403 if `api.scope` isn't one of the scopes in `claims.scope`, a text with spaces between the scopes. It can be missing.
5. Return 200 if all is fine.

## Starter

```js
// The signature is already checked by a library.
function checkToken(claims, api, nowMs) {
  // Is the token from our login server?
  if (!claims.iss) return 401;

  // Is the token for this API?
  if (!claims.aud.includes(api.audience)) return 401;

  // Switched off. This refused every token, nobody knows why.
  // if (claims.exp < nowMs) return 401;

  // May the caller do this?
  if (!claims.scope.includes(api.scope)) return 401;

  return 200;
}

const paymentApi = { issuer: "https://login.example.com", audience: "payments", scope: "payments.read" };
const now = Date.UTC(2026, 11, 23, 10, 0, 0);

const goodToken = {
  iss: "https://login.example.com",
  aud: "payments",
  exp: now / 1000 + 600, // 10 more minutes
  scope: "profile payments.read",
};
console.log("good token:", checkToken(goodToken, paymentApi, now));
console.log("token from last week:", checkToken({ ...goodToken, exp: now / 1000 - 604800 }, paymentApi, now));
```

## Check

```js
const checkApi = { issuer: "https://login.example.com", audience: "payments", scope: "payments.read" };
const checkNow = Date.UTC(2026, 11, 23, 10, 0, 0);
const checkSend = (change = {}) => checkToken({
  iss: "https://login.example.com", aud: "payments", exp: checkNow / 1000 + 600, scope: "profile payments.read", ...change,
}, checkApi, checkNow);

test("A good token gets 200", () => {
  equal(checkSend(), 200, "Everything in this token is right.");
  equal(checkSend({ scope: "payments.read" }), 200, "One single scope is fine.");
});

test("A token from another login server gets 401", () => {
  equal(checkSend({ iss: "https://login-test.example.com" }), 401, "This token is from the test system.");
  equal(checkSend({ iss: undefined }), 401, "This token has no issuer.");
});

test("A token for another API gets 401", () => {
  equal(checkSend({ aud: "orders" }), 401, "This token is for the orders API.");
  equal(checkSend({ aud: "payments-test" }), 401, "\"payments-test\" is another API, the name only looks similar.");
  equal(checkSend({ aud: undefined }), 401, "This token has no audience.");
});

test("The audience can also be a list", () => {
  equal(checkSend({ aud: ["orders", "payments"] }), 200, "\"payments\" is in the list.");
  equal(checkSend({ aud: ["orders", "payments-test"] }), 401, "\"payments\" isn't in the list.");
});

test("An expired token gets 401", () => {
  equal(checkSend({ exp: checkNow / 1000 - 1 }), 401, "This token expired one second ago.");
  equal(checkSend({ exp: checkNow / 1000 }), 401, "This token expires exactly now.");
  equal(checkSend({ exp: checkNow / 1000 + 1 }), 200, "This token is good for one more second.");
  equal(checkSend({ exp: undefined }), 401, "A token without an end must not be good for ever.");
});

test("A good token without the right scope gets 403", () => {
  equal(checkSend({ scope: "profile" }), 403, "We know the caller, but the scope is missing.");
  equal(checkSend({ scope: "payments.read.summary" }), 403, "\"payments.read.summary\" is another scope.");
  equal(checkSend({ scope: undefined }), 403, "This token has no scope claim at all.");
});
```

## Hint 1

`includes` has two meanings in JavaScript. On a text, it looks for a part of the text. On a list, it looks for one whole item. You want the second one, for the audience and for the scope.

## Hint 2

Why did the old line refuse every token? `Date.now()` in JavaScript gives milliseconds, but `exp` is in seconds. So `exp` always looked much smaller than now. Bring both to the same unit first.

## Hint 3

Make lists. For the audience: `const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];`. For the scope: `const scopes = (claims.scope ?? "").split(" ");`. For the time: `if (!claims.exp || claims.exp * 1000 <= nowMs) return 401;`.

## Solution

```js
function checkToken(claims, api, nowMs) {
  // From our login server?
  if (claims.iss !== api.issuer) return 401;

  // For this API? The claim can be one text or a list.
  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!audiences.includes(api.audience)) return 401;

  // Still good? exp is in seconds, the clock is in milliseconds.
  if (!claims.exp || claims.exp * 1000 <= nowMs) return 401;

  // May the caller do this?
  const scopes = (claims.scope ?? "").split(" ");
  if (!scopes.includes(api.scope)) return 403;

  return 200;
}
```

## Why it works

The signature only says that the token is real and unchanged. The claims say who made it, for which API, until when, and for what. If you skip the audience, a token for a small test API also opens your payment API.

401 means, "I can't accept this token, please sign in again." 403 means, "I know you, but you may not do this." A new sign-in helps with a 401, but not with a 403.

In a real .NET API, don't write this yourself. The JWT bearer middleware checks the issuer, audience and expiry when you configure it, and policies check the scope. Some login servers use another name for the scope claim, such as `scp`. This lab shows what you must switch on, and never switch off.

## Try next

Two servers never have exactly the same time. Allow 60 seconds of difference for `exp`. Then check a token that expired 30 seconds ago and one that expired 90 seconds ago.
