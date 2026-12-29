---
title: Interview bank · Tier 2, joins, engines, crashes and queues
track: Streaming Data from Zero
date: 2026-12-29
summary: Eighteen streaming questions for people who already run something. A job is green and does nothing. A kulfi was deleted and is still for sale. A phone rings twice. And a queue doesn't get shorter with more readers. Each question has a good answer, a weak answer and a follow-up. And at all of them, there's no signal, so nobody can look anything up.
---

It has rained on the sticks. The questions are still there, because Rahul wrote them with a thick pencil. The answers on the back were written in ink. Now there's only a small blue cloud on each one.

After this page, you know 18 questions about streams that are really running. You also know what to say when you don't know the answer.

## Learning objectives

After reading this page, you'll be able to:

- Answer 18 questions about joins, jobs in Azure, database changes, engines, crashes and queues.
- Draw a stream on paper and find the place where it can break.
- Say "I don't know" in a way that helps you in an interview.
- Ask your interviewer a question that tells you a lot about the job.

## In short

This is part 2 of the streaming interview bank: **Q19 to Q36**. It covers chapters 7 to 12: joins, the first job in Azure, changes of a database, engines, restarts, and too much at once. Part 1 is [streams, logs, clocks and windows](#st-interview-tier1).

The questions in part 1 often begin with a strange number. Here, they begin with something that *was working yesterday*. For that, it isn't enough to know the parts. You have to know what happens between them.

If you're new to streams, read chapters 7 to 12 first.

We calculated the numbers with small programs. Many of them come from the chapters. We checked the rules of the services in their documentation. Nothing on this page was run in Azure. The people and the limit of minus 10 degrees belong to the story. It isn't a rule for food.

## Tuesday, twenty to two: no signal

Tuesday, 7 July. It's been raining since the morning. Asha's cart is in the yard today, because at the end of platform 1, there's no roof. But Babu, cart 23, is outside. He has the best place in the whole city. He's standing under the railway bridge, and it's dry there.

About thirty people have had the same idea. They're sitting on the steps to the small station, and they're waiting for the rain to stop. While they wait, they eat kulfi.

Rahul and Asha find a free step. Rahul takes the sticks out of his shirt pocket. He turns over the first one, and then the second one, and then all of them.

> **Rahul:** "They're gone."
>
> **Asha:** "The questions?"
>
> **Rahul:** "The answers."

He pulls out his phone. *No signal.* He puts it away. A minute later, he pulls it out again.

> **Babu:** "Thirty steps up, at the top of the stairs. There you've got a signal."
>
> **Rahul:** "I only wanted to know what time it is."

So there are eighteen questions, and there's nothing on the back. Nobody can look anything up. Asha likes that. Rahul doesn't, not yet.

> **Asha:** "Then we both have to think."

## Draw it, and put your finger between the boxes

Yesterday, there were four steps for a strange number. For something that's running, there's an even simpler way. Draw it, from left to right:

```mermaid
flowchart LR
  A["Sender"] --> B["Log"]
  B --> C["Stream job"]
  C --> D["Table"]
  D --> E["A person"]
```

Then put your finger on an arrow, and ask:

| Put your finger there, and ask | It leads you to |
|---|---|
| *What if it stops exactly here?* | Something is done twice, or never |
| *Where does it wait, and how long may it wait?* | A log that forgets, a queue that grows |
| *Who has to remember something?* | A memory that's gone after a restart |
| *Who notices it?* | An alert, a heartbeat, a person |

Nearly all the questions on this page are about an arrow, and not about a box. The boxes are in every advertisement. The arrows aren't.

> **Practise it like this:** read a question, and close your eyes. Draw the boxes in your head, and answer aloud. Then look. The good answers on this page are right. But at one question, you'll first hear what Rahul says. Stop there, and think before you read on.

## Group 7: Two streams meet

These questions belong to chapter 7, [The phone that rang at a wedding](#st-joins).

### Q19. For each event, your program asks the database for a name. For weeks, that's fine. Then you play one old day through it again, and nobody in the office can work any more. Why?

> **The idea:** Live, the questions come one by one. In a replay, they all come at once.

> **Scenario:** There are forty carts with one reading a minute. For each reading, the program asks: who has this cart today? The office uses the same database.

**A good answer:** "Live, that's forty questions a minute, and the database doesn't notice them. But one day has 24,000 readings. In a replay, they come as fast as the program can read. So the database gets 24,000 questions in one go, and the people in the office stand in the same queue. I'd change two things. First I look for the alarms, and only then I look up a name. A cold box needs no name. Then perhaps ten questions a day are left. And second, I'd keep a copy of the small table in the program, and load it again every minute. Forty lines are nothing. Before that, I'd ask one thing: how old may the answer be?"

**Weak answer:** "We need a stronger database." (Then the stream and the office still need the same database. And in a bigger replay, it happens again.)

**Interviewer follow-up:** *And if a new cart isn't in your copy yet?*

**Answer:** "With a normal join, its events disappear, and there's no error. So I take a left join. The event stays, and the name is empty. An alarm without a name goes to a person. That's better than an alarm that nobody gets."

### Q20. Sellers get an alarm, and then they press a button. You want to know who hasn't pressed it. But "not pressed" doesn't send an event. How do you find them?

> **The idea:** You can't see something that doesn't come. You can only see that its time is over.

While Asha is thinking, she looks at Babu. He isn't selling right now. He's looking up at the rails, and then at his watch.

> **Asha:** "Is there a train coming?"
>
> **Babu:** "At ten past three."
>
> **Asha:** "And how do you know if it's late?"
>
> **Babu:** *(taps on his watch)* "How else?"

**A good answer:** "I need three things. An event that starts the waiting: the alarm. An event that I'm waiting for: the button. And a time when I stop waiting, for example ten minutes. Then I join the two streams with a left join and this time limit. Where the right side stays empty, nobody has answered. If the alarm was at 15:02, my program can say it at 15:12, and not earlier. At 15:05, nobody had answered either, but that was still normal. If I also want to wait for answers that come in late, I have to add that time. So I ask who needs the result, and what one call too many costs, and one call too late."

**Weak answer:** "Every evening, I look for alarms without an answer." (That's fine for a report. For a box that's getting warm, the evening is too late.)

**Interviewer follow-up:** *One cart has an alarm at 14:10 and another one at 14:17. There's only one answer, at 14:19. Which alarm was answered?*

**Answer:** "I can't know it from the cart and the time. The answer fits both. If I join like that, both alarms look answered, and one of them perhaps wasn't. So each alarm gets a number, and the answer carries this number back. That's a correlation ID. I still need the time limit. Without it, the program would have to remember each alarm forever."

### Q21. Your night report says that Lata's box was warm for 59 minutes on Thursday. On Thursday, Lata was at a wedding. The readings are right, and the table is right. What's wrong?

> **The idea:** An event from yesterday needs the table of yesterday.

> **Scenario:** On Thursday, somebody else had her cart. In the evening, the table was changed back. The report runs at two in the night.

**A good answer:** "The question is wrong. The report asks who has the cart *now*. But it needs to know who had it *then*. At two in the night, *now* is Lata again. So the table has to keep its history. Each line gets two dates, *valid from* and *valid to*, and nothing is written over. Then I join with two conditions: the same cart, and the time of the reading lies between the two dates. It's the same with prices. If I calculate last month again with today's prices, it's wrong, and nobody gets an error. For an alarm, *now* is right, because I want to call somebody who's standing there."

**Weak answer:** "The copy of the table was too old." (Here, it was the other way round. The table was fresh, and that was the problem.)

**Interviewer follow-up:** *And if nobody has kept the history?*

**Answer:** "Then I can't invent it. I'd look for a second place, for example a backup or an old report. And from today on, I'd keep it. Or I write the name or the price into the event at the moment when it happens. Then nobody has to look it up later."

## Group 8: The first real job

Rahul gets up. He only wants to stretch his legs, he says. He goes up the thirty steps, stands in the rain for a moment, and comes down again. His glasses are full of drops.

> **Asha:** "And?"
>
> **Rahul:** "Nothing."
>
> **Asha:** "Isn't that good?"

He isn't sure. No news can mean two things.

These questions belong to chapter 8, [A kulfi in each hand](#st-stream-analytics).

### Q22. Your streaming job says "Running", in green. But for half an hour, there hasn't been a single new row in the table. Where do you look?

> **The idea:** *Running* only means that it's switched on. It doesn't mean that it's working.

> **Scenario:** It's an alarm job in Stream Analytics. One line in the input has the cart number `17B`. In the table, the column for the cart is a whole number.

**A good answer:** "I go from left to right. Is anything coming in? If not, it's the source, or the access. If yes, I look at the watermark delay. If it grows by one minute each minute, the job stands still. Then I look at the errors when it writes. Here, I'd find that `17B` doesn't fit into a column for whole numbers. If the job is set to *Retry*, it tries this line again and again, and everything else waits behind it. One line is standing in the door. I'd set it to *Drop* for now, and start again from where it stopped. Then I'd repair the real reason: a cart number is a text, because nobody calculates with it. And if there are no errors at all, perhaps the query simply finds nothing. Then I test it with a small sample."

**Weak answer:** "I'd restart it." (If it goes on where it stopped, it meets the same line again. If it starts from now, the last half hour is missing.)

**Interviewer follow-up:** *Would you always choose Drop?*

**Answer:** "No. I ask what's worse: one line is missing, or all of them are late. For alarms, late is worse. So I take *Drop*, with an alert on the errors, or nobody sees the hole. For invoices, a missing line is worse. So I take *Retry*, with an alert on the delay. Best of all, the query sends lines that don't fit to a second place, and then nobody has to wait."

### Q23. You replace an old alarm program with a new job. At half past twelve, you start it, and it reads from eleven on. A minute later, phones ring all over the city, with alarms that are an hour old. What would you do differently?

> **The idea:** Two may calculate. Only one may speak.

**A good answer:** "I'd let the new job run in the shadow of the old one. It gets a consumer group of its own, so that it doesn't disturb anybody. It reads the same events, and it calculates. But it only writes into a table, and it calls nobody. The old program still does that. So I can read from eleven on, without any risk, and I can compare from the first minute. After at least one whole day, I look at both lists. Are they the same carts, and the same minutes? I want to understand each difference. In the evening, when no cart is outside, I connect the phones to the new job, and I switch the old one off. I keep it for some days, in case I have to go back. And I'd check the age of each alarm. If it's an hour old, no phone rings."

**Weak answer:** "I'd start it at night, when nobody is there." (Then it's quiet. But I also don't see if it's right.)

**Interviewer follow-up:** *After one day, both lists have the same five alarms. Is that enough?*

**Answer:** "It's a good sign. But a quiet day doesn't test much. I'd also send the special cases through it: a box that's warm from the first minute, a cart without a signal, a line that doesn't fit. I write down the right result before I test. And if the log still has a bad day in it, I replay that one, too."

### Q24. Your rule finds a box when the last five readings are warm and the one before them was cold. One box is as warm as tea, from the first minute until the evening. It never gives an alarm. Why?

> **The idea:** Before the first reading, there's nothing. And a comparison with nothing is never true.

> **Scenario:** The query ends like this. `t5` is the reading five steps back.

```sql
WHERE temp > -10 AND t1 > -10 AND t2 > -10 AND t3 > -10 AND t4 > -10
  AND t5 <= -10
```

**A good answer:** "The rule waits for the moment when a cold box gets warm. This box was never cold. At its fifth reading, there's nothing five steps back, so `t5` is `NULL`. *Is NULL less than or equal to minus 10?* SQL doesn't answer yes, and it doesn't answer no. It says *unknown*, and `WHERE` only lets a yes through. One minute later, `t5` is the first reading, and that was warm. So the moment is over, and it never comes back. I'd give the function a default value for the first readings, for example minus 20. In Stream Analytics, `LAG` can do that. Then the box counts as cold before its first reading, and the alarm comes at the fifth one. It also counts as cold after a long gap. So a warm box can ring once more then, and for an alarm, that's all right."

**Weak answer:** "That can't happen. The boxes are cold in the morning." (Kiran heard this sentence in June. On the first morning, it happened at 11:04.)

**Interviewer follow-up:** *Why don't you just leave out the last condition?*

**Answer:** "Then there's a message each minute, as long as the box is warm. On one hot Sunday, that would have been 396 messages for one cart. The condition makes one message out of many. So I keep it, and I say what *before the beginning* means."

## Group 9: Changes of a database

A boy with a wet dog is standing in front of Babu. He wants to know which flavours there are. Babu tells him: mango, cardamom, pistachio. The boy thinks for a long time, and then he says: "Pistachio."

> **Babu:** "It's gone. Just now."
>
> **The boy:** "But you *said* it!"

These questions belong to chapter 9, [Sixty rose kulfis](#st-cdc).

### Q25. Once a minute, your program asks a table for all rows that are newer than its last look. It works without an error. But in a shop, a screen still offers sixty rose kulfis that were thrown away two days ago. Why?

> **The idea:** A row that's gone doesn't answer.

**A good answer:** "Somebody deleted the row. My question is: *which rows are newer than my last look?* A deleted row isn't newer, and it isn't older. It isn't there. So nobody tells the screen, and it shows the old number forever. There are two more holes. If something changes twice between two looks, I only see the last one. And if somebody repairs a row by hand and forgets the time, I don't see it at all. I'd read the changes from the transaction log of the database. That's called change data capture, CDC. There, each insert, update and delete is a line of its own, in the right order."

**Weak answer:** "Then I'd ask every second." (The row is still gone, also after one second. And the database has sixty times as much work.)

**Interviewer follow-up:** *Is asking every minute always wrong?*

**Answer:** "No. Sometimes nobody deletes rows, and a report only has to be right in the evening. Then it's fine, and it's much simpler. I can also mark a row as gone, and not delete it. But then everybody has to do it like that, every time, also the person who repairs something by hand."

### Q26. Your shop saves an order in the database. Then it sends a message to the stream. In twelve weeks, there wasn't one error. But now, seven orders have no message. How is that possible?

> **The idea:** Two places, one after the other. Between them, there's a gap.

**A good answer:** "The program stopped between the two steps. The order was saved, and then the server was restarted. The message was never sent. And there's no error, because the program that could have written it down wasn't there any more. If I turn it round, I get the opposite: a message about an order that doesn't exist. This is called a dual write. So I want only one place where it's decided. I can write the message into a table of the same database, in the same transaction as the order. Then both are there, or neither. A second program sends the messages from this table. That's an outbox. Or, if I can't change the shop, I read the order from the log of the database, with CDC."

**Weak answer:** "I'd try to send it three times." (For a short problem in the network, that helps. But if the program is dead, it doesn't try a second time.)

**Interviewer follow-up:** *Can the outbox send a message twice?*

**Answer:** "Yes. The second program can crash after it has sent the message, and before it has noted that. Then it sends it again. That's at least once. So each message has a number, and the reader leaves out what it already knows. A copy can be noticed. A message that was never sent can't."

### Q27. A program carries the database changes into your stream. It was off from Friday evening at eight until Tuesday morning at nine. Now you start it again. Is everything there?

> **The idea:** Follow one change, from the beginning to the end.

> **Scenario:** The changes go from an Azure SQL database into an event hub. From there, four screens read them. The event hub keeps everything for seven days.

Rahul reads the question aloud. Out of habit, he turns the stick over. A blue cloud.

> **Rahul:** "It doesn't matter. I know this one by heart. The log keeps seven days. It was off for less than four. So nothing is missing."

Stop here for a moment. Is he right?

It's dripping from the bridge, always onto the same stone. Asha says nothing for quite a long time.

> **Asha:** "I don't know."

Rahul waits. He's heard worse answers, but hardly a shorter one. But she isn't finished.

> **Asha:** "I know that the big log keeps seven days. But the carrier was off. So nothing came *into* the big log. The changes were still in the house, in the database. And I don't know how long the house keeps them."

Rahul opens his mouth. He pulls out his phone. *No signal.*

> **Asha:** "On the door under your stairs, there's a page. I read it last Tuesday, when I was waiting with the stopwatch. Line 6 says something about *more than three days*. Why three?"
>
> **Rahul:** "I don't remember. I must have told Kiran that."
>
> **Asha:** "Then you knew it once."

Draw it, and you can see where the changes were waiting:

```mermaid
flowchart LR
  S[("Stock table")] --> C[("Change table")]
  C --> D["Debezium"]
  D --> E["Event Hubs"]
  E --> F["Screens"]
```

**A good answer:** "I'd look at the part *before* the program that was off. The event hub keeps seven days, but during this time, nothing got there. The changes were waiting in the change table of the database. In Azure SQL, this table keeps its lines for three days, if nobody has changed it. Here, it was three days and 13 hours. So on Tuesday at nine, everything from before Saturday morning at nine is probably gone. The program can't simply go on, because its bookmark points to lines that don't exist any more. It needs a new photo of the whole table. It doesn't always take one by itself. In Debezium, that's a setting. After the photo, the numbers are right again. But the single steps in between, from Friday evening to Tuesday morning, never reach the readers. I'd tell them that."

**Weak answer:** "Yes. The log keeps seven days." (That's a right number, for the wrong place.)

**Interviewer follow-up:** *You've taken the new photo. Can a screen still be wrong?*

**Answer:** "Yes. If a flavour was deleted on Friday night, it isn't in the photo. But it's still in the copy on the screen, and nobody tells the screen that it's gone. So I'd empty the copies, and let them read only from the new photo on. The older events in the log could bring the flavour back. I'd also let the change table keep its lines for longer than my longest break. That needs more space. And I'd set an alert, so that somebody hears on Friday evening that the program is off."

## Group 10: Which engine?

At the other end of the bridge, a goat is standing where it's dry. Nobody knows whose it is. Asha gives it half of her bread.

Rahul is quiet. He looks at the thirty steps.

> **Rahul:** "Who's right, the page on the door or I?"
>
> **Asha:** "You'll see it later. Next one."

These questions belong to chapter 10, [A lorry in a narrow lane](#st-engines).

### Q28. You have 400 devices, and each one sends once a minute. A colleague says: "Then we need Flink. It's the most powerful one." What do you say?

> **The idea:** Before you look at lorries, measure the lane.

**A good answer:** "First I do the sum. 400 divided by 60 is not quite seven events a second. Every tool can do that, on its smallest size. So power doesn't decide anything here. Then I ask what does. How late may the result be, and who does something then? What must the rule remember, and for how long? What does the company have already, and where must it run? And who gets up at night if it stands still? Then I cross out what doesn't fit. From the rest, I take the one that needs the least care. On Azure, with a rule that SQL can say, that's often Stream Analytics. I'd write down the fact that decided it, and the one that would change it."

**Weak answer:** "I'd give points to each tool and add them up." (Then a good point can hide a *no*. And if I choose how much each point counts, the tool that I like wins.)

**Interviewer follow-up:** *And when would your colleague be right?*

**Answer:** "If the rule is a story with several steps: after ten minutes this person, after twenty the next one, and forget it all if it gets cold by itself. Or if the rule has to remember months, and that has to survive each change. Stream Analytics looks back seven days at most. Then Flink is worth it, or Spark with timers, if the company has Spark already. But somebody has to run it, so I'd ask who that is."

### Q29. A box is warm for half an hour. The rule says: five warm readings in a row, and only one call. You run it once a minute, and nobody is called. You run it every five minutes, and the phone rings five times. The rule is the same. What's going on?

> **The idea:** It isn't the interval. The program begins each time with an empty memory.

> **Scenario:** The program is started, reads what's new, and stops again. This is the whole test:

```python
temps = [-12] + [-8] * 30              # one cold reading, then half an hour of warm ones

def calls(size, remember):
    warm, rings = 0, 0
    for start in range(0, len(temps), size):
        if not remember:
            warm = 0                   # each group begins with an empty memory
        for temp in temps[start:start + size]:
            warm = warm + 1 if temp > -10 else 0
            if warm == 5:              # the fifth warm one in a row
                rings += 1
    return rings

for size in (1, 5, 10, 30):
    print(size, calls(size, False), calls(size, True))
```

**A good answer:** "The program forgets its counter between two runs. With one reading at a time, it counts *one*, stops, and forgets it. It never gets to five. With five at a time, it finds five warm ones in nearly every group. Each time, it thinks that it's the first time. So it calls again and again. The counter has to be kept somewhere, for each box, and the next run has to load it. An engine for streams does that for me. That's the state. With it, there's always one call, and the size of the group only decides how late it comes."

| Readings in one run | Calls without a memory | Calls with a memory |
|---|---|---|
| 1 | 0 | 1 |
| 5 | 5 | 1 |
| 10 | 3 | 1 |
| 30 | 1 | 1 |

**Weak answer:** "Then I'd run it every thirty minutes. There, it's right." (Here, only by luck. A box that's warm for four minutes before a run, and for four minutes after it, isn't found. And a call can come half an hour late.)

**Interviewer follow-up:** *Could you do it with Azure Functions?*

**Answer:** "Yes, but a normal function forgets everything between two calls. So I'd need a small table for the counters, or Durable Functions, which can keep them. Then I also have to think about copies, about the order, and about what happens in a crash. For a rule that only looks at one event, a function is a very good choice. For *five in a row*, I'd rather let an engine look after the memory."

### Q30. A job has been running for weeks. It remembers a lot. Now the limit changes from minus 10 to minus 9. You stop it, change one line, and start it again. What happens to its memory?

> **The idea:** Each engine has its own answer. Ask before you need it.

**A good answer:** "That depends on the engine. In Stream Analytics, a changed job doesn't take its old saved memory. It reads the log again and builds the memory up from there. So the log has to keep the events for at least as long as my longest window. Spark goes on from its checkpoint, but only after some changes. A different filter is allowed, a different grouping isn't. In Flink, I make a savepoint first, and the new version begins with it. For that, each part needs a fixed name. If the job is written in Flink SQL, it isn't certain that the old memory still fits. In each case, I'd first let the new version run beside the old one, and I'd compare."

| Engine | After a changed rule |
|---|---|
| Stream Analytics | Reads the log again, and builds the memory up |
| Spark | Goes on from its checkpoint, after some changes only |
| Flink, in code | Goes on from a savepoint, if each part has a fixed name |
| Flink SQL | Perhaps. Test it with a copy |

**Weak answer:** "It simply goes on." (Perhaps. But some engines refuse to start. Others begin with an empty memory, and nobody notices it.)

**Interviewer follow-up:** *If the memory comes along: is the result right at once?*

**Answer:** "Not in the hour of the change. The first half was counted with minus 10, and the second half with minus 9. So I'd mark this hour, or I'd build it again from the log. If the memory is built from the log, the whole hour has the new rule."

## Group 11: After a crash

It's nearly ten to three. Rahul has been up the stairs a second time. He comes back much more slowly than he went.

> **Rahul:** "A message from Kiran. From 14:20. *The screens in the four shops stand still.*"
>
> **Asha:** "And?"
>
> **Rahul:** "Then the signal was gone again."

He's still standing. He looks at the rain, and at the sticks in his hand. There are six left.

> **Asha:** "Does Kiran know what to do?"
>
> **Rahul:** "There's the page on the door."
>
> **Asha:** "Then sit down."

He sits down, but only on the edge of the step.

These questions belong to chapter 11, [Eleven seconds in the dark](#st-restart).

### Q31. A program reads 24,000 readings, writes each one into a table, and calls you once if a box is warm. In the middle, it crashes, and it starts again. Now there are 24,250 rows, and the phone rang twice. You give the table a key. What does that solve, and what doesn't it solve?

> **The idea:** A crash takes the place and the memory. It doesn't take back what's already outside.

> **Scenario:** The program saves its place and its counters after every 500 readings. The crash comes after 8,250.

**A good answer:** "The last time that it saved was at 8,000. So after the restart, it reads 250 lines again. They're in the table twice. The call was in this piece, too, so the phone rings again. With a key, made of the cart and the time of measuring, the second copy finds its place already taken. The program must then replace the row or skip it, or it gets an error. So there are 24,000 rows, and the table is right. But the phone has no key. A call that has gone out can't be taken back. So I send a number along, one that belongs to this alarm and that's the same on each try. Then the other side can see that it has already done it."

**Weak answer:** "I'd save after each reading." (Then the gap is smaller, but it's still there. The crash can come between the call and the saving.)

**Interviewer follow-up:** *In another crash, there are exactly 24,000 rows and one call. But the call comes four minutes late. What wasn't saved?*

**Answer:** "The memory. The place was right, so nothing is there twice. But the counter for *five in a row* began at zero again. Four warm readings were already counted, and they were forgotten. That's the worst case, because nobody sees an error. The place and the memory must be saved together, from the same moment. That's a checkpoint."

### Q32. You want to show that your program survives a crash. You pull the plug forty times, and each time, everything is right. Is it safe now?

> **The idea:** Don't wait for the bad moment. Stop the program exactly there.

> **Scenario:** Once a minute, the program makes a call and then writes it down. Between the two, there's a tenth of a second.

**A good answer:** "No. The dangerous moment is a tenth of a second long, and it comes once a minute. So with each pull, I have a chance of one in six hundred to hit it. With forty pulls, I miss it in more than nine out of ten cases. My test only shows that I haven't hit it. I'd do it differently. I write down each step of the program. Then I let it stop on purpose after step one, start it again, and look at the result. Then after step two, and so on. A program with twelve steps has twelve such places, and the test needs a few seconds. If a step can stop in its middle, I cut it into smaller ones. The result must be the same each time as without a crash."

**Weak answer:** "Forty times is enough. It has never gone wrong." (It'll go wrong on a Sunday, when nobody is sitting beside it.)

**Interviewer follow-up:** *A company tells you: "Our product works exactly once." What do you ask?*

**Answer:** "*Up to where?* Inside the engine, that can be true. Each event has its effect on the memory once, even if it's read twice. But then the result goes out, into a table, or to a phone. There, I need a key, or a transaction, or a number that the other side knows. So I ask: *what happens if it crashes after writing, and before it has saved its place?* If they have a clear answer to that, I'm happy."

### Q33. Your program puts messages into a queue. The queue can throw away second copies. Your program crashes, starts again an hour later, and sends the same message once more. It arrives twice. Give two possible reasons.

> **The idea:** The other side only finds a copy if it has the same name, and if the name isn't forgotten yet.

> **Scenario:** It's a queue in Azure Service Bus, and it looks at the `MessageId`.

Somewhere in the rain, a train whistles, once. Babu lifts his head and listens. Then he goes on selling.

> **Asha:** "Wasn't that her?"
>
> **Babu:** "She whistles twice. *Once* could be anybody."

**A good answer:** "The first reason is the name. Perhaps the program makes up a new random ID for each try. Then the queue sees two different messages. The ID has to come from the thing itself, for example *alarm 212, nobody has answered*. Then it's the same on each try. The second reason is the time. The queue doesn't remember the IDs forever. In Service Bus, it's ten minutes if I don't set anything, and seven days at most. My second try came after an hour. So the first ID was already forgotten. I'd make this time longer than my longest break, but not longer than I need. A long list makes the queue slower."

**Weak answer:** "The queue has a bug." (Perhaps. But I'd check my two settings first.)

**Interviewer follow-up:** *Is there a third reason?*

**Answer:** "Yes, even two. Perhaps it was never switched on. In Service Bus, I have to choose it when I create the queue, and I can't add it later. And the smallest tier, Basic, can't do it at all. Or the message was sent only once, but the reader was too slow. Then the queue gives it out again. So the reader must also know the number. Whatever the reason is, I'd write the message so that a second one does no harm, too. *Alarm 212, from 20:10* is better than *nobody has answered*. Then a person sees at once that it's the old one."

## Group 12: Too much at once

Two staircases go up from here to the platform, one on the left and one on the right. The left one is full of people, and nobody can get through. The right one is empty. Babu is standing beside the left one.

> **Asha:** "Look. If they built a third one, it would be empty, too."

These questions belong to chapter 12, [Thirty boxes, one number](#st-busy).

### Q34. 219 readings a minute come in. Your three readers can do 360 a minute together. So there's enough. But the page is half an hour late, and it's getting worse. You start ten readers, and nothing changes. Why?

> **The idea:** Nobody works "all together". Look at each partition alone.

> **Scenario:** The log has three partitions, and the key is the number of the cart. One cart has thirty boxes today, and all of them send under its number.

**A good answer:** "I'd look at the numbers for each partition, and not at the sum. All thirty boxes have the same key, so they all go into the same partition. It gets 192 a minute, and its reader can do 120. The two others have hardly anything to do, and they can't help. That's a hot partition. Ten readers don't change it, because in one consumer group, only one of them works on each partition. So I need another key. What must stay in the right order? The readings of one box. So the box is the key, and not the cart. I'd change the key at night, when nothing is waiting, or the order breaks. That doesn't help the lines that are waiting now. But the page can jump to the newest one."

| Partition | Comes in, a minute | Its reader can do | Waiting |
|---|---|---|---|
| 0 | 13 | 120 | 0 |
| 1 | 14 | 120 | 0 |
| **2** | **192** | 120 | **6,048, and growing** |

**Weak answer:** "More partitions, then." (With thirty of them, the page is still 28 minutes late. One key stays in one partition.)

**Interviewer follow-up:** *And if one single key is too big, for example one very large shop?*

**Answer:** "Then I cut the key into pieces: *shop 77, piece 0* up to *piece 9*. Each piece counts for itself, and a second step adds them up. That's called salting. It works for sums and counts. It doesn't work if I need the order inside the shop, as in *five in a row*."

### Q35. 6,048 readings are waiting. Your reader can do 120 a minute, and 42 new ones come in every minute. When is it up to date again?

> **The idea:** You don't catch up with everything that you can do. You catch up with what's left over.

> **Scenario:** It's the queue from the last question. But now, each box sends only once a minute, and not every ten seconds.

**A good answer:** "In about 78 minutes. The reader can do 120, and 42 of them are already needed for the new ones. So 78 a minute are left for the queue, and 6,048 divided by 78 is a little less than 78. If 115 came in each minute, only 5 would be left, and it would take 20 hours. And if as many come in as it can do, it never gets there. So a reader that's just big enough is too small. It has nothing left for the day after a break. But first, I'd ask if it has to catch up at all. A page that shows the temperature *now* doesn't need old readings. It can jump to the end. A payment may not do that. An alarm job must read everything, too, but it doesn't call anybody about an old alarm."

**Weak answer:** "6,048 divided by 120, so 50 minutes." (That would be right if nothing new came in.)

**Interviewer follow-up:** *How do you notice such a queue before somebody calls?*

**Answer:** "I measure the age of the oldest line that's waiting, for each partition. The number alone doesn't tell me much. 6,000 lines can be a tenth of a second or half a day. But I can compare an age with a promise, for example: *the page is never more than two minutes old.* And on the page, I show the time beside each value. A late page looks exactly like a good one."

## The last stick

### Q36. "Do you have a question for us?"

> **The idea:** At the end, you may ask. Ask something that you really need to know.

Rahul pulls out the last stick. He looks at the front, and he turns it round. There's nothing on either side.

> **Asha:** "Has it been washed off?"
>
> **Rahul:** "No. I didn't have any more. I always say: 'Do you have a question for us?' And then most people say no."

Asha takes the stick out of his hand, and looks at it as if there were something on it.

> **Asha:** "What happens on a day when you aren't there?"

Rahul wants to answer. He's explained so much this afternoon! But this time, he needs a while.

> **Rahul:** "I don't know."

It's quiet under the bridge. Only the goat is chewing.

> **Rahul:** "One Sunday in June, I was at the fair. Kiran repaired it alone. But since then, there's so much more of it."
>
> **Asha:** "And today, you haven't been there for an hour and a half."

He looks at her. Then he gets up and goes up the thirty steps, two at a time.

At the top, his phone finds the network. It buzzes three times, one after the other:

> *14:21. Line 6 on the door.*
>
> *14:26. It was off. I've started it. It knew its place. All four are right.*
>
> *14:27. Stay where you are.*

He reads them twice. Then he looks something up, because now he can. He comes down, and he sits down properly for the first time today, and he leans against the wall.

> **Rahul:** "The change table keeps 4,320 minutes."
>
> **Asha:** "How much is that?"
>
> **Rahul:** "Three days. The door was right."

**A good answer:** "Yes, I've got one. *What happens on a day when the person who built all this isn't there?* I'd like to know who gets the call at night, and what's written down. Can somebody who didn't build it start it again? And what happened the last time that something stood still? I'm not asking because I'm afraid of it. If I work here, one day I'll be the one who isn't there."

**Weak answer:** "No, everything is clear." (Then they've asked thirty-five questions, and you haven't asked a single one. You're also choosing them.)

**Interviewer follow-up:** *And if we say: "Nothing is written down yet"?*

**Answer:** "Thank you, that's honest. Then that would be my first week. I'd write one page, and somebody who didn't build it would try it out while I only watch. Wherever they have to ask me, there's a line missing."

> **Asha:** "On your page, there's one line like that."
>
> **Rahul:** "Which one?"
>
> **Asha:** "Line 6. If it's more than three days, it says: *Call Rahul.*"

They both look at the thirty steps.

## When you don't know it

At question 27, Asha said: "I don't know." It was the best answer of the whole afternoon. Rahul had an answer at once, and it was wrong. But if she'd stopped after these three words, it would have been a weak answer, too. Look at what came next:

| Step | What Asha said, or could have said |
|---|---|
| *What do I know?* | "The big log keeps seven days. But nothing came into it." |
| *What exactly don't I know?* | "How long the database keeps its changes." |
| *How would I find out?* | "I'd look at the setting. Or at the page on the door." |
| *What do I do until then?* | "I act as if something is missing. That's the safe side." |

An interviewer knows that you can't have all the numbers in your head. In the job, you look them up. They want to see two things. Do you notice that you have to look something up? And do you know where? Rahul's seven days were a right number. He'd only put it in the wrong place, and he was very sure.

Say these three words once, calmly, and go on at once with what you do know. Don't say sorry for it.

> **Limit:** it only works for a detail. Don't say it about a main idea, for example what a consumer group is. Then the steps after it won't help. For that, there are the twelve chapters.

## Rapid-fire round

You know most of these from the chapters. Cover the right column with your hand, and answer each one in one short sentence. But be ready for a "why?" at any time.

| Question | Answer in one line |
|---|---|
| Stream with table, or stream with stream? | With a table, only the event moves. With a stream, both sides wait for each other |
| What should every join of two streams have? | A time limit, or the memory grows |
| What's a correlation ID? | A number that the answer carries back |
| Which line of the table for an old event? | The one that was valid when it happened |
| What's a shadow run? | The new one calculates, the old one speaks |
| Retry or Drop? | Is one missing line worse, or a late stream? |
| What does CDC read? | The transaction log of the database |
| What's an outbox? | The message is saved in the same transaction as the change |
| Why first a photo, and then the changes? | The log doesn't know what was there before |
| Micro-batch or one by one? | A lift or an escalator |
| What belongs in a checkpoint? | The place and the memory, from the same moment |
| What's idempotent? | Doing it twice gives the same result as doing it once |
| What's back pressure? | A slow step makes the steps before it wait |
| More readers than partitions? | The extra ones have nothing to do |
| What do you do with a hot key? | Take a finer key, or cut it into pieces |
| What's a heartbeat? | A test event that shows that quiet doesn't mean dead |

## Key takeaways

At twenty to four, the rails begin to hum.

Babu has already taken off his apron. In his hand, there's a kulfi in a paper cone, the one with pistachio. The boy with the dog sees it. He looks at Babu, and he says nothing.

Then there's a whistle, and right after it, a second one.

> **Babu:** "That's her."

He runs up the stairs, the empty ones on the right. The two others run after him. They don't quite know why. The train stops, long and blue and very wet. It stops here for one minute. At the very front, the small window opens.

> **The driver:** "You didn't have to wait!"
>
> **Babu:** "It was raining."

Rahul is standing on the platform, right in front of an open door. He has one stick left, the empty one. He leans it against the train, and he writes something on it, very quickly. Then he gives it to Asha:

> *6. Off for more than three days? Take a new, empty event hub. Delete the bookmark. Empty the screens. Then start it. It takes a new photo.*

She reads it, and she turns it round.

> **Asha:** "There's no name on it."
>
> **Rahul:** "No."

He looks at his phone. Up here, it works, and there's no message. He looks at the open door. The whole summer long, he's calculated how late this train is. He's never been on it.

> **The driver:** *(from the front)* "Are you getting on, or not? You can buy the ticket inside."

The light for the train turns green. Two short whistles.

And then Asha and Babu are standing alone on the platform. It's stopped raining, and neither of them can say since when. In Asha's hand, there's a stick. Then her phone rings.

> **Kiran:** "Asha? Rahul isn't picking up. Where is he?"
>
> **Asha:** "Free."
>
> **Kiran:** "Free? *Rahul?*"
>
> **Asha:** "Until tomorrow. I don't think he knows where the train goes."

For a moment, there's nothing on the line. Then somebody laughs, and somebody in the kitchen asks what's so funny.

> **Kiran:** "Good. Then come by later. Somebody has to write line 6 on the door."

- Filter first, and look up later. Then a replay doesn't stop the office.
- What doesn't come can only be seen with a clock.
- *Running* isn't *working*. And one line can stand in the door for all the others.
- What's gone doesn't answer. Read the changes, and not only the table.
- Ask which part was waiting, and how long this part keeps things.
- A program that forgets between two runs can't count to five.
- A key repairs a table. For a phone, send a number along.
- Look at the fullest partition, and not at the sum.
- Say "I don't know", and then go on with what you do know.
- If only one person can do it, a line is missing.

## Next steps

- Choose three questions, and answer them aloud tomorrow, without this page. Draw the boxes while you speak.
- Do it with your hands: [the bike that didn't come back](#labs/lab-st-joins), [the post office with the tired lamp](#labs/lab-st-restart) and [thirty parcels for one door](#labs/lab-st-busy).
- Go through [part 1](#st-interview-tier1) once more. Many follow-ups lead back to clocks and windows.
- Which chapter felt weak? Read its production checklist once more. Many interview questions come from there.
- Read all twelve chapters once more in ten minutes: [the cheat sheet](#st-cheatsheet).
- For bigger systems with queues and services, go on with [how to choose a message service](#messaging-choosing).

## Sources

- Microsoft Learn: [Use reference data for lookups in Stream Analytics](https://learn.microsoft.com/en-us/azure/stream-analytics/stream-analytics-use-reference-data)
- Microsoft Learn: [JOIN in Stream Analytics, with the time limit](https://learn.microsoft.com/en-us/stream-analytics-query/join-azure-stream-analytics)
- Microsoft Learn: [LAG, with a default value](https://learn.microsoft.com/en-us/stream-analytics-query/lag-azure-stream-analytics)
- Microsoft Learn: [Output error policy: retry or drop](https://learn.microsoft.com/en-us/azure/stream-analytics/stream-analytics-output-error-policy)
- Microsoft Learn: [Change data capture with Azure SQL Database](https://learn.microsoft.com/en-us/azure/azure-sql/database/change-data-capture-overview)
- Microsoft Learn: [What is change data capture?](https://learn.microsoft.com/en-us/sql/relational-databases/track-changes/about-change-data-capture-sql-server)
- Microsoft Learn: [Checkpoints and replay in Stream Analytics](https://learn.microsoft.com/en-us/azure/stream-analytics/stream-analytics-concepts-checkpoint-replay)
- Microsoft Learn: [Duplicate detection in Service Bus](https://learn.microsoft.com/en-us/azure/service-bus-messaging/duplicate-detection)
- Microsoft Learn: [Throughput units, partitions and scaling in Event Hubs](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-scalability)
- Debezium: [The connector for SQL Server](https://debezium.io/documentation/reference/stable/connectors/sqlserver.html)
- Apache Flink: [Savepoints](https://nightlies.apache.org/flink/flink-docs-stable/docs/ops/state/savepoints/)
- Apache Spark: [Triggers, and changes that a checkpoint allows](https://spark.apache.org/docs/latest/streaming/apis-on-dataframes-and-datasets.html)
