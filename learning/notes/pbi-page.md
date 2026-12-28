---
title: Ch 8 · Before the tea is ready
track: Power BI and Semantic Models from Zero
date: 2026-12-28
summary: Build a page that somebody understands in five seconds. Learn to begin with a decision, to leave things out, to choose the right picture, honest bars, colours with a meaning, titles that say the answer, and a view for the phone. Told with a wrong phone call at seven in the morning. The numbers come from a real database.
---

All the numbers on the page are right. And still, at four minutes past seven, the wrong phone rings. After this page, you'll know how to build a report that people understand while they stand in the kitchen. It isn't about beauty. It's about one question: what does this person do next?

## Learning objectives

After reading this page, you'll be able to:

- Find out what a page is for, before you make the first visual.
- Decide what stays on the page, and what goes.
- Choose the right picture for a question.
- Use colours and bars that don't lie.
- Write a title that says the answer, with a measure.
- Prepare a page for the phone, and for people who don't see everything as you do.
- Test a page in five seconds.

## In short

A report isn't ready when all the numbers are on it. It's ready when somebody can decide something with it.

1. **Begin with the decision.** Who reads the page, when, and what do they do after it?
2. **Leave things out.** Each visual that doesn't help makes the others harder to find.
3. **The most important thing stands at the top left**, and it's big.
4. **Bars begin at zero.** A colour has one meaning.
5. **The title says the answer**, and not only the name of the chart.
6. **Test it with a person** who hasn't seen it yet.

## Words you need

| Word | Simple meaning |
|---|---|
| Visual | One picture on the page: a number, a chart or a table |
| Axis | The line beside a chart with the numbers on it |
| Conditional formatting | A colour or a text that changes with the number |
| Tooltip | The small window that opens when you point at something |
| Drillthrough | A jump from one value to another page with its details |
| Mobile layout | A second arrangement of the same page, for the phone |
| Alt text | A sentence that a program reads aloud to people who can't see the visual |

## Tuesday, seven o'clock: the wrong phone rings

It's Tuesday, 15 December. Sunita stands in her kitchen. The water for the tea is on the fire. She takes out her phone, and she opens Rohan's page. Nisha helped him last night to bring it there. How that works is a story for chapter 10.

Rohan worked on it until ten. He wanted it to be beautiful. There's a small picture of a sewing machine now. Beside it, there are five visuals, and each shop has its own colour.

On the phone, all of this is very, very small. Sunita pulls it larger with two fingers. She moves it to the left, and then to the right. A pie. A long table. Many numbers. Then she sees something that she understands: a *red* bar. It says *Station*.

It's four minutes past seven. She phones Pankaj.

> **Sunita:** "What's wrong at your shop?"
>
> **Pankaj:** "At my shop? I'm still in bed. What's wrong?"
>
> **Sunita:** "You're red!"

There's a long silence. Since January, Station has earned 47 percent more than in the same time of last year. Only yesterday, she signed a paper for his second machine.

> **Pankaj:** "Do you want the machine back?"

Behind her, the water boils over.

## Three questions before the first visual

At nine, Rohan stands at the counter in Old Market. He's heard about it. Everybody has heard about it.

> **Rohan:** "But why red? Red is only a colour. The trains at Station are red."

Nisha doesn't look at the page. She turns the laptop around, so that nobody can see it. Then she asks three questions, and Sunita answers:

| Question | Sunita's answer |
|---|---|
| Who reads this page? | "I do. Nobody else." |
| When, and where? | "At seven, in the kitchen, with one hand." |
| What do you do after it? | "I phone one shop. For more, there's no time." |

Rohan writes the last answer down, and he looks at it for a while. Nobody asked him to show the whole business. Sunita wants to know *whom to phone*.

```mermaid
flowchart TD
  A["Who reads it?"] --> D["One decision"]
  B["When and where?"] --> D
  C["What happens next?"] --> D
  D --> E["One page"]
```

> **Rule:** Before you open the program, finish this sentence: "After this page, somebody will …" If you can't finish it, you don't need a page yet.

For another reader, the sentence is different. Ashok wants to check the month for the bank. He sits at a desk, and he has an hour. His page may be full of numbers. It's another page.

## What can go?

Now they turn the laptop around again. Rohan reads aloud what's on the page. For each thing, Nisha asks only one question: "Does this help at seven?"

