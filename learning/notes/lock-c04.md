---
title: Swasth Lab · Case 4 · The neighbour's report
track: The Security Case Files
date: 2026-12-23
summary: A retired music teacher opens his blood test and reads that he is twelve weeks pregnant. He would like to know how. So would the laboratory.
guess: B
decide: A
---

A laboratory lets patients read their test reports online. Everybody must sign in, and the sign-in works well. One evening, an honest man sees the report of a stranger. This chapter teaches a very common hole in web APIs, and a test that finds it before a patient does.

## Learning objectives

After reading this page, you'll be able to:

- Tell authentication from authorisation, and find routes where the second one is missing.
- Choose between roles, attributes and relations for a real access rule.
- Put the rule in one place, with a second net in the database.
- Write a test with two users that covers every route of an API.
- Notice an account that counts through your data, and keep the damage small.

## In short

> [!TIP]
> **Want to solve it yourself?** The ending is closed below. Jump to section 1 and come back later.

Swasth Lab sends patients a report number. A retired teacher types his number, swaps two digits, and reads a stranger's report. The app knew exactly who he was. It never asked whether this report was *his*.

The list page showed only a patient's own reports, so everybody believed that the rule existed. But the rule lived in the list, and not in the route that opens one report. When a box "open by number" was added, that route stood open.

One night, another account had counted through 1,900 numbers, and got 1,694 reports.

**Signed in isn't the same as allowed.** The repair: one function answers "may this person read this report?", the database asks the same question again, and a test with two users runs on all routes. An account that keeps asking for other people's reports is stopped after ten.

This card sums up the case.

| Card | The number that opens any drawer |
|---|---|
| The trick | Somebody changes the number of a thing in a request, and gets a thing that belongs to someone else |
| What was trusted | That a signed-in user only asks for their own things |
| Who should have checked | The server, for each single object, on each request |
| First sign in the logs | One account reads many different numbers, often in a row, with many "not found" answers between them |
| Guard that stops it | An ownership check on the server, in one place, and "no" as the default |
| Guard that notices it | An alarm on accounts that ask for many things that aren't theirs, and a trap record that nobody needs |
| Guard that limits the damage | Fewer fields in each answer, a limit for each account, and row rules in the database |
| Cheapest first step | Sign in as user A, and ask for a thing of user B on your own test system |
| What the guards can't do | They can't stop a person who is really allowed, and is curious or careless |

