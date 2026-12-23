---
title: Money that comes from nowhere
kind: js
topic: Domain
level: Medium
minutes: 30
read: fin-ledger, sc-s5-c1
summary: Build a double-entry ledger where every transfer sums to zero, in whole paise and without an overdraft.
---

## Story

Seema from finance closes the day of a small wallet app. The sum of all accounts should be 0, but there are 700 rupees too much. Nobody paid them in. Amit finds the reason. Raju had 300 rupees and tried to send 700 to Geeta. The code first gave Geeta the money, and only then it saw that Raju doesn't have enough. It stopped with an error, but Geeta's 700 rupees stayed. Seema also finds one paisa missing here and there, because 4.35 rupees became 434 paise. Money needs strict rules.

## Your task

The ledger has a list `entries`. An entry is `{ transferId, account, paise }`. The balance is the sum of all entries of an account. `"outside"` is the world outside of the app.

1. `toPaise(rupees)` returns whole paise: 4.35 becomes 435.
2. `transfer(id, from, to, paise)` adds two entries: minus for `from`, plus for `to`. Together they are 0.
3. Throw an error if `paise` isn't a whole number above 0.
4. Throw an error if `from` doesn't have enough money. Only `"outside"` may go below 0.
5. After an error, `entries` must be the same as before.

## Starter

```js
function toPaise(rupees) {
  // Fault: 4.35 * 100 is 434.99999999999994 in JavaScript.
  return Math.trunc(rupees * 100);
}

class Ledger {
  entries = [];

  balance(account) {
    let sum = 0;
    for (const entry of this.entries) {
      if (entry.account === account) sum += entry.paise;
    }
    return sum;
  }

  transfer(id, from, to, paise) {
    // This order hurt us. And any amount is accepted, also -500 or 10.5.
    this.entries.push({ transferId: id, account: to, paise: paise });

    if (from !== "outside" && this.balance(from) < paise) {
      throw new Error("Not enough money in " + from);
    }

    this.entries.push({ transferId: id, account: from, paise: -paise });
  }
}

const wallet = new Ledger();
wallet.transfer("t1", "outside", "Raju", toPaise(300));
try {
  wallet.transfer("t2", "Raju", "Geeta", toPaise(700));
} catch (error) {
  console.log("error:", error.message);
}
console.log("Raju:", wallet.balance("Raju"), "Geeta:", wallet.balance("Geeta"));
```

## Check

```js
const checkTotal = (ledger) => ledger.entries.reduce((sum, e) => sum + e.paise, 0);
const checkStart = () => {
  const ledger = new Ledger();
  ledger.transfer("t1", "outside", "Raju", 30000);
  return ledger;
};
const checkThrows = (fn) => { try { fn(); return false; } catch (e) { return true; } };

test("Rupees become whole paise, and no paisa is lost", () => {
  equal([4.35, 1.1, 19.99, 300, 0.07].map(toPaise), [435, 110, 1999, 30000, 7]);
});

test("A transfer moves the money", () => {
  const ledger = checkStart();
  ledger.transfer("t2", "Raju", "Geeta", 12550);
  equal([ledger.balance("Raju"), ledger.balance("Geeta"), ledger.balance("outside")], [17450, 12550, -30000], "The balances of Raju, Geeta and outside.");
});

test("Every transfer has two entries that sum to zero", () => {
  const ledger = checkStart();
  ledger.transfer("t2", "Raju", "Geeta", 100);
  for (const id of ["t1", "t2"]) {
    const both = ledger.entries.filter((e) => e.transferId === id);
    equal(both.length, 2, `Transfer ${id} needs two entries.`);
    equal(both[0].paise + both[1].paise, 0, `The sum of transfer ${id} is wrong.`);
  }
});

test("Too little money: an error, and nothing is written", () => {
  const ledger = checkStart();
  ok(checkThrows(() => ledger.transfer("t2", "Raju", "Geeta", 70000)), "Raju has only 30000 paise, but there was no error.");
  equal(ledger.balance("Geeta"), 0, "Geeta got money from a transfer that failed.");
  equal(ledger.entries.length, 2, "Only the two entries of the first transfer may be there.");
  equal(checkTotal(ledger), 0, "The sum of all entries must be 0.");
});

test("An account can be used down to exactly 0", () => {
  const ledger = checkStart();
  ledger.transfer("t2", "Raju", "Geeta", 30000);
  equal([ledger.balance("Raju"), ledger.balance("Geeta")], [0, 30000]);
});

test("Wrong amounts are refused and leave nothing behind", () => {
  for (const amount of [0, -500, 10.5, NaN, "100"]) {
    const ledger = checkStart();
    ok(checkThrows(() => ledger.transfer("t2", "Raju", "Geeta", amount)), `The amount ${JSON.stringify(amount)} was accepted.`);
    equal(ledger.entries.length, 2, `The amount ${JSON.stringify(amount)} left an entry behind.`);
  }
});
```

## Hint 1

Do all the checks first, and write only when everything is fine. Then an error can't leave half of a transfer behind.

## Hint 2

`Number.isInteger(value)` is `true` only for whole numbers. It is `false` for 10.5, for `NaN` and for the text "100". You still need a check that the amount is above 0.

## Hint 3

For `toPaise`, use `Math.round` and not `Math.trunc`. In `transfer`, the order is: check the amount, check the balance, then push both entries together with one `this.entries.push(a, b)`.

## Solution

```js
function toPaise(rupees) {
  return Math.round(rupees * 100);
}

class Ledger {
  entries = [];

  balance(account) {
    return this.entries
      .filter((entry) => entry.account === account)
      .reduce((sum, entry) => sum + entry.paise, 0);
  }

  transfer(id, from, to, paise) {
    // All checks first.
    if (!Number.isInteger(paise) || paise <= 0) {
      throw new Error("The amount must be a whole number above 0");
    }
    if (from !== "outside" && this.balance(from) < paise) {
      throw new Error("Not enough money in " + from);
    }

    // Then both entries together.
    this.entries.push(
      { transferId: id, account: from, paise: -paise },
      { transferId: id, account: to, paise: paise },
    );
  }
}
```

## Why it works

Double-entry means that money always moves from one place to another. It never appears and never disappears, so the sum of all entries is always 0. If it isn't, you know at once that there is a fault.

In a real system, both entries go into the database in one transaction: both are saved, or none. Two transfers at the same time could both see enough money, so you also need a lock or a version check on the account. Entries are never changed or deleted. A mistake is repaired with a new transfer in the other direction. In C#, use `decimal` or whole paise for money, never `double`. JavaScript has no `decimal`, so whole paise are the safe choice.

## Try next

Send the same transfer id two times, as a phone does after a bad connection. Make the ledger write it only once. This is called idempotency.
