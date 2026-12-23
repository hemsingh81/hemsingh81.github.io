---
title: Show 100,000 rows without a slow page
kind: js
topic: Frontend
level: Medium
minutes: 25
read: react-performance, ng-interview-practical
summary: Work out which rows of a long list are visible, and draw only those.
---

## Story

Pooja shows a list with 100,000 parcels. The browser makes one element for each row, and the page freezes for many seconds. But only 12 rows fit on the screen. So she draws only the visible rows, and puts an empty space above and below them. The scroll bar then looks as if all rows were there. This is called a virtual list. Her first version has faults. A white gap comes at the bottom when a row is only half visible. And when the user filters the list down to 10 rows, the page is empty or breaks.

## Your task

Repair `visibleRange({ scrollTop, viewHeight, rowHeight, total, extra })`. All sizes are in pixels. It returns `{ start, end, topSpace, bottomSpace }`.

1. `start` is the first row to draw. `end` is the row after the last one, as in `rows.slice(start, end)`. Rows count from 0.
2. Every row that is visible must be inside, also when you see only a part of it. Add `extra` rows above and below. Don't draw more than 2 rows on top of that.
3. `0 <= start <= end <= total` must always be true.
4. `topSpace` is the height of all rows above `start`. `bottomSpace` is the height of all rows from `end` on.

## Starter

```js
function visibleRange({ scrollTop, viewHeight, rowHeight, total, extra }) {
  // Faults: half visible rows are missing, "extra" isn't used,
  // and the numbers can go out of the list.
  const start = Math.floor(scrollTop / rowHeight);
  const end = start + Math.floor(viewHeight / rowHeight);

  return {
    start,
    end,
    topSpace: start * rowHeight,
    bottomSpace: (total - end) * rowHeight,
  };
}

// The screen is 600 pixels high, and a row is 50 pixels high.
const screen = { viewHeight: 600, rowHeight: 50, total: 100000, extra: 2 };
console.log("at the top:", visibleRange({ ...screen, scrollTop: 0 }));
console.log("in the middle:", visibleRange({ ...screen, scrollTop: 5025 }));
console.log("after a filter:", visibleRange({ ...screen, scrollTop: 5025, total: 10 }));
```

## Check

```js
const checkRange = (change) => {
  const input = { scrollTop: 0, viewHeight: 600, rowHeight: 50, total: 1000, extra: 0, ...change };
  return { input, r: visibleRange(input) };
};
// Goes through all rows and looks which ones touch the screen.
const checkVisible = ({ scrollTop, viewHeight, rowHeight, total }) => {
  const list = [];
  for (let i = 0; i < total; i++) {
    if ((i + 1) * rowHeight > scrollTop && i * rowHeight < scrollTop + viewHeight) list.push(i);
  }
  return list;
};

test("Every visible row is drawn, also a half visible one", () => {
  for (const scrollTop of [0, 1, 25, 49, 50, 5025, 49400]) {
    const { input, r } = checkRange({ scrollTop });
    const rows = checkVisible(input);
    ok(r.start <= rows[0], `scrollTop is ${scrollTop}: row ${rows[0]} is visible, but start is ${r.start}.`);
    ok(r.end > rows[rows.length - 1], `scrollTop is ${scrollTop}: row ${rows[rows.length - 1]} is visible, but end is ${r.end}, so it isn't drawn.`);
  }
});

test("There are extra rows above and below", () => {
  const { input, r } = checkRange({ scrollTop: 5025, extra: 3 });
  const rows = checkVisible(input);
  ok(r.start <= rows[0] - 3, `The first visible row is ${rows[0]} and extra is 3, but start is ${r.start}.`);
  ok(r.end > rows[rows.length - 1] + 3, `The last visible row is ${rows[rows.length - 1]} and extra is 3, but end is ${r.end}.`);
});

test("Only a few rows are drawn", () => {
  for (const extra of [0, 3]) {
    const { input, r } = checkRange({ scrollTop: 5025, extra });
    const most = checkVisible(input).length + 2 * extra + 2;
    ok(r.end - r.start <= most, `You draw ${r.end - r.start} rows, but ${most} are enough here.`);
  }
});

test("The range never leaves the list", () => {
  const cases = [{ scrollTop: 0, extra: 5 }, { scrollTop: 49400, extra: 5 }, { scrollTop: 5025, total: 10 }, { total: 4 }, { total: 0 }, { scrollTop: -80 }];
  for (const change of cases) {
    const { input, r } = checkRange(change);
    ok(0 <= r.start && r.start <= r.end && r.end <= input.total, `scrollTop ${input.scrollTop}, total ${input.total}, extra ${input.extra} gives start ${r.start} and end ${r.end}.`);
  }
});

test("The empty spaces and the rows together are as high as the full list", () => {
  for (const change of [{ scrollTop: 0 }, { scrollTop: 5025, extra: 3 }, { scrollTop: 49400, extra: 3 }, { scrollTop: 5025, total: 10 }]) {
    const { input, r } = checkRange(change);
    equal(r.topSpace, r.start * 50, "Look at topSpace.");
    equal(r.topSpace + (r.end - r.start) * 50 + r.bottomSpace, input.total * 50, "The scroll bar has the wrong size.");
    ok(r.bottomSpace >= 0, `bottomSpace is ${r.bottomSpace}, but it can't be less than 0.`);
  }
});
```

## Hint 1

Think about the lower edge of the screen. It is at `scrollTop + viewHeight`. Divide this by the height of a row. Do you need `Math.floor` or `Math.ceil`, if a half visible row must be drawn too?

## Hint 2

Now take `extra` away from `start` and add it to `end`. After that the numbers can be too small or too big. Near the top, `start` would be less than 0.

## Hint 3

Write a small helper: `const inside = (n) => Math.min(Math.max(n, 0), total);`. It brings each number back into the list. Use it for `start` and for `end`, and only then work out the two spaces.

## Solution

```js
function visibleRange({ scrollTop, viewHeight, rowHeight, total, extra }) {
  // Brings a number back into the list.
  const inside = (n) => Math.min(Math.max(n, 0), total);

  const firstVisible = Math.floor(scrollTop / rowHeight);
  const afterLastVisible = Math.ceil((scrollTop + viewHeight) / rowHeight);

  const start = inside(firstVisible - extra);
  const end = inside(afterLastVisible + extra);

  return {
    start,
    end,
    topSpace: start * rowHeight,
    bottomSpace: (total - end) * rowHeight,
  };
}
```

## Why it works

The browser needs time and memory for each element, also when nobody sees it. With a virtual list, the number of elements depends on the screen and not on the data. 100 rows or 100,000 rows cost nearly the same. The two empty spaces keep the scroll bar right. The extra rows hide the short moment before new rows are drawn when somebody scrolls fast.

In real work, use a library: the Angular CDK has virtual scrolling, and React has libraries such as TanStack Virtual. They also help when rows have different heights. Remember the price: the browser's own page search doesn't find rows that aren't drawn, and screen readers need the right total number of rows.

## Try next

Set `extra` to 0, 5 and 50, and look at `end - start`. More extra rows give smoother scrolling, but also more work for the browser. Which number would you test first on a cheap phone?