| On the page | Does it help at seven? | What happens to it |
|---|---|---|
| Picture of a sewing machine | No | It goes |
| Pie: the share of each shop | No, it doesn't say if that's good | It goes |
| Table with all the months of two years | No, that's for Ashok | It moves to page 2 |
| Income since April | No, that's for Ashok | It moves to page 2 |
| Income of this year by shop, in three colours | Nearly | It becomes something else |
| Table: this month and the same days last year | Yes! | It becomes the page |

It hurts a little. He needed two hours for the pie.

> **Nisha:** "You don't throw your work away. Ashok will be happy about it, at his desk."

That's the hardest part of the whole job. It's easy to add one more visual. Somebody asks for it, and you're friendly. After a year, there are twenty of them, and nobody finds anything any more.

> **Rule:** Each visual costs the reader some attention, every morning.

## The most important thing stands at the top

Most people read a page as they read a book: from the top to the bottom. In many languages, they begin on the left. Microsoft gives the same advice for dashboards: the most important number belongs in the top left corner.

So Rohan puts a **card** there. It shows the income of this month. But one number alone says nothing. You know that from chapter 7. So a second number stands under it: the difference from the same days last year.

```dax
Difference =
[Income] - [Same days last year]
```

*Same days last year* is the measure from chapter 7. It takes 1 to 14 December 2025, and not the whole month. For the first two weeks of December, the card now says:

| Income | Difference |
|---|---|
| 18,850 | 4,500 |

In the card visual, the second number has a place of its own. It's called a **reference label**.

The rest of the page follows from big to small. At the top: how is it going? In the middle: where? At the bottom, or on another page: why?

> **Sunita:** "More than last year. So everything is fine, and I can drink my tea?"

Remember this sentence. She's wrong, and the card can't tell her.

## Which picture for which question?

Under the card, there should be the shops. Which picture is right? That doesn't depend on your taste. It depends on the question:

| The question | The picture |
|---|---|
| How much is it? | A card |
| Which one is bigger? | Bars, sorted by size |
| How did it change over time? | A line, with the time from left to right |
| What part of the whole is it? | Bars again, or a pie with two or three parts |
| What's the exact number? | A table |

Why did the pie have to go? The eye compares lengths very well, and angles very badly. In the pie for December, Old Market has 43 percent, and Station has 47. Nobody can see which one is bigger. With two bars side by side, you see it at once. Microsoft allows a pie with fewer than eight parts. But for comparing, it recommends bars, too.

And there's a second reason. A pie only shows parts of today's cake. It doesn't show if last year's part was bigger. But that's exactly what Sunita needs.

So Rohan takes a **clustered bar chart**. That's a chart with bars that lie flat. The shops are on the left side, and he sorts them by the number, and not by the alphabet.

## A bar begins at zero

At ten, he has a new draft. It shows the income of the year for each shop. The differences look small to him. So he opens the settings of the axis, and under **Range**, he writes 90,000 as the *Minimum*. Now there's something to see!

Ashok comes past with his ruler. He holds it to the screen.

> **Ashok:** "Old Market is thirteen times as long as Lake Road. Since when do we sell so little at Lake Road?"

Here are the numbers behind the two bars:

| Shop | Income of this year | Length of the bar, from 90,000 on |
|---|---|---|
| Lake Road | 93,300 | 3,300 |
| Station | 96,700 | 6,700 |
| Old Market | 133,200 | 43,200 |

The numbers beside the bars are right. But the eye doesn't read numbers. It compares lengths. 43,200 is thirteen times 3,300. In truth, Old Market sold 1.4 times as much as Lake Road.

> **Rule:** With bars, the length is the message. So a bar always begins at zero.

With a line, it's different. There, the eye looks at the way up and down, and not at the length. So the axis of a line may begin somewhere else. But write it clearly, because a small step can look like a mountain.

If the differences are small, and you want to show them, then show *the difference*. That's a number of its own, and its bar begins at zero again. Rohan deletes the 90,000, and he puts *Difference* into the chart. Then he sets a filter for the whole page: only this month. For the call at seven, the year isn't important.

## Percent or rupees?

Now there's one more choice. Should the bars show rupees, or percent? He tries both, for 1 to 14 December:

| Shop | Income | Same days last year | Difference | In percent |
|---|---|---|---|---|
| Lake Road | 1,750 | 3,900 | -2,150 | -55.1 percent |
| Station | 8,950 | 8,400 | 550 | 6.5 percent |
| Old Market | 8,150 | 2,050 | 6,100 | 297.6 percent |

