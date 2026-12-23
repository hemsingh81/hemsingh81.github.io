---
title: Cut a long document into good chunks
kind: js
topic: AI
level: Medium
minutes: 25
read: rag-chunking, rag-ingestion
summary: Split text with an overlap, and never cut a word into two pieces.
---

## Story

Nikhil builds an assistant that answers questions about company rules. The rules are long, so a script cuts them into small pieces, called chunks, and saves each one for the search. Rekha from the legal team asks, "How many days of notice must I give?" The assistant says, "I don't know." Nikhil opens the saved chunks. One ends with "give thir" and the next one starts with "ty days". The number was cut in the middle, so no chunk has the answer. The script cuts after a fixed number of characters, and it doesn't care about words.

## Your task

Repair `chunkText(text, maxChars, overlapWords)`. It returns a list of strings.

1. Never cut a word. The words in a chunk are joined with one space.
2. No chunk is longer than `maxChars` characters. Fill each chunk: close it only when the next word doesn't fit.
3. Each new chunk starts with the last `overlapWords` words of the chunk before it. The value can also be 0.
4. An empty text gives an empty list.

You can trust that the overlap and one new word always fit into `maxChars`.

## Starter

```js
function chunkText(text, maxChars, overlapWords) {
  const chunks = [];

  // This part hurt us: it cuts after a fixed number of characters.
  // Work with a list of words instead, and use overlapWords.
  for (let start = 0; start < text.length; start += maxChars) {
    chunks.push(text.slice(start, start + maxChars));
  }

  return chunks;
}

// Look at the result here
const rule = "An employee who wants to leave must give thirty days of notice in writing";
for (const chunk of chunkText(rule, 30, 2)) {
  console.log(chunk.length, chunk);
}
```

## Check

```js
const checkText = "The hotel bill is paid by the company when the trip is longer than one day and the manager said yes before the trip began";
const checkWords = (s) => s.split(" ").filter((w) => w !== "");

test("Every word stays in one piece", () => {
  const allowed = checkWords(checkText);
  const chunks = chunkText(checkText, 40, 2);
  ok(chunks.length > 1, "The text is longer than 40 characters, so there must be more than one chunk.");
  for (const chunk of chunks) {
    for (const word of checkWords(chunk)) ok(allowed.includes(word), `"${word}" is not a word of the text. A word was cut.`);
  }
});

test("No chunk is longer than the limit", () => {
  for (const max of [25, 40, 60]) {
    for (const chunk of chunkText(checkText, max, 2)) {
      ok(chunk.length <= max, `The limit is ${max}, but this chunk has ${chunk.length} characters: "${chunk}"`);
    }
  }
});

test("Each chunk starts with the last 2 words of the chunk before it", () => {
  const chunks = chunkText(checkText, 40, 2);
  ok(chunks.length > 1, "There must be more than one chunk.");
  for (let i = 1; i < chunks.length; i++) {
    equal(checkWords(chunks[i]).slice(0, 2), checkWords(chunks[i - 1]).slice(-2), `Look at the start of chunk ${i + 1}.`);
  }
});

test("With an overlap of 0, the chunks together are exactly the text", () => {
  equal(chunkText(checkText, 40, 0).join(" "), checkText, "No word may be lost and no word may come twice.");
});

test("Chunks are full: the next word really did not fit", () => {
  const chunks = chunkText(checkText, 40, 2);
  ok(chunks.length > 1, "There must be more than one chunk.");
  for (let i = 0; i < chunks.length - 1; i++) {
    const next = checkWords(chunks[i + 1])[2];
    ok(next, `Chunk ${i + 2} has no new word. It only repeats the old ones.`);
    ok((chunks[i] + " " + next).length > 40, `"${next}" still fits into chunk ${i + 1}: "${chunks[i]}"`);
  }
});

test("Short and empty texts work", () => {
  equal(chunkText("Paid leave", 40, 2), ["Paid leave"], "A short text is one chunk.");
  equal(chunkText("", 40, 2), [], "An empty text has no chunks.");
});
```

## Hint 1

Start with `text.split(" ")`. Then go through the words one by one and keep a list called `current` with the words of the chunk that you are building.

## Hint 2

Before you add a word, ask: how long is `[...current, word].join(" ")`? If it is longer than `maxChars`, save the current chunk first. Then start a new `current` that already has the last words of the old one.

## Hint 3

Be careful with an overlap of 0. In JavaScript, `list.slice(-0)` is the same as `list.slice(0)`, and that gives the whole list. Use `current.slice(current.length - overlapWords)`. After the loop, save the last chunk too, but only when it has words.

## Solution

```js
function chunkText(text, maxChars, overlapWords) {
  const words = text.split(/\s+/).filter((word) => word !== "");
  const chunks = [];
  let current = [];

  for (const word of words) {
    const longer = [...current, word].join(" ");

    if (longer.length > maxChars && current.length > 0) {
      chunks.push(current.join(" "));
      // Start the next chunk with the last words of this one.
      const from = Math.max(0, current.length - overlapWords);
      current = current.slice(from);
    }

    current.push(word);
  }

  // The last chunk is still open here.
  if (current.length > 0) chunks.push(current.join(" "));
  return chunks;
}
```

## Why it works

The search looks at one chunk at a time. If a fact is split over two chunks, neither of them has the full answer. The overlap repeats a few words, so a fact near the border has a better chance to be complete in one chunk. The price is a little more storage and some repeated text.

Real systems count tokens, not characters, because the model counts tokens. They also try to cut at headings, paragraphs and sentences first, and use a word border only when nothing better is there. Libraries such as LangChain have text splitters, and Azure AI Search has a text split skill. You still choose the size and the overlap, and you should test them with real questions.

## Try next

Run the same text with an overlap of 0, 2 and 5. Watch how the number of chunks grows. More chunks mean more storage and more work, so a bigger overlap is not free.
