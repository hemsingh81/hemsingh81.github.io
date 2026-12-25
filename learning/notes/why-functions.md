---
title: Ch 2 · Azure Functions, and why not an API, a Logic App or a container
track: Why This Service?
date: 2026-12-25
summary: When Azure Functions is the right home for work that starts from an event, how it scales without breaking the database, and why you would choose an ASP.NET Core API, Logic Apps, a container job or a WebJob instead.
---

"I'd use a function, because it's serverless." That's a word, not a reason. A good answer says what starts the work, how long it runs, how many can run at once, and what stands behind it. After this page, you can say all four.

## Learning objectives

After reading this page, you'll be able to:

- Choose between Functions and an API, Logic Apps, a container job or a WebJob
- Pick a hosting plan with two or three questions
- Explain triggers and bindings, and when you'd rather write the call yourself
- Calculate how many calls hit the database when functions scale out
- Make a function safe against crashes, repeats and bad messages
- Say what to do when thousands of runs fail at the same moment

## In short

**Choose Azure Functions** when an event starts a short piece of work: a message, a file, a timer, or a rare HTTP call.

**Don't choose it** when the code serves people all day with steady traffic, or when one run works for many hours without steps.

A function is a small piece of code. Azure watches the event source, starts copies when work arrives, and stops them when it's done. On the serverless plan, you pay for runs and for memory while they run. The danger is the same as the gift: it scales fast. With the default settings, 100 copies with 16 messages each can reach a database that is built for a hundred connections.

## The story

Tuesday. Rohan has drawn the invoice job on the board: *order paid → Service Bus → function → PDF → Blob Storage*.

"Nice," says Kavita. "Why a function?"

"It starts from a message, and it needs only two seconds. And at night nobody orders, so it stops, and we don't pay for the runs."

"Good. That's a real reason. Now it's the festival sale. 40,000 orders in 20 minutes. What happens?"

"It scales out. That's the beauty of it."

"To how many copies?"

Rohan looks at the drawing. The number isn't there.

"And each copy takes how many messages at once?" asks Kavita.

"One?"

"The default is 16."

Suresh, who was on call last year, looks up from the laptop. "I remember that evening. The functions were fine. All green. The database was the red one. The shop uses the same database."

"So the invoices stopped the shop?"

"The *invoices* stopped the *shop*," says Suresh. "In the best hour of the year."

Rohan erases the word *beauty*. "Then we do it in the API. The API makes the PDF, and the customer waits two seconds longer."

"Is that better?" asks Kavita. "Why not?"

(The numbers are numbers of the story.)

## What it is

Azure Functions runs small pieces of code when something happens. You write the code and say what starts it. Azure brings the machines, watches the event source and adds or removes copies.

Think of **taxi drivers at a station**. When a train arrives, many taxis drive. When no train comes, nobody pays for driving. A web API is a bus: it drives all day, also when it's empty.

The comparison stops fitting in one place. A taxi carries one group at a time. One function copy can take **many messages at once**. That's cheap, but it hides how much work reaches your database.

This is the invoice job, with the parts that catch errors:

```mermaid
flowchart TB
  A["Order API<br/>stores the order"] --> Q["Service Bus queue<br/>invoices"]
  Q -->|"trigger"| F["Function makeInvoice<br/>at most 20 copies"]
  F --> D["Azure SQL<br/>reads the order"]
  F --> B["Blob Storage<br/>writes the PDF"]
  Q -->|"after 5 failed tries"| X["Dead-letter queue"]
  X --> P["Alert, a person looks"]
```

- The API answers the customer at once. The PDF comes seconds later.
- The queue holds the work, so a peak becomes a longer queue, not a dead database.

## Words you need

You can explain the whole service with these words.

| Word | Simple meaning |
|---|---|
| Function | One piece of code with one trigger |
| Function app | The box in Azure that holds one or more functions. They share settings and a release |
| Trigger | What starts the function. Each function has exactly one |
| Binding | A ready connection that reads or writes data for you. A function can have several, or none |
| Instance | One running copy of the function app |
| Concurrency | How many runs one instance does at the same time |
| Cold start | The wait while a first or new instance starts |
| Always-ready instance | A copy that you keep warm, and pay for |
| Host storage account | A storage account that Functions needs for its own notes and locks |
| Idempotent | Doing it twice has the same result as doing it once |
| Dead-letter queue | The place for messages that failed too often |
| Durable Functions | An extension for work with many steps. It remembers where it was |
| Isolated worker | Your .NET code runs in its own process, not inside the Functions host |

## The parts and settings

The plan is the first choice, because it decides scaling, network and price. This is the state as of December 2026. Limits change, so check before you promise.

| Plan | Scale to zero | Most instances | Time limit for a run | Private network | You pay for |
|---|---|---|---|---|---|
| **Flex Consumption** | Yes | 1,000, default limit 100 | 30 min default, no fixed maximum | Yes | Runs, memory while running, always-ready copies |
| **Premium** | No, at least 1 | 100, on Linux 20 to 100 | 30 min default, no fixed maximum | Yes | Instances per second, also when idle |
| **Dedicated** (App Service plan) | No | 10 to 30 | 30 min default, no fixed maximum | Yes | The plan that you have |
| **Container Apps** | Yes | 1,000, default 10 | 30 min default, no fixed maximum | Yes | CPU and memory of the copies |
| **Consumption** (old) | Yes | 200 on Windows, 100 on Linux | 5 min, at most 10 | No | Runs and memory |

- **Flex Consumption is the normal choice** for new apps. It runs on Linux only.
- The old Consumption plan is called *legacy* now. On Linux, it ends on 30 September 2028.
- Whatever the plan is, **an HTTP function must answer within 230 seconds**. The load balancer in front ends the wait. The function itself may go on.

These settings matter most for the invoice job:

| Setting | What it does | For Mango Basket |
|---|---|---|
| Plan | See above | Flex Consumption |
| Instance memory | 512, 2,048 or 4,096 MB. CPU grows with it | 2,048 MB, with 1 CPU core |
| Maximum instance count | The upper limit for each function or group | 20 |
| `maxConcurrentCalls` | Messages at once on one instance, default 16 | 4 |
| Always-ready instances | Warm copies, default 0 | 0 here, because nobody waits for the PDF |
| Service Bus delivery count | Tries before the dead-letter queue, default 10 | 5 |
| Managed identity | Login to Service Bus, SQL and storage | On, no connection strings |
| Host storage account | Keys, locks, timers, code package | Its own account for each app |
| Zone redundancy | Copies in several zones | On for the order functions, off for tests |

