---
title: Asha was cheaper, but Raju sold first
kind: js
topic: Domain
level: Hard
minutes: 30
read: fin-matching-engine, fin-trading-anatomy
summary: Bring buyers and sellers together in a fair way, with the best price first and then the earliest order.
---

## Story

Vivek builds an online market for wheat. Farmers sell and mills buy, in whole bags. Asha calls: "I asked for 2,000 rupees a bag. Raju asked for 2,050. A mill bought from Raju, only because he came earlier. Why?" The mill isn't happy either. It paid too much.

Vivek finds more. A mill wanted 50 bags and got 10, because the program stopped after the first seller. Every market needs a rule that all people know. The usual one is called price-time priority: the best price comes first. If two prices are equal, the earlier order comes first.

## Your task

Repair `createBook()`. An order is `{ id, side, price, qty }`. `side` is `"buy"` or `"sell"`. A buyer pays at most `price`, a seller takes at least `price`.

1. `add(order)` trades with the waiting orders of the other side, as long as the prices fit. The best price for the new order comes first: the lowest seller, or the highest buyer. At the same price, the order that was added first wins.
2. The price of a trade is the price of the order that was waiting. `add` returns all trades in order: `{ buyId, sellId, price, qty }`. No trade gives `[]`.
3. One order can trade with many others. What is left of the new order waits. A waiting order that sold only a part keeps its place.
4. `cancel(id)` removes a waiting order and returns `true`. If this order isn't waiting (any more), it returns `false`.

## Starter

```js
function createBook() {
  const waiting = []; // all orders that wait, in the order of their arrival

  function fits(a, b) {
    if (a.side === b.side) return false;
    const buy = a.side === "buy" ? a : b;
    const sell = a.side === "buy" ? b : a;
    return buy.price >= sell.price;
  }

  function add(order) {
    // Work here: which waiting order comes first?
    const i = waiting.findIndex((other) => fits(order, other));
    if (i === -1) {
      waiting.push(order);
      return [];
    }

    // Work here too: the trade
    const [other] = waiting.splice(i, 1);
    return [{
      buyId: order.side === "buy" ? order.id : other.id,
      sellId: order.side === "sell" ? order.id : other.id,
      price: order.price,
      qty: Math.min(order.qty, other.qty),
    }];
  }

  function cancel(id) {
    return false; // not finished
  }

  return { add, cancel };
}

const market = createBook();
market.add({ id: "raju", side: "sell", price: 2050, qty: 10 });
market.add({ id: "asha", side: "sell", price: 2000, qty: 30 });
console.log(market.add({ id: "mill", side: "buy", price: 2100, qty: 50 }));
```

## Check

```js
// "sell a 100 x5" becomes { side: "sell", id: "a", price: 100, qty: 5 }
const checkOrder = (text) => { const [side, id, price, qty] = text.split(" "); return { id, side, price: Number(price), qty: Number(qty.slice(1)) }; };
// Adds all orders and gives the trades of the last one, as short texts: "buyer<seller 5@100"
const checkBook = (...list) => {
  const book = createBook();
  const add = (text) => book.add(checkOrder(text)).map((t) => `${t.buyId}<${t.sellId} ${t.qty}@${t.price}`);
  let last = [];
  for (const text of list) last = add(text);
  return { add, last, cancel: (id) => book.cancel(id) };
};

test("Trades only when the prices fit, at the price of the waiting order", () => {
  const book = checkBook("sell a 100 x5");
  equal(book.add("buy b 99 x5"), [], "The buyer pays at most 99, the seller wants 100.");
  equal(book.add("buy c 105 x5"), ["c<a 5@100"], "The seller a was waiting with 100. The buyer gets this better price.");
  equal(book.add("sell d 90 x5"), ["b<d 5@99"], "Now the buyer b was waiting with 99.");
});

test("The best price wins, also when it came later", () => {
  equal(checkBook("sell a 102 x5", "sell b 100 x5", "sell c 101 x5", "buy m 105 x5").last, ["m<b 5@100"], "A buyer wants the lowest seller.");
  equal(checkBook("buy a 100 x5", "buy b 102 x5", "buy c 101 x5", "sell s 95 x5").last, ["b<s 5@102"], "A seller wants the highest buyer.");
});

test("At the same price, the earlier order wins", () => {
  equal(checkBook("sell a 100 x5", "sell b 100 x5", "sell c 100 x5", "buy m 100 x12").last, ["m<a 5@100", "m<b 5@100", "m<c 2@100"], "Three sellers with the same price.");
  equal(checkBook("buy a 100 x5", "buy b 100 x5", "buy c 101 x5", "sell s 100 x12").last, ["c<s 5@101", "a<s 5@100", "b<s 2@100"], "First the best buyer, then the two equal ones in the order of their arrival.");
});

test("One big order takes many small ones, and the rest waits", () => {
  const book = checkBook("sell a 100 x5", "sell b 101 x10", "sell c 110 x10");
  equal(book.add("buy m 105 x50"), ["m<a 5@100", "m<b 10@101"], "110 is too much for this buyer.");
  equal(book.add("sell d 104 x20"), ["m<d 20@105"], "The buyer m still wants 35 bags.");
  equal(book.add("sell e 105 x20"), ["m<e 15@105"], "Now m wants only 15 more bags.");
  equal(book.add("buy n 105 x9"), ["n<e 5@105"], "The seller e still has 5 bags.");
});

test("An order that sold a part keeps its place", () => {
  const book = checkBook("sell a 100 x10", "sell b 100 x10");
  equal(book.add("buy m 100 x4"), ["m<a 4@100"]);
  equal(book.add("buy n 100 x8"), ["n<a 6@100", "n<b 2@100"], "The seller a came first and still has 6 bags.");
});

test("A cancelled order never trades", () => {
  const book = checkBook("sell a 100 x5", "sell b 101 x5");
  equal([book.cancel("a"), book.cancel("a"), book.cancel("nobody")], [true, false, false], "Cancel a, cancel a again, cancel an unknown order:");
  equal(book.add("buy m 105 x8"), ["m<b 5@101"], "The seller a is gone.");
  equal([book.cancel("b"), book.cancel("m")], [false, true], "b has sold everything. m still waits for 3 bags.");
  equal(book.add("sell c 100 x3"), [], "The buyer m is gone too.");
});
```

