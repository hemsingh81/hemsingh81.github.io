---
title: The last round with the CTO
topic: Leadership
level: Architect
minutes: 25
interviewer: Meera
role: CTO
read: ea-exec-communication, ea-build-buy, ea-interview-tier3, ea-leading-influence
summary: First 90 days, build or buy, a wrong decision, the board, and a wish list that cannot all come true.
---

## Intro

Hello, I am Meera, the CTO. My colleagues have already checked your technical knowledge, so I will not do it again. I want to find out how you decide when there is no perfect answer, and if I can put you in front of our board. Feel free to disagree with me.

## Q1 · Let us say you start on Monday. What do you do in your first ninety days?

seconds: 120

### Points

- First month: listens and learns, no big changes
- Talks to business, support and operations, not only developers
- Follows one real change from idea to production
- Delivers one small, useful improvement early
- After 90 days: shows a short list of priorities with reasons
- Agrees with the CTO what success means

### Good answer

In the first week I would ask you one question: what must be different in one year, so that you say it was right to take me?

The first month is for learning. I talk to about twenty people: developers, but also sales, support, finance and the people on call. I ask each one the same thing: what works well and must stay, and what makes you slow? I also follow one small change from the idea to production.

In the second month, I pick one small thing that hurts many people, and repair it with a team. Maybe the test environment is always broken. This builds trust, and I learn how things really get done here.

In the third month, I bring you two pages. What is good. The three largest risks, with numbers. And what I would do first, and what I would not do now.

What I will not do is come with the solution of my last company in the first week.

### Many people say
"I check the architecture, and then I bring in best practices and modern tools." It shows energy. But the plan is ready before the person has seen the company, so it would fit any company. The teams notice this quickly. Often there was a good reason for the thing that looks old.

### Follow-up

And what if you find something really dangerous in the first week?

### Follow-up answer

Then I don't wait 90 days. For example, backups that nobody has ever tested to restore. I check quickly if I understood it right, with the person who owns it. Then I tell you on the same day, with the risk and a proposal. But I say it without blame, because I have just arrived.

## Q2 · My team wants to build our own billing system. You are new here. How do you decide if we build or buy?

seconds: 120

### Points

- Asks if billing makes the company different from others
- Compares cost over about five years, not only the start
- Counts people for running, changes and rules, not only licences
- Checks how we could leave the vendor later
- Tests one or two products with our hardest real cases
- Gives a clear recommendation, not only "it depends"

### Good answer

My first question is: do our customers choose us because of our billing? For most companies the answer is no. Then I want to buy, and keep our best people for the things that make us different.

But I check it properly. First I collect our five hardest cases, for example a customer who changes the contract in the middle of the month. Then we test two products with exactly these cases.

Then I compare the cost for five years. Teams count the months to build. They forget the tax rules, the changes, and the two or three people who look after it forever. On the buying side, people forget the integration, and that the price can go up.

And I look at the exit. Can we take out all our data in a normal format?

So my recommendation today is: buy, and build only the special price rules, if they really are our strength. If both products fail on the hard cases, I will change my mind.

### Many people say
"Buy, because we should never build what already exists." For billing, this is often the right result. But it is a general rule, and the team will answer with its special cases. Without a test of these cases, nobody can say if the product fits. The CTO also can't defend a rule in front of disappointed developers.

### Follow-up

The team is disappointed, they were looking forward to building it. What do you tell them?

### Follow-up answer

I tell them the reason openly, with the numbers. And I take their work seriously: they know our hard cases best, so they lead the product test. Then I show what they can build instead, something that customers really see. If there is nothing interesting left for them, I must know this too, because then I will lose them.

## Q3 · Tell me about an architecture decision you made that turned out to be wrong.

seconds: 150

### Points

- Situation: a real, expensive decision, and it was mine
- Explains why it looked right at that time
- What I did: noticed it, said it openly, changed direction
- Result: gives the cost of the mistake as a number
- What I learned: how I decide differently today

### Good answer

Four years ago, I decided to split a booking application into eleven services. We were nine developers. We expected to grow to thirty people, and I wanted teams that can work alone.

But the growth did not come. So nine people had to run eleven services. A normal feature that took one week before now took nearly three.

I did not want to see it for too long. After eight months, I showed the numbers. I told my manager and the team: this was my decision, and it was wrong for our size.

