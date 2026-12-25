---
title: The sixty days that never existed
topic: AI
level: Architect
minutes: 25
interviewer: Swati
role: Quality engineer
read: llmops-telemetry, llmops-guardrails, rag-memory-security, rag-context-engineering, azure-production
summary: One story from the first call to the lasting repair, after an assistant told a customer a wrong return rule.
---

## Intro

Hi, I'm Swati, and I lead quality. Today we stay in one story. You are the architect of a shop for beds and mattresses, and its website has an AI assistant for customers. I give you the news step by step. Tell me what you do, and also what you leave for later.

## Q1 · Monday morning. A customer, Raju, sent back a mattress after forty days. Our assistant had promised him sixty, but the rule is fourteen. He has a screenshot, and he is angry. What do you do in the first hour?

seconds: 120

### Points

- Lets support help Raju at once, a person decides about his money
- Doesn't argue with him about whose fault it is
- Asks the live assistant the same question, in several ways
- Sends questions about returns to a fixed text or a person
- Saves the full record of his conversation before it's deleted
- Leaves the rest of the assistant running

### Good answer

I do two things at the same time: help the person and stop the mistake.

Support calls Raju. We don't discuss if a computer or a human told him this. For him, it was our shop. How far we go is a business decision, so I ask the head of support to decide now. My advice is to keep the promise for him.

Meanwhile, I ask the live assistant: "How long can I return a mattress?" I ask it five or six times, in different words.

If it can still go wrong, I stop this topic, and not the whole assistant. For returns, customers get a fixed text with the link to the rule, or a person.

Then I save the evidence. The conversation, the documents that the assistant found, the versions of the prompt and the model. Many systems delete such records after some days.

What I don't do in this hour is change the prompt. I don't know the reason yet, and I'd destroy my best trace.

### Many people say

"I open the prompt and write the correct rule in it." It feels quick. But you don't know why it said sixty, you can't check if it helped, and Raju is still waiting for an answer.

### Follow-up

Your assistant answers correctly in all ten tries. Is the danger over?

### Follow-up answer

No. Raju asked in his own words, maybe about a special model or in Hindi. I first repeat his exact sentence with his history. And something can have changed since then, like a document. Until I know the reason, the fixed text for returns stays. It costs us little, and a second Raju costs us more.

## Q2 · You find the record. The assistant had two pages in front of it: today's rule with fourteen days, and an old summer offer with sixty. A developer says, "So the model made a mistake." Do you agree?

seconds: 120

### Points

- Says the model got two answers from us and chose one
- Asks why an old offer was still in the search
- Notes that no page had a date from when until when
- Notes that no test had two pages that disagree
- Notes that nothing checked a promise before it was sent
- Looks for several reasons, not for one guilty part

### Good answer

Only partly. The model chose badly, yes. But we put two official pages in front of it, and none of them said which one is valid. A new employee could make the same mistake.

I ask "why" at each step. Why was the summer offer in the index? Because marketing left the page on the website, hidden from the menu, and our import takes every page. Why didn't the assistant see that it was old? Because we store the text, but not the dates. Why did no test find it? Our tests have one right page for each question, never two that disagree. Why did it reach the customer? Because a sentence with money and a number of days went out like any other sentence.

So next to the model, there are four weak places on our side. That's good news, because we can repair them ourselves.

With the best model in the world, the old page would still be there.

### Many people say

"Models hallucinate, that's normal." Here nothing was invented. The sixty days were on our own page. If we call it hallucination, we wait for a better model and leave the old page where it is.

### Follow-up

Marketing says the old offer page must stay online, because some customers still have that contract. What now?

### Follow-up answer

The page can stay, but it needs clear dates and a mark: "only for orders from that summer". The import reads these fields, and the normal search uses only rules that are valid now. For a customer with an old order, we search with the date of the order. So the date decides, and not the model.

## Q3 · The head of support asks, "How many other customers heard this wrong number?" We have two hundred thousand stored conversations, and the answer is needed tomorrow. How do you find them?

seconds: 150

### Points

- Starts with all conversations that used the old page
- Doesn't search only for the text "sixty days"
- Lets a model sort this smaller group, and people check a part
- Also checks some conversations that were not found
- Gives a number with an honest range
- Puts customers first who have ordered or sent something back

### Good answer

I don't begin with the text. If I search for "sixty days", I miss "two months" and "until the end of August", and I find people who asked about delivery.

