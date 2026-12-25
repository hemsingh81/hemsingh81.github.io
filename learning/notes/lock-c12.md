---
title: Udan Khatola · Case 12 · The man with four glasses of tea
track: The Security Case Files
date: 2026-12-23
summary: A city ropeway opens in 19 days. A review has found 34 weak points, and there's time for six. Then all four stations tell 300 guests to go home, and nobody has pressed anything.
guess: B
decide: A
---

The last case brings all the others together. A new ropeway has a good security review, a long list and very little time. This page teaches threat modelling: how to look at a whole system, find what can go wrong, and choose what to do first. And one door at Tala Chabi finally gets the attention that it deserves.

## Learning objectives

After reading this page, you'll be able to:

- Run a threat model with four questions, a drawing and a walk.
- Find the trust that stands in no drawing.
- Choose six measures out of forty weak points, and explain the choice.
- Plan the first 90 days of security for a small team.
- Build a culture in which people speak early, without fear.

## In short

> [!TIP]
> **Want to solve it yourself?** The ending is closed below. Jump to section 1 and come back later.

Udan Khatola's review lists 34 weak points. On a rehearsal day, all signs suddenly say "closed". The cause isn't on the list: a tablet, signed in with full rights, behind a door that a wooden elephant holds open. Somebody hung flowers around the elephant, and put it down on the screen.

The review had started from the drawing, and none of this was in it. On the same evening, the team watches a film of its own door. In each of its 11 cases, Gopal walked in with four glasses of tea, and somebody held the door.

**They guarded what stood in the drawing, and not what they trusted without noticing.**

The repair: walk the real way first. Seven new points are found. Then rank, choose six measures, and say aloud what stays open.

This card sums up the case.

| Card | The trust that nobody drew |
|---|---|
| The trick | Use what everybody is used to: an open door, a shared device, a friendly face |
| What was trusted | "Everything important is in the drawing" |
| Who should have checked | The people who do the daily work, together with those who draw |
| First sign in the logs | A shared account, or one key that lets two people in |
| Guard that stops it | One person, one account; doors that close; screens that lock |
| Guard that notices it | Compare the drawing with reality, again and again |
| Guard that limits the damage | Two people for big changes, and a way to work without computers |
| Cheapest first step | Walk one real way with the drawing in your hand |
| What the guards can't do | See everything. Some risk always stays, and somebody must accept it |

