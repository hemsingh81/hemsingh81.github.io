---
title: Tell me about yourself
topic: Leadership
level: Senior
minutes: 25
interviewer: Kavita
role: Architect
read: daily-introduce-yourself, daily-speaking-clearly, daily-articulate
summary: The first five questions of almost every interview. Easy to understand, and easy to lose the job with.
---

## Intro

Hello and welcome, I am Kavita, one of the architects here. We start simply today, I just want to get to know you and your work. I have read your CV, so please don't repeat it line by line.

## Q1 · So, tell me about yourself.

seconds: 90

### Points

- Starts with who I am today, in one sentence
- Names one or two results with a number
- Shows a clear line from the past to today
- Connects my experience to this job
- Stops after 60 to 90 seconds, without the full CV

### Good answer

I am a senior .NET developer, and for the last three years I have also led the design work in my team. My main topic is systems that must not stop, like orders and payments.

I started eleven years ago with internal web applications. Then I moved to an online delivery company, and this is where I grew most. The order system was one large application, and every release was a risk. I led a group of five people who took out the payment part and the notification part step by step. Releases went from one per month to three per week, and night alarms fell by more than half.

What I like most is to understand a problem, choose something simple, and explain it to business and technology people.

That is why I am here. In your job description, you write about splitting an old booking system. I have done this once, with good parts and with mistakes, and I would like to do it again, better.

### Many people say
"I finished my engineering degree in 2012, then I joined my first company as a trainee, and after that..." Everything is true and in the right order. But the interviewer has this on paper. The best part, the work of today, comes after three minutes, when nobody listens well any more.

### Follow-up

Good. Now the same in one sentence, please.

### Follow-up answer

I am a .NET developer who became the person that teams ask for design. I help to change old, risky systems into ones that people can release every week without fear, and I would like to do exactly this with your booking system.

## Q2 · Walk me through a project you are proud of. What was your part?

seconds: 180

### Points

- Situation: explains the business problem before the technology
- Names the size: users, requests, people in the team
- What I did: says clearly what I decided myself
- Explains one difficult choice, and what I did not choose
- Result: gives a number for the business
- What I learned: names one thing I would do differently

### Good answer

I will take the delivery project. On Friday evenings, customers waited up to 20 seconds to pay, and about eight percent gave up. We had about 200,000 orders per day and seven people. I was responsible for the design.

First I measured. Most of the time was not in the payment. It was in emails, invoices and stock updates, all in the same request. My decision was: only the payment and the order stay in the request. The rest goes through a queue. To lose no message, I chose the outbox pattern: we save the message in the same database transaction as the order, and send it after that. I did not split everything into microservices, because we did not have the people to run them.

After ten weeks, paying took less than two seconds on Fridays, and only three percent gave up.

What would I do differently? I added monitoring for the queue too late. Once it was stuck for four hours, and a customer told us.

### Many people say
"We built a platform with microservices, Kafka and Kubernetes, and we delivered on time." Saying "we" is polite, and it is often honest. But the company wants to hire one person and still doesn't know what this person did. And a list of tools doesn't tell us which problem was solved.

### Follow-up

What would have happened without you?

### Follow-up answer

I think the team would have solved it too, but probably with bigger servers first, because this was the plan. My part was to measure and to say no to that. The code came mostly from my colleagues, and one of them had the idea to split the invoice. I should say that honestly.

## Q3 · What are you really good at? And what is a true weakness, please not "I work too hard".

seconds: 120

### Points

- Names two strengths that fit this job, not ten
- Proves each strength with a short example
- Names a true weakness that is not a hidden strength
- Says what I do about it today, in practice
- Shows that it is getting better, but is honest

### Good answer

I will take two strengths. The first: I make difficult things simple. In my last project, new people needed about six weeks until their first own change. I drew the system on one page and wrote a small guide. After that it was about two weeks.

The second: I stay calm when something breaks. In an incident, I ask what we know, who does what, and when we talk again. My team often asks me to lead these calls.