Two lines set the limits, one in Azure and one in the code:

```bash
az functionapp scale config set -g rg-shop -n mango-invoices --maximum-instance-count 20
```

```json
{ "version": "2.0",
  "extensions": { "serviceBus": { "maxConcurrentCalls": 4 } } }
```

Two details change your calculation. Always-ready copies come **on top of** the maximum instance count. And on a size with 2 CPU cores, `maxConcurrentCalls` counts for each core, so 16 becomes 32.

> **Careful:** zone redundancy on Flex Consumption keeps at least two always-ready copies for each function group. So the app no longer scales to zero, and you pay for them.

## The screens you should know

In the portal, look at the function app overview, the scale and concurrency page, one run in Monitor, and the dead-letter queue.

<!-- shots:start -->

**Azure Functions.** Create Function App form with the hosting plan choices.

<img src="shots/functions-create-hosting-plan.webp" width="1400" height="1211" loading="lazy" alt="Azure Functions: Create Function App form with the hosting plan choices.">

- **Functions Premium**: warm instances and private networking, for steady load.
- **App service plan**: runs functions on dedicated servers you already pay.
- **Container Image**: deploy your own container instead of code.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/azure-functions/media/functions-how-to-custom-container/function-app-create-container-functions-premium.png">source</a>, 2023, made smaller. The portal changes over time.</p>

**Azure Functions.** Integration view showing trigger, inputs, function and outputs.

<img src="shots/functions-bindings.webp" width="1400" height="635" loading="lazy" alt="Azure Functions: Integration view showing trigger, inputs, function and outputs.">

- **Trigger**: the one event that starts the function.
- **Inputs**: data read for you, here from Azure Cosmos DB.
- **Outputs**: where the result is written without extra client code.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/azure-functions/media/functions-integrate-storage-queue-output-binding/function-create-output-binding.png">source</a>, 2020, made smaller. The portal changes over time.</p>

**Azure Functions.** Scale out settings of a Functions Premium plan.

<img src="shots/functions-premium-scale.webp" width="855" height="398" loading="lazy" alt="Azure Functions: Scale out settings of a Functions Premium plan.">

- **Maximum Burst**: highest number of instances the plan can reach.
- **Always Ready Instances**: warm instances that avoid cold start for one app.
- **Enforce Scale Out Limit**: stops one app from scaling too far.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/azure-functions/media/functions-premium-plan/scale-out.png">source</a>, 2020, made smaller. The portal changes over time.</p>

**Azure Functions.** Application settings of a function app.

<img src="shots/functions-app-settings.webp" width="1400" height="695" loading="lazy" alt="Azure Functions: Application settings of a function app.">

- **AzureWebJobsStorage**: storage account the Functions runtime needs.
- **FUNCTIONS_WORKER_RUNTIME**: language the app runs, such as dotnet.
- **Deployment slot setting**: value stays with its slot during a swap.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/azure-functions/media/functions-how-to-use-azure-function-app-settings/azure-function-app-settings-tab.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**Azure Functions.** Monitor tab with recent runs of one function.

<img src="shots/functions-monitor.webp" width="964" height="423" loading="lazy" alt="Azure Functions: Monitor tab with recent runs of one function.">

- **SUCCESS**: shows at once which runs failed.
- **DURATION (MS)**: slow runs cost more and can time out.
- **Run in Application Insights**: open the query to dig into failures.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/azure-functions/media/functions-monitoring/monitor-tab-ai-invocations.png">source</a>, 2020, made smaller. The portal changes over time.</p>

**Logic Apps.** Create Logic App form with the workflow type.

<img src="shots/logicapps-create.webp" width="800" height="825" loading="lazy" alt="Logic Apps: Create Logic App form with the workflow type.">

- **Workflow Type**: Stateful keeps run history and survives restarts.
- **Enable log analytics**: sends run data for queries and alerts.
- **Region**: the place where the workflow runs.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/logic-apps/media/quickstart-create-example-consumption-workflow/create-logic-app-settings.png">source</a>, 2025, made smaller. The portal changes over time.</p>

**Logic Apps.** Logic Apps designer choosing the next action.

<img src="shots/logicapps-designer.webp" width="1120" height="821" loading="lazy" alt="Logic Apps: Logic Apps designer choosing the next action.">

- **Recurrence**: trigger that starts the workflow on a schedule.
- **Built-in**: runs inside Logic Apps, faster and often cheaper.
- **Service Bus**: ready connector, no client code to write.
- **Run history**: see each step of past runs.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/logic-apps/media/add-trigger-action-workflow/designer-overview-actions-standard.png">source</a>, 2026, made smaller. The portal changes over time.</p>

**Logic Apps.** Workflow with a schedule, actions and a condition.

<img src="shots/logicapps-workflow.webp" width="542" height="730" loading="lazy" alt="Logic Apps: Workflow with a schedule, actions and a condition.">

- **If travel time exceeds limit**: condition that splits the flow.
- **True**: branch that runs when the condition holds.
- **Create variable to store travel time**: keeps a value for later steps.

<p class="shot-by">Screen: Microsoft, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://github.com/MicrosoftDocs/azure-docs/blob/2b343c0d3a7f0d91e6e4794313f8c995ea1a18b2/articles/logic-apps/media/tutorial-build-scheduled-recurring-logic-app-workflow/check-travel-time-finished.png">source</a>, 2024, made smaller. The portal changes over time.</p>

**AWS Lambda.** These pages make a function that runs code only when called.

<img src="shots/aws-lambda-create.svg" width="760" height="746" loading="lazy" alt="AWS Lambda: These pages make a function that runs code only when called.">

- **Memory**: more memory gives more CPU and can run faster.
- **Timeout**: the function stops when this time is over.
- **Reserve concurrency**: guarantees capacity and also sets an upper limit.
- **Architecture**: the processor type that runs the code.

<p class="shot-by">Drawn for this page with the field names of the <a href="https://docs.aws.amazon.com/lambda/latest/dg/getting-started.html">AWS documentation</a>. It is not a screenshot, and the real page looks a little different.</p>

<!-- shots:end -->

## Triggers and bindings

A trigger answers "what starts it?". A binding answers "where does the data come from, and where does it go?".

These are the triggers you should know, each with a Mango Basket example:

| Trigger | Starts when | Example |
|---|---|---|
| HTTP | A request comes | A partner asks for a delivery status |
| Timer | The clock says so | Remove old baskets at 2 am |
| Service Bus | A message waits | Make an invoice |
| Queue Storage | A simple message waits | Make small product pictures |
| Blob Storage | A file arrives | Read a price list of a seller |
| Event Grid | Azure or an app reports an event | A photo was uploaded |
| Event Hubs, Kafka | A stream of events comes | Places of the riders |
| Cosmos DB | A document changes | Update the search index |

This function has one trigger and one output binding:

```csharp
public class MakeInvoice(IInvoiceService invoices)
{
    [Function("MakeInvoice")]
    [BlobOutput("invoices/{messageId}.pdf", Connection = "Files")]
    public async Task<byte[]> Run(
        [ServiceBusTrigger("invoices", Connection = "Bus")] ServiceBusReceivedMessage message,
        CancellationToken ct)
    {
        var order = message.Body.ToObjectFromJson<OrderPaid>();
        return await invoices.CreatePdfAsync(order.OrderId, ct); // same message, same file name
    }
}
```

The file name comes from the message ID. The order API sets this ID from the order number, because the default is a random value. If the message comes twice, the second run writes the same file again. Nothing is double.

**Bindings or your own SDK call?** Bindings save code for simple reading and writing. For the database, I often write the call myself. Then I control the transaction, the retry and the SQL text.

## How it scales, and how the database survives

For a queue, Azure calculates the number of instances with a simple division:

**wanted instances = waiting messages ÷ messages at once on one instance**

Take the festival evening. 40,000 invoice messages wait because the function was off for an hour. Look what the defaults do when all copies are running:

| | Defaults | With limits |
|---|---|---|
| Messages at once on one instance | 16 | 4 |
| Wanted instances | 40,000 ÷ 16 = 2,500 | 40,000 ÷ 4 = 10,000 |
| Allowed instances | 100 (default limit) | 20 |
| Runs at the same time | 100 × 16 = **1,600** | 20 × 4 = **80** |
| Time for all, at 2 seconds each | 50 seconds | 1,000 seconds, about 17 minutes |

With the defaults, 1,600 runs ask the database at the same time. With limits, it's 80. The customer gets the PDF some minutes later, and nobody notices. **The queue is the shock absorber, and the maximum instance count is the brake.**

Is 17 minutes good enough in the sale? New orders come at 40,000 ÷ 1,200 seconds = 33 each second. 80 runs of 2 seconds finish 40 each second. So the queue doesn't grow. That's the check you should do aloud.

> **Mini-challenge:** the PDF library gets slower, and one run now needs 4 seconds. Is the limit of 20 instances still right?

<details><summary>Answer</summary>

80 runs of 4 seconds finish 20 each second. But 33 orders come each second. The queue grows by 13 each second, about 15,600 messages in 20 minutes. After the sale, it empties again. If a delay of about 13 minutes is fine, do nothing. If not, ask the database team if 140 calls at once are allowed, and raise the limit to 35.

</details>

Two more facts help in an interview. All HTTP functions of an app scale together as one group on Flex Consumption. A Service Bus function scales alone. And all Flex apps in one region share a quota, by default 250 CPU cores for a subscription.

## Durable Functions: work with many steps

A normal function forgets everything when it ends. **Durable Functions** remembers. You write the steps as normal code, and the service stores the progress after each step.

It has three parts. The **client** starts the work. The **orchestrator** decides the order of the steps. The **activities** do the real work.

This picture shows an order with a refund at the end, because the stock is empty:

```mermaid
sequenceDiagram
  participant C as Client function
  participant O as Orchestrator
  participant P as Activity payment
  participant S as Activity stock
  participant R as Activity refund
  C->>O: Start order 4711
  O->>P: Take the money
  P-->>O: Done, progress is stored
  O->>S: Reserve the goods
  S-->>O: Failed, nothing left
  O->>R: Give the money back
  R-->>O: Done
  Note over O: After a crash, it continues here, not at the start
```

- Use it for steps that depend on each other, for waiting on a person, and for many parallel parts with one result.
- The orchestrator runs its code again from the start after each pause. So it must not read the clock, a random number or the database directly. Activities do that.
- For new projects, Microsoft recommends the **Durable Task Scheduler** as the place for the progress. It replaces the older way with tables and queues in storage.

