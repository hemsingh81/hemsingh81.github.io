---
title: Interview bank · Tier 1, streams, logs, clocks and windows
track: Streaming Data from Zero
date: 2026-12-29
summary: Eighteen streaming questions for your first job with live data. False alarms, a day that lands in tomorrow, ten warm minutes that nobody sees, an hour with 82 minutes, and a green tile that says: everybody is here. Each one has a good answer, a weak answer and a follow-up. Many of the numbers come from the track's own Sunday file.
---

Eighteen questions are written on eighteen kulfi sticks. On the back of each one, there's an answer. One of these answers is wrong. Rahul doesn't know it yet. And he's been using it since last night.

After this page, you know 18 questions that a beginner with streams is often asked. You also know a very small question that finds a very large hole.

## Learning objectives

After reading this page, you'll be able to:

- Answer 18 common questions about streams aloud, in about one minute each.
- Say for each number which time it belongs to, and what's missing from it.
- Explain why the same events can give different results, live and later.
- Check a number that says "all is well", before you believe it.

## In short

This is part 1 of the streaming interview bank: **Q1 to Q18**. It covers chapters 1 to 6: batch or stream, the log, two clocks, windows, late data, and memory. The questions about the second half of the track are at the end of each chapter, for example in [joins](#st-joins/h-interview-corner), [engines](#st-engines/h-interview-corner) and [restarts](#st-restart/h-interview-corner).

Many candidates can explain what a window is. Fewer can say why the number in it is wrong. But that's the daily work. So most questions here begin with a result that somebody doesn't believe.

The examples come from forty kulfi carts in Jaipur. Each box sends its temperature once a minute. On one Sunday, that's 24,000 readings. The limit of minus 10 degrees belongs to the story. It isn't a rule for food. It helps if you've read chapters 1 to 6.

We calculated the numbers with a small program. Some come from the track's file for one Sunday, the others from other days of the story. We checked the rules of the services in their documentation. Nothing on this page was run in Azure.

## Monday, half past one: cart 42

It's Monday, 6 July. At the small station beside the college, at the very end of platform 1, stands a new cart. It's where the roof stops. The paint is so fresh that a fly has got stuck in the *4*.

Asha is 19, and this is her first day with a cart of her own. She has sold eleven kulfis. Then a man comes who doesn't want a kulfi. He has a bundle of clean sticks in his hand, with a rubber band around them.

> **Asha:** "Rahul? Are you testing my box?"
>
> **Rahul:** "No. You."

On Friday, Kiran came back from the lake, with a red nose. It had been her first free day of the season. She put a calendar in front of Rahul and asked: "And when's yours?" He looked for a day on which nobody would need him. He's still looking. He needs a second person.

Asha studies computing. On Tuesday, when they tested the thirty boxes, she asked him what she'd have to know for his job. He gave her his notebook. It has twelve chapters, and there's milk on most of them.

> **Rahul:** "How far have you got?"
>
> **Asha:** "Half. I've got to chapter 6."

So there are eighteen sticks, for six chapters. On the front of each stick, there's a question. On the back, in very small letters, there's his answer.

> **Asha:** "All right. But you're standing in front of my cart. Whoever stands here buys something."

He buys a kulfi. It's 39 degrees, and the air feels like a wet towel. Behind the tracks, the sky is dark grey.

On his phone, there's a new green tile. He built it last night, and he's proud of it. *40 of 40.* It means: everybody is here. He puts the phone away again, and pulls out the first stick.

## What a good answer sounds like

Rahul doesn't want to hear names of products. He listens for four things:

| Step | What it sounds like |
|---|---|
| *What is one event?* | "One reading: one cart, one minute, one temperature." |
| *Which time counts?* | "When it was measured, not when it came in." |
| *What if it comes late, twice, or never?* | "Then this hour has too few, or too many." |
| *How do I check it?* | "Each hour must have 60 readings for each cart." |

You can use the same four steps for your answers:

```mermaid
flowchart TB
  A["What is one event?"] --> B["Which time<br/>counts?"]
  B --> C["Late, twice<br/>or never?"]
  C --> D["How do I<br/>check it?"]
```

They work for nearly every strange number that comes out of a stream. The third step is the one that most people forget.

> **Practise it like this:** read a question, and close your eyes. Answer aloud. Then look. The good answers on this page are right. But at one question, you'll first see Rahul's own answer, from the back of his stick. Stop there, and think before you read on.

## Group 1: Batch or stream

These questions belong to chapter 1, [The report that was never late](#st-first-stream).

### Q1. Here are four wishes. Which of them needs a stream?

> **The idea:** Don't ask how fast it can be. Ask who does something with it, and until when.

> **Scenario:** One: tell the seller when a box gets too warm. Two: how much did we sell last month? Three: a list for the ice van, each day at four. Four: a screen in the office with today's sales. People look at it twice a day.

**A good answer:** "The first one is the one for a stream. Somebody has to act soon, or the kulfis are soft. A small batch every five minutes could work, too. But the rule needs each single reading, and I also want to notice quickly when a cart sends nothing. The second one is a batch. The month is over, and the number must be complete. The third one has a fixed time. A small batch at four can do it, if the readings are there by then. So the question isn't *how fast*, but *how late can a reading be*. For the fourth one, I'd ask the people. If they look twice a day, a new number every 15 minutes is more than enough. So it's one stream out of four."

**Weak answer:** "All four, because fresh data is always better." (Fresh data costs work, every day and at night. Somebody must need it.)

**Interviewer follow-up:** *We already run a stream for the first wish. The ice list comes out of the same stream. Is that a mistake?*

**Answer:** "No. If the stream is there and somebody looks after it, one more query is little work. But I wouldn't build a stream only for one list a day."

### Q2. A report reads all of today's data each time. Once an hour, that's fine. Now somebody wants it every minute. What happens?

> **The idea:** If you always begin at the start, you read the same rows again and again.

**A good answer:** "It reads far too much. Take forty carts with one reading a minute, for ten hours. That's 24,000 readings on one day. If the report runs once an hour and always begins in the morning, it reads 132,000 rows. Every minute, it's more than seven million. On average, each reading is read 300 times. And it gets slower during the day, exactly when people need it. I'd turn it round. The program keeps a result, for example a count for each cart, and it only reads what's new. That's the main idea of a stream."

| How often | Rows read on one day |
|---|---|
| Each reading once | 24,000 |
| Every hour, from the start | 132,000 |
| Every minute, from the start | 7,212,000 |

**Weak answer:** "We need a bigger database." (Perhaps for a few weeks. The work still grows with each hour of the day.)

**Interviewer follow-up:** *And what's the price for reading only the new rows?*

**Answer:** "The program must remember something: how far it has read, and the result so far. If it stops, it needs both of them back. A report that starts from zero has no such problem."

### Q3. On its first day, your alarm rings 68 times. Only one of them was a real problem. What do you do?

> **The idea:** An alarm with many false calls soon has no listeners.

**A good answer:** "First I ask what a false one looks like. Here, the box is warm for one to four minutes, and then it's cold again. Somebody has opened the lid. So I don't look for one warm reading, but for several in a row. How many? I don't guess. I take a day on which I know what really happened, and I play it again with each rule. With one reading, there are 68 messages. With three, there are 16. With five, there's one, and it's the right one. It comes at 14:24, and not at 14:20. So I pay four minutes for a phone that people still pick up. And I'd ask if four minutes are all right."

**Weak answer:** "I'd raise the limit until it's quiet." (Then the alarm for the real problem comes later, too. Or it doesn't come at all.)

**Interviewer follow-up:** *Then why not ten in a row? That's even safer.*

**Answer:** "On that Sunday, ten also gives one message. But it comes at 14:29. I'd wait five more minutes and get nothing for it. And one day isn't much. I'd test the rule on a few more days, also on a hot one."

## Group 2: The log

Two students want pistachio, before their train comes. Asha takes the money, opens the lid, closes it, and says over her shoulder: "The bookmark. Next one is the bookmark, isn't it?"

Rahul looks at the stick. She's right.

These questions belong to chapter 2, [Ninety minutes that nobody can read](#st-log).

### Q4. Two teams read the same stream. One of their programs is down for two hours. What does the other team notice?

> **The idea:** In a log, reading takes nothing away. Each team has its own bookmark.

**A good answer:** "Nothing, if each team has a consumer group of its own. A consumer group is a team of readers with its own bookmarks, one for each partition. The bookmark is called the *offset*. The log keeps the events, and it doesn't care who has read them. When the program is up again, it goes on at its bookmark. With forty carts, two hours are 4,800 readings. It reads them quickly, and then it's up to date. But its results are late until then. So an alarm that I've missed can be old, and I check its age before I send it."

**Weak answer:** "The team that was down has lost two hours of data." (That's what happens when a message is gone after the first reader took it, as in a queue.)

**Interviewer follow-up:** *How long may it be down?*

**Answer:** "Shorter than the log keeps the events. In Event Hubs Standard, that's seven days at most, and only if somebody has set it. I'd look at the setting. Then I'd take a good part of it for weekends."

### Q5. You have three partitions, and you want four. What can go wrong with the order?

> **The idea:** The key chooses the partition. With another number, the same key can land in another place.

**A good answer:** "Order is only kept inside one partition. That's why all the readings of one cart have the same key. The key is turned into a number, and that gives the partition. If the number of partitions changes, many keys move. In a simple example, I divide the cart number by the number of partitions, and I take what's left over. Then 29 of 40 carts get a new partition. So the old readings of a cart are in partition 1, for example, and the new ones in partition 3. A reader that's behind can see the new ones first. I'd do it at night, when nothing comes in and all readers have caught up. And I'd check first if it's possible at all."

**Weak answer:** "Nothing. More partitions are only faster." (For the order of a key, it isn't harmless.)

**Interviewer follow-up:** *And if you notice later that four were too many?*

**Answer:** "Neither Kafka nor Event Hubs can make it fewer. In Event Hubs Standard, I can't even make it more later. Then I need a new one and move over. So I think about the number before I create it."

### Q6. Your alarm works the whole day. Then it's restarted and has to catch up. Now it rings at the wrong minute, and three times. The code and the events are the same. Why?

> **The idea:** Live, the events come in the right order by luck. When a program catches up, the luck is over.

> **Scenario:** The rule is *five warm readings in a row*. The log has three partitions. Live, there was one message at 14:24. After the restart, the program reads the whole day once more from the log. Now there are three messages: at 14:32, 14:33 and 14:34.

**A good answer:** "I think the readings of one cart are in several partitions, because nobody set a key. Live, that doesn't show. Each reading is handled at once, so the order happens to be right. After a restart, the program reads a long piece of the first partition, then a long piece of the second. In each one, there's only every third reading of this cart. So it takes three times as long until five of them are there. Then comes the next partition, and there it's morning again. The count goes back to zero. That gives three late messages. I'd use the cart as the key. Then all the readings of one cart are in one partition, in the order in which they came in. That's the same live and later."

| The program reads | Warm readings of cart 17 | Fifth one |
|---|---|---|
| Live, as they come | 14:20, 14:21, 14:22, 14:23, 14:24 | 14:24 |
| Later, only partition 0 | 14:20, 14:23, 14:26, 14:29, 14:32 | 14:32 |

**Weak answer:** "I'd never restart it during the day." (It will restart by itself one day. Then nobody is prepared.)

**Interviewer follow-up:** *Would one single partition solve it, too?*

**Answer:** "Yes, for the order. But then only one reader of each group can work at a time. For forty carts, that's fine. For many events, it's a limit. With a key, I get both."

## Group 3: Two clocks

> **Asha:** "You haven't finished your kulfi."
>
> **Rahul:** "I'm listening to you. It can wait."
>
> **Asha:** "No, it can't."

The kulfi is running down his hand and over stick number seven. He can still read it.

These questions belong to chapter 3, [The phone that didn't ring](#st-time).

### Q7. In your data, there are events from 1 January 2000. What do you think, and what do you do with them?

> **The idea:** This date means: *I don't know what time it is.*

**A good answer:** "Nothing happened on that day. Many small devices begin to count there when nobody has set their clock. On many computers, it's 1 January 1970. You also see that date when the time was empty, and a program made a zero out of it. I don't delete the events. The temperature in them can be right. But I don't use this time, either. I take the time when the event came in, and I write beside it that it's only the arrival time. Then I count them for each device. Usually, it's a few devices, and somebody has changed a battery."

**Weak answer:** "I filter them out. They're garbage." (The clock is wrong. The measurement isn't.)

**Interviewer follow-up:** *The device also sends the time of sending. It measured at 00:05 and sent at 00:07, both in the year 2000. The event came in on 17 May at 19:46. When was it measured?*

**Answer:** "At 19:44. The clock is wrong, but the difference is right: two minutes. I take these two minutes off the arrival time. That works if both times come from the same clock, and nobody has set it in between. So I check that the difference isn't negative, and that it isn't longer than a day."

### Q8. One device out of forty has a strange report. A part of its day always lands in the next day. All the others are fine. Where do you look?

> **The idea:** If one device is wrong by a fixed number of hours, look at the last letters of its time.

> **Scenario:** The device sends `2026-05-20T14:20:00Z`. The others send `2026-05-20T14:20:00+05:30`. The report is made for India.

**A good answer:** "At the zone. The `Z` means world time, UTC. The clock on this device shows Indian time, but it says that it's world time. So the report adds five and a half hours that are already in it. Then 14:20 becomes 19:50. And everything from half past six in the evening moves over midnight. With one reading a minute until 20:59, that's 150 of 600 readings, a quarter of the day. I'd correct it at the device. For the old data, I'd correct it once, in one place, and I'd keep the original time beside it."

**Weak answer:** "I'd take off five and a half hours in the report." (Then somebody corrects the device, too, and it's wrong in the other direction.)

**Interviewer follow-up:** *How could you have noticed it earlier?*

**Answer:** "I compare each event's time with its arrival time. A normal event is a few seconds old. This one came from the future, by five and a half hours. A check for events that are newer than now finds it on the first day."

### Q9. You play a whole Sunday through your new rule. It takes two minutes. Live, there was one alarm. Now there are eleven. What's wrong with the rule?

> **The idea:** A rule that uses the clock of the computer only works at normal speed.

> **Scenario:** The rule is *five warm readings of one cart within five minutes*. The program asks the computer for the time whenever a reading comes in.

**A good answer:** "It takes the wrong clock. The program uses the time when *it* sees the reading. That's called processing time. In this test, ten hours go through in two minutes. So for the program, the whole day happens *within five minutes*. A warm reading at noon and one at six in the evening suddenly belong together. Eleven carts have five warm readings somewhere on this day. I'd use the event time, the time in the reading itself. Then the result is the same, live and in the test: one alarm, cart 17. Only then can I test a rule with an old day."

**Weak answer:** "I'd play it more slowly, at normal speed." (Then a test needs ten hours. And after the next break, the live program has the same problem.)

**Interviewer follow-up:** *Is there a rule where the clock of the computer is the right one?*

**Answer:** "Yes: *nothing has come from this cart for ten minutes*. There, I'm asking about now. So I compare the clock of the computer with the time when the last event came in. If no event comes, no event can tell me the time."

## Group 4: Windows

A woman with a small dog buys a kulfi. The dog gets the empty stick. Rahul quickly counts the sticks with his questions. There are still nine.

These questions belong to chapter 4, [The hour that hid ten minutes](#st-windows).

### Q10. A cart gets a new box if it's warm for eight minutes or more in one hour. This cart was warm for ten minutes in one go. It gets nothing. Why?

> **The idea:** A window with a fixed border cuts through whatever happens on it.

> **Scenario:** The cart stands in front of a factory. The shift ends at two. The box was too warm from 13:55 to 14:04.

**A good answer:** "The border is at two o'clock, and it goes through the middle. There are five minutes in the hour before two, and five in the hour after it. Neither has eight. With fixed hours, one after the other, that can always happen. They're called tumbling windows. And here it isn't bad luck. Shifts and schools end at full hours, so it happens to the same cart every day. The question is really: *was it warm for eight minutes within any ten?* In Stream Analytics, that's a sliding window. In Flink and Spark, this name means something else, so I'd say which tool I mean. It would have found the cart at 14:02. Or I take a session window. It holds the warm minutes together until there's a pause."

**Weak answer:** "Then I'd set the limit to five minutes." (Then many carts with short, normal openings get a box, too.)

**Interviewer follow-up:** *Why don't you just move the border to half past?*

**Answer:** "Then I cut through somebody else. On the same day, another cart was warm from 16:26 to 16:34. A fixed border always cuts somewhere."

### Q11. A colleague shows you a table and says: "This cart had sixty warm minutes on Friday." The table comes from a hopping window, one hour long, every ten minutes. What was it really?

> **The idea:** When windows overlap, each event is in several of them.

**A good answer:** "Probably ten. A window of 60 minutes that begins every 10 minutes holds each reading six times. If I add up the column, I count each warm minute six times. Ten times six is sixty. Windows that overlap are good for looking at them one by one: *what was the worst hour?* I can take the largest value. But I can't add them up. For a sum, I take windows that lie side by side, so that each reading is in exactly one."

**Weak answer:** "Then I'd divide by six." (It works here. If the size or the hop changes, it's wrong, and nobody knows why there's a six.)

**Interviewer follow-up:** *How do you make sure that nobody adds it up again next month?*

**Answer:** "I'd call the column `warm_minutes_last_60`, and not just `warm_minutes`. And I'd give people a second table with hours that don't overlap. Most people only want a column that they can add up."

### Q12. Your own program and the service in the cloud both count for each hour. The totals of the day are the same. But nearly every hour is different. What do you check?

> **The idea:** Both may be right. They put the borders in different places.

**A good answer:** "The borders. First the zone. Many services begin their hours in world time. In India, a full hour in world time is always half past here. So one table counts from two to three, and the other one from half past one to half past two. Second, the name of the hour. In Azure Stream Analytics, the time beside a result is the *end* of the window. A line with 14:00 is about the time from one to two. If I read it as the beginning, every line is wrong by one hour. Third, a reading at exactly two o'clock. Some tools put it into the old hour, others into the new one. I'd take one cart and one hour, and count by hand."

**Weak answer:** "The cloud must be right." (Both can be right, for different hours.)

**Interviewer follow-up:** *How would you get full Indian hours out of it?*

**Answer:** "I let it count half hours. They have a border at every full hour, in India as well. Then I add two of them together. That's fine for counts. For averages, I'd keep the sum and the number, and divide at the end."

## Group 5: Late, or missing

There's a rumble. Everybody in the line picks up their bags. But it isn't the train. It comes from the sky.

These questions belong to chapter 5, [The list that couldn't wait](#st-late).

### Q13. At four o'clock, your job says that a cart had 3 warm minutes in the last hour. At five past four, it says 15. In the evening, the table shows 18. What has happened?

> **The idea:** A correction isn't one more number. It takes the place of the old one.

> **Scenario:** The cart was without a signal. A part of its readings came in after four o'clock.

**A good answer:** "The job gave out a result, and later a better one. That's good. But the table kept both lines, and the sum has added them: 3 and 15 are 18. The right number is 15. The table must know that both lines are about the same thing. So it gets a key: the cart, and the beginning of the hour. If a line with this key is already there, it's written over. I also want to see how many readings were in it: first 45, then 60. Then everybody sees which one was complete."

**Weak answer:** "I'd switch off the corrections." (Then 3 stays there for ever, and it's wrong.)

**Interviewer follow-up:** *When doesn't a correction help any more?*

**Answer:** "When somebody has already acted on it. At four, the ice van left. A screen can be corrected. A van on the other side of the city can't. For the van, I'd say on the list which carts aren't complete yet."

### Q14. Your job waits two minutes for late events. These four events come in, one after the other. When is the hour from three to four closed? And what about the last event?

> **The idea:** The newest time so far, minus the waiting time. That line never goes back.

> **Scenario:** The times in the events are 15:59, 16:01, 16:02, and then 15:45.

**A good answer:** "I follow the newest time and take off two minutes. After 15:59, the line is at 15:57. After 16:01, it's at 15:59. After 16:02, it's at 16:00. Now the hour is closed, and the result goes out. This line is called the *watermark*. Then comes 15:45. The newest time is still 16:02, so the line stays at 16:00. The event is too late for its hour. What happens to it depends on what I've set: it's dropped, it gets a newer time, it corrects the result, or it's put aside. But I'd count it in any case."

| Time in the event | Newest time so far | Watermark |
|---|---|---|
| 15:59 | 15:59 | 15:57 |
| 16:01 | 16:01 | 15:59 |
| 16:02 | 16:02 | **16:00, the hour is closed** |
| 15:45 | 16:02 | 16:00, it doesn't move back |

**Weak answer:** "It closes at two minutes past four on the clock." (The clock on the wall doesn't close it. An event with a newer time does.)

**Interviewer follow-up:** *And if no event comes after 16:01?*

**Answer:** "Then the watermark stays at 15:59, and the hour stays open. A simple program waits for ever. So a job needs a rule for a quiet source. Stream Analytics, for example, then moves on with the clock. In Flink, I can set an idle time. But that only helps if one source is quiet and others still send. If all of them are quiet, the hour stays open there, too. Then I'd use a small test event that comes regularly, a heartbeat."

### Q15. You have forty devices. How do you know that nobody is missing?

> **The idea:** Before you answer, ask what exactly is counted.

> **Scenario:** Each device sends once a minute. You want one tile on your phone that shows at once if somebody is missing.

Rahul likes this stick. It's the newest one. He built the tile only last night, so that he can leave the office for an hour. He takes out his phone and shows it to her. It's green.

*40 of 40.*

On the back of the stick, it says: *I count how many carts have sent something in the last ten minutes. If it's forty, everybody is here.*

Stop here for a moment. Is he right?

Asha looks at the tile. Then she looks at the side of her own cart, where the fly is still sitting in the wet paint.

> **Asha:** "Which forty?"
>
> **Rahul:** "All of them. Forty."
>
> **Asha:** "I'm new. I'm 42. Since eleven o'clock, my box has been sending, too. So today, there should be 41 of us, and not forty."

Rahul looks at the tile. Forty of forty. It has never looked so green.

**A good answer:** "I need the names, and not only the number. I take the list of all carts that should be out today. I compare it with the carts that have sent something in the last ten minutes. What's in the first list and not in the second one is missing. And I show exactly that: not *how many are here*, but *who isn't*. If I only count, a new cart can hide a missing one. The number is still right, and somebody is gone."

```python
carts = set(range(1, 41)) | {42}   # 41 is the spare cart, at home
heard = carts - {27}               # who has sent something

print(len(heard), "of 40")
print("missing:", carts - heard)
```

It prints two lines:

```text
40 of 40
missing: {27}
```

The first line is Rahul's tile. The second line is the answer to Asha's question.

In the ice list, it's been like this since June: beside it, there's a second list with the missing carts. But for his new tile, Rahul was in a hurry. He only counted.

**Weak answer:** "I count them. If it's forty, everybody is here." (That was Rahul's stick. It only looked right as long as nobody new came.)

**Interviewer follow-up:** *And where does the list of all carts come from?*

**Answer:** "From the table that says who sells today, and not from my program. If I type the forty into the program, it's wrong as soon as somebody new starts. And a cart that has gone home must be taken off the list. Otherwise, it's missing every evening."

> **Rahul:** *(on the phone)* "Kiran? The page with all the carts. Look at the small line below the numbers. Who hasn't been heard?"

It takes eight seconds. He counts them.

> **Kiran:** "Twenty-seven. Shyam. *Last heard: yesterday, 20:58.* But he's been outside since eleven!"

## Group 6: What the program remembers

Kiran is calling Shyam. Rahul can't do anything now. He holds the phone in one hand and the last three sticks in the other one.

> **Asha:** "Go on. It's worse if you only wait."

These questions belong to chapter 6, [The hour with eighty-two minutes](#st-memory).

### Q16. One cart sends one reading a minute. Your report shows 82 readings for one hour. How is that possible, and how do you repair it?

> **The idea:** The sender didn't hear the answer, so it sent everything once more.

**A good answer:** "An hour has 60 minutes, so 22 are too many. First I look if the same readings are there twice. If not, they may be late readings from another hour that got a newer time. Here, 22 of them are copies. The usual reason is a lost answer. The cart was without a signal. Then it sent its stored readings. The log wrote them down and said *I have them*. But that answer never arrived. The sender can't know if the readings or only the answer got lost. So it sends them again. That's right! Otherwise, readings would be missing. So I repair it at the reader. Each reading needs a name that stays the same when it's sent again. Here, it's the cart together with the time of measuring. If I've seen the name before, I don't count it."

**Weak answer:** "The sender must stop sending twice." (Then a reading would sometimes be lost, because the sender can't know if it arrived. Most systems choose *better twice than never*.)

**Interviewer follow-up:** *Why not the cart together with the temperature?*

**Answer:** "Because two real readings can have the same temperature. We tried it on the Sunday file. Of 24,000 readings, 883 were left. A name must be the same for a copy, and different for everything else."

### Q17. Your program remembers the names of the last ten minutes. A cart was without a signal. Now it sends 55 old readings at once. A minute later, it sends the same 55 again. How many are counted twice?

> **The idea:** Ask from when the ten minutes are counted. From the reading, or from now?

> **Scenario:** The readings are from 15:38 to 16:32. The first copy comes in at 16:33. The program throws away each name as soon as its reading is ten minutes old.

**A good answer:** "Nearly all of them. The oldest reading was measured at 15:38. When it comes in, it's already 55 minutes old. So its name goes onto the list, and it's forgotten again at once. A minute later, the copy comes in, and nobody remembers it. Only the newest eight are still on the list. So 47 are counted twice. The limit is much too short. It must be longer than the longest time that a reading can wait in the sender. Here, a sender can keep a whole day. So I'd take two days. That's 48,000 names, and that isn't much."

**Weak answer:** "None. A minute is shorter than ten minutes." (That would be right if the ten minutes began when the reading came in.)

**Interviewer follow-up:** *Why not remember them for ever? Then you're safe.*

**Answer:** "Because the list never stops growing. One day, the memory is full, and the program stops. Each memory in a stream needs a limit. And I'd say what the limit is based on."

## The last question

### Q18. Everything on your screen is green. Somebody calls and says: something is wrong. Whom do you believe?

> **The idea:** A screen shows what it was built to see. A person can see the rest.

Rahul reads it aloud. Then the phone in his hand rings. He puts it on the edge of the cart, so that both can hear it.

> **Kiran:** "The sensor is in his bag. He washed it last night, and he took the battery out, so that it could dry. This morning, he forgot to put it back. It's very clean."
>
> **Rahul:** "And the box?"
>
> **Kiran:** "He's put his hand in. The ice is water. Twenty-two of them are soft, he's throwing them away. The others are still hard. Sonu is on his way, he's four streets from there."

She stops for a moment.

> **Kiran:** "He says that it's felt wrong since noon. But he thought: if it were bad, we'd have called him."

Nobody says anything. In the line, somebody asks if there's still mango.

**A good answer:** "The person, first of all. It costs me one minute to look, and it can cost a lot not to look. I ask what they see, where, and since when. Then I ask what my screen would show if they were right. Perhaps it can't see this at all. A box without a sensor doesn't turn red. It just isn't there. I don't say *but it's green here*. And if the screen was right after all, I say thank you. I want them to call the next time, too."

**Weak answer:** "The screen. It's measured, and people only feel something." (Shyam had felt it since noon, and he was right.)

**Interviewer follow-up:** *And what do you change afterwards?*

**Answer:** "Two things. The screen gets a rule for silence, so that a missing device shows itself. And the people learn that a quiet phone doesn't mean *all is well*. They may call us, and they needn't be sure."

## When a number says "all here"

Asha didn't know more than Rahul. She asked a smaller question. *Which forty?* You can use it for many numbers that look fine:

| The number says | Ask |
|---|---|
| 40 of 40 devices are here | Which forty? |
| 1,000 rows came in, and 1,000 went out | The same 1,000? |
| The average is minus 15 | How many readings are in it? |
| No errors today | Did anything run today? |

She also did something else that's worth learning. She didn't say: "Your answer is wrong." She said what she knew: *I'm new. I'm 42.* Then the other person can do the last step alone. In an interview, that's the friendliest way to disagree. How to do it with an example is explained [on the Power BI page](#pbi-interview-tier1/h-when-the-other-side-is-wrong).

> **Limit:** you don't have to doubt each number. Ask when somebody is about to stop looking because of it. A green tile is made for exactly that.

## Rapid-fire round

You know most of these from the chapters. Cover the right column with your hand, and answer each one in one short sentence. But be ready for a "why?" at any time.

| Question | Answer in one line |
|---|---|
| Batch or stream? | A batch has an end. A stream has none |
| Queue or log? | In a queue, a message is gone after the work. A log keeps it for a fixed time |
| What's an offset? | The number of the place in one partition, like a bookmark |
| Where is the order kept? | Only inside one partition |
| What does a consumer group have of its own? | Its bookmarks |
| Event time or processing time? | When it happened, or when my program sees it |
| What does the `Z` at the end of a time mean? | World time, UTC |
| Tumbling or hopping? | Side by side, or overlapping |
| When does a session window end? | After a pause, or when it reaches its longest time |
| Which windows may I add up? | Only those that don't overlap |
| What's a watermark? | "I don't expect anything older than this" |
| Late or too late? | Late: its window is still open. Too late: it's closed |
| What's state? | What the program remembers between two events |
| What does every state need? | A limit |
| At least once means? | Nothing is lost, but something can come twice |
| How do I find copies? | With a name that stays the same when it's sent again |

## Key takeaways

It begins with one drop, exactly on the *2*. Then there's a second one. And then somebody up there turns over the whole bucket.

The line in front of the cart is gone in three seconds. Everybody stands under the roof. Asha opens her large umbrella. Rahul comes under it, with wet glasses and his bundle of sticks. The whole station smells of dust and water. It's the first rain of the summer.

> **Rahul:** "Eighteen questions. And you asked the best one."

He takes stick number fifteen and turns it over. He crosses out his answer. There isn't much space left, so he only writes two words below it: *Which forty?*

Then he takes out his phone. He needs six minutes, and his thumbs are wet. The green tile disappears. In its place there's a line that says *Missing:* and behind it, *27*. They both look at it. A little later, Shyam has pushed the battery back in, and the number goes away. Behind the word, there's nothing.

> **Asha:** "It's empty."
>
> **Rahul:** "Yes. That's how it should look."

Between the rails, there's a small river now. A kulfi stick swims by.

> **Rahul:** "You've read half of the notebook. There are eighteen more questions. Tomorrow?"
>
> **Asha:** "Tomorrow it's going to rain."
>
> **Rahul:** "Then somewhere dry. I know a bridge."
>
> **Asha:** "Babu's bridge? But there's no signal there. You couldn't look anything up."

Rahul wipes his glasses with a wet shirt. It doesn't help at all.

> **Rahul:** "Neither could you."

- Ask who acts on a result, and until when. Then choose batch or stream.
- Give everything that belongs together the same key.
- Use the time in the event. Then a test gives the same result as the real day.
- A fixed border cuts through somebody. Overlapping windows can't be added up.
- A correction takes the place of the old line.
- Everything that a program remembers needs a limit.
- Don't count who's here. Show who's missing.

## Next steps

- Choose three questions, and answer them aloud tomorrow, without this page. Then take the next three.
- Do it with your hands: [five in a row](#labs/lab-st-first-rule), [the swing in the park](#labs/lab-st-windows) and [the library that counted twice](#labs/lab-st-memory).
- Read the interview corners of the second half: [joins](#st-joins/h-interview-corner), [the first job in Azure](#st-stream-analytics/h-interview-corner), [changes of a database](#st-cdc/h-interview-corner), [engines](#st-engines/h-interview-corner), [restarts](#st-restart/h-interview-corner) and [too much at once](#st-busy/h-interview-corner).
- Which chapter felt weak? Read its production checklist once more. Many interview questions come from there.
- Many of these jobs also ask for SQL: [queries, joins, groups and windows](#sql-interview-tier1).

## Sources

- Microsoft Learn: [Features and terms in Azure Event Hubs](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-features)
- Microsoft Learn: [Compare Event Hubs tiers](https://learn.microsoft.com/en-us/azure/event-hubs/compare-tiers)
- Microsoft Learn: [Add partitions to an event hub](https://learn.microsoft.com/en-us/azure/event-hubs/dynamically-add-partitions)
- Microsoft Learn: [Time handling in Stream Analytics](https://learn.microsoft.com/en-us/azure/stream-analytics/stream-analytics-time-handling)
- Microsoft Learn: [Introduction to the window functions of Stream Analytics](https://learn.microsoft.com/en-us/azure/stream-analytics/stream-analytics-window-functions)
- Microsoft Learn: [System.Timestamp, the end of the window](https://learn.microsoft.com/en-us/stream-analytics-query/system-timestamp-stream-analytics)
- Apache Kafka: [Introduction, topics and partitions](https://kafka.apache.org/intro)
- Apache Flink: [Event time and watermarks](https://nightlies.apache.org/flink/flink-docs-stable/docs/concepts/time/)
- Apache Flink: [Watermark strategies and idle sources](https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/datastream/event-time/generating_watermarks/)
- RFC 3339: [Date and time on the internet](https://www.rfc-editor.org/rfc/rfc3339)
