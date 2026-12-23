---
title: Keep an AI agent under control
kind: js
topic: AI
level: Hard
minutes: 30
read: rag-tool-calling, azure-agents, agentic-security
summary: Write the loop of an agent with a step limit, an answer for unknown tools and a human yes for risky ones.
---

## Story

Vivek connects an AI agent to an online shop. The model can't do anything alone. It only asks: "Please run this tool." Vivek's code runs the tool, sends the result back, and asks the model again, until the model has an answer. On the first weekend three things go wrong. The agent asks for the same tool all night, and the bill grows. It asks for a tool that doesn't exist, and the program crashes. And it pays back money to a customer, and no person has said yes. The model isn't the problem. The loop is too trusting.

## Your task

Repair `runAgent({ model, tools, approve, maxSteps, question })`.

1. Call `model` at most `maxSteps` times. If there is no answer by then, return `{ status: "stopped" }`.
2. If the tool doesn't exist, don't crash. Add a tool message with the content `"Error: unknown tool"` and go on.
3. If the tool has `risky: true`, call `await approve(toolName, input)` first. If the answer is `false`, don't run the tool. Add a tool message with the content `"Error: not approved"` and go on.
4. When the model answers, return `{ status: "done", answer }`, as now.

## Starter

```js
// The model returns one of these two:
//   { type: "tool", tool: "findOrder", input: { id: 7 } }
//   { type: "answer", text: "Your order comes tomorrow." }

async function runAgent({ model, tools, approve, maxSteps, question }) {
  const messages = [{ role: "user", content: question }];

  while (true) { // Problem 1: this can go on for ever.
    const reply = await model(messages);

    if (reply.type === "answer") {
      return { status: "done", answer: reply.text };
    }

    // Problem 2: what if this tool doesn't exist?
    // Problem 3: what if this tool is risky?
    const tool = tools[reply.tool];
    const content = await tool.run(reply.input);

    messages.push({ role: "tool", name: reply.tool, content });
  }
}

// A fake model for you: first it asks for a tool, then it answers.
async function smallModel(messages) {
  const last = messages[messages.length - 1];
  if (last.role === "user") return { type: "tool", tool: "findOrder", input: { id: 7 } };
  return { type: "answer", text: "I found this: " + last.content };
}

runAgent({
  model: smallModel,
  tools: { findOrder: { risky: false, run: async (input) => "Order " + input.id + " comes tomorrow" } },
  approve: async () => false,
  maxSteps: 5,
  question: "Where is my order?",
}).then((result) => console.log(result));
```

## Check

