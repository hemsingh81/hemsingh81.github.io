---
title: Interview bank · Tier 2, time, pages, refresh, sharing and speed
track: Power BI and Semantic Models from Zero
date: 2026-12-29
summary: Eighteen more Power BI questions. A year that ends in April, a page that nobody reads, an alarm that sleeps, a rule that hides too much, and a page that shows too much. Many good answers ask something first: who reads it, how old it may be, who may see it. Each one has a good answer, a weak answer and a follow-up.
---

Sonu has written a letter with only one sentence: "I know everything about Power BI." It's nearly true. He gets 17 questions, and he has an answer to each of them. Then Rohan asks him to show something that he has built.

After this page, you know 18 questions about reports that real people use every day. You also know when it's better to ask something back before you answer.

## Learning objectives

After reading this page, you'll be able to:

- Answer 18 questions about time, pages, refresh, sharing and speed, in about one minute each.
- Ask one short question back that changes your answer.
- Explain why a page can be right and still not help anybody.
- Choose an example of your own work that you can show safely.

## In short

This is part 2 of the Power BI interview bank: **Q19 to Q36**. It covers chapters 7 to 11. The questions about the model, measures and filters are in [part 1](#pbi-interview-tier1).

In part 1, most questions were about a wrong number. Here, the number is often right. But it's old, or it's compared with the wrong days, or the wrong person sees it. Often, you can't find such a mistake in a formula. You find it when you ask who reads the page.

The examples come from the cash book of three tailor shops, in 2025 and 2026. It helps if you've read chapters 7 to 11.

Power BI doesn't run on this website. So we calculated the numbers of the cash book with a program of our own, from the same rows. The times in seconds are from the story. We checked the rules in Microsoft's documentation.

## Tuesday, ten o'clock: eleven stickers

Rohan isn't wearing a tie today. Yesterday, one of his own answers was wrong. So today, he has written only the questions on his slips.

Nisha isn't at the window. This morning, she's in the next town, with the four shops that want pages like this. But she has left a sheet of paper for Kavya.

> **Kavya:** "I've got a strange job. I must make a line for each question that he asks us."
>
> **Rohan:** "That *he* asks? I'm asking the questions."
>
> **Kavya:** "That's what I said, too."

At ten o'clock exactly, Sonu comes in. He works at the counter of a gym, two streets from here. He puts his laptop on the table, and it has eleven stickers. He's friendly, he's quick, and he's a little too loud for the small room. Kavya looks at him a little longer than usual.

> **Sonu:** "You can begin with the hard ones!"

Kavya takes her pencil. Her paper is empty.

## Five questions before the answer

Rohan saw something yesterday. Radha looked and asked, before she answered. For the pages in these questions, five short questions help again and again:

| Ask yourself | An example |
|---|---|
| *What is it compared with?* | "Are there equally many days on both sides?" |
| *Who reads it, and what happens then?* | "Whom does she phone after that?" |
| *How old may it be?* | "Is the number from last night enough?" |
| *Who may see it?* | "Does each shop see the others?" |
| *Who waits, and for what?* | "Is it slow for everybody?" |

You don't need all five. One is enough, if it's the right one:

```mermaid
flowchart TD
  A["A request arrives"] --> B["Ask one short question"]
  B --> C["Give your answer"]
  C --> D["Say how you would check it"]
```

## Group 1: Compare two times

These questions belong to chapter 7, [December is twelve days old](#pbi-time).

### Q19. A line shows the income since January. After 12 December, it runs flat until the end of the year. Has the business stopped?

> **The idea:** Without new sales, a running total stays where it is, until the year ends.

**A good answer:** "No. The sales in this file end on 12 December, but the calendar goes until the 31st. For 20 December, `TOTALYTD` adds up all the days from 1 January to 20 December. Nothing new has come, so it's the same 320,650 rupees again. That's why the line is flat. I only want to show days that have happened. So I add a column to the calendar: is this day before or on the last day in the cash book? Then I put this column into the filters of the visual."

**Weak answer:** "I cut the calendar off after today." (The time functions need full years. And tomorrow, you'd have to do it again.)

**Interviewer follow-up:** *Why do you take the last day in the cash book, and not simply today's date?*

**Answer:** "Because the data can be older than today. If the refresh failed, the line should end where the data ends. Then everybody can see it."

### Q20. Your measure for last year is empty in every row. But the sales of last year are in the table. Where do you look?

> **The idea:** The function doesn't look at the sales. It looks at the calendar.

**A good answer:** "First, I look at the first day of the calendar. `SAMEPERIODLASTYEAR` makes a list of days, and moves them back by one year. It can only take days that exist in the calendar. If the calendar begins on 1 January 2026, there's no last year for it. So I add the whole of 2025, without gaps. Then I look at the formula. The day must come from the calendar, and not from the sales. At the end, I check one month with a small sum of my own."

**Weak answer:** "The data is missing. I load it again." (The rows are there. You'd wait, and see the same empty column.)

**Interviewer follow-up:** *Why must the calendar also have the Sundays, when the shops are closed?*

**Answer:** "The functions want a list of days without gaps. With gaps, some of them stop with an error. A Sunday without sales doesn't hurt anybody."

### Q21. October is 26 percent lower than last October. November is 96 percent higher than last November. The formula is right. What do you say to the owner?

> **The idea:** A month isn't only a number of days. It's also a season.

**A good answer:** "I'd ask what was different in these two months. In 2025, Diwali was on 20 October. In 2026, it was on 8 November. People buy their clothes before the festival. So the good weeks have moved from one month into the next one. I put both months together: 75,700 rupees last year, and 89,900 this year. That's nearly 19 percent more, and it's a fair comparison."

**Weak answer:** "October was bad, so we need more advertising there." (Nothing was bad. You'd spend money because of a calendar.)

**Interviewer follow-up:** *How would the report know that by itself?*

**Answer:** "It doesn't. No function knows Diwali. I can add a column with the festivals to the calendar, and compare the weeks before each festival. But somebody has to type these dates, every year."

### Q22. Your page says 320,650 rupees for this year. The bookkeeper says 255,500. Both have checked it twice. Who's right?

> **The idea:** Before you search for a mistake, ask whose year it is.

**A good answer:** "Perhaps both. The difference is 65,150. I'd look if that's a whole number of months. Here it is: it's exactly January, February and March. The bookkeeper's year begins on 1 April, and mine begins on 1 January. So I need two measures with clear names, for example *Income since January* and *Income since April*. In `TOTALYTD`, I write the last day of the bookkeeper's year, 31 March."

**Weak answer:** "The report is right, because it comes from the system." (The bookkeeper's number comes from the same rows.)

**Interviewer follow-up:** *What do you change, so that this phone call never comes again?*

**Answer:** "The title. *Income this year* is unclear. *Income since 1 April 2026* isn't."

> **Kavya's paper:** still empty.

## Group 2: A page for somebody

These questions belong to chapter 8, [Before the tea is ready](#pbi-page).

> **Rohan:** "Now it's about people."
>
> **Sonu:** "Easy. People like bar charts."

### Q23. The owner phones you every morning and asks for a number. It's on the page that you built. What do you do?

> **The idea:** If somebody asks for a number that's on the page, the page has a problem. The person doesn't.

**A good answer:** "I don't say that it's there. I ask what she does after she has heard the number. Perhaps she wants to know which shop to phone. Then I look at the page with her eyes. What stands in front of this answer, and doesn't help? That moves to a second page. The answer itself goes to the top left, large. Then I show the page to somebody who doesn't know it, for five seconds. If this person can say the answer, the page is ready."

**Weak answer:** "I explain to her where to look." (It works today. Next week, you explain it again.)

**Interviewer follow-up:** *And if she wants to keep all the other charts?*

**Answer:** "Then they live on page two. Nothing is lost. But the first page has one job."

### Q24. One shop has 298 percent more than last year. The owner wants that in the title. Do you agree?

> **The idea:** Look at the small number first. A percent of nearly nothing is always large.

**A good answer:** "I'd show her the two numbers first. In these two weeks, the shop had 2,050 rupees last year, and 8,150 this year. Last year, that was only two sales. So the percent is right, but it says very little. I'd write the difference in rupees: 6,100 more. That's a good number, too, and nobody laughs at it later."

**Weak answer:** "Yes, it's correct, and it looks great." (Next year, the same shop will perhaps have minus fifty percent. Then you must explain that, too.)

**Interviewer follow-up:** *Another shop has minus 55 percent. Is that a disaster?*

**Answer:** "Perhaps not. Last year, it had one single sale in these days, for 3,900 rupees. So it's a reason to phone the shop. It isn't a proof."

### Q25. The large number on the page is green: December is 4,500 rupees better than last year. Is everything fine?

> **The idea:** A total can be happy while one of its parts is in trouble.

**A good answer:** "I can't say that yet. I want to see the parts beside the total. Old Market has 6,100 more, and Station has 550 more. But Lake Road has 2,150 less. The large plus hides the minus. So I show the three differences under the total. The title names the shop to phone first. The number isn't a proof, so somebody has to phone there. The page can't know that there's a deep hole in front of the door."

**Weak answer:** "Yes. It's green, and green is good." (The colour only knows the sum.)

**Interviewer follow-up:** *And on a day when all three shops are better?*

**Answer:** "Then the title says that all is well. If it said nothing, people would think that the page is broken."

## Group 3: Data that gets older

It's half past ten. Sonu has finished his water, and he hasn't noticed it. These questions belong to chapter 9, [The page that looked perfect](#pbi-refresh).

Here's a small tip for your own interview. We always say *the website*. Its real name is the *Power BI service*. Use this name there.

### Q26. The owner presses the round arrow in the browser three times. The numbers stay old. She says that Power BI is broken. What do you tell her?

> **The idea:** Three different things are called *refresh*.

**A good answer:** "May I ask one thing first? How old may the number be for her? I assume that last night is early enough. Then I'd say that the arrow does something else. The page shows a copy of the data. The arrow only draws the page again, from the same copy. New numbers come when the semantic model is refreshed, by hand or by the timetable. So I look there: when was the last refresh, and was it successful? And I write the last day of the data on the page, in large letters. Then she doesn't need the arrow to find out."

**Weak answer:** "Press it again, sometimes it takes a while." (She can press it a hundred times. It's always the same copy.)

**Interviewer follow-up:** *The file has a new column since yesterday. The refresh on the website was green. Why can't you find the column?*

**Answer:** "A refresh on the website brings new rows, but no new structure. I refresh in Power BI Desktop, use the column there, and publish again."

### Q27. A colleague has built an alarm for old data. It's a calculated column that compares the last day with today. Then the refresh fails for a whole week. What does the alarm say?

> **The idea:** An alarm mustn't get old together with the thing that it watches.

**A good answer:** "It says that all is fine. A calculated column is worked out during the refresh. If the refresh fails, the column stays as it was on the last good day. So the alarm sleeps exactly when we need it. I write it as a measure. A measure is worked out when somebody opens the page. Then it compares the last day in the data with the day that should be there. That's yesterday. On Monday, it's Saturday, because the shops are closed on Sunday. I put the result into the title, and not into a small grey line."

**Weak answer:** "It turns red, because the days are different." (They're different today. But the column has never heard of today.)

**Interviewer follow-up:** *Your measure uses `TODAY`. In India, at four in the morning, it still says yesterday. Why?*

**Answer:** "On the website, `TODAY` follows the world time, UTC. India is five and a half hours ahead. So I take `UTCNOW`, and I add these hours."

### Q28. The page shows no sales for one shop yesterday. Was it a bad day?

> **The idea:** *Nothing sold* and *nothing typed* look the same, if you allow it.

**A good answer:** "I don't know, and the page doesn't know either. Perhaps the shop sold nothing. Perhaps somebody forgot to type. I'd phone the shop today. After that, I'd change the rule: each shop types a row every evening, also on a quiet day. Then it's a row with a zero. If there's no row, somebody is still missing. And the page can count that: *data from 2 of 3 shops*."

**Weak answer:** "No sales means zero, so I replace the empty cell by a zero." (Now a forgotten row looks like a bad day.)

**Interviewer follow-up:** *Can't you solve that with a formula?*

**Answer:** "A formula can count the shops that are there. It can't know why one is missing. For that, I need a rule for people."

### Q29. The refresh is green every night. But the last day is always too low, and only for one shop. What do you check?

> **The idea:** Green means: I've fetched everything that was there. It doesn't mean: everything was there.

**A good answer:** "I compare two times: when does the refresh run, and when does this shop type its numbers? Perhaps the refresh runs at eight in the evening, and the shop types at half past nine. Then one day is always incomplete. The next night repairs it, so nobody sees a pattern. I let the refresh run after the last person has typed, for example at two at night. And I add a second time, for example five o'clock."

**Weak answer:** "I refresh more often." (Eight times a day doesn't help, if the last one is still too early.)

**Interviewer follow-up:** *The first person reads at seven. Why don't you refresh at half past six? Then the data is as new as possible.*

**Answer:** "The start isn't exact. It can be up to an hour late. And if it fails, nobody has time to repair it."

> **Kavya's paper:** empty. She has sharpened the pencil twice.

## Group 4: Who may see what

These questions belong to chapter 10, [Not into my till](#pbi-sharing).

### Q30. After you've added row-level security, each shop reads that it has 100 percent of the income. How do you repair the formula?

> **The idea:** A formula can take away a filter. It can't take away a security rule.

**A good answer:** "I can't repair it in the formula. `REMOVEFILTERS` takes away the filters of the page. But the rows of the other shops don't exist for this reader. So *all shops* means one shop, and that's always 100 percent. There's a way: a small extra table with only the total for each day. It has no names of shops, and no rule. Then the share is right again. But first I'd ask the owner if the shops may know the total at all."

**Weak answer:** "I use `REMOVEFILTERS` or `ALL`, then it works." (It already stands in the formula. It has no power here.)

**Interviewer follow-up:** *What's wrong with showing only the total?*

**Answer:** "With three shops, people can calculate. The total is 34,450, and my own shop has 14,050. So the other two have 20,400 together. If I hear one of them, I know the other one."

### Q31. Your rule works in the test. You publish the model, and the accountant sees no numbers at all. In your table, he has all three shops. What's missing?

> **The idea:** There are two lists. One says which rows a person gets. The other one says for whom the role counts.

**A good answer:** "He isn't in the role on the website. My table only says which shops belong to him. But in the menu of the semantic model, under *Security*, I must add him to the role. If he's already in it, I compare the addresses. The address in my table must be the one that he signs in with. I put `USERPRINCIPALNAME` on a card for a moment. Then I ask him to open the page, and to read it to me. *Test as role* doesn't help here, because it takes my own name. Later I add one group instead of single people. Then I only have to change the table."

**Weak answer:** "I make him a Contributor, then he sees everything." (That's true. And he can change the model, too.)

**Interviewer follow-up:** *Isn't it bad that somebody sees nothing, only because you forgot him?*

**Answer:** "It's annoying, but it's the safer mistake. He phones me after five minutes. If he saw too much, nobody would phone."

### Q32. Your rule is right, and you've tested it with three people. A week later, one shop knows the numbers of another. How can that be?

> **The idea:** The rule protects the model. The numbers also live in other places.

**A good answer:** "I follow the numbers back to the place where they're typed. If all shops type into one shared file, everybody can read it there. Then nobody needs my page. So each shop gets its own file, with its own rights, and the old file goes away. Then I ask for copies. Has somebody sent the Power BI Desktop file? All the rows are in it. Does somebody have a workspace role that's too high? And perhaps somebody has simply told it at lunch. I can't repair that with a rule."

**Weak answer:** "Then the rule is wrong. I write it again." (You'd paint the front door, while the back door is open.)

**Interviewer follow-up:** *Can a reader export the numbers to Excel?*

**Answer:** "Yes, if nobody has switched it off. The file only has rows that this reader may see. But the file itself has no rule any more. Whoever gets it can read it."

## Group 5: Fast, and fine enough

It's five to eleven. Rohan has only good answers on his list. He's thinking about yesterday, and he feels a bit sorry for Radha. These questions belong to chapter 11, [Count to nineteen](#pbi-slow).

### Q33. You've changed a measure. Before, the page needed 19 seconds. Now it needs 2. Are you finished?

> **The idea:** A second try is often faster, also without a repair.

**A good answer:** "Not yet. I don't know why it's faster. The program keeps some answers in a cache. So I open the Performance analyzer, and I measure before and after in the same way. I clear the list, and I refresh the visuals, three times each. If I want to be sure, I save the file on an empty page. Then I close it, and open it again. After that, I check three numbers that I wrote down before the change. A fast page with a wrong number is worse than a slow one. If all that's fine, I ask the reader if two seconds are enough. Then I stop."

**Weak answer:** "Yes, it's nearly ten times faster." (Perhaps it's the measure. Perhaps it's the cache.)

**Interviewer follow-up:** *It's fast on your computer, and slow for the readers. What now?*

**Answer:** "I measure where they are: on the website, on their phone, at the time when all of them open it. My computer isn't a reader."

### Q34. A reader wants a table with every single row on the page, "so I can export it to Excel". There are 1,321,920 rows. What do you do?

> **The idea:** An export is often a question that the page doesn't answer yet.

**A good answer:** "Do you know what they do in Excel? If not, I'd ask them. Often it's one sum, or one list for a colleague. Then I build that on the page, and nobody needs the export. If they really need the rows, a huge table still isn't the way. A normal export to Excel stops at 150,000 rows, and one with a live connection at 500,000. An Excel sheet holds 1,048,576. So these rows don't fit in any case. I'd give them a page with details for one shop and one day. Or they use *Analyze in Excel*. Then Excel asks the model, and the rows stay there."

**Weak answer:** "I add the table. If they want it, they should get it." (The page gets slow for everybody, and the export still isn't complete.)

**Interviewer follow-up:** *What does somebody need for Analyze in Excel?*

**Answer:** "The *Build* permission for the semantic model, and a licence. Row-level security still counts, as long as the person can't change the model. But I'd think about it first. With *Build*, people can make their own tables from the model."

### Q35. The sewing machines write down when they run. A manager wants a page with the hours, to see who works late. What do you say?

> **The idea:** Data about a machine is often data about the person who sits at it.

Sonu often answers before the question is finished. He does it now, too. But his answer is the best one of the morning. Rohan writes down each word.

**A good answer:** "I'd ask what the manager wants to do with it. If it's about the oil for the machines, the hours of a week are enough. I don't need to know that somebody was sewing at midnight. In any case, the people must know it: what's written down, why, and who can see it. For something finer than a week, I need a very good reason. And only the ones who really need it get the page. In many countries, there are laws about that, so somebody who knows them must look at it. I always think: would I show this page, if the person was sitting beside me?"

**Weak answer:** "The data is there, so I build it. It's only a machine." (Somebody sits at it.)

**Interviewer follow-up:** *Can't you use row-level security for that?*

**Answer:** "It can hide rows. It can't make them coarser. For the others, I'd build a small model with one row for each week."

## The last question

### Q36. Show us something that you've built.

> **The idea:** Your example says more about you than your answers.

Sonu has waited for this the whole morning. He turns the laptop round. For once, he doesn't say anything.

The page has one large title: *Nine members may leave us soon*. There's one colour for the problem, and grey for the rest. The most important thing stands at the top left. It opens in less than a second. Rohan thinks of everything that they've talked about today, and he can't find one mistake.

> **Sonu:** "It's from the gym. All our members! For each one, it works out how probable it is that they leave. And it's *real* data."

There's a list with names, telephone numbers and the last visit. At the top stands the name with the highest number: 91 percent, last visit on 12 November.

Kavya puts down her pencil.

> **Kavya:** "That's me."

Nobody moves. Then Sonu closes the laptop, very slowly.

Stop here for a moment. Ten minutes ago, he gave the best answer of the morning. So why has this happened to him? And what would you have shown?

He knew the rule for other people's pages. He didn't think of it with his own, because he was so proud of it. Your example also shows how you treat other people's data.

**A good answer:** "I'll show you a page that I've built with invented data. The people and the numbers aren't real, but the problem is. It's for the person at the counter of a gym. She wants to know whom to phone today. So there's one list with five names, and the reason beside each name. My first version had nine charts, and she didn't use it. Next time, I'd ask her first."

**Weak answer:** "It's real data from my job, but it's only on my laptop." (The interviewer now thinks: next year, he'll show *our* data to somebody else.)

**Interviewer follow-up:** *And if you notice in the middle of the interview that you've made this mistake?*

**Answer:** "I close it, and I say so. I don't show anything more. Today, I tell the owner of the data what I showed, and to whom. I ask what I must do now. And I build my example again, with invented people."

## The first line on the paper

It's quiet in the room for quite a long time. Sonu looks at Kavya.

> **Sonu:** "Why don't you come any more?"

Kavya picks up her pencil, and makes a line on the paper. It's the first one.

> **Kavya:** "The shower is cold. Since the beginning of November! I told you, at the counter. Twice."
>
> **Sonu:** "Yes. You did."

He remembers it now. He even typed it, into a column called *Remarks*. He left this column out, because long sentences don't fit into a chart.

So his page knew when she came for the last time. It knew it to the day. But 91 percent isn't a reason. The reason was one pipe.

> **Rule:** A number can tell you whom to ask. It can't ask for you.

## A question back, and then an answer

Asking back isn't the same as not answering. Some candidates ask five questions in a row, and the interviewer hears: "I don't know." So do it like this:

1. **Ask one question.** Take the one that changes your answer the most.
2. **Say what you assume.** Perhaps the interviewer says: "You decide." Then say: "I assume that one night is early enough."
3. **Give the answer.** Now it fits the assumption, and everybody can follow you.
4. **Say what would change it.** "If they need it every minute, I'd think again about the way to the data."

| Your question | If the answer is … | … you say |
|---|---|---|
| "How old may the number be?" | One night | Import, with a timetable |
| | One minute | I look at DirectQuery, and at the source |
| "Do all readers see the same?" | Yes | An app for everybody |
| | No | A rule in the model, and a lock at the source |
| "Whom does she phone after that?" | One shop | The name of the shop is the title |
| | Nobody | Perhaps she doesn't need this page |

> **Limit:** if you don't know something, don't hide behind a question. Say it, and say how you'd find out.

## What you can show in an interview

You'll hear Q36 in many interviews. Prepare it at home, long before.

- **Take invented people.** The shops in our Excel files are invented, too. Nobody finds their own name in them.
- **Never take data from your job.** Also not with other names. The numbers can still tell who it is, and they don't belong to you.
- **Begin with the reader.** "This page is for somebody who opens a shop at seven."
- **Show one page, and not ten.** Tell what you left out, and why.
- **Name one thing that you'd do in another way today.** That shows that you learn.

## Rapid-fire round

Cover the right column with your hand, and answer each one in one short sentence. But be ready for a "why?" at any time.

| Question | Answer in one line |
|---|---|
| Does a time function know what today is? | No. You tell it which days have happened |
| Mark as date table? | Yes, for the functions on this page. Then the program knows your calendar |
| Auto date/time? | Off, if you have your own calendar |
| Where does a bar begin? | At zero |
| Red and green as the only sign? | Never. Add a word, a sign or a place |
| The most important thing? | Top left, and large |
| A failed refresh. What's on the page? | The old copy, and it looks perfect |
| When a gateway? | If the website can't reach the source by itself |
| `RangeStart` and `RangeEnd`? | *Equal* stands at only one of the two borders |
| A hidden page? | Tidy, but not safe |
| Row-level security for a Contributor? | It doesn't count for them |
| Somebody is in two roles? | They get the rows of both |
| Workspace or app? | Builders into the workspace, readers into the app |
| You rename a measure in the live model? | Visuals that use the old name break at once |
| A long time under *Other*? | The visual is waiting for its neighbours |
| Which column makes a table heavy? | The one with the most different values |

## Key takeaways

At one o'clock, Nisha comes back. There's mud on her shoes, and she's in a good mood. She takes the sheet of paper from the counter.

> **Nisha:** "One line? For the whole interview?"
>
> **Kavya:** "But it was a good one."

Nisha looks at Rohan. She doesn't ask anything. He has only one slip in his hand, and there's a name on it.

> **Rohan:** "Radha. She doesn't know everything. But she looked at the rows, before she believed the chart."
>
> **Nisha:** "Then phone her now. It's in her letter: on Thursday, they close her ticket window for ever."

- Before you compare two times, count the days, and ask about the season.
- If somebody asks for a number that's on the page, repair the page.
- A total can hide a part that's in trouble.
- An alarm is a measure, and never a column.
- Green means that the refresh has run. It doesn't mean that all the data was there.
- A rule protects the model. The numbers also live in files, copies and heads.
- Never show real people's data in an interview.
- Ask one good question, and then give an answer.

In the evening, Rohan's phone makes a small noise. It's a message from Sonu. *I don't know everything about Power BI. I've told my boss what I showed you. The plumber comes on Thursday. When may I try again?*

Rohan reads it to Kavya. She looks for her paper, and she makes a second line.

Radha has said yes. On Monday, she comes for the first time. There are eleven chapters, and she'll ask where she should begin. So Rohan takes the largest sheet of paper that he can find, and he starts to draw a map.

## Next steps

- Choose three questions, and answer them aloud tomorrow, without this page. Begin each answer with one short question back.
- Do it with your hands: [compare the same days](#labs/lab-pbi-same-days), [say it in one sentence](#labs/lab-pbi-one-sentence) and [each one sees their own rows](#labs/lab-pbi-own-rows).
- Did a question about the model or a filter stop you? Go back to [part 1](#pbi-interview-tier1).
- See the map that Rohan draws that evening: [Eleven departures and one empty line](#pbi-story).
- Look up a formula or a message quickly: [the cheat sheet](#pbi-cheatsheet).
- Many Power BI jobs also ask for more SQL: [tables, keys, stars and history](#sql-interview-tier2).

## Sources

- Microsoft Learn: [TOTALYTD](https://learn.microsoft.com/en-us/dax/totalytd-function-dax)
- Microsoft Learn: [SAMEPERIODLASTYEAR](https://learn.microsoft.com/en-us/dax/sameperiodlastyear-function-dax)
- Microsoft Learn: [Data refresh in Power BI](https://learn.microsoft.com/en-us/power-bi/connect-data/refresh-data)
- Microsoft Learn: [Row-level security with Power BI](https://learn.microsoft.com/en-us/fabric/security/service-admin-row-level-security)
- Microsoft Learn: [Row-level security guidance](https://learn.microsoft.com/en-us/power-bi/guidance/rls-guidance)
- Microsoft Learn: [Performance analyzer](https://learn.microsoft.com/en-us/power-bi/create-reports/performance-analyzer)
- Microsoft Learn: [Export data from a visual](https://learn.microsoft.com/en-us/power-bi/visuals/power-bi-visualization-export-data)
- Microsoft Learn: [Analyze in Excel](https://learn.microsoft.com/en-us/power-bi/collaborate-share/service-analyze-in-excel)