Look at the last column. 298 percent more! That sounds like a miracle. But in 2025, Old Market had only two sales in these two weeks. The first number is so small that each percent of it means nothing.

> **Rule:** If the first number is very small, the percent becomes very big, and it means little. Then show the difference itself.

Be careful with Lake Road, too. Last year, it had only *one* sale in these days: a big one, for 3,900 rupees. So the number is a reason to ask. It isn't a proof.

So the bars show rupees. The percent isn't forbidden. It can stand in the tooltip, for people who want it.

## A colour needs a meaning

At eleven, a train stops at Station, and Pankaj gets on it. He wants to see this page with his own eyes. At noon, he stands behind Rohan.

Rohan has learned something from the morning. No shop has a colour of its own any more. Now, red means *less than last year*, and green means *more*. He's proud of it.

> **Rohan:** "Now you see at once who has a problem!"
>
> **Pankaj:** "Which one?"
>
> **Rohan:** "The red one, of course!"
>
> **Pankaj:** "They all look the same to me."

Everybody is quiet. Then Pankaj shrugs. In his shop, there's a small piece of paper on each roll of thread. It says *red*, *green*, *brown*. Everybody thought that he was only very tidy.

> **Pankaj:** "For eleven years. I thought you knew."

About one man in twelve sees some colours differently. Red and green are the most common pair. You can't see it from the outside, and most people don't tell you.

So a colour must never be the only sign. Rohan changes three things:

- **The place.** The shop with the biggest problem stands at the top.
- **The direction.** Less than last year goes to the left, and more goes to the right.
- **The colour.** Only bars with less than last year are dark orange. All the others are grey.

He doesn't click on each bar to colour it. Tomorrow, another shop could have the problem. So a measure gives the colour:

```dax
Bar colour =
IF([Difference] < 0, "#B3401F", "#8A9099")
```

These strange texts are the names of two colours. The program can read them. To use the measure, he clicks on the chart, and then on the small brush.

**Power BI Desktop, Visualizations pane.** The brush opens everything about the look of a visual.

<img src="shots/pbi-format-brush.webp" width="184" height="108" loading="lazy" alt="Power BI Desktop, the Visualizations pane: under Build visual, there are three icons. The one in the middle, a chart with a brush, is marked.">

- **Build visual**: here, you choose the picture and its fields.
- **Format visual**: the brush. Here are the axis, the colours and the title.

<p class="shot-by">Screen: Microsoft Learning, <a href="shots/LICENSE-pl300.txt">MIT licence</a>, <a href="https://github.com/MicrosoftLearning/PL-300-Microsoft-Power-BI-Data-Analyst/blob/0c3da20a7b5b276c02a63cff62b02c36fa955dd8/Instructions/Labs/Linked_image_Files/08-design-power-bi-reports_image35.png">source</a>, 2025. The program changes over time.</p>

Beside many settings, there's a small button with **fx**. It means: don't take a fixed value, take a rule or a measure. This changing look is called **conditional formatting**.

**Power BI Desktop, the settings of a visual.** The button fx is on the right side of the colour.

<img src="shots/pbi-fx-button.webp" width="185" height="354" loading="lazy" alt="Power BI Desktop, format settings: the part Effects is open. Under Background, there's a field Color, and beside it, there's a button fx.">

- **Color**: one fixed colour, for all days.
- **fx**: the colour comes from a rule or from a measure.

<p class="shot-by">Screen: Microsoft Learning, <a href="shots/LICENSE-pl300.txt">MIT licence</a>, <a href="https://github.com/MicrosoftLearning/PL-300-Microsoft-Power-BI-Data-Analyst/blob/0c3da20a7b5b276c02a63cff62b02c36fa955dd8/Instructions/Labs/Linked_image_Files/09-enhance-power-bi-reports_image36c.png">source</a>, 2025. The program changes over time.</p>

For the bars, Rohan opens **Bars**, then **Color**, then *fx*. Under *Format style*, he chooses **Field value**, and then the measure *Bar colour*.

> **Pankaj:** "Lake Road goes to the left. The others go to the right. Now I see it. Without any colour."

## The title can say the answer

The chart still has the title that the program gave it: *Difference by shop*. That's the name of the picture. It isn't the answer.

What would Nisha say, if she stood in the kitchen beside Sunita? She'd say: "Phone Lake Road first." So why doesn't the page say it?

