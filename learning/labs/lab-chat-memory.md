---
title: The chat bot that forgot the newest message
kind: js
topic: AI
level: Medium
minutes: 20
read: rag-context-engineering, rag-memory-security
summary: Keep the system message and the newest messages inside a token limit.
---

## Story

Kavya's support team uses a chat bot. In short chats it works well. In long chats it gets strange: the customer Radha writes, "My new address is in Pune," and the bot sends the parcel to the old one. A model can read only a limited number of tokens at a time, and tokens are small pieces of text. So Nikhil's code drops some messages when a chat gets too long. He looks at the code and sees the fault. It keeps the oldest messages and drops the newest ones. The bot remembers "Hello", but not the new address.

## Your task

Repair `fitMessages(messages, maxTokens)`. It returns a new list for the model.

1. The first message is always the system message, with the rules for the bot. Always keep it, and keep it first.
2. Fill the rest of the limit with the newest messages. The total of `countTokens` may be equal to `maxTokens`, but never more.
3. Start at the newest message and go back. Stop at the first message that doesn't fit, and don't jump over it.
4. The messages stay in their old order. Don't change the list `messages`.

## Starter

```js
// Good enough for this lab: one word is one token.
// Real models count in another way.
function countTokens(message) {
  return message.content.split(" ").length;
}

function fitMessages(messages, maxTokens) {
  const kept = [];
  let used = 0;

  // This part hurt us: it starts with the oldest message.
  for (const message of messages) {
    const tokens = countTokens(message);
    if (used + tokens > maxTokens) break;
    kept.push(message);
    used += tokens;
  }

  return kept;
}

const chat = [
  { role: "system", content: "You help customers of a shop" },
  { role: "user", content: "Hello I have a question about my parcel" },
  { role: "assistant", content: "Of course how can I help" },
  { role: "user", content: "My new address is in Pune" },
];
console.log(fitMessages(chat, 20).map((m) => m.role + ": " + m.content));
```

## Check

```js
// Makes a message with this number of words. The first word is its name.
const checkMsg = (name, words, role = "user") => ({ role, content: [name, ...Array(words - 1).fill("word")].join(" ") });
const checkNames = (list) => list.map((m) => m.content.split(" ")[0]);
const checkChat = () => [checkMsg("rules", 5, "system"), checkMsg("m1", 4), checkMsg("m2", 10), checkMsg("m3", 3), checkMsg("m4", 6)];

test("The newest message is there, and the oldest one goes first", () => {
  equal(checkNames(fitMessages(checkChat(), 16)), ["rules", "m3", "m4"], "The limit is 16 tokens. The messages have 5, 4, 10, 3 and 6.");
});

test("The system message is always first", () => {
  for (const max of [11, 14, 24, 100]) {
    equal(checkNames(fitMessages(checkChat(), max))[0], "rules", `Look at a limit of ${max}.`);
  }
});

test("The total never goes over the limit, but may be equal to it", () => {
  for (let max = 11; max <= 30; max++) {
    const total = fitMessages(checkChat(), max).reduce((sum, m) => sum + m.content.split(" ").length, 0);
    ok(total <= max, `The limit is ${max}, but the messages have ${total} tokens. Did you count the system message?`);
  }
  equal(checkNames(fitMessages(checkChat(), 14)), ["rules", "m3", "m4"], "5 + 3 + 6 is exactly 14, so these three fit.");
});

test("There is no hole in the chat", () => {
  equal(checkNames(fitMessages(checkChat(), 20)), ["rules", "m3", "m4"], "m2 doesn't fit. Then m1 must stay out too, also when it is small.");
});

test("A short chat stays complete, and the old list isn't changed", () => {
  const chatNow = checkChat();
  equal(fitMessages(chatNow, 28), checkChat(), "Everything fits into 28 tokens.");
  fitMessages(chatNow, 14);
  equal(chatNow, checkChat(), "fitMessages changed the list that it got.");
});
```

## Hint 1

Take the system message out first: `const system = messages[0];`. Its tokens are already used before you look at any other message.

## Hint 2

Write a loop that goes backwards: `for (let i = messages.length - 1; i >= 1; i--)`. It ends at 1, because place 0 is the system message. `break` is right here, because it stops at the first message that doesn't fit.

## Hint 3

You find the newest message first, but it must be last in the result. `kept.unshift(message)` puts a message at the front of the list. At the end return `[system, ...kept]`.

## Solution

```js
function countTokens(message) {
  return message.content.split(" ").length;
}

function fitMessages(messages, maxTokens) {
  const system = messages[0];
  const kept = [];
  let used = countTokens(system); // the rules always take their part

  // From the newest message back to the oldest one.
  for (let i = messages.length - 1; i >= 1; i--) {
    const tokens = countTokens(messages[i]);
    if (used + tokens > maxTokens) break;
    kept.unshift(messages[i]); // at the front, so the order stays right
    used += tokens;
  }

  return [system, ...kept];
}
```

## Why it works

A model has no memory between two calls. Your code sends the whole chat again every time, so your code decides what the bot remembers. The system message has the rules, so it must never fall out. After that, the newest messages are usually the most important. A hole in the middle would be bad, because an answer without its question confuses the model.

This is called a sliding window. Real systems often add a short summary of the old messages, and save important facts, such as the address, in a database. Count tokens with the tool of your model provider, and leave some space for the answer too.

## Try next

Add a third argument, `keepForAnswer`, and use only `maxTokens - keepForAnswer` for the messages. Watch how many messages fall out when you keep more space for a long answer.
