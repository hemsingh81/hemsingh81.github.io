---
title: Three friends and one lost paisa
kind: js
topic: Domain
level: Easy
minutes: 20
read: fin-ledger, fin-payments
summary: Split a bill so that the parts always give exactly the whole amount again.
---

## Story

Sonu, Babu and Lata eat together. The bill is 100 rupees, and an app splits it. Each of them pays 33.33 rupees. The restaurant gets 99.99. One paisa is missing.

"One paisa? Nobody cares," says Rohan, who wrote the code. Seema from finance does care. Every night, a program compares the bills with the payments. Today it shows 40,000 differences, each of one paisa. Somewhere in this long list is one real mistake of 9,000 rupees, and nobody can find it. The app must not lose money, and it must not invent money.

## Your task

All amounts inside the program are whole paise. 100 rupees are 10,000 paise.

1. Repair `toPaise(rupees)`. It must give the right whole number for every price with two decimals, such as `19.99`.
2. Repair `splitBill(totalPaise, shares)`. `[1, 1, 1]` means three equal parts. `[2, 1]` means that the first person pays double. Return a list of whole paise, one number for each person.
3. First round every part down. Then give the paise that are left, one by one, starting with the first person. A person with share `0` pays nothing.

## Starter

```js
function toPaise(rupees) {
  // Work here
  return Math.floor(rupees * 100);
}

function splitBill(totalPaise, shares) {
  const all = shares.reduce((sum, share) => sum + share, 0);
  // Work here too
  return shares.map((share) => Math.round((totalPaise * share) / all));
}

const parts = splitBill(toPaise(100), [1, 1, 1]);
console.log("parts:", parts);
console.log("together:", parts.reduce((sum, part) => sum + part, 0), "of 10000");
console.log("19.99 rupees:", toPaise(19.99), "paise");
console.log("two people, 5 paise:", splitBill(5, [1, 1]));
```

## Check

```js
const checkSum = (list) => list.reduce((sum, n) => sum + n, 0);

test("Changes rupees to the right number of paise", () => {
  for (const [rupees, paise] of [[100, 10000], [19.99, 1999], [4.35, 435], [0.07, 7], [1.15, 115], [0, 0]]) {
    equal(toPaise(rupees), paise, `${rupees} rupees.`);
  }
});

test("Three friends pay exactly 100 rupees together", () => {
  equal(splitBill(10000, [1, 1, 1]), [3334, 3333, 3333], "The first person pays the paisa that is left.");
});

test("Never loses money and never invents money", () => {
  for (const total of [0, 1, 5, 99, 100, 12345, 999999]) {
    for (const shares of [[1], [1, 1], [1, 1, 1], [1, 1, 1, 1, 1, 1, 1], [3, 2, 1], [5, 0, 2]]) {
      const parts = splitBill(total, shares);
      ok(parts.every((p) => Number.isInteger(p) && p >= 0), `${total} paise with shares ${shares}: every part must be a whole number, 0 or more. Got ${parts}.`);
      equal(checkSum(parts), total, `${total} paise with shares ${shares}. The sum of the parts is wrong.`);
    }
  }
});

test("The paise that are left go to different people", () => {
  equal(splitBill(5, [1, 1, 1]), [2, 2, 1], "Two paise are left, so two people get one each.");
  equal(splitBill(1000, [1, 1, 1, 1, 1, 1]), [167, 167, 167, 167, 166, 166], "Four paise are left.");
});

test("Works with different shares", () => {
  equal(splitBill(9000, [2, 1]), [6000, 3000], "The first person pays double.");
  equal(splitBill(100, [2, 1]), [67, 33]);
  equal(splitBill(100, [71, 29]), [71, 29], "Here nothing is left to give away. If your result is different, look at the order of * and /.");
});

test("A person with share 0 pays nothing", () => {
  equal(splitBill(101, [0, 1, 1]), [0, 51, 50], "The first person didn't eat, so the extra paisa goes to the next one.");
});
```

## Hint 1

Print `19.99 * 100`. The computer can't keep most decimal numbers exactly, so the result is a little too small. Which rounding helps here?

## Hint 2

Two steps. First `Math.floor` for each part. Now the sum is too small or right, but never too big. Then count what is left: the total minus the sum of the parts.

## Hint 3

`let left = totalPaise - parts.reduce((sum, part) => sum + part, 0);`. Then go through the people: `if (left > 0 && shares[i] > 0) { parts[i]++; left--; }`. In the first step, multiply before you divide: `totalPaise * share / all`.

## Solution

```js
function toPaise(rupees) {
  // 19.99 * 100 is a little less than 1999, so round to the nearest number
  return Math.round(rupees * 100);
}

function splitBill(totalPaise, shares) {
  const all = shares.reduce((sum, share) => sum + share, 0);
  const parts = shares.map((share) => Math.floor((totalPaise * share) / all));

  let left = totalPaise - parts.reduce((sum, part) => sum + part, 0);
  for (let i = 0; i < parts.length && left > 0; i++) {
    if (shares[i] === 0) continue; // this person pays nothing
    parts[i]++;
    left--;
  }
  return parts;
}
```

## Why it works

Rounding each part alone can't work, because no part knows the others. So we round down, count what is left, and give it away with a clear rule. The number of paise left is always smaller than the number of people who pay. So one round is enough.

The rule can be different, for example "the largest rest first". It is only important that it is written down and always gives the same result.

In C#, use `decimal` for money, or whole paise in a `long`. Never use `double`. The same problem comes back with tax on each line of a bill, with a discount for a whole basket, and with monthly payments. Rounding needs an owner: one place in the code that does it.

## Try next

Split a refund of -10,000 paise. Watch what `Math.floor` does with a number below 0. How do you make sure that everybody gets back exactly what they paid?