A title can come from a measure. First, find the shop with the smallest difference:

```dax
Shop to phone =
CONCATENATEX(
    TOPN(1, 'Shop names', [Difference], ASC),
    'Shop names'[shop],
    " and "
)
```

`TOPN` with a 1 gives back the shop that comes first in an order. `ASC` means that the smallest number comes first. If two shops have the same number, you get both. That's why `CONCATENATEX` puts the names together, with *and* between them. You know it from chapter 6.

Then write the sentence:

```dax
Title of the day =
IF(
    MINX('Shop names', [Difference]) < 0,
    "Phone " & [Shop to phone] & " first",
    "All shops are at least as good as last year"
)
```

The second sentence is as important as the first one. If a page gives a warning every morning, people soon stop reading it. It must also be able to say: today, there's nothing to do.

To use it, Rohan opens the brush, chooses **General**, then **Title**, and clicks on *fx* beside the text. There, he picks the measure. Now the chart says in large letters: *Phone Lake Road first*.

> **A title answers the question. The chart is the proof.**

Under the title, there's room for a **subtitle**. It says which days are on the page. That's a measure, too:

```dax
Days on the page =
"Data until " & FORMAT(MAX('Cash book'[day]), "d MMMM")
    & ", compared with the same days last year"
```

Now the answer is in the chart, and not in the card. So Rohan moves the chart to the top, and the card goes under it.

One warning: a wrong sentence is worse than no sentence. So only let the title say what the numbers really know. "Lake Road has a problem" would be too much. "Phone Lake Road first" is right.

## Five seconds for Kavya

It's four o'clock. Rohan thinks that the page is ready. Nisha shakes her head.

> **Nisha:** "You can't test it. You already know what's on it. We need somebody who doesn't."

Kavya comes in with a box of buttons. She hasn't seen anything all day. They close the laptop halfway. "You'll see a page for five seconds. Then I'll ask you something."

One, two, three, four, five. Nisha closes it.

> **Nisha:** "What would you do now?"
>
> **Kavya:** "Phone Lake Road."

Rohan throws both arms into the air. It works! Five seconds!

Kavya puts down the buttons. She looks from one to the other.

> **Kavya:** "And? What did they say?"

Nobody answers.

> **Kavya:** "Has anybody phoned Lake Road today?"

They've worked with this number for nine hours. They've made it big, and orange, and they've put it at the top. And nobody has asked what it means. Sunita already has the telephone in her hand.

It's Geeta who answers at Lake Road. Behind her, there's a terrible noise.

> **Geeta:** "The road! Since Thursday, there's a deep hole in front of our door. They're putting in new pipes. The customers stand on the other side, and they wave at me!"
>
> **Sunita:** "Since *Thursday*? Why didn't you say anything?"
>
> **Geeta:** "I thought you knew. You have a page now."

It *was* on the page. It was in the last table, in the first row, with small numbers. It was there at seven, when Sunita phoned Pankaj.

> **A page never says what's wrong. It says whom to ask.** Lake Road often has no sale for three or four days. No number could know about the hole.

## Details only for those who ask

Sunita is on her way with Kavya's scooter. In the evening, Ashok looks at the page. For him, it's too empty.

> **Ashok:** "And where do I see last year?"

He's right, too. But his details don't have to stand in her way. Power BI has three places where details can wait:

| Where the details wait | How you get there | Good for |
|---|---|---|
| Tooltip | Point at a bar, or touch it | Two or three more numbers |
| Drillthrough | Right-click on a shop, then *Drill through* | A whole page about this one shop |
| Second page | A tab or a button | Another reader, like Ashok |

For the tooltip, Rohan drags *Income* and *Same days last year* into the field **Tooltips** of the chart. Nobody sees them. But if you point at Lake Road, they're there: 1,750 and 3,900.

For Ashok, he makes page 2, with the table of all the months. For a page with drillthrough, he'd put `shop` into the field *Drill through* of a new page.

This is the way from the answer to the details:

```mermaid
flowchart TD
  A["Title: phone Lake Road first"] --> B["Bars: one shop goes to the left"]
  B --> C["Tooltip: two more numbers"]
  C --> D["Page 2: every month, for Ashok"]
```

> **First the answer, then the reason, and the details only when somebody asks.**

## A page for the phone

One problem is still left. On the phone, the page is as wide as on the laptop, and so everything is tiny.

