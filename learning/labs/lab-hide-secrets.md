---
title: Keep secrets out of the logs
kind: js
topic: Security
level: Medium
minutes: 25
read: llmops-telemetry, sre-pillars, services-security
summary: Remove card numbers, emails and tokens from each log line, but keep the order number and the time.
---

## Story

Suresh looks for a fault at night and opens the logs. He finds the fault. He also finds full card numbers, email addresses and login tokens of customers. The logs go to three other systems, and 60 people can read them. Shweta from security says, "A log is like a postcard. Everybody on the way can read it." Somebody tried to clean the lines before, but the code changes only the first email, and it misses cards with spaces. Last time, a too strong rule also removed the order numbers, and then nobody could find a fault any more.

## Your task

Repair `cleanLine(line)`. It returns the clean text.

1. Every email address becomes `[email]`.
2. Every card number becomes `[card]`. It has 13 to 19 digits. There can be one space or one `-` between the digits.
3. The token after the word `Bearer` becomes `[token]`, so you get `Bearer [token]`.
4. Everything else stays exactly the same: the time, the amount and order numbers with 8 digits.

## Starter

```js
function cleanLine(line) {
  return line
    // Finds only the first email in a line.
    .replace(/[\w.+-]+@[\w.-]+\w/, "[email]")
    // Finds only 16 digits without spaces.
    .replace(/\d{16}/, "[card]");
    // The token is still missing.
}

// This is a well-known test card number, not a real card.
console.log(cleanLine("10:15:30 order 10002345 paid with 4111 1111 1111 1111 by raju@example.com"));
console.log(cleanLine("10:15:31 mail to raju@example.com and geeta@example.com"));
console.log(cleanLine("10:15:32 call with Bearer abc123.def456.ghi789 failed"));
```

## Check

```js
test("Hides every email in the line", () => {
  equal(cleanLine("mail to raju@example.com, copy to geeta.k+shop@mail.example.co.in now"), "mail to [email], copy to [email] now");
});

test("Hides card numbers, with or without spaces and dashes", () => {
  equal(cleanLine("card 4111111111111111 refused"), "card [card] refused", "16 digits together.");
  equal(cleanLine("card 4111 1111 1111 1111 refused"), "card [card] refused", "Digits with spaces.");
  equal(cleanLine("card 4111-1111-1111-1111 refused"), "card [card] refused", "Digits with dashes.");
});

test("Hides shorter and longer cards too, and two cards in one line", () => {
  equal(cleanLine("card 3782 822463 10005 refused"), "card [card] refused", "This card has 15 digits.");
  equal(cleanLine("old 4111111111111111, new 5555555555554444, done"), "old [card], new [card], done", "There are two cards.");
});

test("Hides the token but keeps the word Bearer", () => {
  equal(cleanLine("header Bearer abc123.dEf-456_x.ghi789 sent"), "header Bearer [token] sent");
});

test("Keeps the time, the amount and the order number", () => {
  const line = "2026-12-23T10:15:30.123Z order 10002345 amount 1499.50 took 230 ms";
  equal(cleanLine(line), line, "This line has no secrets, so it must not change.");
});

test("A line with everything is clean and still useful", () => {
  equal(
    cleanLine("10:15:30 order 10002345: raju@example.com paid with 4111 1111 1111 1111 using Bearer aaa.bbb.ccc"),
    "10:15:30 order 10002345: [email] paid with [card] using Bearer [token]",
  );
});
```

## Hint 1

A JavaScript regular expression finds only the first place. Put a `g` after the last `/` to find all places. In C#, `Regex.Replace` always finds all of them.

## Hint 2

For the token, look for the word `Bearer`, then a space, then all characters that aren't a space. `\S+` means "one or more characters that aren't a space". Put the word `Bearer` back into the new text.

## Hint 3

Read a card as one digit, and then 12 to 18 times "maybe a space or a dash, then a digit": `/\b\d(?:[ -]?\d){12,18}\b/g`. The match ends with a digit, so the space after the card stays in the line. An order number has only 8 digits, so it doesn't match.

## Solution

```js
function cleanLine(line) {
  return line
    // The token first: it can have many digits in it.
    .replace(/\bBearer\s+\S+/g, "Bearer [token]")
    // name @ domain . ending
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "[email]")
    // 13 to 19 digits, with one space or dash between them or nothing
    .replace(/\b\d(?:[ -]?\d){12,18}\b/g, "[card]");
}
```

## Why it works

Logs live long and travel far: to a log server, to backups, sometimes to another company. A secret in a log is hard to get back. A token in a log can even be used by somebody until it expires.

Rules like yours are the second wall. The first wall is not to write secrets at all: log the order number, not the whole request. In .NET, Microsoft offers redaction for logging, and the OpenTelemetry Collector can remove fields before the data leaves your network. Text rules never find everything, so test them with examples. Test also what must stay, because a log without order numbers helps nobody. If a real token was in a log, replace the token.

## Try next

Keep the last four digits of a card, for example `[card 1111]`, so that support can find a payment. Then ask your security team if this is allowed in your company.