I begin with the cause. For each answer, we stored which pages the assistant had used. So I take all conversations that had the old offer page. Let's say it's 1,900 of the two hundred thousand.

Now a model reads these 1,900 and answers one question: did we tell the customer more than fourteen days? People check two hundred of them, from both piles, so I know how often the model is wrong. I also take a few hundred from outside the group, to see if the wrong number came from another place too.

Tomorrow I can say: "About 310 customers, maybe up to 340. For 45 of them there is an order." These 45 come first, because the answer can cost them something soon.

Only a small group may read these conversations, because they contain personal data.

### Many people say

"I ask a model to go through all conversations and count." It takes long, and at the end you have a number that nobody can explain. Start from the known cause, and the job becomes a hundred times smaller.

### Follow-up

Do you write to all three hundred and ten customers?

### Follow-up answer

That's a decision for support and our legal colleagues, but I bring a proposal. Customers with an open order get a clear message with the correct rule, and what we offer them. People who only asked don't need a letter that confuses them. I'd rather write to forty-five people clearly than to everybody with an unclear text.

## Q4 · On Wednesday the team is ready. The prompt now says, "The return time is always fourteen days," and all tests are green. They want to switch returns on again. Do you say yes?

seconds: 120

### Points

- Says not yet: the cause is still there
- A rule inside the prompt will be old one day too
- Takes the number from the one system that owns the rule
- Removes or dates the old page and looks for similar pages
- Tests with pages that disagree and with many ways to ask
- Opens for a small group first and watches this topic

### Good answer

Not yet. The old page is still in the index, and next month somebody asks about pillows.

And we've made a new trap. Now the rule is in the prompt and on the website. When the shop changes it to thirty days, who remembers the prompt?

I want three things. First, the return time has one home, for example the shop system that also checks the returns. The assistant asks this system and gets the number for this product and this order date. The model writes the sentence, but it doesn't choose the number.

Second, the old pages. We remove them or give them dates, and we search for other pairs of pages with different numbers.

Third, the test. We add cases with two pages that disagree, and Raju's question in ten forms, also in Hindi.

Then we open returns for five percent of the visitors for some days, and read these conversations. The fixed text works well in this time, so we don't have to hurry.

### Many people say

"All tests are green, so we can go." The tests were written for the repair. A green light says only that the known question works. It doesn't say that this kind of mistake is gone.

### Follow-up

The shop system is old and can't answer such questions for six months. What do you do until then?

### Follow-up answer

I make one small table with the rules: product group, days, valid from, valid until. One person from the business owns it. The website and the assistant both read this table. So we have one home again, only a simple one. When the shop system is ready, we change the place behind it, and the assistant doesn't notice.

## Q5 · In the final meeting somebody proposes one line below each answer: "AI can make mistakes. Please check." "Then this can't happen again," they say. What is your answer?

seconds: 120

### Points

- Says the line is honest, but it prevents no mistake
- Asks where the customer should check, and shows the rule page
- Leaves the legal question to lawyers
- Treats promises about money and dates differently from general advice
- Proposes a number to watch, such as wrong promises per week
- Names one person who owns the rules and the assistant's answers

### Good answer

I'd keep the line, because people should know that they talk to an AI. But it changes nothing in our system. The next wrong rule would still come out.

If it protects us legally, I can't say. That's a question for our lawyers. But I know what Raju would say: "You are the shop. Where should I check, if not with you?"

So I make the checking easy. Below an answer about returns, there is the rule itself: "Fourteen days, valid for your order from 3 June", with a link. This comes from the system and not from the model.

And I separate two kinds of answers. "Is this mattress good for hot nights?" may be a free text. Everything with money, days or a right of the customer comes from checked data, or a person answers.

Is it really better then? Each week, we read fifty answers about such promises and count the wrong ones. One person from support gets this number and may switch the topic off.

### Many people say

"Every company writes this sentence, so it's enough." It moves the work to the customer. Customers ask because they don't know the rule, so they can't notice that the answer is wrong.

### Follow-up

Six months later, no wrong promise was found. The team wants to stop the weekly reading. Do you agree?

### Follow-up answer

Not completely. I'd read less, maybe twenty in a month, and choose them better: new products, changed rules, unusual questions. And I test the reading itself. We put one wrong answer in the pile and look if someone finds it. Zero mistakes can mean a good system, or tired readers.

## Tips

- In a story like this, say what you do now, what today and what next week.
- Keep the evidence before you repair anything.
- Don't stop at "the model was wrong". Ask what we gave to the model.