```js
// Plays a list of replies. The last one is repeated. It stops a loop without an end.
const checkModel = (replies) => {
  const model = async (messages) => {
    model.calls++;
    if (model.calls > 50) throw new Error("The model was called more than 50 times. The loop has no limit.");
    model.seen.push(messages.map((m) => ({ ...m })));
    return replies[Math.min(model.calls, replies.length) - 1];
  };
  model.calls = 0;
  model.seen = [];
  return model;
};
const checkRun = async (replies, yes = true, maxSteps = 5) => {
  const log = { ran: [], asked: [], model: checkModel(replies) };
  const tools = {
    findOrder: { risky: false, run: async (input) => { log.ran.push("findOrder"); return "Order " + input.id + " is on the way"; } },
    payBack: { risky: true, run: async () => { log.ran.push("payBack"); return "Money sent"; } },
  };
  const approve = async (name, input) => { log.asked.push([name, input]); return yes; };
  log.result = await runAgent({ model: log.model, tools, approve, maxSteps, question: "Help me" });
  log.last = () => { const m = log.model.seen[log.model.seen.length - 1]; return m[m.length - 1]; };
  return log;
};
const checkAsk = (tool, input = {}) => ({ type: "tool", tool, input });
const checkEnd = { type: "answer", text: "All done" };

test("A normal question still works, and no approval is needed", async () => {
  const run = await checkRun([checkAsk("findOrder", { id: 7 }), checkEnd]);
  equal(run.result, { status: "done", answer: "All done" });
  equal(run.last().content, "Order 7 is on the way", "The model must see the result of the tool.");
  equal(run.asked, [], "findOrder isn't risky, so nobody has to say yes.");
});

test("Stops after exactly maxSteps calls of the model", async () => {
  const run = await checkRun([checkAsk("findOrder", { id: 1 })], true, 4);
  equal(run.result, { status: "stopped" });
  equal(run.model.calls, 4, "The number of model calls is wrong.");
});

test("An answer in the very last step still counts", async () => {
  const run = await checkRun([checkAsk("findOrder", { id: 1 }), checkAsk("findOrder", { id: 2 }), checkEnd], true, 3);
  equal(run.result, { status: "done", answer: "All done" }, "The model answered in step 3 of 3.");
});

test("An unknown tool doesn't crash, and the model hears about it", async () => {
  const run = await checkRun([checkAsk("sendRocket"), checkEnd]);
  equal(run.result, { status: "done", answer: "All done" });
  equal(run.last().content, "Error: unknown tool", "Look at the message for the model.");
});

test("A risky tool doesn't run without a yes", async () => {
  const run = await checkRun([checkAsk("payBack", { rupees: 500 }), checkEnd], false);
  equal(run.asked, [["payBack", { rupees: 500 }]], "approve must get the tool name and the input, once.");
  equal(run.ran, [], "The tool ran, but the person said no.");
  equal(run.last().content, "Error: not approved", "Look at the message for the model.");
});

test("A risky tool runs once after a yes", async () => {
  const run = await checkRun([checkAsk("payBack", { rupees: 500 }), checkEnd], true);
  equal(run.asked.length, 1, "A person must be asked one time.");
  equal(run.ran, ["payBack"], "The person said yes, so the tool must run one time.");
  equal(run.last().content, "Money sent", "The model must see the result of the tool.");
});
```

## Hint 1

Start with the limit. Change `while (true)` to a `for` loop that counts the steps up to `maxSteps`. What must the function return after the loop?

## Hint 2

`tools["sendRocket"]` gives `undefined`. There is no error until you call `.run`. So you can test it with `if (!tool)`. In all three cases (unknown, not approved, normal) you need a text for the message.

## Hint 3

Use one variable: `let content;`. Then write three branches: `if (!tool)` sets the first error text, `else if (tool.risky && !(await approve(reply.tool, reply.input)))` sets the second one, and `else` runs the tool. After that, push the message one time.

## Solution

```js
async function runAgent({ model, tools, approve, maxSteps, question }) {
  const messages = [{ role: "user", content: question }];

  for (let step = 1; step <= maxSteps; step++) {
    const reply = await model(messages);

    if (reply.type === "answer") {
      return { status: "done", answer: reply.text };
    }

    const tool = tools[reply.tool];
    let content;

    if (!tool) {
      content = "Error: unknown tool"; // the model can try another one
    } else if (tool.risky && !(await approve(reply.tool, reply.input))) {
      content = "Error: not approved"; // a person said no
    } else {
      content = await tool.run(reply.input);
    }

    messages.push({ role: "tool", name: reply.tool, content });
  }

  return { status: "stopped" };
}
```

## Why it works

A model only suggests. Your code decides. That is why all the safety is in the loop and not in the prompt. A sentence like "please don't pay back money" is a wish, but an `if` is a rule.

The step limit protects your bill and your systems. The error message for an unknown tool is useful, because the model reads it and can choose better in the next step. The approval keeps a person in charge of actions that can't be undone.

Agent frameworks, for example Semantic Kernel or LangGraph, have such a loop inside. Still look for these points: a step limit, a time limit, a cost limit, and approval for risky tools. Also give each tool as few rights as possible.

## Try next

Let a tool throw an error, for example "Database is busy". Catch it and send the text back as a tool message. Watch how the agent can go on. Then think about which error details the model should not see.