A page in Power BI can have two arrangements. One is for the large screen, and one is for the phone. You switch at the bottom of the window, or with **View > Mobile layout**. There, you see an empty telephone, and beside it the visuals of your page. You drag onto the telephone only what's needed.

Rohan takes two of them: first the chart with its title, and then the card. The button **Auto-create** could do it for him, too. For a page with many visuals, that's a good start.

Three things are important to know:

- **The visuals are the same.** You only arrange them again. For the phone, you can also change the size of the letters, and other settings of the look.
- **It works in the Power BI app** on the phone, when you hold it upright. In the browser of the phone, you still see the normal page.
- **Slicers need space for a finger.** What's easy with a mouse can be very hard with one hand.

## A page that everybody can read

Pankaj's threads have changed something. Rohan now asks what else he can't see himself. Here's a small list that helps many people, and not only a few:

- **Contrast.** Light grey text on white looks elegant, and nobody can read it in the sun. For text, the contrast should be at least 4.5 to 1. There are free tools that measure it.
- **Letters.** Small letters save space, and they cost readers.
- **Alt text.** Some people have a page read aloud to them. For each visual, write one sentence that says what it shows. It may have up to 250 characters. You find the field in the format settings, under *General*.
- **Tab order.** Some people use the keyboard, and not the mouse. Then the visuals should come in the right order. You set it in **View > Selection**, under *Tab order*.
- **Words.** *YTD vs. SPLY* saves space. But Sunita has never heard of it. *This year and last year* is better.

## A page or a dashboard?

In many companies, people call every page with charts a *dashboard*. In Power BI, the word means something of its own. There, you **pin** a visual from a report. That means: you put a copy of it on the dashboard. The copy is called a **tile**. So which one is right for Sunita?

| | A page in a report | A dashboard |
|---|---|---|
| Where you make it | In Power BI Desktop or in the service | Only in the service |
| What's on it | Visuals from one semantic model | Tiles that you pin from several reports |
| Filters and slicers | Yes | No, you go to the report for that |
| A title from a measure | Yes | No, not when you pin one visual |

> **The fact that decides:** if you pin a visual to a dashboard, the title from the measure doesn't come along. But this title is the answer that Sunita needs. So she gets a page of a report, with a mobile layout.

A dashboard is good if you want to see the most important numbers from many reports in one place.

## The same in SQL

A query can say the sentence, too. That's useful for a short message every morning, without any picture:

```sql
WITH t AS (SELECT MAX(day) AS today FROM cash_book),
d AS (
  SELECT s.shop,
         COALESCE(SUM(c.amount) FILTER (WHERE c.day >= date_trunc('month', t.today)), 0)
       - COALESCE(SUM(c.amount) FILTER (
           WHERE c.day >= date_trunc('month', t.today) - INTERVAL '1 year'
             AND c.day <= t.today - INTERVAL '1 year'), 0) AS difference
  FROM shop_names s
  CROSS JOIN t
  LEFT JOIN cash_book c ON c.shop = s.shop
  GROUP BY s.shop
)
SELECT 'Phone ' || shop || ' first' AS title, difference
FROM d
WHERE difference < 0
ORDER BY difference
LIMIT 1;
```

You get one row: *Phone Lake Road first*, and -2,150. On a good day, this short query gives no row. A real message must then say that all is well. You'll build that in the lab. And if two shops are equal, the query names only one.

Look at the `LEFT JOIN`. It begins with the names of the shops, and not with the sales. A shop without any sale this month must still be in the list. It's the one that you want to hear about most.

## Try it with the same tables

Here's the file: [silai-ghar-morning.xlsx](files/silai-ghar-morning.xlsx). It has three sheets: *Cash book* until 14 December, *Calendar* with both years, and *Shop names*.

1. Load the three sheets. Draw two lines: from `day` in *Calendar* to `day` in *Cash book*, and from `shop` in *Shop names* to `shop` in *Cash book*. Mark *Calendar* as a date table, with the column `day`.
2. Add two columns to *Calendar*:

```dax
has happened = 'Calendar'[day] <= MAX('Cash book'[day])

this month =
FORMAT('Calendar'[day], "yyyy-MM") = FORMAT(MAX('Cash book'[day]), "yyyy-MM")
```

3. Write three measures. Then write *Bar colour*, *Shop to phone* and *Title of the day* from above:

