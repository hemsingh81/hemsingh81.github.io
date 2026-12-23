---
title: Lakehouse, star schema and governance
topic: Data
level: Architect
minutes: 25
interviewer: Sandeep
role: Head of data
read: de-warehouse-showdown, de-elt-medallion, de-quality-governance, ea-data-ai
summary: Choose the platform, model data for reports, keep history, and agree on one truth.
---

## Intro

Good afternoon, I am Sandeep, and I lead the data department. We have many tools and many reports, but not always one answer. I would like to hear how you bring order into this, in words that my colleagues from the business also understand.

## Q1 · Explain a data lake, a data warehouse and a lakehouse to our finance director. No technical words, please.

seconds: 90

### Points

- Lake: a cheap store for everything, in its original form
- Lake problem: without order, nobody finds or trusts it
- Warehouse: cleaned and organised data, ready for reports
- Lakehouse: one store, with order and safety added
- The benefit: fewer copies and one set of rules
- Says that the tool alone doesn't create order

### Good answer

Think of a company with a lot of paper. A data lake is a very large storage room. We put every paper in, as it came. It is cheap, and we never throw anything away. But without order, after two years nobody finds anything. A data warehouse is like a well-kept archive. A person has checked each paper and put it in the right folder. Your reports are fast, and you can trust them. But it takes work, and photos or sound recordings don't fit well. For years, companies had both, and copied data from one to the other. A lakehouse tries to be both in one place. We keep the big cheap room, but we add a register, clear folders, and rules about who can see what. So the reports and the data scientists use the same store. I have to be honest with you, though. A new room doesn't bring order by itself. We still have to decide who is responsible for each folder.

### Many people say
"A lake has unstructured data, a warehouse has structured data, and a lakehouse combines them with Delta tables." An engineer understands this, but a lake can hold tables too. The finance director doesn't know what "unstructured" means, and may not want to ask in front of others. They want to know what changes for their reports.

### Follow-up

We already have a warehouse that works well. Should we change to a lakehouse?

### Follow-up answer

Not because of the word. If the warehouse answers your questions, is fast, and has a fair cost, keep it. I would think about it if you copy a lot of data for machine learning, or if you have many files that don't fit. Then I would start with one new use case and not with a big move.

## Q2 · We sell in shops and online. Design a star schema for our sales. Where do you start?

seconds: 150

### Points

- Starts with the business questions, not with source tables
- Decides the grain: one row per receipt line
- Fact table: numbers such as quantity, price and discount
- Dimensions: product, customer, shop, date and channel
- Uses the same dimensions for other facts, like stock
- Warns about numbers that can't be added, like percents

### Good answer

I start with the questions of the business. For example, "how much did we sell of each product, by shop, by month?" Then the most important decision is the grain. This means: what is one row? I choose one row for each line of a receipt. It is the smallest detail, and from it I can always build totals. Now the fact table holds the numbers: quantity, price, discount and net amount, and keys to the dimensions. The dimensions around it describe the sale: product, customer, shop, date and channel. The channel says shop or online, so both go into one fact table. When we add stock or returns later, they get their own fact table, but they use the same product and date dimensions. So we can compare sales with stock. One detail: I don't store a margin in percent as the main number, because percents can't be added. I store amounts, and the report calculates the percent.

### Many people say
"I look at the tables in the source system and make facts and dimensions from them." It is a natural start for a developer. But these tables were made to save one sale quickly, and the shops and the website have different ones. So we easily get two models that nobody can compare.

### Follow-up

Many sales have no known customer, because people pay in cash. What do you put in the customer key?

### Follow-up answer

I don't leave it empty. I create a special row in the customer dimension, called "unknown customer", and these sales point to it. Then a normal join doesn't lose any sale, and the total stays right. I can also have a second row for "not yet arrived", because that is a different situation.

## Q3 · A customer moves from Jaipur to Pune. What should last year's report show, and how do you store that?

seconds: 120

### Points

- Asks the business which answer they need
- Overwrite the city: simple, but history changes (type 1)
- New row for each change: history stays (type 2)
- Type 2 has valid from, valid to and current flag
- The sale points to the version valid that day
- Uses type 2 only for columns that matter

### Good answer

