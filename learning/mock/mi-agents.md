---
title: Agents and tools
topic: AI
level: Senior
minutes: 25
interviewer: Vivek
role: Integration developer
read: rag-tool-calling, azure-agents, llmops-agent-eval, agentic-security
summary: When an agent is the right choice, how to limit it, when a human must approve, and what more agents really cost.
---

## Intro

Hi, I'm Vivek, and I connect our systems with each other, now also with AI agents. I like agents, but I have seen them fail in expensive ways. Tell me what you would really build, and where you would say no.

## Q1 · What makes something an agent, and when would you not build one?

seconds: 90

### Points

- Says an agent chooses its next step itself, in a loop with tools
- Says in a workflow, our code decides the steps
- Prefers the simple way when the steps are known
- Uses an agent when the path is open and can't be planned
- Names the price: less predictable, slower, more cost
- Asks what a mistake costs before the decision

### Good answer

For me, an agent is a model that works in a loop. It gets a goal, chooses a tool, looks at the result and decides the next step. In a workflow, our code decides the steps, and the model only does a part, for example reading a letter.

I don't build an agent when I already know the steps. Take an invoice: read it, check it with the order, save it. That is a workflow with one or two model calls. It is cheaper, faster and easy to test.

I use an agent when the path is really open. For example, "Find out why this delivery is late." Sometimes the answer is in the transport system, sometimes in an email. A fixed plan would have too many branches.

The price is that an agent is less predictable. It needs more calls, so it is slower and costs more. So I also ask, "What does a mistake cost, and can we undo it?"

### Many people say
"An agent is an LLM that can call tools." This is only half of it. A workflow can also have a model that calls a tool. The difference is who decides what comes next. Without this point, people build an agent for a process with three fixed steps, and then each run may take a different way.

### Follow-up

Your manager wants the word "agent" in the project anyway. What do you say?

### Follow-up answer

I talk about the result and not about the word. I show both options with cost, speed and error rate for ten real cases. If the workflow solves nine of ten, I build it and give only the last difficult case to an agent. Most managers like that, because the risk is small.

## Q2 · An agent often calls the wrong tool or sends wrong parameters. How do you improve that?

seconds: 120

### Points

- Reads the traces first, to see which mistakes happen
- Gives fewer tools, with clear names and different jobs
- Writes descriptions that say when to use a tool, and when not
- Uses strict parameters: types, fixed lists, required fields
- Checks the input in code and returns a helpful error
- Measures tool choice with a fixed set of cases

### Good answer

First, I read the traces of twenty bad runs. I want to know if it chose the wrong tool, or the right tool with wrong values.

If the choice is wrong, the tools are often too similar. So I reduce the number, give clear names, and write in the description when to use the tool and when not. Often I make one tool for a full task and not five small ones for each API call.

If the parameters are wrong, I make them strict. A status is a fixed list, not free text. A date has one format. And my code checks everything, because the model only suggests a call. My code runs it.

When the check fails, I return a useful error: "The order id must have eight digits. Use search order first." The model can then repair its own call.

Then I run the same set of cases before and after the change, and compare how often the right tool was used.

### Many people say
"I'd write a better system prompt and take a stronger model." Both can help a little. But if two tools are called "get order" and "find order", a strong model must also guess. And without reading the failed runs, nobody knows if the tool was wrong or only a date.

### Follow-up

What does the Model Context Protocol, MCP, change here?

### Follow-up answer

MCP is an open standard to connect tools and data to AI applications. I build a server once, and several clients can use it. That saves integration work. But it doesn't make a tool good or safe. I still need clear descriptions, access rights and only servers that I trust.

## Q3 · Which limits do you put around an agent before it touches real systems?

seconds: 120

### Points

- Sets a maximum for steps, time and cost of a run
- Gives an own identity with the least rights, or acts with the user's rights
- Puts limits in code, not only in the prompt
- Asks a human before actions that can't be undone
- Makes actions safe to repeat, with an idempotency key
- Logs every step and has a way to stop everything

### Good answer

I plan as if the agent will do something wrong one day. So the limits are in code, not only in the prompt. A prompt is a wish, and code is a wall.

First, each run has a maximum number of steps, a time limit and a budget. Second, rights. If it works for a user, it uses the rights of this user and never more. If it works alone, it has its own identity with very small rights. Reading is separate from writing.