```dax
Income = SUM('Cash book'[amount])

Same days last year =
CALCULATE(
    [Income],
    CALCULATETABLE(
        SAMEPERIODLASTYEAR('Calendar'[day]),
        'Calendar'[has happened] = TRUE
    )
)

Difference = [Income] - [Same days last year]
```

4. Drag `this month` to *Filters on this page*, and choose *True*. Now the whole page only shows December 2026.
5. Make a card with *Income*. It may show *19K*. Click on the brush, and set the *Display units* to *None*. Now you see 18,850. In the same place, open *Reference labels*, and add *Difference*: 4,500.
6. Make a clustered bar chart. Put `shop` from *Shop names* on the Y-axis, and *Difference* on the X-axis. In the menu with the three dots, sort the axis by *Difference*, ascending. Then click on the brush, and turn on the *Data labels*, also without display units. Lake Road stands at the top with -2,150.
7. Give the bars the colour from *Bar colour*, and give the chart the title from *Title of the day*, both with *fx*. The title should say *Phone Lake Road first*. Take *Days on the page* for the subtitle.
8. Open the mobile layout, and put the chart and the card on the telephone.
9. Now do Ashok's test. Take *Difference* out of the X-axis, and put *Income* there. Set the *Minimum* of the axis to 1,000. The bar of Station now looks more than ten times as long as the bar of Lake Road. In truth, it's about five times. Delete the 1,000, and put *Difference* back.
10. Show the page to somebody for five seconds. Ask: "What would you do now?"

## Messages and silent mistakes

| What you see | What it means | What to do |
|---|---|---|
| People ask you things that are on the page | They can't find them | Leave things out, and put the answer at the top |
| One bar is many times longer than the others | The axis doesn't begin at zero | Delete the *Minimum* of the axis |
| "Why is my shop red?" | A colour without a meaning | One colour for the problem, and grey for the rest |
| A percent of 298 | The first number was tiny | Show the difference itself |
| *fx* doesn't offer your measure for the title | The measure doesn't give back a text | Let it give back a text, with `&` or `FORMAT` |
| On the phone, everything is tiny | There's no mobile layout, or it's open in the browser | Make the layout, and use the app |
| The card is green, but one shop is in trouble | The total hides it | Show the parts beside the total |

None of these is an error for the program. It draws whatever you ask for.

## Production checklist: before you show a page

- [ ] I can finish the sentence: after this page, somebody will …
- [ ] The answer stands at the top, and it's big.
- [ ] I've asked about each visual: does it help with this decision?
- [ ] All the bars begin at zero.
- [ ] Each number has something beside it to compare it with.
- [ ] Colour is never the only sign.
- [ ] The titles say what's found, and which days are compared.
- [ ] There's a layout for the phone, and I've tried it on a real one.
- [ ] Somebody who didn't know the page has understood it in five seconds.
- [ ] On a good day, the page says that all is well.

## Interview corner

These questions show if somebody has built reports for real people.

**1. How do you begin a new report?**

<details><summary>Show answer</summary>

Not in Power BI. I ask who reads it, when, and what they do after it. Then I write down the one decision that the page should help with. Everything on the page must help with it. Other readers get another page.

</details>

**2. When do you use a pie chart?**

<details><summary>Show answer</summary>

Only for parts of a whole, and only with two or three parts. If people should compare, I use bars, sorted by size. The eye compares lengths much better than angles.

</details>

**3. May the axis of a chart begin at another number than zero?**

<details><summary>Show answer</summary>

Not with bars, because the length is the message. With a line, it may, because there we look at the way up and down. Then I write the axis clearly. If a difference is small and important, I show the difference itself.

</details>

**4. How do you make a report for people who don't see colours well?**

<details><summary>Show answer</summary>

Colour is never the only sign. I also use the place, the direction, a word or an icon. The text has enough contrast, each visual has an alt text, and the tab order is right. That helps everybody, also in the sun.

</details>

## Check your understanding

**1. The card says 4,500 rupees more than last year. Why isn't that enough for Sunita?**

<details><summary>Show answer</summary>

It's a total. Old Market has 6,100 more, and that hides the 2,150 that are missing at Lake Road. She needs the shops beside the total.

</details>

**2. Two shops have 100,000 and 110,000 rupees. The axis begins at 95,000. How much longer does the second bar look?**

<details><summary>Show answer</summary>

Three times as long. The bars have the lengths 5,000 and 15,000. In truth, the second shop has only ten percent more.

