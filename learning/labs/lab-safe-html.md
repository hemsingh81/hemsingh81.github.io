---
title: Make text safe before it goes into a page
kind: js
topic: Security
level: Easy
minutes: 20
read: react-security, sec-owasp-web-api
summary: Escape five special characters, in the right order and every time, so that text from users stays text.
---

## Story

Pooja shows customer reviews on a shop page. Lata writes, `Good for <b>small</b> kitchens & balconies`. On the page, the word "small" is bold and the tags are gone. Pooja tells Shweta from security, and she isn't smiling. If a review can change the page, somebody could also put code into a review, and it would run in the browser of every visitor. There is already a function to clean the text. A C# developer wrote it. In C#, `Replace` changes every place in the text. In JavaScript, `replace` with a text changes only the first one. And there is one more fault in it.

## Your task

1. Repair `escapeHtml(value)`. Every `&`, `<`, `>`, `"` and `'` must become an HTML entity, for example `&lt;` for `<`. An entity is a safe way to write a special character.
2. Each character is escaped only one time. `<` must not become `&amp;lt;`.
3. `null` and `undefined` become an empty text. Numbers work too.
4. In `renderReview(review)`, use `escapeHtml` for all data from the user. Don't change the tags.

## Starter

```js
function escapeHtml(value) {
  // Three faults: only the first place is changed, the order is wrong,
  // and the two kinds of quotes are missing.
  return value
    .replace("<", "&lt;")
    .replace(">", "&gt;")
    .replace("&", "&amp;");
}

function renderReview(review) {
  return `<li title="${review.name}"><p>${escapeHtml(review.text)}</p></li>`;
}

console.log(escapeHtml("Good for <b>small</b> kitchens & balconies"));
console.log(renderReview({ name: 'Lata "the cook"', text: "I like it" }));
```

## Check

```js
// Reads the entities back, the way a browser does. All usual ways to write them are fine.
const checkRead = (s) => String(s).replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (all, code) => {
  const names = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };
  if (code[0] !== "#") return names[code.toLowerCase()] ?? all;
  return String.fromCodePoint(/^#x/i.test(code) ? parseInt(code.slice(2), 16) : Number(code.slice(1)));
});

test("No special character is left, also when it comes many times", () => {
  const result = escapeHtml("<b>one</b> <i>two</i> \"three\" 'four' \"five\" 'six'");
  for (const sign of ["<", ">", '"', "'"]) {
    ok(!result.includes(sign), `There is still a ${sign} in the result: ${result}`);
  }
});

test("The reader sees exactly the text that the customer wrote", () => {
  for (const text of ["2 < 3 & 5 > 4", "<b>small</b> & <i>big</i>", "\"Lata's\" shop"]) {
    equal(checkRead(escapeHtml(text)), text, "This is what the browser shows. Is something escaped two times?");
  }
});

test("The & sign is escaped too", () => {
  equal(checkRead(escapeHtml("Write &lt; for a small sign & more")), "Write &lt; for a small sign & more", "The customer really wrote &lt; in the review.");
});

test("Normal text, numbers and missing values work", () => {
  equal(escapeHtml("Very good pan"), "Very good pan", "Normal text stays the same.");
  equal(escapeHtml(0), "0", "The number 0 becomes the text 0.");
  equal([escapeHtml(null), escapeHtml(undefined)], ["", ""], "Missing values become an empty text.");
});

test("A review can't change the tags of the page", () => {
  const review = { name: "Lata \"the cook\" <b>", text: "It's <b>good</b> & cheap" };
  const html = renderReview(review);
  const parts = html.trim().match(/^<li title="([^"<>]*)"><p>([^<>]*)<\/p><\/li>$/);
  ok(parts, `The page has other tags or quotes than our own: ${html}`);
  equal(checkRead(parts[1]), review.name, "Look at the name in the title.");
  equal(checkRead(parts[2]), review.text, "Look at the text of the review.");
});
```

## Hint 1

`replaceAll("<", "&lt;")` changes every place, like `Replace` in C#. To get a text from any value, use `String(value)`, but look at `null` and `undefined` first.

## Hint 2

Think about the order. If `<` becomes `&lt;` first, then the new text has a `&` in it. The last step changes this `&` again. So which character must be first?

## Hint 3

Start with `String(value ?? "")`. Then use `.replaceAll` five times: first `&`, then `<`, `>`, `"` with `&quot;` and `'` with `&#39;`. In `renderReview`, the name needs `escapeHtml` as well, because it is also from the user.

## Solution

```js
function escapeHtml(value) {
  return String(value ?? "") // null and undefined become ""
    .replaceAll("&", "&amp;") // must be first
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function renderReview(review) {
  // Everything from the user goes through escapeHtml, the name too.
  return `<li title="${escapeHtml(review.name)}"><p>${escapeHtml(review.text)}</p></li>`;
}
```

## Why it works

The browser reads `<` as the start of a tag. With `&lt;` it shows the sign, but it doesn't start a tag. The quotes matter inside an attribute such as `title`, because a quote would end the value. When text from a user can run as code in a page, this is called cross-site scripting, or XSS.

You rarely write this function yourself. React, Angular and Razor escape text for you. The danger is where you switch this off, for example with `dangerouslySetInnerHTML` in React or `Html.Raw` in Razor. Escape when you show the text, not when you save it. A link or a script block needs other rules. A Content Security Policy is a good second wall.

## Try next

Call `escapeHtml` two times on the same text and print the result. This is what happens when you escape before saving and again before showing. Watch what the customer would see.
