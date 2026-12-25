---
title: Vetan · Ch 11 · The noisy neighbour upstairs
track: The Architecture Atlas
date: 2026-12-23
summary: A school with twelve teachers waits almost two hours for twelve payslips. The computers are idle for most of the month. Who is using all the hot water on the last day?
guess: C
decide: B
---

2,300 schools live in one payroll system, like families in one apartment house. On most days, nobody notices the others. This chapter shows how to share one system fairly, safely and at a price that works. The shape is called multi-tenant SaaS.

## Learning objectives

After reading this page, you'll be able to:

- Compare the three tenancy models: silo, pool and bridge.
- Carry the tenant through every request, query and job, and let the database refuse the rest.
- Give each tenant a fair share with a fair queue and a token bucket.
- Separate the control plane from the application plane, and make onboarding automatic.
- Work out what one tenant costs, and move a tenant to another home without a bad morning.

## In short

> [!TIP]
> **Want to solve it yourself?** The ending is closed below. Jump to section 1 and come back later.

Vetan pays the staff of 2,300 schools. On the last day of August, 363 schools miss the bank's closing time, and 12,705 teachers get their salary a day late.

The system wasn't too small. One customer, a group of 180 schools, had started the same large pay run three times. All jobs stood in one line, first come, first served. Everybody shared everything, and **nobody had a limit**. Nobody could see either that small schools cost more than they pay.

The repair has four parts:

- Every request, row and job carries the name of its tenant. The database enforces it.
- Each tenant has its own turn in the queue.
- The big group gets its own lane, and pays for it.
- New schools move in without any help from a person.

Small schools now wait 8 seconds, not 80 minutes. The price: every new feature must ask "whose data is this?", and there are two kinds of homes to look after.

This card sums up the shape.

| Card | Multi-tenant, shared |
|---|---|
| What it is | One running system serves many customers, who share machines and database but never data |
| Best for | Many small and middle customers who need the same product |
| Avoid it when | Customers must work on shared data, or each one wants a different product |
| Team it suits | A product team that says no to "only for this customer" code |
| Where it runs | Anywhere: one app and one database are enough to begin |
| Hard part | Isolation in every query, fair shares, the cost of one tenant |
| First sign you've outgrown it | One tenant needs its own rules for place, speed or law |
| Simple to build | 3 of 5 |
| Easy to change | 3 of 5 |
| Easy to test | 3 of 5 |
| Grows with load | 4 of 5 |
| Stays up | 2 of 5 |
| Fast for the user | 3 of 5 |
| Low cost | 5 of 5 |

The last seven rows are marks from 1 (weak) to 5 (strong). They're the team's own judgement for a normal case.