## Hint 1

Keep two lists, one for buyers and one for sellers. If each list is always sorted with the best order first, you only have to look at the first one.

## Hint 2

Where does a new order go in the sorted list? In front of the first order with a **worse** price. If the prices are equal, go on. So the earlier order stays in front. Be careful with `reverse()`: it also turns the time around.

## Hint 3

The loop is: `while (left > 0 && other.length > 0 && fits(order, other[0]))`. In it, `const qty = Math.min(left, other[0].qty)`. Save the trade with the price of `other[0]`. Take `qty` away from both sides. If `other[0].qty` is 0, remove it with `shift()`. After the loop, put a copy with `qty: left` in your own list, if `left > 0`.

## Solution

```js
function createBook() {
  // Both lists have the best order first. Equal prices stay in the order of arrival.
  const buys = [];  // highest price first
  const sells = []; // lowest price first

  function add({ id, side, price, qty }) {
    const isBuy = side === "buy";
    const mine = isBuy ? buys : sells;
    const other = isBuy ? sells : buys;
    const trades = [];
    let left = qty;

    while (left > 0 && other.length > 0) {
      const best = other[0];
      if (isBuy ? best.price > price : best.price < price) break; // too expensive or too low

      const now = Math.min(left, best.qty);
      trades.push({ buyId: isBuy ? id : best.id, sellId: isBuy ? best.id : id, price: best.price, qty: now });
      left -= now;
      best.qty -= now; // a part is sold, the place stays
      if (best.qty === 0) other.shift();
    }

    if (left > 0) {
      // In front of the first WORSE price. So an equal, earlier order stays in front.
      const at = mine.findIndex((o) => (isBuy ? o.price < price : o.price > price));
      mine.splice(at === -1 ? mine.length : at, 0, { id, price, qty: left });
    }
    return trades;
  }

  function cancel(id) {
    for (const list of [buys, sells]) {
      const i = list.findIndex((o) => o.id === id);
      if (i !== -1) {
        list.splice(i, 1);
        return true;
      }
    }
    return false;
  }

  return { add, cancel };
}
```

## Why it works

The rule gives everybody a reason to offer a good price. A better price puts you in front. An early order is rewarded. And nobody can ask why another person was first, because the answer is always the same.

This list is called an order book. A real exchange has one for each product. It processes all orders of a book one after the other, often in one single thread. So the arrival order is clear, and no lock is needed. Every order is written to a log first. After a crash, the engine reads the log again and gets the same book.

For speed, real engines keep a queue for each price and find the best price directly. A list is fine for learning.

## Try next

Add a market order: it has no price and takes what is there. What should happen to the rest when the book is empty? Watch the price of the last bag when a big order comes.