For one single step, a queue is enough. More on the patterns in [data and workflow patterns](#arch-data-workflow-patterns).

## Approvals: status column or workflow engine

**Choose by the shape of the process.** A **workflow engine** is a product that runs a process step by step and remembers where each case stands. A holiday request with one approver doesn't need one. Keep a status column, one table in code of allowed moves, and a history table of who did what. Think about an engine when several of these meet: parallel approvals, deputies, time limits, steps to undo, and many such processes. The engine also costs something: learning, running it and new ways to test. Try your ugliest real case in it for two weeks before you decide.

**A delayed job must look again.** A job planned on Monday knows only Monday. By Thursday the holiday request may be approved or withdrawn. So at the moment of sending, load the case and ask: "Is it still waiting at this step?" Removing the job after an approval helps, but this check is what makes it safe. After an outage, hundreds of due jobs can run at once. Group them into one message for each person. Decide whether days means working days. Alert when a job is late.

**An approval belongs to one version.** A manager says yes to two days, and the employee changes it to two weeks. A status "approved" stays true, although nobody approved the new request. Give each request a version number, and store it with the approval. A change to an important field creates a new version that waits again. The approve button sends the version that was on the screen. If it's old, refuse the click. Check the version once more before anything is ordered or paid.

## A private Functions app needs a private way to its storage

The **Functions host** is the program that loads and runs your functions. It needs a storage account before it can do anything. In some plans, such as Elastic Premium, your code itself can sit in a file share there. So when you close the public network of the storage account, you can cut off the app from its own code. The host then fails to start, and your code is not the cause.

One private endpoint for blobs isn't enough. Build in this order:

1. Create the virtual network and the subnet that the app will use for outgoing calls.
2. Add private endpoints for each storage service that the app uses: blob, file, queue and table.
3. Link the matching private DNS zones to the network. Check any custom DNS server too.
4. Turn on VNet integration, and route the content share through the network. The setting is `vnetContentShareEnabled`.
5. Start the app and check that it runs.
6. Only now close public access on the storage account.

To check names, open the console of the app and resolve the storage addresses. Each must give a private address. Then restart the app, because a running host can hide a broken path until the next start.

## Moving to Flex: check where the code lands

A pipeline can show green while the new function app has no functions. The upload worked, but the code went to a place that the plan doesn't read.

Linux Consumption and Flex Consumption take code in different ways. For code packages, Flex supports one method, called **one deploy**. The package ends up in a storage container that the app's deployment settings name. Old habits, such as the `WEBSITE_RUN_FROM_PACKAGE` app setting, don't belong on Flex.

There is also no in-place switch. You create a new Flex app, set it up, deploy to it and then move the traffic.

Check these before you trust the pipeline.

1. **The deploy step.** Use a current task or command that says it supports Flex.
2. **The package.** `host.json` must be at the root of the zip, not inside a folder.
3. **The settings.** Runtime and version are set in `functionAppConfig`, not in the old app settings.
4. **The list of functions.** After deploy, ask Azure which functions it found. Fail the pipeline if the list is empty or short.
5. **The triggers.** Send one test message or request and see it handled.

Step 4 matters most. "Upload succeeded" says only that a file arrived. For illustration, a team expects six functions. The pipeline counts them and stops at zero, before any traffic moves.

Keep the old app until the new one has done real work. Be careful with timer and queue triggers: two running apps may both do the same job.

## Why this one, and not that one

First the facts side by side, as of December 2026.

| | Functions, Flex | ASP.NET Core API on App Service | Logic Apps | Container Apps job | WebJob |
|---|---|---|---|---|---|
| Starts from | Events, timer, HTTP | HTTP | 1,400+ connectors, timer, HTTP | Hand, timetable, event | Timetable, loop, hand, or a queue with the WebJobs SDK |
| You write | Code | Code | A flow in a designer | Any container | Code or script |
| Scale to zero | Yes | No | Yes, in the Consumption plan | Yes | No |
| Most copies | 1,000 per group | 30 in Premium | Azure decides, with limits per action | You set it for each run | The instances of the plan |
| Longest run | No fixed maximum | 230 or 240 s for an answer | 90 days | You set the timeout | As long as the app lives |
| Remembers steps | With Durable | No | Yes | No | No |
| You pay for | Runs and memory | Instances per hour | Each action, or a plan | CPU and memory while it runs | Nothing extra |

### Functions or an ASP.NET Core API?

**For the shop API: ASP.NET Core. For the invoice PDF: a function.**

What decides:

- **Traffic.** The shop gets 300 requests a second all day. A function saves money by sleeping, and this one would never sleep.
- **First answer.** After a pause, the first call can wait for a cold start. A customer in the shop notices this. A queue doesn't.
- **Size of the program.** An API with 60 paths, shared middleware and one login rule is easier to keep in one ASP.NET Core project.
- **Start.** For messages, files and timers, the function brings the listener. In the API, you'd write and run it yourself.

With the API, you pay for machines that are always there. With functions, you pay for work. The risk of functions is hidden pressure on the database. The risk of the API is a slow job in the same process as the customers.

**I'd change my mind when** the API is small and quiet, for example 200 calls a day from one partner. Then I'd write HTTP functions.

### Functions or Logic Apps?

**For "new seller signs up → create a folder → send a Teams message → add a row": Logic Apps. For the invoice: Functions.**

What decides:

- Logic Apps has more than 1,400 ready connectors, for example for SAP, SharePoint and Teams. With Functions, you write each of these calls.
- Business people can read the flow in the designer. Every step of every run is stored, so you see where it stopped.
- Complex rules get ugly in a designer. Code has unit tests, reviews and a normal diff.
- In the Consumption plan, Logic Apps counts **each action**. 180,000 orders with 10 actions are 1.8 million paid actions a day. That's a good number to say aloud.

**I'd change my mind when** the invoice process needs an approval by a person and three foreign systems, but only 50 times a day. Then the designer wins. Both can work together: the flow calls a function for the hard part.

> **Mini-challenge:** a flow in Logic Apps runs 100 times a day and has 12 actions. Somebody wants to rewrite it as a function "to save money". What do you ask?

<details><summary>Answer</summary>

"How much do we save?" 100 × 12 are 1,200 actions a day, which is little. A rewrite costs days of work, and the business people lose the picture of the flow. I'd leave it. The same question with 180,000 runs a day has another answer.

</details>

### Functions or a Container Apps job?

**For the PDF of one order: a function. For the monthly report that runs 3 hours with a special tool: a job.**

What decides:

- A job runs **any container**: a tool in Python, a video converter, an old command-line program. Code-only Flex apps have no own system packages; container support there is still in preview.
- Functions are made for many short runs. A job is made for a run with a start and an end.
- Flex gives at most 4,096 MB of memory for each instance. Container Apps can give more.
- When Azure removes an instance, a running function gets up to 60 minutes to finish, but only 10 minutes during a platform update. For a run of 3 hours, that's a risk.

Both cost nothing when nothing runs. With a job, you build and patch an image. More in [Container Apps](#why-container-apps).

**I'd change my mind when** the report can be cut into small steps. Then Durable Functions with 11 parallel parts, one for each city, is faster and safer.

### Functions or a WebJob?

**For a small nightly clean-up next to an existing website: a WebJob is fine. For everything that grows: Functions.**

What decides:

- A WebJob uses the machines of the website, so it has no extra price. It also takes their CPU.
- Functions scale by themselves with the queue. WebJobs scale only with the website.
- Functions support six languages with bindings. A WebJob can run any script, but the WebJobs SDK with its bindings is only for C#.

**I'd change my mind when** the job is tiny, the website exists, and nobody wants another resource to look after.

## The same job on AWS

The twin is **AWS Lambda**. The idea is the same, but some details differ.

| | Azure Functions | AWS Lambda |
|---|---|---|
| Time limit | No fixed maximum on Flex and Premium | 30 minutes. On Lambda Managed Instances, up to 90 for calls that nobody waits for |
| Memory | 512 to 4,096 MB on Flex | 128 MB to 10,240 MB |
| Calls at once in one copy | Many, you set it | One, in the normal model |
| Default limit | 100 instances for each app or group | 1,000 runs at once for an account in a region |
| Against cold starts | Always-ready instances | Provisioned concurrency, or SnapStart |
| Many steps | Durable Functions | Step Functions, or Lambda durable functions |
| Brake for a queue | Maximum instances × concurrency | Maximum concurrency of the SQS connection, from 2 to 1,000 |
| Own storage account | Needed | Not needed |

The third line surprises people. In normal Lambda, 1,000 calls at once mean 1,000 copies. Each copy has its own database connection, so teams put RDS Proxy in between. In Azure Functions, one copy can serve 16 calls and share one connection pool.

The time limit is a trap too. For many years it was 15 minutes, and many people still say so. The AWS page of December 2026 says 1,800 seconds.

## When it breaks

**What if the function crashes in the middle of a message?**
- *First look:* the exception in Application Insights, and the delivery count of the message.
- *First action:* usually none. The message was only locked, not deleted. Service Bus gives it to another run.
- *Lasting repair:* make the function idempotent, because the first half may have happened already.

**What if one bad message fails again and again?**
- *First look:* the dead-letter queue. The message says why it's there.
- *First action:* let the others go on. After 10 failed tries by default, the bad one leaves the queue by itself.
- *Lasting repair:* fix the cause, then send the message back with a small tool. Set an alert on the dead-letter count, or nobody will ever look.

**What if thousands of runs fail at the same time?**
- *First look:* what do they share? Group the errors by type and by dependency. One reason with thousands of failures is a shared part: SQL, a key, an identity, a release.
- *First action:* stop the harm. Disable the function, so that the messages wait safely in the queue. Or roll back the last release.
- *Lasting repair:* limits, a circuit breaker, and an alert that counts errors for each dependency. Then start again **slowly**, with 5 instances first.

This query answers "one cause or many?":

```kusto
AppExceptions
| where TimeGenerated > ago(15m)
| summarize errors = count(), firstSeen = min(TimeGenerated) by ProblemId, OperationName
| order by errors desc
```

**What if the database can't take the load?**
- *First look:* number of instances × concurrency, next to the connections of the database.
- *First action:* lower the maximum instance count. It works without a new release.
- *Lasting repair:* write in batches, add the missing index, and test with a full queue.

**What if the timer function runs late, or not at all?**
- *First look:* the host storage account. The timer keeps its lock and its last run there.
- *First action:* start the job by hand. Check `IsPastDue`: it's true when the run is late.
- *Lasting repair:* one storage account for each app, and a job that can catch up a missed day.

**What if the file function starts minutes after the upload?**
- *First look:* is it the old polling blob trigger? On the Consumption plan, it can be up to 10 minutes late after a quiet time.
- *First action:* tell the users that the file is safe.
- *Lasting repair:* use the blob trigger with **Event Grid** as the source. Flex Consumption accepts only this kind.

**What if a big Azure failure hits many services at once?**
- *First look:* Azure Service Health, and which user journeys still work.
- *First action:* bring back the service first, search for the cause later. Switch off side features, keep orders in the queue, and move to the second region if you have one.
- *Lasting repair:* retries with growing waits, a circuit breaker, and a tested plan. See [staying up](#why-recovery).

## Questions they really ask

### Basics

**How would you explain Azure Functions as an architect?**
<details><summary>Answer</summary>

Azure Functions is event-driven compute: a message, a file, a timer or an HTTP call starts a small piece of code. Azure adds and removes copies, and on the serverless plan I pay for the work, not for waiting machines.

I choose it for short work that comes in waves, such as invoices or photos. I don't choose it for an API with steady traffic all day.

I also say what I give up. There can be cold starts. An HTTP answer must come within 230 seconds. Many small functions are harder to follow than one program. The fact that decides is the load behind it: instances times concurrency. The database must survive this number.

*Also asked as: "What would an architect say about Azure Functions?"*

</details>

**What is the difference between a function and a function app?**
<details><summary>Answer</summary>

The function is the code with its trigger. The function app is the box in Azure around one or more functions. All functions in it share the settings, the identity, the runtime and the release. So I put functions together that change together. The invoice function and the rider function don't belong in one app.

</details>

**Can a function have several triggers or bindings?**
<details><summary>Answer</summary>

One trigger, always exactly one. Bindings: none, one or many, for reading and writing. If two events should start the same work, I write two small functions that call the same class.

</details>

**What are the different triggers in Azure Functions?**
<details><summary>Answer</summary>

The main ones are HTTP, timer, Service Bus, Queue Storage, Blob Storage, Event Grid, Event Hubs, Kafka and Cosmos DB. Each function has exactly one trigger, and the trigger starts the code.

HTTP starts on a request, and the timer on a schedule. Service Bus and Queue Storage start when a message waits. Blob Storage and Event Grid react when something is new, for example a file. Event Hubs and Kafka bring a stream of events. Cosmos DB starts when a document changes.

The trigger also decides what happens after an error. A failed queue message comes again by itself. A failed HTTP call doesn't, so the caller must try again.

*Also asked as: "Which trigger types does Azure Functions have?"*

</details>

**Which trigger do you use for scheduled jobs in Azure Functions?**
<details><summary>Answer</summary>

The timer trigger. I give it a CRON expression, for example for every night at 2 o'clock. Azure starts the function at that time.

Azure Functions uses a form with an extra field for the seconds, called NCRONTAB. The time is UTC by default. With many copies of the app, the timer still runs only once. The host takes a lock in its storage account.

The limit: by default, a failed timer run isn't repeated. The next run comes at the next time in the schedule, unless I add a retry policy. So the job must be able to catch up a missed day, and an alert tells me when it fails.

*Also asked as: "What trigger is used for scheduled jobs?" · "How do you run a function every night?"*

</details>

**Does Azure Functions need a storage account?**
<details><summary>Answer</summary>

Yes, plan with one. The host keeps its keys, timer locks and the code package there. Durable Functions may keep its progress there too. If somebody deletes this account or blocks its network, the app stops. So it gets its own account for each app, and it isn't used for customer files.

</details>

**Which .NET model do you use?**
<details><summary>Answer</summary>

The **isolated worker model**. My code runs in its own process, so I choose the .NET version and have normal middleware and dependency injection. The old in-process model lost its support on 10 November 2026. .NET 8 ended on the same day. So for a new project, I take .NET 10 with the isolated worker.

</details>

**Where do tools fit in with Azure Functions?**
<details><summary>Answer</summary>

I use Visual Studio or VS Code with Core Tools to write and test a function on my machine. A pipeline and Bicep bring it to Azure, and Application Insights watches it in production.

So the tools stand around the function, and none of them is part of my code. Core Tools runs the real Functions host locally. Azurite plays the storage account there. GitHub Actions or Azure DevOps builds and deploys one package.

The limit: a local test doesn't show everything. Scaling, the private network and the rights of the managed identity exist only in Azure. So I also need a test environment there, before production.

*Also asked as: "Which tools do you use for Azure Functions?"*

</details>

**Can you build a REST API with functions? Should you?**
<details><summary>Answer</summary>

You can: an HTTP trigger has methods and routes, such as `GET /orders/{id}`. I do it for small, quiet or uneven APIs. I don't do it for a big API with steady traffic and many shared rules. The cost advantage is gone then, and ASP.NET Core gives more order.

*Also asked as: "Can Azure Functions be used as REST APIs?"*

</details>

**Azure Functions or ASP.NET Core: when would you choose each?**
<details><summary>Answer</summary>

I choose Azure Functions for short work that an event starts, or for a small API with long quiet times. I choose ASP.NET Core for a large API with steady traffic.

An API that's busy all day never sleeps, so paying for each run saves nothing there. ASP.NET Core also keeps login rules, middleware and 60 endpoints in one project. Functions brings the listener for queues, files and timers, so I write less code for these.

Both work well together: the ASP.NET Core API takes the order, and a function makes the invoice. Two facts decide: the traffic over the day, and whether a person waits for the answer.

*Also asked as: "Azure Functions vs ASP.NET Core"*

</details>

**Azure Functions or Logic Apps: what is the difference?**
<details><summary>Answer</summary>

In Azure Functions, I write code. In Logic Apps, I build a workflow in a designer, with more than 1,400 ready connectors.

The connectors reach systems such as SAP, SharePoint and Teams. I take Logic Apps to connect systems and to wait for an approval. Business people can read the flow, and the history shows each step of each run. I take Functions for complex rules, because code has unit tests and reviews.

The number of runs decides too. In the Consumption plan, Logic Apps counts each action, so a busy flow with many actions gets expensive. Both can work together: the flow calls a function for the hard part.

*Also asked as: "Azure Functions vs Logic Apps" · "When do you use Logic Apps, and when Functions?"*

</details>

### Scaling and speed

**1,000 requests arrive at once. Do you get 1,000 instances?**
<details><summary>Answer</summary>

No. It depends on the concurrency. On Flex Consumption with 2,048 MB, one instance takes 16 HTTP calls at once by default. So 1,000 calls want about 63 instances. They don't all exist in the first second, so some calls wait. Then the limits count: the maximum for the app, and the quota for the region.

</details>

**10,000 events arrive at the same moment. How do you handle them?**
<details><summary>Answer</summary>

I put them in a queue first. The queue takes them in seconds and loses none. Then the functions work at a speed that the database can carry: instances times concurrency. I check that the queue empties fast enough for the business. If the caller needs the answer at once, a queue doesn't help. Then I need warm instances, a cache and a rate limit.

</details>

**How do you handle a sudden traffic peak?**
<details><summary>Answer</summary>

First I ask: must somebody wait for the answer? If not, a queue takes the peak, and nothing else changes. If yes, I keep always-ready instances for the first seconds and let the rest scale out. I cache what is the same for all. And I refuse too many calls with 429, so that most customers still get an answer.

</details>

**What is a cold start, and how do you make it smaller?**
<details><summary>Answer</summary>

It's the time to get a machine, start the host and load my code. It hurts only when somebody waits. Always-ready instances on Flex, or the Premium plan, remove most of it. In the code, I use fewer packages and do less at the start. For a queue function, I don't care about two seconds.

</details>

**Which Azure Functions plan reduces cold starts?**
<details><summary>Answer</summary>

Flex Consumption with always-ready instances, or the Premium plan. Both keep some copies warm, so the first caller doesn't wait for a new machine.

On Flex Consumption, the number of always-ready instances is 0 by default. So I must set it, for example to 2 for the HTTP functions. Premium always has at least one warm instance, and I pay for it also when nothing happens. A Dedicated plan with Always On runs all the time, so a cold start is hardly a topic there.

The limit: if a peak is larger than the warm copies, new ones still need time to start. For a queue function, I keep the number at 0, because nobody waits.

*Also asked as: "Which plan reduces cold start?"*

</details>

**Can a function connect directly to a database?**
<details><summary>Answer</summary>

Yes, with the normal SQL client or EF Core. Three rules keep it healthy. Sign in with the managed identity. Let the client manage its pool, and never build a new pool for each run. And calculate the most connections: instances × concurrency. In our story, 1,600 without limits, and 80 with limits.

</details>

**How do you stop Azure Functions from overwhelming the database?**
<details><summary>Answer</summary>

I put a queue in front, and I limit how many runs work at the same time. This number is the maximum instance count times the concurrency of one instance.

For example, 20 instances with 4 messages each are at most 80 runs. With the default settings, it can be 1,600. So I first ask how many calls the database can take, and then I set both limits. I also make each run cheaper: one shared connection pool, writes in batches, and the right index.

The price is time, because the queue gets longer in a peak. For invoices, that's fine. If a person waits for the answer, I add a cache and refuse too many calls.

*Also asked as: "How can I prevent Azure Functions from overwhelming a database?" · "How do you protect the database when functions scale out?"*

</details>

**Which plan do you choose?**
<details><summary>Answer</summary>

Three questions. Is there quiet time? Then Flex Consumption. Do I need Windows with a private network, slots or always warm instances? Then Premium. Do I already pay for an App Service plan with free space? Then Dedicated. If the functions live next to containers, I host them in Container Apps.

</details>

### Reliability

**How do you make functions reliable?**
<details><summary>Answer</summary>

A queue in front, so that work isn't lost. Retries for short problems. A dead-letter queue for bad messages, with an alert. Idempotent code, because every retry can repeat work. A limit for the scale-out. And I watch the age of the oldest message, not only the errors.

*Also asked as: "How do you make Azure Functions reliable?"*

</details>

**What does idempotency mean in Azure Functions, and why is it important?**
<details><summary>Answer</summary>

Idempotency means that doing the same work twice has the same result as doing it once. It's important because triggers such as Service Bus deliver at least once, so my function can get the same message twice.

This happens, for example, when the function crashes after the work, but before the message is completed. Without protection, the customer pays twice or gets two invoices.

So each job has a key, such as the order ID. I save it with a unique index, in the same transaction as the result. A file gets a fixed name, so a second run only writes it again. The limit: a payment partner isn't in my transaction, so I send it the same key.

*Also asked as: "Why must an Azure Function be idempotent?"*

</details>

**What is idempotency, and how do you build it?**
<details><summary>Answer</summary>

Service Bus delivers a message at least once, so sometimes twice. If the function takes a payment, twice is terrible.

I give each payment a key, for example the order ID. A table has a unique index on this key. The insert and my own data change are in one transaction, so the second try hits the index and stops. The payment provider isn't in my transaction, so I send it the same key.

Checking first and writing later isn't enough: two runs can check at the same time.

</details>

**How do you design a file-processing system?**
<details><summary>Answer</summary>

The seller uploads the price list straight to Blob Storage. Event Grid reports the new file. The function checks type and size, reads it in parts and writes good rows in batches. Bad rows go into an error file. The status is in a table, so the seller sees the progress. A file with the same hash isn't read twice.

*Also asked as: "How would you design a file-processing system using Azure Functions?"*

</details>

**How do you design order processing with functions?**
<details><summary>Answer</summary>

The API stores the order and answers. An outbox sends "order paid" to a Service Bus topic. Stock, picking, delivery slot, invoice and message are five functions with own subscriptions. Each can fail and repeat alone. If payment and stock must succeed together, I use Durable Functions as a saga, with a refund as the way back.

*Also asked as: "How do you design a system for order processing using Azure Functions?" · "An order-processing system with Azure Functions"*

</details>

**Is a retry policy in Functions the same as the retry of Service Bus?**
<details><summary>Answer</summary>

No. For Service Bus, the message returns to the queue and is counted, up to the delivery limit. Retry policies of the runtime exist for triggers like Event Hubs, Kafka, Cosmos DB and timers, where no message can go back. If I also retry inside my code with Polly, the numbers multiply: 3 tries × 10 deliveries are 30 calls.

</details>

### Security and settings

**How do you secure functions?**
<details><summary>Answer</summary>

For HTTP: users and apps show a token from Microsoft Entra ID, and API Management or the app checks it. For the way out: a managed identity with small rights. The network: private endpoint and VNet integration. A timer or queue function has no public address of its own, but the app has one. So I switch off public access there too.

*Also asked as: "How do you secure Azure Functions?"*

</details>

**Function keys or Entra ID? Why do companies prefer Entra ID?**
<details><summary>Answer</summary>

A key is a shared password in the call. It doesn't say who calls, it has no end date, and it often lands in a log file. A token names the caller, ends after a short time and carries roles. One place can block it. Microsoft says it too: keys make unwanted access harder, but only real sign-in protects the function.

</details>

**Where do secrets and settings live?**
<details><summary>Answer</summary>

Normal settings are app settings, one set for each environment. .NET reads `Bus__Queue` as `Bus:Queue`. For Azure services, I use the managed identity and store no secret. Foreign secrets are in Key Vault, and the app setting holds only a reference. Nothing secret goes into Git, also not into `local.settings.json`.

</details>

**How do you separate development, test and production?**
<details><summary>Answer</summary>

Own resources, own identities and own data for each, best in separate subscriptions. The code package is built **once** and moves from test to production. Only settings differ. If I build again for production, I ship something that nobody has tested. Rollback means: deploy the last good package. So database changes must fit both versions.

*Also asked as: "What should be separated between Dev, QA and production?" · "What should be separated?"*

</details>

### Release and operations

**How do you deploy functions?**
<details><summary>Answer</summary>

By hand from Visual Studio or the Core Tools only for learning. For real, a pipeline in GitHub Actions or Azure DevOps builds, tests and deploys one zip package. Bicep or Terraform creates the app, the plan and the identity.

Premium has slots for a swap. Flex Consumption has no slots. There, a rolling update replaces the copies in groups. As of December 2026, it's in preview. CI, CD and release styles are in [monitoring and releases](#why-monitor).

</details>

**How do you watch functions in production?**
<details><summary>Answer</summary>

Application Insights shows runs, errors, duration and calls to SQL. For queue work, the best number is the **age of the oldest message**. It tells me if customers wait, also when there are no errors. Alerts: this age, dead letters above zero, and the error rate. I use sampling for logs, or a busy function fills the workspace.

*Also asked as: "How do you monitor Azure Functions?"*

</details>

**How do you debug a function in production?**
<details><summary>Answer</summary>

I don't attach a debugger to production. I take one failed run and follow its operation ID through the logs: message, SQL call, exception with line number. Then I run the same message on my machine against test data. That works only if the code logs useful things: order ID, step, duration. No personal data.

</details>

**What are the limits of Azure Functions?**
<details><summary>Answer</summary>

Cold starts on the serverless plans. 230 seconds for an HTTP answer. 4,096 MB of memory on Flex. No Windows on Flex. No memory between runs. A quota for each region. And many small functions are harder to follow than one program. None of this matters for invoices. All of it matters for a shop API.

</details>

**What is the biggest mistake with Azure Functions?**
<details><summary>Answer</summary>

To see a function as "a small API without a server" and to forget what is behind it. Then four things are missing: a limit for the scale-out, a queue in front, idempotent code, and somebody who reads the dead letters. The function scales perfectly and takes the database down. I always say the biggest number first: instances × concurrency.

</details>

**How do you make functions highly available?**
<details><summary>Answer</summary>

In one region: zone redundancy, and zone-redundant storage for the host account. Service Bus and SQL must survive a zone as well. For a region failure, the same app exists in a second region, but its queue functions are switched off until we move. If both regions read, each message must belong to one region only. Front Door sends the HTTP calls to the healthy side.

*Also asked as: "How do you design highly available Azure Functions, and which architecture do you use?"*

</details>

## Say it in an interview

**1. "Why a function here, and not your API?"**

> "The invoice starts from an event, not from a person who waits. It takes two seconds, and it comes in waves. So a function fits: it has the Service Bus trigger, it scales with the queue, and it costs nothing at night. In the API, the customer would wait longer, and a PDF problem could slow the shop. But I'd set limits. 20 instances with 4 messages each give 80 calls to the database at most. I'd move it to a container job if the PDF needed a special tool or hours of work."

**2. "Why Functions and not Logic Apps?"**

> "I look at three things: how many foreign systems, how complex the rules are, and how often it runs. For a few runs a day through Teams, SharePoint and an approval, I'd take Logic Apps. The connectors are ready, and everybody can read the flow. Our invoice runs 180,000 times a day with tax rules in C#. With ten actions each, that would be 1.8 million paid actions. So I want code, tests and a price for each run. They also work together: the flow for the steps, a function for the hard part."

**3. "Thousands of functions are failing right now. What do you do?"**

> "First I protect the data: I disable the function, and the messages stay in the queue. Then I look for the thing that all failures share. I group the exceptions and check what changed in the last hour: a release, a key, a limit. If it was the release, I roll back. If it's SQL, more functions only make it worse, so I wait for SQL. Then I start again with a few instances and watch the oldest message. After that comes the review: a limit, a circuit breaker and an earlier alert."

## Check your understanding

**1. A job must run every night at 2 am for 4 minutes. There's an App Service plan with a lot of free CPU at night. What do you choose?**
<details><summary>Answer</summary>

Both answers can be right. A timer function on Flex costs almost nothing and stands alone. A WebJob or a function on the existing plan costs nothing extra. I'd take the timer function, because it keeps working when the website moves away. If the team wants fewer resources, the plan is fine.

</details>

**2. The maximum is 50 instances, `maxConcurrentCalls` is 16, and the database allows 400 connections. Is this safe?**
<details><summary>Answer</summary>

No. 50 × 16 = 800 runs at once. If each needs a connection, the database refuses half of them. And the shop needs connections too. Give the function a part, for example 200: 25 instances with 8 calls.

</details>

**3. A video converter runs 90 minutes with a command-line tool. Function, yes or no?**
<details><summary>Answer</summary>

Better a Container Apps job. The tool goes into the image, and one run has a start and an end. A function on Flex has no fixed time limit, but a platform update leaves it only 10 minutes to finish. You'd lose the work and start again.

</details>

**4. The payment function first checks a table, then takes the money, then writes to the table. Is it idempotent?**
<details><summary>Answer</summary>

No. Two runs can check at the same time, and both see nothing. Or the function crashes between the money and the table.

Write a row with a unique key and the status "started" **first**. Send the same key to the payment provider, so that it never takes the money twice. Then set the status to "done". A repeat that finds "started" asks the provider again with the same key. If it just stopped there, a crash could lose the payment.

</details>

**5. A partner gets errors after about four minutes from an HTTP function that builds a big report. The logs say that the function ended well after six minutes. Why?**
<details><summary>Answer</summary>

The load balancer ends the HTTP wait at 230 seconds. The function isn't stopped, so it finishes for nobody. Return 202 with a link to the status, and build the report from a queue or with Durable Functions.

</details>

## Key takeaways

- Functions is for **work that starts from an event** and ends soon.
- **Flex Consumption** is the normal plan for new apps. Premium is for Windows, slots and warm copies.
- Always say the number: **instances × concurrency** = pressure on the database.
- A queue in front takes the peak. A limit protects what is behind.
- Every message can come twice, so the code must be **idempotent**.
- For .NET, it's the **isolated worker** now. The in-process model ended in November 2026.

## What next?

Go on with [Container Apps](#why-container-apps), the home for containers without a cluster. If queues are your weak point, read [Service Bus and queues](#why-messaging) first. More depth on plans and cold starts is in [choosing and configuring Azure compute](#azs-compute).

## Sources

- Microsoft Learn, [Functions scale and hosting](https://learn.microsoft.com/en-us/azure/azure-functions/functions-scale): plans, instances, time limits, 230 seconds
- Microsoft Learn, [Flex Consumption plan](https://learn.microsoft.com/en-us/azure/azure-functions/flex-consumption-plan): memory sizes, always-ready copies, quota, what you pay for
- Microsoft Learn, [Event-driven scaling](https://learn.microsoft.com/en-us/azure/azure-functions/event-driven-scaling) and [target-based scaling](https://learn.microsoft.com/en-us/azure/azure-functions/functions-target-based-scaling): default limit of 100, the division, 16 messages at once
- Microsoft Learn, [Concurrency](https://learn.microsoft.com/en-us/azure/azure-functions/functions-concurrency): HTTP calls for each instance size
- Microsoft Learn, [Site update strategies](https://learn.microsoft.com/en-us/azure/azure-functions/flex-consumption-site-updates): rolling update without slots
- Microsoft Learn, [Storage considerations](https://learn.microsoft.com/en-us/azure/azure-functions/storage-considerations): what the host keeps in storage
- Microsoft Learn, [Service Bus trigger](https://learn.microsoft.com/en-us/azure/azure-functions/functions-bindings-service-bus-trigger) and [dead-letter queues](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-dead-letter-queues): lock, complete, 10 deliveries
- Microsoft Learn, [Blob trigger](https://learn.microsoft.com/en-us/azure/azure-functions/functions-bindings-storage-blob-trigger) and [timer trigger](https://learn.microsoft.com/en-us/azure/azure-functions/functions-bindings-timer): the 10-minute delay, the lock
- Microsoft Learn, [Errors and retries](https://learn.microsoft.com/en-us/azure/azure-functions/functions-bindings-error-pages) and [security](https://learn.microsoft.com/en-us/azure/azure-functions/security-concepts): retry policies, what keys can do
- Microsoft Learn, [Reliability in Functions](https://learn.microsoft.com/en-us/azure/reliability/reliability-functions): zones and at least two always-ready copies
- Microsoft Learn, [Move to the isolated worker model](https://learn.microsoft.com/en-us/azure/azure-functions/migrate-dotnet-to-isolated-model): end of the in-process model
- Microsoft, [.NET support policy](https://dotnet.microsoft.com/en-us/platform/support/policy/dotnet-core): end of .NET 8
- Microsoft Learn, [Durable Task](https://learn.microsoft.com/en-us/azure/durable-task/common/what-is-durable-task), [code rules](https://learn.microsoft.com/en-us/azure/durable-task/common/durable-task-code-constraints) and [Durable Task Scheduler](https://learn.microsoft.com/en-us/azure/durable-task/scheduler/durable-task-scheduler): steps and stored progress
- Microsoft Learn, [Functions, Logic Apps and WebJobs compared](https://learn.microsoft.com/en-us/azure/azure-functions/functions-compare-logic-apps-ms-flow-webjobs), [Logic Apps limits](https://learn.microsoft.com/en-us/azure/logic-apps/logic-apps-limits-and-config) and [billing](https://learn.microsoft.com/en-us/azure/logic-apps/logic-apps-pricing): connectors, 90 days, paid actions
- Microsoft Learn, [Jobs in Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/jobs): jobs and their start
- AWS, [Lambda quotas](https://docs.aws.amazon.com/lambda/latest/dg/gettingstarted-limits.html), [concurrency](https://docs.aws.amazon.com/lambda/latest/dg/lambda-concurrency.html), [SQS scaling](https://docs.aws.amazon.com/lambda/latest/dg/services-sqs-scaling.html), [durable functions](https://docs.aws.amazon.com/lambda/latest/dg/durable-functions.html): the AWS side
- Mango Basket, its people and its numbers are invented.
- Microsoft Learn, [Secured storage account with Azure Functions](https://learn.microsoft.com/en-us/azure/azure-functions/configure-networking-how-to): private endpoints, content share routing
- Microsoft Learn, [Migrate from the Consumption plan to Flex Consumption](https://learn.microsoft.com/en-us/azure/azure-functions/migration/migrate-plan-consumption-to-flex) and [deployment technologies](https://learn.microsoft.com/en-us/azure/azure-functions/functions-deployment-technologies): one deploy, settings, no in-place move