> **Related tracks:** [The API hole in depth](#sec-owasp-web-api/h-1-bola-and-idor-is-this-object-yours) · [Roles, attributes and relations](#sec-entra-authz/h-authorisation-models-rbac-abac-and-rebac) · [Many customers in one system](#atl-c11) · [Tokens](#sec-tokens)

## Words you need

These words look alike, and that's half of the trouble in this case.

| Word | Simple meaning |
|---|---|
| Authentication | "Who are you?" The sign-in answers it |
| Authorisation | "May you do this, to this thing?" It must be asked again each time |
| Object | One single thing in the system: a report, an order, a photo |
| Route | One address of an API, such as `/api/reports/{number}` |
| BOLA | Broken object level authorisation: the server doesn't ask whether this object is yours. An older name is IDOR |
| Role | A group of rights: "doctor", "cashier" |
| RBAC | Access by role: who you are at work |
| ABAC | Access by attributes: facts about the person, the thing and the moment |
| ReBAC | Access by relation: how you're connected to this thing |
| Deny by default | If no rule says yes, the answer is no |
| Row-level security | Rules inside the database that hide rows from a user |
| UUID | A very long id, for example 36 characters, often made at random |
| Mass assignment | The server copies all fields from a request, also those the user should never set |

## 1 · The call

**Friday 10 April 2026, 11:06. The office of Tala Chabi, above the locksmith's shop in Lucknow.**

"Eleven ten," says Suresh, and looks at his watch. "Minus four. Eleven oh six." He writes it down.

On the screen is Sarah, product head of Swasth Lab. Beside her sits a thin man of 71 with a very straight back. He's a retired music teacher. He has come to her office in person, with his telephone in a plastic bag, like evidence.

"I had a blood test for my sugar on Saturday," he says. "Yesterday evening I opened the report. It says that I'm twelve weeks pregnant."

Nobody laughs. That's hard for Rohan.

"My wife read it too," says the teacher. "She has questions."

"It's not his report," says Sarah quickly. "It belongs to another patient. I've closed the page and I haven't read more. But I don't understand it. We ask for a password. We send a code to the phone. He was signed in as *himself*."

"I typed the number from my paper slip," says the teacher. "The page has a box, *Open report by number*."

"May I see the slip, please?" asks Shweta.

He holds it up to the camera: **48211307**. He's a careful man, but the light in the kitchen is bad.

"And the number on the page?"

Sarah looks. "48211**37**0."

Gopal puts a glass of tea in front of Shweta. "Two notes in the wrong order," he says. "It happens."

Sunita closes the drawer that she has just opened with a hairpin. "One small question," she says. "What did we trust?"

Swasth Lab takes blood and other samples in 40 towns. The system is simple: a website and an app call one API, and the API reads one database. These are the numbers that Sarah reads out.

| Metric | Value |
|---|---|
| Patients with an account | 2.1 million |
| New reports | 6,200 a day |
| Reports opened online | 9,400 a day, so 9,400 × 90 = **846,000** in 90 days |
| Report numbers | Given in a row: 48211306, 48211307, 48211308... |
| Sign-in | Password and a code on the phone |
| API routes | 63 |
| A new part since three weeks | A page cache in front of the website, for speed |
| Complaints like this one | 1, so far |

"One complaint isn't one case," says Suresh. "It's one person who told us."

**Your guess.** The teacher was signed in as himself, and he saw a stranger's report. How could that happen?

- **A.** The new page cache kept a copy of one patient's page, and gave it to the next person who asked.
- **B.** The system checked that the teacher was signed in, but never asked if this report belonged to him.
- **C.** The laboratory put the wrong sticker on a tube, so a stranger's result was saved under his name.

## 2 · How it should work

Reading one report means two questions, asked by two different parts. The first is about the person. The second is about the person *and* the thing.

```mermaid
flowchart TD
  p["Patient<br/>phone or website"]
  s["Sign-in service<br/>who are you"]
  a["API<br/>reads the token"]
  q["Access rule<br/>is this yours"]
  d["Database<br/>reports"]
  y["Answer: the report"]
  n["Answer: not found"]
  p -- "password and code" --> s
  s -- "token with your id" --> p
  p -- "token and report number" --> a
  a -- "load the report" --> d
  a -- "person, action, report" --> q
  q -- "yes" --> y
  q -- "no" --> n
```

- **The sign-in service** checks the person once, and gives them a **token**. That's a signed note that says "this is patient 7702".
- **The API** checks on every request that the token is real and still valid. That's *authentication*.
- **The access rule** gets three things: the person, the action and the object. It says yes or no. That's *authorisation*.
- **The database** holds the rows. The API gives nothing out before a yes.

The first answer is the same all day. The second one is new for each report. So it can't be given once at the door.

### One request, step by step

This is a correct answer to the teacher's typing mistake.

```mermaid
sequenceDiagram
  participant T as Teacher
  participant A as API
  participant R as Access rule
  participant D as Database
  T->>A: Give me report 48211370, and here is my token
  A->>A: Is the token real and in date? Yes, patient 7702
  A->>D: Load report 48211370
  D-->>A: The report, patient 9318
  A->>R: May 7702 read a report of 9318?
  R-->>A: No relation, so no
  A->>A: Write down the refusal
  A-->>T: 404, we can't find a report with this number
```

Look at the last line. The API doesn't say "this report exists, but it isn't yours". That would already tell the teacher something about a stranger. The standard for HTTP allows this: a 404 may also mean that the server doesn't want to say that the thing exists.

### Who trusts whom

This table is the heart of each case in this course. Read the third column slowly.

| Who | Trusts what | Is it checked? | By whom |
|---|---|---|---|
| API | The token says who the person is | Yes, on every request | The sign-in library |
| API | The number in the request is one of the person's own | **No** | Nobody |
| Website | The list "My reports" shows only the person's own | Yes | The query of the list |
| Patients | Their report is only seen by them and their doctor | No | They believe it |

### Its family

The hole has close relatives. All of them forget the second question in some place.

| Relative | In one line |
|---|---|
| Another person's object | You change the number and get a stranger's thing. This is **BOLA**, number 1 in the OWASP list for APIs of 2023 |
| Another person's *function* | A normal user calls a route that is only for managers |
| Too many fields out | The object is yours, but the answer carries fields that you should never see |
| Too many fields in | You send one more field, such as a discount, and the server saves it |
| The forgotten side door | The page is safe, but the PDF, the export or the old app version isn't |
| The second object | `/patients/7702/reports/48211370`: the server checks the patient, and not whether the report belongs to him |

In the OWASP Top 10 of 2025, broken access control is number 1 for web applications in general too. It's common because a missing check doesn't look like anything.

## 3 · The day it went wrong

It wasn't one bad day. It was a good idea in February, on top of a good idea from three years ago.

### Why it looked right

Three years ago, there was only one way to a report. You opened *My reports*, saw your own list, and clicked. The list was filtered properly, with a test. The route behind the click got its number from that safe list. So nobody thought about it.

In February, the help desk asked for something kind. Older patients had trouble with long links, and a box "Open report by number" would help them. It took one day, because the route already existed.

And in the code, right above that route, stood the word `[Authorize]`. It looks like the answer to our question. But this word alone only means "somebody is signed in".

### What happened

These are the facts that were known by Friday noon.

| Time | Event |
|---|---|
| Monday 16 February | The box "Open report by number" goes live. Calls to the help desk go down |
| Friday 20 March | The new page cache is switched on |
| Thursday 9 April, 18:40 | The teacher types his number, with two digits swapped |
| 18:41 | He reads the report of a stranger. He closes it, opens it again, and calls his wife |
| Friday 10 April, 09:00 | He stands at the reception of Swasth Lab. He doesn't want to say aloud why |
| 09:40 | Sarah sees the page with her own eyes |
| 11:06 | She calls Tala Chabi |

### The war room

Sarah brings in two of her developers. The teacher stays, because he'd like to hear how it ends.

```plaintext
#neighbours-report                                 Friday 10 April

sarah       11:20  one patient, one wrong page. can it be a one-off?
rohan       11:21  someone very clever has broken our encryption
shweta      11:22  or someone wrote 70 for 07
sarah       11:24  the cache! it's new. it mixes up patients!
ritu        11:25  could be. I can switch it off in 2 minutes. with joy
shweta      11:29  may I test something, please? on the test system,
                   with two made-up patients. I need it in writing
sarah       11:31  written permission is in your mail
shweta      11:36  thank you. I'm patient ONE. I asked for a report
                   of patient TWO. I got it. very quickly
sanjay      11:37  who did the system think you were?
shweta      11:38  patient ONE. it was quite sure about that
sunita      11:39  so it knew who, and gave you whose?
teacher     11:41  this is what my wife asked
```

### You decide

It's 11:45 on Friday. About 9,400 reports will be opened today, and some of them are urgent. What do you do first?

- **A.** Save the logs, then add an owner check to the routes that open a report, test it with two users, and release it today.
- **B.** Change all report numbers to long random ids, so that nobody can type or guess the number of a stranger any more.
- **C.** Take the whole website and the app offline, until each of the 63 routes has been read and tested by two people.

Choose first, then open the box.

<details><summary>What happens if you choose…</summary>

**A.** This is the best choice. The hole is small and known: a few routes open a report. One condition closes them, and it takes two hours with a test. Patients still get their results. The logs are saved first, because you'll need them to find out who else has seen a wrong report.

**B.** It takes days. All old links stop working. Worse: the door is still open. An id travels in links, mails, logs and screenshots, and whoever has it can still open the report.

**C.** It's safe for the data and hard on the patients: about 9,400 openings would fail today. If you couldn't close the hole within hours, this would be right for the report pages. But here you can close one door without closing the house.

</details>

## 4 · Following the tracks

The teacher gets his real report, on paper, from Sarah's own hand. His sugar is fine. He isn't pregnant. He bows and goes home to tell his wife.

Now the team has two questions. Why did it happen? And to how many people?

### Step 1 · Read the request

Suresh finds the teacher's evening in the API log.

```plaintext
time (IST)  account  route                    number    status  bytes  ms
18:39:12    7702     /api/reports             -         200     1,204  95
18:40:31    7702     /api/reports/{number}    48211370  200     6,911  180
18:41:05    7702     /api/reports/{number}    48211370  200     6,911  171
18:55:40    7702     /api/reports/{number}    48211307  200     6,874  176
```

- The account is right in all four lines. Nobody pretended to be the teacher.
- The status is 200, which means "all is fine". For the machine, nothing went wrong.
- The *list* at 18:39 didn't contain 48211370. The system knew which reports were his. It just didn't use that knowledge one minute later.

### Step 2 · Read the route

Here's the code of that route, in C#.

```csharp
[Authorize]                                        // somebody is signed in
[HttpGet("/api/reports/{number:long}")]
public async Task<IActionResult> Get(long number)
{
    var report = await db.Reports.FindAsync(number);
    return report is null ? NotFound() : Ok(report);
}
```

It's short and clean. Look for the word "patient" in it. It isn't there.

`[Authorize]` alone lets every signed-in person pass, and `Ok(report)` sends the whole row, with all its fields.

Shweta reads the list of all routes, with a ruler. Of 63 routes, 41 take the number of an object. 29 of them check the owner. **12** don't. The 29 checks were written by 9 different people, in 6 different ways.

"So the rule exists 29 times," says Sunita. "And that's why nobody saw that it was missing 12 times."

### Step 3 · Ask who has seen what

Every opening of a report is in the log. The database knows the patient, the doctor, and the registered family helpers. So one query can sort all openings by their reason.

```sql
SELECT CASE
         WHEN o.person_id = r.patient_id THEN 'own report'
         WHEN o.person_id = r.ordered_by THEN 'doctor who ordered it'
         WHEN EXISTS (SELECT 1 FROM care_relations c
                      WHERE c.helper_id = o.person_id
                        AND c.patient_id = r.patient_id) THEN 'registered family'
         ELSE 'no relation'
       END AS why,
       count(*) AS opened
FROM   report_opens o
JOIN   reports r ON r.report_no = o.report_no
WHERE  o.opened_at >= TIMESTAMP '2026-01-10'
  AND  o.opened_at <  TIMESTAMP '2026-04-10'
GROUP  BY 1
ORDER  BY 2 DESC;
```

| why | opened |
|---|---|
| own report | 814,518 |
| doctor who ordered it | 27,900 |
| registered family | 1,870 |
| no relation | **1,712** |

The sum is 846,000, so no opening is missing. And 1,712 openings have no reason at all.

"They can't all have bad light in the kitchen," says Rohan.

### Step 4 · Look at the shape of the 1,712

Suresh groups them by account and hour. An honest mistake is one number. So he looks for accounts with more than a hundred.

```kusto
ApiRequests
| where TimeGenerated between (datetime(2026-01-10) .. datetime(2026-04-10))
| where Route == "/api/reports/{number}"
| summarize Asked = count(), Missing = countif(Status == 404),
            First = min(ReportNo), Last = max(ReportNo)
    by Account, Hour = bin(TimeGenerated + 5h + 30m, 1h)   // UTC to IST
| extend Span = Last - First + 1
| where Asked > 100 and Asked >= Span
```

| Account | Hour | Asked | Missing | First | Last | Span |
|---|---|---|---|---|---|---|
| 2100418 | Monday 6 April, 02:00 | 1,900 | 206 | 48197100 | 48198999 | 1,900 |

One row. The account asked for 1,900 numbers, and the span is exactly 1,900. Somebody, or a small program, was *counting*. It took 38 minutes, so 50 numbers a minute. The account had been opened the evening before.

- 1,900 − 206 = **1,694** reports were really shown.
- 1,712 − 1,694 = **18** openings are left. They belong to 15 people who made typing mistakes. The teacher is one of them.

"Fifteen people," says Sarah. "And only one told us."

### Step 5 · Ask about the flask

The team goes through the list of the 1,694 reports. Among them is number 48198044. It has no patient. "What is this?" asks Sanjay. The report is on the screen:

```plaintext
report    48198044
town      Mirzapur            taken   2 April 2026
colour    golden              clear   yes
sugar     above the range of the machine
remark    please ask the patient to come in at once
patient   (not found)
```

Gopal looks over his shoulder. "That's not a patient," he says. "That's lemon tea. And too sweet."

Sarah makes a call to Mirzapur. A yellow thermos flask had been left on a chair in the waiting room. A careful colleague had put a sticker on it, so that it wouldn't get lost. Then it travelled with the other samples.

"So nobody in the world has a reason to open this report," says Suresh.

"Correct."

"And account 2100418 opened it at 02:29." He subtracts nothing this time. The server's clock is right. "Then we don't need to discuss whether this was an accident."

### Red herring: "The new cache mixed up two patients"

This is a good idea, and it happens in real systems: a cache keeps a private page and gives it to the wrong person. The cache was new, and the complaint came three weeks later.

Ritu checks three things before she deletes anything.

| Question | What the logs show |
|---|---|
| Did the cache answer the teacher? | No. The API log has both requests, with 180 and 171 milliseconds |
| Is the report allowed to be kept? | No. The answer carries `Cache-Control: no-store` |
| Did it happen before 20 March? | Yes. 5 of the 18 single mistakes are from February and early March |

The third line decides. A cache that wasn't there can't have done it. **Ruled out.** Ritu is a little sad, and puts the cache on her list for later.

Option C falls too. The report carried the name of another patient, and the teacher's own report was correct.

### The root cause

**The API asked "are you signed in?" and never asked "is this report yours?"**

- The rule was real. But it lived in the *list* of reports. The route behind it trusted that every number came from that list.
- The box "Open by number" was only the *trigger*. The door had been open for three years to anyone who could change a number in an address.
- `[Authorize]` sounded like the missing check, so people who read the code felt safe.
- The rule was written again in each route. When you must remember something 41 times, you'll forget it sometimes.
- All tests used one user. With one user, this hole can't be seen.

Nobody was careless. Nine people wrote a check that nobody had asked for. Twelve times, nobody was reminded.

**What did we trust? That people only ask for what is theirs. Who checked it? The teacher.**

## 5 · The repair

"We close the drawer now," says Sanjay. "Then we build a cabinet where drawers are closed by themselves."

### Phase A · Stop the harm

These steps are done by Friday evening.

| Action | Side effect |
|---|---|
| Save the logs of the last 90 days in a place that nobody can change | Storage for more private data, so it gets a delete date |
| Add an owner check to the 2 routes that open a report, as page and as PDF | It knows only patients and doctors, so registered family helpers must wait a week |
| Hide the box "Open by number" for the weekend | The help desk reads out more links on Saturday |
| Block account 2100418, which counted through 1,900 numbers one night, and end its session | The person can open a new account, so this only buys time |
| Allow 30 reports an hour for each patient account | A clinic that shared one patient account calls and complains |
| Give the legal team the list: 1,694 reports from the counting account, 18 from typing mistakes | Difficult letters must be written |

In many countries, people must be told when others have seen their data. The rules differ, so ask your legal team at once. After that talk, Sarah calls the pregnant patient herself, and says sorry.

### Phase B · Close the door for good

This takes four weeks. The other 10 open routes get the quick check in the first week. The aim: a new colleague should have to work hard to forget the rule.

**1. Write the rule in human words first.**

Who may read a report? There are three famous ways to describe access, and the lab needs a bit of each.

| Way | The question | Example here | Weak when |
|---|---|---|---|
| **RBAC**, roles | What's your job? | "Billing staff may see prices" | It says *what kind* of thing, and not *which one*. "Patient" is a role that all 2.1 million have |
| **ABAC**, attributes | Which facts are true right now? | "Only from the lab's own town, and only for 24 months" | Many small rules together are hard to read and to audit |
| **ReBAC**, relations | How are you connected to this thing? | "The patient, the doctor who ordered it, a daughter who was allowed" | You need a place that knows the relations, and keeps them fresh |

For "is this yours?", a relation is the natural answer. Google has described a large system for this, Zanzibar. For this lab, a few tables and one function are enough.

**2. Ask in one place.**

This function returns the *reason* for a yes, because the log should show it. No reason means no.

```python
from dataclasses import dataclass
from datetime import date

@dataclass(frozen=True)
class Report:
    number: int
    patient: str
    ordered_by: str

# (helper, patient) -> last day on which this permission is valid
CARE = {("daughter", "teacher"): date(2027, 3, 31)}

def why_allowed(person: str, action: str, report: Report, today: date):
    """Gives the reason for a yes. None means no. There's no other way to a yes."""
    if action == "read":
        if person == report.patient:
            return "own report"
        if person == report.ordered_by:
            return "doctor who ordered it"
        if CARE.get((person, report.patient), date.min) >= today:
            return "registered helper"
    if action == "share" and person == report.patient:
        return "own report"
    return None

sugar = Report(48211307, patient="teacher", ordered_by="doctor")
day = date(2026, 5, 8)
for person in ("teacher", "doctor", "daughter", "neighbour"):
    print(f"{person:10} read: {why_allowed(person, 'read', sugar, day)}")
print("daughter   share:", why_allowed("daughter", "share", sugar, day))
print("next year  read:", why_allowed("daughter", "read", sugar, date(2027, 4, 1)))
```

It prints a reason for the first three people, and `None` for the other three lines.

- The function ends with `return None`. For a new action, the answer is no until somebody writes a rule.
- The daughter's right has an end date. Nobody remembers to take back a permission without one.
- She may read, but not share. The action is part of the question.

And this is the route after the change. In C#, the framework has a place for such a rule: a policy that also gets the object.

```csharp
[Authorize]
[HttpGet("/api/reports/{number:long}")]
public async Task<IActionResult> Get(long number)
{
    var report = await db.Reports.FindAsync(number);
    var allowed = report is not null &&
        (await authorization.AuthorizeAsync(User, report, "ReadReport")).Succeeded;
    if (!allowed)
    {
        audit.Refused(User, "ReadReport", number);   // for the alarm, not for the user
        return NotFound();
    }
    return Ok(ReportView.From(report!));             // only the fields of the page
}
```

"Not yours" and "doesn't exist" get the same answer, and both are logged as a refusal.

**3. Let the database ask again.**

People will still forget a check one day. So the database itself hides rows that don't belong to the person. In PostgreSQL, it's called row-level security.

```sql
ALTER TABLE reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY read_related ON reports FOR SELECT TO patient_api
USING (
  patient_id = NULLIF(current_setting('app.person_id', true), '')::bigint
  OR ordered_by = NULLIF(current_setting('app.person_id', true), '')::bigint
  OR EXISTS (SELECT 1 FROM care_relations c
             WHERE c.patient_id = reports.patient_id
               AND c.helper_id = NULLIF(current_setting('app.person_id', true), '')::bigint
               AND c.valid_until >= current_date)
);
```

At the start of each transaction, the API tells the database who is asking, with `set_config('app.person_id', ..., true)`. The value comes from the checked token, never from the request.

- If nobody sets the value, the comparison is never true, and no row comes back. That's the right way to fail.
- The owner of a table and superusers aren't bound by these rules. So the API must use its own account, here `patient_api`.
- The account must also be allowed to read `care_relations`.
- For the API, a hidden row now looks like a missing one. That's why the code above logs both.
- The rule lives in two places now. That's the price, so one shared test checks both.

**4. Make ids that are hard to guess, and don't believe in them.**

New reports get a random id. Nobody can count any more, and a swapped digit finds nothing. But the standard for UUIDs says clearly: don't assume that they're hard to guess, and never use them as something whose mere possession gives access. A long house number makes a house harder to find. It isn't a lock.

**5. Send fewer fields out, and accept fewer in.**

Shweta looks at the raw answer of the old route. The page shows 11 fields. The answer carries **34**. Among the other 23 are the phone number, the price, and a note from one doctor to another. "The browser hides them so nicely," she says.

In the other direction, it's worse. The route "change my address" saved every field that came with the request. One of them is called `discount_percent`.

The guard for both is an allow list: name the fields, and refuse the rest. For the way out, that's `ReportView` above. This is the way in, in TypeScript.

```typescript
const EDITABLE = ["street", "town", "postcode"] as const;

export function addressChange(body: Record<string, unknown>) {
  const unknown = Object.keys(body).filter(k => !(EDITABLE as readonly string[]).includes(k));
  if (unknown.length > 0) throw new Error(`Fields not allowed: ${unknown.join(", ")}`);
  return Object.fromEntries(
    EDITABLE.filter(k => k in body).map(k => [k, String(body[k])]));
}
```

**6. Test with two users, on every route.**

This is the most valuable part of the repair, and the cheapest. The test takes the list of routes *from the program itself*. On each route with a number, a stranger asks for somebody else's object. The only good answer is 404. The API here is a stub, so that you can run it.

```python
OWNER = {48211307: "teacher", 48211370: "neighbour"}       # report -> patient

def read_report(person, number):                           # repaired
    return 200 if OWNER.get(number) == person else 404

def read_pdf(person, number):                              # somebody forgot the check
    return 200 if number in OWNER else 404

def my_reports(person):
    return 200

ROUTES = {                                                 # read from the real program
    "GET /reports": my_reports,
    "GET /reports/{number}": read_report,
    "GET /reports/{number}/pdf": read_pdf,
    "DELETE /shares/{share}": lambda person, share: 204,
}
SAMPLES = {"number": 48211370}                             # an object of "neighbour"

def two_users(routes):
    for route, call in routes.items():
        if "{" not in route:
            continue
        name = route.split("{")[1].split("}")[0]
        if name not in SAMPLES:
            yield f"{route}: no sample object, so nobody has tested it"
            continue
        if call("teacher", SAMPLES[name]) != 404:
            yield f"{route}: a stranger gets in"
        if call("neighbour", SAMPLES[name]) != 200:
            yield f"{route}: the owner is locked out"

for finding in two_users(ROUTES):
    print(finding)
```

It prints two findings: the PDF route lets a stranger in, and the route for shares has no sample yet. Any line stops the release.

- A new route without a sample fails the build. So the machine reminds a colleague who has never heard of this case.
- The last check matters too. A lazy test would accept a guard that also locks out the owner.
- Run it on your own test system, with made-up people. For somebody else's system, you need written permission.

**7. Notice the one who counts.**

One refusal is a typing mistake. Ten different ones in ten minutes aren't. This query runs all the time.

```kusto
AccessRefused
| where Action == "ReadReport"
| summarize Different = dcount(ReportNo) by Account, bin(TimeGenerated, 10m)
| where Different >= 10
```

The account is stopped for an hour, and a person looks at it. A visitor with many accounts can stay under ten in each. So a second alarm has only one line: *somebody asked for report 48198044*. This alarm will almost never be wrong.

> **Wait, why this?** Rohan asks: *"If the database checks each row, why do we need the check in the API at all?"*
>
> **Reasons and costs** (Sanjay, with a key for each):
> - The API knows the *action*. "Read", "share" and "send to an insurance company" can all touch the same row.
> - The API can write down a good reason for each yes and no. The database only shows fewer rows.
> - *When the rule in the database alone is better:* many small tools read the same tables, and you can't change them all.
> - *When the rule in the API alone is enough:* one small program, one team, and a test like the one above.

### The design after

The question "is this yours?" is now asked on one road, and twice.

```mermaid
flowchart TD
  p["Patient"]
  api["API<br/>checks the token"]
  rule["Access rule<br/>one function"]
  rel["Relations<br/>doctor, helper, end date"]
  db["Database<br/>row rules as second net"]
  view["View<br/>11 fields only"]
  log["Log of refusals"]
  alarm["Alarm<br/>ten strangers, or the flask"]
  p --> api
  api --> db
  db --> rule
  rel --> rule
  rule -- "yes, with a reason" --> view
  view --> p
  rule -- "no" --> log
  log --> alarm
```

### Did it work?

These are the numbers after eight weeks.

| Measure | Before | After |
|---|---|---|
| Routes with an object number and no owner rule | 12 of 41 | 0 of 43 |
| Reports opened without a relation, in 90 days and in 8 weeks | 1,712 | 0 |
| Fields in the answer of a report | 34 | 11 |
| A counting account is noticed | After 4 days, thanks to a patient | After 2 minutes, in a test by Shweta |
| Time for the report page | 180 ms | 186 ms |
| Calls from family members | About 40 a week | 640 in the first week, now 55 |

And what got worse?

- **Families were angry.** The old registrations had no end date, so they stopped. Now the parent must say yes again, with a code on the phone or at the lab.
- **Doctors go on holiday.** In week two, a substitute couldn't see an urgent report. Now a clinic can name a substitute, with an end date.
- **There's an emergency button.** A doctor can open any report with a reason, and the patient gets a message. It was used 7 times.

## 6 · Same trick, five other places

The number in the address is everywhere. In one of these five places, the usual guard would be the wrong one.

### Scenario 1 · Games: the armour of somebody else

An online game with 800,000 players has an "inventory": swords, hats, horses. The app sends "give item 5521 from player A to player B". The server checks that A is signed in. It doesn't check that item 5521 belongs to A.

One evening, a rare golden hat has had 14 owners in an hour, and thirteen of them are angry.

The guard is the same question, asked in the same moment as the change. "Set the owner to B *where* the item is 5521 *and* the owner is A" does both in one step. If no row changes, the answer is no. If you check first and change later, a second quick request can pass between.

Watch the honest player who sold a hat and regrets it. Without the old owner, the new owner and the reason in the log, the help desk can't tell a trick from a change of mind.

### Scenario 2 · Bank: the statement in the queue

A bank creates yearly statements as PDFs. It takes a minute, so a job does it in the background, and the app asks again and again: "Is job 90417 ready?"

The page for accounts is well guarded. The route for *jobs* isn't, because a job sounds harmless. But the answer of a finished job is a link to a file with 12 months of payments.

So each thing that's made from private data needs an owner: jobs, exports, previews. When the job is created, save who asked for it, and compare on each request. The link to the file should live for a few minutes only.

Watch the places that nobody calls "data": a queue, a temporary folder, an error report with a copy of the request.

### Scenario 3 · Factory: one customer sees another one's machine

A maker of packing machines offers a portal. 60 factories see the state of their own machines, 2,300 in total. The address contains the serial number, which stands on each machine.

Here the thing belongs to a *company*, and the person works there. So the rule needs two steps: this person works for factory 12, and this machine stands in factory 12.

Put the company into every query, with row rules in the database as a second net. The [chapter about tenants](#atl-c11) shows the whole shape.

Watch the service staff of the maker. They need many factories, but not all of them for ever. Give them a machine for the time of a repair order, and let the right end with the order.

### Scenario 4 · Open data: when everybody may read

A city publishes the air quality of 90 sensors. A new colleague has just learnt about this hole. He wants accounts, an owner check and random ids for each sensor.

Here, the usual guard is **too much**. The data is public on purpose. Counting through all sensors is exactly what a school class should do. An owner check would only create accounts, passwords and personal data that nobody needs.

The better choice: say clearly "this is public", in the list of routes, with a name and a date. Offer one file with everything, so that nobody has to ask 90 times. Set a limit for each address, to protect the machine and not the data.

Watch the *writing* side. Only sensor 14 may send values for sensor 14.

### Scenario 5 · AI assistant: the helpful colleague with all the keys

A company with 4,000 people has an assistant for questions about holidays, pay and projects. It searches in all documents. Someone asks, "What does my manager earn?", and gets a polite, correct answer.

The assistant's own account could read everything. It knew *who* was asking, and never used this when it searched.

The guard is to search with the rights of the person who asks, and not with the rights of the assistant. Each document in the index carries the groups that may read it, and the search filters *before* the model sees a word. A sentence in the prompt such as "don't talk about salaries" isn't a lock.

Watch old copies of rights in the index. When someone changes teams, the index must learn it soon. See [memory and security for search](#rag-memory-security).

## 7 · A new key on the board

**Monday 18 May 2026. Tala Chabi.**

A parcel has come from Mirzapur. Inside is the yellow thermos flask that the lab had tested by mistake. It has been washed. The sticker is still on it: **48198044**.

"The owner didn't want it back," reads Sarah's letter. "She was very sorry about the sugar. She thinks that you'll look after it."

Sanjay turns the flask in his hands. "It had a very good number," he says. "It told the laboratory exactly *which* thing this is."

"And whose?" asks Sunita.

"Nobody asked. So it got a medical examination."

Rohan opens his red notebook. *I looked for a genius who breaks codes*, he writes. *It was a man in a dark kitchen. And later someone who can count. Counting isn't genius.*

There's a second letter in the parcel, from the music teacher. His wife believes him now. And he has noticed that Suresh's watch is a little fast.

Sunita takes an old key from the box, one with a round head. Sanjay writes the label in his neat letters, and she hangs it on the board:

> *"He was signed in. We never asked if it was his."*

The flask goes on the shelf below. Ritu fills it with real lemon tea.

Then the telephone rings. "Ten thirty-five," says Suresh, "minus four." It's a man who sells old books. He speaks very fast. One of his customers has just bought a rare book, and paid almost nothing.

"A good offer?" asks Sunita.

"I didn't *make* an offer," says the man. "And there's also a horse."

**→ Next: [Case 5 · The search box that took orders](#lock-c05)**

## Which guard, when

Use this table when you know what kind of thing your numbers point to.

| Situation | Best guard | Good enough for now | Not enough alone |
|---|---|---|---|
| A person's own things: reports, orders, photos | One access function, called with person, action and object | The owner in each query (`WHERE owner = me`) | Random ids |
| Things shared with some people | Relations with an end date | A table "shared with", checked in the same function | A secret link that lives for ever |
| Staff with different jobs | Roles, plus a relation for the single thing | Roles and a monthly look at the log | One role "staff" that sees all |
| Many companies in one system | The company in each query, and row rules in the database | A wrapper that adds the company to each query | A company number sent by the browser |
| Files and exports | A check first, then a link for a few minutes | The API sends the file itself | A long file name in an open folder |
| Public data | A clear decision "public", and a limit for each address | The same | Nothing is needed for reading |

The three layers, in one line each:

- **Stop:** each request asks "is this yours?", in one place, and no rule means no.
- **Notice:** refusals are counted for each account, and one trap record waits for people who try everything.
- **Limit:** small answers, a limit for each account, short links, and row rules in the database.

## Use it in your own project

This is a list for Monday. The first line takes ten minutes.

- [ ] Make two users on your own test system. As the first one, ask for one thing of the second one. Write down what happens.
- [ ] Get a list of all routes from the program. Mark each one that takes the number of an object.
- [ ] For each marked route, write down where the check is, or "missing".
- [ ] Look at one raw answer of your API. Which fields does nobody need?
- [ ] Send one extra field in a change request. Is it refused or saved?
- [ ] Which account has opened the most different objects this week? Is there a good reason?
- [ ] Make one record that nobody has a reason to open, and set an alarm on it.

Here's the decision record, ready to copy.

```markdown
# Decision 004: Every object asks "is this yours?"

## Context
- 41 routes take the number of an object. 12 had no check of the owner.
- The check was written by hand in each route, in 6 different ways.
- One account read 1,694 reports of strangers in 38 minutes.

## Decision
- One function decides: person, action, object. No rule means no.
- "Not yours" and "doesn't exist" look the same to the user, and both are logged.
- The database has row rules as a second net. The API isn't the table owner.
- Every route with an object number has a two-user test. No sample, no release.

## Consequences
- Good: a forgotten check is found by the build, and not by a patient.
- Bad: family members and substitutes need a registered relation.

## When we look again
- More than 60 help desk calls a week about refused access.
```

The automatic check is the two-user test of section 5. It belongs in the pipeline before each release, and it needs no secrets and no real patients.

```yaml
- name: Two users, every route
  run: python tests/two_users.py
  env:
    API_URL: http://localhost:8080      # our own test system, made-up people
```

These tools can help. Check the current docs, because products change.

| Need | Azure and Microsoft | Open source | The plain option |
|---|---|---|---|
| One place for the rule | ASP.NET Core policies with a resource | Open Policy Agent, Cedar, Casbin | One function in your code, with tests |
| Relations at a large scale | Your own service on a database | OpenFGA, SpiceDB | Two tables: owner, and "shared with" |
| Second net in the data | Row-level security in Azure SQL | Row-level security in PostgreSQL | Views, one for each kind of user |
| Notice counting | Microsoft Sentinel, Log Analytics | Grafana with Loki | A query that runs each morning |

## What the story left out: sharing less, and other doors

The story guards one route to one report. Data also leaves by other ways. The examples are for illustration.

**Send only what answers the question.** This is called **data minimisation**. Suppose a partner asks Swasth Lab for "the whole patient file" to plan new collection centres. Ask which question the file should answer. Perhaps it needs only the number of tests per district and month. That is a small table with no names. What you never send can't be lost or misused later. A password on a full file protects only the journey, not the copy at the other end. If names are truly needed, agree the purpose, the legal basis and a delete date first. Watch very small groups in your counts, because one person in a village can still be recognised.

**Totals and caches are side doors too.** A list may show only your reports, while a total above it counts everybody's. A cache key such as "March summary" may hand one customer's numbers to the next. Put the user or organisation into the key, and apply the same rule to counts and search. A background job with no owner should stop, not return everything.

**Support views need two names.** Support sometimes must see what a customer sees. Never share the customer's password, and never sign in as the customer. Keep both identities in every log line: who is acting, and whose view it is. Make the view read-only on the server, not only by hiding buttons. Ask for a ticket number, end it after a short time, and hide health details that the task doesn't need. Show a clear banner, and let someone review the list of views each month. To test it, try to change something during a support view. The server must refuse.

## In plain English

Think of a cloakroom in a theatre.

You give your coat to a woman behind a table, and she gives you a metal tag with the number 47. At the entrance, a man has already looked at your ticket. So you're surely a guest.

After the show, you say, "Forty-eight, please." The woman takes coat 48 and gives it to you with a smile. She never looked at your hand, where the tag says 47.

A good cloakroom checks the tag for *each coat*. And if someone asks for 48, 49, 50 and 51, she calls a colleague.

**Where this example does not fit.** The tag of a cloakroom opens the coat for whoever holds it. In a good system, a number alone is never enough. And when a coat is gone, you notice it. A report that has been read is still there, and looks quite untouched.

## How to use this in an interview

These sentences show that you've met this hole in real life.

- "Signed in isn't allowed. I ask for the person, the action and the object, on every request."
- "I put the decision in one function, and I make *no* the default."
- "Random ids are a good habit, and they aren't an access check."
- "My first test for any API has two users."

And this is what an interviewer notices.

| Red flag | Strong answer |
|---|---|
| "We use tokens, so the API is secure" | "The token says who. For each object, the server must still ask whether it's theirs" |
| "We moved to UUIDs, so it's fixed" | "Ids leak through links and logs. We check the relation, and the id only makes guessing hard" |
| "Our roles cover that" | "Roles say what kind of thing. I need a relation for *which one*" |

**Follow-up question:** *"Your check needs a database call for each request. Isn't that too slow?"*

A good answer: usually we load the object anyway, so its owner costs nothing extra. For lists, I put the owner into the query. If relations live in another service, I can keep answers for a few seconds. But then a right that was taken away also lives on for those seconds, so I say openly how long is acceptable.

## Check your understanding

Eight questions. All you need is two users.

1. What's the difference between authentication and authorisation, in the words of this case?

<details><summary>Answer</summary>

Authentication answers "who are you?": the system knew it was the teacher. Authorisation answers "may you do this to this thing?": nobody asked whether report 48211370 belonged to him. The second question was missing.

</details>

2. A colleague calls: "A customer sees the order of somebody else." What would you do first, and why?

<details><summary>Answer</summary>

Save the logs, and get the exact request: account, route and number. Try it on your test system with two made-up users. If it works there, add the owner check to that route today. Then look for other routes and other affected people.

</details>

3. Why couldn't the existing tests find this hole?

<details><summary>Answer</summary>

They all used one user, who asked for his own things. The hole is only visible when user A asks for a thing of user B.

</details>

4. Your team wants to replace row numbers by random ids "to solve the problem". What do you say?

<details><summary>Answer</summary>

It's useful against counting and typing mistakes, so do it for new objects. But ids travel in links, logs and screenshots, and whoever has one could still open the object. The server must check the relation.

</details>

5. At 02:40, an alarm says that one account got 12 refusals for 12 different reports in ten minutes. What would you do first, and why?

<details><summary>Answer</summary>

Stop the account for a while, because that limits the damage and is easy to undo. Then look at the numbers: are they in a row? Were there successful openings without a relation? Then another route is open, and that's now the most urgent thing. A clinic with a wrong setting can look similar, so a person checks before you block it for good.

</details>

6. A nurse needs to see the reports of the patients on her ward, during her shift. Is that a role, an attribute or a relation?

<details><summary>Answer</summary>

All three. "Nurse" is a role. "During her shift" is an attribute of the moment. "On her ward" is a relation. A role alone would show her every patient in the hospital.

</details>

7. The route for a profile change saves all the fields it gets. What can go wrong, and what's the repair?

<details><summary>Answer</summary>

A user can add a field that the page never shows, such as a role, and the server saves it. That's mass assignment. The repair is an allow list on the server: name the fields that a user may change, and refuse the rest.

</details>

8. Two days after the owner check goes live, a doctor can't open an urgent report of a colleague who's on holiday. What would you do first, and why?

<details><summary>Answer</summary>

Help the patient first: use the emergency way, with a reason in the log. Then add "substitute" as a relation with an end date. Don't switch the check off, because then everybody is a substitute for everybody.

</details>

## Key takeaways

- **Signed in isn't the same as allowed.** Ask "is this yours?" for each object, on each request.
- **Put the rule in one place, with "no" as the default.** What must be remembered 41 times will be forgotten.
- **Test with two users, on every route.** With one user, the hole is invisible.
- **A long random id is a good number, and not a lock.** It leaks through links, logs and screenshots.
- **Send and accept only the fields you've named.** The browser hides fields, but it doesn't protect them.
- **Count the refusals.** One is a typing mistake. Ten in ten minutes is somebody who counts.
- **A strict rule needs kind exceptions:** helpers, substitutes, and an emergency way that leaves a trace.

## What next?

Go on with the story, or go deeper into one part:

- Next case: [The search box that took orders](#lock-c05)
- [The same hole with row rules in Azure SQL](#sec-owasp-web-api/h-1-bola-and-idor-is-this-object-yours)
- [Relations, slowly, with an example](#sec-entra-authz/h-rebac-how-you-re-related-to-it)
- [One system for many companies](#atl-c11)
- [The map of all cases](#lock-story)

Two questions for your team:

1. Which route of ours has never been called by a second user?
2. What's our yellow flask: the record that nobody should ever open, and would we notice if someone did?

## Sources

- OWASP API Security 2023, Broken Object Level Authorization: https://owasp.org/API-Security/editions/2023/en/0xa1-broken-object-level-authorization/
- OWASP API Security 2023, Broken Object Property Level Authorization: https://owasp.org/API-Security/editions/2023/en/0xa3-broken-object-property-level-authorization/
- OWASP Top 10, 2025: https://owasp.org/Top10/2025/0x00_2025-Introduction/
- OWASP Authorization Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html
- RFC 9562, UUIDs, section 8 on security: https://www.rfc-editor.org/rfc/rfc9562.html
- RFC 9110, HTTP, sections 15.5.4 and 15.5.5 on 403 and 404: https://www.rfc-editor.org/rfc/rfc9110.html
- PostgreSQL, row security policies: https://www.postgresql.org/docs/current/ddl-rowsecurity.html
- ASP.NET Core, resource-based authorisation: https://learn.microsoft.com/en-us/aspnet/core/security/authorization/resourcebased
- Google, Zanzibar: https://research.google/pubs/zanzibar-googles-consistent-global-authorization-system/