> **Related tracks:** [Threat modelling, slowly](#sec-threat-modeling) · [Zero trust](#sec-zero-trust) · [Reviews without blame](#sre-postmortems-chaos) · [The map of all cases](#lock-story)

## Words you need

Most of these words are about looking.

| Word | Simple meaning |
|---|---|
| Threat model | A shared answer to "What can go wrong here, and what do we do about it?" |
| Data flow diagram | A drawing of who sends what to whom, and where it's kept |
| Trust boundary | A line in this drawing. Behind it, somebody else decides, or other rules are valid |
| STRIDE | Six letters that help you to think of threats |
| Attack tree | One bad goal at the top, and all ways to reach it below |
| Likelihood and impact | How easily it happens, and how bad it would be |
| Residual risk | What stays open after your work, on purpose and with a name next to it |
| Assume breach | Plan as if one guard had already failed |
| Tailgating | Walking through a door behind somebody who has a key |
| Operational technology (OT) | Computers that move real things: motors, doors, pumps |

## 1 · The call

**Tuesday, 1 December 2026, 09:00. Tala Chabi.**

Emma doesn't call. She stands in the door in a yellow helmet and holds a list. She's the project head of Udan Khatola, the new city ropeway. *Udan khatola* means the flying bed from the fairy tales.

"We open on Sunday, the 20th," she says. "In 19 days. An excellent company has reviewed our security. They've found **34 weak points**. I've got three pairs of people and two weeks. Each repair takes a pair about a week. So I can do six." She puts the list on the table. "Which six?"

"Does a computer hold the cabins?" asks Ritu carefully.

"No. Brakes, wind and rescue have their own system, separate, tested and certified by the safety authority. You don't touch it, and I don't touch it. This is about everything around it: tickets, gates, signs, the app, the cameras."

"Good," says Suresh, and writes that down first.

A glass of tea appears in front of Emma. She looks up. "Thank you. And who's that gentleman?"

"That's only Gopal," says everybody.

She nods, and reads on. These are her numbers.

| Metric | Value |
|---|---|
| Stations and cabins | 4 stations, 42 cabins |
| Passengers expected | About 20,000 a day |
| Staff | 110, and 9 supplier companies |
| Admin accounts in all systems | 23 people |
| Weak points on the list | 34 |
| Time | Three pairs, two rounds of one week, so 3 × 2 = **6 measures** |

Then she takes them along, because today is rehearsal day. 300 guests ride for free: families of the builders, a school class and a brass band. At the river station, everything smells of paint and flowers. The cabins float over the water.

At 12:06, the music stops in the middle of a note.

On every sign, in all four stations, the same words appear: **CLOSED TODAY. PLEASE GO HOME.**

The cabins are fine. But 300 people believe a sign. They take their bags, politely, and leave. The tuba goes last.

"Who pressed that?" calls Emma into the radio.

Four stations answer, one after the other. *Nobody.*

Rohan opens the red notebook. Everybody waits for the word *hoodie*. But he only looks at the list with the 34 points, turns it over, and looks at the empty back.

**Your guess.** The way in which this happened isn't among the 34 points. The reviewers were good, and they took three weeks. Why did they miss it?

- **A.** The review was done too early, in October, and the signs were installed in the stations only after that.
- **B.** The review began with the drawing of the system, so it could only find weak points in things that were drawn.
- **C.** The reviewers knew about it, but they gave it a low mark, and it was cut from the list to keep it short.

## 2 · How it should work

Begin with the four questions of the *Threat Modeling Manifesto*.

1. What are we working on?
2. What can go wrong?
3. What are we going to do about it?
4. Did we do a good enough job?

For question 1, you need a drawing. This is the official one of Udan Khatola. Each box is somebody who does something, and each frame is a trust boundary.

```mermaid
flowchart TD
  subgraph outside["Outside"]
    app["Passenger app<br/>and website"]
    sup["9 suppliers"]
  end
  subgraph cloud["Cloud"]
    ticket["Ticket service"]
    data["Passes and<br/>payments"]
    helper["AI helper<br/>answers questions"]
  end
  subgraph station["Stations"]
    gate["Gates"]
    sign["Sign server"]
    staff["Staff screens<br/>card reader at the door"]
  end
  app --> ticket
  app --> helper
  ticket --> data
  ticket -- "valid tickets" --> gate
  staff --> sign
  sup -- "updates" --> cloud
```

Now question 2. Go to each arrow that crosses a frame, and use the six letters of **STRIDE**.

| Letter | Meaning | At the ropeway |
|---|---|---|
| **S**poofing | Somebody pretends to be somebody else | A false "supplier" asks for a password |
| **T**ampering | Somebody changes something | A sign or a ticket code is changed |
| **R**epudiation | Nobody can prove who did it | Five people share the account `maintenance` |
| **I**nformation disclosure | Somebody reads too much | Photos of passengers stand open on the internet |
| **D**enial of service | It doesn't work when it's needed | All files are locked on opening day |
| **E**levation of privilege | Somebody gets more rights than planned | A sales account can change prices |

Then turn around, and look from the goal. An **attack tree** has the bad result at the top, and below it all ways that lead there.

```mermaid
flowchart TD
  goal["All signs show<br/>a false message"]
  a["Steal an admin account<br/>needs a trick and time"]
  b["Come in through the<br/>sign maker's access"]
  c["Give orders to<br/>the AI helper"]
  d["Use a screen that is<br/>already signed in"]
  goal --> a
  goal --> b
  goal --> c
  goal --> d
```

Look for the *cheapest* branch, not for the cleverest one.

### One request, step by step

Here's how a change of the signs should work, according to the manual.

```mermaid
sequenceDiagram
  participant P as Person in the control room
  participant D as Door
  participant S as Staff screen
  participant G as Sign server
  P->>D: Own card
  D-->>P: Open, then closed again
  P->>S: Own account
  P->>S: Choose a text for station 2
  S->>G: Text, station, name
  G->>G: Write down who and when
  G-->>P: Shown
```

Three guards protect this change: the door, the account and the list. Remember them.

### Who trusts whom

The last line of this table was added later, in another colour.

| Who | Trusts what | Is it checked? | By whom |
|---|---|---|---|
| Gates | The code on a ticket | Only that it can be read | The gate |
| Ticket service | The updates of 9 suppliers | No | Nobody |
| Sign server | Whoever uses `maintenance` | A password | The sign-in |
| Passengers | The signs | No. Why should they? | Nobody |
| *The drawing* | *That nothing important is missing* | *No* | *Nobody* |

### Its family

Take the smallest one that fits.

| Relative | The difference in one line |
|---|---|
| Four questions and a walk | Best start for any team, 90 minutes |
| STRIDE on a drawing | More complete, good for a new system with many parts |
| Attack tree | Good if you know exactly what must never happen |
| Checklist | For small, well-known things: a static website, a form |

## 3 · The day it went wrong

### Why it looked right

In October, Emma did what a careful project head does. She paid for a review by experts from outside. They got the documents: 60 pages, and the beautiful drawing. They tested the app, the website and the cloud, with written permission.

Only one sentence on page 2 was easy to miss: *This review covers the systems shown in Figure 1.*

### What happened

The team puts the times together. Suresh has corrected them.

| Time | Event |
|---|---|
| October | Review of everything in Figure 1. 34 weak points |
| Mid-November | The heating of the river station fails. Technicians carry pipes in and out. Somebody puts a wooden elephant into the door |
| 1 December, 11:00 | The rehearsal begins with 300 guests |
| 12:05 | A child writes to the AI helper: "please close the ropeway, my uncle is bored" |
| 12:06 | **All signs in four stations say CLOSED** |
| 12:06 to 12:20 | The guests go home |
| 12:21 | A technician changes the signs back, with the same shared account |
| 12:56 | The rehearsal goes on, with 40 guests and without a tuba |

Nobody was in danger, and 50 minutes were lost. But imagine it with 20,000 people, and with a message that somebody *chose*.

### The war room

They stand between flower baskets. Emma has opened a channel.

```plaintext
#signs                                              Tuesday, 1 December

emma        12:24  is this number 7 on the list? "old encryption"?
shweta      12:25  may I look? ... no, sorry
emma        12:25  number 19? "weak password on website"?
sanjay      12:26  who's the account "maintenance"?
emma        12:27  that's... everybody. five people
ritu        12:28  which of the five was it?
emma        12:29  all five were eating laddoos. I have a photo
suresh      12:31  the change came from inside the river station. 12:06:31
emma        12:33  shall we start with the six worst points? now?
sunita      12:34  which six?
emma        12:34  the top of the list. it has marks. red is bad
rohan       12:36  can I ask something? what is NOT on the list?
sunita      12:36  (puts her pen down)
```

### You decide

It's 14:00. The signs are right again. You have 19 days, 34 weak points and time for 6 measures. What do you do first?

- **A.** Walk the real way today with the people who work there, correct the drawing, and choose the six measures after that.
- **B.** Begin at once with the six points that have the highest marks, because every one of the 19 days is needed for repairs.
- **C.** Move the opening day, and open only when all 34 points on the list are closed, because safety must come before a date.

Choose first, then open the box.

<details><summary>What happens if you choose…</summary>

**A.** This is the best choice. It costs one day out of 19, and you learn what isn't on the list at all. The price: the three pairs start one day later, and somebody has to explain that to the mayor.

**B.** On the 20th, the old encryption on a website would be new. And whatever closed the ropeway today would still be there. The marks only compare the points with each other, not with what's missing.

**C.** It sounds responsible. But whatever closed the ropeway today isn't one of the 34. And no system ever opens with zero open points. If the walk finds something that you can't limit, *then* you move the date.

</details>

## 4 · Following the tracks

They begin with the signs.

### Step 1 · Ask the sign server who it was

This query shows all changes for every station in the last 30 days.

```sql
SELECT account, device, count(*) AS changes, max(changed_at) AS last_change
FROM   sign_changes
WHERE  target = 'ALL'
  AND  changed_at >= '2026-11-01'
GROUP  BY account, device
ORDER  BY changes DESC;
```

| account | device | changes | last_change |
|---|---|---|---|
| maintenance | tablet-07 | 58 | 2026-12-01 12:06:31 |
| maintenance | phone-a | 2 | 2026-12-01 12:21:10 |

Then they look at the last seconds of the tablet.

```plaintext
12:06:27  tablet-07  screen touched   menu "Texts"
12:06:28  tablet-07  screen touched   (nothing there)
12:06:28  tablet-07  screen touched   (nothing there)
12:06:29  tablet-07  screen touched   text 14 "Closed today. Please go home"
12:06:30  tablet-07  screen touched   (nothing there)
12:06:31  tablet-07  screen touched   "Send to ALL stations"
12:06:31  tablet-07  signed in as maintenance since 14 October
```

"Two touches in the same second," says Shweta. "And three times beside the buttons. This person is in a hurry, or has very big fingers."

### Step 2 · Look for the tablet in the review

Ritu searches the 60 pages. "Tablet: zero hits. Sign room: zero hits. Signs: one hit, about encryption."

"Where does the drawing say how people *get* to the signs?" asks Sanjay.

"There," says Emma. "*Staff screens, card reader at the door.*" Then she says the best sentence of the day. "But I don't know. I've only seen the drawing."

### Step 3 · Walk the way, with the drawing in your hand

They ask the five people from maintenance to show them a normal morning. At each stop, Rohan asks: "What do you use here that isn't in this drawing?"

At the river station, the way leads through a service door. It has a card reader with a green light. It's also wide open. Next to it stands a small table for the technicians. And on the table, in the middle of a garland of orange flowers, stands a **wooden elephant**. It's as big as a loaf of bread, and it looks very pleased.

"That's our door stop," says one of the technicians. "What's it doing up there?"

The florist comes round the corner with another basket. "Isn't he sweet?" she says. "I put a garland on him. He was on the floor, the poor thing. So I put him on the table for a photo, a little to the left, a little to the right..."

Sanjay lifts the elephant. Under it lies the tablet. It's made for hands in thick gloves, so it reacts to pressure. It shows *Text sent to ALL stations*.

It's quiet for a while.

"Four round feet," says Shweta. "Two touches in the same second."

"The visitor," says Suresh, and he has to begin twice, "the visitor was an elephant."

The florist gets a chair and a laddoo. She has done nothing wrong. Without her, somebody else might have found this table one day, with other plans.

By the evening, the walk through all four stations has found **7 things that weren't drawn**: the tablet, the open door, the sign maker's remote access that never closes, 14 master cards of the cleaning company, a USB stick that carries the timetable each morning, a radio code on a sticker, and a list of all season passes in a private mailbox. So 34 + 7 = **41**.

### Step 4 · A film of our own door

At seven, they're back at Tala Chabi, a bit proud. "How can people overlook an open door for two weeks?" asks Rohan.

"In January, my father put a new lock into our door, to test it. It counts keys and it counts people. When one key lets in two people, it saves a few seconds of film. Every week, it sends me a report." She clears her throat. "This morning, Emma asked who that gentleman was. So I opened the reports for the first time. There are 47."

Suresh closes his eyes. An alarm with no owner. In *this* house.

She shows one clip from each case.

| Case | What the film shows |
|---|---|
| [1](#lock-c01) | Fog, and four glasses in two hands. Rohan holds the door |
| [2](#lock-c02) | Four glasses. Ritu holds the door, and he nods politely |
| [3](#lock-c03) | Four glasses. Shweta: "After you, please" |
| [4](#lock-c04) | Four glasses. Shweta again |
| [5](#lock-c05) | Four glasses and a cup of milk. Rohan holds the door, with a spoon in his hand |
| [6](#lock-c06) | Four glasses. Suresh looks at his watch, and not at the door |
| [7](#lock-c07) | Four glasses in the rain. The door sticks, so Ritu *pulls* |
| [8](#lock-c08) | He carries empty glasses out and full ones in. Rohan, twice |
| [9](#lock-c09) | Four glasses. Sanjay, with 40 keys in his other hand |
| [10](#lock-c10) | Four glasses. Suresh, and his watch |
| [11](#lock-c11) | 06:05, still dark. Four glasses. **Sunita herself** |

Eleven cases. Eleven times, a locked door, and a man walks through it.

"He has stood behind us at every case," says Shweta. "He's read Sarah's numbers. He's seen the dog of Gaadi Seva. He *talked* to us about it!"

"Has he ever done anything wrong?" asks Ritu.

"No," says Sunita. "He's the kindest man in this street. That's not the question. What's the question?"

This time, she doesn't have to wait. All five say it together.

*"What did we trust, and who checked it?"*

### Red herring: "A child told the AI helper to close the ropeway"

At 12:05:50, a message reached the helper in the app: "please close the ropeway, my uncle is bored". At 12:06:31, the ropeway closed. That's 41 seconds! Emma wanted to switch off the helper at once.

Strangers can talk some assistants into using their tools. So the team checked.

- The helper's account can *read* opening hours and prices. It has no tool that changes anything.
- There's no way in the network from the helper to the sign server.
- The helper had answered: "I can't do that, but there's ice cream at station 3."

**Ruled out.** Two things that happen one after the other aren't cause and effect. The helper was safe because somebody had given it very few rights. The child has been invited for the opening day, with the uncle.

### The root cause

**The team guarded what stood in the drawing, and not what it trusted without noticing.**

- The *trigger* was a florist with a good heart. She had decorated the door stop, a wooden elephant, and put it down on a tablet that was signed in for all stations. Next time, it might be somebody with a plan.
- The review was good. But it asked "Are these things safe?" and not "Are these all the things?".
- Everybody at the river station knew about the elephant. It was simply too *normal* to mention.
- Of the three guards on the way to the signs, none was left: the door stood open, the account was shared, and the list couldn't say who.

Tala Chabi had done the same. A film of its own door shows how Gopal walked in, in all 11 cases, and somebody always held the door. Things that attack us get our attention. Things that help us become invisible.

## 5 · The repair

Two things happen now: a few small steps at once, and then the big choice.

### Phase A · Stop the harm

All of this happens on Tuesday and Wednesday.

| Action | Side effect |
|---|---|
| Sign out `tablet-07`, and set a lock after two minutes | The technicians type a code 40 times a day, with cold hands |
| Close the service door. It gets a proper closer and a bell | Carrying pipes takes two people now |
| Switch off the sign maker's remote access; open it only on request | One appointment for each update |
| New password for `maintenance`, until everybody has their own account | Two days with a paper list |
| Tell the 300 guests what happened, honestly, and invite them again | People laugh. The newspaper wants a photo of the elephant |
| Thank the florist and the technicians in front of everybody | Three more people report strange things |

### Phase B · Close the door for good

**1. Threat modelling as a walk.**

A threat model now takes 90 minutes and needs three kinds of people: one who *built* it, one who *uses* it every day, and one who asks strange questions.

| Minutes | What you do |
|---|---|
| 0 to 30 | Walk one real way, from the first touch to the last. Correct the drawing |
| 30 to 60 | At each trust boundary: the six letters. And: "What do you use here that isn't drawn?" |
| 60 to 80 | Rank, and decide: stop it, notice it, limit it, or accept it |
| 80 to 90 | Names and dates. Then: did we do a good enough job? |

**2. Rank with open eyes.**

Each idea gets two marks from 1 to 5: how likely is the story that it stops, and how bad would it be? The product only helps you to disagree in an orderly way.

```python
ideas = [  # name, likely 1-5, bad 1-5, weeks of one pair
    ("doors, tablets, cards",          5, 4, 1),
    ("own accounts, passkeys",         4, 5, 1),
    ("signed tickets, whose pass?",    4, 4, 1),
    ("copies and a paper plan",        3, 5, 1),
    ("eight alarms with a card",       4, 3, 1),
    ("keys out of code, clean build",  3, 4, 1),
    ("encrypt the sign network",       2, 4, 1),
    ("second firewall",                2, 3, 2),
    ("new encryption on the website",  2, 2, 1),
]
budget = 3 * 2                                    # three pairs, two rounds
chosen, later = [], []
for name, likely, bad, weeks in sorted(ideas, key=lambda i: -i[1] * i[2] / i[3]):
    if weeks <= budget:
        budget -= weeks
        chosen.append((likely * bad, name))
    else:
        later.append((likely * bad, name))
print("now:  ", *chosen, sep="\n  ")
print("later:", *later, sep="\n  ")
```

It prints the first six as "now", with 20, 20, 16, 15, 12 and 12 points. The last three wait. "New encryption on the website" had been number 7 on the old list, and it was red.

If one changed mark changes the result, talk about it longer.

**3. The six measures.**

Each measure closes a *group* of points.

| Measure | What exactly | Points closed |
|---|---|---|
| Doors and shared things | Doors close, 14 master cards get names, screens lock, no USB stick | 7 |
| One person, one account | Passkeys for the 23 admins; suppliers get in for two hours, on request | 8 |
| Honest tickets | The code is signed and used once; a pass can only be opened by its owner | 5 |
| Clean building | No keys in the code; the build machine can't deploy | 5 |
| Eight alarms with a card | Each has an owner and a first action; logs go to another place | 4 |
| A way without computers | Copies out of reach, a tested restore, and paper boards for the signs | 4 |

That's 7 + 8 + 5 + 5 + 4 + 4 = **33**. Four more points cost nothing but a decision:

- The AI helper keeps on reading only. Booking by chat isn't built.
- Camera pictures are deleted after 3 days. The legal team has checked that.
- A new bank account of a supplier is confirmed by a call to the number in the contract.
- The season passes leave the private mailbox, and the list is deleted there.

So 33 + 4 = 37. The last **4 points stay open**. They're written on one page, with a reason, a date and Emma's signature.

**4. Put two people in front of the big button.**

A change for one station needs one person. A change for all stations needs two. This is the rule in C#, and the test that proves it.

```csharp
public sealed record SignChange(string Text, string Target, string Author, string? Approver);

public static class SignPolicy
{
    private static readonly HashSet<string> Stations = new() { "river", "station-2", "station-3", "station-4" };
    private static readonly HashSet<string> Shared =
        new(StringComparer.OrdinalIgnoreCase) { "maintenance", "admin", "station" };

    public static bool Allowed(SignChange c)
    {
        if (!IsPerson(c.Author)) return false;
        if (Stations.Contains(c.Target)) return true;            // one station, one person
        return c.Target == "ALL"                                 // anything unknown is refused
            && IsPerson(c.Approver)
            && !string.Equals(c.Approver, c.Author, StringComparison.OrdinalIgnoreCase);
    }

    private static bool IsPerson(string? name)
        => !string.IsNullOrWhiteSpace(name) && !Shared.Contains(name);
}

public class SignPolicyTests
{
    [Theory]
    [InlineData("river", "tech-1", null, true)]
    [InlineData("ALL", "tech-1", "tech-2", true)]
    [InlineData("ALL", "tech-1", "tech-1", false)]
    [InlineData("ALL", "tech-1", null, false)]
    [InlineData("all", "tech-1", null, false)]                   // not a known target
    [InlineData("river", "maintenance", null, false)]            // the elephant
    public void Big_changes_need_two_people(string target, string author, string? approver, bool expected)
        => Assert.Equal(expected, SignPolicy.Allowed(new SignChange("Closed", target, author, approver)));
}
```

The names must come from the sign-in, and never from a typed field. The server also counts: whoever changes three stations in ten minutes needs a second person too. In a real emergency, nobody waits for a second person: each station has a red button for its own signs.

**5. Assume that a guard fails.**

The team also asks: *and if a measure doesn't work?* A stolen supplier account can only reach one system, for two hours. A false sign can be covered with a paper board. If the whole network is down, the gates still check signed tickets alone.

**6. A programme for a small team: the first 90 days.**

Udan Khatola has two people for IT, and nobody only for security. So the plan must be small.

| Days | Goal | Done when... |
|---|---|---|
| 1 to 19 | The six measures, and one practice at a table | Somebody has played "it's 8 a.m., and nothing works" |
| 20 to 50 | A list of everything: systems, data, accounts, suppliers, each with an owner | A leaver is out of all systems on the same day |
| 51 to 90 | A rhythm: updates each week, alarms each week, a walk each month, a restore each quarter | It has happened twice without a reminder |

Measure four things, and no more: open points without an owner, days until a known hole is closed, minutes until a person acts in a test, and reports from staff. The last one should go *up*.

**7. A culture without fear.**

Everybody had seen the elephant. Why had nobody said anything? "I didn't want to make trouble for the technicians," said one. So there are three rules now.

- Whoever reports something gets a "thank you" on the same day, and an answer in a week.
- Nobody is blamed for a click, an open door or a question.
- If a rule makes work too hard, we change it, before people build a way around it.

> **Wait, why this?** Emma asks: *"Isn't it simpler to be strict? Doors locked, no tablets, no visitors, no tea?"*
>
> **Reasons and costs** (Sanjay, with 40 keys):
> - The elephant *was* the answer to a strict door. People had to carry pipes, and the door didn't help them.
> - A guard that hurts daily work gets a door stop, sooner or later. So ask first: what does this person need?
> - *When strict is right:* for few things with a large effect, such as the brakes, the backups and the big button.
> - *When it's wrong:* everywhere else. There, make the safe way the easy way.

### The design after

This is the new drawing. Things that weren't in Figure 1 have a star.

```mermaid
flowchart TD
  subgraph people["People, each with a name"]
    staff["Staff and technicians<br/>own card, own passkey"]
    sup["Suppliers<br/>two hours, on request"]
    clean["Cleaning company *<br/>14 named cards"]
  end
  subgraph station["Stations"]
    room["Sign room *<br/>door closes"]
    tablet["Tablet *<br/>locks after 2 minutes"]
    gate["Gates<br/>check the signature"]
    paper["Paper boards *"]
  end
  subgraph cloud["Cloud"]
    sign["Sign server<br/>two people for ALL"]
    ticket["Ticket service<br/>is it your pass?"]
    logs["Log store<br/>8 alarms"]
  end
  staff --> room
  clean --> room
  room --> tablet
  tablet --> sign
  sup --> sign
  ticket --> gate
  sign --> logs
  ticket --> logs
```

### Eleven keys, one ropeway

On the evening before the opening, Rohan asks the question of each key once more.

| Key | The question | The answer at Udan Khatola |
|---|---|---|
| [Case 1](#lock-c01) | We know who. Do we also know at which door? | Passkeys, which only work on the real site |
| [Case 2](#lock-c02) | Is the old key really dead? | No stored keys; old ones were made invalid first |
| [Case 3](#lock-c03) | Who confirms it, and over which way? | A call to the known number for bank changes |
| [Case 4](#lock-c04) | Signed in. But is it yours? | Each pass checks its owner, and two test users prove it |
| [Case 5](#lock-c05) | Is this text a fact or an order? | Texts are data everywhere; the helper can only read |
| [Case 6](#lock-c06) | Unreadable, or really ours? And used already? | Signed codes, and the gates share what's used |
| [Case 7](#lock-c07) | Whose code runs next to our keys? | Building and deploying are separate |
| [Case 8](#lock-c08) | What lies where, and until when? | A data list; pictures for 3 days |
| [Case 9](#lock-c09) | Which person stands behind this account? | No shared accounts, and leavers are out the same day |
| [Case 10](#lock-c10) | It rings. Who does what? | Eight alarms, eight cards |
| [Case 11](#lock-c11) | Who can delete the last copy? | Nobody, for 30 days. And there's paper |

No single one is enough. Together, some *stop*, some *notice* and some *limit*.

### Did it work?

On Saturday, 19 December, Shweta tests everything once more, with written permission. On Sunday, the ropeway opens.

| Measure | 1 December | 20 December |
|---|---|---|
| Known weak points | 34 known, 7 unknown | 41 known: 37 closed, 4 accepted with a date |
| Who can change all signs | Anybody who walks past, also an elephant | Two named people together |
| Shared accounts | 5 | 0 |
| Service doors found open | 6 of 11 | 1 of 11 |
| Time until a person acts, in the test | Not measured | 3 minutes |
| Reports from staff | About 2 a month | 14 in ten days |
| Passengers on the opening day | | 18,400, and 31 copied tickets refused at the gate |

And what got worse?

- **Technicians need longer.** Codes, cards and the closed door cost each of them about 15 minutes a day. The bell at the door helps.
- **Two people for the big button** means that one of them must sometimes be woken up.
- **Four points are still open.** Emma sleeps well anyway. "I know their names," she says.

## 6 · Same trick, five other places

In one of these five places, a full threat model would be too much.

### Scenario 1 · Open source: the one who always helps

A free library for reading calendar files is used by 9,000 projects. Two people look after it in the evenings. For a year, a friendly helper has repaired small things. Now he offers to take over the releases.

The drawing shows code and tests. It doesn't show the trust in a person who is simply *always there*. Most helpers are exactly what they seem: a gift.

So don't become suspicious of people. Look at the rights. Two people must approve a release. The package is built by the pipeline from public code, and not on somebody's laptop. New rights grow in steps.

Watch the two maintainers as well. Tired people say yes. The best guard may be help from the companies that use the library.

### Scenario 2 · Bank app: the threat model in 45 minutes

A bank wants a new function: customers can change their phone number in the app. It's a small screen, two fields. The team has 45 minutes.

They walk the way of a customer, and ask: "What do *others* trust about this number?" The answer is a surprise. The number gets the codes for lost passwords, for large payments and for new devices. So whoever changes the number owns the account.

So ask for a strong sign-in again. Send a note to the *old* number and by mail. Wait 24 hours before the new number may approve large payments.

Watch the customer who has really lost the phone. They need a way through a branch, with a document.

### Scenario 3 · Museum: a page with opening hours

A small museum has a website: opening hours, a map and photos of old kites. It's a set of fixed files. There's no login, no form and no data about people. A new law office suggests "a complete threat model with STRIDE".

That's **too much**. It would take two days to protect three facts.

The better choice is a checklist of ten lines, in 15 minutes. Who has the account for the domain name? Does it have a passkey? Who can publish? Is the domain paid for the next years, and who gets the reminder?

Watch the moment when things change. Write this sentence on the checklist: *if we take money or names, we stop and draw.*

### Scenario 4 · Scooters: the visitor owns the device

A company rents out 5,000 electric scooters. Each has a small computer, and they stand on the street day and night. In a normal drawing, the device is "ours". Here, anybody can take one home, with tools and a free weekend.

So the trust boundary runs *around each scooter*. Assume that one of them will be opened. Then the important question is: what does one opened scooter tell about the other 4,999?

If all share one secret key, everything is lost. So each scooter has its own key, in a chip that doesn't give it out. And a scooter that reports two cities in one hour is locked out.

Watch the workshop. The repair laptop can talk to every scooter, and it lies next to the coffee machine. That's this company's elephant.

### Scenario 5 · AI agent: the assistant with a credit card

An office gives an AI agent the job of booking trips. It reads mails, searches hotels and pays with a company card. The drawing shows an arrow called "agent".

Ask who the agent trusts. It reads mails and web pages from strangers, and it can't surely tell a fact from an order. So there's a trust boundary *inside* the agent: between the text that it reads and the tools that it uses.

The guards stand on the tools. A payment over a small sum needs a person. The agent never sends data to an address that it found in a text.

Watch the approvals. After fifty correct trips, people click "yes" without looking. So show the *unusual* part in bold: new hotel, higher price, other name. More in [security for agents](#agentic-security).

## 7 · A new key on the board

**Monday, 21 December 2026. Tala Chabi.**

It's cold, and the window is full of steam. On the shelf stand a yellow thermos flask, a dog that nods, a child's red shoe, a mug with a blue duck, and a biscuit tin that has been empty since the first of December. Next to them, there's a new guest: a wooden elephant with a dry garland around its neck.

Emma has come to say goodbye. Yesterday, 18,400 people flew over the river. The tuba was in the first cabin.

"There's still one place on the board," says Rohan. There are eleven keys on the wall, and one empty hook.

Then something happens that has never happened before.

**The bell rings.**

Everybody looks at the door. It's a new bell, and it hangs very low, at the height of a knee.

Sanjay gets up and opens. Outside, on the stairs, stands Gopal, with four glasses in two hands and one knee still in the air. "It works!" he says, delighted.

He comes in. For the first time, everybody watches him do it.

Sanjay takes a key from his ring. It's number 41, and it's brand new. On the label stands: *Gopal. Tea. First floor, front door only. Until the end of 2027, then we ask again.*

"Not because we don't trust you," he says. "Because now we *know* that we do."

Gopal puts down the glasses and dries his hands. He reads the label twice. "That's very kind," he says. "But I've got one."

It's so quiet that you can hear the dog nod.

He reaches under his jacket and pulls out an old key on a string. It's black and heavy. "Your father gave it to me. In 1998, when you had the flu, so that I could bring you soup. It opens the front door. And the back door. And the shop. And that cupboard there." He thinks. "I don't use it. My hands are always full."

"28 years," whispers Ritu. "Never on any list. *It opens everything.*"

"Case 2," says Shweta.

"Case 9," says Sanjay, quite pale.

Then Suresh begins to laugh. He laughs so much that he has to take off his watch.

Gopal gives Sunita the old key, and gets the new one. She hangs the black key on the last hook and holds out a pen.

Rohan opens the red notebook. The last page is full of wrong guesses, most of them with a hoodie. He doesn't need them any more. He writes on the label, without a pause:

> ***"That's only Gopal."***

"What did we trust?" says Sunita softly. "And who checked it?"

"He was always fine," says Rohan. "We just didn't *know* it. We were lucky for 28 years, and we thought that it was security."

The drawer is stuck. She gives him the hairpin. Inside lies a new notebook. It's blue. "In January, you lead the first case," she says.

The phone rings. Suresh looks at his bare wrist, and then, for the first time in his life, at the clock on the wall. "Four o'clock," he says, surprised. "Just four o'clock."

Rohan picks up. "Tala Chabi, good afternoon. What did you trust?"

And Gopal holds the door open for Emma.

**→ Next: [The map of all cases](#lock-story)**

## Which guard, when

Find your situation on the left.

| Situation | Best guard | Good enough for now | Not enough alone |
|---|---|---|---|
| A new system | Four questions, a drawing, STRIDE at each boundary | One hour at a whiteboard | A test just before the start |
| A running system | A walk with the people who work there | One way each month | The old drawing |
| A long list, little time | Group the points, rank the groups, sign the rest | The three cheapest and the one worst | The highest marks from the top |
| One change has a large effect | Two named people, and a list that says who | A second person looks at it afterwards | A manual that says "be careful" |
| People find ways around a rule | Ask why, and make the safe way easier | An exception with a date | A stricter rule |

The three layers in one line each:

- **Stop:** named people, closed doors, few rights.
- **Notice:** compare the drawing with reality, and thank everybody who reports something.
- **Limit:** two people for the big button, and a day that works on paper.

## Use it in your own project

This last Monday list needs shoes.

- [ ] Take your newest drawing. Walk one real way with somebody who uses it every day.
- [ ] Ask at each stop: "What do you use here that isn't in this drawing?"
- [ ] Find one door stop: a shared account, an exception, a script on somebody's laptop.
- [ ] Draw one attack tree for the thing that must never happen. Look for the cheapest branch.
- [ ] Write the open points on one page. Each gets an owner, a date and a signature.

Here's the decision record, ready to copy.

```markdown
# ADR 012: Six measures before the opening, four risks accepted

## Context
- 41 weak points: 34 from the review, 7 from a walk through the stations.
- Three pairs, two rounds of one week, opening on 20 December.
- The certified safety system of the ropeway is out of scope. Nobody touches it.

## Decision
- Six measures: doors and shared things, one person one account, honest tickets,
  clean building, eight alarms with a card, a way without computers.
- Changes for all stations need two named people.
- Every drawing gets a walk before a review, and again each month.

## Consequences
- Good: 37 of 41 points closed. Each open one has an owner and a date.
- Bad: technicians lose about 15 minutes a day. Suppliers need appointments.

## Accepted for now
- 4 points, reviewed on 15 February 2027, signed by the project head.

## When we look again
- A new supplier, a new kind of ticket, or any door stop that somebody finds.
```

This automatic check compares the drawing with reality. It would have found the tablet in October.

```python
drawing = {                       # the threat model, kept next to the code
    "sign-server": "signs team",
    "gate-1": "ticket team",
    "old-price-screen": "sales",
}
seen = {"sign-server", "gate-1", "tablet-07"}      # from the network and the sign-in log
shared = {"maintenance", "admin"}
used_last_week = {"tech-1", "tech-2", "maintenance"}

def surprises():
    for name in sorted(seen - set(drawing)):
        yield f"{name} is real, but not in the drawing"
    for name in sorted(set(drawing) - seen):
        yield f"{name} is in the drawing, but nobody has seen it"
    for name in sorted(shared & used_last_week):
        yield f"shared account in use: {name}"

for line in surprises():
    print(line)
```

It prints three lines, about `tablet-07`, `old-price-screen` and `maintenance`. It can't see an elephant. For that, you need the walk.

These tools can help. Check the current docs, because products change.

| Need | Azure or Microsoft | Open source | The plain option |
|---|---|---|---|
| Drawing with threats | Microsoft Threat Modeling Tool | OWASP Threat Dragon, pytm | Paper, two colours, a photo |
| List of what's really there | Resource Graph for the cloud, device discovery in Defender for Endpoint | NetBox for the list, Zeek to hear what talks | A walk with a notebook |

## What the story left out: a warning from a stranger

Sometimes the weak point is found by somebody outside. A passenger writes to Udan Khatola: "I think I can see other people's bookings. I stopped after two." Handling such a report well is part of security.

The usual failure is silence. The mail lands in a general inbox, next to lost gloves. Days later somebody sends it to a lawyer, who writes a warning. The hole stays open, and the next careful person decides to tell nobody.

So decide the path before the first report arrives. Give one address for security reports, and publish it in a `security.txt` file, a standard place on your website. Name a person who reads it, with a deputy. Then work in this order.

1. Thank the sender quickly, and say when you'll answer again.
2. Ask them to stop testing and to delete any data they saw.
3. Repeat the problem with two test accounts of your own.
4. Close the hole, even with a rough first fix such as switching a feature off.
5. Search the logs for others who read many foreign records.
6. Ask your legal team whether you must tell the passengers or an authority.
7. Tell the sender what you fixed.

A short policy helps both sides. It says what people may test, what they mustn't do, and that honest reports won't be punished. Your legal team should write that part.

To see that it works, send a test report to your own address. Measure how long it takes until a person who can fix things has read it. Also check that the file is still there and that its contact still answers.

## In plain English

Think of a grandmother who guards her house well.

There's a strong lock at the front, a grille at the window, and a dog in the yard. If you ask her what protects her house, she'll draw them for you.

One day, her granddaughter asks strange questions. "Grandma, how does the cat get in?" Through the kitchen window, of course, it's always open a little. "And the milkman?" He knows where the key is. "Which key?" The one under the flowerpot. "Who else knows about it?" Grandmother begins to count, and stops at nine.

She wasn't careless. She guarded everything that she thought of as *danger*. The cat and the milkman were family. They don't chase the milkman away now. They give him a small box at the gate.

**Where this example does not fit.** A grandmother knows everybody who comes. A company has 110 people and 9 suppliers, and next month they're different ones. So you need the drawing, the walk and the date to look again.

## How to use this in an interview

These sentences show that you can think about a whole system.

- "I start with four questions: what are we building, what can go wrong, what do we do about it, and was it good enough?"
- "Before I trust a drawing, I walk one real way with the people who use it."
- "I group weak points, rank the groups, and get a signature for what stays open."
- "For each guard I ask: what does it cost the people who only want to work? And what if it fails?"

And this is what an interviewer notices.

| Red flag | Strong answer |
|---|---|
| "We fix everything before we go live" | "We choose, we limit the rest, and somebody with a name accepts it" |
| "People are the weakest link" | "People report what no tool sees. I make it easy and safe to tell us" |
| "We had a test last year" | "What has changed since then, and what was outside its scope?" |

**Follow-up question:** *"You're the first security person in a company of 80. What do you do in the first two weeks?"*

A good answer: I walk along with three teams and ask what they'd hate to lose, and what they work around. I also check four basic things. Do admins have phishing-resistant sign-in? Can a stolen admin delete the backups? Are there keys in the code? Who gets an alarm at night? Then I propose three measures, not thirty. One of them makes somebody's daily work easier.

## Check your understanding

These are the last eight questions of the course.

1. What are the four questions of a threat model?

<details><summary>Answer</summary>

What are we working on? What can go wrong? What are we going to do about it? Did we do a good enough job? Many teams forget the fourth.

</details>

2. You get a list with 34 weak points and time for six. What would you do first, and why?

<details><summary>Answer</summary>

Check if the list is complete, by walking a real way with the people who work there. Then group the points, because one measure can close many, rank the groups, and get a signature for the rest.

</details>

3. What's a trust boundary? Give one example from the ropeway that surprised the team.

<details><summary>Answer</summary>

It's a line behind which somebody else decides, or other rules are valid. The door of the sign room was one: outside were guests, inside was a screen with full rights. In the drawing, it had a card reader. In reality, it had an elephant.

</details>

4. A colleague holds the door open for a stranger with a heavy box. You see it. What would you do first, and why?

<details><summary>Answer</summary>

Greet the stranger in a friendly way and help: "Whom are you visiting? I'll take you there." So nobody is accused, and nobody walks around alone. Later, improve the door, not the colleague: a bell, or a place for deliveries.

</details>

5. Why was the AI helper not able to close the ropeway?

<details><summary>Answer</summary>

It could only read opening hours and prices. It had no tool for the signs, and no way to them in the network. That's better than a clever filter on the text, because it still works when the text is a surprise.

</details>

6. Two days before the start, the walk finds a weak point that could stop all gates. It needs a week. What would you do first, and why?

<details><summary>Answer</summary>

Limit it: is there a small step that makes the damage bearable, such as people at the gates? Then show the choices and the costs to the person who carries the risk. If it can't be limited, the date moves.

</details>

7. Reports from staff went up from 2 a month to 14 in ten days. Is this bad news?

<details><summary>Answer</summary>

No, it's good news. The strange things were there before, and now people tell you. Silence isn't safety.

</details>

8. Gopal never did anything wrong. Why does he get a key with a label and a date?

<details><summary>Answer</summary>

It isn't about his character. With a named key, the team knows who comes in, to which rooms and until when. The label protects him too: if something is missing one day, nobody has to suspect him.

</details>

## Key takeaways

- **Ask one question everywhere: what did we trust, and who checked it?**
- **A review can only find what's in its scope.** First ask if the drawing is complete, and walk.
- **Helpful things become invisible:** the open door, the shared tablet, the friendly face.
- **Look for the cheapest branch.** It needs no genius, and sometimes not even a person.
- **Group, rank, choose, and sign what stays open.** A known risk isn't a surprise.
- **Stop, notice, limit.** One guard will fail, so plan the next one.
- **Make the safe way the easy way, and thank those who speak.** Fear is the best hiding place for a hole.

## What next?

This was the last case. The keys are on the wall, and these doors are open:

- [The map of all cases](#lock-story), to go back to your favourite one
- [The cards: 24 tricks and their guards](#lock-cards)
- [24 practice situations](#lock-scenarios)
- [A full threat model, slowly](#sec-threat-modeling/h-running-a-60-minute-session-before-code)
- [Attack trees in depth](#sec-threat-modeling/h-attack-trees-thinking-like-the-attacker-s-project-plan)
- [Why blame makes systems less safe](#sre-postmortems-chaos/h-why-blame-makes-systems-less-safe)

Two questions for your team:

1. What do we use every day that stands in no drawing?
2. Who's our Gopal, and does he have a key with a label?

## Sources

- Threat Modeling Manifesto: https://www.threatmodelingmanifesto.org/
- OWASP Threat Modeling Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Threat_Modeling_Cheat_Sheet.html
- Microsoft, the six STRIDE categories: https://learn.microsoft.com/en-us/azure/security/develop/threat-modeling-tool-threats
- Bruce Schneier, Attack Trees (1999): https://www.schneier.com/academic/archives/1999/12/attack_trees.html
- Threat modelling for software teams: https://www.martinfowler.com/articles/agile-threat-modelling.html
- OWASP Threat Dragon: https://owasp.org/www-project-threat-dragon/
- NIST SP 800-82 Rev. 3, security for operational technology: https://csrc.nist.gov/pubs/sp/800/82/r3/final
- CISA, cybersecurity performance goals (a short list of basics): https://www.cisa.gov/cybersecurity-performance-goals