A true weakness: I hand over work too late. When something is important, I like to do it myself. Last year this made me the slow point.

Now I do it differently. At the start of each week, I look at my list and give at least one important thing to somebody else, with a clear result and a date. I check in the middle, not every day. It is better, but it is still not easy for me. If you see me doing too much alone, please tell me.

### Many people say
"I am a perfectionist, and I am a bit impatient when others are slow." Many candidates prepare this, because it feels safe. The interviewer has heard it many times and now asks what is hidden. A true weakness is better, if it isn't the main task of the new job.

### Follow-up

What would your last manager say if I called her?

### Follow-up answer

She would say that she could give me an unclear problem and get back a clear plan. And she would say that she had to remind me to share work and take holidays. She told me both in our last review. I am happy to give you her contact when we come to that step.

## Q4 · You have a good job today, and maybe other offers. Why do you want this one?

seconds: 90

### Points

- Speaks well about the present company
- Gives a positive reason to move, towards something
- Shows that I know something real about this job
- Says what I can give, not only what I get
- Answers honestly if asked about other offers

### Good answer

My present company is good to me, and I have learned a lot there. But the large change is finished. Now the work is mostly small improvements, and I notice that I learn less than two years ago.

Here I see three things. First, the problem itself. You have a booking system that is fifteen years old and still earns the money. To change it while it is running is the kind of work I like most.

Second, in the first call, your colleague told me that architects here still write code and share the on-call duty. That is important to me. I don't want to only draw.

Third, I can give something from the first month. I have done one change like this, and I know the difficult parts, for example old data.

You asked about other offers: yes, I am talking to one other company. But if this conversation goes as I hope, this is my first choice.

### Many people say
"Your company is a leader in the market, and I am looking for new challenges." It is polite, and nothing is wrong. But try a small test: put the name of another company into the sentence. If it still fits, it says nothing about this job, and the interviewer notices that.

### Follow-up

You have been in the same company for eight years. Can you still get used to something new?

### Follow-up answer

It was one company, but four different jobs: developer, team lead, two very different systems. I also changed from .NET Framework to modern .NET and cloud there. But the people and the habits will be new for me. So in the first month I would mostly ask and listen, before I say how things should be.

## Q5 · We have five minutes left. What would you like to ask me?

seconds: 90

### Points

- Has questions ready and never says "no, everything is clear"
- Asks about the first months and what success means
- Asks about a real problem of the team
- Asks one question to the interviewer as a person
- Leaves salary and holidays for the right later moment

### Good answer

Yes, thank you, I have three. If the time is short, the first one is the most important.

First: imagine that we meet again after six months, and you are very happy that you took me. What have I done by then?

Second: what is the hardest thing for the team at the moment? I don't mean the official list. I mean what people complain about at lunch. I ask because I want to know what I would really help with.

And third, one for you: you are an architect here. When was the last time a developer changed your mind about a design, and how did that happen?

I also have practical questions, about working from home and the contract, but I think those are better for the talk with the personnel department.

And if I may, one last one: is there anything in my answers today where you still have a doubt? I would like to answer it now, while we are together.

### Many people say
"No, you have explained everything very well, thank you." People say this to be polite, or because they are tired. But it can sound like little interest. The candidate also loses something: they will perhaps spend years in this team, and they go home without knowing its biggest problem.

### Follow-up

Honestly, yes. I am not sure you have enough Kubernetes experience.

### Follow-up answer

That is right, and thank you for saying it. I have used it as a developer: deployments, logs, limits. I have not run a cluster in production. I know the ideas, and I would need some weeks and a colleague for the operations part. If you need a cluster expert from day one, that is not me.

## Tips

- The example person here is invented. Use your own true story and your own true numbers.
- Practise the first answer aloud ten times, with a clock, until it takes about 75 seconds.
- For each project, prepare: situation, what I did, result with a number, what I learned.