First I ask the business, because both answers can be right. For "how much did we sell in Jaipur last year?", the old sales must stay in Jaipur. For "where do our customers live now?", only Pune is interesting. If history isn't important, I overwrite the city. This is called type 1. It is simple, but last year's report will change silently, and somebody will ask why. If history is important, I use type 2. I close the Jaipur row with an end date, and I add a new row for Pune with a start date and a flag for "current". Each row has its own technical key. A sale from last year points to the Jaipur row, and a new sale points to the Pune row. So the old report stays the same for ever. But I don't use type 2 for every column. A corrected spelling of a name is not history. So for each column we decide together, and we write it down.

### Many people say
"I always use type 2, then we never lose history." It sounds safe, and for the city it can be right. But now one customer has several rows. Somebody counts the rows and reports more customers than we have. History has a price, and every person who writes a query must know about it.

### Follow-up

We learn about the move three months late. What now?

### Follow-up answer

I need two dates: when the customer really moved, and when we learned it. I set the new row's start to the real date, and I move the sales of these three months to the new row. But some numbers may be published already, so I agree with finance if we correct closed months or not.

## Q4 · In the board meeting, the sales director and the finance director show different revenue for the same month. The CEO is angry with my department. How do you help me?

seconds: 150

### Points

- Doesn't guess who is right, compares both numbers first
- Finds the difference in definition, such as returns or tax
- Explains the gap to the CEO in one small table
- One agreed definition, with a business owner, not IT
- Puts the calculation in one shared place for reports
- Marks trusted reports, and closes the old ones

### Good answer

Today, I take both numbers and explain the gap line by line. I expect that both are right, but they mean different things. Sales maybe counts orders on the day of the order, with tax. Finance counts invoices, without tax and minus returns. I make one small table: start with the sales number, take away the tax, take away the returns, and arrive at the finance number. You can show it to the CEO tomorrow, and the anger usually goes down. Then we repair the reason. We need one definition for revenue, and a person from the business owns it, I think finance. If sales needs another number, that's fine, but it gets another name, like "order value". Then the calculation goes to one shared place, a common model that all reports use. If each report has its own formula, the same thing will happen in three months. We mark those reports as trusted, and close old ones. I would begin with five important numbers, not with five hundred.

### Many people say
"Finance is right, because their numbers are official. Sales must correct the report." For the published accounts, finance does decide. But the sales number may answer another good question. If one department loses in front of the CEO, it will soon build its own secret report, and we have two numbers again.

### Follow-up

The sales team says, "We have no time for your governance." What do you do?

### Follow-up answer

I don't start with rules and forms. I start with their pain. Perhaps they spend each Monday preparing numbers by hand. I solve that with the shared model. Then they use it because it saves time. I ask only one thing: one person who answers when we have a question about their data.

## Q5 · Storage is cheap and engines are fast now. So let us skip the star schema, and let everyone query the raw tables. Do you agree?

seconds: 150

### Points

- No, the model is for understanding, not only for speed
- Raw tables have codes, duplicates and unwritten rules
- Each analyst builds own logic, so numbers differ again
- Raw data often has personal data, so access is risky
- Every query pays for the same cleaning and joins
- Gives experts raw access for discovery, under control

### Good answer

I don't agree, but I understand the idea. Speed was one reason for the star schema, but the bigger reason is meaning. In the raw tables, status seven means "cancelled", some rows exist twice, and a test shop is included. Only two people know this. If fifty analysts work there, we get fifty ways to calculate revenue, and we are back in your board meeting. There is also the protection of data. Raw tables often have names, phone numbers and other things that most people shouldn't see. And it is not free. If each query cleans and joins the same data, we pay for that work again and again. So I keep layers. The raw layer is kept as it came. The middle layer is clean. The last layer is made for the business, and there a star schema is still a very good form. Data scientists can get controlled access to the clean layer, and sometimes to raw data, to discover new things.

### Many people say
"Yes, the engines are fast enough today, and everybody can write SQL." The first half is often true. But SQL calculates exactly what we ask, also when the question is wrong. If somebody forgets to remove the test shop, there is no error message. There is only a nice number that is too high.

### Follow-up

A customer asks for deletion. You delete the row from the Delta table. Is the data gone now?

### Follow-up answer

Not yet. Delta keeps the old files, so older versions can be read for some time. The data goes away only when the cleanup, called VACUUM, removes the old files after the retention time. And I must also delete it in the raw layer, in exports, and in other copies. So I need a list of these places.

## Tips

- Speak in business words first, and add the technical name after that.
- Always say the grain, "one row is one...", before you draw a star schema.
- For governance questions, name an owner and a first small step.