We put seven of the services back together into one application with clear modules. That took ten weeks. In total, the mistake cost us maybe five months of work.

Today I decide for the size we have, not for the size we hope for. And when I make a large decision, I write down which sign would show me that I am wrong, and I check it after three months.

### Many people say
"Once I chose the wrong library, but we replaced it in two days." It is honest, but too small. The CTO wants to hear how somebody behaves when a mistake is expensive and has their name on it. A very small example gives the feeling that the person is hiding the real one.

### Follow-up

Why did nobody stop you?

### Follow-up answer

One developer did warn me, and I explained to him why he was wrong. That's the part I regret most. Today, before a large decision, I ask one person to argue against it, as an official task. Then it isn't brave to disagree with me, it is a job. And I write the answer in the decision document.

## Q4 · In ten minutes we are in front of the board. We need twelve crore rupees to replace the old core system. Nobody there knows technology. What do you say?

seconds: 150

### Points

- Starts with the request and the business reason, in one minute
- Explains the risk of doing nothing, with a number
- Uses no technical words, or explains them with a picture
- Shows two or three options and one recommendation
- Pays in steps, with a result before the next payment
- Names the main risk honestly and how we control it

### Good answer

I would say it like this.

"We ask you for twelve crore rupees over two years, to replace the system that handles all our contracts. The reason is simple. Today a new product needs nine months until customers can buy it. Our competitors need about three. And only two people still know this system well.

If we do nothing, the risk grows. Last year it stopped three times, and each day cost us about 40 lakh rupees.

We looked at three ways. Repair it: cheaper now, but the same problem in three years. Replace everything in one night: too dangerous. We recommend the third: replace it part by part, while the business continues.

You don't have to decide about all the money today. The first step costs two crore and takes six months. Then one product runs on the new system, and you decide about the next step.

The main risk is old data. So we begin with exactly that."

Then I stop and wait for questions.

### Many people say
"Our core system uses old technology without support, so we must move to a modern cloud architecture." Every word may be true. But the board hears a wish of the IT department. People who don't understand a word often don't ask. They simply say, "Let us decide next time."

### Follow-up

A board member asks: "Can you guarantee that it will cost twelve crore?"

### Follow-up answer

I say: "No, and I would not trust anybody who does. The first step, two crore, I can plan very well. For the whole, I expect between ten and fifteen. After step one the range is much smaller." A clear, honest range is better than a promise that I must take back.

## Q5 · I want faster delivery, lower cost and no more incidents. All of it this year. What do you tell me?

seconds: 120

### Points

- Does not simply say yes, and does not simply say no
- Asks which one is most important, and why now
- Says some steps really help two goals at the same time
- Says clearly where the goals fight each other
- Replaces "no incidents" with a level that can be measured
- Proposes an order, with a result after one quarter

### Good answer

We can get better in all three, but not at full speed at once. So which one hurts you most, if you had to choose today?

Some steps help two goals. Small, automatic releases are faster and also safer. And switching off things that nobody uses saves money without any pain.

But then the goals start to fight. No incidents at all would need a second copy of everything and very slow, careful changes. That is expensive and slow. So I would not promise zero. I would ask: how many minutes per month can our customers accept? For payments perhaps five, for reports two hours. Then we spend money where it counts.

My proposal: in the first quarter, automatic releases and tests for the two systems with the most incidents, and we clean up the cloud cost. After three months I show you the numbers for all three goals. Then you decide where the next money goes.

### Many people say
"Yes, with good automation and a strong team we can reach all three." It sounds positive, and automation really helps. But the plan names nothing that we give up. Then each team decides that alone, under pressure and without telling anybody. The CTO finds out at the end of the year.

### Follow-up

I tell you: "I am the CTO, I want all three." What now?

### Follow-up answer

Then I bring you a plan with the first three steps that help more than one goal, because there is enough useful work. But I will also show you, each month, where one goal costs another. So the choice is on your desk with numbers. I won't quietly drop one of them and hope that you don't see it.

## Tips

- Give your own opinion first, then the conditions. A CTO hears "it depends" all day.
- The stories here are invented. Prepare one true wrong decision, with what it cost and what you changed.
- Practise the board answer with a person who does not work in technology. If they understand it, it is good.