Third, a human approves actions that are expensive or can't be undone, such as a payment or an email to a client. Small actions with an easy undo can run alone.

Fourth, tools must be safe to repeat. An agent may try again after a timeout. With an idempotency key, the second call doesn't create a second refund.

Last, each step is logged: the goal, the tool, the input, the result. And there is one switch that stops all runs.

### Many people say
"I write clear rules in the system prompt, and we test it well before the release." Both are needed. But tests show only the cases that we thought of, and a text from outside can bring a new one. The real question is what the agent can still do when it ignores the rules.

### Follow-up

Users click "Approve" without reading. What now?

### Follow-up answer

Then the approval is only decoration. I ask less often, only for risky actions. And I show the important facts: "Refund 4,000 rupees to Raju, reason: damaged item." For very large amounts, a second person approves. I also check how fast people click. Two seconds means that nobody reads.

## Q4 · Your refund agent worked well for a month. This morning, finance found thirty customers who were refunded twice last night. What do you do?

seconds: 150

### Points

- Stops the refund tool at once, and keeps read access
- Finds all affected customers from the logs, not only the thirty
- Reads the traces to find the real reason, such as a retry after a timeout
- Fixes it in the tool: an idempotency key and a check for earlier refunds
- Decides with finance how to handle the money
- Brings it back in steps, with a daily limit and an alert

### Good answer

First, I stop the refund tool. The agent can still answer questions, but it can't move money. For now, people do the refunds.

Then I look for the real number. Finance found thirty, but I compare all refunds of the last days with the orders. Finance and support decide together how to handle the money and what we tell the customers.

Next, the reason. I read the traces of three or four cases. My first guess is a timeout. The payment system was slow, the tool returned an error, and the agent tried again. But the first refund had worked. Our tool was not safe to repeat.

So the fix is in the tool, not in the prompt. Each refund gets a key made from the order and the return, and the payment service accepts it only once. The tool also checks if there is already a refund. I add a daily limit and an alert.

Then we go back slowly: first with human approval, later alone for small amounts.

### Many people say
"I go back to the last version of the prompt and test the agent again." Perhaps nobody changed the prompt, because it worked well for a month. While we test, the tool can still pay out money. And thirty is only the number that finance has found until now.

### Follow-up

Someone suggests adding "never refund twice" to the prompt. Is that enough?

### Follow-up answer

No. The agent didn't know that the first refund had worked, so the rule would not help. And a model follows a rule most of the time, not always. Money needs a guarantee, and that comes from code and the database. I can add the sentence, but I don't count on it.

## Q5 · The team wants to replace one agent with five specialised agents that talk to each other. "Like a real team," they say. What do you think?

seconds: 120

### Points

- Is careful: more agents don't automatically give better results
- Says every handover can lose information
- Mentions more calls, more cost, slower runs and harder debugging
- Tries one agent with better tools and context first
- Names good reasons: parallel work, separate rights, very different contexts
- Compares both with the same test cases

### Good answer

It sounds nice, but I would be careful. Agents know only what is in their own context. Each handover is a short summary, and important details get lost. We also get more calls, more cost, longer runs and harder debugging.

So I ask, "What is the problem with the one agent?" If it has forty tools, maybe we should clean the tools. If its context is full, we should send less text. This often solves the problem without a second agent.

There are good reasons for several agents. One is parallel work, for example five independent searches at the same time. Another is separate rights: one agent reads emails from outside, and a different one can write to the database. A third is a fresh view: a second agent checks the result of the first.

If we do it, I like one leader that gives clear tasks to the others. And we compare both designs on the same cases: success, cost and time.

### Many people say
"Yes, it's like microservices: one job for each agent." The picture is nice. But between services, a contract fixes the form of the data. Between agents, there is often only free text, and a small misunderstanding grows from one to the next. Nobody has asked yet what is wrong with the single agent.

### Follow-up

How do you decide who is responsible when the five agents give a wrong result?

### Follow-up answer

Agents are never responsible; a person is. Each agent system has an owner in the team. For the technical search, I need one trace id over all agents, with every handover saved. Then I can see where the wrong fact came in, and repair this place.

## Tips

- Ask if the steps are known. If yes, offer a workflow first.
- Put safety in code and rights. Say clearly that a prompt is not a guarantee.
- Have one example ready where an agent failed, and what you changed after it.