> **Related tracks:** [Cells, when customers need walls](#atl-c10) · [Sharding](#dp-sharding-index-static) · [Access rights in Entra](#sec-entra-authz) · [Cloud costs](#ea-finops)

## Words you need

The word "tenant" comes from houses. So do most of the problems.

| Word | Simple meaning |
|---|---|
| Tenant | One customer of the system, with all its users and data |
| SaaS | Software as a service: you rent it, and the maker runs it |
| Pool | All tenants share the same machines and tables |
| Silo | A tenant has its own machines or its own database |
| Bridge | A mix: some parts shared, some parts separate |
| Tenant context | The answer to "for whom am I working now?", carried through each step |
| Row-level security (RLS) | The database itself hides rows that belong to others |
| Noisy neighbour | A tenant whose work makes the others slow |
| Quota | The most that one tenant may use in a time |
| Token bucket | A simple limit: each action takes a token, and time puts tokens back |
| Fair queue | A queue where tenants take turns |
| Control plane | The part that creates, changes, measures and moves tenants |
| Application plane | The product itself, where the tenants work |
| Unit cost | What one tenant costs you in a month |

## 1 · The client at the door

**Monday, 27 September, 10:00. Naksha House, Bhopal.**

Jennifer comes in with a red plastic bucket. She puts it on the big table, between the maps, and sits down behind it.

"I live in an old house with four floors," she says. "There's one tank of hot water on the roof. On the third floor lives a man who sings. He sings for forty minutes, under the hot water, every morning. And all others wash with cold water. So I fill my bucket at night." She moves it a little. "I looked at this bucket yesterday, and I thought: *this is my company.*"

Jennifer has founded **Vetan**. The word means salary. Vetan does the payroll for schools: it counts leave days, works out tax, makes a payslip for each person, and sends one file to the bank.

2,300 schools use it. A big group of schools, Gyan Jyoti, has 180 of them. The others are single schools, often with ten or twenty teachers in a small town.

"On the last day of the month, everything is slow," she says. "In August it was more than slow."

On 31 August, a school with 12 teachers pressed *Pay* at 16:31. The payslips were ready at 18:24. That's 1 hour and 53 minutes, for twelve pieces of paper. Then the bank needed its own time. Others were later. The bank closes at 18:30.

"363 schools missed it," says Jennifer quietly. "12,705 people got their salary one day later. A teacher called me. She wasn't angry. She asked if *she* had filled in something wrong."

For a moment, only Suresh's radio makes a small noise.

"And the strange thing is," she says, "I have 2,300 schools, and I hardly earn anything. More schools should mean more money!"

Manoj's pencil is already moving.

These are the numbers of the house.

| What | Number |
|---|---|
| Customers | 2,121: one group with 180 schools, and 2,120 single schools |
| People who get a salary | 101,200, of which 27,000 work for the group |
| Price for a month | ₹12 for each person, ₹9 for the group (illustrative) |
| Workers that make payslips | 40, about 4 seconds for each payslip |
| So, payslips a minute | 600 |
| Schools that press *Pay* between 16:00 and 18:00 on the last day | 620, with 35 people each on average |
| Bank closes | 18:30 |
| Average use of the workers over the whole month | Under 1% |
| People in the company | 14, of which 5 are developers |

"What's fast enough?" asks Shweta. "And how will we know?" This is what they agree on.

| When... | the system must... | measured by... |
|---|---|---|
| a school with 35 people presses *Pay* in the busiest hour | have all payslips ready | 99 of 100 schools within 1 minute |
| a user asks for a payslip of another school, by mistake or on purpose | show nothing | 0 rows in 10,000 automatic tries |
| a new school signs its contract | let it work | ready within 10 minutes, without a person |
| the month ends | show what each customer costs | a number for each of 2,121 customers |

"The next last day is Thursday," says Jennifer. "Can you repair it by then?"

"No," says Suresh. "We don't change a payroll three days before payday. But we'll sit next to it with a watch."

**Your guess.** What made a school with 12 teachers wait for almost two hours?

- **A.** On the last day, the bank answers slowly, and everybody has to wait for it.
- **B.** 40 workers are too few for so many schools on the last day of the month.
- **C.** One customer can use the whole house, because no customer has a limit.

## 2 · The shape, drawn slowly

If you make software for many customers, you can give each one a separate system. That's clear and safe, but 2,121 systems are a lot of systems. Or you put them all into one. That's cheap, and then they share the hot water.

A **multi-tenant** system is one running product for many customers. Each customer is a **tenant**. The art is to share the machines and never the data. There are three basic models, and most real products mix them.

| Model | What it means | Good | Bad |
|---|---|---|---|
| **Silo** | Own machines or own database for each tenant | Clear walls, clear cost, own time for changes | Expensive, many things to update |
| **Pool** | Everything shared, each row has a tenant number | Cheapest, one place to update | Neighbours, and one missing filter shows foreign data |
| **Bridge** | Some parts shared, some parts separate | You pay for walls only where you need them | Two ways of working at the same time |

You choose for each *part*, not only for the product. A shared web app with a separate database for some tenants is very common.

The system has two halves. The drawing shows them.

```mermaid
flowchart TD
  subgraph cp["Control plane: the house office"]
    on["Onboarding"]
    dir["Tenant directory<br/>who, which plan, where"]
    met["Use and cost<br/>for each tenant"]
    mov["Moving"]
  end
  subgraph ap["Application plane: where people live"]
    web["Web app"]
    q["Fair queue"]
    wk["Workers"]
    db["Shared database<br/>row-level security"]
    own["Own lane and database<br/>for one big tenant"]
  end
  user["School office"] --> web
  web -- "who is this" --> dir
  web --> q --> wk --> db
  web -- "big tenant" --> own
  on --> dir
  wk -- "what was used" --> met
  mov --> dir
```

- The **application plane** is the product. Here the schools work.
- The **control plane** is the office of the house. It lets tenants in, knows where they live, reads the meters and helps them move.
- The **tenant directory** is the most important small table. Each request starts there.

If the office is closed for an hour, the people in the house can still wash. So the application plane keeps a copy of the directory.

### One request, step by step

The school office of one small school opens the list of payslips. Follow the tenant number.

```mermaid
sequenceDiagram
  participant U as School office
  participant W as Web app
  participant D as Tenant directory
  participant L as Limits
  participant P as Database
  U->>W: show payslips, signed token
  W->>W: check token, read tenant 1207
  W->>D: plan and home of 1207
  D-->>W: shared house, normal plan
  W->>L: may 1207 do this now
  L-->>W: yes, 1 token taken
  W->>P: begin, I work for 1207
  W->>P: select all payslips of September
  P-->>W: only rows of 1207
  W-->>U: 12 payslips
```

- The tenant number comes from the **signed token**, never from the address or a form field. Anybody can change an address.
- The query says "all payslips". The database adds the wall. So a forgotten filter shows too little, and not too much.
- The limit is asked *before* the expensive work.

### Its rules

These five rules make sharing safe.

1. **Everything carries the tenant.** Each row, job, log line, cached value and file name.
2. **The platform builds the wall, not the memory of a developer.** One forgotten `WHERE` must not be enough to show foreign data.
3. **Every tenant has a limit.** Also the nice ones. Also the biggest one.
4. **One product for all.** Differences live in plans and settings. No `if school == "Gyan Jyoti"` in the code.
5. **Moving in, moving house and moving out are automatic.** If a person must help, each new customer makes you slower.

### Its family

The relatives differ in what they separate.

| Relative | The difference |
|---|---|
| Single-tenant, automatic | A full copy for each customer, built by a script. It's the pure silo |
| Split by layer | Shared web app, separate databases. Microsoft calls it horizontally partitioned |
| Split by groups | Several copies of the whole house, each with many tenants. These are [stamps or cells](#atl-c10) |
| Schema per tenant | One database, separate sets of tables. Nice for 50 tenants, tiring for 5,000 |
| Marketplace or social product | Many users who *share* data. That's not tenancy; you need rights between people |

## 3 · The day it went wrong

### Why it looked right

Four years ago, Vetan had 30 schools and one developer: Jennifer, at night, after her job. Everything in one house was exactly right.

- **One database.** One backup, one update, one bill.
- **One line for all jobs.** First come, first served. Who could call that unfair?
- **Each person costs ₹12.** Every head of school understands it at once.
- **No limits.** "They're schools," she had said. "What could they do?"

It grew for four years without one big fault. That's a success.

### What happened

**Thursday, 30 September.** The team sits in Jennifer's office. The bucket stands on the window sill. On the wall runs a list of all waiting jobs.

| Time | Event |
|---|---|
| 16:00 | Gyan Jyoti starts its pay run: 27,000 payslips |
| 16:10 | It starts again. An allowance had changed |
| 16:22 | And a third time. One of the 180 schools had sent wrong leave days |
| 16:31 | The first small school asks, "Is something broken?" |
| 16:45 | The phone doesn't stop ringing |
| 17:00 | 52 small schools are ready. 258 are waiting |
| 17:04 | The decision |
| 17:08 | The change is live |

It's August again, minute by minute. But this time somebody is watching.

### The war room

Seven people, one bucket, and a screen that everybody can see.

```plaintext
#payday                                                    Thursday

jennifer         17:00  258 schools waiting. 90 minutes until the bank closes
rohan            17:00  let's double the workers! 40 more, right now
manoj            17:01  they tried that in june. each payslip got slower
nisha            17:01  whose jobs are running at this moment?
jennifer         17:02  the list doesn't say. a job has a number and a time
nisha            17:02  a job without a name tag!
suresh           17:02  I looked inside ten of them. all ten: gyan jyoti, run 2
shweta           17:03  run 2? but there's a run 3
jennifer         17:03  so run 2 is... for nothing?
suresh           17:03  20,000 payslips that will go in the bin
jennifer         17:03  can we give them their own system? tonight?
sunita           17:04  how many buckets does your house have, jennifer?
jennifer         17:04  one for each floor would be
jennifer         17:04  oh. that's the answer, isn't it
```

### You decide

It's 17:04. The bank closes at 18:30. In 86 minutes, 40 workers can make 51,600 payslips.

- **A.** Start 40 more workers now, so that the one long line moves twice as fast.
- **B.** Drop the old runs, and change the order of the line: each customer takes turns, one payslip at a time.
- **C.** Copy the data of the big group to its own database now, and send its jobs there.

Choose first, then open the box.

<details><summary>What happens if you choose…</summary>

**A.** In June, they measured it. All workers write to one database, and it was already nearly full with 40. With 80 workers, a payslip took 7.4 seconds, not 4. That's only 8% more payslips a minute. And the new workers would also start with the 20,000 useless ones.

**B.** This is the best choice. It changes one query and removes work that nobody needs. Small schools have few payslips, so their turn ends quickly. The big group uses all the rest, so it loses very little.

**C.** It's a good idea for a quiet Saturday in October. Now it means that you move the salaries of 27,000 people in 80 minutes, on the only day when it must not go wrong.

</details>

## 4 · Finding the cause

Thursday ends well; you'll see how in section 5. On Friday, the team looks at the numbers of August with a clear head.

### Step 1 · Walk with one small school

Suresh takes the school with 12 teachers and follows its pay run on 31 August.

```plaintext
16:31:00  pay run 55102 created      12 payslips
          ... waiting ...
18:24:20  payslip 1 to 12 started    12 workers
18:24:24  payslips ready
18:24:25  bank file sent
18:25:15  bank says yes              50 seconds
```

The work took 4 seconds. The bank took 50. The waiting took 113 minutes. So nothing here is slow. **Something stands in front.**

### Step 2 · Put a name on every job

The jobs have no customer on them, only a pay run number. Nisha joins three tables to find the owner. It takes her 20 minutes.

```sql
SELECT t.name,
       count(DISTINCT r.id)                                 AS runs,
       count(*)                                             AS payslips,
       round(100.0 * count(*) / sum(count(*)) OVER (), 1)   AS percent
FROM   slip_job j
JOIN   pay_run  r ON r.id = j.run_id
JOIN   tenant   t ON t.id = r.tenant_id
WHERE  j.created_at >= '2027-08-31 16:00' AND j.created_at < '2027-08-31 18:00'
GROUP  BY t.name
ORDER  BY payslips DESC;
```

Here's the result, with all small schools added together.

| Customer | Runs | Payslips | Share |
|---|---|---|---|
| Gyan Jyoti | 3 | 81,000 | 78.9% |
| 620 other schools | 620 | 21,700 | 21.1% |

54,000 of the 81,000 belong to runs that were replaced by a newer one. More than half of all the work on payday went into the bin.

"They did nothing wrong," says Jennifer. "They corrected a mistake. Twice."

"Yes," says Sunita. "And your singer on the third floor only washes his hair."

### Step 3 · Do the sum for more workers

Maybe the house is just too small? Manoj works it out.

- Between 16:00 and 18:00, 102,700 payslips were wanted. At 600 a minute, that's 171 minutes. So the last one is ready at 18:51, and the bank closes at 18:30.
- Until 18:30 they made 90,000. The missing 12,700 payslips belong to 363 schools.
- Without the 54,000 useless ones, 48,700 are left. That's 81 minutes.
- Over the whole month, the workers are busy for less than 1% of the time.

There was enough hot water for everybody. It only went to one floor.

### Step 4 · Ask what one school costs

The same table answers Jennifer's second question. Manoj splits the monthly bill into two kinds of cost: ₹2.90 for each payslip that's calculated, and ₹110 for each customer. The second part is the helpdesk, a separate nightly backup and the archive. Single schools calculate each payslip 1.3 times on average.

| Customer | Pays | Costs | Left |
|---|---|---|---|
| School with 60 people | ₹720 | 110 + 60 × 1.3 × 2.90 = ₹336 | **+₹384** |
| School with 8 people | ₹96 | 110 + 8 × 1.3 × 2.90 = ₹140 | **−₹44** |
| Gyan Jyoti, 27,000 people | ₹2,43,000 | 110 + 81,000 × 2.90 = ₹2,35,010 | **+₹7,990** |

"Read the last line again," says Manoj.

The biggest customer, the one with the discount and the cake at New Year, leaves nearly nothing. And 610 schools with 13 people or fewer cost more than they pay. The middle schools carry the whole house.

"I could have seen this four years ago," says Jennifer.

"No," says Nisha. "Your jobs had no name tags."

### Red herring: "The bank is slow on the last day"

This was the company's own explanation, and it came with proof. On a normal day, the bank answers in 4 seconds. On the last day of August, it needed 50. That's twelve times slower! In the July meeting they'd even planned to write a letter to the bank.

But look at Step 1 again. Those 50 seconds come *after* the payslips are ready. They're 50 seconds in 114 minutes, less than 1%.

The bank really is slower on the last day. It's just that nobody had put the two times next to each other. When a number becomes twelve times worse, check first how big it was.

### The root cause

**All customers shared everything, and no customer had a limit.**

- **One line for all.** "First come, first served" is fair for people in a shop. It isn't fair when one person brings 81,000 parcels.
- **No name on the work.** A job didn't say whose it was. So nobody could see the neighbour, stop him, or slow him down.
- **No way to replace work.** A new pay run didn't remove the old one. 54,000 payslips were made for the bin.
- **No cost for each customer.** So the price for small schools and for the big group was a guess.

The big group wasn't bad, and the workers weren't too few. The house simply had no rules, because for 30 schools it hadn't needed any.

## 5 · The better shape

### Phase A · Stop the pain

This happened on Thursday, between 17:04 and 18:30.

| Action | Side effect |
|---|---|
| Gyan Jyoti confirms by phone that only run 3 counts. All older runs are dropped | Somebody must press this by hand for now |
| Every waiting payslip gets a turn number inside its own customer. The workers take the lowest turn first | A large customer finishes a little later than if it were alone |
| The screen shows "about 6 minutes" and not a grey circle | The number is sometimes wrong by a few minutes |
| Next month, each customer can have only one active pay run | Two people in one office can't try two versions at once |

At 17:33, no small school is waiting any more. The group has nearly all 40 workers for itself now. Its last payslip is ready at 18:26. The file leaves at 18:27.

"Three minutes," says Jennifer, and she sits down on the floor. The bucket has been full of tea glasses for an hour.

### Phase B · Change the shape

This takes from October to the end of November. Payday in October runs with the rules of Phase A.

**1. Carry the tenant through every step.**

The web app is written in TypeScript. The tenant is set once, at the door, and then it's available everywhere. No function has to pass it on by hand, so nobody can forget it.

```typescript
import { AsyncLocalStorage } from "node:async_hooks";

type Tenant = { id: number; lane: "shared" | "own" };
const current = new AsyncLocalStorage<Tenant>();

export async function withTenant<T>(
  token: { tenantId: number },                 // from the signed token, checked already
  findTenant: (id: number) => Promise<Tenant | undefined>,
  work: () => Promise<T>
): Promise<T> {
  const tenant = await findTenant(token.tenantId);
  if (!tenant) throw new Error("unknown school: access refused");
  return current.run(tenant, work);
}

export function tenantId(): number {
  const tenant = current.getStore();
  if (!tenant) throw new Error("no tenant: I won't ask the database");
  return tenant.id;
}
```

- If there's no tenant, the code stops. That's the safe direction.
- Log lines, cache keys and file names call `tenantId()` too. A cache key without a tenant is a classic way to show foreign data.

**2. Let the database build the wall.**

PostgreSQL can hide rows by a rule. This is **row-level security**. The app says at the start of each transaction for whom it works.

```sql
ALTER TABLE payslip ENABLE ROW LEVEL SECURITY;
ALTER TABLE payslip FORCE  ROW LEVEL SECURITY;    -- also for the owner of the table

CREATE POLICY only_my_school ON payslip
  USING      (tenant_id = current_setting('app.tenant_id')::bigint)
  WITH CHECK (tenant_id = current_setting('app.tenant_id')::bigint);

-- the app does this at the start of every transaction:
BEGIN;
SELECT set_config('app.tenant_id', '1207', true);  -- true: only for this transaction
SELECT * FROM payslip WHERE month = '2027-09';     -- 12 rows, all of school 1207
COMMIT;
```

- The word `true` matters. Connections are reused. Without it, the next request could work with the last school's number.
- If no tenant is set, the query fails. It doesn't show everything.
- The app must not log in as a superuser, or as a role with `BYPASSRLS`. Such roles walk through every policy.
- Put `tenant_id` first in the indexes. Otherwise the wall is safe and slow.

This is the second lock, not the only one. The app still checks what each person may do *inside* the school. [Access rights](#sec-entra-authz) are a different question.

**3. Take turns.**

Thursday's trick becomes a real part. Each payslip gets a **turn**: its position among the waiting payslips of its own customer. The workers always take the lowest turn.

```sql
-- after a new pay run has replaced the older one, number what is waiting
UPDATE slip_job SET turn = t.n
FROM  (SELECT id, row_number() OVER (PARTITION BY tenant_id ORDER BY id) AS n
       FROM slip_job WHERE status = 'waiting') AS t
WHERE slip_job.id = t.id;

-- each worker asks for its next job like this
UPDATE slip_job SET status = 'running', started_at = now()
WHERE id = (SELECT id FROM slip_job
            WHERE status = 'waiting'
            ORDER BY turn, id
            LIMIT 1
            FOR UPDATE SKIP LOCKED)
RETURNING id, tenant_id, person_id;
```

- Payslip 1 of every school comes before payslip 2 of any school. A school with 12 people is ready after 12 rounds.
- When nobody else waits, the big customer gets all workers. Fair doesn't mean that machines stand still.
- `SKIP LOCKED` lets 40 workers pick jobs at the same time without waiting for each other.
- To pick a job, a worker must see all customers' jobs. So it uses a role that sees only this table. For the payslip, it sets the tenant.

**4. Give everyone a bucket.**

A fair line helps with long work. For quick requests, such as reports and imports, each customer gets a **token bucket**. Jennifer insists that the class has this name.

```python
import time

class Bucket:
    """Each tenant has its own bucket. A request takes tokens out; time puts them back."""
    def __init__(self, size: float, per_second: float, clock=time.monotonic):
        self.size, self.rate, self.clock = size, per_second, clock
        self.tokens, self.last = size, clock()

    def take(self, n: float = 1) -> bool:
        now = self.clock()
        self.tokens = min(self.size, self.tokens + (now - self.last) * self.rate)
        self.last = now
        if n > self.tokens:
            return False                 # answer 429, and say when to come back
        self.tokens -= n
        return True
```

- The size allows a short burst. The speed is the long-term limit.
- Tell customers about their limits. A secret limit looks like a broken product.
- With several web servers, the bucket lives in a shared place, such as Redis.

**5. Choose a home by need, not by fame.**

Now the team looks at each customer with two questions. How much noise does it make, and how strict are its rules about data?

```mermaid
quadrantChart
  title Which home fits which customer
  x-axis Quiet --> Noisy
  y-axis Normal rules --> Strict rules
  quadrant-1 Own lane and own database
  quadrant-2 Shared app and own database
  quadrant-3 Pool
  quadrant-4 Shared app and own lane
  "Village school": [0.10, 0.15]
  "City school, 90 people": [0.25, 0.25]
  "Exam importer, future": [0.70, 0.30]
  "Gyan Jyoti": [0.88, 0.62]
  "Army school, future": [0.35, 0.88]
```

- 2,120 customers stay in the pool.
- Gyan Jyoti gets its own database and its own lane, with 30 workers in the last days of the month. The code stays the same for all. That's a **bridge**.
- The pool now needs only 24 workers.

> **Wait, why this?** Rohan asks: *"Isn't a separate database for each school much safer? Then we need no policies at all!"*
>
> **Reasons:**
> - 2,121 databases mean 2,121 updates for each change of a table, and 2,121 backups. One will fail each time, and somebody has to find it.
> - Most schools have fewer than 60 people. Their data is smaller than one holiday video.
> - The wall by row costs a few percent of speed, and one automatic test guards it.
>
> *When the other option is better:* when you have few, large customers, when a contract or a law demands it, or when customers want their own time for updates. Some cloud databases also make many small databases cheap, so do the sum again for your own case.

**6. Let tenants move house without noise.**

A move from pool to own database must be a normal event. So it's a small program in the control plane, and each tenant has a state.

```mermaid
stateDiagram-v2
  state "Active in old home" as Active2
  [*] --> New: contract signed
  New --> Active: ready in minutes
  Active --> Copying: a move is planned
  Copying --> Frozen: copy is up to date
  Frozen --> Active: directory points to new home
  Frozen --> Active2: something is wrong, stay in old home
  Active2 --> Copying: try again
  Active --> Closed: customer leaves
  Closed --> [*]: data given back, deleted when the law allows
```

- **Copying** can take hours. The customer works as normal, and changes are carried over.
- **Frozen** means "read only" for a few minutes. The program compares row counts and salary sums.
- Then one row in the directory changes. The old data stays for 14 days, and then it's deleted.
- The way back is ready before the first step.

Gyan Jyoti moves on Saturday, 16 October, at 23:00. It's frozen for 4 minutes. Nobody notices, because schools sleep on Saturday nights.

**7. Make the door open by itself.**

Until now, a new school meant two days of work for a person. Now the control plane does it: it creates the tenant, sets the plan and the limits, loads the tax tables, and sends the invitation. It takes 6 minutes.

The nightly backup for each school also goes. The database is backed up as a whole, and one school can be exported when needed. So the fixed cost falls from ₹110 to ₹60 for each customer.

And the prices follow the costs. The smallest bill is now ₹90 a month. The group pays ₹11 for each person, because it has its own lane. Jennifer explains it with the table from Step 4. The group's finance head looks at it for a long time, and says, "That's fair. Why did nobody tell us about the three runs?"

### The design after

This is the house on 30 November.

```mermaid
flowchart TD
  door["One door<br/>signed token, tenant context"]
  dir["Tenant directory<br/>plan, limits, home"]
  buck["A bucket for each tenant"]
  fair["Fair queue<br/>turns by tenant"]
  pool["24 shared workers"]
  pdb["Shared database<br/>row-level security"]
  lane["30 workers<br/>of Gyan Jyoti"]
  gdb["Database<br/>of Gyan Jyoti"]
  meter["Use for each tenant<br/>cost and alarms"]
  door --> dir
  door --> buck
  buck -- "2,120 schools" --> fair --> pool --> pdb
  buck -- "1 group" --> lane --> gdb
  pool --> meter
  lane --> meter
```

- There's one product and one version of the code. Only the home is different.
- The meter counts payslips, seconds and storage for each tenant. The alarm rings when one tenant uses more than half of the shared workers for 10 minutes.

### Did it work?

The last day of November brings about the same number of schools. These are the results.

| Measure | 31 August | 30 November |
|---|---|---|
| Wait of a school in the middle | 80 minutes | 8 seconds |
| The slowest school | 2 hours, then too late | 16 seconds |
| Schools that missed the bank | 363 | 0 |
| The group's payslips | Ready after more than two hours | Ready after 60 minutes |
| Payslips made for the bin | 54,000 | 5,400 |
| Customers who cost more than they pay | 610 | 0 |
| New school, from contract to work | 2 days | 6 minutes |
| Rows shown to a wrong school in 10,000 tries | Never tested | 0 |

Some things got worse, or stay difficult.

- Queries are about 3% slower because of the policies. One report was 40 times slower until it got the right index.
- Developers can't "just look" across all schools any more. For that there's a separate, logged tool.
- Changes to tables must now run in two databases, in the same release.
- Everybody in the pool still shares one database. If it stops, 2,120 customers stop. That's why the card gives this shape only 2 of 5 for "stays up".

## 6 · Same shape, five other places

The word for the customer changes. The question stays: who lives here, and who may use how much?

### Scenario 1 · Health: small clinics and one hospital

A product for appointments serves 400 small clinics. Now a hospital with 1,900 beds wants it too. Its contract says that its data must sit in a separate database, with its own encryption key.

The bridge model fits. The clinics stay in the pool with row-level security. The hospital gets its own database, and the same app talks to both. The tenant directory says where to look.

What you change: the key belongs to the tenant. If the hospital takes its key back, its data can't be read any more. Practise that once in a test, because it looks exactly like a fault.

Watch the special wishes. The hospital will ask for "one small extra field". Make it a setting that every tenant can use, or say no. After ten small extras, you have two products and one team.

### Scenario 2 · Media: the quiz evening

A company rents out a quiz app to 60 TV and radio shows. Fifty-nine of them have a few thousand players. The sixtieth is a Saturday evening show, and 900,000 people answer within ten seconds.

The pool is right for the 59. For the big show, a normal quota would be wrong: you can't tell 890,000 people to come back later. So the show books its evening. The control plane builds a separate lane an hour before, and takes it down after midnight. The show pays for four hours.

What you change: limits get a calendar, with a different plan on Saturday evening.

Watch the shared parts that everybody forgot. In one test, the lane was fine, but all shows used the same login service. The neighbour had found a new pipe.

### Scenario 3 · Science: samples that travel

A university wants a system for lab samples. It has three departments: biology, chemistry and medicine. A supplier proposes a tenant for each one, "clean and modern".

It looks right, because the departments have separate budgets, rooms and people. But a sample travels. Biology takes it, chemistry measures it, and medicine writes about it. Half of all samples are used by two departments. With a wall between tenants, people export files and send them by email. Now there are three truths about one small bottle.

The better choice is one normal application with good access rights: a sample has an owner department, and it can be shared. A [modular monolith](#atl-c04) is enough for 400 people. Tenants are for customers who should *never* see each other. If your users ask for a door in the wall every week, it shouldn't be a wall.

### Scenario 4 · Factory: repairs in nine countries

A start-up sells a tool that plans machine repairs. It has 90 factories in nine countries. Some countries want the data to stay inside, and some factories test each new version for a month before they use it.

One pool for all isn't possible. So the start-up runs one house for each region, each with many tenants. In the language of the last chapter, these are stamps. The tenant directory is shared, and it holds only the name and the address of the house, no factory data.

What you change: the control plane becomes the most important part. It must know which version runs where. Two versions at the same time are allowed; five aren't.

Watch the empty houses. A region with one small factory costs nearly as much as one with twenty. Put that into the price.

### Scenario 5 · Shops: an assistant with a word limit

A young company offers a chat assistant to 1,300 online shops. Each answer costs money, because a language model writes it. In the first month, one shop with a clever robot visitor used 38% of all words.

Pool and quotas fit well, but you count something new. Not requests, but **words in and out** (the model counts them as tokens). Each shop gets a monthly amount and a limit for each minute. The search index with the shop's products carries the tenant number too.

What you change: at 80% of the amount, the shop owner gets a message. At 100%, the assistant gives short answers from a fixed list, and doesn't go silent.

Watch the cached answers. "Do you deliver on Sunday?" has 1,300 different right answers. A cache without the shop's number gives you the neighbour's.

## 7 · A new page in the Atlas

**Wednesday, 1 December, 16:00. Naksha House.**

Jennifer comes with the red bucket again. Now it has a name tag. It says *2nd floor, Jennifer*, in Nisha's handwriting.

"I put a list on the stairs," she says. "Every floor has one bucket of hot water each morning. After nine o'clock, whoever wants more can have the rest. I was so afraid of the man on the third floor!"

"And?" asks Suresh.

"He came down in his bathrobe. He said, *I'm so sorry, I didn't know that there was only one tank.*" She laughs. "Nobody had ever told him. In four years! Now he has bought his own water heater. And we miss the singing a little."

Rohan is holding the pen. "So should all customers share one house? It dep..." He stops. He counts something on his fingers. Then he goes on, very slowly. "It depends on three things: how small they are, how strict their rules are, and how much noise they make. Small, normal and quiet: share. Strict: its own database. Noisy: its own lane. And in every case, a limit."

The jar stays silent. It's his second time without a rupee. Manoj looks a little worried, because the jar pays for the biscuits.

The page in the Atlas says:

> **Many tenants, one house.** For many customers who need the same thing and never share data. Put a name tag on every row and every job. Let the database build the wall. Give each tenant a bucket. Costs: one more question for every feature, and one shared risk. *A noisy neighbour is often a polite person who has never seen the tank.*

Jennifer gives them the old bucket for the balcony. "One more thing," she says at the door. "The bank that gets our salary files. I told them about you. They're planning a change, and they're afraid of it."

"A big one?" asks Manoj.

"No. *One name* in one system. How do you say it, one field. It will be a little longer." She shakes her head. "But they have eighty systems, and nobody knows who else reads that field. Their CIO asked me one question: can you draw something if nobody knows all the lines?"

Sunita is already looking for a new pencil.

**→ Next: [Chapter 12 · Eighty systems, one Friday](#atl-c12)**

## When to choose it, and when not

Sharing is a business decision as much as a technical one. This table helps with both.

| Sign | Points to this shape | Points to another shape (which) |
|---|---|---|
| Customers | Many, small, and all need the same | Five large ones who all differ: a separate system for each, built by script |
| Data | Customers never see each other's data | They work together on it: one app with access rights |
| Rules | Normal contracts | Own key, own country, own audit: bridge or silo |
| Load | Peaks at different times | All at the same hour, and no waiting allowed: reserved lanes |
| Cost of a full stop | Annoying | Very high: many tenants in several [cells](#atl-c10) |
| Changes | Everybody gets the new version | Customers choose their date: silo |
| Users | Companies, schools, teams | Single private persons: normal user accounts are enough |

These are the first signs that you've outgrown one shared house:

- One tenant uses more than half of a shared part, month after month.
- One database gets close to its limit, although the queries are good.
- Contracts start to say *where* the data must live.

The next step is usually a second house with the same plan, and not a new product.

## Use it in your own project

If you have more than one customer, start on Monday with the name tags.

1. Pick one busy hour. Can you say which customer used how much? If not, add the tenant to jobs and log lines first.
2. Search your code for queries on customer data without a tenant filter. Count them.
3. Write one test: customer A asks for ten things that belong to customer B.
4. Look at your job queue. What happens if one customer adds 50,000 jobs now?
5. Work out the cost for your smallest and your biggest customer. A rough sum on paper is enough.
6. Write down how you'd move one customer to another database. If the answer is "we can't", that's your next task.

Here's a decision record that you can copy.

```markdown
# ADR 11: Shared house, with limits, and one own lane

## Context
2,121 customers share one app, one queue and one database, without limits.
One customer made 79% of the payday work; 363 schools paid a day late.
610 small customers cost more than they pay. Jobs had no customer on them.

## Decision
Pool for all normal customers: tenant_id everywhere, row-level security.
Fair queue by tenant. A token bucket for each tenant. One active pay run each.
Bridge for customers above 5,000 people: own workers, own database, same code.
Onboarding, moving and leaving are programs in the control plane.

## Consequences
Good: small schools wait seconds; cost for each customer is visible.
Bad: queries about 3% slower; table changes run in two places;
the pool is still one shared risk for 2,120 customers.

## We look again when
the shared database passes 60% of its limit on payday,
or a third customer needs its own database.
```

This check asks PostgreSQL itself. It finds every table with a tenant number that has no wall. In the build, the answer must be zero rows.

```sql
SELECT c.relname AS table_without_wall
FROM   pg_class c
JOIN   pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'public'
JOIN   pg_attribute a ON a.attrelid = c.oid
                     AND a.attname = 'tenant_id' AND NOT a.attisdropped
WHERE  c.relkind IN ('r', 'p')
AND    NOT (c.relrowsecurity AND c.relforcerowsecurity);
```

These tools can help you. Check the current docs, because plans and limits change.

| Need | Azure | Open source | The plain option |
|---|---|---|---|
| Who is the tenant? | Microsoft Entra External ID | Keycloak | A tenant number in your signed token |
| Wall between rows | Row-level security in Azure SQL or PostgreSQL | PostgreSQL, Citus | One place in the code that adds the filter, and a test |
| Limits at the door | API Management rate limits by key | Envoy, Kong | The bucket class above, with Redis |
| Fair work | Service Bus with sessions | PostgreSQL with `SKIP LOCKED` | A turn number in the job table |
| Many small databases | Elastic pools in Azure SQL | One server with many databases | One database, until you have a reason |
| Use for each tenant | Azure Monitor with a tenant field | OpenTelemetry, Grafana | A table: tenant, day, what, how much |

> **Why a table with `SKIP LOCKED`, and not Service Bus?** The payslips are already in PostgreSQL, and one SQL statement can sort all waiting jobs by turn. A new pay run and its jobs are also saved in one transaction. Service Bus with sessions keeps schools apart too, but the turn number would need extra code. **I'd change when** the jobs live in several databases, or the workers' questions slow down the app. [Duel in detail](#why-messaging/h-service-bus-or-a-table-in-sql-server)

## In plain English

Think of a village with one mill.

For years, farmers bring their grain in the morning and stand in a line. Everybody has one or two bags. It takes ten minutes, and people talk about the weather.

Then a big farm opens. Its driver arrives at seven with three hundred bags. He's friendly, and he was there first. Behind him stands an old woman with one bag. She'll bake tomorrow.

The miller thinks about a second mill. But his mill stands still for most of the week! So he paints a line on the floor. *One bag for each person, then the next person, then again from the front.* The old woman is ready in five minutes. The driver finishes nearly at the same time as before, because after nine there's nobody else.

Later the farm buys its own small mill. The miller sells it to them.

**Where this example does not fit:** flour from another farmer looks like your own, and nobody minds. A payslip from another school is a serious matter. So the mill needs a line on the floor, but the software also needs a wall.

## How to use this in an interview

The question often sounds like this: **"Design a SaaS product for thousands of companies."** Ask about the tenants before you draw.

**Things to say:**

1. "How many tenants, how different in size, and do any have special rules? That decides between pool, bridge and silo."
2. "The tenant comes from the signed token and travels through each query, job, log and cache key."
3. "I want two locks: a filter in the app and row-level security in the database. And a test that tries to break in."
4. "Each tenant has a limit and a fair turn. If nobody else waits, it can use everything."
5. "I measure the cost for each tenant from the first day. Prices come from that."

| Red flag | Strong answer |
|---|---|
| "We filter by customer in each query." | "And if one developer forgets? The database must refuse too." |
| "A separate database for each customer, to be safe." | "For 5,000 small ones? How do you change a table on a Tuesday?" |
| "Month-end is slow, so we add workers." | "Whose work is it? First I look at the shares." |
| "Big customers get a special version." | "They get a plan and a home. The code is the same." |

**The follow-up question:** *"One tenant says that it saw another tenant's data. What do you do in the first hour?"*

A strong answer: "I treat it as a security incident and call our privacy officer. I stop the leaking path first: that page, that cache or that report. I keep the logs."

"Then I find out which tenants and rows were shown. That's only possible because each log line has a tenant. I tell the affected customers early, with the facts I have. The repair is a wall in the platform and a new test, not only one corrected query."

## Check your understanding

1. **Over the month, the workers were busy for less than 1% of the time. Why were 363 schools late?**

<details><summary>Answer</summary>

All work came in the same two hours, and 79% of it belonged to one customer. The single line put small schools behind it. An average over a month hides the two hours that matter.

</details>

2. **What's the difference between pool, silo and bridge?**

<details><summary>Answer</summary>

In a pool, tenants share machines and tables. In a silo, a tenant has its own. A bridge mixes the two: for example a shared web app, with a separate database for some tenants.

</details>

3. **Why does the tenant number come from the signed token, and not from the web address?**

<details><summary>Answer</summary>

A user can change the address in a second. A signed token can't be changed without breaking the signature. So the number in the token is one that your login service has confirmed.

</details>

4. **A fair queue gives each tenant turns. Does the big customer now wait much longer?**

<details><summary>Answer</summary>

No. Small schools have few payslips, so their turns are soon over. After that, the big one gets all workers. In September, the group still finished at 18:26, also because its old runs were dropped.

</details>

5. **Which shape would you pick, and why? A tool for lawyers has 12 large law firms. Each wants its own encryption key and its own update date.**

<details><summary>Answer</summary>

Silo: one full copy for each firm, built and updated by the same script. Twelve copies are manageable, the firms can pay for them, and strict rules are the main force. Keep one version of the code, and limit how old a version may be.

</details>

6. **Which shape would you pick, and why? A running app has 3 million private users who share routes with friends.**

<details><summary>Answer</summary>

Normal user accounts with sharing rights. Private users aren't tenants, and they want to see each other's routes. You can still use the idea of a limit for each user. If you fear one big stop, look at [cells](#atl-c10).

</details>

7. **Which shape would you pick, and why? 800 small bakeries use one order system. One bakery chain now makes 60% of all orders.**

<details><summary>Answer</summary>

Pool for the bakeries, with fair turns and limits. The chain gets its own lane, and its own database if it needs one. So it's a bridge, with the same code for all. Then check if the chain's price covers its cost.

</details>

8. **Why is `set_config(..., true)` better here than setting the tenant once for each connection?**

<details><summary>Answer</summary>

Connections are reused by many requests. With `true`, the value ends with the transaction. Without it, the next request could still carry the tenant of the last one.

</details>

## Key takeaways

- **Share machines, never data.** The database builds the wall, and a test tries to climb it.
- **Put the tenant on everything.** Without a name tag, you can't see, limit or price anything.
- **First come, first served isn't fair** when one customer brings 81,000 parcels.
- **Fair isn't slow.** When nobody else waits, the big one gets everything.
- **Choose a home by need.** Small and quiet: pool. Strict: own database. Noisy: own lane.
- **Know the cost of one customer.** The biggest may earn you the least.
- **The office is a part of the product.** Moving in, moving house and leaving must be programs.

## What next?

- **Next chapter:** [Eighty systems, one Friday](#atl-c12). One changed name, 23 broken systems, and nobody knows all the lines.
- **Go deeper on this site:**
  - [Sharding, index tables and static content](#dp-sharding-index-static), when one database is too small.
  - [Bulkheads, timeouts and retries](#dp-resilience), for smaller walls inside one app.
  - [Entra ID and access rights](#sec-entra-authz), for who may do what inside a tenant.
  - [FinOps](#ea-finops), to find the cost of each customer.
- **Talk about it with your team:**
  - Who's our singer on the third floor, and does he know that there's only one tank?
  - Which of our customers costs more than it pays?
- **Map of the course:** [The Architecture Atlas](#atl-story)

## Sources

- Microsoft, Tenancy models for a multitenant solution: https://learn.microsoft.com/en-us/azure/architecture/guide/multitenant/considerations/tenancy-models
- Microsoft, Noisy Neighbor antipattern: https://learn.microsoft.com/en-us/azure/architecture/antipatterns/noisy-neighbor/noisy-neighbor
- Microsoft, Considerations for multitenant control planes: https://learn.microsoft.com/en-us/azure/architecture/guide/multitenant/considerations/control-planes
- Microsoft, Multitenancy checklist (use and cost for each tenant): https://learn.microsoft.com/en-us/azure/architecture/guide/multitenant/checklist
- AWS, SaaS Lens, silo, pool and bridge models: https://docs.aws.amazon.com/wellarchitected/latest/saas-lens/silo-pool-and-bridge-models.html
- AWS, SaaS architecture fundamentals (control plane and application plane): https://docs.aws.amazon.com/whitepapers/latest/saas-architecture-fundamentals/saas-architecture-fundamentals.html
- PostgreSQL, Row security policies: https://www.postgresql.org/docs/current/ddl-rowsecurity.html
- PostgreSQL, SELECT with SKIP LOCKED: https://www.postgresql.org/docs/current/sql-select.html
