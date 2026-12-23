---
title: Paid twice for one dinner
kind: js
topic: Architecture
level: Medium
minutes: 25
read: services-resilience, arch-resilience, messaging-delivery
summary: Use an idempotency key so that a repeated payment call takes the money only once.
---

## Story

Raju ordered dinner for ₹450. The app was slow, so he pressed "Pay" two times. His bank took the money twice. Kavya in customer support gets twenty such calls each day.

The developers did use an idempotency key. This is an id for one payment, made by the app and sent again with each repeat. The server remembers the key and its answer. It works when the second call comes a minute later. But Raju's two calls came together. Both looked into the list, both found nothing, and both took the money.

Please close this hole. Money must move only once.

## Your task

Repair `createPayments(charge)`. `charge(amount)` really takes the money and returns a promise with a receipt.

1. `pay(key, amount)` charges once for each key. A repeat gets the same receipt.
2. When two calls with the same key come together, charge once. Both get the receipt.
3. The same key with a **different** amount is a mistake. Throw an error and don't charge.
4. If `charge` throws an error, no money was taken. The caller gets the error, and the same key may try again.

## Starter

```js
function createPayments(charge) {
  const done = new Map();   // key -> what we remember about this payment

  return {
    async pay(key, amount) {
      // FAULT: nobody looks at the amount
      if (done.has(key)) return done.get(key).receipt;

      // FAULT: while we wait for the bank, a second call with this key comes to this line too
      const receipt = await charge(amount);

      done.set(key, { amount, receipt });
      return receipt;
    },
  };
}
```

## Check

```js
// A bank that writes down each charge. It can say no to the first charges.
function bankSetup(refuse = 0) {
  const s = { charges: [], tries: 0 };
  s.payments = createPayments(async (amount) => {
    const n = ++s.tries;
    await wait(4);
    if (n <= refuse) throw new Error("Bank said no");
    s.charges.push(amount);
    return { receiptNo: s.charges.length, amount };
  });
  // Gives the receipt or the error text, but doesn't wait for ever
  s.pay = (key, amount) => Promise.race([s.payments.pay(key, amount).catch((error) => "ERROR " + error.message), wait(150).then(() => "still waiting")]);
  return s;
}

test("A repeat gets the same receipt and costs nothing", async () => {
  const s = bankSetup();
  equal(await s.pay("raju-1", 450), { receiptNo: 1, amount: 450 }, "The first call must pay.");
  equal(await s.pay("raju-1", 450), { receiptNo: 1, amount: 450 }, "The repeat must get the first receipt.");
  equal(s.charges, [450], "The money that the bank took:");
});

test("Two calls at the same moment take the money once", async () => {
  const s = bankSetup();
  const [one, two] = await Promise.all([s.pay("raju-1", 450), s.pay("raju-1", 450)]);
  equal(s.charges, [450], "The money that the bank took:");
  equal([one, two], [{ receiptNo: 1, amount: 450 }, { receiptNo: 1, amount: 450 }], "Both calls must get the same receipt.");
});

test("Different keys are different payments", async () => {
  const s = bankSetup();
  await Promise.all([s.pay("raju-1", 450), s.pay("raju-2", 450), s.pay("geeta-1", 120)]);
  equal([...s.charges].sort((a, b) => a - b), [120, 450, 450], "Two equal dinners with two keys must be paid two times. The money that the bank took:");
});

test("Refuses the same key with a different amount", async () => {
  const s = bankSetup();
  await s.pay("raju-1", 450);
  const answer = await s.pay("raju-1", 900);
  ok(typeof answer === "string" && answer.startsWith("ERROR"), "The caller must get an error. An old receipt for ₹450 would hide the mistake.");
  equal(s.charges, [450], "The money that the bank took:");
});

test("Can try again after the bank said no", async () => {
  const s = bankSetup(1);
  equal(await Promise.all([s.pay("raju-1", 450), s.pay("raju-1", 450)]), ["ERROR Bank said no", "ERROR Bank said no"], "Both calls must get the error.");
  equal(s.tries, 1, "Two calls together must ask the bank only once. Number of questions:");
  await wait(2);
  equal(await s.pay("raju-1", 450), { receiptNo: 1, amount: 450 }, "The second try with the same key must work.");
  equal(s.charges, [450], "The money that the bank took:");
});
```

## Hint 1

The hole is the time between "I looked" and "I wrote it down". Write something into the map **before** you wait for the bank. What can you write when you don't have the receipt yet?

## Hint 2

You have the promise. Save `{ amount, receipt: promise }` at once, without `await` before it. A second caller can wait for the same promise.

## Hint 3

First look up the key. If it is there and the amount is different, throw an error. If the amount is the same, return the saved promise. If it isn't there, start `charge`, save the promise, then `await` it in a `try`. In `catch`, delete the key and throw the error again.

## Solution

```js
function createPayments(charge) {
  const payments = new Map(); // key -> { amount, receipt: a promise }

  return {
    async pay(key, amount) {
      const known = payments.get(key);
      if (known) {
        if (known.amount !== amount) throw new Error("This key was used for another amount");
        return known.receipt; // ready, or still on its way
      }

      const receipt = charge(amount);
      payments.set(key, { amount, receipt }); // before any await
      try {
        return await receipt;
      } catch (error) {
        payments.delete(key); // no money was taken, so a new try is fine
        throw error;
      }
    },
  };
}
```

## Why it works

Now the key is saved before the money moves. The second call always finds it.

With several servers, a `Map` isn't enough. Use a database table with a **unique** index on the key. First insert the key with the state "started". Only one server can do this; the other gets an error from the database and waits or answers 409. Then charge, and save the receipt in the same row. Payment companies such as Stripe also accept an idempotency key, so send yours on to them.

One case stays difficult: a timeout from the bank. Then you don't know if the money moved. Don't delete the key. Ask the bank for the status first.

## Try next

Let `charge` throw an error with the name "TimeoutError". Keep the key in this case and answer "Please wait, we are checking". Watch that no second charge is possible.
