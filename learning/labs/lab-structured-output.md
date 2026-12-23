---
title: The model answered, but not with JSON
kind: js
topic: AI
level: Medium
minutes: 25
read: azure-prompt-engineering, azure-api-calls, rag-tool-calling
summary: Check the answer of an AI model, tell it exactly what is wrong, ask again, and stop in the end.
---

## Story

Every mail to an online shop goes to an AI model. The model must answer with JSON: a category, a priority and a summary. Most days it works. But today the model writes "Sure, here is your ticket:" before the JSON, and the program says no. In another answer the JSON is fine, but the priority is "very high". The program takes it, and the ticket disappears from every list. Nobody calls Geeta back for two days.

"I already ask again when it fails," says Vivek. Neha looks at the code. "You ask the same question again. The model doesn't know what was wrong."

## Your task

A good ticket has `category` (`"delivery"`, `"payment"` or `"other"`), `priority` (the number 1, 2 or 3) and `summary` (a text that isn't empty; only spaces also count as empty).

1. Repair `findProblems(ticket)`. It returns a list of texts, one for each wrong field. Each text contains the name of the field. A good ticket gives `[]`. A value that isn't an object also gives a problem.
2. Repair `readTicket(mail, model, maxTries)`. Accept text before and after the JSON object.
3. If something is wrong, add two messages before you ask again: the answer of the model (role `"assistant"`), then all problems (role `"user"`).
4. Call the model at most `maxTries` times. Return `{ ok: true, ticket }` or, in the end, `{ ok: false, problems }` with the problems of the last answer. Never repair a value by guessing.

## Starter

```js
function findProblems(ticket) {
  const problems = [];
  // Not finished
  if (!ticket.category) problems.push("category is missing");
  return problems;
}

async function readTicket(mail, model, maxTries) {
  const messages = [{ role: "user", content: "Make a ticket as JSON from this mail: " + mail }];

  for (let n = 1; n <= maxTries; n++) {
    const text = await model(messages);
    try {
      const ticket = JSON.parse(text);
      if (findProblems(ticket).length === 0) return { ok: true, ticket };
    } catch (error) {
      // Work here: what does the model need to know now?
    }
  }
  return { ok: false, problems: [] };
}

// A model for you to play with. Its first answer is bad, its second one is good.
const answers = [
  'Sure, here is your ticket: {"category":"delivery","priority":"very high","summary":"Parcel is late"}',
  '{"category":"delivery","priority":1,"summary":"Parcel is late"}',
];
let turn = 0;
async function playModel(messages) {
  console.log("The model reads:", messages.map((m) => m.role + ": " + m.content));
  return answers[turn++];
}
readTicket("My parcel is 5 days late! Geeta", playModel, 3).then((result) => console.log(result));
```

## Check

```js
const checkGood = { category: "delivery", priority: 1, summary: "Parcel is late" };
// A model that gives these answers, one after the other, and remembers what it was asked
const checkModel = (...list) => {
  const seen = [];
  const model = async (messages) => {
    seen.push(messages.map((m) => ({ ...m })));
    return list[Math.min(seen.length, list.length) - 1];
  };
  return { model, seen };
};

test("Finds every wrong field, not only the first one", () => {
  equal(findProblems(checkGood), [], "This ticket is good.");
  const all = findProblems({ category: "angry", priority: 7, summary: "" });
  equal(all.length, 3, "Three fields are wrong. Number of problems:");
  for (const field of ["category", "priority", "summary"]) ok(all.some((p) => String(p).includes(field)), `No problem contains the word "${field}".`);
});

test("The priority is really the number 1, 2 or 3", () => {
  for (const priority of [0, 4, 2.5, "2", "very high", null, undefined]) {
    equal(findProblems({ ...checkGood, priority }).length, 1, `The priority ${JSON.stringify(priority)} must give one problem. Number of problems:`);
  }
  for (const priority of [1, 2, 3]) equal(findProblems({ ...checkGood, priority }), [], `The priority ${priority} is good.`);
});

test("Text around the JSON is fine", async () => {
  const { model, seen } = checkModel("Sure, here it is:\n" + JSON.stringify(checkGood, null, 2) + "\nCan I help you more?");
  equal(await readTicket("My parcel is late", model, 3), { ok: true, ticket: checkGood });
  equal(seen.length, 1, "The first answer was good enough. Number of calls:");
});

test("Tells the model what was wrong before it asks again", async () => {
  const bad = JSON.stringify({ ...checkGood, priority: "very high", summary: " " });
  const { model, seen } = checkModel(bad, JSON.stringify(checkGood));
  equal(await readTicket("My parcel is late", model, 3), { ok: true, ticket: checkGood });
  equal(seen[1].map((m) => m.role), ["user", "assistant", "user"], "The second call needs the question, the bad answer and the problems. Roles:");
  ok(seen[1][1].content.includes("very high"), "The model must see its own bad answer.");
  ok(seen[1][2].content.includes("priority") && seen[1][2].content.includes("summary"), "The last message must name both wrong fields: priority and summary.");
});

test("Gives up in the end and says why", async () => {
  const { model, seen } = checkModel(JSON.stringify({ ...checkGood, category: "angry" }));
  const result = await readTicket("My parcel is late", model, 3);
  equal(seen.length, 3, "maxTries is 3. Number of calls:");
  equal(result.ok, false, "There was never a good ticket.");
  ok(Array.isArray(result.problems) && result.problems.some((p) => String(p).includes("category")), "The result must tell what was wrong in the last answer.");
});

test("Answers that aren't a JSON object don't crash the program", async () => {
  for (const text of ["I can't help with that.", '{"category":"delivery",', "null", "[]", ""]) {
    const { model, seen } = checkModel(text, JSON.stringify(checkGood));
    const result = await readTicket("My parcel is late", model, 2);
    equal(result, { ok: true, ticket: checkGood }, `The first answer was ${JSON.stringify(text)}, the second one was good.`);
    ok(seen[1].length === 3 && seen[1][2].content.length > 0, "Tell the model that this was no JSON object.");
  }
  ok(findProblems(null).length > 0, "null is not a ticket.");
});
```

## Hint 1

There are two kinds of "wrong". The text is no JSON at all, or it is JSON with wrong values. Both must end in the same place: a list of problems.

## Hint 2

The JSON object goes from the first `{` to the last `}`. Use `indexOf`, `lastIndexOf` and `slice`. For the fields, check the exact value: `[1, 2, 3].includes(ticket.priority)` refuses `"2"` and `2.5`.

## Hint 3

Keep `let problems = [];` outside of the loop. In the loop: try to parse and set `problems = findProblems(ticket)`. In `catch`, set `problems = ["The answer is not a JSON object"]`. If the list is empty, return the ticket. If not, push `{ role: "assistant", content: text }` and `{ role: "user", content: "Please correct this: " + problems.join("; ") }`.

## Solution

```js
const CATEGORIES = ["delivery", "payment", "other"];

function findProblems(ticket) {
  if (typeof ticket !== "object" || ticket === null) return ["The answer is not a JSON object"];

  const problems = [];
  if (!CATEGORIES.includes(ticket.category)) problems.push("category must be one of: " + CATEGORIES.join(", "));
  if (![1, 2, 3].includes(ticket.priority)) problems.push("priority must be the number 1, 2 or 3");
  if (typeof ticket.summary !== "string" || ticket.summary.trim() === "") problems.push("summary must be a text that is not empty");
  return problems;
}

async function readTicket(mail, model, maxTries) {
  const messages = [{ role: "user", content: "Make a ticket as JSON from this mail: " + mail }];
  let problems = [];

  for (let n = 1; n <= maxTries; n++) {
    const text = await model(messages);
    try {
      // The model may write a sentence before or after the object
      const ticket = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
      problems = findProblems(ticket);
      if (problems.length === 0) return { ok: true, ticket };
    } catch (error) {
      problems = ["The answer is not a JSON object"];
    }
    // The model has no memory. Show it its own answer and what is wrong with it.
    messages.push({ role: "assistant", content: text });
    messages.push({ role: "user", content: "Please correct this and send only JSON: " + problems.join("; ") });
  }
  return { ok: false, problems };
}
```

## Why it works

Treat the answer of a model like the input of an unknown user: check it before you use it. A good error message helps the model as much as it helps a person. "priority must be 1, 2 or 3" often repairs the answer in the next try. The end is important too. After the last try, a person gets the mail, and no wrong ticket is saved.

Many models can follow a JSON schema today. This is called structured outputs. Use it, because then the form is nearly always right. But the form isn't the meaning: a priority can be a correct number and still be the wrong choice. Your own check stays.

In .NET, `System.Text.Json` reads the text, and validation rules check the values.

## Try next

Count how many tickets need a second try, and print the most common problem. Watch this number after each change of the prompt. It shows you early that something got worse.