</details>

**3. Two shops have exactly the same difference, -500, and it's the smallest one. What does the title say?**

<details><summary>Show answer</summary>

Both names, with *and* between them. If two rows are equal, TOPN gives back both. That's why CONCATENATEX is in the measure.

</details>

**4. A colleague wants you to add six more charts to Sunita's page. What do you ask?**

<details><summary>Show answer</summary>

"Who needs them, and what will this person do with them?" If it isn't Sunita at seven o'clock, they belong on another page, or in a tooltip.

</details>

## Key takeaways

In the evening, Kavya paints a large arrow on a wooden board: *The tailor is open!* Two men from the building site put a strong bridge over the hole. Before the shop closes, three customers walk across it, and Geeta gives each of them a hand.

On Wednesday at seven, the water is on the fire. Sunita takes out her phone. *Phone Lake Road first.* She reads it in a second, and she calls.

> **Geeta:** "Good morning! We're standing at the door. The first one is already waiting."

Sunita puts the phone away. Then she looks at the pot. The water isn't boiling yet.

- A page is for a decision, and not for all the numbers.
- Leave out what doesn't help this reader.
- Bars begin at zero, because the eye compares lengths.
- A colour needs one meaning, and it's never the only sign.
- Let the title say the answer, also on a good day.
- Test the page with somebody who hasn't seen it.
- A page says whom to ask. Then somebody has to ask.

At nine, Rohan comes in, and he yawns. On Tuesday night, he loaded the new numbers by hand, at ten o'clock, at his kitchen table. "I do it every evening. It only takes five minutes." Nisha looks at him over her glasses. "And tomorrow evening?" Tomorrow evening, he's on a train to his cousin's wedding, without a computer. At seven the next morning, the page will still open. It will look perfect. And its numbers will be old. That's a job for chapter 9.

## Next steps

- Go on with the numbers that come at night: [Ch 9 · The page that looked perfect](#pbi-refresh).
- Practise now, in the browser: [One sentence at six in the morning](#labs/lab-pbi-one-sentence). Four stations rent out bicycles, and the most important one hides at the end of the list.
- Read again how to compare the same days: [Ch 7 · December is twelve days old](#pbi-time).
- See again what a click does with the other visuals: [Ch 1 · From four tables to one page](#pbi-first-report).

## Sources

- Microsoft Learn: [Tips for designing a dashboard](https://learn.microsoft.com/en-us/power-bi/create-reports/service-dashboards-design-tips)
- Microsoft Learn: [Titles from a measure](https://learn.microsoft.com/en-us/power-bi/create-reports/desktop-conditional-format-visual-titles)
- Microsoft Learn: [Conditional formatting](https://learn.microsoft.com/en-us/power-bi/create-reports/desktop-conditional-table-formatting)
- Microsoft Learn: [Customize the axes](https://learn.microsoft.com/en-us/power-bi/visuals/power-bi-visualization-customize-x-axis-and-y-axis)
- Microsoft Learn: [The card visual](https://learn.microsoft.com/en-us/power-bi/visuals/power-bi-visualization-card)
- Microsoft Learn: [Tooltip pages](https://learn.microsoft.com/en-us/power-bi/create-reports/desktop-tooltips)
- Microsoft Learn: [Drillthrough](https://learn.microsoft.com/en-us/power-bi/create-reports/desktop-drillthrough)
- Microsoft Learn: [Reports for the phone](https://learn.microsoft.com/en-us/power-bi/create-reports/power-bi-create-mobile-optimized-report-about)
- Microsoft Learn: [Mobile layout view](https://learn.microsoft.com/en-us/power-bi/create-reports/power-bi-create-mobile-optimized-report-mobile-layout-view)
- Microsoft Learn: [Reports that everybody can use](https://learn.microsoft.com/en-us/power-bi/create-reports/desktop-accessibility-creating-reports)
- Microsoft Learn: [TOPN function](https://learn.microsoft.com/en-us/dax/topn-function-dax)
- National Eye Institute: [Color blindness](https://www.nei.nih.gov/learn-about-eye-health/eye-conditions-and-diseases/color-blindness)
- W3C: [Contrast of text, WCAG 2.2](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)
- Microsoft Learning: [Course PL-300, labs 8 and 9](https://github.com/MicrosoftLearning/PL-300-Microsoft-Power-BI-Data-Analyst)
